// The breaking wave as one sheet of water, in the frame that travels with the curl.
//   x  along the crest: positive is the open shoulder ahead, 0 is where the lip starts to throw, negative is broken
//   y  up, 0 is the calm sea
//   z  toward the beach: the face looks at +z, the back slopes away to -z
// Every cross-section is the same row of 32 handles (flat water, trough, face, roof, inside of the lip, its tip,
// its outside, crest, back). The handles are keyed at a few places along the crest and blended between them, so the
// swell steepens, throws, lands and closes in one continuous surface.

export const HANDLES = 32;
const FLAT = [[60, 0], [40, 0], [26, -0.12], [17, -0.4]];
const BACK = [[-9.5, 3.0], [-15, 1.35], [-23, 0.4], [-35, 0], [-60, 0]];

// an unbroken swell: height, how deep the trough sits, how wide the front and the back are
function swell(H, d, front, back) {
  const p = [[60, 0], [40, 0], [front + 14, -d * 0.12], [front + 7, -d * 0.45], [front + 3, -d * 0.85], [front, -d]];
  const n = 19; // 6..24
  for (let k = 0; k < n; k++) {
    const q = Math.pow((k + 0.8) / n, 0.82);
    const z = front * Math.pow(1 - q, 1.12) - 0.9 * q;
    const s = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, q * 1.0));
    p.push([z, -d + (H + d) * Math.pow(s, 0.92)]);
  }
  const b = (f) => H * Math.pow(0.5 + 0.5 * Math.cos(Math.PI * f), 1.25);
  for (const f of [0.14, 0.3, 0.48, 0.66, 0.84]) p.push([-0.9 - back * f, b(f)]);
  p.push([-35, 0], [-60, 0]);
  return p;
}

const steep = [...FLAT, [11.5, -0.75], [8, -0.95], [5.3, -0.95], [3.2, -0.5], [1.7, 0.6], [0.7, 2.0], [0.1, 3.5], [-0.25, 4.9], [-0.4, 6.0],
  [-0.42, 6.6], [-0.4, 6.95], [-0.38, 7.12], [-0.4, 7.26], [-0.46, 7.36], [-0.55, 7.43], [-0.66, 7.48], [-0.8, 7.5], [-1.0, 7.5], [-1.25, 7.46], [-1.6, 7.36], [-2.2, 7.15], [-3.6, 6.4], [-6.2, 4.9], ...BACK];

const upright = [...FLAT, [11.5, -0.8], [8, -1.0], [5.0, -1.02], [2.7, -0.6], [1.0, 0.5], [0.0, 2.0], [-0.4, 3.7], [-0.42, 5.2], [-0.2, 6.2],
  [0.12, 6.75], [0.4, 7.0], [0.62, 7.12], [0.8, 7.2], [0.92, 7.27], [0.95, 7.36], [0.88, 7.46], [0.7, 7.56], [0.42, 7.66], [0.05, 7.72], [-0.5, 7.72], [-1.3, 7.55], [-3.0, 6.8], [-6.0, 5.1], ...BACK];

const half = [...FLAT, [11.5, -0.8], [8, -1.02], [5.1, -1.05], [2.6, -0.7], [0.8, 0.42], [-0.3, 2.0], [-0.68, 3.8], [-0.25, 5.3], [0.75, 6.2],
  [1.9, 6.45], [2.9, 6.28], [3.7, 5.9], [4.3, 5.42], [4.72, 4.95], [4.95, 4.92], [5.02, 5.15], [4.65, 5.85], [4.0, 6.45], [3.1, 7.02], [1.9, 7.48], [0.3, 7.7], [-2.0, 7.05], [-5.4, 5.25], ...BACK];

const most = [...FLAT, [11.5, -0.8], [8, -1.02], [5.2, -1.06], [2.6, -0.74], [0.7, 0.38], [-0.45, 2.0], [-0.72, 3.88], [0.1, 5.45], [1.6, 6.24],
  [3.3, 6.12], [4.8, 5.32], [5.9, 4.3], [6.72, 3.2], [7.25, 2.15], [7.47, 2.1], [7.58, 2.36], [7.18, 3.4], [6.4, 4.75], [5.1, 6.05], [3.3, 7.15], [1.0, 7.66], [-1.7, 7.05], [-5.1, 5.25], ...BACK];

const landed = [...FLAT.slice(0, 3), [18, -0.36], [12.8, -0.7], [9.3, -0.95], [5.6, -1.06], [2.7, -0.76], [0.6, 0.35], [-0.55, 2.0], [-0.74, 3.9], [0.25, 5.5], [2.05, 6.2],
  [4.1, 5.85], [5.95, 4.62], [7.2, 2.9], [8.0, 1.0], [8.5, -0.75], [8.78, -1.0], [8.98, -0.75], [8.6, 1.4], [7.75, 3.6], [6.2, 5.65], [4.0, 7.1], [1.4, 7.6], [-1.5, 7.0], [-5, 5.2], ...BACK];

const tube = [...FLAT.slice(0, 3), [19, -0.3], [14.2, -0.6], [10.8, -0.85], [6.0, -1.04], [3.0, -0.74], [0.85, 0.35], [-0.3, 1.95], [-0.5, 3.75], [0.5, 5.25], [2.3, 5.9],
  [4.4, 5.5], [6.4, 4.25], [7.9, 2.55], [8.9, 0.8], [9.5, -0.75], [9.85, -1.0], [10.2, -0.7], [9.7, 1.2], [8.6, 3.3], [6.8, 5.3], [4.3, 6.75], [1.4, 7.2], [-1.6, 6.65], [-5.2, 4.95], ...BACK];

const closed = [...FLAT.slice(0, 3), [20, -0.2], [15.8, -0.4], [12.6, -0.6], [8.4, -0.95], [7.2, -0.6], [6.6, 0.4], [6.0, 1.6], [5.4, 2.7], [5.2, 3.3], [5.4, 3.55],
  [6.0, 3.4], [7.2, 2.7], [8.6, 1.6], [9.8, 0.4], [10.7, -0.6], [11.2, -0.8], [11.6, -0.45], [10.9, 0.9], [9.6, 2.5], [7.6, 4.1], [4.8, 5.3], [1.6, 5.7], [-1.8, 5.2], [-5.5, 3.95], [-9.5, 2.4], [-15, 1.05], [-23, 0.3], [-35, 0], [-60, 0]];

const scaleY = (key, f, dz = 0) => key.map(([z, y], i) => [i > 3 && i < 27 ? z + dz : z, y * f]);

const flat = scaleY(swell(2.6, 0.3, 17, 21), 0).map(([z]) => [z, 0]);

/** [x along the crest, handles] from far ahead to long broken. Both ends die away into flat sea. */
const KEYS = [
  [260, flat],
  [150, swell(2.6, 0.3, 17, 21)],
  [75, swell(4.6, 0.55, 13, 21)],
  [36, swell(6.4, 0.8, 9.5, 21)],
  [15, steep],
  [3, upright],
  [-3.2, half],
  [-6.4, most],
  [-9.8, landed],
  [-19, tube],
  [-28, closed],
  [-55, scaleY(closed, 0.62, 2.0)],
  [-120, scaleY(closed, 0.22, 4.0)],
  [-200, flat],
];
for (const [x, k] of KEYS) if (k.length !== HANDLES) throw new Error(`key ${x}: ${k.length} handles`);

const mono = (a, b, c, d, ha, hb, hc, t) => {
  // cubic Hermite with limited slopes: no overshoot between keys
  const s0 = (b - a) / ha, s1 = (c - b) / hb, s2 = (d - c) / hc;
  const lim = (p, q, hp, hq) => (p * q <= 0 ? 0 : (hp + hq) / (((2 * hq + hp) / (3)) / p + ((hq + 2 * hp) / 3) / q));
  const m0 = lim(s0, s1, ha, hb), m1 = lim(s1, s2, hb, hc);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * hb * m0 + (3 * t2 - 2 * t3) * c + (t3 - t2) * hb * m1;
};

/** The 32 handles at x, as a flat array [z0, y0, z1, y1, ...]. */
export function handles(x, out = new Float64Array(HANDLES * 2)) {
  const n = KEYS.length;
  if (x >= KEYS[0][0]) { KEYS[0][1].forEach((p, i) => { out[i * 2] = p[0]; out[i * 2 + 1] = p[1]; }); return out; }
  if (x <= KEYS[n - 1][0]) { KEYS[n - 1][1].forEach((p, i) => { out[i * 2] = p[0]; out[i * 2 + 1] = p[1]; }); return out; }
  let k = 0;
  while (x < KEYS[k + 1][0]) k++;
  const b = KEYS[k], c = KEYS[k + 1], a = KEYS[k - 1] || b, d = KEYS[k + 2] || c;
  const hb = b[0] - c[0], ha = k > 0 ? a[0] - b[0] : hb, hc = k + 2 < n ? c[0] - d[0] : hb;
  const t = (b[0] - x) / hb;
  for (let i = 0; i < HANDLES; i++) {
    out[i * 2] = mono(a[1][i][0], b[1][i][0], c[1][i][0], d[1][i][0], ha, hb, hc, t);
    out[i * 2 + 1] = mono(a[1][i][1], b[1][i][1], c[1][i][1], d[1][i][1], ha, hb, hc, t);
  }
  return out;
}

/** Point on the sheet: v runs over the handles, 0 (beach side) to 31 (out to sea). Cubic B-spline, so it is smooth. */
export function pointAt(h, v) {
  const i = Math.max(0, Math.min(HANDLES - 2, Math.floor(v)));
  const t = v - i, t2 = t * t, t3 = t2 * t;
  const w0 = (1 - 3 * t + 3 * t2 - t3) / 6, w1 = (4 - 6 * t2 + 3 * t3) / 6, w2 = (1 + 3 * t + 3 * t2 - 3 * t3) / 6, w3 = t3 / 6;
  const a = Math.max(0, i - 1) * 2, b = i * 2, c = (i + 1) * 2, d = Math.min(HANDLES - 1, i + 2) * 2;
  return [h[a] * w0 + h[b] * w1 + h[c] * w2 + h[d] * w3, h[a + 1] * w0 + h[b + 1] * w1 + h[c + 1] * w2 + h[d + 1] * w3];
}

/** Where things sit along v. */
export const V = { trough: 6, base: 8, wall: 10, roof: 12.5, tip: 18, crest: 24, back: 27 };
export const TOP = 7.6;
