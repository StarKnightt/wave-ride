// The recording path: each film frame is several instants of an open shutter averaged together, drawn at twice the size and
// scaled down. Far too slow for real time, which is the point.
import * as THREE from 'three/webgpu';
import { wgslFn, texture, sampler, uniform, screenCoordinate } from 'three/tsl';
import { makePass, runPass, makeTarget } from '../core/gpu.js';
import { filmAt, shotAt } from './film.js';

const share = wgslFn(`
fn share(p: vec2f, res: vec2f, src: texture_2d<f32>, s: sampler, weight: f32) -> vec4f { return vec4f(textureSampleLevel(src, s, p / res, 0.0).rgb * weight, 1.0); }
`);

export function createRecorder({ renderer, post, camera, world, drawState }) {
  let key = '', frame, sum, out, addPass, shrinkPass;
  const weight = uniform(1);
  const setup = (w, h, scale) => {
    const next = `${w}x${h}x${scale}`;
    if (next === key) return;
    key = next;
    camera.aspect = w / h;
    post.setSize(w * scale, h * scale);
    world.dolphins.setSize(w * scale, h * scale);
    frame = makeTarget(w * scale, h * scale);
    sum = makeTarget(w * scale, h * scale);
    out = makeTarget(w, h, { type: THREE.UnsignedByteType });
    const f = texture(frame.texture), a = texture(sum.texture);
    addPass = makePass(share({ p: screenCoordinate.xy, res: post.u.res, src: f, s: sampler(f), weight }));
    addPass.material.transparent = true;
    addPass.material.blending = THREE.CustomBlending;
    addPass.material.blendSrc = addPass.material.blendDst = THREE.OneFactor;
    // at half size each output pixel lands between four source pixels, so one linear tap is their average
    shrinkPass = makePass(share({ p: screenCoordinate.xy, res: uniform(new THREE.Vector2(w, h)), src: a, s: sampler(a), weight: uniform(1) }));
  };
  /** Film frame at time t as RGBA bytes, top row first. */
  return async function record(t, { width = 1920, height = 1080, scale = 2, samples = 4, shutter = 0.4 } = {}) {
    setup(width, height, scale);
    weight.value = 1 / samples;
    renderer.setRenderTarget(sum);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    for (let k = 0; k < samples; k++) {
      // the shutter opens at t and never across a cut: that frame would show both shots at once
      let at = t + ((k + 0.5) / samples) * (shutter / 60);
      if (shotAt(at) !== shotAt(t)) at = t;
      drawState(filmAt(at), frame);
      renderer.autoClear = false;
      runPass(renderer, addPass, sum);
      renderer.autoClear = true;
    }
    runPass(renderer, shrinkPass, out);
    const pixels = await renderer.readRenderTargetPixelsAsync(out, 0, 0, width, height);
    renderer.setRenderTarget(null);
    return pixels;
  };
}
