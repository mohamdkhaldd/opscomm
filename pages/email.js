// Retention > E-mail campaigns: marketing e-mails of one brand, sent free from the brand's own Gmail (function "mail-gmail") or from its own domain (function "mail", Amazon SES). Only people who agreed get them.
import { mailHtml } from '../mail-html.js';
import { isAr } from '../i18n.js';
import { campaignDetails } from './campaign-people.js';
const ST = { draft: ['Draft', 'info'], scheduled: ['Scheduled', 'wait'], sending: ['Sending', 'wait'], paused: ['Paused', 'wait'], done: ['Sent', 'ok'], stopped: ['Stopped', 'bad'] };
const AUD = [['all', 'Everybody who agreed'], ['buyers', 'People who bought before'], ['no_orders', 'People who never bought'], ['vip', 'Best customers'], ['away', 'Bought before and stopped'], ['not_opened', 'Did not open the last campaign']];
const EMPTY = { lang: 'ar', subject: '', preheader: '', heading: '', body: '', image: '', image_link: '', button: '', url: '' };
const DOM = { pending: ['Waiting for the DNS records', 'wait'], ready: ['Ready to send', 'ok'], failed: ['The records were not found', 'bad'] };

// CSV from Shopify, Mailchimp or Excel: finds the e-mail and name columns; a row that says "no" to marketing is left out
export function readCsv(text) {
  const rows = []; let row = [], cell = '', q = false; const head = text.replace(/^\uFEFF/, ''), sep = [',', ';', '\t'].sort((a, b) => head.split('\n')[0].split(b).length - head.split('\n')[0].split(a).length)[0];
  for (let i = 0; i < head.length; i++) {
    const c = head[i];
    if (q) { if (c === '"') { if (head[i + 1] === '"') { cell += c; i++; } else q = false; } else cell += c; } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const h = (rows[0] || []).map((x) => x.trim().toLowerCase()), titled = !h.some((x) => x.includes('@'));
  const col = (...re) => { for (const r of re) { const i = h.findIndex((x) => r.test(x)); if (i >= 0) return i; } return -1; };
  const first = rows[titled ? 1 : 0] || [], e = titled ? col(/^(e-?mail|email address|الإيميل|الايميل|البريد.*)$/, /^(?!.*(accept|market|consent)).*e-?mail/) : first.findIndex((x) => x.includes('@'));
  const n = titled ? col(/^first ?name$/, /^(name|الاسم|الإسم)$/, /name/) : -1, ok = titled ? col(/accepts? (e-?mail )?marketing/, /e-?mail marketing consent/) : -1;
  if (e < 0) return null;
  const all = rows.slice(titled ? 1 : 0).filter((r) => (r[e] || '').trim()), keep = all.filter((r) => ok < 0 || /^(yes|true|1|subscribed|نعم)$/i.test((r[ok] || '').trim()));
  return { rows: keep.map((r) => ({ email: r[e].trim(), name: n >= 0 ? (r[n] || '').trim() : '' })), no: all.length - keep.length };
}

export default {
  async render(el, { sb, C, isAdmin }) {
    const head = (act = '') => (act ? `<div class="wa-act" style="margin:0 0 12px">${act}</div>` : '');
    let d, edit = null, dns = false, way = '', note = '', tone = 'ok', busy = false;
    const load = async () => { const r = await sb.rpc('email_page'); if (r.error) throw new Error(r.error.message); d = r.data; };
    const call = async (body) => { const r = await sb.functions.invoke(body.fn || (body.action === 'test' && d.domain?.via === 'gmail' ? 'mail-gmail' : 'mail'), { body }); if (!r.error) return r.data; const j = await r.error.context?.json?.().catch(() => null); return { error: j?.error || r.error.message }; };
    const rpc = async (n, a) => { const r = await sb.rpc(n, a); return r.error ? { error: r.error.message } : r.data ?? {}; };
    const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '-');
    const daily = () => d.domain?.daily_limit || 2000;
    const days = (n) => { const left = Math.max(0, daily() - d.today); return (left ? 1 : 0) + Math.ceil(Math.max(0, n - left) / daily()); }; // today, then one day for each full limit
    const ready = () => d.domain?.status === 'ready';

    const domain = () => {
      const x = d.domain, form = !x || dns, w = way || x?.via || 'gmail', v = x && x.via === w ? x : {};
      const bad = x?.via === 'gmail' && x.last_error && (x.status === 'failed' || new Date(x.paused_until) > new Date());
      if (!form) return C.panel('Sender', `<div class="wa-line"><div><div data-raw dir="ltr" style="text-align:start">${C.esc(x.from_name)} &lt;${C.esc(x.from_email)}&gt;</div></div><div>${bad ? C.status(x.last_error, x.status === 'failed' ? 'bad' : 'wait') : C.status(...DOM[x.status])}</div>${isAdmin ? '<button class="btn" data-dns>Edit</button>' : '<span></span>'}</div>
        ${bad ? `<p class="sub">${x.status === 'failed' ? 'Press Edit and write a new app password. The campaign continues after that.' : 'It continues by itself. Nothing is lost.'}</p>` : ''}${x.status === 'ready' || x.via === 'gmail' ? '' : `<p style="margin-top:12px">Add these records where you bought your domain, in the DNS page. They prove that the domain is yours, so your e-mails do not go to spam. We check by ourselves every 10 minutes. If you already have a _dmarc record, keep it and skip the last one.</p>
        ${x.records.map((r, i) => `<div class="em-rec"><b data-raw>${C.esc(r.type)}</b><div>${['name', 'value'].map((k) => `<div class="sub">${k === 'name' ? 'Name' : 'Value'}</div><div class="em-copy"><code data-raw dir="ltr">${C.esc(r[k])}</code><button class="btn" data-copy="${i}:${k}">Copy</button></div>`).join('')}</div></div>`).join('')}
        <div class="wa-act">${isAdmin ? '<button class="btn primary" data-check>Check now</button>' : ''}</div>`}`);
      if (!isAdmin) return C.panel('Sender', '<p>The owner has to connect the sender first.</p>');
      const f = (k, label, val, ph, dir = 'auto', type = 'text') => `<label>${label}<input class="input" type="${type}" autocomplete="${type === 'password' ? 'new-password' : 'off'}" data-d="${k}" dir="${dir}" maxlength="120" value="${C.esc(val || '')}" placeholder="${ph}"></label>`;
      const pick = `<div class="wa-chips" style="margin-bottom:12px"><button class="btn ${w === 'gmail' ? 'primary' : ''}" data-way="gmail" aria-pressed="${w === 'gmail'}">From my Gmail (free)</button><button class="btn ${w === 'ses' ? 'primary' : ''}" data-way="ses" aria-pressed="${w === 'ses'}">From my domain (bigger numbers)</button></div>`;
      if (w === 'gmail') return C.panel('Sender', `${pick}<p>The e-mails go out from your own Gmail, free. A normal Gmail sends 100 to 500 a day, and a paid Google Workspace account up to 2,000. When Google's daily limit is finished, the campaign continues by itself the next day.</p>
        <p class="tone-wait">Use a Gmail made for the brand, not your personal one. Google can stop an account if many people mark its e-mails as spam.</p>
        <ol class="em-steps"><li>Turn on 2-Step Verification in <a href="https://myaccount.google.com/security" target="_blank" rel="noopener">your Google account</a>.</li><li>Open <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">App passwords</a>, write OpsComm as the name, and press Create.</li><li>Copy the 16 letters here.</li></ol>
        <form class="em-form" data-domain>${f('name', 'Sender name', v.from_name || d.brand, '')}${f('email', 'Gmail address', v.from_email, 'mybrand@gmail.com', 'ltr', 'email')}${f('password', v.from_email ? 'App password (empty = keep the saved one)' : 'App password', '', '', 'ltr', 'password')}${f('address', 'Your business address (shown at the end of the e-mail)', v.address, '')}</form>
        <div class="wa-act"><button class="btn primary" data-dsave="gmail">Connect</button>${x ? '<button class="btn" data-dns>Cancel</button>' : ''}</div>`);
      return C.panel('Sender', `${pick}<p class="sub">Your e-mails are sent by our system from an address on your own domain. You need a domain, like mybrand.com.</p>
        <form class="em-form" data-domain>${f('name', 'Sender name', v.from_name || d.brand, '')}${f('domain', 'Your domain', v.domain, 'mybrand.com', 'ltr')}${f('user', 'The name before the @', v.from_email?.split('@')[0] || 'hello', 'hello', 'ltr')}
        ${f('reply', 'Replies go to', v.reply_to, 'you@gmail.com', 'ltr')}${f('address', 'Your business address (shown at the end of the e-mail)', v.address, '')}</form>
        <div class="wa-act"><button class="btn primary" data-dsave>Save and get the records</button>${x ? '<button class="btn" data-dns>Cancel</button>' : ''}</div>`);
    };
    const people = () => {
      const s = d.sync, c = d.contacts;
      return C.panel('Your list', `<p>Only people who agreed to get offers by e-mail are in the sending list. Shopify customers come by themselves with their choice, and anyone who unsubscribes is taken out at once.</p>
        ${s?.error ? `<p class="tone-bad">${C.esc(s.error)}</p>` : ''}
        <p class="sub">${s?.done_at ? `Last update from Shopify: ${C.esc(C.date(s.done_at))}` : s?.busy ? 'Reading the customers from Shopify…' : 'Not read from Shopify yet'}</p>
        ${c.none ? `<p class="sub">Customers who did not agree: ${C.num(c.none)}</p>` : ''}
        ${isAdmin ? `<div class="wa-act"><button class="btn" data-sync>Update from Shopify now</button><button class="btn" data-pick>Add a CSV file</button><input type="file" accept=".csv,text/csv,text/plain" data-file hidden></div><div data-import></div>` : ''}`);
    };
    const editor = () => {
      const c = edit, i = (k, label, max, dir = 'auto') => `<label>${label}<input class="input" data-f="${k}" maxlength="${max}" dir="${dir}" value="${C.esc(c[k])}"></label>`;
      return C.panel(c.id ? 'Edit campaign' : 'New campaign', `<form class="wa-ed" data-camp><div>
        <label>Language<select class="input" data-f="lang"><option value="ar" ${c.lang !== 'en' ? 'selected' : ''}>Arabic</option><option value="en" ${c.lang === 'en' ? 'selected' : ''}>English</option></select></label>
        <label>Send to<select class="input" data-f="audience">${AUD.map(([k, t]) => `<option value="${k}" ${c.audience === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><div class="sub" data-count></div>
        ${i('subject', 'Subject', 150)}${i('preheader', 'Small line after the subject', 200)}${i('heading', 'Title inside the e-mail', 200)}
        <label>Message<textarea class="input" data-f="body" rows="8" maxlength="8000" dir="auto">${C.esc(c.body)}</textarea></label>
        <div class="wa-chips"><button class="btn" type="button" data-name>Add the customer's name</button></div>
        ${i('image', 'Picture link (https)', 500, 'ltr')}${i('image_link', 'Where the picture opens', 500, 'ltr')}${i('button', 'Button name', 60)}${i('url', 'Button link', 500, 'ltr')}
        </div><div><div class="sub">What the customer sees</div><iframe class="em-view" title="Preview" sandbox="" data-view></iframe></div></form>
        <div class="wa-act"><button class="btn primary" data-go>Save and send now</button><span class="em-when"><input class="input" type="datetime-local" data-at aria-label="Send at"><button class="btn" data-later>Send at this time</button></span><button class="btn" data-test>Send a test to my e-mail</button><button class="btn" data-save>Save only</button><button class="btn" data-close>Close</button></div>`);
    };
    const camp = (c) => {
      const s = ST[c.status], b = (a, t) => `<button class="btn" data-act="${a}" data-id="${c.id}">${t}</button>`;
      return `<div class="wa-msg"><div class="wa-line"><div><div data-raw dir="auto">${C.esc(c.name)}</div><div class="sub">${AUD.find((a) => a[0] === c.audience)?.[1] || ''}</div></div><div>${C.status(s[0], s[1])}</div>
        <div class="wa-act" style="margin:0">${c.started_at ? `<button class="btn" data-open="${c.id}">Details</button>` : ''}${isAdmin ? (['draft', 'scheduled'].includes(c.status) ? `<button class="btn" data-edit="${c.id}">Edit</button>` : '') + (c.status === 'scheduled' ? b('pause', 'Cancel sending') : c.status === 'sending' ? b('pause', 'Pause') : c.status === 'paused' ? b('resume', 'Continue') : '') + b('copy', 'Copy') : ''}</div></div>
        ${c.stop_reason ? `<div class="tone-bad" style="font-size:13px">${C.esc(c.stop_reason)}</div>` : ''}
        ${c.status === 'scheduled' ? `<div class="sub">Sends at ${C.esc(C.date(c.scheduled_at))}</div>` : ''}
        ${c.status === 'sending' && d.today >= daily() ? '<div class="sub">Today\'s e-mails are finished. It continues by itself tomorrow.</div>' : ''}
        ${c.started_at ? `<div class="em-num">${[['Sent', C.num(c.sent) + (c.status === 'sending' ? ' / ' + C.num(c.total) : '')], ['Delivered', c.delivered ? pct(c.delivered, c.sent) : '-'], ['Opened', pct(c.opened, c.delivered || c.sent)], ['Clicked', pct(c.clicked, c.delivered || c.sent)], ['Orders', C.num(c.orders)], ['Sales', C.money(c.sales)]].map(([k, v]) => `<div><div class="sub">${k}</div><b data-raw>${v}</b></div>`).join('')}</div>` : ''}</div>`;
    };
    const draw = () => {
      el.innerHTML = head(isAdmin && !edit ? '<button class="btn primary" data-new>New campaign</button>' : '') + `<div class="msg tone-${tone}" data-note role="status" style="margin-bottom:8px">${C.esc(note)}</div>`
        + (edit ? editor() : '') + C.kpis([{ label: 'People who agreed', value: C.num(d.contacts.subscribed) }, { label: 'Sent today', value: `${C.num(d.today)} / ${C.num(daily())}` }, { label: 'Sent this month', value: C.num(d.month) }, { label: 'Unsubscribed', value: C.num(d.contacts.unsubscribed) }])
        + (ready() && !dns ? '' : domain()) + C.panel('Campaigns', d.campaigns.length ? d.campaigns.map(camp).join('') : '<p class="sub">No campaigns yet</p>') + people() + (ready() && !dns ? domain() : '');
      if (edit) bind();
    };
    const read = () => Object.fromEntries([...el.querySelectorAll('[data-camp] [data-f]')].map((i) => [i.dataset.f, i.value]));
    const count = async () => { const s = el.querySelector('[data-count]'), a = read().audience; s.textContent = ''; const r = await sb.rpc('email_audience_count', { p_audience: a }); if (s.isConnected && !r.error && read().audience === a) s.textContent = `People who will get it: ${C.num(r.data)}`, r.data > daily() - d.today && s.insertAdjacentHTML('beforeend', `<div>Up to ${C.num(daily())} go out each day, so this campaign takes ${days(r.data)} days and continues by itself.</div>`); };
    const view = () => { const c = read(); el.querySelector('[data-view]').srcdoc = mailHtml(c, { name: c.lang === 'en' ? 'Mona' : 'منى', brand: d.brand, address: d.domain?.address || '', unsub: '#' }); };
    let wait;
    const bind = () => { view(); count(); el.querySelector('[data-camp]').oninput = (e) => { edit = { ...edit, ...read() }; clearTimeout(wait); wait = setTimeout(() => el.querySelector('[data-view]') && view(), 250); if (e.target.dataset.f === 'audience') count(); }; };
    const say = (t, bad) => { note = t; tone = bad ? 'bad' : 'ok'; };
    const run = async (b, fn) => { if (busy) return; busy = true; b.disabled = true; say(''); try { await fn(); await load(); } catch (e) { say(e.message, true); } busy = false; if (el.isConnected) { draw(); if (note) el.querySelector('[data-note]').scrollIntoView({ block: 'center' }); } };
    const must = (r) => { if (r.error) throw new Error(r.error); return r; };
    const save = async () => { edit = { ...edit, ...read() }; const r = must(await rpc('email_campaign_save', { p_id: edit.id || null, p_name: '', p_audience: edit.audience, p_content: edit })); edit.id = r.id; return r.id; };
    el.onsubmit = (e) => e.preventDefault();
    el.onchange = async (e) => {
      if (!e.target.matches('[data-file]') || !e.target.files[0]) return;
      const box = el.querySelector('[data-import]'), got = readCsv(await e.target.files[0].text()); e.target.value = '';
      if (!got || !got.rows.length) { box.innerHTML = '<p class="tone-bad">No e-mail addresses were found in this file.</p>'; return; }
      box.innerHTML = `<div class="em-imp"><p>Addresses in the file: ${C.num(got.rows.length)}</p>${got.no ? `<p class="sub">Left out because they did not agree: ${C.num(got.no)}</p>` : ''}
        <label class="em-ok"><input type="checkbox" data-agree>These people agreed to get offers by e-mail from my brand. I know that mailing bought or copied lists stops my account.</label><button class="btn primary" data-import-go disabled>Add to the list</button> <span class="sub" data-prog></span></div>`;
      const go = box.querySelector('[data-import-go]'); box.querySelector('[data-agree]').onchange = (x) => { go.disabled = !x.target.checked; };
      go.onclick = () => run(go, async () => {
        let n = 0, bad = 0; const prog = box.querySelector('[data-prog]');
        for (let i = 0; i < got.rows.length; i += 1000) { const r = must(await rpc('email_import', { p_rows: got.rows.slice(i, i + 1000), p_agreed: true })); n += r.added; bad += r.refused; prog.textContent = `${C.num(Math.min(i + 1000, got.rows.length))} / ${C.num(got.rows.length)}`; }
        say(bad ? `Added ${C.num(n)}. Not correct or repeated: ${C.num(bad)}` : `Added ${C.num(n)}`);
      });
    };
    const clicks = async (e) => {
      const b = e.target.closest('button'); if (!b) return; const x = b.dataset, has = (k) => k in x;
      if (has('new')) { edit = { ...EMPTY, lang: isAr ? 'ar' : 'en', audience: 'all' }; note = ''; draw(); el.querySelector('[data-camp]').scrollIntoView({ block: 'start' }); return; }
      if (has('open')) { await campaignDetails(el, { sb, C }, 'email', d.campaigns.find((y) => y.id === Number(x.open)), () => { el.onclick = clicks; draw(); }); return; }
      if (has('close')) { edit = null; note = ''; draw(); return; }
      if (has('edit')) { const c = d.campaigns.find((y) => y.id === Number(x.edit)); edit = { ...EMPTY, ...c.content, id: c.id, audience: c.audience }; note = ''; draw(); el.querySelector('[data-camp]').scrollIntoView({ block: 'start' }); return; }
      if (has('dns')) { dns = !dns; way = ''; draw(); return; }
      if (has('way')) { way = x.way; draw(); return; }
      if (has('pick')) { el.querySelector('[data-file]').click(); return; }
      if (has('copy')) { const [i, k] = x.copy.split(':'); await navigator.clipboard.writeText(d.domain.records[i][k]).then(() => { b.textContent = 'Copied'; }, () => {}); return; }
      if (has('name')) { const t = el.querySelector('[data-f=body]'); t.setRangeText(read().lang === 'en' ? '{name}' : '{الاسم}', t.selectionStart, t.selectionEnd, 'end'); t.focus(); edit = { ...edit, ...read() }; view(); return; }
      if (has('dsave')) { const v = Object.fromEntries([...el.querySelectorAll('[data-d]')].map((i) => [i.dataset.d, i.value])); const r = busy ? null : (b.disabled = true, await call(x.dsave === 'gmail' ? { fn: 'mail-gmail', action: 'connect', ...v } : { action: 'domain', ...v })); b.disabled = false; if (!r) return;
        if (r.error) { const m = el.querySelector('[data-note]'); m.className = 'msg tone-bad'; m.textContent = r.error; m.scrollIntoView({ block: 'center' }); return; } return run(b, async () => { dns = false; way = ''; say(x.dsave === 'gmail' ? 'Your Gmail is connected' : 'Saved'); }); }
      if (has('check')) return run(b, async () => { const r = must(await call({ action: 'check' })); say(r.ready ? 'Your domain is ready' : 'The records are not visible yet. DNS can take from minutes to a day.', !r.ready); });
      if (has('sync')) return run(b, async () => { const r = must(await call({ action: 'sync' })); say(r.done ? `Updated from Shopify: ${C.num(r.n)}` : 'Your list is big: the rest is being read now by itself'); });
      if (has('save')) return run(b, async () => { await save(); edit = null; say('Saved'); });
      if (has('test')) return run(b, async () => { const id = await save(), r = must(await call({ action: 'test', id })); say(`Test sent to ${r.to}`); });
      if (has('go') || has('later')) {
        const at = el.querySelector('[data-at]').value; if (has('later') && !at) { el.querySelector('[data-at]').focus(); return; }
        if (has('later') && new Date(at) < new Date()) { say('This time has passed', true); const m = el.querySelector('[data-note]'); m.className = 'msg tone-bad'; m.textContent = note; m.scrollIntoView({ block: 'center' }); return; }
        const n = await sb.rpc('email_audience_count', { p_audience: read().audience }); if (!n.error && n.data > 0 && !confirm(`Send this e-mail to ${n.data} people?`)) return;
        return run(b, async () => { const id = await save(); must(await rpc('email_campaign_action', { p_id: id, p_action: 'send', p_at: has('later') ? new Date(at).toISOString() : null })); edit = null; say(has('later') ? 'Scheduled' : 'Sending starts within a minute'); });
      }
      if (has('act')) return run(b, async () => { must(await rpc('email_campaign_action', { p_id: Number(x.id), p_action: x.act, p_at: null })); });
    };
    el.onclick = clicks;
    el.innerHTML = head() + C.loading();
    try { await load(); draw(); } catch (e) { el.innerHTML = head() + C.errorBox('Could not load this page', e.message); }
    const t = setInterval(async () => { if (!el.querySelector('[data-note]')) return clearInterval(t); if (edit || dns || busy || el.querySelector('.em-imp') || !(d.campaigns.some((c) => ['scheduled', 'sending'].includes(c.status)) || d.sync?.busy)) return; try { await load(); if (!edit && !dns && !busy && el.querySelector('[data-note]')) draw(); } catch { /* next time */ } }, 15000);
  },
};
