// خطة البناء: كل المراحل من platform_modules
export default {
  async render(el, { sb, C }) {
    const { data, error } = await sb.from('platform_modules').select('code,name_ar,stage_no,status,built_at,report_path').order('stage_no');
    if (error) { el.innerHTML = C.pageHead('خطة البناء') + C.errorBox('مش قادر أقرا الخطة', error.message); return; }
    const count = (s) => data.filter((m) => m.status === s).length;
    el.innerHTML = C.pageHead('خطة البناء', `${data.length} مرحلة`)
      + C.kpis([
        { label: 'شغال', value: count('live'), tone: 'ok' }, { label: 'بيتبني', value: count('building'), tone: 'wait' },
        { label: 'لسه', value: count('not_built') }, { label: 'متوقف', value: count('off'), tone: count('off') ? 'bad' : '' },
      ])
      + C.panel('', C.table({
        columns: [
          { key: 'stage_no', label: 'المرحلة', num: true },
          { key: 'code', label: 'الكود', html: (r) => `<span dir="ltr">${C.esc(r.code)}</span>` },
          { key: 'name_ar', label: 'السيستم' },
          { key: 'status', label: 'الحالة', html: (r) => C.status(...C.MODULE_STATUS[r.status]) },
          { key: 'built_at', label: 'اشتغل إمتى', hideMobile: true, html: (r) => (r.built_at ? C.esc(C.date(r.built_at, false)) : '—') },
          { key: 'report_path', label: 'التقرير', html: (r) => (r.report_path ? `<button class="btn" data-rep="${C.esc(r.code)}">عملت إيه</button>` : '—') },
        ], rows: data,
      }));
    el.addEventListener('click', async (e) => {
      const code = e.target.closest('[data-rep]')?.dataset.rep; if (!code) return;
      const r = await sb.from('platform_modules').select('name_ar,report_md,report_path').eq('code', code).single();
      if (r.error) return C.modal(code, C.errorBox('مش قادر أفتح التقرير', r.error.message));
      C.modal(`${code}: ${r.data.name_ar}`, r.data.report_md ? `<div class="md">${C.md(r.data.report_md)}</div>`
        : `<p class="sub">التقرير على اللابتوب بس: <span dir="ltr">${C.esc(r.data.report_path)}</span></p>`);
    });
  },
};
