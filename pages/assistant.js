// Page "assistant" (S21): ask about the business in Arabic. The question goes to n8n "S21 - Business Assistant" with the site login;
// the answer is built from the same numbers as the dashboard. Customers on WhatsApp, Messenger and Instagram cannot reach it.
const TRY = ['بعنا كام امبارح؟', 'أكتر منتج اترجع الشهر اللي فات', 'أسوأ محافظة في آخر 90 يوم', 'أحسن إعلان بالربح الشهر اللي فات', 'فلوسنا اللي عند بوسطة كام؟', 'الإيراد الشهر ده مقارنة بالشهر اللي فات'];
export default {
  async render(el, { sb, C, page, settings, isDemo }) {
    if (!isDemo) { el.innerHTML = C.pageHead(page.title, '', '', page.group) + C.comingSoon('The assistant is not available for your brand yet. Your numbers are on the Dashboard.'); return; }
    const url = settings.s21_webhook_url;
    const [old, unk] = await Promise.all([
      sb.from('s21_chats').select('id,question,answer,calls,created_at').order('id', { ascending: false }).limit(20),
      sb.from('s21_unknown_questions').select('question,created_at').eq('status', 'open').order('id', { ascending: false }).limit(10),
    ]);
    const chat = (old.data || []).reverse().map((c) => ({ q: c.question, a: c.answer, calls: c.calls, at: c.created_at }));
    const box = 'padding:10px 14px;border-radius:var(--r);max-width:min(620px,88%);white-space:pre-line;overflow-wrap:anywhere';
    const bubble = (m) => `<div style="display:flex;justify-content:flex-end;margin:12px 0 6px"><div dir="auto" style="${box};background:var(--soft)">${C.esc(m.q)}</div></div>
      <div style="display:flex"><div dir="auto" class="${m.bad ? 'tone-bad' : ''}" style="${box};border:1px solid var(--line)">${C.esc(m.a ?? '…')}</div></div>`;
    el.innerHTML = C.pageHead(page.title, 'Ask about orders, returns, revenue, profit, Bosta money, ads or the bot. Same numbers as the dashboard.', '<a class="btn" href="#/dashboard">Open the dashboard</a>', page.group)
      + C.panel('', `<div id="log" style="max-height:52vh;overflow:auto" aria-live="polite"></div>
        <div id="try" style="display:flex;gap:6px;flex-wrap:wrap;margin:12px 0">${TRY.map((t, i) => `<button class="btn" type="button" data-try="${i}" dir="auto">${C.esc(t)}</button>`).join('')}</div>
        <form id="f" style="display:flex;gap:8px"><input class="input" id="q" dir="auto" maxlength="500" autocomplete="off" aria-label="Your question" placeholder="اكتب سؤالك"><button class="btn primary" id="go">Ask</button></form>
        <div class="msg sub" id="m"></div>`)
      + C.panel('Questions with no number yet', C.table({ rows: unk.data || [], empty: 'None', columns: [
        { label: 'Asked', html: (u) => C.esc(C.date(u.created_at)) }, { label: 'Question', html: (u) => `<span dir="auto">${C.esc(u.question)}</span>` }] }));
    const log = el.querySelector('#log'), q = el.querySelector('#q'), go = el.querySelector('#go');
    const draw = () => { log.innerHTML = chat.length ? chat.map(bubble).join('') : '<div class="empty">No questions yet</div>'; log.scrollTop = log.scrollHeight; };
    draw();
    if (!url) { el.querySelector('#m').textContent = 'The assistant address is missing in Settings.'; go.disabled = true; return; }
    // the connection to the laptop can drop after the question arrived: the answer is saved, so read it from the database
    const saved = async (text, from, seconds) => {
      for (let i = 0; i < seconds / 2; i++) {
        await new Promise((ok) => setTimeout(ok, 2000));
        const { data } = await sb.from('s21_chats').select('answer,calls').eq('question', text).gte('created_at', from).order('id', { ascending: false }).limit(1);
        if (data && data[0]) return data[0];
      }
      return null;
    };
    const ask = async (text) => {
      text = text.trim(); if (!text || go.disabled) return;
      const m = { q: text }, history = chat.slice(-3).filter((c) => !c.bad).map((c) => ({ q: c.q, calls: c.calls }));
      const t0 = new Date(Date.now() - 5000).toISOString(); chat.push(m); q.value = ''; go.disabled = true; draw();
      try {
        const { data } = await sb.auth.getSession();
        const send = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}`, 'ngrok-skip-browser-warning': '1' }, body: JSON.stringify({ question: text, history }) });
        const r = await send().catch(() => null);
        const j = r ? await r.json() : (await saved(text, t0, 8)) || (await send().then((x) => x.json()).catch(() => saved(text, t0, 30)));
        if (!j) throw new Error('no answer');
        m.a = j.answer || 'حصلت مشكلة. جرّب تاني.'; m.calls = j.calls; m.bad = !!j.error || !j.answer;
      } catch { m.a = 'مش قادر أوصل للمساعد. اتأكد إن اللابتوب وأوبس كوم شغالين.'; m.bad = true; }
      go.disabled = false; draw(); q.focus();
    };
    el.querySelector('#f').addEventListener('submit', (e) => { e.preventDefault(); ask(q.value); });
    el.querySelectorAll('[data-try]').forEach((b) => b.addEventListener('click', () => ask(TRY[Number(b.dataset.try)])));
  },
};
