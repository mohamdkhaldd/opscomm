// MULTI-BRAND: brand team and connections. Reads are limited to the signed-in user's brand by RLS.
const KINDS = [
  ['shopify', 'Shopify'], ['bosta', 'Bosta'], ['whatsapp', 'WhatsApp'], ['messenger', 'Messenger'],
  ['instagram', 'Instagram'],
];
// fields each service asks for; the keys are checked by the brand-connect function and stored encrypted
const FORMS = {
  shopify: [['shop', 'store.myshopify.com']],
  whatsapp: [['phone_number_id', 'Phone number ID'], ['waba_id', 'WhatsApp Business Account ID'], ['app_id', 'Meta app ID'], ['app_secret', 'Meta app secret', 1], ['token', 'Access token', 1]],
  messenger: [['page_id', 'Page ID'], ['app_id', 'Meta app ID'], ['app_secret', 'Meta app secret', 1], ['token', 'Access token', 1]],
  instagram: [['page_id', 'ID of the Facebook page linked to Instagram'], ['app_id', 'Meta app ID'], ['app_secret', 'Meta app secret', 1], ['token', 'Access token', 1]],
  bosta: [['api_key', 'Bosta API key', 1]],
};
// a store that cannot use the one-click button: the brand's own Shopify app
const OWN_APP = [['shop', 'store.myshopify.com'], ['client_id', 'Client ID'], ['client_secret', 'Client secret', 1]];
const APP_STEPS = ['Open developers.facebook.com, My Apps, Create app, and choose your business. One app is enough for WhatsApp, Messenger and Instagram.',
  'App settings, Basic: copy the App ID and the App secret. Add a privacy policy link, then switch the app to Live.'];
const TOKEN = 'Open business.facebook.com, Settings, System users: add an admin system user and press Generate token. Choose your app, expiry Never, and these permissions:';
const HELP = {
  shopify: ['Press Connect, sign in to your store and accept. If Shopify does not allow the app on your store, use your own Shopify app below.'],
  own: ['Open dev.shopify.com with the account that owns the store, and create an app.', 'In the app version, add these access scopes, then release it:', '=read_products, read_inventory, read_orders, write_orders, write_draft_orders, read_customers, read_legal_policies, write_discounts, write_returns, write_inventory, read_locations',
    'Install the app on your store.', 'App settings: copy the Client ID and the Client secret here.'],
  whatsapp: [...APP_STEPS, 'Add WhatsApp to the app. In WhatsApp, API Setup: add your number, then copy the Phone number ID and the WhatsApp Business Account ID.',
    TOKEN, '=whatsapp_business_messaging, whatsapp_business_management', 'Give the system user full access to the app and to the WhatsApp account, then paste the token here. The rest is set automatically.',
    'Add a payment method in WhatsApp Manager. Without it, order confirmations and reminders are not sent.'],
  messenger: [...APP_STEPS, 'Add Messenger to the app. Give the system user full access to your page and to the app.', TOKEN, '=pages_messaging, pages_manage_metadata, pages_show_list, business_management', 'To answer comments too, add:', '=pages_manage_engagement, pages_read_engagement, pages_read_user_content',
    'Page ID: open your page, About, Page transparency.'],
  instagram: ['The Instagram account must be a professional account, linked to your Facebook page.', 'In the Instagram app: Settings, Messages, Connected tools: allow access to messages.', ...APP_STEPS,
    'Add Messenger to the app. Give the system user full access to your page and to the app.', TOKEN, '=instagram_basic, instagram_manage_messages, pages_messaging, pages_manage_metadata, pages_show_list, business_management', 'To answer comments too, add:', '=instagram_manage_comments, pages_read_engagement'],
  bosta: ['In Bosta: Settings, API Integration, request the API key and paste it here.'],
};
import { SUPABASE_URL } from '../config.js';
import { ordersFromCsv } from './order-file.js';
const DEMO = '00000000-0000-4000-a000-000000000001';
const ROLES = ['owner', 'admin', 'agent', 'viewer'];
const ERR = { not_allowed: 'No permission', bad_role: 'Unknown role', no_such_user: 'This e-mail has no account yet',
  owner_only: 'Only an owner can change owners', last_owner: 'The brand needs at least one owner' };

export default {
  async render(el, ctx) {
    const { sb, C, isAdmin } = ctx;
    const draw = async (note = '', tone = 'ok') => {
      const [ch, team] = await Promise.all([sb.from('brand_channels').select('kind,label,status'), sb.rpc('brand_team')]);
      if (ch.error || team.error) { el.innerHTML = C.errorBox('Cannot read the brand data', (ch.error || team.error).message); return; }
      const metaId = isAdmin ? (await sb.rpc('brand_meta_app')).data : null; // saved once, used by all three Meta channels
      const input = ([f, label, secret]) => `<input class="input" type="${secret ? 'password' : 'text'}" data-f="${f}" placeholder="${label}" autocomplete="off">`;
      const help = (k) => (HELP[k] ? `<details class="how"><summary>How to get these</summary><ol>${HELP[k].map((t) => (t[0] === '=' ? `<code>${t.slice(1)}</code>` : `<li>${t}</li>`)).join('')}</ol></details>` : '');
      const conn = KINDS.map(([k, name]) => {
        const c = ch.data.find((x) => x.kind === k && x.status !== 'disconnected');
        const state = !c ? C.status('Not connected', 'info') : c.status === 'connected' ? C.status('Connected', 'ok') : k === 'shopify' ? C.status('Connect again', 'bad') : C.status('Saved, not checked', 'wait');
        let act = '<span class="sub">Not available yet</span>';
        if (isAdmin && c && !(k === 'shopify' && c.status === 'reconnect')) act = (k === 'shopify' && c.status === 'connected' ? `<input type="hidden" data-f="shop" value="${C.esc(c.label)}"><button class="btn" data-connect="shopify">Update permissions</button> ` : '')
          + `<button class="btn" data-off="${k}">Disconnect</button>`;
        else if (isAdmin && FORMS[k]) {
          const meta = ['whatsapp', 'messenger', 'instagram'], saved = metaId && meta.includes(k) && ch.data.some((x) => meta.includes(x.kind) && x.status === 'connected');
          act = FORMS[k].filter(([f]) => !(saved && f.startsWith('app_'))).map(input).join(' ') + (saved ? `<div class="sub">Uses your saved Meta app: <span data-raw>${C.esc(metaId)}</span></div>` : '')
            + ` <button class="btn primary" data-connect="${k}">Connect</button>${help(k)}`;
          if (k === 'shopify') act += `<details class="how"><summary>Use my own Shopify app</summary><div class="own">${OWN_APP.map(input).join(' ')} <button class="btn primary" data-connect="own">Connect</button></div>${help('own')}</details>`;
        }
        const id = c && c.label && c.status === 'connected' ? `<div class="sub" data-raw>${C.esc(c.label)}</div>` : '';
        return `<div class="set-row"><div>${name}${id}</div><div>${state}</div><div>${act}</div></div>`;
      }).join('');
      const opts = (r) => ROLES.map((x) => `<option ${x === r ? 'selected' : ''}>${x}</option>`).join('');
      const rows = team.data.map((m) => `<div class="set-row" data-email="${C.esc(m.email)}"><div>${C.esc(m.email)}</div>
        <div><select class="input" ${isAdmin ? '' : 'disabled'}>${opts(m.role)}</select></div>
        <div>${isAdmin ? '<button class="btn primary" data-role>Save</button> <button class="btn" data-remove>Remove</button>' : ''}</div></div>`).join('');
      const add = isAdmin ? `<div class="set-row"><div><input class="input" id="ne" type="email" placeholder="E-mail of an existing account"></div>
        <div><select class="input" id="nr">${opts('agent')}</select></div><div><button class="btn primary" data-add>Add</button></div></div>` : '';
      el.innerHTML = `<div class="msg tone-${tone}">${C.esc(note)}</div>` + C.panel('Connections', conn) + C.panel('Team', rows + add);
      const mine0 = (await sb.from('brands').select('id')).data?.find((b) => b.id !== DEMO);
      if (isAdmin && mine0 && ch.data.some((x) => x.kind === 'bosta' && x.status === 'connected')) {
        const hook = await sb.rpc('brand_bosta_hook');
        if (hook.data) el.insertAdjacentHTML('beforeend', C.panel('Bosta status updates', `<p class="sub">In Bosta: Settings, API Integration, Webhook. Copy these three values. Statuses are also checked every 15 minutes.</p>
          <p>URL<br><code style="word-break:break-all">${C.esc(SUPABASE_URL)}/functions/v1/bosta-brand?b=${C.esc(mine0.id)}</code></p>
          <p>Header name<br><code>x-opscomm-bosta</code></p><p>Header value<br><code style="word-break:break-all">${C.esc(hook.data)}</code></p>`));
      }
      if (isAdmin && mine0 && ch.data.some((x) => ['whatsapp', 'messenger', 'instagram'].includes(x.kind) && x.status === 'connected')) {
        const hook = await sb.rpc('brand_meta_hook');
        if (hook.data) el.insertAdjacentHTML('beforeend', C.panel('Message webhook', `<p class="sub">Set automatically when you connect. If messages do not arrive, open your Meta app, Webhooks. Paste these two values and subscribe to "messages". The app must be Live.</p>
          <p>Callback URL<br><code style="word-break:break-all">${C.esc(SUPABASE_URL)}/functions/v1/meta-brand?b=${C.esc(mine0.id)}</code></p>
          <p>Verify token<br><code style="word-break:break-all">${C.esc(hook.data)}</code></p>`));
      }
      if (isAdmin && mine0) {
        const has = (await sb.rpc('brand_has_ai_key')).data;
        el.insertAdjacentHTML('beforeend', C.panel('AI key', `<p class="sub">Your own Google Gemini API key (from aistudio.google.com). The bot's replies to your customers are billed to it. ${has ? 'A key is saved.' : 'No key saved: the platform key is used.'}</p>
          <div class="set-row"><div><input class="input" type="password" id="ak" placeholder="Gemini API key" autocomplete="off"></div><div class="sub" id="ks"></div><div><button class="btn primary" data-aikey>Save</button>${has ? ' <button class="btn" data-aikey-off>Remove</button>' : ''}</div></div>`));
        el.insertAdjacentHTML('beforeend', C.panel('Old orders', `<p class="sub">In Shopify: Orders, Export, All orders, Plain CSV file. Upload the file here so the bot knows orders from before you connected. Orders already here are not changed.</p>
          <div class="set-row"><div><input class="input" type="file" id="of" accept=".csv"></div><div class="sub" id="os"></div><div><button class="btn primary" data-import>Upload</button></div></div>`));
      }
      const mine = (await sb.from('brands').select('id,name')).data?.find((b) => b.id !== DEMO);
      if (mine && team.data.some((m) => m.email === ctx.user.email && m.role === 'owner')) {
        el.insertAdjacentHTML('beforeend', C.panel('Delete brand', `<p class="sub">Deletes "${C.esc(mine.name)}" and all its data. This cannot be undone.</p>
          <div class="set-row"><div><input class="input" id="dn" placeholder="Type the brand name" autocomplete="off"></div><div></div><div><button class="btn" data-delete>Delete brand</button></div></div>`));
      }
    };
    const member = async (email, role) => {
      const { data, error } = await sb.rpc('brand_member_set', { p_email: email, p_role: role });
      const ok = !error && data === 'ok';
      await draw(ok ? 'Saved' : 'Not saved: ' + (error?.message || ERR[data] || data), ok ? 'ok' : 'bad');
    };
    const call = async (fn, args) => {
      const { error } = await sb.rpc(fn, args);
      await draw(error ? 'Not saved: ' + error.message : 'Saved', error ? 'bad' : 'ok');
    };
    el.addEventListener('click', async (e) => {
      const t = e.target, row = t.closest('.set-row');
      if (t.dataset.connect === 'shopify') {
        t.disabled = true;
        const { data, error } = await sb.functions.invoke('shopify-oauth', { body: { action: 'start', shop: row.querySelector('[data-f]').value } });
        if (data?.url) return location.assign(data.url);
        const why = error && ((await error.context?.json?.().catch(() => null))?.error || error.message);
        await draw('Not connected: ' + (why || 'try again'), 'bad');
      } else if (t.hasAttribute('data-connect')) {
        t.disabled = true;
        const own = t.dataset.connect === 'own', from = own ? t.closest('.own') : row;
        const values = Object.fromEntries([...from.querySelectorAll('[data-f]')].map((i) => [i.dataset.f, i.value]));
        const { data, error } = await sb.functions.invoke('brand-connect', { body: { kind: own ? 'shopify' : t.dataset.connect, values } });
        let why = data?.error;
        if (error) why = (await error.context?.json?.().catch(() => null))?.error || error.message;
        await draw(why ? 'Not connected: ' + why : data?.warning ? 'Connected, but the automatic setup was not complete: ' + data.warning : 'Connected', why || data?.warning ? 'bad' : 'ok');
      } else if (t.hasAttribute('data-aikey')) {
        const key = el.querySelector('#ak').value.trim(), out = el.querySelector('#ks');
        if (!key) { out.textContent = 'Paste the key first'; return; }
        const test = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': key } }).catch(() => null);
        if (!test?.ok) { out.textContent = 'Google did not accept this key'; return; }
        await call('brand_set_ai_key', { p_key: key });
      } else if (t.hasAttribute('data-aikey-off')) await call('brand_set_ai_key', { p_key: '' });
      else if (t.hasAttribute('data-import')) {
        const file = el.querySelector('#of').files[0], out = el.querySelector('#os');
        if (!file) { out.textContent = 'Choose the CSV file first'; return; }
        t.disabled = true;
        const sum = { added: 0, skipped: 0, failed: 0 };
        let why = '';
        try {
          const orders = ordersFromCsv(await file.text());
          for (let i = 0; i < orders.length; i += 100) {
            out.textContent = `Uploading ${i} of ${orders.length}...`;
            const { data, error } = await sb.rpc('brand_import_orders', { p_orders: orders.slice(i, i + 100) });
            if (error) throw error;
            for (const k of Object.keys(sum)) sum[k] += data[k];
            why ||= data.error || '';
          }
          out.textContent = `Added ${sum.added}, already here ${sum.skipped}, failed ${sum.failed}. ${why}`;
        } catch (err) { out.textContent = `Stopped: ${err.message}. Added so far: ${sum.added}.`; }
        t.disabled = false;
      } else if (t.hasAttribute('data-delete')) {
        const { error } = await sb.rpc('brand_delete', { p_confirm: el.querySelector('#dn').value });
        if (error) await draw('Not deleted: ' + error.message, 'bad');
        else { history.replaceState(null, '', location.pathname); location.reload(); }
      } else if (t.hasAttribute('data-off')) {
        if (t.dataset.off !== 'shopify') await call('brand_disconnect', { p_kind: t.dataset.off });
        else if (confirm('Disconnect Shopify? Your products are removed from here and the bot stops. They come back when you connect again.')) {
          const { error } = await sb.rpc('brand_disconnect', { p_kind: 'shopify' });
          await (error ? draw(error.message, 'bad') : draw('Shopify is disconnected. The products were removed and the bot is off.'));
        }
      }
      else if (t.hasAttribute('data-role')) await member(row.dataset.email, row.querySelector('select').value);
      else if (t.hasAttribute('data-remove') && confirm('Remove ' + row.dataset.email + '?')) await member(row.dataset.email, null);
      else if (t.hasAttribute('data-add')) await member(el.querySelector('#ne').value, el.querySelector('#nr').value);
    });
    // back from Shopify's consent page: finish with the signed-in user
    const back = new URLSearchParams(location.search).get('shopify');
    if (!back) return draw();
    history.replaceState(null, '', location.pathname + '#/brand');
    const { data, error } = await sb.functions.invoke('shopify-oauth', { body: { action: 'finish', query: back } });
    const why = error && ((await error.context?.json?.().catch(() => null))?.error || error.message);
    if (why) await draw('Not connected: ' + why, 'bad');
    else await draw(data.failed?.length ? 'Connected, but Shopify refused some updates: ' + data.failed.join(', ') : 'Connected', data.failed?.length ? 'bad' : 'ok');
  },
};
