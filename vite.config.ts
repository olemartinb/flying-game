// publicDir is the assets directory: the whole game is public/index.html
import { cloudflare } from "@cloudflare/vite-plugin";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "vite";

// Local dev keeps the Durable Object's SQLite state on disk; Windows refuses paths over 260 characters,
// so a deep project folder keeps that state in a short temp folder instead.
const persistState = process.platform === "win32" && process.cwd().length > 120 ? { path: join(tmpdir(), "carrot-flight-state") } : true;

// the game loads three.js from a CDN through its import map, so Vite has no browser dependencies to pre-bundle
export default defineConfig({ publicDir: "public", optimizeDeps: { noDiscovery: true }, plugins: [cloudflare({ persistState })] });
