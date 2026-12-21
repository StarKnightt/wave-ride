// The few things that change from frame to frame and that every material needs.
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';

export const U = {
  time: uniform(0),
  camPos: uniform(new THREE.Vector3(0, 2, 0)),
  /** how far the frame has travelled over the reef: x along it, y toward the beach */
  drift: uniform(new THREE.Vector2()),
  waveAmp: uniform(new THREE.Vector3(0.50, 0.95, 1.05)),
  /** the breath of the barrel: 0 calm, 1 a full blast of spray out of the tube */
  spit: uniform(0.05),
  /** leaves out one part of the water, to find where a flaw comes from */
  without: uniform(0),
};
