// Bot settings per brand: standard questions + policies (brand_profile.bot) and custom Q&A (s02_faq). Writes are admin-only (RLS).
import { testRun } from './test.js';
import { setup } from './bot-setup.js';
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
    const { C, page } = ctx, tab = ctx.state.botTab || 0, sub = ctx.state.botSub || 0;
    root.innerHTML = C.pageHead('Bot settings', '', '', page.group)
      + `<div id="tabs" style="margin-bottom:12px">${C.seg(['Set up the bot', 'Custom questions', 'Try the bot', 'Test', 'Advanced'], tab)}</div>${tab === 4 ? `<div id="subs" style="margin-bottom:12px">${C.seg(['Standard questions', 'Policies', 'Language & products'], sub)}</div>` : ''}<div id="body"></div>`;
    root.querySelectorAll('#tabs [data-seg]').forEach((b) => { b.onclick = () => { ctx.state.botTab = Number(b.dataset.seg); this.render(root, ctx); }; });
    root.querySelectorAll('#subs [data-seg]').forEach((b) => { b.onclick = () => { ctx.state.botSub = Number(b.dataset.seg); this.render(root, ctx); }; });
    return (tab === 4 ? [standard, policies, language][sub] : [setup, faq, tryBot, testRun][tab])(root.querySelector('#body'), ctx);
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
    next.std = { ...(next.std || {}), [k]: { before: val('before'), info: val('info'), after: val('after'), image, on: true } };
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
  const { data, error } = await sb.from('brand_profile').select('brand_id,bot,policies,tone,delivery_days,shop_policies,shop_policies_at').single();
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
  const shop = Object.entries(data.shop_policies || {});
  el.insertAdjacentHTML('beforeend', C.panel('Policies from Shopify', `<p class="sub">Copied from your store once a day. The bot reads refund, shipping, terms of sale and contact. If they say something different from the text above, the text above wins.</p>
    ${shop.length ? shop.map(([, p]) => `<details style="margin-bottom:8px"><summary data-raw>${C.esc(p.title)}</summary><div data-raw dir="auto" style="white-space:pre-wrap;padding:8px 0">${C.esc(p.text)}</div></details>`).join('') : '<p class="muted">Nothing copied yet.</p>'}
    ${isAdmin ? `<label><input type="checkbox" id="usp" ${b.use_shop_policies === false ? '' : 'checked'}> The bot uses these policies</label>
    <div style="margin-top:8px"><button type="button" class="btn" id="pull">Copy from Shopify now</button> <span class="msg" id="pm"></span></div>` : ''}`));
  const zones = await sb.from('s02_shipping_zones').select('zone,fee,governorates').order('fee');
  el.insertAdjacentHTML('beforeend', C.panel('Shipping fees', zones.error ? C.errorBox('Cannot read the shipping fees', zones.error.message) : `<p class="sub">What the bot tells customers and adds to chat orders. Use the same fees as your store.</p>`
    + zones.data.map((z) => `<div class="set-row" data-zone="${C.esc(z.zone)}"><div><b>${C.esc(z.zone)}</b><div class="sub">${C.esc((z.governorates || []).join(', '))}</div></div>
      <div><input class="input" type="number" min="0" step="1" value="${Number(z.fee)}" aria-label="Fee (EGP)" ${dis}> EGP</div><div>${isAdmin ? '<button type="button" class="btn" data-fee>Save</button>' : ''} <span class="msg"></span></div></div>`).join('')));
  const say = (m, ok, text) => { m.className = `msg tone-${ok ? 'ok' : 'bad'}`; m.textContent = text; };
  el.querySelectorAll('[data-fee]').forEach((x) => { x.onclick = async () => {
    const row = x.closest('[data-zone]'), r = await sb.rpc('brand_zone_fee_set', { p_zone: row.dataset.zone, p_fee: Number(row.querySelector('input').value) });
    say(row.querySelector('.msg'), !r.error, r.error ? 'Not saved: ' + r.error.message : 'Saved');
  }; });
  if (el.querySelector('#pull')) {
    el.querySelector('#pull').onclick = async (e) => {
      const m = el.querySelector('#pm'); e.target.disabled = true; say(m, true, 'Copying…');
      const { data: d, error: er } = await sb.functions.invoke('shopify-token', { body: {} });
      const why = er && ((await er.context?.json?.().catch(() => null))?.error || er.message);
      if (why) { e.target.disabled = false; say(m, false, why); return; }
      if (!d.count) { e.target.disabled = false; say(m, false, 'Your store has no policies yet. Write them in Shopify: Settings, Policies.'); return; }
      policies(el, { sb, C, isAdmin, isDemo });
    };
    el.querySelector('#usp').onchange = async (e) => {
      const cur = await sb.from('brand_profile').select('bot').single();
      const r = cur.error ? cur : await sb.from('brand_profile').update({ bot: { ...(cur.data.bot || {}), use_shop_policies: e.target.checked } }).eq('brand_id', data.brand_id).select('brand_id');
      say(el.querySelector('#pm'), !r.error && r.data?.length === 1, r.error || r.data?.length !== 1 ? 'Not saved: ' + (r.error?.message || 'no permission') : 'Saved');
    };
  }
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

// Reply language, and which product names the bot uses.
async function language(el, { sb, C, isAdmin, isDemo }) {
  if (isDemo) { el.innerHTML = C.panel('Language & products', DEMO_NOTE); return; }
  const [pf, pr] = await Promise.all([sb.from('brand_profile').select('brand_id,bot').single(), sb.from('products').select('shopify_variant_id,title,title_ar,title_en').order('title').limit(1000)]);
  if (pf.error || pr.error) { el.innerHTML = C.errorBox('Cannot read the settings', (pf.error || pr.error).message); return; }
  const b = pf.data.bot || {}, dis = isAdmin ? '' : 'disabled';
  const radio = (name, now, list) => list.map(([v, t]) => `<label style="display:block;margin-bottom:6px"><input type="radio" name="${name}" value="${v}" ${v === now ? 'checked' : ''} ${dis}> ${t}</label>`).join('');
  el.innerHTML = C.panel('Language', `<form id="lf" style="display:grid;gap:14px">
      <div><b>The bot replies in</b><div style="margin-top:6px">${radio('reply_lang', b.reply_lang || 'ar', [['ar', 'Arabic (Egyptian)'], ['en', 'English']])}</div></div>
      <div><b>Product names in replies</b><div style="margin-top:6px">${radio('product_lang', b.product_lang || 'site', [['site', 'As written on your store'], ['ar', 'Arabic names from the list below'], ['en', 'English names from the list below']])}</div></div>
      <div>${isAdmin ? '<button class="btn primary">Save</button>' : ''} <span class="msg"></span></div></form>`)
    + C.panel('Product names', pr.data.length ? `<p class="sub">Fill only the names you want to change. Empty = the name on your store.</p>
      ${pr.data.map((p) => `<div class="set-row" data-id="${p.shopify_variant_id}"><div data-raw dir="auto">${C.esc(p.title)}</div>
        <div><input class="input" name="ar" dir="rtl" maxlength="200" placeholder="Arabic name" value="${C.esc(p.title_ar || '')}" ${dis}></div>
        <div><input class="input" name="en" dir="ltr" maxlength="200" placeholder="English name" value="${C.esc(p.title_en || '')}" ${dis}></div></div>`).join('')}
      ${isAdmin ? '<button class="btn primary" id="names" style="margin-top:10px">Save names</button> <span class="msg" id="nm"></span>' : ''}` : '<p class="muted">No products yet. Connect Shopify first.</p>');
  const say = (m, err) => { m.className = `msg tone-${err ? 'bad' : 'ok'}`; m.textContent = err ? 'Not saved: ' + err : 'Saved'; };
  el.querySelector('#lf').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target), cur = await sb.from('brand_profile').select('bot').single();
    if (cur.error) return say(e.target.querySelector('.msg'), cur.error.message);
    const r = await sb.from('brand_profile').update({ bot: { ...(cur.data.bot || {}), reply_lang: f.get('reply_lang'), product_lang: f.get('product_lang') }, updated_at: new Date().toISOString() })
      .eq('brand_id', pf.data.brand_id).select('brand_id');
    say(e.target.querySelector('.msg'), r.error?.message || (r.data?.length === 1 ? '' : 'no permission'));
  };
  const save = el.querySelector('#names');
  if (save) save.onclick = async () => {
    const rows = [...el.querySelectorAll('[data-id]')].map((x) => ({ id: x.dataset.id, ar: x.querySelector('[name=ar]').value, en: x.querySelector('[name=en]').value }));
    const r = await sb.rpc('brand_product_names_save', { p_rows: rows });
    say(el.querySelector('#nm'), r.error?.message);
  };
}

// Try the bot: the message waits in bot_tests, the worker on the server answers it with the real bot (nothing is sent or ordered).
async function tryBot(el, ctx) {
  const { sb, C, isAdmin } = ctx;
  if (!isAdmin) { el.innerHTML = C.panel('Try the bot', '<p class="muted">Only an owner or admin can try the bot.</p>'); return; }
  const chat = ctx.state.botChat || (ctx.state.botChat = { id: crypto.randomUUID(), turns: [], busy: false });
  const QUICK = ['السلام عليكم', 'اسعاركم ايه؟', 'الشحن للجيزة كام؟', 'عايز اعمل اوردر', 'اه أكد الأوردر', 'فين الاوردر بتاعي؟', 'ينفع الغي الاوردر؟', 'عايز اغير العنوان', 'المنتج وصلني بايظ', 'عايز اكلم خدمة العملاء'];
  el.innerHTML = C.panel('Try the bot', `<div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;align-items:center">
      <span class="sub">You are the customer. Nothing is sent, no order is created and no one is notified. A new chat is a new customer.</span><button type="button" class="btn" id="new">New chat</button></div>
    <div id="turns" style="display:flex;flex-direction:column;gap:8px;margin:12px 0;height:52vh;min-height:260px;overflow-y:auto;border:1px solid rgba(128,128,128,.25);border-radius:12px;padding:12px"></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${QUICK.map((q) => `<button type="button" class="btn" dir="rtl" data-quick="${C.esc(q)}">${C.esc(q)}</button>`).join('')}</div>
    <form style="display:flex;gap:8px"><input class="input" name="text" dir="auto" maxlength="1000" autocomplete="off" placeholder="Customer message" style="flex:1">
      <label class="btn" title="Send a photo">Photo<input type="file" name="photo" accept="image/*" hidden></label>
      <button class="btn primary">Send</button></form><div class="sub" id="ph" style="margin-top:6px"></div>`);
  const form = el.querySelector('form'), input = form.elements.namedItem('text'), photo = form.elements.namedItem('photo');
  photo.onchange = () => { el.querySelector('#ph').innerHTML = photo.files[0] ? `Photo ready: <span data-raw>${C.esc(photo.files[0].name)}</span>` : ''; };
  // a phone photo is large: make it small, then keep it in the brand's private test folder
  const upload = async (file) => {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1200 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.85)), me = await sb.from('brand_profile').select('brand_id').single();
    if (me.error) throw new Error(me.error.message);
    const path = `${me.data.brand_id}/test/${crypto.randomUUID()}.jpg`, up = await sb.storage.from('s04-media').upload(path, blob, { contentType: 'image/jpeg' });
    if (up.error) throw new Error(up.error.message);
    return { tag: `[image: s04-media/${path}]`, url: URL.createObjectURL(blob) };
  };
  const draw = () => {
    const box = el.querySelector('#turns');
    box.innerHTML = chat.turns.map((t) => `<div style="align-self:${t.role === 'customer' ? 'flex-end' : 'flex-start'};max-width:85%;border-radius:14px;padding:8px 12px;background:rgba(128,128,128,${t.role === 'customer' ? '.28' : '.12'})">
      ${t.text ? `<div data-raw dir="auto" style="white-space:pre-wrap">${C.esc(t.text)}</div>` : ''}
      ${t.shot ? `<img src="${t.shot}" alt="" style="max-width:200px;max-height:200px;border-radius:8px;display:block;margin-top:6px">` : ''}
      ${t.photos?.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${t.photos.map((p) => `<a href="${C.esc(p.image_url)}" target="_blank" rel="noopener"><img src="${C.esc(p.image_url)}" alt="${C.esc(p.title_ar || p.title || '')}" style="width:72px;height:72px;object-fit:cover;border-radius:8px"></a>`).join('')}</div>` : ''}
      ${t.note ? `<div class="sub">${C.esc(t.note)}</div>` : ''}</div>`).join('')
      + (chat.busy ? '<div class="sub">The bot is typing…</div>' : '');
    box.scrollTop = box.scrollHeight;
    el.querySelectorAll('[data-quick], form .primary').forEach((b) => { b.disabled = chat.busy; });
  };
  const answer = async (text) => {
    // only real bot replies go back as history
    const history = chat.turns.filter((t) => (t.text || t.shot) && !t.failed).slice(-12).map((t) => ({ role: t.role, text: [t.text, t.shot && '[صورة]'].filter(Boolean).join(' ') }));
    const ins = await sb.from('bot_tests').insert({ session_id: chat.id, message: text, history }).select('id').single();
    if (ins.error) return { text: 'Could not send: ' + ins.error.message, failed: true };
    for (let i = 0; i < 45; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const { data } = await sb.from('bot_tests').select('status,result').eq('id', ins.data.id).single();
      const r = data?.result || {};
      if (data?.status === 'error') return { text: 'The bot could not answer. Try again.', failed: true, note: r.error };
      if (data?.status === 'done') {
        const ids = Array.isArray(r.images) ? r.images.slice(0, 10) : [];
        const photos = ids.length ? (await sb.from('products').select('title,title_ar,image_url').in('shopify_variant_id', ids)).data?.filter((p) => p.image_url) : [];
        const note = [r.handoff && `Handed off to the team (${r.label || 'no label'})`, r.invoice && 'An invoice image would be sent'].filter(Boolean).join(' · ');
        return { text: r.reply || '', photos, note: note || (r.reply ? '' : 'No reply') };
      }
    }
    return { text: 'No answer. The bot server may be off.', failed: true };
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const text = input.value.trim(), file = photo.files[0];
    if ((!text && !file) || chat.busy) return;
    chat.busy = true; draw();
    let shot = null;
    if (file) {
      try { shot = await upload(file); } catch (err) { chat.busy = false; draw(); el.querySelector('#ph').textContent = 'Could not send: ' + err.message; return; }
      photo.value = ''; el.querySelector('#ph').textContent = '';
    }
    input.value = '';
    const p = answer([text, shot?.tag].filter(Boolean).join('\n'));   // history is read before this message is added
    chat.turns.push({ role: 'customer', text, shot: shot?.url }); draw();
    const reply = await p.catch((err) => ({ text: 'Could not send: ' + err.message, failed: true }));
    chat.turns.push({ role: 'brand', ...reply }); chat.busy = false;
    if (ctx.state.botChat === chat && el.isConnected) { draw(); input.focus(); }
  };
  el.querySelectorAll('[data-quick]').forEach((b) => { b.onclick = () => { input.value = b.dataset.quick; form.requestSubmit(); }; });
  el.querySelector('#new').onclick = () => { ctx.state.botChat = null; tryBot(el, ctx); };
  draw();
}
