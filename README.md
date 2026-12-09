# Carrot Flight

A Battlefield-2-style flying game in Three.js starring a carrot-man: race through 12 rings in a city with traffic, people, pigeons, weather and a lake. Supports online multiplayer.

The game is `public/index.html`, plus `public/cup.js` for the Sky Cup. It loads three.js from a CDN, so there is no build step for the game itself.

## Sky Cup

A second mode: tomato football in a glass arena 520 m above the city. Two teams (ORANGE and TEAL) fly into a giant tomato to knock it through the round hole in the other team's end wall. Three-minute matches; a tie goes to overtime, where the next goal wins. Enter from the menu (🍅 SKY CUP) or press U in game; V switches to the ball cam.

On your own it's a practice match, you and a bot against two bots, run in your browser. As soon as a second player enters the cup, the relay runs the match instead: it steps the tomato, takes each player's touches (checked against where their last snapshot put them) and sends the tomato, score and clock to everyone in the cup. `public/cup.js` holds the rules and the tomato's physics, and the game, `serve.cjs` and the Worker all load that same file, so they always agree.

## Play locally

```bash
node serve.cjs          # http://localhost:5178, multiplayer for everyone on your network
```

`serve.cjs` serves the game and relays multiplayer state (about 20 snapshots a second per player) with no dependencies.

## On Cloudflare

`src/worker.ts` is the same relay as a Cloudflare Worker with a Durable Object (`Relay`). The game is served as static assets from `public/`.

```bash
bun install
bun run dev             # local Cloudflare runtime at http://localhost:5173
bun run deploy          # deploys through the LifeOS CfEnv runner (needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID)
```

The toolchain is pinned to match each other: `cf@1.0.0-beta.5` reads the build output that `@cloudflare/vite-plugin@2.0.0-beta.sha-ad79608dd` writes. Upgrade them together.

## Controls

Mouse or arrows fly; W/S throttle and air brake; Shift boosts; Space launches when you are on foot. Press H in game for the full list, T for the tuning menu, K for rain, P for photo mode, U for the Sky Cup.
