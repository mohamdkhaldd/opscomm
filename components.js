// OpsComm shared components. Every page uses these (and theme.css). They return HTML strings.
// UI language: English. Data (names, products) can be Arabic: tables and feeds handle mixed text.
// Pass user data through esc() (the helpers here already do).

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('en-US');
export const num = (n) => (n === null || n === undefined || n === '' ? '—' : nf.format(Number(n)));
export const money = (n) => (n === null || n === undefined ? '—' : `${nf.format(Math.round(Number(n)))} EGP`);
export const date = (d, withTime = true) => {
  if (!d) return '—';
  const o = { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', year: 'numeric' };
  if (withTime) Object.assign(o, { hour: 'numeric', minute: '2-digit' });
  return new Intl.DateTimeFormat('en-GB', o).format(new Date(d));
};

/** page header: pageHead('Orders', 'Last 30 days', actionsHtml, 'Operations') */
export const pageHead = (title, sub = '', actions = '', eyebrow = '') =>
  `<div class="page-head"><div>${eyebrow ? `<div class="eyebrow">${esc(eyebrow)}</div>` : ''}<h1>${esc(title)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div><div>${actions}</div></div>`;

/** segmented filter: seg(['Today','Yesterday','7 days'], 0) -> buttons with data-seg="i" */
export const seg = (labels, on = 0) => `<div class="seg" role="tablist">${labels.map((l, i) => `<button type="button" class="${i === on ? 'on' : ''}" data-seg="${i}">${esc(l)}</button>`).join('')}</div>`;

/** column micro-chart for cards: microBars([3,5,4,8]); last column highlighted */
export const microBars = (vals) => {
  if (!vals || vals.length < 2) return '';
  const w = 84, h = 40, mx = Math.max(...vals, 1), bw = w / vals.length;
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${vals.map((v, i) => {
    const bh = Math.max(2, (v / mx) * (h - 2)), last = i === vals.length - 1;
    return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${Math.max(bw - 2, 1).toFixed(1)}" height="${bh.toFixed(1)}" rx="1.5" fill="${last ? 'var(--accent-2)' : 'var(--line)'}"/>`;
  }).join('')}</svg>`;
};

/**
 * number cards: kpis([{label, value, unit, delta:'+12.4%', tone:'ok'|'bad'|'wait'|'info', note, spark:[..], hero}])
 * delta = colored change; note = grey text; spark = column micro-chart; hero = gradient number + top line
 */
export const kpis = (items) =>
  `<section class="kpis">${items.map((k) => `<div class="kpi${k.hero ? ' hero' : ''}">
    <div class="l">${esc(k.label)}</div>
    <div class="v">${esc(k.value)}${k.unit ? `<small>${esc(k.unit)}</small>` : ''}</div>
    <div class="d">${k.delta ? `<span class="delta tone-${k.tone || 'info'}">${esc(k.delta)}</span>` : ''}<span class="${!k.delta && k.tone ? 'tone-' + k.tone : ''}">${esc(k.note ?? '')}</span></div>
    ${k.spark ? `<div class="spark">${microBars(k.spark)}</div>` : ''}</div>`).join('')}</section>`;

/** card with a title: panel('Latest orders', html, 'optional hint on the right') */
export const panel = (title, inner, hint = '') =>
  `<section class="panel">${title ? `<div class="panel-head"><h2>${esc(title)}</h2>${hint ? `<span class="hint">${hint}</span>` : ''}</div>` : ''}${inner}</section>`;

/** status label: status('Delivered', 'ok') */
export const status = (text, tone = 'info') => `<span class="st tone-${tone}">${esc(text)}</span>`;

/**
 * table({columns:[{key, label, num, hideMobile, html:(row)=>string}], rows, empty})
 * use html() only for trusted markup built with these helpers.
 */
export const table = ({ columns, rows, empty = 'No data yet' }) => {
  if (!rows || !rows.length) return `<div class="empty">${esc(empty)}</div>`;
  const cls = (c) => [c.num ? 'n' : '', c.hideMobile ? 'hide-m' : ''].join(' ');
  return `<div class="tbl"><table><thead><tr>${columns.map((c) => `<th class="${cls(c)}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${columns.map((c) => `<td class="${cls(c)}">${c.html ? c.html(r) : esc(r[c.key])}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`;
};

/** column chart with average line: barChart([28,31,...], ['20','21',...]) */
export const barChart = (values, labels = []) => {
  if (!values.length) return `<div class="empty">No data yet</div>`;
  const w = 600, h = 230, pl = 8, pr = 8, pt = 16, pb = 26, mx = Math.max(...values, 1) * 1.12;
  const iw = w - pl - pr, ih = h - pt - pb, bw = iw / values.length, id = 'b' + Math.random().toString(36).slice(2, 8);
  const avg = values.reduce((a, b) => a + b, 0) / values.length, ay = pt + ih - (avg / mx) * ih;
  const bars = values.map((v, i) => {
    const bh = (v / mx) * ih, last = i === values.length - 1;
    return `<rect x="${(pl + i * bw + bw * 0.18).toFixed(1)}" y="${(pt + ih - bh).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${last ? `url(#${id})` : 'var(--soft)'}"><title>${esc(labels[i] ?? '')}: ${num(v)}</title></rect>`;
  }).join('');
  const step = Math.ceil(values.length / 10);
  const lbl = labels.map((t, i) => (i % step === step - 1 || i === labels.length - 1) ? `<text x="${(pl + i * bw + bw / 2).toFixed(1)}" y="${h - 6}" font-size="10.5" fill="var(--faint)" text-anchor="middle">${esc(t)}</text>` : '').join('');
  return `<div class="chart"><svg viewBox="0 0 ${w} ${h}" role="img"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent-2)"/><stop offset="1" stop-color="var(--accent-3)"/></linearGradient></defs>
    <line x1="${pl}" x2="${w - pr}" y1="${pt + ih}" y2="${pt + ih}" stroke="var(--line)"/>${bars}
    <line x1="${pl}" x2="${w - pr}" y1="${ay.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="var(--accent-3)" stroke-dasharray="4 5" opacity=".7"/>
    <text x="${pl + 2}" y="${(ay - 6).toFixed(1)}" font-size="10.5" fill="var(--accent-text)">avg ${num(Math.round(avg))}</text>${lbl}</svg></div>`;
};
export const areaChart = barChart; // kept for older callers

/** share bars: splitBars([{label:'WhatsApp', value:18}]) */
export const splitBars = (items) => {
  const mx = Math.max(...items.map((i) => i.value), 1);
  return `<div class="split">${items.map((i) => `<div class="row"><span>${esc(i.label)}</span><b>${num(i.value)}</b></div><div class="bar"><i style="width:${(i.value / mx) * 100}%"></i></div>`).join('')}</div>`;
};

/** timeline: feed([{text, tone, when}]) — text is escaped; **x** becomes bold */
export const feed = (items) => items.length
  ? `<div class="feed">${items.map((i) => `<div class="it tone-${i.tone || 'info'}"><span class="txt" dir="auto">${esc(i.text).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')}</span><span class="when">${esc(i.when || '')}</span></div>`).join('')}</div>`
  : `<div class="empty">Nothing yet</div>`;

/** page not built yet */
export const notBuilt = (stageNo, systems) =>
  `<div class="notice"><div class="ic">${esc(stageNo)}</div><div><h3>Not built yet</h3><p>This page arrives in stage ${esc(stageNo)} of 28, filled by ${esc(systems)}.</p></div></div>`;
/** system is building now */
export const building = (systems) =>
  `<div class="notice"><div class="ic">…</div><div><h3>Being built now</h3><p>${esc(systems)} is working on this page. It fills in when that stage is done.</p></div></div>`;
/** error box (never let a page crash the site) */
export const errorBox = (msg, detail = '') =>
  `<div class="notice err"><div class="ic">!</div><div><h3>${esc(msg)}</h3>${detail ? `<p dir="auto">${esc(detail)}</p>` : ''}</div></div>`;
export const loading = (text = 'Loading…') => `<div class="loading">${esc(text)}</div>`;

/** small markdown renderer for reports (headings, lists, code, bold) */
export const md = (text) => {
  const lines = esc(text).split('\n'); let out = '', inCode = false, inList = false;
  const inline = (s) => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  for (const l of lines) {
    if (l.startsWith('```')) { if (inList) { out += '</ul>'; inList = false; } out += inCode ? '</pre>' : '<pre>'; inCode = !inCode; continue; }
    if (inCode) { out += l + '\n'; continue; }
    const li = l.match(/^\s*[-*] (.*)/);
    if (li) { if (!inList) { out += '<ul>'; inList = true; } out += `<li dir="auto">${inline(li[1])}</li>`; continue; }
    if (inList) { out += '</ul>'; inList = false; }
    const hd = l.match(/^(#{1,4}) (.*)/);
    if (hd) out += `<h${hd[1].length + 1} dir="auto">${inline(hd[2])}</h${hd[1].length + 1}>`;
    else if (l.trim()) out += `<p dir="auto">${inline(l)}</p>`;
  }
  return out + (inList ? '</ul>' : '') + (inCode ? '</pre>' : '');
};

/** modal(title, html): opens a dialog, closes on click outside / Esc */
export const modal = (title, html) => {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="box" role="dialog"><div class="page-head"><h1>${esc(title)}</h1><button class="btn" data-close>Close</button></div>${html}</div>`;
  const close = () => { m.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => e.key === 'Escape' && close();
  m.addEventListener('click', (e) => { if (e.target === m || e.target.hasAttribute('data-close')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(m);
};

export const MODULE_STATUS = {
  not_built: ['Not built', 'info'], building: ['Building', 'wait'], live: ['Live', 'ok'], off: ['Off', 'bad'],
};

/** OpsComm logo mark: a hub with curved arms (pinwheel) to four uneven channels (constellation): chat, order bag, cash, parcel */
export const logo = () => `<svg class="mark" viewBox="-42 -42 84 84" aria-hidden="true">
<path d="M-30 -22 L24 -31 L33 18 L-17 31 Z" fill="none" stroke="var(--accent-3)" stroke-width="2" opacity=".4" stroke-linejoin="round"/>
<path d="M0 0 Q-7.3 -21.5 -30 -22 M0 0 Q22.9 -7.1 24 -31 M0 0 Q10.2 20.6 33 18 M0 0 Q-19.4 9.6 -17 31" fill="none" stroke="var(--accent-2)" stroke-width="4.5" stroke-linecap="round"/>
<circle r="11" fill="var(--accent-3)"/>
<path fill="var(--accent-2)" d="M-38 -29 h16 a3 3 0 0 1 3 3 v8 a3 3 0 0 1 -3 3 h-9 l-6 5 v-5 h-1 a3 3 0 0 1 -3 -3 v-8 a3 3 0 0 1 3 -3 z"/>
<circle cx="-34" cy="-22" r="1.4" fill="var(--bg)"/><circle cx="-30" cy="-22" r="1.4" fill="var(--bg)"/><circle cx="-26" cy="-22" r="1.4" fill="var(--bg)"/>
<path d="M19 -33 v-3 a5 5 0 0 1 10 0 v3" fill="none" stroke="var(--accent-2)" stroke-width="2.6" stroke-linecap="round"/>
<path fill="var(--accent-2)" d="M14 -33 h20 l-1.5 15 a2 2 0 0 1 -2 1.8 h-13 a2 2 0 0 1 -2 -1.8 z"/>
<circle cx="33" cy="18" r="8" fill="var(--accent-2)"/><circle cx="33" cy="18" r="4" fill="none" stroke="var(--bg)" stroke-width="1.8"/>
<rect x="-25" y="23" width="16" height="16" rx="2.5" fill="var(--accent-2)"/><path d="M-17 23 v7 M-25 28.5 h16" stroke="var(--bg)" stroke-width="1.8" fill="none"/>
</svg>`;
