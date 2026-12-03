// Background: aurora along the bottom (CSS animation) + a soft spotlight that follows the mouse.
// Only two CSS variables change per frame, and only while the spotlight is still moving. Respects "reduce motion".
export function initWaves() {
  if (document.getElementById('bg')) return;
  const bg = document.createElement('div');
  bg.id = 'bg'; bg.setAttribute('aria-hidden', 'true');
  document.body.prepend(bg);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let x = 70, y = 20, tx = 70, ty = 20, raf = 0;
  const step = () => {
    x += (tx - x) * 0.08; y += (ty - y) * 0.08;
    bg.style.setProperty('--sx', x.toFixed(2) + '%'); bg.style.setProperty('--sy', y.toFixed(2) + '%');
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.05 ? requestAnimationFrame(step) : 0;
  };
  addEventListener('pointermove', (e) => {
    tx = (e.clientX / innerWidth) * 100; ty = (e.clientY / innerHeight) * 100;
    if (!raf) raf = requestAnimationFrame(step);
  }, { passive: true });
}
