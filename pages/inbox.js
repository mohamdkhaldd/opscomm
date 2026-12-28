// Inbox (S08): Chatwoot in a frame + weekly complaints. Link comes from setting inbox_url.
export default {
  async render(el, { sb, C, settings, page }) {
    // a brand with an empty inbox_url has no inbox yet: never show another brand's inbox
    if (settings.inbox_url === '') {
      el.innerHTML = C.pageHead('Inbox', '', '', page.group) + C.panel('No inbox yet', '<p>This brand has no inbox connected.</p>');
      return;
    }
    const url = settings.inbox_url || 'http://localhost:3000';
    const mobile = matchMedia('(max-width:820px)').matches;
    const open = `<a class="btn" href="${C.esc(url)}" target="_blank" rel="noopener">Open in new tab</a>`;
    // Chrome asks once to let this site reach apps on this device; without it the frame stays empty.
    let blocked = mobile && url.includes('localhost');
    for (const name of ['loopback-network', 'local-network-access']) {
      try { blocked = blocked || (await navigator.permissions.query({ name })).state === 'denied'; break; } catch {}
    }
    const frame = blocked
      ? C.panel('Open the inbox in a new tab', '<p>The inbox runs on the laptop. This browser cannot show it inside the page. Use the button above on the laptop.</p>')
      : `<iframe class="frame" allow="local-network-access; loopback-network; clipboard-write" src="${C.esc(url)}" title="Chatwoot"></iframe>
         <p class="muted">Empty box? Allow "access to apps on this device" when the browser asks, or open in a new tab.</p>`;
    const { data, error } = await sb.from('v_complaints_weekly').select('*').order('week', { ascending: false }).order('total', { ascending: false }).limit(20);
    const table = error ? C.errorBox('Complaints did not load', error.message) : C.table({
      columns: [{ key: 'week', label: 'Week' }, { key: 'type', label: 'Type' }, { key: 'product', label: 'Product' },
        { key: 'governorate', label: 'Governorate', hideMobile: true }, { key: 'total', label: 'Count', num: true }],
      rows: data, empty: 'No complaints yet',
    });
    el.innerHTML = C.pageHead('Inbox', '', open, page.group) + frame + C.panel('Complaints by week', table);
  },
};
