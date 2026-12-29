// Bot settings per brand: standard questions + policies (brand_profile.bot) and custom Q&A (s02_faq). Writes are admin-only (RLS).
const ACTIONS = { reply: 'Reply', reply_handoff: 'Reply and hand off', handoff_silent: 'Hand off silently' };
const LABELS = ['ai_no_answer', 'order_change', 'damaged_product', 'missing_item', 'shipping_issue'];
const DEMO_NOTE = '<p>The demo brand keeps its own setup. These settings apply to other brands.</p>';
// [key, title, where the data comes from, brand writes the data]
const STD = [
  ['price', 'Product price', 'Shopify'], ['sizes', 'Sizes and variants', 'Shopify'], ['availability', 'In stock or sold out', 'Shopify'],
  ['details', 'Product details and ingredients', 'Shopify description'], ['offers', 'Offers and discount codes', 'Your text', 1],
  ['shelf_life', 'Shelf life and storage', 'Your text', 1], ['compare', 'Difference between two products', 'Shopify description'],
  ['out_of_stock', 'Product is sold out', 'Your text', 1], ['not_sold', 'Product we do not sell', 'Your text', 1],
  ['order_status', 'Where is my order', 'Orders and Bosta'], ['order_late', 'Order is late', 'Orders and Bosta'], ['cancel_change', 'Cancel or change an order', 'Policies tab'],
  ['shipping', 'Shipping fee and delivery time', 'Policies tab'], ['payment', 'Payment methods', 'Your text', 1], ['returns', 'Returns and exchange', 'Your text', 1],
  ['damaged', 'Damaged or missing item', 'Your text', 1], ['how_to_order', 'How to order', 'Your text', 1], ['hours', 'Working hours and branches', 'Your text', 1],
  ['human', 'Wants to talk to a person', 'Hand off'], ['wholesale', 'Wholesale or gifts', 'Your text', 1], ['price_objection', 'Says it is expensive or asks for a discount', 'Your text', 1],
  ['complaint', 'Upset customer or complaint', 'Hand off'], ['thanks', 'Thanks and goodbye', 'Your text', 1], ['media', 'Sends a photo or voice note', 'Your text', 1], ['unclear', 'Message is not clear', 'Your text', 1],
];

// what the system fills in between the two lines
const MIDDLE = {
  price: 'Product name: price (EGP)', sizes: 'Available sizes and variants with prices', availability: 'In stock or sold out', details: 'Details from the product description',
  compare: 'The difference, from both product descriptions', order_status: 'Order number and current status', order_late: 'Order status and tracking',
  cancel_change: 'Your cancel rule from the Policies tab', shipping: 'Shipping fee for the governorate and delivery time', human: 'The chat goes to your team', complaint: 'The chat goes to your team',
};

export default {
  async render(root, ctx) {
    const { C, page } = ctx, tab = ctx.state.botTab || 0;
    root.innerHTML = C.pageHead('Bot settings', '', '', page.group)
      + `<div id="tabs" style="margin-bottom:12px">${C.seg(['Standard questions', 'Custom questions', 'Policies'], tab)}</div><div id="body"></div>`;
    root.querySelectorAll('#tabs [data-seg]').forEach((b) => { b.onclick = () => { ctx.state.botTab = Number(b.dataset.seg); this.render(root, ctx); }; });
    return [standard, faq, policies][tab](root.querySelector('#body'), ctx);
  },
};

async function standard(el, { sb, C, isAdmin: admin, isDemo }) {
  const isAdmin = admin && !isDemo;   // demo: preview only, these settings do not change the demo bot
  const { data, error } = await sb.from('brand_profile').select('brand_id,bot').single();
  if (error) { el.innerHTML = C.errorBox('Cannot read the settings', error.message); return; }
  const bot = data.bot || {}, std = bot.std || {}, dis = isAdmin ? '' : 'disabled';
  const card = ([k, title, source, own]) => {
    const v = std[k] || {};
    const area = (n, label) => `<textarea class="input" name="${n}" rows="2" dir="auto" placeholder="${label}" ${dis}>${C.esc(v[n] || '')}</textarea>`;
    return `<form data-key="${k}" style="display:grid;gap:6px;margin-bottom:18px">
      <div><b>${title}</b> <span class="sub">Data: ${source}</span></div>
      ${area('before', 'Opening line (optional)')}${own ? area('info', 'Middle: write your answer') : `<div class="input sub" style="border-style:dashed">Middle (filled automatically): ${MIDDLE[k]}</div>`}${area('after', 'Closing line (optional)')}
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        ${isAdmin ? '<label class="sub">Image (optional) <input type="file" name="file" accept="image/jpeg,image/png"></label>' : ''}
        ${v.image ? `<a href="${C.esc(v.image)}" target="_blank" rel="noopener">Current image</a> <label><input type="checkbox" name="drop"> Remove</label>` : ''}
        <label><input type="checkbox" name="on" ${v.on === false ? '' : 'checked'} ${dis}> Bot uses this answer</label>
        ${isAdmin ? '<button class="btn primary">Save</button>' : ''}<span class="msg"></span></div></form>`;
  };
  el.innerHTML = (isDemo ? C.panel('Preview only', '<p>You are signed in to the demo brand, so these fields are locked. Sign in with your own brand account to edit them.</p>') : '')
    + C.panel('Standard questions', STD.map(card).join(''));
  el.querySelectorAll('form').forEach((fm) => { fm.onsubmit = async (e) => {
    e.preventDefault();
    const k = fm.dataset.key, msg = fm.querySelector('.msg'), val = (n) => fm.elements.namedItem(n)?.value.trim() || '';
    const fail = (t) => { msg.className = 'msg tone-bad'; msg.textContent = 'Not saved: ' + t; };
    let image = fm.elements.namedItem('drop')?.checked ? '' : (std[k]?.image || '');
    const file = fm.elements.namedItem('file')?.files[0];
    if (file) {
      const path = `${data.brand_id}/${k}-${Date.now()}.${file.type === 'image/png' ? 'png' : 'jpg'}`;
      const up = await sb.storage.from('brand-bot-images').upload(path, file, { contentType: file.type });
      if (up.error) return fail(up.error.message);
      image = sb.storage.from('brand-bot-images').getPublicUrl(path).data.publicUrl;
    }
    // read again so saving one card never drops what another tab saved
    const cur = await sb.from('brand_profile').select('bot').single();
    if (cur.error) return fail(cur.error.message);
    const next = { ...(cur.data.bot || {}) };
    next.std = { ...(next.std || {}), [k]: { before: val('before'), info: val('info'), after: val('after'), image, on: fm.elements.namedItem('on').checked } };
    const r = await sb.from('brand_profile').update({ bot: next, updated_at: new Date().toISOString() }).eq('brand_id', data.brand_id).select('brand_id');
    if (r.error || r.data?.length !== 1) return fail(r.error?.message || 'no permission');
    std[k] = next.std[k];
    msg.className = 'msg tone-ok'; msg.textContent = 'Saved';
  }; });
}

async function faq(el, { sb, C, isAdmin }) {
  const [f, u] = await Promise.all([
    sb.from('s02_faq').select('id,question,question_variants,answer,action,handoff_label,active').order('id'),
    sb.from('s02_unknown_questions').select('id,question').eq('status', 'open').order('id', { ascending: false }).limit(20)]);
  if (f.error) { el.innerHTML = C.errorBox('Cannot read the questions', f.error.message); return; }
  const dis = isAdmin ? '' : 'disabled';
  const opt = (map, v) => Object.entries(map).map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
  const form = (q) => `<form data-id="${q.id || ''}" style="display:grid;gap:6px;margin-bottom:14px">
    <input class="input" name="question" required placeholder="Question" value="${C.esc(q.question || '')}" ${dis}>
    <textarea class="input" name="variants" rows="2" placeholder="Other ways to ask it, one per line" ${dis}>${C.esc((q.question_variants || []).join('\n'))}</textarea>
    <textarea class="input" dir="auto" name="answer" rows="3" placeholder="The exact answer" ${dis}>${C.esc(q.answer || '')}</textarea>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <select class="input" name="action" ${dis}>${opt(ACTIONS, q.action || 'reply')}</select>
      <select class="input" name="label" ${dis}>${opt(Object.fromEntries(LABELS.map((l) => [l, l])), q.handoff_label || 'ai_no_answer')}</select>
      <label><input type="checkbox" name="active" ${q.active === false ? '' : 'checked'} ${dis}> On</label>
      ${isAdmin ? '<button class="btn primary">Save</button>' : ''}<span class="msg"></span></div></form>`;
  const open = (u.data || []).map((x) => `<button class="btn" data-unknown="${x.id}" data-q="${C.esc(x.question)}" ${dis}>${C.esc(x.question)}</button>`).join(' ');
  el.innerHTML = (open ? C.panel('Questions the bot could not answer', open) : '')
    + C.panel('New question', form({})) + C.panel('Current questions', f.data.map(form).join('') || '<p class="muted">No questions yet.</p>');
  let unknown = null;
  el.querySelectorAll('[data-unknown]').forEach((b) => { b.onclick = () => {
    unknown = b.dataset.unknown;
    const n = el.querySelector('form[data-id=""]'); n.question.value = b.dataset.q; n.answer.focus();
  }; });
  el.querySelectorAll('form').forEach((fm) => { fm.onsubmit = async (e) => {
    e.preventDefault();
    const msg = fm.querySelector('.msg'), action = fm.elements.namedItem('action').value;
    const row = { question: fm.elements.question.value.trim(), question_variants: fm.elements.variants.value.split('\n').map((s) => s.trim()).filter(Boolean),
      answer: fm.elements.answer.value.trim() || null, action, handoff_label: action === 'reply' ? null : fm.elements.label.value,
      active: fm.elements.active.checked, source: 'page', updated_at: new Date().toISOString() };
    if (action !== 'handoff_silent' && !row.answer) { msg.className = 'msg tone-bad'; msg.textContent = 'Write the answer'; return; }
    const id = fm.dataset.id;
    const r = id ? await sb.from('s02_faq').update(row).eq('id', id).select('id')
      : await sb.from('s02_faq').insert({ ...row, key: 'p_' + Date.now(), section: 'تانية' }).select('id');
    if (r.error || !r.data?.length) { msg.className = 'msg tone-bad'; msg.textContent = 'Not saved: ' + (r.error?.message || 'no permission'); return; }
    if (!id && unknown) await sb.from('s02_unknown_questions').update({ status: 'added' }).eq('id', unknown);
    if (!id) return faq(el, { sb, C, isAdmin });
    msg.className = 'msg tone-ok'; msg.textContent = 'Saved';
  }; });
}

async function policies(el, { sb, C, isAdmin, isDemo }) {
  if (isDemo) { el.innerHTML = C.panel('Policies', DEMO_NOTE); return; }
  const { data, error } = await sb.from('brand_profile').select('brand_id,bot,policies,tone,delivery_days').single();
  if (error) { el.innerHTML = C.errorBox('Cannot read the settings', error.message); return; }
  const b = data.bot || {}, dis = isAdmin ? '' : 'disabled';
  const line = (n, label, v) => `<label style="display:grid;gap:4px">${label}<input class="input" name="${n}" value="${C.esc(v || '')}" ${dis}></label>`;
  const area = (n, label, v) => `<label style="display:grid;gap:4px">${label}<textarea class="input" name="${n}" rows="3" ${dis}>${C.esc(v || '')}</textarea></label>`;
  const check = (n, label, v) => `<label><input type="checkbox" name="${n}" ${v ? 'checked' : ''} ${dis}> ${label}</label>`;
  el.innerHTML = C.panel('Bot policies', `<form style="display:grid;gap:10px">
    ${area('description', 'What the brand sells', b.description)}${area('tone', 'Tone of voice', data.tone)}
    ${check('take_orders', 'The bot can take orders in chat', b.take_orders)}${check('allow_cancel', 'Cancel and change are allowed', b.allow_cancel)}
    ${area('cancel_note', 'What the bot says about cancelling', b.cancel_note)}
    ${area('handoff_when', 'When to hand off to the team', b.handoff_when)}${area('handoff_message', 'What the customer is told on hand off', b.handoff_message)}
    ${area('policies', 'Other policies', data.policies)}
    ${line('delivery_days', 'Delivery time', data.delivery_days)}${line('free_shipping_from', 'Free shipping from (EGP)', b.free_shipping_from)}
    ${line('work_hours_text', 'Team working hours', b.work_hours_text)}${line('store_url', 'Website link', b.store_url)}
    ${line('greeting', 'Greeting (first message only)', b.greeting)}
    <div>${isAdmin ? '<button class="btn primary">Save</button>' : ''} <span class="msg"></span></div></form>`);
  el.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const fm = e.target.elements, v = (n) => fm[n].value.trim(), msg = e.target.querySelector('.msg');
    const cur = await sb.from('brand_profile').select('bot').single();
    const bot = { ...(cur.data?.bot || b), take_orders: fm.take_orders.checked, allow_cancel: fm.allow_cancel.checked };
    for (const n of ['description', 'cancel_note', 'handoff_when', 'handoff_message', 'free_shipping_from', 'work_hours_text', 'store_url', 'greeting']) bot[n] = v(n);
    const r = await sb.from('brand_profile').update({ bot, tone: v('tone'), policies: v('policies'), delivery_days: v('delivery_days'), updated_at: new Date().toISOString() })
      .eq('brand_id', data.brand_id).select('brand_id');
    const ok = !r.error && r.data?.length === 1;
    msg.className = `msg tone-${ok ? 'ok' : 'bad'}`; msg.textContent = ok ? 'Saved' : 'Not saved: ' + (r.error?.message || 'no permission');
  };
}
