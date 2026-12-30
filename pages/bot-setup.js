// "Set up the bot": the bot reads the store, asks only what is missing, shows its real answers, then the brand turns it on.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// [key, question, several answers allowed, [[label, what the bot is told], ...]]
const ASK = [
  ['orders', 'Can the bot take orders in chat?', 0, [['Yes, it takes the full order', 'yes'], ['No, it sends the website link', 'no']]],
  ['delivery', 'How long does delivery take?', 0, [['1-2 days', '1-2 يوم عمل'], ['2-4 days', '2-4 أيام عمل'], ['3-5 days', '3-5 أيام عمل']]],
  ['payment', 'How can customers pay?', 1, [['Cash on delivery', 'كاش عند الاستلام'], ['Card online', 'فيزا أو ماستركارد أونلاين'], ['InstaPay', 'انستاباي'], ['Mobile wallet', 'محفظة موبايل']]],
  ['returns', 'What is your return policy?', 0, [['14 days, unused', 'الاسترجاع أو الاستبدال خلال 14 يوم من الاستلام لو المنتج زي ما هو ومتفتحش.'], ['Only if damaged or wrong', 'الاسترجاع أو الاستبدال بس لو المنتج وصل تالف أو غلط.'], ['No returns', 'مفيش استرجاع أو استبدال بعد الاستلام.']]],
  ['cancel', 'Can a customer cancel or change an order?', 0, [['Yes, before it ships', 'yes'], ['No', 'no']]],
  ['hours', 'When does your team work?', 0, [['Sat-Thu, 10 to 6', 'من السبت للخميس من 10 الصبح لـ 6 المسا'], ['Sun-Thu, 9 to 5', 'من الأحد للخميس من 9 الصبح لـ 5 المسا'], ['Every day, 10 to 10', 'كل يوم من 10 الصبح لـ 10 بالليل']]],
  ['wholesale', 'Do you sell wholesale?', 0, [['Yes, the team follows up', 'أيوه متاح جملة يا فندم. ممكن المنتج والكمية ورقم الموبايل، والفريق هيتواصل مع حضرتك؟'], ['No', 'مفيش بيع جملة، البيع قطاعي بس.']]],
  ['shelf_life', 'How long is the shelf life?', 0, [['Printed on each pack', 'تاريخ الصلاحية مكتوب على كل عبوة.'], ['6 months or more', 'الصلاحية 6 شهور على الأقل من يوم الاستلام.'], ['1 year or more', 'الصلاحية سنة على الأقل من يوم الاستلام.']]],
];
const FACT = { delivery_days: 'Delivery time', returns: 'Returns', payment: 'Payment', hours: 'Working hours', shelf_life: 'Shelf life', cancel: 'Cancelling' };
const FIXED = new Set(['orders', 'cancel']);   // a rule in the system, not a text

export async function setup(el, ctx) {
  const { sb, C, isAdmin, isDemo } = ctx;
  if (isDemo) { el.innerHTML = C.panel('Set up the bot', '<p>The demo brand keeps its own setup. Sign in with your own brand to use this page.</p>'); return; }
  const ui = ctx.state.botSetup || (ctx.state.botSetup = { cards: null, run: 0 });
  const here = () => el.isConnected && ctx.state.botSetup === ui;
  const rpc = async (fn, args) => { const r = await sb.rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data; };
  const fail = (e) => { const m = el.querySelector('#sm'); if (m) { m.className = 'msg tone-bad'; m.textContent = 'Not saved: ' + e.message; } };
  let s;
  try { s = await rpc('bot_setup_state'); } catch (e) { el.innerHTML = C.errorBox('Cannot read the settings', e.message); return; }
  const btn = (id, text, primary = true, off = false) => `<button type="button" class="btn ${primary ? 'primary' : ''}" id="${id}" ${isAdmin && !off ? '' : 'disabled'}>${text}</button>`;
  const steps = (n) => `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${['Read the store', 'Missing answers', 'Review', 'On'].map((t, i) => C.status(t, i < n ? 'ok' : i === n ? 'wait' : 'info')).join('')}</div>`;
  const chips = (list) => `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">${list.join('')}</div>`;

  // ---- 1) not started ----
  if (!s.products) { el.innerHTML = steps(0) + C.panel('Set up the bot', '<p>Connect your Shopify store first. The bot learns your products from it.</p><a class="btn primary" href="#/brand">Connect Shopify</a>'); return; }
  const begin = async (b) => {
    b.disabled = true;
    // newest store policies first; a store without the permission still continues
    await sb.functions.invoke('shopify-token', { body: {} }).catch(() => null);
    try { await rpc('bot_setup_start'); ui.cards = null; setup(el, ctx); } catch (e) { b.disabled = false; fail(e); }
  };
  if (!s.started_at) {
    el.innerHTML = steps(0) + C.panel('Set up the bot', `<p>The bot reads your store and prepares its own answers. You only review them.</p>
      <p class="sub">Products found: ${C.num(s.products)}. The bot stays off until you turn it on.</p>${btn('go', 'Prepare the bot')} <span class="msg" id="sm"></span>`);
    el.querySelector('#go').onclick = (e) => begin(e.target);
    return;
  }

  // ---- reading ----
  if (!s.applied_at && s.jobs.must_wait > 0) {
    const pct = s.jobs.total ? Math.round((s.jobs.done / s.jobs.total) * 100) : 0;
    el.innerHTML = steps(0) + C.panel('Reading your store', `<p>Learning the products, how customers ask about them, and your policies.</p>
      <progress max="100" value="${pct}" style="width:100%"></progress><p class="sub">Usually takes a minute or two. You can leave this page and come back.</p>`);
    await wait(4000);
    if (here() && el.querySelector('progress')) setup(el, ctx);
    return;
  }

  // ---- 2) what it found + what is missing ----
  const facts = Object.entries(FACT).filter(([k]) => s.facts[k]);
  const found = () => C.panel('What the bot learned', `
    ${chips([C.status(`Products: ${s.products}`, 'ok'), C.status(`With a description: ${s.described}`, s.described < s.products ? 'wait' : 'ok'), ...(s.no_image ? [C.status(`Without a photo: ${s.no_image}`, 'wait')] : []), ...(s.no_price ? [C.status(`Without a price: ${s.no_price}`, 'bad')] : []), ...(s.jobs.failed ? [C.status('Some products were not read', 'bad')] : [])])}
    ${s.categories.length ? `<div class="sub">Product types</div>${chips(s.categories.map((c) => `<span class="st tone-info" data-raw>${C.esc(c.name)} (${c.n})</span>`))}` : ''}
    ${s.facts.description ? `<div class="set-row"><div>What you sell</div><div data-raw dir="auto">${C.esc(s.facts.description)}</div><div></div></div>` : ''}
    ${facts.map(([k, t]) => `<div class="set-row"><div>${t}</div><div data-raw dir="auto">${C.esc(s.facts[k].value)}<div class="sub" dir="auto">${C.esc(s.facts[k].quote)}</div></div><div>${C.status('From your store', 'ok')}</div></div>`).join('')}
    ${s.described < s.products ? '<p class="sub">Products without a description: the bot gives the price and sizes only. It does not invent details.</p>' : ''}`);
  if (!s.applied_at) {
    const ask = ASK.filter(([k]) => s.missing.includes(k));
    el.innerHTML = steps(1) + found() + C.panel(ask.length ? 'Answer these and you are done' : 'Nothing is missing', `<form style="display:grid;gap:18px">
      ${ask.map(([k, q, many, opts]) => `<fieldset data-k="${k}" style="border:0;padding:0;margin:0"><legend style="margin-bottom:6px"><b>${q}</b></legend>
        <div style="display:flex;gap:8px 16px;flex-wrap:wrap">${opts.map(([t, v]) => `<label><input type="${many ? 'checkbox' : 'radio'}" name="${k}" value="${C.esc(v)}"> ${t}</label>`).join('')}
        ${FIXED.has(k) ? '' : `<label><input type="${many ? 'checkbox' : 'radio'}" name="${k}" value="*"> I will write it</label>`}</div>
        ${FIXED.has(k) ? '' : `<textarea class="input" name="${k}_own" rows="2" dir="auto" maxlength="500" placeholder="Your answer" hidden style="margin-top:6px"></textarea>`}</fieldset>`).join('')}
      <div>${`<button class="btn primary" ${isAdmin ? '' : 'disabled'}>Show me the answers</button>`} ${btn('again', 'Read the store again', false)} <span class="msg" id="sm"></span></div></form>`);
    el.querySelector('#again').onclick = (e) => begin(e.target);
    const form = el.querySelector('form'), own = (k) => form.elements.namedItem(k + '_own');
    form.onchange = (e) => { const o = own(e.target.name); if (o) o.hidden = !form.querySelector(`[name="${e.target.name}"][value="*"]`).checked; };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const out = {}, m = el.querySelector('#sm');
      for (const [k] of ask) {
        const v = [...form.querySelectorAll(`[name="${k}"]:checked`)].map((i) => (i.value === '*' ? own(k).value.trim() : i.value)).filter(Boolean);
        if (!v.length) { m.className = 'msg tone-bad'; m.textContent = 'Answer every question first'; form.querySelector(`[data-k="${k}"]`).scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
        out[k] = v.join(' أو ');
      }
      const b = form.querySelector('.btn.primary'); b.disabled = true;
      try { await rpc('bot_setup_apply', { p: out }); ui.cards = null; setup(el, ctx); } catch (er) { b.disabled = false; fail(er); }
    };
    return;
  }

  // ---- 3) review: the real bot answers, nothing is sent ----
  let sugg = [];
  try { if (isAdmin) sugg = await rpc('bot_suggestions'); } catch { /* the rest of the page still works */ }
  el.innerHTML = steps(s.live ? 4 : 2)
    + C.panel('', `<div style="display:flex;gap:12px;justify-content:space-between;align-items:center;flex-wrap:wrap"><div><b>${s.live ? 'The bot is on' : 'The bot is off'}</b>
        <div class="sub">${s.live ? 'It answers your customers now.' : 'Customer messages wait in the inbox until you turn it on.'}</div></div>
        <div>${s.live ? btn('live', 'Turn the bot off', false) : btn('live', 'Turn the bot on', true, true)} <span class="msg" id="sm"></span></div></div>`)
    + (sugg.length ? C.panel('Your team answered these. Keep the answer?', sugg.map((x) => `<div data-sugg="${x.id}" style="display:grid;gap:6px;margin-bottom:14px">
        <input class="input" dir="auto" maxlength="300" value="${C.esc(x.question)}" aria-label="Question"><textarea class="input" dir="auto" rows="2" maxlength="1500" aria-label="Answer">${C.esc(x.answer)}</textarea>
        <div><button type="button" class="btn primary" data-keep>Keep it</button> <button type="button" class="btn" data-drop>No</button> <span class="msg"></span></div></div>`).join(''), 'Remove names and order numbers before you keep it') : '')
    + C.panel('Review the answers', '<p class="sub">These are the real answers of the bot on your products. Nothing is sent to anyone.</p><div id="cards"></div>')
    + '<div id="rules"></div>' + found()
    + C.panel('', `${btn('again', 'Read the store again', false)} <span class="sub">Use it after a big change in products or policies. New products are learned automatically.</span>`);
  const rules = (list) => {
    el.querySelector('#rules').innerHTML = list.length ? C.panel('Your notes to the bot', list.map((r) => `<div class="set-row"><div data-raw dir="auto">${C.esc(r.text)}</div><div class="sub" data-raw dir="auto">${C.esc(r.q || '')}</div><div><button type="button" class="btn" data-rule="${C.esc(r.text)}">Delete</button></div></div>`).join('')) : '';
    el.querySelectorAll('[data-rule]').forEach((b) => { b.onclick = async () => { b.disabled = true; try { rules(await rpc('bot_rule_remove', { p_text: b.dataset.rule })); } catch (e) { b.disabled = false; fail(e); } }; });
  };
  rules(s.rules);
  el.querySelector('#again').onclick = (e) => begin(e.target);
  el.querySelectorAll('[data-sugg]').forEach((d) => {
    const save = async (keep) => {
      const m = d.querySelector('.msg'); d.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      try { await rpc('bot_suggestion_save', { p_id: Number(d.dataset.sugg), p_question: d.querySelector('input').value, p_answer: keep ? d.querySelector('textarea').value : null }); d.innerHTML = `<span class="msg tone-ok">${keep ? 'Saved' : 'Skipped'}</span>`; }
      catch (e) { m.className = 'msg tone-bad'; m.textContent = 'Not saved: ' + e.message; d.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
    };
    d.querySelector('[data-keep]').onclick = () => save(true); d.querySelector('[data-drop]').onclick = () => save(false);
  });
  const live = el.querySelector('#live');
  live.onclick = async () => { live.disabled = true; try { await rpc('bot_live_set', { p_on: !s.live }); setup(el, ctx); } catch (e) { live.disabled = false; fail(e); } };
  if (!isAdmin) return;

  const box = el.querySelector('#cards');
  if (!ui.cards) {
    if (s.live) {   // already running: new answers only when asked for
      box.innerHTML = btn('ask', 'Show the answers again', false);
      box.querySelector('#ask').onclick = async () => { try { ui.cards = (await rpc('bot_setup_questions')).map((q) => ({ ...q, ok: false })); setup(el, ctx); } catch (e) { fail(e); } };
      return;
    }
    try { ui.cards = (await rpc('bot_setup_questions')).map((q) => ({ ...q, ok: s.review[q.k] === true })); } catch (e) { box.innerHTML = C.errorBox('Cannot read the settings', e.message); return; }
  }
  const cards = ui.cards;
  const gate = () => { if (!s.live && el.isConnected) live.disabled = !cards.every((c) => c.ok); };
  const draw = (c) => {
    const d = box.querySelector(`[data-c="${c.k}"]`); if (!d) return;
    const r = c.res;
    d.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px">
      <div data-raw dir="auto" style="align-self:flex-end;max-width:85%;border-radius:14px;padding:8px 12px;background:rgba(128,128,128,.28)">${C.esc(c.q)}</div>
      <div style="align-self:flex-start;max-width:85%;border-radius:14px;padding:8px 12px;background:rgba(128,128,128,.12)">${c.busy || !r ? '<span class="sub">The bot is typing…</span>' : r.error ? `<span class="tone-bad">The bot could not answer. Try again.</span>` : `<div data-raw dir="auto" style="white-space:pre-wrap">${C.esc(r.reply || '')}</div>`}
        ${r?.photos?.length && !c.busy ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${r.photos.map((p) => `<img src="${C.esc(p.image_url)}" alt="${C.esc(p.title || '')}" style="width:56px;height:56px;object-fit:cover;border-radius:8px">`).join('')}</div>` : ''}
        ${r?.handoff && !c.busy ? '<div class="sub">The chat goes to your team</div>' : ''}</div>
      ${c.busy || !r ? '' : `<div>${c.ok ? C.status('Good', 'ok') : '<button type="button" class="btn primary" data-ok>Good</button>'} <button type="button" class="btn" data-edit>Change it</button>${r.error ? ' <button type="button" class="btn" data-retry>Try again</button>' : ''} <span class="msg"></span></div>`}
      ${c.edit && !c.busy ? `<form style="display:grid;gap:6px"><textarea class="input" name="t" rows="2" dir="auto" maxlength="400" placeholder="Tell the bot what to change, in your own words. Example: make it shorter"></textarea>
        <div style="display:flex;gap:14px;flex-wrap:wrap"><label><input type="radio" name="w" value="all" checked> For all replies</label><label><input type="radio" name="w" value="one"> For this question only</label><button class="btn primary">Save and show again</button></div></form>` : ''}</div>`;
    const say = (e) => { const m = d.querySelector('.msg'); m.className = 'msg tone-bad'; m.textContent = 'Not saved: ' + e.message; };
    d.querySelector('[data-ok]')?.addEventListener('click', async (e) => { e.target.disabled = true; try { await rpc('bot_setup_mark', { p_key: c.k, p_ok: true }); c.ok = true; c.edit = false; draw(c); gate(); } catch (er) { e.target.disabled = false; say(er); } });
    d.querySelector('[data-edit]')?.addEventListener('click', () => { c.edit = !c.edit; draw(c); d.querySelector('textarea')?.focus(); });
    d.querySelector('[data-retry]')?.addEventListener('click', () => answer([c]));
    const fm = d.querySelector('form');
    if (fm) fm.onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(fm); fm.querySelector('.btn').disabled = true;
      try { rules(await rpc('bot_rule_add', { p_text: f.get('t'), p_q: f.get('w') === 'one' ? c.q : null })); await rpc('bot_setup_mark', { p_key: c.k, p_ok: false }); c.ok = false; c.edit = false; gate(); answer([c]); }
      catch (er) { fm.querySelector('.btn').disabled = false; say(er); }
    };
  };
  const answer = async (list) => {
    const run = crypto.randomUUID(); list.forEach((c) => { c.busy = true; ui.draw(c); });
    const ins = await sb.from('bot_tests').insert(list.map((c) => ({ session_id: crypto.randomUUID(), message: c.q, history: [], run_id: run }))).select('id,message');
    if (ins.error) { list.forEach((c) => { c.busy = false; c.res = { error: ins.error.message }; ui.draw(c); }); return; }
    list.forEach((c) => { c.id = ins.data.find((x) => x.message === c.q)?.id; });
    for (let i = 0; i < 200 && list.some((c) => c.busy); i++) {
      await wait(2500);
      const { data } = await sb.from('bot_tests').select('id,status,result').eq('run_id', run);
      for (const x of data || []) {
        const c = list.find((y) => y.id === x.id && y.busy); if (!c || !['done', 'error'].includes(x.status)) continue;
        const r = x.result || {}, ids = Array.isArray(r.images) ? r.images.slice(0, 10) : [];
        r.photos = ids.length ? (await sb.from('products').select('title,image_url').in('shopify_variant_id', ids)).data?.filter((p) => p.image_url) : [];
        if (x.status === 'error' && !r.error) r.error = 'error';
        c.res = r; c.busy = false; ui.draw(c);
      }
    }
    list.filter((c) => c.busy).forEach((c) => { c.busy = false; c.res = { error: 'No answer in time' }; ui.draw(c); });
  };
  // cards are drawn by the page that is open now, also when the answers were asked for by an earlier visit
  box.innerHTML = cards.map((c) => `<div data-c="${c.k}" style="border-bottom:1px solid var(--line);padding:14px 0"></div>`).join('');
  ui.draw = draw; cards.forEach(draw); gate();
  const todo = cards.filter((c) => !c.res && !c.busy); todo.length && answer(todo);
}
