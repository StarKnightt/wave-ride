// One dolphin, built from its cross-sections. Nose toward +x, back toward +y, 2.5 m from the tip of the beak to the notch
// of the flukes. Everything that moves is done in the vertex shader; this is the animal at rest.
//   part  0 body, 1 dorsal fin, 2 left and 3 right flipper, 4 flukes
import * as THREE from 'three/webgpu';

// s from beak tip (0) to the root of the flukes (1): [s, half width, back height, belly depth, centre line height, squareness]
const SPINE = [
  [0.000, 0.0120, 0.0100, 0.0110, -0.052, 2.0],
  [0.006, 0.0270, 0.0190, 0.0220, -0.053, 2.1],
  [0.025, 0.0370, 0.0260, 0.0310, -0.053, 2.2],
  [0.050, 0.0420, 0.0300, 0.0360, -0.051, 2.2],
  [0.072, 0.0500, 0.0370, 0.0420, -0.048, 2.2],
  [0.084, 0.0640, 0.0640, 0.0490, -0.045, 2.1],
  [0.098, 0.0840, 0.1080, 0.0600, -0.040, 2.1],
  [0.120, 0.1080, 0.1460, 0.0800, -0.034, 2.1],
  [0.150, 0.1330, 0.1720, 0.1060, -0.026, 2.1],
  [0.190, 0.1580, 0.1930, 0.1380, -0.018, 2.1],
  [0.250, 0.1880, 0.2170, 0.1800, -0.008, 2.1],
  [0.320, 0.2120, 0.2400, 0.2160, 0.000, 2.1],
  [0.400, 0.2200, 0.2520, 0.2340, 0.000, 2.1],
  [0.480, 0.2100, 0.2470, 0.2270, 0.000, 2.1],
  [0.560, 0.1840, 0.2270, 0.2050, 0.000, 2.0],
  [0.640, 0.1480, 0.1980, 0.1740, 0.000, 2.0],
  [0.720, 0.1080, 0.1590, 0.1340, 0.000, 1.95],
  [0.800, 0.0740, 0.1210, 0.0990, 0.001, 1.9],
  [0.870, 0.0510, 0.0880, 0.0700, 0.002, 1.8],
  [0.930, 0.0480, 0.0570, 0.0460, 0.003, 1.8],
  [0.970, 0.0560, 0.0340, 0.0270, 0.004, 1.9],
  [1.000, 0.0420, 0.0100, 0.0090, 0.004, 2.0],
];
export const LENGTH = 2.5;
const HEAD = 1.12; // where s = 0 lies on x
// the beak is drawn out a little beyond the even spacing
const xOf = (s) => HEAD - s * 2.20 + 0.075 * Math.pow(Math.max(0, 1 - s / 0.10), 1.3);

function spine(s) {
  let k = 0;
  while (k < SPINE.length - 2 && SPINE[k + 1][0] < s) k++;
  const p = (i) => SPINE[Math.max(0, Math.min(SPINE.length - 1, i))];
  const a = p(k - 1), b = p(k), c = p(k + 1), d = p(k + 2), h = c[0] - b[0], t = Math.min(1, Math.max(0, (s - b[0]) / h));
  const t2 = t * t, t3 = t2 * t;
  return b.map((_, i) => {
    const sl = (c[i] - b[i]) / h, m0 = a === b ? sl : (c[i] - a[i]) / (c[0] - a[0]), m1 = d === c ? sl : (d[i] - b[i]) / (d[0] - b[0]);
    return (2 * t3 - 3 * t2 + 1) * b[i] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * c[i] + (t3 - t2) * h * m1;
  });
}

export function dolphinGeometry() {
  const pos = [], data = [], index = [];
  const RINGS = 132, AROUND = 56;
  for (let i = 0; i <= RINGS; i++) {
    const f = i / RINGS, s = f < 0.3 ? 0.16 * Math.pow(f / 0.3, 1.25) : 0.16 + (0.84 * (f - 0.3)) / 0.7;
    const [, w, up, down, mid, sq] = spine(s);
    for (let j = 0; j <= AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), e = 2 / sq;
      const z = Math.sign(sn) * Math.pow(Math.abs(sn), e) * w;
      let y = Math.sign(c) * Math.pow(Math.abs(c), e) * (c > 0 ? up : down) + mid;
      // the lower jaw sits a little proud of the upper, with a groove between them that runs back in a smile
      const jaw = Math.exp(-Math.pow((y - mid + 0.004 - 0.09 * Math.max(0, s - 0.06)) / 0.0062, 2)) * (s < 0.145 && s > 0.004 ? 1 : 0) * Math.min(1, (0.145 - s) / 0.03);
      const pinch = 1 - 0.13 * jaw;
      pos.push(xOf(s), mid + (y - mid) * (1 - 0.04 * jaw), z * pinch);
      data.push(0, s, a, jaw);
    }
  }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < AROUND; j++) {
    const a = i * (AROUND + 1) + j, b = a + AROUND + 1;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  }

  // a fin: outline given as leading and trailing edge along its span, with a thin wing section
  function fin(part, span, map, NU = 26, NV = 22, thick = 0.1) {
    for (const side of [1, -1]) {
      const start = pos.length / 3;
      for (let i = 0; i <= NU; i++) {
        const u = i / NU, [lead, trail] = span(u);
        for (let j = 0; j <= NV; j++) {
          const v = 0.5 - 0.5 * Math.cos((j / NV) * Math.PI), chord = trail - lead;
          const t = (1 + 1.3 * Math.exp(-u * 13)) * thick * Math.sqrt(Math.max(0, 1 - Math.pow(u, 3))) * chord * (1.4845 * Math.sqrt(v) - 0.63 * v - 1.758 * v * v + 1.4215 * v * v * v - 0.5075 * v * v * v * v) * 1.6;
          pos.push(...map(u, lead + chord * v, t * side));
          data.push(part, u, v, 0);
        }
      }
      // which way is out? ask the shape itself, the maps differ in handedness
      const [l0, t0] = span(0.4), mid = (l0 + t0) / 2, A = map(0.4, mid, 0), Bu = map(0.45, mid, 0), Bv = map(0.4, mid + 0.01, 0), Bt = map(0.4, mid, 0.01 * side);
      const e1 = Bu.map((q, m) => q - A[m]), e2 = Bv.map((q, m) => q - A[m]), out = Bt.map((q, m) => q - A[m]);
      const facing = (e1[1] * e2[2] - e1[2] * e2[1]) * out[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * out[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * out[2] > 0;
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
        const a = start + i * (NV + 1) + j, b = a + NV + 1;
        if (facing) index.push(a, b, a + 1, a + 1, b, b + 1); else index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const mix = (a, b, t) => a + (b - a) * t;
  // dorsal fin: swept back, hooked at the tip
  fin(1, (u) => { const foot = Math.exp(-u * 9); const lead = 0.06 + 0.30 * Math.pow(u, 1.25) - 0.12 * foot; const c = 0.30 * Math.pow(1 - u, 0.62) + 0.010; return [lead, lead + c * (1 - 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.05))) + 0.13 * foot]; },
    (u, c, t) => [0.20 - c, 0.200 + u * 0.262, t], 26, 22, 0.105);
  // flippers: from low behind the head, down, out and back
  for (const sd of [1, -1]) {
    fin(sd > 0 ? 3 : 2, (u) => { const lead = 0.06 * u + 0.30 * u * u - 0.02 * Math.exp(-u * 10); const c = (0.135 + 0.055 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - 0.045 * u) * Math.pow(1 - Math.pow(u, 1.9), 0.75) + 0.004; return [lead, lead + c]; },
      (u, c, t) => { const out = 0.075 + u * 0.330, down = -0.085 - u * 0.240; return [0.500 - c, down + t * 0.8, sd * (out + t * 0.5)]; }, 22, 18, 0.12);
  }
  // flukes: one wing with a notch in the middle
  for (const sd of [1, -1]) {
    fin(4, (u) => { const sweep = 0.02 * u + 0.225 * Math.pow(u, 1.35) - 0.11 * Math.exp(-u * 8); const c = 0.235 * Math.pow(1 - u, 0.78) + 0.006 + 0.11 * Math.exp(-u * 8); const notch = 0.060 * Math.exp(-u * 13); return [sweep, sweep + c - notch]; },
      (u, c, t) => [-0.985 - c, 0.004 + t * 0.9 - 0.035 * u * u, sd * u * 0.305], 26, 20, 0.085);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('part', new THREE.Float32BufferAttribute(data, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  // the seam along the back shares one normal
  const n = g.attributes.normal;
  for (let i = 0; i <= RINGS; i++) {
    const a = i * (AROUND + 1), b = a + AROUND, v = [n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)], l = Math.hypot(...v) || 1;
    n.setXYZ(a, v[0] / l, v[1] / l, v[2] / l); n.setXYZ(b, v[0] / l, v[1] / l, v[2] / l);
  }
  return g;
}
