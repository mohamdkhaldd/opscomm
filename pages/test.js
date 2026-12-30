// "Test" tab: run many test customers against the bot (dry run: nothing is sent or ordered) and report.
const GOVS = ['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'طنطا', 'الزقازيق', 'الإسماعيلية', 'السويس', 'بورسعيد', 'الفيوم', 'المنيا', 'أسيوط', 'سوهاج', 'أسوان', 'الغردقة'];
const BASE = ['السلام عليكم', 'اسعاركم ايه؟', 'ايه المنتجات اللي عندكم؟', 'عايز اعمل اوردر', 'اطلب ازاي؟', 'طرق الدفع ايه؟', 'ينفع ادفع فيزا؟', 'فين الاوردر بتاعي؟',
  'الاوردر اتأخر', 'ينفع الغي الاوردر؟', 'عايز اغير العنوان', 'المنتج وصلني بايظ', 'الاوردر ناقص حاجة', 'ينفع ارجع المنتج؟', 'عايز اكلم خدمة العملاء',
  'في عروض؟', 'عندكم كود خصم؟', 'الاسعار غالية اوي', 'عايز كمية جملة', 'بتعملوا هدايا؟', 'مواعيدكم ايه؟', 'عندكم فروع؟', 'التوصيل بياخد كام يوم؟',
  'انا زعلان جدا من الخدمة', 'شكرا', 'ممم طيب', 'عندكم موبايلات؟', 'prices please?', '3ayz a3mel order', 'ينفع استلم النهارده؟'];
const PER_PRODUCT = ['{p} بكام؟', '{p} متوفر؟', 'ايه مكونات {p}؟', 'صلاحية {p} قد ايه؟', 'عايز اطلب {p}'];

function suggest(names, n) {
  const byProduct = PER_PRODUCT.flatMap((t) => names.map((p) => t.replace('{p}', p)));
  const byGov = GOVS.map((g) => `الشحن لـ${g} كام؟`);
  const lists = [BASE, byProduct, byGov], out = new Set();
  for (let i = 0; out.size < n && lists.some((l) => i < l.length); i++) lists.forEach((l) => { if (i < l.length && out.size < n) out.add(l[i]); });
  const all = [...out];
  for (let i = 0; all.length < n; i++) all.push(all[i]);
  return all;
}

const secs = (r) => (r.done_at ? (new Date(r.done_at) - new Date(r.created_at)) / 1000 : null);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const COLS = 'id,status,result,created_at,done_at';

export async function testRun(el, ctx) {
  const { sb, C, isAdmin } = ctx;
  if (!isAdmin) { el.innerHTML = C.panel('Test', '<p class="muted">Only an owner or admin can run tests.</p>'); return; }
  const run = ctx.state.testRun || (ctx.state.testRun = { mode: 'all', count: 10, text: '', rows: [], busy: false, note: '' });
  if (!run.names) {
    const { data } = await sb.from('products').select('title,title_ar').limit(10);
    run.names = [...new Set((data || []).map((p) => p.title_ar || p.title).filter(Boolean))];
  }
  if (!run.text) run.text = suggest(run.names, run.count).join('\n');
  const counts = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  el.innerHTML = C.panel('Test the bot', `
    <p class="sub">Nothing is sent, no order is created and no one is notified. Each test uses your AI key. One reply takes about 20 seconds. Keep this page open.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
      <select class="input" id="mode"><option value="all" ${run.mode === 'all' ? 'selected' : ''}>All at the same moment</option><option value="waves" ${run.mode === 'waves' ? 'selected' : ''}>Waves of 10</option></select>
      <select class="input" id="count">${counts.map((n) => `<option ${n === run.count ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <button type="button" class="btn primary" id="start">Start</button><button type="button" class="btn" id="stop">Stop</button></div>
    <label class="sub" for="list">Suggested questions, one per line. Edit them as you like.</label>
    <textarea class="input" id="list" dir="rtl" rows="8" style="width:100%">${C.esc(run.text)}</textarea>`)
    + '<div id="report"></div>';
  const q = (id) => el.querySelector('#' + id);

  const report = () => {
    if (!el.isConnected) return;
    q('start').disabled = q('mode').disabled = q('count').disabled = q('list').disabled = run.busy;
    q('stop').disabled = !run.busy;
    if (!run.rows.length) { q('report').innerHTML = run.note ? C.panel('Report', `<p class="tone-bad">${C.esc(run.note)}</p>`) : ''; return; }
    const ok = run.rows.filter((r) => r.status === 'done' && (r.reply || r.handoff));
    const bad = run.rows.filter((r) => r.status === 'error' || r.status === 'lost' || (r.status === 'done' && !r.reply && !r.handoff));
    const times = ok.map((r) => r.secs).filter((s) => s != null);
    const stat = (t, v) => `<div style="min-width:110px"><div class="sub">${t}</div><b style="font-size:1.4em">${v}</b></div>`;
    q('report').innerHTML = C.panel(run.busy ? 'Running…' : 'Report', `
      <div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:12px">
        ${stat('Answered', `${ok.length} / ${run.total}`)}${stat('Handed to team', ok.filter((r) => r.handoff).length)}${stat('Failed or no reply', bad.length)}${stat('AI could not answer', ok.filter((r) => r.noAi).length)}
        ${stat(`Customer #${run.total} waited`, run.rows[run.total - 1]?.secs != null ? Math.round(run.rows[run.total - 1].secs) + 's' : '-')}${stat('Average time', times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) + 's' : '-')}${stat('Slowest', times.length ? Math.round(Math.max(...times)) + 's' : '-')}</div>
      ${run.note ? `<p class="tone-bad">${C.esc(run.note)}</p>` : ''}
      <button type="button" class="btn" id="csv">Download CSV</button>
      <div style="max-height:50vh;overflow:auto;margin-top:8px">${run.rows.map((r) => `<div style="border-bottom:1px solid rgba(128,128,128,.25);padding:8px 0">
        <div dir="auto"><b>${C.esc(r.q)}</b></div><div dir="auto" style="white-space:pre-wrap">${C.esc(r.reply || '')}</div>
        <div class="sub ${r.status === 'error' || r.status === 'lost' ? 'tone-bad' : ''}">${C.esc(r.status === 'waiting' ? 'Waiting…' : [r.secs != null && Math.round(r.secs) + 's', r.handoff && 'Handed off', r.noAi && 'AI could not answer', r.error, !r.reply && !r.handoff && !r.error && 'No reply'].filter(Boolean).join(' · '))}</div></div>`).join('')}</div>`);
    q('csv').onclick = () => {
      const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const lines = [['question', 'reply', 'seconds', 'handoff', 'error'], ...run.rows.map((r) => [r.q, r.reply, r.secs, r.handoff ? 'yes' : '', r.error])];
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map((l) => l.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
      a.download = 'bot-test.csv'; a.click(); URL.revokeObjectURL(a.href);
    };
  };

  const apply = (row, d) => {
    if (d.status !== 'done' && d.status !== 'error') return;
    const r = d.result || {};
    Object.assign(row, { status: d.status, reply: r.reply || '', handoff: !!r.handoff, noAi: r.label === 'ai_no_answer', error: r.error || '', secs: secs(d) });
  };
  const insert = (rows, runId) => sb.from('bot_tests')
    .insert(rows.map((r) => ({ session_id: crypto.randomUUID(), message: r.q, history: [], run_id: runId }))).select('id,message');
  const poll = async (runId, rows, limitMs) => {
    const end = Date.now() + limitMs;
    while (!run.stop && Date.now() < end && rows.some((r) => r.status === 'waiting')) {
      await wait(3000);
      const { data } = await sb.from('bot_tests').select(COLS).eq('run_id', runId);
      (data || []).forEach((d) => { const row = rows.find((r) => r.id === d.id); if (row) apply(row, d); });
      run.redraw();
    }
    rows.filter((r) => r.status === 'waiting').forEach((r) => { r.status = 'lost'; r.error = run.stop ? 'Stopped' : 'No answer in time'; });
  };

  const start = async () => {
    const lines = q('list').value.split('\n').map((s) => s.trim().slice(0, 1000)).filter(Boolean);
    if (!lines.length) return;
    const all = Array.from({ length: run.count }, (_, i) => ({ q: lines[i % lines.length], status: 'waiting' }));
    const runId = crypto.randomUUID();
    Object.assign(run, { busy: true, stop: false, note: '', total: all.length, rows: [] });
    run.redraw();
    // ids are matched by position: rows come back in the order they were inserted
    const send = async (batch) => {
      const ins = await insert(batch, runId);
      if (ins.error) { run.note = 'Could not send: ' + ins.error.message; run.stop = true; return false; }
      const ids = ins.data.map((d) => d.id).sort((a, b) => a - b);
      batch.forEach((r, i) => { r.id = ids[i]; run.rows.push(r); });
      run.redraw();
      return true;
    };
    const size = run.mode === 'waves' ? 10 : all.length;
    for (let i = 0; i < all.length && !run.stop; i += size) {
      const batch = all.slice(i, i + size);
      if (!(await send(batch))) break;
      await poll(runId, batch, 15 * 60000);
      if (!run.stop && !batch.some((r) => r.status === 'done')) { run.note = 'Stopped: no test in this group worked. The bot server may be off or the AI key hit its limit.'; run.stop = true; }
    }
    run.busy = false;
    run.redraw();
  };

  // while a run is on, this tab redraws from the same state after you come back to it
  run.redraw = report;
  q('mode').onchange = (e) => { run.mode = e.target.value; };
  q('count').onchange = (e) => { run.count = Number(e.target.value); run.text = suggest(run.names, run.count).join('\n'); q('list').value = run.text; };
  q('list').oninput = (e) => { run.text = e.target.value; };
  q('start').onclick = start;
  q('stop').onclick = () => { run.stop = true; };
  report();
}
