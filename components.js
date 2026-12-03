// OpsComm shared components. Every page uses these (and theme.css). They return HTML strings.
// Pass user data through esc() (the helpers here already do).

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('en-US');
export const num = (n) => (n === null || n === undefined || n === '' ? '—' : nf.format(Number(n)));
export const money = (n) => (n === null || n === undefined ? '—' : `${nf.format(Math.round(Number(n)))} ج.م`);
export const date = (d, withTime = true) => {
  if (!d) return '—';
  const o = { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', year: 'numeric' };
  if (withTime) Object.assign(o, { hour: 'numeric', minute: '2-digit' });
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', o).format(new Date(d));
};

/** page header: pageHead('الأوردرات', 'آخر ٣٠ يوم', '<button class="btn">..</button>') */
export const pageHead = (title, sub = '', actions = '') =>
  `<div class="page-head"><div><h1>${esc(title)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div><div>${actions}</div></div>`;

/**
 * number cards: kpis([{label, value, unit, badge, tone:'ok'|'bad'|'wait'|'info', note, spark:[..numbers], hero}])
 * badge = small colored pill (e.g. '+12%'); note = grey text after it; spark = tiny line chart; hero = glowing number
 */
export const kpis = (items) =>
  `<section class="kpis">${items.map((k) => `<div class="kpi${k.hero ? ' hero' : ''}"><div class="l">${esc(k.label)}</div>
    <div class="v"><bdi>${esc(k.value)}</bdi>${k.unit ? ` <small>${esc(k.unit)}</small>` : ''}</div>
    <div class="d">${k.badge ? `<span class="badge ${k.tone || 'info'}" dir="ltr">${esc(k.badge)}</span>` : ''}<span class="${!k.badge && k.tone ? 'tone-' + k.tone : ''}">${esc(k.note ?? '')}</span></div>
    ${k.spark ? `<div class="spark">${sparkline(k.spark)}</div>` : ''}</div>`).join('')}</section>`;

/** tiny line chart for cards: sparkline([3,5,4,8]) */
export const sparkline = (vals, color = 'var(--accent-2)') => {
  if (!vals || vals.length < 2) return '';
  const w = 200, h = 34, mn = Math.min(...vals), mx = Math.max(...vals), sp = mx - mn || 1;
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - 3 - ((v - mn) / sp) * (h - 8)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  const id = 'g' + Math.random().toString(36).slice(2, 8);
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" direction="ltr"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${d}L${w},${h}L0,${h}Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
    <circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="2.6" fill="${color}"/></svg>`;
};

/** smooth area chart: areaChart([..values], [..labels]) */
export const areaChart = (values, labels = []) => {
  if (!values.length) return `<div class="empty">مفيش داتا لسه</div>`;
  const w = 600, h = 220, p = 24, mx = Math.max(...values, 1) * 1.15;
  const pts = values.map((v, i) => [p + (i / Math.max(values.length - 1, 1)) * (w - p * 2), h - p - (v / mx) * (h - p * 2)]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2; d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`; }
  const id = 'a' + Math.random().toString(36).slice(2, 8), last = pts.at(-1);
  const step = Math.ceil(values.length / 8);
  const lbl = labels.map((t, i) => (i % step === step - 1 || i === labels.length - 1) ? `<text x="${pts[i][0].toFixed(1)}" y="${h - 4}" font-size="10" fill="var(--faint)" text-anchor="middle">${esc(t)}</text>` : '').join('');
  const grid = [0.25, 0.5, 0.75].map((f) => `<line x1="${p}" x2="${w - p}" y1="${p + f * (h - p * 2)}" y2="${p + f * (h - p * 2)}" stroke="var(--line)" stroke-dasharray="3 4"/>`).join('');
  return `<div class="chart"><svg viewBox="0 0 ${w} ${h}" direction="ltr" role="img"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent-2)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent-2)" stop-opacity="0"/></linearGradient></defs>
    ${grid}<path d="${d} L${last[0]},${h - p} L${pts[0][0]},${h - p}Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="var(--accent-2)" stroke-width="2.2" style="filter:drop-shadow(0 0 6px var(--accent-2))"/>
    <circle cx="${last[0]}" cy="${last[1]}" r="4" fill="var(--accent-2)" style="filter:drop-shadow(0 0 6px var(--accent-2))"/>${lbl}</svg></div>`;
};

/** live list: feed([{text, tone, when}]) — text is escaped; use **x** for bold */
export const feed = (items) => items.length ? `<div class="feed">${items.map((i) => `<div class="it"><span class="st tone-${i.tone || 'info'}"></span><span>${esc(i.text).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')}</span><span class="when">${esc(i.when || '')}</span></div>`).join('')}</div>` : `<div class="empty">مفيش حاجة لسه</div>`;

/** filter pills: chips(['النهارده','امبارح'], 0) */
export const chips = (labels, on = 0) => `<div class="chips">${labels.map((l, i) => `<button type="button" class="chip${i === on ? ' on' : ''}" data-chip="${i}">${esc(l)}</button>`).join('')}</div>`;

/** titled section: panel('آخر الأوردرات', table(...)) */
export const panel = (title, inner, extraClass = '') => `<section class="panel ${extraClass}">${title ? `<h2>${esc(title)}</h2>` : ''}${inner}</section>`;

/** status label with a dot: status('اتسلّم', 'ok') */
export const status = (text, tone = 'info') => `<span class="st tone-${tone}">${esc(text)}</span>`;

/**
 * table({columns:[{key, label, num, hideMobile, html:(row)=>string}], rows, empty})
 * use html() only for trusted markup built with these helpers.
 */
export const table = ({ columns, rows, empty = 'مفيش داتا لسه' }) => {
  if (!rows || !rows.length) return `<div class="empty">${esc(empty)}</div>`;
  const cls = (c) => [c.num ? 'n' : '', c.hideMobile ? 'hide-m' : ''].join(' ');
  return `<div class="tbl"><table><thead><tr>${columns.map((c) => `<th class="${cls(c)}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${columns.map((c) => `<td class="${cls(c)}">${c.html ? c.html(r) : esc(r[c.key])}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`;
};

/** bar chart: barChart([28,31,...], ['20','21',...]); last bar highlighted */
export const barChart = (values, labels = [], { highlightLast = true } = {}) => {
  if (!values.length) return `<div class="empty">مفيش داتا لسه</div>`;
  const w = 560, h = 200, p = 24, mx = Math.max(...values, 1) * 1.15, bw = (w - p * 2) / values.length;
  const bars = values.map((v, i) => {
    const bh = (v / mx) * (h - p * 2);
    const on = highlightLast && i === values.length - 1;
    return `<rect x="${(p + i * bw + 3).toFixed(1)}" y="${(h - p - bh).toFixed(1)}" width="${Math.max(bw - 6, 1).toFixed(1)}" height="${bh.toFixed(1)}" fill="var(--${on ? 'accent' : 'soft'})"><title>${esc(labels[i] ?? '')}: ${num(v)}</title></rect>`;
  }).join('');
  const step = Math.ceil(values.length / 8);
  const lbl = labels.map((t, i) => (i % step === step - 1 || i === labels.length - 1) ? `<text x="${(p + i * bw + bw / 2).toFixed(1)}" y="${h - 6}" font-size="10" fill="var(--muted)" text-anchor="middle">${esc(t)}</text>` : '').join('');
  const grid = [p, h / 2, h - p].map((y) => `<line x1="${p}" x2="${w - p}" y1="${y}" y2="${y}" stroke="var(--line)"/>`).join('');
  return `<div class="chart"><svg viewBox="0 0 ${w} ${h}" direction="ltr" role="img">${grid}${bars}${lbl}</svg></div>`;
};

/** share bars: splitBars([{label:'واتساب', value:18}]) */
export const splitBars = (items) => {
  const mx = Math.max(...items.map((i) => i.value), 1);
  return `<div class="split">${items.map((i) => `<div class="row"><span>${esc(i.label)}</span><b>${num(i.value)}</b></div><div class="bar"><i style="width:${(i.value / mx) * 100}%"></i></div>`).join('')}</div>`;
};

/** page not built yet */
export const notBuilt = (stageNo, systems) =>
  `<div class="notice"><h3>لسه، هيتبني في المرحلة ${esc(stageNo)}</h3><p>الصفحة دي هيملاها ${esc(systems)} لما يتبني.</p></div>`;
/** system is building now */
export const building = (systems) =>
  `<div class="notice"><h3>بيتبني دلوقتي</h3><p>${esc(systems)} شغال عليها، والصفحة هتتملا لما يخلص.</p></div>`;
/** error box (never let a page crash the site) */
export const errorBox = (msg, detail = '') =>
  `<div class="notice err"><h3>${esc(msg)}</h3>${detail ? `<p dir="auto">${esc(detail)}</p>` : ''}</div>`;
export const loading = (text = 'بيحمّل...') => `<div class="loading">${esc(text)}</div>`;

/** small markdown renderer for reports (headings, lists, code, bold, links) */
export const md = (text) => {
  const lines = esc(text).split('\n'); let out = '', inCode = false, inList = false;
  const inline = (s) => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  for (const l of lines) {
    if (l.startsWith('```')) { if (inList) { out += '</ul>'; inList = false; } out += inCode ? '</pre>' : '<pre>'; inCode = !inCode; continue; }
    if (inCode) { out += l + '\n'; continue; }
    const li = l.match(/^\s*[-*] (.*)/);
    if (li) { if (!inList) { out += '<ul>'; inList = true; } out += `<li>${inline(li[1])}</li>`; continue; }
    if (inList) { out += '</ul>'; inList = false; }
    const hd = l.match(/^(#{1,4}) (.*)/);
    if (hd) out += `<h${hd[1].length + 1}>${inline(hd[2])}</h${hd[1].length + 1}>`;
    else if (l.trim()) out += `<p dir="auto">${inline(l)}</p>`;
  }
  return out + (inList ? '</ul>' : '') + (inCode ? '</pre>' : '');
};

/** modal(title, html): opens a dialog, closes on click outside / Esc */
export const modal = (title, html) => {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="box" role="dialog"><div class="page-head"><h1>${esc(title)}</h1><button class="btn" data-close>إقفل</button></div>${html}</div>`;
  const close = () => { m.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => e.key === 'Escape' && close();
  m.addEventListener('click', (e) => { if (e.target === m || e.target.hasAttribute('data-close')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(m);
};

export const MODULE_STATUS = {
  not_built: ['لسه', 'info'], building: ['بيتبني', 'wait'], live: ['شغال', 'ok'], off: ['متوقف', 'bad'],
};
