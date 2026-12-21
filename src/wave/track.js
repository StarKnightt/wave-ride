// Where the board has been, shared by the wake in the water, the spray and the board itself. See life/board.js.
import * as THREE from 'three/webgpu';
export const TRACK = { n: 160, step: 0.25 };
export const trackData = new Float32Array(TRACK.n * 3 * 4);
export const trackTexture = new THREE.DataTexture(trackData, TRACK.n, 3, THREE.RGBAFormat, THREE.FloatType);

