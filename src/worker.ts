// Carrot Flight on Cloudflare: the game (public/index.html) is served as static assets,
// and this Worker only answers /info and /ws. /ws goes to one Durable Object, the Relay,
// which does exactly what serve.cjs does at home: each client simulates itself and the
// relay forwards state snapshots (~20/s) to everyone else.
import { DurableObject } from "cloudflare:workers";

interface Env {
  RELAY: DurableObjectNamespace<Relay>;
}

// one player's state, kept on its WebSocket so it survives the Relay hibernating
interface Player {
  id: number;
  name: string | null;
  color: number;
  best: number;
  char: string;
  gone?: boolean;
}

const COLORS = 6;
const MAX_PLAYERS = 24;
const MAX_MSG = 64 * 1024;

const cleanName = (x: unknown) => String(x || "Carrot").replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 16) || "Carrot";
const cleanChar = (x: unknown) => String(x || "carrot").replace(/[^a-z]/g, "").slice(0, 16) || "carrot";
const info = (c: Player) => ({ id: c.id, name: c.name, color: c.color, best: c.best, char: c.char });
const vec3 = (a: unknown) => Array.isArray(a) && a.length === 3 ? a.map((x) => Math.round((+x || 0) * 100) / 100) : [0, 0, 0];

// a state snapshot is forwarded to everyone, so rebuild it from known numeric fields: no strings, no extra keys
const MODES = new Set(["fly", "ground", "slide", "crash", "countdown", "menu"]);
const n2 = (x: unknown) => Math.round((Number.isFinite(+(x as number)) ? +(x as number) : 0) * 100) / 100;
const n4 = (x: unknown) => Math.round((Number.isFinite(+(x as number)) ? +(x as number) : 0) * 1e4) / 1e4;
const isArr = (a: unknown, n: number): a is unknown[] => Array.isArray(a) && a.length === n;
const cleanSnap = (m: any, id: number) => !isArr(m.p, 3) || !isArr(m.q, 4) || !isArr(m.v, 3) ? null : ({
  t: "s", id, ts: Math.round(+m.ts || 0),
  p: vec3(m.p), q: m.q.map(n4), v: vec3(m.v),
  th: n2(m.th), bo: m.bo ? 1 : 0, br: m.br ? 1 : 0, l: n2(m.l), m: MODES.has(m.m) ? m.m : "fly",
  pi: n2(m.pi), ro: n2(m.ro), r: Math.round(+m.r || 0), ln: m.ln ? 1 : 0, cr: n2(m.cr),
  sc: Math.round(+m.sc || 0), fi: m.fi ? 1 : 0, k: Math.round(+m.k || 0), hp: Number.isFinite(+m.hp) ? Math.round(+m.hp) : 100,
});

// one row of the all-time top-speed board (best km/h per name, top 10, kept in Durable Object storage)
interface Speed { name: string; v: number; char: string; at: number }

export class Relay extends DurableObject<Env> {
  private lb: Speed[] | null = null;
  private tokens = new Map<number, { tok: number; t: number }>();
  private budget = new Map<number, { tok: number; t: number; race: number }>();
  private lastRace = 0;

  private async board(): Promise<Speed[]> {
    if (!this.lb) this.lb = (await this.ctx.storage.get<Speed[]>("lb")) ?? [];
    return this.lb;
  }

  private async submitSpeed(c: Player, raw: unknown, ch: string) {
    const v = Math.round(+(raw as number));
    if (!(v > 0 && v < 3000) || !c.name) return;
    const b = await this.board(), key = c.name.toLowerCase(), cur = b.find((e) => e.name.toLowerCase() === key);
    if (cur && cur.v >= v) return;
    if (cur) Object.assign(cur, { v, char: ch, at: Date.now() });
    else b.push({ name: c.name, v, char: ch, at: Date.now() });
    b.sort((x, y) => y.v - x.v);
    this.lb = b.slice(0, 10);
    await this.ctx.storage.put("lb", this.lb);
    this.broadcast({ t: "lb", top: this.lb });
  }

  // hits are decided by the shooter's screen; cap how many one client can claim (~14/s)
  private allowHit(id: number): boolean {
    const now = Date.now(), b = this.tokens.get(id) ?? { tok: 20, t: now };
    b.tok = Math.min(20, b.tok + (now - b.t) * 0.014); b.t = now; this.tokens.set(id, b);
    if (b.tok < 1) return false;
    b.tok -= 1; return true;
  }

  // every message costs one token: ~50/s with a burst of 80, plenty for 20 snapshots/s plus events. A client
  // flooding the relay just has its extra messages dropped instead of fanned out to everyone.
  private allowMsg(id: number): boolean {
    const now = Date.now(), b = this.budget.get(id) ?? { tok: 80, t: now, race: 0 };
    b.tok = Math.min(80, b.tok + (now - b.t) * 0.05); b.t = now; this.budget.set(id, b);
    if (b.tok < 1) return false;
    b.tok -= 1; return true;
  }
  // a race restarts everyone's run: one per player per 8 s, and none within 3 s of the last one
  private allowRace(id: number): boolean {
    const now = Date.now(), b = this.budget.get(id);
    if (!b || now - b.race < 8000 || now - this.lastRace < 3000) return false;
    b.race = now; this.lastRace = now; return true;
  }

  private socketOf(id: number): WebSocket | null {
    for (const ws of this.ctx.getWebSockets()) { const p = this.player(ws); if (p?.id === id && p.name && !p.gone) return ws; }
    return null;
  }
  private player(ws: WebSocket): Player | null {
    return (ws.deserializeAttachment() as Player | null) ?? null;
  }

  private players(except?: WebSocket): Player[] {
    const out: Player[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      const p = this.player(ws);
      if (p?.name && !p.gone) out.push(p);
    }
    return out;
  }

  private broadcast(obj: unknown, except?: WebSocket) {
    const s = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      const p = this.player(ws);
      if (!p?.name || p.gone) continue;
      try { ws.send(s); } catch { /* closing socket: its close handler cleans up */ }
    }
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("expected a websocket", { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_PLAYERS) return new Response("the sky is full, try again soon", { status: 503 });
    const used = new Set(this.players().map((p) => p.color));
    let color = 0;
    while (used.has(color) && color < COLORS - 1) color++;
    const id = ((await this.ctx.storage.get<number>("nextId")) ?? 1);
    await this.ctx.storage.put("nextId", id + 1);
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, name: null, color, best: 0, char: "carrot" } satisfies Player);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== "string" || raw.length > MAX_MSG) return;
    let m: any;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== "object") return;
    const c = this.player(ws);
    if (!c || c.gone || !this.allowMsg(c.id)) return;
    if (m.t === "hello" && !c.name) {
      c.name = cleanName(m.name);
      c.char = cleanChar(m.char);
      ws.serializeAttachment(c);
      ws.send(JSON.stringify({ t: "welcome", id: c.id, color: c.color, urls: [], players: this.players(ws).map(info), lb: await this.board() }));
      this.broadcast({ t: "join", ...info(c) }, ws);
    } else if (!c.name) {
      return;
    } else if (m.t === "s") {
      const s = cleanSnap(m, c.id);                 // state snapshot -> everyone else (malformed ones are dropped)
      if (s) this.broadcast(s, ws);
    } else if (m.t === "fin") {
      const time = +m.time;
      if (time > 0) {
        if (!c.best || time < c.best) { c.best = time; ws.serializeAttachment(c); }
        this.broadcast({ t: "fin", id: c.id, time, best: c.best });
      }
    } else if (m.t === "char") {
      c.char = cleanChar(m.char);
      ws.serializeAttachment(c);
      this.broadcast({ t: "char", id: c.id, char: c.char }, ws);
    } else if (m.t === "race") {
      if (!this.allowRace(c.id)) return;
      this.broadcast({ t: "race", by: c.name });     // everyone, including the sender, starts the countdown
    } else if (m.t === "hit") {                     // shooter says they hit someone -> that player only
      const to = this.socketOf(+m.to);
      if (to && to !== ws && this.allowHit(c.id)) {
        try { to.send(JSON.stringify({ t: "hit", by: c.id, w: m.w === "msl" ? "msl" : "pea" })); } catch { /* closing */ }
      }
    } else if (m.t === "down") {                    // victim says they were shot down -> everyone
      this.broadcast({ t: "kill", by: +m.by || 0, id: c.id });
    } else if (m.t === "msl") {                     // a chili missile launch -> everyone else draws it
      this.broadcast({ t: "msl", id: c.id, mid: +m.mid || 0, to: +m.to || 0, p: vec3(m.p), v: vec3(m.v) }, ws);
    } else if (m.t === "flr") {
      this.broadcast({ t: "flr", id: c.id }, ws);
    } else if (m.t === "spd") {
      await this.submitSpeed(c, m.v, cleanChar(m.char));
    }
  }

  private drop(ws: WebSocket) {
    const c = this.player(ws);
    if (!c || c.gone) return;
    c.gone = true;
    ws.serializeAttachment(c);
    this.tokens.delete(c.id); this.budget.delete(c.id);
    if (c.name) this.broadcast({ t: "leave", id: c.id }, ws);
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    this.drop(ws);
    try { ws.close(code, reason); } catch { /* already closed */ }
  }

  async webSocketError(ws: WebSocket) {
    this.drop(ws);
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/ws") return env.RELAY.get(env.RELAY.idFromName("world")).fetch(req);
    if (url.pathname === "/info") {
      // the game shows this as the invite link
      return Response.json({ urls: [], publicUrl: url.origin }, { headers: { "Cache-Control": "no-store" } });
    }
    return new Response("not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
