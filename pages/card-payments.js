// Page "card-payments" (S18): orders customers paid by card on the website. They are not Bosta cash, so they are kept apart from COD reconciliation.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const sum = (rows, k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const monthStart = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1); };
const monthEnd = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 1); };

async function fetchAll(q) {
  const out = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await q().range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

export default {
  async render(el, ctx) {
    const { sb, C, page } = ctx;
    const st = (ctx.state.cardpay ||= { from: thisMonth(), to: thisMonth(), q: '' });
    const head = (x = '') => C.pageHead(page.title, 'Orders paid by card on the website. The money comes from the payment gateway, not from Bosta.',
      '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    const wire = () => { const b = el.querySelector('#rf'); if (b) b.onclick = () => this.render(el, ctx); };
    el.innerHTML = head(C.loading()); wire();
    if (st.from && st.to && st.from > st.to) [st.from, st.to] = [st.to, st.from];
    const since = st.from ? monthStart(st.from).toISOString() : null;
    const until = st.to ? monthEnd(st.to).toISOString() : null;
    let rows;
    try {
      rows = await fetchAll(() => {
        let q = sb.from('v_s18_order_payments').select('*').gt('amount_prepaid_site', 0).order('delivered_at', { ascending: false, nullsFirst: false });
        if (since) q = q.gte('delivered_at', since);
        if (until) q = q.lt('delivered_at', until);
        return q;
      });
      const known = new Set((await fetchAll(() => sb.from('s18_cycle_rows').select('order_name'))).map((x) => x.order_name));
      rows = rows.filter((r) => known.has(r.order_name)); // only orders in an imported Bosta sheet
    } catch (e) { el.innerHTML = head(C.errorBox('Could not load card payments', e.message || String(e))); wire(); return; }

    const view = rows.filter((r) => !st.q || String(r.order_name).toLowerCase().includes(st.q.toLowerCase()));
    const money0 = (n) => (n === null || n === undefined ? '—' : C.num(Math.round(Number(n))));
    const kp = C.kpis([
      { label: 'Paid by card', value: C.money(sum(view, 'amount_prepaid_site')), hero: true, note: `${view.length} orders` },
      { label: 'Gateway fees', value: C.money(sum(view, 'gateway_fees')), note: 'taken by the gateway' },
      { label: 'Bosta shipping', value: C.money(sum(view, 'bosta_fees')), note: 'shipping + VAT' },
      { label: 'Packaging', value: C.money(sum(view, 'packaging')), note: 'boxes for these orders' },
      { label: 'Ad spend', value: C.money(sum(view.filter((r) => r.ad_known), 'ad_cost')) },
      { label: 'Profit', value: C.money(sum(view.filter((r) => r.profit !== null), 'profit')), note: 'after all order costs' },
    ]);
    const filters = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 12px">
        <span class="sub">From</span><input class="input" type="month" id="f-from" value="${st.from}" style="max-width:160px">
        <span class="sub">to</span><input class="input" type="month" id="f-to" value="${st.to}" style="max-width:160px">
        <button class="btn" id="m-all">All time</button>
        <input class="input" id="f-q" type="search" placeholder="Order #" value="${C.esc(st.q)}" style="max-width:130px"></div>`;
    const tbl = C.table({
      empty: 'No card orders in this period',
      rows: view,
      columns: [
        { label: 'Order', html: (r) => `<b>${C.esc(r.order_name)}</b>` },
        { label: 'Delivered', hideMobile: true, html: (r) => C.esc(r.delivered_at ? C.date(r.delivered_at, false) : '—') },
        { label: 'Paid by card', num: true, html: (r) => money0(r.amount_prepaid_site) },
        { label: 'Gateway fees', num: true, hideMobile: true, html: (r) => money0(r.gateway_fees) },
        { label: 'Bosta shipping', num: true, hideMobile: true, html: (r) => money0(r.bosta_fees) },
        { label: 'Product cost', num: true, hideMobile: true, html: (r) => money0(r.product_cost) },
        { label: 'Packaging', num: true, hideMobile: true, html: (r) => money0(r.packaging) },
        { label: 'Ad', num: true, hideMobile: true, html: (r) => (r.ad_known ? money0(r.ad_cost) : '<span style="opacity:.55">Unknown</span>') },
        { label: 'Profit', num: true, html: (r) => (r.profit === null ? '—' : `<b class="${r.profit < 0 ? 'tone-bad' : ''}">${money0(r.profit)}</b>`) },
      ],
    });
    el.innerHTML = head(kp + C.panel('Every card order', filters + tbl)); wire();
    for (const [id, key] of [['#f-from', 'from'], ['#f-to', 'to']]) { const n = el.querySelector(id); if (n) n.onchange = () => { st[key] = n.value; if (key === 'from' && (!st.to || st.to < n.value)) st.to = n.value; this.render(el, ctx); }; }
    const all = el.querySelector('#m-all'); if (all) all.onclick = () => { st.from = ''; st.to = ''; this.render(el, ctx); };
    const q = el.querySelector('#f-q'); if (q) q.onkeydown = (e) => { if (e.key === 'Enter') { st.q = q.value.trim(); this.render(el, ctx); } };
  },
};
