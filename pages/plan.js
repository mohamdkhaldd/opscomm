// Build plan: every stage from platform_modules
export default {
  async render(el, { sb, C, page }) {
    const { data, error } = await sb.from('platform_modules').select('code,name_en,name_ar,stage_no,status,built_at,report_path').order('stage_no');
    if (error) { el.innerHTML = C.pageHead('Build plan') + C.errorBox('Cannot read the plan', error.message); return; }
    const count = (s) => data.filter((m) => m.status === s).length;
    const pct = Math.round((count('live') / data.length) * 100);
    el.innerHTML = C.pageHead('Build plan', `${data.length} stages · ${pct}% live`, '', page.group)
      + C.kpis([
        { label: 'Live', value: count('live'), tone: 'ok', hero: true, spark: data.map((m) => (m.status === 'live' ? 2 : m.status === 'building' ? 1 : 0.2)) },
        { label: 'Building', value: count('building'), tone: 'wait' },
        { label: 'Not built', value: count('not_built') },
        { label: 'Off', value: count('off'), tone: count('off') ? 'bad' : '' },
      ])
      + C.panel('All stages', C.table({
        columns: [
          { key: 'stage_no', label: '#', num: true },
          { key: 'code', label: 'Code', hideMobile: true },
          { key: 'name_en', label: 'System', html: (r) => C.esc(r.name_en || r.name_ar) },
          { key: 'status', label: 'Status', html: (r) => C.status(...C.MODULE_STATUS[r.status]) },
          { key: 'built_at', label: 'Live since', hideMobile: true, html: (r) => (r.built_at ? C.esc(C.date(r.built_at, false)) : '—') },
          { key: 'report_path', label: 'Report', html: (r) => (r.report_path ? `<button class="btn" data-rep="${C.esc(r.code)}">What was built</button>` : '—') },
        ], rows: data,
      }));
    el.addEventListener('click', async (e) => {
      const code = e.target.closest('[data-rep]')?.dataset.rep; if (!code) return;
      const r = await sb.from('platform_modules').select('name_en,name_ar,report_md,report_path').eq('code', code).single();
      if (r.error) return C.modal(code, C.errorBox('Cannot open the report', r.error.message));
      C.modal(`${code} · ${r.data.name_en || r.data.name_ar}`, r.data.report_md ? `<div class="md">${C.md(r.data.report_md)}</div>`
        : `<p class="sub">The report is only on the laptop: ${C.esc(r.data.report_path)}</p>`);
    });
  },
};
