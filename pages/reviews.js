// Page "reviews" (S11): after-delivery WhatsApp message, «كله تمام» / «في مشكلة», star ratings, reviews published on the store (Judge.me).
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const SKIP = { returned_or_refused: 'returned or refused', opted_out: 'customer said stop', open_complaint: 'open complaint', seed_phone: 'demo phone',
  not_test_customer: 'test mode: not a test customer', stale: 'too old' };
const STATE = { await_answer: 'Waiting for answer', await_rating: 'Waiting for rating', await_comment: 'Waiting for opinion', await_publish: 'Asked to publish',
  await_problem: 'Waiting for problem details', done: 'Done' };
const stars = (n) => '★'.repeat(Number(n) || 0) + '☆'.repeat(5 - (Number(n) || 0));
export default {
  async render(el, ctx) {
    const { sb, C, page } = ctx;
    const head = (x = '') => C.pageHead(page.title, 'One WhatsApp message after every delivered order (S11). Good reviews can go on the store, bad ones go to the team.',
      '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    const wire = () => { const b = el.querySelector('#rf'); if (b) b.onclick = () => this.render(el, ctx); };
    el.innerHTML = head(C.loading()); wire();
    const [sum, daily, prod, latest, reqs] = await Promise.all([
      sb.from('v_s11_summary').select('*').maybeSingle(),
      sb.from('v_s11_daily').select('*').order('day', { ascending: true }).limit(60),
      sb.from('v_s11_product_ratings').select('*').order('reviews', { ascending: false }).limit(100),
      sb.from('v_s11_latest_reviews').select('*').limit(100),
      sb.from('v_s11_requests').select('*').order('created_at', { ascending: false }).limit(200),
    ]);
    const bad = [sum, daily, prod, latest, reqs].find((r) => r.error);
    if (bad) { el.innerHTML = head(C.errorBox('Could not load reviews', bad.error.message)); wire(); return; }
    const s = sum.data || {};
    const answered = Number(s.all_good || 0) + Number(s.problems || 0);
    el.innerHTML = head(
      C.kpis([
        { label: 'Messages sent', value: C.num(s.messages_sent || 0), hero: true, note: `${C.num(s.no_answer || 0)} no answer yet`,
          spark: (daily.data || []).slice(-14).map((d) => d.sent) },
        { label: '«كله تمام»', value: C.num(s.all_good || 0), tone: 'ok', note: answered ? Math.round((s.all_good / answered) * 100) + '% of answers' : '' },
        { label: '«في مشكلة»', value: C.num(s.problems || 0), tone: s.problems ? 'bad' : 'ok', note: 'go to the inbox as complaints' },
        { label: 'Average rating', value: s.avg_rating ? Number(s.avg_rating).toFixed(1) : '—', unit: ' / 5',
          note: `${C.num(s.reviews || 0)} reviews, ${C.num(s.published || 0)} on the store, ${C.num(s.bad_reviews || 0)} bad (1-2)` },
      ])
      + C.panel('Answers per day', (daily.data || []).length ? C.barChart(daily.data.map((d) => Number(d.sent)), daily.data.map((d) => String(d.day).slice(5))) : '<div class="empty">No messages yet</div>',
        'Sent every day at 12:00 for orders delivered the day before.')
      + C.panel('Latest reviews', C.table({
        empty: 'No reviews yet',
        rows: latest.data,
        columns: [
          { label: 'Date', html: (r) => C.esc(C.date(r.created_at)) },
          { label: 'Rating', html: (r) => `<span title="${Number(r.rating)} / 5">${stars(r.rating)}</span>` },
          { label: 'Customer', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.customer_name || '')}</span>` },
          { label: 'Order', html: (r) => `<b>${C.esc(r.order_name || '')}</b>` },
          { label: 'Product', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.product_title || '')}</span>` },
          { label: 'Opinion', html: (r) => `<span dir="auto">${C.esc(r.comment || '')}</span>${r.photos ? ` <small>📷 ${Number(r.photos)}</small>` : ''}` },
          { label: 'Store', html: (r) => (r.complaint ? C.status('Complaint (bad_review)', 'bad')
            : r.published ? C.status('Published', 'ok')
            : r.publish_consent && r.publish_error ? C.status('Publish failed', 'bad')
            : r.publish_consent ? C.status('Waiting to publish', 'wait')
            : r.publish_consent === false ? C.status('Kept here only', 'info') : C.status('In progress', 'wait')) },
          { label: 'Referral', hideMobile: true, html: (r) => (r.referral_pending ? C.status('S12 will send a code', 'info') : '') },
        ],
      }), 'Published reviews go on the most expensive product of the order.')
      + C.panel('Average rating per product', C.table({
        empty: 'No ratings yet',
        rows: prod.data,
        columns: [
          { label: 'Product', html: (r) => `<span dir="auto">${C.esc(r.product_title || '')}</span>` },
          { label: 'Reviews', num: true, key: 'reviews' },
          { label: 'Average', num: true, html: (r) => `${Number(r.avg_rating).toFixed(1)} <small>${stars(Math.round(r.avg_rating))}</small>` },
          { label: 'On the store', num: true, hideMobile: true, key: 'published' },
        ],
      }))
      + C.panel('After-delivery messages', C.table({
        empty: 'No delivered orders yet',
        rows: reqs.data,
        columns: [
          { label: 'Order', html: (r) => `<b>${C.esc(r.order_name || '')}</b>` },
          { label: 'Customer', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.customer_name || '')}</span>` },
          { label: 'Delivered', hideMobile: true, html: (r) => C.esc(C.date(r.delivered_at)) },
          { label: 'Message', html: (r) => (r.status === 'sent' ? C.status('Sent ' + C.date(r.sent_at), 'ok')
            : r.status === 'skipped' ? C.status('Not sent', 'info') + ` <small>${C.esc(SKIP[r.skip_reason] || r.skip_reason || '')}</small>`
            : r.status === 'failed' ? C.status('Failed', 'bad') : C.status('Waiting', 'wait')) },
          { label: 'Answer', html: (r) => (r.answer === 'ok' ? C.status('كله تمام', 'ok') : r.answer === 'problem' ? C.status('في مشكلة', 'bad') : '') },
          { label: 'Step', hideMobile: true, html: (r) => (r.status === 'sent' ? C.esc(STATE[r.state] || r.state) : '') },
        ],
      }), 'Never sent for returned or refused orders, open complaints, or customers who said stop.'),
    );
    wire();
  },
};
