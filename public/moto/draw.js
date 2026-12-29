// Carrot Moto pictures: a vegetable garden seen from the side. Reads the ride, never changes it.
// World units are metres with y up; the canvas is scaled to match, so every size below is in metres.
import { clearance, headOf, SIZE } from './physics.js';

const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const C = { soil: '#4a2d1c', soilDeep: '#3d2417', top: '#2c190f', rim: '#6e4527', grass: '#6aa132', grassDark: '#477a22', carrot: '#f2811d', carrotDark: '#cf5f12', leaf: '#4f9a2b',
  tyre: '#231a16', rimMetal: '#e9dcc0', frame: '#c5283d', frameDark: '#8f1a2c', metal: '#5b5a5e', cream: '#fbf1d9' };
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

export function inAir(polys, x, y) {
  let odd = false;
  for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], [bx, by] = p[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}

// ---- everything about a level that never changes is worked out once
export function buildScene(world) {
  const { polys } = world.level, R = rng(7), xs = polys[0].map(p => p[0]), ys = polys[0].map(p => p[1]);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }, FAR = 80;
  const soil = new Path2D(); soil.rect(box.x0 - FAR, box.y0 - FAR, box.x1 - box.x0 + 2 * FAR, box.y1 - box.y0 + 2 * FAR);
  const edge = new Path2D(), dark = new Path2D(), tufts = [];
  for (const p of polys) {
    const N = p.length;
    p.forEach(([x, y], i) => { for (const path of [soil, edge]) i ? path.lineTo(x, y) : path.moveTo(x, y); });
    soil.closePath(); edge.closePath();
    // which side of the outline is soil? then a band of dark topsoil on that side, its thickness wobbling as if brushed on
    let area = 0; for (let i = 0; i < N; i++) { const a = p[i], b = p[(i + 1) % N]; area += a[0] * b[1] - b[0] * a[1]; }
    const out = (area > 0 ? 1 : -1) * (p === polys[0] ? 1 : -1);
    const normal = i => { const a = p[(i + N - 1) % N], b = p[(i + 1) % N], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l * out, -dx / l * out]; };
    const inner = p.map(([x, y], i) => { const [nx, ny] = normal(i), d = 0.42 + 0.14 * sin(x * 1.7 + y) + 0.1 * sin(x * 4.1 - y * 3); return [x + nx * d, y + ny * d]; });
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N; dark.moveTo(...p[i]); dark.lineTo(...p[j]); dark.lineTo(...inner[j]); dark.lineTo(...inner[i]); dark.closePath();
      // grass wherever the soil faces the sky
      const [ax, ay] = p[i], [bx, by] = p[j], len = Math.hypot(bx - ax, by - ay), up = (bx - ax) / len * out;
      if (up < 0.45) continue;
      for (let d = 0; d < len; d += 0.13) {
        const t = d / len, h = 0.1 + 0.16 * R() * R() + 0.05 * sin((ax + d) * 0.9), lean = (R() - 0.5) * 0.14;
        tufts.push([ax + (bx - ax) * t, ay + (by - ay) * t, lean, h, R() < 0.4]);
      }
    }
  }
  // grass is kept in 12 m bundles so only what is on screen gets drawn
  const grass = new Map();
  for (const [x, y, lean, h, light] of tufts) {
    const k = Math.floor(x / 12); let g = grass.get(k); if (!g) grass.set(k, g = [new Path2D(), new Path2D()]);
    const q = g[light ? 1 : 0]; q.moveTo(x - 0.035, y - 0.04); q.quadraticCurveTo(x, y + h * 0.6, x + lean, y + h); q.quadraticCurveTo(x + 0.03, y + h * 0.5, x + 0.045, y - 0.04); q.closePath();
  }
  // what lies buried: pebbles, roots and other people's dinner
  const buried = [], kinds = ['pebble', 'pebble', 'pebble', 'beet', 'potato', 'turnip', 'root', 'worm', 'potato'];
  for (let n = 0; n < 6000 && buried.length < 900; n++) {
    const x = box.x0 - 14 + R() * (box.x1 - box.x0 + 28), y = box.y0 - 12 + R() * (box.y1 - box.y0 + 24);
    if (inAir(polys, x, y)) continue;
    const kind = kinds[Math.floor(R() * kinds.length)], size = kind === 'pebble' ? 0.08 + R() * 0.16 : 0.32 + R() * 0.3;
    if (clearance(world, x, y) < size * 1.7 + 0.5 || buried.some(b => (b.x - x) ** 2 + (b.y - y) ** 2 < (0.55 + size + b.size) ** 2)) continue;
    buried.push({ x, y, kind, size, a: (R() - 0.5) * 1.4, s: R() });
  }
  return { world, box, soil, edge, dark, grass, buried };
}

const BURIED = {
  pebble(c, z, s) { c.fillStyle = s < 0.5 ? '#7d6a58' : '#93806b'; c.beginPath(); c.ellipse(0, 0, z, z * 0.7, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,240,210,.22)'; c.beginPath(); c.ellipse(-z * 0.25, z * 0.22, z * 0.45, z * 0.22, 0.3, 0, TAU); c.fill(); },
  potato(c, z) { c.fillStyle = '#b08a4e'; c.beginPath(); c.ellipse(0, 0, z, z * 0.66, 0.2, 0, TAU); c.fill(); c.fillStyle = '#c9a565'; c.beginPath(); c.ellipse(-z * 0.18, z * 0.16, z * 0.66, z * 0.36, 0.2, 0, TAU); c.fill(); c.fillStyle = '#7a5b2e'; for (const [x, y] of [[0.4, 0.1], [-0.3, -0.2], [0.05, 0.3]]) { c.beginPath(); c.ellipse(x * z, y * z, z * 0.08, z * 0.045, 0.4, 0, TAU); c.fill(); } },
  beet(c, z) { bulb(c, z, '#8e2450', '#b23a68'); },
  turnip(c, z) { bulb(c, z, '#e6d9c8', '#b45aa0'); },
  root(c, z) { c.strokeStyle = '#8a6240'; c.lineCap = 'round'; c.lineWidth = 0.06; c.beginPath(); c.moveTo(0, z * 1.4); c.bezierCurveTo(-z * 0.6, z * 0.5, z * 0.6, -z * 0.2, 0, -z * 1.3); c.moveTo(z * 0.1, z * 0.2); c.quadraticCurveTo(z * 0.6, 0, z * 0.8, -z * 0.6); c.moveTo(-z * 0.1, z * 0.6); c.quadraticCurveTo(-z * 0.7, z * 0.4, -z * 0.9, -z * 0.2); c.stroke(); },
  worm(c, z) { c.lineCap = 'round'; c.strokeStyle = '#d98a86'; c.lineWidth = 0.13; c.beginPath(); c.moveTo(-z, 0); c.bezierCurveTo(-z * 0.4, z * 0.7, z * 0.2, -z * 0.7, z, z * 0.15); c.stroke(); c.fillStyle = '#2a1710'; c.beginPath(); c.arc(z * 0.98, z * 0.2, 0.025, 0, TAU); c.fill(); },
};
function bulb(c, z, low, high) {
  const shape = () => { c.beginPath(); c.moveTo(0, z * 0.75); c.bezierCurveTo(z * 1.05, z * 0.85, z * 0.95, -z * 0.45, 0, -z * 1.5); c.bezierCurveTo(-z * 0.95, -z * 0.45, -z * 1.05, z * 0.85, 0, z * 0.75); };
  c.fillStyle = low; shape(); c.fill();
  c.fillStyle = high; c.beginPath(); c.moveTo(-z * 0.74, z * 0.3); c.quadraticCurveTo(0, z * 0.05, z * 0.74, z * 0.3); c.quadraticCurveTo(z * 0.55, z * 0.8, 0, z * 0.75); c.quadraticCurveTo(-z * 0.55, z * 0.8, -z * 0.74, z * 0.3); c.fill();
  c.strokeStyle = C.leaf; c.lineWidth = z * 0.16; c.lineCap = 'round'; for (const k of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(0, z * 0.72); c.quadraticCurveTo(k * z * 0.3, z * 1.1, k * z, z * 1.35); c.stroke(); }
}

// ---- the far garden, in layers that slide at their own speeds
const LAYERS = [
  { k: 0.06, base: 0.50, amp: 0.05, fill: '#b9d6c4', f: [0.0021, 0.0053] },
  { k: 0.12, base: 0.40, amp: 0.05, fill: '#93c09a', f: [0.0032, 0.0071], rows: '#83b28b' },
  { k: 0.22, base: 0.28, amp: 0.045, fill: '#6fa765', f: [0.0041, 0.0093], rows: '#5e9755', poles: true },
];
const ridge = (L, x) => sin(x * L.f[0] + L.k * 40) + 0.5 * sin(x * L.f[1] + L.k * 90);
function backdrop(c, W, H, cam, S, t) {
  const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#7cc4d8'); sky.addColorStop(0.55, '#fde9bd'); sky.addColorStop(1, '#ffd79a');
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  const u = Math.min(W, H), sx = W * 0.72, sy = H * 0.24;
  c.fillStyle = 'rgba(255,248,214,.35)'; c.beginPath(); c.arc(sx, sy, u * 0.15, 0, TAU); c.fill();
  c.fillStyle = '#fff6cf'; c.beginPath(); c.arc(sx, sy, u * 0.09, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,.75)';
  for (let i = 0; i < 5; i++) {
    const span = W + 400, x = ((((i * 397 - cam.x * S * 0.04 + t * 5) % span) + span) % span) - 200, y = H * (0.1 + 0.075 * ((i * 3) % 5)), z = u * (0.05 + 0.014 * (i % 3));
    c.beginPath(); c.ellipse(x, y, z * 1.9, z * 0.42, 0, 0, TAU); c.ellipse(x - z * 0.5, y - z * 0.32, z * 0.75, z * 0.55, 0, 0, TAU); c.ellipse(x + z * 0.55, y - z * 0.25, z * 0.6, z * 0.42, 0, 0, TAU); c.fill();
  }
  for (const L of LAYERS) {
    const off = cam.x * S * L.k, y0 = H * (1 - L.base) + cam.y * S * L.k * 0.5, A = H * L.amp;
    c.fillStyle = L.fill; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 24; x += 24) c.lineTo(x, y0 - A * ridge(L, x + off));
    c.lineTo(W, H); c.fill();
    if (L.rows) {
      c.strokeStyle = L.rows; c.lineWidth = Math.max(2, u * 0.006);
      for (let r = 1; r < 8; r++) { c.beginPath(); for (let x = 0; x <= W + 24; x += 24) { const y = y0 - A * ridge(L, x + off) * (1 - r * 0.06) + r * r * u * 0.0085 + r * u * 0.018; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
    }
    if (L.poles) {      // bean poles with climbing beans
      const gap = u * 0.34, first = Math.floor(off / gap);
      for (let i = first; i < first + W / gap + 2; i++) {
        const wx = i * gap + (i * 53 % 17) * 3, x = wx - off, y = y0 - A * ridge(L, wx) + 6, h = u * (0.1 + 0.03 * ((i * 7 % 5 + 5) % 5) / 5);
        c.strokeStyle = '#7b5a35'; c.lineWidth = u * 0.006; c.beginPath(); c.moveTo(x - h * 0.28, y); c.lineTo(x + h * 0.06, y - h); c.moveTo(x + h * 0.28, y); c.lineTo(x - h * 0.06, y - h); c.stroke();
        c.fillStyle = '#4a8a3f'; for (let q = 0; q < 6; q++) { const g = q / 6, s = q % 2 ? 1 : -1; c.beginPath(); c.ellipse(x + s * h * 0.26 * (1 - g), y - h * g * 0.92, h * 0.12, h * 0.085, s * 0.5, 0, TAU); c.fill(); }
      }
    }
  }
}

// ---- things to eat, avoid and reach
function apple(c, o, t, i) {
  const y = o.y + 0.06 * sin(t * 2.4 + i * 1.7); c.save(); c.translate(o.x, y); c.rotate(0.08 * sin(t * 1.9 + i));
  const g = !!o.gravity;
  c.fillStyle = g ? '#3f63c8' : '#d8232f'; c.beginPath(); c.moveTo(0, 0.26); c.bezierCurveTo(0.2, 0.42, 0.44, 0.28, 0.4, -0.02); c.bezierCurveTo(0.36, -0.32, 0.16, -0.44, 0, -0.35); c.bezierCurveTo(-0.16, -0.44, -0.36, -0.32, -0.4, -0.02); c.bezierCurveTo(-0.44, 0.28, -0.2, 0.42, 0, 0.26); c.fill();
  c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(-0.2, 0.12, 0.07, 0.12, 0.5, 0, TAU); c.fill();
  c.strokeStyle = '#5b3a1e'; c.lineWidth = 0.05; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0.24); c.quadraticCurveTo(0.02, 0.38, 0.08, 0.46); c.stroke();
  c.fillStyle = C.leaf; c.beginPath(); c.ellipse(0.2, 0.42, 0.14, 0.065, 0.35, 0, TAU); c.fill();
  if (g) { c.rotate({ up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 }[o.gravity]); c.strokeStyle = '#fff'; c.lineWidth = 0.075; c.lineJoin = 'round'; c.beginPath(); c.moveTo(0, -0.18); c.lineTo(0, 0.14); c.moveTo(-0.13, 0.02); c.lineTo(0, 0.15); c.lineTo(0.13, 0.02); c.stroke(); }
  c.restore();
}
function burr(c, o, t, i) {
  c.save(); c.translate(o.x, o.y); c.save(); c.rotate(t * 0.7 + i);
  c.fillStyle = '#5a2a63'; c.beginPath(); for (let k = 0; k < 28; k++) { const r = k % 2 ? 0.27 : 0.46, a = k / 28 * TAU; c.lineTo(cos(a) * r, sin(a) * r); } c.fill();
  c.fillStyle = '#7d3c88'; c.beginPath(); c.arc(0, 0, 0.27, 0, TAU); c.fill(); c.restore();
  c.fillStyle = '#fff'; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 0.1, 0.03, 0.075, 0, TAU); c.fill(); }
  c.fillStyle = '#1d0f1f'; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 0.09, 0.015, 0.035, 0, TAU); c.fill(); }
  c.strokeStyle = '#1d0f1f'; c.lineWidth = 0.04; c.lineCap = 'round'; c.beginPath(); c.moveTo(-0.19, 0.14); c.lineTo(-0.04, 0.08); c.moveTo(0.19, 0.14); c.lineTo(0.04, 0.08); c.moveTo(-0.08, -0.12); c.lineTo(0.08, -0.12); c.stroke();
  c.restore();
}
function sunflower(c, o, t, open) {      // a shut bud until the last apple is eaten, then it opens
  c.save(); c.translate(o.x, o.y); c.rotate(0.06 * sin(t * 1.6));
  c.strokeStyle = C.grassDark; c.lineWidth = 0.09; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -0.1); c.quadraticCurveTo(0.08, -0.4, 0, -0.75); c.stroke();
  c.fillStyle = C.leaf; c.beginPath(); c.ellipse(0.2, -0.5, 0.2, 0.08, 0.5, 0, TAU); c.fill();
  const r = 0.2 + 0.24 * open;
  c.fillStyle = open > 0.5 ? '#f7b916' : '#8fae3c'; for (let k = 0; k < 14; k++) { c.save(); c.rotate(k / 14 * TAU + open * 0.6); c.beginPath(); c.ellipse(r * 0.72, 0, r * 0.46, 0.085, 0, 0, TAU); c.fill(); c.restore(); }
  c.fillStyle = open > 0.5 ? '#6b3d17' : '#5f8a2c'; c.beginPath(); c.arc(0, 0, 0.13 + 0.07 * open, 0, TAU); c.fill();
  if (open > 0.5) { c.fillStyle = '#2a1408'; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 0.065, 0.03, 0.025, 0, TAU); c.fill(); } c.strokeStyle = '#2a1408'; c.lineWidth = 0.025; c.beginPath(); c.arc(0, 0.0, 0.08, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
  c.restore();
}

// ---- the bike and its rider
function wheel(c, w) {
  c.save(); c.translate(w.x, w.y); c.rotate(w.a);
  c.fillStyle = C.tyre; c.beginPath(); c.arc(0, 0, SIZE.WHEEL_R, 0, TAU); c.fill();
  c.strokeStyle = '#46362d'; c.lineWidth = 0.035; c.beginPath(); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; c.moveTo(cos(a) * 0.335, sin(a) * 0.335); c.lineTo(cos(a) * 0.39, sin(a) * 0.39); } c.stroke();
  c.strokeStyle = C.rimMetal; c.lineWidth = 0.045; c.beginPath(); c.arc(0, 0, 0.29, 0, TAU); c.stroke();
  c.lineWidth = 0.02; c.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; c.moveTo(0, 0); c.lineTo(cos(a) * 0.28, sin(a) * 0.28); } c.stroke();
  c.fillStyle = C.carrot; c.beginPath(); c.arc(0.17, 0, 0.045, 0, TAU); c.fill();      // a dab of paint, so you can read the spin
  c.fillStyle = C.rimMetal; c.beginPath(); c.arc(0, 0, 0.065, 0, TAU); c.fill(); c.restore();
}
function limb(c, ax, ay, bx, by, len, bend, width, colour) {      // two bones from a to b
  const dx = bx - ax, dy = by - ay, d = Math.min(Math.hypot(dx, dy), len * 1.98) || 0.01, h = Math.sqrt(Math.max(0, len * len - d * d / 4)) * bend;
  c.strokeStyle = colour; c.lineWidth = width; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + dx / 2 - dy / d * h, ay + dy / 2 + dx / d * h); c.lineTo(bx, by); c.stroke();
}
function carrot(c, hip, head, look, wind, wide) {
  const dx = head.x - hip.x, dy = head.y - hip.y, L = Math.hypot(dx, dy) + 0.12;
  c.save(); c.translate(head.x, head.y); c.rotate(Math.atan2(dy, dx) - Math.PI / 2);
  for (let k = -2; k <= 2; k++) {      // the crown trails in the wind
    c.strokeStyle = k % 2 ? '#3f7f22' : C.leaf; c.lineWidth = 0.075; c.lineCap = 'round'; const tip = k * 0.13 + wind * (0.75 + 0.1 * Math.abs(k));
    c.beginPath(); c.moveTo(k * 0.035, 0.2); c.quadraticCurveTo(k * 0.08 + wind * 0.15, 0.42, tip, 0.62 - Math.abs(k) * 0.07 - Math.abs(wind) * 0.12); c.stroke();
  }
  const body = () => { c.beginPath(); c.moveTo(-0.24, 0.02); c.bezierCurveTo(-0.25, 0.3, 0.25, 0.3, 0.24, 0.02); c.bezierCurveTo(0.23, -0.4, 0.14, -L * 0.8, 0.05, -L); c.quadraticCurveTo(0, -L - 0.05, -0.05, -L); c.bezierCurveTo(-0.14, -L * 0.8, -0.23, -0.4, -0.24, 0.02); };
  c.fillStyle = C.carrot; body(); c.fill();
  c.save(); body(); c.clip(); c.fillStyle = C.carrotDark; c.beginPath(); c.ellipse(-0.3 * look, -L * 0.45, 0.19, L * 0.75, 0, 0, TAU); c.fill(); c.restore();
  c.strokeStyle = C.carrotDark; c.lineWidth = 0.022; c.beginPath(); for (const [x, y, w] of [[-0.1, -0.3, 0.12], [0.05, -0.44, 0.1], [-0.09, -0.6, 0.1]]) { c.moveTo(x, y); c.lineTo(x + w, y - 0.015); } c.stroke();
  const ex = 0.07 * look;
  c.fillStyle = '#fff'; for (const s of [-1, 1]) { c.beginPath(); c.arc(ex + s * 0.085, 0.06, 0.078, 0, TAU); c.fill(); }
  c.fillStyle = '#1c120c'; for (const s of [-1, 1]) { c.beginPath(); c.arc(ex + s * 0.085 + 0.028 * look, 0.055, 0.036, 0, TAU); c.fill(); }
  c.strokeStyle = '#5a2708'; c.lineWidth = 0.026; c.beginPath();
  if (wide) { c.fillStyle = '#5a2708'; c.ellipse(ex + 0.02 * look, -0.095, 0.045, 0.06, 0, 0, TAU); c.fill(); } else { c.arc(ex + 0.01 * look, -0.05, 0.075, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
  c.restore();
}
function bike(c, r, face, wind, dead) {
  const b = r.body, cs = cos(b.a), sn = sin(b.a), f = face, at = (x, y) => ({ x: b.x + cs * x * f - sn * y, y: b.y + sn * x * f + cs * y });
  const rear = r.wheels[r.dir > 0 ? 0 : 1], front = r.wheels[r.dir > 0 ? 1 : 0], head = headOf(r);
  const line = (w, col, ...pts) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke(); };
  const hip = at(-0.2, 0.12), grip = at(0.42, 0.36), peg = at(0.02, -0.4), shoulder = { x: b.x + (r.rider.x - b.x) + cs * 0.02 * f, y: r.rider.y + 0.04 * cs };
  if (!dead) { limb(c, shoulder.x, shoulder.y, grip.x - 0.03, grip.y, 0.34, -f, 0.09, '#a84a0c'); limb(c, hip.x, hip.y, peg.x + 0.05 * f, peg.y, 0.36, f, 0.12, '#a84a0c'); }
  line(0.09, C.metal, at(-0.05, -0.28), rear); line(0.05, C.rimMetal, at(-0.32, 0.06), { x: (rear.x * 2 + at(-0.05, -0.28).x) / 3, y: (rear.y * 2 + at(-0.05, -0.28).y) / 3 });
  wheel(c, rear); wheel(c, front);
  line(0.1, C.rimMetal, at(0.4, 0.3), front); line(0.055, C.metal, at(0.4, 0.3), { x: (at(0.4, 0.3).x + front.x) / 2, y: (at(0.4, 0.3).y + front.y) / 2 });
  c.save(); c.translate(b.x, b.y); c.rotate(b.a); c.scale(f, 1);
  c.fillStyle = C.metal; c.beginPath(); c.roundRect(-0.2, -0.46, 0.44, 0.34, 0.08); c.fill(); c.strokeStyle = '#8c8b90'; c.lineWidth = 0.025; c.beginPath(); for (const y of [-0.2, -0.27, -0.34]) { c.moveTo(-0.13, y); c.lineTo(0.17, y); } c.stroke();
  c.strokeStyle = '#a7a5a8'; c.lineWidth = 0.075; c.beginPath(); c.moveTo(0.1, -0.44); c.quadraticCurveTo(-0.2, -0.56, -0.72, -0.24); c.stroke();
  c.fillStyle = C.frame; c.beginPath(); c.moveTo(0.46, 0.3); c.quadraticCurveTo(0.2, 0.34, 0.06, 0.1); c.lineTo(-0.42, 0.1); c.quadraticCurveTo(-0.72, 0.16, -0.86, 0.3); c.quadraticCurveTo(-0.72, 0, -0.34, -0.06); c.lineTo(0.12, -0.14); c.quadraticCurveTo(0.42, -0.02, 0.46, 0.3); c.fill();
  c.fillStyle = C.frameDark; c.beginPath(); c.moveTo(-0.34, -0.06); c.lineTo(0.12, -0.14); c.quadraticCurveTo(0.3, -0.07, 0.38, 0.05); c.quadraticCurveTo(0.1, 0, -0.34, 0.0); c.fill();
  c.fillStyle = '#2b211d'; c.beginPath(); c.roundRect(-0.56, 0.09, 0.6, 0.08, 0.04); c.fill();
  c.fillStyle = C.cream; c.beginPath(); c.arc(0.24, 0.12, 0.085, 0, TAU); c.fill(); c.fillStyle = C.carrot; c.beginPath(); c.moveTo(0.24, 0.05); c.lineTo(0.205, 0.145); c.lineTo(0.275, 0.145); c.fill();
  c.strokeStyle = '#2b211d'; c.lineWidth = 0.06; c.beginPath(); c.moveTo(0.42, 0.28); c.lineTo(0.38, 0.42); c.stroke(); c.restore();
  const guard = 0.47, ga = Math.atan2(at(0, 1).y - b.y, at(0, 1).x - b.x); c.strokeStyle = C.frame; c.lineWidth = 0.06; c.beginPath(); c.arc(front.x, front.y, guard, ga - 0.75, ga + 0.6); c.stroke();
  if (dead) return;
  carrot(c, hip, head, f, wind, r.wheels.every(w => !w.ground));
  limb(c, hip.x, hip.y, peg.x, peg.y, 0.36, f, 0.13, C.carrotDark); c.fillStyle = C.cream; c.beginPath(); c.ellipse(peg.x + 0.05 * f * cs, peg.y, 0.12, 0.065, b.a, 0, TAU); c.fill();
  limb(c, shoulder.x, shoulder.y, grip.x, grip.y, 0.34, -f, 0.095, C.carrotDark); c.fillStyle = C.cream; c.beginPath(); c.arc(grip.x, grip.y, 0.075, 0, TAU); c.fill();
}

// ---- bits that fly: soil from the tyre, carrot slices after a crash, petals after a win
export function bits() {
  const list = [], R = Math.random;
  const add = (kind, x, y, vx, vy, life, size, colour) => { if (list.length < 160) list.push({ kind, x, y, vx, vy, life, max: life, size, colour, a: R() * 6, w: (R() - 0.5) * 12 }); };
  return {
    clear() { list.length = 0; },
    soil(x, y, vx, vy) { add('dot', x, y, vx + (R() - 0.5) * 1.5, vy + R() * 1.6, 0.35 + R() * 0.3, 0.03 + R() * 0.05, R() < 0.3 ? C.rim : C.top); },
    apple(x, y) { for (let i = 0; i < 10; i++) add('dot', x, y, (R() - 0.5) * 7, (R() - 0.3) * 6, 0.45, 0.05 + R() * 0.04, i % 3 ? '#fbe6d0' : '#d8232f'); },
    crash(x, y, vx, vy) { for (let i = 0; i < 9; i++) add('slice', x, y, vx * 0.35 + (R() - 0.5) * 7, vy * 0.2 + 2 + R() * 5, 4, 0.24 - i * 0.016); for (let i = 0; i < 6; i++) add('leaf', x, y, (R() - 0.5) * 6, 3 + R() * 4, 4, 0.2); },
    win(x, y) { for (let i = 0; i < 40; i++) add('petal', x, y, (R() - 0.5) * 9, 1 + R() * 8, 2.5, 0.12); },
    move(dt, g, world) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]; if ((p.life -= dt) <= 0) { list.splice(i, 1); continue; }
        const drag = p.kind === 'petal' ? 2.4 : 0; p.vx += (g[0] * 10 - drag * p.vx) * dt; p.vy += (g[1] * 10 * (drag ? 0.5 : 1) - drag * p.vy) * dt;
        const x = p.x + p.vx * dt, y = p.y + p.vy * dt;
        if (p.kind !== 'dot' && !inAir(world.level.polys, x, y)) { p.vx *= 0.5; p.vy *= -0.35; p.w *= 0.4; } else { p.x = x; p.y = y; }
        p.a += p.w * dt;
      }
    },
    draw(c) {
      for (const p of list) {
        c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.globalAlpha = Math.min(1, p.life * 3);
        if (p.kind === 'dot') { c.fillStyle = p.colour; c.beginPath(); c.arc(0, 0, p.size, 0, TAU); c.fill(); }
        else if (p.kind === 'slice') { c.fillStyle = C.carrotDark; c.beginPath(); c.ellipse(0, 0, p.size, p.size * 0.8, 0, 0, TAU); c.fill(); c.fillStyle = '#ffa844'; c.beginPath(); c.ellipse(0, 0, p.size * 0.78, p.size * 0.6, 0, 0, TAU); c.fill(); c.fillStyle = '#ffd07a'; c.beginPath(); c.ellipse(0, 0, p.size * 0.3, p.size * 0.22, 0, 0, TAU); c.fill(); }
        else { c.fillStyle = p.kind === 'leaf' ? C.leaf : '#f7b916'; c.beginPath(); c.ellipse(0, 0, p.size, p.size * 0.35, 0, 0, TAU); c.fill(); }
        c.restore();
      }
    },
  };
}

// ---- one frame. view: { W, H (css px), dpr, S (px per metre), cx, cy (where the camera point sits on screen) }
export function drawFrame(c, scene, ride, cam, view, fx) {
  const { W, H, dpr, S, cx, cy } = view, { t } = fx, level = scene.world.level;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  backdrop(c, W, H, cam, S, t);
  c.setTransform(dpr * S, 0, 0, -dpr * S, dpr * (cx - cam.x * S), dpr * (cy + cam.y * S));
  const x0 = cam.x - cx / S - 1, x1 = cam.x + (W - cx) / S + 1, y0 = cam.y - (H - cy) / S - 1, y1 = cam.y + cy / S + 1;
  const seen = o => o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1;

  level.objects.forEach((o, i) => { if (!ride.taken[i] && seen(o) && o.type === 'flower') sunflower(c, o, t, fx.bloom); });
  c.fillStyle = C.soil; c.fill(scene.soil, 'evenodd');
  for (const b of scene.buried) if (seen(b)) { c.save(); c.translate(b.x, b.y); c.rotate(b.a); BURIED[b.kind](c, b.size, b.s); c.restore(); }
  c.fillStyle = C.top; c.fill(scene.dark);
  c.strokeStyle = C.rim; c.lineWidth = 0.05; c.lineJoin = 'round'; c.stroke(scene.edge);
  for (const [k, g] of scene.grass) if (k * 12 + 12 > x0 && k * 12 < x1) { c.fillStyle = C.grassDark; c.fill(g[0]); c.fillStyle = C.grass; c.fill(g[1]); }

  level.objects.forEach((o, i) => { if (ride.taken[i] || !seen(o)) return; if (o.type === 'apple') apple(c, o, t, i); else if (o.type === 'killer') burr(c, o, t, i); });
  bike(c, ride, fx.face, fx.wind, ride.status === 'dead');
  fx.bits.draw(c);
}
