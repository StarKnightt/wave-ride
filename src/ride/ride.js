// The ride in your own hands. The wave runs along the reef at its own pace; the board has to keep up with it.
// Too slow and the curl swallows it, too high and the lip takes it over, too low and the curtain lands on it.
import * as THREE from 'three/webgpu';
import { layBoard, footprint, eyeOn, shake } from '../life/rider.js';
import { surfaceAt } from '../wave/surface.js';
import { calmWarp, freeWarp, phaseAt } from '../wave/warp.js';
import { escort } from '../life/pod.js';
import { SeaPod } from '../life/sea-pod.js';
import { RUN } from '../core/env.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const STEP = 1 / 120, UNDER = 2.7;
export const VIEWS = ['pov', 'drone'];

export class Ride {
  constructor() { this.view = 0; this.gaze = { yaw: 0, pitch: 0, still: 9 }; this.best = 0; this.runs = 0; this.time = 25.5; this.warp = calmWarp(); this.school = new SeaPod(); this.reset(); }

  /** Back into the barrel, already moving. */
  reset() {
    Object.assign(this, { x: -11.5, v: 8.4, speed: 9.9, climb: 0, yaw: -0.1, yawRate: 0, lean: 0, crouch: 0, dip: 0, sinceDip: 1, acc: 0, tick: 0, past: [], down: 0, why: '',
      tube: 0, inside: 1, lit: 0, wet: 0.35, sheet: 0, spit: 0.06, nextSpit: this.time + 11, spitAt: -9, pod: 0, podSince: 0, exposure: 0.66, eye: null, events: [], fresh: 0 });
    this.school.place(this.lead(freeWarp(this.time, this.warp)), this.time, this.x);
  }

  /** What the dolphins outside keep pace with: the board, or the mouth of the tube while it is deep inside. */
  lead(w) { let x = this.x; for (let i = 0; i < 12; i++) { const s = phaseAt(w, x); if (s >= -4) break; x += Math.max(0.25, (-4 - s) * 0.6); } return x; }

  /** Turns the head. x, y in mouse pixels: right and down are positive. */
  glance(x, y) {
    const g = this.gaze;
    g.yaw = clamp(g.yaw - x * 0.0022, -0.95, 0.95);
    g.pitch = clamp(g.pitch - y * 0.0022, -0.42, 0.55);
    g.still = 0;
  }

  /** The head comes back to the line of the ride once the mouse has rested for a moment. */
  settle(dt) {
    const g = this.gaze;
    g.still += dt;
    if (g.still < 1.4) return;
    const k = Math.exp(-dt * 1.8);
    g.yaw *= k;
    g.pitch *= k;
  }

  /** input = { up, down, pump, crouch } as 0 or 1 */
  step(dt, input) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= STEP) { this.acc -= STEP; this.tick++; this.advance(input); }
  }

  advance(input) {
    const d = STEP;
    this.time += d;
    this.fresh += d;
    const w = freeWarp(this.time, this.warp), s = this.s = phaseAt(w, this.x);
    this.school.turn = 0.30 * this.pod * this.inside;
    this.school.step(d, this.time, w, this.lead(w), { x: this.x, z: surfaceAt(w, this.x, this.v).p[2] }, this.view === 1 ? { x: this.x + 27, z: 21 } : null);
    if (this.down > 0) {
      this.down += d;
      if (this.down > UNDER) { this.runs++; this.reset(); this.sheet = 1; this.wet = 0.9; }
      return;
    }
    const turn = input.up - input.down;
    this.crouch += (input.crouch - this.crouch) * Math.min(1, d * 7);
    // up and down the face: it takes a moment to lay the board over
    const steep = smooth(26, 4, s);
    this.climb += (turn * (2.6 + 3.4 * steep) * (0.6 + 0.045 * this.speed) - this.climb) * Math.min(1, d * 3.4);
    const here = surfaceAt(w, this.x, this.v);
    this.v += (this.climb * d) / Math.max(here.perV, 0.6);
    // let go and it settles into the line where the wave carries it
    if (!turn) this.v += (8.35 - this.v) * d * 0.55;
    // pumping: a dip and a push, over and over while the key is held
    this.sinceDip += d;
    if (input.pump && this.sinceDip > 0.52) { this.sinceDip = 0; this.speed += 0.62 * (1 - smooth(12.2, 14, this.speed)); this.events.push(['pump']); }
    this.dip = Math.exp(-this.sinceDip * 5) * Math.sin(Math.min(1, this.sinceDip * 3) * Math.PI);
    // height turns into speed on the way down, speed into height on the way up; the steep wall gives a little all the time
    this.speed += d * (-this.climb * 0.34 + 1.05 * smooth(8.0, 9.8, this.v) * steep - 1.9 * this.crouch - 0.55 * (this.speed - 8.55) - 0.10 * Math.max(0, this.x - 4) - 0.9 * smooth(-17, -24, s));
    this.speed = clamp(this.speed, 4, 15);
    const heading = Math.atan2(this.climb, this.speed), was = this.yaw;
    this.x += (this.speed * Math.cos(heading) - RUN[0]) * d;
    this.yaw += (-0.10 + heading * 1.25 - this.yaw) * Math.min(1, d * 9);
    this.yawRate += ((this.yaw - was) / d - this.yawRate) * Math.min(1, d * 12);
    this.lean += (clamp(this.yawRate * 0.36, -0.6, 0.6) - this.lean) * Math.min(1, d * 9);
    // on the open face the crest turns you back down
    if (s > 3) this.v = Math.min(this.v, 12.6);
    this.v = Math.max(this.v, s < 2 ? 4.5 : 4.8);
    this.x = Math.min(this.x, 34);

    // under the lip?
    const under = smooth(-1.5, -7.5, s);
    this.inside += (under - this.inside) * Math.min(1, d * 5);
    if (under > 0.6) { this.tube += d; this.best = Math.max(this.best, this.tube); } else if (under < 0.05 && this.tube > 0) { if (this.tube > 2) this.events.push(['out', this.tube]); this.tube = 0; }
    // what ends it
    let why = '';
    if (s < -26.2) why = 'the wave caught you from behind';
    else if (s < 3 && this.v > 12.35) why = 'too high: the lip took you over';
    else if (s < -1 && s > -26) {
      const tip = surfaceAt(w, this.x, 18).p, b = here.p;
      if (tip[1] < b[1] + 1.5 && Math.abs(b[2] - tip[2]) < 0.75 + 0.2 * (1 - this.crouch)) why = 'too low: the lip landed on you';
    }
    if (why && this.fresh > 0.7) { this.why = why; this.down = d; this.tube = 0; this.events.push(['wipe']); return; }

    // the breath of the tube, now and then, strongest when the ride is deep
    if (this.time > this.nextSpit && under > 0.8) { this.spitAt = this.time; this.nextSpit = this.time + 13 + 6 * Math.abs(Math.sin(this.time)); this.events.push(['spit']); }
    const a = this.time - this.spitAt;
    this.spit = 0.06 + 0.9 * smooth(0, 0.7, a) * (1 - smooth(1.7, 2.9, a));
    if (a > 0.8 && a - d <= 0.8 && under > 0.5) { this.sheet = Math.max(this.sheet, 0.75); this.wet = 1; }
    if (Math.abs(this.yawRate) > 1.7 && this.wet < 0.35) this.wet = 0.5;
    this.sheet = Math.max(0, this.sheet - d * 1.6);
    this.wet = Math.max(0.05 + 0.18 * this.inside, this.wet - d * 0.28);
    // dolphins come to whoever stays: a while beside the board, off for a breath, and back again
    const stay = this.tube - 3.5, wanted = stay > 0 && stay % 23 < 15 ? 1 : 0;
    if (wanted && this.pod === 0) this.events.push(['pod']);
    this.pod = clamp(this.pod + (wanted ? d / 3.2 : -d / 2.2));
    // the lens is set for the shade: outside it is dazzled, then closes down
    this.lit += ((1 - under) - this.lit) * Math.min(1, d * 1.5);
    this.exposure = 0.66 + 0.06 * this.lit + 0.75 * Math.max(0, (1 - under) - this.lit);

    if (this.tick % 2 === 0) {
      const st = this.numbers(), b = layBoard(w, st);
      this.past.unshift(footprint(w, st, b, this.yawRate * 0.9, 0.10 + 0.25 * this.dip));
      if (this.past.length > 160) this.past.pop();
    }
  }

  numbers() { return { x: this.x, v: this.v, yaw: this.yaw, lean: this.lean, pitch: -0.10 * this.dip + 0.012 * Math.sin(this.time * 2.3), lift: 0 }; }

  /** The moment as the renderer wants it. */
  now() {
    const w = freeWarp(this.time, this.warp), b = layBoard(w, this.numbers()), t = this.time;
    if (!this.past.length) this.past.push(footprint(w, this.numbers(), b, 0, 0.1));
    let pose, bend = 0.13;
    const drone = this.view === 1;
    if (drone) {
      const at = b.p, k = this.eye ??= { p: at.clone() };
      k.p.lerp(at, 0.06);
      const pos = new THREE.Vector3(k.p.x + 27, 6.4 + 0.35 * Math.sin(t * 0.4), 21 + 0.6 * Math.sin(t * 0.27));
      pose = { pos, look: new THREE.Vector3(k.p.x - 2.5, 2.2, 1.6).sub(pos).normalize(), up: new THREE.Vector3(0, 1, 0), fov: 42 };
      bend = 0.04;
    } else {
      pose = eyeOn(b, { h: 1.02 - 0.40 * this.crouch - 0.07 * this.dip, back: 0.87, tilt: 0.33, yaw: 0.05 + 0.10 * clamp(this.yaw, -0.6, 0.6) + 0.30 * this.pod * this.inside + this.gaze.yaw, pitch: this.gaze.pitch + 0.01 + 0.05 * this.inside + 0.05 * this.crouch - 0.05 * clamp(this.yaw), fov: 81 + clamp((this.speed - 9) * 1.2, -2, 6), roll: 0.015 * Math.sin(t * 1.1) });
      shake(pose, t, 0.45 + 0.35 * this.inside + 0.05 * Math.max(0, this.speed - 9) + 1.2 * smooth(-18, -26, this.s));
    }
    // what the dolphins outside do is heard from where it happens
    for (const [kind, x, z, later = 0] of this.school.heard.splice(0)) {
      const to = new THREE.Vector3(x, 0, z).sub(pose.pos), far = to.length();
      this.events.push(['sea', kind, clamp(7 / (3 + far)) * (1 - 0.45 * this.inside), clamp(to.dot(new THREE.Vector3().crossVectors(pose.look, pose.up).normalize()) / far, -1, 1) * 0.85, later]);
    }
    let white = 0;
    if (this.down > 0) {
      const k = this.down;
      white = smooth(0.02, 0.30, k) * (1 - 0.35 * smooth(UNDER - 0.35, UNDER, k));
      if (!drone) {
        pose.up.applyAxisAngle(pose.look, 5.5 * k * k);
        pose.look.applyAxisAngle(new THREE.Vector3(1, 0, 0), 1.4 * k);
        pose.pos.y = Math.max(pose.pos.y, 1.2);
      } else white = 0;
    }
    return {
      time: t, warp: w, board: b, past: this.past, pose, bend, white, pod: this.pod > 0 ? escort(w, t, b.p.x + 0.4, 0.95, smooth(0, 1, this.pod)) : [], school: this.school.now(w, t),
      exposure: drone ? 0.68 : this.exposure, spit: this.spit, wet: drone ? 0 : this.wet, sheet: drone ? 0 : this.sheet, turn: this.yawRate, inside: this.inside, drone: drone ? 1 : 0, flat: 0, rise: 0, speed: this.speed, hidden: this.down > 0.25,
    };
  }
}
