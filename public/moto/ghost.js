// A ghost is only the keys of an earlier ride. The physics gives the same ride for the same keys, so replaying them
// brings the whole run back, exactly, from a few hundred characters.
import { TUNE, createRide, step } from './physics.js';

const KEYS = ['gas', 'brake', 'left', 'right', 'turn'];

// changes whenever the level or the bike does, so an old ghost is never replayed on ground it didn't ride
export function stamp(level) {
  const s = JSON.stringify([level.polys, level.objects, level.start, level.dir, level.angle, TUNE]); let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// notes the step at which the keys changed, and to what
export function recorder() {
  const out = []; let last = 0;
  return {
    add(at, input) { const k = KEYS.reduce((m, name, i) => m | (input[name] ? 1 << i : 0), 0); if (k !== last) { out.push(at.toString(36) + '.' + k.toString(36)); last = k; } },
    get data() { return out.join(','); },
  };
}

export function playGhost(world, data) {
  if (typeof data !== 'string' || !/^[0-9a-z]+\.[0-9a-z](,[0-9a-z]+\.[0-9a-z])*$/.test(data)) return null;
  const marks = data.split(',').map(m => m.split('.').map(v => parseInt(v, 36)));
  if (marks.some(([at, k], i) => k > 31 || (i && at <= marks[i - 1][0]))) return null;
  const ride = createRide(world), input = {}; let next = 0;
  return {
    ride,
    step() {
      while (next < marks.length && marks[next][0] <= ride.steps) { const k = marks[next++][1]; KEYS.forEach((name, i) => { input[name] = !!(k & 1 << i); }); }
      step(ride, input);
    },
  };
}

// rides a list of keys from start to finish: how many steps it took, or null if it doesn't win
export function judge(world, data, most = 480 * 300) {
  const g = playGhost(world, data); if (!g) return null;
  while (g.ride.status === 'riding' && g.ride.steps < most) g.step();
  return g.ride.status === 'won' ? g.ride.steps : null;
}
