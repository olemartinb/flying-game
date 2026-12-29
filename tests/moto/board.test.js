import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildWorld, createRide, step, sin, cos } from '../../public/moto/physics.js';
import { LEVELS } from '../../public/moto/levels.js';
import { recorder, judge } from '../../public/moto/ghost.js';
import { cleanName } from '../../public/moto/board.js';
import { inputOf, HOLD } from './solver.js';

const rides = JSON.parse(readFileSync(new URL('./rides.json', import.meta.url), 'utf8'));
export function keysOf(level, ride) {      // the bot's ride as the game would record it: let go of turn for a step between presses
  const r = createRide(buildWorld(level)), rec = recorder();
  for (const k of ride) for (let i = 0; i < HOLD && r.status === 'riding'; i++) { const input = { ...inputOf(k), ...(i === HOLD - 1 && { turn: 0 }) }; rec.add(r.steps, input); step(r, input); }
  return { steps: r.steps, status: r.status, keys: rec.data };
}

test('our own sine and cosine agree with the real ones', () => {
  for (let x = -60; x < 60; x += 0.0137) { assert.ok(Math.abs(sin(x) - Math.sin(x)) < 1e-15, `sin ${x}`); assert.ok(Math.abs(cos(x) - Math.cos(x)) < 1e-15, `cos ${x}`); }
});
test('the judge gives a winning run its own time', () => {
  for (const id of ['first-furrow', 'round-the-room', 'harvest']) { const l = LEVELS.find(q => q.id === id), r = keysOf(l, rides[id]); assert.equal(r.status, 'won', id); assert.equal(judge(buildWorld(l), r.keys), r.steps); }
});
test('the judge turns down runs that crash, stop, never end or are nonsense', () => {
  const w = buildWorld(LEVELS[2]);
  for (const bad of ['0.1', '0.1,2.0', '0.2', '', 'abc', '<b>', null]) assert.equal(judge(w, bad), null, String(bad));
});
test('names are tidied', () => {
  assert.equal(cleanName('  Kari \n Nordmann  '), 'Kari Nordmann'); assert.equal(cleanName('Åse Ødegård'), 'Åse Ødegård'); assert.equal(cleanName('a'.repeat(40)).length, 16);
  assert.equal(cleanName('\u202Eevil'), 'evil'); for (const none of ['', '   ', '...', null, undefined, {}.x]) assert.equal(cleanName(none), '');
});
