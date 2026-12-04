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

export class Relay extends DurableObject<Env> {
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
    if (!c || c.gone) return;
    if (m.t === "hello" && !c.name) {
      c.name = cleanName(m.name);
      c.char = cleanChar(m.char);
      ws.serializeAttachment(c);
      ws.send(JSON.stringify({ t: "welcome", id: c.id, color: c.color, urls: [], players: this.players(ws).map(info) }));
      this.broadcast({ t: "join", ...info(c) }, ws);
    } else if (!c.name) {
      return;
    } else if (m.t === "s") {
      m.id = c.id;                                   // state snapshot -> everyone else
      this.broadcast(m, ws);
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
      this.broadcast({ t: "race", by: c.name });     // everyone, including the sender, starts the countdown
    }
  }

  private drop(ws: WebSocket) {
    const c = this.player(ws);
    if (!c || c.gone) return;
    c.gone = true;
    ws.serializeAttachment(c);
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
