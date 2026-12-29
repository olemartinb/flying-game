// Finds a way through a level with real inputs: a beam search that keeps the most promising rides and tries every
// key for a tenth of a second at a time. Proves a level can be finished; it isn't out to set a record.
import { createRide, step, headOf } from '../../public/moto/physics.js';

const KEYS = [{ gas: 1 }, {}, { gas: 1, left: 1 }, { gas: 1, right: 1 }, { left: 1 }, { right: 1 }, { brake: 1 }, { turn: 1, gas: 1 }];
const HOLD = 48;
const clone = r => ({ ...r, body: { ...r.body }, rider: { ...r.rider }, wheels: r.wheels.map(w => ({ ...w })), taken: r.taken.slice(), events: [] });

export function solve(world, { beam = 80, seconds = 60 } = {}) {
  const { objects, route } = world.level, stops = route.map(i => (typeof i === 'number' ? { ...objects[i], i } : { x: i[0], y: i[1] }));
  const legs = stops.map((s, k) => (k + 1 < stops.length ? Math.hypot(stops[k + 1].x - s.x, stops[k + 1].y - s.y) : 0));
  const after = legs.map((_, k) => legs.slice(k).reduce((a, b) => a + b, 0));
  let list = [{ ride: createRide(world), next: 0, path: null }];
  for (let t = 0; t < seconds * 10; t++) {
    const pool = [];
    for (const n of list) for (let k = 0; k < KEYS.length; k++) {
      const ride = clone(n.ride); ride.turnHeld = false;
      let next = n.next;
      for (let i = 0; i < HOLD && ride.status === 'riding'; i++) step(ride, KEYS[k]);
      const path = { k, up: n.path };
      if (ride.status === 'won') { const keys = []; for (let p = path; p; p = p.up) keys.unshift(p.k); return { time: ride.time, keys }; }
      if (ride.status === 'dead') continue;
      while (next < stops.length - 1 && (stops[next].i !== undefined ? ride.taken[stops[next].i] : Math.hypot(ride.body.x - stops[next].x, ride.body.y - stops[next].y) < 2)) next++;
      const s = stops[next], b = ride.body, h = headOf(ride), [gx, gy] = ride.gravity;
      const upright = -((h.x - b.x) * gx + (h.y - b.y) * gy);
      const d = Math.hypot(s.x - b.x, s.y - b.y), toward = ((s.x - b.x) * b.vx + (s.y - b.y) * b.vy) / (d + 0.1);
      pool.push({ ride, next, path, cost: after[next] + d - 0.5 * toward - 1.5 * upright + 0.4 * Math.abs(b.w) + (ride.dir * (s.x - b.x) < 0 ? 1.5 : 0) });
    }
    // keep the best, but at most a few that are nearly the same
    pool.sort((a, b) => a.cost - b.cost); const seen = new Map(); list = [];
    for (const n of pool) {
      const b = n.ride.body, id = `${n.next}|${Math.round(b.x)}|${Math.round(b.y)}|${Math.round(b.a * 2)}|${Math.round(b.vx / 2)}|${n.ride.dir}`, c = seen.get(id) || 0;
      if (c >= 1) continue; seen.set(id, c + 1); list.push(n); if (list.length >= beam) break;
    }
    if (!list.length) return null;
  }
  return null;
}
// rides a list of keys, one per tenth of a second, from the start
export function replay(world, keys) {
  const ride = createRide(world);
  for (const k of keys) { ride.turnHeld = false; for (let i = 0; i < HOLD && ride.status === 'riding'; i++) step(ride, KEYS[k]); }
  return ride;
}
export const inputOf = k => KEYS[k];
export { HOLD };
