import { waCampaigns } from './wa-campaigns.js';
import email from './email.js';
import { shopifyCampaigns } from './shopify-campaigns.js';
// Page "retention" (S12, S09 later): repurchase reminders, winback codes, broadcasts, referral codes.
// Rules (n8n + Supabase): max 1 marketing message a week (outreach_allowed) and 1 per customer every 30 days (S12 setting),
// 12:00-21:00 only, never to opted-out / refusers / open order or complaint, monthly budget, «وقف العروض» in every message.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const FLOW = { repurchase: 'Repurchase reminder', winback: 'Winback (discount code)', broadcast: 'Broadcast', referral: 'Referral code', referral_reward: 'Referral reward', vip: 'VIP offer' };
const WB = { 1: 'Winback 1: reminder', 2: 'Winback 2: code', 3: 'Winback 3: bigger code' };
const flowName = (r) => (r.flow === 'winback' && WB[r.step]) || FLOW[r.flow] || r.flow;
const SEG = { at_risk: 'At risk', lost: 'Lost', repeat: 'Repeat', new: 'New', all: 'Everyone' };
const SKIP = { opted_out: 'said stop', opted_out_s11: 'said stop (S11)', refuser: 'refuses deliveries', low_spend: 'spent 300 EGP or less',
  no_delivered_order: 'no delivered order', lost_too_long: 'no order for over a year', no_reply_stop: '2 messages, no reply',
  out_of_stock: 'waiting for stock', out_of_stock_long: 'out of stock too long', customer_not_found: 'customer missing',
  no_available_favorite: 'favourite product not available', step_off: 'this step is off' };
const CAMP = { scheduled: ['Scheduled', 'wait'], running: ['Sending', 'wait'], done: ['Done', 'ok'], paused_review: ['Stopped for review', 'bad'], cancelled: ['Cancelled', 'info'] };
const st = { tab: 0 };
// a brand has its own campaigns (WhatsApp and e-mail); the demo keeps the old broadcasts
const TABS = ['Overview', 'Broadcasts', 'Messages', 'Products', 'Carts'], BRAND = [['Overview', 0], ['WhatsApp campaigns', 'wa'], ['E-mail campaigns', 'email'], ['Messages', 2], ['Products', 3], ['Carts', 4]];

export default {
  async render(el, ctx) {
    const { sb, C, page, isAdmin } = ctx;
    const head = (x = '') => C.pageHead(page.title,
      'Marketing messages that bring customers back: a reminder before the product runs out, up to 3 winback messages (day 60, 75 and 90), a VIP offer, broadcasts, and referral codes. Each WhatsApp message costs about 3.99 EGP (about $0.073, rate 54.33).',
      '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    const wire = () => { const b = el.querySelector('#rf'); if (b) b.onclick = () => this.render(el, ctx); };
    el.innerHTML = head(C.loading()); wire();
    const [month, roi, sends, camps, days, sets, fship, cm, cl, cc, cs, co, ab] = await Promise.all([
      sb.from('v_s12_month').select('*').maybeSingle(),
      sb.from('v_s12_roi').select('*'),
      sb.from('v_s12_sends').select('*').limit(300),
      sb.from('s12_campaigns').select('*').order('id', { ascending: false }).limit(50),
      sb.from('s12_consumption_days').select('*').order('title', { ascending: true }),
      sb.from('platform_settings').select('key,value').or('key.like.s12_%,key.like.s09_%,key.eq.usd_egp,key.eq.marketing_weekly_cap'),
      sb.from('v_s12_free_shipping').select('*'),
      sb.from('v_s09_month').select('*').maybeSingle(),
      sb.from('v_s09_lift').select('*').maybeSingle(),
      sb.from('v_s09_carts').select('*').order('id', { ascending: false }).limit(200),
      sb.from('v_s09_skips').select('*'),
      sb.from('v_s09_orders').select('*').limit(200),
      sb.from('v_s09_ab').select('*'),
    ]);
    const bad = [month, roi, sends, camps, days, sets, fship, cm, cl, cc, cs, co, ab].find((r) => r.error);
    if (bad) { el.innerHTML = head(C.errorBox('Could not load retention', bad.error.message)); wire(); return; }
    const S = Object.fromEntries((sets.data || []).map((r) => [r.key, r.value]));
    const m = month.data || {};
    const R = roi.data || [];
    const paused = Object.entries(m.paused || S.s12_paused || {});
    const live = (sends.data || []).filter((r) => !r.dry);
    const cost = Number(S.s12_msg_cost || 3.99);
    const rate = Number(S.usd_egp || 54.33);
    const both = (n) => (n === null || n === undefined ? '—' : `${C.money(n)} <small>($${(Number(n) / rate).toFixed(2)})</small>`);

    const roiPanel = () => C.panel('Spend vs. return (per flow and per winback step)', C.table({
      empty: 'No messages yet',
      rows: R,
      columns: [
        { label: 'Flow', html: (r) => `<b>${C.esc(flowName(r))}</b>` + (paused.some(([k]) => k === r.flow) ? ' ' + C.status('Paused', 'bad') : '') },
        { label: 'Messages', num: true, key: 'messages' },
        { label: 'Replies', num: true, hideMobile: true, key: 'replies' },
        { label: 'Delivered orders', num: true, key: 'delivered_orders' },
        { label: 'Control group', num: true, hideMobile: true, html: (r) => `${C.num(r.control_delivered)} / ${C.num(r.control_customers)}` },
        { label: 'Extra orders', num: true, html: (r) => C.num(r.extra_delivered) },
        { label: 'Spend', num: true, html: (r) => C.money(r.spend) + `<div><small>${C.money(r.msg_cost)} messages + ${C.money(r.discounts_used)} discounts</small></div>` },
        { label: 'Return', num: true, html: (r) => C.money(r.gain) },
        { label: 'Net', num: true, html: (r) => `<b>${C.money(r.net)}</b>` },
        { label: 'Stop presses', num: true, hideMobile: true, key: 'opt_outs' },
      ],
    }), `Extra orders = delivered orders after the message minus what the control group (1 of 10 customers who get nothing) did. Each winback step and the VIP offer keep their own control group all the time, the other flows for the first month only. Without a control group yet, every delivered order counts as extra, so do not judge early. Return = extra orders × ${C.num(S.s12_order_profit)} EGP profit per order (Settings). Stop the flows that do not pay back.`);

    const shipPanel = () => C.panel('Orders from retention messages: free shipping', C.table({
      empty: 'No orders from retention messages yet',
      rows: fship.data,
      columns: [
        { label: 'Flow', html: (r) => C.esc(FLOW[r.flow] || r.flow) },
        { label: 'Orders', num: true, key: 'orders' },
        { label: 'Free shipping', num: true, key: 'free_ship_orders' },
        { label: 'Shipping we paid', num: true, html: (r) => C.money(r.free_ship_cost) },
        { label: 'Avg basket (before discount)', num: true, hideMobile: true, html: (r) => C.money(r.avg_basket_before_discount) },
      ],
    }), `Free shipping starts at 999 EGP after the discount. Shipping we paid uses ${C.num(S.s12_avg_shipping_cost)} EGP per order (Settings).`);

    const offersPanel = () => C.panel('Change or stop an offer', `<ul style="margin:0;padding-inline-start:18px;line-height:1.8">
      <li>Discount on the reminder: Settings → S12 → first message discount (%). 0 = reminder with no discount.</li>
      <li>Winback: message 1 (day ${C.num(S.s12_winback_days)}) is a reminder of the favourite product with no code, message 2 (day ${C.num(S.s12_winback_days_2)}) has ${C.num(S.s12_winback_percent)}% off, message 3 (day ${C.num(S.s12_winback_days_3)}) has ${C.num(S.s12_winback_percent_3)}% off. It stops as soon as the customer orders or presses stop. Settings → S12 → winback messages: 0 = off.</li>
      <li>VIP offer: ${C.num(S.s12_vip_percent)}% off for the top ${C.num(S.s12_vip_top_pct)}% of VIPs by spend, once every ${C.num(S.s12_vip_every_days)} days. Settings → S12 → VIP offer.</li>
      <li>Code length: code valid days. Chat orders get the same code: «apply the code to chat orders too».</li>
      <li>Pause one flow: Settings → S12 → flows paused for review, e.g. {"winback": "paused"}. Everything off: retention messages on.</li>
      <li>A one-time offer to a group of customers: the campaigns above.</li></ul>`);

    const campaignForm = () => {
      if (!isAdmin) return C.panel('New broadcast', '<div class="empty">Only admins can send broadcasts.</div>');
      const now = new Date(Date.now() + 10 * 60000); const pad = (n) => String(n).padStart(2, '0');
      const local = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
      return C.panel('New broadcast', `<div style="display:grid;gap:10px;max-width:620px">
        <label>Name <input class="input" id="bn" placeholder="Winter spices offer"></label>
        <label>Segment <select class="input" id="bs">${Object.entries(SEG).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label>Template <select class="input" id="bt"><option value="broadcast_generic">broadcast_generic</option></select></label>
        <label>Message (goes after «أهلا [name]،») <textarea class="input" id="bm" rows="3" dir="auto" maxlength="500" placeholder="عروض الشتا وصلت: خصم على كل التوابل لحد آخر الأسبوع."></textarea></label>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <label>Send at <input class="input" type="datetime-local" id="bd" value="${local}"></label>
          <label>Max messages <input class="input" type="number" id="bx" min="1" max="10000" value="20" style="max-width:140px"></label>
        </div>
        <div><small id="bc"></small></div>
        <div style="display:flex;gap:8px;align-items:center"><button class="btn primary" id="bgo">Schedule broadcast</button><span id="bmsg"></span></div>
      </div>`, 'Sent between 12:00 and 21:00 only. The system skips anyone who said stop, got a marketing message this month, has an open order or complaint, or has a repurchase reminder coming this week. Over 2% «وقف العروض» stops the broadcast for review.');
    };

    const campaignsPanel = () => C.panel('Broadcasts', C.table({
      empty: 'No broadcasts yet',
      rows: camps.data,
      columns: [
        { label: 'Name', html: (r) => `<b dir="auto">${C.esc(r.name)}</b><div><small dir="auto">${C.esc(r.message)}</small></div>` },
        { label: 'Segment', hideMobile: true, html: (r) => C.esc(SEG[r.segment] || r.segment) },
        { label: 'When', html: (r) => C.esc(C.date(r.scheduled_at)) },
        { label: 'Sent / max', num: true, html: (r) => `${C.num(r.sent)} / ${C.num(r.max_count)}<div><small>${C.money(r.sent * cost)}</small></div>` },
        { label: 'Status', html: (r) => C.status(...(CAMP[r.status] || [r.status, 'info'])) + (r.stop_reason ? `<div><small dir="auto">${C.esc(r.stop_reason)}</small></div>` : '') },
        { label: '', html: (r) => (isAdmin && r.status === 'scheduled' ? `<button class="btn" data-cancel="${r.id}">Cancel</button>` : '') },
      ],
    }));

    const sendsPanel = () => C.panel('Latest messages', C.table({
      empty: 'No messages yet',
      rows: live.slice(0, 100),
      columns: [
        { label: 'Date', html: (r) => C.esc(C.date(r.sent_at || r.created_at)) },
        { label: 'Flow', html: (r) => C.esc(flowName(r)) },
        { label: 'Customer', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.customer_name || '')}</span> <small>…${C.esc(r.phone_last4 || '')}</small>` },
        { label: 'Status', html: (r) => (r.status === 'sent' ? C.status('Sent', 'ok') : r.status === 'control' ? C.status('Control group (not sent)', 'info')
          : r.status === 'waiting' ? C.status('Waiting', 'wait') : r.status === 'failed' ? C.status('Failed', 'bad')
          : r.status === 'skipped' ? C.status('Skipped', 'info') + ` <small>${C.esc(SKIP[r.skip_reason] || r.skip_reason || '')}</small>` : C.status(r.status, 'wait')) },
        { label: 'Code', hideMobile: true, html: (r) => (r.code ? `<code>${C.esc(r.code)}</code>` : '') },
        { label: 'Result', html: (r) => [r.opted_out ? C.status('Pressed stop', 'bad') : '', r.reply === 'reorder' ? C.status('اطلب تاني', 'ok') : '',
          r.delivered_at ? C.status('Order delivered', 'ok') : r.ordered_at ? C.status('Ordered', 'wait') : ''].join(' ') },
      ],
    }), 'Skipped customers are not listed when the reason is temporary (hours, weekly cap, open order); they are tried again the next day.');

    const suggests = (r) => r.learned_days && r.learned_days !== r.days && r.learned_days !== r.learned_dismissed;
    const daysPanel = () => C.panel('Days until a product runs out', C.table({
      empty: 'No products',
      rows: [...(days.data || [])].sort((a, b) => Number(!!suggests(b)) - Number(!!suggests(a))),
      columns: [
        { label: 'Product', html: (r) => `<span dir="auto">${C.esc(r.title || r.product_id)}</span>` },
        { label: 'Set by hand', num: true, html: (r) => (isAdmin ? `<input class="input" type="number" min="1" max="365" value="${Number(r.manual_days ?? r.days)}" data-days="${r.product_id}" aria-label="Days set by hand" style="max-width:90px">` : C.num(r.manual_days ?? r.days)) },
        { label: 'Learned from orders', num: true, html: (r) => (r.learned_days ? `${C.num(r.learned_days)} <div><small>${C.num(r.learned_customers)} customers</small></div>` : `<small>${C.num(r.learned_customers)} of ${C.num(S.s12_learn_min_customers)} customers</small>`) },
        { label: 'Used now', num: true, html: (r) => `<b>${C.num(r.days)}</b> <small>${r.used_source === 'learned' ? 'learned' : 'by hand'}</small>` },
        { label: '', html: (r) => (isAdmin && suggests(r) ? `<button class="btn primary" data-use="${r.product_id}">Use ${C.num(r.learned_days)} days</button> <button class="btn" data-ignore="${r.product_id}">Ignore</button>` : '') },
      ],
    }), `The reminder goes ${C.num(S.s12_reminder_days_before)} days before the used number, counted from the delivery day. Learned = the middle gap between two purchases of the same product by the same customer. It is only a suggestion: nothing changes until you press Use. The number set by hand is used as soon as you change it.`);

    const CSKIP = { completed: 'bought already', bad_phone: 'bad phone number', duplicate: 'newer cart for same phone', opted_out: 'said stop', refuser: 'refuses deliveries',
      ordered_after: 'ordered after the cart', below_min: 'cart under the minimum (email only)', too_old: 'cart too old',
      below_min_2: 'under the minimum for message 2', replied: 'replied to the first message', weekly_marketing_cap: 'one marketing message a week', disabled: 'message 2 is off' };
    const cartsPanel = () => {
      const k = cm.data || {}; const l = cl.data || {};
      const ord = C.table({ empty: 'No orders from abandoned carts yet', rows: co.data || [], columns: [
        { label: 'Order', html: (r) => `<b>${C.esc(r.order_name || '')}</b>` },
        { label: 'Date', html: (r) => C.esc(C.date(r.ordered_at)) },
        { label: 'Customer', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.name || '')}</span> <small>…${C.esc(r.phone_last4 || '')}</small>` },
        { label: 'Total', num: true, html: (r) => C.money(r.total) },
        { label: 'Status', html: (r) => (r.delivered_at ? C.status('Delivered', 'ok') : C.status(r.status || 'new', 'wait')) },
      ] });
      const abRows = ab.data || [];
      const abPanel = C.panel('A/B test: which message works better', C.table({ empty: 'Off. Turn on in Settings → S09 (A/B test)', rows: abRows, columns: [
        { label: 'Message', html: (r) => (r.variant === 'B' ? '<b>B</b> names the product' : '<b>A</b> generic question') },
        { label: 'Sent', num: true, key: 'sent' }, { label: 'Replies', num: true, html: (r) => `${C.num(r.replies)} (${Number(r.reply_pct || 0).toFixed(1)}%)` },
        { label: 'Ordered', num: true, key: 'ordered' }, { label: 'Delivered', num: true, html: (r) => `${C.num(r.delivered)} (${Number(r.delivered_pct || 0).toFixed(1)}%)` },
        { label: 'Verdict', html: (r) => (r.sent < r.min_sends ? C.status('Too early', 'wait') : C.status('Enough sends', 'ok')) } ] }),
        'Carts are split 50/50 by phone number. Wait until each message has enough sends before you pick one: small numbers are luck, not a result. The control group still gets nothing.');
      const kp = C.kpis([
        { label: 'Orders from abandoned carts', value: C.num((co.data || []).length), hero: true, note: `${C.num(l.t_delivered || 0)} delivered` },
        { label: 'Cart messages', value: C.num(l.sent || 0), note: `${C.num(l.replies || 0)} replies, ${C.num(k.control || 0)} in control group` },
        { label: 'Recovery: messaged vs control', value: `${Number(l.recovery_pct_sent || 0).toFixed(1)}% vs ${Number(l.recovery_pct_control || 0).toFixed(1)}%`, note: `lift ${Number(l.lift_pct || 0).toFixed(1)}% (needs over ${Number(l.breakeven_pct || 0).toFixed(1)}%)` },
        { label: 'Net (delivered orders only)', value: C.money(l.net || 0), tone: l.passes_rule ? 'ok' : 'wait', note: l.passes_rule ? 'Pays back' : 'Not proven yet' },
        { label: 'Cart message cost', value: C.money((k.paid_sent || 0) * Number(S.s09_msg_cost || 3.99)), note: `each message 3.99 EGP ($${(Number(S.s09_msg_cost || 3.99) / rate).toFixed(3)}) at ${rate} EGP per $` },
        { label: 'Paid messages this month', value: `${C.num(k.paid_sent || 0)} / ${C.num(k.paid_cap || 0)}`, tone: k.enabled ? 'ok' : 'wait', note: l.auto_stopped ? 'Stopped: too many stop presses' : (k.enabled ? 'On' : 'Off (Settings → S09)') },
      ]);
      const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : '—');
      const second = C.panel('Second message, 24 hours after the first', C.table({ rows: [
        { k: 'Got message 2', n: l.r2_sent, r: l.r2_replies, o: l.r2_ordered, d: l.r2_delivered }, { k: 'Control group (nothing sent)', n: l.r2_control, r: null, o: l.r2_c_ordered, d: l.r2_c_delivered } ],
        columns: [ { label: '', key: 'k' }, { label: 'Carts', num: true, html: (r) => C.num(r.n || 0) }, { label: 'Replies', num: true, hideMobile: true, html: (r) => C.num(r.r) },
          { label: 'Ordered', num: true, html: (r) => C.num(r.o || 0) }, { label: 'Delivered', num: true, html: (r) => `${C.num(r.d || 0)} (${pct(r.d || 0, r.n)})` } ] })
        + `<p>Message cost ${both(l.r2_msg_cost || 0)} · Net ${both(l.r2_net)}</p>`,
        `${S.s09_2_enabled ? 'On' : 'Off (Settings → S09 → second cart message)'}. For carts of ${C.num(S.s09_2_min_value)} EGP or more when the customer did not come back or reply. While the weekly limit is ${C.num(S.marketing_weekly_cap)} marketing message, the first message uses it up and the second one waits, then is skipped. Do not add this net to the first message: the same order can count in both.`);
      const skips = C.table({ empty: 'Nothing skipped yet', rows: cs.data || [], columns: [
        { label: 'Reason', html: (r) => C.esc(CSKIP[r.reason] || r.reason) }, { label: 'Carts', num: true, key: 'carts' }, { label: 'Value', num: true, html: (r) => both(r.value) } ] });
      const rows = (cc.data || []).filter((r) => !r.dry);
      const list = C.table({ empty: 'No abandoned carts yet', rows: rows.slice(0, 100), columns: [
        { label: 'Cart date', html: (r) => C.esc(C.date(r.checkout_created_at)) },
        { label: 'Customer', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.name || '')}</span> <small>…${C.esc(r.phone_last4 || '')}</small>` },
        { label: 'Value', num: true, html: (r) => both(r.subtotal) },
        { label: 'Status', html: (r) => (r.status === 'sent' ? C.status('Sent', 'ok') : r.status === 'control' ? C.status('Control group (not sent)', 'info') : r.status === 'failed' ? C.status('Failed', 'bad')
          : r.status === 'skipped' ? C.status('Skipped', 'info') + ` <small>${C.esc(CSKIP[r.skip_reason] || r.skip_reason || '')}</small>` : C.status(r.status, 'wait')) },
        { label: 'Message 2', hideMobile: true, html: (r) => (r.r2_status === 'sent' ? C.status('Sent', 'ok') : r.r2_status === 'control' ? C.status('Control', 'info') : r.r2_status ? C.status(r.r2_status === 'failed' ? 'Failed' : 'Skipped', r.r2_status === 'failed' ? 'bad' : 'info') + ` <small>${C.esc(CSKIP[r.r2_reason] || r.r2_reason || '')}</small>` : '') },
        { label: 'Result', html: (r) => [r.opted_out ? C.status('Pressed stop', 'bad') : '', r.reply ? C.status(r.reply, 'ok') : '', r.delivered_at ? C.status('Order delivered', 'ok') : r.ordered_at ? C.status('Ordered', 'wait') : ''].join(' ') },
      ] });
      return kp + second + abPanel + C.panel('Orders from abandoned carts', ord) + C.panel('Carts', list, 'The message asks what stopped the customer. It is not a sale pitch. Order profit and message cost come from Settings (S09).') + C.panel('Skipped carts', skips);
    };

    const draw = () => {
      const tabs = ctx.isDemo ? TABS.map((t, i) => [t, i]) : BRAND; if (!tabs.some((t) => t[1] === st.tab)) st.tab = 0;
      const own = st.tab === 'wa' || st.tab === 'email';
      el.innerHTML = head((own ? '' : 
        C.kpis([
          { label: 'Spent this month', value: C.money(m.spent || 0), hero: true, note: `of ${C.money(m.budget || S.s12_monthly_budget)} budget (incl. VAT)` },
          { label: 'Messages this month', value: C.num(m.sent || 0), note: `${C.num(m.skipped || 0)} skipped` },
          { label: 'Said stop (all time)', value: C.num(m.opted_out_total || 0), tone: 'wait', note: `${C.num(m.opt_outs || 0)} this month` },
          { label: 'Mode', value: S.s12_test_only ? 'Test numbers only' : 'Live', tone: S.s12_test_only ? 'wait' : 'ok',
            note: paused.length ? 'Paused: ' + paused.map(([k]) => FLOW[k] || k).join(', ') : (S.s12_enabled ? 'All flows on' : 'Off') },
        ]))
        + '<div style="margin:16px 0">' + C.seg(tabs.map((t) => t[0]), tabs.findIndex((t) => t[1] === st.tab)) + '</div>'
        + (st.tab === 0 ? roiPanel() + offersPanel() : '')
        + (st.tab === 1 ? campaignForm() + campaignsPanel() : '')
        + (st.tab === 2 ? sendsPanel() : '')
        + (st.tab === 3 ? daysPanel() : '')
        + (st.tab === 4 ? cartsPanel() : '') + (own ? '<div data-own></div>' : ''),
      );
      wire();
      el.querySelectorAll('[data-seg]').forEach((b) => { b.onclick = () => { st.tab = tabs[Number(b.dataset.seg)][1]; draw(); }; });
      if (own) { const box = el.querySelector('[data-own]'); if (st.tab === 'wa') waCampaigns(box, ctx); else { box.innerHTML = '<div data-shopify></div><div data-mail></div>'; shopifyCampaigns(box.firstChild, ctx); email.render(box.lastChild, ctx); } }
      const est = () => { const n = Number(el.querySelector('#bx')?.value || 0); const c = el.querySelector('#bc'); if (c) c.textContent = `At most ${n} messages ≈ ${C.money(n * cost)}`; };
      const bx = el.querySelector('#bx'); if (bx) { bx.oninput = est; est(); }
      const go = el.querySelector('#bgo');
      if (go) go.onclick = async () => {
        const msg = el.querySelector('#bmsg');
        const row = { name: el.querySelector('#bn').value.trim(), segment: el.querySelector('#bs').value, template_name: el.querySelector('#bt').value,
          message: el.querySelector('#bm').value.replace(/\s*\n+\s*/g, ' ').trim(), scheduled_at: new Date(el.querySelector('#bd').value).toISOString(),
          max_count: Number(el.querySelector('#bx').value) };
        if (!row.name || !row.message || !(row.max_count > 0)) { msg.textContent = 'Name, message and max messages are needed.'; return; }
        const { error } = await sb.from('s12_campaigns').insert(row);
        if (error) { msg.textContent = 'Could not save: ' + error.message; return; }
        this.render(el, ctx);
      };
      el.querySelectorAll('[data-cancel]').forEach((b) => { b.onclick = async () => {
        const { error } = await sb.from('s12_campaigns').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', Number(b.dataset.cancel));
        if (error) { C.modal('Could not cancel', `<p>${C.esc(error.message)}</p>`); return; }
        this.render(el, ctx);
      }; });
      el.querySelectorAll('[data-days]').forEach((i) => { i.onchange = async () => {
        const v = Number(i.value); if (!(v >= 1 && v <= 365)) return;
        const { error } = await sb.from('s12_consumption_days').update({ days: v, manual_days: v, used_source: 'manual', updated_at: new Date().toISOString() }).eq('product_id', Number(i.dataset.days));
        if (!error) { const row = days.data.find((r) => String(r.product_id) === i.dataset.days); Object.assign(row, { days: v, manual_days: v, used_source: 'manual' }); draw(); return; }
        i.style.outline = error ? '2px solid var(--bad, #c33)' : '2px solid var(--ok, #3a3)';
      }; });
      const learn = (attr, patch) => el.querySelectorAll(`[data-${attr}]`).forEach((b) => { b.onclick = async () => {
        const row = days.data.find((r) => String(r.product_id) === b.dataset[attr]); const ch = patch(row);
        b.disabled = true;
        const { error } = await sb.from('s12_consumption_days').update({ ...ch, updated_at: new Date().toISOString() }).eq('product_id', row.product_id);
        if (error) { b.disabled = false; C.modal('Could not save', `<p>${C.esc(error.message)}</p>`); return; }
        Object.assign(row, ch); draw();
      }; });
      learn('use', (r) => ({ days: r.learned_days, used_source: 'learned', learned_dismissed: null }));
      learn('ignore', (r) => ({ learned_dismissed: r.learned_days }));
    };
    draw();
  },
};
