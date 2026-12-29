import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorld, clearance, createRide, headOf, SIZE } from '../../public/moto/physics.js';
import { LEVELS } from '../../public/moto/levels.js';
import { solve } from './solver.js';

const inAir = (polys, x, y) => {
  let odd = false;
  for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], [bx, by] = p[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};

for (const level of LEVELS) {
  const world = buildWorld(level);
  test(`${level.id}: everything sits in open air`, () => {
    for (const o of level.objects) assert.ok(inAir(level.polys, o.x, o.y) && clearance(world, o.x, o.y) >= SIZE.TOUCH_R, `${o.type} at ${o.x}, ${o.y}: ${clearance(world, o.x, o.y)}`);
    const r = createRide(world), h = headOf(r);
    for (const p of [...r.wheels, h]) assert.ok(inAir(level.polys, p.x, p.y) && clearance(world, p.x, p.y) >= p.r, 'start');
    assert.equal(level.objects.filter(o => o.type === 'flower').length, 1);
  });
  test(`${level.id}: can be finished`, () => {
    const s = solve(world);
    assert.ok(s, 'the bot found no way through'); console.log(`${level.id}: bot time ${s.time.toFixed(2)} s`);
  });
}
