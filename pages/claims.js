// Page "claims" (BOSTA): shipments that stopped moving, and claims for lost / damaged shipments (PDF ready, staff send it to Bosta).
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const ISSUE = {
  no_update_transit: ['No update, on the way', 'wait'], no_update_prep: ['Not picked up yet', 'wait'], needs_action: ['Needs our decision', 'bad'],
  cancelled_active: ['Cancelled here, still moving at Bosta', 'bad'], terminated_open: ['Terminated at Bosta, order still open', 'bad'],
};
const STATE = { 10: 'Pickup requested', 11: 'Waiting for route', 20: 'Route assigned', 21: 'Picked up', 24: 'At warehouse', 25: 'Fulfilled', 30: 'In transit', 41: 'Out for delivery', 47: 'Exception',
  48: 'Terminated', 49: 'Canceled', 102: 'Investigation', 103: 'Awaiting your action', 105: 'On hold' };
const KIND = { lost: ['Lost', 'bad'], damaged: ['Damaged', 'bad'], missing_items: ['Missing items', 'wait'] };
const ST = { ready: ['Ready to send', 'wait'], submitted: ['Sent to Bosta', 'info'], accepted: ['Accepted', 'ok'], rejected: ['Rejected', 'bad'] };
const days = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 864e5));
export default {
  async render(el, ctx) {
    const { sb, C, page } = ctx;
    const head = (x = '') => C.pageHead(page.title, 'Shipments that stopped moving at Bosta, and claims for lost or damaged ones.' + (ctx.isDemo ? ' Bosta is a demo server for now.' : ''), '<button class="btn" id="rf">Refresh</button>', page.group) + '<div id="msg"></div>' + x;
    const say = (t, d) => { const m = el.querySelector('#msg'); if (m) m.innerHTML = C.errorBox(t, d); };
    const wire = () => {
      el.querySelector('#rf').onclick = () => this.render(el, ctx);
      el.querySelectorAll('[data-handled]').forEach((b) => { b.onclick = async () => {
        b.disabled = true; const { error } = await sb.rpc('s07_stuck_handled', { p_id: Number(b.dataset.handled) });
        if (error) { b.disabled = false; say('Could not save', error.message); } else this.render(el, ctx);
      }; });
      el.querySelectorAll('[data-pdf]').forEach((b) => { b.onclick = async () => {
        const w = window.open('', '_blank');   // opened inside the click so the browser does not block it
        const { data, error } = await sb.storage.from('s17-claims').createSignedUrl(b.dataset.pdf, 300);
        if (error) { if (w) w.close(); say('Could not open the PDF', error.message); return; }
        if (w) { w.opener = null; w.location = data.signedUrl; } else window.location = data.signedUrl;
      }; });
      el.querySelectorAll('[data-save]').forEach((b) => { b.onclick = async () => {
        const id = b.dataset.save, st = el.querySelector(`#st-${id}`).value, raw = el.querySelector(`#am-${id}`).value;
        if (st === 'accepted' && (raw === '' || Number(raw) < 0)) { say('Write the amount Bosta accepted'); return; }
        b.disabled = true;
        const { error } = await sb.rpc('s17_claim_update', { p_id: Number(id), p_status: st, p_amount: st === 'accepted' ? Number(raw) : null, p_note: null });
        if (error) { b.disabled = false; say('Could not save the claim', error.message); } else this.render(el, ctx);
      }; });
    };
    el.innerHTML = head(C.loading()); wire();
    const [stuck, claims] = await Promise.all([
      sb.from('v_bosta_stuck').select('*').order('detected_at', { ascending: false }).limit(300),
      sb.from('v_bosta_claims').select('*').order('created_at', { ascending: false }).limit(300),
    ]);
    const bad = [stuck, claims].find((r) => r.error);
    if (bad) { el.innerHTML = head(C.errorBox('Could not load this page', bad.error.message)); wire(); return; }
    const S = stuck.data, K = claims.data, open = S.filter((s) => !s.handled_at), sum = (a, k) => a.reduce((n, x) => n + Number(x[k] || 0), 0);
    const ready = K.filter((c) => c.status === 'ready'), sent = K.filter((c) => c.status === 'submitted'), won = K.filter((c) => c.status === 'accepted');
    el.innerHTML = head(
      C.kpis([
        { label: 'Stuck shipments', value: C.num(open.length), hero: true, note: `${S.length - open.length} followed up, still stuck`, tone: open.length ? 'wait' : 'ok' },
        { label: 'Claims to send', value: C.num(ready.length), note: C.money(sum(ready, 'claim_amount')), tone: ready.length ? 'wait' : 'ok' },
        { label: 'Waiting for Bosta', value: C.num(sent.length), note: C.money(sum(sent, 'claim_amount')) },
        { label: 'Accepted by Bosta', value: C.money(sum(won, 'approved_amount')), note: `${won.length} claims`, tone: 'ok' },
      ])
      + C.panel('Stuck shipments', C.table({
        empty: 'Nothing is stuck', rows: S,
        columns: [
          { label: 'Order', html: (s) => `<b>${C.esc(s.order_name)}</b>` },
          { label: 'Tracking', hideMobile: true, key: 'tracking' },
          { label: 'Problem', html: (s) => C.status(...(ISSUE[s.issue] || [s.issue, 'info'])) },
          { label: 'Bosta status', hideMobile: true, html: (s) => C.esc(STATE[s.state] || s.state) },
          { label: 'Days', num: true, html: (s) => C.num(days(s.state_at)) },
          { label: 'Customer', hideMobile: true, html: (s) => `<span dir="auto">${C.esc(s.name || '')}</span>` },
          { label: 'Phone', hideMobile: true, html: (s) => (s.phone ? `<a href="tel:${C.esc(s.phone)}">${C.esc(s.phone)}</a>` : '') },
          { label: '', html: (s) => (s.handled_at ? C.status('Followed up ' + C.date(s.handled_at, false), 'ok') : `<button class="btn" data-handled="${Number(s.id)}">Followed up</button>`) },
        ],
      }), 'A row leaves by itself when Bosta moves the shipment.')
      + C.panel('Claims', C.table({
        empty: 'No claims. Lost and damaged shipments open one automatically.', rows: K,
        columns: [
          { label: 'Order', html: (c) => `<b>${C.esc(c.order_name)}</b>` },
          { label: 'Tracking', hideMobile: true, key: 'tracking' },
          { label: 'Reason', html: (c) => C.status(...(KIND[c.kind] || [c.kind, 'info'])) },
          { label: 'Date', hideMobile: true, html: (c) => C.esc(C.date(c.event_at || c.created_at, false)) },
          { label: 'Claim', num: true, html: (c) => C.money(c.claim_amount) },
          { label: 'Status', html: (c) => C.status(...ST[c.status]) + (c.status === 'accepted' ? ` <small>${C.money(c.approved_amount)}</small>` : '') },
          { label: 'File', html: (c) => (c.pdf_path ? `<button class="btn" data-pdf="${C.esc(c.pdf_path)}">Open PDF</button>` : `<small>${c.pdf_error ? 'PDF failed, trying again' : 'Being prepared'}</small>`) },
          { label: 'Update', html: (c) => `<span style="display:flex;gap:6px;align-items:center"><select class="input" id="st-${Number(c.id)}" aria-label="Claim status" style="width:auto">${Object.keys(ST).map((k) => `<option value="${k}"${k === c.status ? ' selected' : ''}>${ST[k][0]}</option>`).join('')}</select><input class="input" id="am-${Number(c.id)}" type="number" min="0" step="0.01" aria-label="Accepted amount" value="${Number(c.approved_amount ?? c.claim_amount)}" style="width:110px"><button class="btn" data-save="${Number(c.id)}">Save</button></span>` },
        ],
      }), 'Bosta has no API for claims: open the PDF, send it to Bosta, then set the status here. The amount is used when a claim is accepted.'),
    );
    wire();
  },
};
