// Animated wave background that follows the mouse. Colors come from theme.css (--wave-1, --wave-2, --glow, --bg-a, --bg-b).
// Respects "reduce motion" (draws one still frame) and pauses when the tab is hidden.
export function initWaves() {
  if (document.getElementById('bg')) return;
  const cv = document.createElement('canvas');
  cv.id = 'bg';
  cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const g = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, colors = {}, t = 0, raf = 0;
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };

  const readColors = () => {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    colors = { a: v('--bg-a'), b: v('--bg-b'), w1: v('--wave-1'), w2: v('--wave-2'), glow: v('--glow'),
      dark: document.documentElement.dataset.theme === 'dark' };
  };
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduce) draw();
  };
  const alpha = (hex, a) => {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };

  // each layer: base height (0-1), amplitude, wavelength, speed, color key, opacity
  const layers = [
    [0.38, 60, 1.30, 0.18, 'w2', 0.55],
    [0.52, 50, 0.95, -0.24, 'w1', 0.50],
    [0.66, 40, 0.70, 0.32, 'w1', 0.40],
    [0.80, 30, 0.55, -0.40, 'w2', 0.35],
  ];

  function draw() {
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    // background: diagonal from near-black/white to the deep color
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, colors.a); bg.addColorStop(1, colors.b);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // soft glow that follows the mouse
    const gr = g.createRadialGradient(mouse.x * W, mouse.y * H, 0, mouse.x * W, mouse.y * H, Math.max(W, H) * 0.45);
    gr.addColorStop(0, alpha(colors.glow, colors.dark ? 0.28 : 0.18)); gr.addColorStop(1, alpha(colors.glow, 0));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // waves: the mouse lifts them and bends them toward the pointer
    const lift = (mouse.y - 0.5) * 0.12;
    layers.forEach(([base, amp, len, speed, key, op], i) => {
      const y0 = H * (base + lift * (1 + i * 0.3));
      const k = (Math.PI * 2) / (W * len);
      const a = amp * (0.7 + mouse.x * 0.8);
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W + 10; x += 10) {
        const pull = Math.exp(-(((x / W) - mouse.x) ** 2) / 0.04) * 26 * (i % 2 ? 1 : -1);
        const y = y0 + Math.sin(x * k + t * speed + i) * a + Math.sin(x * k * 2.3 - t * speed * 0.7) * a * 0.25 + pull;
        g.lineTo(x, y);
      }
      g.lineTo(W, H); g.closePath();
      const fill = g.createLinearGradient(0, y0 - amp, 0, H);
      fill.addColorStop(0, alpha(colors[key], op * (colors.dark ? 1 : 0.55)));
      fill.addColorStop(1, alpha(colors.dark ? '#000000' : colors[key], colors.dark ? 0.9 : op * 0.15));
      g.fillStyle = fill; g.fill();
    });
  }
  function loop() { t += 0.016; draw(); raf = requestAnimationFrame(loop); }

  addEventListener('pointermove', (e) => { mouse.tx = e.clientX / W; mouse.ty = e.clientY / H; }, { passive: true });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (reduce) return;
    if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(loop);
  });
  // repaint colors when theme / accent changes
  new MutationObserver(() => { readColors(); if (reduce) draw(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });

  readColors(); resize();
  if (reduce) draw(); else raf = requestAnimationFrame(loop);
}
