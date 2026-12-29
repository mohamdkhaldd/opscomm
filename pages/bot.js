// Bot settings per brand: questions & answers (s02_faq) and policies (brand_profile). Writes are admin-only (RLS).
const ACTIONS = { reply: 'يرد', reply_handoff: 'يرد ويحول', handoff_silent: 'يحول من غير رد' };
const LABELS = ['ai_no_answer', 'order_change', 'damaged_product', 'missing_item', 'shipping_issue'];

export default {
  async render(root, ctx) {
    const { C, page } = ctx, tab = ctx.state.botTab || 0;
    root.innerHTML = C.pageHead('Bot settings', '', '', page.group)
      + `<div id="tabs" style="margin-bottom:12px">${C.seg(['الأسئلة والأجوبة', 'السياسات'], tab)}</div><div id="body" dir="rtl"></div>`;
    root.querySelectorAll('#tabs [data-seg]').forEach((b) => { b.onclick = () => { ctx.state.botTab = Number(b.dataset.seg); this.render(root, ctx); }; });
    return (tab ? policies : faq)(root.querySelector('#body'), ctx);
  },
};

async function faq(el, { sb, C, isAdmin }) {
  const [f, u] = await Promise.all([
    sb.from('s02_faq').select('id,question,question_variants,answer,action,handoff_label,active').order('id'),
    sb.from('s02_unknown_questions').select('id,question').eq('status', 'open').order('id', { ascending: false }).limit(20)]);
  if (f.error) { el.innerHTML = C.errorBox('Cannot read the questions', f.error.message); return; }
  const dis = isAdmin ? '' : 'disabled';
  const opt = (map, v) => Object.entries(map).map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
  const form = (q) => `<form data-id="${q.id || ''}" style="display:grid;gap:6px;margin-bottom:14px">
    <input class="input" name="question" required placeholder="السؤال" value="${C.esc(q.question || '')}" ${dis}>
    <textarea class="input" name="variants" rows="2" placeholder="صيغ تانية للسؤال، كل صيغة في سطر" ${dis}>${C.esc((q.question_variants || []).join('\n'))}</textarea>
    <textarea class="input" name="answer" rows="3" placeholder="الرد بالحرف" ${dis}>${C.esc(q.answer || '')}</textarea>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <select class="input" name="action" ${dis}>${opt(ACTIONS, q.action || 'reply')}</select>
      <select class="input" name="label" ${dis}>${opt(Object.fromEntries(LABELS.map((l) => [l, l])), q.handoff_label || 'ai_no_answer')}</select>
      <label><input type="checkbox" name="active" ${q.active === false ? '' : 'checked'} ${dis}> شغال</label>
      ${isAdmin ? '<button class="btn primary">حفظ</button>' : ''}<span class="msg"></span></div></form>`;
  const open = (u.data || []).map((x) => `<button class="btn" data-unknown="${x.id}" data-q="${C.esc(x.question)}" ${dis}>${C.esc(x.question)}</button>`).join(' ');
  el.innerHTML = (open ? C.panel('أسئلة البوت ماعرفهاش', open) : '')
    + C.panel('سؤال جديد', form({})) + C.panel('الأسئلة الحالية', f.data.map(form).join('') || '<p class="muted">مفيش أسئلة لسه.</p>');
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
    if (action !== 'handoff_silent' && !row.answer) { msg.className = 'msg tone-bad'; msg.textContent = 'اكتب الرد'; return; }
    const id = fm.dataset.id;
    const r = id ? await sb.from('s02_faq').update(row).eq('id', id).select('id')
      : await sb.from('s02_faq').insert({ ...row, key: 'p_' + Date.now(), section: 'تانية' }).select('id');
    if (r.error || !r.data?.length) { msg.className = 'msg tone-bad'; msg.textContent = 'ماتحفظش: ' + (r.error?.message || 'no permission'); return; }
    if (!id && unknown) await sb.from('s02_unknown_questions').update({ status: 'added' }).eq('id', unknown);
    if (!id) return faq(el, { sb, C, isAdmin });
    msg.className = 'msg tone-ok'; msg.textContent = 'اتحفظ';
  }; });
}

async function policies(el, { sb, C, isAdmin, isDemo }) {
  if (isDemo) { el.innerHTML = C.panel('السياسات', '<p>براند الديمو بيستخدم ملف s02-system-prompt.md. الصفحة دي للبراندات التانية.</p>'); return; }
  const { data, error } = await sb.from('brand_profile').select('brand_id,bot,policies,tone,delivery_days').single();
  if (error) { el.innerHTML = C.errorBox('Cannot read the settings', error.message); return; }
  const b = data.bot || {}, dis = isAdmin ? '' : 'disabled';
  const line = (n, label, v) => `<label style="display:grid;gap:4px">${label}<input class="input" name="${n}" value="${C.esc(v || '')}" ${dis}></label>`;
  const area = (n, label, v) => `<label style="display:grid;gap:4px">${label}<textarea class="input" name="${n}" rows="3" ${dis}>${C.esc(v || '')}</textarea></label>`;
  const check = (n, label, v) => `<label><input type="checkbox" name="${n}" ${v ? 'checked' : ''} ${dis}> ${label}</label>`;
  el.innerHTML = C.panel('سياسات البوت', `<form style="display:grid;gap:10px">
    ${area('description', 'البراند بيبيع إيه', b.description)}${area('tone', 'أسلوب الكلام', data.tone)}
    ${check('take_orders', 'البوت يعمل أوردر من الشات', b.take_orders)}${check('allow_cancel', 'الإلغاء والتعديل مسموح', b.allow_cancel)}
    ${area('cancel_note', 'كلام البوت للعميل عن الإلغاء', b.cancel_note)}
    ${area('handoff_when', 'امتى يحول لخدمة العملاء', b.handoff_when)}${area('handoff_message', 'بيقول إيه للعميل وقت التحويل', b.handoff_message)}
    ${area('policies', 'سياسات تانية (استبدال، مرتجع، دفع)', data.policies)}
    ${line('delivery_days', 'مدة التوصيل', data.delivery_days)}${line('free_shipping_from', 'الشحن مجاني من (جنيه)', b.free_shipping_from)}
    ${line('work_hours_text', 'مواعيد الفريق', b.work_hours_text)}${line('store_url', 'لينك الموقع', b.store_url)}
    ${line('greeting', 'التحية', b.greeting)}
    <div>${isAdmin ? '<button class="btn primary">حفظ</button>' : ''} <span class="msg"></span></div></form>`);
  el.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const fm = e.target.elements, v = (n) => fm[n].value.trim(), msg = e.target.querySelector('.msg');
    const bot = { ...b, take_orders: fm.take_orders.checked, allow_cancel: fm.allow_cancel.checked };
    for (const n of ['description', 'cancel_note', 'handoff_when', 'handoff_message', 'free_shipping_from', 'work_hours_text', 'store_url', 'greeting']) bot[n] = v(n);
    const r = await sb.from('brand_profile').update({ bot, tone: v('tone'), policies: v('policies'), delivery_days: v('delivery_days'), updated_at: new Date().toISOString() })
      .eq('brand_id', data.brand_id).select('brand_id');
    const ok = !r.error && r.data?.length === 1;
    msg.className = `msg tone-${ok ? 'ok' : 'bad'}`; msg.textContent = ok ? 'اتحفظ' : 'ماتحفظش: ' + (r.error?.message || 'no permission');
  };
}
