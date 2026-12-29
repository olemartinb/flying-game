import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildWorld, clearance, createRide, headOf, SIZE } from '../../public/moto/physics.js';
import { LEVELS } from '../../public/moto/levels.js';
import { replay } from './solver.js';

const rides = JSON.parse(readFileSync(new URL('./rides.json', import.meta.url), 'utf8'));
const inAir = (polys, x, y) => {
  let odd = false;
  for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], [bx, by] = p[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};

test('ten levels, each with its own id, name and hint', () => {
  assert.equal(LEVELS.length, 10); assert.equal(new Set(LEVELS.map(l => l.id)).size, 10);
  for (const l of LEVELS) assert.ok(l.name && l.hint && l.look, l.id);
});

for (const level of LEVELS) {
  const world = buildWorld(level);
  test(`${level.id}: outlines never cross themselves, everything sits in open air`, () => {
    const S = world.segs, side = (a, x, y) => Math.sign(a.dx * (y - a.ay) - a.dy * (x - a.ax));
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const a = S[i], b = S[j];
      if (side(a, b.ax, b.ay) * side(a, b.ax + b.dx, b.ay + b.dy) < 0 && side(b, a.ax, a.ay) * side(b, a.ax + a.dx, a.ay + a.dy) < 0) assert.fail(`ground crosses itself at ${a.ax}, ${a.ay}`);
    }
    for (const o of level.objects) assert.ok(inAir(level.polys, o.x, o.y) && clearance(world, o.x, o.y) >= SIZE.TOUCH_R, `${o.type} at ${o.x}, ${o.y}: ${clearance(world, o.x, o.y)}`);
    const r = createRide(world), h = headOf(r);
    for (const p of [...r.wheels, h]) assert.ok(inAir(level.polys, p.x, p.y) && clearance(world, p.x, p.y) >= p.r, 'start');
    assert.equal(level.objects.filter(o => o.type === 'flower').length, 1);
  });
  test(`${level.id}: can be finished`, () => {
    // stale after editing a level? node tests/moto/find-rides.js <id>
    assert.ok(rides[level.id], 'no winning ride is known'); const r = replay(world, [...rides[level.id]]);
    assert.equal(r.status, 'won', `the recorded ride ends ${r.status} (${r.cause}) at ${r.body.x.toFixed(1)}, ${r.body.y.toFixed(1)}`);
  });
}
