// Page "comments" (S05): daily per-post table (v_posts_daily) and the latest comments with what we did.
const CLS = { price_question: 'Price question', product_question: 'Product question', complaint: 'Complaint', praise: 'Praise', spam: 'Spam', order_intent: 'Order intent', other: 'Other' };
const ACT = { replied: ['Replied', 'ok'], spam_hidden: ['Hidden', 'info'], rate_limited: ['Rate limited', 'wait'], ignored_self: ['Own page', 'info'], ignored_reply: ['Reply to us', 'info'], claimed: ['In progress', 'wait'], pending: ['Pending', 'wait'], failed: ['Failed', 'bad'] };
const PLAT = { facebook: 'Facebook', instagram: 'Instagram' };

// what the brand decides: on or off, hide spam, and its own public replies. The private reply (price, details) is written by the system.
const TXT = [['question', 'Question or order (the details go in a private message)'], ['complaint', 'Complaint (the team gets it too)'], ['praise', 'Praise'], ['other', 'Anything else. Empty = no reply']];
const DEF = { ar: { question: 'بعتنالك التفاصيل على الخاص.', complaint: 'نعتذر لحضرتك جدًا. بعتنالك رسالة على الخاص عشان نساعدك فورًا.', praise: 'شكرًا لحضرتك، نورتنا!', other: '' },
  en: { question: 'We sent you the details in a private message.', complaint: 'We are very sorry. We sent you a private message so we can help right away.', praise: 'Thank you, we are happy you liked it!', other: '' } };
const CON = { ready: ['Connected', 'ok'], permission: ['Needs the comments permission', 'wait'], off: ['Not connected', 'info'] };
async function setup(box, { sb, C, isAdmin }) {
  const { data: s, error } = await sb.rpc('comments_state');
  if (error || !s?.texts) { box.innerHTML = C.panel('Automatic replies', C.errorBox('Cannot read the settings', error?.message)); return; }
  const dis = isAdmin ? '' : 'disabled', any = s.facebook === 'ready' || s.instagram === 'ready', d = DEF[s.lang] || DEF.ar;
  const tick = (id, on, text) => `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} ${dis}>${text}</label>`;
  box.innerHTML = C.panel('Automatic replies', `<p class="sub">When someone comments on your posts, your text below is written under the comment, and the bot sends the customer a private message right away with the price or the details, then continues the sale there like any chat. Turn on the bot in Bot settings.</p>
    <p>Facebook: ${C.status(...CON[s.facebook])} &nbsp; Instagram: ${C.status(...CON[s.instagram])}</p>
    ${any ? '' : '<p class="tone-wait">Connect Messenger or Instagram in Brand & team first. The access token needs the comments permissions written there.</p>'}
    <div style="display:grid;gap:8px;margin:10px 0">${tick('c-on', s.on, 'Answer comments automatically')}${tick('c-spam', s.hide_spam, 'Hide spam comments')}${tick('c-like', s.like_praise, 'Like nice comments (Facebook)')}</div>
    ${TXT.map(([k, label]) => `<div class="set-row"><div>${label}</div><div><input class="input" data-t="${k}" maxlength="300" dir="auto" value="${C.esc(s.texts[k] || '')}" ${dis}>${d[k] ? `<div class="sub">Ready text: <span data-raw dir="auto">${C.esc(d[k])}</span></div>` : ''}</div><div></div></div>`).join('')}
    <div style="margin-top:12px">${isAdmin ? '<button class="btn primary" id="c-save">Save</button>' : '<span class="sub">Admins only</span>'} <span class="msg" id="c-msg" role="status"></span></div>`);
  const b = box.querySelector('#c-save'); if (!b) return;
  b.onclick = async () => {
    b.disabled = true; const v = (i) => box.querySelector(i).checked, msg = box.querySelector('#c-msg');
    const r = await sb.rpc('comments_save', { p_on: v('#c-on'), p_hide_spam: v('#c-spam'), p_like: v('#c-like'), p_texts: Object.fromEntries([...box.querySelectorAll('[data-t]')].map((i) => [i.dataset.t, i.value])) });
    b.disabled = false; msg.className = 'msg tone-' + (r.error ? 'bad' : 'ok'); msg.textContent = r.error ? 'Not saved: ' + r.error.message : 'Saved';
  };
}

export default {
  async render(el, ctx) {
    const { sb, C, page, isDemo } = ctx;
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
      if (!isDemo) { const box = document.createElement('div'); box.style.marginBottom = '16px'; el.querySelector('.page-head').after(box); await setup(box, ctx); }
    };
    await draw();
  },
};
