import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorld, createRide, step } from '../../public/moto/physics.js';
import { LEVELS } from '../../public/moto/levels.js';
import { recorder, playGhost, stamp } from '../../public/moto/ghost.js';

test('a replayed ghost ends exactly where the run did', () => {
  const world = buildWorld(LEVELS[2]), r = createRide(world), rec = recorder();
  for (let i = 0; i < 4000 && r.status === 'riding'; i++) { const input = { gas: i % 700 < 330, right: i % 900 > 850, turn: i % 1500 > 1480 }; rec.add(r.steps, input); step(r, input); }
  const g = playGhost(world, rec.data); while (g.ride.steps < r.steps) g.step();
  assert.deepEqual([g.ride.body, g.ride.wheels, g.ride.taken, g.ride.status, g.ride.dir], [r.body, r.wheels, r.taken, r.status, r.dir]);
  assert.ok(rec.data.length < 500);
});
test('a changed level gets another stamp, the same level keeps its own', () => {
  const l = LEVELS[0]; assert.equal(stamp(l), stamp(structuredClone(l)));
  assert.notEqual(stamp(l), stamp({ ...l, objects: l.objects.slice(1) })); assert.equal(new Set(LEVELS.map(stamp)).size, LEVELS.length);
});
test('damaged data gives no ghost', () => { for (const bad of [null, undefined, '', 'x', '1.2,', '5.1,3.2', '1.z', {}, '1.1;2.0']) assert.equal(playGhost(buildWorld(LEVELS[0]), bad), null); });
