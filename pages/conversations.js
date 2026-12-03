// Page "conversations": filled by S04. Replace this file; keep the shape: export default { async render(el, ctx) }.
// ctx = { sb, C (components.js), user, isAdmin, modules, settings, page, state }. Use only C.* + theme.css.
export default {
  async render(el, { C, page }) {
    el.innerHTML = C.pageHead(page.title, '', '', page.group) + C.building('S04');
  },
};
