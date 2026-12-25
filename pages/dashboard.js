// Page "dashboard" (S20): the numbers of the business with one sentence for each. Everything comes from s20_dashboard(from, to),
// the same database numbers the assistant (S21) reads. Every number is defined in s22_metric_definitions.
import { suggestionsPanel, wireSuggestions } from '../suggestions.js';
const RANGES = ['Today', 'Yesterday', 'Last 7 days', 'Last 30 days', 'This month', 'Last month'];
const st = { r: 2, from: '', to: '' };
let seq = 0;
const cairo = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
const add = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const range = (t) => {
  if (st.from && st.to) return [st.from, st.to];
  const first = t.slice(0, 8) + '01', prevEnd = add(first, -1);
  return [[t, t], [add(t, -1), add(t, -1)], [add(t, -6), t], [add(t, -29), t], [first, t], [prevEnd.slice(0, 8) + '01', prevEnd]][st.r];
};

export default {
  async render(el, ctx) {
    const { sb, C, page, settings } = ctx, me = ++seq, today = cairo(), [from, to] = range(today), custom = !!(st.from && st.to);
    const bar = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 14px">${C.seg(RANGES, custom ? -1 : st.r)}
      <input class="input" type="date" id="d-from" aria-label="From" value="${from}" max="${today}" style="width:150px"><span class="sub" style="margin:0">to</span>
      <input class="input" type="date" id="d-to" aria-label="To" value="${to}" max="${today}" style="width:150px"></div>`;
    const head = (sub, x) => C.pageHead(page.title, sub, '<button class="btn" id="rf">Refresh</button> <a class="btn primary" href="#/assistant">Ask the assistant</a>', page.group) + bar + x;
    const again = () => this.render(el, ctx);
    const wire = () => {
      el.querySelectorAll('[data-seg]').forEach((b) => b.addEventListener('click', () => { st.r = Number(b.dataset.seg); st.from = st.to = ''; again(); }));
      const a = el.querySelector('#d-from'), b = el.querySelector('#d-to');
      const pick = () => { if (a.value && b.value && a.value <= b.value) { st.from = a.value; st.to = b.value; again(); } };
      a.addEventListener('change', pick); b.addEventListener('change', pick);
      el.querySelector('#rf').addEventListener('click', again);
    };
    el.innerHTML = head('', C.loading()); wire();
    await sb.rpc('s20_refresh');
    const { data: R, error } = await sb.rpc('s20_dashboard', { p_from: from, p_to: to });
    const { data: urgent } = await sb.rpc('s08_urgent_open');   // CHAT-PLUS
    if (me !== seq) return;
    if (error) { el.innerHTML = head('', C.errorBox('Could not load the dashboard', error.message)); wire(); return; }

    const defs = Object.fromEntries((R.defs || []).map((d) => [d.metric, d])), cur = R.cur || {}, prev = R.prev || {};
    const val = (src, m) => (src[m] === undefined ? (defs[m] && defs[m].kind === 'derived' ? null : 0) : Number(src[m]));
    const fmt = (m, x) => (x === null ? '—' : defs[m].unit === 'EGP' ? C.money(x) : defs[m].unit === '%' ? `${C.num(x)}%` : C.num(x));
    const change = (m) => {
      const c = val(cur, m), p = val(prev, m), up = defs[m].better !== 'down';
      if (c === null || p === null || c === p) return { delta: c !== null && c === p ? 'same' : '', tone: 'info' };
      const tone = (c > p) === up ? 'ok' : 'bad';
      if (defs[m].unit === '%') return { delta: `${c > p ? '+' : ''}${C.num(Math.round((c - p) * 10) / 10)} pts`, tone };
      if (!p) return { delta: 'new', tone };
      return { delta: `${c > p ? '+' : ''}${Math.round(((c - p) / Math.abs(p)) * 100)}%`, tone };
    };
    const sp = (k) => (R.days || []).map((d) => Number(d[k]));
    const s19 = ((R.modules || {}).S19 || {}).status;
    const card = (m, label, x = {}) => (defs[m] ? { label, value: fmt(m, val(cur, m)), ...change(m), ...x } : { label, value: '—', note: 'not ready yet' });
    const kp = C.kpis([
      card('orders', 'Orders', { hero: true, spark: sp('orders'), note: fmt('orders_value', val(cur, 'orders_value')) }),
      card('delivered', 'Delivered', { spark: sp('delivered') }),
      card('returned', 'Returned', { spark: sp('returned'), note: val(cur, 'return_pct') === null ? '' : `${C.num(val(cur, 'return_pct'))}% of finished` }),
      card('revenue', 'Revenue', { spark: sp('revenue'), note: 'delivered orders' }),
      card('profit', 'Profit', { note: s19 === 'live' ? 'before fixed costs' : 'before fixed costs, still being tested' }),
      card('cash_at_bosta', 'Money at Bosta', { note: `${C.num(val(cur, 'cash_at_bosta_orders'))} orders` }),
      card('bot_resolved_pct', 'Solved by the bot', { note: `${C.num(val(cur, 'bot_resolved'))} of ${C.num(val(cur, 'sessions'))} chats` }),
      { label: 'Urgent complaints', value: urgent === null || urgent === undefined ? '—' : C.num(urgent), note: 'open now', tone: urgent ? 'bad' : 'ok' },
    ]);
    const why = (words) => C.feed((R.explain || []).map((e, i) => ({ text: (words && words[i]) || e.text, tone: e.tone, when: e.name_en })));
    const alerts = (R.alerts || []).length ? C.table({ rows: R.alerts, columns: [
      { label: 'What', html: (a) => `<span class="tone-${a.rank <= 2 ? 'bad' : 'wait'}" dir="auto">${C.esc(a.text)}</span>` },
      { label: '', num: true, html: (a) => (a.page === 'dashboard' ? '' : `<a href="#/${C.esc(a.page)}">Open</a>`) },
    ] }) : C.table({ rows: [], empty: 'Nothing needs you now' });
    const top = (rows, m, label, base) => C.table({ rows: rows || [], empty: 'Not enough data in this period', columns: [
      { label, html: (r) => `<span dir="auto">${C.esc(r.label_en === r.dim || !r.label ? r.label_en : r.label)}</span>` },
      ...(base ? [{ label: base, num: true, hideMobile: true, html: (r) => C.num(r.base) }] : []),
      { label: defs[m].name_en, num: true, html: (r) => C.esc(fmt(m, Number(r.value))) },
    ] });
    const mod = (code) => { const x = (R.modules || {})[code] || {}; return x.status === 'live' || x.status === 'building' ? `<a href="#/${C.esc(x.slug)}">Open the page</a>` : 'Full page not built yet'; };
    const period = (a, b) => (a === b ? C.date(a + 'T12:00:00Z', false) : `${C.date(a + 'T12:00:00Z', false)} – ${C.date(b + 'T12:00:00Z', false)}`);
    const defsHtml = C.table({ rows: R.defs || [], columns: [
      { label: 'Number', html: (d) => C.esc(d.name_en) }, { label: 'How it is counted', html: (d) => `<span dir="auto">${C.esc(d.definition_ar)}</span>` },
      { label: 'Source', hideMobile: true, html: (d) => C.esc(d.source) } ] });
    el.innerHTML = head(`${period(R.from, R.to)} · compared with ${period(R.prev_from, R.prev_to)}`, kp
      + `<div class="grid">${C.panel('What changed, and why', `<div id="why">${why(R.wording)}</div>`)}${C.panel('Needs your attention', alerts, 'top 3')}</div>`
      + C.panel('Orders per day (14 days)', C.barChart(sp('orders'), (R.days || []).map((d) => d.day.slice(8))))
      + `<div class="grid">${C.panel('Regions with the most returns', top(R.top_regions, 'return_pct', 'Region', 'Finished'), mod('S16'))}${C.panel('Most ordered products', top(R.top_products, 'units_ordered', 'Product'), mod('S15'))}</div>`
      + `<div class="grid">${C.panel('Best ads by profit', top(R.top_ads, 'ad_profit', 'Ad'), mod('S13'))}${C.panel('Most returned products', top(R.top_returned, 'units_returned', 'Product'), mod('S19'))}</div>`
      + suggestionsPanel(C, R.suggestions || [], 'Suggestions', 'No open suggestions. They come from the Regions, Inventory, Ads and Profit stages.')
      + `<details class="panel"><summary style="cursor:pointer"><b>How each number is calculated</b></summary><div style="margin-top:10px">${defsHtml}</div></details>`);
    wire(); wireSuggestions(el, sb, again);
    // nicer wording from the model (numbers are checked, saved once per set of numbers). The page never waits for it.
    if (!R.wording && settings.s21_webhook_url) {
      try {
        const { data } = await sb.auth.getSession();
        const r = await fetch(settings.s21_webhook_url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}`, 'ngrok-skip-browser-warning': '1' }, body: JSON.stringify({ action: 'wording', from, to }) });
        const j = await r.json(), box = el.querySelector('#why');
        if (me === seq && r.ok && Array.isArray(j.wording) && j.wording.length === R.explain.length && box) box.innerHTML = why(j.wording);
      } catch { /* laptop off: the rule sentences stay */ }
    }
  },
};
