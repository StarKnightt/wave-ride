// The board, and what it leaves on the water: a wake drawn into the skin of the wave and spray off its rail.
import * as THREE from 'three/webgpu';
import { wgslFn, attribute, uniform, varying, vec3, texture, texture3D, sampler } from 'three/tsl';
import { U } from '../core/uniforms.js';
import { fieldLib } from '../wave/water.js';
import { handles, pointAt, HANDLES } from '../wave/shape.js';
import { phaseAt } from '../wave/warp.js';
import { RUN } from '../core/env.js';
import { TRACK, trackData, trackTexture } from '../wave/track.js';

// nose toward +x, deck toward +y; 1.92 m long
const L = 1.92;
function outline(s) { // half width, s = 0 tail .. 1 nose
  const nose = Math.pow(Math.max(0, 1 - Math.pow(s, 3.1)), 0.62), tail = Math.pow(Math.min(1, (s + 0.012) / 0.32), 0.42);
  return 0.242 * nose * Math.min(1, 0.30 + 0.72 * tail) * (1 - 0.05 * Math.pow(Math.abs(s - 0.46) * 2, 2));
}
const rocker = (s) => 0.125 * Math.pow(Math.max(0, (s - 0.42) / 0.58), 2.5) + 0.052 * Math.pow(Math.max(0, (0.38 - s) / 0.38), 2);
const thick = (s) => 0.060 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s - 0.52) / 0.53, 2.6)), 0.7) + 0.007;

function boardGeometry() {
  const NS = 120, NA = 40, pos = [], uv = [], index = [];
  for (let i = 0; i <= NS; i++) {
    const f = i / NS, s = 0.5 - 0.5 * Math.cos(Math.PI * f) * (1 - 0.12 * Math.sin(Math.PI * f)), w = outline(s), h = thick(s), y = rocker(s);
    for (let j = 0; j <= NA; j++) {
      const a = (j / NA) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
      // domed deck, soft rail low down, flat bottom
      const z = Math.sign(n) * Math.pow(Math.abs(n), 0.72) * w, across = Math.abs(z) / Math.max(w, 1e-4);
      const yy = c > 0 ? h * 0.62 * Math.pow(c, 0.75) * (1 - 0.25 * across * across) : -h * 0.38 * Math.pow(-c, 0.5);
      pos.push((s - 0.5) * L, y + yy, z);
      uv.push(s, z);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) {
    const a = i * (NA + 1) + j, b = a + NA + 1;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i <= NS; i++) {
    const a = i * (NA + 1), b = a + NA, v = [n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)], l = Math.hypot(...v) || 1;
    n.setXYZ(a, v[0] / l, v[1] / l, v[2] / l); n.setXYZ(b, v[0] / l, v[1] / l, v[2] / l);
  }
  return g;
}

const place = wgslFn('fn place(p: vec3f, m: mat4x4f) -> vec3f { return (m * vec4f(p, 1.0)).xyz; }');
const turn = wgslFn('fn turnN(p: vec3f, m: mat4x4f) -> vec3f { return (m * vec4f(p, 0.0)).xyz; }');

const boardFrag = wgslFn(/* wgsl */`
fn boardFrag(W: vec3f, N0: vec3f, p: vec3f, uv: vec2f, m: mat4x4f, cam: vec3f, warp: mat4x4f, time: f32, drift: vec2f, wet: f32,
    nz: texture_2d<f32>, cau: texture_2d<f32>, silk: texture_2d<f32>, froth: texture_2d<f32>, s: sampler, field: texture_3d<f32>, sf: sampler) -> vec4f {
  WARP = warp;
  var N = normalize(N0);
  let V = normalize(cam - W);
  let deck = smoothstep(0.1, 0.4, dot(N, normalize(m[1].xyz)));
  let gx = dpdx(uv);
  let gy = dpdy(uv);
  // --- paint: warm white foam under glass, a coral tip, two pin lines, the wooden stringer
  let half = max(0.242 * pow(max(1.0 - pow(uv.x, 3.1), 0.0), 0.62), 0.001);
  let edge = 1.0 - abs(uv.y) / half;
  let aa = max(length(vec2f(gx.x, gy.x)), length(vec2f(gx.y, gy.y)));
  var c = vec3f(0.80, 0.775, 0.70);
  let sweep = uv.x - 0.80 + 0.32 * abs(uv.y);
  let tip = smoothstep(-aa, aa, sweep);
  c = mix(c, vec3f(1.0, 0.25, 0.085), tip);
  c = mix(c, vec3f(0.035, 0.13, 0.17), smoothstep(aa, -aa, abs(sweep + 0.018) - 0.0045));
  c = mix(c, vec3f(0.80, 0.135, 0.055), smoothstep(aa, -aa, abs(sweep + 0.034) - 0.0022));
  let grain = textureSampleGrad(nz, s, uv * vec2f(0.7, 21.0), gx * vec2f(0.7, 21.0), gy * vec2f(0.7, 21.0)).r;
  c = mix(c, vec3f(0.33, 0.20, 0.10) * (0.7 + 0.6 * grain), smoothstep(aa, -aa, abs(uv.y) - 0.0024) * (1.0 - tip) * 0.85);
  c *= 0.93 + 0.12 * textureSampleLevel(nz, s, uv * 0.9, 0.0).r;
  // small dents and pressure marks of a board that is used
  // --- wax: rubbed in small rounds, duller and a little grey
  let wx = uv * vec2f(5.5, 5.5);
  let blob = textureSampleGrad(froth, s, wx, gx * 5.5, gy * 5.5);
  let waxed = deck * (1.0 - smoothstep(0.62, 0.74, uv.x)) * smoothstep(0.02, 0.10, edge) * smoothstep(0.20, 0.55, blob.b * 0.7 + blob.g * 0.5);
  c = mix(c, vec3f(0.74, 0.74, 0.70), waxed * 0.35);
  // --- water on it: beads, and a thin sheet sliding back from the nose
  let run = vec2f(uv.x * 1.92 + time * 0.55, uv.y);
  let e = 0.004;
  let q1 = run * vec2f(0.55, 1.5);
  let f0 = textureSampleLevel(nz, s, q1, 1.0).r;
  let film = vec2f(textureSampleLevel(nz, s, q1 + vec2f(e, 0.0), 1.0).r - f0, textureSampleLevel(nz, s, q1 + vec2f(0.0, e), 1.0).r - f0) / e;
  let sheetW = 0.8 * smoothstep(0.50, 0.80, f0 + 0.06 * wet);
  let bq = vec2f(uv.x * 1.92 + time * 0.03, uv.y) * 34.0;
  let bi = floor(bq);
  let bh = fract(sin(vec2f(dot(bi, vec2f(127.1, 311.7)), dot(bi, vec2f(269.5, 183.3)))) * 43758.5453);
  let bd = fract(bq) - 0.3 - 0.4 * bh;
  let br = 0.10 + 0.24 * bh.x * bh.y;
  let bead = (1.0 - smoothstep(br * 0.8, br, length(bd))) * step(0.42, bh.x) * (1.0 - sheetW) * deck;
  let T = normalize(m[0].xyz);
  let B = normalize(m[2].xyz);
  let tilt = film * 0.016 * sheetW + bd / br * bead * 0.75 + (vec2f(blob.r, blob.b) - 0.4) * 0.10 * waxed * (1.0 - sheetW);
  N = normalize(N - T * tilt.x - B * tilt.y);
  let rough = mix(mix(0.20, 0.55, waxed), 0.05, max(sheetW, bead));

  // --- light: the sun through whatever water stands before it, broken into nets; the sky; the glow of the wall
  let f = fieldAt(field, sf, W + vec3f(0.0, 0.12, 0.0));
  let sq = W.xz - SUN.xz / SUN.y * W.y + drift;
  let n1 = textureSampleLevel(cau, s, sq * 0.31 + time * 0.03, 0.0).r;
  let n2 = textureSampleLevel(cau, s, sq * 0.23 - time * 0.04 + 0.4, 0.0).r;
  let nets = mix(1.0, 0.25 + 1.5 * min(n1, n2) + 0.5 * n1 * n2, smoothstep(0.2, 1.5, f.g));
  let sun = SUNWHITE * sunThrough(f) * nets;
  let wall = vec3f(0.07, 0.30, 0.36) * (1.0 - f.b) * 2.4;
  let amb = SKYAMB * f.b * (0.55 + 0.45 * N.y) + wall * (0.7 - 0.5 * N.z) + vec3f(0.02, 0.08, 0.09) * (0.5 - 0.5 * N.y);
  // froth that has washed over the nose and slides off
  let fro = textureSampleGrad(froth, s, run * vec2f(0.9, 1.3) + 0.2, gx * 1.7, gy * 1.3);
  let foam = deck * smoothstep(0.92, 1.06, fro.r * 0.6 + fro.g * 0.45 + 0.12 * wet + 0.16 * smoothstep(0.5, 0.0, edge)) * 0.6;
  c = mix(c * mix(1.0, 0.80, sheetW), vec3f(0.86), foam);
  let R = reflect(-V, N);
  let NoV = max(dot(N, V), 0.02);
  let F = 0.04 + 0.96 * pow(1.0 - NoV, 5.0) / (1.0 + rough * 6.0);
  let fr = fieldAt(field, sf, W + R * 2.2 + vec3f(0.0, 0.1, 0.0));
  var mirror = mix(atmos(normalize(vec3f(R.x, max(R.y, 0.03), R.z))), glow(fr) * 1.2, clamp(1.0 - fr.r * 0.9, 0.0, 1.0));
  mirror = min(mirror, vec3f(1.6));
  let H = normalize(V + SUN);
  let a2 = max(rough * rough, 0.0009);
  let nh = max(dot(N, H), 0.0);
  let dd = nh * nh * (a2 * a2 - 1.0) + 1.0;
  let spec = min(a2 * a2 / (3.14159 * dd * dd), 260.0) * (0.04 + 0.96 * pow(1.0 - max(dot(V, H), 0.0), 5.0)) * 0.25;
  var col = c * (sun * max(dot(N, SUN), 0.0) + amb) * (1.0 - F) + mirror * F * 0.7 + c * vec3f(0.30, 0.10, 0.04) * tip * (1.0 - f.b) * 0.8 + SUNCOL * sunThrough(f) * spec * max(dot(N, SUN), 0.0) * nets * 0.6;
  return vec4f(aerial(col, cam, W), 1.0);
}
`, [fieldLib]);

export class Board {
  constructor({ field, noise2D, caustics, silk, froth }) {
    this.pose = uniform(new THREE.Matrix4());
    this.wet = uniform(0.5);
    const p = attribute('position', 'vec3'), W = place({ p, m: this.pose }), nz = texture(noise2D), f3 = texture3D(field);
    const mat = new THREE.NodeMaterial();
    mat.positionNode = W;
    mat.fragmentNode = boardFrag({
      W: varying(vec3(W), 'bW'), N0: varying(vec3(turn({ p: attribute('normal', 'vec3'), m: this.pose })), 'bN'), p: varying(p, 'bP'), uv: varying(attribute('uv', 'vec2'), 'bU'), m: this.pose,
      cam: U.camPos, warp: U.warp, time: U.time, drift: U.drift, wet: this.wet, nz, cau: texture(caustics), silk: texture(silk), froth: texture(froth), s: sampler(nz), field: f3, sf: sampler(f3),
    });
    mat.side = THREE.DoubleSide;
    this.mesh = new THREE.Mesh(boardGeometry(), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
}

// --- the track: where the board has been, kept as labels on the water itself, which carries it away
//   row 0, by distance back along the crest (0.25 m a step): place along the flow, seconds ago, how hard it was turning
//   row 1, by time back (1/60 s a step): the place in the travelling frame, spray strength
//   row 2, by time back: which way the rail throws
const h = new Float64Array(HANDLES * 2);
/** The label along the flow that the shader gives the water at (x, v), before the drift is added. */
export function flowLabel(w, x, v) {
  handles(Math.max(-199.9, Math.min(259.9, phaseAt(w, x))), h);
  let arc = 0, prev = pointAt(h, 0);
  const z0 = prev[0], n = 30;
  for (let i = 1; i <= n; i++) { const p = pointAt(h, (v * i) / n); arc += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
  return z0 - arc;
}

/** @param past [{ X, A, ago, turn, p, throw, spray }] newest first */
export function writeTrack(past) {
  const { n, step } = TRACK;
  if (!past.length) { trackData.fill(0); for (let i = 0; i < n; i++) trackData[i * 4] = 1e4; U.track.value.set(0, 0); trackTexture.needsUpdate = true; return; }
  const X0 = past[0].X;
  let k = 0;
  for (let i = 0; i < n; i++) {
    const X = X0 - i * step;
    while (k < past.length - 2 && past[k + 1].X > X) k++;
    const a = past[k], b = past[Math.min(past.length - 1, k + 1)], f = Math.min(1, Math.max(0, (a.X - X) / Math.max(1e-3, a.X - b.X)));
    const o = i * 4, over = X < past[past.length - 1].X;
    trackData[o] = over ? 1e4 : a.A + (b.A - a.A) * f; trackData[o + 1] = a.ago + (b.ago - a.ago) * f; trackData[o + 2] = a.turn + (b.turn - a.turn) * f; trackData[o + 3] = 0;
  }
  let j = 0;
  for (let i = 0; i < n; i++) {
    const ago = i / 60;
    while (j < past.length - 2 && past[j + 1].ago < ago) j++;
    const a = past[j], b = past[Math.min(past.length - 1, j + 1)], f = Math.min(1, Math.max(0, (ago - a.ago) / Math.max(1e-4, b.ago - a.ago)));
    const m = (p, q) => p + (q - p) * f, r1 = (n + i) * 4, r2 = (2 * n + i) * 4;
    for (let c = 0; c < 3; c++) { trackData[r1 + c] = m(a.p[c], b.p[c]); trackData[r2 + c] = m(a.throw[c], b.throw[c]); }
    trackData[r1 + 3] = m(a.spray, b.spray);
  }
  U.track.value.set(X0, 1);
  trackTexture.needsUpdate = true;
}
export const labelX = (w, x) => x + RUN[0] * w.time;
