// The dolphins that ride inside the wave. They are drawn twice: into a buffer of their own that the wall of water looks
// up along the bent ray (so its ripples bend them and its colour lies over them), and into the open scene for the moment
// one of them breaks the surface.
//   buffer: r = sunlight on the skin, g = skylight on it, b = which one it is, all times a; a = how much is there
import * as THREE from 'three/webgpu';
import { wgslFn, attribute, uniform, uniformArray, instanceIndex, varying, vec3, float, texture, texture3D, sampler } from 'three/tsl';
import { U } from '../core/uniforms.js';
import { fieldLib } from '../wave/water.js';
import { dolphinGeometry } from './dolphin-mesh.js';

export const MAX = 5;

export const swim = wgslFn(/* wgsl */`
fn swim(p0: vec3f, n0: vec3f, part: vec4f, m: mat4x4f, how: vec4f, id: f32) -> mat4x4f {
  // how: beat phase, beat strength, turn to the side, roll of the flippers
  var p = p0;
  var n = n0;
  let k = i32(part.x + 0.5);
  if (k == 2 || k == 3) {
    // flippers steer from the shoulder
    let sd = select(1.0, -1.0, k == 2);
    let a = how.w * (0.3 + 0.7 * part.y);
    let c = cos(a);
    let s = sin(a) * sd;
    let q = p - vec3f(0.455, -0.115, sd * 0.125);
    p = vec3f(q.x, q.y * c - q.z * s, q.y * s + q.z * c) + vec3f(0.455, -0.115, sd * 0.125);
    n = vec3f(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  }
  // the beat runs down the body and grows toward the tail; the head only nods
  let back = clamp((0.55 - p.x) / 1.85, 0.0, 1.0);
  let wave = how.x - back * 1.9;
  let amp = how.y * (0.012 + 0.25 * pow(back, 2.7));
  let h = 1e-2;
  let b2 = clamp((0.55 - p.x + h) / 1.85, 0.0, 1.0);
  let y0 = amp * sin(wave);
  let y1 = how.y * (0.012 + 0.25 * pow(b2, 2.7)) * sin(how.x - b2 * 1.9);
  var pitch = atan2(y0 - y1, h);
  var pivot = vec3f(p.x, 0.0, 0.0);
  var lift = y0;
  if (k == 4) {
    // the flukes are stiff and lag behind the stroke: they slice instead of paddling
    let br = clamp((0.55 + 0.985) / 1.85, 0.0, 1.0);
    let ar = how.y * (0.012 + 0.25 * pow(br, 2.7));
    lift = ar * sin(how.x - br * 1.9);
    pitch = 0.46 * how.y * cos(how.x - br * 1.9 - 0.35);
    pivot = vec3f(-0.985, 0.0, 0.0);
    // and their tips trail
    p.y -= 0.05 * how.y * cos(how.x - br * 1.9 - 0.9) * part.y * part.y;
  }
  let c = cos(pitch);
  let s = sin(pitch);
  let q = p - pivot;
  p = vec3f(q.x * c - q.y * s, q.x * s + q.y * c, q.z) + pivot + vec3f(0.0, lift, 0.0);
  n = vec3f(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  // bending to one side in a turn
  let bend = how.z * (p.x * p.x * 0.22);
  p.z += bend;
  let sl = how.z * 0.44 * p.x;
  n = normalize(vec3f(n.x - n.z * sl, n.y, n.z + n.x * sl));
  let W = (m * vec4f(p, 1.0)).xyz;
  let N = normalize((m * vec4f(n, 0.0)).xyz);
  return mat4x4f(vec4f(W, 1.0), vec4f(N, id), vec4f(p0, id), part);
}
`);
const col = (i) => wgslFn(`fn swimCol${i}(m: mat4x4f) -> vec4f { return m[${i}]; }`);

export const skinLib = wgslFn(/* wgsl */`
fn skinAnchor() -> f32 { return 0.0; }
// dark cape, grey flank, pale belly, a lighter blaze along the side; darker lips, eye and fin edges
fn hide(p: vec3f, part: vec4f, nz: texture_2d<f32>, s: sampler) -> vec2f {
  let k = i32(part.x + 0.5);
  let mott = textureSampleLevel(nz, s, p.xy * vec2f(0.21, 0.33) + p.z * 0.2, 0.0).r;
  let fine = textureSampleLevel(nz, s, p.xy * vec2f(0.8, 1.7) + 0.4, 0.0).r;
  var a = 0.0;
  if (k == 0) {
    let sx = part.y;
    let y = p.y * 0.84;
    // the edge of the cape dips under the fin and climbs again toward the tail
    let cape = 0.055 - 0.075 * exp(-pow((p.x - 0.02) / 0.33, 2.0)) + 0.05 * smoothstep(-0.3, -1.0, p.x) + (mott - 0.5) * 0.10;
    let belly = -0.075 - 0.03 * smoothstep(0.4, 0.9, p.x) - 0.10 * smoothstep(-0.1, -0.8, p.x) + (mott - 0.5) * 0.07;
    a = mix(0.62, 0.23, smoothstep(belly - 0.06, belly + 0.07, y));
    a = mix(a, 0.085, smoothstep(cape - 0.08, cape + 0.09, y));
    // the blaze, swept up from the flank toward the fin
    let blaze = exp(-pow((y - 0.045 - (p.x + 0.55) * -0.10) / 0.035, 2.0)) * smoothstep(-0.95, -0.55, p.x) * smoothstep(0.12, -0.25, p.x);
    a = mix(a, 0.27, blaze * 0.45);
    // beak: dark above, pale chin
    a = mix(a, mix(0.36, 0.09, smoothstep(-0.066, -0.046, p.y)), 1.0 - smoothstep(0.066, 0.094, sx));
    a *= 1.0 - 0.72 * part.w;
    // eye, a dark drop just above the end of the smile, with a stripe from it to the beak
    let e = (p.xy - vec2f(0.775, -0.020)) / vec2f(0.0230, 0.0175);
    let eye = 1.0 - smoothstep(0.7, 1.15, length(e));
    let patch0 = exp(-dot(e, e) * 0.13);
    let stripe = exp(-pow((p.y + 0.026 + (p.x - 0.775) * 0.06) / 0.012, 2.0)) * smoothstep(0.768, 0.795, p.x) * (1.0 - smoothstep(0.90, 0.94, p.x));
    a *= (1.0 - 0.55 * patch0) * (1.0 - 0.5 * stripe);
    a = mix(a, 0.012, eye);
    // the blowhole
    let bh = (p.xz - vec2f(0.735, 0.0)) / vec2f(0.010, 0.022);
    a *= 1.0 - 0.6 * step(0.06, p.y) * (1.0 - smoothstep(0.7, 1.2, length(bh)));
    // healed scratches, the marks of living with other dolphins
    let sc = textureSampleLevel(nz, s, vec2f(p.x * 0.35 + p.y * 2.3, p.y * 0.9 - p.x * 0.12) + 0.2, 0.0).g;
    a += 0.05 * smoothstep(0.86, 0.95, sc) * smoothstep(-0.05, 0.05, p.y);
  } else {
    // the colour of the skin they grow out of runs a little way into them
    a = mix(select(0.20, 0.13, k == 4), 0.075, smoothstep(0.0, 0.42, part.y));
    if (k == 1) { a = mix(0.095, 0.075, smoothstep(0.0, 0.4, part.y)); }
  }
  return vec2f(a * (0.90 + 0.22 * fine), select(0.0, 1.0, k == 0));
}
`);

const bufferFrag = wgslFn(/* wgsl */`
fn bufferFrag(W: vec3f, N0: vec3f, p: vec4f, part: vec4f, cam: vec3f, warp: mat4x4f, time: f32, drift: vec2f,
    nz: texture_2d<f32>, cau: texture_2d<f32>, s: sampler, field: texture_3d<f32>, sf: sampler) -> vec4f {
  WARP = warp;
  let N = normalize(N0);
  let V = normalize(cam - W);
  let a = hide(p.xyz, part, nz, s);
  let ndl = dot(N, SUN);
  // sun, broken into moving nets by the surface above; fins are thin enough to let some through
  let q = W.xz - SUN.xz / SUN.y * W.y + drift;
  let c1 = textureSampleLevel(cau, s, q * 0.23 + vec2f(time * 0.05, time * 0.03), 0.5).r;
  let c2 = textureSampleLevel(cau, s, q * 0.17 - vec2f(time * 0.04, -time * 0.05) + 0.4, 0.5).r;
  let nets = 0.30 + 1.7 * min(c1, c2) + 0.6 * c1 * c2;
  let thin = select(0.55 * max(-ndl, 0.0) * smoothstep(0.0, 0.7, part.y), 0.0, part.x < 0.5);
  let edge = pow(1.0 - abs(dot(N, V)), 2.4) * select(0.05, 1.0, part.x < 0.5) * smoothstep(-0.98, -0.6, p.x);
  let toward = pow(max(dot(-V, SUN), 0.0), 2.0);
  let sun = a.x * (smoothstep(-0.12, 1.0, ndl) * 2.1 * nets + thin * 0.40) + edge * (0.16 + 1.9 * toward) * smoothstep(-0.45, 0.4, ndl) * smoothstep(-0.15, 0.65, N.y);
  // light from all round in clear water: strong from above, and the glow off the bright wall behind
  let amb = a.x * (0.98 + 0.40 * N.y) + 0.02 * edge;
  return vec4f(sun, amb, round(p.w) + 1.0, 1.0);
}
`, [fieldLib, skinLib]);

const openFrag = wgslFn(/* wgsl */`
fn openFrag(W: vec3f, N0: vec3f, p: vec4f, part: vec4f, cam: vec3f, warp: mat4x4f, nz: texture_2d<f32>, s: sampler, field: texture_3d<f32>, sf: sampler) -> vec4f {
  WARP = warp;
  let N = normalize(N0);
  let V = normalize(cam - W);
  let a = hide(p.xyz, part, nz, s).x;
  let f = fieldAt(field, sf, W + N * 0.1);
  let sun = SUNWHITE * sunThrough(f);
  let R = reflect(-V, N);
  let fr = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  let H = normalize(V + SUN);
  // wet skin
  let gl = pow(max(dot(N, H), 0.0), 420.0) * 6.0 + pow(max(dot(N, H), 0.0), 60.0) * 0.14;
  let thin = select(0.4 * max(-dot(N, SUN), 0.0) * smoothstep(0.0, 0.7, part.y), 0.0, part.x < 0.5);
  var c = a * vec3f(1.10, 1.0, 0.86) * (sun * (max(dot(N, SUN), 0.0) + thin) + SKYAMB * f.b * (0.65 + 0.35 * N.y) + vec3f(0.10, 0.34, 0.38) * (0.70 - 0.30 * N.y) * (0.5 + 0.5 * f.b));
  c += fr * mix(vec3f(0.06, 0.28, 0.35), atmos(normalize(vec3f(R.x, max(R.y, 0.02), R.z))), smoothstep(-0.1, 0.15, R.y)) * 0.6 + sun * gl * 0.4;
  return vec4f(aerial(c, cam, W), 1.0);
}
`, [fieldLib, skinLib]);

export class Dolphins {
  constructor({ field, noise2D, caustics }) {
    this.pose = uniformArray(Array.from({ length: MAX }, () => new THREE.Matrix4()), 'mat4');
    this.how = uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4()), 'vec4');
    this.count = 0;
    const geometry = new THREE.InstancedBufferGeometry().copy(dolphinGeometry());
    geometry.instanceCount = 0;
    this.geometry = geometry;
    const m = swim({ p0: attribute('position', 'vec3'), n0: attribute('normal', 'vec3'), part: attribute('part', 'vec4'), m: this.pose.element(instanceIndex), how: this.how.element(instanceIndex), id: float(instanceIndex) }).toVar();
    const c = [0, 1, 2, 3].map((i) => col(i)({ m }));
    const nz = texture(noise2D), field3 = texture3D(field);
    const common = (tag) => ({ W: varying(vec3(c[0].xyz), 'dW' + tag), N0: varying(vec3(c[1].xyz), 'dN' + tag), p: varying(c[2], 'dP' + tag), part: varying(c[3], 'dK' + tag), cam: U.camPos, warp: U.warp, nz, s: sampler(nz), field: field3, sf: sampler(field3) });
    const make = (fragmentNode) => {
      const mat = new THREE.NodeMaterial();
      mat.side = THREE.DoubleSide;
      mat.positionNode = vec3(c[0].xyz);
      mat.fragmentNode = fragmentNode;
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.frustumCulled = false;
      return mesh;
    };
    this.within = new THREE.Scene();
    this.within.add(this.inner = make(bufferFrag({ ...common('b'), time: U.time, drift: U.drift, cau: texture(caustics) })));
    this.open = make(openFrag(common('o')));
    this.open.renderOrder = 3;
    this.target = new THREE.RenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  }

  setSize(w, h) { this.target.setSize(w, h); }

  /** @param list [{ matrix, beat, strength, bend, flip }] */
  set(list) {
    const n = this.count = Math.min(MAX, list.length);
    for (let i = 0; i < n; i++) {
      this.pose.array[i].copy(list[i].matrix);
      this.how.array[i].set(list[i].beat, list[i].strength, list[i].bend, list[i].flip);
    }
    this.geometry.instanceCount = n;
    this.open.visible = this.inner.visible = n > 0;
  }

  /** Fills the buffer. Nothing is drawn while no dolphin is about. @param guests whether others swim outside (life/outside.js) */
  render(renderer, camera, guests = false) {
    U.pod.value.x = this.count;
    if (!this.count && !guests) return;
    for (let i = 0; i < this.count; i++) {
      const m = (i < 4 ? U.podA : U.podB).value.elements, e = this.pose.array[i].elements, o = (i % 4) * 4;
      m[o] = e[12]; m[o + 1] = e[13]; m[o + 2] = e[14]; m[o + 3] = Math.hypot(e[0], e[1], e[2]);
    }
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.render(this.within, camera);
    renderer.setRenderTarget(null);
  }
}
