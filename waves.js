// Full-screen swirling background: the theme color and black (or white in light mode) mixing like smoke/liquid.
// The swirl bends around the mouse. Colors come from theme.css (--bg-a, --bg-b, --wave-1, --glow).
// WebGL, drawn at half resolution; pauses when the tab is hidden; one still frame with "reduce motion";
// falls back to the CSS gradient on #bg if WebGL is missing.
const FRAG = `
precision mediump float;
uniform vec2 res; uniform float t; uniform vec2 m; uniform float mp;
uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform float dark;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++){ v += a*n(p); p = r*p*2.02; a *= 0.5; } return v; }
void main(){
  float s = min(res.x, res.y);
  vec2 p = (gl_FragCoord.xy - 0.5*res) / s * 1.8;
  vec2 mm = (m - 0.5*res) / s * 1.8;
  vec2 d = p - mm; float dist = length(d);
  float ang = (1.6 + mp) * exp(-dist*dist*1.4);
  p = mm + mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * d;
  float tt = t * 0.06;
  vec2 q = vec2(fbm(p + vec2(0.0, tt)), fbm(p + vec2(5.2, 1.3) - tt));
  vec2 r = vec2(fbm(p + 3.5*q + vec2(1.7, 9.2) + 1.4*tt), fbm(p + 3.5*q + vec2(8.3, 2.8) - 1.2*tt));
  float f = fbm(p + 3.5*r);
  vec3 col = mix(c0, c1, clamp(f*f*2.4, 0.0, 1.0));
  col = mix(col, c2, clamp(length(q) * 0.75, 0.0, 1.0) * 0.55);
  col = mix(col, c0, clamp(r.y*r.y*1.4, 0.0, 1.0) * 0.55);
  col += c2 * 0.18 * exp(-dist*dist*3.0);
  col = mix(col, col*col*1.6, dark * 0.35);
  gl_FragColor = vec4(col, 1.0);
}`;
const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';

export function initWaves() {
  if (document.getElementById('bg')) return;
  const cv = document.createElement('canvas');
  cv.id = 'bg'; cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const gl = cv.getContext('webgl', { antialias: false, premultipliedAlpha: false, powerPreference: 'low-power' });
  if (!gl) return; // CSS gradient stays
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['res', 't', 'm', 'mp', 'c0', 'c1', 'c2', 'dark'].map((k) => [k, gl.getUniformLocation(pr, k)]));

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SCALE = 0.5;
  let W = 1, H = 1, t = Math.random() * 100, raf = 0, last = performance.now();
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, push: 0, tpush: 0 };

  const rgb = (v) => {
    const h = v.trim().replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16) || 0;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  const setColors = () => {
    const cs = getComputedStyle(document.documentElement);
    const dark = document.documentElement.dataset.theme === 'dark';
    gl.uniform3fv(u.c0, rgb(dark ? '#030305' : cs.getPropertyValue('--bg-a')));
    const lift = (v, k) => rgb(cs.getPropertyValue(v)).map((x) => (dark ? x : k + x * (1 - k)));
    gl.uniform3fv(u.c1, dark ? lift('--wave-1', 0) : lift('--glow', 0.35));
    gl.uniform3fv(u.c2, dark ? lift('--glow', 0) : lift('--wave-1', 0.2));
    gl.uniform1f(u.dark, dark ? 1 : 0);
  };
  const resize = () => {
    W = Math.max(1, Math.round(innerWidth * SCALE)); H = Math.max(1, Math.round(innerHeight * SCALE));
    cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); gl.uniform2f(u.res, W, H);
    if (reduce) frame(0);
  };
  function frame(dt) {
    t += dt;
    mouse.x += (mouse.tx - mouse.x) * 0.04; mouse.y += (mouse.ty - mouse.y) * 0.04;
    mouse.push += (mouse.tpush - mouse.push) * 0.05; mouse.tpush *= 0.96;
    gl.uniform1f(u.t, t); gl.uniform2f(u.m, mouse.x * W, (1 - mouse.y) * H); gl.uniform1f(u.mp, mouse.push);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function loop(now) { const dt = Math.min((now - last) / 1000, 0.05); last = now; frame(dt); raf = requestAnimationFrame(loop); }

  let px = null, py = null;
  addEventListener('pointermove', (e) => {
    mouse.tx = e.clientX / innerWidth; mouse.ty = e.clientY / innerHeight;
    if (px !== null) mouse.tpush = Math.min(3, mouse.tpush + Math.hypot(e.clientX - px, e.clientY - py) / 120);
    px = e.clientX; py = e.clientY;
  }, { passive: true });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (reduce) return;
    if (document.hidden) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(loop); }
  });
  new MutationObserver(() => { setColors(); if (reduce) frame(0); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });

  setColors(); resize();
  if (reduce) frame(0); else raf = requestAnimationFrame(loop);
}
