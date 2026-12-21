// From plain numbers (where along the crest, how high on the face, which way it points) to a board lying on the water,
// an eye held over it, and the trail it leaves.
import * as THREE from 'three/webgpu';
import { surfaceAt } from '../wave/surface.js';
import { flowLabel, labelX, writeTrack } from './board.js';
import { RUN } from '../core/env.js';
import { U } from '../core/uniforms.js';

const V3 = THREE.Vector3, Y = new V3(0, 1, 0);

/**
 * s = { x along the crest, v up the sheet (see wave/shape.js), yaw up the face (+), lean toward the wall (+), pitch, lift }
 * yaw 0 points down the line.
 */
export function layBoard(w, s) {
  // the board is longer than the ripples: it lies on what is under its nose and its tail
  const at = surfaceAt(w, s.x, s.v), up = new V3(...at.n), flow = new V3(...at.flow);
  const line = new V3().crossVectors(flow, up).normalize();
  if (line.x < 0) line.negate();
  const c = Math.cos(s.yaw), k = Math.sin(s.yaw);
  const fwd = line.clone().multiplyScalar(c).addScaledVector(flow, k).normalize();
  const side = new V3().crossVectors(fwd, up).normalize();
  if (s.lean) { up.applyAxisAngle(fwd, -s.lean); side.crossVectors(fwd, up).normalize(); }
  if (s.pitch) { up.applyAxisAngle(side, s.pitch); fwd.applyAxisAngle(side, s.pitch); }
  if (s.z !== undefined) at.p[2] = s.z;
  const p = new V3(...at.p).addScaledVector(new V3(...at.n), 0.035 + (s.lift || 0));
  const matrix = new THREE.Matrix4().makeBasis(fwd, up, side).setPosition(p);
  return { p, up, fwd, side, matrix, perV: at.perV, n: new V3(...at.n), s };
}

/** What the trail keeps of one moment. */
export function footprint(w, s, b, turn, wet) {
  const throwBy = b.n.clone().multiplyScalar(0.75).addScaledVector(b.side, turn >= 0 ? 0.85 : -0.85).addScaledVector(b.fwd, -0.25);
  const tail = b.p.clone().addScaledVector(b.fwd, -0.62).addScaledVector(b.side, (turn >= 0 ? 1 : -1) * 0.12);
  return { X: labelX(w, s.x) - 0.6, A: flowLabel(w, s.x, s.v) + RUN[1] * w.time, turn: Math.max(-1.5, Math.min(1.5, turn)), p: [tail.x, tail.y, tail.z], throw: [throwBy.x, throwBy.y, throwBy.z], spray: Math.min(1, 0.10 + wet + Math.abs(turn) * 0.75), ago: 0 };
}

/** Shows the board and its trail. past = footprints, newest first, a sixtieth of a second apart. */
export function putBoard(board, b, past, calm = 1) {
  board.pose.value.copy(b.matrix);
  U.board.value.set(b.p.x, b.p.y, b.p.z, calm);
  U.boardF.value.copy(b.fwd);
  U.boardS.value.copy(b.side);
  for (let i = 0; i < past.length; i++) past[i].ago = i / 60;
  writeTrack(past);
}

/**
 * The eye of a small camera carried above the board.
 * e = { h above the deck, back from the middle, side, yaw to the left (+), pitch up (+), roll, fov, tilt how much it leans with the board }
 */
export function eyeOn(b, e) {
  const up = new V3().lerpVectors(Y, b.up, e.tilt ?? 0.35).normalize();
  const ahead = b.fwd.clone().addScaledVector(up, -b.fwd.dot(up)).normalize(), side = new V3().crossVectors(ahead, up);
  const pos = b.p.clone().addScaledVector(up, e.h ?? 1).addScaledVector(ahead, -(e.back ?? 0.8)).addScaledVector(side, e.side ?? 0);
  const look = ahead.clone().multiplyScalar(Math.cos(e.yaw || 0)).addScaledVector(side, -Math.sin(e.yaw || 0));
  const across = new V3().crossVectors(look, up);
  look.applyAxisAngle(across, e.pitch || 0);
  up.applyAxisAngle(across, e.pitch || 0).applyAxisAngle(look, e.roll || 0);
  return { pos, look, up, fov: e.fov ?? 80 };
}

const hum = (t, a, k) => Math.sin(t * a + k) * 0.6 + Math.sin(t * a * 1.61 + k * 2.3) * 0.3 + Math.sin(t * a * 2.9 + k * 4.1) * 0.18;
/** The knocks of water under the board. much: 0 smooth .. 1 rough */
export function shake(pose, t, much) {
  const a = 0.0052 * much, d = 0.011 * much, side = new V3().crossVectors(pose.look, pose.up);
  pose.pos.addScaledVector(pose.up, d * hum(t, 31, 0.4)).addScaledVector(side, d * 0.7 * hum(t, 23, 2.1));
  pose.look.applyAxisAngle(side, a * (hum(t, 27, 1.3) + 1.6 * hum(t, 9.1, 0.2))).applyAxisAngle(pose.up, a * 0.8 * (hum(t, 19, 3.3) + 1.4 * hum(t, 7.3, 1.1)));
  pose.up.applyAxisAngle(pose.look, a * 1.1 * (hum(t, 15, 0.9) + 1.5 * hum(t, 5.7, 2.6)));
  return pose;
}
