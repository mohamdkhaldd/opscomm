// The details of one campaign (WhatsApp or e-mail): the whole funnel in numbers, then every person and what he did. Used by wa-campaigns.js and email.js.
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '');

export async function campaignDetails(box, { sb, C }, channel, c, back) {
  const wa = channel === 'whatsapp', base = c.delivered || c.sent;
  const steps = [['all', wa ? 'Messages' : 'E-mails', c.total ?? c.sent, ''], ...(wa || c.delivered ? [['delivered', 'Delivered', c.delivered, pct(c.delivered, c.sent)]] : []), ['opened', wa ? 'Read' : 'Opened', wa ? c.read : c.opened, pct(wa ? c.read : c.opened, base)], ['clicked', 'Clicked', c.clicked, pct(c.clicked, base)],
    ...(wa ? [['replied', 'Replied', c.replied, pct(c.replied, base)]] : []), ['ordered', 'Ordered', c.orders, pct(c.orders, base)], ['stopped', wa ? 'Pressed stop' : 'Unsubscribed', wa ? c.stopped : null, wa ? pct(c.stopped, base) : ''], ['failed', 'Did not arrive', c.failed, '']];
  let f = 'all', off = 0;
  const did = (r) => [r.status === 'queued' || r.status === 'sending' ? C.status('Waiting', 'wait') : r.status === 'failed' ? C.status('Did not arrive', 'bad') : r.status === 'skipped' ? C.status('Skipped', 'info') : '', r.total != null ? C.status('Ordered', 'ok') : '', r.stopped_at ? C.status(wa ? 'Pressed stop' : 'Unsubscribed', 'bad') : '', r.replied_at ? C.status('Replied', 'ok') : '', r.clicked_at ? C.status('Clicked', 'info') : '',
    !r.clicked_at && r.opened_at ? C.status(wa ? 'Read' : 'Opened', 'info') : '', !r.opened_at && r.delivered_at ? C.status('Delivered', 'info') : '', r.status === 'sent' && !r.delivered_at && !r.opened_at ? C.status('Sent', 'info') : ''].filter(Boolean).join(' ');
  const draw = async () => {
    box.innerHTML = C.panel('', `<div class="wa-line"><div><h2 style="font-size:17px;margin:0" data-raw dir="auto">${C.esc(c.name)}</h2><div class="sub">${c.started_at ? `Started ${C.esc(C.date(c.started_at))}` : ''}</div></div><span></span><button class="btn" data-back>Back to the campaigns</button></div>
      <div class="em-num" style="margin-top:14px">${[['Orders', C.num(c.orders)], ['Sales', C.money(c.sales)], ...(c.received != null ? [['Of it, delivered orders', `${C.num(c.received)} · ${C.money(c.received_sales)}`]] : []), ...(c.cost != null ? [['Messages cost', C.money(c.cost)], ['Sales for each pound spent', c.cost ? (c.sales / c.cost).toFixed(1) : '-']] : [])].map(([k, v]) => `<div><div class="sub">${k}</div><b data-raw>${v}</b></div>`).join('')}</div>
      <p class="sub">${channel === 'shopify' ? 'An order counts if the customer opened or clicked the e-mail and ordered within 5 days after the day it was sent.' : wa ? 'An order counts if the customer ordered within 5 days after the message arrived. If he got two campaigns, it counts for the last one.' : 'An order counts if the customer ordered within 5 days after he opened the e-mail or pressed its link. If he opened two campaigns, it counts for the last one.'}</p>
      <div class="wa-chips">${steps.map(([k, t, n, p]) => `<button class="btn ${f === k ? 'primary' : ''}" data-step="${k}" aria-pressed="${f === k}">${t}${n == null ? '' : ` <b data-raw>${C.num(n)}${p ? ` · ${p}` : ''}</b>`}</button>`).join('')}</div>`) + `<div data-list>${C.loading()}</div>`;
    const r = await sb.rpc('campaign_people', { p_channel: channel, p_id: c.id, p_filter: f, p_offset: off }), list = box.querySelector('[data-list]'); if (!list) return;
    if (r.error) { list.innerHTML = C.errorBox('Could not load the list', r.error.message); return; }
    list.innerHTML = C.panel('People', C.table({ empty: 'Nobody here yet', rows: r.data.rows, columns: [
      { label: 'Customer', html: (x) => `<span data-raw dir="auto">${C.esc(x.name || '')}</span><div><small data-raw dir="ltr">${C.esc(x.to)}</small></div>` },
      { label: 'What happened', html: (x) => did(x) + (x.error && x.status !== 'sent' ? `<div><small dir="auto">${C.esc(x.error)}</small></div>` : '') },
      { label: 'Order', html: (x) => (x.total != null ? `<span data-raw>${C.esc(x.names || '')}</span><div><b data-raw>${C.money(x.total)}</b> ${x.received ? C.status('Delivered', 'ok') : ''}</div>` : '') },
      { label: 'Sent', hideMobile: true, html: (x) => (x.sent_at ? C.esc(C.date(x.sent_at)) : '') }] })
      + (r.data.total > 50 ? `<div class="wa-act">${off ? '<button class="btn" data-go="-50">Previous</button>' : ''}<span class="sub" data-raw>${C.num(off + 1)} - ${C.num(Math.min(off + 50, r.data.total))} / ${C.num(r.data.total)}</span>${off + 50 < r.data.total ? '<button class="btn" data-go="50">Next</button>' : ''}</div>` : ''));
  };
  box.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if ('back' in b.dataset) { back(); return; }
    if (b.dataset.step) { f = b.dataset.step; off = 0; draw(); } else if (b.dataset.go) { off += Number(b.dataset.go); draw(); }
  };
  await draw();
}
