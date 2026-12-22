// The page's three states: the title over the barrel in slow motion, the film with its sound, and the ride.
import { Ride, VIEWS } from '../ride/ride.js';
import { filmAt, FILM_LENGTH } from '../film/film.js';
import { renderSoundtrack, liveEars } from '../audio/score.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const KEYS = { KeyA: 'up', ArrowLeft: 'up', ArrowUp: 'up', KeyD: 'down', ArrowRight: 'down', ArrowDown: 'down', KeyW: 'pump', Space: 'crouch' };

export function runPlayer({ ui, canvas, drawState, fade }) {
  const ride = new Ride(), held = new Set();
  let mode = 'start', t = 0, playing = false, opened = 0, touched = false, dark = 1;
  let actx = null, master = null, source = null, ears = null, buffer = null, muted = false, idleTimer = 0, pilot = null;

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
  const grab = () => { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} };
  const locked = () => document.pointerLockElement === canvas;

  function watch() {
    if (locked()) document.exitPointerLock();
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
    mode = 'ride'; touched = false; dark = 0; ride.view = 0; ride.reset(); Object.assign(ride.gaze, { yaw: 0, pitch: 0 }); grab();
    ears ??= liveEars(actx, master);
    hush(false);
    ui.show('ride'); ui.view(VIEWS[ride.view]);
  }
  const reset = () => { if (mode === 'ride') { ride.reset(); dark = 0; } };
  const look = () => { if (mode === 'ride') { ride.view = (ride.view + 1) % VIEWS.length; ride.eye = null; ui.view(VIEWS[ride.view]); } };
  const mute = () => { muted = !muted; master?.gain.setTargetAtTime(muted ? 0 : 1, actx.currentTime, 0.05); ui.muted(muted); };
  ui.bind({ watch, toggle, ride: start, reset, look, mute, seek: (x) => { t = clamp(x) * (FILM_LENGTH - 0.1); if (playing) startSound(); wake(); } });

  addEventListener('pointermove', () => { if (mode === 'film') wake(); });
  canvas.addEventListener('pointerup', () => { if (mode === 'film') toggle(); });
  canvas.addEventListener('click', () => { if (mode === 'ride' && !locked()) grab(); });
  addEventListener('mousemove', (e) => { if (mode === 'ride' && locked()) ride.glance(clamp(e.movementX, -150, 150), clamp(e.movementY, -150, 150)); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'ride' && KEYS[e.code]) { e.preventDefault(); held.add(e.code); touched = true; }
    if (e.repeat) return;
    if (e.code === 'KeyM') mute();
    if (mode === 'ride' && e.code === 'KeyC') look();
    if (mode === 'ride' && e.code === 'KeyR') reset();
    if (e.target.closest?.('button, a')) return;
    if (mode === 'film' && e.code === 'Space') { e.preventDefault(); toggle(); }
    if (mode === 'start' && e.code === 'Enter') watch();
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { held.clear(); if (mode === 'film' && playing) toggle(); actx?.suspend(); } else actx?.resume();
  });
  const read = () => { const q = { up: 0, down: 0, pump: 0, crouch: 0 }; for (const k of held) q[KEYS[k]] = 1; return q; };

  let last = null;
  const loop = (now) => {
    const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    opened += dt;
    if (mode === 'start') {
      // the first second of the film, barely moving, for as long as the visitor takes
      t += dt;
      fade(1);
      drawState(filmAt(0.3 + 1.1 * (0.5 - 0.5 * Math.cos(t * 0.16))));
    } else if (mode === 'film') {
      if (playing) t += dt;
      if (t >= FILM_LENGTH) start();
      else { fade(clamp(opened / 0.2)); drawState(filmAt(t)); ui.progress(t, FILM_LENGTH); }
    }
    if (mode === 'ride') {
      dark = Math.min(1, dark + dt * 4);
      fade(dark);
      ride.events.length = 0;
      const want = pilot ? pilot(ride) : read();
      if (!document.hidden) { ride.step(dt, want); ride.settle(dt); }
      const S = ride.now();
      drawState(S);
      ears.update(S, ride.events);
      ui.riding(ride, touched, dt);
    }
    requestAnimationFrame(loop);
  };
  ui.show('start');
  requestAnimationFrame(loop);
  return { ride, start, watch, get mode() { return mode; }, get time() { return t; }, /** Let something else ride (tools/ride-check.mjs). */ set pilot(f) { pilot = f; } };
}

/** Rides by itself: stays at a chosen depth of the tube, reads the wave and pumps when it falls behind. */
export function pilotAt(depth = -10) {
  return (r) => { const lag = depth - r.s; return { up: r.v < 8.2 || (lag > 1 && r.v < 9.0) ? 1 : 0, down: r.v > 9.6 ? 1 : 0, pump: lag > -1.5 ? 1 : 0, crouch: lag < -4 ? 1 : 0 }; };
}
