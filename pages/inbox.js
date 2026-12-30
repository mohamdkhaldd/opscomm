// Inbox (S08): the demo brand keeps Chatwoot in a frame; other brands get the built-in inbox below.
const DEMO = '00000000-0000-4000-a000-000000000001';

async function ownInbox(el, { sb, C, page }) {
  el.innerHTML = C.pageHead('Inbox', '', '', page.group) + `<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start">
    <div id="list" class="panel" style="flex:1 1 240px;max-height:70vh;overflow:auto;padding:8px"></div>
    <div class="panel" style="flex:3 1 320px;padding:12px">
      <div id="who" style="display:none;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px"></div>
      <div id="thread" style="height:55vh;overflow:auto;display:flex;flex-direction:column;gap:8px"><p class="muted">Choose a conversation.</p></div>
      <form id="send" style="display:none;gap:8px;margin-top:10px"><input class="input" id="txt" maxlength="1000" placeholder="Write a reply" autocomplete="off" style="flex:1" dir="auto"><button class="btn primary">Send</button></form>
      <div class="msg tone-bad" id="err"></div>
    </div></div>`;
  const $ = (id) => el.querySelector('#' + id);
  let convs = [], open = null, last = '';

  async function list() {
    const { data, error } = await sb.from('s04_conversations').select('id,customer_id,channel,external_id,last_inbound_at,handoff_at,handoff_note,bot_paused_until')
      .order('handoff_at', { ascending: false, nullsFirst: false }).order('last_inbound_at', { ascending: false, nullsFirst: false }).limit(100);
    if (error) { $('list').innerHTML = C.errorBox('Conversations did not load', error.message); return; }
    const ids = data.map((c) => c.customer_id);
    const who = ids.length ? (await sb.from('customers').select('id,name,phone').in('id', ids)).data || [] : [];
    convs = data.map((c) => ({ ...c, name: who.find((w) => w.id === c.customer_id)?.name || who.find((w) => w.id === c.customer_id)?.phone || c.external_id }));
    $('list').innerHTML = convs.length ? convs.map((c) => `<button class="btn" data-id="${c.id}" style="display:block;width:100%;text-align:start;margin-bottom:6px${c.id === open ? ';outline:2px solid currentColor' : ''}">
      <span data-raw dir="auto">${C.esc(c.name)}</span><br><span class="muted">${C.esc(c.channel)}</span>${c.handoff_at ? ' ' + C.status('Needs a reply', 'bad') : ''}</button>`).join('')
      : '<p class="muted">No messages yet. They appear here when customers write to your connected channels.</p>';
  }

  // a chat the bot handed to the team, or that a person answered: the bot is quiet until it is given back
  function head() {
    const c = convs.find((x) => x.id === open), quiet = c && (c.handoff_at || new Date(c.bot_paused_until || 0) > new Date());
    $('who').style.display = quiet ? 'flex' : 'none';
    if (quiet) $('who').innerHTML = `<span class="sub">The bot is quiet in this chat.${c.handoff_note ? ` <span data-raw dir="auto">${C.esc(c.handoff_note)}</span>` : ''}</span><button type="button" class="btn" data-back>Give back to the bot</button>`;
  }

  async function thread() {
    head();
    const c = convs.find((x) => x.id === open); if (!c) return;
    const { data, error } = await sb.from('messages').select('id,direction,body,msg_type,sent_at')
      .eq('customer_id', c.customer_id).eq('channel', c.channel).order('sent_at', { ascending: false }).limit(100);
    if (c.id !== open) return;
    if (error) { $('thread').innerHTML = C.errorBox('Messages did not load', error.message); return; }
    const key = c.id + (data[0]?.id || '') + data.length; if (key === last) return; last = key;
    $('thread').innerHTML = data.reverse().map((m) => `<div style="align-self:${m.direction === 'out' ? 'flex-end' : 'flex-start'};max-width:80%;padding:8px 12px;border-radius:12px;border:1px solid var(--muted)">
      <div data-raw dir="auto" style="white-space:pre-wrap">${C.esc(m.body || '[' + (m.msg_type || 'attachment') + ']')}</div>
      <div class="muted" style="font-size:11px">${m.sent_at ? C.date(m.sent_at) : ''}</div></div>`).join('');
    $('thread').scrollTop = $('thread').scrollHeight;
  }

  $('list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    open = b.dataset.id; last = ''; $('err').textContent = ''; $('txt').value = ''; $('send').style.display = 'flex';
    await list(); await thread();
  });
  $('who').addEventListener('click', async (e) => {
    if (!e.target.hasAttribute('data-back')) return;
    e.target.disabled = true;
    const { error } = await sb.rpc('brand_handoff_done', { p_conversation: open });
    if (error) $('err').textContent = error.message;
    await list(); await thread();
  });
  $('send').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('txt').value.trim(), btn = e.target.querySelector('button'); if (!text || !open) return;
    btn.disabled = true; $('err').textContent = '';
    const { data, error } = await sb.functions.invoke('inbox-send', { body: { conversation_id: open, text } });
    let why = data?.error;
    if (error) why = (await error.context?.json?.().catch(() => null))?.error || error.message;
    btn.disabled = false;
    if (why) $('err').textContent = why; else { $('txt').value = ''; await thread(); }
  });

  await list();
  // refresh while the page is open; the timer stops itself once the page is replaced
  const timer = setInterval(async () => {
    if (!el.isConnected) return clearInterval(timer);
    if (!document.hidden) { await list(); await thread(); }
  }, 8000);
}

export default {
  async render(el, { sb, C, settings, page }) {
    // every brand except the demo gets its own inbox, read from its own rows (RLS)
    const brand = (await sb.from('brands').select('id')).data?.[0]?.id;
    if (brand && brand !== DEMO) return ownInbox(el, { sb, C, page });
    const url = settings.inbox_url || 'http://localhost:3000';
    const mobile = matchMedia('(max-width:820px)').matches;
    const open = `<a class="btn" href="${C.esc(url)}" target="_blank" rel="noopener">Open in new tab</a>`;
    // Chrome asks once to let this site reach apps on this device; without it the frame stays empty.
    let blocked = mobile && url.includes('localhost');
    for (const name of ['loopback-network', 'local-network-access']) {
      try { blocked = blocked || (await navigator.permissions.query({ name })).state === 'denied'; break; } catch {}
    }
    const frame = blocked
      ? C.panel('Open the inbox in a new tab', '<p>The inbox runs on the laptop. This browser cannot show it inside the page. Use the button above on the laptop.</p>')
      : `<iframe class="frame" allow="local-network-access; loopback-network; clipboard-write" src="${C.esc(url)}" title="Chatwoot"></iframe>
         <p class="muted">Empty box? Allow "access to apps on this device" when the browser asks, or open in a new tab.</p>`;
    const { data, error } = await sb.from('v_complaints_weekly').select('*').order('week', { ascending: false }).order('total', { ascending: false }).limit(20);
    const table = error ? C.errorBox('Complaints did not load', error.message) : C.table({
      columns: [{ key: 'week', label: 'Week' }, { key: 'type', label: 'Type' }, { key: 'product', label: 'Product' },
        { key: 'governorate', label: 'Governorate', hideMobile: true }, { key: 'total', label: 'Count', num: true }],
      rows: data, empty: 'No complaints yet',
    });
    el.innerHTML = C.pageHead('Inbox', '', open, page.group) + frame + C.panel('Complaints by week', table);
  },
};
