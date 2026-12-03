// System status (PLATFORM basic; S22 adds alerts). Health comes from n8n "OpsComm - Health Snapshot" every 5 min.
export default {
  async render(el, { sb, C, page }) {
    const [h, e] = await Promise.all([
      sb.from('platform_health').select('checks,checked_at').eq('id', 1).maybeSingle(),
      sb.from('platform_recent_errors').select('*'),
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
    el.innerHTML = C.pageHead('System status', sub, '', page.group)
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
      }));
  },
};
