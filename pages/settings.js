// الإعدادات: rows in platform_settings. Each system adds its own rows; editing is admin-only (RLS).
export default {
  async render(el, { sb, C, isAdmin, modules }) {
    const { data, error } = await sb.from('platform_settings').select('*').order('owner_system').order('key');
    if (error) { el.innerHTML = C.pageHead('الإعدادات') + C.errorBox('مش قادر أقرا الإعدادات', error.message); return; }
    const groups = {};
    for (const s of data) (groups[s.owner_system] ||= []).push(s);
    const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
    const row = (s) => `<div class="set-row" data-key="${C.esc(s.key)}">
      <div><div>${C.esc(s.label_ar)}</div><div class="k">${C.esc(s.key)}</div></div>
      <div><input class="input" dir="ltr" value="${C.esc(show(s.value))}" ${isAdmin && s.editable ? '' : 'disabled'} data-type="${typeof s.value}">
        <div class="msg"></div></div>
      <div>${isAdmin && s.editable ? '<button class="btn primary" data-save>احفظ</button>' : `<span class="sub">${s.editable ? 'للأدمن بس' : 'ثابت'}</span>`}</div></div>`;
    el.innerHTML = C.pageHead('الإعدادات', isAdmin ? 'انت أدمن: تقدر تعدّل' : 'انت بتشوف بس، التعديل للأدمن')
      + Object.entries(groups).map(([sys, rows]) => C.panel(`${sys}${modules[sys] ? ' · ' + modules[sys].name_ar : ''}`, rows.map(row).join(''))).join('');
    el.addEventListener('click', async (e) => {
      if (!e.target.hasAttribute('data-save')) return;
      const r = e.target.closest('.set-row'), inp = r.querySelector('input'), msg = r.querySelector('.msg');
      let value;
      if (inp.dataset.type === 'string') value = inp.value;
      else { try { value = JSON.parse(inp.value); } catch { msg.className = 'msg tone-bad'; msg.textContent = 'القيمة مش مظبوطة'; return; } }
      e.target.disabled = true;
      const { data: upd, error: err } = await sb.from('platform_settings').update({ value }).eq('key', r.dataset.key).select('key');
      e.target.disabled = false;
      const ok = !err && upd && upd.length === 1;
      msg.className = `msg tone-${ok ? 'ok' : 'bad'}`;
      msg.textContent = ok ? 'اتحفظ' : 'ماتحفظش: ' + (err?.message || 'مفيش صلاحية');
    });
  },
};
