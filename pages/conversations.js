// Page "conversations" (S04 + S02): every inbound and outbound message (tab Messages), and the bot (tab Bot, S02):
// unknown questions, conversation topics, shelf-life dates.
import bot from './conversations-bot.js';
const CH = ['all', 'whatsapp', 'messenger', 'instagram'];
const CH_NAME = { all: 'All', whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram' };

export default {
  async render(el, ctx) {
    const { sb, C, page } = ctx;
    let channel = 'all', customer = '';
    const tabs = (on) => `<div style="margin-bottom:14px">${C.seg(['Messages', 'Bot'], on)}</div>`;
    const wireTabs = () => el.querySelectorAll('[data-seg]').forEach((b) => {
      if (b.closest('.tabs-top')) b.onclick = () => (Number(b.dataset.seg) === 1 ? bot.render(el, ctx, back) : draw());
    });
    const back = () => draw();
    const draw = async () => {
      el.innerHTML = C.pageHead(page.title, 'Newest first. Last 200 messages.', '<button class="btn" id="rf">Refresh</button>', page.group) + C.loading();
      let q = sb.from('messages').select('id,customer_id,channel,direction,body,media_url,msg_type,status,delivery_status,source_system,ad_id,sent_at,customers(name,phone)')
        .order('sent_at', { ascending: false }).limit(200);
      if (channel !== 'all') q = q.eq('channel', channel);
      if (customer) q = q.eq('customer_id', customer);
      const { data, error } = await q;
      if (error) { el.innerHTML = C.pageHead(page.title, '', '', page.group) + C.errorBox('Could not load messages', error.message); return; }
      const links = {};
      const paths = data.filter((m) => m.media_url?.startsWith('s04-media/')).map((m) => m.media_url.slice(10));
      if (paths.length) {
        const { data: signed } = await sb.storage.from('s04-media').createSignedUrls(paths, 3600);
        (signed || []).forEach((s) => { if (s.signedUrl) links['s04-media/' + s.path] = s.signedUrl; });
      }
      const who = (m) => m.customers?.name || m.customers?.phone || `Customer ${String(m.customer_id || '').slice(0, 8)}`;
      const people = new Map(data.filter((m) => m.customer_id).map((m) => [m.customer_id, who(m)]));
      const sel = `<select class="input" id="cu"><option value="">All customers</option>${[...people].map(([id, n]) => `<option value="${C.esc(id)}"${id === customer ? ' selected' : ''}>${C.esc(n)}</option>`).join('')}</select>`;
      const media = (m) => {
        const url = links[m.media_url] || (/^https:/.test(m.media_url || '') ? m.media_url : '');
        return url ? ` <a href="${C.esc(url)}" target="_blank" rel="noopener">open ${C.esc(m.msg_type || 'file')}</a>` : '';
      };
      const state = (m) => m.status === 'failed' ? C.status('Failed', 'bad')
        : m.direction === 'out' ? C.status(m.delivery_status || 'sent', 'info')
        : m.status === 'unanswered' ? C.status('Unanswered', 'wait') : C.status('Answered', 'ok');
      el.innerHTML = C.pageHead(page.title, 'Newest first. Last 200 messages.', '<button class="btn" id="rf">Refresh</button>', page.group)
        + `<div class="tabs-top">${tabs(0)}</div>`
        + C.kpis([
          { label: 'Messages shown', value: C.num(data.length) },
          { label: 'Inbound', value: C.num(data.filter((m) => m.direction === 'in').length) },
          { label: 'Outbound', value: C.num(data.filter((m) => m.direction === 'out').length) },
          { label: 'Unanswered', value: C.num(data.filter((m) => m.direction === 'in' && m.status === 'unanswered').length), tone: 'wait' },
        ])
        + C.panel('Messages', `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">${C.seg(CH.map((c) => CH_NAME[c]), CH.indexOf(channel))}${sel}</div>`
          + C.table({
            empty: 'No messages yet',
            rows: data,
            columns: [
              { label: 'Time', html: (m) => C.esc(C.date(m.sent_at)) },
              { label: 'Channel', hideMobile: true, html: (m) => C.esc(CH_NAME[m.channel] || m.channel) },
              { label: 'Customer', html: (m) => `<span dir="auto">${C.esc(who(m))}</span>` },
              { label: 'Direction', hideMobile: true, html: (m) => C.status(m.direction === 'in' ? 'In' : 'Out', m.direction === 'in' ? 'info' : 'ok') },
              { label: 'Message', html: (m) => `<span dir="auto">${C.esc(m.body || (m.msg_type ? `[${m.msg_type}]` : ''))}</span>${media(m)}${m.ad_id ? ` ${C.status('ad ' + m.ad_id, 'info')}` : ''}` },
              { label: 'Status', html: state },
            ],
          }));
      el.querySelector('#rf').onclick = draw;
      el.querySelector('#cu').onchange = (e) => { customer = e.target.value; draw(); };
      el.querySelectorAll('.panel [data-seg]').forEach((b) => { b.onclick = () => { channel = CH[Number(b.dataset.seg)]; customer = ''; draw(); }; });
      wireTabs();
    };
    await draw();
  },
};
