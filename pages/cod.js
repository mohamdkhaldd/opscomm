// Page "cod" (S18): Bosta cash cycle. Upload the Bosta sheet, see how every order was paid and how much of it is yours, open differences.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/xlsx.mjs';
const PAY = { cod_cash: 'Cash to courier', bosta_card: 'Card at the door', site_prepaid: 'Paid on site', mixed: 'Cash + card at door' };
const STATE = {
  at_bosta: ['At Bosta', 'wait'], in_sheet: ['In sheet, not transferred', 'info'], in_bank: ['Transferred to bank', 'ok'],
  at_gateway: ['At payment gateway', 'info'], returned: ['Returned', 'bad'], not_delivered: ['Not delivered yet', 'info'],
};
const ISSUE = {
  not_in_sheet: 'Delivered, not in any sheet', short_collection: 'Collected less than the order', fee_over_rate: 'Shipping fee above contract',
  duplicate_in_sheets: 'In more than one sheet', no_payment: 'Delivered, no money', prepaid_collected: 'Paid on site, Bosta collected again',
  bank_mismatch: 'Bank transfer differs from sheet', net_mismatch: 'Net does not add up', unknown_order: 'Order not in our store',
  webhook_cod_mismatch: 'Sheet differs from what Bosta reported on delivery',
};
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const monthStart = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1); };
const monthEnd = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 1); };
const prevMonth = () => { const d = new Date(); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const PAGE = 100;
const sum = (rows, k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);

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
    const { sb, C, page, user } = ctx;
    const st = (ctx.state.cod ||= { from: thisMonth(), to: thisMonth(), cycle: '', method: '', state: '', ad: '', q: '', shown: PAGE });
    const head = (x = '') => C.pageHead(page.title, 'How every Bosta order was paid, where the money is now, and what does not match.',
      '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    const wire = () => { const b = el.querySelector('#rf'); if (b) b.onclick = () => this.render(el, ctx); };
    el.innerHTML = head(C.loading()); wire();

    if (st.from && st.to && st.from > st.to) [st.from, st.to] = [st.to, st.from];
    const since = !st.cycle && st.from ? monthStart(st.from).toISOString() : null;
    const until = !st.cycle && st.to ? monthEnd(st.to).toISOString() : null;
    let rows, issues, cycles, atb, days, packRows, packPrices;
    try {
      [rows, issues, cycles, atb, days, packRows, packPrices] = await Promise.all([
        fetchAll(() => { let q = sb.from('v_s18_order_payments').select('*').order('delivered_at', { ascending: false, nullsFirst: false }); if (since) q = q.gte('delivered_at', since); if (until) q = q.lt('delivered_at', until); return q; }),
        sb.from('v_s18_open_issues').select('*').limit(300).then((r) => { if (r.error) throw r.error; return r.data; }),
        sb.from('s18_cash_cycles').select('*').order('transfer_date', { ascending: false, nullsFirst: false }).limit(200).then((r) => { if (r.error) throw r.error; return r.data; }),
        sb.from('v_s18_at_bosta').select('*').single().then((r) => { if (r.error) throw r.error; return r.data; }),
        sb.from('v_s18_transfer_days').select('*').limit(12).then((r) => { if (r.error) throw r.error; return r.data; }),
        fetchAll(() => {
          let q = sb.from('v_s18_order_payments').select('order_name,delivered_at,package_size,packaging').not('delivered_at', 'is', null);
          const lo = st.cycle ? monthStart(prevMonth()) : (st.from ? new Date(Math.min(monthStart(st.from), monthStart(prevMonth()))) : null);
          return lo ? q.gte('delivered_at', lo.toISOString()) : q;
        }),
        sb.from('s18_packaging_prices').select('*').order('valid_from').then((r) => { if (r.error) throw r.error; return r.data; }),
      ]);
    } catch (e) { el.innerHTML = head(C.errorBox('Could not load the cash cycle', e.message || String(e))); wire(); return; }

    // only orders that appear in an imported Bosta sheet are shown
    let known;
    try { known = new Set((await fetchAll(() => sb.from('s18_cycle_rows').select('order_name'))).map((x) => x.order_name)); }
    catch (e) { el.innerHTML = head(C.errorBox('Could not load the imported sheets', e.message || String(e))); wire(); return; }
    rows = rows.filter((r) => known.has(r.order_name));
    packRows = packRows.filter((r) => known.has(r.order_name));
    rows = rows.filter((r) => !(Number(r.amount_prepaid_site) > 0)); // site-paid (card) orders live on the Card payments page
    const inRange = (c) => !st.from ? true : (c.transfer_date && c.transfer_date >= ymd(monthStart(st.from)) && (!st.to || c.transfer_date < ymd(monthEnd(st.to))));
    const received = cycles.filter(inRange);
    let cyc = null;
    if (st.cycle) {
      cyc = cycles.find((c) => String(c.id) === String(st.cycle)) || null;
      if (!cyc) st.cycle = '';
      else {
        const rr = await sb.from('s18_cycle_rows').select('order_name').eq('cycle_id', cyc.id).limit(5000);
        if (rr.error) { el.innerHTML = head(C.errorBox('Could not load this sheet', rr.error.message)); wire(); return; }
        const names = new Set(rr.data.map((x) => x.order_name));
        rows = rows.filter((r) => names.has(r.order_name));
        issues = issues.filter((i) => String(i.cycle_id) === String(cyc.id) || names.has(i.order_name));
      }
    }
    const delivered = rows.filter((r) => r.money_state !== 'not_delivered');
    const noAd = delivered.filter((r) => !r.ad_known && r.profit !== null).length;
    const avgDays = days.length ? (days.reduce((a, d) => a + Number(d.avg_days || 0) * d.shipments, 0) / days.reduce((a, d) => a + d.shipments, 0)) : null;
    const ads = [...new Set(rows.map((r) => r.ad_name).filter(Boolean))].sort();
    const sel = (id, opts, cur, all, w = 200) => `<select class="input" id="${id}" style="max-width:${w}px"><option value="">${C.esc(all)}</option>${opts.map(([v, l]) => `<option value="${C.esc(v)}"${v === cur ? ' selected' : ''}>${C.esc(l)}</option>`).join('')}</select>`;

    const view = rows.filter((r) => (!st.method || r.payment_method === st.method) && (!st.state || r.money_state === st.state)
      && (!st.ad || r.ad_name === st.ad) && (!st.q || String(r.order_name).toLowerCase().includes(st.q.toLowerCase())));
    const money0 = (n) => (n === null || n === undefined ? '—' : C.num(Math.round(Number(n))));
    const dim = (t) => `<span style="opacity:.55">${t}</span>`;

    const upload = C.panel('Upload the Bosta sheet', `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <label>Sheet (.xlsx)<br><input class="input" type="file" id="up-file" accept=".xlsx"></label>
        <label>Bank transfer (EGP)<br><input class="input" type="number" step="0.01" id="up-bank" placeholder="Amount that reached the bank" style="max-width:220px"></label>
        <label>Transfer date<br><input class="input" type="date" id="up-date" style="max-width:170px"></label>
        <button class="btn" id="up-go">Import</button></div>
        <div id="up-msg" class="sub" hidden></div>`,
      'A sheet or an order that was already received is refused. Delete a sheet to upload it again.');

    const kp = C.kpis([
      ...(cyc ? [] : [{ label: 'Received from Bosta', value: C.money(received.reduce((a, c) => a + Number(c.bank_amount || 0), 0)), hero: true, note: `${received.length} transfer${received.length === 1 ? '' : 's'}` }]),
      { label: 'Orders', value: C.num(delivered.length), note: `${delivered.filter((r) => r.money_state === 'returned').length} returned` },
      { label: 'Cash to courier', value: C.money(cyc ? cyc.total_cod : sum(delivered, 'amount_cash')), note: cyc ? 'whole sheet' : 'collected in cash' },
      { label: 'Card at the door', value: C.money(cyc ? cyc.total_online : sum(delivered, 'amount_card_at_door')), note: cyc ? 'whole sheet' : 'card paid to courier' },
      { label: 'Bosta fees', value: C.money(cyc ? Number(cyc.total_fees) + Number(cyc.bosta_credits) : sum(delivered, 'bosta_fees')), note: cyc ? 'whole sheet, incl. credits' : 'shipping + VAT' },
      { label: 'Ad spend', value: C.money(sum(delivered.filter((r) => r.ad_known), 'ad_cost')), note: `${noAd} without a known ad` },
      { label: 'Net received', value: C.money(cyc ? cyc.net_expected : sum(delivered.filter((r) => r.net !== null), 'net')), tone: 'ok', note: cyc ? 'whole sheet' : 'after Bosta fees' },
      { label: 'Profit', value: C.money(sum(delivered.filter((r) => r.profit !== null), 'profit')), note: 'after all order costs' },
      ...(cyc ? [
        { label: 'Bank transfer', value: cyc.bank_amount === null ? '—' : C.money(cyc.bank_amount), tone: cyc.diff !== null && Math.abs(Number(cyc.diff)) > 1 ? 'bad' : 'ok', note: cyc.diff === null ? 'no bank amount' : `difference ${money0(cyc.diff)}` },
        { label: 'Transfer date', value: cyc.transfer_date ? C.date(cyc.transfer_date, false) : '—', note: cyc.file_name },
      ] : [
      { label: 'Still at Bosta', value: C.money(atb.amount), tone: atb.orders ? 'wait' : 'ok', note: `${atb.orders} orders${atb.oldest_days ? `, oldest ${atb.oldest_days} d` : ''}` },
      { label: 'Delivery to transfer', value: avgDays === null ? '—' : avgDays.toFixed(1), unit: avgDays === null ? '' : ' days', note: 'avg, last 12 transfers' },
      ]),
    ]);

    const filters = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px">${st.cycle ? '' : `<span style="display:flex;gap:6px;align-items:center"><span class="sub">From</span><input class="input" type="month" id="f-from" value="${st.from}" style="max-width:160px"><span class="sub">to</span><input class="input" type="month" id="f-to" value="${st.to}" style="max-width:160px"><button class="btn" id="m-all">All time</button></span>`}
        ${sel('f-c', cycles.map((c) => [String(c.id), `${c.file_name} (${c.transfer_date || 'no date'}, ${c.rows_count} orders)`]), String(st.cycle), 'All sheets, by month', 340)}
        ${sel('f-m', Object.entries(PAY).filter(([k]) => k !== 'site_prepaid'), st.method, 'All payment methods')}${sel('f-s', Object.entries(STATE).filter(([k]) => k !== 'at_gateway').map(([k, v]) => [k, v[0]]), st.state, 'All money states')}
        ${sel('f-a', ads.map((a) => [a, a]), st.ad, 'All ads')}<input class="input" id="f-q" type="search" placeholder="Order #" value="${C.esc(st.q)}" style="max-width:130px"></div>`;

    const tbl = C.table({
      empty: 'No orders for this filter',
      rows: view.slice(0, st.shown),
      columns: [
        { label: 'Order', html: (r) => `<b>${C.esc(r.order_name)}</b>` },
        { label: 'Delivered', hideMobile: true, html: (r) => C.esc(r.delivered_at ? C.date(r.delivered_at, false) : '—') },
        { label: 'Paid how', html: (r) => C.esc(PAY[r.payment_method] || r.payment_method) },
        { label: 'Cash', num: true, html: (r) => money0(r.amount_cash) },
        { label: 'Card at door', num: true, hideMobile: true, html: (r) => money0(r.amount_card_at_door) },
        { label: 'Product cost', num: true, hideMobile: true, html: (r) => money0(r.product_cost) },
        { label: 'Packaging', num: true, hideMobile: true, html: (r) => money0(r.packaging) },
        { label: 'Bosta fees', num: true, hideMobile: true, html: (r) => money0(r.bosta_fees) },
        { label: 'Ad', num: true, hideMobile: true, html: (r) => r.ad_known
            ? `<span dir="auto">${C.esc(r.ad_name || '')}</span><br>${money0(r.ad_cost)}`
            : `${dim('Unknown')}<br>${dim(money0(r.ad_week_avg) + ' avg')}` },
        { label: 'Return loss', num: true, hideMobile: true, html: (r) => (r.return_loss ? money0(r.return_loss) : '—') },
        { label: 'Net', num: true, html: (r) => money0(r.net) },
        { label: 'Profit', num: true, html: (r) => (r.profit === null ? '—' : `<b class="${r.profit < 0 ? 'tone-bad' : ''}">${money0(r.profit)}</b>${r.profit_basis === 'without_ad' && r.ad_known === false ? `<br>${dim('without ad')}` : ''}`) },
        { label: 'Money', html: (r) => C.status(...(STATE[r.money_state] || [r.money_state, 'info'])) },
        { label: 'Transfer', hideMobile: true, html: (r) => C.esc(r.transfer_date ? C.date(r.transfer_date, false) : '—') },
        { label: 'Issue', hideMobile: true, html: (r) => (r.issue ? C.status(r.issue.split(', ').map((t) => ISSUE[t] || t).join(', '), 'bad') : '') },
      ],
    }) + (view.length > st.shown ? `<div style="margin-top:10px"><button class="btn" id="more">Show more (${view.length - st.shown} left)</button></div>` : '');

    const issuePanel = C.panel(`Open differences (${issues.length})`, C.table({
      empty: 'No open differences',
      rows: issues,
      columns: [
        { label: 'Order', html: (i) => `<b>${C.esc(i.order_name)}</b>` },
        { label: 'What', html: (i) => C.status(ISSUE[i.type] || i.type, 'bad') },
        { label: 'Expected', num: true, html: (i) => money0(i.expected) },
        { label: 'Actual', num: true, html: (i) => money0(i.actual) },
        { label: 'Difference', num: true, html: (i) => `<b class="${Number(i.diff) < 0 ? 'tone-bad' : ''}">${money0(i.diff)}</b>` },
        { label: 'Note', hideMobile: true, html: (i) => `<span dir="auto">${C.esc(i.note || '')}</span>` },
        { label: '', html: (i) => `<button class="btn" data-resolve="${i.id}">Resolved</button>` },
      ],
    }), 'Check with Bosta, then mark resolved.');

    const cyclePanel = C.panel('Imported sheets', C.table({
      empty: 'No sheet imported yet',
      rows: cycles,
      columns: [
        { label: 'File', html: (c) => `<b>${C.esc(c.file_name)}</b>` },
        { label: 'Transfer', html: (c) => C.esc(c.transfer_date || '—') },
        { label: 'Orders', num: true, html: (c) => `<b>${C.num(c.rows_count)}</b> <span style="opacity:.55">${C.num(c.delivered_count)} delivered, ${C.num(c.returned_count)} returned</span>` },
        { label: 'COD', num: true, hideMobile: true, html: (c) => money0(c.total_cod) },
        { label: 'Card at door', num: true, hideMobile: true, html: (c) => money0(c.total_online) },
        { label: 'Fees', num: true, hideMobile: true, html: (c) => money0(c.total_fees) },
        { label: 'Credits used', num: true, hideMobile: true, html: (c) => money0(c.bosta_credits) },
        { label: 'Sheet net', num: true, html: (c) => money0(c.net_expected) },
        { label: 'Transfer fee', num: true, hideMobile: true, html: (c) => `-${money0(c.transfer_fee)}` },
        { label: 'Should reach bank', num: true, html: (c) => money0(Number(c.net_expected) - Number(c.transfer_fee)) },
        { label: 'Reached bank', num: true, html: (c) => money0(c.bank_amount) },
        { label: '', html: (c) => `<button class="btn" data-cycle="${c.id}">View orders</button>${ctx.isAdmin ? ` <button class="btn" data-cycle-del="${c.id}" data-file="${C.esc(c.file_name)}">Delete</button>` : ''}` },
        { label: 'Difference', num: true, html: (c) => (c.diff === null ? '—' : `<b class="${Math.abs(Number(c.diff)) > 1 ? 'tone-bad' : 'tone-ok'}">${money0(c.diff)}</b>`) },
      ],
    }), 'Should reach bank = sheet net minus the transfer fee Bosta takes on each transfer. Difference = what reached the bank minus that; 0 means it matches.');

    const bankPanel = cyc ? C.panel('Bank check for this sheet', C.table({
      rows: [
        { l: 'Sheet net (cash + card at door - fees)', v: Number(cyc.net_expected), n: 'Sum of Net Value in the sheet' },
        { l: 'Transfer fee', v: -Number(cyc.transfer_fee), n: 'Taken by Bosta on every transfer' },
        { l: 'Should reach your bank', v: Number(cyc.net_expected) - Number(cyc.transfer_fee), n: 'What you should see in the bank' },
        { l: 'Reached your bank', v: cyc.bank_amount === null ? null : Number(cyc.bank_amount), n: cyc.bank_amount === null ? 'No bank amount was entered' : 'The amount you typed on import' },
        { l: 'Difference', v: cyc.diff === null ? null : Number(cyc.diff), n: cyc.diff === null ? '' : (Math.abs(Number(cyc.diff)) <= 1 ? 'Matches' : 'Does not match: ask Bosta') },
      ],
      columns: [
        { label: '', html: (r) => `<b>${C.esc(r.l)}</b>` },
        { label: 'EGP', num: true, html: (r) => (r.v === null ? '—' : C.money(r.v)) },
        { label: '', html: (r) => dim(C.esc(r.n)) },
      ],
    }), 'The bank gets less than the sheet net because of the transfer fee, so the two numbers are not supposed to be equal.') : '';

    const SZ = { small: 'Normal', medium: 'Large', xlarge: 'X-Large' };
    const cost = (list) => list.reduce((a, r) => a + Number(r.packaging || 0), 0);
    const day = (r) => new Date(r.delivered_at);
    const now = new Date(), wk = new Date(now.getTime() - 7 * 864e5);
    const m0 = monthStart(thisMonth()), m1 = monthStart(prevMonth());
    const inRng = packRows.filter((r) => (!st.from || day(r) >= monthStart(st.from)) && (!st.to || day(r) < monthEnd(st.to)));
    const bySize = Object.entries(SZ).map(([k, l]) => { const n = inRng.filter((r) => r.package_size === k).length; return n ? `${l} x ${n}` : ''; }).filter(Boolean).join(', ');
    const packSpend = C.kpis([
      { label: 'Last 7 days', value: C.money(cost(packRows.filter((r) => day(r) >= wk))), note: `${packRows.filter((r) => day(r) >= wk).length} boxes` },
      { label: 'This month', value: C.money(cost(packRows.filter((r) => day(r) >= m0))), note: `${packRows.filter((r) => day(r) >= m0).length} boxes` },
      { label: 'Last month', value: C.money(cost(packRows.filter((r) => day(r) >= m1 && day(r) < m0))), note: `${packRows.filter((r) => day(r) >= m1 && day(r) < m0).length} boxes` },
      { label: st.cycle ? 'Selected months' : `${st.from || 'All'} to ${st.to || 'now'}`, value: C.money(cost(inRng)), note: bySize || 'no orders' },
    ]);
    const todayYmd = ymd(new Date());
    const curPrice = (size) => { const l = packPrices.filter((x) => x.size === size && x.valid_from <= todayYmd); return l.length ? l[l.length - 1] : packPrices.find((x) => x.size === size); };
    const sizes = ['small', 'medium', 'xlarge'];
    const priceForm = `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:12px">${sizes.map((z) => { const x = curPrice(z); return `<label>${C.esc(SZ[z])} box (EGP)<br><input class="input" type="number" step="0.01" min="0" data-pack="${z}" value="${x ? Number(x.price) : 12}" style="max-width:130px"${ctx.isAdmin ? '' : ' disabled'}></label>`; }).join('')}${ctx.isAdmin ? `<label>New price starts on<br><input class="input" type="date" id="pack-from" value="${todayYmd}" style="max-width:170px"></label><button class="btn" id="pack-save">Save new prices</button>` : ''}<span id="pack-msg" class="sub"></span></div>
      <div class="sub" style="margin-top:8px">A new price counts only for orders delivered from its start date. Older orders keep the price that was in force when they were delivered.</div>`;
    const priceHistory = C.table({
      empty: 'No prices yet',
      rows: [...packPrices].sort((x, y) => (y.valid_from > x.valid_from ? 1 : y.valid_from < x.valid_from ? -1 : sizes.indexOf(x.size) - sizes.indexOf(y.size))),
      columns: [
        { label: 'Box', html: (x) => C.esc(SZ[x.size] || x.size) },
        { label: 'Price', num: true, html: (x) => C.money(x.price) },
        { label: 'Applies from', html: (x) => (x.valid_from <= '2000-01-01' ? 'the beginning' : C.esc(x.valid_from)) },
        { label: '', html: (x) => (ctx.isAdmin && x.valid_from > '2000-01-01' ? `<button class="btn" data-pack-del="${C.esc(x.size)}|${C.esc(x.valid_from)}">Remove</button>` : '') },
      ],
    });
    const packPanel = C.panel('Packaging', `<div class="sub">Price you pay Bosta for each box size. Every order costs the price of its box (the size Bosta bills), cash and card orders alike. It is taken off that order's profit.</div><div style="margin-top:12px">${packSpend}</div>${priceForm}<div style="margin-top:12px">${priceHistory}</div>`, 'Same prices on both pages');

    el.innerHTML = head(upload + `<div style="margin-top:var(--gap)">${kp}</div>` + bankPanel + C.panel('Every order: how it was paid and what is left', filters + tbl) + issuePanel + cyclePanel + packPanel);
    wire();

    // period / filters
    for (const [id, key] of [['#f-from', 'from'], ['#f-to', 'to']]) { const n = el.querySelector(id); if (n) n.onchange = () => { st[key] = n.value; if (key === 'from' && (!st.to || st.to < n.value)) st.to = n.value; st.shown = PAGE; this.render(el, ctx); }; }
    const all = el.querySelector('#m-all'); if (all) all.onclick = () => { st.from = ''; st.to = ''; st.shown = PAGE; this.render(el, ctx); };
    const bind = (id, key) => { const n = el.querySelector(id); if (n) n.onchange = () => { st[key] = n.value; st.shown = PAGE; this.render(el, ctx); }; };
    bind('#f-c', 'cycle'); bind('#f-m', 'method'); bind('#f-s', 'state'); bind('#f-a', 'ad');
    const q = el.querySelector('#f-q'); if (q) q.onkeydown = (e) => { if (e.key === 'Enter') { st.q = q.value.trim(); st.shown = PAGE; this.render(el, ctx); } };
    const more = el.querySelector('#more'); if (more) more.onclick = () => { st.shown += PAGE; this.render(el, ctx); };

    el.querySelectorAll('[data-cycle]').forEach((b) => { b.onclick = () => { st.cycle = b.dataset.cycle; st.shown = PAGE; this.render(el, ctx); window.scrollTo({ top: 0, behavior: 'smooth' }); }; });

    const ps = el.querySelector('#pack-save');
    if (ps) ps.onclick = async () => {
      const pm = el.querySelector('#pack-msg'); const from = el.querySelector('#pack-from').value;
      if (!from) { pm.innerHTML = '<span class="tone-bad">Pick the date the new price starts</span>'; return; }
      ps.disabled = true; pm.textContent = 'Saving…';
      for (const i of el.querySelectorAll('[data-pack]')) {
        const z = i.dataset.pack, price = Number(i.value), cur = curPrice(z);
        if (cur && Number(cur.price) === price) continue;
        const { error } = await sb.from('s18_packaging_prices').upsert({ size: z, valid_from: from, label: SZ[z], price, updated_at: new Date().toISOString() }, { onConflict: 'brand_id,size,valid_from' });
        if (error) { pm.innerHTML = `<span class="tone-bad">${C.esc(error.message)}</span>`; ps.disabled = false; return; }
      }
      this.render(el, ctx);
    };
    el.querySelectorAll('[data-pack-del]').forEach((b) => { b.onclick = async () => {
      const [z, from] = b.dataset.packDel.split('|');
      if (!window.confirm(`Remove the ${SZ[z]} price that starts on ${from}?`)) return;
      const { error } = await sb.from('s18_packaging_prices').delete().eq('size', z).eq('valid_from', from);
      if (error) { window.alert(error.message); return; }
      this.render(el, ctx);
    }; });
    el.querySelectorAll('[data-cycle-del]').forEach((b) => { b.onclick = async () => {
      if (!window.confirm(`Delete the sheet "${b.dataset.file}"? Its rows and differences are removed and its orders go back to "not paid by Bosta yet". You can upload it again afterwards.`)) return;
      b.disabled = true;
      const { error } = await sb.rpc('s18_delete_cycle', { p_id: Number(b.dataset.cycleDel) });
      if (error) { window.alert(error.message); b.disabled = false; return; }
      if (String(st.cycle) === b.dataset.cycleDel) st.cycle = '';
      this.render(el, ctx);
    }; });

    // resolve a difference
    el.querySelectorAll('[data-resolve]').forEach((b) => { b.onclick = async () => {
      b.disabled = true;
      const { error } = await sb.from('s18_issues').update({ status: 'resolved', resolved_at: new Date().toISOString() }).eq('id', Number(b.dataset.resolve));
      if (error) { b.disabled = false; alert(error.message); return; }
      this.render(el, ctx);
    }; });

    // upload: the browser reads the xlsx, the database does the matching (s18_import)
    const go = el.querySelector('#up-go'), msg = el.querySelector('#up-msg');
    go.onclick = async () => {
      const f = el.querySelector('#up-file').files[0];
      if (!f) { msg.hidden = false; msg.textContent = 'Choose the Bosta .xlsx file first.'; return; }
      go.disabled = true; msg.hidden = false; msg.textContent = 'Reading the sheet…';
      try {
        const X = await import(XLSX_URL);
        const wb = X.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
        const raw = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: true });
        const data = raw.map((r) => { const o = {}; for (const [k, v] of Object.entries(r)) o[k] = v instanceof Date ? v.toISOString() : v; return o; });
        if (!data.length || !('Order Reference' in data[0])) throw new Error('This does not look like a Bosta cash-cycle sheet (no "Order Reference" column).');
        msg.hidden = false; msg.textContent = `Matching ${data.length} rows…`;
        const bank = el.querySelector('#up-bank').value;
        const { data: id, error } = await sb.rpc('s18_import', { p_file_name: f.name, p_rows: data, p_bank_amount: bank === '' ? null : Number(bank),
          p_transfer_date: el.querySelector('#up-date').value || null, p_by: user?.email || 'site' });
        if (error) throw error;
        ctx.state.cod = { ...st, from: '', to: '', cycle: '' };
        this.render(el, ctx);
        return id;
      } catch (e) { go.disabled = false; msg.hidden = false; msg.innerHTML = `<span class="tone-bad">${C.esc(e.message || String(e))}</span>`; }
    };
  },
};
