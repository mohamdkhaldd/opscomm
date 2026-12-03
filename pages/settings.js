// Settings: rows in platform_settings. Each system adds its own rows (with label_en); editing is admin-only (RLS).
export default {
  async render(el, { sb, C, isAdmin, modules, page }) {
    const { data, error } = await sb.from('platform_settings').select('*').order('owner_system').order('key');
    if (error) { el.innerHTML = C.pageHead('Settings') + C.errorBox('Cannot read settings', error.message); return; }
    const groups = {};
    for (const s of data) (groups[s.owner_system] ||= []).push(s);
    const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
    const row = (s) => `<div class="set-row" data-key="${C.esc(s.key)}">
      <div><div>${C.esc(s.label_en || s.label_ar)}</div><div class="k">${C.esc(s.key)}</div></div>
      <div><input class="input" value="${C.esc(show(s.value))}" ${isAdmin && s.editable ? '' : 'disabled'} data-type="${typeof s.value}">
        <div class="msg"></div></div>
      <div>${isAdmin && s.editable ? '<button class="btn primary" data-save>Save</button>' : `<span class="sub">${s.editable ? 'Admins only' : 'Fixed'}</span>`}</div></div>`;
    el.innerHTML = C.pageHead('Settings', isAdmin ? 'You are an admin: you can edit.' : 'Read only: editing is for admins.', '', page.group)
      + Object.entries(groups).map(([sys, rows]) => C.panel(`${sys}${modules[sys] ? ' · ' + (modules[sys].name_en || modules[sys].name_ar) : ''}`, rows.map(row).join(''))).join('');
    el.addEventListener('click', async (e) => {
      if (!e.target.hasAttribute('data-save')) return;
      const r = e.target.closest('.set-row'), inp = r.querySelector('input'), msg = r.querySelector('.msg');
      let value;
      if (inp.dataset.type === 'string') value = inp.value;
      else { try { value = JSON.parse(inp.value); } catch { msg.className = 'msg tone-bad'; msg.textContent = 'Not a valid value'; return; } }
      e.target.disabled = true;
      const { data: upd, error: err } = await sb.from('platform_settings').update({ value }).eq('key', r.dataset.key).select('key');
      e.target.disabled = false;
      const ok = !err && upd && upd.length === 1;
      msg.className = `msg tone-${ok ? 'ok' : 'bad'}`;
      msg.textContent = ok ? 'Saved' : 'Not saved: ' + (err?.message || 'no permission');
    });
  },
};
