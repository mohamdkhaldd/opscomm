// Page "retention": filled by S12 وS09. Replace this file; keep the shape: export default { async render(el, ctx) }.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
export default {
  async render(el, { C, page }) {
    el.innerHTML = C.pageHead(page.title) + C.building('S12 وS09');
  },
};
