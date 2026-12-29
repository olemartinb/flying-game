// Carrot Moto levels. polys: closed outlines, first the open air you ride in, then islands of soil floating in it.
// Metres, y up. Everything outside the air is ground.

// a smooth line through the points (Catmull-Rom), about one edge per half metre
export function smooth(points, gap = 0.5) {
  const out = [], at = i => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / gap));
    for (let k = 0; k < n; k++) out.push(spline(a, b, c, d, k / n));
  }
  out.push(points[points.length - 1]);
  return out;
}
// the same, joined up into a closed blob
export function blob(points, gap = 0.5) {
  const out = [], N = points.length, at = i => points[(i + N) % N];
  for (let i = 0; i < N; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / gap));
    for (let k = 0; k < n; k++) out.push(spline(a, b, c, d, k / n));
  }
  return out;
}
const spline = (a, b, c, d, t) => [0, 1].map(i => +(0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t)).toFixed(3));
// part of a circle, angles in degrees
export function arc(cx, cy, r, from, to) {
  const n = Math.ceil(Math.abs(to - from) / 180 * Math.PI * r / 0.5), out = [];
  for (let k = 0; k <= n; k++) { const a = (from + (to - from) * k / n) * Math.PI / 180; out.push([+(cx + r * Math.cos(a)).toFixed(3), +(cy + r * Math.sin(a)).toFixed(3)]); }
  return out;
}

export const LEVELS = [{
  id: 'test-patch', name: 'Test Patch', start: [0, 1.05], dir: 1,
  polys: [
    [
      [-16, 24], ...arc(-10, 6, 6, 180, 270),                                   // quarter-pipe behind the start
      ...smooth([[8, 0], [13, 0.8], [17, 2.2], [21, 0.8], [26, -1], [31, -0.4], [36, 1.4], [40, 3.6], [41.2, 4.2]]),   // hump, dip, ramp
      [41.8, 0], ...smooth([[42.6, -3], [47, -3.6], [51.4, -2.4]]), [52.4, 1.4],                                        // the pit
      ...smooth([[53, 1.9], [55, 2.1], [62, -1], [70, -5], [78, -6.2], [86, -5.4], [94, -2], [100, 0], [105, 0.4], [112, 0.4], [118, 2.6], [122, 3], [128, 3]]),
      ...arc(128, 9, 6, 270, 360), [134, 24],
    ],
    blob([[75, -1.4], [80, -2.3], [87, -1.9], [94, 1.6], [96, 2.8], [92, 2.6], [85, 0.2], [79, -0.6]]),                 // the island over the valley
  ],
  objects: [
    { type: 'apple', x: -13.6, y: 3.2 },
    { type: 'apple', x: 17, y: 3.1 },
    { type: 'apple', x: 47.5, y: 6.6 },
    { type: 'apple', x: 82, y: -5.2 },
    { type: 'killer', x: 45.2, y: -2.9 }, { type: 'killer', x: 49, y: -2.7 },
    { type: 'flower', x: 128, y: 3.7 },
  ],
  route: [0, 1, 2, 3, 6],   // the order the finishing bot visits the objects in (tests only)
}];
