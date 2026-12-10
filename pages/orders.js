// Page "orders". S03 part: orders made in the chat, open carts, upsell, price lock, edits. S06 part: website (cash on delivery) order confirmation.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const CART = { open: ['Collecting details', 'info'], summary_sent: ['Waiting for «confirm»', 'wait'], awaiting_payment: ['Waiting for online payment', 'wait'] };
const S06 = { pending: ['Waiting to send', 'wait'], sending: ['Sending', 'wait'], sent: ['Waiting for answer', 'wait'], reminded: ['Waiting for answer', 'wait'], call_queue: ['On call list', 'wait'], no_answer: ['No answer', 'bad'], confirmed: ['Confirmed', 'ok'], cancelled: ['Cancelled before pickup', 'bad'], needs_bosta_edit: ['Edit in Bosta', 'wait'], bosta_edited: ['Confirmed (Bosta edited)', 'ok'], confirmed_in_chat: ['Confirmed in chat', 'ok'], skipped: ['Skipped', 'info'] };
const ORD = { new: ['New', 'info'], shipped: ['Shipped', 'ok'], delivered: ['Delivered', 'ok'], returned: ['Returned', 'bad'], cancelled: ['Cancelled', 'bad'] };
export default {
  async render(el, ctx) {
    const { sb, C, page } = ctx;
    const head = (x = '') => C.pageHead(page.title, 'Website orders confirmed on WhatsApp (S06), orders made in the chat (S03), and carts still open.', '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    const wire = () => { const b = el.querySelector('#rf'); if (b) b.onclick = () => this.render(el, ctx); };
    el.innerHTML = head(C.loading()); wire();
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [ord, carts, edits, s6] = await Promise.all([
      sb.from('s03_chat_orders').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(300),
      sb.from('s03_carts').select('conversation_id,channel,name,governorate,status,summary_total,upsell_offered,upsell_accepted,updated_at,items,payment_method')
        .in('status', ['open', 'summary_sent', 'awaiting_payment']).eq('is_test', false).gte('updated_at', since).order('updated_at', { ascending: false }).limit(100),
      sb.from('s03_order_edits').select('shopify_order_name,kind,ok,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(50),
      sb.from('v_s06_orders').select('*').eq('dry', false).gte('created_at', since).order('created_at', { ascending: false }).limit(300),
    ]);
    const bad = [ord, carts, edits, s6].find((r) => r.error);
    if (bad) { el.innerHTML = head(C.errorBox('Could not load chat orders', bad.error.message)); wire(); return; }
    const S6 = s6.data;
    const O = ord.data.filter((o) => o.status !== 'cancelled');
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const sum = (a, k) => a.reduce((s, x) => s + Number(x[k] || 0), 0);
    const offered = ord.data.filter((o) => o.upsell_offered), took = offered.filter((o) => o.upsell_accepted);
    const days = [...Array(14)].map((_, i) => { const d = new Date(today); d.setDate(d.getDate() - 13 + i); return d; });
    const perDay = days.map((d) => O.filter((o) => { const x = new Date(o.created_at); return x >= d && x < new Date(d.getTime() + 864e5); }).length);
    const waiting = carts.data.filter((c) => c.status === 'summary_sent');
    el.innerHTML = head(
      C.kpis([
        { label: 'Chat orders (30 days)', value: C.num(O.length), hero: true, note: `${O.filter((o) => new Date(o.created_at) >= today).length} today`, spark: perDay },
        { label: 'Chat sales (30 days)', value: C.money(sum(O, 'total')), note: O.length ? 'avg ' + C.money(sum(O, 'total') / O.length) : '' },
        { label: 'Upsell taken', value: offered.length ? Math.round((took.length / offered.length) * 100) + '%' : '—', note: `${took.length} of ${offered.length} offered`, tone: 'ok' },
        { label: 'Waiting for «confirm»', value: C.num(waiting.length), tone: waiting.length ? 'wait' : 'ok', note: C.money(sum(waiting, 'summary_total')) + ' on hold' },
      ])
      + C.panel('Orders from the chat', C.table({
        empty: 'No chat orders yet',
        rows: ord.data,
        columns: [
          { label: 'Order', html: (o) => `<b>${C.esc(o.shopify_order_name)}</b>` },
          { label: 'Date', hideMobile: true, html: (o) => C.esc(C.date(o.created_at)) },
          { label: 'Customer', html: (o) => `<span dir="auto">${C.esc(o.customer_name || '')}</span>` },
          { label: 'Channel', hideMobile: true, key: 'channel' },
          { label: 'Status', html: (o) => C.status(...(ORD[o.status] || [o.status || '—', 'info'])) },
          { label: 'Payment', hideMobile: true, html: (o) => C.status(o.payment_method === 'online' ? 'Online' : 'Cash on delivery (pending)', o.financial_status === 'paid' ? 'ok' : 'wait') },
          { label: 'Upsell', hideMobile: true, html: (o) => (o.upsell_offered ? C.status(o.upsell_accepted ? 'Taken' : 'Refused', o.upsell_accepted ? 'ok' : 'info') : '') },
          { label: 'Price lock', num: true, hideMobile: true, html: (o) => (Number(o.price_lock_discount) > 0 ? C.money(o.price_lock_discount) : '') },
          { label: 'Edits', num: true, hideMobile: true, html: (o) => (Number(o.edits) ? C.num(o.edits) : '') },
          { label: 'Total', num: true, html: (o) => C.money(o.total) },
        ],
      }), 'Confirmed in chat: order confirmation (S06) does not message these. Price lock = discount so the customer pays the price we quoted.')
      + C.panel('Open carts', C.table({
        empty: 'No open carts',
        rows: carts.data,
        columns: [
          { label: 'Updated', html: (c) => C.esc(C.date(c.updated_at)) },
          { label: 'Customer', html: (c) => `<span dir="auto">${C.esc(c.name || '—')}</span>` },
          { label: 'Channel', hideMobile: true, key: 'channel' },
          { label: 'Items', num: true, html: (c) => C.num((c.items || []).reduce((s, i) => s + Number(i.qty || 0), 0)) },
          { label: 'Governorate', hideMobile: true, html: (c) => `<span dir="auto">${C.esc(c.governorate || '')}</span>` },
          { label: 'Stage', html: (c) => C.status(...(CART[c.status] || [c.status, 'info'])) },
          { label: 'Total', num: true, html: (c) => (c.summary_total ? C.money(c.summary_total) : '') },
        ],
      }), 'Waiting for «confirm» gets one reminder after 60 minutes (inside the 24-hour window).')
      + C.panel('Changes after ordering', C.table({
        empty: 'No changes yet',
        rows: edits.data,
        columns: [
          { label: 'Date', html: (e) => C.esc(C.date(e.created_at)) },
          { label: 'Order', key: 'shopify_order_name' },
          { label: 'Change', key: 'kind' },
          { label: 'Result', html: (e) => C.status(e.ok ? 'Done' : 'Sent to staff', e.ok ? 'ok' : 'wait') },
        ],
      }), 'After the order is handed to shipping, changes go to staff.')
      + C.panel('Website orders: confirmation (S06)', C.kpis([
        { label: 'Pending confirmation', value: C.num(S6.filter((o) => ['pending', 'sending', 'sent', 'reminded', 'call_queue'].includes(o.state)).length), tone: 'wait' },
        { label: 'Confirmed', value: C.num(S6.filter((o) => ['confirmed', 'bosta_edited', 'confirmed_in_chat'].includes(o.state)).length), tone: 'ok' },
        { label: 'Cancelled', value: C.num(S6.filter((o) => o.state === 'cancelled').length) },
        { label: 'No answer', value: C.num(S6.filter((o) => o.state === 'no_answer').length), tone: S6.some((o) => o.state === 'no_answer') ? 'bad' : 'ok' },
      ]) + C.table({
        empty: 'No website orders yet',
        rows: S6,
        columns: [
          { label: 'Order', html: (o) => `<b>${C.esc(o.order_name || '')}</b>` },
          { label: 'Date', hideMobile: true, html: (o) => C.esc(C.date(o.created_at)) },
          { label: 'Customer', html: (o) => `<span dir="auto">${C.esc(o.customer_name || '')}</span>` },
          { label: 'Governorate', hideMobile: true, html: (o) => `<span dir="auto">${C.esc(o.governorate || '')}</span>` },
          { label: 'Status', html: (o) => C.status(...(S06[o.state] || [o.state, 'info'])) },
          { label: 'Note', hideMobile: true, html: (o) => `<span dir="auto">${C.esc(o.cancel_reason || o.call_reason || (o.bosta_edit_open ? 'Bosta edit needed' : '') || o.send_error || '')}</span>` },
          { label: 'Total', num: true, html: (o) => C.money(o.total) },
        ],
      }), 'Every cash-on-delivery website order is confirmed on WhatsApp before pickup. Staff list: Google Sheet «OpsComm - Pre-Pickup List».'),
    );
    wire();
  },
};
