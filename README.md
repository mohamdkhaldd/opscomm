# OpsComm platform site

Static site (GitHub Pages) for OpsComm. Login with Supabase Auth; all data is protected by Supabase RLS.

- Public repo: **never put a secret here** (only the publishable key in `config.js`).
- Look: `theme.css` + `components.js` + `waves.js` are fixed. Pages use them; do not restyle.
- Each system fills its page in `pages/<slug>.js` (`export default { async render(el, ctx) }`) and sets its status with `scripts/module-status.sh` in the project folder.
- Menu and page list live in `app.js` (`PAGES`); systems don't edit it.
