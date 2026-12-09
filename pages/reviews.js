// Page "reviews" (S11 + S23): after-delivery WhatsApp message (S11) and OpsComm Reviews, our own review program (S23):
// moderation tabs Pending / Published / Hidden, approve / hide / reply, search and filters. The store reads product metafields
// that n8n `S23 - Sync Store` writes every 2 minutes.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const SKIP = { returned_or_refused: 'returned or refused', opted_out: 'customer said stop', open_complaint: 'open complaint', seed_phone: 'demo phone',
  not_test_customer: 'test mode: not a test customer', stale: 'too old', email_form: 'answered by e-mail form' };
const STATE = { await_answer: 'Waiting for answer', await_rating: 'Waiting for rating', await_comment: 'Waiting for opinion', await_publish: 'Asked to publish',
  await_problem: 'Waiting for problem details', done: 'Done' };
const WHY = { bad_review: 'Bad review (1-2): never on the store, handled in the inbox', no_consent: 'Customer said keep it private',
  awaiting_customer: 'Customer has not answered the publish question yet', needs_approval: 'Below the auto-publish rating: needs approval',
  staff: 'Hidden by the team' };
const TABS = ['Pending', 'Published', 'Hidden'];
const TAB_KEY = ['pending', 'published', 'hidden'];
const stars = (n) => '★'.repeat(Number(n) || 0) + '☆'.repeat(5 - (Number(n) || 0));
const st = { tab: 0, q: '', product: '', rating: '' };

export default {
  async render(el, ctx) {
    const { sb, C, page } = ctx;
    const head = (x = '') => C.pageHead(page.title, 'One WhatsApp message after every delivered order (S11). OpsComm Reviews (S23) shows approved reviews on the store; bad ones go to the team.',
      '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    const wire = () => { const b = el.querySelector('#rf'); if (b) b.onclick = () => this.render(el, ctx); };
    el.innerHTML = head(C.loading()); wire();
    const [sum, daily, prod, all, reqs] = await Promise.all([
      sb.from('v_s11_summary').select('*').maybeSingle(),
      sb.from('v_s11_daily').select('*').order('day', { ascending: true }).limit(60),
      sb.from('v_s11_product_ratings').select('*').order('reviews', { ascending: false }).limit(100),
      sb.from('v_s23_reviews').select('*').order('created_at', { ascending: false }).limit(500),
      sb.from('v_s11_requests').select('*').order('created_at', { ascending: false }).limit(200),
    ]);
    const bad = [sum, daily, prod, all, reqs].find((r) => r.error);
    if (bad) { el.innerHTML = head(C.errorBox('Could not load reviews', bad.error.message)); wire(); return; }
    const s = sum.data || {};
    const rows = all.data || [];
    const count = (k) => rows.filter((r) => r.status === k).length;
    const answered = Number(s.all_good || 0) + Number(s.problems || 0);
    const products = [...new Map(rows.filter((r) => r.product_id).map((r) => [String(r.product_id), r.product_title || String(r.product_id)])).entries()];

    const storePanel = () => {
      const q = st.q.trim().toLowerCase();
      const list = rows.filter((r) => r.status === TAB_KEY[st.tab]
        && (!st.product || String(r.product_id) === st.product)
        && (!st.rating || String(r.rating) === st.rating)
        && (!q || [r.comment, r.customer_name, r.order_name, r.product_title, r.phone].some((x) => String(x || '').toLowerCase().includes(q))));
      const tabs = C.seg(TABS.map((t, i) => `${t} (${count(TAB_KEY[i])})`), st.tab);
      const filters = `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">${tabs}
        <input class="input" id="rq" placeholder="Search text, customer, order" value="${C.esc(st.q)}" style="max-width:240px">
        <select class="input" id="rp" style="max-width:220px"><option value="">All products</option>${products.map(([id, t]) => `<option value="${C.esc(id)}" ${st.product === id ? 'selected' : ''}>${C.esc(t)}</option>`).join('')}</select>
        <select class="input" id="rr" style="max-width:130px"><option value="">All ratings</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${st.rating === String(n) ? 'selected' : ''}>${n} stars</option>`).join('')}</select></div>`;
      const actions = (r) => {
        const b = [];
        if (r.status !== 'published' && r.rating >= 3 && r.publish_consent === true) b.push(`<button class="btn" data-act="approve" data-id="${r.id}">Approve</button>`);
        if (r.status !== 'hidden') b.push(`<button class="btn" data-act="hide" data-id="${r.id}">Hide</button>`);
        if (r.status === 'hidden' && r.hidden_reason === 'staff') b.push(`<button class="btn" data-act="reset" data-id="${r.id}">Undo hide</button>`);
        if (r.rating >= 3) b.push(`<button class="btn" data-act="reply" data-id="${r.id}">${r.reply ? 'Edit reply' : 'Reply'}</button>`);
        return `<div style="display:flex;gap:6px;flex-wrap:wrap">${b.join('')}</div>`;
      };
      return C.panel('Store reviews (OpsComm Reviews)', filters + C.table({
        empty: 'Nothing here',
        rows: list,
        columns: [
          { label: 'Date', html: (r) => C.esc(C.date(r.created_at)) },
          { label: 'Rating', html: (r) => `<span title="${Number(r.rating)} / 5">${stars(r.rating)}</span>` },
          { label: 'Customer', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.first_name || '')}</span> <small>${C.esc(r.order_name || '')}</small>` },
          { label: 'Product', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.product_title || '')}</span>` },
          { label: 'Review', html: (r) => `<span dir="auto">${C.esc(r.comment || '')}</span>`
            + (r.photos ? ` <small>${Number(r.photos)} photo${r.photos > 1 ? 's' : ''}</small>` : '')
            + (r.reply ? `<div style="margin-top:6px;opacity:.8"><small>Reply:</small> <span dir="auto">${C.esc(r.reply)}</span></div>` : '') },
          { label: 'Info', hideMobile: true, html: (r) => [
            r.verified ? C.status('Verified purchase', 'ok') : C.status('Not verified', 'info'),
            r.source === 'email' ? C.status('E-mail form', 'info') : '',
            r.complaint ? C.status('bad_review', 'bad') : '',
            r.hidden_reason ? `<div><small>${C.esc(WHY[r.hidden_reason] || r.hidden_reason)}</small></div>` : '',
            r.status === 'published' ? `<div><small>${r.synced_at ? 'On the store ' + C.esc(C.date(r.synced_at)) : 'Going to the store (within 2 minutes)'}</small></div>` : '',
          ].join(' ') },
          { label: '', html: actions },
        ],
      }), 'Rating 3+ with the customer\'s consent goes on the store automatically. 1-2 never shows. Only the first name is shown.');
    };

    const draw = () => {
      el.innerHTML = head(
        C.kpis([
          { label: 'Messages sent', value: C.num(s.messages_sent || 0), hero: true, note: `${C.num(s.no_answer || 0)} no answer yet`,
            spark: (daily.data || []).slice(-14).map((d) => d.sent) },
          { label: '«كله تمام»', value: C.num(s.all_good || 0), tone: 'ok', note: answered ? Math.round((s.all_good / answered) * 100) + '% of answers' : '' },
          { label: 'Waiting for approval', value: C.num(rows.filter((r) => r.status === 'pending' && r.hidden_reason === 'needs_approval').length),
            tone: 'wait', note: `${C.num(count('pending'))} pending in total` },
          { label: 'Average rating', value: s.avg_rating ? Number(s.avg_rating).toFixed(1) : '—', unit: ' / 5',
            note: `${C.num(s.reviews || 0)} reviews, ${C.num(count('published'))} on the store, ${C.num(s.bad_reviews || 0)} bad (1-2)` },
        ])
        + storePanel()
        + C.panel('Answers per day', (daily.data || []).length ? C.barChart(daily.data.map((d) => Number(d.sent)), daily.data.map((d) => String(d.day).slice(5))) : '<div class="empty">No messages yet</div>',
          'Sent every day at 12:00 for orders delivered the day before.')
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
              : r.status === 'failed' ? C.status('Failed: review link goes by e-mail', 'bad') : C.status('Waiting', 'wait')) },
            { label: 'Answer', html: (r) => (r.answer === 'ok' ? C.status('كله تمام', 'ok') : r.answer === 'problem' ? C.status('في مشكلة', 'bad') : '') },
            { label: 'Step', hideMobile: true, html: (r) => (r.status === 'sent' ? C.esc(STATE[r.state] || r.state) : '') },
          ],
        }), 'Never sent for returned or refused orders, open complaints, or customers who said stop.'),
      );
      wire();
      el.querySelectorAll('.panel [data-seg]').forEach((b) => { b.onclick = () => { st.tab = Number(b.dataset.seg); draw(); }; });
      const q = el.querySelector('#rq');
      if (q) q.onchange = () => { st.q = q.value; draw(); };
      const p = el.querySelector('#rp'); if (p) p.onchange = () => { st.product = p.value; draw(); };
      const r = el.querySelector('#rr'); if (r) r.onchange = () => { st.rating = r.value; draw(); };
      el.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => act(b.dataset.act, Number(b.dataset.id)); });
    };

    const act = async (action, id) => {
      const row = rows.find((x) => x.id === id) || {};
      if (action === 'reply') {
        C.modal('Reply to the review', `<p dir="auto" style="opacity:.8">${C.esc(row.comment || '')}</p>
          <p><small>Shown under the review on the store, as the brand.</small></p>
          <textarea class="input" id="rtxt" rows="4" dir="auto">${C.esc(row.reply || '')}</textarea>
          <div style="display:flex;gap:8px;margin-top:10px"><button class="btn primary" id="rsave">Save reply</button><span id="rmsg"></span></div>`);
        document.getElementById('rsave').onclick = async () => {
          const { data, error } = await sb.rpc('s23_moderate', { p_id: id, p_action: 'reply', p_reply: document.getElementById('rtxt').value });
          if (error || !data?.ok) { document.getElementById('rmsg').textContent = 'Could not save: ' + (error?.message || data?.error); return; }
          document.querySelector('.modal')?.remove(); this.render(el, ctx);
        };
        return;
      }
      const { data, error } = await sb.rpc('s23_moderate', { p_id: id, p_action: action });
      if (error || !data?.ok) { C.modal('Could not do that', `<p>${C.esc(error?.message || data?.error || 'error')}</p>`); return; }
      this.render(el, ctx);
    };
    draw();
  },
};
