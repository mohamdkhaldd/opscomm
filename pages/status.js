// System status (PLATFORM basic + S22 alerts). Health comes from n8n "OpsComm - Health Snapshot" every 5 min.
// S22: alerts from S22 - Monitor (every 2 min) and from Supabase when n8n itself is off (s22_watchdog), tokens, monitor heartbeat.
export default {
  async render(el, ctx) {
    const { sb, C, page, isAdmin } = ctx;
    if (!ctx.isDemo) { el.innerHTML = C.pageHead(page.title) + C.comingSoon(); return; }
    const since = new Date(Date.now() - 864e5).toISOString();
    const [h, e, al, tk, hb] = await Promise.all([
      sb.from('platform_health').select('checks,checked_at').eq('id', 1).maybeSingle(),
      sb.from('platform_recent_errors').select('*'),
      sb.from('s22_alerts').select('id,key,level,title,first_at,last_at,hits,resolved_at').or(`resolved_at.is.null,resolved_at.gte.${since}`).order('first_at', { ascending: false }).limit(60),
      sb.from('s22_tokens').select('*').order('name'),
      sb.from('s22_state').select('value,updated_at').eq('key', 'heartbeat').maybeSingle(),
    ]);
    const row = h.data;
    const stale = !row || (Date.now() - new Date(row.checked_at)) / 60000 > 12;
    const card = (label, k, note = '') => {
      if (k === 'supabase') return { label, value: h.error ? 'Down' : 'Up', tone: h.error ? 'bad' : 'ok', note: 'Database' };
      if (stale) return { label, value: '—', tone: 'wait', note: 'No recent check' };
      const up = !!row.checks[k];
      if (!up && k === 'chatwoot') return { label, value: 'Not installed', tone: 'info', note: 'Comes in S08' };
      return { label, value: up ? 'Up' : 'Down', tone: up ? 'ok' : 'bad', note };
    };
    const sub = row ? `Last check ${C.date(row.checked_at)}${stale ? ' · old: the laptop or n8n may be off' : ''}` : 'No check yet';
    const errs = e.data || [];
    const alerts = al.data || [], openA = alerts.filter((a) => !a.resolved_at), doneA = alerts.filter((a) => a.resolved_at);
    const hbAt = hb.data && hb.data.value ? new Date(hb.data.value) : null;
    const hbOld = !hbAt || (Date.now() - hbAt) / 60000 > 3;
    const tone = (l) => (l === 'error' ? 'bad' : l === 'warn' ? 'wait' : 'ok');
    const alertsHtml = al.error ? C.errorBox('Cannot read alerts', al.error.message)
      : (openA.length ? '' : `<div class="empty">${hbOld ? 'No open alerts, but the monitor has not run for 3+ minutes' : 'All good: no open alerts'}</div>`)
        + (openA.length ? C.table({ rows: openA, columns: [
          { label: 'Level', html: (a) => C.status(a.level === 'error' ? 'Error' : a.level === 'warn' ? 'Warning' : 'Info', tone(a.level)) },
          { label: 'Alert', html: (a) => `<span dir="auto">${C.esc(a.title)}</span>` },
          { label: 'Since', html: (a) => C.esc(C.date(a.first_at)) },
          { label: 'Seen', num: true, hideMobile: true, html: (a) => C.num(a.hits) },
        ] }) : '')
        + (doneA.length ? `<details style="margin-top:10px"><summary class="sub" style="cursor:pointer">Fixed in the last 24 hours (${doneA.length})</summary>` + C.table({ rows: doneA, columns: [
          { label: 'Alert', html: (a) => `<span dir="auto">${C.esc(a.title)}</span>` },
          { label: 'From', html: (a) => C.esc(C.date(a.first_at)) },
          { label: 'Fixed', html: (a) => C.esc(C.date(a.resolved_at)) },
        ] }) + '</details>' : '');
    const tokens = tk.error ? C.errorBox('Cannot read tokens', tk.error.message) : C.table({ rows: tk.data || [], columns: [
      { label: 'Token', html: (t) => C.esc(t.name) },
      { label: 'Used in', hideMobile: true, html: (t) => C.esc(t.where_used) },
      { label: 'Expires', html: (t) => {
        if (!t.expires_at) return C.status('Never', 'ok');
        const d = (new Date(t.expires_at) - Date.now()) / 864e5;
        return C.status(C.date(t.expires_at, false), d < 1 ? 'bad' : d < 7 ? 'wait' : 'ok');
      } },
      { label: 'Note', hideMobile: true, html: (t) => `<span style="font-size:12px;color:var(--faint)">${C.esc(t.note)}</span>` },
      { label: '', html: (t) => (isAdmin ? `<input class="input" type="date" data-tok="${C.esc(t.name)}" value="${t.expires_at ? t.expires_at.slice(0, 10) : ''}" style="max-width:160px" title="Set expiry date (empty = never)">` : '') },
    ] });
    el.innerHTML = C.pageHead('System status', sub, '', page.group)
      + C.panel(`Alerts${openA.length ? ` (${openA.length} open)` : ''}`, alertsHtml,
        `Monitor checked ${hbAt ? C.esc(C.date(hbAt)) : 'never'} · also posted in Chatwoot › System status`)
      + C.kpis([card('n8n', 'n8n', 'Workflows'), card('Render service', 'render', 'Images & PDFs'), card('ngrok', 'ngrok', 'Public link'),
                card('Chatwoot', 'chatwoot', 'Inbox'), card('Supabase', 'supabase')].map((k) => ({ ...k, delta: k.value, value: '', note: k.note })))
        .replace(/<div class="v"><\/div>/g, '')
      + C.panel('Last 10 errors & warnings', e.error ? C.errorBox('Cannot read logs', e.error.message) : C.table({
        columns: [
          { key: 'created_at', label: 'Time', html: (r) => C.esc(C.date(r.created_at)) },
          { key: 'source', label: 'Source' },
          { key: 'level', label: 'Level', html: (r) => C.status(r.level === 'error' ? 'Error' : 'Warning', r.level === 'error' ? 'bad' : 'wait') },
          { key: 'event', label: 'Event' },
          { key: 'details', label: 'Details', hideMobile: true, html: (r) => `<span style="font-size:12px;color:var(--faint);word-break:break-all">${C.esc(r.details)}</span>` },
        ], rows: errs, empty: 'No errors',
      }))
      + C.panel('Tokens', tokens, 'alert 7 days before a token expires');
    el.querySelectorAll('[data-tok]').forEach((i) => i.addEventListener('change', async () => {
      const { error } = await sb.rpc('s22_set_token_expiry', { p_name: i.dataset.tok, p_expires: i.value ? i.value + 'T09:00:00+02:00' : null });
      if (error) alert(error.message); else this.render(el, ctx);
    }));
  },
};
