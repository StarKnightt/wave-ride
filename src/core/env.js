// The light of this one morning, and the speed of the wave. The sun never moves, so its numbers are compiled
// straight into the shaders. Everything is drawn in the frame that travels with the curl.
import * as THREE from 'three/webgpu';

const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };

/** Toward the sun: out to sea behind the wave, a little ahead of the board, 41 degrees up. */
export const SUN = norm([0.4, 0.66, -0.63]);
export const SUN_V = new THREE.Vector3(...SUN);

/** How fast the curl runs along the reef (x) and toward the beach (z), metres a second. */
export const RUN = [9.0, 7.5];

export const ENV = {
  sunCol: [5.5, 5.15, 4.55],
  zenith: [0.058, 0.245, 0.55],
  horizon: [0.62, 0.90, 1.10],
  glow: [0.95, 0.92, 0.86],
  skyAmb: [0.34, 0.52, 0.78],
};

const v3 = (a) => `vec3f(${a.map((x) => Number(x).toFixed(6)).join(', ')})`;

export const CONSTANTS = /* wgsl */`
const SUN = ${v3(SUN)};
const SUNCOL = ${v3(ENV.sunCol)};
const ZEN = ${v3(ENV.zenith)};
const HOR = ${v3(ENV.horizon)};
const GLOW = ${v3(ENV.glow)};
const SKYAMB = ${v3(ENV.skyAmb)};
const RUN = vec2f(${RUN[0].toFixed(3)}, ${RUN[1].toFixed(3)});
`;
