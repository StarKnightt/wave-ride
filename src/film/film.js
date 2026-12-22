// The film: six shots, all of it worked out from the time alone, so any frame can be drawn by itself.
import * as THREE from 'three/webgpu';
import { layBoard, footprint, eyeOn, shake } from '../life/rider.js';
import { calmWarp, section } from '../wave/warp.js';
import { dolphin } from '../life/pod.js';
import { flatV } from '../wave/surface.js';
import { RUN } from '../core/env.js';

/**
 * The cut: which stretches of the shots are in the film, back to back. The shots below keep the clock they were made on;
 * picture, sound levels and cues all go through this list, so they cannot drift apart.
 */
const REEL = [[0, 5.2], [5.2, 7.7], [8.6, 39.6], [41, 50]];
const STARTS = REEL.map((_, i) => REEL.slice(0, i).reduce((sum, [a, b]) => sum + b - a, 0));
export const FILM_LENGTH = Math.round(REEL.reduce((sum, [a, b]) => sum + b - a, 0) * 60) / 60;
/** film time to the clock of the shots */
const clockAt = (t) => {
  let i = REEL.length - 1;
  while (i > 0 && t < STARTS[i] - 1e-6) i--;
  return Math.max(REEL[i][0], REEL[i][0] + t - STARTS[i]);
};
/** and back; null for what was cut out */
const filmTime = (c) => {
  const i = REEL.findIndex(([a, b], k) => c >= a && (c < b || k === REEL.length - 1));
  return i < 0 ? null : STARTS[i] + c - REEL[i][0];
};

/** A smooth curve through [time, value] pairs; flat outside them. */
export function curve(...keys) {
  const n = keys.length, m = keys.map((k, i) => {
    if (i === 0 || i === n - 1) return 0;
    const a = keys[i - 1], b = keys[i + 1], s0 = (k[1] - a[1]) / (k[0] - a[0]), s1 = (b[1] - k[1]) / (b[0] - k[0]);
    return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1);
  });
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (t > keys[i + 1][0]) i++;
    const [t0, a] = keys[i], [t1, b] = keys[i + 1], h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * b + (u3 - u2) * h * m[i + 1];
  };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sway = (t, a, k) => Math.sin(t * a + k) * 0.65 + Math.sin(t * a * 1.7 + k * 2.2) * 0.35;
const warpOf = (t, o) => Object.assign(calmWarp(), { time: t }, o);
/** a section of the wave ahead that breaks by itself, over the ground: it reaches the curl at time `home` */
const ahead = (t, home, far) => section(RUN[0] * (home - t) * 0.8, far);

/* ---- 1: deep in the barrel, the opening ahead ---- */
const s1x = curve([-3, -15.6], [0, -15.2], [2.6, -14.2], [5.4, -15.4]), s1v = curve([-3, 8.35], [0, 8.4], [1.6, 8.75], [3.4, 8.3], [5.4, 8.6]);
/* ---- 3: back inside, the tube squeezes and opens ---- */
const s3x = curve([5, -14], [8.4, -13.6], [11, -15.4], [13.6, -14.6]), s3v = curve([5, 8.5], [8.4, 8.9], [10.2, 8.25], [12, 8.6], [13.6, 8.7]);
/* ---- 4: the dolphins ---- */
const s4x = curve([10, -14.6], [13.6, -14.4], [18, -13.8], [23, -14.2], [27, -14.8]), s4v = curve([10, 8.35], [13.6, 8.35], [17, 8.15], [21, 8.2], [24, 8.1], [27, 8.4]);
/* ---- 5: the way out ---- */
const s5x = curve([24, -16.8], [27, -16.6], [29, -14.6], [30.7, -9.5], [32, -3.5], [33.4, 2.4], [34.8, 5.6], [36.2, 6.4], [37.6, 8.6], [39, 10.4], [41, 10.2]);
const s5v = curve([24, 8.6], [27, 8.6], [29, 8.35], [31, 8.7], [32.6, 8.1], [33.7, 7.5], [34.5, 7.9], [35.6, 10.2], [36.15, 10.8], [36.75, 10.2], [37.8, 7.9], [39.1, 7.7], [41, 7.8]);

/** where shots 3, 4 and 5 flow into each other, see parts() */
const JOINS = [[12.4, 13.6], [27.0, 28.5]];

const line = (x, v) => (t) => ({ x: x(t), v: v(t) });

/** the swimmers beside the board: hero, second, third, and two that only show as shadows */
function swimmers(t, w, bx) {
  const T = t - 13.6, out = [], away = 11 * (1 - smooth(...JOINS[0], t) + smooth(...JOINS[1], t));
  const go = (k, o) => {
    const beat = t * Math.PI * 2 * o.hz + k * 2.1;
    out.push(dolphin(w, { size: 1, strength: 0.85 + 0.2 * sway(t, 0.8, k), bend: 0.22 * sway(t, 0.5, k + 2), flip: 0.25 + 0.2 * sway(t, 0.8, k + 4), yaw: 0.06, roll: 0.15, pitch: 0, ...o, deep: o.deep + away, beat }));
  };
  // hero: slides up from behind out of the deep, stays at arm's length, rolls over to look, then pulls away
  const hx = curve([0, -5.0], [2.6, -0.4], [5.0, 0.15], [8.4, 0.25], [10.2, 1.6], [13.4, 13.0])(T), hd = curve([0, 6.0], [2.6, 3.0], [4.6, 1.85], [8.6, 1.55], [10.4, 1.7], [13.4, 2.4])(T);
  const hy = curve([0, 0.9], [2.6, 1.3], [5, 1.75], [7.4, 2.0], [9.4, 1.8], [13.4, 2.6])(T), look = smooth(5.6, 6.8, T) * (1 - smooth(8.2, 9.4, T));
  go(0, { x: bx + hx, y: hy + 0.10 * sway(t, 0.9, 1), deep: hd, hz: 1.45 + 0.7 * smooth(10, 11.4, T), roll: -0.26 + 0.09 * sway(t, 0.6, 0) + 0.16 * look, yaw: 0.17 + 0.10 * (1 - smooth(1.5, 4.8, T)) - 0.07 * smooth(9.5, 11.5, T), pitch: 0.05 * sway(t, 0.8, 3) + 0.10 * (1 - smooth(1, 4, T)) });
  // the second overtakes above
  const kx = curve([0, 5.6], [3.0, 4.4], [6.5, 4.6], [9.0, 3.6], [11, 6.0], [13.4, 17])(T);
  go(1, { x: bx + kx, y: 2.9 + 0.22 * sway(t, 0.7, 5), deep: 1.35 + 0.3 * sway(t, 0.5, 2) + 2.6 * (1 - smooth(0.5, 3.4, T)), hz: 1.6 + 0.6 * smooth(10, 11.4, T), size: 0.93, roll: -0.22 + 0.14 * sway(t, 0.7, 1), pitch: 0.06 * sway(t, 0.9, 6) });
  // the third hangs back and low
  go(2, { x: bx + curve([0, -9], [4.2, -3.6], [8, -1.9], [10.6, 0.2], [13.4, 11])(T), y: 2.35 + 0.18 * sway(t, 0.8, 9) + 1.0 * smooth(7.5, 9.5, T), deep: 2.9 + 0.3 * sway(t, 0.6, 4) + 2.5 * (1 - smooth(1.5, 5, T)), hz: 1.5 + 0.6 * smooth(10, 11.4, T), size: 1.05, roll: -0.24 + 0.14 * sway(t, 0.5, 7) });
  // two more, no more than shapes
  go(3, { x: bx + 9.5 + 1.2 * sway(t, 0.4, 3) + 8 * smooth(10.5, 13.4, T), y: 2.3 + 0.3 * sway(t, 0.6, 1), deep: 3.8, hz: 1.7, size: 0.9 });
  go(4, { x: bx + 4.0 + 1.5 * sway(t, 0.35, 8) + 9 * smooth(10.5, 13.4, T), y: 4.1 + 0.25 * sway(t, 0.5, 6), deep: 3.6, hz: 1.7, size: 0.95 });
  return out;
}

const wetAfter = (t, at, long) => (t < at ? 0 : Math.exp(-(t - at) / long));

const SHOT = [
  { // 1
    from: 0, to: 5.2, off: 21.0, board: line(s1x, s1v),
    warp: (t) => ({ curl: 0.7 * sway(t, 0.8, 0.5) - 0.6 * smooth(1.5, 4.2, t), s1: ahead(t, 3.4, 19), s2: [60, 0, 7] }),
    eye: (t) => ({ h: 1.02 - 0.12 * smooth(2.8, 3.6, t), back: 0.85, yaw: 0.05 + 0.10 * smooth(0.4, 2.2, t) - 0.10 * smooth(3.0, 4.6, t), pitch: 0.02 + 0.06 * smooth(2.8, 4.0, t), fov: 82, roll: 0.03 * sway(t, 1.1, 2) }),
    // a first hint of who else is in here
    pod: (t, w, bx) => [dolphin(w, { x: bx + curve([0.8, -5], [2.6, 1.2], [5.2, 12])(t), y: 2.5 + 0.25 * sway(t, 0.9, 2), deep: 2.7, yaw: 0.04, roll: -0.2, beat: t * 10.4, strength: 0.95, size: 1 })],
    exposure: () => 0.64, spit: () => 0.07, wet: (t) => 0.26 - 0.03 * t + 0.35 * wetAfter(t, 3.2, 1.0), film: (t) => 0.35 * wetAfter(t, 3.15, 0.18), rough: 0.9,
  },
  { // 2
    from: 5.2, to: 8.6, off: 26.0, board: line(curve([2, 3.6], [5.2, 3.2], [8.6, 0.6]), curve([2, 9.0], [5.2, 9.2], [6.6, 8.7], [8.6, 9.0])), drone: true,
    warp: (t) => ({ curl: 0.4 + 2.4 * smooth(5.6, 8.2, t), s1: ahead(t, 9.9, 17), s2: [60, 0, 7], tall: 1.04, unrest: 1.7 }),
    pose: (t) => { const u = (t - 5.2) / 3.4, e = u; return { pos: new THREE.Vector3(72 - 13 * e, 19.5 - 3.5 * e, 68 - 5 * e), at: new THREE.Vector3(5.5 + 2 * e, 2.6, 0), up: new THREE.Vector3(0, 1, 0), fov: 33 }; },
    exposure: () => 0.68, spit: () => 0.25, wet: () => 0, film: () => 0, rough: 0,
  },
  { // 3
    from: 8.6, to: 13.6, off: 25.5, board: line(s3x, s3v),
    warp: (t) => ({ curl: 2.9 * smooth(9.4, 10.8, t) - 4.0 * smooth(11.4, 13.0, t) + 0.4 * sway(t, 0.9, 0), tall: 1 - 0.07 * smooth(9.4, 10.8, t) + 0.10 * smooth(11.4, 13.0, t), s1: ahead(t, 11.6, 17), s2: [60, 0, 7] }),
    eye: (t) => ({ h: 1.0 - 0.45 * smooth(9.0, 10.3, t) + 0.45 * smooth(11.6, 12.8, t), back: 0.8, yaw: 0.02 - 0.16 * smooth(8.8, 10.2, t) + 0.34 * smooth(11.6, 13.6, t), pitch: 0.03 + 0.24 * smooth(9.0, 10.4, t) - 0.19 * smooth(11.2, 12.6, t), fov: 84, roll: 0.07 * smooth(9.0, 10.4, t) - 0.07 * smooth(11.2, 12.8, t) }),
    exposure: () => 0.65, spit: (t) => 0.08 + 0.12 * smooth(9.5, 10.5, t) * (1 - smooth(11.5, 12.5, t)), pod: (t, w, bx) => (t > JOINS[0][0] ? swimmers(t, w, bx) : []),
    wet: (t) => 0.30 + 0.45 * wetAfter(t, 10.4, 1.1), film: (t) => 0.95 * wetAfter(t, 10.35, 0.22), rough: 1.0,
  },
  { // 4
    from: 13.6, to: 27.0, off: 25.5, board: line(s4x, s4v),
    warp: (t) => ({ curl: 0.35 * sway(t, 0.5, 0) - 0.4, tall: 1.03, s1: ahead(t, 24.6, 14), s2: ahead(t, 17.8, 10) }),
    eye: (t) => ({ h: 0.98, back: 0.72, side: -0.10, tilt: 0.2, yaw: 0.20 + 0.60 * smooth(14.0, 17.0, t) + 0.38 * smooth(17.4, 19.2, t) - 0.12 * smooth(20.8, 22.6, t) - 0.92 * smooth(23.0, 25.6, t), pitch: 0.03 + 0.17 * smooth(14.4, 18.0, t) - 0.13 * smooth(23.0, 25.6, t), fov: 76 - 10 * smooth(16.0, 19.4, t) + 10 * smooth(23.2, 26.2, t), roll: 0.02 * sway(t, 0.9, 4) }),
    pod: swimmers,
    exposure: () => 0.67, spit: () => 0.05, wet: (t) => 0.20 * (1 - smooth(13.6, 16.5, t)) + 0.05, film: () => 0, rough: 0.55,
  },
  { // 5 and 6
    from: 27.0, to: 41.0, off: 25.5, board: line(s5x, s5v),
    warp: (t) => ({ curl: 2.4 * smooth(27.4, 29.4, t) - 1.6 * smooth(31, 34, t), tall: 1 - 0.05 * smooth(27.6, 29.6, t) * (1 - smooth(31, 33, t)), s1: ahead(t, 29.2, 16 * (1 - smooth(31, 32, t))), s2: [60, 0, 7] }),
    eye: (t) => ({
      h: 0.92 + 0.22 * smooth(31.4, 33.2, t), back: 0.85 + 0.25 * smooth(33.4, 34.6, t), tilt: 0.35 + 0.10 * smooth(34.2, 35.4, t) * (1 - smooth(37.2, 38.2, t)),
      yaw: 0.06 - 0.10 * smooth(28, 30, t) + 0.10 * smooth(33.8, 35.0, t) - 0.28 * smooth(35.6, 36.4, t) + 0.10 * smooth(37.0, 38.6, t),
      pitch: 0.03 + 0.05 * smooth(27.6, 29.4, t) - 0.17 * smooth(33.4, 34.6, t) + 0.10 * smooth(37.2, 38.6, t), fov: 82 + 3 * smooth(29, 31.6, t) - 5 * smooth(33.5, 36, t),
    }),
    pod: (t, w, bx) => (t < JOINS[1][1] ? swimmers(t, w, bx) : []),
    // the camera is set for the shade of the tube: outside it is blinded for a moment, then closes down
    exposure: (t) => 0.66 + 0.60 * smooth(30.9, 32.1, t) - 0.54 * smooth(32.2, 33.6, t),
    spit: (t) => 0.08 + 0.95 * smooth(29.4, 30.3, t) * (1 - smooth(32.6, 33.6, t)),
    wet: (t) => 0.20 + 0.75 * wetAfter(t, 31.7, 1.7) + 0.45 * wetAfter(t, 36.3, 1.2), film: (t) => 0.62 * smooth(31.5, 31.65, t) * (1 - smooth(31.68, 31.95, t)) + 0.6 * wetAfter(t, 36.3, 0.14), rough: 1.0,
  },
  { // 7: out in the channel, the next one stands up
    from: 41.0, to: 50.0, off: 30, flat: true,
    board: (t) => { const a = t - 41; return { x: 70 - RUN[0] * a, z: 80 - (RUN[1] + 0.15) * a }; },
    warp: (t) => ({ tall: 1.16 + 0.18 * smooth(41, 50, t), stretch: 0.30, rise: 14.4 - 7.0 * smooth(41, 50.5, t), unrest: 2.1, s1: [62 - 9 * (t - 41), 1.5 + 7.8 * smooth(44.5, 50, t), 13], s2: [60, 0, 7] }),
    eye: (t) => ({ h: 0.86, back: 0.85, tilt: 0.3, yaw: 0.02 + 0.05 * sway(t, 0.5, 1), pitch: 0.0 + 0.13 * smooth(45, 50, t), fov: 70 + 10 * smooth(43, 50, t), roll: 0.03 * sway(t, 0.7, 3) }),
    exposure: () => 0.70, spit: () => 0, wet: (t) => 0.06 + 0.7 * wetAfter(t, 41.0, 1.0), film: (t) => 0.9 * (1 - smooth(41.0, 41.6, t)), rough: 0.35,
  },
];
export const CUTS = STARTS;
const shotOn = (t) => { let i = SHOT.length - 1; while (i > 0 && t < SHOT[i].from - 1e-6) i--; return i; };

/**
 * Shots 3, 4 and 5 are one ride in the same water: a cut between them would only make the picture hop. They flow into each
 * other instead, just before the dolphins and just after them. Gives which shots count at clock t, and how much.
 */
const parts = (k, t) => {
  if (k < 2 || k > 4) return [[k, 1]];
  const a = smooth(...JOINS[0], t), b = smooth(...JOINS[1], t);
  return [[2, 1 - a], [3, a - b], [4, b]].filter(([, q]) => q > 0);
};
const mixed = (k, t, f) => parts(k, t).reduce((sum, [i, q]) => sum + q * f(SHOT[i], i), 0);
const mixedAll = (list) => { const o = {}; for (const [v, q] of list) for (const key in v) o[key] = (o[key] || 0) + q * v[key]; return o; };
const placeAt = (k, t) => mixedAll(parts(k, t).map(([i, q]) => [SHOT[i].board(t), q]));
const eyeAt = (k, t) => mixedAll(parts(k, t).map(([i, q]) => [{ side: 0, tilt: 0.35, roll: 0, ...SHOT[i].eye(t) }, q]));
/** sections keep their place and only grow or fade: at a join never more than one of a pair stands */
const warpAt = (k, t) => {
  const list = parts(k, t).map(([i, q]) => [warpOf(t + SHOT[i].off, SHOT[i].warp(t)), q]), w = { ...list[0][0] };
  if (list.length === 1) return w;
  for (const key of ['curl', 'tall', 'stretch', 'rise', 'unrest']) w[key] = list.reduce((sum, [v, q]) => sum + q * v[key], 0);
  for (const key of ['s1', 's2']) { const [v, q] = list.reduce((m, n) => (Math.abs(n[0][key][1]) * n[1] > Math.abs(m[0][key][1]) * m[1] ? n : m)); w[key] = [v[key][0], v[key][1] * q, v[key][2]]; }
  return w;
};
/** which uncut stretch of film t is in: motion blur never reaches across its ends */
export const shotAt = (t) => { let i = CUTS.length - 1; while (i > 0 && t < CUTS[i] - 1e-6) i--; return i; };

/** the board at film time t as shot k has it: numbers for layBoard, and how hard it turns */
function boardAt(k, t) {
  const S = SHOT[k], w = warpAt(k, t);
  if (S.flat) {
    const b = S.board(t), v = flatV(w, b.x, b.z);
    return { w, s: { x: b.x, v, z: b.z, yaw: 1.33 + 0.10 * sway(t, 0.45, 2), lean: 0.05 * sway(t, 1.1, 0), pitch: 0.03 * sway(t, 1.3, 1), lift: 0.05 }, turn: 0, wet: -0.06 };
  }
  const e = 0.06, heading = (q) => { const a = placeAt(k, q - e), b = placeAt(k, q + e), m = placeAt(k, q); return Math.atan2(((b.v - a.v) / (2 * e)) * (2.3 - 0.4 * smooth(8.2, 9.8, m.v)), RUN[0] + (b.x - a.x) / (2 * e)); };
  const b = placeAt(k, t), h = heading(t), turn = (heading(t + 0.08) - heading(t - 0.08)) / 0.16;
  return { w, s: { x: b.x, v: b.v, yaw: -0.10 + h * (0.95 + 0.5 * smooth(33.6, 34.6, t) * (1 - smooth(37.4, 38.4, t))) + mixed(k, t, (_, i) => 0.02 * sway(t, 1.3, i)), lean: Math.max(-0.55, Math.min(0.55, turn * 0.42)) + mixed(k, t, (_, i) => 0.03 * sway(t, 1.7, i + 1)), pitch: mixed(k, t, (_, i) => 0.015 * sway(t, 2.3, i)) }, turn: turn * 0.9, wet: 0.12 };
}

const kept = new Map();
function printAt(k, i) {
  if (k === 3 || k === 4) k = 2; // one ride, one trail
  const key = k * 1e6 + i + 5e5;
  let f = kept.get(key);
  if (!f) {
    const { w, s, turn, wet } = boardAt(k, i / 60);
    f = footprint(w, s, layBoard(w, s), turn, wet);
    if (kept.size > 2400) kept.clear();
    kept.set(key, f);
  }
  return f;
}

/** Everything there is to know about film time t. */
export function filmAt(t) {
  t = clockAt(Math.max(0, Math.min(FILM_LENGTH, t)));
  const k = shotOn(t), S = SHOT[k], { w, s, turn, wet } = boardAt(k, t), b = layBoard(w, s), time = t + S.off;
  const past = [footprint(w, s, b, turn, wet)], i0 = Math.ceil(t * 60 - 1e-6) - 1;
  if (S.flat) past.length = 0; else for (let i = 0; i < 159; i++) past.push(printAt(k, i0 - i));
  let pose;
  if (S.pose) { pose = S.pose(t); pose.look = pose.at.clone().sub(pose.pos).normalize(); }
  else pose = shake(eyeOn(b, eyeAt(k, t)), time, mixed(k, t, (q) => q.rough));
  return { shot: k, time, warp: w, board: b, past, pose, pod: S.pod ? S.pod(t, w, s.x) : [], exposure: mixed(k, t, (q) => q.exposure(t)), spit: mixed(k, t, (q) => q.spit(t)), wet: mixed(k, t, (q) => q.wet(t)), sheet: mixed(k, t, (q) => q.film(t)), bend: S.drone ? 0.04 : 0.13, white: 0, turn, drone: S.drone ? 1 : 0, flat: S.flat ? 1 : 0, rise: S.flat ? smooth(41, 50, t) : 0, speed: 10, inside: k < 4 && k !== 1 ? 1 : k === 4 ? 1 - smooth(30.8, 32.4, t) : 0 };
}

/** What can be heard once, and when. */
export const CUES = [
  [1.9, 'boom', 0.5], [3.12, 'dunk', 0.5], [10.3, 'dunk', 0.8], [10.0, 'boom', 0.8],
  [14.1, 'whistle', 0.35], [15.3, 'clicks', 0.5], [16.9, 'whistle', 0.7], [18.3, 'clicks', 0.9], [19.9, 'whistle', 0.9], [20.9, 'clicks', 0.8], [22.2, 'whistle', 0.7], [23.5, 'clicks', 0.6], [24.6, 'whistle', 0.5],
  [29.35, 'spit', 1], [31.3, 'dunk', 1], [35.45, 'carve', 0.9], [36.25, 'dunk', 0.5],
  [39.55, 'dunk', 0.7],
].map(([c, ...rest]) => [filmTime(c), ...rest]);

/** One good moment of each planned shot, for checks and stills. */
export const MOMENTS = Object.fromEntries(Object.entries({ barrel: 0.6, drone: 7.0, lip: 12.4, arrive: 16.4, dolphins: 19.4, away: 24.6, rush: 30.4, exit: 33.0, face: 34.8, carve: 36.5, open: 38.6, next: 45.0, ending: 49.4 }).map(([name, c]) => [name, filmTime(c)]));
