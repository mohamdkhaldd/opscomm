// Page "returns" (S17): every shipment that came back, what it cost, and where the warehouse check stands. Read only: the system computes the loss.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const ST = {
  new: ['To send', 'wait'], pdf_sent: ['At warehouse', 'wait'], awaiting_confirm: ['To confirm', 'wait'],
  done: ['Closed', 'ok'], not_checked: ['Not checked', 'info'],
};
const WHY = { no_answer: 'No answer', wrong_address: 'Wrong address', refused: 'Refused', postponed: 'Postponed' };
const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const start = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1); };
const next = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 1); };
const cairoDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(d));
const sum = (rows, f) => rows.reduce((a, r) => a + Number(f(r) || 0), 0);
const PAGE = 50;
async function all(q) {
  const out = [];
  for (let i = 0; i < 20000; i += 1000) { const { data, error } = await q().range(i, i + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; }
  return out;
}
const one = async (q) => { const { data, error } = await q; if (error) throw error; return data; };

export default {
  async render(el, ctx) {
    const { sb, C, page } = ctx;
    const st = (ctx.state.returns ||= { from: ym(new Date()), to: ym(new Date()), status: '', gov: '', q: '', shown: PAGE });
    const head = (x = '') => C.pageHead(page.title, 'What every returned order cost, with and without ads, and the warehouse check.', '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    const again = () => this.render(el, ctx);
    const refresh = () => { const b = el.querySelector('#rf'); if (b) b.onclick = again; };
    el.innerHTML = head(C.loading()); refresh();
    if (st.from > st.to) [st.from, st.to] = [st.to, st.from];
    const since = start(st.from).toISOString(), until = next(st.to).toISOString(), dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    let rows, prods, open, unknown, reading, late;
    try {
      [rows, prods, open, unknown, reading, late] = await Promise.all([
        all(() => sb.from('v_s17_returns').select('*').gte('returned_at', since).lt('returned_at', until).order('returned_at', { ascending: false }).order('shipment_id')),
        all(() => sb.from('v_s17_product_loss').select('title,product_id,pieces,loss,goods_loss,order_id').gte('returned_at', since).lt('returned_at', until).order('order_id').order('title')),
        one(sb.from('v_s17_open').select('*').single()),
        one(sb.from('v_s17_unmatched').select('*').order('email_received_at', { ascending: false }).limit(100)),
        one(sb.from('v_s17_reading').select('*').single()),
        one(sb.from('v_s17_returns').select('order_name,tracking,status,email_received_at,overdue_at,photo_received_at,confirmed_at,shopify_error').not('return_id', 'is', null).neq('status', 'done').order('email_received_at').limit(200)),
      ]);
    } catch (e) { el.innerHTML = head(C.errorBox('Could not load returns', e.message || String(e))); refresh(); return; }

    const priced = rows.filter((r) => r.total_loss !== null), withAd = (r) => Number(r.total_loss) + Number(r.ad_share || 0), noAd = priced.filter((r) => r.ad_share === null).length;
    const today = priced.filter((r) => cairoDay(r.returned_at) === cairoDay(new Date()));
    const range = st.from === st.to ? 'this period' : `${st.from} to ${st.to}`, avg = (t) => (priced.length ? t / priced.length : null);
    const total = sum(priced, (r) => r.total_loss), totalAd = sum(priced, withAd);
    const kpi = C.kpis([
      { label: 'Loss, no ads', value: C.money(total), hero: true, note: `${C.num(priced.length)} returns, ${range}` },
      { label: 'Loss, with ads', value: C.money(totalAd), note: noAd ? `${noAd} without a known ad` : 'all ads known' },
      { label: 'Today, no ads', value: C.money(sum(today, (r) => r.total_loss)), note: `with ads ${C.money(sum(today, withAd))}` },
      { label: 'Average per return', value: C.money(avg(total)), note: priced.length ? `with ads ${C.money(avg(totalAd))}` : '' },
      { label: 'Damaged pieces', value: C.num(sum(rows, (r) => r.damaged_pieces)), note: C.money(sum(rows, (r) => r.damaged_cost)), tone: 'bad' },
      { label: 'Missing pieces', value: C.num(sum(rows, (r) => r.missing_pieces)), note: C.money(sum(rows, (r) => r.missing_cost)), tone: 'bad' },
      { label: 'Open at the warehouse', value: C.num(open.open_returns), tone: Number(open.overdue) ? 'bad' : 'ok', note: `${open.overdue} over 48 hours` },
      { label: 'Closed in 48 hours', value: Number(open.closed) ? `${Math.round((100 * open.closed_in_48h) / open.closed)}%` : '—', note: Number(reading.rows_read) ? `photos read right first time: ${reading.right_pct}%` : 'no photo confirmed yet' },
    ]);
    const group = (list, key, val) => { const m = {}; for (const r of list) m[r[key]] = (m[r[key]] || 0) + Number(val(r) || 0); return Object.entries(m).map(([label, value]) => ({ label, value: Math.round(value) })).sort((a, b) => b.value - a.value).slice(0, 8); };
    const two = `<div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">
      ${C.panel('Governorates that cost most', priced.length ? C.splitBars(group(priced, 'governorate', (r) => r.total_loss)) : '<div class="empty">No returns in this period</div>', 'EGP, no ads')}
      ${C.panel('Products that cost most', prods.length ? C.splitBars(group(prods, 'title', (r) => r.loss)) : '<div class="empty">No returns in this period</div>', 'EGP, shipping split by value')}</div>`;

    const step = (r) => (r.shopify_error ? 'Shopify error' : !r.photo_received_at ? 'No photo yet' : !r.confirmed_at ? 'Not confirmed' : 'Closing');
    const openTbl = late.length || unknown.length ? C.panel('Needs attention', C.table({
      rows: [...late.map((r) => ({ ...r, what: step(r) })), ...unknown.map((r) => ({ order_name: '—', tracking: r.tracking, email_received_at: r.email_received_at, what: 'No order found', overdue_at: 1 }))],
      columns: [{ label: 'Order', html: (r) => `<b>${C.esc(r.order_name)}</b>` }, { label: 'Tracking', key: 'tracking', hideMobile: true }, { label: 'Bosta e-mail', html: (r) => C.esc(C.date(r.email_received_at, false)) },
        { label: 'Step', html: (r) => C.status(r.what, r.overdue_at || r.shopify_error ? 'bad' : 'wait') }],
    }), 'Returns from Bosta e-mails that are not closed yet.') : '';

    const govs = [...new Set(rows.map((r) => r.governorate))].sort();
    const view = rows.filter((r) => (!st.status || r.status === st.status) && (!st.gov || r.governorate === st.gov) && (!st.q || `${r.order_name} ${r.tracking}`.toLowerCase().includes(st.q.toLowerCase())));
    const n = (v) => (v === null || v === undefined ? '—' : C.num(Math.round(Number(v)))), dim = (t) => `<span style="opacity:.55">${t}</span>`;
    const opt = (v, l, cur) => `<option value="${C.esc(v)}"${v === cur ? ' selected' : ''}>${C.esc(l)}</option>`;
    const filters = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 12px"><span class="sub">From</span><input class="input" type="month" id="f-from" value="${st.from}" style="max-width:160px"><span class="sub">to</span><input class="input" type="month" id="f-to" value="${st.to}" style="max-width:160px">
      <select class="input" id="f-s" aria-label="Status" style="max-width:210px">${opt('', 'All statuses', st.status)}${Object.entries(ST).map(([k, v]) => opt(k, v[0], st.status)).join('')}</select>
      <select class="input" id="f-g" aria-label="Governorate" style="max-width:190px">${opt('', 'All governorates', st.gov)}${govs.map((g) => opt(g, g, st.gov)).join('')}</select>
      <input class="input" id="f-q" type="search" placeholder="Order or tracking" value="${C.esc(st.q)}" style="max-width:180px"></div>`;
    const tbl = C.table({
      empty: 'No returns for this filter', rows: view.slice(0, st.shown),
      columns: [
        { label: 'Order', html: (r) => `<b>${C.esc(r.order_name)}</b>` },
        { label: 'Returned', hideMobile: true, html: (r) => C.esc(C.date(r.returned_at, false)) },
        { label: 'Governorate', hideMobile: true, key: 'governorate' },
        { label: 'Reason', hideMobile: true, html: (r) => C.esc(WHY[r.fail_reason] || r.bosta_exception_reason || '—') },
        { label: 'Shipping', num: true, hideMobile: true, html: (r) => (r.bosta_fees === null ? dim('waiting for sheet') : n(r.bosta_fees)) },
        { label: 'Damaged', num: true, hideMobile: true, html: (r) => (r.damaged_cost === null ? (Number(r.goods_cost) ? `${n(r.goods_cost)}<br>${dim('with missing')}` : '—') : `${n(r.damaged_cost)}${r.damaged_pieces ? ` ${dim(r.damaged_pieces + ' pc')}` : ''}`) },
        { label: 'Missing', num: true, hideMobile: true, html: (r) => (r.missing_cost === null ? '—' : `${n(r.missing_cost)}${r.missing_pieces ? ` ${dim(r.missing_pieces + ' pc')}` : ''}`) },
        { label: 'Packaging', num: true, hideMobile: true, html: (r) => n(r.packaging_cost) },
        { label: 'Loss, no ads', num: true, html: (r) => `<b>${n(r.total_loss)}</b>` },
        { label: 'Ad share', num: true, hideMobile: true, html: (r) => (r.ad_share === null ? `${dim('Unknown')}<br>${dim(n(r.ad_week_avg) + ' avg')}` : `<span dir="auto">${C.esc(r.ad_name || '')}</span><br>${n(r.ad_share)}`) },
        { label: 'Loss, with ads', num: true, html: (r) => (r.total_loss === null ? '—' : r.ad_share === null ? dim(n(r.total_loss)) : `<b>${n(withAd(r))}</b>`) },
        { label: 'Status', html: (r) => C.status(...(ST[r.status] || [r.status, 'info'])) },
      ],
    });
    const more = view.length > st.shown ? `<div style="text-align:center;margin-top:12px"><button class="btn" id="more">Show more (${C.num(view.length - st.shown)} left)</button></div>` : '';
    el.innerHTML = head(kpi + openTbl + two + C.panel('Returned orders', filters + tbl + more, `${C.num(view.length)} orders. Shipping is both ways. "Not checked" returns came before the warehouse sheet, so their goods count as fine. The Profit page puts no ad share on returns.`));
    refresh();
    const on = (id, k, ev = 'onchange') => { const x = el.querySelector(id); if (x) x[ev] = () => { if (!x.value && (k === 'from' || k === 'to')) return; st[k] = x.value; st.shown = PAGE; again(); }; };
    on('#f-from', 'from'); on('#f-to', 'to'); on('#f-s', 'status'); on('#f-g', 'gov'); on('#f-q', 'q');
    const m = el.querySelector('#more'); if (m) m.onclick = () => { st.shown += 200; again(); };
  },
};
