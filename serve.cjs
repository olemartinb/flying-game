// Carrot Flight server: static files + multiplayer relay on one port, no dependencies.
//   node serve.cjs           -> http://localhost:5178  (friends on your network: http://<your-ip>:5178)
// The game itself is public/index.html; on Cloudflare the same file is served by the Worker in src/worker.ts.
// The relay is dumb on purpose: each client simulates itself and the server forwards
// state snapshots (~20/s) to everyone else. Same shape ports to Unreal replication later.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const PORT = +process.env.PORT || 5178, ROOT = path.join(__dirname, 'public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  let url; try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }   // a bad %-escape would crash the server
  if (/^\/(serve\.c?js|package\.json|bun\.lock|node_modules)/.test(url) || url.startsWith('/.')) { res.writeHead(404); return res.end(); }
  if (url === '/info') {
    // .public-url holds the current tunnel link (written when a cloudflared quick tunnel starts)
    let publicUrl = ''; try { publicUrl = fs.readFileSync(path.join(__dirname, '.public-url'), 'utf8').trim(); } catch {}
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ urls: lanUrls(), publicUrl, online: clients.size }));
  }
  const p = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (e, d) => {
    if (e) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(d);
  });
});

function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push(`http://${a.address}:${PORT}`);
  // home Wi-Fi addresses first (virtual adapters like WSL/Hyper-V usually sit on 172.x)
  const rank = u => /\/\/192\.168\./.test(u) ? 0 : /\/\/10\./.test(u) ? 1 : 2;
  return out.sort((a, b) => rank(a) - rank(b));
}

// ---------------- minimal WebSocket (RFC 6455, text frames) ----------------
const clients = new Map();
let nextId = 1;
const COLORS = 6;

server.on('upgrade', (req, socket) => {
  if (req.url !== '/ws' || !req.headers['sec-websocket-key']) return socket.destroy();
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  const used = new Set([...clients.values()].map(c => c.color));
  let color = 0; while (used.has(color) && color < COLORS - 1) color++;
  const c = { id: nextId++, socket, buf: Buffer.alloc(0), name: null, color, best: 0 };
  socket.on('data', d => { c.buf = Buffer.concat([c.buf, d]); try { readFrames(c); } catch (e) { socket.destroy(); } });
  socket.on('close', () => drop(c));
  socket.on('error', () => drop(c));
});

function readFrames(c) {
  for (;;) {
    const b = c.buf;
    if (b.length < 2) return;
    const op = b[0] & 0x0f, masked = b[1] & 0x80;
    let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
    if (len > 1 << 20) throw new Error('frame too big');
    const maskAt = off; if (masked) off += 4;
    if (b.length < off + len) return;
    const payload = Buffer.from(b.subarray(off, off + len));
    if (masked) for (let i = 0; i < payload.length; i++) payload[i] ^= b[maskAt + (i & 3)];
    c.buf = b.subarray(off + len);
    if (op === 1) onMessage(c, payload.toString('utf8'));
    else if (op === 8) { c.socket.end(); return; }
    else if (op === 9) sendRaw(c, payload, 0xA);
  }
}
function sendRaw(c, data, op = 1) {
  if (c.socket.destroyed) return;
  const p = Buffer.isBuffer(data) ? data : Buffer.from(data);
  let h;
  if (p.length < 126) h = Buffer.from([0x80 | op, p.length]);
  else if (p.length < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(p.length, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(p.length), 2); }
  c.socket.write(Buffer.concat([h, p]));
}
const send = (c, obj) => sendRaw(c, JSON.stringify(obj));
function broadcast(obj, except) {
  const s = JSON.stringify(obj);
  for (const o of clients.values()) if (o !== except && o.name) sendRaw(o, s);
}
const info = c => ({ id: c.id, name: c.name, color: c.color, best: c.best, char: c.char });
const cleanChar = x => String(x || 'carrot').replace(/[^a-z]/g, '').slice(0, 16) || 'carrot';
const vec3 = a => Array.isArray(a) && a.length === 3 ? a.map(x => Math.round((+x || 0) * 100) / 100) : [0, 0, 0];
// a state snapshot is forwarded to everyone, so rebuild it from known numeric fields: no strings, no extra keys
const MODES = new Set(['fly', 'ground', 'slide', 'crash', 'countdown', 'menu']);
const n2 = x => Math.round((Number.isFinite(+x) ? +x : 0) * 100) / 100, n4 = x => Math.round((Number.isFinite(+x) ? +x : 0) * 1e4) / 1e4;
const isArr = (a, n) => Array.isArray(a) && a.length === n;
const cleanSnap = (m, id) => !isArr(m.p, 3) || !isArr(m.q, 4) || !isArr(m.v, 3) ? null : ({
  t: 's', id, ts: Math.round(+m.ts || 0),
  p: vec3(m.p), q: m.q.map(n4), v: vec3(m.v),
  th: n2(m.th), bo: m.bo ? 1 : 0, br: m.br ? 1 : 0, l: n2(m.l), m: MODES.has(m.m) ? m.m : 'fly',
  pi: n2(m.pi), ro: n2(m.ro), r: Math.round(+m.r || 0), ln: m.ln ? 1 : 0, cr: n2(m.cr),
  sc: Math.round(+m.sc || 0), fi: m.fi ? 1 : 0, k: Math.round(+m.k || 0), hp: Number.isFinite(+m.hp) ? Math.round(+m.hp) : 100,
  cu: Math.max(0, Math.min(2, Math.round(+m.cu || 0))),
});

// top-speed board: best km/h per name, top 10, kept in .leaderboard.json next to this file
const LB_FILE = path.join(__dirname, '.leaderboard.json');
let board = []; try { board = JSON.parse(fs.readFileSync(LB_FILE, 'utf8')); } catch {}
function submitSpeed(c, v, ch) {
  v = Math.round(+v); if (!(v > 0 && v < 3000)) return;
  const key = c.name.toLowerCase(), cur = board.find(e => e.name.toLowerCase() === key);
  if (cur && cur.v >= v) return;
  if (cur) Object.assign(cur, { v, char: ch, at: Date.now() }); else board.push({ name: c.name, v, char: ch, at: Date.now() });
  board.sort((a, b) => b.v - a.v); board = board.slice(0, 10);
  fs.writeFile(LB_FILE, JSON.stringify(board), () => {});
  broadcast({ t: 'lb', top: board });
}
// hits are decided by the shooter's screen; cap how many one client can claim (~14/s)
function allowHit(c) {
  const now = Date.now(); c.tok = Math.min(20, (c.tok ?? 20) + (now - (c.tokT || now)) * 0.014); c.tokT = now;
  if (c.tok < 1) return false; c.tok -= 1; return true;
}

// every message costs one token: ~50/s with a burst of 80 (20 snapshots/s plus events); a flood is dropped, not fanned out
function allowMsg(c) {
  const now = Date.now(); c.mtok = Math.min(80, (c.mtok ?? 80) + (now - (c.mT || now)) * 0.05); c.mT = now;
  if (c.mtok < 1) return false; c.mtok -= 1; return true;
}
// a race restarts everyone's run: one per player per 8 s, and none within 3 s of the last one
let lastRace = 0;
function allowRace(c) {
  const now = Date.now();
  if (now - (c.raceT || 0) < 8000 || now - lastRace < 3000) return false;
  c.raceT = lastRace = now; return true;
}

// ---------------- SKY CUP: the relay runs the match (public/cup.js, shared with the game) ----------------
// Players in the cup join one match; once two are in, it plays: the relay steps the tomato, takes each player's
// touches (checked against where their last snapshot put them) and sends the tomato, the score and the clock to
// the players in the cup.
let cup = null, cupTimer = null, cupLast = 0;
import('./public/cup.js').then(m => { cup = new m.CupMatch(cupSend, { minPlayers: 2 }); }, e => console.log('Sky Cup off:', e.message));
function cupSend(obj) { const s = JSON.stringify(obj); for (const o of clients.values()) if (o.cup && o.name) sendRaw(o, s); }
function cupClock() {
  const run = cup && cup.needsTick();
  if (run && !cupTimer) { cupLast = Date.now(); cupTimer = setInterval(cupTick, 1000 / 30); }
  else if (!run && cupTimer) { clearInterval(cupTimer); cupTimer = null; }
}
function cupTick() {
  const now = Date.now(); let left = Math.min(0.1, (now - cupLast) / 1000); cupLast = now;
  while (left > 1e-6) { const h = Math.min(1 / 120, left); cup.tick(h); left -= h; }   // the same 120 Hz steps the game takes
  cupClock();
}
// a touch the relay believes: you're in the cup, and near where your last snapshot (at most 0.6 s old) had you
function cupTouch(c, m) {
  if (!cup || !c.cup || !c.snapP || Date.now() - c.snapT > 600) return;
  const p = vec3(m.p), v = vec3(m.v), sp = Math.hypot(...v);
  if (Math.hypot(p[0] - c.snapP[0], p[1] - c.snapP[1], p[2] - c.snapP[2]) > 30) return;
  if (sp > 160) for (let i = 0; i < 3; i++) v[i] *= 160 / sp;
  if (!cup.has(c.id)) cup.join(c.id, c.name);
  cup.touch(c.id, p, v, +m.pw || 1, 12);
  cupClock();
}

// ---------------- game protocol ----------------
function onMessage(c, text) {
  if (!allowMsg(c)) return;
  let m; try { m = JSON.parse(text); } catch { return; }
  if (!m || typeof m !== 'object') return;
  if (m.t === 'hello' && !c.name) {
    c.name = String(m.name || 'Carrot').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 16) || 'Carrot';
    c.char = cleanChar(m.char);
    clients.set(c.id, c);
    send(c, { t: 'welcome', id: c.id, color: c.color, urls: lanUrls(), players: [...clients.values()].filter(o => o !== c && o.name).map(info), lb: board });
    broadcast({ t: 'join', ...info(c) }, c);
    console.log(`+ ${c.name} joined (${clients.size} online)`);
  } else if (!c.name) {
    return;
  } else if (m.t === 's') {
    const s = cleanSnap(m, c.id); if (s) { broadcast(s, c); c.snapP = s.p; c.snapT = Date.now(); }   // state snapshot -> everyone else (malformed ones are dropped)
  } else if (m.t === 'fin') {
    const time = +m.time;
    if (time > 0) { if (!c.best || time < c.best) c.best = time; broadcast({ t: 'fin', id: c.id, time, best: c.best }); }
  } else if (m.t === 'char') {
    c.char = cleanChar(m.char); broadcast({ t: 'char', id: c.id, char: c.char }, c);
  } else if (m.t === 'race') {
    if (!allowRace(c)) return;
    broadcast({ t: 'race', by: c.name });               // everyone, including sender, starts the countdown
    console.log(`> race started by ${c.name}`);
  } else if (m.t === 'hit') {                           // shooter says they hit someone -> that player
    const to = clients.get(+m.to);
    if (to && to !== c && to.name && allowHit(c)) send(to, { t: 'hit', by: c.id, w: m.w === 'msl' ? 'msl' : 'pea' });
  } else if (m.t === 'down') {                          // victim says they were shot down -> everyone
    broadcast({ t: 'kill', by: +m.by || 0, id: c.id });
  } else if (m.t === 'msl') {                           // a chili missile launch -> everyone else draws it
    broadcast({ t: 'msl', id: c.id, mid: +m.mid || 0, to: +m.to || 0, p: vec3(m.p), v: vec3(m.v) }, c);
  } else if (m.t === 'flr') {
    broadcast({ t: 'flr', id: c.id }, c);
  } else if (m.t === 'spd') {
    submitSpeed(c, m.v, cleanChar(m.char));
  } else if (m.t === 'cup') {                           // in or out of the Sky Cup
    if (!cup) return;
    c.cup = !!m.on;
    if (c.cup) cup.join(c.id, c.name); else cup.leave(c.id);
    cupClock();
  } else if (m.t === 'ct') {                            // "I hit the tomato"
    cupTouch(c, m);
  }
}
function drop(c) {
  if (!clients.has(c.id)) return;
  clients.delete(c.id);
  if (cup && c.cup) { c.cup = false; cup.leave(c.id); cupClock(); }
  broadcast({ t: 'leave', id: c.id });
  console.log(`- ${c.name} left (${clients.size} online)`);
}

server.listen(PORT, () => {
  console.log(`Carrot Flight on http://localhost:${PORT}`);
  for (const u of lanUrls()) console.log(`Friends on your network: ${u}`);
});
