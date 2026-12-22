// The water. One set of rules for the breaking wave and for the open sea round it:
//   what the skin mirrors   the sky, the sun, and inside the barrel the opposite wall
//   what comes through it   the ray is bent and marched through the real body of the wave, gathering sunlight that
//                           has itself crossed water, until it leaves by the far side or meets the reef
//   what floats on it       foam: lace, threads drawn out by the flow, and solid white water
import * as THREE from 'three/webgpu';
import { wgslFn, texture, texture3D, sampler, uniform, attribute, positionWorld, varying, vec3 } from 'three/tsl';
import { config } from '../config.js';
import { U } from '../core/uniforms.js';
import { skyLib } from '../sky/lib.js';
import { FIELD_WGSL, EDGE } from './field.js';
import { WARP_WGSL } from './warp.js';
import { LUMPS_WGSL } from './surface.js';
import { trackTexture, TRACK } from './track.js';

export const warpLib = wgslFn(`fn warpAnchor() -> f32 { return 0.0; }\n${WARP_WGSL}`, [skyLib]);

export const fieldLib = wgslFn(/* wgsl */`
fn fieldAnchor() -> f32 { return 0.0; }
${FIELD_WGSL}
// what clear reef water takes out of light, per metre
const KSUN = vec3f(0.260, 0.108, 0.096);
const KABS = vec3f(0.235, 0.096, 0.086);
// sunlight on a white card facing the sun
const SUNWHITE = SUNCOL * 0.36;
fn sunThrough(f: vec4f) -> vec3f { return exp(-KSUN * f.g); }
// the light a wall of water gives off, for whatever only needs a rough idea of it
fn glow(f: vec4f) -> vec3f { return vec3f(0.07, 0.27, 0.36) * (SUNWHITE * sunThrough(f) * 0.9 + SKYAMB * f.b * 0.8); }
`, [skyLib, warpLib]);

const billowLib = wgslFn(/* wgsl */`
fn billowAnchor() -> f32 { return 0.0; }
// where the wave has gone to solid white water, 0..1
fn churned(x: f32, v: f32) -> f32 {
  let outside = smoothstep(18.0, 19.2, v) * (1.0 - smoothstep(25.4, 28.6, v));
  return smoothstep(-11.0, -25.0, x - (v - 18.0) * 0.5) * outside * smoothstep(-185.0, -120.0, x);
}
fn billow(q: vec3f, t: f32, shape: texture_3d<f32>, s: sampler) -> f32 {
  let a = textureSampleLevel(shape, s, q * vec3f(0.085, 0.1, 0.085) + vec3f(0.0, t * 0.17, -t * 0.10), 0.0);
  let b = textureSampleLevel(shape, s, q * vec3f(0.17, 0.19, 0.17) + vec3f(0.3, t * 0.36, 0.1 - t * 0.2), 0.0);
  return (a.r - 0.42) * 3.0 + (b.g - 0.45) * 1.1;
}
// no wave is a clean curve: the crest rises and dips along its length and the face carries old swell
${LUMPS_WGSL}
`, [warpLib]);

const sheetVertex = wgslFn(/* wgsl */`
fn sheetVertex(a: vec3f, warp: mat4x4f, rows: texture_2d<f32>, posT: texture_2d<f32>, nrmT: texture_2d<f32>, nv: f32, vs: texture_2d<f32>,
    d0: texture_2d<f32>, d1: texture_2d<f32>, d2: texture_2d<f32>, sr: sampler, nz: texture_2d<f32>, L: vec3f, amp: vec3f, drift: vec2f, time: f32,
    shape: texture_3d<f32>, s3: sampler, board: vec4f) -> mat4x4f {
  WARP = warp;
  // x is how far this place has come in breaking, wx is where it stands
  let wx = a.z;
  let x = clamp(phase(wx), -199.9, 259.9);
  let along = clamp((phase(wx + 0.2) - phase(wx - 0.2)) / 0.4, -4.0, 4.0);
  let rq = (x + 200.0) / 460.0 * 4095.0;
  let rf = mix(textureLoad(rows, vec2i(i32(rq), 0), 0).r, textureLoad(rows, vec2i(min(i32(rq) + 1, 4095), 0), 0).r, fract(rq));
  let r0 = i32(rf);
  let rk = fract(rf);
  let uneven = clamp(WARP[2].w - 1.0, 0.0, 1.5);
  let tall = tallAt(wx) * smoothstep(-200.0, -165.0, wx) * (1.0 - smoothstep(225.0, 260.0, wx));
  var v = textureLoad(vs, vec2i(i32(a.x), 0), 0).r;
  var j = a.x;
  // the lip's edge is ragged: pull it back along the sheet by a different amount for each strand of water
  let X = wx + drift.x;
  let age = clamp((3.0 - x) / 13.0, 0.0, 1.0);
  if (v > 12.5 && v < 23.5 && x < 6.0 && x > -10.5) {
    let n = textureSampleLevel(nz, sr, vec2f(X * 0.031, 0.31), 2.5).r * 0.62 + textureSampleLevel(nz, sr, vec2f(X * 0.127, 0.71), 4.5).r * 0.38;
    let pull = smoothstep(0.30, 0.80, n) * 0.15 * smoothstep(0.03, 0.4, age) * (1.0 - smoothstep(0.8, 1.0, age));
    let tip = textureLoad(vs, vec2i(1, 1), 0).r;
    if (v <= 18.0) { j = j - (j - textureLoad(vs, vec2i(2, 1), 0).r) * pull; }
    else { j = j + (textureLoad(vs, vec2i(3, 1), 0).r - j) * pull; }
  }
  let j0 = i32(floor(j));
  let jf = j - floor(j);
  let j1 = min(j0 + 1, i32(nv) - 1);
  var p = mix(mix(textureLoad(posT, vec2i(j0, r0), 0), textureLoad(posT, vec2i(j1, r0), 0), jf), mix(textureLoad(posT, vec2i(j0, r0 + 1), 0), textureLoad(posT, vec2i(j1, r0 + 1), 0), jf), rk);
  let n = mix(mix(textureLoad(nrmT, vec2i(j0, r0), 0), textureLoad(nrmT, vec2i(j1, r0), 0), jf), mix(textureLoad(nrmT, vec2i(j0, r0 + 1), 0), textureLoad(nrmT, vec2i(j1, r0 + 1), 0), jf), rk);
  p.y *= tall;
  var N = normalize(vec3f(n.x * along, n.y / max(tall, 0.05), n.z));
  let ea = normalize(cross(vec3f(1.0, 0.0, 0.0), N));
  let ex = cross(N, ea);
  var P = vec3f(wx, p.y, p.x);
  let outer = smoothstep(17.0, 19.0, v);
  let lab = vec2f(X, mix(p.z, p.w, outer) + drift.y);
  // chop, full on the flats, calmer where the face is stretched tight
  let taut = smoothstep(5.2, 9.0, v) * (1.0 - smoothstep(24.0, 27.5, v)) * smoothstep(60.0, 16.0, x);
  let k = mix(1.0, 0.3 + 0.35 * min(uneven, 1.0), taut);
  let far = max(0.0, max(-34.0 - wx, wx - 32.0));
  let spacing = 0.105 + far * 0.022;
  let l1 = max(log2(spacing / (L.y / 256.0)), 0.0);
  let l2 = max(log2(spacing / (L.z / 256.0)), 0.0);
  var d = textureSampleLevel(d0, sr, lab / L.x, 0.0).xyz * amp.x + textureSampleLevel(d1, sr, lab / L.y, l1).xyz * amp.y + textureSampleLevel(d2, sr, lab / L.z, l2).xyz * amp.z * smoothstep(1.6, 0.3, spacing);
  // the lip is a thin sheet: both of its skins move together
  let thin = smoothstep(13.0, 15.0, v) * (1.0 - smoothstep(21.5, 24.0, v)) * step(-12.0, x);
  let bq = vec3f(wx, p.y, p.x) - board.xyz;
  d *= k * (1.0 - thin) * (1.0 - board.w * exp(-dot(bq, bq) / 5.0));
  let fade = smoothstep(-200.0, -196.0, wx) * (1.0 - smoothstep(256.0, 260.0, wx));
  // the lumps ride with the water; both skins of the lip carry the same ones
  let mask = smoothstep(7.0, 11.0, v) * (1.0 - smoothstep(25.0, 28.5, v)) * smoothstep(44.0, 26.0, x);
  P += ex * d.x + N * d.y + ea * d.z;
  if (mask > 0.001) {
    let l0 = vec2f(X, drift.y + 12.0 + (min(v, 36.0 - v) - 12.0) * 1.1);
    let e = 0.35;
    let h = lumps(l0);
    let hx = (lumps(l0 + vec2f(e, 0.0)) - h) / e;
    let up = smoothstep(9.5, 13.0, v);
    let dir = normalize(mix(N, vec3f(0.0, 1.0, 0.15), up));
    P += dir * h * mask * mix(0.55, 0.80, up);
    N = normalize(N - ex * hx * mask * 0.55);
  }
  let torn = smoothstep(-12.0, -24.0, x) * smoothstep(10.0, 16.0, v) * (1.0 - smoothstep(22.5, 28.0, v));
  if (torn > 0.001) {
    let n1 = textureSampleLevel(nz, sr, vec2f(X * 0.0147, 0.23 + time * 0.012), 1.0).r - 0.5;
    let n2 = textureSampleLevel(nz, sr, vec2f(X * 0.053, 0.67 + time * 0.03), 1.0).g - 0.5;
    P.z += (n1 * 7.0 + n2 * 2.6) * torn;
    P.y += max(n1 * 5.0 + n2 * 2.4 + 0.5, -0.4) * torn * smoothstep(17.0, 21.0, v) * smoothstep(-110.0, -40.0, x);
  }
  let white = churned(x, v);
  if (white > 0.001) { P += N * max(billow(vec3f(X, P.y, P.z + drift.y * 0.5), time, shape, s3) * white, -0.35); }
  return mat4x4f(vec4f(P, white), vec4f(N, n.w), vec4f(X, p.z + drift.y, p.w + drift.y, v), vec4f(x, p.y, p.x, fade));
}
`, [billowLib]);
const col = (i) => wgslFn(`fn sheetCol${i}(m: mat4x4f) -> vec4f { return m[${i}]; }`);

export const waterLib = wgslFn(/* wgsl */`
fn waterAnchor() -> f32 { return 0.0; }
struct Skin { slope: vec2f, rib: f32, threads: f32, lace: vec4f, lace2: vec4f };
// how deep the reef lies. The wave stands on its outer edge: deep blue out to sea, a bright lagoon inside, a channel ahead
fn bedDepth(p: vec3f) -> f32 {
  var d = 4.4;
  d = mix(d, 34.0, smoothstep(-22.0, -110.0, p.z));
  d = mix(d, 1.7, smoothstep(26.0, 90.0, p.z));
  d = mix(d, 15.0, smoothstep(60.0, 190.0, p.x) * (1.0 - smoothstep(60.0, 220.0, p.z)));
  return d;
}
// bubbles and coral sand hang in the water over the reef and make it milky and bright
fn cloudy(p: vec3f) -> f32 {
  return mix(0.075, 1.0, smoothstep(-46.0, -9.0, p.z)) * mix(1.0, 0.3, smoothstep(50.0, 170.0, p.x));
}
fn bedColour(q: vec2f, z: f32, nz: texture_2d<f32>, sr: sampler, lod: f32) -> vec3f {
  let a = textureSampleLevel(nz, sr, q * 0.031, lod);
  let b = textureSampleLevel(nz, sr, q * 0.137 + 0.3, lod);
  let c = textureSampleLevel(nz, sr, q * 0.011 + 0.7, lod * 0.6);
  let coral = smoothstep(0.42, 0.6, a.r * 0.55 + b.r * 0.25 + c.r * 0.35 - 0.03 - 0.12 * smoothstep(20.0, 90.0, z));
  let sand = vec3f(0.62, 0.56, 0.42) * (0.75 + 0.4 * b.r);
  let heads = mix(vec3f(0.05, 0.06, 0.035), vec3f(0.19, 0.15, 0.08), b.g) * (0.5 + 0.9 * b.b);
  return mix(sand, heads, coral);
}
fn causticAt(q: vec2f, t: f32, cau: texture_2d<f32>, sr: sampler, lod: f32) -> f32 {
  let a = textureSampleLevel(cau, sr, q * 0.115 + vec2f(t * 0.021, t * 0.013), lod).r;
  let b = textureSampleLevel(cau, sr, q * 0.087 + vec2f(-t * 0.017, t * 0.024) + 0.37, lod).r;
  return mix(1.0, min(a, b) * 0.9 + a * b * 0.35, 0.42);
}
fn phaseOf(mu: f32) -> f32 {
  let g = 0.55;
  return 0.55 + 0.45 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
}
// what the open sea looks like from a distance, for rays that leave the wave
fn seaFrom(d: vec3f) -> vec3f { return mix(vec3f(0.05, 0.30, 0.38), atmos(vec3f(d.x, 0.0, d.z)), exp(min(d.y, 0.0) * 16.0)); }
// the sky in a ripple. A ripple that would mirror something below the horizon mirrors more water, not a second sky
fn skyIn(R: vec3f, lift: f32, rough: f32, dome: texture_2d<f32>, ssky: sampler) -> vec3f {
  let y = R.y + lift;
  let up = 0.5 * (y + sqrt(y * y + 0.012)) + 0.03;
  let q = normalize(vec3f(R.x, up, R.z));
  let sky = mix(atmos(q), skyWithClouds(q, dome, ssky, rough * 10.0 + 5.0).rgb * vec3f(0.86, 0.97, 1.06), 0.55);
  return mix(sky, vec3f(0.05, 0.26, 0.33), 0.75 * smoothstep(0.10, -0.25, y));
}

// what swims in the wall: x sunlight and y skylight on it, z how far along the ray, w how much of it there is
var<private> POD: vec4f;
var<private> PODC: vec3f;
// how far foam keeps off what swims behind the glass
var<private> BARE: f32;
// how strongly the light hangs in shafts, and how soft they are
var<private> SHAFTS: vec2f = vec2f(0.30, 2.0);
fn podAt(P: vec3f, rd: vec3f, cam: vec3f, first: f32, many: f32, c0: mat4x4f, c1: mat4x4f, vp: mat4x4f, podT: texture_2d<f32>, ps: sampler) -> vec4f {
  var best = vec4f(0.0);
  for (var i = i32(first); i < i32(first + many); i++) {
    var C = c0[min(i, 3)];
    if (i > 3) { C = c1[i - 4]; }
    // each one is looked up on the plane through its own middle that faces the eye
    let to = C.xyz - cam;
    let far = length(to);
    let n = to / far;
    let slant = dot(rd, n);
    if (slant < 0.15) { continue; }
    let t = dot(C.xyz - P, n) / slant;
    if (t < 0.02) { continue; }
    let Q = P + rd * t;
    if (length(Q - C.xyz) > C.w * 2.7) { continue; }
    let c = vp * vec4f(Q, 1.0);
    let uv = vec2f(0.5, 0.5) + vec2f(0.5, -0.5) * c.xy / max(c.w, 0.01);
    if (c.w < 0.05 || any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { continue; }
    // the further in, the softer
    let lod = clamp(0.25 + t * 0.55, 0.0, 4.0);
    let e = exp2(lod) * 0.7 / vec2f(textureDimensions(podT));
    var s = vec4f(0.0);
    for (var j = 0; j < 4; j++) {
      let o = e * vec2f(select(-1.0, 1.0, j < 2), select(-1.0, 1.0, (j & 1) == 0));
      let q = textureSampleLevel(podT, ps, uv + o, lod);
      // only what belongs to this animal: another may be behind or in front of it
      if (q.w > 0.004 && abs(q.z / q.w - f32(i) - 1.0) < 0.12) { s += q * 0.25; }
    }
    if (s.w < 0.004) { continue; }
    if (best.w < 0.004 || (s.w > 0.5 && t < best.z) || best.w < s.w * 0.5) { best = vec4f(s.x / s.w, s.y / s.w, t, clamp(s.w, 0.0, 1.0)); }
  }
  return best;
}
// Light coming up out of the water along the bent ray.
fn bodyLight(P: vec3f, rd: vec3f, seed: f32, steps: i32, drift: vec2f, time: f32, inWave: f32,
    field: texture_3d<f32>, sf: sampler, cau: texture_2d<f32>, nz: texture_2d<f32>, sr: sampler, dome: texture_2d<f32>, ssky: sampler, murk: f32) -> vec3f {
  var T = vec3f(1.0);
  var C = vec3f(0.0);
  let ph = phaseOf(dot(rd, SUN));
  let turb = cloudy(P) + murk;
  let sca = vec3f(0.0235, 0.034, 0.0335) * turb + vec3f(0.0008, 0.0050, 0.0150);
  let ext = KABS + sca * 0.75;
  let depth = bedDepth(P);
  if (inWave < 0.5) {
    // flat water: worked out in one go
    let path = min((depth + P.y) / max(-rd.y, 0.12), 90.0);
    let q = P + rd * path;
    let down = exp(-(KSUN + sca * 0.25) * depth / SUN.y);
    let src = (SUNWHITE * 0.95 * ph + SKYAMB) * sca / (ext + (KSUN + sca * 0.25) * max(-rd.y, 0.2) / SUN.y);
    let gone = exp(-(ext + (KSUN + sca * 0.25) * max(-rd.y, 0.2) / SUN.y) * path);
    C = src * (1.0 - gone);
    let lod = clamp(log2(max(length(P - q) * 0.02, 0.001)) + seed, 0.0, 6.0);
    let light = SUNWHITE * SUN.y * down * mix(causticAt(q.xz + drift, time, cau, sr, lod), 1.0, smoothstep(5.0, 16.0, depth)) + SKYAMB * down;
    return C + bedColour(q.xz + drift, q.z, nz, sr, lod) * light * exp(-ext * path);
  }
  // stepped by the distance to the nearest skin, so not even the thin lip is ever jumped over
  let reach = 17.0;
  var t = 0.10;
  var before = 0.0;
  var last = fieldAt(field, sf, P + rd * 0.10);
  PODC = vec3f(0.0);
  var met = false;
  for (var k = 0; k < steps; k++) {
    let f = last;
    let p = P + rd * t;
    let dt = t - before;
    let ph1 = SUNWHITE * sunThrough(f) * ph;
    if (POD.w > 0.0 && !met && t >= POD.z) {
      let tq = max(POD.z - before, 0.0);
      let eq = exp(-ext * tq);
      let fq = fieldAt(field, sf, P + rd * POD.z);
      let around = SKYAMB * fq.b * 0.9 + SUNWHITE * sunThrough(fq) * vec3f(0.20, 0.42, 0.44);
      // lit by what reaches the animal, not by wherever this step happened to land
      let pq = (P + rd * POD.z);
      let shq = mix(1.0, textureSampleLevel(cau, sr, (pq.xz - SUN.xz / SUN.y * pq.y + drift) * 0.062 + time * 0.01, SHAFTS.y + seed).r, SHAFTS.x * exp(-POD.z * 0.05));
      PODC = C + T * (SUNWHITE * sunThrough(fq) * ph * shq + SKYAMB * fq.b) * sca / ext * (1.0 - eq) + T * eq * (POD.x * SUNWHITE * sunThrough(fq) + POD.y * around);
      met = true;
    }
    if (f.r > 0.0 && k > 0) {
      // out through the other side, into the light
      var a = before;
      var b = t;
      for (var j = 0; j < 4; j++) {
        let m = (a + b) * 0.5;
        if (fieldAt(field, sf, P + rd * m).r > 0.0) { b = m; } else { a = m; }
      }
      let te = (a + b) * 0.5;
      let e = exp(-ext * (te - before));
      C += T * (ph1 + SKYAMB * f.b) * sca / ext * (1.0 - e);
      T *= e;
      var beyond = seaFrom(rd);
      let up = smoothstep(-0.10, 0.16, rd.y);
      if (up > 0.0) { beyond = mix(beyond, skyWithClouds(normalize(vec3f(rd.x, max(rd.y, 0.02) + 0.06, rd.z)), dome, ssky, 4.5).rgb, up); }
      // the sun itself, broken up by the sheet it comes through
      let mu = max(dot(rd, SUN), 0.0);
      beyond = beyond * vec3f(0.36, 0.68, 0.68) + SUNCOL * (pow(mu, 700.0) * 11.0 + pow(mu, 60.0) * 0.16) * vec3f(0.75, 1.0, 0.95);
      let long = smoothstep(5.0, 13.0, te);
      return C + T * mix(beyond, vec3f(0.004, 0.05, 0.08) * SKYAMB + sca / ext * (SKYAMB * 0.35 * f.b + ph1 * 0.45), long);
    }
    let bed = -depth;
    if (p.y < bed) {
      let te = before + dt * clamp((P.y + rd.y * before - bed) / max(-rd.y * dt, 1e-3), 0.0, 1.0);
      let q = P + rd * te;
      C += T * (ph1 + SKYAMB * f.b) * sca / ext * (1.0 - exp(-ext * (te - before)));
      T *= exp(-ext * (te - before));
      let far = smoothstep(1.5, 9.0, te) * smoothstep(-0.7, 0.9, P.y);
      let light = SUNWHITE * SUN.y * sunThrough(f) * mix(causticAt(q.xz + drift, time, cau, sr, seed + 1.0 + far * 2.0), 1.0, far) + SKYAMB * f.b;
      return C + T * mix(bedColour(q.xz + drift, q.z, nz, sr, seed + far * 3.0), vec3f(0.20, 0.19, 0.13), far * 0.8) * light;
    }
    // sunlight inside the water hangs in shafts under the ripples it came in by
    let sq = p.xz - SUN.xz / SUN.y * p.y + drift;
    let shaft = mix(1.0, textureSampleLevel(cau, sr, sq * 0.062 + time * 0.01, SHAFTS.y + seed).r, SHAFTS.x * exp(-t * 0.05));
    let e = exp(-ext * dt);
    C += T * (ph1 * shaft + SKYAMB * f.b) * sca / ext * (1.0 - e);
    T *= e;
    before = t;
    if (t > reach) { break; }
    t += clamp(-f.r * 1.1, 0.12 + t * 0.15, 3.2);
    last = fieldAt(field, sf, P + rd * t);
  }
  return C + T * (vec3f(0.004, 0.05, 0.08) * SKYAMB + sca / ext * SKYAMB * 0.35);
}

fn body(P: vec3f, rd: vec3f, seed: f32, steps: i32, drift: vec2f, time: f32, inWave: f32,
    field: texture_3d<f32>, sf: sampler, cau: texture_2d<f32>, nz: texture_2d<f32>, sr: sampler, dome: texture_2d<f32>, ssky: sampler, murk: f32) -> vec3f {
  let c = bodyLight(P, rd, seed, steps, drift, time, inWave, field, sf, cau, nz, sr, dome, ssky, murk);
  if (inWave < 0.5 || POD.w <= 0.0 || dot(PODC, PODC) <= 0.0) { return c; }
  return mix(c, PODC, POD.w);
}

// What the skin mirrors: the sky, or whatever part of the wave stands in the way.
fn mirrored(P: vec3f, R0: vec3f, steps: i32, rough: f32, field: texture_3d<f32>, sf: sampler, dome: texture_2d<f32>, ssky: sampler) -> vec3f {
  var R = R0;
  var t = 0.35;
  var clear = 1.0;
  var last = 9.0;
  var near = P;
  for (var i = 0; i < steps; i++) {
    let p = P + R * t;
    if (p.y > 8.6 || p.x > 58.0 || p.z > 14.0) { break; }
    let f = fieldAt(field, sf, p);
    // an upward ray cannot strike the flat it left from, only what stands above it
    let floor0 = 1.0 - smoothstep(0.3, 1.3, p.y);
    if (f.r < 0.04 && t > 0.6 && floor0 <= 0.0) {
      near = p;
      clear = 0.0;
      break;
    }
    // a near miss is half a hit, so what it mirrors has no hard outline
    let miss = max(clamp((f.r - 0.03) / (0.10 * t + 0.05), 0.0, 1.0), floor0);
    if (miss < clear && t > 0.9 && (f.r < last || f.r < 0.0)) { clear = miss; near = p; }
    last = f.r;
    t += max(f.r * 0.92, 0.2 + t * 0.05);
  }
  var wall = vec3f(0.0);
  if (clear < 1.0) {
    let f = fieldAt(field, sf, near);
    let nx = phase(near.x);
    let foam = smoothstep(-13.0, -24.0, nx) * 0.8 + smoothstep(5.0, 8.0, near.z) * smoothstep(-4.0, -9.0, nx) * 0.3;
    wall = mix(glow(f) * 1.15, vec3f(0.8, 0.86, 0.88) * (SUNWHITE * sunThrough(f) * 0.6 + SKYAMB * f.b), foam);
    if (clear <= 0.0) { return wall; }
  }
  return mix(wall, skyIn(R, 0.0, rough, dome, ssky), clear * clear * (3.0 - 2.0 * clear));
}

// White water is lit like fresh snow: bright, soft, blue where it turns from the sun, and lit from inside.
fn foamLight(N: vec3f, V: vec3f, f: vec4f, hollow: f32) -> vec3f {
  let ndl = dot(N, SUN);
  let wrap = max((ndl + 0.38) / 1.38, 0.0);
  let through = pow(max(dot(-V, SUN), 0.0), 3.0) * 0.35;
  let sun = SUNWHITE * sunThrough(f) * (wrap + 0.10 + through) * mix(0.30, 1.12, hollow * hollow);
  let sky = SKYAMB * (0.42 + 0.4 * N.y + 0.2) * f.b * mix(0.72, 1.1, hollow);
  return vec3f(0.93, 0.955, 0.96) * (sun + sky + vec3f(0.02, 0.07, 0.08) * f.b);
}
// Ripples too small to draw still catch the sun: a broad lobe, broken into points that wink on and off.
fn glitter(lab: vec2f, gx: vec2f, gy: vec2f, NoH: f32, NoV: f32, Fh: f32, time: f32, nz: texture_2d<f32>, sr: sampler) -> f32 {
  let a = textureSampleGrad(nz, sr, lab * 0.83 + vec2f(time * 0.11, -time * 0.07), gx * 0.83, gy * 0.83).r;
  let b = textureSampleGrad(nz, sr, lab.yx * 1.31 + vec2f(-time * 0.09, time * 0.13), gx.yx * 1.31, gy.yx * 1.31).g;
  let c = textureSampleGrad(nz, sr, lab * 0.21 + 0.4, gx * 0.21, gy * 0.21).b;
  let point = pow(clamp(a * b * 2.6 * (0.6 + 0.8 * c), 0.0, 1.4), 7.0) * 9.0;
  let lobe = ggx(NoH, 0.30) * Fh * 0.25 / max(NoV, 0.12);
  return lobe * (0.12 + point);
}
fn vhash(n: f32) -> f32 { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
fn vnoise(x: f32) -> f32 { let i = floor(x); let f = x - i; let q = i - floor(i / 4096.0) * 4096.0; return mix(vhash(q), vhash(q + 1.0), f * f * (3.0 - 2.0 * f)); }
fn ggx(NoH: f32, a: f32) -> f32 { let a2 = a * a; let d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }

// cubic filter in four taps: up close the texels of the sea's slopes would glint as a grid
fn slopes(t: texture_2d<f32>, s: sampler, uv: vec2f, gx: vec2f, gy: vec2f) -> vec4f {
  let size = vec2f(textureDimensions(t));
  let near = 1.0 - smoothstep(0.35, 1.0, max(length(gx), length(gy)) * size.x);
  if (near <= 0.0) { return textureSampleGrad(t, s, uv, gx, gy); }
  let p = uv * size - 0.5;
  let f = fract(p);
  let i = floor(p);
  let w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  let w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  let w3 = f * f * f / 6.0;
  let w2 = 1.0 - w0 - w1 - w3;
  let g0 = w0 + w1;
  let g1 = w2 + w3;
  let a = (i - 0.5 + w1 / g0) / size;
  let b = (i + 1.5 + w3 / g1) / size;
  let c = (textureSampleLevel(t, s, a, 0.0) * g0.x + textureSampleLevel(t, s, vec2f(b.x, a.y), 0.0) * g1.x) * g0.y
    + (textureSampleLevel(t, s, vec2f(a.x, b.y), 0.0) * g0.x + textureSampleLevel(t, s, b, 0.0) * g1.x) * g1.y;
  if (near >= 1.0) { return c; }
  return mix(textureSampleGrad(t, s, uv, gx, gy), c, near);
}
fn skinAt(lab: vec2f, gx: vec2f, gy: vec2f, L: vec3f, amp: vec3f, taut: f32, time: f32,
    s0: texture_2d<f32>, s1: texture_2d<f32>, s2: texture_2d<f32>, silk: texture_2d<f32>, froth: texture_2d<f32>, sr: sampler) -> Skin {
  var o: Skin;
  let g0 = textureSampleGrad(s0, sr, lab / L.x, gx / L.x, gy / L.x) * amp.x;
  let g1 = slopes(s1, sr, lab / L.y, gx / L.y, gy / L.y) * amp.y;
  let g2 = slopes(s2, sr, lab / L.z, gx / L.z, gy / L.z) * amp.z;
  let chop = (g0.xy + g1.xy + g2.xy) / max(vec2f(1.0) + g0.zw + g1.zw + g2.zw, vec2f(0.4));
  // ribs: a tile 7 m along the crest and 17 m along the flow, and a second set on top at another size
  let sa = vec2f(1.0 / 7.0, 1.0 / 17.0);
  let sb = vec2f(1.0 / 2.7, 1.0 / 7.3);
  let ka = textureSampleGrad(silk, sr, lab * sa, gx * sa * 1.7, gy * sa * 1.7);
  let kb = textureSampleGrad(silk, sr, lab * sb + 0.37, gx * sb * 1.7, gy * sb * 1.7);
  // and the slow heave of the whole wall under them
  let sc = vec2f(1.0 / 19.0, 1.0 / 41.0);
  let kc = textureSampleGrad(silk, sr, lab * sc + 0.61, gx * sc * 6.0, gy * sc * 6.0);
  let ribs = ka.xy * sa * 0.125 + kb.xy * sb * 0.030 + kc.xy * sc * 0.09;
  o.slope = chop * mix(1.0, 0.34, taut) + ribs * mix(0.12, 1.0, taut);
  o.rib = ka.z;
  o.threads = ka.w * 0.6 + kb.w * 0.4;
  let wob = g1.xy * 0.10;
  // foam lies in round nets on the flats and is drawn out along the flow on the face. Two fixed scales blended:
  // a scale that itself changes from place to place would tear the pattern into lines
  let fa = vec2f(0.071);
  let fb = vec2f(0.23);
  let ha = vec2f(0.083, 0.033);
  let hb = vec2f(0.27, 0.105);
  if (taut < 0.999) {
    o.lace = textureSampleGrad(froth, sr, lab * fa + wob * 0.3, gx * fa, gy * fa);
    o.lace2 = textureSampleGrad(froth, sr, lab * fb + wob * 0.6 + 0.4, gx * fb, gy * fb);
  }
  if (taut > 0.001) {
    let k = select(taut, 1.0, taut >= 0.999);
    o.lace = mix(o.lace, textureSampleGrad(froth, sr, lab * ha + wob * 0.3, gx * ha, gy * ha), k);
    o.lace2 = mix(o.lace2, textureSampleGrad(froth, sr, lab * hb + wob * 0.6 + 0.4, gx * hb, gy * hb), k);
  }
  return o;
}
`, [fieldLib]);

// What the dolphins of the open water do to its surface: foam where they cross it, rings where they went in, their shadow
// and their mirror image. Only asked for on a ride (life/outside.js).
const guestLib = wgslFn(/* wgsl */`
fn guestAnchor() -> f32 { return 0.0; }
fn guestIn(i: i32, a: mat4x4f, b: mat4x4f) -> vec4f { if (i < 4) { return a[i]; } return b[i - 4]; }
// how near a ray passes to a straight piece of body: distance, how far along the ray, how far along the piece
fn nearRay(P: vec3f, D: vec3f, A: vec3f, B: vec3f) -> vec3f {
  let u = B - A;
  let w = P - A;
  let b = dot(D, u);
  let d = dot(D, w);
  let s = clamp((dot(u, w) - d * b) / max(dot(u, u) - b * b, 1e-4), 0.0, 1.0);
  let t = max(s * b - d, 0.0);
  return vec3f(length(w + D * t - u * s), t, s);
}
// how much of a ray leaving the water one of them blocks
fn guestRay(P: vec3f, D: vec3f, many: f32, spread: f32, ga: mat4x4f, gb: mat4x4f, gf: mat4x4f, gg: mat4x4f) -> f32 {
  var hit = 0.0;
  for (var i = 0; i < i32(many); i++) {
    let C = guestIn(i, ga, gb);
    if (C.w < -0.45) { continue; }
    let to = C.xyz - P;
    let off = to - D * max(dot(to, D), 0.0);
    if (dot(off, off) > 3.2) { continue; }
    let F = guestIn(i, gf, gg);
    let U = normalize(vec3f(0.0, 1.0, 0.0) - F.xyz * F.y);
    let tail = C.xyz - F.xyz * 1.15 - U * (F.w * 0.95);
    let nose = C.xyz + F.xyz * 1.0 - U * (F.w * 0.50);
    let q0 = nearRay(P, D, tail, C.xyz);
    let q1 = nearRay(P, D, C.xyz, nose);
    let r0 = mix(0.05, 0.25, smoothstep(0.0, 0.9, q0.z));
    let r1 = mix(0.25, 0.07, q1.z * q1.z);
    let s0 = 0.03 + spread * q0.y;
    let s1 = 0.03 + spread * q1.y;
    let h0 = (1.0 - smoothstep(r0 - s0, r0 + s0, q0.x)) * step(0.02, q0.y);
    let h1 = (1.0 - smoothstep(r1 - s1, r1 + s1, q1.x)) * step(0.02, q1.y);
    hit = max(hit, max(h0, h1));
  }
  return hit;
}
// what swims under the flat: the buffer already holds it as seen through calm water, the ripples only shift it about
fn guestUnder(P: vec3f, shift: vec3f, guests: vec4f, ga: mat4x4f, gb: mat4x4f, down: f32, vp: mat4x4f, podT: texture_2d<f32>, ps: sampler) -> vec4f {
  let c = vp * vec4f(P + shift * 0.6, 1.0);
  let uv = vec2f(0.5, 0.5) + vec2f(0.5, -0.5) * c.xy / max(c.w, 0.01);
  if (c.w < 0.05 || any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return vec4f(0.0); }
  let lod = clamp(0.9 - c.w * 0.09, 0.0, 0.9);
  let e = exp2(lod) * 0.45 / vec2f(textureDimensions(podT));
  var s = vec4f(0.0);
  for (var j = 0; j < 4; j++) {
    let q = textureSampleLevel(podT, ps, uv + e * vec2f(select(-1.0, 1.0, j < 2), select(-1.0, 1.0, (j & 1) == 0)), lod);
    if (q.w > 0.004 && q.z / q.w > guests.y + 0.7) { s += q * 0.25; }
  }
  if (s.w < 0.004) { return vec4f(0.0); }
  let C = guestIn(i32(clamp(s.z / s.w - 0.5 - guests.y, 0.0, guests.x - 1.0)), ga, gb);
  return vec4f(s.x / s.w, s.y / s.w, max(-C.w - 0.15, 0.05) / max(down, 0.35), clamp(s.w, 0.0, 1.0));
}
// x foam, yz tilt of the water, w bubbles where a body rubs against the surface
fn guestSea(P: vec3f, drift: vec2f, rough: f32, bubbly: f32, many: f32, ga: mat4x4f, gb: mat4x4f, gf: mat4x4f, gg: mat4x4f, ra: mat4x4f, rb: mat4x4f) -> vec4f {
  var foam = 0.0;
  var rub = 0.0;
  var tilt = vec2f(0.0);
  for (var i = 0; i < i32(many); i++) {
    let C = guestIn(i, ga, gb);
    let q = P.xz - C.xz;
    if (dot(q, q) > 7.0 || C.w < -0.75) { continue; }
    let F = guestIn(i, gf, gg);
    // points along the back: foam wherever one of them is just cutting the surface, dragged out behind
    for (var j = 0; j < 7; j++) {
      let s = 1.0 - f32(j) * 0.33;
      let thick = 0.21 * sqrt(max(1.0 - s * s * 0.62, 0.02));
      let h = C.w + F.y * s - 0.5 * F.w * s * s;
      let cut = smoothstep(thick + 0.10, thick - 0.05, abs(h));
      if (cut <= 0.0) { continue; }
      let e = q - F.xz * s;
      let back = dot(e, F.xz) / max(dot(F.xz, F.xz), 0.02);
      let side = length(e - F.xz * back);
      let along = max(back, 0.0) * 3.4 + max(-back - 0.1, 0.0) * 1.3;
      rub = max(rub, cut * exp(-pow((side - thick * 0.95) / 0.075, 2.0) - along * along));
    }
  }
  for (var i = 0; i < 8; i++) {
    let r = guestIn(i, ra, rb);
    if (r.w <= 0.0 || r.z < 0.0) { continue; }
    let q = P.xz + drift - r.xy;
    let d = length(q);
    let a = r.z;
    let wide = (0.30 + 1.45 * (1.0 - exp(-a * 1.5)) + 0.10 * a) * (0.55 + 0.45 * r.w);
    if (d > wide * 2.2 + 1.5 * a + 0.5) { continue; }
    let dd = d + (rough - 0.5) * 2.6 * wide;
    // a boiling patch that opens into a ring and falls apart
    let band = exp(-pow((dd - wide) / (0.20 + 0.16 * a), 2.0)) * smoothstep(0.25, 0.9, a);
    let patch0 = smoothstep(wide * 1.05, wide * 0.35, dd) * exp(-a * 0.75);
    foam = max(foam, r.w * smoothstep(0.0, 0.10, a) * max(band * exp(-a * 0.38) * 0.90, patch0 * mix(0.42, 0.86, smoothstep(0.30, 0.65, bubbly))) * smoothstep(7.0, 4.0, a));
    // and the ripples that run away from it
    let front = 0.35 + 1.55 * a;
    let k = 9.0 / (1.0 + 0.5 * a);
    let env = exp(-pow((d - front) / (0.35 + 0.30 * a), 2.0)) * exp(-a * 0.75) * smoothstep(0.05, 0.3, a);
    tilt += q / max(d, 0.05) * cos((d - front) * k) * env * 0.26 * r.w;
  }
  return vec4f(foam, tilt, rub * smoothstep(0.38, 0.62, bubbly));
}
`, [waterLib]);

const sheetFrag = wgslFn(/* wgsl */`
fn sheetFrag(P: vec3f, board: vec4f, bF: vec3f, bS: vec3f, warp: mat4x4f, c0: vec4f, c1: vec4f, c2: vec4f, c3: vec4f, cam: vec3f, time: f32, drift: vec2f, L: vec3f, amp: vec3f, steps: i32, bounces: i32,
    s0: texture_2d<f32>, s1: texture_2d<f32>, s2: texture_2d<f32>, silk: texture_2d<f32>, froth: texture_2d<f32>, cau: texture_2d<f32>, nz: texture_2d<f32>, sr: sampler,
    field: texture_3d<f32>, sf: sampler, dome: texture_2d<f32>, ssky: sampler, shape: texture_3d<f32>, s3: sampler, without: f32, track: vec2f, trackT: texture_2d<f32>, pod: vec4f, pc0: mat4x4f, pc1: mat4x4f, vp: mat4x4f, podT: texture_2d<f32>, ps: sampler,
    guests: vec4f, ga: mat4x4f, gb: mat4x4f, gf: mat4x4f, gg: mat4x4f, ra: mat4x4f, rb: mat4x4f) -> vec4f {
  WARP = warp;
  let x = c3.x;
  let v = c2.w;
  let edge = c1.w;
  let labI = c2.xy;
  let labO = c2.xz;
  let gxI = dpdx(labI); let gyI = dpdy(labI);
  let gxO = dpdx(labO); let gyO = dpdy(labO);
  let toEye = cam - P;
  let dist = length(toEye);
  let V = toEye / dist;
  let Ng = normalize(c1.xyz);
  let ea = normalize(cross(vec3f(1.0, 0.0, 0.0), Ng));
  let ex = cross(Ng, ea);

  let taut = smoothstep(5.0, 8.6, v) * (1.0 - smoothstep(24.5, 28.0, v)) * smoothstep(70.0, 18.0, x);
  let outer = smoothstep(17.3, 18.7, v);
  let loosened = taut * (1.0 - 0.45 * clamp(WARP[2].w - 1.0, 0.0, 1.0));
  var k: Skin;
  if (outer < 0.999) { k = skinAt(labI, gxI, gyI, L, amp, loosened, time, s0, s1, s2, silk, froth, sr); }
  if (outer > 0.001) {
    let b = skinAt(labO, gxO, gyO, L, amp, loosened, time, s0, s1, s2, silk, froth, sr);
    if (outer > 0.999) { k = b; }
    else { k.slope = mix(k.slope, b.slope, outer); k.rib = mix(k.rib, b.rib, outer); k.threads = mix(k.threads, b.threads, outer); k.lace = mix(k.lace, b.lace, outer); k.lace2 = mix(k.lace2, b.lace2, outer); }
  }

  // --- where there is foam, 0..1 ---
  let age = clamp((3.0 - x) / 13.0, 0.0, 1.0);
  let white = c0.w;
  let away = abs(edge);
  // the torn edge of the lip whitens as it falls
  let fringe = exp(-away / (0.18 + 1.9 * age * age)) * smoothstep(5.0, -1.0, x);
  // its outside turns to a white waterfall, thread by thread
  let fall = smoothstep(18.0, 19.0, v) * (1.0 - smoothstep(22.6, 25.0, v)) * smoothstep(0.0, -11.0, x) * mix(0.50, 0.86, smoothstep(22.0, 18.4, v) * smoothstep(-3.0, -10.0, x));
  let inner = smoothstep(13.6, 17.4, v) * step(v, 18.0) * smoothstep(-1.5, -9.5, x) * 0.80;
  let crest = smoothstep(17.0, 19.0, v) * (1.0 - smoothstep(24.0, 25.6, v)) * smoothstep(17.0, 4.0, x) * 0.32;
  // where it lands
  let foot = smoothstep(-8.6, -11.0, x) * (smoothstep(4.0, 5.2, v) * (1.0 - smoothstep(6.6, 7.3, v)));
  let splash = foot * exp(-max(8.3 + (-10.0 - x) * 0.09 - P.z, 0.0) / 0.35) * exp(-max(P.z - (9.0 + (-10.0 - x) * 0.09), 0.0) / (0.8 + max(-10.0 - x, 0.0) * 0.32)) * step(v, 17.0);
  // the foam ball chasing up the tube
  let ball = smoothstep(-19.0, -26.0, x) * step(v, 18.5) * smoothstep(4.8, 6.0, v);
  // what earlier waves left behind, stretched up the face
  let openF = smoothstep(3.0, 12.0, x) * clamp(WARP[2].w - 1.0, 0.0, 1.0);
  let old = (0.21 + 0.05 * openF) * (1.0 - smoothstep(6.8 + 1.5 * openF, 9.6 + 6.5 * openF, v)) * (0.6 + 0.8 * smoothstep(0.4, 0.62, textureSampleLevel(nz, sr, labI * 0.017, 0.0).r)) * step(v, 18.0);
  let trail = smoothstep(26.0, 28.0, v) * smoothstep(-2.0, -22.0, x) * 0.62 * exp(-max(-P.z - 9.0, 0.0) / 26.0);
  let inthreads = max(max(max(fringe * 0.80, fall), crest), inner);
  let front = 9.6 + (-10.0 - x) * 0.09;
  let loose = smoothstep(-8.0, -15.0, x) * step(v, 17.0) * exp(-max(P.z - front, 0.0) / 3.2) * smoothstep(6.0, 9.0, P.z) * 0.85;
  // the wake of the board, carried back and up the face by the water it was cut into
  var wake = 0.0;
  var groove = 0.0;
  let wi = (track.x - labI.x) / ${TRACK.step.toFixed(3)};
  if (track.y > 0.5 && v < 18.0 && wi > -3.0 && wi < ${(TRACK.n - 2).toFixed(1)}) {
    let i0 = i32(max(floor(wi), 0.0));
    let k0 = textureLoad(trackT, vec2i(i0, 0), 0);
    let k1 = textureLoad(trackT, vec2i(i0 + 1, 0), 0);
    if (k0.x < 9000.0 && k1.x < 9000.0) {
      let tk = mix(k0, k1, fract(max(wi, 0.0)));
      let off = labI.y - tk.x + (textureSampleLevel(nz, sr, labI * vec2f(0.21, 0.21), 1.0).r - 0.5) * (0.10 + 0.5 * tk.y);
      let wide = 0.13 + 0.42 * tk.y + 0.10 * abs(tk.z);
      let live = smoothstep(-2.5, 1.0, wi) * exp(-tk.y / 0.9) * smoothstep(2.6, 1.6, tk.y);
      wake = live * exp(-off * off / (wide * wide)) * (0.80 + 0.5 * abs(tk.z));
      // the two small walls of water that run away from it
      let arm = abs(off) - 0.16 - 0.55 * tk.y;
      groove = live * arm / 0.10 * exp(-arm * arm / 0.02) * sign(off);
    }
  }
  var laced = max(max(max(splash * 0.9, old), max(trail, wake)), loose);
  // dolphins on the flat in front of the wave
  let visited = guests.z > 0.5 && v < 7.6 && P.z > 4.0 && P.z < 32.0;
  // their foam is carried a little way up the foot of the wave
  let touched = guests.z > 0.5 && v < 11.0 && P.z > 0.5 && P.z < 36.0;
  var stirred = vec4f(0.0);
  if (touched) { let uneven = P.xz + drift; stirred = guestSea(P, drift, textureSampleLevel(nz, sr, uneven * 0.16, 1.0).r * 0.75 + textureSampleLevel(nz, sr, uneven * 0.47, 1.0).g * 0.25, k.lace2.g * 0.5 + k.lace2.r * 0.5, guests.x, ga, gb, gf, gg, ra, rb); laced = max(laced, stirred.x); }

  // the thin edge breaks into holes and drops
  var solidness = 1.0;
  var rimmed = 0.0;
  let torn = k.threads * 0.55 + k.lace2.r * 0.25 + k.lace2.a * 0.2;
  if (x < 2.0 && x > -10.5) {
    // it comes down in fingers: every strand of water ends at its own height, and thins out to threads first
    let fx = P.x + drift.x + 0.05 * sin(away * 5.0 + P.x * 9.0);
    let f1 = vnoise(fx * 0.9);
    let f2 = vnoise(fx * 3.1 + 7.0);
    let f3 = vnoise(fx * 9.7 + 31.0);
    let f4 = vnoise(fx * 27.0 + 3.0);
    let finger = age * age * (0.75 * f1 * f1 + 0.75 * f2 * f2 + 0.75 * f3 * f3 + 0.65 * f4 * f4) + 0.05 * f3;
    let left = (away - finger) / (0.10 + 0.75 * age * age);
    // while the lip is still thick there is nothing to tear: a cut would open it
    let s0a = mix(3.0, left + (torn - 0.42) * 2.6, select(smoothstep(0.14, 0.36, age), smoothstep(0.75, 1.0, age), WARP[0].z < 0.6));
    solidness = smoothstep(-0.12, 0.12, s0a / max(fwidth(s0a) * 0.9, 0.12) * 0.12);
    // the water that hangs at the very edge is thick, round and full of air
    rimmed = exp(-max(s0a, 0.0) * 1.3) * smoothstep(0.02, 0.22, age);
    if (solidness < 0.02) { discard; }
  }

  let glassy = mix(1.0, mix(0.35, 1.25, smoothstep(0.36, 0.62, textureSampleLevel(nz, sr, labI * vec2f(0.071, 0.037) + 0.15, 1.0).r)), taut * step(v, 18.0));
  let lumpy = textureSampleLevel(silk, sr, labI * vec2f(0.23, 0.12) + 0.37, max(3.0, log2(max(length(gxI), length(gyI)) * 330.0))).xy * vec2f(0.05, 0.028) * taut * step(v, 18.0);
  var slope = k.slope * glassy + lumpy + vec2f(0.05, 0.22) * groove + stirred.yz;
  var N = normalize(Ng - ex * slope.x - ea * slope.y);
  var NoV = dot(N, V);
  // ripples hide the sides that face away: lean what is left toward the eye, gently, so no outline is drawn
  let seenV = 0.5 * (NoV + sqrt(NoV * NoV + 0.045));
  N = normalize(N + V * (seenV - NoV));
  NoV = clamp(dot(N, V), 0.03, 1.0);
  let foot2 = max(length(gxI), length(gyI));
  let rough = clamp(0.035 + foot2 * 0.35, 0.035, 0.30);

  let inWave = select(0.0, 1.0, x > -60.0 && x < 60.0 && P.z > -22.0 && P.z < 13.0);
  let here = fieldAt(field, sf, vec3f(P.x, c3.y, c3.z) + Ng * 0.28);

  var colour = vec3f(0.0);
  var shaded = 0.0;
  let solid = max(white, ball);
  colour = glow(here) * vec3f(0.42, 0.50, 0.52);
  if (solid < 0.97) {
    let F = 0.02 + 0.028 * taut + 0.98 * pow(1.0 - NoV, 5.0) / (1.0 + rough * 3.0);
    // what is seen through the skin bends with the broad shapes only; the fine ribs live on the surface
    let Nb = normalize(Ng - (ex * slope.x + ea * slope.y) * mix(1.0, 0.22, taut));
    let rd = refract(-V, normalize(Nb + V * max(0.12 - dot(Nb, V), 0.0)), 0.75);
    // water full of bubbles behind the foam
    let roof = smoothstep(11.0, 14.0, v) * (1.0 - smoothstep(18.0, 18.4, v)) * smoothstep(9.0, 2.0, x);
    let murk = (fringe + fall * 0.7 + splash) * 1.6 + laced * 0.7 + roof * 1.5;
    let base = vec3f(P.x, c3.y, c3.z);
    if (pod.x > 0.5 && inWave > 0.5) {
      // only the broad heave of the wall bends them, the fine ripples would shred their outline
      let sw = vec2f(1.0 / 7.0, 1.0 / 17.0);
      let broad = textureSampleLevel(silk, sr, labI * sw, 5.2).xy * sw * 0.055 + textureSampleLevel(silk, sr, labI * sw, 3.6).xy * sw * 0.009;
      // seen along the wall every ripple counts for more, so there they are allowed less
      let calm = clamp(dot(Ng, V) * 1.5, 0.15, 1.0) * 0.8;
      let Np = normalize(Ng - (ex * broad.x + ea * broad.y) * calm * 1.2);
      let rp = refract(-V, normalize(Np + V * max(0.12 - dot(Np, V), 0.0)), 0.75);
      POD = podAt(base, rp, cam, 0.0, pod.x, pc0, pc1, vp, podT, ps);
    }
    var veil = POD.w;
    if (visited) {
      let flat0 = refract(-V, vec3f(0.0, 1.0, 0.0), 0.75);
      let Np = normalize(vec3f(-slope.x * 0.30, 1.0, -slope.y * 0.30));
      POD = guestUnder(P, refract(-V, normalize(Np + V * max(0.05 - dot(Np, V), 0.0)), 0.75) - flat0, guests, ga, gb, -flat0.y, vp, podT, ps);
      veil = 0.0;
    }
    if (WARP[0].z < 0.6) { SHAFTS = vec2f(0.10, 3.4); } else if (pod.x > 0.5) { SHAFTS = vec2f(0.52, 2.2); }
    var under = body(select(P, base, inWave > 0.5), rd, clamp(log2(foot2 * 30.0), 0.0, 5.0), steps, drift, time, inWave, field, sf, cau, nz, sr, dome, ssky, murk);
    if (visited) {
      if (inWave < 0.5 && POD.w > 0.0) {
        let sca = vec3f(0.0235, 0.034, 0.0335) * cloudy(P) + vec3f(0.0008, 0.0050, 0.0150);
        let ext = KABS + sca * 0.75;
        let eq = exp(-ext * POD.z);
        let fq = fieldAt(field, sf, P + rd * POD.z);
        let lit = SUNWHITE * sunThrough(fq);
        under = mix(under, (lit * phaseOf(dot(rd, SUN)) + SKYAMB * fq.b) * sca / ext * (1.0 - eq) + eq * (POD.x * lit + POD.y * (SKYAMB * fq.b * 0.9 + lit * vec3f(0.20, 0.42, 0.44))), POD.w);
      }
      shaded = guestRay(P, SUN, guests.x, 0.05, ga, gb, gf, gg);
      under *= 1.0 - 0.45 * shaded;
    }
    // the sun itself, a soft bright place behind the wall
    let toSun = max(dot(refract(-V, normalize(Ng + V * max(0.12 - dot(Ng, V), 0.0)), 0.75), SUN), 0.0);
    under += SUNCOL * vec3f(0.30, 0.86, 0.82) * (pow(toSun, 9.0) * 0.035 + pow(toSun, 40.0) * 0.07) * exp(-here.g * 0.35) * taut * inWave * (1.0 - 0.80 * POD.w) * step(v, 18.0);
    var R = reflect(-V, N);
    // a ripple tilted right over would mirror the water at its own foot: lift the ray clear of the skin
    let low = dot(R, Ng);
    R = normalize(R + Ng * max(0.14 - low, 0.0));
    var refl = mirrored(P + Ng * 0.1, R, select(bounces, max(bounces / 2, 3), dist > 32.0), rough, field, sf, dome, ssky);
    if (visited) { refl = mix(refl, vec3f(0.17, 0.24, 0.26) * SKYAMB, 0.9 * guestRay(P, R, guests.x, 0.03, ga, gb, gf, gg)); }
    // inside the tube the sky arrives through green water: no violet in what the wall mirrors
    refl = mix(refl, dot(refl, vec3f(0.25, 0.6, 0.15)) * vec3f(0.62, 1.05, 1.12), 0.75 * taut * (1.0 - smoothstep(16.0, 18.5, v)));
    // each rib has a side that gathers the light and a side that sheds it
    let patchy = textureSampleLevel(nz, sr, mix(labI, labO, step(0.5, outer)) * vec2f(0.043, 0.016) + 0.3, 1.0).g;
    let gather = (slope.x * 1.0 - slope.y * 0.5) * taut * mix(0.25, 1.15, smoothstep(0.35, 0.66, patchy));
    under *= 1.0 + 0.26 * gather / (0.55 + abs(gather));
    colour = mix(under, refl, select(clamp(F, 0.0, 1.0), 0.0, without == 1.0));
    if (taut > 0.01 && v < 18.5) {
      let rg = refract(-V, normalize(N + V * max(0.12 - NoV, 0.0)), 0.75);
      let mg = max(dot(rg, SUN), 0.0);
      // two layers whose periods never meet, so that nothing repeats along the crest
      let q1 = vec2f(labI.x * 0.93 + labI.y * 0.21, labI.y * 0.47 - labI.x * 0.33);
      let q2 = vec2f(labI.x * 1.61 - labI.y * 0.37, labI.y * 0.71 + labI.x * 0.52);
      let speck = clamp(0.5 + (textureSampleGrad(nz, sr, q1 + time * 0.05, gxI * 1.0, gyI * 0.6).g + textureSampleGrad(nz, sr, q2 - time * 0.04, gxI * 1.7, gyI * 0.8).g - 1.0) * 0.75, 0.0, 1.0);
      colour += SUNCOL * vec3f(0.80, 1.0, 0.97) * exp(-KSUN * here.g * 0.8) * (pow(mg, 420.0) * 3.0 * smoothstep(0.35, 0.65, speck) + pow(mg, 60.0) * 4.0 * pow(clamp(speck * 1.5, 0.0, 1.0), 14.0)) * taut;
    }
    let H = normalize(V + SUN);
    let Fh = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    let spec = min(ggx(max(dot(N, H), 0.0), rough) * Fh * 0.25 / max(NoV, 0.12), 22.0);
    if (without != 2.0) { colour += SUNCOL * (1.1 * spec * smoothstep(0.0, 0.1, dot(N, SUN)) + 1.6 * (1.0 - smoothstep(7.5, 10.0, v) * step(v, 24.0)) * glitter(c2.xy, gxI, gyI, max(dot(N, H), 0.0), NoV, Fh, time, nz, sr)) * exp(-here.g * 0.9) * (1.0 - shaded); }
    BARE = veil;
  }

  // --- foam on top ---
  let threadsLevel = 1.0 - inthreads;
  let tp = k.threads * 0.86 + k.lace2.r * 0.04 + k.lace2.a * 0.10;
  let cThreads = smoothstep(threadsLevel - 0.26, threadsLevel + 0.36, tp) * smoothstep(0.02, 0.14, inthreads);
  let lp = k.lace.r * 0.62 + k.lace2.r * 0.24 + k.lace.g * 0.12;
  let lacedLevel = 1.02 - laced;
  let cLace = smoothstep(lacedLevel - 0.02, lacedLevel + 0.15, lp) * smoothstep(0.03, 0.14, laced);
  let lines = k.rib * taut * (1.0 - white) * (0.35 + 0.65 * smoothstep(24.0, 5.0, dist)) * smoothstep(40.0, 10.0, x);
  let foot2o = max(length(gxO), length(gyO));
  var cover = max(max(cThreads * 0.92, cLace * 0.95), lines * 0.42 * min(glassy, 1.0));
  // foam up close is bubbles and holes, not a drawn line; and it stays off what swims behind the glass
  let holes = textureSampleGrad(froth, sr, labI * 1.9 + 0.7, gxI * 1.9, gyI * 1.9);
  let near1 = smoothstep(14.0, 4.0, dist) * step(v, 18.0);
  cover *= mix(1.0, smoothstep(0.24, 0.52, holes.r * 0.6 + holes.g * 0.5), near1 * 0.85) * (1.0 - 0.94 * BARE);
  // both skins of the lip whiten where they meet, so that neither shows through the other
  cover = max(cover, 0.88 * exp(-pow(away / (0.12 + 0.55 * k.lace2.g * k.lace.r + 0.30 * k.threads), 2.0)) * smoothstep(0.18, 0.55, k.threads * 0.6 + k.lace2.r * 0.5) * smoothstep(10.0, 3.5, x) * smoothstep(-8.0, -1.0, x) * smoothstep(12.0, 14.0, v) * (1.0 - smoothstep(23.0, 24.5, v)) * (0.72 + 0.28 * smoothstep(0.3, 0.6, k.lace2.g)));
  // the far wave is seen from under its lip, where the two skins cross: there the crest is simply white
  if (WARP[0].z < 0.6) { cover = max(cover, smoothstep(1.5, 0.5, away + 0.7 * k.lace2.g) * smoothstep(12.0, 14.0, v) * (1.0 - smoothstep(23.0, 24.5, v)) * smoothstep(0.02, 0.16, age)); }
  cover = max(cover, rimmed * (0.45 + 0.5 * smoothstep(0.3, 0.6, k.lace2.g)));
  let sp = k.lace.g * 0.35 + k.lace2.g * 0.25 + k.lace2.r * 0.25 + k.lace2.a * 0.3;
  let cSolid = smoothstep(1.02 - solid * 1.1, 1.22 - solid * 1.1, sp + 0.16);
  var gaps = 1.0;
  var knit = 0.5;
  if (white > 0.2) {
    // laid on in space rather than along the sheet, which is crumpled here, and sliding down the front as it tumbles
    let w = vec3f(labO.x, P.y + time * 1.7, P.z + drift.y * 0.5);
    let bend = (textureSampleLevel(nz, sr, w.xy * 0.05, 2.0).rg - 0.5) * 1.6;
    let front = clamp(abs(Ng.z) * 1.6, 0.0, 1.0);
    let ua = mix(w.xz, vec2f(w.x, w.y * 0.8), step(0.45, front)) + bend;
    let na = textureSampleLevel(froth, sr, ua * 0.095, clamp(log2(foot2o * 97.0), 0.0, 6.0)).r;
    let nb = textureSampleLevel(froth, sr, ua.yx * 0.27 + 0.3, clamp(log2(foot2o * 276.0), 0.0, 6.0)).r;
    let puff = textureSampleLevel(nz, sr, ua * 0.021 + 0.6, 2.0).r;
    knit = na * 0.60 + nb * 0.52;
    let young = smoothstep(-34.0, -12.0, x);
    gaps = smoothstep(0.27, 0.47, knit + (puff - 0.5) * 0.9 + 0.13 * young);
  }
  cover = max(cover, cSolid * mix(1.0, gaps, smoothstep(0.3, 0.8, white)));
  let touch = round1(P, board, bF, bS, k.lace2.g, time);
  colour *= 1.0 - touch.y;
  cover = max(cover, max(touch.x * 0.85, stirred.w * 0.42));
  if (without == 3.0) { cover = 0.0; }
  if (cover > 0.003) {
    var Nf = normalize(Ng - ex * slope.x * 0.6 - ea * slope.y * 0.6);
    var hollow = 0.8;
    let q = vec3f(c2.x, P.y, P.z + drift.y * 0.5);
    if (white > 0.02) {
      let e = 0.14;
      let b0 = billow(q, time, shape, s3);
      let g = vec3f(billow(q + vec3f(e, 0.0, 0.0), time, shape, s3), billow(q + vec3f(0.0, e, 0.0), time, shape, s3), billow(q + vec3f(0.0, 0.0, e), time, shape, s3)) - b0;
      let gr = g / e * white;
      Nf = normalize(Ng - (gr - Ng * dot(gr, Ng)) * 0.75);
      hollow = clamp(0.52 + b0 * 0.85 + (knit - 0.42) * 1.1, 0.0, 1.0);
    }
    // froth: small lumps on the big ones
    let fg = 0.09;
    let b1 = textureSampleLevel(froth, sr, q.xz * 0.21 + q.y * 0.13, 1.0);
    let b2 = textureSampleLevel(froth, sr, (q.xz + vec2f(fg, 0.0)) * 0.21 + q.y * 0.13, 1.0);
    let b3 = textureSampleLevel(froth, sr, (q.xz + vec2f(0.0, fg)) * 0.21 + q.y * 0.13, 1.0);
    let lump = vec2f((b2.g + b2.r * 0.5 + b2.b * 0.3) - (b1.g + b1.r * 0.5 + b1.b * 0.3), (b3.g + b3.r * 0.5 + b3.b * 0.3) - (b1.g + b1.r * 0.5 + b1.b * 0.3)) * (1.0 - smoothstep(20.0, 120.0, dist));
    Nf = normalize(Nf - vec3f(lump.x, 0.0, lump.y) * 1.1);
    // foam scatters the light on from lump to lump, so little of it is stained by the water it came through
    let fl = vec4f(here.r, here.g * mix(1.0, 0.30, max(white, solid)), here.b, here.a);
    var lit = foamLight(Nf, V, fl, clamp(hollow * (0.72 + 0.36 * b1.g + 0.14 * (k.lace2.b - 0.4)), 0.0, 1.0));
    // the glow of the water behind it comes through as well
    lit += (colour * 0.35 + glow(here) * 0.5) * (1.0 - 0.85 * max(white, solid));
    // thin foam lets the water show through it
    colour = mix(colour, colour * 0.7 + lit * vec3f(0.16, 0.27, 0.28), clamp(max(inthreads, laced) * 0.55 - cover * 0.3, 0.0, 0.5) * mix(1.0, smoothstep(0.24, 0.52, holes.r * 0.6 + holes.g * 0.5), near1 * 0.8) * (1.0 - 0.94 * BARE));
    colour = mix(colour, lit, cover);
  }
  colour = aerial(colour, cam, P);
  return vec4f(max(colour, vec3f(0.0)), solidness);
}
// foam pushed up round the board, and the shade under its edge: x foam, y shade
fn round1(P: vec3f, board: vec4f, F: vec3f, S: vec3f, lace: f32, time: f32) -> vec2f {
  let q = P - board.xyz;
  if (board.w < 0.5 || dot(q, q) > 9.0) { return vec2f(0.0); }
  let a = dot(q, F);
  let b = abs(dot(q, S));
  let half = 0.245 * sqrt(max(1.0 - pow(abs(a) / 0.97, 2.4), 0.0));
  let off = max(b - half, 0.0) + max(abs(a) - 0.97, 0.0);
  // water parts at the nose and runs back along both rails, wider the further back
  let spread = clamp((0.80 - a) * 0.16, 0.0, 0.30);
  let wave = exp(-pow((b - half - spread) / (0.035 + spread * 0.45), 2.0)) * smoothstep(0.95, 0.70, a) * smoothstep(-2.3, -0.6, a);
  let edge = exp(-off / 0.045) * smoothstep(1.0, 0.8, abs(a));
  let broken = smoothstep(0.30, 0.62, lace + 0.12 * sin(a * 23.0 + time * 31.0));
  return vec2f(clamp((wave * 0.85 + edge * 0.7) * mix(0.35, 1.0, broken), 0.0, 1.0), 0.55 * exp(-off / 0.11));
}
`, [waterLib, billowLib, guestLib]);

const seaBase = wgslFn(/* wgsl */`
fn seaBase(a: vec3f, cam: vec3f, yaw: f32, arc: f32) -> vec2f {
  let ang = yaw + a.x * arc;
  return cam.xz + vec2f(sin(ang), -cos(ang)) * a.z;
}
`);
const seaVertex = wgslFn(/* wgsl */`
fn seaVertex(base: vec2f, a: vec3f, board: vec4f, d0: texture_2d<f32>, d1: texture_2d<f32>, d2: texture_2d<f32>, s: sampler, L: vec3f, amp: vec3f, drift: vec2f, N: f32) -> vec3f {
  let spacing = max(a.y, 0.001);
  let lab = base + drift;
  let bq = base - board.xz;
  let calm = 1.0 - board.w * exp(-dot(bq, bq) / 3.5);
  var p = vec3f(base.x, 0.0, base.y);
  p += textureSampleLevel(d0, s, lab / L.x, max(log2(spacing / (L.x / N)) + 0.3, 0.0)).xyz * amp.x * calm;
  p += textureSampleLevel(d1, s, lab / L.y, max(log2(spacing / (L.y / N)) + 0.3, 0.0)).xyz * amp.y * calm;
  p += textureSampleLevel(d2, s, lab / L.z, max(log2(spacing / (L.z / N)) + 0.3, 0.0)).xyz * calm * amp.z * smoothstep(2.0, 0.5, spacing);
  return p;
}
`);
const seaFrag = wgslFn(/* wgsl */`
fn seaFrag(P: vec3f, board: vec4f, bF: vec3f, bS: vec3f, warp: mat4x4f, base: vec2f, cam: vec3f, time: f32, drift: vec2f, L: vec3f, amp: vec3f, zs: vec2f,
    s0: texture_2d<f32>, s1: texture_2d<f32>, s2: texture_2d<f32>, foamT: texture_2d<f32>, silk: texture_2d<f32>, froth: texture_2d<f32>, cau: texture_2d<f32>, nz: texture_2d<f32>, sr: sampler,
    field: texture_3d<f32>, sf: sampler, dome: texture_2d<f32>, ssky: sampler) -> vec4f {
  WARP = warp;
  let px = phase(P.x);
  let lab = base + drift;
  let gx = dpdx(lab);
  let gy = dpdy(lab);
  // the breaking wave brings its own water; the sea runs on a little way under its front edge, so no gap opens between ripples
  if (base.x > ${EDGE.x0.toFixed(1)} && base.x < ${EDGE.x1.toFixed(1)} && base.y > zs.x && base.y < zs.y - 0.3) { discard; }
  let toEye = cam - P;
  let dist = length(toEye);
  let V = toEye / dist;
  let k = skinAt(lab, gx, gy, L, amp, 0.0, time, s0, s1, s2, silk, froth, sr);
  var N = normalize(vec3f(-k.slope.x, 1.0, -k.slope.y));
  var NoV = dot(N, V);
  let seenV = 0.5 * (NoV + sqrt(NoV * NoV + 0.03));
  N = normalize(N + V * (seenV - NoV));
  NoV = clamp(dot(N, V), 0.02, 1.0);
  let foot = max(length(gx), length(gy));
  let rough = clamp(0.04 + foot * 0.2 + 0.1 * smoothstep(60.0, 900.0, dist), 0.04, 0.34);
  let F = 0.02 + 0.98 * pow(1.0 - NoV, 5.0) / (1.0 + rough * 5.0);
  let under = body(P, refract(-V, N, 0.75), clamp(log2(foot * 30.0), 0.0, 5.0), 4, drift, time, 0.0, field, sf, cau, nz, sr, dome, ssky, 0.0);
  var R = reflect(-V, N);
  let refl = skyIn(R, 0.02 + 0.12 * smoothstep(100.0, 900.0, dist), rough, dome, ssky);
  var colour = mix(under, refl, F);
  let H = normalize(V + SUN);
  let Fh = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  colour += SUNCOL * (1.1 * min(ggx(max(dot(N, H), 0.0), rough) * Fh * 0.25 / max(NoV, 0.1), 16.0) + 1.6 * glitter(lab, gx, gy, max(dot(N, H), 0.0), NoV, Fh, time, nz, sr));
  // whitecaps, and the lace the last wave left over the reef
  let f0 = textureSample(foamT, sr, lab / L.x).r;
  let patchy = textureSampleLevel(nz, sr, lab * 0.0061, 0.0).r;
  let reef = smoothstep(-160.0, -30.0, P.z) * (1.0 - smoothstep(70.0, 210.0, P.z)) * (1.0 - smoothstep(60.0, 190.0, P.x));
  let front = 9.6 + (-10.0 - px) * 0.09;
  let loose = smoothstep(-8.0, -15.0, px) * smoothstep(-170.0, -80.0, px) * exp(-max(P.z - front, 0.0) / 3.2) * smoothstep(5.0, 9.0, P.z) * 0.85;
  let foam = loose + clamp((0.30 - f0) * 1.1, 0.0, 0.5) + reef * 0.46 * smoothstep(0.50, 0.68, patchy);
  let lp = k.lace.r * 0.62 + k.lace2.r * 0.24 + k.lace.g * 0.12;
  let cover = smoothstep(0.97 - foam, 1.2 - foam, lp) * smoothstep(0.03, 0.14, foam);
  colour = mix(colour, foamLight(normalize(mix(N, vec3f(0.0, 1.0, 0.0), 0.5)), V, vec4f(1.0, 0.0, 1.0, 0.0), 0.8), cover * 0.9);
  let touch = round0(P, board, bF, bS, k.lace2.g, time);
  colour = mix(colour * (1.0 - touch.y), foamLight(vec3f(0.0, 1.0, 0.0), V, vec4f(1.0, 0.0, 1.0, 0.0), 0.85), touch.x * 0.85);
  return vec4f(max(aerial(colour, cam, P), vec3f(0.0)), 1.0);
}
// foam pushed up round the board, and the shade under its edge: x foam, y shade
fn round0(P: vec3f, board: vec4f, F: vec3f, S: vec3f, lace: f32, time: f32) -> vec2f {
  let q = P - board.xyz;
  if (board.w < 0.5 || dot(q, q) > 9.0) { return vec2f(0.0); }
  let a = dot(q, F);
  let b = abs(dot(q, S));
  let half = 0.245 * sqrt(max(1.0 - pow(abs(a) / 0.97, 2.4), 0.0));
  let off = max(b - half, 0.0) + max(abs(a) - 0.97, 0.0);
  // water parts at the nose and runs back along both rails, wider the further back
  let spread = clamp((0.80 - a) * 0.16, 0.0, 0.30);
  let wave = exp(-pow((b - half - spread) / (0.035 + spread * 0.45), 2.0)) * smoothstep(0.95, 0.70, a) * smoothstep(-2.3, -0.6, a);
  let edge = exp(-off / 0.045) * smoothstep(1.0, 0.8, abs(a));
  let broken = smoothstep(0.30, 0.62, lace + 0.12 * sin(a * 23.0 + time * 31.0));
  return vec2f(clamp((wave * 0.85 + edge * 0.7) * mix(0.35, 1.0, broken), 0.0, 1.0), 0.55 * exp(-off / 0.11));
}
`, [waterLib]);

function sheetGeometry({ NV, xs }) {
  const NX = xs.length;
  const pos = new Float32Array(NV * NX * 3);
  let o = 0;
  for (let i = 0; i < NX; i++) for (let j = 0; j < NV; j++) { pos[o++] = j; pos[o++] = i; pos[o++] = xs[i]; }
  const index = new Uint32Array((NV - 1) * (NX - 1) * 6);
  o = 0;
  for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NV - 1; j++) {
    const a = i * NV + j, b = a + NV;
    index[o++] = a; index[o++] = b; index[o++] = a + 1; index[o++] = a + 1; index[o++] = b; index[o++] = b + 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

function fanGeometry(rings, segments) {
  const pos = new Float32Array((rings + 1) * (segments + 1) * 3);
  // dense under the camera, stretching out to the horizon
  const radius = (i) => { const f = i / rings; return 0.6 + 26 * f + Math.expm1(f * f * 6.4 + f * 3.4) * 1.55; };
  let o = 0;
  for (let i = 0; i <= rings; i++) {
    const r = i === 0 ? 0.05 : radius(i), spacing = radius(Math.min(rings, i + 1)) - radius(Math.max(0, i - 1));
    for (let j = 0; j <= segments; j++) { pos[o++] = j / segments - 0.5; pos[o++] = spacing * 0.5; pos[o++] = r; }
  }
  const index = new Uint32Array(rings * segments * 6);
  o = 0;
  for (let i = 0; i < rings; i++) for (let j = 0; j < segments; j++) {
    const a = i * (segments + 1) + j, b = a + segments + 1;
    index.set([a, a + 1, b, a + 1, b + 1, b], o);
    o += 6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

export class Water {
  constructor({ sheet, field, sim, sky, shape, silk, froth, caustics, noise2D, pod }) {
    const podT = texture(pod);
    const a = attribute('position', 'vec3');
    const L = uniform(sim.sizes);
    const d0 = texture(sim.disp[0]), d1 = texture(sim.disp[1]), d2 = texture(sim.disp[2]);
    const s0 = texture(sim.slope[0]), dome = texture(sky.texture), nz = texture(noise2D), field3 = texture3D(field), shape3 = texture3D(shape);
    const common = {
      cam: U.camPos, time: U.time, drift: U.drift, warp: U.warp, L, amp: U.waveAmp,
      s0, s1: texture(sim.slope[1]), s2: texture(sim.slope[2]), silk: texture(silk), froth: texture(froth), cau: texture(caustics), nz, sr: sampler(s0),
      field: field3, sf: sampler(field3), dome, ssky: sampler(dome),
    };

    // v of every column, and in a second row the columns of the lip's edge and of the two places its raggedness starts
    const vt = new Float32Array(sheet.NV * 2 * 4);
    for (let j = 0; j < sheet.NV; j++) vt[j * 4] = sheet.vs[j];
    const column = (v) => sheet.vs.findIndex((q) => q >= v);
    [18, 18, column(12.5), column(23.5)].forEach((q, i) => { vt[(sheet.NV + i) * 4] = q; });
    const vTex = new THREE.DataTexture(vt, sheet.NV, 2, THREE.RGBAFormat, THREE.FloatType);
    vTex.needsUpdate = true;

    const m = sheetVertex({
      a, warp: U.warp, rows: texture(sheet.rows), posT: texture(sheet.pos), nrmT: texture(sheet.nrm), nv: sheet.NV, vs: texture(vTex), d0, d1, d2, sr: sampler(d0), nz, L, amp: U.waveAmp,
      drift: U.drift, time: U.time, shape: shape3, s3: sampler(shape3), board: U.board,
    }).toVar();
    const c = [0, 1, 2, 3].map((i) => col(i)({ m }));
    const mat = new THREE.NodeMaterial();
    mat.side = THREE.DoubleSide;
    mat.alphaToCoverage = true;
    mat.positionNode = vec3(c[0].xyz);
    mat.fragmentNode = sheetFrag({
      P: positionWorld, board: U.board, bF: U.boardF, bS: U.boardS, c0: varying(c[0], 'vC0'), c1: varying(c[1], 'vC1'), c2: varying(c[2], 'vC2'), c3: varying(c[3], 'vC3'),
      ...common, steps: config.march, bounces: config.mirror, without: U.without, shape: shape3, s3: sampler(shape3), track: U.track, trackT: texture(trackTexture), pod: U.pod, pc0: U.podA, pc1: U.podB, vp: U.viewProj, podT, ps: sampler(podT),
      guests: U.guests, ga: U.guestA, gb: U.guestB, gf: U.guestF, gg: U.guestG, ra: U.ringA, rb: U.ringB,
    });
    this.wave = new THREE.Mesh(sheetGeometry(sheet), mat);
    this.wave.frustumCulled = false;
    this.wave.renderOrder = 4;

    this.yaw = uniform(0);
    this.arc = uniform(Math.PI * 2);
    const base = seaBase({ a, cam: U.camPos, yaw: this.yaw, arc: this.arc });
    const p = sheet.posData, last = (sheet.NV - 1) * 4;
    const sea = new THREE.NodeMaterial();
    sea.side = THREE.DoubleSide;
    sea.positionNode = seaVertex({ board: U.board, base, a, d0, d1, d2, s: sampler(d0), L, amp: U.waveAmp, drift: U.drift, N: sim.N });
    sea.fragmentNode = seaFrag({ P: positionWorld, board: U.board, bF: U.boardF, bS: U.boardS, base: varying(base, 'vBase'), ...common, zs: uniform(new THREE.Vector2(p[last], p[0])), foamT: sim.foamNode });
    this.sea = new THREE.Mesh(fanGeometry(config.oceanRings, config.oceanSegments), sea);
    this.sea.frustumCulled = false;
    this.sea.renderOrder = 5;
    this.forward = new THREE.Vector3();
  }

  /** Aim the fan of open sea where the camera looks; widen it to a full circle when looking down. */
  update(camera) {
    camera.getWorldDirection(this.forward);
    const full = this.forward.y < -0.5 || Math.hypot(this.forward.x, this.forward.z) < 0.3;
    this.arc.value = full ? Math.PI * 2 : Math.PI * 1.3;
    this.yaw.value = Math.atan2(this.forward.x, -this.forward.z);
  }
}
