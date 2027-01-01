# Carrot Moto: design

**Intent.** An Elasto Mania-style bike game starring the carrot-man, as its own game beside Carrot Flight. Success is the bike feeling right: springy, precise, and always the rider's own fault.

**Goals**
- Side view. Up gas, down brake, left/right throw your weight, Space turns around. Touch buttons on phones.
- Eat every apple, then touch the flower. Head on the ground or any killer is instant death; one key restarts at once. Some apples change gravity.
- Ten original levels, from a gentle hill to loops, hooks and upside-down sections.
- Times to the hundredth, best time per level saved on the device, ghost of the best run.
- Modern, minimal look (changed on request after the first test ride): low sun over flat, calm layers, dark ground with one bright grass edge, a slim white electric bike, and orange kept for the carrot and the gas. Text sits straight on the picture, set in Outfit; no cards.

**Leaderboards** (asked for on 29 December). One per level, on the game's own site carrotomania.olemart.in, stored in Cloudflare. A best run on the standard bike goes up by itself once the player has picked a name; a run ridden offline goes up later. What is sent is the key presses, and the server rides them again to set the time, so a time can't be made up. For that the physics uses its own sine and cosine: every browser engine then gives the same ride. Changing a level starts a fresh board for it. We store the chosen name, the run, and a scrambled random id; nothing else about the player.

Each map shows its top three on the map itself, before the start and after the finish. In the level menu every map has its own button with the record holder, leading to that map's board.

**Other riders' ghosts** (asked for on 29 December). Tapping someone on a leaderboard fetches their run and it rides beside you, with their name above it, until you tap your own row. The win screen offers a race against whoever is just ahead of you. These are recorded runs, not live players.

**Not now.** Level editor, live racing.

**Never.** Elma's levels, art or name. A bike that dies for reasons the player cannot see.

**Constraints.** Fully playable on a phone, upright or sideways, with thumbs alone: this is a main target, not an extra. Runs in the browser with no build step, 60 fps on a phone. Loads nothing from other hosts, and plays fully without a connection. Carrot Flight keeps working unchanged.

**Approaches**
1. *Own page on the same site* (picked): `/moto/`, own code, same deploy. Side view and precise physics share little with a 3D flight game.
2. *Mode inside Carrot Flight*: one place, but makes an already large file heavier.
3. *Godot, using the gamedev repo's scripts*: better tooling, but a new toolchain and a large download for a small 2D game.

**Our calls**
- Own physics, not a library: springs, unlimited wheel grip and weight throws are the game, and general engines fight all three.
- Fixed step of 1/480 s, so the same inputs always give the same run and times are fair.
- Synthesised sound, as in Carrot Flight.

**Order.** First the bike on one test level, ridden and judged by a person. Then the other levels, ghost and level menu, in a second plan written after that verdict.
