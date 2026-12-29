import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DT, buildWorld, createRide, step, headOf } from '../../public/moto/physics.js';

const box = (w, h, objects = [], extra = {}) => ({
  id: 't', name: 't', polys: [[[-w, 0], [w, 0], [w, h], [-w, h]]], start: [0, 1.05], dir: 1,
  objects: objects.length ? objects : [{ type: 'flower', x: w - 1, y: h - 1 }], ...extra,
});
const ride = level => createRide(buildWorld(level));
const run = (r, seconds, input = {}) => { for (let i = 0, n = Math.round(seconds / DT); i < n; i++) step(r, input); return r; };

test('rests on flat ground, upright and still', () => {
  const r = run(ride(box(100, 30)), 3);
  assert.equal(r.status, 'riding');
  for (const w of r.wheels) assert.ok(Math.abs(w.y - w.r) < 0.01, `wheel at ${w.y}`);
  assert.ok(Math.abs(r.body.a) < 0.02 && Math.hypot(r.body.vx, r.body.vy) < 0.02);
});

test('gas drives the way the bike faces, and turning around reverses it', () => {
  const r = run(ride(box(500, 30)), 2, { gas: true });
  assert.ok(r.body.vx > 5, `vx ${r.body.vx}`);
  const l = ride(box(500, 30)); run(l, 0.5); step(l, { turn: true }); assert.equal(l.dir, -1); run(l, 2, { gas: true });
  assert.ok(l.body.vx < -5, `vx ${l.body.vx}`);
});

test('holding turn turns once', () => {
  const r = run(ride(box(100, 30)), 1, { turn: true });
  assert.equal(r.dir, -1);
});

test('the driven wheel rolls without slipping', () => {
  const r = run(ride(box(500, 30)), 2, { gas: true }), w = r.wheels[0];
  assert.ok(Math.abs(w.vx + w.w * w.r) < 0.05);
});

test('brake stops the bike and it stays upright from moderate speed', () => {
  const r = run(ride(box(500, 30)), 1.2, { gas: true });
  run(r, 4, { brake: true });
  assert.equal(r.status, 'riding'); assert.ok(Math.abs(r.body.vx) < 0.1, `vx ${r.body.vx}`);
});

test('leaning in the air turns the bike each way, with a cooldown', () => {
  const air = box(100, 400, [], { start: [0, 200] });
  const l = run(ride(air), 0.4, { left: true }), r = run(ride(air), 0.4, { right: true });
  assert.ok(l.body.a > 0.8, `left ${l.body.a}`); assert.ok(r.body.a < -0.8, `right ${r.body.a}`);
  const t = ride(air); let throws = 0;
  for (let i = 0; i < 1 / DT; i++) { step(t, { left: i % 2 === 0 }); throws += t.events.includes('lean'); }
  assert.ok(throws >= 2 && throws <= 3, `throws ${throws}`);
});

test('head on the ground kills', () => {
  const r = run(ride(box(100, 30, [], { start: [0, 3], angle: Math.PI })), 2);
  assert.equal(r.status, 'dead'); assert.equal(r.cause, 'head');
});

test('killer kills, and nothing moves afterwards', () => {
  const r = run(ride(box(100, 30, [{ type: 'killer', x: 5, y: 0.5 }, { type: 'flower', x: 50, y: 1 }])), 4, { gas: true });
  assert.equal(r.status, 'dead'); assert.equal(r.cause, 'killer');
  const { time } = r, x = r.body.x; run(r, 1, { gas: true });
  assert.equal(r.time, time); assert.equal(r.body.x, x);
});

test('the flower waits until every apple is eaten', () => {
  const r = run(ride(box(500, 30, [{ type: 'flower', x: 5, y: 0.6 }, { type: 'apple', x: 12, y: 0.6 }])), 6, { gas: true });
  assert.equal(r.applesLeft, 0); assert.equal(r.status, 'riding');
  const w = run(ride(box(500, 30, [{ type: 'apple', x: 5, y: 0.6 }, { type: 'flower', x: 12, y: 0.6 }])), 6, { gas: true });
  assert.equal(w.status, 'won'); assert.ok(w.time > 1 && w.time < 6);
});

test('a gravity apple changes which way is down', () => {
  const r = ride(box(100, 30, [{ type: 'apple', x: 3, y: 0.6, gravity: 'up' }, { type: 'flower', x: 90, y: 1 }]));
  run(r, 1.6, { gas: true });
  assert.deepEqual(r.gravity, [0, 1]); assert.ok(r.body.vy > 0);
});

test('same inputs, same run', () => {
  const go = () => { const r = ride(box(500, 30)); for (let i = 0; i < 2000; i++) step(r, { gas: i % 700 < 500, left: i % 400 === 0, brake: i % 900 > 850 }); return [headOf(r), r.body, r.wheels]; };
  assert.deepEqual(go(), go());
});

test('a 60 m fall does not go through the floor', () => {
  for (const angle of [0, 0.4, -0.4]) {
    const r = ride(box(100, 90, [], { start: [0, 60], angle }));
    for (let i = 0; i < 6 / DT; i++) { step(r, {}); for (const w of r.wheels) assert.ok(w.y > w.r - 0.05 && Number.isFinite(w.x), `wheel at ${w.y}`); }
  }
});
