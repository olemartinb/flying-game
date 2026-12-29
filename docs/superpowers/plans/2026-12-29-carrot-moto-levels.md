# Carrot Moto levels, menu and ghost: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Ten levels, a level menu and a ghost of the best run, on the bike as approved.

**Architecture:** Levels stay data. A ghost is the list of input changes from the best run, replayed through the same physics, so it is exact and tiny. The bot's winning inputs are kept in the repo so the finish test replays them in milliseconds.

**Tech stack:** as before: browser ES modules, Canvas 2D, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-29-carrot-moto-design.md`

## Global constraints
- `TUNE` and the physics do not change: the bike was approved as it is.
- Phone first: menu, win and retry all work with thumbs, upright and sideways.
- All levels are open from the start. Nothing is loaded from other hosts.

## Review focus
- A saved ghost from an older version of a level: dropped, not played back wrong.
- Storage full or blocked: the game still plays and keeps going.
- A tuned bike never replaces a best time or a ghost.
- Tapping the menu while riding: the ride pauses and no thumb sticks.
- Winning the last level: the next step still makes sense.

### Task 1: Ten levels
**Files:** `public/moto/levels.js`, `tests/moto/solver.js`, `tests/moto/find-rides.js`, `tests/moto/rides.json`, `tests/moto/levels.test.js`.
**Produces:** each level gains `hint`, `look`; order runs from easy to hard: First Furrow, There and Back, Mind the Gap, Cellar Stairs, Burr Alley, The Barrel, The Hook, Round the Room, Upside Down, Harvest.
- [x] Tests: ids unique, ten levels, objects in open air, the recorded ride wins.

### Task 2: Ghost
**Files:** create `public/moto/ghost.js`, `tests/moto/ghost.test.js`.
**Produces:** `record()` with `.add(step, input)` and `.data`; `playGhost(world, data)` with `.step()` and `.ride`; `stamp(level)`.
- [x] Tests: a replayed ghost ends exactly where the run did; a changed level gives another stamp; damaged data gives no ghost.

### Task 3: Menu, win screen, looks
**Files:** `index.html`, `game.js`, `draw.js`.
- [x] Level menu with a small map, name and best time; Next level and Ride again after a win; four times of day; ghost drawn see-through, switch in the settings.
- [x] Browser checks for thumbs, menu, win, ghost, saved times; look at every level on a phone.
