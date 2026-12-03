// Inbox (S08 fills Chatwoot). Link comes from setting inbox_url (demo: http://localhost:3000).
export default {
  async render(el, { C, settings, page }) {
    const url = settings.inbox_url || 'http://localhost:3000';
    const mobile = matchMedia('(max-width:820px)').matches;
    const reachable = await Promise.race([
      fetch(url, { mode: 'no-cors', cache: 'no-store' }).then(() => true, () => false),
      new Promise((r) => setTimeout(() => r(false), 3000)),
    ]);
    const open = `<a class="btn" href="${C.esc(url)}" target="_blank" rel="noopener">Open in new tab</a>`;
    if (!reachable) {
      el.innerHTML = C.pageHead('Inbox', '', open, page.group)
        + C.notBuilt('5', 'S08').replace('Not built yet', 'Opens on the laptop only').replace(/This page arrives.*?<\/p>/, 'In the demo the inbox runs on Mohamed\'s laptop. Open OpsComm there, or use the button.</p>');
      return;
    }
    el.innerHTML = C.pageHead('Inbox', '', open, page.group) + `<iframe class="frame ${mobile ? 'full' : ''}" src="${C.esc(url)}" title="Chatwoot"></iframe>`;
  },
};
