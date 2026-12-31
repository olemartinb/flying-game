# Carrot Flight

A Battlefield-2-style flying game in Three.js starring a carrot-man: race through 12 rings in a city with traffic, people, pigeons, weather and a lake. Supports online multiplayer.

The whole game is one file, `public/index.html`. It loads three.js from a CDN, so there is no build step for the game itself.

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

Mouse or arrows fly; W/S throttle and air brake; Shift boosts; Space launches when you are on foot. Press H in game for the full list, T for the tuning menu, K for rain, P for photo mode.

## Carrot Moto

A second game, live on its own at [carrotomania.olemart.in](https://carrotomania.olemart.in) and also served here at `/moto/`: a side-view bike game in the spirit of Elasto Mania. Eat every apple, then touch the sunflower, and keep your head off the ground. It plays on a phone, upright or sideways.

- `public/moto/physics.js` and `levels.js` have no browser calls, so `npm test` can ride them. A search bot proves that each level can be finished.
- `board.js` talks to the leaderboards (`sites/carrotomania/worker.js`), which ride every run again before taking its time. They also hand out runs, so you can race another rider's ghost.
- `ghost.js` keeps the best run as its key presses and replays them through the same physics.
- `draw.js` paints the scene, `game.js` handles keys, thumbs, camera, sound and saved times.
- The font is Outfit (SIL Open Font License, included).

Arrow keys or WASD ride, Space turns around, Enter restarts, L opens the levels, T tunes the bike, M mutes.

After changing a level, let the bot find a way through it again: `node tests/moto/find-rides.js <level-id>`.

`npm run deploy:moto` packs `public/moto` into the Worker (`sites/carrotomania/`) and puts it on carrotomania.olemart.in. It needs CLOUDFLARE_API_TOKEN.
