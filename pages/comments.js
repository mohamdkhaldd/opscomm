// Page "comments" (S05): daily per-post table (v_posts_daily) and the latest comments with what we did.
const CLS = { price_question: 'Price question', product_question: 'Product question', complaint: 'Complaint', praise: 'Praise', spam: 'Spam', order_intent: 'Order intent', other: 'Other' };
const ACT = { replied: ['Replied', 'ok'], spam_hidden: ['Hidden', 'info'], rate_limited: ['Rate limited', 'wait'], ignored_self: ['Own page', 'info'], ignored_reply: ['Reply to us', 'info'], claimed: ['In progress', 'wait'], pending: ['Pending', 'wait'], failed: ['Failed', 'bad'] };
const PLAT = { facebook: 'Facebook', instagram: 'Instagram' };

export default {
  async render(el, { sb, C, page }) {
    const draw = async () => {
      el.innerHTML = C.pageHead(page.title, 'Comments on posts: what was asked, what we answered, and how many moved to DM.', '<button class="btn" id="rf">Refresh</button>', page.group) + C.loading();
      const [d, c] = await Promise.all([
        sb.from('v_posts_daily').select('*').order('day', { ascending: false }).limit(200),
        sb.from('s05_comments').select('comment_id,platform,author_name,body,post_url,class,action,public_reply,private_status,hidden,liked,handoff,received_at,answered_at').not('comment_id', 'like', 'test.%').order('received_at', { ascending: false }).limit(100),
      ]);
      const err = d.error || c.error;
      if (err) { el.innerHTML = C.pageHead(page.title, '', '', page.group) + C.errorBox('Could not load comments', err.message); return; }
      const days = d.data || [], rows = c.data || [];
      const sum = (k) => days.reduce((a, r) => a + Number(r[k] || 0), 0);
      const secs = rows.filter((r) => r.answered_at).map((r) => (new Date(r.answered_at) - new Date(r.received_at)) / 1000);
      const avg = secs.length ? Math.round(secs.reduce((a, b) => a + b, 0) / secs.length) : null;
      const link = (u) => u ? `<a href="${C.esc(u)}" target="_blank" rel="noopener">open post</a>` : '';
      el.innerHTML = C.pageHead(page.title, 'Comments on posts: what was asked, what we answered, and how many moved to DM.', '<button class="btn" id="rf">Refresh</button>', page.group)
        + C.kpis([
          { label: 'Comments (all days shown)', value: C.num(sum('comments')) },
          { label: 'Moved to DM', value: C.num(sum('moved_to_dm')) },
          { label: 'Orders from comments', value: C.num(sum('orders')) },
          { label: 'Complaints', value: C.num(sum('complaints')), tone: sum('complaints') ? 'wait' : undefined },
          { label: 'Avg reply time', value: avg == null ? '-' : avg + ' s' },
        ])
        + C.panel('Per post, per day', C.table({
          empty: 'No comments yet',
          rows: days,
          columns: [
            { label: 'Day', html: (r) => C.esc(r.day) },
            { label: 'Platform', hideMobile: true, html: (r) => C.esc(PLAT[r.platform] || r.platform) },
            { label: 'Post', html: (r) => link(r.post_url) },
            { label: 'Comments', html: (r) => C.num(r.comments) },
            { label: 'Price questions', hideMobile: true, html: (r) => C.num(r.price_questions) },
            { label: 'Complaints', hideMobile: true, html: (r) => C.num(r.complaints) },
            { label: 'Spam', hideMobile: true, html: (r) => C.num(r.spam) },
            { label: 'Moved to DM', html: (r) => C.num(r.moved_to_dm) },
            { label: 'Orders', html: (r) => C.num(r.orders) },
          ],
        }))
        + C.panel('Latest comments', C.table({
          empty: 'No comments yet',
          rows,
          columns: [
            { label: 'Time', html: (r) => C.esc(C.date(r.received_at)) },
            { label: 'Who', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.author_name || '')}</span>` },
            { label: 'Comment', html: (r) => `<span dir="auto">${C.esc(r.body || '')}</span>` },
            { label: 'Type', hideMobile: true, html: (r) => C.esc(CLS[r.class] || r.class || '-') },
            { label: 'Public reply', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.public_reply || (r.hidden ? '(hidden)' : ''))}</span>` },
            { label: 'DM', html: (r) => r.private_status === 'sent' ? C.status('Sent', 'ok') : r.private_status ? C.status(r.private_status, 'wait') : '' },
            { label: 'Status', html: (r) => { const a = ACT[r.action] || [r.action, 'info']; return C.status(a[0], a[1]) + (r.handoff ? ' ' + C.status('Team', 'wait') : ''); } },
          ],
        }));
      el.querySelector('#rf').onclick = draw;
    };
    await draw();
  },
};
