// Settings: two tabs. "Costs & prices" (S19, costs.js) and "System": rows in platform_settings, each system adds its own (with label_en); editing is admin-only (RLS).
import { costsTab } from './costs.js';
export default {
  async render(root, ctx) {
    const { C, isAdmin, page } = ctx, tab = ctx.state.settingsTab || 0;
    root.innerHTML = C.pageHead('Settings', isAdmin ? 'You are an admin: you can edit.' : 'Read only: editing is for admins.', '', page.group)
      + `<div id="st-tabs" style="margin-bottom:12px">${C.seg(['Costs & prices', 'System'], tab)}</div><div id="st-body"></div>`;
    root.querySelectorAll('#st-tabs [data-seg]').forEach((b) => { b.onclick = () => { ctx.state.settingsTab = Number(b.dataset.seg); this.render(root, ctx); }; });
    const body = root.querySelector('#st-body');
    return tab === 0 ? costsTab(body, ctx) : this.system(body, ctx);
  },
  async system(el, { sb, C, isAdmin, modules }) {
    const { data, error } = await sb.from('platform_settings').select('*').order('owner_system').order('key');
    if (error) { el.innerHTML = C.errorBox('Cannot read settings', error.message); return; }
    const groups = {};
    for (const s of data) (groups[s.owner_system] ||= []).push(s);
    const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
    const row = (s) => `<div class="set-row" data-key="${C.esc(s.key)}">
      <div><div>${C.esc(s.label_en || s.label_ar)}</div><div class="k">${C.esc(s.key)}</div></div>
      <div><input class="input" value="${C.esc(show(s.value))}" ${isAdmin && s.editable ? '' : 'disabled'} data-type="${typeof s.value}">
        <div class="msg"></div></div>
      <div>${isAdmin && s.editable ? '<button class="btn primary" data-save>Save</button>' : `<span class="sub">${s.editable ? 'Admins only' : 'Fixed'}</span>`}</div></div>`;
    el.innerHTML = Object.entries(groups).map(([sys, rows]) => C.panel(`${sys}${modules[sys] ? ' · ' + (modules[sys].name_en || modules[sys].name_ar) : ''}`, rows.map(row).join(''))).join('');
    await categoriesSection(el, sb, C, isAdmin);   // CHAT-PLUS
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

// HIST: "Data" section: latest seed run + lead times (s15_lead_times). Costs moved to the "Costs & prices" tab. Writes are admin-only (RLS).
async function dataSection(el, sb, C, isAdmin) {
  const box = document.createElement('div'); el.appendChild(box);
  const [runs, lts] = await Promise.all([
    sb.from('p2_seed_runs').select('*').order('id', { ascending: false }).limit(1),
    sb.from('s15_lead_times').select('*').order('product')]);
  const err = runs.error || lts.error;
  if (err) { box.innerHTML = C.panel('Data', C.errorBox('Cannot read data tables', err.message)); return; }
  const r = runs.data[0], dis = isAdmin ? '' : 'disabled';
  const runHtml = r ? `<div class="set-row"><div><div>Latest run: ${C.esc(r.kind)} · ${C.esc(r.status)}</div><div class="k">${C.esc(C.date(r.finished_at || r.run_at))}</div></div>
    <div class="sub">${C.esc(JSON.stringify(r.counts || r.params || {}))}</div><div></div></div>` : '<div class="sub">No seed run yet</div>';
  const lRow = (l) => `<div class="set-row" data-tbl="s15_lead_times" data-id="${C.esc(l.shopify_product_id)}"><div><div>${C.esc(l.product)}</div><div class="k">lead days · min order · supplier</div></div>
    <div style="display:flex;gap:6px"><input class="input" data-f="lead_days" type="number" value="${l.lead_days}" ${dis}><input class="input" data-f="min_order_qty" type="number" value="${l.min_order_qty}" ${dis}><input class="input" data-f="supplier" value="${C.esc(l.supplier || '')}" ${dis}><div class="msg"></div></div>
    <div>${isAdmin ? '<button class="btn primary" data-dsave>Save</button>' : '<span class="sub">Admins only</span>'}</div></div>`;
  box.innerHTML = C.panel('Data · history seed', runHtml) + C.panel('Lead times (s15_lead_times)', lts.data.map(lRow).join(''));
  box.addEventListener('click', async (e) => {
    if (!e.target.hasAttribute('data-dsave')) return;
    const row = e.target.closest('.set-row'), msg = row.querySelector('.msg'), patch = {};
    for (const i of row.querySelectorAll('input[data-f]')) patch[i.dataset.f] = i.type === 'number' ? Number(i.value) : i.value;
    const key = 'shopify_product_id';
    e.target.disabled = true;
    const { data: u, error } = await sb.from(row.dataset.tbl).update(patch).eq(key, row.dataset.id).select(key);
    e.target.disabled = false;
    const ok = !error && u && u.length === 1;
    msg.className = `msg tone-${ok ? 'ok' : 'bad'}`; msg.textContent = ok ? 'Saved' : 'Not saved: ' + (error?.message || 'no permission');
  });
}

// CHAT-PLUS: up to 5 extra chat categories of the brand (s02_brand_categories). Admins edit (RLS).
async function categoriesSection(el, sb, C, isAdmin) {
  const box = document.createElement('div'); el.appendChild(box);
  const draw = async (note = '', tone = 'ok') => {
    const { data, error } = await sb.from('s02_brand_categories').select('*').order('id');
    if (error) { box.innerHTML = C.panel('Chat categories', C.errorBox('Cannot read the categories', error.message)); return; }
    const dis = isAdmin ? '' : 'disabled';
    const row = (c) => `<div class="set-row" data-cat="${c.id || ''}"><div><input class="input" data-f="name" maxlength="40" placeholder="Name" dir="auto" value="${C.esc(c.name || '')}" ${dis}></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><input class="input" data-f="description" maxlength="300" placeholder="When to use it" dir="auto" value="${C.esc(c.description || '')}" ${dis}><input class="input" data-f="examples" maxlength="600" placeholder="Example questions" dir="auto" value="${C.esc(c.examples || '')}" ${dis}></div>
      <div>${!isAdmin ? '<span class="sub">Admins only</span>' : c.id ? '<button class="btn primary" data-csave>Save</button> <button class="btn" data-cdel>Delete</button>' : '<button class="btn primary" data-csave>Add</button>'}</div></div>`;
    box.innerHTML = C.panel('Chat categories', data.map(row).join('') + (isAdmin && data.length < 5 ? row({}) : '') + (!data.length && !isAdmin ? '<div class="sub">No extra categories</div>' : '')
      + `<div class="msg tone-${tone}">${C.esc(note)}</div>`, `${data.length} of 5 · read by the bot after each chat`);
  };
  box.addEventListener('click', async (e) => {
    const save = e.target.hasAttribute('data-csave'), del = e.target.hasAttribute('data-cdel');
    if (!save && !del) return;
    const r = e.target.closest('[data-cat]'), id = r.dataset.cat, v = {};
    for (const i of r.querySelectorAll('input[data-f]')) v[i.dataset.f] = i.value.trim();
    if (save && (v.name.length < 2 || v.description.length < 3)) return draw('Write a name and a description', 'bad');
    if (del && !confirm(`Delete the category "${v.name}"?`)) return;
    e.target.disabled = true;
    const t = sb.from('s02_brand_categories');
    const { data, error } = await (del ? t.delete().eq('id', id) : id ? t.update(v).eq('id', id) : t.insert(v)).select('id');
    const ok = !error && data && data.length === 1;
    await draw(ok ? (del ? 'Deleted' : 'Saved') : 'Not saved: ' + (error?.message || 'no permission'), ok ? 'ok' : 'bad');
  });
  await draw();
}
