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

/** number strip: kpis([{label, value, note, tone:'ok'|'bad'|'wait'|'info'}]) */
export const kpis = (items) =>
  `<section class="kpis">${items.map((k) => `<div class="kpi"><div class="l">${esc(k.label)}</div><div class="v">${esc(k.value)}</div><div class="d ${k.tone ? 'tone-' + k.tone : ''}" dir="auto">${esc(k.note ?? '')}</div></div>`).join('')}</section>`;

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
