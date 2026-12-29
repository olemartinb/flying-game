# Carrot Moto test ride: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** One rideable level at `/moto/` that settles how the bike feels.

**Architecture:** Physics and levels are plain ES modules with no browser calls, so Node can test them. A canvas renderer reads the ride state and never changes it. `game.js` joins input, fixed-step loop, sound and HUD.

**Tech stack:** Browser ES modules, Canvas 2D, Web Audio, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-29-carrot-moto-design.md`

## Global constraints
- No build step, no requests to other hosts, `public/index.html` unchanged.
- Physics step 1/480 s, deterministic. World units are metres, y up.

- Phone first: 390×844 and 844×390 both playable with thumbs alone; no page scroll, zoom or text selection while riding.

## Review focus
- Tab hidden mid-ride: the ride pauses, no time jump on return.
- Two thumbs at once, and a thumb sliding from one button to the next: both are read, none sticks.
- Key or finger held while focus is lost: the input releases.
- Storage blocked: the game still plays, without a saved best.
- Long fall onto a thin floor: the wheel does not pass through.
- Restart pressed in the same instant as dying or winning: one clean restart, best time kept.

### Task 1: Bike physics
**Files:** create `public/moto/physics.js`, `tests/moto/physics.test.js`; add `"test"` to `package.json`.
**Produces:** `DT`, `TUNE`, `buildWorld(level)`, `createRide(world, tune?)`, `step(ride, input)` with `input = { gas, brake, left, right, turn }`, `headOf(ride)`; `ride.status` is `'riding' | 'dead' | 'won'`; `ride.events` lists what happened in the last step.
- [ ] Tests: rests on flat ground, gas drives the way it faces, wheel rolls without slip, brake stops, lean turns the bike each way with a cooldown, head contact kills, killer kills, flower waits for all apples, gravity apple changes gravity, same inputs give the same run, a 60 m fall does not pass the floor.
- [ ] Run and see them fail, implement, run and see them pass, commit.

### Task 2: Test level
**Files:** create `public/moto/levels.js`, `tests/moto/levels.test.js`, `tests/moto/solver.js`.
**Produces:** `LEVELS: [{ id, name, polys, start, dir, objects: [{ type: 'apple'|'killer'|'flower', x, y, gravity? }] }]`.
- [ ] Tests: start and every object lie in open air clear of the ground; a search over real inputs finishes the level.
- [ ] Build the level, pass, commit.

### Task 3: The playable page
**Files:** create `public/moto/index.html`, `public/moto/draw.js`, `public/moto/game.js`; modify `serve.cjs` so a folder serves its `index.html`.
- [ ] Input (keys, touch), fixed-step loop, camera, garden art, carrot rider, sound, HUD, restart, feel sliders on T.
- [ ] Drive it in a real browser at desktop and phone size: ride, die, restart, win; check the review-focus lines; look at the pictures; measure frame time.
- [ ] Commit, push, hand over a private playable link.
