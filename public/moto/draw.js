// Carrot Moto pictures: a garden at low sun, in flat calm layers. Reads the ride, never changes it.
// World units are metres with y up; the canvas is scaled to match, so every size below is in metres.
import { clearance, headOf, SIZE } from './physics.js';

const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
// four times of day; a level names the one it wants
export const LOOKS = {
  dawn: { sky: ['#0c4656', '#2c7f86', '#a9cdb4', '#ffd9ab'], sun: '#fff1cf', glow: '255,214,160', cloud: 'rgba(255,255,255,.16)', soil: '#0b2228', soil1: '#0f2d34', soil2: '#143a42', buried: '#1a4750', turf: '#b9ee7f',
    hills: [['#93bfb1', '#d5d3b3'], ['#5c9f9b', '#9dc3b0'], ['#2c7277', '#5b9c98']], trees: ['#569895', '#286b71'] },
  mist: { sky: ['#2f6583', '#6ba5bb', '#cadfd9', '#f8efd6'], sun: '#fffdf2', glow: '255,246,220', cloud: 'rgba(255,255,255,.3)', soil: '#102634', soil1: '#163142', soil2: '#1d3e52', buried: '#244c62', turf: '#c3ee72',
    hills: [['#b2cfd0', '#e3e6d6'], ['#86b2b9', '#bcd5d0'], ['#4d8796', '#86b2b7']], trees: ['#7dabb3', '#447c8b'] },
  dusk: { sky: ['#4a1f38', '#a13f52', '#ee8f72', '#ffd8a6'], sun: '#fff3d6', glow: '255,206,150', cloud: 'rgba(255,225,205,.2)', soil: '#21111f', soil1: '#2d182a', soil2: '#3a2136', buried: '#482b44', turf: '#ffcf5c',
    hills: [['#c4717b', '#eeb096'], ['#94506d', '#c57c80'], ['#5b3252', '#94536e']], trees: ['#8b4a68', '#532d4b'] },
  night: { sky: ['#071521', '#11384a', '#33707a', '#8db8a6'], sun: '#f1f8ee', glow: '200,235,220', cloud: 'rgba(255,255,255,.08)', soil: '#040d13', soil1: '#091922', soil2: '#0f2632', buried: '#143240', turf: '#7ff0c6', stars: true,
    hills: [['#427f86', '#6ba29d'], ['#2c626d', '#4b8a8d'], ['#1a4452', '#33707a']], trees: ['#28596a', '#173d4b'] },
};
const C = {
  carrot: '#ff7a1f', carrotLight: '#ff9b47', carrotDark: '#de5a0c', leaf: '#8fdc5a', leafDark: '#5cb243',
  ink: '#08191e', bike: '#f6f7f2', bikeShade: '#c9d3cf', steel: '#6f8a8d', apple: '#ff4757', appleDark: '#d92b45', burr: '#ff2e63', burrDark: '#5c0f2b', sunflower: '#ffc933',
  ...LOOKS.dawn,
};
export const setLook = name => Object.assign(C, { stars: false }, LOOKS[name] || LOOKS.dawn);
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
  const bands = [new Path2D(), new Path2D()], turf = new Path2D(), tufts = [], sprouts = [];
  for (const p of polys) {
    const N = p.length;
    p.forEach(([x, y], i) => i ? soil.lineTo(x, y) : soil.moveTo(x, y)); soil.closePath();
    // which side of the outline is soil? the bands and the grass edge are drawn on that side
    let area = 0; for (let i = 0; i < N; i++) { const a = p[i], b = p[(i + 1) % N]; area += a[0] * b[1] - b[0] * a[1]; }
    const out = (area > 0 ? 1 : -1) * (p === polys[0] ? 1 : -1);
    const nrm = p.map((_, i) => { const a = p[(i + N - 1) % N], b = p[(i + 1) % N], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l * out, -dx / l * out]; });
    const strip = (path, depth) => { for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = depth(i), b = depth(j); if (a + b <= 0) continue; path.moveTo(...p[i]); path.lineTo(...p[j]); path.lineTo(p[j][0] + nrm[j][0] * b, p[j][1] + nrm[j][1] * b); path.lineTo(p[i][0] + nrm[i][0] * a, p[i][1] + nrm[i][1] * a); path.closePath(); } };
    strip(bands[0], () => 1.15); strip(bands[1], () => 0.5);
    strip(turf, i => { const up = Math.max(0, Math.min(1, (-nrm[i][1] - 0.25) / 0.4)); return 0.15 * up; });   // grass only where the soil faces the sky, thinning out on slopes
    for (let i = 0; i < N; i++) {
      const [ax, ay] = p[i], [bx, by] = p[(i + 1) % N], len = Math.hypot(bx - ax, by - ay); if ((bx - ax) / len * out < 0.6) continue;
      for (let d = 0; d < len; d += 0.22) {
        const x = ax + (bx - ax) * d / len, y = ay + (by - ay) * d / len, patch = sin(x * 0.55) + sin(x * 1.31 + 2);
        if (patch > 0.35 && R() < 0.75) tufts.push([x, y, 0.1 + 0.17 * R() * Math.min(1, patch), (R() - 0.35) * 0.16]);
        else if (R() < 0.03) sprouts.push([x, y, 0.34 + R() * 0.22]);
      }
    }
  }
  // kept in 12 m bundles so only what is on screen gets drawn
  const grass = new Map(), bundle = x => { const k = Math.floor(x / 12); let g = grass.get(k); if (!g) grass.set(k, g = { blades: new Path2D(), tops: new Path2D() }); return g; };
  for (const [x, y, h, lean] of tufts) { const q = bundle(x).blades; q.moveTo(x - 0.03, y - 0.05); q.quadraticCurveTo(x, y + h * 0.6, x + lean, y + h); q.quadraticCurveTo(x + 0.035, y + h * 0.5, x + 0.045, y - 0.05); q.closePath(); }
  for (const [x, y, h] of sprouts) { const q = bundle(x).tops; for (const k of [-1, -0.45, 0.1, 0.6, 1.05]) { const tx = x + k * h * 0.55, ty = y + h * (1 - 0.35 * k * k); q.moveTo(x - 0.02, y - 0.05); q.quadraticCurveTo(x + k * h * 0.1 - 0.05, y + h * 0.6, tx, ty); q.quadraticCurveTo(x + k * h * 0.2 + 0.05, y + h * 0.45, x + 0.03, y - 0.05); q.closePath(); } }
  // the vegetable patch below, tone on tone: one quiet shape per clump
  const buried = [], kinds = Object.keys(BURIED);
  for (let n = 0; n < 5000 && buried.length < 420; n++) {
    const x = box.x0 - 14 + R() * (box.x1 - box.x0 + 28), y = box.y0 - 14 + R() * (box.y1 - box.y0 + 26);
    if (inAir(polys, x, y)) continue;
    const size = 0.3 + R() * R() * 0.5;
    if (clearance(world, x, y) < size * 1.6 + 1.2 || buried.some(b => (b.x - x) ** 2 + (b.y - y) ** 2 < (1.7 + size + b.size) ** 2)) continue;
    buried.push({ x, y, kind: kinds[Math.floor(R() * kinds.length)], size, a: (R() - 0.5) * 1.1 });
  }
  return { world, box, soil, bands, turf, grass, buried };
}

function leaves(c, z, y) { for (const k of [-0.5, 0, 0.5]) { c.moveTo(-0.06 * z, y); c.quadraticCurveTo(k * z * 0.2 - 0.1 * z, y + z * 0.4, k * z * 0.9, y + z * (0.75 - 0.3 * Math.abs(k))); c.quadraticCurveTo(k * z * 0.5 + 0.1 * z, y + z * 0.3, 0.06 * z, y); } }
const BURIED = {
  carrot(c, z) { c.moveTo(-z * 0.34, z * 0.7); c.bezierCurveTo(-z * 0.3, z * 0.95, z * 0.3, z * 0.95, z * 0.34, z * 0.7); c.quadraticCurveTo(z * 0.26, -z * 0.5, 0, -z * 1.2); c.quadraticCurveTo(-z * 0.26, -z * 0.5, -z * 0.34, z * 0.7); leaves(c, z, z * 0.95); },
  beet(c, z) { c.moveTo(0, z * 0.7); c.bezierCurveTo(z * 0.95, z * 0.8, z * 0.85, -z * 0.4, 0, -z * 1.3); c.bezierCurveTo(-z * 0.85, -z * 0.4, -z * 0.95, z * 0.8, 0, z * 0.7); leaves(c, z, z * 0.78); },
  potato(c, z) { c.ellipse(0, 0, z * 0.8, z * 0.55, 0.2, 0, TAU); },
  stone(c, z) { c.ellipse(0, 0, z * 0.42, z * 0.28, 0, 0, TAU); c.moveTo(z * 1.0, z * 0.2); c.ellipse(z * 0.8, z * 0.2, z * 0.2, z * 0.15, 0, 0, TAU); },
};

// ---- the far country, in layers that slide at their own speeds, each fading into the haze below it
const LAYERS = [
  { k: 0.04, base: 0.47, amp: 0.055, f: [0.0019, 0.0049] },
  { k: 0.09, base: 0.385, amp: 0.05, f: [0.0027, 0.0063], trees: [0, 0.055, 0.62] },
  { k: 0.17, base: 0.27, amp: 0.05, f: [0.0035, 0.0081], trees: [1, 0.12, 0.5] },
];
const ridge = (L, x) => sin(x * L.f[0] + L.k * 40) + 0.5 * sin(x * L.f[1] + L.k * 90);
const noise = i => { const v = sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
function backdrop(c, W, H, cam, S, t) {
  const sky = c.createLinearGradient(0, 0, 0, H * 0.72); [0, 0.38, 0.75, 1].forEach((at, i) => sky.addColorStop(at, C.sky[i]));
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  const u = Math.min(W, H), lift = H > W ? H * 0.11 : 0, sx = W * 0.7, sy = H * 0.44 - lift * 0.55 + cam.y * S * 0.015, R = u * 0.52;
  const g = c.createRadialGradient(sx, sy, u * 0.06, sx, sy, R); g.addColorStop(0, `rgba(${C.glow},.85)`); g.addColorStop(0.35, `rgba(${C.glow},.3)`); g.addColorStop(1, `rgba(${C.glow},0)`);
  c.fillStyle = g; c.fillRect(sx - R, sy - R, R * 2, R * 2);
  c.fillStyle = C.sun; c.beginPath(); c.arc(sx, sy, u * 0.095, 0, TAU); c.fill();
  if (C.stars) { c.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 60; i++) { c.globalAlpha = 0.25 + 0.75 * noise(i + 0.3); c.beginPath(); c.arc(noise(i) * W, noise(i + 0.7) * H * 0.38, 0.7 + noise(i + 0.9), 0, TAU); c.fill(); } c.globalAlpha = 1; }
  c.fillStyle = C.cloud;      // long thin bars of cloud
  for (let i = 0; i < 6; i++) {
    const span = W + 700, w = u * (0.22 + 0.3 * noise(i)), h = Math.max(3, u * 0.012), x = (((i * 431 - cam.x * S * 0.025 + t * 4) % span) + span) % span - 350, y = H * (0.2 + 0.045 * i);
    c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.roundRect(x + w * 0.24, y - h * 1.7, w * 0.5, h, h / 2); c.fill();
  }
  for (const L of LAYERS) {
    const off = cam.x * S * L.k, y0 = H * (1 - L.base) - lift + cam.y * S * L.k * 0.5, A = H * L.amp;
    if (L.trees) {      // slim poplars in loose groups
      const [which, size, some] = L.trees, gap = u * size * 0.62; c.fillStyle = C.trees[which]; c.beginPath();
      for (let i = Math.floor(off / gap) - 1; i < (off + W) / gap + 1; i++) {
        if (noise(Math.floor(i / 5) + L.k * 100) < some) continue;
        const wx = (i + 0.6 * noise(i)) * gap, x = wx - off, h = u * size * (0.7 + 0.8 * noise(i + 0.5)), y = y0 - A * ridge(L, wx); c.moveTo(x + h * 0.15, y - h * 0.42); c.ellipse(x, y - h * 0.42, h * 0.15, h * 0.62, 0, 0, TAU);
      }
      c.fill();
    }
    const g = c.createLinearGradient(0, y0 - A * 1.5, 0, y0 + H * 0.2); const [near, haze] = C.hills[LAYERS.indexOf(L)]; g.addColorStop(0, near); g.addColorStop(1, haze);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 16; x += 16) c.lineTo(x, y0 - A * ridge(L, x + off)); c.lineTo(W + 16, H); c.fill();
  }
}

// ---- things to eat, avoid and reach
const disc = (c, x, y, r, colour) => { c.fillStyle = colour; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
function apple(c, o, t, i) {
  const g = !!o.gravity, pulse = 0.5 + 0.5 * sin(t * 2.2 + i * 1.7);
  c.save(); c.translate(o.x, o.y + 0.05 * sin(t * 2.2 + i * 1.7));
  disc(c, 0, 0, 0.62 + 0.05 * pulse, g ? 'rgba(120,190,255,.2)' : 'rgba(255,255,255,.16)');
  const shape = () => { c.beginPath(); c.moveTo(0, 0.25); c.bezierCurveTo(0.17, 0.4, 0.43, 0.3, 0.4, -0.02); c.bezierCurveTo(0.36, -0.32, 0.16, -0.43, 0, -0.36); c.bezierCurveTo(-0.16, -0.43, -0.36, -0.32, -0.4, -0.02); c.bezierCurveTo(-0.43, 0.3, -0.17, 0.4, 0, 0.25); };
  c.fillStyle = g ? '#2f7de0' : C.appleDark; shape(); c.fill();
  c.save(); shape(); c.clip(); disc(c, 0.09, 0.08, 0.38, g ? '#4d9bff' : C.apple); c.restore();      // lit from the sun's side
  c.fillStyle = C.turf; c.beginPath(); c.moveTo(0, 0.28); c.quadraticCurveTo(0.03, 0.52, 0.27, 0.53); c.quadraticCurveTo(0.24, 0.3, 0, 0.28); c.fill();
  if (g) { c.rotate({ up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 }[o.gravity]); c.strokeStyle = '#fff'; c.lineWidth = 0.075; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(0, -0.18); c.lineTo(0, 0.14); c.moveTo(-0.13, 0.02); c.lineTo(0, 0.15); c.lineTo(0.13, 0.02); c.stroke(); }
  c.restore();
}
function burr(c, o, t, i) {
  c.save(); c.translate(o.x, o.y); disc(c, 0, 0, 0.66, 'rgba(255,46,99,.18)'); c.rotate(t * 0.9 + i);
  c.fillStyle = C.burr; c.strokeStyle = C.burr; c.lineJoin = 'round'; c.lineWidth = 0.04; c.beginPath(); for (let k = 0; k < 20; k++) { const r = k % 2 ? 0.25 : 0.44, a = k / 20 * TAU; c.lineTo(cos(a) * r, sin(a) * r); } c.closePath(); c.fill(); c.stroke();
  disc(c, 0, 0, 0.19, C.burrDark); disc(c, 0, 0, 0.075, '#fff'); c.restore();
}
function sunflower(c, o, t, open) {      // a shut bud until the last apple is eaten, then it opens and lights up
  c.save(); c.translate(o.x, o.y); c.rotate(0.05 * sin(t * 1.6));
  if (open > 0.02) { const r = 1.5 + 0.12 * sin(t * 3), g = c.createRadialGradient(0, 0, 0.2, 0, 0, r); g.addColorStop(0, `rgba(255,214,90,${0.55 * open})`); g.addColorStop(1, 'rgba(255,214,90,0)'); disc(c, 0, 0, r, g); }
  c.strokeStyle = C.leafDark; c.lineWidth = 0.075; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(0.07, -0.4, 0, -0.74); c.stroke();
  c.fillStyle = C.leaf; c.beginPath(); c.moveTo(0.03, -0.62); c.quadraticCurveTo(0.12, -0.3, 0.4, -0.33); c.quadraticCurveTo(0.34, -0.6, 0.03, -0.62); c.fill();
  const r = 0.16 + 0.26 * open; c.fillStyle = open > 0.5 ? C.sunflower : C.leafDark;
  c.beginPath(); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU + open * 0.8, px = cos(a) * r * 0.62, py = sin(a) * r * 0.62; c.moveTo(px + cos(a) * r * 0.5, py + sin(a) * r * 0.5); c.ellipse(px, py, r * 0.5, r * 0.21, a, 0, TAU); } c.fill();
  disc(c, 0, 0, 0.11 + 0.07 * open, open > 0.5 ? '#5a2b12' : C.leaf); c.restore();
}

// ---- the bike (a slim electric one) and its rider
function wheel(c, w) {
  c.save(); c.translate(w.x, w.y); c.rotate(w.a);
  c.strokeStyle = C.ink; c.lineWidth = 0.13; c.beginPath(); c.arc(0, 0, SIZE.WHEEL_R - 0.065, 0, TAU); c.stroke();
  c.strokeStyle = C.bike; c.lineWidth = 0.028; c.beginPath(); c.arc(0, 0, 0.262, 0, TAU); c.stroke();
  c.lineWidth = 0.034; c.lineCap = 'round'; c.beginPath(); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; c.moveTo(cos(a) * 0.05, sin(a) * 0.05); c.lineTo(cos(a + 0.35) * 0.255, sin(a + 0.35) * 0.255); c.moveTo(cos(a) * 0.05, sin(a) * 0.05); c.lineTo(cos(a - 0.35) * 0.255, sin(a - 0.35) * 0.255); } c.stroke();
  disc(c, 0, 0, 0.075, C.ink); disc(c, 0, 0, 0.034, C.carrot); c.restore();
}
function limb(c, ax, ay, bx, by, len, bend, width, colour) {      // two bones from a to b
  const dx = bx - ax, dy = by - ay, d = Math.min(Math.hypot(dx, dy), len * 1.98) || 0.01, h = Math.sqrt(Math.max(0, len * len - d * d / 4)) * bend;
  c.strokeStyle = colour; c.lineWidth = width; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + dx / 2 - dy / d * h, ay + dy / 2 + dx / d * h); c.lineTo(bx, by); c.stroke();
}
function carrot(c, hip, head, look, wind, t) {
  const dx = head.x - hip.x, dy = head.y - hip.y, L = Math.hypot(dx, dy) + 0.1;
  c.save(); c.translate(head.x, head.y); c.rotate(Math.atan2(dy, dx) - Math.PI / 2);
  [[-0.55, C.leafDark], [0.5, C.leafDark], [-0.2, C.leaf], [0.2, C.leaf]].forEach(([k, colour], i) => {      // the crown streams out behind like a scarf
    const w = wind * (1.05 + 0.12 * i) + 0.05 * sin(t * 11 + i * 1.3) * Math.abs(wind), tx = k * 0.42 + w, ty = 0.74 - Math.abs(k) * 0.24 - Math.abs(wind) * 0.3;
    c.fillStyle = colour; c.beginPath(); c.moveTo(-0.05, 0.17); c.bezierCurveTo(k * 0.3 - 0.07, 0.42, k * 0.4 + w * 0.4 - 0.05, ty + 0.05, tx, ty); c.bezierCurveTo(k * 0.4 + w * 0.5 + 0.07, ty - 0.14, k * 0.2 + 0.1, 0.3, 0.05, 0.17); c.fill();
  });
  const body = () => { c.beginPath(); c.moveTo(-0.235, 0.02); c.bezierCurveTo(-0.235, 0.31, 0.235, 0.31, 0.235, 0.02); c.bezierCurveTo(0.225, -0.42, 0.13, -L * 0.85, 0.055, -L); c.quadraticCurveTo(0, -L - 0.06, -0.055, -L); c.bezierCurveTo(-0.13, -L * 0.85, -0.225, -0.42, -0.235, 0.02); };
  c.fillStyle = C.carrot; body(); c.fill();
  c.save(); body(); c.clip(); c.fillStyle = C.carrotDark; c.beginPath(); c.ellipse(-0.27 * look, -L * 0.4, 0.15, L * 0.95, 0, 0, TAU); c.fill(); c.fillStyle = C.carrotLight; c.beginPath(); c.ellipse(0.25 * look, -0.12, 0.075, 0.36, 0, 0, TAU); c.fill(); c.restore();
  c.fillStyle = C.ink; for (const k of [0.005, 0.145]) { c.beginPath(); c.ellipse(k * look, 0.05, 0.032, 0.058, 0, 0, TAU); c.fill(); }
  disc(c, 0.012 * look + 0.006, 0.075, 0.012, '#fff'); disc(c, 0.152 * look + 0.006, 0.075, 0.012, '#fff');
  c.strokeStyle = C.ink; c.lineWidth = 0.022; c.lineCap = 'round'; c.beginPath(); c.arc(0.08 * look, -0.045, 0.06, Math.PI * 1.2, Math.PI * 1.8); c.stroke();
  c.restore();
}
function bike(c, r, face, wind, dead, t) {
  const b = r.body, cs = cos(b.a), sn = sin(b.a), f = face, at = (x, y) => ({ x: b.x + cs * x * f - sn * y, y: b.y + sn * x * f + cs * y });
  const rear = r.wheels[r.dir > 0 ? 0 : 1], front = r.wheels[r.dir > 0 ? 1 : 0], head = headOf(r);
  const line = (w, colour, p, q) => { c.strokeStyle = colour; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); };
  const hip = at(-0.22, 0.17), grip = at(0.4, 0.42), peg = at(0.0, -0.38), shoulder = { x: r.rider.x + cs * 0.03 * f, y: r.rider.y + 0.03 * cs }, pivot = at(-0.08, -0.26), crown = at(0.42, 0.26);
  if (!dead) { limb(c, shoulder.x, shoulder.y, grip.x, grip.y, 0.33, -f, 0.075, C.carrotDark); limb(c, hip.x, hip.y, peg.x + 0.06 * f, peg.y, 0.36, f, 0.1, C.carrotDark); }
  line(0.075, C.steel, pivot, rear); wheel(c, rear); wheel(c, front);
  line(0.075, C.bikeShade, crown, front); line(0.1, C.ink, crown, { x: crown.x + (front.x - crown.x) * 0.42, y: crown.y + (front.y - crown.y) * 0.42 });
  c.save(); c.translate(b.x, b.y); c.rotate(b.a); c.scale(f, 1);
  c.fillStyle = C.ink; c.beginPath(); c.roundRect(-0.24, -0.44, 0.46, 0.42, 0.09); c.fill();                                   // battery and motor
  c.fillStyle = '#1d3b42'; c.beginPath(); c.roundRect(-0.17, -0.19, 0.32, 0.05, 0.025); c.roundRect(-0.17, -0.28, 0.32, 0.05, 0.025); c.fill(); disc(c, -0.1, -0.35, 0.042, C.carrot);
  c.fillStyle = C.bike; c.beginPath(); c.moveTo(0.5, 0.3); c.quadraticCurveTo(0.26, 0.31, 0.1, 0.16); c.lineTo(-0.42, 0.15); c.lineTo(-0.92, 0.3); c.quadraticCurveTo(-0.72, 0.08, -0.36, 0.02); c.lineTo(0.2, -0.07); c.quadraticCurveTo(0.44, 0.04, 0.5, 0.3); c.fill();   // one clean body panel
  c.fillStyle = C.bikeShade; c.beginPath(); c.moveTo(-0.36, 0.02); c.lineTo(0.2, -0.07); c.quadraticCurveTo(0.37, 0, 0.44, 0.12); c.quadraticCurveTo(0.2, 0.05, -0.36, 0.02); c.fill();
  c.fillStyle = C.ink; c.beginPath(); c.moveTo(-0.62, 0.2); c.lineTo(-0.42, 0.13); c.lineTo(0.12, 0.14); c.quadraticCurveTo(0.08, 0.21, -0.02, 0.21); c.lineTo(-0.42, 0.22); c.closePath(); c.fill();
  c.strokeStyle = C.ink; c.lineWidth = 0.045; c.lineCap = 'round'; c.beginPath(); c.moveTo(0.43, 0.28); c.lineTo(0.37, 0.43); c.stroke();
  c.fillStyle = '#fff6d8'; c.beginPath(); c.roundRect(0.47, 0.17, 0.06, 0.13, 0.03); c.fill(); c.restore();
  const ga = Math.atan2(cs, -sn); c.strokeStyle = C.bike; c.lineWidth = 0.05; c.lineCap = 'round'; c.beginPath(); c.arc(front.x, front.y, 0.475, ga - 0.55, ga + 0.55); c.stroke();
  if (dead) return;
  carrot(c, hip, head, f, wind, t);
  limb(c, hip.x, hip.y, peg.x, peg.y, 0.36, f, 0.11, C.carrot); c.strokeStyle = C.bike; c.lineWidth = 0.1; c.beginPath(); c.moveTo(peg.x - 0.04 * f * cs, peg.y - 0.04 * f * sn); c.lineTo(peg.x + 0.1 * f * cs, peg.y + 0.1 * f * sn); c.stroke();
  limb(c, shoulder.x, shoulder.y, grip.x, grip.y, 0.33, -f, 0.08, C.carrotLight); disc(c, grip.x, grip.y, 0.06, C.bike);
}

// ---- bits that fly: soil from the tyre, carrot slices after a crash, petals after a win
export function bits() {
  const list = [], R = Math.random;
  const add = (kind, x, y, vx, vy, life, size, colour) => { if (list.length < 160) list.push({ kind, x, y, vx, vy, life, max: life, size, colour, a: R() * 6, w: (R() - 0.5) * 12 }); };
  return {
    clear() { list.length = 0; },
    soil(x, y, vx, vy) { add('dot', x, y, vx + (R() - 0.5) * 1.5, vy + R() * 1.6, 0.35 + R() * 0.3, 0.03 + R() * 0.05, R() < 0.3 ? C.turf : C.soil2); },
    apple(x, y) { for (let i = 0; i < 10; i++) add('dot', x, y, (R() - 0.5) * 7, (R() - 0.3) * 6, 0.45, 0.05 + R() * 0.04, i % 3 ? '#ffffff' : C.apple); },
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
        else if (p.kind === 'slice') { c.fillStyle = C.carrotDark; c.beginPath(); c.ellipse(0, 0, p.size, p.size * 0.8, 0, 0, TAU); c.fill(); c.fillStyle = C.carrotLight; c.beginPath(); c.ellipse(0, 0, p.size * 0.78, p.size * 0.6, 0, 0, TAU); c.fill(); c.fillStyle = '#ffc07d'; c.beginPath(); c.ellipse(0, 0, p.size * 0.3, p.size * 0.22, 0, 0, TAU); c.fill(); }
        else { c.fillStyle = p.kind === 'leaf' ? C.leaf : C.sunflower; c.beginPath(); c.ellipse(0, 0, p.size, p.size * 0.35, 0, 0, TAU); c.fill(); }
        c.restore();
      }
    },
  };
}

// the best run, or another rider's, rides along as a pale shape: drawn whole on a sheet of its own first, so nothing shows through itself
let sheet = null;
function ghostly(c, g, view, cam, t) {
  const { S, dpr, cx, cy } = view, k = S * dpr, size = Math.ceil(5 * k), b = g.ride.body; sheet ||= document.createElement('canvas');
  if (sheet.width !== size) sheet.width = sheet.height = size;
  const q = sheet.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, size, size);
  q.setTransform(k, 0, 0, -k, size / 2 - b.x * k, size / 2 + b.y * k); bike(q, g.ride, g.ride.dir, 0, false, t);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.36; c.drawImage(sheet, dpr * (cx + (b.x - cam.x) * S) - size / 2, dpr * (cy - (b.y - cam.y) * S) - size / 2);
  if (g.name) { c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 0.85; c.font = '600 14px Outfit, system-ui, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.shadowColor = '#08191e'; c.shadowBlur = 6; c.fillText(g.name, cx + (b.x - cam.x) * S, cy - (b.y - cam.y) * S - 1.75 * S); }
  c.restore();
}

// ---- one frame. view: { W, H (css px), dpr, S (px per metre), cx, cy (where the camera point sits on screen) }
export function drawFrame(c, scene, ride, cam, view, fx) {
  const { W, H, dpr, S, cx, cy } = view, { t } = fx, level = scene.world.level;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  backdrop(c, W, H, cam, S, t);
  c.setTransform(dpr * S, 0, 0, -dpr * S, dpr * (cx - cam.x * S), dpr * (cy + cam.y * S));
  const x0 = cam.x - cx / S - 1.5, x1 = cam.x + (W - cx) / S + 1.5, y0 = cam.y - (H - cy) / S - 1.5, y1 = cam.y + cy / S + 1.5;
  const seen = o => o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1;

  level.objects.forEach((o, i) => { if (!ride.taken[i] && seen(o) && o.type === 'flower') sunflower(c, o, t, fx.bloom); });
  for (const [k, g] of scene.grass) if (k * 12 + 13 > x0 && k * 12 - 1 < x1) { c.fillStyle = C.leafDark; c.fill(g.tops); c.fillStyle = C.turf; c.fill(g.blades); }
  c.fillStyle = C.soil; c.fill(scene.soil, 'evenodd');
  c.save(); c.clip(scene.soil, 'evenodd');
  c.fillStyle = C.soil1; c.fill(scene.bands[0]); c.fillStyle = C.soil2; c.fill(scene.bands[1]); c.restore(); c.fillStyle = C.turf; c.fill(scene.turf);
  c.fillStyle = C.buried; for (const b of scene.buried) if (seen(b)) { c.save(); c.translate(b.x, b.y); c.rotate(b.a); c.beginPath(); BURIED[b.kind](c, b.size); c.fill(); c.restore(); }

  level.objects.forEach((o, i) => { if (ride.taken[i] || !seen(o)) return; if (o.type === 'apple') apple(c, o, t, i); else if (o.type === 'killer') burr(c, o, t, i); });
  if (fx.ghost) ghostly(c, fx.ghost, view, cam, t);
  bike(c, ride, fx.face, fx.wind, ride.status === 'dead', t);
  fx.bits.draw(c);
}
