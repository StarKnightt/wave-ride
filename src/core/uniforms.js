// The few things that change from frame to frame and that every material needs.
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

export const U = {
  time: uniform(0),
  camPos: uniform(new THREE.Vector3(0, 2, 0)),
  /** how far the frame has travelled over the reef: x along it, y toward the beach */
  drift: uniform(new THREE.Vector2()),
  /** how the baked wave is bent at this moment, see wave/warp.js */
  warp: uniform(new THREE.Matrix4()),
  /** where the board lies (xyz) and how much it calms the chop round it (w) */
  board: uniform(new THREE.Vector4(0, -50, 0, 0)),
  /** and which way its nose and its right rail point */
  boardF: uniform(new THREE.Vector3(1, 0, 0)),
  boardS: uniform(new THREE.Vector3(0, 0, 1)),
  /** dolphins: how many, how far off; and the camera that draws them */
  pod: uniform(new THREE.Vector4()),
  podA: uniform(new THREE.Matrix4()),
  podB: uniform(new THREE.Matrix4()),
  /** dolphins out on the open water, on a ride only: how many, which place in podA/podB is their first, whether there are any */
  guests: uniform(new THREE.Vector4()),
  /** where each is (w: how far above the calm sea), and which way it points (w: how much its back is bent) */
  guestA: uniform(new THREE.Matrix4()),
  guestB: uniform(new THREE.Matrix4()),
  guestF: uniform(new THREE.Matrix4()),
  guestG: uniform(new THREE.Matrix4()),
  /** foam they left: place over the ground, age, strength */
  ringA: uniform(new THREE.Matrix4()),
  ringB: uniform(new THREE.Matrix4()),
  /** the wake: label of the board along the crest, and whether there is one */
  track: uniform(new THREE.Vector2()),
  viewProj: uniform(new THREE.Matrix4()),
  waveAmp: uniform(new THREE.Vector3(0.50, 0.95, 1.05)),
  /** the breath of the barrel: 0 calm, 1 a full blast of spray out of the tube */
  spit: uniform(0.05),
  /** leaves out one part of the water, to find where a flaw comes from */
  without: uniform(0),
};
