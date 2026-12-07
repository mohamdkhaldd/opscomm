// Conversations > Bot tab (S02 - Brain): what the bot could not answer, topics of conversations, shelf-life dates.
const TOPIC_EN = { 'أسعار ومنتجات': 'Prices & products', 'شحن': 'Shipping', 'حالة أوردر': 'Order status', 'عمل أوردر': 'New order',
  'شكوى': 'Complaint', 'تغيير عنوان أو إلغاء': 'Change / cancel', 'مكونات وحساسية': 'Ingredients & allergy', 'غيره': 'Other' };
const RES = { bot: ['Bot', 'ok'], staff: ['Staff', 'info'], none: ['Waiting', 'wait'] };

const view = {
  async render(el, ctx, back) {
    const { sb, C, page, isAdmin } = ctx;
    const head = (extra = '') => C.pageHead(page.title, 'The bot (S02): questions it could not answer, conversation topics, shelf life.', '<button class="btn" id="rf">Refresh</button>', page.group)
      + `<div class="tabs-top" style="margin-bottom:14px">${C.seg(['Messages', 'Bot'], 1)}</div>` + extra;
    el.innerHTML = head(C.loading());
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    const [lab, unk, info, life, chats, ords, revs] = await Promise.all([
      sb.from('s02_conversation_labels').select('*').gte('created_at', since).order('session_end', { ascending: false }).limit(500),
      sb.from('s02_unknown_questions').select('id,question,bot_reply,channel,status,created_at').neq('channel', 'test').order('created_at', { ascending: false }).limit(100),
      sb.from('s02_product_info').select('shopify_product_id,title,product_type').order('product_type'),
      sb.from('s02_shelf_life').select('*'),
      sb.rpc('s02_admin_conversations'),
      sb.rpc('s02_chat_orders', { p_days: 14 }),
      sb.rpc('s02_review_list', { p_days: 14 }),
    ]);
    const err = [lab, unk, info, life, chats, ords, revs].find((r) => r.error);
    if (err) { el.innerHTML = head(C.errorBox('Could not load bot data', err.error.message)); wire(); return; }
    const L = lab.data, open = unk.data.filter((u) => u.status === 'open');
    const byBot = L.filter((l) => l.resolved_by === 'bot').length;
    const counts = {};
    L.forEach((l) => { counts[l.main_topic] = (counts[l.main_topic] || 0) + 1; });
    const exp = Object.fromEntries(life.data.map((r) => [String(r.shopify_product_id), r]));
    const months = (d) => { if (!d) return null; const a = new Date(), b = new Date(d); return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); };
    const alertM = Number(ctx.settings?.s02_expiry_alert_months ?? 3);
    el.innerHTML = head(
      C.kpis([
        { label: 'Conversations (7 days)', value: C.num(L.length), hero: true },
        { label: 'Solved by the bot', value: L.length ? Math.round((byBot / L.length) * 100) + '%' : '—', note: `${byBot} of ${L.length}`, tone: 'ok' },
        { label: 'Handed to staff', value: C.num(L.filter((l) => l.resolved_by !== 'bot').length), tone: 'info' },
        { label: 'Unanswered questions', value: C.num(open.length), tone: open.length ? 'wait' : 'ok', note: 'need a fixed answer' },
      ])
      + C.panel('Orders from the chat (14 days)', C.table({
        empty: 'No bills sent yet',
        rows: ords.data || [],
        columns: [
          { label: 'Bill sent', html: (o) => C.esc(C.date(o.billed_at)) },
          { label: 'Customer', html: (o) => `<span dir="auto">${C.esc(o.name || '')}</span>` },
          { label: 'Channel', hideMobile: true, key: 'channel' },
          { label: 'Result', html: (o) => (o.state === 'ordered' ? C.status('Order ' + (o.order || ''), 'ok') : C.status('Did not finish', 'bad')) },
          { label: 'Total', num: true, html: (o) => (o.total ? C.money(o.total) : '') },
        ],
      }), 'Did not finish = the bot sent the bill but no order was created. Follow up with the customer.')
      + C.panel('Chats with the bot', C.table({
        empty: 'No chats in the last 30 days',
        rows: chats.data || [],
        columns: [
          { label: 'Customer', html: (c) => `<span dir="auto">${C.esc(c.name || '')}</span>` },
          { label: 'Channel', hideMobile: true, key: 'channel' },
          { label: 'Last message', hideMobile: true, html: (c) => C.esc(C.date(c.last_inbound_at)) },
          { label: 'Bot', html: (c) => (c.paused ? C.status('With staff (bot silent)', 'wait') : C.status('Bot answering', 'ok')) },
          { label: '', html: (c) => isAdmin ? `${c.paused ? `<button class="btn" data-act="resume" data-cv="${c.conversation_id}">Resume bot</button> ` : ''}<button class="btn" data-act="reset" data-cv="${c.conversation_id}">Reset chat (test)</button>` : '' },
        ],
      }), 'Resume bot = the bot answers again. Reset chat = the bot forgets this chat (testing only).')
      + C.panel('Review bot replies (14 days)', C.table({
        empty: 'No bot replies yet',
        rows: (revs.data || []).slice(0, 150),
        columns: [
          { label: 'Time', html: (r) => C.esc(C.date(r.at)) },
          { label: 'Customer said', html: (r) => `<span dir="auto">${C.esc(r.customer || '')}</span>` },
          { label: 'Bot replied', html: (r) => `<span dir="auto" style="white-space:pre-line">${C.esc(r.bot || '')}</span>` },
          { label: 'Review', html: (r) => r.verdict ? C.status(r.verdict === 'ok' ? 'OK' : 'Wrong' + (r.note ? ': ' + r.note : ''), r.verdict === 'ok' ? 'ok' : 'bad')
            : `<button class="btn" data-rv="${r.message_id}" data-v="ok">OK</button> <button class="btn" data-rv="${r.message_id}" data-v="wrong">Wrong</button>` },
        ],
      }), 'Check every reply in the first 2 weeks. Wrong = write what it should have said.')
      + C.panel('Topics (7 days)', Object.keys(counts).length
        ? C.splitBars(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([t, v]) => ({ label: TOPIC_EN[t] || t, value: v })))
        : '<div class="empty">No labelled conversations yet. A conversation is labelled 30 minutes after it goes quiet.</div>')
      + C.panel('Questions the bot could not answer', C.table({
        empty: 'Nothing yet',
        rows: unk.data,
        columns: [
          { label: 'Time', html: (u) => C.esc(C.date(u.created_at)) },
          { label: 'Question', html: (u) => `<span dir="auto">${C.esc(u.question)}</span>` },
          { label: 'Channel', hideMobile: true, key: 'channel' },
          { label: 'Status', html: (u) => C.status(u.status === 'open' ? 'Open' : u.status === 'added' ? 'Answer added' : 'Ignored', u.status === 'open' ? 'wait' : 'ok') },
          { label: '', html: (u) => isAdmin && u.status === 'open' ? `<button class="btn" data-uq="${u.id}" data-st="added">Added</button> <button class="btn" data-uq="${u.id}" data-st="ignored">Ignore</button>` : '' },
        ],
      }), 'Add the answer to s02-faq.md, then mark it Added')
      + C.panel('Conversation topics', C.table({
        empty: 'No labelled conversations yet',
        rows: L.slice(0, 60),
        columns: [
          { label: 'Ended', html: (l) => C.esc(C.date(l.session_end)) },
          { label: 'Topic', html: (l) => C.esc(TOPIC_EN[l.main_topic] || l.main_topic) + (l.other_topics.length ? ` <small>+ ${C.esc(l.other_topics.map((t) => TOPIC_EN[t] || t).join(', '))}</small>` : '') },
          { label: 'Solved by', html: (l) => C.status(...(RES[l.resolved_by] || [l.resolved_by, 'info'])) },
          { label: 'Handoff reason', hideMobile: true, html: (l) => C.esc(l.handoff_reason || '') },
          { label: 'Order', hideMobile: true, html: (l) => (l.created_order ? C.status('Yes', 'ok') : '') },
          { label: 'Messages', num: true, hideMobile: true, key: 'message_count' },
        ],
      }))
      + C.panel('Shelf life', C.table({
        rows: info.data,
        columns: [
          { label: 'Product', html: (p) => C.esc(p.title) },
          { label: 'Type', hideMobile: true, key: 'product_type' },
          { label: 'Expiry date', html: (p) => isAdmin
            ? `<input class="input" type="date" data-exp="${p.shopify_product_id}" value="${C.esc(exp[p.shopify_product_id]?.expiry_date || '')}">`
            : C.esc(exp[p.shopify_product_id]?.expiry_date || '—') },
          { label: 'Months left', num: true, html: (p) => { const m = months(exp[p.shopify_product_id]?.expiry_date); return m === null ? '—' : m <= alertM ? C.status(m + ' months', 'bad') : C.esc(m); } },
        ],
      }), isAdmin ? 'Pick a date and it saves. The bot tells customers the months left. Alert months: Settings.' : 'Read only'),
    );
    wire();
    function wire() {
      el.querySelector('#rf').onclick = () => view.render(el, ctx, back);
      el.querySelectorAll('.tabs-top [data-seg]').forEach((b) => { b.onclick = () => (Number(b.dataset.seg) === 0 ? back() : null); });
      el.querySelectorAll('[data-rv]').forEach((b) => {
        b.onclick = async () => {
          let note = null;
          if (b.dataset.v === 'wrong') {
            const cell = b.closest('td');
            if (!cell.querySelector('input')) { cell.insertAdjacentHTML('beforeend', '<div><input class="input" placeholder="What should it say?"> <button class="btn" data-save>Save</button></div>'); cell.querySelector('[data-save]').onclick = async () => { const { error } = await sb.rpc('s02_review_save', { p_message: b.dataset.rv, p_verdict: 'wrong', p_note: cell.querySelector('input').value }); cell.innerHTML = error ? C.esc(error.message) : C.status('Wrong', 'bad'); }; }
            return;
          }
          const { error } = await sb.rpc('s02_review_save', { p_message: b.dataset.rv, p_verdict: 'ok', p_note: note });
          b.closest('td').innerHTML = error ? C.esc(error.message) : C.status('OK', 'ok');
        };
      });
      el.querySelectorAll('[data-act]').forEach((b) => {
        b.onclick = async () => {
          b.disabled = true; b.textContent = '...';
          const { error } = await sb.rpc('s02_admin_action', { p_conversation: b.dataset.cv, p_action: b.dataset.act });
          if (error) { b.textContent = 'Error'; b.title = error.message; b.disabled = false; return; }
          view.render(el, ctx, back);
        };
      });
      el.querySelectorAll('[data-uq]').forEach((b) => {
        b.onclick = async () => {
          const { error } = await sb.from('s02_unknown_questions').update({ status: b.dataset.st }).eq('id', b.dataset.uq);
          if (error) { b.title = error.message; b.textContent = 'Error'; } else b.closest('tr').querySelector('td:nth-child(4)').innerHTML = C.status(b.dataset.st === 'added' ? 'Answer added' : 'Ignored', 'ok');
        };
      });
      el.querySelectorAll('[data-exp]').forEach((inp) => {
        inp.onchange = async () => {
          const id = Number(inp.dataset.exp);
          const r = inp.value
            ? await sb.from('s02_shelf_life').upsert({ shopify_product_id: id, expiry_date: inp.value, updated_at: new Date().toISOString() })
            : await sb.from('s02_shelf_life').delete().eq('shopify_product_id', id);
          inp.style.outline = r.error ? '2px solid var(--bad, #e5484d)' : '2px solid var(--ok, #30a46c)';
          if (r.error) inp.title = r.error.message;
        };
      });
    }
  },
};
export default view;
