// Retention > E-mail campaigns: the campaigns the brand sent free from Shopify Messaging. The brand pastes the link of one and its results are read here (function "shopify-campaigns").
import { campaignDetails } from './campaign-people.js';

export async function shopifyCampaigns(el, { sb, C, isAdmin }, page) {
  let rows = [], note = '', busy = false;
  const load = async () => { const r = await sb.rpc('shopify_campaigns_page'); if (r.error) throw new Error(r.error.message); rows = r.data; };
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '-');
  const camp = (c) => `<div class="wa-msg"><div class="wa-line"><div><div data-raw dir="auto">${C.esc(c.name)}</div><div class="sub">${C.esc(C.date(c.started_at))}</div></div><div>${c.synced_at ? '' : C.status('Waiting', 'wait')}</div>
    <div class="wa-act" style="margin:0"><button class="btn" data-sopen="${c.id}">Details</button>${isAdmin ? `<button class="btn" data-sdel="${c.id}">Delete</button>` : ''}</div></div>
    ${c.sync_error ? `<div class="tone-bad" style="font-size:13px">${C.esc(c.sync_error)}</div>` : ''}
    ${c.synced_at && !c.sync_error && !c.total ? '<div class="sub">Shopify has no results for this link yet. Check the link, or wait some hours.</div>' : ''}
    <div class="em-num">${[['Sent', C.num(c.sent)], ['Delivered', pct(c.delivered, c.sent)], ['Opened', pct(c.opened, c.delivered || c.sent)], ['Clicked', pct(c.clicked, c.delivered || c.sent)], ['Orders', C.num(c.orders)], ['Sales', C.money(c.sales)]].map(([k, v]) => `<div><div class="sub">${k}</div><b data-raw>${v}</b></div>`).join('')}</div></div>`;
  const draw = () => {
    el.innerHTML = C.panel('Shopify campaigns (free)', `<p>Shopify gives you 10,000 free e-mails every month. Write and send the campaign in Shopify, then paste its link here to see who opened, clicked and bought.</p>
      ${note ? `<p class="tone-bad" role="status">${C.esc(note)}</p>` : ''}${rows.map(camp).join('')}
      ${isAdmin ? `<form class="em-form" data-sform><label>Campaign name<input class="input" name="name" maxlength="80" required dir="auto"></label><label>Campaign link from Shopify<input class="input" name="link" required dir="ltr"></label><label>Day it was sent<input class="input" type="date" name="day" required></label></form>
      <div class="wa-act"><button class="btn primary" data-sadd>Add the campaign</button>${rows.length ? '<button class="btn" data-sread>Read the results now</button>' : ''}</div>` : ''}`);
  };
  const run = async (b, fn) => {
    if (busy) return; busy = true; b.disabled = true; note = '';
    try { await fn(); await load(); } catch (e) { note = e.message; }
    busy = false; if (el.isConnected) draw();
  };
  const read = async () => { const r = await sb.functions.invoke('shopify-campaigns', { body: {} }); if (r.error) throw new Error(r.error.message); };
  const clicks = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const x = b.dataset;
    e.stopPropagation(); // the e-mail page around this box has its own click handler
    if (x.sopen) { el.onclick = null; await campaignDetails(el, { sb, C }, 'shopify', rows.find((c) => c.id === Number(x.sopen)), () => { el.onclick = clicks; draw(); }); return; }
    if (x.sdel) { if (confirm('Delete this campaign from here?')) await run(b, async () => { const r = await sb.rpc('shopify_campaign_delete', { p_id: Number(x.sdel) }); if (r.error) throw new Error(r.error.message); }); return; }
    if ('sread' in x) return run(b, read);
    if ('sadd' in x) {
      const f = el.querySelector('[data-sform]'); if (!f.reportValidity()) return;
      const a = { p_name: f.elements.name.value, p_link: f.elements.link.value, p_sent: new Date(`${f.elements.day.value}T00:00`).toISOString() };
      return run(b, async () => { const r = await sb.rpc('shopify_campaign_add', a); if (r.error || r.data?.error) throw new Error(r.error?.message || r.data.error); await read(); });
    }
  };
  el.onclick = clicks;
  try { await load(); draw(); } catch (e) { el.innerHTML = C.errorBox('Could not load this page', e.message); }
}
