// Tiling textures the water is drawn with, made on the GPU at load.
import * as THREE from 'three/webgpu';
import { wgslFn, screenCoordinate, texture } from 'three/tsl';
import { makePass, runPass, makeTarget } from './gpu.js';

const lib = wgslFn(/* wgsl */`
fn thash(c: vec2f, per: vec2f) -> vec2f {
  let w = c - floor(c / per) * per;
  var q = fract(vec3f(w.xyx) * vec3f(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
fn tvalue(uv: vec2f, per: vec2f) -> f32 {
  let p = uv * per;
  let i = floor(p);
  let f = fract(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = thash(i, per).x;
  let b = thash(i + vec2f(1.0, 0.0), per).x;
  let c = thash(i + vec2f(0.0, 1.0), per).x;
  let d = thash(i + vec2f(1.0, 1.0), per).x;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
fn tcell(uv: vec2f, per: vec2f, t: f32) -> vec2f {
  let p = uv * per;
  let i = floor(p);
  var f1 = 9.0;
  var f2 = 9.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      let c = i + vec2f(f32(x), f32(y));
      let h = thash(c, per);
      let d = length(c + 0.5 + 0.42 * sin(t + 6.2831853 * h) - p);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
    }
  }
  return vec2f(f1, f2);
}
`);

// Water drawn up a face is combed into long ribs along the flow. u runs along the crest, v along the flow.
const silkHeight = wgslFn(/* wgsl */`
fn silkHeight(p: vec2f, size: f32) -> vec4f {
  let uv = p / size;
  let sway = vec2f(tvalue(uv, vec2f(4.0, 3.0)) - 0.5, 0.0) * 0.05 + vec2f(tvalue(uv + 0.37, vec2f(9.0, 7.0)) - 0.5, 0.0) * 0.017;
  let q = uv + sway;
  var h = 0.0;
  // broad ribs with rounded backs and narrow creases between them
  let a = tvalue(q, vec2f(13.0, 2.0));
  h += (1.0 - sqrt(pow(a * 2.0 - 1.0, 2.0) + 0.02)) * 0.17;
  let b = tvalue(q + 0.13, vec2f(29.0, 4.0));
  h += (1.0 - sqrt(pow(b * 2.0 - 1.0, 2.0) + 0.03)) * 0.10;
  h += tvalue(q + 0.71, vec2f(61.0, 9.0)) * 0.05;
  h += tvalue(q + 0.29, vec2f(127.0, 17.0)) * 0.03;
  // short wavelets, a few times as long as they are wide, sharp along the top: what a stretched wall is really covered with
  let loud = 0.35 + 1.1 * smoothstep(0.3, 0.7, tvalue(uv + 0.77, vec2f(5.0, 6.0)));
  let q2 = uv + sway * 2.2;
  let r1 = tvalue(q2 + 0.09, vec2f(31.0, 19.0));
  let r2 = tvalue(q2 + 0.41, vec2f(66.0, 45.0));
  let r3 = tvalue(q2 + 0.67, vec2f(141.0, 97.0));
  h += (1.0 - sqrt(pow(r1 * 2.0 - 1.0, 2.0) + 0.01)) * 0.17 * loud;
  h += (1.0 - sqrt(pow(r2 * 2.0 - 1.0, 2.0) + 0.01)) * 0.10 * loud;
  h += (1.0 - sqrt(pow(r3 * 2.0 - 1.0, 2.0) + 0.01)) * 0.045 * loud;
  // short cross ripples riding on them
  h += tvalue(uv + sway * 2.0, vec2f(38.0, 46.0)) * 0.05;
  h += tvalue(uv + sway * 3.0 + 0.5, vec2f(90.0, 104.0)) * 0.05;
  // foam drawn out into threads
  let s1 = tvalue(q + 0.81, vec2f(47.0, 5.0));
  let s2 = tvalue(q + 0.17, vec2f(150.0, 13.0));
  let s3 = tvalue(q + 0.61, vec2f(290.0, 40.0));
  let patchy = tvalue(uv + sway * 2.0 + 0.23, vec2f(7.0, 5.0));
  let threads = clamp(s1 * 0.42 + s2 * 0.34 + s3 * 0.24 + (patchy - 0.5) * 0.22, 0.0, 1.0);
  // thin lines of old foam, pulled long by the flow, broken here and there
  let meander = vec2f(tvalue(uv + 0.43, vec2f(23.0, 31.0)) - 0.5, tvalue(uv + 0.83, vec2f(17.0, 27.0)) - 0.5) * vec2f(0.055, 0.02) + vec2f(tvalue(uv + 0.13, vec2f(71.0, 90.0)) - 0.5, 0.0) * 0.014;
  let net = tcell(uv + sway * 2.6 + meander, vec2f(11.0, 5.0), 2.0);
  let net2 = tcell(uv + sway * 3.4 + 0.3 + meander * 1.3, vec2f(23.0, 7.0), 5.0);
  let keep = smoothstep(0.52, 0.68, tvalue(uv + 0.19, vec2f(6.0, 9.0)) * 0.6 + tvalue(uv + 0.59, vec2f(19.0, 31.0)) * 0.4);
  let grain = tvalue(uv + 0.11, vec2f(230.0, 210.0));
  let line = max((1.0 - smoothstep(0.0, 0.025 + 0.035 * grain, net.y - net.x)), (1.0 - smoothstep(0.0, 0.03 + 0.05 * grain, net2.y - net2.x)) * 0.7) * keep * smoothstep(0.15, 0.55, grain + 0.2);
  return vec4f(h, threads, line, 1.0);
}
`, [lib]);

const silkSlope = wgslFn(/* wgsl */`
fn silkSlope(p: vec2f, src: texture_2d<f32>, size: f32) -> vec4f {
  let n = i32(size);
  let i = vec2i(p);
  let c = textureLoad(src, i, 0);
  let l = textureLoad(src, vec2i((i.x + n - 1) % n, i.y), 0).r;
  let r = textureLoad(src, vec2i((i.x + 1) % n, i.y), 0).r;
  let d = textureLoad(src, vec2i(i.x, (i.y + n - 1) % n), 0).r;
  let u = textureLoad(src, vec2i(i.x, (i.y + 1) % n), 0).r;
  return vec4f((r - l) * 0.5 * size, (u - d) * 0.5 * size, c.b, c.g);
}
`);

/** rg = slope per tile across and along the ribs, b = thin foam lines, a = foam threads. */
export function makeSilk(renderer, size = 2048) {
  const h = makeTarget(size, size, { type: THREE.FloatType, filter: THREE.NearestFilter });
  runPass(renderer, makePass(silkHeight({ p: screenCoordinate.xy, size })), h);
  const rt = makeTarget(size, size, { mips: true, wrap: THREE.RepeatWrapping, aniso: 16 });
  runPass(renderer, makePass(silkSlope({ p: screenCoordinate.xy, src: texture(h.texture), size })), rt);
  renderer.setRenderTarget(null);
  h.dispose();
  return rt.texture;
}

// Light gathered into bright nets by a rippled surface. Mean is about one.
const causticGen = wgslFn(/* wgsl */`
fn causticGen(p: vec2f, size: f32) -> vec4f {
  let uv = p / size;
  let w = vec2f(tvalue(uv, vec2f(5.0)) - 0.5, tvalue(uv + 0.31, vec2f(5.0)) - 0.5) * 0.10 + vec2f(tvalue(uv, vec2f(13.0)) - 0.5, tvalue(uv + 0.57, vec2f(13.0)) - 0.5) * 0.035;
  let a = tcell(uv + w, vec2f(8.0), 1.0);
  let b = tcell(uv - w * 0.8 + 0.4, vec2f(11.0), 4.0);
  let c = tcell(uv + w * 0.6 + 0.2, vec2f(21.0), 2.0);
  let la = pow(1.0 - smoothstep(0.0, 0.5, a.y - a.x), 3.0);
  let lb = pow(1.0 - smoothstep(0.0, 0.5, b.y - b.x), 3.0);
  let lc = pow(1.0 - smoothstep(0.0, 0.55, c.y - c.x), 3.0);
  let v = 0.42 + la * 1.5 + lb * 1.0 + lc * 0.7 + la * lb * 3.0;
  return vec4f(v, la, lb, 1.0);
}
`, [lib]);

export function makeCaustics(renderer, size = 512) {
  const rt = makeTarget(size, size, { mips: true, wrap: THREE.RepeatWrapping, aniso: 8 });
  runPass(renderer, makePass(causticGen({ p: screenCoordinate.xy, size })), rt);
  renderer.setRenderTarget(null);
  return rt.texture;
}

// Twelve pictures of flying water in a 4 x 3 sheet: clouds, drops, and sheets thrown up in one piece: r = how much water, g = height (for shading), b = fine drops.
const sprayGen = wgslFn(/* wgsl */`
fn sprayGen(p: vec2f, size: vec2f) -> vec4f {
  let cell = size / vec2f(4.0, 3.0);
  let id = floor(p / cell);
  let k = id.x + id.y * 4.0;
  let c = fract(p / cell) * 2.0 - 1.0;
  let r = length(c);
  let off = vec2f(k * 3.7, k * 1.9);
  let q = c * 0.5 + off;
  let per = vec2f(4096.0);
  let e = 1.0 / 4096.0;
  let w = vec2f(tvalue((q * 2.2) * e, per), tvalue((q * 2.2 + 9.1) * e, per)) - 0.5;
  var f = 0.0;
  var a = 0.5;
  var fr = 2.6;
  for (var i = 0; i < 6; i++) { f += a * tvalue((q * fr + w * 1.4 + f32(i) * 5.3) * e, per); fr *= 2.03; a *= 0.54; }
  let edge = 1.0 - smoothstep(0.25, 1.0, r + (f - 0.5) * 0.9);
  if (k < 4.0) {
    // torn cloud of droplets
    let d = clamp(edge * smoothstep(0.24, 0.72, f + (1.0 - r) * 0.28), 0.0, 1.0) * (1.0 - smoothstep(0.86, 0.99, r));
    return vec4f(d, f, 0.0, 1.0);
  }
  if (k > 7.5) {
    // a sheet of water thrown from one place: strands that fan out, webs between them, drops where they end
    let d = c - vec2f(0.0, -0.92);
    let ang = atan2(d.x, d.y);
    let rho = length(d) / 1.8;
    let bend = (tvalue(vec2f(rho * 2.2 + k * 5.0, c.x * 1.3 + k * 3.7 + 9.0) * e, per) - 0.5) * 1.5 * rho + (tvalue(c * 5.0 * e + vec2f(k * 11.0 + 20.0, 33.0) * e, per) - 0.5) * 0.30;
    let s = ang + bend;
    let reach = 0.30 + 0.62 * pow(tvalue(vec2f(s * 5.0 + 40.0 + k * 9.0, k) * e, per), 1.4) + 0.12 * tvalue(vec2f(s * 19.0 + 80.0, k * 3.0) * e, per);
    let open = 1.0 - smoothstep(0.25, 0.80, abs(ang - 0.25 * sin(k * 2.4)));
    let strands = tvalue(vec2f(s * 21.0 + 90.0, rho * 9.0 + k * 5.0) * e, per) * 0.45 + tvalue(vec2f(s * 58.0 + 190.0, rho * 24.0 + k * 3.0) * e, per) * 0.55;
    let web = tvalue(vec2f(c.x * 9.0 + 30.0 + k * 7.0, c.y * 9.0 + 30.0) * e, per);
    let left = rho / max(reach, 0.05);
    let web2 = tvalue(vec2f(c.x * 27.0 + 130.0 + k * 7.0, c.y * 27.0 + 130.0) * e, per);
    let holes = smoothstep(0.16 + 0.46 * left, 0.26 + 0.50 * left, strands * 0.45 + web * 0.35 + web2 * 0.30);
    var m = holes * (1.0 - smoothstep(0.86, 1.02, left)) * smoothstep(0.02, 0.10, rho) * open;
    // and what has already let go
    let g2 = vec2f(s * 34.0 + 60.0, rho * 24.0 + k * 11.0);
    let gi = floor(g2);
    let gh = thash(gi + 13.0, per);
    let dd = length((fract(g2) - 0.25 - 0.5 * gh) * vec2f(rho * 1.1 + 0.2, 1.0));
    m = max(m, (1.0 - smoothstep(0.06, 0.06 + 0.22 * gh.y, dd)) * step(0.66, gh.x) * step(left, 1.55) * step(0.6, left) * open);
    return vec4f(clamp(m, 0.0, 1.0) * (1.0 - smoothstep(0.90, 0.99, max(abs(c.x), abs(c.y)))), 0.35 + 0.6 * strands, 0.0, 1.0);
  }
  // separate drops and short threads
  var drops = 0.0;
  for (var j = 0; j < 4; j++) {
    let s = 9.0 + f32(j) * 8.0;
    var g = c * s + off * 3.0 + f32(j) * 17.0;
    if (k > 5.5) { g = vec2f(g.x, g.y * 0.55); }
    let i = floor(g);
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
      let n = i + vec2f(f32(x), f32(y));
      let h = thash(n + 40.0, per);
      let h2 = thash(n + 91.0, per);
      let rad = (0.05 + 0.17 * h2.x * h2.x * h2.x) * step(0.45, h2.y);
      let dd = length(n + 0.2 + 0.6 * h - g);
      drops = max(drops, (1.0 - smoothstep(rad * 0.3, rad + 0.05, dd)) * step(length((n + 0.5 - off * 3.0 - f32(j) * 17.0) / s), 0.5 + 0.42 * h.x));
    } }
  }
  let mist = edge * edge * smoothstep(0.4, 0.8, f) * 0.25;
  drops *= smoothstep(0.42, 0.60, f + (1.0 - r) * 0.30);
  return vec4f(clamp(drops + mist, 0.0, 1.0) * (1.0 - smoothstep(0.88, 0.99, r)), 0.7, drops, 1.0);
}
`, [lib]);

export function makeSprayAtlas(renderer, w = 2048, h = 1536) {
  const rt = makeTarget(w, h, { type: THREE.UnsignedByteType, mips: true, aniso: 4 });
  runPass(renderer, makePass(sprayGen({ p: screenCoordinate.xy, size: new THREE.Vector2(w, h) })), rt);
  renderer.setRenderTarget(null);
  return rt.texture;
}
