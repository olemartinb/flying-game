// carrotomania.olemart.in: the files of public/moto, and /api for the leaderboards.
// A time is never taken on trust: the run comes in as its key presses and is ridden again here, with the game's own physics.
import { DurableObject } from 'cloudflare:workers';
import FILES from './files.js';      // made by pack.js
import { buildWorld } from '../../public/moto/physics.js';
import { LEVELS } from '../../public/moto/levels.js';
import { judge, stamp } from '../../public/moto/ghost.js';
import { cleanName } from '../../public/moto/board.js';

const TOP = 20, MOST_KEYS = 24000, PER_MINUTE = 40;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// one board per level and version of it, so changing a level starts a fresh board
export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.seen = new Map();
    this.sql.exec('CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY, player TEXT NOT NULL UNIQUE, name TEXT NOT NULL, steps INTEGER NOT NULL, keys TEXT NOT NULL, at INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS by_time ON runs (steps, at)');
  }
  top(player) {
    const rows = this.sql.exec('SELECT id, player, name, steps FROM runs ORDER BY steps, at LIMIT ?', TOP).toArray().map((r, i) => ({ rank: i + 1, id: r.id, name: r.name, steps: r.steps, me: r.player === player }));
    const total = this.sql.exec('SELECT COUNT(*) AS n FROM runs').one().n, [mine] = this.sql.exec('SELECT name, steps, at FROM runs WHERE player = ?', player).toArray();
    const me = mine ? { rank: 1 + this.sql.exec('SELECT COUNT(*) AS n FROM runs WHERE steps < ? OR (steps = ? AND at < ?)', mine.steps, mine.steps, mine.at).one().n, name: mine.name, steps: mine.steps, me: true } : null;
    const [ahead] = mine ? this.sql.exec('SELECT id, name, steps FROM runs WHERE steps < ? OR (steps = ? AND at < ?) ORDER BY steps DESC, at DESC LIMIT 1', mine.steps, mine.steps, mine.at).toArray() : [];
    return { rows, total, me, ahead: ahead || null };
  }
  // just the record and your own place, for the level menu
  lead(player) { const { rows, total, me } = this.top(player); return { first: rows[0] || null, total, me }; }
  // one rider's run, for others to race as a ghost
  run(id) { return this.sql.exec('SELECT name, steps, keys FROM runs WHERE id = ?', id).toArray()[0] || null; }
  // asked before the ride is replayed, since that is what costs
  allow(who) {
    const now = Date.now(), s = this.seen.get(who); if (this.seen.size > 5000) this.seen.clear();
    if (!s || now - s.from > 60000) { this.seen.set(who, { from: now, n: 1 }); return true; }
    return ++s.n <= PER_MINUTE;
  }
  save(id, player, name, keys, who) {
    if (!this.allow(who)) return { error: 'Too many runs at once. Wait a minute.', status: 429 };
    const [old] = this.sql.exec('SELECT steps, keys FROM runs WHERE player = ?', player).toArray();
    if (old && old.keys === keys) this.sql.exec('UPDATE runs SET name = ? WHERE player = ?', name, player);      // the same run again: a new name
    else {
      const steps = judge(buildWorld(LEVELS.find(l => l.id === id)), keys);
      if (steps === null) return { error: 'That run does not reach the flower.', status: 422 };
      if (!old) this.sql.exec('INSERT INTO runs (player, name, steps, keys, at) VALUES (?, ?, ?, ?, ?)', player, name, steps, keys, Date.now());
      else if (steps < old.steps) this.sql.exec('UPDATE runs SET name = ?, steps = ?, keys = ?, at = ? WHERE player = ?', name, steps, keys, Date.now(), player);
      else this.sql.exec('UPDATE runs SET name = ? WHERE player = ?', name, player);
    }
    return this.top(player);
  }
}

// the phone's secret id is only ever kept scrambled
const scramble = async id => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('carrotomania:' + id)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');

// always asked for afresh (a few bytes when nothing changed), so nobody plays with half an old version
function file(req, path) {
  const f = FILES[path === '/index.html' ? '/' : path]; if (!f) return new Response('not found', { status: 404 });
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('not like that', { status: 405 });
  const [type, hash, body] = f, headers = { 'Content-Type': type, ETag: `"${hash}"`, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
  if ((req.headers.get('if-none-match') || '').includes(hash)) return new Response(null, { status: 304, headers });
  return new Response(req.method === 'HEAD' ? null : Uint8Array.from(atob(body), ch => ch.charCodeAt(0)), { headers });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), id = url.searchParams.get('level'), level = LEVELS.find(l => l.id === id);
    if (!url.pathname.startsWith('/api/')) return file(req, url.pathname);
    if (!['/api/board', '/api/records'].includes(url.pathname)) return json({ error: 'Nothing here.' }, 404);
    const secret = req.headers.get('x-player') || '', player = /^[\w-]{16,64}$/.test(secret) ? await scramble(secret) : '';
    const boardOf = l => env.BOARD.get(env.BOARD.idFromName(`${l.id}:${stamp(l)}`));
    if (url.pathname === '/api/records') return req.method === 'GET' ? json({ records: Object.fromEntries(await Promise.all(LEVELS.map(async l => [l.id, await boardOf(l).lead(player)]))) }) : json({ error: 'Not like that.' }, 405);
    if (!level) return json({ error: 'No such level.' }, 404);
    const board = boardOf(level);
    if (req.method === 'GET' && url.searchParams.has('run')) {
      const run = await board.run(Math.floor(+url.searchParams.get('run')) || 0);
      return run ? json({ ...run, stamp: stamp(level) }) : json({ error: 'That run is gone.' }, 404);
    }
    if (req.method === 'GET') return json(await board.top(player));
    if (req.method !== 'POST') return json({ error: 'Not like that.' }, 405);
    if (+(req.headers.get('content-length') || 0) > MOST_KEYS + 1000) return json({ error: 'That run is too long.' }, 413);
    let m; try { m = JSON.parse(await req.text()); } catch { return json({ error: 'Unreadable.' }, 400); }
    const name = cleanName(m?.name);
    if (!player || !name || typeof m.keys !== 'string' || m.keys.length > MOST_KEYS) return json({ error: 'A name and a run are needed.' }, 400);
    if (m.stamp !== stamp(level)) return json({ error: 'This level has changed. Reload the page.' }, 409);
    const out = await board.save(id, player, name, m.keys, req.headers.get('cf-connecting-ip') || player);
    return out.error ? json({ error: out.error }, out.status) : json(out);
  },
};
