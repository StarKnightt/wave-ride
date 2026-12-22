// What the page is doing: the main menu over the barrel in slow motion, the film with its sound, the ride,
// and the menus that lie over the ride when it is paused or lost.
import { Ride, VIEWS } from '../ride/ride.js';
import { filmAt, FILM_LENGTH } from '../film/film.js';
import { renderSoundtrack, liveEars } from '../audio/score.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const KEYS = { KeyA: 'up', ArrowLeft: 'up', ArrowUp: 'up', KeyD: 'down', ArrowRight: 'down', ArrowDown: 'down', KeyW: 'pump', Space: 'crouch' };

const KEEP = 'wave-ride:best';
const saved = () => { try { return Number(localStorage.getItem(KEEP)) || 0; } catch { return 0; } };
const save = (s) => { try { localStorage.setItem(KEEP, s.toFixed(2)); } catch {} };

export function runPlayer({ ui, canvas, drawState, fade }) {
  const ride = new Ride(), held = new Set();
  let mode = 'start', t = 0, playing = false, opened = 0, touched = false, dark = 1;
  let actx = null, master = null, source = null, ears = null, buffer = null, muted = false, idleTimer = 0, pilot = null;
  let record = saved(), run = 0, lostAt = 0, from = 'start', had = false, stale = true;

  // made quietly in the background so that play starts with sound
  setTimeout(() => renderSoundtrack().then((b) => { buffer = b; if (mode === 'film' && playing) startSound(); }).catch((e) => console.warn('[audio]', e)), 300);

  const audio = () => {
    if (!actx) { actx = new AudioContext(); master = actx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(actx.destination); }
    actx.resume();
  };
  const stopSound = () => { try { source?.stop(); } catch {} source?.disconnect(); source = null; };
  const startSound = () => {
    stopSound();
    if (!buffer || !actx) return;
    source = actx.createBufferSource();
    source.buffer = buffer;
    source.connect(master);
    source.start(0, clamp(t, 0, buffer.duration - 0.05));
  };
  const hush = (quiet) => ears?.sound.master.gain.setTargetAtTime(quiet ? 0 : 0.86, actx.currentTime, quiet ? 0.1 : 0.3);
  const wake = () => { ui.idle(false); clearTimeout(idleTimer); idleTimer = setTimeout(() => ui.idle(playing && mode === 'film'), 2200); };

  // the ride takes the mouse to look around with; Esc gives it back, a click on the water takes it again
  const grab = (again = true) => {
    // right after Esc the browser refuses for a second: ask once more
    const missed = () => { if (again) setTimeout(() => { if (mode === 'ride' && !locked()) grab(false); }, 1400); };
    try { canvas.requestPointerLock()?.catch?.(missed); } catch { missed(); }
  };
  const locked = () => document.pointerLockElement === canvas;

  const free = () => { if (locked()) document.exitPointerLock(); };

  function home() {
    mode = 'start'; t = 0; playing = false;
    free(); stopSound(); held.clear(); if (ears) hush(true);
    ui.best(record); ui.show('start');
  }
  function pause() {
    if (mode !== 'ride') return;
    mode = 'paused'; stale = true;
    free(); held.clear(); hush(true);
    ui.show('paused');
  }
  function resume() {
    if (mode !== 'paused') return;
    mode = 'ride'; audio(); hush(false); grab();
    ui.show('ride');
  }
  function lost() {
    mode = 'over'; lostAt = performance.now(); stale = false;
    free(); held.clear();
    const best = Math.max(record, run), fresh = run > record + 0.05 && run > 1;
    if (fresh) save(best);
    record = best;
    ui.over({ why: ride.why, run, best, record: fresh });
    // a key still held from the ride must not choose anything
    setTimeout(() => { if (mode === 'over') ui.show('over'); }, 650);
    setTimeout(() => { if (mode === 'over') hush(true); }, 2600);
  }
  const controls = () => { from = mode; mode = 'controls'; ui.show('controls'); };
  const back = () => { mode = from; ui.show(from, 2); };

  function watch() {
    free();
    audio();
    mode = 'film'; t = 0; opened = 0; playing = true;
    held.clear(); hush(true); startSound();
    ui.show('film'); ui.paused(false); wake();
  }
  function toggle() {
    playing = !playing;
    if (playing) { audio(); startSound(); } else stopSound();
    ui.paused(!playing); wake();
  }
  function start() {
    if (!ui.keys) { t = 0; playing = false; ui.paused(true); wake(); return; }
    audio(); stopSound(); held.clear();
    const wet = mode === 'over';
    mode = 'ride'; touched = false; dark = 0; run = 0; ride.view = 0; ride.best = record; ride.reset(); Object.assign(ride.gaze, { yaw: 0, pitch: 0 }); grab();
    if (wet) { ride.sheet = 1; ride.wet = 0.9; }
    ears ??= liveEars(actx, master);
    hush(false);
    ui.show('ride'); ui.view(VIEWS[ride.view]);
  }
  const reset = () => { if (mode === 'ride') { ride.reset(); run = 0; dark = 0; } };
  const look = () => { if (mode === 'ride') { ride.view = (ride.view + 1) % VIEWS.length; ride.eye = null; ui.view(VIEWS[ride.view]); } };
  const mute = () => { muted = !muted; master?.gain.setTargetAtTime(muted ? 0 : 1, actx.currentTime, 0.05); ui.muted(muted); };
  ui.bind({ watch, toggle, ride: start, again: start, home, resume, controls, back, mute, seek: (x) => { t = clamp(x) * (FILM_LENGTH - 0.1); if (playing) startSound(); wake(); } });

  addEventListener('resize', () => { stale = true; });
  addEventListener('pointermove', () => { if (mode === 'film') wake(); });
  canvas.addEventListener('pointerup', () => { if (mode === 'film') toggle(); });
  canvas.addEventListener('click', () => { if (mode === 'ride' && !locked()) grab(); });
  addEventListener('mousemove', (e) => { if (mode === 'ride' && locked()) ride.glance(clamp(e.movementX, -150, 150), clamp(e.movementY, -150, 150)); });
  document.addEventListener('pointerlockchange', () => { if (locked()) had = true; else if (had) { had = false; pause(); } });
  const MENUS = { start: 1, paused: 1, over: 1, controls: 1 };
  const MOVES = { ArrowUp: -1, KeyW: -1, ArrowLeft: -1, ArrowDown: 1, KeyS: 1, ArrowRight: 1 };
  function choose(e) {
    const go = e.code === 'Enter' || e.code === 'Space';
    if ((e.repeat || (mode === 'over' && performance.now() - lostAt < 650)) && (go || e.code === 'KeyR')) return e.preventDefault();
    if (MOVES[e.code]) { e.preventDefault(); ui.move(MOVES[e.code]); }
    else if (go && !ui.chosen) { e.preventDefault(); ui.first(); }
    else if (e.code === 'KeyR' && (mode === 'over' || mode === 'paused')) start();
    else if (e.code === 'Escape') { if (mode === 'paused') resume(); else if (mode === 'controls') back(); else if (mode === 'over') home(); }
  }
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM' && !e.repeat) return mute();
    if (MENUS[mode]) return choose(e);
    if (e.code === 'Escape') return mode === 'film' ? home() : pause();
    if (mode === 'ride' && KEYS[e.code]) { e.preventDefault(); held.add(e.code); touched = true; }
    if (e.repeat) return;
    if (mode === 'ride' && e.code === 'KeyC') look();
    if (mode === 'ride' && e.code === 'KeyR') reset();
    if (e.target.closest?.('button, a')) return;
    if (mode === 'film' && e.code === 'Space') { e.preventDefault(); toggle(); }
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); if (!pilot) pause(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { held.clear(); if (mode === 'film' && playing) toggle(); if (!pilot) pause(); actx?.suspend(); } else actx?.resume();
  });
  const read = () => { const q = { up: 0, down: 0, pump: 0, crouch: 0 }; for (const k of held) q[KEYS[k]] = 1; return q; };

  let last = null;
  const loop = (now) => {
    const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    opened += dt;
    const shown = mode === 'controls' ? from : mode;
    if (shown === 'start') {
      // the first second of the film, barely moving, for as long as the visitor takes
      t += dt;
      fade(1);
      drawState(filmAt(0.3 + 1.1 * (0.5 - 0.5 * Math.cos(t * 0.16))));
    } else if (shown === 'film') {
      if (playing) t += dt;
      if (t >= FILM_LENGTH) home();
      else { fade(clamp(opened / 0.2)); drawState(filmAt(t)); ui.progress(t, FILM_LENGTH); }
    }
    // behind the menus the last picture stands: nothing is drawn, so the menu has the whole machine to itself
    if (shown === 'paused' && stale) { stale = false; drawState(ride.now()); }
    if (mode === 'over' && now - lostAt > 380) {
      if (stale) { stale = false; drawState(ride.now()); }
    } else if (mode === 'ride' || mode === 'over') {
      dark = Math.min(1, dark + dt * 4);
      fade(dark);
      ride.events.length = 0;
      const want = pilot ? pilot(ride) : read();
      // lost: the tumble slows down before it stands still
      if (!document.hidden) { ride.step(mode === 'over' ? dt * 0.3 : dt, want); ride.settle(dt); }
      run = Math.max(run, ride.tube);
      if (mode === 'ride' && !pilot && ride.down > 0.5) lost();
      const S = ride.now();
      drawState(S);
      ears.update(S, ride.events);
      if (mode === 'ride') ui.riding(ride, touched, dt);
    }
    requestAnimationFrame(loop);
  };
  ui.best(record);
  ui.show('start');
  requestAnimationFrame(loop);
  return { ride, start, watch, get mode() { return mode; }, get time() { return t; }, /** Let something else ride (tools/ride-check.mjs). */ set pilot(f) { pilot = f; } };
}

/** Rides by itself: stays at a chosen depth of the tube, reads the wave and pumps when it falls behind. */
export function pilotAt(depth = -10) {
  return (r) => { const lag = depth - r.s; return { up: r.v < 8.2 || (lag > 1 && r.v < 9.0) ? 1 : 0, down: r.v > 9.6 ? 1 : 0, pump: lag > -1.5 ? 1 : 0, crouch: lag < -4 ? 1 : 0 }; };
}
