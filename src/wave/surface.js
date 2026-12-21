// The skin of the wave for whoever has to stand on it: the same sums as in the vertex shader, minus the small chop,
// which the shader calms round the board.
import { handles, pointAt, HANDLES } from './shape.js';
import { phaseAt } from './warp.js';
import { RUN } from '../core/env.js';

/** [along the crest, along the flow, start, height]: old swell in the wave, so that no curve in it is clean */
export const LUMPS = [[0.071,0.021,0.6,0.27],[0.113,-0.034,2.1,0.2],[0.047,0.052,4.4,0.22],[0.171,0.043,1.2,0.11],[0.263,-0.071,3.3,0.075],[0.411,0.127,5.1,0.045],[0.637,-0.183,0.3,0.024],[0.921,0.31,2.7,0.013]];
const f = (x) => Number(x).toFixed(4);
export const LUMPS_WGSL = `fn lumps(l: vec2f) -> f32 {
  return ${LUMPS.map(([a, b, c, h]) => `${f(h)} * sin(l.x * (${f(a)}) + l.y * (${f(b)}) + ${f(c)})`).join('\n    + ')};
}`;
const lumps = (x, a) => { let s = 0; for (const [p, q, c, h] of LUMPS) s += h * Math.sin(x * p + a * q + c); return s; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const buf = new Float64Array(HANDLES * 2);
function bare(w, x, v) {
  const s = Math.max(-199.9, Math.min(259.9, phaseAt(w, x)));
  handles(s, buf);
  const p = pointAt(buf, v);
  return [x, p[1] * w.tall * smooth(-200, -165, x) * (1 - smooth(225, 260, x)), p[0]];
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function lumped(w, x, v) {
  const p = bare(w, x, v), s = phaseAt(w, x);
  const mask = smooth(7, 11, v) * (1 - smooth(25, 28.5, v)) * smooth(44, 26, s);
  if (mask <= 0) return p;
  const a = bare(w, x, v - 0.05), b = bare(w, x, v + 0.05), c = bare(w, x - 0.1, v), d = bare(w, x + 0.1, v);
  let n = unit(cross([d[0] - c[0], d[1] - c[1], d[2] - c[2]], [0, b[1] - a[1], b[2] - a[2]]));
  const up = smooth(9.5, 13, v), dir = unit([n[0] * (1 - up), n[1] * (1 - up) + up, n[2] * (1 - up) + up * 0.15]);
  const h = lumps(x + RUN[0] * w.time, RUN[1] * w.time + 12 + (Math.min(v, 36 - v) - 12) * 1.1) * mask * (0.55 + 0.25 * up);
  return [p[0] + dir[0] * h, p[1] + dir[1] * h, p[2] + dir[2] * h];
}

/** The place v (see shape.js) of the section at x: point, normal out of the water, and the direction up the face. */
export function surfaceAt(w, x, v) {
  const e = 0.06, p = lumped(w, x, v), a = lumped(w, x, v - e), b = lumped(w, x, v + e), c = lumped(w, x - 0.25, v), d = lumped(w, x + 0.25, v);
  const flow = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), along = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
  const n = unit(cross(along, [0, b[1] - a[1], b[2] - a[2]]));
  return { p, n, flow, perV: Math.hypot(b[1] - a[1], b[2] - a[2]) / (2 * e) };
}

/** z of the front face at height y, for things that swim behind it. */
export function faceZ(w, x, y) {
  let lo = 6.2, hi = 12;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (bare(w, x, m)[1] < y) lo = m; else hi = m; }
  return bare(w, x, (lo + hi) / 2)[2];
}
/** v where the sheet passes z on the flat side of the trough. */
export function flatV(w, x, z) {
  let lo = 0, hi = 9;
  for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (bare(w, x, m)[2] > z) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
