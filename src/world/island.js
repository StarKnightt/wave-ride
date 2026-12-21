// The high island the reef belongs to: green ridges cut by rain, a pale strip of beach, a line of palms.
// It stands three kilometres off, ahead of the board and toward the shore, and gives the wave its size.
import * as THREE from 'three/webgpu';
import { wgslFn, texture, sampler, attribute, positionWorld, varying } from 'three/tsl';
import { U } from '../core/uniforms.js';
import { noise2, fbm2, clamp, lerp, smoothstep } from '../core/math.js';
import { skyLib } from '../sky/lib.js';

const A0 = -0.05, A1 = 2.25, R0 = 2700, R1 = 6200;

function height(x, z, ang, r) {
  const wx = x + 260 * (fbm2(x / 900 + 3.1, z / 900, 3) - 0.5), wz = z + 260 * (fbm2(x / 900 + 7.7, z / 900 + 4.2, 3) - 0.5);
  // ridges: sharp crests, and gullies that run down from them
  let h = 0, amp = 1, f = 1 / 1250, w = 1;
  for (let i = 0; i < 6; i++) {
    let n = 1 - Math.abs(noise2(wx * f + i * 13.7, wz * f + i * 5.1) * 2 - 1);
    n = n * n * w;
    w = clamp(n * 1.7, 0, 1);
    h += n * amp;
    f *= 2.07; amp *= 0.47;
  }
  const shore = R0 + 160 + 240 * fbm2(ang * 5 + 2, 1.5, 3);
  const inland = smoothstep(shore + 40, shore + 1500, r) * (1 - 0.45 * smoothstep(4700, 6200, r));
  const along = smoothstep(0.02, 0.30, ang) * (1 - smoothstep(1.75, 2.2, ang)) * (0.62 + 0.55 * noise2(ang * 3.3 + 0.4, 8.5));
  const plain = smoothstep(shore, shore + 60, r) * 7 * smoothstep(0.0, 0.05, ang) * (1 - smoothstep(2.1, 2.22, ang)) - 6;
  // tree tops, so that no ridge is a clean line
  const trees = (15 * noise2(x / 46, z / 46) + 9 * noise2(x / 21 + 5, z / 21)) * smoothstep(0.02, 0.15, inland * along);
  return plain + h * 610 * Math.pow(inland, 1.35) * along + trees;
}

const paint = wgslFn(/* wgsl */`
fn paint(P: vec3f, N0: vec3f, cam: vec3f, nz: texture_2d<f32>, s: sampler) -> vec4f {
  let N1 = normalize(N0);
  let a = textureSample(nz, s, P.xz * 0.0021 + P.y * 0.0013);
  let b0 = textureSample(nz, s, vec2f(P.x * 0.8 - P.z * 0.6, P.x * 0.6 + P.z * 0.8) * 0.0047 + P.y * 0.0031);
  let b1 = textureSample(nz, s, vec2f(P.x * 0.3 + P.z * 0.95, P.z * 0.3 - P.x * 0.95) * 0.0173 + P.y * 0.011);
  let b = b0 * 0.62 + b1 * 0.38;
  let N = normalize(N1 + vec3f(b.r - 0.5, 0.0, b.g - 0.5) * 1.9);
  let steep = 1.0 - N1.y;
  let forest = mix(vec3f(0.018, 0.050, 0.012), vec3f(0.062, 0.115, 0.026), clamp(a.r * 0.8 + b.b * 0.5 - 0.15, 0.0, 1.0));
  let rock = vec3f(0.115, 0.095, 0.075) * (0.6 + 0.8 * b.r);
  var alb = mix(forest, rock, smoothstep(0.42, 0.64, steep + (a.g - 0.5) * 0.35));
  let sand = smoothstep(4.5, 2.5, P.y + (b.r - 0.5) * 3.0) * smoothstep(0.50, 0.58, a.b + (b0.g - 0.5) * 0.4) * 0.7;
  alb = mix(alb, vec3f(0.62, 0.55, 0.42), sand);
  let light = SUNCOL * 1.05 * smoothstep(0.05, 1.0, dot(N, SUN)) + SKYAMB * (0.16 + 0.24 * N.y);
  let lit = alb * light;
  // the trade wind has washed the air clean
  let far = mix(lit, aerial(lit, cam, P), 0.92);
  return vec4f(mix(far, vec3f(0.30, 0.47, 0.62), 0.34 * exp(-P.y / 170.0)), 1.0);
}
`, [skyLib]);

export class Island {
  constructor(noise2D) {
    const na = 620, nr = 120, pos = new Float32Array((na + 1) * (nr + 1) * 3), index = new Uint32Array(na * nr * 6);
    let o = 0;
    for (let i = 0; i <= na; i++) {
      const ang = lerp(A0, A1, i / na);
      for (let j = 0; j <= nr; j++) {
        const r = R0 + (R1 - R0) * Math.pow(j / nr, 1.25), x = Math.cos(ang) * r, z = Math.sin(ang) * r;
        pos[o++] = x; pos[o++] = height(x, z, ang, r); pos[o++] = z;
      }
    }
    o = 0;
    for (let i = 0; i < na; i++) for (let j = 0; j < nr; j++) {
      const a = i * (nr + 1) + j, b = a + nr + 1;
      index.set([a, a + 1, b, a + 1, b + 1, b], o);
      o += 6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeVertexNormals();
    const n = g.attributes.normal.array;
    if (n[1 + 3 * 60 * (nr + 1)] < 0) for (let i = 0; i < n.length; i++) n[i] = -n[i];
    const tex = texture(noise2D), mat = new THREE.NodeMaterial();
    mat.side = THREE.DoubleSide;
    mat.fragmentNode = paint({ P: positionWorld, N0: varying(attribute('normal', 'vec3'), 'vIslandN'), cam: U.camPos, nz: tex, s: sampler(tex) });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** The board runs past it, but a session never reaches it. */
  update() {
    const d = U.drift.value;
    this.mesh.position.set(-420 * Math.tanh(d.x / 2400), 0, -260 * Math.tanh(d.y / 2400));
  }
}
