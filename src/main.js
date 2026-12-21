import * as THREE from 'three/webgpu';
import { config } from './config.js';
import { U } from './core/uniforms.js';
import { World } from './world.js';
import { Post } from './post/post.js';
import { VIEWS } from './views.js';
import { freeWarp, calmWarp } from './wave/warp.js';
import { escort, dolphin } from './life/pod.js';
import { filmAt, FILM_LENGTH, MOMENTS } from './film/film.js';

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
  const renderer = await createRenderer();
  const world = new World(renderer);
  await world.build((f, label) => console.log(`[load] ${Math.round(f * 100)}% ${label}`));
  const post = new Post(renderer, world.froth);
  const resize = () => {
    let w = innerWidth * Math.min(devicePixelRatio, config.maxDpr), h = innerHeight * Math.min(devicePixelRatio, config.maxDpr);
    const k = Math.min(1, Math.sqrt(config.maxPixels / (w * h)));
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
  let view = VIEWS[config.cam] || VIEWS.barrel;
  let held = { t: config.startTime ?? 20, at: performance.now(), rate: config.startTime === null ? 1 : 0 };
  const now = () => held.t + ((performance.now() - held.at) / 1000) * held.rate;
  let live = !config.params.has('hold');

  window.__wr = {
    ready: true, renderer, world, post, camera, THREE, U, views: VIEWS,
    async frame(t, pose, warp, podAt = null) {
      live = false;
      for (let i = 2; i >= 0; i--) { const w = warp || freeWarp(t - i / 60, calmWarp()); draw(t - i / 60, pose, null, w, podAt ? (Array.isArray(podAt) ? escort(w, t - i / 60, podAt[0], podAt[1], podAt[2]) : podAt.list.map((q) => dolphin(w, q))) : undefined); await gpuDone(); }
    },
    length: FILM_LENGTH, moments: MOMENTS, filmAt,
    /** film frame t */
    async film(t, over = null) {
      live = false;
      for (let i = 2; i >= 0; i--) { drawState(Object.assign(filmAt(t - i / 60), over)); await gpuDone(); }
    },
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
  window.__worldTaste = {
    ready: true,
    cameras: ['barrel', 'lip', 'exit', 'drone'],
    setCamera(name) { view = VIEWS[name]; held = { t: 20, at: performance.now(), rate: 1 }; },
    setTimeScale(rate) { held = { t: now(), at: performance.now(), rate }; },
  };
  const loop = () => { if (live) draw(now(), view); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}

main().catch((err) => {
  console.error(err);
  window.__wrError = String(err.stack || err);
});
