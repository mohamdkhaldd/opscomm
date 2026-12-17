// Page "retention" (S12, S09 later): repurchase reminders, winback codes, broadcasts, referral codes.
// Rules (n8n + Supabase): max 1 marketing message a week (outreach_allowed) and 1 per customer every 30 days (S12 setting),
// 12:00-21:00 only, never to opted-out / refusers / open order or complaint, monthly budget, «وقف العروض» in every message.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const FLOW = { repurchase: 'Repurchase reminder', winback: 'Winback (discount code)', broadcast: 'Broadcast', referral: 'Referral code', referral_reward: 'Referral reward' };
const SEG = { at_risk: 'At risk', lost: 'Lost', repeat: 'Repeat', new: 'New', all: 'Everyone' };
const SKIP = { opted_out: 'said stop', opted_out_s11: 'said stop (S11)', refuser: 'refuses deliveries', low_spend: 'spent 300 EGP or less',
  no_delivered_order: 'no delivered order', lost_too_long: 'no order for over a year', no_reply_stop: '2 messages, no reply',
  out_of_stock: 'waiting for stock', out_of_stock_long: 'out of stock too long', customer_not_found: 'customer missing' };
const CAMP = { scheduled: ['Scheduled', 'wait'], running: ['Sending', 'wait'], done: ['Done', 'ok'], paused_review: ['Stopped for review', 'bad'], cancelled: ['Cancelled', 'info'] };
const st = { tab: 0 };

export default {
  async render(el, ctx) {
    const { sb, C, page, isAdmin } = ctx;
    const head = (x = '') => C.pageHead(page.title,
      'Marketing messages that bring customers back: a reminder before the product runs out, a personal discount after 60 days, broadcasts, and referral codes. Each WhatsApp message costs about 3.99 EGP (about $0.073, rate 54.33).',
      '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    const wire = () => { const b = el.querySelector('#rf'); if (b) b.onclick = () => this.render(el, ctx); };
    el.innerHTML = head(C.loading()); wire();
    const [month, roi, sends, camps, days, sets, fship, cm, cl, cc, cs, co, ab] = await Promise.all([
      sb.from('v_s12_month').select('*').maybeSingle(),
      sb.from('v_s12_roi').select('*'),
      sb.from('v_s12_sends').select('*').limit(300),
      sb.from('s12_campaigns').select('*').order('id', { ascending: false }).limit(50),
      sb.from('s12_consumption_days').select('*').order('title', { ascending: true }),
      sb.from('platform_settings').select('key,value').or('key.like.s12_%,key.like.s09_%,key.eq.usd_egp'),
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

    const roiPanel = () => C.panel('Spend vs. return (per flow)', C.table({
      empty: 'No messages yet',
      rows: R,
      columns: [
        { label: 'Flow', html: (r) => `<b>${C.esc(FLOW[r.flow] || r.flow)}</b>` + (paused.some(([k]) => k === r.flow) ? ' ' + C.status('Paused', 'bad') : '') },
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
    }), `Extra orders = delivered orders after the message minus what the control group (1 of 10 customers who get nothing, first month) did. Return = extra orders × ${C.num(S.s12_order_profit)} EGP profit per order (Settings). Stop the flows that do not pay back.`);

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
      <li>Winback: Settings → S12 → winback discount (%). 0 = winback off. Days without an order: winback after days.</li>
      <li>Code length: code valid days. Chat orders get the same code: «apply the code to chat orders too».</li>
      <li>Pause one flow: Settings → S12 → flows paused for review, e.g. {"winback": "paused"}. Everything off: retention messages on.</li>
      <li>A one-time offer to a segment: the Broadcasts tab.</li></ul>`);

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
        { label: 'Flow', html: (r) => C.esc(FLOW[r.flow] || r.flow) },
        { label: 'Customer', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.customer_name || '')}</span> <small>…${C.esc(r.phone_last4 || '')}</small>` },
        { label: 'Status', html: (r) => (r.status === 'sent' ? C.status('Sent', 'ok') : r.status === 'control' ? C.status('Control group (not sent)', 'info')
          : r.status === 'waiting' ? C.status('Waiting', 'wait') : r.status === 'failed' ? C.status('Failed', 'bad')
          : r.status === 'skipped' ? C.status('Skipped', 'info') + ` <small>${C.esc(SKIP[r.skip_reason] || r.skip_reason || '')}</small>` : C.status(r.status, 'wait')) },
        { label: 'Code', hideMobile: true, html: (r) => (r.code ? `<code>${C.esc(r.code)}</code>` : '') },
        { label: 'Result', html: (r) => [r.opted_out ? C.status('Pressed stop', 'bad') : '', r.reply === 'reorder' ? C.status('اطلب تاني', 'ok') : '',
          r.delivered_at ? C.status('Order delivered', 'ok') : r.ordered_at ? C.status('Ordered', 'wait') : ''].join(' ') },
      ],
    }), 'Skipped customers are not listed when the reason is temporary (hours, weekly cap, open order); they are tried again the next day.');

    const daysPanel = () => C.panel('Days until a product runs out', C.table({
      empty: 'No products',
      rows: days.data,
      columns: [
        { label: 'Product', html: (r) => `<span dir="auto">${C.esc(r.title || r.product_id)}</span>` },
        { label: 'Days', num: true, html: (r) => (isAdmin ? `<input class="input" type="number" min="1" max="365" value="${Number(r.days)}" data-days="${r.product_id}" style="max-width:90px">` : C.num(r.days)) },
      ],
    }), `The reminder goes ${C.num(S.s12_reminder_days_before)} days before this, counted from the delivery day. Change a number and press Enter.`);

    const CSKIP = { completed: 'bought already', bad_phone: 'bad phone number', duplicate: 'newer cart for same phone', opted_out: 'said stop', refuser: 'refuses deliveries',
      ordered_after: 'ordered after the cart', below_min: 'cart under the minimum (email only)', too_old: 'cart too old' };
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
        { label: 'Net (delivered orders only)', value: both(l.net || 0), tone: l.passes_rule ? 'ok' : 'wait', note: l.passes_rule ? 'Pays back' : 'Not proven yet' },
        { label: 'Cart message cost', value: both((k.paid_sent || 0) * Number(S.s09_msg_cost || 3.99)), note: `each message 3.99 EGP ($${(Number(S.s09_msg_cost || 3.99) / rate).toFixed(3)}) at ${rate} EGP per $` },
        { label: 'Paid messages this month', value: `${C.num(k.paid_sent || 0)} / ${C.num(k.paid_cap || 0)}`, tone: k.enabled ? 'ok' : 'wait', note: l.auto_stopped ? 'Stopped: too many stop presses' : (k.enabled ? 'On' : 'Off (Settings → S09)') },
      ]);
      const skips = C.table({ empty: 'Nothing skipped yet', rows: cs.data || [], columns: [
        { label: 'Reason', html: (r) => C.esc(CSKIP[r.reason] || r.reason) }, { label: 'Carts', num: true, key: 'carts' }, { label: 'Value', num: true, html: (r) => both(r.value) } ] });
      const rows = (cc.data || []).filter((r) => !r.dry);
      const list = C.table({ empty: 'No abandoned carts yet', rows: rows.slice(0, 100), columns: [
        { label: 'Cart date', html: (r) => C.esc(C.date(r.checkout_created_at)) },
        { label: 'Customer', hideMobile: true, html: (r) => `<span dir="auto">${C.esc(r.name || '')}</span> <small>…${C.esc(r.phone_last4 || '')}</small>` },
        { label: 'Value', num: true, html: (r) => both(r.subtotal) },
        { label: 'Status', html: (r) => (r.status === 'sent' ? C.status('Sent', 'ok') : r.status === 'control' ? C.status('Control group (not sent)', 'info') : r.status === 'failed' ? C.status('Failed', 'bad')
          : r.status === 'skipped' ? C.status('Skipped', 'info') + ` <small>${C.esc(CSKIP[r.skip_reason] || r.skip_reason || '')}</small>` : C.status(r.status, 'wait')) },
        { label: 'Result', html: (r) => [r.opted_out ? C.status('Pressed stop', 'bad') : '', r.reply ? C.status(r.reply, 'ok') : '', r.delivered_at ? C.status('Order delivered', 'ok') : r.ordered_at ? C.status('Ordered', 'wait') : ''].join(' ') },
      ] });
      return kp + abPanel + C.panel('Orders from abandoned carts', ord) + C.panel('Carts', list, 'The message asks what stopped the customer. It is not a sale pitch. Order profit and message cost come from Settings (S09).') + C.panel('Skipped carts', skips);
    };

    const draw = () => {
      el.innerHTML = head(
        C.kpis([
          { label: 'Spent this month', value: C.money(m.spent || 0), hero: true, note: `of ${C.money(m.budget || S.s12_monthly_budget)} budget (incl. VAT)` },
          { label: 'Messages this month', value: C.num(m.sent || 0), note: `${C.num(m.skipped || 0)} skipped` },
          { label: 'Said stop (all time)', value: C.num(m.opted_out_total || 0), tone: 'wait', note: `${C.num(m.opt_outs || 0)} this month` },
          { label: 'Mode', value: S.s12_test_only ? 'Test numbers only' : 'Live', tone: S.s12_test_only ? 'wait' : 'ok',
            note: paused.length ? 'Paused: ' + paused.map(([k]) => FLOW[k] || k).join(', ') : (S.s12_enabled ? 'All flows on' : 'Off') },
        ])
        + '<div style="margin:16px 0">' + C.seg(['Overview', 'Broadcasts', 'Messages', 'Products', 'Carts'], st.tab) + '</div>'
        + (st.tab === 0 ? roiPanel() + offersPanel() : '')
        + (st.tab === 1 ? campaignForm() + campaignsPanel() : '')
        + (st.tab === 2 ? sendsPanel() : '')
        + (st.tab === 3 ? daysPanel() : '')
        + (st.tab === 4 ? cartsPanel() : ''),
      );
      wire();
      el.querySelectorAll('[data-seg]').forEach((b) => { b.onclick = () => { st.tab = Number(b.dataset.seg); draw(); }; });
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
        const { error } = await sb.from('s12_consumption_days').update({ days: v, updated_at: new Date().toISOString() }).eq('product_id', Number(i.dataset.days));
        i.style.outline = error ? '2px solid var(--bad, #c33)' : '2px solid var(--ok, #3a3)';
      }; });
    };
    draw();
  },
};
