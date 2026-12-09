// SKY CUP: two teams, one giant tomato, a glass arena floating above the clouds. Fly into the tomato to knock it
// through the other team's goal (a round hole in their end wall). This file is the rules and the ball, shared by
// the game (solo practice, and the ball you see online) and the relay (which runs the real match online), so all
// three agree. Plain JavaScript with no imports: the browser, the Cloudflare Worker and Node all load it as is.

export const ARENA = { cx: 50, cz: -600, y0: 520, y1: 670, hx: 110, hz: 180 };   // floor, ceiling, half-width (x), half-length (z)
export const BALL = { r: 5, grav: 7, drag: 0.0004, bounce: 0.72, maxV: 140, floorFric: 0.6 };
export const GOAL = { r: 22, y: ARENA.y0 + 24 };          // the hole in each end wall (low enough for a rolling tomato): team 0 defends +z (south), team 1 defends -z
export const HIT = { reach: 1.8, mass: 2.2, e: 0.65, kick: 5, recoil: 0.3 };
export const TIMES = { match: 180, kick: 3, goal: 4, end: 8 };
export const TEAMS = [{ name: 'ORANGE', css: '#ff8a1f', hex: 0xff8a1f }, { name: 'TEAL', css: '#1fd1c1', hex: 0x1fd1c1 }];

// where each team's goal is: the end wall at z = cz + side * hz
export const goalSide = team => (team === 0 ? 1 : -1);
// kick-off spot for a player: back near your own goal, spread across the width, facing the tomato
export function kickSpot(team, slot) {
  const s = goalSide(team), xs = [0, -40, 40, -75, 75, -20, 20];
  return { p: [ARENA.cx + xs[slot % xs.length], ARENA.y0 + 35 + (slot % 2) * 12, ARENA.cz + s * (ARENA.hz - 45)], d: [0, 0, -s] };
}
export const newBall = () => ({ p: [ARENA.cx, ARENA.y0 + 40, ARENA.cz], v: [0, 0, 0] });

// one step of the tomato: gravity, air drag, bounces off the arena. Returns the team that just scored, or -1.
export function stepBall(b, dt) {
  const A = ARENA, R = BALL.r, p = b.p, v = b.v;
  v[1] -= BALL.grav * dt;
  let sp = Math.hypot(v[0], v[1], v[2]);
  if (sp > 0) { const k = Math.max(0, 1 - BALL.drag * sp * dt) * (sp > BALL.maxV ? BALL.maxV / sp : 1); v[0] *= k; v[1] *= k; v[2] *= k; }
  p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
  // floor and ceiling (rolling on the floor slows it down)
  if (p[1] < A.y0 + R) { p[1] = A.y0 + R; if (v[1] < 0) v[1] = -v[1] * BALL.bounce; if (v[1] < 1.5) { v[1] = 0; const f = Math.max(0, 1 - BALL.floorFric * dt); v[0] *= f; v[2] *= f; } }
  if (p[1] > A.y1 - R) { p[1] = A.y1 - R; if (v[1] > 0) v[1] = -v[1] * BALL.bounce; }
  // side walls
  if (p[0] < A.cx - A.hx + R) { p[0] = A.cx - A.hx + R; if (v[0] < 0) v[0] = -v[0] * BALL.bounce; }
  if (p[0] > A.cx + A.hx - R) { p[0] = A.cx + A.hx - R; if (v[0] > 0) v[0] = -v[0] * BALL.bounce; }
  // end walls, each with a goal hole: through the hole is a goal, the rim of the hole is a hoop it can ring off
  for (let team = 0; team < 2; team++) {
    const s = goalSide(team), wz = A.cz + s * A.hz, out = s * (p[2] - wz);   // out > 0: past the wall
    if (out < -R) continue;
    const dx = p[0] - A.cx, dy = p[1] - GOAL.y, rr = Math.hypot(dx, dy);
    if (rr >= GOAL.r) {                                  // the wall itself
      if (out > -R && out < R * 2) { p[2] = wz - s * R; if (s * v[2] > 0) v[2] = -v[2] * BALL.bounce; }
      continue;
    }
    if (out > R * 0.5) return 1 - team;                  // mostly through the hole: the other team scores
    const ex = GOAL.r - rr, d = Math.hypot(ex, out);     // the hoop: a circle in the wall plane
    if (d < R && d > 1e-6) {
      const ux = rr > 1e-6 ? dx / rr : 0, uy = rr > 1e-6 ? dy / rr : 1;
      const nx = -ux * ex / d, ny = -uy * ex / d, nz = s * out / d;     // from the rim toward the ball's centre
      p[0] += nx * (R - d); p[1] += ny * (R - d); p[2] += nz * (R - d);
      const vn = v[0] * nx + v[1] * ny + v[2] * nz;
      if (vn < 0) { const k = (1 + BALL.bounce) * vn; v[0] -= k * nx; v[1] -= k * ny; v[2] -= k * nz; }
    }
  }
  return -1;
}

// a flyer (centre pp, velocity pv) touching the tomato. Pushes the tomato out and gives it the hit; returns the
// flyer's recoil (n: unit vector toward the tomato, dv: speed to take off along it, j: how hard the tomato was hit),
// or null. slack lets the relay accept a hit seen a little earlier on a laggy screen.
export function hitBall(b, pp, pv, power = 1, slack = 0) {
  const dx = b.p[0] - pp[0], dy = b.p[1] - pp[1], dz = b.p[2] - pp[2], d = Math.hypot(dx, dy, dz), rr = BALL.r + HIT.reach;
  if (d >= rr + slack || d < 1e-6) return null;
  const nx = dx / d, ny = dy / d, nz = dz / d;
  if (d < rr) { const o = rr - d + 0.01; b.p[0] += nx * o; b.p[1] += ny * o; b.p[2] += nz * o; }
  const vn = (pv[0] - b.v[0]) * nx + (pv[1] - b.v[1]) * ny + (pv[2] - b.v[2]) * nz;    // how fast you close on it
  if (vn <= 0) return null;
  const j = ((1 + HIT.e) * vn * HIT.mass / (HIT.mass + 1) + HIT.kick) * power;
  b.v[0] += nx * j; b.v[1] += ny * j; b.v[2] += nz * j;
  const sp = Math.hypot(b.v[0], b.v[1], b.v[2]);
  if (sp > BALL.maxV) { const k = BALL.maxV / sp; b.v[0] *= k; b.v[1] *= k; b.v[2] *= k; }
  return { n: [nx, ny, nz], dv: vn * HIT.recoil, j };
}

// The match: who's on which team, the score, the clock and the phases (wait for players, kick-off countdown, play,
// goal pause, full time). emit(msg) sends a message to everyone in the match; the game's practice mode and the
// relay both drive it by calling join/leave/touch and tick(dt).
export class CupMatch {
  constructor(emit, { minPlayers = 2 } = {}) {
    this.emit = emit; this.min = minPlayers;
    this.players = new Map();       // id -> { id, name, team, slot, bot }
    this.ball = newBall(); this.score = [0, 0]; this.phase = 'wait'; this.t = 0; this.clock = TIMES.match; this.ot = false;
    this.last = 0; this.lastTeam = -1; this.bAcc = 0; this.sAcc = 0; this.ended = false; this.hits = 0;
  }
  has(id) { return this.players.has(id); }
  needsTick() { return this.phase !== 'wait'; }
  roster() { return [...this.players.values()].map(p => [p.id, p.team, p.slot, p.name, p.bot ? 1 : 0]); }
  state() { return { t: 'cs', ph: this.phase, sc: this.score, clk: Math.max(0, Math.round(this.clock * 10) / 10), ot: this.ot ? 1 : 0, pt: Math.round(this.t * 10) / 10, ro: this.roster() }; }
  sendBall() { this.emit({ t: 'cb', p: this.ball.p.map(x => Math.round(x * 100) / 100), v: this.ball.v.map(x => Math.round(x * 100) / 100), by: this.last, h: this.hits }); }
  join(id, name, bot = false) {
    if (!this.players.has(id)) {
      const n = [0, 0]; for (const p of this.players.values()) n[p.team]++;
      const team = n[1] < n[0] ? 1 : 0, used = new Set([...this.players.values()].filter(p => p.team === team).map(p => p.slot));
      let slot = 0; while (used.has(slot)) slot++;
      this.players.set(id, { id, name: String(name || 'Carrot'), team, slot, bot: !!bot });
    }
    if (this.phase === 'wait' && this.players.size >= this.min) this.newMatch();
    else this.emit(this.state());
  }
  leave(id) {
    if (!this.players.delete(id)) return;
    if (this.players.size < this.min) { this.phase = 'wait'; this.ball = newBall(); this.score = [0, 0]; }
    this.emit(this.state());
  }
  newMatch() { this.score = [0, 0]; this.clock = TIMES.match; this.ot = false; this.ended = false; this.kickoff(); }
  kickoff() { this.ball = newBall(); this.phase = 'kick'; this.t = TIMES.kick; this.last = 0; this.lastTeam = -1; this.emit(this.state()); this.sendBall(); }
  touch(id, pp, pv, power = 1, slack = 0) {
    const pl = this.players.get(id);
    if (!pl || this.phase !== 'play') return null;
    const res = hitBall(this.ball, pp, pv, Math.min(1.3, Math.max(0.5, +power || 1)), slack);
    if (res) { this.last = id; this.lastTeam = pl.team; this.hits++; this.sendBall(); }
    return res;
  }
  tick(dt) {
    if (this.phase === 'wait') return;
    this.t -= dt;
    if (this.phase === 'kick') { if (this.t <= 0) { this.phase = 'play'; this.emit(this.state()); } }
    else if (this.phase === 'play') {
      if (this.ot) this.clock += dt; else this.clock -= dt;
      const scored = stepBall(this.ball, dt);
      if (scored >= 0) {
        this.score[scored]++;
        const by = this.players.get(this.last);
        this.emit({ t: 'cg', team: scored, id: this.last, by: by ? by.name : '', own: this.lastTeam >= 0 && this.lastTeam !== scored ? 1 : 0, sc: this.score, p: this.ball.p });
        this.ended = this.ot; this.phase = 'goal'; this.t = TIMES.goal; this.emit(this.state());
      } else if (!this.ot && this.clock <= 0) {
        if (this.score[0] === this.score[1]) { this.ot = true; this.clock = 0; this.emit({ t: 'cot' }); this.emit(this.state()); }
        else this.fullTime();
      }
      if ((this.bAcc += dt) >= 1 / 15) { this.bAcc = 0; this.sendBall(); }
      if ((this.sAcc += dt) >= 1) { this.sAcc = 0; this.emit(this.state()); }
    } else if (this.phase === 'goal') { if (this.t <= 0) { if (this.ended) this.fullTime(); else this.kickoff(); } }
    else if (this.phase === 'end') { if (this.t <= 0) this.newMatch(); }
  }
  fullTime() {
    this.phase = 'end'; this.t = TIMES.end;
    const w = this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1;
    this.emit({ t: 'cend', win: w, sc: this.score }); this.emit(this.state());
  }
}
