// S19: "Costs & prices" tab of Settings. Every number the profit needs, in one form with one Save button, plus the ad payments log.
// Saving goes through the database function s19_save_costs (all or nothing). Ad payments are saved one by one.
const PLAT = { meta: 'Facebook & Instagram', whatsapp: 'WhatsApp', tiktok: 'TikTok', google: 'Google', snapchat: 'Snapchat', influencer: 'Influencer', other: 'Other' };
const SIZES = [['small', 'Normal'], ['medium', 'Large'], ['xlarge', 'X-Large']];
const CITY = { Assuit: 'Assiut', 'Bani Suif': 'Beni Suef', Behira: 'Beheira', 'El Kalioubia': 'Qalyubia', 'Kafr Alsheikh': 'Kafr El Sheikh', Menya: 'Minya' };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());

export async function costsTab(el, ctx) {
  const { sb, C, isAdmin } = ctx, now = today(), dis = isAdmin ? '' : 'disabled';
  el.innerHTML = C.loading();
  let ps, feeRows, fixed, box, rates, prods, queue, ads, later;
  try {
    const q = (p) => p.then((r) => { if (r.error) throw r.error; return r.data; });
    [ps, feeRows, fixed, box, rates, prods, queue, ads, later] = await Promise.all([
      q(sb.from('platform_settings').select('key,value').eq('key', 's18_transfer_fee')),
      q(sb.from('s19_fee_prices').select('key,value,valid_from').order('valid_from')),
      q(sb.from('s19_costs').select('*').neq('type', 'packaging_per_order').lte('valid_from', now).or(`valid_to.is.null,valid_to.gte.${now}`).order('amount', { ascending: false })),
      q(sb.from('s18_packaging_prices').select('size,price,valid_from').order('valid_from')),
      q(sb.from('s18_bosta_rates').select('dropoff_city,package_size,shipping_fee,valid_from').order('valid_from', { ascending: false }).limit(1000)),
      q(sb.from('products').select('shopify_variant_id,shopify_product_id,title,price,cost_per_item').order('title').limit(1000)),
      q(sb.from('s19_cost_queue').select('shopify_variant_id,status,error').in('status', ['pending', 'failed'])),
      q(sb.from('s19_ad_payments').select('*').order('paid_on', { ascending: false }).order('id', { ascending: false }).limit(1000)),
      q(sb.from('v_s19_later').select('*').order('starts').order('label').limit(1000)),
    ]);
  } catch (e) { el.innerHTML = C.errorBox('Could not load the costs', e.message || String(e)); return; }

  const feeNow = (k) => { const l = feeRows.filter((x) => x.key === k && x.valid_from <= now); return l.length ? Number(l[l.length - 1].value) : ''; };
  const boxNow = (z) => { const l = box.filter((x) => x.size === z && x.valid_from <= now); return l.length ? Number(l[l.length - 1].price) : ''; };
  const rateNow = {}; for (const r of rates) if (r.valid_from <= now) rateNow[`${r.dropoff_city}|${r.package_size}`] ??= Number(r.shipping_fee);
  const cities = [...new Set(rates.map((r) => r.dropoff_city))].filter((c) => c !== 'Minya').sort((a, b) => (CITY[a] || a).localeCompare(CITY[b] || b));
  const inp = (key, val, w = 110, extra = '') => `<input class="input" type="number" step="0.01" min="0" data-k="${C.esc(key)}" data-was="${val ?? ''}" value="${val ?? ''}" style="max-width:${w}px" ${dis} ${extra}>`;
  // every price has its own start date; it only matters when that price changes
  const from = (key, t = 'from') => `<span class="sub" data-dw="${C.esc(key)}" style="display:inline-flex;gap:6px;align-items:center;opacity:.5"><span data-dl>${t}</span><input class="input" type="date" data-from="${C.esc(key)}" value="${now}" style="width:150px" ${dis}></span>`;
  let fxn = 0;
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
  const fRow = (f) => { const k = `fixed|${fxn++}`; return `<div class="fx" data-key="${k}" data-id="${f.id ?? ''}" data-was-name="${C.esc(f.name)}" data-was="${f.amount}" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 0">
    <input class="input" data-fn value="${C.esc(f.name)}" placeholder="Name, e.g. Rent" style="max-width:260px" ${dis}><input class="input" data-fa type="number" step="0.01" min="0" value="${f.amount}" placeholder="EGP a month" style="max-width:130px" ${dis}>${from(k)}
    ${isAdmin ? '<button class="btn" type="button" data-fx-del>Remove</button>' : ''}</div>`; };
  const fixedPanel = C.panel('Monthly costs', `<div id="fx">${fixed.map(fRow).join('')}</div><div style="display:flex;gap:14px;align-items:center;margin-top:8px">${isAdmin ? '<button class="btn" type="button" id="fx-add">+ Add a cost</button>' : ''}<span>Total: <b id="fx-tot"></b></span></div>`, 'Rent, salaries, internet, subscriptions…');
  const boxPanel = C.panel('Box price', SIZES.map(([z, l]) => `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 0"><span style="width:80px">${l}</span>${inp(`box|${z}`, boxNow(z), 130)}${from(`box|${z}`)}</div>`).join(''), 'What one box, tape and label cost you');
  const FEES = [['gateway', 'Card payment gateway %'], ['vat', 'VAT on Bosta fees %'], ['cod_pct', 'COD fee %'], ['cod_from', 'COD fee starts above (EGP)']];
  const feeRow = (l, i, d) => `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 0"><span style="width:210px">${l}</span>${i}${d}</div>`;
  const feePanel = C.panel('Fees', FEES.map(([k, l]) => feeRow(l, inp(`fees|${k}`, feeNow(k), 130), from(`fees|${k}`))).join('')
    + feeRow('Bosta bank transfer (EGP)', inp('transfer|x', ps[0]?.value, 130), '<span class="sub">from the next Bosta sheet</span>'));
  const ratePanel = C.panel('Bosta shipping price (without VAT)', (isAdmin ? `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px"><span class="sub">Same price everywhere?</span>${SIZES.map(([z, l]) => `<input class="input" type="number" min="0" step="0.01" data-all="${z}" placeholder="${l}" style="max-width:110px">`).join('')}${from('rate-all')}<button class="btn" type="button" id="rt-all">Fill all governorates</button></div>` : '')
    + C.table({ rows: cities, columns: [{ label: 'Governorate', html: (c) => C.esc(CITY[c] || c) }, ...SIZES.map(([z, l]) => ({ label: l, html: (c) => inp(`rate|${c}|${z}`, rateNow[`${c}|${z}`], 90) })), { label: 'New price from', html: (c) => from(`rate|${c}`, '') }] }), 'From your Bosta contract');
  const prodPanel = C.panel(`Products (${prods.length})`, `<input class="input" id="pr-q" type="search" placeholder="Find a product" style="max-width:260px;margin-bottom:12px">` + C.table({ rows: prods, columns: [
    { label: 'Product', html: (p) => `<span dir="auto" data-title>${C.esc(p.title)}</span>` }, { label: 'Price', num: true, hideMobile: true, html: (p) => C.num(p.price) },
    { label: 'Your cost', html: (p) => { const w = queue.find((x) => x.shopify_variant_id === p.shopify_variant_id); return inp(`cost|${p.shopify_variant_id}`, p.cost_per_item, 110, `data-price="${p.price}"`) + (w ? `<div class="sub ${w.status === 'failed' ? 'tone-bad' : ''}">${w.status === 'failed' ? 'Shopify refused: ' + C.esc(w.error || '') : 'on its way to Shopify'}</div>` : ''); } },
    { label: 'Margin', num: true, html: (p) => `<span data-m="${p.shopify_variant_id}"></span>` },
  ] }), 'A new cost counts for orders placed after you save, and is also saved in Shopify');
  const bar = isAdmin ? `<div style="position:sticky;bottom:0;z-index:5;background:var(--card);border:1px solid var(--line);border-radius:var(--r-sm);padding:12px 16px;display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:var(--gap)">
    <button class="btn primary" id="c-save" disabled>Save</button><span class="sub" id="c-msg">Nothing changed</span></div>` : '';
  const LK = { fixed: 'Monthly cost', stop: 'Monthly cost', box: 'Box price', fees: 'Fee', rates: 'Bosta shipping' };
  const lName = (l) => (l.kind === 'fees' ? (FEES.find((f) => f[0] === l.key) || [])[1] : l.kind === 'rates' ? l.key.split('|').map((x, i) => (i ? (SIZES.find((z) => z[0] === x) || [])[1] : CITY[x] || x)).join(', ') : l.label);
  const laterPanel = later.length ? C.panel(`Starting later (${later.length})`, C.table({ rows: later, columns: [{ label: 'What', html: (l) => `${LK[l.kind]}: <b dir="auto">${C.esc(lName(l) || l.label)}</b>` },
    { label: 'New value', num: true, html: (l) => (l.kind === 'stop' ? 'stops' : C.num(l.value)) }, { label: 'From', html: (l) => C.esc(C.date(l.starts + 'T12:00:00Z', false)) },
    { label: '', html: (l) => (isAdmin ? `<button class="btn" data-later="${C.esc(`${l.kind}~${l.key}~${l.starts}`)}">Cancel</button>` : '') }] }), 'They start by themselves on their day') : '';
  el.innerHTML = laterPanel + adPanel + fixedPanel + boxPanel + feePanel + ratePanel + prodPanel + bar;

  const $ = (s) => el.querySelector(s), $$ = (s) => [...el.querySelectorAll(s)];
  const fromOf = (key) => $(`[data-from="${key}"]`).value;
  const collect = () => {
    const p = { fixed: [], box: [], fees: [], rates: [], products: [] }, hot = new Set(); let n = 0, bad = '';
    const at = (key) => { hot.add(key); const d = fromOf(key); if (!d) bad = 'Pick the start date'; return d; };
    for (const r of $$('.fx')) {
      const name = r.querySelector('[data-fn]').value.trim(), a = r.querySelector('[data-fa]').value, id = r.dataset.id, key = r.dataset.key;
      if (r.dataset.gone) { p.fixed.push({ id: Number(id), name, remove: true, from: at(key) }); n++; continue; }
      if (id ? name !== r.dataset.wasName || Number(a) !== Number(r.dataset.was) || a === '' : name || a) {
        if (!name || a === '') bad = 'A monthly cost needs a name and an amount';
        p.fixed.push({ ...(id ? { id: Number(id) } : {}), name, amount: Number(a), from: at(key) }); n++;
      }
    }
    for (const i of $$('input[data-k]')) {
      if (i.value === i.dataset.was || (i.value !== '' && Number(i.value) === Number(i.dataset.was) && i.dataset.was !== '')) continue;
      const [t, a, b] = i.dataset.k.split('|'), v = Number(i.value);
      if (i.value === '') { bad = 'One of the prices is empty'; }
      if (v < 0) bad = 'A number is below zero';
      if (t === 'box') p.box.push({ size: a, price: v, from: at(`box|${a}`) }); else if (t === 'fees') p.fees.push({ key: a, value: v, from: at(`fees|${a}`) });
      else if (t === 'rate') p.rates.push({ city: a, size: b, fee: v, from: at(`rate|${a}`) }); else if (t === 'transfer') p.transfer = v; else p.products.push({ variant_id: Number(a), cost: v });
      n++;
    }
    return { p, n, bad, hot };
  };
  const paint = () => {
    const t = $$('.fx').filter((r) => !r.dataset.gone).reduce((a, r) => a + Number(r.querySelector('[data-fa]').value || 0), 0); $('#fx-tot').textContent = C.money(t) + ' a month';
    for (const m of $$('[data-m]')) { const i = $(`[data-k="cost|${m.dataset.m}"]`), pr = Number(i.dataset.price), c = Number(i.value); m.textContent = pr && i.value !== '' ? `${Math.round(100 * (pr - c) / pr)}%` : '—'; m.className = pr && c >= pr ? 'tone-bad' : ''; }
    if (!isAdmin) return;
    const { n, bad, hot } = collect(), msg = $('#c-msg');
    for (const w of $$('[data-dw]')) { const on = hot.has(w.dataset.dw) || w.dataset.dw === 'rate-all'; w.style.opacity = on ? 1 : .5; w.querySelector('input').style.borderColor = on && w.dataset.dw !== 'rate-all' ? 'var(--accent)' : ''; }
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
    if (b.hasAttribute('data-fx-del')) {
      const r = b.closest('.fx');
      if (!r.dataset.id) r.remove(); // never saved
      else { const gone = !r.dataset.gone; r.dataset.gone = gone ? '1' : ''; for (const i of r.querySelectorAll('[data-fn],[data-fa]')) { i.disabled = gone; i.style.textDecoration = gone ? 'line-through' : ''; } r.querySelector('[data-dl]').textContent = gone ? 'stops on' : 'from'; b.textContent = gone ? 'Undo' : 'Remove'; }
      paint();
    }
    if (b.id === 'rt-all') { for (const a of $$('[data-all]')) if (a.value !== '') for (const i of $$('input[data-k^="rate|"]')) if (i.dataset.k.endsWith('|' + a.dataset.all)) { i.value = a.value; $(`[data-from="rate|${i.dataset.k.split('|')[1]}"]`).value = fromOf('rate-all') || now; } paint(); }
    if (b.id === 'ad-all') { ctx.state.adsAll = !ctx.state.adsAll; if (!collect().n || window.confirm('Changes that are not saved will be lost. Continue?')) again(); }
    if (b.dataset.later) {
      if (!window.confirm(collect().n ? 'Cancel this change? Other changes that are not saved will be lost too.' : 'Cancel this change?')) return;
      const [k, key, d] = b.dataset.later.split('~'); b.disabled = true;
      const { error } = await sb.rpc('s19_cancel_later', { p_kind: k, p_key: key, p_from: d });
      if (error) { b.disabled = false; window.alert(error.message); return; }
      again('Cancelled. Today’s price goes on.');
    }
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
      const { p, n } = collect(), msg = $('#c-msg');
      b.disabled = true; msg.className = 'sub'; msg.textContent = 'Saving and recalculating the profit…';
      const { error } = await sb.rpc('s19_save_costs', { p });
      if (error) { b.disabled = false; msg.className = 'sub tone-bad'; msg.textContent = 'Not saved: ' + error.message; return; }
      again(`Saved ${n} change${n > 1 ? 's' : ''}. The profit is up to date.`);
    }
  };
}
