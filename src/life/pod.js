// Where each dolphin is and what it is doing, for any moment: paths beside the board, just behind the face of the wave.
import * as THREE from 'three/webgpu';
import { faceZ } from '../wave/surface.js';

const F = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Vector3();

/**
 * One swimmer from plain numbers.
 * x along the crest, y height, deep = metres behind the face, yaw toward the face (+) or away, pitch up, roll (back away from us +)
 */
export function dolphin(w, { x, y, deep, yaw = 0.1, pitch = 0, roll = 0.25, beat = 0, strength = 1, bend = 0, flip = 0, size = 1, z = null }) {
  const at = z ?? faceZ(w, x, y) - deep;
  F.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
  Q.set(0, Math.cos(roll), -Math.sin(roll));
  S.crossVectors(F, Q).normalize();
  Q.crossVectors(S, F).normalize();
  const matrix = new THREE.Matrix4().makeBasis(F, Q, S).scale(new THREE.Vector3(size, size, size)).setPosition(x, y, at);
  return { matrix, beat, strength, bend, flip };
}

const wob = (t, k, a) => Math.sin(t * a + k * 1.7) * 0.6 + Math.sin(t * a * 1.73 + k * 4.1) * 0.4;

/** Three abreast in the wall next to a camera at x0, height y0; near 0..1 brings them in from the deep. */
export function escort(w, t, x0, y0, near = 1) {
  const out = [], away = (1 - near) * (1 - near);
  const team = [
    { dx: 1.3, y: 1.75, deep: 1.25, size: 1.0, hz: 1.75 },
    { dx: 3.3, y: 2.75, deep: 2.0, size: 0.93, hz: 1.9 },
    { dx: -0.5, y: 3.0, deep: 2.7, size: 1.05, hz: 1.6 },
  ];
  team.forEach((m, k) => {
    const sway = wob(t, k, 0.55), rise = wob(t, k + 7, 0.7), burst = 0.75 + 0.25 * wob(t, k + 3, 0.9);
    out.push(dolphin(w, {
      x: x0 + m.dx + sway * 0.55 - away * 7, y: y0 + m.y - 1.2 + rise * 0.28 - away * 1.4, deep: m.deep + 0.25 * wob(t, k + 11, 0.5) + away * 5,
      yaw: 0.10 + 0.12 * Math.cos(t * 0.55 + k * 1.7) - away * 0.2, pitch: 0.10 * Math.cos(t * 0.7 + (k + 7) * 1.7) + 0.04 + away * 0.25, roll: -0.24 + 0.16 * wob(t, k + 5, 0.45),
      beat: t * Math.PI * 2 * m.hz + k * 2.1, strength: burst, bend: 0.25 * wob(t, k + 2, 0.55), flip: 0.25 + 0.2 * wob(t, k + 4, 0.8), size: m.size,
    }));
  });
  return out;
}
