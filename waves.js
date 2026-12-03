// Background: faint grid + a deep-blue glow that slowly drifts toward the mouse (CSS in theme.css #bg).
// Only updates two CSS variables per frame; stops when the glow has caught up; respects "reduce motion".
export function initWaves() {
  if (document.getElementById('bg')) return;
  const bg = document.createElement('div');
  bg.id = 'bg'; bg.setAttribute('aria-hidden', 'true');
  document.body.prepend(bg);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let x = 22, y = 0, tx = 22, ty = 0, raf = 0;
  const step = () => {
    x += (tx - x) * 0.06; y += (ty - y) * 0.06;
    bg.style.setProperty('--mx', x.toFixed(2) + '%'); bg.style.setProperty('--my', y.toFixed(2) + '%');
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.05 ? requestAnimationFrame(step) : 0;
  };
  addEventListener('pointermove', (e) => {
    // glow follows the mouse loosely (stays near the top corner, never covers the content fully)
    tx = 5 + (e.clientX / innerWidth) * 60; ty = -10 + (e.clientY / innerHeight) * 50;
    if (!raf) raf = requestAnimationFrame(step);
  }, { passive: true });
}
