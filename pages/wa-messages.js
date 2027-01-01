// Settings > WhatsApp messages. The brand writes each message here, the system sends it to Meta (function wa-templates),
// and a message that Meta approved starts working by itself. Used only by brands, not by the demo.
import { isAr } from '../i18n.js';
const ST = { draft: ['Not sent yet', 'info'], pending: ['Waiting for Meta', 'wait'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'], paused: ['Stopped by Meta', 'bad'] };
const WHY = { INCORRECT_CATEGORY: 'Meta says this is a marketing message. Keep it about the order only, without offers.', INVALID_FORMAT: 'The fields or the text are not in a form Meta accepts.', TAG_CONTENT_MISMATCH: 'The text does not match the language or the type of the message.',
  PROMOTIONAL: 'Meta says this is a marketing message. Keep it about the order only, without offers.', SCAM: 'Meta thinks the text looks like a scam. Remove links and anything that asks for personal data.', ABUSIVE_CONTENT: 'Meta does not accept this content.' };

export async function waMessages(el, { sb, C, isAdmin, isDemo }) {
  if (isDemo) { el.innerHTML = C.panel('WhatsApp messages', '<p>The demo brand has its own fixed messages. Sign in with your own brand to write yours.</p>'); return; }
  let d, open = null, note = '', tone = 'ok', busy = false;
  const name = (x) => (isAr ? x.title_ar : x.title_en), fld = (v, l) => `{${l === 'en' ? v.en : v.ar}}`;
  const load = async () => { const r = await sb.rpc('wa_templates_page'); if (r.error) throw new Error(r.error.message); d = r.data; };
  const all = () => d.flows.flatMap((f) => f.messages.map((m) => ({ ...m, flow: f })));
  const fails = async (r) => { if (!r.error) return r.data; const j = await r.error.context?.json?.().catch(() => null); return { error: j?.error || r.error.message }; };
  const preview = (v, m) => {
    const wrap = (s) => C.esc(s);
    let t = wrap(v.body).replace(/\{([^{}]*)\}/g, (a, k) => {
      k = k.trim(); if (/^(brand|البراند)$/i.test(k)) return wrap(d.brand);
      const x = m.vars.find((z) => z.en.toLowerCase() === k.toLowerCase() || z.ar === k);
      return x ? `<b>${wrap(v.lang === 'en' ? x.xe || x.ex : x.ex)}</b>` : `<span class="tone-bad">${a}</span>`;
    });
    return `<div class="wa-b" data-raw dir="${v.lang === 'en' ? 'ltr' : 'rtl'}">${t}${v.footer ? `<small>${wrap(v.footer)}</small>` : ''}</div>${v.buttons.map((b) => `<div class="wa-btn" data-raw dir="auto">${wrap(b)}</div>`).join('')}`;
  };
  const editor = (m) => {
    const dis = isAdmin && m.status !== 'pending' ? '' : 'disabled';
    return `<form class="wa-ed" data-kind="${m.kind}"><div>
      <label>Language<select class="input" data-f="lang" ${dis}><option value="ar" ${m.lang === 'ar' ? 'selected' : ''}>Arabic</option><option value="en" ${m.lang === 'en' ? 'selected' : ''}>English</option></select></label>
      <label>Message<textarea class="input" data-f="body" rows="7" maxlength="1000" dir="auto" ${dis}>${C.esc(m.body)}</textarea></label>
      <div class="sub">Press a field to add it. The system fills it for each customer.</div>
      <div class="wa-chips" data-chips></div>
      <label>Small line under the message<input class="input" data-f="footer" maxlength="60" dir="auto" value="${C.esc(m.footer || '')}" ${dis}></label>
      ${m.buttons.length ? `<div class="sub">Button names</div><div class="wa-chips">${m.buttons.map((b, i) => `<input class="input" data-b="${i}" maxlength="25" dir="auto" aria-label="Button ${i + 1}" value="${C.esc(b)}" ${dis}>`).join('')}</div>` : ''}
      <div class="msg" data-say role="status"></div>
      ${m.status === 'pending' ? '<div class="sub">Meta is reviewing this message. You can change it after the decision.</div>' : isAdmin ? `<div class="wa-act"><button class="btn primary" data-send>Save and send to Meta</button> <button class="btn" type="button" data-keep>Save only</button> <button class="btn" type="button" data-reset>Back to the ready text</button></div>` : ''}
    </div><div><div class="sub">What the customer sees</div><div class="wa-phone" data-view></div></div></form>`;
  };
  const row = (m) => {
    const s = ST[m.status] || ST.draft, why = (m.status === 'rejected' || m.status === 'paused') && m.reason;
    return `<div class="wa-msg"><div class="wa-line"><div><div>${C.esc(name(m))}${m.optional ? ' <span class="sub">(optional)</span>' : ''}</div><div class="sub">${m.category === 'MARKETING' ? 'Marketing' : 'Order message'}</div></div>
      <div>${C.status(s[0], s[1])}${m.is_live && m.status !== 'approved' ? ' ' + C.status('The old text is still working', 'info') : ''}${m.is_live && m.status === 'approved' && m.changed ? ' ' + C.status('Your changes are not sent yet', 'wait') : ''}</div>
      <button class="btn" data-open="${m.kind}" aria-expanded="${open === m.kind}">${open === m.kind ? 'Close' : isAdmin ? 'Edit' : 'View'}</button></div>
      ${why ? `<div class="tone-bad" style="font-size:13px">${WHY[m.reason] ? WHY[m.reason] : `<span dir="auto" data-raw>${C.esc(m.reason)}</span>`}</div>` : ''}${open === m.kind ? editor(m) : ''}</div>`;
  };
  const draw = () => {
    const list = all(), todo = list.filter((m) => !m.optional && !m.is_live && ['draft', 'rejected', 'paused'].includes(m.status)), wait = list.filter((m) => m.status === 'pending').length;
    const ok = list.filter((m) => m.is_live).length;
    el.innerHTML = C.panel('WhatsApp messages', `<p>WhatsApp allows the first message to a customer only with a text that Meta approved. Ready texts are below: change what you like, then send them. Meta usually decides within a day, and an approved message starts working by itself.</p>
      ${d.whatsapp ? '' : '<p class="tone-wait">WhatsApp is not connected yet. You can write the messages now and send them after you connect it in Brand & team.</p>'}
      <div class="wa-act">${isAdmin && d.whatsapp && todo.length ? '<button class="btn primary" data-all>Send all to Meta</button>' : ''} ${wait ? '<button class="btn" data-check>Check Meta now</button>' : ''}
      <span class="sub">Approved by Meta: ${ok} of ${list.length}${wait ? ` · ${wait} waiting for Meta` : ''}</span></div><div class="msg tone-${tone}" data-note role="status">${C.esc(note)}</div>`)
      + d.flows.map((f) => C.panel('', `<div class="wa-line"><div><h2 style="font-size:15px;margin:0">${C.esc(name(f))}</h2><div class="sub">${C.esc(isAr ? f.when_ar : f.when_en)}</div></div>
        <div>${!f.can_stop ? (f.ready ? C.status('Working', 'ok') : C.status('Starts after Meta approves', 'wait')) : f.on ? (f.ready && d.whatsapp ? C.status('Working', 'ok') : C.status('Starts after Meta approves', 'wait')) : C.status('Off', 'info')}</div>
        ${f.can_stop && isAdmin ? `<button class="btn" data-flow="${f.flow}" data-on="${f.on ? '' : 1}">${f.on ? 'Turn off' : 'Turn on'}</button>` : '<span></span>'}</div>${f.messages.map(row).join('')}`)).join('');
    const form = el.querySelector('.wa-ed'); if (form) bind(form, all().find((m) => m.kind === open));
  };
  const read = (form) => ({ lang: form.querySelector('[data-f=lang]').value, body: form.querySelector('[data-f=body]').value, footer: form.querySelector('[data-f=footer]').value, buttons: [...form.querySelectorAll('[data-b]')].map((i) => i.value) });
  const bind = (form, m) => {
    const body = form.querySelector('[data-f=body]'), lang = form.querySelector('[data-f=lang]');
    const fresh = () => {
      const v = read(form);
      form.querySelector('[data-view]').innerHTML = preview(v, m);
      form.querySelector('[data-chips]').innerHTML = [...m.vars, { en: 'brand', ar: 'البراند' }].map((x) => `<button class="btn" type="button" data-raw data-put="${C.esc(fld(x, v.lang))}" ${body.disabled ? 'disabled' : ''}>${C.esc(v.lang === 'en' ? x.en : x.ar)}${m.req.includes(x.en) ? ' *' : ''}</button>`).join('');
    };
    const fill = (t) => { body.value = t.body; form.querySelector('[data-f=footer]').value = t.footer || ''; form.querySelectorAll('[data-b]').forEach((i, n) => { i.value = t.buttons[n] || ''; }); fresh(); };
    let was = read(form);
    form.oninput = fresh;
    // another language: the ready text of that language, unless the text was already changed by hand
    lang.onchange = () => { const same = (a, t) => a.body === t.body; const from = was.lang === 'en' ? m.def_en : m.def_ar; if (same(read(form), from)) fill(lang.value === 'en' ? m.def_en : m.def_ar); was = read(form); fresh(); };
    form.querySelector('[data-chips]').onclick = (e) => { const p = e.target.dataset.put; if (!p) return; body.setRangeText(p, body.selectionStart, body.selectionEnd, 'end'); body.focus(); fresh(); };
    const r = form.querySelector('[data-reset]'); if (r) r.onclick = () => fill(lang.value === 'en' ? m.def_en : m.def_ar);
    fresh();
  };
  const explain = (r) => r.error + (r.field ? ': ' + r.field : '');
  const save = async (form) => {
    const v = read(form), r = await sb.rpc('wa_template_save', { p_kind: form.dataset.kind, p_lang: v.lang, p_body: v.body, p_footer: v.footer, p_buttons: v.buttons });
    return r.error ? { error: r.error.message } : r.data;
  };
  const send = async (kinds) => fails(await sb.functions.invoke('wa-templates', { body: { action: 'submit', kinds } }));
  const sent = (r) => {
    if (r.error && !r.results) { note = 'Not sent: ' + r.error; tone = 'bad'; return; }
    const bad = r.results.filter((x) => x.error), good = r.results.length - bad.length;
    note = bad.length ? `Sent ${good} of ${r.results.length}. ` + bad.map((x) => `${name(all().find((m) => m.kind === x.kind))}: ${explain(x)}${x.detail ? ` (${x.detail})` : ''}`).join('. ') : 'Sent to Meta. Nothing else to do: it starts working when Meta approves it.';
    tone = bad.length ? 'bad' : 'ok';
  };
  const run = async (b, fn) => { if (busy) return; busy = true; b.disabled = true; try { await fn(); } catch (e) { note = 'Not saved: ' + e.message; tone = 'bad'; } busy = false; if (el.isConnected) { draw(); el.querySelector('[data-note]').scrollIntoView({ block: 'nearest' }); } };
  el.addEventListener('submit', (e) => e.preventDefault());
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const form = b.closest('.wa-ed'), say = (t, bad) => { const s = form.querySelector('[data-say]'); s.className = 'msg tone-' + (bad ? 'bad' : 'ok'); s.textContent = t; };
    if (b.dataset.open) { open = open === b.dataset.open ? null : b.dataset.open; note = ''; draw(); return; }
    if (b.hasAttribute('data-send') || b.hasAttribute('data-keep')) {
      const go = b.hasAttribute('data-send'); if (busy) return;
      busy = true; b.disabled = true; const r = await save(form).catch((x) => ({ error: x.message })); busy = false; b.disabled = false;
      if (r.error) return say(explain(r), true);
      const kind = form.dataset.kind;
      if (!go) { await load(); draw(); const f = el.querySelector('.wa-ed [data-say]'); if (f) { f.className = 'msg tone-ok'; f.textContent = 'Saved'; } return; }
      if (!d.whatsapp) return say('Saved. Connect WhatsApp in Brand & team, then send it to Meta.', true);
      return run(b, async () => { sent(await send([kind])); await load(); if (tone === 'ok') open = null; });
    }
    if (b.hasAttribute('data-all')) {
      const kinds = all().filter((m) => !m.optional && !m.is_live && m.status !== 'pending').map((m) => m.kind);
      if (!confirm(`Send ${kinds.length} messages to Meta?`)) return;
      b.textContent = 'Sending…';
      return run(b, async () => { sent(await send(kinds)); await load(); });
    }
    if (b.hasAttribute('data-check')) return run(b, async () => { const r = await fails(await sb.functions.invoke('wa-templates', { body: { action: 'check' } })); note = r.error ? 'Not checked: ' + r.error : 'Checked'; tone = r.error ? 'bad' : 'ok'; await load(); });
    if (b.dataset.flow) return run(b, async () => { const on = !!b.dataset.on, r = await sb.rpc('wa_flow_set', { p_flow: b.dataset.flow, p_on: on }); if (r.error) throw new Error(r.error.message); note = on ? 'Turned on' : 'Turned off'; tone = 'ok'; await load(); });
  });
  el.innerHTML = C.loading();
  try { await load(); draw(); } catch (e) { el.innerHTML = C.errorBox('Cannot read the messages', e.message); }
}
