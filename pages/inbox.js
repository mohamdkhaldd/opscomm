// الإنبوكس (S08 fills Chatwoot). Link comes from setting inbox_url (demo: http://localhost:3000).
export default {
  async render(el, { C, settings }) {
    const url = settings.inbox_url || 'http://localhost:3000';
    const mobile = matchMedia('(max-width:820px)').matches;
    const reachable = await Promise.race([
      fetch(url, { mode: 'no-cors', cache: 'no-store' }).then(() => true, () => false),
      new Promise((r) => setTimeout(() => r(false), 3000)),
    ]);
    const open = `<a class="btn" href="${C.esc(url)}" target="_blank" rel="noopener">افتح في تاب جديد</a>`;
    if (!reachable) {
      el.innerHTML = C.pageHead('الإنبوكس', '', open)
        + `<div class="notice"><h3>الإنبوكس بيفتح من اللابتوب بس في الديمو</h3><p>افتح المنصة من لابتوب محمد، أو استخدم الزرار.</p></div>`;
      return;
    }
    el.innerHTML = C.pageHead('الإنبوكس', '', open) + `<iframe class="frame ${mobile ? 'full' : ''}" src="${C.esc(url)}" title="Chatwoot"></iframe>`;
  },
};
