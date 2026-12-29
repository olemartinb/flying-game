// Carrot Moto: keys and thumbs in, physics at a fixed step, camera, sound and the few words on screen.
import { DT, TUNE, buildWorld, createRide, step, headOf } from './physics.js';
import { LEVELS } from './levels.js';
import { LOOKS, setLook, buildScene, bits, drawFrame } from './draw.js';
import { stamp, recorder, playGhost } from './ghost.js';

const $ = id => document.getElementById(id), canvas = $('view'), ctx = canvas.getContext('2d', { alpha: false });
const store = {      // storage can be blocked (private windows, sandboxed frames): then play on without it
  get(k) { try { return JSON.parse(localStorage.getItem('moto.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('moto.' + k, JSON.stringify(v)); } catch { /* not kept */ } },
};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---- the bike's settings (sliders)
const SLIDERS = [['power', 'Engine', 300, 1000], ['spring', 'Springs', 4000, 20000], ['lean', 'Lean strength', 4, 13], ['gravity', 'Gravity', 5, 16]];
const tune = { ...TUNE };
{ const kept = store.get('tune') || {}; for (const [k, , lo, hi] of SLIDERS) if (Number.isFinite(kept[k])) tune[k] = clamp(kept[k], lo, hi); }
const standard = () => SLIDERS.every(([k]) => tune[k] === TUNE[k]);
const applyTune = () => { const f = Math.sqrt(tune.spring / TUNE.spring); tune.damping = TUNE.damping * f; tune.leanKeep = TUNE.leanKeep * tune.lean / TUNE.lean; };
applyTune();

// ---- the ride
const fly = bits(), built = new Map(), bestOf = id => { const t = store.get('best.' + id); return Number.isFinite(t) ? t : null; };
let level, world, scene, best, at = Math.max(0, LEVELS.findIndex(l => l.id === store.get('level')));
function load(i) {
  at = i; level = LEVELS[i]; store.set('level', level.id); setLook(level.look);
  if (!built.has(i)) { const w = buildWorld(level); built.set(i, [w, buildScene(w), stamp(level)]); }
  [world, scene] = built.get(i); best = bestOf(level.id); restart();
}
const fx = { t: 0, bloom: 0, face: 1, wind: 0, bits: fly };
let ride, mode, rec, ghost = null, haunted = store.get('ghost') !== false, wasTuned = false, endedAt = 0;
let last = 0, spare = 0;
const cam = { x: 0, y: 0, lx: 0, ly: 0, zoom: 1 };
function restart() {
  ride = createRide(world, tune); mode = 'ready'; spare = 0; rec = recorder();
  const kept = haunted && store.get('ghost.' + level.id); ghost = kept && kept.v === built.get(at)[2] ? playGhost(world, kept.d) : null;
  wasTuned = !standard(); fx.bloom = 0; fx.face = ride.dir; fly.clear();
  cam.x = ride.body.x; cam.y = ride.body.y; cam.lx = 2; cam.ly = 0; cam.zoom = 1;
  // the clock waits for the first key or thumb, so every run begins the same
  hello(); apples();
}

// ---- keys and thumbs
const touch = { on: matchMedia('(pointer: coarse)').matches }, held = new Set(), thumbs = new Set();
const KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'turn' };
const input = { gas: false, brake: false, left: false, right: false, turn: false };
const sync = () => { for (const k in input) input[k] = held.has(k) || thumbs.has(k); if (mode === 'ready' && !paused() && Object.values(input).some(Boolean)) { mode = 'riding'; say(); } };
const release = () => { held.clear(); thumbs.clear(); paintPad(); sync(); };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (paused()) { if (e.code === 'Escape' || e.code === 'KeyT' || e.code === 'KeyL') { e.preventDefault(); if ($('menu').hidden) panel(false); else menu(false); } return; }
  wake();
  if (e.code === 'Enter' || e.code === 'KeyR') { if (e.target.closest?.('button') && e.code === 'Enter') return; e.preventDefault(); if (!e.repeat) mode === 'won' && e.code === 'Enter' ? next() : restart(); return; }
  if (e.code === 'KeyL') return menu(true);
  if (e.code === 'KeyM' && !e.repeat) return mute();
  if (e.code === 'KeyT' || e.code === 'Escape') { e.preventDefault(); return panel(true); }
  const k = KEYS[e.code]; if (!k) return;
  e.preventDefault(); if (e.repeat) return;
  if (mode === 'dead' && k === 'turn' && performance.now() - endedAt > 350) return restart();
  held.add(k); sync();
});
addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) { held.delete(k); sync(); } });

// Every touch event says where all fingers are, so the pad is read afresh each time: thumbs can slide, nothing can stick.
const pads = [...document.querySelectorAll('#pad button')];
function paintPad() { for (const b of pads) b.classList.toggle('on', thumbs.has(b.dataset.k)); }
function readThumbs(e) {
  touchMode();
  if (paused() || e.target.closest?.('#top, #say button')) return;
  e.preventDefault(); wake();
  if (e.type === 'touchstart' && mode === 'dead' && performance.now() - endedAt > 350) restart();
  const rects = pads.map(b => [b.dataset.k, b.getBoundingClientRect()]); thumbs.clear();
  for (const f of e.touches) {
    let near = null, d = 26;      // a thumb a little beside a button still counts
    for (const [k, r] of rects) { const q = Math.hypot(Math.max(r.left - f.clientX, 0, f.clientX - r.right), Math.max(r.top - f.clientY, 0, f.clientY - r.bottom)); if (q < d) { d = q; near = k; } }
    if (near) thumbs.add(near);
  }
  paintPad(); sync();
}
for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) addEventListener(t, readThumbs, { passive: false });
function touchMode() { if (document.body.classList.contains('touch')) return; touch.on = true; document.body.classList.add('touch'); if (ride) { size(); if (mode === 'ready') hello(); } }
for (const t of ['contextmenu', 'gesturestart', 'dblclick']) addEventListener(t, e => e.preventDefault());
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => { release(); last = 0; if (snd) document.hidden ? snd.ctx.suspend() : snd.ctx.resume(); });

// ---- words on screen
const paused = () => !$('panel').hidden || !$('menu').hidden;
const fmt = s => { const h = Math.floor(s * 100 + 1e-6), m = Math.floor(h / 6000); return `${m}:${String(Math.floor(h / 100) % 60).padStart(2, '0')}.${String(h % 100).padStart(2, '0')}`; };
let shown = '';
function clock() { const s = fmt(ride.time); if (s === shown) return; shown = s; $('time').innerHTML = [...s].map(ch => `<i${/\d/.test(ch) ? '' : ' class="s"'}>${ch}</i>`).join(''); }
function apples() { const all = level.objects.filter(o => o.type === 'apple').length; $('left').innerHTML = Array.from({ length: all }, (_, i) => `<b${i < all - ride.applesLeft ? ' class="got"' : ''}></b>`).join('') + (best ? `<span>Best ${fmt(best)}</span>` : '') + (ride.gravity[1] === -1 ? '' : `<svg width="24" height="24" viewBox="0 0 24 24" style="rotate:${Math.atan2(-ride.gravity[1], ride.gravity[0])}rad"><path d="M4 12h15M13 6l6 6-6 6"/></svg>`); $('left').setAttribute('aria-label', `${ride.applesLeft} apples left`); }
function say(title, text, small = '') { $('say').hidden = !title; if (title) $('say').innerHTML = `${small && `<small>${small}</small>`}<h1>${title}</h1><p>${text}</p>`; }
function hello() {
  const fresh = at === 0 && best === null;
  say(fresh ? 'Carrot Moto' : level.name, level.hint + '<br>' + (touch.on ? '<em>Hold Gas to start</em>' : '<kbd>↑</kbd>Gas <kbd>↓</kbd>Brake <kbd>←</kbd><kbd style="margin-left:0">→</kbd>Lean <kbd>Space</kbd>Turn'), fresh ? '' : `Level ${at + 1}`);
}
function ended() {
  mode = ride.status; endedAt = performance.now();
  const retry = touch.on ? '<em>Tap to try again</em>' : '<kbd>Enter</kbd>Try again';
  if (mode === 'dead') { const h = headOf(ride); fly.crash(h.x, h.y, ride.body.vx, ride.body.vy); boo(); say(ride.cause === 'killer' ? 'Burr!' : 'Bonk!', retry); return; }
  const f = level.objects.find(o => o.type === 'flower'); if (!calm) fly.win(f.x, f.y); yay();
  const tuned = wasTuned || !standard(), record = !tuned && (best === null || ride.time < best);
  const was = best; if (record) { best = ride.time; store.set('best.' + level.id, best); store.set('ghost.' + level.id, { v: built.get(at)[2], d: rec.data }); }
  say(fmt(ride.time), (tuned ? 'Tuned bike, so this time isn’t kept.' : record ? (was ? `New best, ${(was - ride.time).toFixed(2)} s faster.` : 'Your first finish!') : `Best is ${fmt(best)}.`) + `<br><button id="next">${at + 1 < LEVELS.length ? 'Next level' : 'All levels'}</button><button id="more">Ride again</button>`, level.name); apples();
  $('next').onclick = next; $('more').onclick = () => restart();
}
function next() { if (at + 1 < LEVELS.length) load(at + 1); else menu(true); }

// ---- the level menu: a small map of each, with your best time
const maps = LEVELS.map(l => {
  const xs = l.polys[0].map(p => p[0]), ys = l.polys[0].map(p => p[1]), x0 = Math.min(...xs), y1 = Math.max(...ys), w = Math.max(...xs) - x0, L = LOOKS[l.look];
  const d = l.polys.map(p => 'M' + p.map(([x, y]) => `${(x - x0).toFixed(1)} ${(y1 - y).toFixed(1)}`).join('L') + 'Z').join(''), dot = { apple: '#ff4757', killer: L.soil, flower: '#ffc933' };
  return `<svg viewBox="0 0 ${w} ${y1 - Math.min(...ys)}" style="background:${L.soil}"><path fill-rule="evenodd" fill="${L.hills[1][0]}" d="${d}"/>${l.objects.map(o => `<circle cx="${o.x - x0}" cy="${y1 - o.y}" r="${w * 0.014 + 0.25}" fill="${dot[o.type]}"/>`).join('')}</svg>`;
});
function menu(open) {
  release(); $('menu').hidden = !open; if (!open) { last = 0; document.activeElement?.blur(); return; }
  $('grid').innerHTML = LEVELS.map((l, i) => { const t = bestOf(l.id); return `<button data-i="${i}"${i === at ? ' class="now"' : ''}>${maps[i]}<b>${i + 1}. ${l.name}</b><span${t === null ? '>Not finished' : ` class="done">${fmt(t)}`}</span></button>`; }).join('');
  $('menu').scrollTop = 0; const now = $('grid').children[at]; now.focus({ preventScroll: true }); if (now.getBoundingClientRect().bottom > innerHeight) now.scrollIntoView({ block: 'center' });
}
$('grid').onclick = e => { const b = e.target.closest('button'); if (!b) return; wake(); menu(false); load(+b.dataset.i); };
$('shut').onclick = () => menu(false);
$('levels').onclick = () => { wake(); menu(true); };

// ---- settings panel
$('rows').innerHTML = SLIDERS.map(([k, name, lo, hi]) => `<label for="s-${k}">${name}<output id="o-${k}"></output><input id="s-${k}" type="range" min="${lo}" max="${hi}" step="${(hi - lo) / 100}"></label>`).join('');
function showTune() {
  for (const [k, , lo, hi] of SLIDERS) { $('s-' + k).value = tune[k]; $('s-' + k).style.setProperty('--at', `${(tune[k] - lo) / (hi - lo) * 100}%`); $('o-' + k).textContent = Math.round(tune[k] / TUNE[k] * 100) + '%'; }
  $('note').textContent = standard() ? 'This is the standard bike.' : 'Times are only kept on the standard bike.'; $('sound').textContent = snd_off ? 'Sound off' : 'Sound on'; $('haunt').textContent = haunted ? 'Ghost on' : 'Ghost off';
}
for (const [k] of SLIDERS) $('s-' + k).addEventListener('input', e => { tune[k] = Math.abs(e.target.value / TUNE[k] - 1) < 0.012 ? TUNE[k] : +e.target.value; wasTuned ||= !standard(); applyTune(); store.set('tune', tune); showTune(); });
function panel(open) { release(); $('panel').hidden = !open; if (open) showTune(); else { last = 0; canvas.focus?.(); document.activeElement?.blur(); } }
$('sliders').addEventListener('submit', e => e.preventDefault());
$('reset').onclick = () => { Object.assign(tune, TUNE); store.set('tune', tune); showTune(); };
$('close').onclick = () => { wake(); panel(false); restart(); };
$('tune').onclick = () => panel($('panel').hidden);
$('again').onclick = () => { wake(); restart(); document.activeElement?.blur(); };
$('haunt').onclick = () => { haunted = !haunted; store.set('ghost', haunted); showTune(); if (!haunted) ghost = null; };
$('sound').onclick = () => { mute(); showTune(); };

// ---- sound: all of it made on the spot, like Carrot Flight's
let snd = null, snd_off = !!store.get('mute');
function wake() {
  if (snd) { if (snd.ctx.state === 'suspended' && !document.hidden) snd.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    const ctx = new AC(), out = ctx.createGain(); out.gain.value = snd_off ? 0 : 0.8; out.connect(ctx.destination);
    const f = ctx.createBiquadFilter(), eng = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 2; eng.gain.value = 0; f.connect(eng).connect(out);
    const o = [['sawtooth', 1, 0.5], ['square', 0.5, 0.35]].map(([type, k, v]) => { const n = ctx.createOscillator(), g = ctx.createGain(); n.type = type; g.gain.value = v; n.frequency.value = 40; n.connect(g).connect(f); n.start(); return [n, k]; });
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    snd = { ctx, out, f, eng, o, noise, rev: 0 };
  } catch { snd = null; }
}
function mute() { snd_off = !snd_off; store.set('mute', snd_off); wake(); if (snd) snd.out.gain.setTargetAtTime(snd_off ? 0 : 0.8, snd.ctx.currentTime, 0.02); }
function tone(type, f0, f1, dur, vol, delay = 0) {
  if (!snd || snd_off) return; const { ctx, out } = snd, t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(dur, vol, f0, f1) {
  if (!snd || snd_off) return; const { ctx, out } = snd, t = ctx.currentTime, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = snd.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); n.connect(f).connect(g).connect(out); n.start(t); n.stop(t + dur);
}
const boo = () => { hiss(0.25, 0.7, 2600, 200); tone('triangle', 300, 70, 0.35, 0.35); }, yay = () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.35, 0.22, i * 0.09));
function engine(on, dt) {
  if (!snd) return; const now = snd.ctx.currentTime, w = ride.wheels[ride.dir > 0 ? 0 : 1], spin = Math.abs(w.w) / TUNE.topSpin;
  snd.rev += ((on ? clamp(spin * 0.85 + (input.gas ? 0.22 : 0), 0, 1) : 0) - snd.rev) * Math.min(1, dt * 9);
  for (const [o, k] of snd.o) o.frequency.setTargetAtTime((42 + 125 * snd.rev) * k, now, 0.02);
  snd.f.frequency.setTargetAtTime(240 + (input.gas ? 900 : 250) * (0.3 + snd.rev), now, 0.03); snd.eng.gain.setTargetAtTime(on ? (input.gas ? 0.13 : 0.06) : 0, now, 0.05);
}

// ---- screen
const view = { W: 0, H: 0, dpr: 1, S: 40, cx: 0, cy: 0 }; let sharp = 2;
function size() {
  view.W = innerWidth; view.H = innerHeight; view.dpr = Math.min(devicePixelRatio || 1, sharp);
  canvas.width = Math.round(view.W * view.dpr); canvas.height = Math.round(view.H * view.dpr);
  view.base = clamp(Math.min(view.W / 12.5, view.H / 11), 22, 78);
  view.cx = view.W / 2; view.cy = view.H * (touch.on && view.H > view.W ? 0.47 : touch.on ? 0.52 : 0.56);      // on a phone, keep the bike above the thumbs
}
addEventListener('resize', size);

let slow = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const real = last ? (now - last) / 1000 : 0; last = now;
  if (!view.W || document.hidden) return;
  const dt = Math.min(real, 0.05), still = paused();      // after a hitch the game slows down for a moment rather than jumping
  if (real > 0 && real < 0.2) { slow = slow * 0.98 + (real > 0.022 ? 0.02 : 0); if (slow > 0.6 && sharp > 1) { sharp -= 0.5; slow = 0; size(); } }   // a struggling phone draws fewer pixels
  if (!still) {
    fx.t += dt;
    if (mode === 'riding') {
      spare += dt;
      while (spare >= DT && mode === 'riding') {
        spare -= DT; rec.add(ride.steps, input); step(ride, input); ghost?.step();
        for (const e of ride.events) {
          if (e === 'apple') { apples(); tone('sine', 880, 1320, 0.12, 0.25); tone('triangle', 1320, 1760, 0.16, 0.12, 0.06); fly.apple(headOf(ride).x, ride.body.y); if (!ride.applesLeft) { tone('triangle', 660, 660, 0.3, 0.16, 0.16); tone('triangle', 990, 990, 0.4, 0.14, 0.26); } }
          else if (e === 'thud') hiss(0.12, clamp(ride.thud / 14, 0.08, 0.7), 420, 90);
          else if (e === 'gravity') { apples(); tone('sine', 220, 880, 0.5, 0.2); }
          else if (e === 'turn') tone('triangle', 260, 420, 0.08, 0.08);
        }
        if (ride.status !== 'riding') ended();
      }
      const w = ride.wheels[ride.dir > 0 ? 0 : 1];
      if (input.gas && w.ground && !calm && Math.random() < 0.5) fly.soil(w.x - ride.gravity[0] * -0.35, w.y + ride.gravity[1] * 0.35, w.vx * 0.4 - ride.dir * 2.5 * Math.cos(ride.body.a), w.vy * 0.4 - ride.dir * 2.5 * Math.sin(ride.body.a));
    } else spare = 0;
    fly.move(dt, ride.gravity, world);
    fx.bloom += ((ride.applesLeft ? 0 : 1) - fx.bloom) * Math.min(1, dt * 6);
    fx.face += (ride.dir - fx.face) * Math.min(1, dt * 22);
    const b = ride.body, along = b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a), v = Math.hypot(b.vx, b.vy);
    fx.wind += (clamp(-along / 16, -0.8, 0.8) + 0.04 * Math.sin(fx.t * 9) - fx.wind) * Math.min(1, dt * 7);
    // the camera leans the way you're going and pulls back when you're fast
    const reach = view.W / view.base * 0.24;
    cam.lx += (clamp(b.vx * 0.3, -reach, reach) - cam.lx) * Math.min(1, dt * 2.2); cam.ly += (clamp(b.vy * 0.16, -2.5, 2) - cam.ly) * Math.min(1, dt * 2.5);
    cam.zoom += (1 - 0.24 * clamp((v - 5) / 20, 0, 1) - cam.zoom) * Math.min(1, dt * 1.5);
  }
  clock(); engine(mode === 'riding' && !still, dt || 0.016);
  // draw the sliver of time the fixed step hasn't reached yet, so motion is even on any screen
  const ahead = mode === 'riding' && !still ? spare : 0, on = o => ({ ...o, x: o.x + o.vx * ahead, y: o.y + o.vy * ahead });
  const now_ = ahead ? { ...ride, body: on(ride.body), wheels: ride.wheels.map(on), rider: on(ride.rider) } : ride;
  cam.x = now_.body.x + cam.lx; cam.y = now_.body.y + 0.4 + cam.ly; view.S = view.base * cam.zoom;
  fx.ghost = ghost && ghost.ride.status === 'riding' ? ghost : null;
  drawFrame(ctx, scene, now_, cam, view, fx);
}

if (touch.on) document.body.classList.add('touch');
load(at); size(); requestAnimationFrame(frame);
// for tests and tinkering
window.moto = { get ride() { return ride; }, get mode() { return mode; }, input, restart, load, next, get level() { return level; }, get ghost() { return ghost; } };
