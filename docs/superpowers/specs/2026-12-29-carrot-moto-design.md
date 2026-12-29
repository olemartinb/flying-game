# Carrot Moto: design

**Intent.** An Elasto Mania-style bike game starring the carrot-man, as its own game beside Carrot Flight. Success is the bike feeling right: springy, precise, and always the rider's own fault.

**Goals**
- Side view. Up gas, down brake, left/right throw your weight, Space turns around. Touch buttons on phones.
- Eat every apple, then touch the flower. Head on the ground or any killer is instant death; one key restarts at once. Some apples change gravity.
- Ten original levels, from a gentle hill to loops, hooks and upside-down sections.
- Times to the hundredth, best time per level saved on the device, ghost of the best run.
- Modern, minimal look (changed on request after the first test ride): low sun over flat, calm layers, dark ground with one bright grass edge, a slim white electric bike, and orange kept for the carrot and the gas. Text sits straight on the picture, set in Outfit; no cards.

**Not now.** Online top list, level editor, live racing.

**Never.** Elma's levels, art or name. A bike that dies for reasons the player cannot see.

**Constraints.** Fully playable on a phone, upright or sideways, with thumbs alone: this is a main target, not an extra. Runs in the browser with no build step, 60 fps on a phone. Loads nothing from other hosts. Carrot Flight keeps working unchanged.

**Approaches**
1. *Own page on the same site* (picked): `/moto/`, own code, same deploy. Side view and precise physics share little with a 3D flight game.
2. *Mode inside Carrot Flight*: one place, but makes an already large file heavier.
3. *Godot, using the gamedev repo's scripts*: better tooling, but a new toolchain and a large download for a small 2D game.

**Our calls**
- Own physics, not a library: springs, unlimited wheel grip and weight throws are the game, and general engines fight all three.
- Fixed step of 1/480 s, so the same inputs always give the same run and times are fair.
- Synthesised sound, as in Carrot Flight.

**Order.** First the bike on one test level, ridden and judged by a person. Then the other levels, ghost and level menu, in a second plan written after that verdict.
