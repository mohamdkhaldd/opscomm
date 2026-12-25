// Page "customers" (S10): one customer = one phone, channels linked to it, nightly segments, VIP and refuser flags.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
const SEG = {
  new: ['New', 'info'], repeat: ['Repeat', 'ok'], at_risk: ['At risk', 'wait'], lost: ['Lost', 'bad'], prospect: ['No delivered order', 'info'],
};
const TABS = ['All', 'VIP', 'Refusers', 'New', 'Repeat', 'At risk', 'Lost', 'Linked channels'];
const ACT = { merged: ['Merged', 'ok'], linked: ['Linked', 'ok'], created: ['Created', 'info'], unlinked: ['Unlinked', 'wait'], skipped: ['Skipped', 'info'] };
const VIPWHY = { top_spend: 'top spend', orders_in_window: 'orders in 90 days', delivered: '3+ delivered', spent: '3,000+ EGP' };

export default {
  async render(el, ctx) {
    const { sb, C, page, isAdmin } = ctx;
    const st = ctx.state || {};
    st.tab = st.tab || 0; st.q = st.q || '';
    const head = (x = '') => C.pageHead(page.title,
      'Every customer is one phone number. Messenger and Instagram join it as soon as the customer types the number or orders with it. Segments are recalculated every night at 3:00 (S10).',
      '<button class="btn" id="rf">Refresh</button>', page.group) + x;
    el.innerHTML = head(C.loading());
    const [cu, stats, logs] = await Promise.all([
      sb.from('customers').select('id,name,phone,segment,is_vip,is_refuser,wa_id,messenger_id,instagram_id,s10_reasons,s10_segment_at').limit(10000),
      sb.from('v_customer_stats').select('customer_id,orders_count,delivered_count,refused_count,refused_by_customer_count,total_spent,avg_order_value,last_order_at,last_delivered_at').limit(10000),
      sb.from('s10_identity_log').select('*').order('id', { ascending: false }).limit(40),
    ]);
    const bad = [cu, stats, logs].find((r) => r.error);
    if (bad) { el.innerHTML = head(C.errorBox('Could not load customers', bad.error.message)); el.querySelector('#rf').onclick = () => this.render(el, ctx); return; }
    const S = Object.fromEntries(stats.data.map((s) => [s.customer_id, s]));
    const rows = cu.data.map((c) => ({ ...c, ...(S[c.id] || {}) }));
    const count = (f) => rows.filter(f).length;
    const segs = ['new', 'repeat', 'at_risk', 'lost', 'prospect'];
    const phones = rows.filter((r) => r.phone).map((r) => r.phone);
    const dup = phones.length - new Set(phones).size;
    const linked = (r) => !!(r.phone && (r.messenger_id || r.instagram_id));
    const last = rows.map((r) => r.s10_segment_at).filter(Boolean).sort().pop();
    const filters = [() => true, (r) => r.is_vip, (r) => r.is_refuser, (r) => r.segment === 'new', (r) => r.segment === 'repeat',
      (r) => r.segment === 'at_risk', (r) => r.segment === 'lost', linked];
    const q = st.q.trim().toLowerCase();
    const shown = rows.filter(filters[st.tab]).filter((r) => !q || `${r.name || ''} ${r.phone || ''}`.toLowerCase().includes(q))
      .sort((a, b) => Number(b.total_spent || 0) - Number(a.total_spent || 0));
    const chan = (r) => [r.wa_id ? 'WhatsApp' : '', r.messenger_id ? 'Messenger' : '', r.instagram_id ? 'Instagram' : ''].filter(Boolean).join(' · ') || '—';
    const flags = (r) => (r.is_vip ? C.status('VIP', 'ok') + ' ' : '') + (r.is_refuser ? C.status('Refuser', 'bad') : '');

    el.innerHTML = head(
      C.kpis([
        { label: 'Customers', value: C.num(rows.length), hero: true, note: dup ? `${dup} duplicate phones!` : 'no duplicate phone', tone: dup ? 'bad' : 'ok' },
        { label: 'VIP', value: C.num(count((r) => r.is_vip)), note: 'label vip in the inbox', tone: 'ok' },
        { label: 'Refusers', value: C.num(count((r) => r.is_refuser)), note: 'S06 / S03 read this flag', tone: 'bad' },
        { label: 'At risk + lost', value: C.num(count((r) => ['at_risk', 'lost'].includes(r.segment))), note: last ? 'calculated ' + C.date(last) : 'not calculated yet', tone: 'wait' },
      ])
      + C.panel('Segments', C.splitBars(segs.map((s) => ({ label: SEG[s][0], value: count((r) => r.segment === s) }))),
        'New = 1 delivered · Repeat = 2+ · At risk = 1.5× their usual gap (45 days for one order) · Lost = 3× or 120 days. Numbers live in Settings.')
      + C.panel('Customers', `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">${C.seg(TABS, st.tab)}
          <input id="q" class="input" type="search" placeholder="Search name or phone" value="${C.esc(st.q)}" style="max-width:240px"></div>`
        + C.table({
          empty: 'No customers here',
          rows: shown.slice(0, 300),
          columns: [
            { label: 'Customer', html: (r) => `<a href="#" data-c="${C.esc(r.id)}"><span dir="auto">${C.esc(r.name || '—')}</span></a>` },
            { label: 'Phone', html: (r) => C.esc(r.phone || '—') },
            { label: 'Segment', html: (r) => C.status(...(SEG[r.segment] || ['—', 'info'])) },
            { label: 'Flags', html: flags },
            { label: 'Orders', num: true, key: 'orders_count' },
            { label: 'Delivered', num: true, hideMobile: true, key: 'delivered_count' },
            { label: 'Refused', num: true, hideMobile: true, key: 'refused_by_customer_count' },
            { label: 'Spent', num: true, html: (r) => C.money(r.total_spent) },
            { label: 'Average', num: true, hideMobile: true, html: (r) => C.money(r.avg_order_value) },
            { label: 'Last purchase', hideMobile: true, html: (r) => C.esc(r.last_delivered_at ? C.date(r.last_delivered_at, false) : '—') },
            { label: 'Channels', hideMobile: true, html: (r) => C.esc(chan(r)) },
          ],
        }) + (shown.length > 300 ? `<div class="empty">Showing 300 of ${C.num(shown.length)}. Search to narrow.</div>` : ''),
        `${C.num(shown.length)} shown`)
      + C.panel('Account links (latest 40)', C.feed(logs.data.map((l) => ({
        tone: (ACT[l.action] || [0, 'info'])[1],
        text: `**${(ACT[l.action] || [l.action])[0]}** ${l.channel || ''} ${l.phone ? '→ ' + l.phone : ''}`
          + (l.reason ? ` (${l.reason.replace(/_/g, ' ')})` : '') + (l.source ? ` · from ${l.source}` : '') + (l.cw_status === 'failed' ? ' · inbox update failed' : ''),
        when: C.date(l.created_at),
      }))), 'Messenger/Instagram are linked automatically when the customer types a phone number or orders with it.'),
    );

    const again = () => this.render(el, ctx);
    el.querySelector('#rf').onclick = again;
    el.querySelectorAll('[data-seg]').forEach((b) => { b.onclick = () => { st.tab = Number(b.dataset.seg); ctx.state = st; again(); }; });
    const qi = el.querySelector('#q');
    qi.onchange = () => { st.q = qi.value; ctx.state = st; again(); };
    el.querySelectorAll('[data-c]').forEach((a) => { a.onclick = async (ev) => {
      ev.preventDefault();
      const r = rows.find((x) => x.id === a.dataset.c); if (!r) return;
      const why = r.s10_reasons || {};
      const hist = logs.data.filter((l) => l.customer_id === r.id || l.other_customer_id === r.id);
      const btn = (ch) => (isAdmin && r[ch + '_id'] && (r.phone || r.wa_id) ? `<button class="btn" data-unlink="${ch}">Unlink ${ch === 'messenger' ? 'Messenger' : 'Instagram'}</button> ` : '');
      C.modal(r.name || r.phone || 'Customer', `
        ${C.kpis([
          { label: 'Segment', value: (SEG[r.segment] || ['—'])[0], note: why.last_purchase ? 'last purchase ' + why.last_purchase : '' },
          { label: 'Spent', value: C.money(r.total_spent), note: `${C.num(r.delivered_count)} delivered of ${C.num(r.orders_count)}` },
          { label: 'Refused (customer)', value: C.num(r.refused_by_customer_count || 0), tone: r.is_refuser ? 'bad' : 'info', note: r.is_refuser ? 'refuser flag on' : '' },
        ])}
        ${C.panel('Why', C.table({ rows: [
          { k: 'Phone', v: r.phone || '—' }, { k: 'Channels', v: chan(r) },
          { k: 'VIP', v: r.is_vip ? (why.vip || []).map((x) => VIPWHY[x] || x).join(', ') : 'no' },
          { k: 'Usual gap', v: why.gap_days ? `${why.gap_days} days` : 'one order' },
          { k: 'At risk after', v: why.risk_after_days ? `${why.risk_after_days} days` : '—' },
          { k: 'Lost after', v: why.lost_after_days ? `${why.lost_after_days} days` : '—' },
        ], columns: [{ label: '', key: 'k' }, { label: '', key: 'v' }] }))}
        <div id="fav">${C.panel('Favourite products', C.loading())}</div>
        ${C.panel('Account links', C.feed(hist.map((l) => ({ tone: (ACT[l.action] || [0, 'info'])[1], text: `**${(ACT[l.action] || [l.action])[0]}** ${l.channel || ''} ${l.phone || ''}`, when: C.date(l.created_at) }))))}
        <div style="margin-top:12px">${btn('messenger')}${btn('instagram')}<span id="um"></span></div>`);
      sb.from('v_customer_favorites').select('*').eq('customer_id', r.id).order('rank').then(({ data, error }) => {
        const box = document.querySelector('.modal #fav'); if (!box) return;
        box.innerHTML = error ? C.errorBox('Could not load favourites', error.message) : C.panel('Favourite products', C.table({ empty: 'No delivered order yet', rows: data, columns: [
          { label: 'Product', html: (f) => `<span dir="auto">${C.esc(f.title)}</span>` + (f.available ? '' : ' ' + C.status('Out of stock', 'wait')) },
          { label: 'Bought', num: true, html: (f) => `${C.num(f.times)} time${f.times === 1 ? '' : 's'}` },
          { label: 'Last time', html: (f) => C.esc(C.date(f.last_bought_at, false)) },
          { label: 'Every', num: true, html: (f) => (f.avg_gap_days ? `${C.num(Math.round(f.avg_gap_days))} days` : '—') } ] }), 'Top 3 from delivered orders. The reminder and the first winback message name these.');
      });
      document.querySelectorAll('.modal [data-unlink]').forEach((b) => { b.onclick = async () => {
        if (!confirm(`Unlink ${b.dataset.unlink} from ${r.phone || r.name}? The account becomes a separate customer. Orders stay with the phone.`)) return;
        b.disabled = true;
        const { data, error } = await sb.rpc('unlink_channel', { p_customer: r.id, p_channel: b.dataset.unlink, p_reason: 'unlinked from the site' });
        document.querySelector('.modal #um').innerHTML = error ? C.status(error.message, 'bad') : C.status(`Done: ${data.conversations} conversation(s) moved`, 'ok');
        if (!error) setTimeout(() => { document.querySelector('.modal')?.remove(); again(); }, 1200);
      }; });
    }; });
  },
};
