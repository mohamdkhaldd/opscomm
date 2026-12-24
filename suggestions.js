// Suggestions (S13, S15, S16, S19 write rows with the database function s20_suggest). Shared by the dashboard and the detail pages:
//   import { suggestionsPanel, wireSuggestions } from '../suggestions.js';
//   el.innerHTML = ... + suggestionsPanel(C, rows);  wireSuggestions(el, sb, () => reload());
// The buttons only record the decision. Nothing is executed.
const TONE = { open: ['New', 'info'], seen: ['Seen', 'wait'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'] };
export const suggestionsPanel = (C, rows, title = 'Suggestions', empty = 'No open suggestions') => C.panel(title, C.table({ rows, empty, columns: [
  { label: 'Suggestion', html: (r) => `<b dir="auto">${C.esc(r.title)}</b>${r.body ? `<div class="sub"><span dir="auto">${C.esc(r.body)}</span></div>` : ''}<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${
    [['seen', 'Seen'], ['approved', 'Approve'], ['rejected', 'Reject']].filter(([s]) => s !== r.status).map(([s, l]) => `<button class="btn" data-sug="${Number(r.id)}" data-to="${s}">${l}</button>`).join('')}</div>` },
  { label: 'Worth', num: true, hideMobile: true, html: (r) => (r.impact_egp ? C.money(r.impact_egp) : '') },
  { label: 'From', hideMobile: true, html: (r) => C.esc(r.source_system) },
  { label: 'Status', html: (r) => C.status(...(TONE[r.status] || [r.status, 'info'])) },
] }), 'Your answer is recorded only. Nothing runs by itself.');
export const wireSuggestions = (el, sb, reload) => el.querySelectorAll('[data-sug]').forEach((b) => b.addEventListener('click', async () => {
  b.disabled = true;
  const { error } = await sb.rpc('s20_suggestion_decide', { p_id: Number(b.dataset.sug), p_status: b.dataset.to });
  if (error) { b.disabled = false; b.textContent = 'Failed, try again'; return; }
  reload();
}));
