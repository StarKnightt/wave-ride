// Bakes the wave once at load. Because the curl is steady in its own frame, everything expensive about its shape can
// be known beforehand:
//   the sheet   where every point of the water's skin is, which way it faces, how far along the flow it lies
//   the field   for any point in space: how far it is from water, how much water the sunlight crossed to get
//               there, and how open it is to the sky
// CPU: a one-off second of work that has to match the shape the board rides on exactly.
import * as THREE from 'three/webgpu';
import { handles, pointAt, HANDLES } from './shape.js';
import { SUN } from '../core/env.js';

export const EDGE = { x0: -200, x1: 260 };
/** the box the field covers, and how its slices bunch up round the lip */
export const BOX = { cx: -8, k: 8, q: 2.85, y0: -3.5, y1: 9.5, z0: -24, z1: 15 };
export const FIELD_WGSL = /* wgsl */`
fn fieldAt(t: texture_3d<f32>, s: sampler, p0: vec3f) -> vec4f {
  let p = vec3f(phase(p0.x), p0.y / tallAt(p0.x), p0.z);
  let q = (p.x - (${BOX.cx.toFixed(1)})) / ${BOX.k.toFixed(1)};
  let u = 0.5 + 0.5 * log(q + sqrt(q * q + 1.0)) / ${BOX.q.toFixed(3)};
  let f = textureSampleLevel(t, s, vec3f(u, (p.y - (${BOX.y0.toFixed(1)})) / ${(BOX.y1 - BOX.y0).toFixed(1)}, (p.z - (${BOX.z0.toFixed(1)})) / ${(BOX.z1 - BOX.z0).toFixed(1)}), 0.0);
  let open = vec4f(clamp(p.y, -2.5, 2.5), max(-p.y, 0.0) / SUN.y, exp(min(p.y, 0.0) * 0.12), 0.0);
  let e = max(${BOX.z0.toFixed(1)} - p.z, p.z - ${BOX.z1.toFixed(1)});
  return mix(f, open, smoothstep(-3.0, 0.0, e));
}
`;

/** Samples along v: dense where the sheet is long and curved, sparse on the flats. */
function vTable(n) {
  const h = handles(-9.8), dense = 4000, acc = [0];
  let prev = pointAt(h, 0);
  for (let i = 1; i <= dense; i++) {
    const v = (i / dense) * (HANDLES - 1 - 1e-4), p = pointAt(h, v);
    const step = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    const want = v < 3.5 ? 0.35 : v < 5.5 ? 0.8 : v < 25 ? 2.0 : v < 28 ? 0.9 : 0.35;
    acc.push(acc[i - 1] + step * want + 0.002);
    prev = p;
  }
  const out = new Float32Array(n);
  let k = 0;
  for (let j = 0; j < n; j++) {
    const target = (j / (n - 1)) * acc[dense];
    while (k < dense - 1 && acc[k + 1] < target) k++;
    const f = (target - acc[k]) / Math.max(1e-9, acc[k + 1] - acc[k]);
    out[j] = ((k + Math.min(1, f)) / dense) * (HANDLES - 1 - 1e-4);
  }
  return out;
}

/** Rows along x: every few centimetres round the barrel, metres apart far away. */
function xTable(quality, ahead) {
  const rows = [];
  let x = EDGE.x0;
  while (x < EDGE.x1) {
    rows.push(x);
    const far = Math.max(0, x < -34 ? -34 - x : x - ahead);
    x += (0.105 + far * 0.022) / quality;
  }
  rows.push(EDGE.x1);
  return Float32Array.from(rows);
}

export function bakeSheet(quality = 1) {
  const NV = Math.round(460 * quality), xs = xTable(quality, 16), NX = xs.length, vs = vTable(NV);
  const pos = new Float32Array(NV * NX * 4), nrm = new Float32Array(NV * NX * 4);
  let tip = 0;
  while (vs[tip] < 18) tip++;
  const h = new Float64Array(HANDLES * 2);
  for (let i = 0; i < NX; i++) {
    handles(xs[i], h);
    let arc = 0, prev = null;
    const row = i * NV * 4;
    for (let j = 0; j < NV; j++) {
      const p = pointAt(h, vs[j]);
      if (prev) arc += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      pos[row + j * 4] = p[0];
      pos[row + j * 4 + 1] = p[1];
      pos[row + j * 4 + 2] = arc;
      prev = p;
    }
    // labels that travel with the water: equal to z on the flat sea at both ends, measured along the sheet between
    const z0 = pos[row], z1 = pos[row + (NV - 1) * 4], at = pos[row + tip * 4 + 2];
    for (let j = 0; j < NV; j++) {
      const a = pos[row + j * 4 + 2];
      nrm[row + j * 4 + 3] = a - at; // how far from the lip's edge, negative on the inside
      pos[row + j * 4 + 2] = z0 - a;
      pos[row + j * 4 + 3] = z1 + (arc - a);
    }
  }
  for (let i = 0; i < NX; i++) {
    const a = Math.max(0, i - 1), b = Math.min(NX - 1, i + 1), dx = xs[b] - xs[a];
    for (let j = 0; j < NV; j++) {
      const c = Math.max(0, j - 1), d = Math.min(NV - 1, j + 1), o = (i * NV + j) * 4;
      const tz = (pos[(b * NV + j) * 4] - pos[(a * NV + j) * 4]) / dx, ty = (pos[(b * NV + j) * 4 + 1] - pos[(a * NV + j) * 4 + 1]) / dx;
      const vz = pos[(i * NV + d) * 4] - pos[(i * NV + c) * 4], vy = pos[(i * NV + d) * 4 + 1] - pos[(i * NV + c) * 4 + 1];
      // along the crest (1, ty, tz) crossed with along the flow (0, vy, vz)
      let nx = ty * vz - tz * vy, ny = -vz, nz = vy;
      const l = Math.hypot(nx, ny, nz) || 1;
      nrm[o] = nx / l; nrm[o + 1] = ny / l; nrm[o + 2] = nz / l;
    }
  }
  const tex = (data) => {
    const t = new THREE.DataTexture(data, NV, NX, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  };
  // which row holds a given stage of breaking
  const LUT = 4096, lut = new Float32Array(LUT * 4);
  for (let i = 0, k = 0; i < LUT; i++) {
    const s = EDGE.x0 + ((EDGE.x1 - EDGE.x0) * i) / (LUT - 1);
    while (k < NX - 2 && xs[k + 1] < s) k++;
    lut[i * 4] = k + Math.min(1, Math.max(0, (s - xs[k]) / (xs[k + 1] - xs[k])));
  }
  const rows = new THREE.DataTexture(lut, LUT, 1, THREE.RGBAFormat, THREE.FloatType);
  rows.needsUpdate = true;
  return { NV, NX, xs: xTable(quality, 32), rows, vs, tip, pos: tex(pos), nrm: tex(nrm), posData: pos };
}

/** The lip's edge and the crest as a function of x, for the spray: r,g = edge z,y  b,a = crest z,y. */
export function bakeLip(n = 512, x0 = -90, x1 = 60) {
  const data = new Float32Array(n * 4), h = new Float64Array(HANDLES * 2);
  for (let i = 0; i < n; i++) {
    handles(x0 + ((x1 - x0) * i) / (n - 1), h);
    const t = pointAt(h, 18.05), c = pointAt(h, 23.6);
    data.set([t[0], t[1], c[0], c[1]], i * 4);
  }
  const t = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

export function bakeField(NX = 128, NY = 96, NZ = 176) {
  const { y0, y1, z0, z1 } = BOX, dy = (y1 - y0) / NY, dz = (z1 - z0) / NZ, N = NX * NY * NZ, band = 2.5;
  const sdf = new Float32Array(N).fill(band);
  const X = (i) => BOX.cx + BOX.k * Math.sinh((((i + 0.5) / NX) * 2 - 1) * BOX.q);
  const U = (x) => { const q = (x - BOX.cx) / BOX.k; return (0.5 + (0.5 * Math.log(q + Math.sqrt(q * q + 1))) / BOX.q) * NX - 0.5; };
  const h = new Float64Array(HANDLES * 2), M = 240;
  const px = new Float64Array(M + 1), py = new Float64Array(M + 1);
  for (let i = 0; i < NX; i++) {
    handles(X(i), h);
    for (let m = 0; m <= M; m++) { const p = pointAt(h, (m / M) * (HANDLES - 1 - 1e-4)); px[m] = p[0]; py[m] = p[1]; }
    // unsigned distance, only near the skin
    for (let m = 0; m < M; m++) {
      const ax = px[m], ay = py[m], bx = px[m + 1] - ax, by = py[m + 1] - ay, l2 = bx * bx + by * by + 1e-12;
      const c0 = Math.max(0, Math.floor((Math.min(ax, ax + bx) - band - z0) / dz)), c1 = Math.min(NZ - 1, Math.ceil((Math.max(ax, ax + bx) + band - z0) / dz));
      const r0 = Math.max(0, Math.floor((Math.min(ay, ay + by) - band - y0) / dy)), r1 = Math.min(NY - 1, Math.ceil((Math.max(ay, ay + by) + band - y0) / dy));
      for (let k = c0; k <= c1; k++) {
        const z = z0 + (k + 0.5) * dz - ax;
        for (let j = r0; j <= r1; j++) {
          const y = y0 + (j + 0.5) * dy - ay;
          let t = (z * bx + y * by) / l2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = z - bx * t, ey = y - by * t, d2 = ex * ex + ey * ey, o = (k * NY + j) * NX + i;
          if (d2 < sdf[o] * sdf[o]) sdf[o] = Math.sqrt(d2);
        }
      }
    }
    // water lies below an odd number of crossings
    for (let k = 0; k < NZ; k++) {
      const z = z0 + (k + 0.5) * dz, cross = [];
      for (let m = 0; m < M; m++) if ((px[m] > z) !== (px[m + 1] > z)) cross.push(py[m] + ((z - px[m]) / (px[m + 1] - px[m])) * (py[m + 1] - py[m]));
      cross.sort((a, b) => a - b);
      for (let j = 0; j < NY; j++) {
        const y = y0 + (j + 0.5) * dy;
        let above = 0;
        for (const c of cross) if (c > y) above++;
        if (above & 1) sdf[(k * NY + j) * NX + i] *= -1;
      }
    }
  }
  // light, swept down from above one level at a time: how much water lies between here and the source
  const columnX = Array.from({ length: NX }, (_, i) => X(i));
  const sweep = (d) => {
    const L = new Float32Array(N), len = dy / d[1];
    for (let j = NY - 2; j >= 0; j--) {
      for (let k = 0; k < NZ; k++) {
        const fz = Math.min(NZ - 1.001, Math.max(0, k + (d[2] * len) / dz)), kz = Math.floor(fz), wz = fz - kz;
        for (let i = 0; i < NX; i++) {
          const o = (k * NY + j) * NX + i;
          const fx = Math.min(NX - 1.001, Math.max(0, U(columnX[i] + d[0] * len))), ix = Math.floor(fx), wx = fx - ix;
          const a = (kz * NY + j + 1) * NX + ix, b = a + NY * NX;
          const up = (L[a] * (1 - wx) + L[a + 1] * wx) * (1 - wz) + (L[b] * (1 - wx) + L[b + 1] * wx) * wz;
          L[o] = up + len * Math.min(1, Math.max(0, 0.5 - sdf[o] / 0.16));
        }
      }
    }
    return L;
  };
  const sun = sweep(SUN);
  const open = new Float32Array(N), around = [[0, 1, 0, 1.4]];
  for (let a = 0; a < 6; a++) { const t = (a / 6) * Math.PI * 2; around.push([Math.cos(t) * 0.82, 0.57, Math.sin(t) * 0.82, 1]); }
  for (const a of [0, 1]) around.push([a ? -0.96 : 0.96, 0.28, 0, 0.7]);
  const total = around.reduce((s, a) => s + a[3], 0);
  for (const a of around) { const L = sweep(a); for (let o = 0; o < N; o++) open[o] += (Math.exp(-0.16 * L[o]) * a[3]) / total; }

  const half = THREE.DataUtils.toHalfFloat, data = new Uint16Array(N * 4);
  for (let o = 0; o < N; o++) { data[o * 4] = half(sdf[o]); data[o * 4 + 1] = half(Math.min(60, sun[o])); data[o * 4 + 2] = half(open[o]); data[o * 4 + 3] = 0; }
  const t = new THREE.Data3DTexture(data, NX, NY, NZ);
  t.format = THREE.RGBAFormat;
  t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
