// Lets the bot find a winning ride for each level and keeps its keys in rides.json, so the tests only have to replay them.
//   node tests/moto/find-rides.js              every level, a few at a time
//   node tests/moto/find-rides.js the-hook     only the ones named
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { buildWorld } from '../../public/moto/physics.js';
import { LEVELS } from '../../public/moto/levels.js';
import { solve } from './solver.js';

const file = new URL('./rides.json', import.meta.url);
if (!isMainThread) {
  const world = buildWorld(LEVELS.find(l => l.id === workerData)); let s = null;
  for (const beam of [80, 250, 700]) if ((s = solve(world, { beam }))) break;
  parentPort.postMessage(s);
} else {
  let rides = {}; try { rides = JSON.parse(readFileSync(file, 'utf8')); } catch { /* first time */ }
  const names = process.argv.slice(2), todo = LEVELS.map(l => l.id).filter(id => !names.length || names.includes(id));
  const next = () => {
    const id = todo.shift(); if (!id) return; const t = Date.now();
    new Worker(new URL(import.meta.url), { workerData: id }).on('message', s => {
      console.log(id.padEnd(16), s ? `${s.time.toFixed(2)} s` : 'NO WAY FOUND', `(searched ${((Date.now() - t) / 1000).toFixed(0)} s)`);
      if (s) rides[id] = s.keys.join(''); else delete rides[id];
      writeFileSync(file, JSON.stringify(rides, null, 1) + '\n'); next();
    }).on('error', e => { console.log(id, e.message); next(); });
  };
  for (let i = 0; i < Math.max(1, availableParallelism() - 1); i++) next();
}
