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

// a level's `route` is the order the finishing bot visits things in (tests only): an object's number, or a point on the way
const apple = (x, y, gravity) => (gravity ? { type: 'apple', x, y, gravity } : { type: 'apple', x, y });
const burr = (x, y) => ({ type: 'killer', x, y }), flower = (x, y) => ({ type: 'flower', x, y });

export const LEVELS = [{
  id: 'first-furrow', name: 'First Furrow', look: 'dawn', start: [0, 1.05], hint: 'Eat every apple, then touch the sunflower. Keep your head off the ground.',
  polys: [[[-10, 15], ...arc(-6, 4, 4, 180, 270), ...smooth([[4, 0], [10, 1], [16, 0], [22, 1.5], [29, -0.6], [36, 1], [44, 0.6], [50, 0.6]]), ...arc(50, 4.6, 4, 270, 360), [54, 15]]],
  objects: [apple(10, 1.9), apple(22, 2.4), apple(36, 1.9), flower(49, 1.35)],
  route: [0, 1, 2, 3],
}, {
  id: 'there-and-back', name: 'There and Back', look: 'dawn', start: [0, 1.12], hint: 'Up the wall for the apple, then turn around.',
  polys: [[[-26, 17], ...arc(-20, 7, 6, 180, 270), ...smooth([[-14, 1], [-9, 0], [4, 0], [10, -1.2], [16, 0.5], [22, 0], [28, 0]]), ...arc(28, 7, 7, 270, 360), [35, 17]]],
  objects: [apple(10, -0.3), apple(33.3, 3.95), apple(-9, 0.95), flower(-19, 1.8)],
  route: [0, 1, 2, 3],
}, {
  id: 'test-patch', name: 'Mind the Gap', look: 'dawn', start: [0, 1.05], hint: 'One apple is behind you. One hangs over the pit.',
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
  objects: [apple(-13.6, 3.2), apple(17, 3.1), apple(47.5, 6.6), apple(82, -5.2), burr(45.2, -2.9), burr(49, -2.7), flower(128, 3.7)],
  route: [0, 1, 2, 3, 6],
}, {
  id: 'cellar-stairs', name: 'Cellar Stairs', look: 'mist', start: [6, 1.05], hint: 'Two floors down. Turn around on each one.',
  polys: [[
    [0, 9], ...arc(3, 3, 3, 180, 270), ...smooth([[12, 0], [20, 0], [23, -0.5]]), ...smooth([[23.6, -0.9], [23, -1.4], [18, -1.6], [0, -1.6]]),       // top floor and its underside
    ...arc(5, -8, 5, 180, 270), ...smooth([[14, -13], [19, -12.2], [24, -13], [30, -13]]), ...arc(30, -10, 3, 270, 360),                            // the cellar
    [33, -8], ...smooth([[33, -8], [15, -8], [10, -7.8], [9.4, -7.2], [10, -6.7], [13, -6.4], [20, -6.4], [28, -6.4]]), ...arc(28, -1.4, 5, 270, 360), [33, 9],   // middle floor, out to the right wall
  ]],
  objects: [apple(15, 0.9), apple(31.3, -3.6), apple(18, -5.5), apple(1.9, -9.8), flower(29, -12.2)],
  route: [0, 1, 2, 3, 4],
}, {
  id: 'burr-alley', name: 'Burr Alley', look: 'mist', start: [0, 1.05], hint: 'Low roof. Take the bumps slowly.',
  polys: [[
    [-6, 5], ...arc(-4, 2, 2, 180, 270), ...smooth([[6, 0], [12, 1.2], [18, 0], [24, -1.6], [30, 0], [36, 1.5], [42, 0.2], [46, 0.2], [49, 0.9]]),
    [49.3, -1.4], [52.7, -1.4], [53, 0.5], ...smooth([[54, 0.5], [60, 0], [68, 0]]), ...arc(68, 2, 2, 270, 360),
    [70, 7], ...smooth([[62, 6.6], [51, 6.8], [44, 5], [36, 6], [30, 4.7], [24, 3.2], [18, 4.7], [12, 5.8], [6, 4.8], [-6, 5]]).slice(0, -1),
  ]],
  objects: [apple(12, 2), apple(24, -0.8), apple(36, 2.3), apple(51, 2.6), burr(12, 5.1), burr(24, 2.5), burr(36, 5.3), burr(43, 4.3), burr(51, -0.9), flower(66, 0.8)],
  route: [0, 1, 2, 3, 9],
}, {
  id: 'the-barrel', name: 'The Barrel', look: 'dusk', start: [-36, 1.05], hint: 'Full speed, all the way round.',
  polys: [[[-42, 4.4], ...arc(-40, 2, 2, 180, 270), ...smooth([[-30, 0], [-24, -0.5], [-18, 0], [0, 0]]), ...arc(0, 6, 6, 272, 556), ...smooth([[-7.4, 4.5], [-14, 4.4], [-30, 4.6]])]],
  objects: [apple(5.2, 6), apple(0, 11.1), apple(-24, 0.4), flower(-39, 0.8)],
  route: [0, 1, 2, 3],
}, {
  id: 'the-hook', name: 'The Hook', look: 'dusk', start: [-3, 1.15], hint: 'Ride up into each curl. Land on your wheels.',
  polys: [[
    [-34, 20], ...smooth([[-34, 13], [-30, 12], [-26, 11], [-24.2, 9.9], [-24.6, 9.2]]), ...arc(-26, 4.5, 4.5, 90, 270).slice(1),
    ...smooth([[-18, 0], [-11, 0.6], [-6, 0], [0, 0], [8, 0.6], [14, 0], [22, 0]]), ...arc(22, 5.5, 5.5, 270, 450),
    ...smooth([[20.4, 11.3], [20.2, 12], [22, 12.9], [27, 13.6], [32, 15]]), [32, 20],
  ]],
  objects: [apple(26.4, 7), apple(21.6, 10), apple(-29.6, 6), apple(-26, 8), flower(0, 0.8)],
  route: [0, 1, 2, 3, 4],
}, {
  id: 'round-the-room', name: 'Round the Room', look: 'night', start: [2, 1.05], hint: 'Blue apples change which way is down. Follow the arrow.',
  polys: [
    [
      [-8, 7], ...arc(-1, 7, 7, 180, 270), ...smooth([[8, 0], [14, 0.8], [20, 0], [25, 0]]), ...arc(25, 7, 7, 270, 360),
      ...smooth([[32, 12], [31.2, 17], [32, 22]]), ...arc(25, 22, 7, 0, 90), ...smooth([[18, 29], [12, 28], [6, 29], [-1, 29]]), ...arc(-1, 22, 7, 90, 180),
      ...smooth([[-8, 17], [-7.2, 12], [-8, 7]]).slice(0, -1),
    ],
    blob([[4, 9], [12, 7.6], [20, 9], [22, 14.5], [20, 20], [12, 21.4], [4, 20], [2, 14.5]]),
  ],
  objects: [apple(14, 1.7), apple(29.2, 2.8, 'right'), apple(29.2, 26.2, 'up'), apple(12, 27.1), apple(-5.2, 26.2, 'left'), apple(-5.2, 2.8, 'down'), flower(6, 0.8)],
  route: [0, 1, 2, 3, 4, 5, 6],
}, {
  id: 'upside-down', name: 'Upside Down', look: 'night', start: [0, 1.05], hint: 'You’ll fall to the roof. Flip over before you land.',
  polys: [[
    [-6, 11], ...arc(-3, 3, 3, 180, 270), ...smooth([[10, 0], [20, 0], [25, 0.4]]), ...smooth([[25.6, -1.6], [35, -2.2], [44.4, -1.6]]), ...smooth([[45, 0.4], [50, 0], [66, 0]]), ...arc(66, 3, 3, 270, 360),
    [69, 11], ...smooth([[60, 11], [50, 11], [42, 10.4], [35, 11.6], [28, 10.4], [20, 11], [10, 11], [-6, 11]]).slice(0, -1),
  ]],
  objects: [apple(13, 0.9, 'up'), apple(35, 10.7), apple(50, 10.1, 'down'), burr(28, -1.2), burr(33, -1.4), burr(38, -1.4), burr(43, -1), flower(65, 0.8)],
  route: [0, 1, 2, 7],
}, {
  id: 'harvest', name: 'Harvest', look: 'dawn', start: [0, 1.05], hint: 'Everything you’ve learned, in one go.',
  polys: [
    [
      [-6, 18], ...arc(-3, 3, 3, 180, 270), ...smooth([[6, 0], [13, 1.5], [20, 0], [26, 0.8], [30, 2.8], [31, 3.3]]),
      ...smooth([[31.6, -1.6], [36, -2.4], [40.6, -1.6]]), ...smooth([[41.2, 1], [43, 1.3], [50, -0.8], [58, -1], [68, -1], [73, -0.6]]),
      ...smooth([[73.6, -2.6], [82, -3.2], [91.4, -2.6]]), ...smooth([[92, -0.4], [98, 0], [106, 0.6], [112, 0], [122, 0]]), ...arc(122, 5.5, 5.5, 270, 450),
      ...smooth([[120.4, 11.3], [120.2, 12], [122, 12.9], [127, 13.6]]), [127, 18],
      ...smooth([[112, 18], [104, 14], [97, 10.4], [90, 10.4], [82, 9.4], [74, 10.4], [66, 10.4], [56, 11], [48, 16], [40, 18]]),
    ],
  ],
  objects: [apple(13, 2.4), apple(36, 5.6), apple(62, -0.1, 'up'), apple(82, 8.5), apple(94, 9.5, 'down'), apple(121.6, 10), burr(34, -1.5), burr(38, -1.5), burr(76, -1.9), burr(80, -2.2), burr(84, -2.2), burr(88, -1.9), flower(105, 1.4)],
  route: [0, 1, 2, 3, 4, 5, 12],
}];
