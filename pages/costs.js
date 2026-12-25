// S19: "Costs & prices" tab of Settings. Every number the profit needs, in one form with one Save button, plus the ad payments log.
// Saving goes through the database function s19_save_costs (all or nothing). Ad payments are saved one by one.
const PLAT = { meta: 'Facebook & Instagram', whatsapp: 'WhatsApp', tiktok: 'TikTok', google: 'Google', snapchat: 'Snapchat', influencer: 'Influencer', other: 'Other' };
const SIZES = [['small', 'Normal'], ['medium', 'Large'], ['xlarge', 'X-Large']];
const CITY = { Assuit: 'Assiut', 'Bani Suif': 'Beni Suef', Behira: 'Beheira', 'El Kalioubia': 'Qalyubia', 'Kafr Alsheikh': 'Kafr El Sheikh', Menya: 'Minya' };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());

export async function costsTab(el, ctx) {
  const { sb, C, isAdmin } = ctx, now = today(), dis = isAdmin ? '' : 'disabled';
  el.innerHTML = C.loading();
  let ps, ss, fixed, box, rates, prods, res, queue, ads;
  try {
    const q = (p) => p.then((r) => { if (r.error) throw r.error; return r.data; });
    [ps, ss, fixed, box, rates, prods, res, queue, ads] = await Promise.all([
      q(sb.from('platform_settings').select('key,value').in('key', ['s18_gateway_fee_pct', 's18_transfer_fee'])),
      q(sb.from('s19_settings').select('key,value')),
      q(sb.from('s19_costs').select('*').neq('type', 'packaging_per_order').or(`valid_to.is.null,valid_to.gte.${now}`).order('amount', { ascending: false })),
      q(sb.from('s18_packaging_prices').select('size,price,valid_from').order('valid_from')),
      q(sb.from('s18_bosta_rates').select('dropoff_city,package_size,shipping_fee,valid_from').order('valid_from', { ascending: false }).limit(1000)),
      q(sb.from('products').select('shopify_variant_id,shopify_product_id,title,price,cost_per_item').order('title').limit(1000)),
      q(sb.from('s19_product_settings').select('*')),
      q(sb.from('s19_cost_queue').select('shopify_variant_id,status,error').in('status', ['pending', 'failed'])),
      q(sb.from('s19_ad_payments').select('*').order('paid_on', { ascending: false }).order('id', { ascending: false }).limit(1000)),
    ]);
  } catch (e) { el.innerHTML = C.errorBox('Could not load the costs', e.message || String(e)); return; }

  const S = Object.fromEntries([...ps, ...ss].map((r) => [r.key, r.value]));
  const boxNow = (z) => { const l = box.filter((x) => x.size === z && x.valid_from <= now); return l.length ? Number(l[l.length - 1].price) : ''; };
  const rateNow = {}; for (const r of rates) if (r.valid_from <= now) rateNow[`${r.dropoff_city}|${r.package_size}`] ??= Number(r.shipping_fee);
  const cities = [...new Set(rates.map((r) => r.dropoff_city))].filter((c) => c !== 'Minya').sort((a, b) => (CITY[a] || a).localeCompare(CITY[b] || b));
  const later = [...new Set([...box, ...rates].map((r) => r.valid_from).filter((d) => d > now))].sort();
  const canSell = (pid) => { const r = res.find((x) => String(x.shopify_product_id) === String(pid)); return r ? r.resellable : S.returned_food_resellable !== false; };
  const inp = (key, val, w = 110, extra = '') => `<input class="input" type="number" step="0.01" min="0" data-k="${C.esc(key)}" data-was="${val ?? ''}" value="${val ?? ''}" style="max-width:${w}px" ${dis} ${extra}>`;
  const flex = (h) => `<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end">${h}</div>`;
  const lab = (t, h) => `<label>${C.esc(t)}<br>${h}</label>`;

  // ---- ad payments
  const mon = (d) => d.slice(0, 7), thisM = now.slice(0, 7), pm = new Date(Date.UTC(+now.slice(0, 4), +now.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const sumOf = (m) => ads.filter((a) => mon(a.paid_on) === m), tot = (l) => l.reduce((a, r) => a + Number(r.amount), 0);
  const byPlat = (l) => Object.keys(PLAT).map((k) => [k, tot(l.filter((a) => a.platform === k))]).filter((x) => x[1]).map(([k, v]) => `${PLAT[k]} ${C.num(v)}`).join(', ');
  const adPanel = C.panel('Ads: what you paid', (isAdmin ? flex(lab('Paid on', `<input class="input" type="date" id="ad-d" value="${now}" max="${now}" style="max-width:170px">`)
    + lab('Platform', `<select class="input" id="ad-p" style="max-width:210px">${Object.entries(PLAT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>`)
    + lab('Amount (EGP)', '<input class="input" type="number" step="0.01" min="0" id="ad-a" style="max-width:140px">') + lab('Note (optional)', '<input class="input" id="ad-n" maxlength="200" style="max-width:220px">')
    + '<button class="btn primary" id="ad-add">Add payment</button>') + '<div class="sub" id="ad-msg" style="min-height:20px;margin-top:6px"></div>' : '')
    + C.kpis([{ label: 'This month', value: C.money(tot(sumOf(thisM))), note: byPlat(sumOf(thisM)) || 'nothing yet' }, { label: 'Last month', value: C.money(tot(sumOf(pm))), note: byPlat(sumOf(pm)) || 'nothing' }])
    + `<div style="margin-top:12px">${C.table({ rows: ads.slice(0, ctx.state.adsAll ? 1000 : 10), empty: 'No payments yet. Add the first one above.', columns: [
      { label: 'Paid on', html: (a) => C.esc(C.date(a.paid_on + 'T12:00:00Z', false)) }, { label: 'Platform', html: (a) => PLAT[a.platform] },
      { label: 'Amount', num: true, html: (a) => `<b>${C.num(a.amount)}</b>` }, { label: 'Note', hideMobile: true, html: (a) => `<span dir="auto">${C.esc(a.note || '')}</span>` },
      { label: '', html: (a) => (isAdmin ? `<button class="btn" data-ad-del="${a.id}">Remove</button>` : '') }] })}${ads.length > 10 ? `<button class="btn" id="ad-all" style="margin-top:10px">${ctx.state.adsAll ? 'Show fewer' : `Show all ${ads.length}`}</button>` : ''}</div>`,
  'Taken off the month’s net profit, in the month you paid');

  // ---- the form
  const fRow = (f) => `<div class="fx" data-id="${f.id ?? ''}" data-was-name="${C.esc(f.name)}" data-was="${f.amount}" style="display:flex;gap:10px;align-items:center;padding:6px 0">
    <input class="input" data-fn value="${C.esc(f.name)}" placeholder="Name, e.g. Rent" style="max-width:300px" ${dis}><input class="input" data-fa type="number" step="0.01" min="0" value="${f.amount}" placeholder="EGP a month" style="max-width:140px" ${dis}>
    ${isAdmin ? '<button class="btn" type="button" data-fx-del>Remove</button>' : ''}</div>`;
  const fixedPanel = C.panel('Monthly costs', `<div id="fx">${fixed.map(fRow).join('')}</div><div style="display:flex;gap:14px;align-items:center;margin-top:8px">${isAdmin ? '<button class="btn" type="button" id="fx-add">+ Add a cost</button>' : ''}<span>Total: <b id="fx-tot"></b></span></div>`, 'Rent, salaries, internet, subscriptions…');
  const boxPanel = C.panel('Box price', flex(SIZES.map(([z, l]) => lab(`${l} (EGP)`, inp(`box|${z}`, boxNow(z)))).join('')), 'What one box, tape and label cost you');
  const feePanel = C.panel('Fees', flex(lab('Card payment gateway %', inp('fees|gateway', S.s18_gateway_fee_pct)) + lab('VAT on Bosta fees %', inp('fees|vat', S.vat_pct))
    + lab('COD fee %', inp('fees|cod_pct', S.cod_fee_pct)) + lab('COD fee starts above (EGP)', inp('fees|cod_from', S.cod_fee_from)) + lab('Bosta bank transfer (EGP)', inp('fees|transfer', S.s18_transfer_fee))),
  'These have no start date: they apply to old orders too');
  const ratePanel = C.panel('Bosta shipping price (without VAT)', (isAdmin ? `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px"><span class="sub">Same price everywhere?</span>${SIZES.map(([z, l]) => `<input class="input" type="number" min="0" step="0.01" data-all="${z}" placeholder="${l}" style="max-width:110px">`).join('')}<button class="btn" type="button" id="rt-all">Fill all governorates</button></div>` : '')
    + C.table({ rows: cities, columns: [{ label: 'Governorate', html: (c) => C.esc(CITY[c] || c) }, ...SIZES.map(([z, l]) => ({ label: l, html: (c) => inp(`rate|${c}|${z}`, rateNow[`${c}|${z}`], 100) }))] }), 'From your Bosta contract');
  const seen = new Set();
  const prodPanel = C.panel(`Products (${prods.length})`, `<input class="input" id="pr-q" type="search" placeholder="Find a product" style="max-width:260px;margin-bottom:12px">` + C.table({ rows: prods, columns: [
    { label: 'Product', html: (p) => `<span dir="auto" data-title>${C.esc(p.title)}</span>` }, { label: 'Price', num: true, hideMobile: true, html: (p) => C.num(p.price) },
    { label: 'Your cost', html: (p) => { const w = queue.find((x) => x.shopify_variant_id === p.shopify_variant_id); return inp(`cost|${p.shopify_variant_id}`, p.cost_per_item, 110, `data-price="${p.price}"`) + (w ? `<div class="sub ${w.status === 'failed' ? 'tone-bad' : ''}">${w.status === 'failed' ? 'Shopify refused: ' + C.esc(w.error || '') : 'on its way to Shopify'}</div>` : ''); } },
    { label: 'Margin', num: true, html: (p) => `<span data-m="${p.shopify_variant_id}"></span>` },
    { label: 'If returned, sell again', html: (p) => { if (seen.has(p.shopify_product_id)) return '<span class="sub">same product</span>'; seen.add(p.shopify_product_id); const on = canSell(p.shopify_product_id); return `<label style="display:inline-flex;gap:6px;align-items:center;cursor:pointer;padding:6px 0"><input type="checkbox" data-rs="${p.shopify_product_id}" data-was="${on}" ${on ? 'checked' : ''} ${dis}> Yes</label>`; } },
  ] }), 'A new cost counts for new orders and is also saved in Shopify');
  const bar = isAdmin ? `<div style="position:sticky;bottom:0;z-index:5;background:var(--card);border:1px solid var(--line);border-radius:var(--r-sm);padding:12px 16px;display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:var(--gap)">
    <label style="display:flex;gap:10px;align-items:center">New prices start on <input class="input" type="date" id="c-from" value="${now}" style="max-width:170px;display:inline-block"></label><button class="btn primary" id="c-save" disabled>Save</button><span class="sub" id="c-msg">Nothing changed</span></div>` : '';
  el.innerHTML = adPanel + fixedPanel + boxPanel + feePanel + ratePanel + prodPanel
    + (later.length ? `<div class="sub" style="margin-top:12px">Prices already saved to start later: ${later.map((d) => C.esc(C.date(d + 'T12:00:00Z', false))).join(', ')}</div>` : '') + bar;

  const $ = (s) => el.querySelector(s), $$ = (s) => [...el.querySelectorAll(s)];
  const removed = [];
  const collect = () => {
    const p = { fixed: [...removed], box: {}, fees: {}, rates: [], products: [], resell: [] }; let n = removed.length, bad = '';
    for (const r of $$('.fx')) {
      const name = r.querySelector('[data-fn]').value.trim(), a = r.querySelector('[data-fa]').value, id = r.dataset.id;
      if (id ? name !== r.dataset.wasName || Number(a) !== Number(r.dataset.was) || a === '' : name || a) {
        if (!name || a === '') bad = 'A monthly cost needs a name and an amount';
        p.fixed.push({ ...(id ? { id: Number(id) } : {}), name, amount: Number(a) }); n++;
      }
    }
    for (const i of $$('input[data-k]')) {
      if (i.value === i.dataset.was || (i.value !== '' && Number(i.value) === Number(i.dataset.was) && i.dataset.was !== '')) continue;
      const [t, a, b] = i.dataset.k.split('|'), v = Number(i.value);
      if (i.value === '') { bad = 'One of the prices is empty'; }
      if (v < 0) bad = 'A number is below zero';
      if (t === 'box' || t === 'fees') p[t][a] = v; else if (t === 'rate') p.rates.push({ city: a, size: b, fee: v }); else p.products.push({ variant_id: Number(a), cost: v });
      n++;
    }
    for (const c of $$('[data-rs]')) if (String(c.checked) !== c.dataset.was) { p.resell.push({ product_id: Number(c.dataset.rs), resellable: c.checked }); n++; }
    return { p, n, bad };
  };
  const paint = () => {
    const t = $$('.fx').reduce((a, r) => a + Number(r.querySelector('[data-fa]').value || 0), 0); $('#fx-tot').textContent = C.money(t) + ' a month';
    for (const m of $$('[data-m]')) { const i = $(`[data-k="cost|${m.dataset.m}"]`), pr = Number(i.dataset.price), c = Number(i.value); m.textContent = pr && i.value !== '' ? `${Math.round(100 * (pr - c) / pr)}%` : '—'; m.className = pr && c >= pr ? 'tone-bad' : ''; }
    if (!isAdmin) return;
    const { n, bad } = collect(), msg = $('#c-msg');
    $('#c-save').disabled = !n || !!bad; msg.className = `sub ${bad ? 'tone-bad' : ''}`; msg.textContent = bad || (n ? `${n} change${n > 1 ? 's' : ''} not saved yet` : 'Nothing changed');
  };
  paint();
  el.oninput = (e) => {
    if (e.target.id === 'pr-q') { const q = e.target.value.trim().toLowerCase(); for (const t of $$('[data-title]')) t.closest('tr').style.display = t.textContent.toLowerCase().includes(q) ? '' : 'none'; return; }
    paint();
  };
  const again = async (msg) => { await costsTab(el, ctx); if (msg) { const m = $('#c-msg'); m.className = 'sub tone-ok'; m.textContent = msg; } };
  el.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'fx-add') { $('#fx').insertAdjacentHTML('beforeend', fRow({ name: '', amount: '' })); $('#fx').lastElementChild.querySelector('input').focus(); }
    if (b.hasAttribute('data-fx-del')) { const r = b.closest('.fx'); if (r.dataset.id) removed.push({ id: Number(r.dataset.id), name: r.dataset.wasName, remove: true }); r.remove(); paint(); }
    if (b.id === 'rt-all') { for (const a of $$('[data-all]')) if (a.value !== '') for (const i of $$('input[data-k^="rate|"]')) if (i.dataset.k.endsWith('|' + a.dataset.all)) i.value = a.value; paint(); }
    if (b.id === 'ad-all') { ctx.state.adsAll = !ctx.state.adsAll; if (!collect().n || window.confirm('Changes that are not saved will be lost. Continue?')) again(); }
    if (b.id === 'ad-add' || b.dataset.adDel) {
      if (collect().n && !window.confirm('Your other changes on this page are not saved yet and will be lost. Continue?')) return;
      const m = $('#ad-msg'); let r;
      if (b.id === 'ad-add') {
        const d = $('#ad-d').value, a = Number($('#ad-a').value);
        if (!d || !(a > 0)) { m.className = 'sub tone-bad'; m.textContent = 'Write the date and the amount'; return; }
        b.disabled = true; r = await sb.from('s19_ad_payments').insert({ paid_on: d, platform: $('#ad-p').value, amount: a, note: $('#ad-n').value.trim() || null });
      } else { if (!window.confirm('Remove this payment?')) return; b.disabled = true; r = await sb.from('s19_ad_payments').delete().eq('id', Number(b.dataset.adDel)); }
      if (r.error) { b.disabled = false; m.className = 'sub tone-bad'; m.textContent = 'Not saved: ' + r.error.message; return; }
      again();
    }
    if (b.id === 'c-save') {
      const { p, n } = collect(), msg = $('#c-msg'); p.from = $('#c-from').value;
      if (!p.from) { msg.className = 'sub tone-bad'; msg.textContent = 'Pick the day new prices start'; return; }
      b.disabled = true; msg.className = 'sub'; msg.textContent = 'Saving and recalculating the profit…';
      const { error } = await sb.rpc('s19_save_costs', { p });
      if (error) { b.disabled = false; msg.className = 'sub tone-bad'; msg.textContent = 'Not saved: ' + error.message; return; }
      again(`Saved ${n} change${n > 1 ? 's' : ''}. The profit is up to date.`);
    }
  };
}
