// The wave is baked once, but it never holds still. Its shape is a row of cross-sections, from open swell to white water;
// the warp decides, moment by moment, which of them stands at each place along the crest. Pushing that phase forward
// makes the lip throw early, pulling it back opens the tube, and a dip in it far ahead is a section breaking by itself.
// The same few lines exist twice, for the shaders and for the board, and must stay the same.
import { RUN } from '../core/env.js';

export const WARP_WGSL = /* wgsl */`
// [curl, tall, stretch, rise] [section x, how far, how wide, time] [second section x, how far, how wide, unrest]
var<private> WARP: mat4x4f;
fn phaseT(x: f32, t: f32) -> f32 {
  let X = x + RUN.x * t;
  let q = (x + 4.0) / 34.0;
  let near = 1.0 / (1.0 + q * q * q * q);
  let n = (1.15 * sin(X * 0.23 + 0.6 * sin(X * 0.071)) + 0.50 * sin(X * 0.61 + 1.9)) * WARP[2].w;
  let back = RUN.x * (WARP[1].w - t);
  let a = (x - WARP[1].x - back) / WARP[1].z;
  let b = (x - WARP[2].x - back) / WARP[2].z;
  return x * WARP[0].z + WARP[0].w - (WARP[0].x + n) * near - WARP[1].y * exp(-a * a) - WARP[2].y * exp(-b * b);
}
fn phase(x: f32) -> f32 { return phaseT(x, WARP[1].w); }
// a crest is never one height: it rises to peaks and sags between them, more so when the sea is restless
fn tallAt(x: f32) -> f32 {
  let X = x + RUN.x * WARP[1].w;
  return WARP[0].y * (1.0 + clamp(WARP[2].w - 1.0, 0.0, 1.5) * 0.055 * (sin(X * 0.17) + 0.6 * sin(X * 0.41 + 1.0)));
}
// where along the crest a given stage of the main curl stood at time t
fn unphase(s: f32, t: f32) -> f32 {
  var x = (s - WARP[0].w) / WARP[0].z;
  for (var i = 0; i < 4; i++) { x -= (phaseT(x, t) - s) * 0.75 / WARP[0].z; }
  return x;
}
`;

/** The warp's numbers. `time` is needed because the unrest belongs to the water and runs back past the board with it. */
export function calmWarp() {
  return { curl: 0, tall: 1, stretch: 1, rise: 0, s1: [60, 0, 7], s2: [60, 0, 7], unrest: 1, time: 0 };
}

export function phaseAt(w, x) {
  const X = x + RUN[0] * w.time, q = (x + 4) / 34, near = 1 / (1 + q * q * q * q);
  const n = (1.15 * Math.sin(X * 0.23 + 0.6 * Math.sin(X * 0.071)) + 0.5 * Math.sin(X * 0.61 + 1.9)) * w.unrest;
  const a = (x - w.s1[0]) / w.s1[2], b = (x - w.s2[0]) / w.s2[2];
  return x * w.stretch + w.rise - (w.curl + n) * near - w.s1[1] * Math.exp(-a * a) - w.s2[1] * Math.exp(-b * b);
}

export function unphaseAt(w, s) {
  let x = (s - w.rise) / w.stretch;
  for (let i = 0; i < 6; i++) x -= ((phaseAt(w, x) - s) * 0.75) / w.stretch;
  return x;
}

export function packWarp(w, m) {
  m.set(w.curl, w.s1[0], w.s2[0], 0, w.tall, w.s1[1], w.s2[1], 0, w.stretch, w.s1[2], w.s2[2], 0, w.rise, w.time, w.unrest, 0);
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** A section ahead: it comes toward the curl with the water, stands up, throws, and is swallowed. */
export function section(x, far) { return [x, far * smooth(44, 22, x) * smooth(-2, 9, x), 10]; }

/** How the wave behaves when nobody directs it. Known for any moment, so nothing has to be played from the start. */
export function freeWarp(t, w = calmWarp()) {
  w.time = t;
  w.curl = 1.5 * Math.sin(t * 0.37 + 0.4) + 1.1 * Math.sin(t * 0.83 + 2.0);
  w.tall = 1 + 0.05 * Math.sin(t * 0.29 + 1.0) + 0.03 * Math.sin(t * 0.71);
  w.stretch = 1; w.rise = 0; w.unrest = 1;
  const T = 12.5, k = Math.floor(t / T);
  w.s1 = section(46 - RUN[0] * (t - k * T - 2.5 * rnd(k)), 17 + 7 * rnd(k + 50));
  const T2 = 17.3, j = Math.floor(t / T2);
  w.s2 = section(52 - RUN[0] * (t - j * T2 - 5 * rnd(j + 9)), 12 + 8 * rnd(j + 80));
  return w;
}
