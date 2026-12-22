import * as THREE from 'three/webgpu';
import { config } from './config.js';
import { U } from './core/uniforms.js';
import { World } from './world.js';
import { Post } from './post/post.js';
import { VIEWS } from './views.js';
import { freeWarp, calmWarp } from './wave/warp.js';
import { escort, dolphin } from './life/pod.js';
import { filmAt, FILM_LENGTH, MOMENTS } from './film/film.js';
import { createRecorder } from './film/record.js';
import { createUI, hideAll, showFallback } from './ui/ui.js';
import { runPlayer, pilotAt } from './ui/player.js';
import { Ride } from './ride/ride.js';
import { renderSoundtrack, toWav } from './audio/score.js';

const canvas = document.getElementById('view');
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.08, 30000);

async function createRenderer() {
  if (!navigator.gpu) throw new Error('no-webgpu');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('no-webgpu');
  const requiredLimits = {};
  for (const [key, want] of [['maxSampledTexturesPerShaderStage', 24], ['maxTextureDimension2D', 8192]]) requiredLimits[key] = Math.min(want, adapter.limits[key]);
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', requiredLimits });
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend) throw new Error('no-webgpu');
  const info = renderer.backend.device.adapterInfo;
  console.log(`[wave ride] gpu: ${info?.vendor} ${info?.architecture} ${info?.description || ''} · tier ${config.tier}`);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  return renderer;
}

async function main() {
  const ui = config.hud && config.startTime === null ? createUI() : null;
  if (!ui) hideAll();
  let renderer;
  try { renderer = await createRenderer(); } catch (err) {
    if (String(err.message) !== 'no-webgpu') throw err;
    showFallback();
    return;
  }
  const world = new World(renderer);
  await world.build((f, label) => { console.log(`[load] ${Math.round(f * 100)}% ${label}`); ui?.loading(f, label); });
  const post = new Post(renderer, world.froth);
  // shrinks the picture on machines that cannot hold the frame rate
  let scale = 1;
  const resize = () => {
    let w = innerWidth * Math.min(devicePixelRatio, config.maxDpr), h = innerHeight * Math.min(devicePixelRatio, config.maxDpr);
    const k = Math.min(1, Math.sqrt(config.maxPixels / (w * h))) * scale;
    w = Math.max(2, Math.round(w * k));
    h = Math.max(2, Math.round(h * k));
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = innerWidth / innerHeight;
    post.setSize(w, h);
    world.dolphins.setSize(w, h);
  };
  resize();
  addEventListener('resize', resize);

  function draw(time, pose, output = null, warp = undefined, pod = undefined) {
    if (warp) warp.time = time;
    camera.position.set(pose[0], pose[1], pose[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(pose[3], pose[4], pose[5]);
    camera.fov = pose[6];
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    world.update(time, camera, warp, pod);
    post.u.time.value = time;
    post.render(world.scene, camera, output);
  }

  /** A whole moment, as film/film.js or the ride describes it. */
  function drawState(S, output = null, pose = S.pose) {
    camera.position.copy(pose.pos);
    camera.up.copy(pose.up);
    camera.lookAt(pose.pos.clone().add(pose.look));
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    U.spit.value = S.spit;
    world.update(S.time, camera, S.warp, S.pod, S);
    post.u.time.value = S.time;
    post.u.exposure.value = S.exposure;
    post.u.lens.value.set(S.wet, S.sheet, S.bend, S.white);
    post.render(world.scene, camera, output);
  }

  const gpuDone = () => renderer.backend.device.queue.onSubmittedWorkDone();
  let live = !config.params.has('hold');

  window.__wr = {
    ready: true, renderer, world, post, camera, THREE, U, views: VIEWS,
    async frame(t, pose, warp, podAt = null) {
      live = false;
      for (let i = 2; i >= 0; i--) { const w = warp || freeWarp(t - i / 60, calmWarp()); draw(t - i / 60, pose, null, w, podAt ? (Array.isArray(podAt) ? escort(w, t - i / 60, podAt[0], podAt[1], podAt[2]) : podAt.list.map((q) => dolphin(w, q))) : undefined); await gpuDone(); }
    },
    record: createRecorder({ renderer, post, camera, world, drawState }),
    async soundtrack() { return toWav(await renderSoundtrack(48000)); },
    length: FILM_LENGTH, moments: MOMENTS, filmAt,
    /** film frame t */
    async film(t, over = null) {
      live = false;
      for (let i = 2; i >= 0; i--) { drawState(Object.assign(filmAt(t - i / 60), over)); await gpuDone(); }
    },
    /** a ride for stills and strips (tools/ride-stills.mjs): stepped by hand, drawn when asked */
    pilotAt,
    ride() { live = false; return new Ride(); },
    async show(S) { live = false; drawState(S); await gpuDone(); },
    async benchFilm(from, frames = 90) {
      live = false;
      const flight = [];
      let at = from;
      const run = async (n) => { for (let i = 0; i < n; i++, at += 1 / 60) { drawState(filmAt(at)); flight.push(gpuDone()); if (flight.length > 2) await flight.shift(); } await Promise.all(flight.splice(0)); };
      await run(20);
      const start = performance.now();
      await run(frames);
      return (performance.now() - start) / frames;
    },
    async bench(t, pose, frames = 90) {
      live = false;
      const flight = [];
      let at = t;
      const run = async (n) => { for (let i = 0; i < n; i++, at += 1 / 60) { draw(at, pose); flight.push(gpuDone()); if (flight.length > 2) await flight.shift(); } await Promise.all(flight.splice(0)); };
      await run(30);
      const start = performance.now();
      await run(frames);
      return (performance.now() - start) / frames;
    },
  };
  // draws every picture once before anyone looks, so that no shader is built in the middle of a wave
  if (ui) for (const t of [0.5, 20, 38.5]) { drawState(filmAt(t)); await gpuDone(); }
  if (ui) { drawState(new Ride().now()); await gpuDone(); }

  if (config.startTime !== null) { drawState(filmAt(config.startTime)); return; }

  // keep the frame rate: drop resolution when frames run long, take it back when there is room
  let frames = 0, since = performance.now(), good = 0;
  const watchRate = (now) => {
    if (++frames === 45) {
      const ms = (now - since) / frames;
      frames = 0;
      since = now;
      if (document.hidden || ms > 200) good = 0;
      else if (ms > 21 && scale > 0.5) { scale = Math.max(0.5, scale - 0.12); good = 0; resize(); }
      else if (ms < 17.5 && scale < 1) { if (++good >= 6) { scale = Math.min(1, scale + 0.08); good = 0; resize(); } }
      else good = 0;
    }
    requestAnimationFrame(watchRate);
  };
  if (ui) {
    Object.assign(window.__wr, { pilotAt, player: runPlayer({ ui, canvas, drawState, fade: (f) => { post.u.fadeIn.value = f; } }), get scale() { return scale; } });
    requestAnimationFrame(watchRate);
    return;
  }

  // ?hud=0: just the film, over and over, for screen recording. ?cam=name holds on one moment of it.
  let begin = null, held = MOMENTS[config.cam] !== undefined ? { t: MOMENTS[config.cam], at: 0, rate: 0 } : null;
  const now = () => held.t + ((performance.now() - held.at) / 1000) * held.rate;
  window.__worldTaste = {
    ready: true,
    cameras: Object.keys(MOMENTS),
    setCamera(name) { held = { t: MOMENTS[name], at: performance.now(), rate: 0 }; },
    setTimeScale(rate) { held = { t: held ? now() : 0, at: performance.now(), rate }; },
  };
  const loop = (stamp) => {
    begin ??= stamp;
    if (live) drawState(filmAt(held ? now() : ((stamp - begin) / 1000) % FILM_LENGTH));
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main().catch((err) => {
  console.error(err);
  window.__wrError = String(err.stack || err);
});
