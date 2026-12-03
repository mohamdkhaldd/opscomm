// حالة السيستم (PLATFORM basic; S22 adds alerts). Health comes from n8n "OpsComm - Health Snapshot" every 5 min.
export default {
  async render(el, { sb, C }) {
    const [h, e] = await Promise.all([
      sb.from('platform_health').select('checks,checked_at').eq('id', 1).maybeSingle(),
      sb.from('platform_recent_errors').select('*'),
    ]);
    const supaOk = !h.error;
    const row = h.data;
    const ageMin = row ? (Date.now() - new Date(row.checked_at)) / 60000 : Infinity;
    const stale = ageMin > 12;
    const st = (ok) => (ok ? ['شغال', 'ok'] : ['واقف', 'bad']);
    const items = [
      ['n8n', 'n8n'], ['opscomm-render', 'render'], ['ngrok', 'ngrok'], ['Chatwoot', 'chatwoot'],
    ].map(([label, k]) => {
      if (!row || stale) return { label, value: '؟', note: 'مفيش قراية حديثة', tone: 'wait' };
      const [t, tone] = st(row.checks[k]);
      return { label, value: t, note: k === 'chatwoot' && !row.checks[k] ? 'لسه هيتسطب في S08' : '', tone: k === 'chatwoot' && !row.checks[k] ? 'info' : tone };
    });
    items.push({ label: 'Supabase', value: supaOk ? 'شغال' : 'واقف', note: '', tone: supaOk ? 'ok' : 'bad' });
    const sub = row
      ? `آخر فحص: ${C.date(row.checked_at)}${stale ? ' · قديم: اللابتوب أو n8n ممكن يكون مقفول' : ''}`
      : 'لسه مفيش فحص';
    const errs = e.data || [];
    el.innerHTML = C.pageHead('حالة السيستم', sub) + C.kpis(items.map((i) => ({ ...i, note: i.note }))).replace(/class="v"/g, 'class="v" style="font-size:22px"')
      + C.panel('آخر ١٠ أخطاء وتحذيرات', e.error ? C.errorBox('مش قادر أقرا اللوجز', e.error.message) : C.table({
        columns: [
          { key: 'created_at', label: 'الوقت', html: (r) => C.esc(C.date(r.created_at)) },
          { key: 'source', label: 'المصدر' },
          { key: 'level', label: 'النوع', html: (r) => C.status(r.level === 'error' ? 'خطأ' : 'تحذير', r.level === 'error' ? 'bad' : 'wait') },
          { key: 'event', label: 'الحدث' },
          { key: 'details', label: 'التفاصيل', hideMobile: true, html: (r) => `<span dir="ltr" style="font-size:12px;color:var(--muted);word-break:break-all">${C.esc(r.details)}</span>` },
        ], rows: errs, empty: 'مفيش أخطاء',
      }));
  },
};
