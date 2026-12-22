// The dolphins that keep you company on the open water: they swim ahead and to the right of the board, come up to
// breathe, and leap. Only the ride has them. Unlike the film they are played forward, step by step, because where they
// go depends on where the board goes; the same seed and the same ride give the same dolphins.
// Places are in the frame that runs with the wave, heights are above the mean surface of the sea at that place.
import * as THREE from 'three/webgpu';
import { surfaceAt, flatV } from '../wave/surface.js';
import { calmWarp, freeWarp } from '../wave/warp.js';
import { RUN } from '../core/env.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** a curve from a to b that starts and ends with the given slopes: [value, slope] */
const hermite = (a, b, ma, mb, long, c) => {
  const t = clamp(c / long), t2 = t * t, t3 = t2 * t, A = ma * long, B = mb * long;
  return [(2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * A + (3 * t2 - 2 * t3) * b + (t3 - t2) * B, ((6 * t2 - 6 * t) * a + (3 * t2 - 4 * t + 1) * A + (6 * t - 6 * t2) * b + (3 * t2 - 2 * t) * B) / long];
};
const G = 9.8, CRUISE = -0.90, DEEP = -1.7, SINK = 0.55, RISE = 0.80, DIVE = 0.95, BREATH = 1.5;
/** they never come nearer to the wave than this; where the lip comes down they keep well inside or well outside of it */
const NEAR = 5.7, CLEAR = 2.6, WITHIN = 1.75;
export const TEAM = 5, EVENTS = 12, RINGS = 8;

// their places: how far ahead, how far out, size, and whether it stays with the board itself (it then swims on the flat
// floor in front of the wave, under the lip if need be) or keeps to the open water before the mouth of the tube
const PLACES = [[5.6, 6.5, 1.18, 1], [5.4, 10.6, 1.12, 0], [9.6, 7.2, 1.24, 1], [3.8, 13.2, 1.06, 0], [9.6, 11.0, 1.18, 0]];

/** height of the calm sea at a place in front of the wave */
export const level = (w, x, z) => surfaceAt(w, x, flatV(w, x, z)).p[1];

/** how far out from the wave the water is free of its lip, at x */
const lip = (w, x, low = 5.6) => { const tip = surfaceAt(w, x, 18).p; return tip[1] < low && tip[2] > 4 ? tip[2] : 0; };
const shore = (w, x) => { const z = lip(w, x); return z ? z + CLEAR : NEAR + 1.4; };

const Y = new THREE.Vector3(0, 1, 0);

export class SeaPod {
  constructor(seed = 7) {
    this.rand = rng(seed);
    this.team = PLACES.map(([dx, dz, size, close], id) => ({ id, dx, dz, size, close, x: 0, z: dz, ux: 0, uz: 0, y: CRUISE, vy: 0, near: NEAR, yaw: 0.69, pitch: 0, arch: 0, roll: 0, beat: id * 2.1, strength: 0.8, state: 'swim', c: 0, breath: 0, plan: null }));
    this.tick = 0;
    this.turn = 0; // how far the rider's head is turned toward the wall, to leap where it is seen
    this.events = []; // water thrown up: see fx/sea-spray.js
    this.rings = [];  // foam left on the sea: [over the ground x, z, born, strength]
    this.heard = [];
    this.place(0, 0);
  }

  /** Puts them where they belong at once, under water, the first about to come up. @param lead x of the board, or of the mouth of the tube while it is inside */
  place(lead, time, board = lead) {
    this.cx = lead; this.bx = board;
    this.events.length = this.rings.length = this.heard.length = 0;
    this.team.forEach((d, i) => Object.assign(d, { x: (d.close ? board : lead) + d.dx, z: d.dz, ux: 0, uz: 0, y: CRUISE, near: 0, far: 99, vy: 0, pitch: 0, arch: 0, roll: 0, yaw: Math.atan2(RUN[1], RUN[0]), state: 'swim', c: 0, plan: null, breath: [0.25, 1.5, 0.9, 3.4, 2.4][i] }));
    this.nextLeap = time + 2.6 + this.rand() * 0.8;
  }

  /** @param drone the drone's place in this frame, or null: nobody leaps into its face */
  step(dt, time, w, lead, board, drone = null) {
    // the wave as it will be in a moment, to be out of its way in time
    if (this.tick++ % 6 === 0 || !this.ahead) this.ahead = freeWarp(time + 0.8, (this.later ??= calmWarp()));
    const r = this.rand;
    this.cx += (lead - this.cx) * (1 - Math.exp(-dt * 0.8));
    this.bx += (board.x - this.bx) * (1 - Math.exp(-dt * 1.6));
    if (time > this.nextLeap) this.choose(time, w, drone);
    for (const d of this.team) {
      const was = d.state;
      d.c += dt;
      let hz = 1.7, much = 0.8, arch = 0, lean = 0;
      if (d.state === 'swim') {
        const k = d.id, tx = (d.close ? this.bx : this.cx) + d.dx + (d.close ? 0.8 : 1.5) * Math.sin(time * 0.31 + k * 1.9) + 0.5 * Math.sin(time * 0.83 + k), tz = clamp(d.dz + (d.close ? 0.4 : 1.1) * Math.sin(time * 0.27 + k * 2.7), d.near, d.far);
        // too close to the board: down and out of its way
        for (const o of this.team) {
          const gx = d.x - o.x, gz = d.z - o.z, gap = Math.hypot(gx, gz);
          if (o !== d && gap < 3.8 && gap > 0.01) { const push = (3.8 - gap) * 5 * dt / gap; d.ux += gx * push; d.uz += gz * push; }
        }
        d.ux = clamp(d.ux, -3.2, 3.2); d.uz = clamp(d.uz, -2.6, 2.6);
        const crowd = 1 - smooth(2.6, 4.0, Math.hypot(d.x - board.x, d.z - board.z));
        const ax = clamp((tx - d.x) * 0.55 - d.ux * 1.3, -4, 3), az = clamp((tz - d.z) * 0.55 - d.uz * 1.3, -3, 3);
        d.ux += ax * dt; d.uz += az * dt;
        lean = clamp(az * 0.16, -0.35, 0.35);
        d.breath -= dt;
        // nobody comes up in front of the board or where the lip is about to land
        if (d.breath < 0.6 && d.breath > 0 && (crowd > 0.3 || d.z < d.near - 0.4 || d.z > d.far + 0.4)) d.breath = 0.6;
        const b = -d.breath / BREATH;
        // up to the air, over, and down again: beak, back and fin, tail stock
        let y = CRUISE + 0.16 * Math.sin(time * 0.9 + k * 2.2) - 0.8 * crowd;
        if (b > 0) {
          const s = Math.sin(Math.PI * clamp(b));
          y += (0.10 - y) * Math.pow(s, 1.3);
          arch = 0.26 * smooth(0.30, 0.75, b) * (1 - smooth(0.85, 1, b));
          much = 0.8 - 0.45 * s; hz = 1.5;
          if (!d.told && b > 0.24) { d.told = true; this.breathe(d, time, w); }
          if (b >= 1) { d.breath = 2.6 + r() * 3.2; d.told = false; }
        }
        const sink = Math.min(1, dt * 7);
        const want = (y - d.y) * sink / dt;
        d.vy += (clamp(want, -3, 3) - d.vy) * Math.min(1, dt * 12);
        d.y += d.vy * dt;
      } else if (d.state === 'aim') {
        const p = d.plan, k = Math.min(1, dt * 3.2);
        if (d.c > 0) { d.ux += (p.ux - d.ux) * k; d.uz += (p.uz - d.uz) * k; }
        if (d.c < SINK) [d.y, d.vy] = hermite(p.y0, DEEP, p.vy0, 0, SINK, Math.max(0, d.c));
        else { [d.y, d.vy] = hermite(DEEP, 0, 0, p.up, RISE, d.c - SINK); arch = -0.10 * smooth(SINK + 0.2, SINK + RISE, d.c); }
        hz = 2.9; much = 1.15;
        if (d.c >= SINK + RISE) { d.state = 'air'; d.c -= SINK + RISE; this.out(d, time - d.c, w); }
      }
      if (d.state === 'air') {
        const p = d.plan, u = d.c / p.long;
        d.y = p.up * d.c - 0.5 * G * d.c * d.c; d.vy = p.up - G * d.c;
        arch = p.arch * smooth(0.05, 0.55, u) * (1 - 0.15 * smooth(0.8, 1, u));
        hz = 1.35; much = 0.34 + 0.25 * (1 - smooth(0, 0.3, u));
        lean = p.lean * Math.sin(Math.PI * clamp(u));
        if (d.c >= p.long) { d.state = 'dive'; d.c -= p.long; d.y = 0; d.vy = -p.up; }
      }
      if (d.state === 'dive') {
        [d.y, d.vy] = hermite(0, DEEP, -d.plan.up, 0, DIVE, d.c);
        arch = 0.22 * (1 - smooth(0.1, 0.8, d.c / DIVE)); much = 0.6;
        d.ux *= Math.exp(-dt * 0.6); d.uz *= Math.exp(-dt * 0.6);
        if (d.c >= DIVE) { d.state = 'swim'; d.c = 0; d.breath = 1.6 + r() * 2; d.told = false; d.plan = null; }
      }
      d.x += d.ux * dt; d.z += d.uz * dt;
      // kept to its side of the lip, gently, before that is anywhere near
      if ((this.tick + d.id) % 6 === 0) {
        const ahead = this.ahead, z = Math.max(lip(w, d.x), lip(ahead, d.x)), low = Math.max(lip(w, d.x, 3), lip(ahead, d.x, 3));
        if (d.close && (!low || d.z < low)) { d.near = NEAR; d.far = z ? Math.max(NEAR, Math.min(6.9, low ? low - WITHIN : 9)) : 99; } else { d.near = Math.max(shore(w, d.x), shore(ahead, d.x)); d.far = 99; }
      }
      if (d.state === 'swim' || d.state === 'dive') {
        if (d.z < d.near) d.uz += (clamp((d.near - d.z) * 2.2, 0.5, 3) - d.uz) * Math.min(1, dt * 6);
        else if (d.z > d.far) d.uz += (clamp((d.far - d.z) * 2.2, -3, -0.5) - d.uz) * Math.min(1, dt * 6);
      }
      // it points the way it moves through the water
      const gx = RUN[0] + d.ux, gz = RUN[1] + d.uz, over = Math.hypot(gx, gz), k = Math.min(1, dt * (d.state === 'air' ? 30 : 14));
      d.yaw += (Math.atan2(gz, gx) - d.yaw) * Math.min(1, dt * 5);
      const steep = d.state === 'swim' ? 2.2 : 1.12;
      d.pitch += (Math.atan2(d.vy * steep, over) - d.pitch) * (was === d.state ? k : k * 0.5);
      d.arch += (arch - d.arch) * Math.min(1, dt * 11);
      d.roll += (lean - d.roll) * Math.min(1, dt * 4);
      d.beat += Math.PI * 2 * hz * dt;
      d.strength += (much - d.strength) * Math.min(1, dt * 6);
    }
    while (this.events.length && time - this.events[0].at > 4) this.events.shift();
    while (this.rings.length && time - this.rings[0].born > 7) this.rings.shift();
  }

  /** One, sometimes two, make up their minds: of many ways to leap, the one best seen from the board that stays clear of the wave. */
  choose(time, w, drone) {
    const r = this.rand, free = this.team.filter((d) => d.state === 'swim' && d.breath > 0.1 && d.x > this.bx + 4.5 && d.x < this.cx + 16);
    const tries = [];
    for (let i = 0; i < 26 && free.length; i++) {
      const d = free[Math.floor(r() * free.length)], up = 5.1 + 1.9 * r(), long = (2 * up) / G, whole = SINK + RISE + long - 0.25;
      const ux = -5.6 + 7.2 * r(), uz = -6.4 + 9.2 * r(), x1 = d.x + ux * whole, z1 = d.z + uz * whole, xm = x1 - (ux * long) / 2, zm = z1 - (uz * long) / 2;
      if (x1 < this.bx + 4.6 || x1 > this.cx + 12 || z1 < NEAR + 0.5 || z1 > 16 || xm < this.bx + 5) continue;
      if (drone && Math.hypot(x1 - drone.x, z1 - drone.z) < 7.5) continue;
      // seen from the side, not from behind; in the picture without turning the head; not far off
      const sight = Math.atan2(zm - 3, xm - this.bx), way = Math.atan2(RUN[1] + uz, RUN[0] + ux);
      tries.push({ d, up, ux, uz, score: 1.5 * Math.min(0.75, Math.abs(Math.sin(way - sight))) - 1.6 * Math.max(0, Math.abs(sight - 0.42 + this.turn) - 0.26) - Math.hypot(xm - this.bx, zm - 3) / 22 + 0.35 * r() });
    }
    tries.sort((a, b) => b.score - a.score);
    const plan = (d, q, late, k) => { const v = q.up * k; return { late, up: v, long: (2 * v) / G, ux: q.ux + (late ? (r() - 0.5) * 0.5 : 0), uz: q.uz + (late ? (r() - 0.5) * 0.4 : 0), arch: 0.40 + 0.16 * r(), lean: (r() - 0.5) * 0.7, y0: d.y, vy0: 0 }; };
    // the whole flight, gone through beforehand against the wave as it will be then
    const clear = (d, p) => {
      for (let i = 0; i <= 5; i++) {
        const c = (p.long * i) / 5, before = SINK + RISE + p.late, W = freeWarp(time + before + c, (this.trial ??= calmWarp()));
        for (const s of [-1, 1]) {
          const x = d.x + p.ux * (before + c - 0.25) + s, z = d.z + p.uz * (before + c - 0.25) + s * 0.8, y = level(W, x, z) + p.up * c - 0.5 * G * c * c;
          for (let v = 13.5; v <= 18; v += 0.75) { const q = surfaceAt(W, x, v).p; if (Math.hypot(q[1] - y, q[2] - z) < 1.6) return false; }
        }
      }
      return true;
    };
    const go = (d, p) => { d.state = 'aim'; d.c = -p.late; d.told = false; d.plan = p; };
    for (const q of tries.slice(0, 4)) {
      const p = plan(q.d, q, 0, 1);
      if (!clear(q.d, p)) continue;
      go(q.d, p);
      const near = (d) => Math.hypot(d.x - q.d.x, d.z - q.d.z), mate = r() < 0.6 ? free.filter((d) => d !== q.d && near(d) < 8).sort((a, b) => near(a) - near(b))[0] : null;
      if (mate) { const p2 = plan(mate, q, 0.10 + 0.28 * r(), 0.9 + 0.14 * r()), x1 = mate.x + p2.ux * 2.1; if (x1 > this.bx + 4.6 && mate.z + p2.uz * 2.1 > NEAR + 0.4 && clear(mate, p2)) go(mate, p2); }
      this.heard.push(['call', q.d.x, q.d.z]);
      this.nextLeap = time + SINK + RISE + p.long + 2.5 + 2.6 * r();
      return;
    }
    this.nextLeap = time + 0.2;
  }

  ground(d, time) { return [d.x + RUN[0] * time, d.z + RUN[1] * time]; }

  /** It leaves the water now; when and where it comes back is already certain. */
  out(d, t0, w) {
    const p = d.plan, [gx, gz] = this.ground(d, t0), v = [RUN[0] + d.ux, p.up, RUN[1] + d.uz], y = level(w, d.x, d.z);
    p.from = [gx, gz]; p.to = [gx + v[0] * p.long, gz + v[2] * p.long]; p.at = t0;
    const seed = Math.floor(this.rand() * 997), y1 = level(w, d.x + d.ux * p.long, d.z + d.uz * p.long);
    this.throw({ kind: 0, at: t0 - 0.10, x: gx, y, z: gz, v, long: p.long, size: d.size, seed });
    this.throw({ kind: 2, at: t0, x: gx, y, z: gz, v, long: p.long, size: d.size, seed: seed + 1 });
    this.throw({ kind: 1, at: t0 + p.long - 0.10, x: p.to[0], y: y1, z: p.to[1], v: [v[0], -p.up, v[2]], long: p.long, size: d.size, seed: seed + 2 });
    this.ring(gx - v[0] * 0.05, gz - v[2] * 0.05, t0 - 0.05, 0.6);
    this.ring(p.to[0], p.to[1], t0 + p.long - 0.08, 1);
    this.heard.push(['leap', d.x, d.z], ['plunge', d.x + d.ux * p.long, d.z + d.uz * p.long, p.long]);
  }
  breathe(d, time, w) {
    const [gx, gz] = this.ground(d, time), v = [RUN[0] + d.ux, 0, RUN[1] + d.uz];
    this.throw({ kind: 3, at: time, x: gx, y: level(w, d.x, d.z), z: gz, v, long: 0.85, size: d.size, seed: Math.floor(this.rand() * 997) });
    this.ring(gx + v[0] * 0.35, gz + v[2] * 0.35, time + 0.30, 0.42);
    this.heard.push(['blow', d.x, d.z]);
  }
  throw(e) { this.events.push(e); if (this.events.length > EVENTS) this.events.shift(); }
  ring(x, z, born, strength) { this.rings.push({ x, z, born, strength }); if (this.rings.length > RINGS) this.rings.shift(); }

  /** The moment as the renderer wants it. */
  now(w, time) {
    const list = this.team.map((d) => {
      const F = new THREE.Vector3(Math.cos(d.yaw) * Math.cos(d.pitch), Math.sin(d.pitch), Math.sin(d.yaw) * Math.cos(d.pitch));
      const S = new THREE.Vector3().crossVectors(F, Y).normalize(), Q = new THREE.Vector3().crossVectors(S, F).applyAxisAngle(F, d.roll);
      S.crossVectors(F, Q).normalize();
      const sea = level(w, d.x, d.z), [gx, gz] = this.ground(d, time), p = d.plan, air = d.state === 'air';
      const matrix = new THREE.Matrix4().makeBasis(F, Q, S).scale(new THREE.Vector3(d.size, d.size, d.size)).setPosition(d.x, sea + d.y, d.z);
      // in the air it keeps to the swell it left and the swell it will meet, not to what passes under it
      const a = air ? p.from : [gx, gz], b = air ? p.to : [gx, gz];
      return { matrix, at: [d.x, sea + d.y, d.z], dir: F, beat: d.beat, strength: d.strength, bend: 0, size: d.size, flip: 0.25 + 0.15 * Math.sin(time * 0.8 + d.id * 4), arch: d.arch, sea, blend: air ? clamp(d.c / p.long) : 0, from: a, to: b, up: d.y, air: air ? 1 : 0 };
    });
    return { list, events: this.events, rings: this.rings };
  }
}
