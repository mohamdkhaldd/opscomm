// Page "report" (S22): daily and weekly report of chats and chat orders, with the previous period next to it.
// Numbers come from s22_daily_stats (S22 - Nightly Rollup at 1:00; today is refreshed when you open it).
// Every number is defined in s22_metric_definitions (the dashboard uses the same definitions later).
const CH = { whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram', comment: 'Comments' };
const TOPIC_EN = { 'أسعار ومنتجات': 'Prices & products', 'شحن': 'Shipping', 'حالة أوردر': 'Order status', 'عمل أوردر': 'New order',
  'شكوى': 'Complaint', 'تغيير عنوان أو إلغاء': 'Change / cancel', 'مكونات وحساسية': 'Ingredients & allergy', 'غيره': 'Other' };
const REASON_EN = { bot_error: 'Bot error', bot_down: 'Bot was down', delivery_failed: 'Delivery failed', comment_complaint: 'Complaint in a comment',
  complaint_not_like_ad: 'Not like the ad', complaint_damaged: 'Damaged product', ai_no_answer: 'Bot had no answer' };
const RANGES = ['Today', 'Yesterday', 'Last 7 days', 'Last 30 days'];
const st = { r: 2, day: '' };
const cairoDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export default {
  async render(el, ctx) {
    const { sb, C, page } = ctx;
    const today = cairoDay();
    let from, to;
    if (st.day) { from = to = st.day; }
    else if (st.r === 0) { from = to = today; }
    else if (st.r === 1) { from = to = addDays(today, -1); }
    else if (st.r === 2) { from = addDays(today, -6); to = today; }
    else { from = addDays(today, -29); to = today; }
    const bar = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 14px">${C.seg(RANGES, st.day ? -1 : st.r)}
      <span class="sub">or one day</span><input class="input" type="date" id="f-day" value="${st.day}" max="${today}" style="max-width:170px"></div>`;
    const head = (sub, extra) => C.pageHead(page.title, sub, '<button class="btn" id="rf">Refresh</button>', page.group) + bar + extra;
    el.innerHTML = head('', C.loading());
    const wire = () => {
      el.querySelectorAll('[data-seg]').forEach((b) => b.addEventListener('click', () => { st.r = Number(b.dataset.seg); st.day = ''; this.render(el, ctx); }));
      const d = el.querySelector('#f-day'); if (d) d.addEventListener('change', () => { st.day = d.value; this.render(el, ctx); });
      const rf = el.querySelector('#rf'); if (rf) rf.addEventListener('click', () => this.render(el, ctx));
    };
    const { data: R, error } = await sb.rpc('s22_report', { p_from: from, p_to: to });
    if (error) { el.innerHTML = head('', C.errorBox('Could not load the report', error.message)); wire(); return; }

    const v = (src, m, d = '') => Number((src[m] || {})[d] || 0);
    const cur = (m, d) => v(R.cur, m, d), prev = (m, d) => v(R.prev, m, d);
    const defs = Object.fromEntries((R.defs || []).map((d) => [d.metric, d]));
    const derived = (src, m) => {
      const f = (defs[m] || {}).formula; if (!f) return null;
      const [, a, b, k] = f.match(/^(\w+)\/(\w+)(?:\*(\d+))?$/) || [];
      const den = v(src, b); return den ? (v(src, a) / den) * (k ? Number(k) : 1) : null;
    };
    const pct = (x) => (x === null ? '—' : `${Math.round(x)}%`);
    const change = (c, p, isPct = false) => {
      if (c === null || p === null || (p === 0 && c === 0)) return { delta: '', tone: 'info' };
      if (isPct) { const d = Math.round(c - p); return { delta: `${d >= 0 ? '+' : ''}${d} pts`, tone: d >= 0 ? 'ok' : 'bad' }; }
      if (!p) return { delta: 'new', tone: 'ok' };
      const d = ((c - p) / p) * 100; return { delta: `${d >= 0 ? '+' : ''}${d.toFixed(0)}%`, tone: d >= 0 ? 'ok' : 'bad' };
    };
    const period = from === to ? C.date(from + 'T12:00:00Z', false) : `${C.date(from + 'T12:00:00Z', false)} – ${C.date(to + 'T12:00:00Z', false)}`;
    const prevTxt = R.prev_from === R.prev_to ? 'the day before' : 'the 7 days before'.replace('7', String((new Date(to) - new Date(from)) / 864e5 + 1));
    const sub = `${period} · compared with ${prevTxt} · updated ${R.computed_at ? C.date(R.computed_at) : '—'}`;

    const sessions = cur('sessions'), botPct = derived(R.cur, 'bot_resolved_pct'), conv = derived(R.cur, 'conversion_pct');
    const k = (label, c, p, opts = {}) => ({ label, value: opts.fmt ? opts.fmt(c) : C.num(c), ...change(c, p, opts.pct), note: opts.note, hero: opts.hero, spark: opts.spark });
    const spark = (R.days || []).map((d) => Number(d.conversations));
    const kp = C.kpis([
      k('Conversations', cur('conversations'), prev('conversations'), { hero: true, note: `${C.num(cur('customers'))} customers`, spark }),
      k('Solved by the bot', botPct, derived(R.prev, 'bot_resolved_pct'), { pct: true, fmt: pct, note: `${C.num(cur('bot_resolved'))} of ${C.num(sessions)} bot chats` }),
      k('Handed to staff', cur('handed_to_staff'), prev('handed_to_staff'), { note: `${C.num(cur('no_useful_reply'))} ended with no useful reply` }),
      k('Orders from chat', cur('chat_orders'), prev('chat_orders'), { note: C.money(cur('chat_orders_value')), spark: (R.days || []).map((d) => Number(d.chat_orders)) }),
      k('Chats that became an order', conv, derived(R.prev, 'conversion_pct'), { pct: true, fmt: pct }),
      k('Average chat order', derived(R.cur, 'chat_order_avg'), derived(R.prev, 'chat_order_avg'), { fmt: (x) => (x === null ? '—' : C.money(x)) }),
    ]);

    const chRows = ['whatsapp', 'messenger', 'instagram', 'comment'].map((c) => ({ c, conv: cur('conversations', c), cust: cur('customers', c),
      msgs: cur('messages_in', c), prev: prev('conversations', c), orders: cur('chat_orders', c), value: cur('chat_orders_value', c) }));
    const channels = C.table({ rows: chRows, columns: [
      { label: 'Channel', html: (r) => C.esc(CH[r.c]) },
      { label: 'Conversations', num: true, html: (r) => C.num(r.conv) },
      { label: 'Customers', num: true, html: (r) => C.num(r.cust) },
      { label: 'Messages', num: true, hideMobile: true, html: (r) => C.num(r.msgs) },
      { label: 'Before', num: true, hideMobile: true, html: (r) => C.num(r.prev) },
      { label: 'Orders', num: true, html: (r) => C.num(r.orders) },
      { label: 'Value', num: true, hideMobile: true, html: (r) => C.money(r.value) },
    ] });

    const reasons = Object.entries(R.cur.handed_to_staff || {}).filter(([d]) => d).sort((a, b) => b[1] - a[1]);
    const outcome = C.splitBars([
      { label: 'Solved by the bot alone', value: cur('bot_resolved') },
      ...reasons.map(([d, n]) => ({ label: `Staff · ${REASON_EN[d] || d}`, value: Number(n) })),
      { label: 'Ended without a useful reply', value: cur('no_useful_reply') },
    ]);

    const topicTotal = cur('topic');
    const topics = Object.entries(R.cur.topic || {}).filter(([d]) => d).sort((a, b) => b[1] - a[1]);
    const topicLine = topicTotal ? 'Out of 100: ' + topics.map(([d, n]) => `${Math.round((n / topicTotal) * 100)} ${TOPIC_EN[d] || d}`).join(', ') : '';
    const topicBars = topics.length ? `<p class="sub" style="margin:0 0 10px">${C.esc(topicLine)}</p>` + C.splitBars(topics.map(([d, n]) => ({ label: `${TOPIC_EN[d] || d} (${Math.round((n / topicTotal) * 100)}%)`, value: Number(n) })))
      : C.table({ rows: [], empty: 'No bot chats in this period' });

    const ordRows = [
      ['Orders from chat', 'chat_orders'], ['Value', 'chat_orders_value', C.money], ['Average order', 'chat_order_avg', (x) => (x === null ? '—' : C.money(x)), true],
      ['Upsell offered', 'upsell_offered'], ['Upsell accepted', 'upsell_accepted'], ['Upsell acceptance', 'upsell_accept_pct', pct, true],
      ['Cancelled', 'chat_orders_cancelled'], ['Address changed', 'chat_orders_address_changed'],
    ].map(([l, m, f, der]) => ({ l, c: der ? derived(R.cur, m) : cur(m), p: der ? derived(R.prev, m) : prev(m), f: f || C.num, m }));
    const orders = C.table({ rows: ordRows, columns: [
      { label: 'Number', html: (r) => C.esc(r.l) },
      { label: 'This period', num: true, html: (r) => C.esc(r.f(r.c)) },
      { label: 'Before', num: true, html: (r) => C.esc(r.f(r.p)) },
      { label: 'Change', num: true, html: (r) => { const x = change(r.c, r.p, r.m.endsWith('pct')); return x.delta ? C.status(x.delta, x.tone) : ''; } },
    ] });

    const open = R.staff_open || { count: 0, items: [] };
    const avg = derived(R.cur, 'staff_avg_minutes');
    const fmtMin = (m) => (m === null || m === undefined ? '—' : Number(m) >= 120 ? `${(Number(m) / 60).toFixed(1)} h` : `${Math.round(Number(m))} min`);
    const staff = `<p class="sub" style="margin:0 0 10px">${C.num(open.count)} open in the inbox now · ${C.num(cur('staff_chats_closed'))} closed in this period · average ${C.esc(fmtMin(avg))}</p>`
      + C.table({ rows: R.staff || [], empty: 'No staff chats closed in this period', columns: [
        { label: 'Closed', html: (s) => C.esc(C.date(s.closed_at)) },
        { label: 'Customer', html: (s) => `<span dir="auto">${C.esc(s.customer_name || '#' + s.cw_conversation_id)}</span>` },
        { label: 'Problem', html: (s) => `<span dir="auto">${C.esc(s.problem)}</span>` },
        { label: 'How it was solved', hideMobile: true, html: (s) => `<span dir="auto">${C.esc(s.resolution)}</span>` },
        { label: 'Took', num: true, html: (s) => C.esc(fmtMin(s.handle_minutes)) },
        { label: 'Status', html: (s) => (s.is_open ? C.status('Still open', 'wait') : C.status('Solved', 'ok')) },
      ] });

    const unknown = C.table({ rows: R.unknown || [], empty: 'Nothing waiting: the bot answered everything', columns: [
      { label: 'Asked', html: (q) => C.esc(C.date(q.created_at)) },
      { label: 'Question', html: (q) => `<span dir="auto">${C.esc(q.question)}</span>` },
      { label: 'Channel', hideMobile: true, html: (q) => C.esc(CH[q.channel] || q.channel || '') },
    ] });

    const defsHtml = C.table({ rows: (R.defs || []), columns: [
      { label: 'Number', html: (d) => C.esc(d.name_en) },
      { label: 'How it is counted', html: (d) => `<span dir="auto">${C.esc(d.definition_ar)}</span>` },
      { label: 'Code name', hideMobile: true, html: (d) => `<code>${C.esc(d.metric)}</code>` },
    ] });

    el.innerHTML = head(sub, kp
      + C.panel('Trend: conversations per day (14 days)', C.barChart((R.days || []).map((d) => Number(d.conversations)), (R.days || []).map((d) => d.day.slice(8))))
      + C.panel('By channel', channels)
      + C.panel('What happened to the bot chats', outcome, `${C.num(sessions)} bot chats`)
      + C.panel('Question topics', topicBars, 'one main topic per chat')
      + C.panel('Orders from chat', orders)
      + C.panel('Staff chats (summary written once when the chat is closed)', staff)
      + C.panel('Questions the bot could not answer', unknown, 'add them to the fixed answers (FAQ)')
      + `<details class="panel"><summary style="cursor:pointer"><b>How each number is calculated</b></summary><div style="margin-top:10px">${defsHtml}</div></details>`);
    wire();
  },
};
