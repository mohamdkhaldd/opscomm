// Page "shipments" (S07): shipments by status, failed deliveries (one WhatsApp message per attempt), customer answers, call list.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const ATT = {
  pending: ['Waiting to send', 'wait'], sending: ['Sending', 'wait'], sent: ['Sent, no answer yet', 'info'], replied: ['Customer answered', 'ok'],
  failed: ['Not delivered on WhatsApp', 'bad'], skipped: ['Not sent', 'info'], superseded: ['Newer attempt sent', 'info'],
};
const SKIP = { not_test_customer: 'test mode: not a test customer', seed_phone: 'demo phone', shipment_moved_on: 'shipment moved on', stale: 'older than 24 h' };
const WHY = { no_reply_2h: 'No answer in 2 hours', no_whatsapp: 'No WhatsApp on this number', send_failed: 'Message failed' };
const SHIP = ['جديد', 'قيد التنفيذ', 'متجه للعميل', 'محاولة فاشلة', 'في انتظار قرارك', 'ناجح', 'راجع ليك', 'ملغية'];
const SHIP_EN = { 'جديد': 'New', 'قيد التنفيذ': 'In progress', 'متجه للعميل': 'Out for delivery', 'محاولة فاشلة': 'Failed attempt',
  'في انتظار قرارك': 'Waiting for our decision', 'ناجح': 'Delivered', 'راجع ليك': 'Returned', 'ملغية': 'Terminated' };
export default {
  async render(el, ctx) {
    const { sb, C, page, user } = ctx;
    const head = (x = '') => C.pageHead(page.title, 'Bosta shipments, failed deliveries and what the customer chose (S07). Updated from the Bosta API' + (ctx.isDemo ? ' (demo server for now).' : '.'),
      '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    const wire = () => {
      const b = el.querySelector('#rf'); if (b) b.onclick = () => this.render(el, ctx);
      el.querySelectorAll('[data-called]').forEach((btn) => { btn.onclick = async () => {
        btn.disabled = true;
        const { error } = await sb.from('s07_call_list').update({ called_at: new Date().toISOString(), called_by: user?.email || 'staff' }).eq('id', Number(btn.dataset.called));
        if (error) { btn.disabled = false; alert(error.message); return; }
        this.render(el, ctx);
      }; });
    };
    el.innerHTML = head(C.loading()); wire();
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [att, calls, ships, stuck, claims, edits] = await Promise.all([
      sb.from('s07_board').select('*').eq('dry', false).gte('detected_at', since).order('detected_at', { ascending: false }).limit(300),
      sb.from('s07_call_list').select('*').order('added_at', { ascending: false }).limit(200),
      sb.from('shipments').select('bosta_status,updated_at').gte('updated_at', since).limit(5000),
      sb.from('v_bosta_stuck').select('id').is('handled_at', null).limit(1000),
      sb.from('v_bosta_claims').select('id,status,claim_amount').eq('status', 'ready').limit(1000),
      sb.from('s06_bosta_edits').select('id,done,auto_done,blocked').gte('created_at', since).limit(2000),
    ]);
    const bad = [att, calls, ships, stuck, claims, edits].find((r) => r.error);
    if (bad) { el.innerHTML = head(C.errorBox('Could not load shipments', bad.error.message)); wire(); return; }
    const A = att.data.filter((a) => a.status !== 'skipped' && a.status !== 'superseded');
    const sent = A.filter((a) => ['sent', 'replied'].includes(a.status));
    const answered = A.filter((a) => a.status === 'replied');
    const openCalls = calls.data.filter((c) => !c.called_at);
    const byStatus = SHIP.map((s) => ({ s, n: ships.data.filter((x) => x.bosta_status === s).length }));
    const choices = ['هستلم بكرة', 'غيّر العنوان', 'غيّر الميعاد', 'مش عايز الأوردر', 'كلام تاني'];
    const choiceEn = { 'هستلم بكرة': 'Will receive tomorrow', 'غيّر العنوان': 'Change address', 'غيّر الميعاد': 'Change time', 'مش عايز الأوردر': 'Does not want the order', 'كلام تاني': 'Something else' };
    el.innerHTML = head(
      C.kpis([
        { label: 'Failed attempts (30 days)', value: C.num(A.length), hero: true, note: `${C.num(sent.length)} got the WhatsApp message` },
        { label: 'Customer answered', value: sent.length ? Math.round((answered.length / sent.length) * 100) + '%' : '—', note: `${answered.length} of ${sent.length}`, tone: 'ok' },
        { label: 'Call list (not called yet)', value: C.num(openCalls.length), tone: openCalls.length ? 'wait' : 'ok', note: 'no answer in 2 h, or no WhatsApp' },
        { label: 'Out for delivery now', value: C.num(byStatus.find((x) => x.s === 'متجه للعميل').n), note: 'shipments updated in 30 days' },
      ])
      + C.kpis([
        { label: 'Stuck shipments', value: C.num(stuck.data.length), tone: stuck.data.length ? 'wait' : 'ok', note: 'no movement, or needs our decision' },
        { label: 'Claims ready (PDF)', value: C.num(claims.data.length), tone: claims.data.length ? 'wait' : 'ok', note: C.money(claims.data.reduce((n, c) => n + Number(c.claim_amount), 0)) },
        { label: 'Edited at Bosta automatically', value: C.num(edits.data.filter((e) => e.auto_done).length), tone: 'ok', note: 'address, total or cancel, 30 days' },
        { label: 'Edits for staff', value: C.num(edits.data.filter((e) => !e.done).length), tone: edits.data.some((e) => !e.done) ? 'wait' : 'ok', note: 'Bosta refused or did not answer' },
      ])
      + '<p><a class="btn" href="#/claims">Open stuck shipments and claims</a></p>'
      + C.panel('Shipments by status (updated in the last 30 days)', C.splitBars(byStatus.filter((x) => x.n).map((x) => ({ label: SHIP_EN[x.s], value: x.n }))), 'From Bosta.')
      + C.panel('Call list: failed delivery', C.table({
        empty: 'Nobody to call',
        rows: calls.data,
        columns: [
          { label: 'Added', html: (c) => C.esc(C.date(c.added_at)) },
          { label: 'Customer', html: (c) => `<span dir="auto">${C.esc(c.name || '')}</span>` },
          { label: 'Phone', html: (c) => `<a href="tel:${C.esc(c.phone || '')}">${C.esc(c.phone || '')}</a>` },
          { label: 'Order', html: (c) => `<b>${C.esc(c.order_name || '')}</b>` },
          { label: 'Tracking', hideMobile: true, key: 'tracking' },
          { label: 'Attempt', num: true, hideMobile: true, key: 'attempt_no' },
          { label: 'Bosta reason', hideMobile: true, html: (c) => `<span dir="auto">${C.esc(c.fail_reason_ar || '')}</span>` },
          { label: 'Why on the list', html: (c) => C.status(WHY[c.why] || c.why, c.why === 'no_reply_2h' ? 'wait' : 'bad') },
          { label: 'Answered later', hideMobile: true, html: (c) => (c.late_reply_choice ? C.status(choiceEn[c.late_reply_choice] || c.late_reply_choice, 'ok') : '') },
          { label: '', html: (c) => (c.called_at ? C.status('Called ' + C.date(c.called_at), 'ok') : `<button class="btn" data-called="${Number(c.id)}">Called</button>`) },
        ],
      }), 'Call the customer, then fix the shipment in the Bosta dashboard by hand.')
      + C.panel('What customers chose', C.splitBars(choices.map((ch) => ({ label: choiceEn[ch], value: answered.filter((a) => a.choice_ar === ch).length })).filter((x) => x.value)), 'Answers become tasks in the inbox (label delivery_issue).')
      + C.panel('Failed deliveries', C.table({
        empty: 'No failed deliveries in the last 30 days',
        rows: att.data,
        columns: [
          { label: 'Detected', html: (a) => C.esc(C.date(a.detected_at)) },
          { label: 'Order', html: (a) => `<b>${C.esc(a.order_name || '')}</b>` },
          { label: 'Customer', hideMobile: true, html: (a) => `<span dir="auto">${C.esc(a.name || '')}</span>` },
          { label: 'Attempt', num: true, key: 'attempt_no' },
          { label: 'Reason', hideMobile: true, html: (a) => `<span dir="auto">${C.esc(a.reason_ar || '')}</span>` },
          { label: 'Message', html: (a) => C.status(...(ATT[a.status] || [a.status, 'info'])) + (a.skip_reason ? ` <small>${C.esc(SKIP[a.skip_reason] || a.skip_reason)}</small>` : '') },
          { label: 'Customer chose', html: (a) => (a.choice_ar && a.status === 'replied' ? C.status(choiceEn[a.choice_ar] || a.choice_ar, 'ok') + (a.reply_text ? ` <small dir="auto">«${C.esc(a.reply_text)}»</small>` : '') : '') },
          { label: 'Shipment now', hideMobile: true, html: (a) => C.esc(SHIP_EN[a.bosta_status] || a.bosta_status || '') },
        ],
      }), 'One WhatsApp template (delivery_failed) per attempt, never between 11 pm and 9 am.'),
    );
    wire();
  },
};
