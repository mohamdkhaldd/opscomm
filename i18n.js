// Site language: the pages are written in English. In Arabic every visible text is replaced from ar.js as it is drawn
// (text, placeholders, tooltips, dialogs), and the page turns right-to-left. Data typed by people is left alone:
// put data-raw on an element to keep its text as it is. New English text in a page needs a line in ar.js.
const KEY = 'opscomm-lang';
export const getLang = () => { try { return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en'; } catch { return 'en'; } };
export const isAr = getLang() === 'ar';
export const setLang = (l) => { try { localStorage.setItem(KEY, l); } catch { /* private mode */ } location.reload(); };

const HOLE = '{}', ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
let exact = new Map(), patterns = [];
const missing = new Set();
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function load(dict) {
  for (const [en, ar] of Object.entries(dict)) {
    if (!en.includes(HOLE)) { exact.set(en, ar); continue; }
    const parts = en.split(HOLE), words = parts.join('').replace(/[^A-Za-z]/g, '').length;
    if (words < 2) continue;
    patterns.push({ re: new RegExp('^' + parts.map(escRe).join('([\\s\\S]*?)') + '$'), ar, words, first: parts[0] });
  }
  patterns.sort((a, b) => b.words - a.words);   // the most specific sentence wins
}

export function t(text, depth = 0) {
  if (!isAr || !/[A-Za-z]{2}/.test(text)) return text;
  const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0], s = text.trim().replace(/\s+/g, ' ');
  if (exact.has(s)) return lead + exact.get(s) + tail;
  if (depth < 4) {
    for (const p of patterns) {
      if (!s.startsWith(p.first)) continue;
      const m = s.match(p.re); if (!m) continue;
      let i = 1; return lead + p.ar.replace(/\{\}/g, () => { const v = m[i++] ?? ''; return v === 's' ? '' : t(v, depth + 1); }) + tail;
    }
    // "Saved · 3 orders", "Not saved: reason", "Orders (12)": translate the pieces
    for (const sep of [' · ', ': ', ', ', '. ']) {
      const at = s.indexOf(sep); if (at < 1) continue;
      const a = s.slice(0, at), b = s.slice(at + sep.length), ta = exact.get(a) ?? exact.get(a + sep.trim()) ?? t(a, depth + 1);
      if (ta !== a) return lead + (exact.has(a + sep.trim()) && !exact.has(a) ? ta + ' ' : ta + sep.replace(',', '،')) + t(b, depth + 1) + tail;
    }
  }
  missing.add(s);
  return text;
}

const skip = (el) => !el || el.closest('[data-raw],script,style,code,pre');
function node(n) {
  if (n.nodeType === 3) {
    const p = n.parentElement; if (skip(p) || p.tagName === 'TEXTAREA' || !/[A-Za-z]{2}/.test(n.data)) return;
    const out = t(n.data); if (out === n.data) return;
    if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.textContent);   // the form keeps sending the English value
    n.data = out; return;
  }
  if (n.nodeType !== 1 || skip(n)) return;
  for (const a of ATTRS) { const v = n.getAttribute(a); if (v) { const o = t(v); if (o !== v) n.setAttribute(a, o); } }
  for (const c of [...n.childNodes]) node(c);
}

/** call once before the first page is drawn */
export async function initLang() {
  document.documentElement.lang = getLang();
  if (!isAr) return;
  document.documentElement.dir = 'rtl';
  load((await import('./ar.js')).default);
  const obs = { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTRS };
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(node);
      else node(m.target);
    }
    mo.takeRecords();   // our own changes
  });
  node(document.body); mo.observe(document.body, obs);
  const title = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
  Object.defineProperty(document, 'title', { get() { return title.get.call(document); }, set(v) { title.set.call(document, t(v)); } });
  const ask = window.confirm.bind(window), say = window.alert.bind(window);
  window.confirm = (x) => ask(t(String(x))); window.alert = (x) => say(t(String(x)));
  window.__missingArabic = missing;   // for tests: texts that have no Arabic yet
}
