// The dolphins of the open water, drawn: their bodies in sun and air, the same bodies under water (into the buffer the
// sea looks up along the bent ray), and everything the water does round them. Only a ride has them; the film never does.
import * as THREE from 'three/webgpu';
import { wgslFn, attribute, uniform, uniformArray, instanceIndex, varying, vec3, float, int, texture, texture3D, sampler } from 'three/tsl';
import { U } from '../core/uniforms.js';
import { config } from '../config.js';
import { fieldLib } from '../wave/water.js';
import { swim, skinLib } from './dolphins.js';
import { TEAM, EVENTS, RINGS } from './sea-pod.js';

const swellLib = wgslFn(/* wgsl */`
fn swellAnchor() -> f32 { return 0.0; }
// the broad chop at a place over the ground; ripples shorter than the animal do not lift it
fn swell(lab: vec2f, d0: texture_2d<f32>, d1: texture_2d<f32>, s: sampler, L: vec3f, amp: vec3f) -> f32 {
  return textureSampleLevel(d0, s, lab / L.x, 1.5).y * amp.x + textureSampleLevel(d1, s, lab / L.y, 3.5).y * amp.y;
}
`);

const swimOut = wgslFn(/* wgsl */`
fn swimOut(p0: vec3f, n0: vec3f, part: vec4f, m: mat4x4f, how: vec4f, more: vec4f, ends: vec4f, id: f32, first: f32,
    d0: texture_2d<f32>, d1: texture_2d<f32>, s: sampler, L: vec3f, amp: vec3f) -> mat4x4f {
  // more: how far the back is bent over, the calm height of the sea here, how far through the leap, size
  let still = mat4x4f(vec4f(1.0, 0.0, 0.0, 0.0), vec4f(0.0, 1.0, 0.0, 0.0), vec4f(0.0, 0.0, 1.0, 0.0), vec4f(0.0, 0.0, 0.0, 1.0));
  let q = swim(p0, n0, part, still, how, id);
  var p = q[0].xyz;
  var n = q[1].xyz;
  // the spine bends along an arc: tail stock most, rib cage least
  let k = more.x * (1.0 + 0.55 * smoothstep(0.2, -0.9, p.x));
  if (abs(k) > 0.001) {
    let a = clamp(p.x, -1.3, 1.2) * k;
    let c = cos(a);
    let sn = sin(a);
    p = vec3f(sn / k + p.y * sn, (c - 1.0) / k + p.y * c, p.z);
    n = vec3f(n.x * c + n.y * sn, n.y * c - n.x * sn, n.z);
  }
  let up = mix(swell(ends.xy, d0, d1, s, L, amp), swell(ends.zw, d0, d1, s, L, amp), more.z);
  let W = (m * vec4f(p, 1.0)).xyz + vec3f(0.0, up, 0.0);
  let N = normalize((m * vec4f(n, 0.0)).xyz);
  return mat4x4f(vec4f(W, more.y + up), vec4f(N, first + id), vec4f(p0, first + id), part);
}
`, [swim, swellLib]);
// Where the eye sees a point that lies under a flat sheet of water: on the surface, at the place its bent light comes out.
// Kept a little behind it, the deeper the further, so that near things still cover far ones.
const seenThrough = wgslFn(/* wgsl */`
fn seenThrough(W: vec4f, cam: vec3f) -> vec3f {
  let h = W.w - W.y;
  let H = cam.y - W.w;
  if (h <= 0.0 || H < 0.05) { return W.xyz; }
  let to = W.xz - cam.xz;
  let d = max(length(to), 1e-3);
  var a = 0.0;
  var b = d;
  for (var i = 0; i < 14; i++) {
    let s = 0.5 * (a + b);
    if (s / sqrt(s * s + H * H) > 1.33 * (d - s) / sqrt((d - s) * (d - s) + h * h)) { b = s; } else { a = s; }
  }
  let s = 0.5 * (a + b);
  let S = vec3f(cam.x + to.x / d * s, W.w, cam.z + to.y / d * s);
  return cam + (S - cam) * (1.0 + 0.04 * h + 0.002 * (d - s));
}
`);
const col = (i) => wgslFn(`fn outCol${i}(m: mat4x4f) -> vec4f { return m[${i}]; }`);

const underFrag = wgslFn(/* wgsl */`
fn underFrag(W: vec4f, N0: vec3f, p: vec4f, part: vec4f, time: f32, drift: vec2f, nz: texture_2d<f32>, cau: texture_2d<f32>, s: sampler) -> vec4f {
  // what is above the water is not seen through it
  if (W.y > W.w + 0.02) { discard; }
  // from above it is the dark back that shows, with the nets of light running over it
  let N = normalize(N0);
  let a = mix(hide(p.xyz, part, nz, s).x, 0.10, 0.75 * max(smoothstep(-0.1, 0.5, N.y), smoothstep(-0.35, -0.8, p.x)));
  let q = W.xz - SUN.xz / SUN.y * W.y + drift;
  let c1 = textureSampleLevel(cau, s, q * 0.23 + vec2f(time * 0.05, time * 0.03), 1.0).r;
  let c2 = textureSampleLevel(cau, s, q * 0.17 - vec2f(time * 0.04, -time * 0.05) + 0.4, 1.0).r;
  let nets = 0.45 + 1.1 * min(c1, c2) + 0.35 * c1 * c2;
  let sun = a * smoothstep(-0.12, 1.0, dot(N, SUN)) * 0.95 * nets;
  return vec4f(sun, a * (0.55 + 0.40 * N.y), round(p.w) + 1.0, 1.0);
}
`, [fieldLib, skinLib]);

const airFrag = wgslFn(/* wgsl */`
fn airFrag(W: vec4f, N0: vec3f, p: vec4f, part: vec4f, cam: vec3f, warp: mat4x4f, time: f32, nz: texture_2d<f32>, froth: texture_2d<f32>, s: sampler, field: texture_3d<f32>, sf: sampler) -> vec4f {
  WARP = warp;
  let V = normalize(cam - W.xyz);
  let dist = length(cam - W.xyz);
  var N = normalize(N0);
  if (dot(N, V) < 0.0 && part.x > 0.5) { N = -N; }
  let over = W.y - W.w;
  // a skin of water still runs off it, back along the body and down: it bends the light, it does not colour it
  let fine = clamp(1.0 - dist / 30.0, 0.0, 1.0);
  let run = vec2f(p.x * 0.55 + time * 0.55, p.y * 1.3 + p.z * 0.9 + p.w * 0.37);
  let e = 0.012;
  let h0 = textureSample(nz, s, run).r;
  let hx = textureSample(nz, s, run + vec2f(e, 0.0)).r - h0;
  let hy = textureSample(nz, s, run + vec2f(0.0, e)).r - h0;
  let T = normalize(cross(N, vec3f(0.0, 1.0, 0.02)));
  let B = cross(T, N);
  let Nw = normalize(N + (T * hx + B * hy) * 1.1 * fine);
  // back mid grey, flank lighter, belly pale: the skin as it looks dry of shadow
  let h = hide(p.xyz, part, nz, s);
  let a = (0.055 + h.x * 0.88) * mix(vec3f(0.97, 1.0, 1.06), vec3f(1.01, 1.0, 0.98), smoothstep(0.12, 0.5, h.x));
  let f = fieldAt(field, sf, W.xyz + N * 0.1);
  let sun = SUNWHITE * sunThrough(f);
  let ndl = dot(N, SUN);
  // skin lets a little light round the edge of the shade
  let wrap = max((ndl + 0.12) / 1.12, 0.0);
  let thin = select(0.45 * max(-ndl, 0.0) * smoothstep(0.0, 0.7, part.y), 0.0, part.x < 0.5);
  // above it the blue sky, below it the bright lagoon, brighter the nearer it is
  let up = 0.5 + 0.5 * N.y;
  let low = 1.0 / (1.0 + max(over, 0.0) * 0.16);
  let sky = SKYAMB * (0.42 + 0.68 * up);
  let sea = vec3f(0.24, 0.58, 0.60) * (1.0 - up) * low;
  var c = a * (sun * (wrap + thin) + sky + sea);
  // wet: the sky in it, and the sun, broad on the skin and sharp in the drops
  let NoV = max(dot(Nw, V), 0.0);
  let fr = 0.028 + select(0.10, 0.62, part.x < 0.5) * pow(1.0 - NoV, 5.0);
  let R0 = reflect(-V, Nw);
  let seen = mix(vec3f(0.07, 0.30, 0.36), atmos(normalize(vec3f(R0.x, max(R0.y, 0.03), R0.z))), smoothstep(-0.12, 0.14, R0.y));
  let H = normalize(V + SUN);
  let NoH = max(dot(Nw, H), 0.0);
  let gl = pow(NoH, 26.0) * 0.12 + pow(NoH, 110.0) * 0.55 + pow(NoH, 700.0) * 5.0;
  let bead = textureSample(nz, s, vec2f(p.x * 5.1 + time * 0.8, p.y * 5.9 + p.z * 4.1)).g;
  let beads = smoothstep(0.70, 0.86, bead) * fine * (0.10 + 1.6 * pow(max(dot(N, H), 0.0), 9.0));
  c = c * (1.0 - fr) + seen * fr + sun * (gl + beads * 0.55) * smoothstep(-0.05, 0.15, ndl);
  // where it cuts the surface the water stands up white against it
  let fl = textureSample(froth, s, vec2f(p.x * 0.55 + time * 0.9, p.y * 0.7 + p.z * 0.5)).r;
  let collar = smoothstep(0.05, 0.0, over - fl * 0.07) * smoothstep(-0.2, -0.02, over) * smoothstep(0.30, 0.55, fl);
  c = mix(c, vec3f(0.90, 0.94, 0.96) * (sun * 0.62 + SKYAMB * 0.7), collar * 0.22);
  return vec4f(aerial(c, cam, W.xyz), 1.0);
}
`, [fieldLib, skinLib]);

const PER = Math.max(80, Math.round(760 * config.spray));

const thrown = wgslFn(/* wgsl */`
fn thrown(corner: vec3f, idx: f32, A: vec4f, B: vec4f, C: vec4f, time: f32, cam: vec3f, drift: vec2f, per: f32, vp: mat4x4f,
    d0: texture_2d<f32>, d1: texture_2d<f32>, s: sampler, L: vec3f, amp: vec3f, field: texture_3d<f32>, sf: sampler, warp: mat4x4f) -> mat4x4f {
  // A: place over the ground and moment; B: speed of the body, what happened; C: how long, size, seed, there or not
  WARP = warp;
  var nothing = mat4x4f(vec4f(cam - vec3f(0.0, 900.0, 0.0), 1.0), vec4f(0.0), vec4f(0.0), vec4f(0.0));
  let kind = B.w;
  let since = time - A.w;
  if (C.w < 0.5 || since < 0.0 || since > 3.4) { return nothing; }
  let i = idx - floor(idx / per) * per;
  let r0 = ohash(vec2f(i + 1.0, C.z));
  let r1 = ohash(vec2f(i + 311.0, C.z + 3.0));
  let r2 = ohash(vec2f(i + 727.0, C.z + 7.0));
  let r3 = ohash(vec2f(i + 1201.0, C.z + 11.0));
  let ang = r1.x * 6.2831853;
  let ring = vec2f(cos(ang), sin(ang));
  let dirH = normalize(B.xz + vec2f(1e-4, 0.0));
  let g = 9.8;
  var tb = 0.0;                 // when this drop left
  var P = vec3f(A.x, A.y, A.z); // from where
  var vel = vec3f(0.0);
  var size = 0.05;
  var life = 1.0;
  // 12 is a single drop, drawn as such; below that a picture of many
  var pic = 12.0;
  var alpha = 0.95;
  var drag = 0.15;
  var streak = 1.0;
  let over = length(B.xz);
  if (kind < 0.5) {
    // out: the body drags a curtain of water up behind it, most of it off the tail
    tb = 0.02 + 0.30 * sqrt(r0.x);
    let pull = r0.y * r0.y;
    P += vec3f(B.x, 0.0, B.z) * (tb - 0.10) * 0.72 + vec3f(ring.x, 0.0, ring.y) * (0.08 + 0.24 * r1.y);
    vel = vec3f(B.x, 0.0, B.z) * (0.18 + 0.52 * pull) + vec3f(ring.x, 0.0, ring.y) * (0.3 + 1.9 * r2.x * r2.x) + vec3f(0.0, (0.8 + 0.72 * B.y * (0.15 + 0.85 * pull)) * (0.6 + 0.5 * r2.y), 0.0);
    size = 0.004 + 0.012 * r3.y * r3.y;
    life = 0.55 + 0.75 * r2.x;
    if (r3.x < 0.10) { pic = 4.0 + floor(r3.y * 3.99); size = 0.05 + 0.10 * r2.y; alpha = 0.42; }
    if (r3.x > 0.985) { pic = floor(r3.y * 3.99); size = 0.30 + 0.45 * r2.y; alpha = 0.12; vel *= 0.55; drag = 1.1; life = 0.9; }
    else if (r3.x > 0.90) { pic = 8.0 + floor(r3.y * 3.99); size = 0.16 + 0.24 * r2.y; alpha = 0.44; vel *= 0.7; life = 0.6; }
  } else if (kind < 1.5) {
    // in: a crown thrown out and forward from the hole, then a jet when it closes
    let jet = r3.x > 0.86;
    tb = 0.01 + 0.30 * r0.x;
    let fan = (r1.x - 0.5) * 2.0;
    let sd = select(-1.0, 1.0, r1.y > 0.5);
    let across = vec2f(-dirH.y, dirH.x) * sd;
    let away = normalize(across + dirH * (0.35 + fan * abs(fan) * 1.3));
    // it does not leave as one: gusts of it, each with a strength of its own
    let gust = ohash(vec2f(floor(tb * 22.0) + sd * 40.0, floor(fan * 3.0) + C.z));
    if (jet) { tb = 0.30 + 0.14 * r0.x; }
    let low = r2.x * r2.x;
    P += vec3f(B.x, 0.0, B.z) * (tb - 0.10) * 0.45 + vec3f(ring.x, 0.0, ring.y) * (0.16 + 0.18 * r1.y) * select(1.0, 0.4, jet);
    vel = vec3f(B.x, 0.0, B.z) * 0.24 + vec3f(away.x, 0.0, away.y) * (0.6 + 2.6 * r0.y) * (0.5 + 0.9 * gust.x) * select(1.0, 0.18, jet) + vec3f(0.0, mix(1.0, 5.4, low) * (0.40 + 0.95 * gust.y) * (0.50 + 0.09 * abs(B.y)), 0.0);
    size = 0.006 + 0.019 * r3.y * r3.y;
    life = 0.6 + 0.7 * r2.y;
    let kin = fract(r3.x * 17.0);
    if (kin < 0.17) { pic = 4.0 + floor(r3.y * 3.99); size = 0.06 + 0.13 * r2.y; alpha = 0.50; }
    if (kin > 0.985) { pic = floor(r3.y * 3.99); size = 0.35 + 0.5 * r2.y; alpha = 0.10; vel *= vec3f(0.7, 0.55, 0.7); drag = 1.2; life = 1.1; }
    else if (kin > 0.90) { pic = 8.0 + floor(r3.y * 3.99); size = 0.13 + 0.25 * r2.y; alpha = 0.50; vel *= vec3f(0.9, 0.75, 0.9); life = 0.65; }
  } else if (kind < 2.5) {
    // drops falling off the belly and the flukes while it flies, fewer and fewer
    tb = C.x * r0.x * r0.x * r0.x * 0.95;
    let at = vec3f(B.x * tb, B.y * tb - 0.5 * g * tb * tb, B.z * tb);
    let along = mix(0.75, -1.25, sqrt(r0.y)) * C.y;
    let steep = (B.y - g * tb) / max(over, 0.1);
    let c = 1.0 / sqrt(1.0 + steep * steep);
    P += at + vec3f(dirH.x * c, steep * c, dirH.y * c) * along - vec3f(0.0, 0.10 * along * along + 0.17 * (1.0 - smoothstep(0.2, 1.2, abs(along))), 0.0) + vec3f(-dirH.y, 0.0, dirH.x) * (r1.x - 0.5) * 0.26;
    vel = vec3f(B.x, B.y - g * tb, B.z) * vec3f(0.90, 0.80, 0.90) + vec3f(r1.y - 0.5, r2.x - 0.65, r2.y - 0.5) * 0.9;
    size = 0.003 + 0.010 * r3.y * r3.y * r3.y;
    life = 1.3;
    // at first it still hangs together: strings and rags of water off the tail and the belly
    if (tb < 0.42 && r3.x > 0.80) { pic = 8.0 + floor(r3.y * 3.99); size = 0.07 + 0.13 * r2.y; alpha = 0.42; life = 0.42; }
    else if (tb < 0.5 && r3.x > 0.55) { streak = 3.2; size = 0.006 + 0.010 * r3.y; }
  } else {
    // up for a breath: water parting round the back and the fin, and the breath itself
    tb = C.x * r0.x;
    let puff = r3.x > 0.97;
    let side = select(-1.0, 1.0, r1.x > 0.5);
    let across = vec3f(-dirH.y, 0.0, dirH.x) * side;
    P += vec3f(B.x, 0.0, B.z) * tb + vec3f(dirH.x, 0.0, dirH.y) * mix(0.75, -0.55, r1.y) * C.y + across * 0.16;
    vel = vec3f(B.x, 0.0, B.z) * (0.42 + 0.25 * r0.y) + across * (0.4 + 0.9 * r2.x) + vec3f(0.0, 0.5 + 1.25 * r2.y * r2.y, 0.0);
    size = 0.005 + 0.014 * r3.y * r3.y;
    life = 0.55;
    if (r3.x < 0.16) { pic = 4.0 + floor(r3.y * 3.99); size = 0.04 + 0.07 * r2.y; alpha = 0.75; }
    if (puff) {
      tb = 0.06 + 0.16 * r0.x;
      P = vec3f(A.x, A.y + 0.18, A.z) + vec3f(B.x, 0.0, B.z) * tb + vec3f(dirH.x, 0.0, dirH.y) * 0.72 * C.y;
      vel = vec3f(B.x, 0.0, B.z) * (0.62 + 0.3 * r0.y) + vec3f((r1.y - 0.5) * 2.0, 1.2 + 2.6 * r2.x, (r2.y - 0.5) * 2.0);
      pic = floor(r3.y * 3.99);
      size = 0.10 + 0.16 * r2.y;
      alpha = 0.045;
      drag = 2.6;
      life = 0.9;
    }
  }
  let t = since - tb;
  if (t < 0.0 || t > life) { return nothing; }
  let u = t / life;
  let slow = (1.0 - exp(-drag * t)) / drag;
  let wind = vec3f(0.4, 0.0, -2.6);
  let mist = pic < 3.5;
  let drop = pic > 11.5;
  let fall = select(g, 2.6, mist);
  let sea0 = A.y + swell(A.xz, d0, d1, s, L, amp);
  P.y += sea0 - A.y;
  P += vel * slow + select(vec3f(0.0), wind * (t - slow), mist) - vec3f(0.0, 0.5 * fall * t * t, 0.0);
  let now = vel * exp(-drag * t) - vec3f(RUN.x, fall * t, RUN.y);
  // over the ground, into the frame that runs with the wave
  P -= vec3f(drift.x, 0.0, drift.y);
  if (mist) { size *= 0.6 + 1.5 * sqrt(u); } else if (pic > 7.5 && !drop) { size *= 0.6 + 0.9 * sqrt(u); }
  let toEye = cam - P;
  let dist = length(toEye);
  let V = toEye / max(dist, 1e-3);
  alpha *= smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(select(0.70, 0.30, !drop && (mist || pic > 7.5)), 1.0, u)) * smoothstep(-0.12, 0.05, P.y - sea0 + size * 0.4) * smoothstep(0.5, 1.6 + size, dist);
  // from far off a drop smaller than a pixel would sparkle: it grows and thins instead
  let least = dist * 0.00076 / length(vec3f(vp[0].y, vp[1].y, vp[2].y));
  if (size < least) { alpha *= size / least; size = least; }
  var right = normalize(cross(vec3f(0.0, 1.0, 0.0), V) + vec3f(1e-5, 0.0, 0.0));
  var up = cross(V, right);
  var long = 1.0;
  if (!mist) {
    let flat = now - V * dot(now, V);
    let sp = length(flat);
    if (sp > 0.01) { up = flat / sp; right = cross(up, V); }
    long = 1.0 + select(select(min(sp * 0.035, 0.8), 0.15, pic > 7.5), min(sp * 0.16, 1.7) * streak, drop);
  } else {
    let q = r1.y * 6.2831853 + t * (r2.x - 0.5);
    let rr = right * cos(q) + up * sin(q);
    up = up * cos(q) - right * sin(q);
    right = rr;
  }
  if (alpha < 0.004) { return nothing; }
  let W = P + right * corner.x * size + up * corner.y * size * long;
  let nearer = 1.0 - select(0.0, min(size * 0.8, dist * 0.2), mist) / max(dist, 1e-3);
  let f = fieldAt(field, sf, P + vec3f(0.0, 0.5, 0.0));
  let mu = max(dot(-V, SUN), 0.0);
  var light = 1.10 * SUNWHITE * sunThrough(f) * (0.56 + 0.95 * pow(mu, 4.0)) + SKYAMB * 0.78 + vec3f(0.02, 0.07, 0.08);
  light *= 0.80 + 0.30 * smoothstep(-0.2, 1.2, P.y - sea0) + 0.16 * dot(normalize(vel.xz + vec2f(1e-4, 0.0)), normalize(SUN.xz));
  let cell = vec2f(pic - floor(pic / 4.0) * 4.0, floor(pic / 4.0));
  if (drop) { return mat4x4f(vec4f(cam + (W - cam) * nearer, 1.0), vec4f(light, alpha), vec4f(corner.xy, dot(SUN, right), dot(SUN, up)), vec4f(W.y - sea0, size, 1.0, 0.0)); }
  let uv = (cell + clamp(corner.xy * 0.5 + 0.5, vec2f(0.004), vec2f(0.996))) / vec2f(4.0, 3.0);
  return mat4x4f(vec4f(cam + (W - cam) * nearer, 1.0), vec4f(light, alpha), vec4f(uv, dot(SUN, right), dot(SUN, up)), vec4f(W.y - sea0, size, 0.0, 0.0));
}
fn ohash(p: vec2f) -> vec2f {
  var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
`, [fieldLib, swellLib]);

const dropFrag = wgslFn(/* wgsl */`
fn dropFrag(P: vec3f, cam: vec3f, light: vec4f, uv: vec4f, more: vec4f, atlas: texture_2d<f32>, s: sampler) -> vec4f {
  let c = textureSample(atlas, s, uv.xy);
  let d = textureSample(atlas, s, uv.xy + uv.zw * vec2f(0.016, 0.021));
  if (more.z > 0.5) {
    // a drop: a little lens, bright where the sun leaves it, clearer in the middle
    let r2 = dot(uv.xy, uv.xy);
    let rim = smoothstep(1.0, 0.55, r2);
    let glint = exp(-dot(uv.xy + uv.zw * 0.45, uv.xy + uv.zw * 0.45) * 5.0);
    let al = light.a * rim * (0.55 + 0.25 * smoothstep(0.1, 0.7, r2) + 0.4 * glint);
    let col = aerial(light.rgb * (0.46 + 0.22 * r2 + 1.3 * glint) * vec3f(0.92, 0.985, 1.02), cam, P);
    return vec4f(col * al, al);
  }
  var a = clamp(c.r * light.a, 0.0, 1.0);
  // mist and sheets thin out where they meet the sea
  if (uv.y < 0.3334 || uv.y > 0.6667) { a *= smoothstep(-0.05, more.y * 0.7, more.x); }
  let shade = clamp(0.90 + (c.r - d.r) * 1.5 + (c.g - 0.5) * 0.9, 0.40, 1.4);
  let colour = aerial(light.rgb * mix(vec3f(shade * shade, shade, sqrt(shade)), vec3f(shade), 0.55) * vec3f(0.90, 0.975, 1.02), cam, P);
  return vec4f(colour * a, a);
}
`, [fieldLib]);

const vec4s = (n) => uniformArray(Array.from({ length: n }, () => new THREE.Vector4()), 'vec4');

export class Outside {
  constructor({ geometry: body, field, noise2D, caustics, froth, atlas, sim }) {
    this.pose = uniformArray(Array.from({ length: TEAM }, () => new THREE.Matrix4()), 'mat4');
    this.how = vec4s(TEAM); this.more = vec4s(TEAM); this.ends = vec4s(TEAM);
    this.first = uniform(0);
    this.count = 0;
    const d0 = texture(sim.disp[0]), d1 = texture(sim.disp[1]), L = uniform(sim.sizes), sea = { d0, d1, s: sampler(d0), L, amp: U.waveAmp };
    const geometry = new THREE.InstancedBufferGeometry().copy(body);
    geometry.instanceCount = TEAM;
    const at = (a) => a.element(instanceIndex);
    const m = swimOut({ p0: attribute('position', 'vec3'), n0: attribute('normal', 'vec3'), part: attribute('part', 'vec4'), m: at(this.pose), how: at(this.how), more: at(this.more), ends: at(this.ends), id: float(instanceIndex), first: this.first, ...sea }).toVar();
    const c = [0, 1, 2, 3].map((i) => col(i)({ m })), nz = texture(noise2D), field3 = texture3D(field);
    const common = (tag) => ({ W: varying(c[0], 'oW' + tag), N0: varying(vec3(c[1].xyz), 'oN' + tag), p: varying(c[2], 'oP' + tag), part: varying(c[3], 'oK' + tag), cam: U.camPos, warp: U.warp, time: U.time, nz, s: sampler(nz), field: field3, sf: sampler(field3) });
    const make = (fragmentNode, position = vec3(c[0].xyz)) => {
      const mat = new THREE.NodeMaterial();
      mat.side = THREE.DoubleSide;
      mat.positionNode = position;
      mat.fragmentNode = fragmentNode;
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      return mesh;
    };
    this.under = make(underFrag({ ...common('u'), drift: U.drift, cau: texture(caustics) }), seenThrough({ W: c[0], cam: U.camPos }));
    this.body = make(airFrag({ ...common('a'), froth: texture(froth) }));
    this.body.renderOrder = 3;

    this.evA = vec4s(EVENTS); this.evB = vec4s(EVENTS); this.evC = vec4s(EVENTS);
    const g = new THREE.InstancedBufferGeometry(), tex = texture(atlas), slot = int(instanceIndex.div(PER));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = PER * EVENTS;
    const q = thrown({ corner: attribute('position', 'vec3'), idx: float(instanceIndex), A: this.evA.element(slot), B: this.evB.element(slot), C: this.evC.element(slot), time: U.time, cam: U.camPos, drift: U.drift, per: float(PER), vp: U.viewProj, ...sea, field: field3, sf: sampler(field3), warp: U.warp }).toVar();
    const k = [0, 1, 2, 3].map((i) => col(i)({ m: q })), mat = new THREE.NodeMaterial();
    mat.side = THREE.DoubleSide;
    mat.positionNode = vec3(k[0].xyz);
    mat.fragmentNode = dropFrag({ P: varying(vec3(k[0].xyz), 'tP'), cam: U.camPos, light: varying(k[1], 'tL'), uv: varying(k[2], 'tU'), more: varying(k[3], 'tM'), atlas: tex, s: sampler(tex) });
    mat.transparent = true;
    mat.depthWrite = false;
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.drops = new THREE.Mesh(g, mat);
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    this.drops.renderOrder = 24;
  }

  /** @param S what SeaPod.now() gives, or null: then nothing of this is drawn and the sea is as it was. first = how many swim in the wall */
  set(S, first, time) {
    const n = this.count = S ? S.list.length : 0, on = n > 0;
    this.body.visible = this.under.visible = this.drops.visible = on;
    this.first.value = first;
    U.guests.value.set(n, first, on ? 1 : 0, S ? S.rings.length : 0);
    if (!on) return;
    S.list.forEach((d, i) => {
      this.pose.array[i].copy(d.matrix);
      this.how.array[i].set(d.beat, d.strength, d.bend, d.flip);
      this.more.array[i].set(d.arch, d.sea, d.blend, 1);
      this.ends.array[i].set(d.from[0], d.from[1], d.to[0], d.to[1]);
      const at = (i < 4 ? U.guestA : U.guestB).value.elements, way = (i < 4 ? U.guestF : U.guestG).value.elements, o = (i % 4) * 4;
      // where it is and how far above the sea; which way it points and how much its back is bent
      at[o] = d.at[0]; at[o + 1] = d.at[1]; at[o + 2] = d.at[2]; at[o + 3] = d.up;
      way[o] = d.dir.x; way[o + 1] = d.dir.y; way[o + 2] = d.dir.z; way[o + 3] = d.arch;
      const pod = (i + first < 4 ? U.podA : U.podB).value.elements, j = ((i + first) % 4) * 4;
      pod[j] = d.at[0]; pod[j + 1] = d.at[1]; pod[j + 2] = d.at[2]; pod[j + 3] = d.size;
    });
    for (let i = 0; i < EVENTS; i++) {
      const e = S.events[i];
      if (!e) { this.evC.array[i].w = 0; continue; }
      this.evA.array[i].set(e.x, e.y, e.z, e.at); this.evB.array[i].set(e.v[0], e.v[1], e.v[2], e.kind); this.evC.array[i].set(e.long, e.size, e.seed, 1);
    }
    for (let i = 0; i < RINGS; i++) {
      const r = S.rings[i], to = (i < 4 ? U.ringA : U.ringB).value.elements, o = (i % 4) * 4;
      if (r) { to[o] = r.x; to[o + 1] = r.z; to[o + 2] = time - r.born; to[o + 3] = r.strength; } else to[o + 3] = 0;
    }
  }
}
