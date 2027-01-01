// Page "assistant": OpsComm AI. Questions about the brand's own numbers, in Arabic or English. A question waits in ai_questions, the n8n worker
// "MB - AI Worker" answers it from the same numbers as the dashboard. Each person sees only their own questions.
import { isAr } from '../i18n.js';
const TRY = isAr ? ['بعنا بكام امبارح؟', 'أكتر منتج اتباع الشهر ده', 'أكتر منتج اترجع الشهر اللي فات', 'أسوأ محافظة في آخر 90 يوم', 'فلوسنا اللي عند بوسطة كام؟', 'الإيراد الشهر ده مقارنة بالشهر اللي فات']
  : ['How much did we sell yesterday?', 'Best selling product this month', 'Most returned product last month', 'Worst governorate in the last 90 days', 'How much money is at Bosta?', 'Revenue this month compared to last month'];
export default {
  async render(el, { sb, C, page }) {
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
        <form id="f" style="display:flex;gap:8px"><input class="input" id="q" dir="auto" maxlength="500" autocomplete="off" aria-label="Your question" placeholder="Write your question"><button class="btn primary" id="go">Ask</button></form>
        <div class="msg sub" id="m"></div>`)
      + C.panel('Questions with no number yet', C.table({ rows: unk.data || [], empty: 'None', columns: [
        { label: 'Asked', html: (u) => C.esc(C.date(u.created_at)) }, { label: 'Question', html: (u) => `<span dir="auto">${C.esc(u.question)}</span>` }] }));
    const log = el.querySelector('#log'), q = el.querySelector('#q'), go = el.querySelector('#go');
    const draw = () => { log.innerHTML = chat.length ? chat.map(bubble).join('') : '<div class="empty">No questions yet</div>'; log.scrollTop = log.scrollHeight; };
    draw();
    const ask = async (text) => {
      text = text.trim(); if (!text || go.disabled) return;
      const m = { q: text }, history = chat.slice(-3).filter((c) => !c.bad).map((c) => ({ q: c.q, calls: c.calls }));
      chat.push(m); q.value = ''; go.disabled = true; draw();
      const fail = (t) => { m.a = t; m.bad = true; };
      try {
        const sent = await sb.rpc('ai_ask', { p_question: text, p_history: history });
        if (sent.error) fail('Not sent: ' + sent.error.message);
        for (let i = 0; i < 45 && !m.a; i++) {
          await new Promise((ok) => setTimeout(ok, 1500));
          const { data } = await sb.from('ai_questions').select('status,result').eq('id', sent.data).maybeSingle();
          if (data?.status === 'done') { m.a = data.result.answer; m.calls = data.result.calls; } else if (data?.status === 'error') fail('Something went wrong. Try again.');
        }
        if (!m.a) fail('No answer now. Try again in a minute.');
      } catch (e) { fail('Not sent: ' + e.message); }
      go.disabled = false; if (el.isConnected) { draw(); q.focus(); }
    };
    el.querySelector('#f').addEventListener('submit', (e) => { e.preventDefault(); ask(q.value); });
    el.querySelectorAll('[data-try]').forEach((b) => b.addEventListener('click', () => ask(TRY[Number(b.dataset.try)])));
  },
};
