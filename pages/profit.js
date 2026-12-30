// Page "profit" (S19): what every order, product, region and month really earned after all costs.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const RANGES = [['This month', 1], ['3 months', 3], ['6 months', 6], ['12 months', 12], ['All', 0]];
const CH = { website: 'Website', whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram', comment: 'Comment' };
const UP = { accepted: 'Accepted the add-on', offered_refused: 'Offered, refused', not_offered: 'Not offered' };
const PAGE = 50;
const add = (rows, k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : '—');
const cairoMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
const back = (n) => { const [y, m] = cairoMonth().split('-').map(Number); return new Date(Date.UTC(y, m - n, 1)).toISOString().slice(0, 10); };
const monthName = (d) => new Intl.DateTimeFormat(document.documentElement.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(d));
const group = (rows, key) => { const m = new Map(); for (const r of rows) { if (!m.has(r[key])) m.set(r[key], []); m.get(r[key]).push(r); } return [...m.values()]; };

async function all(q) {
  const out = [];
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await q().range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

export default {
  async render(el, ctx) {
    const { sb, C, page, isAdmin } = ctx;
    const st = (ctx.state.profit ||= { range: 2, psort: 'low', allp: false, q: '', only: '', shown: PAGE, rshown: 10, rall: false, rq: '' });
    const run = (st.run = (st.run || 0) + 1); // a newer click wins over a slower older load
    const head = (x = '') => C.pageHead(page.title, 'What is really left from every order after goods, Bosta, packaging and returns. Ads come off the month, not the single order.',
      '<a class="btn" href="#/settings">Costs & ads</a>' + (isAdmin ? ' <button class="btn" id="rf">Recalculate now</button>' : ''), page.group) + `<div style="margin-bottom:12px">${C.seg(RANGES.map((r) => r[0]), st.range)}</div><div id="rf-msg" class="sub" hidden></div>` + x;
    const wire = () => {
      el.querySelectorAll('[data-seg]').forEach((b) => { b.onclick = () => { st.range = Number(b.dataset.seg); st.shown = PAGE; this.render(el, ctx); }; });
      const b = el.querySelector('#rf');
      if (b) b.onclick = async () => {
        const m = el.querySelector('#rf-msg');
        b.disabled = true; m.hidden = false; m.textContent = 'Recalculating every order…';
        const { error } = await sb.rpc('s19_run', { p_alerts: false });
        if (error) { b.disabled = false; m.innerHTML = `<span class="tone-bad">${C.esc(error.message)}</span>`; return; }
        this.render(el, ctx);
      };
    };
    el.innerHTML = head(C.loading()); wire();

    const n = RANGES[st.range][1], since = n ? back(n) : '2000-01-01';
    const ordersQuery = () => {
      let q = sb.from('v_s19_orders').select('order_id,order_name,created_at,governorate,channel,status,outcome,revenue,cogs,packaging,shipping_charged,shipping_cost,cod_fee,gateway_fee,return_loss,expected_profit,actual_profit,profit', { count: 'exact' })
        .gte('month', since).order('created_at', { ascending: false }).order('order_id');
      if (st.q) q = q.ilike('order_name', `%${st.q.replace(/[%_\\]/g, '')}%`);
      if (st.only === 'loss') q = q.lt('profit', 0);
      if (st.only === 'returned') q = q.eq('outcome', 'returned');
      if (st.only === 'expected') q = q.eq('status', 'expected');
      return q.range(0, st.shown - 1);
    };
    const returnsQuery = () => { let q = sb.from('v_s19_returns').select('*', { count: 'exact' }).gte('month', since); if (!st.rall) q = q.eq('checked', false); if (st.rq) q = q.ilike('order_name', `%${st.rq.replace(/[%_\\]/g, '')}%`); return q.order('completed_at', { ascending: false }).order('order_id').range(0, st.rshown - 1); };
    let months, prod, reg, chan, ups, alerts, ord, last, rets;
    try {
      const one = (p) => p.then((r) => { if (r.error) throw r.error; return r.data; });
      [months, prod, reg, chan, ups, alerts, ord, last, rets] = await Promise.all([
        one(sb.from('v_s19_monthly').select('*').gte('month', since).order('month')),
        all(() => sb.from('v_s19_by_product').select('*').gte('month', since).order('month').order('product_id')),
        all(() => sb.from('v_s19_by_region').select('*').gte('month', since).order('month').order('governorate')),
        one(sb.from('v_s19_by_channel').select('*').gte('month', since)),
        one(sb.from('v_s19_upsell').select('*')),
        one(sb.from('s22_alerts').select('title,first_at,details').like('key', 's19:%').is('resolved_at', null).order('first_at', { ascending: false })),
        ordersQuery().then((r) => { if (r.error) throw r.error; return r; }),
        one(sb.from('s19_order_profit').select('computed_at').order('computed_at', { ascending: false }).limit(1)),
        returnsQuery().then((r) => { if (r.error) throw r.error; return r; }),
      ]);
    } catch (e) { if (run === st.run) { el.innerHTML = head(C.errorBox('Could not load the profit page', e.message || String(e))); wire(); } return; }
    if (run !== st.run) return;

    const m0 = (v) => (v === null || v === undefined ? '—' : C.num(Math.round(Number(v))));
    const pm = (v) => (v === null || v === undefined ? '—' : `<b class="${Number(v) < 0 ? 'tone-bad' : ''}">${m0(v)}</b>`);
    const contribution = add(months, 'contribution_profit'), fixed = add(months, 'fixed_costs'), adsPaid = add(months, 'ads_paid'), net = contribution - fixed - adsPaid;
    const orders = add(months, 'orders'), open = add(months, 'open_orders'), avg = orders ? contribution / orders : 0;
    const shipRes = add(months, 'shipping_charged') - add(months, 'shipping_cost');
    const perMonth = months.length ? (fixed + adsPaid) / months.length : 0;

    // ads per order: only months that have ad payments, so months without entries do not pull the average down
    const adM = months.filter((r) => Number(r.ads_paid) > 0), adO = add(adM, 'orders') + add(adM, 'open_orders'), adD = add(adM, 'delivered'), cpo = adO ? add(adM, 'ads_paid') / adO : null;
    const closedM = add(adM, 'orders'), leftAfter = cpo !== null && closedM ? add(adM, 'contribution_profit') / closedM - cpo : null;
    const kp = C.kpis([
      { label: 'Profit from orders', value: C.money(contribution), hero: true, note: `${C.num(orders)} closed orders`, spark: months.map((r) => Math.max(0, Number(r.contribution_profit))) },
      { label: 'Fixed costs', value: C.money(fixed), note: 'rent, salaries and other monthly costs' },
      { label: 'Ads paid', value: C.money(adsPaid), note: adsPaid ? 'from your ad payments' : 'no payments written yet' },
      { label: 'Ads cost per order', value: cpo === null ? '—' : C.money(cpo), note: cpo === null ? 'write your ad payments first' : `${adD ? C.money(add(adM, 'ads_paid') / adD) + ' per delivered order' : 'nothing delivered yet'}` },
      { label: 'Left per order after ads', value: leftAfter === null ? '—' : C.money(leftAfter), tone: leftAfter === null ? 'info' : leftAfter < 0 ? 'bad' : 'ok', note: 'before fixed costs' },
      { label: 'Net profit', value: C.money(net), tone: net < 0 ? 'bad' : 'ok', note: 'after ads and fixed costs' },
      { label: 'Profit per order', value: C.money(avg), note: 'returned orders included' },
      { label: 'Shipping result', value: C.money(shipRes), tone: shipRes < 0 ? 'bad' : 'ok', note: 'paid by customers minus paid to Bosta' },
      { label: 'Break-even', value: avg > 0 ? C.num(Math.ceil(perMonth / avg)) : '—', unit: avg > 0 ? ' orders / month' : '', note: 'to cover fixed costs and ads' },
      { label: 'Still open', value: C.num(open), tone: 'wait', note: `expected ${C.money(add(months, 'open_expected_profit'))} if delivered` },
    ]);

    const warn = alerts.length ? C.panel('Losing money now', C.feed(alerts.map((a) => ({ tone: 'bad', when: C.date(a.first_at, false),
      text: `**${a.title}** ${(a.details || []).slice(0, 5).map((d) => `${d.product || d.governorate || d.day} (${m0(d.profit ?? d.prof)} EGP)`).join(', ')}` })))) : '';

    const where = [
      ['Collected from customers', add(months, 'revenue')], ['Cost of goods', -add(months, 'cogs')], ['Bosta fees', -add(months, 'shipping_cost')],
      ['Packaging', -add(months, 'packaging')], ['Card gateway fees', -add(months, 'gateway_fees')], ['Damaged or missing returns', -add(months, 'return_loss')],
      ...(add(months, 'ad_share') ? [['Ads linked to orders', -add(months, 'ad_share')]] : []), ['Profit from orders', contribution], ['Ads you paid', -adsPaid], ['Fixed costs', -fixed], ['Net profit', net],
    ];
    const wherePanel = C.panel('Where the money goes', C.table({ rows: where, columns: [
      { label: '', html: (r) => (/profit/i.test(r[0]) ? `<b>${r[0]}</b>` : r[0]) },
      { label: 'EGP', num: true, html: (r) => (/profit/i.test(r[0]) ? pm(r[1]) : m0(r[1] || 0)) },
    ] }), 'Closed orders only');

    const monthPanel = C.panel('By month', C.table({ rows: [...months].reverse(), columns: [
      { label: 'Month', html: (r) => `<b>${monthName(r.month)}</b>` },
      { label: 'Orders', num: true, html: (r) => m0(r.orders) },
      { label: 'Returned', num: true, hideMobile: true, html: (r) => pct(r.returned, r.orders) },
      { label: 'Collected', num: true, hideMobile: true, html: (r) => m0(r.revenue) },
      { label: 'Shipping result', num: true, hideMobile: true, html: (r) => pm(r.shipping_charged - r.shipping_cost) },
      { label: 'Order profit', num: true, html: (r) => pm(r.contribution_profit) },
      { label: 'Ads', num: true, hideMobile: true, html: (r) => m0(r.ads_paid) },
      { label: 'Ads / order', num: true, hideMobile: true, html: (r) => (Number(r.ads_paid) && r.orders + r.open_orders ? m0(r.ads_paid / (r.orders + r.open_orders)) : '—') },
      { label: 'Fixed', num: true, hideMobile: true, html: (r) => m0(r.fixed_costs) },
      { label: 'Net', num: true, html: (r) => pm(r.net_profit) },
      { label: 'Break-even orders', num: true, hideMobile: true, html: (r) => m0(r.break_even_orders) },
      { label: 'Open', num: true, hideMobile: true, html: (r) => m0(r.open_orders) },
    ] }), 'Month the order was placed');

    const P = group(prod, 'product_id').map((g) => { const rev = add(g, 'revenue'), p = add(g, 'profit'); return { product: g[0].product, units: add(g, 'units'), ret: add(g, 'returned_units'), rev, cogs: add(g, 'cogs'), ship: add(g, 'shipping_result'), p, margin: rev ? p / rev : null }; });
    P.sort((a, b) => (st.psort === 'low' ? 1 : -1) * ((a.margin ?? -9) - (b.margin ?? -9)));
    const prodPanel = C.panel(`Products (${P.filter((r) => r.p < 0).length} losing money)`, `<div style="margin-bottom:10px"><button class="btn" id="psort">${st.psort === 'low' ? 'Show best first' : 'Show worst first'}</button></div>` + C.table({ rows: st.allp ? P : P.slice(0, 12), empty: 'No closed orders in this period', columns: [
      { label: 'Product', html: (r) => `<span dir="auto">${C.esc(r.product)}</span>` },
      { label: 'Sold', num: true, hideMobile: true, html: (r) => m0(r.units - r.ret) },
      { label: 'Returned', num: true, hideMobile: true, html: (r) => m0(r.ret) },
      { label: 'Sales', num: true, hideMobile: true, html: (r) => m0(r.rev) },
      { label: 'Margin on goods', num: true, hideMobile: true, html: (r) => pct(r.rev - r.cogs, r.rev) },
      { label: 'Shipping result', num: true, hideMobile: true, html: (r) => pm(r.ship) },
      { label: 'Profit', num: true, html: (r) => pm(r.p) },
      { label: 'Real margin', num: true, html: (r) => `<span class="${r.p < 0 ? 'tone-bad' : ''}">${pct(r.p, r.rev)}</span>` },
    ] }) + (P.length > 12 ? `<div style="margin-top:10px"><button class="btn" id="allp">${st.allp ? 'Show fewer' : `Show all ${P.length}`}</button></div>` : ''),
      'Shared costs are split by each product’s part of the order');

    const R = group(reg, 'governorate').map((g) => { const o = add(g, 'orders'), p = add(g, 'profit'); return { g: g[0].governorate, o, d: add(g, 'delivered'), ship: add(g, 'shipping_result'), rc: add(g, 'returns_cost'), p, ppo: p / o }; }).sort((a, b) => a.ppo - b.ppo);
    const regPanel = C.panel(`Regions (${R.filter((r) => r.p < 0).length} losing money)`, C.table({ rows: R, empty: 'No closed orders in this period', columns: [
      { label: 'Governorate', html: (r) => C.esc(r.g) },
      { label: 'Orders', num: true, html: (r) => m0(r.o) },
      { label: 'Delivered', num: true, html: (r) => pct(r.d, r.o) },
      { label: 'Shipping result', num: true, hideMobile: true, html: (r) => pm(r.ship) },
      { label: 'Lost on returns', num: true, hideMobile: true, html: (r) => m0(r.rc) },
      { label: 'Profit', num: true, hideMobile: true, html: (r) => pm(r.p) },
      { label: 'Per order', num: true, html: (r) => pm(r.ppo) },
    ] }), 'Worst first, by profit per order');

    const K = group(chan, 'channel').map((g) => ({ c: CH[g[0].channel] || g[0].channel, o: add(g, 'orders'), ret: add(g, 'returned'), p: add(g, 'profit') })).sort((a, b) => b.p - a.p);
    const chanPanel = C.panel('Sales channels', C.table({ rows: K, empty: 'No closed orders in this period', columns: [
      { label: 'Channel', html: (r) => C.esc(r.c) }, { label: 'Orders', num: true, html: (r) => m0(r.o) },
      { label: 'Returned', num: true, hideMobile: true, html: (r) => pct(r.ret, r.o) }, { label: 'Profit', num: true, html: (r) => pm(r.p) },
      { label: 'Per order', num: true, html: (r) => pm(r.p / r.o) },
    ] }));
    const upPanel = C.panel('Add-on offer in chat (to reach free shipping)', C.table({ rows: Object.keys(UP).map((k) => ups.find((u) => u.upsell === k)).filter(Boolean), empty: 'No chat orders yet', columns: [
      { label: 'Offer', html: (r) => UP[r.upsell] }, { label: 'Orders', num: true, html: (r) => m0(r.orders) },
      { label: 'Avg order', num: true, hideMobile: true, html: (r) => m0(r.avg_order) }, { label: 'Avg shipping result', num: true, hideMobile: true, html: (r) => pm(r.avg_shipping_result) },
      { label: 'Avg profit', num: true, html: (r) => pm(r.avg_profit) },
    ] }), 'Chat orders, all time');

    const cnt = (r, l, k) => ((r.check_items || []).find((x) => x.line === l) || {})[k] || '';
    const retPanel = C.panel(`Returned orders: what came back? (${C.num(rets.count)} ${st.rall ? 'in total' : 'to check'})`, `<div class="sub" style="margin-bottom:10px">Everything fine: you lose shipping and the box only. Damaged or missing pieces: their cost is added to the loss.</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px"><input class="input" id="rq" type="search" placeholder="Order #" value="${C.esc(st.rq)}" style="max-width:150px"><button class="btn" id="rall">${st.rall ? 'Only not checked' : 'Show checked ones too'}</button></div>` + C.table({ rows: rets.data, empty: 'No returned orders here', columns: [
      { label: 'Order', html: (r) => `<b>${C.esc(r.order_name)}</b><div class="sub">${C.esc(C.date(r.completed_at, false))}</div>` },
      { label: 'How many of each came back', html: (r) => (r.items || []).map((i, l) => { const q = Number(i.quantity), sent = r.checked, d = Number(cnt(r, l, 'damaged') || 0), m = Number(cnt(r, l, 'missing') || 0);
        const title = `<div dir="auto" style="margin-bottom:4px">${C.esc(i.title)} <b>× ${C.num(q)}</b></div>`;
        // one piece: just pick. More: three counts that can never pass what was ordered.
        if (q === 1) { const now = !sent ? '' : d ? 'damaged' : m ? 'missing' : 'fine';
          return `<div style="padding:6px 0">${title}<div class="seg" role="radiogroup" data-one="${r.order_id}" data-l="${l}" data-val="${now}">${[['fine', 'Fine'], ['damaged', 'Damaged'], ['missing', 'Missing']].map(([k, t]) => `<button type="button" role="radio" aria-checked="${k === now}" class="${k === now ? 'on' : ''}" data-pick="${k}">${t}</button>`).join('')}</div></div>`; }
        const box = (w, v, t) => `<label style="display:inline-flex;gap:5px;align-items:center" class="sub">${t}<input class="input" type="text" inputmode="numeric" maxlength="4" data-ret="${r.order_id}" data-l="${l}" data-w="${w}" data-q="${q}" value="${v}" style="width:58px"></label>`;
        return `<div style="padding:6px 0">${title}<div style="display:flex;gap:12px;flex-wrap:wrap">${box('fine', sent ? q - d - m : '', 'Fine')}${box('damaged', sent ? d : '', 'Damaged')}${box('missing', sent ? m : '', 'Missing')}</div><div class="sub" data-left="${r.order_id}|${l}"></div></div>`; }).join('') },
      { label: 'Bosta + box', num: true, hideMobile: true, html: (r) => m0(Number(r.shipping_cost) + Number(r.packaging)) },
      { label: 'Goods lost', num: true, hideMobile: true, html: (r) => m0(r.return_loss) },
      { label: 'This order cost you', num: true, html: (r) => pm(r.actual_profit) },
      { label: '', html: (r) => `${r.checked ? C.status('Checked', 'ok') + '<br>' : ''}<button class="btn" data-ret-ok="${r.order_id}">All fine</button> <button class="btn primary" data-ret-save="${r.order_id}">Save</button>${r.checked ? ` <button class="btn" data-ret-undo="${r.order_id}">Undo</button>` : ''}<div class="sub" data-ret-msg="${r.order_id}"></div>` },
    ] }) + (rets.count > rets.data.length ? `<div style="margin-top:10px"><button class="btn" id="rmore">Show more (${C.num(rets.count - rets.data.length)} left)</button></div>` : ''), 'Not checked yet = counted as all fine');

    const opt = [['', 'All orders'], ['loss', 'Losing money'], ['returned', 'Returned'], ['expected', 'Not closed yet']];
    const ordPanel = C.panel('Every order', `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px"><select class="input" id="only" style="max-width:190px">${opt.map(([v, l]) => `<option value="${v}"${v === st.only ? ' selected' : ''}>${l}</option>`).join('')}</select><input class="input" id="oq" type="search" placeholder="Order #" value="${C.esc(st.q)}" style="max-width:150px"></div>` + C.table({ rows: ord.data, empty: 'No orders for this filter', columns: [
      { label: 'Order', html: (r) => `<b>${C.esc(r.order_name)}</b>` },
      { label: 'Placed', hideMobile: true, html: (r) => C.esc(C.date(r.created_at, false)) },
      { label: 'Region', hideMobile: true, html: (r) => C.esc(r.governorate) },
      { label: 'Collected', num: true, hideMobile: true, html: (r) => m0(r.revenue) },
      { label: 'Goods', num: true, hideMobile: true, html: (r) => m0(r.cogs) },
      { label: 'Bosta', num: true, hideMobile: true, html: (r) => m0(Number(r.shipping_cost) + Number(r.cod_fee)) },
      { label: 'Packaging', num: true, hideMobile: true, html: (r) => m0(r.packaging) },
      { label: 'Expected', num: true, hideMobile: true, html: (r) => m0(r.expected_profit) },
      { label: 'Actual', num: true, html: (r) => pm(r.actual_profit) },
      { label: '', html: (r) => (r.status === 'expected' ? C.status('Not closed yet', 'wait') : r.outcome === 'returned' ? C.status('Returned', 'bad') : C.status('Delivered', 'ok')) },
    ] }) + (ord.count > ord.data.length ? `<div style="margin-top:10px"><button class="btn" id="more">Show more (${C.num(ord.count - ord.data.length)} left)</button></div>` : ''),
      'Expected = at order time. Actual = after the Bosta sheet.');

    const chart = C.panel('Order profit by month', C.barChart(months.map((r) => Math.max(0, Math.round(r.contribution_profit))), months.map((r) => monthName(r.month))), last.length ? `Updated ${C.esc(C.date(last[0].computed_at))}` : '');
    el.innerHTML = head(kp + warn + chart + wherePanel + monthPanel + prodPanel + regPanel + chanPanel + upPanel + retPanel + ordPanel);
    wire();
    const on = (id, ev, fn) => { const x = el.querySelector(id); if (x) x[ev] = fn; };
    const redo = () => { const y = window.scrollY; this.render(el, ctx).then(() => window.scrollTo(0, y)); };
    on('#psort', 'onclick', () => { st.psort = st.psort === 'low' ? 'high' : 'low'; redo(); });
    on('#allp', 'onclick', () => { st.allp = !st.allp; redo(); });
    on('#only', 'onchange', (e) => { st.only = e.target.value; st.shown = PAGE; redo(); });
    on('#oq', 'onkeydown', (e) => { if (e.key === 'Enter') { st.q = e.target.value.trim(); st.shown = PAGE; redo(); } });
    on('#rall', 'onclick', () => { st.rall = !st.rall; st.rshown = 10; redo(); });
    on('#rmore', 'onclick', () => { st.rshown += 20; redo(); });
    on('#rq', 'onkeydown', (e) => { if (e.key === 'Enter') { st.rq = e.target.value.trim(); st.rshown = 10; redo(); } });
    const saveRet = async (id, items) => {
      const msg = el.querySelector(`[data-ret-msg="${id}"]`); msg.className = 'sub'; msg.textContent = 'Saving…';
      const { error } = await sb.rpc('s19_save_return', { p_order: id, p_items: items });
      if (error) { msg.className = 'sub tone-bad'; msg.textContent = error.message; return; }
      redo();
    };
    el.querySelectorAll('[data-ret-ok]').forEach((b) => { b.onclick = () => saveRet(b.dataset.retOk, []); });
    el.querySelectorAll('[data-ret-undo]').forEach((b) => { b.onclick = () => saveRet(b.dataset.retUndo, null); });
    const lines = (id) => { const m = {}; el.querySelectorAll(`input[data-ret="${id}"]`).forEach((i) => { (m[i.dataset.l] ||= { q: Number(i.dataset.q) })[i.dataset.w] = i; }); return m; };
    el.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => {
      const g = b.parentElement; g.dataset.val = b.dataset.pick;
      g.querySelectorAll('[data-pick]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
    }; });
    // a count can never pass what is left of the ordered quantity; Fine follows Damaged and Missing by itself
    el.querySelectorAll('input[data-ret]').forEach((i) => { i.oninput = () => {
      const x = lines(i.dataset.ret)[i.dataset.l], n = (k) => Number(x[k].value || 0), raw = i.value.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
      const max = x.q - (i.dataset.w === 'damaged' ? n('missing') : i.dataset.w === 'missing' ? n('damaged') : n('damaged') + n('missing'));
      i.value = raw === '' ? '' : Math.min(Number(raw), max);
      if (i.dataset.w !== 'fine') x.fine.value = x.q - n('damaged') - n('missing');
      const left = x.q - n('fine') - n('damaged') - n('missing');
      el.querySelector(`[data-left="${i.dataset.ret}|${i.dataset.l}"]`).textContent = left ? `${left} left: damaged or missing?` : '';
    }; });
    el.querySelectorAll('[data-ret-save]').forEach((b) => { b.onclick = () => {
      const id = b.dataset.retSave, msg = el.querySelector(`[data-ret-msg="${id}"]`), items = [];
      const stop = (t) => { msg.className = 'sub tone-bad'; msg.textContent = t; };
      for (const g of el.querySelectorAll(`[data-one="${id}"]`)) {
        if (!g.dataset.val) return stop('Choose for every product, or press All fine');
        items.push({ line: Number(g.dataset.l), fine: 0, damaged: 0, missing: 0, [g.dataset.val]: 1 });
      }
      for (const [l, x] of Object.entries(lines(id))) {
        const it = { line: Number(l), fine: Number(x.fine.value || 0), damaged: Number(x.damaged.value || 0), missing: Number(x.missing.value || 0) };
        if (it.fine + it.damaged + it.missing !== x.q) { x.fine.focus(); return stop(`Tell what happened to all ${x.q} pieces, or press All fine`); }
        items.push(it);
      }
      saveRet(id, items.sort((a, c) => a.line - c.line));
    }; });
    on('#more', 'onclick', () => { st.shown += PAGE; redo(); });
  },
};
