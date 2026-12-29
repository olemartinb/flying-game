// Carrot Moto physics: a frame on two sprung wheels, with a rider who hangs on. No browser calls, so Node can test it.
// Metres, seconds, y up, angles counter-clockwise. The step is fixed: same inputs, same run, fair times.
export const DT = 1 / 480;

// Browsers round Math.sin, Math.cos and Math.hypot a little differently, and in this game a last digit can grow into
// another ride. Built from + - * and sqrt alone, which round the same everywhere, a run replays exactly on any phone
// and on the leaderboard's server.
const trig = (x, quarter) => {
  const k = Math.round(x * 0.6366197723675814), r = x - k * 1.5707963267341256 - k * 6.077100506506192e-11, z = r * r;
  switch ((((k + quarter) % 4) + 4) % 4) { case 0: return sinNear(r, z); case 1: return cosNear(z); case 2: return -sinNear(r, z); default: return -cosNear(z); }
};
const sinNear = (r, z) => r + r * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)))));
const cosNear = z => 1 - z / 2 + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))));
export const sin = x => trig(x, 0), cos = x => trig(x, 1);
const dist = (x, y) => Math.sqrt(x * x + y * y);

export const TUNE = {
  gravity: 10,       // m/s²
  power: 600,        // engine torque on the driven wheel (Nm)
  topSpin: 95,       // the engine gives nothing above this wheel speed (rad/s); 95 is about 38 m/s
  spring: 10000,     // suspension stiffness (N/m)
  damping: 900,      // suspension damping (Ns/m)
  lean: 8,           // spin added by a weight throw (rad/s) ...
  leanKeep: 1.7,     // ... of which this much stays once the throw is over
};
const LEAN_TIME = 0.2, LEAN_WAIT = 0.4;
const BRAKE = 340;   // brake torque per wheel (Nm): the most that stops you on the flat without going over the bars

const BODY = { m: 200, I: 60 }, WHEEL = { m: 10, I: 0.32, r: 0.4 };
const AXLE_X = 0.85, AXLE_Y = -0.6;                 // where the wheels sit, in the frame's own axes
const CHEST_Y = 0.52, NECK = 0.52, HEAD_R = 0.24;   // the rider: chest above the frame, head above the chest
const RIDER_K = 260, RIDER_C = 22, RIDER_SLACK = 0.3;
const MAX_SPEED = 70, TOUCH_R = 0.4;                // TOUCH_R: radius of apples, killers and the flower
export const SIZE = { AXLE_X, AXLE_Y, HEAD_R, WHEEL_R: WHEEL.r, TOUCH_R };
const DOWN = { down: [0, -1], up: [0, 1], left: [-1, 0], right: [1, 0] };

// ---- the ground: polygon edges, hashed into cells so each wheel only looks at the few edges near it
const CELL = 2, key = (i, j) => i * 100003 + j;
export function buildWorld(level) {
  const cells = new Map(), segs = [];
  for (const poly of level.polys) for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length], dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    if (len2 < 1e-9) continue;
    const s = { ax, ay, dx, dy, len2 }; segs.push(s);
    const n = Math.ceil(Math.sqrt(len2) / (CELL / 2)), seen = new Set();   // walk the edge, fill each cell and its neighbours
    for (let k = 0; k <= n; k++) {
      const ci = Math.floor((ax + dx * k / n) / CELL), cj = Math.floor((ay + dy * k / n) / CELL);
      for (let i2 = ci - 1; i2 <= ci + 1; i2++) for (let j2 = cj - 1; j2 <= cj + 1; j2++) {
        const h = key(i2, j2); if (seen.has(h)) continue; seen.add(h);
        const list = cells.get(h); if (list) list.push(s); else cells.set(h, [s]);
      }
    }
  }
  return { level, segs, cells };
}
const NONE = [];
const near = (world, x, y) => world.cells.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) || NONE;

// distance from a point to the nearest ground edge (level checks use it)
export function clearance(world, x, y) {
  let best = Infinity;
  for (const s of world.segs) {
    const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.len2));
    best = Math.min(best, dist(x - s.ax - s.dx * t, y - s.ay - s.dy * t));
  }
  return best;
}

export function createRide(world, tune = TUNE) {
  const { level } = world, [x, y] = level.start, a = level.angle || 0, c = cos(a), s = sin(a);
  const wheel = side => ({ x: x + c * side * AXLE_X - s * AXLE_Y, y: y + s * side * AXLE_X + c * AXLE_Y, vx: 0, vy: 0, a: 0, w: 0, r: WHEEL.r, ground: false, lock: null });
  return {
    world, tune, status: 'riding', cause: null, steps: 0, time: 0, events: [],
    dir: level.dir || 1, turnHeld: false, gravity: [0, -1],
    body: { x, y, vx: 0, vy: 0, a, w: 0 }, wheels: [wheel(-1), wheel(1)],   // wheels[0] is the one on the frame's left
    rider: { x: x - s * CHEST_Y, y: y + c * CHEST_Y, vx: 0, vy: 0 },
    leanT: 0, leanSign: 0, leanWait: 0,
    taken: level.objects.map(() => false), applesLeft: level.objects.filter(o => o.type === 'apple').length,
  };
}

export function headOf(ride) {
  const { a } = ride.body, lx = 0.06 * ride.dir, c = cos(a), s = sin(a);
  return { x: ride.rider.x + c * lx - s * NECK, y: ride.rider.y + s * lx + c * NECK, r: HEAD_R };
}

export function step(ride, input) {
  ride.events.length = 0;
  if (ride.status !== 'riding') return;
  const { body: b, wheels, rider, tune, world } = ride, [gx, gy] = ride.gravity, g = tune.gravity;
  ride.steps++; ride.time = ride.steps * DT;

  // turn around (once per press)
  if (input.turn && !ride.turnHeld) { ride.dir = -ride.dir; ride.events.push('turn'); }
  ride.turnHeld = !!input.turn;

  // weight throws: a quick kick of spin, most of which is taken back a moment later
  if (ride.leanWait > 0) ride.leanWait -= DT;
  if (ride.leanT > 0 && (ride.leanT -= DT) <= 0) endLean(ride);
  const want = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  if (want && ride.leanWait <= 0) {
    if (ride.leanT > 0) endLean(ride);
    b.w += want * tune.lean; ride.leanSign = want; ride.leanT = LEAN_TIME; ride.leanWait = LEAN_WAIT; ride.events.push('lean');
  }

  // suspension, engine and brakes
  const c = cos(b.a), s = sin(b.a);
  let fx = 0, fy = 0, torque = 0;
  for (let i = 0; i < 2; i++) {
    const w = wheels[i], side = i ? 1 : -1;
    const rx = c * side * AXLE_X - s * AXLE_Y, ry = s * side * AXLE_X + c * AXLE_Y;   // where the wheel wants to be, from the frame
    const px = w.x - b.x, py = w.y - b.y;                                             // where it is
    const Fx = tune.spring * (rx - px) + tune.damping * (b.vx - b.w * py - w.vx);     // force on the wheel; the frame gets the opposite
    const Fy = tune.spring * (ry - py) + tune.damping * (b.vy + b.w * px - w.vy);
    fx -= Fx; fy -= Fy; torque -= px * Fy - py * Fx;
    let wt = 0;
    const driven = i === (ride.dir > 0 ? 0 : 1);
    if (input.brake) {                                                                // brakes tie the wheel to the frame
      if (w.lock === null) w.lock = w.a - b.a;
      wt = clamp(-1000 * (w.a - b.a - w.lock) - 60 * (w.w - b.w), BRAKE);
      if (Math.abs(w.a - b.a - w.lock) > 0.5) w.lock = w.a - b.a;                     // too fast to hold: let it grind round
      torque -= wt;
    } else {
      w.lock = null;
      if (input.gas && driven && -w.w * ride.dir < tune.topSpin) wt = -ride.dir * tune.power;
    }
    w.vx += (Fx / WHEEL.m + gx * g) * DT; w.vy += (Fy / WHEEL.m + gy * g) * DT; w.w += wt / WHEEL.I * DT;
  }
  b.vx += (fx / BODY.m + gx * g) * DT; b.vy += (fy / BODY.m + gy * g) * DT; b.w += torque / BODY.I * DT;

  // move, then let the ground push back
  capSpeed(b); b.x += b.vx * DT; b.y += b.vy * DT; b.a += b.w * DT;
  for (const w of wheels) {
    capSpeed(w); w.x += w.vx * DT; w.y += w.vy * DT; w.a += w.w * DT;
    collide(ride, w);
  }

  // the rider hangs on: pulled along by the frame, a beat late, never pushing back on it
  const cs = cos(b.a), sn = sin(b.a), ox = -sn * CHEST_Y, oy = cs * CHEST_Y, tx = b.x + ox, ty = b.y + oy;
  const tvx = b.vx - b.w * oy, tvy = b.vy + b.w * ox;
  rider.vx += (RIDER_K * (tx - rider.x) + RIDER_C * (tvx - rider.vx) + gx * g) * DT;
  rider.vy += (RIDER_K * (ty - rider.y) + RIDER_C * (tvy - rider.vy) + gy * g) * DT;
  rider.x += rider.vx * DT; rider.y += rider.vy * DT;
  const ex = rider.x - tx, ey = rider.y - ty, e = dist(ex, ey);
  if (e > RIDER_SLACK) { rider.x = tx + ex / e * RIDER_SLACK; rider.y = ty + ey / e * RIDER_SLACK; rider.vx = tvx; rider.vy = tvy; }

  // what the head and wheels touch
  const head = headOf(ride);
  for (const q of near(world, head.x, head.y)) if (dist2(q, head.x, head.y) < HEAD_R * HEAD_R) return die(ride, 'head');
  const objects = world.level.objects;
  for (let i = 0; i < objects.length; i++) {
    if (ride.taken[i]) continue;
    const o = objects[i];
    if (!hits(o, head) && !hits(o, wheels[0]) && !hits(o, wheels[1])) continue;
    if (o.type === 'killer') return die(ride, 'killer');
    if (o.type === 'apple') {
      ride.taken[i] = true; ride.applesLeft--; ride.events.push('apple');
      if (o.gravity) { ride.gravity = DOWN[o.gravity]; ride.events.push('gravity'); }
    } else if (ride.applesLeft === 0) { ride.status = 'won'; ride.events.push('won'); return; }
  }
}

function endLean(ride) {
  const { body: b, leanSign: k, tune } = ride, spin = b.w * k;   // spin in the direction of the throw; the ground may have eaten some
  if (spin > 0) b.w -= k * Math.min(spin, tune.lean - tune.leanKeep);
  ride.leanT = 0;
}
function die(ride, cause) { ride.status = 'dead'; ride.cause = cause; ride.events.push('dead'); }
const clamp = (v, m) => v > m ? m : v < -m ? -m : v;
function capSpeed(o) { const v = dist(o.vx, o.vy); if (v > MAX_SPEED) { o.vx *= MAX_SPEED / v; o.vy *= MAX_SPEED / v; } }
const hits = (o, p) => (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < (TOUCH_R + p.r) ** 2;
function dist2(q, x, y) {
  const t = Math.max(0, Math.min(1, ((x - q.ax) * q.dx + (y - q.ay) * q.dy) / q.len2));
  return (x - q.ax - q.dx * t) ** 2 + (y - q.ay - q.dy * t) ** 2;
}

// A wheel against the ground: pushed out, no bounce (the springs do that), and endless grip, so it rolls and never slides.
function collide(ride, w) {
  const was = w.ground; w.ground = false;
  for (const q of near(ride.world, w.x, w.y)) {
    const t = Math.max(0, Math.min(1, ((w.x - q.ax) * q.dx + (w.y - q.ay) * q.dy) / q.len2));
    const nx0 = w.x - q.ax - q.dx * t, ny0 = w.y - q.ay - q.dy * t, d = dist(nx0, ny0);
    if (d >= w.r || d < 1e-9) continue;
    const nx = nx0 / d, ny = ny0 / d, vn = w.vx * nx + w.vy * ny;
    w.x += nx * (w.r - d); w.y += ny * (w.r - d);
    if (vn > 0) continue;                                  // already leaving
    w.vx -= vn * nx; w.vy -= vn * ny;
    const tx = -ny, ty = nx, slip = w.vx * tx + w.vy * ty - w.w * w.r;   // speed of the tread over the ground
    const j = -slip / (1 / WHEEL.m + w.r * w.r / WHEEL.I);
    w.vx += j / WHEEL.m * tx; w.vy += j / WHEEL.m * ty; w.w -= j * w.r / WHEEL.I;
    if (!was && vn < -2.5) { ride.events.push('thud'); ride.thud = -vn; }
    w.ground = true;
  }
}
