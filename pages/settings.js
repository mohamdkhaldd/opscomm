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
    await dataSection(el, sb, C, isAdmin);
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

// HIST: "Data" section: latest seed run + editable costs (s19_costs) and lead times (s15_lead_times). Writes are admin-only (RLS).
async function dataSection(el, sb, C, isAdmin) {
  const box = document.createElement('div'); el.appendChild(box);
  const [runs, costs, lts] = await Promise.all([
    sb.from('p2_seed_runs').select('*').order('id', { ascending: false }).limit(1),
    sb.from('s19_costs').select('*').order('type').order('name').order('valid_from'),
    sb.from('s15_lead_times').select('*').order('product')]);
  const err = runs.error || costs.error || lts.error;
  if (err) { box.innerHTML = C.panel('Data', C.errorBox('Cannot read data tables', err.message)); return; }
  const r = runs.data[0], dis = isAdmin ? '' : 'disabled';
  const runHtml = r ? `<div class="set-row"><div><div>Latest run: ${C.esc(r.kind)} · ${C.esc(r.status)}</div><div class="k">${C.esc(C.date(r.finished_at || r.run_at))}</div></div>
    <div class="sub">${C.esc(JSON.stringify(r.counts || r.params || {}))}</div><div></div></div>` : '<div class="sub">No seed run yet</div>';
  const cRow = (c) => `<div class="set-row" data-tbl="s19_costs" data-id="${c.id}"><div><div>${C.esc(c.name)}</div><div class="k">${C.esc(c.type)} · from ${C.esc(c.valid_from)}${c.valid_to ? ' to ' + C.esc(c.valid_to) : ''}</div></div>
    <div><input class="input" data-f="amount" type="number" step="0.01" value="${c.amount}" ${dis}><div class="msg"></div></div>
    <div>${isAdmin ? '<button class="btn primary" data-dsave>Save</button>' : '<span class="sub">Admins only</span>'}</div></div>`;
  const lRow = (l) => `<div class="set-row" data-tbl="s15_lead_times" data-id="${C.esc(l.shopify_product_id)}"><div><div>${C.esc(l.product)}</div><div class="k">lead days · min order · supplier</div></div>
    <div style="display:flex;gap:6px"><input class="input" data-f="lead_days" type="number" value="${l.lead_days}" ${dis}><input class="input" data-f="min_order_qty" type="number" value="${l.min_order_qty}" ${dis}><input class="input" data-f="supplier" value="${C.esc(l.supplier || '')}" ${dis}><div class="msg"></div></div>
    <div>${isAdmin ? '<button class="btn primary" data-dsave>Save</button>' : '<span class="sub">Admins only</span>'}</div></div>`;
  box.innerHTML = C.panel('Data · history seed', runHtml) + C.panel('Costs (s19_costs)', costs.data.map(cRow).join('')) + C.panel('Lead times (s15_lead_times)', lts.data.map(lRow).join(''));
  box.addEventListener('click', async (e) => {
    if (!e.target.hasAttribute('data-dsave')) return;
    const row = e.target.closest('.set-row'), msg = row.querySelector('.msg'), patch = {};
    for (const i of row.querySelectorAll('input[data-f]')) patch[i.dataset.f] = i.type === 'number' ? Number(i.value) : i.value;
    const key = row.dataset.tbl === 's19_costs' ? 'id' : 'shopify_product_id';
    e.target.disabled = true;
    const { data: u, error } = await sb.from(row.dataset.tbl).update(patch).eq(key, row.dataset.id).select(key);
    e.target.disabled = false;
    const ok = !error && u && u.length === 1;
    msg.className = `msg tone-${ok ? 'ok' : 'bad'}`; msg.textContent = ok ? 'Saved' : 'Not saved: ' + (error?.message || 'no permission');
  });
}
