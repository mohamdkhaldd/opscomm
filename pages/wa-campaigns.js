// Retention > WhatsApp campaigns (brands only): the brand writes an offer, Meta approves it, the system sends it (function wa-campaign) and counts who got it, read it, ordered, and for how much.
import { isAr } from '../i18n.js';
import { campaignDetails } from './campaign-people.js';
const ST = { draft: ['Draft', 'info'], review: ['Waiting for Meta', 'wait'], rejected: ['Rejected', 'bad'], scheduled: ['Scheduled', 'wait'], sending: ['Sending', 'wait'], paused: ['Paused', 'wait'], done: ['Sent', 'ok'], stopped: ['Stopped', 'bad'] };
const AUD = [['all', 'All your customers'], ['buyers', 'People who bought before'], ['repeat', 'Bought more than once'], ['no_orders', 'Wrote on WhatsApp and never bought'], ['vip', 'Best customers'], ['away', 'Bought before and stopped']];
const EMPTY = { ar: { body: 'أهلًا يا {الاسم}، عندنا ليك عرض جديد.\nاكتب تفاصيل العرض هنا.', stop: 'وقف العروض' }, en: { body: 'Hello {name}, we have a new offer for you.\nWrite the details here.', stop: 'Stop offers' } };

export async function waCampaigns(el, { sb, C, isAdmin }) {
  let d, edit = null, note = '', tone = 'ok', busy = false;
  const load = async () => { const r = await sb.rpc('wa_campaigns_page'); if (r.error) throw new Error(r.error.message); d = r.data; for (const c of d.campaigns) c.cost = c.delivered * Number(d.cost); };
  const call = async (body) => { const r = await sb.functions.invoke('wa-campaign', { body }); if (!r.error) return r.data; const j = await r.error.context?.json?.().catch(() => null); return { error: j?.error ? j.error + (j.detail ? ': ' + j.detail : '') : r.error.message }; };
  const rpc = async (n, a) => { const r = await sb.rpc(n, a); return r.error ? { error: r.error.message } : r.data?.error ? { error: r.data.error + (r.data.field ? ': ' + r.data.field : '') } : r.data ?? {}; };
  const pct = (a, b) => (b ? `${C.num(a)} · ${Math.round((a / b) * 100)}%` : C.num(a));
  const say = (t, bad) => { note = t; tone = bad ? 'bad' : 'ok'; };
  const must = (r) => { if (r.error) throw new Error(r.error); return r; };
  const editor = () => {
    const c = edit, i = (k, label, max, dir = 'auto') => `<label>${label}<input class="input" data-f="${k}" maxlength="${max}" dir="${dir}" value="${C.esc(c[k] || '')}"></label>`;
    return C.panel(c.id ? 'Edit campaign' : 'New campaign', `<form class="wa-ed" data-camp><div>
      ${i('name', 'Campaign name (only you see it)', 80)}
      <label>Send to<select class="input" data-f="audience">${AUD.map(([k, t]) => `<option value="${k}" ${c.audience === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>How many messages at most (empty = everybody)<input class="input" type="number" min="1" data-f="max" value="${c.max || ''}"></label><div class="sub" data-count></div>
      <label>Language<select class="input" data-f="lang"><option value="ar" ${c.lang !== 'en' ? 'selected' : ''}>Arabic</option><option value="en" ${c.lang === 'en' ? 'selected' : ''}>English</option></select></label>
      <label>Message<textarea class="input" data-f="body" rows="7" maxlength="1000" dir="auto">${C.esc(c.body)}</textarea></label>
      <div class="wa-chips"><button class="btn" type="button" data-name>Add the customer's name</button></div>
      ${i('image', 'Picture link (https)', 500, 'ltr')}${i('button', 'Button name', 25)}${i('url', 'Button link', 500, 'ltr')}${i('footer', 'Small line under the message', 60)}${i('stop', 'Stop button (Meta wants it in every offer)', 25)}
      </div><div><div class="sub">What the customer sees</div><div class="wa-phone" data-view></div></div></form>
      <p class="sub">Meta reviews the text first, usually within a day. After it approves, the campaign goes out by itself between <span data-raw dir="ltr">${Number(d.hours.from)}:00 - ${Number(d.hours.to)}:00</span>. The same text does not need a second approval.</p>
      <div class="wa-act"><button class="btn primary" data-go>Send</button><span class="em-when"><input class="input" type="datetime-local" data-at aria-label="Send at"><button class="btn" data-later>Send at this time</button></span><button class="btn" data-save>Save only</button><button class="btn" data-close>Close</button></div>`);
  };
  const row = (c) => {
    const s = ST[c.status], b = (a, t) => `<button class="btn" data-act="${a}" data-id="${c.id}">${t}</button>`;
    return `<div class="wa-msg"><div class="wa-line"><div><div data-raw dir="auto">${C.esc(c.name)}</div><div class="sub">${AUD.find((a) => a[0] === c.audience)?.[1] || ''}</div></div><div>${C.status(s[0], s[1])}</div>
      <div class="wa-act" style="margin:0">${c.started_at ? `<button class="btn" data-open="${c.id}">Details</button>` : ''}${isAdmin ? (['draft', 'rejected'].includes(c.status) ? `<button class="btn" data-edit="${c.id}">Edit</button>` : '') + (['review', 'scheduled'].includes(c.status) ? b('cancel', 'Cancel sending') : c.status === 'sending' ? b('pause', 'Pause') : c.status === 'paused' ? b('resume', 'Continue') : '') + (c.tpl_status === 'approved' && d.whatsapp ? `<button class="btn" data-test="${c.id}">Send a test</button>` : '') + b('copy', 'Copy') : ''}</div></div>
      ${c.reason ? `<div class="tone-${c.retry_at ? 'wait' : 'bad'}" style="font-size:13px">${C.esc(c.reason)}${c.retry_at && c.status === 'sending' ? '. It continues by itself.' : ''}</div>` : ''}
      ${['review', 'scheduled'].includes(c.status) ? `<div class="sub">${new Date(c.scheduled_at) > new Date() ? `Sends at ${C.esc(C.date(c.scheduled_at))}` : c.status === 'review' ? 'It goes out by itself after Meta approves it.' : 'It goes out in the next sending hours.'}</div>` : ''}
      ${c.started_at ? `<div class="em-num">${[['Sent', C.num(c.sent) + (c.status === 'sending' ? ' / ' + C.num(c.total) : '')], ['Delivered', pct(c.delivered, c.sent)], ['Read', pct(c.read, c.delivered)], ['Orders', pct(c.orders, c.delivered)], ['Sales', C.money(c.sales)], ['Messages cost', C.money(c.cost)]].map(([k, v]) => `<div><div class="sub">${k}</div><b data-raw>${v}</b></div>`).join('')}</div>` : ''}</div>`;
  };
  const draw = () => {
    const sum = (k) => d.campaigns.reduce((a, c) => a + Number(c[k] || 0), 0);
    el.innerHTML = (isAdmin && !edit ? '<div class="wa-act" style="margin:0 0 12px"><button class="btn primary" data-new>New campaign</button></div>' : '') + `<div class="msg tone-${tone}" data-note role="status" style="margin-bottom:8px">${C.esc(note)}</div>`
      + (d.whatsapp ? '' : C.panel('', '<p class="tone-wait">WhatsApp is not connected yet. You can write the campaign now and send it after you connect it in Brand & team.</p>')) + (edit ? editor() : '')
      + C.kpis([{ label: 'Sales from campaigns', value: C.money(sum('sales')), hero: true, note: `${C.num(sum('orders'))} orders` }, { label: 'Messages cost', value: C.money(sum('cost')), note: `each message about ${Number(d.cost)} EGP, paid to Meta` }, { label: 'Delivered this month', value: C.num(d.month) }, { label: 'Said stop', value: C.num(d.stopped) }])
      + C.panel('Campaigns', d.campaigns.length ? d.campaigns.map(row).join('') : '<p class="sub">No campaigns yet</p>', 'Goes only to customers who ordered from you or wrote to you on WhatsApp. Anyone who said stop, refuses deliveries, or got an offer in the last 7 days is left out.');
    if (edit) bind();
  };
  const read = () => Object.fromEntries([...el.querySelectorAll('[data-camp] [data-f]')].map((i) => [i.dataset.f, i.value]));
  let seen = null;
  const count = async () => { const a = read().audience, r = await sb.rpc('wa_campaign_count', { p_audience: a }); if (r.error || !el.querySelector('[data-count]') || read().audience !== a) return; seen = r.data; cost(); };
  const many = () => Math.min(seen?.ready ?? 0, Number(read().max) || Infinity);
  const cost = () => { const s = el.querySelector('[data-count]'); if (s && seen) s.innerHTML = `<div>People who will get it: ${C.num(many())}</div><div>Cost if all arrive: about ${C.money(many() * d.cost)}</div>${seen.week ? `<div>Left out because they got an offer this week: ${C.num(seen.week)}</div>` : ''}`; };
  const view = () => {
    const c = read(), t = C.esc(c.body).replace(/\{\s*(name|الاسم)\s*\}/g, `<b>${c.lang === 'en' ? 'Mona' : 'منى'}</b>`).replace(/\{\s*(brand|البراند)\s*\}/g, C.esc(d.brand));
    el.querySelector('[data-view]').innerHTML = `<div class="wa-b" data-raw dir="${c.lang === 'en' ? 'ltr' : 'rtl'}">${/^https:\/\//.test(c.image) ? `<img src="${C.esc(c.image)}" alt="" style="width:100%;border-radius:6px;display:block;margin-bottom:8px">` : ''}${t}${c.footer ? `<small>${C.esc(c.footer)}</small>` : ''}</div>${[c.button, c.stop].filter(Boolean).map((b) => `<div class="wa-btn" data-raw dir="auto">${C.esc(b)}</div>`).join('')}`;
  };
  const bind = () => {
    view(); count(); const form = el.querySelector('[data-camp]');
    form.oninput = (e) => {
      const was = edit.lang; edit = { ...edit, ...read() };
      if (edit.lang !== was) { const a = EMPTY[was === 'en' ? 'en' : 'ar'], b = EMPTY[edit.lang]; for (const k of ['body', 'stop']) if (edit[k] === a[k]) { edit[k] = b[k]; form.querySelector(`[data-f=${k}]`).value = b[k]; } }
      view(); if (e.target.dataset.f === 'audience') count(); else if (e.target.dataset.f === 'max') cost();
    };
  };
  const save = async () => { edit = { ...edit, ...read() }; const r = must(await rpc('wa_campaign_save', { p_id: edit.id || null, p_name: edit.name, p_audience: edit.audience, p_max: edit.max ? Number(edit.max) : null, p_content: edit })); edit.id = r.id; return r.id; };
  const run = async (b, fn) => { if (busy) return; busy = true; b.disabled = true; say(''); try { await fn(); } catch (e) { say(e.message, true); } try { await load(); } catch { /* the note below is enough */ } busy = false; if (el.isConnected) { draw(); if (note) el.querySelector('[data-note]').scrollIntoView({ block: 'center' }); } };
  const clicks = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const x = b.dataset, has = (k) => k in x, one = (id) => d.campaigns.find((c) => c.id === Number(id)), top = () => el.querySelector('[data-camp]').scrollIntoView({ block: 'start' });
    if (has('new')) { const l = isAr ? 'ar' : 'en'; edit = { lang: l, audience: 'all', ...EMPTY[l] }; note = ''; draw(); top(); return; }
    if (has('close')) { edit = null; note = ''; draw(); return; }
    if (has('edit')) { const c = one(x.edit); edit = { ...c.content, id: c.id, name: c.name, audience: c.audience, max: c.max_count }; note = ''; draw(); top(); return; }
    if (has('open')) { const c = one(x.open); await campaignDetails(el, { sb, C }, 'whatsapp', c, () => { el.onclick = clicks; draw(); }); return; }
    if (has('name')) { const t = el.querySelector('[data-f=body]'); t.setRangeText(read().lang === 'en' ? '{name}' : '{الاسم}', t.selectionStart, t.selectionEnd, 'end'); t.focus(); edit = { ...edit, ...read() }; view(); return; }
    if (has('save')) return run(b, async () => { await save(); edit = null; say('Saved'); });
    if (has('test')) { const p = prompt('Phone number for the test (it costs one message)'); if (!p) return; return run(b, async () => { must(await call({ action: 'test', id: Number(x.test), phone: p })); say('Test sent'); }); }
    if (has('go') || has('later')) {
      const at = el.querySelector('[data-at]').value; if (has('later') && !at) { el.querySelector('[data-at]').focus(); return; }
      if (has('later') && new Date(at) < new Date()) return run(b, async () => { edit = { ...edit, ...read() }; throw new Error('This time has passed'); });
      if (seen && many() > 0 && !confirm(`Send this campaign to ${many()} people? It costs about ${Math.round(many() * d.cost)} EGP, paid to Meta.`)) return;
      b.textContent = 'Sending…';
      return run(b, async () => { const id = await save(), r = must(await call({ action: 'submit', id, at: has('later') ? new Date(at).toISOString() : null })); edit = null; say(r.approved ? 'Meta approved this text before. The campaign goes out by itself.' : 'Sent to Meta. The campaign goes out by itself after the approval.'); });
    }
    if (has('act')) return run(b, async () => { must(await rpc('wa_campaign_action', { p_id: Number(x.id), p_action: x.act })); });
  };
  el.onclick = clicks; el.onsubmit = (e) => e.preventDefault(); el.innerHTML = C.loading();
  try { await load(); draw(); } catch (e) { el.innerHTML = C.errorBox('Could not load the campaigns', e.message); }
  const t = setInterval(async () => { if (!el.isConnected) return clearInterval(t); if (edit || busy || !el.querySelector('[data-note]') || !d?.campaigns.some((c) => ['review', 'scheduled', 'sending'].includes(c.status))) return; try { await load(); if (!edit && !busy && el.querySelector('[data-note]')) draw(); } catch { /* next time */ } }, 20000);
}
