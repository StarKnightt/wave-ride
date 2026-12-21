// Everything the wave throws into the air. Each scrap of water is a small picture whose place, size and light follow
// from its number and the clock alone, so any moment can be drawn without having played the ones before it.
// Velocities are given over the ground and turned into the travelling frame, which is why spray streams back.
import * as THREE from 'three/webgpu';
import { wgslFn, texture, texture3D, sampler, attribute, instanceIndex, float, varying, vec3 } from 'three/tsl';
import { config } from '../config.js';
import { U } from '../core/uniforms.js';
import { fieldLib } from '../wave/water.js';
import { trackTexture } from '../wave/track.js';

const flight = wgslFn(/* wgsl */`
fn flight(corner: vec3f, idx: f32, kind: f32, count: f32, time: f32, cam: vec3f, lip: texture_2d<f32>, field: texture_3d<f32>, sf: sampler, spit: f32, warp: mat4x4f, trackT: texture_2d<f32>, leaps: mat4x4f) -> mat4x4f {
  WARP = warp;
  let r0 = fhash(vec2f(idx, kind * 7.0 + 1.0));
  let r4 = fhash(vec2f(idx, kind * 7.0 + 5.0));
  // life, and which life this is
  var life = 1.0;
  if (kind == 0.0) { life = 0.35 + 0.55 * r0.x; }
  if (kind == 1.0) { life = 0.7 + 0.8 * r0.x; }
  if (kind == 2.0) { life = 2.2 + 2.2 * r0.x; }
  if (kind == 3.0) { life = 0.8 + 1.1 * r0.x; }
  if (kind == 4.0) { life = 0.9 + 0.8 * r0.x; }
  if (kind == 5.0) { life = 0.35 + 0.5 * r0.x; }
  if (kind == 6.0) { life = 0.35 + 0.75 * r0.x; }
  let clock = time / life + r0.y * 61.0;
  let n = floor(clock);
  let u = clock - n;
  var t = u * life;
  let r1 = fhash(vec2f(idx + n * 13.7, kind * 7.0 + 2.0));
  let r2 = fhash(vec2f(idx + n * 5.3, kind * 7.0 + 3.0));
  let r3 = fhash(vec2f(idx + n * 9.1, kind * 7.0 + 4.0));
  let born = time - t;
  var P = vec3f(0.0);
  var vel = vec3f(0.0);
  var size = 0.1;
  var alpha = 1.0;
  var pic = 0.0;
  var drag = 0.0;
  var g = 9.8;
  if (kind == 0.0) {
    // drops torn from the edge of the falling lip
    var x0 = mix(3.0, -10.0, r1.x);
    var xr = unphase(x0, born);
    var there = 1.0;
    if (r3.x > 0.62) {
      // or from a section that breaks by itself further along
      let k = select(1, 2, r3.x > 0.86);
      xr = WARP[k].x + RUN.x * t + (r1.x - 0.5) * 3.0 * WARP[k].z;
      x0 = phaseT(xr, born);
      there = step(3.0, WARP[k].y) * step(-12.0, x0) * step(x0, 3.0) * step(unphase(-1.0, born), xr - 3.0);
      x0 = max(x0, -10.0);
    }
    let e = lipAt(lip, x0);
    let age = clamp((3.0 - x0) / 13.0, 0.0, 1.0);
    P = vec3f(xr, e.y, e.x) + vec3f(0.0, (r2.x - 0.4) * 0.5, (r2.y - 0.6) * 0.5);
    vel = vec3f((r3.x - 0.5) * 2.0, 1.2 - 8.5 * age + (r3.y - 0.4) * 3.4, RUN.y + 5.0 + (r2.x - 0.5) * 3.0);
    size = 0.07 + 0.40 * r4.x * r4.x * r4.x;
    pic = 4.0 + floor(r4.y * 3.99);
    // and the mist that goes with them
    if (r2.x > 0.70) { pic = floor(r4.y * 3.99); size = (0.25 + 0.55 * r4.x) * (0.4 + age) * (0.6 + u); }
    alpha = 0.95 * smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.6, 1.0, u)) * smoothstep(0.0, 0.25, age + 0.1) * mix(0.30, 1.0, bunch(xr + RUN.x * born, born));
    if (r2.x > 0.70) { alpha *= 0.42; }
    alpha *= there;
  } else if (kind == 1.0) {
    // the burst where it lands
    var x0 = -9.0 - 30.0 * r1.x * r1.x;
    var xr = unphase(x0, born);
    var there = 1.0;
    if (r1.y > 0.74) {
      let k = select(1, 2, r1.y > 0.90);
      xr = WARP[k].x + RUN.x * t + (r1.x - 0.5) * 2.4 * WARP[k].z;
      x0 = phaseT(xr, born);
      there = step(3.0, WARP[k].y) * step(x0, -7.5) * step(unphase(-1.0, born), xr - 3.0);
      x0 = clamp(x0, -39.0, -7.5);
    }
    let e = lipAt(lip, x0);
    P = vec3f(xr, -0.7, e.x + 0.2 + r2.x * 0.9);
    let burst = bunch((xr + RUN.x * born) * 0.55 + 3.0, born);
    let strong = smoothstep(-8.0, -14.0, x0) * (0.62 + 0.68 * burst);
    vel = vec3f((r3.x - 0.5) * 4.0 + 1.5, 1.8 + strong * (2.5 + 10.0 * r3.y * r3.y), RUN.y * 0.72 + (r2.y - 0.25) * 6.0);
    size = mix(0.3, 2.0, sqrt(u)) * (0.45 + 0.9 * r4.x) * (0.55 + 0.45 * strong);
    pic = floor(r4.y * 3.99);
    drag = 0.55;
    alpha = 0.46 * smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.45, 1.0, u));
    if (r2.x > 0.50) {
      // hard drops, thrown further than the mist
      pic = 4.0 + floor(r4.y * 3.99);
      size = (0.35 + 0.75 * r4.x) * (0.6 + 0.8 * u);
      vel *= vec3f(1.3, 1.18, 1.2);
      drag = 0.12;
      alpha = 0.95 * smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.55, 1.0, u));
    } else if (r2.x > 0.42) {
      // a sheet of water torn off in one piece
      pic = 8.0 + floor(r4.y * 3.99);
      size = mix(0.5, 2.0, sqrt(u)) * (0.5 + 0.8 * r4.x) * (0.6 + 0.6 * strong);
      vel *= vec3f(0.8, 0.85, 1.0);
      drag = 0.2;
      alpha = 0.92 * smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.35, 0.8, u));
    }
    alpha *= there;
  } else if (kind == 2.0) {
    // the cloud that hangs over the white water
    let x0 = -12.0 - 62.0 * pow(r1.x, 1.25);
    let xr = unphase(x0, born);
    let e = lipAt(lip, x0);
    P = vec3f(xr, mix(e.y, e.w, r1.y) * 0.95, mix(e.x, e.z, r1.y));
    vel = vec3f((r3.x - 0.5) * 3.0 + 3.0, (3.0 + 7.5 * r3.y * r3.y * (0.40 + 0.60 * bunch((xr + RUN.x * born) * 0.4 + 9.0, born))) * exp((x0 + 16.0) / 45.0), 2.5 + (r2.y - 0.5) * 5.0);
    size = mix(1.2, 5.0, sqrt(u)) * (0.6 + 0.8 * r4.x);
    pic = floor(r4.y * 3.99);
    drag = 0.9;
    g = 2.4;
    alpha = 0.40 * smoothstep(0.0, 0.15, u) * (1.0 - smoothstep(0.35, 1.0, u));
    if (r2.x > 0.62) {
      let sheet = r2.x > 0.86;
      pic = select(4.0, 8.0, sheet) + floor(r4.y * 3.99);
      size = select((0.7 + 1.0 * r4.x) * (0.7 + 0.6 * u), mix(0.8, 2.8, sqrt(u)) * (0.5 + 0.8 * r4.x), sheet);
      drag = 0.25;
      g = 8.0;
      vel.y *= 0.40;
      alpha = 0.90 * smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.30, 0.62, u));
    }
  } else if (kind == 3.0) {
    // the trade wind takes the top off the crest and carries it back out to sea
    // the open-sea shot looks at a much longer stretch of it
    let wide = WARP[0].z < 0.6;
    let x0 = select(mix(26.0, -34.0, r1.x), mix(44.0, -52.0, r1.x), wide);
    let xr = x0;
    let e = lipAt(lip, phaseT(xr, born));
    let gust = 0.30 + 0.70 * smoothstep(0.3, 0.7, 0.5 + 0.5 * sin((xr + RUN.x * born) * 0.31) * sin((xr + RUN.x * born) * 0.117 + 1.3));
    let on = select(smoothstep(26.0, 8.0, x0), 1.5 * smoothstep(13.0, 5.0, phaseT(xr, born)), wide);
    P = vec3f(xr, e.w + 0.05, e.z + (r1.y - 0.3) * 1.6);
    vel = vec3f(1.0 + (r3.x - 0.5) * 2.0, 1.8 + 3.2 * r3.y * gust, 1.0 + (r2.y - 0.5) * 2.0);
    size = mix(0.22, 1.9, u) * (0.6 + 0.8 * r4.x);
    pic = select(floor(r4.y * 3.99), 4.0 + floor(r4.y * 3.99), r4.x < 0.38);
    if (pic > 3.5) { size = mix(0.10, 0.45, u) * (0.6 + 0.8 * r4.y); } else if (wide) { size *= 1.7; }
    drag = 1.3;
    g = 3.4;
    alpha = 0.13 * gust * on * smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.3, 1.0, u));
  } else if (kind == 4.0) {
    // the breath of the barrel, blown out through its mouth
    let a = r1.x * 6.2831853;
    let rad = sqrt(r1.y) * 2.0;
    P = vec3f(unphase(-25.0 + r2.x * 6.0, born), 2.0 + sin(a) * rad * 0.8, 4.2 + cos(a) * rad);
    vel = vec3f(RUN.x + 13.0 + 11.0 * r3.x, (r3.y - 0.45) * 2.0, RUN.y + (r2.y - 0.5) * 2.2);
    size = mix(0.25, 1.5, u) * (0.5 + 0.9 * r4.x);
    pic = select(floor(r4.y * 3.99), 4.0 + floor(r4.y * 1.99), r4.x > 0.55);
    drag = 0.35;
    g = 1.6;
    alpha = clamp(spit, 0.0, 1.0) * 0.5 * smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.55, 1.0, u)) * step(r4.x * 0.999, 0.12 + spit);
    alpha *= mix(1.0 - smoothstep(9.0, 15.0, u * life * 12.0), 1.0, smoothstep(0.2, 0.6, spit));
  } else if (kind == 6.0) {
    // water cut up by the rail of the board
    let i = clamp(i32(t * 60.0), 0, 158);
    let at = textureLoad(trackT, vec2i(i, 1), 0);
    let th = textureLoad(trackT, vec2i(i, 2), 0).xyz;
    let hard = r3.y * r3.y;
    P = at.xyz + vec3f(mix((r1.x - 0.7) * 0.9, r1.x * 1.7 - 0.3, smoothstep(0.35, 0.9, at.w)), 0.02, (r1.y - 0.5) * 0.22);
    vel = vec3f(RUN.x, 0.0, RUN.y) * (0.75 + 0.33 * r2.x * smoothstep(0.3, 0.9, at.w)) + th * (0.8 + 5.6 * hard) * (0.75 + 0.5 * sin(born * 23.0 + r1.x * 5.0) * sin(born * 41.0)) + vec3f((r3.x - 0.5) * 0.7, 0.3 + 0.9 * r2.y, (r2.x - 0.5) * 0.6);
    size = (0.045 + 0.17 * r4.x * r4.x) * (0.7 + 0.9 * u);
    pic = select(4.0 + floor(r4.y * 3.99), select(floor(r4.y * 3.99), 8.0 + floor(r4.y * 3.99), r4.x > 0.985), r4.x > 0.93);
    alpha = clamp(at.w * 1.3 - r2.y * 0.6, 0.0, 1.0) * 0.9 * smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.5, 1.0, u));
    if (pic < 3.5) { alpha *= 0.30; }
  } else if (kind == 7.0) {
    // dolphins breaking the surface: a crown where one comes out, a bigger one where it goes in, water running off it between
    let L = leaps[i32(idx) % 3];
    let part = r0.x;
    let long = 2.0 * L.w / 9.8;
    var at = 0.08;
    if (part > 0.34) { at = long - 0.10; }
    if (part > 0.74) { at = 0.08 + (long - 0.18) * r0.y; }
    let begin = L.z + at + (r1.x * 0.10) * step(part, 0.74);
    let tt = time - begin;
    life = 0.55 + 0.85 * r4.y;
    let uu = clamp(tt / life, 0.0, 1.0);
    let big = select(0.75, 1.15, part > 0.34);
    let a = r1.y * 6.2831853;
    let body = vec3f(L.x - 6.0 * at, max(-0.55 + L.w * at - 4.9 * at * at, 0.02), L.y + 4.2 * at);
    P = body + vec3f(cos(a) * 0.5, 0.0, sin(a) * 0.22);
    vel = vec3f(RUN.x * 0.35 + cos(a) * 1.5 * big, (0.8 + 4.4 * r3.y * r3.y) * big, RUN.y * 0.6 + sin(a) * 1.5 * big);
    if (part > 0.74) { P = body + vec3f((r1.y - 0.7) * 0.9, -0.15, (r1.y - 0.7) * 1.4); vel = vec3f(RUN.x - 5.6, L.w - 9.8 * at + 0.4 * r3.y, RUN.y + 3.7) + vec3f(r3.x - 0.5, 0.0, r2.x - 0.5) * 1.2; }
    size = (0.06 + 0.26 * r4.x * r4.x) * (0.6 + 0.9 * uu);
    pic = select(4.0 + floor(r4.x * 3.99), floor(r4.x * 3.99), r2.y > 0.72);
    if (pic < 3.5) { size *= 1.7; }
    if (part > 0.74) { size *= 0.45; pic = 4.0 + floor(r4.x * 3.99); }
    alpha = select(0.0, 0.95, tt > 0.0 && tt < life) * smoothstep(0.0, 0.06, uu) * (1.0 - smoothstep(0.55, 1.0, uu));
    if (pic < 3.5) { alpha *= 0.20; } else { size *= 0.72; }
    t = max(tt, 0.0);
  } else {
    // small splashes along the foot of the falling sheet, seen from inside
    let x0 = mix(-9.0, -26.0, r1.x);
    let xr = unphase(x0, born);
    let e = lipAt(lip, x0);
    P = vec3f(xr, -0.85, e.x - 0.35 - r2.x * 0.5);
    vel = vec3f((r3.x - 0.5) * 3.0 + 2.0, 1.4 + 3.2 * r3.y, RUN.y - 0.5 - 2.6 * r2.y);
    size = 0.10 + 0.42 * r4.x * sqrt(u);
    pic = select(4.0 + floor(r4.y * 3.99), floor(r4.y * 3.99), r4.x > 0.7);
    alpha = 0.85 * smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.55, 1.0, u));
  }
  // over the ground, then into the frame that runs with the wave
  let slow = select((1.0 - exp(-drag * t)) / max(drag, 0.001), t, drag < 0.01);
  let wind = vec3f(0.5, 0.0, -5.5);
  P += vel * slow + wind * (t - slow) - vec3f(0.0, 0.5 * g * t * t, 0.0) - vec3f(RUN.x, 0.0, RUN.y) * t;
  let now = vel * exp(-drag * t) + wind * (1.0 - exp(-drag * t)) - vec3f(RUN.x, g * t, RUN.y);

  let f = fieldAt(field, sf, P);
  let toEye = cam - P;
  let dist = length(toEye);
  let V = toEye / max(dist, 1e-3);
  // sinks out of sight in the water, and never fills the lens
  alpha *= smoothstep(-0.25, 0.12, f.r + size * 0.2) * smoothstep(0.35 + size * 0.5, 1.2 + size * 1.6, dist);
  // sheets are shapes, and a shape seen from close by is a cut-out
  if (pic > 7.5) { alpha *= smoothstep(5.5, 11.0, dist) * mix(0.55, 1.0, smoothstep(10.0, 20.0, dist)); }
  var right = normalize(cross(vec3f(0.0, 1.0, 0.0), V) + vec3f(1e-5, 0.0, 0.0));
  var up = cross(V, right);
  // drops smear along their path, clouds only turn slowly
  var sx = size;
  var sy = size;
  if (pic > 7.5) {
    // a sheet keeps standing the way it was thrown, over the ground
    let thrown = vel - vec3f(RUN.x * 0.3, 0.0, 0.0);
    let flat = thrown - V * dot(thrown, V);
    let sp = length(flat);
    if (sp > 0.01) { up = flat / sp; right = cross(up, V); }
    sy = size * 1.15;
  } else if (pic > 3.5) {
    let flat = now - V * dot(now, V);
    let sp = length(flat);
    if (sp > 0.01) { up = flat / sp; right = cross(up, V); }
    sy = size * (1.0 + min(sp * 0.03, 0.9));
  } else if (kind == 3.0) {
    // blown spindrift is drawn out along the wind
    let flat = now - V * dot(now, V) + vec3f(0.0, 0.02, 0.0);
    up = normalize(flat);
    right = cross(up, V);
    sy = size * 2.3;
    sx = size * 0.85;
  } else {
    let a = r4.y * 6.2831853 + (r3.x - 0.5) * t * 1.6;
    let rr = right * cos(a) + up * sin(a);
    up = up * cos(a) - right * sin(a);
    right = rr;
  }
  if (alpha < 0.004) { sx = 0.0; sy = 0.0; }
  let W = P + right * corner.x * sx + up * corner.y * sy;
  // drawn a little nearer than it is, at the same apparent size, so the water behind never slices through the picture
  let nearer = 1.0 - select(0.0, min(size * 1.3, dist * 0.4), pic > 3.5) / max(dist, 1e-3);
  let mu = dot(-V, SUN);
  let light = 1.2 * SUNWHITE * sunThrough(f) * (0.50 + 0.95 * pow(max(mu, 0.0), 4.0)) + SKYAMB * f.b * 0.72 + vec3f(0.02, 0.06, 0.07) * f.b;
  let cell = vec2f(pic - floor(pic / 4.0) * 4.0, floor(pic / 4.0));
  let uv = (cell + clamp(corner.xy * 0.5 + 0.5, vec2f(0.004), vec2f(0.996))) / vec2f(4.0, 3.0);
  // which way the sun lies across the picture, to shade its lumps
  let side = vec2f(dot(SUN, right), dot(SUN, up));
  return mat4x4f(vec4f(cam + (W - cam) * nearer, 1.0), vec4f(light, alpha), vec4f(uv, side), vec4f(dist, 0.0, 0.0, 0.0));
}
// water is thrown in bunches, and a bunch belongs to one stretch of water: it runs back past the board with it
fn bunch(X: f32, t: f32) -> f32 {
  let s = sin(X * 0.37) * sin(X * 0.23 + 1.7) + 0.6 * sin(X * 0.91 + 0.4 + t * 0.7) * sin(X * 0.53 + 2.1);
  return smoothstep(-0.25, 0.75, s);
}
fn fhash(p: vec2f) -> vec2f {
  var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
fn lipAt(lip: texture_2d<f32>, x: f32) -> vec4f {
  let q = clamp((x + 90.0) / 150.0, 0.0, 1.0) * 511.0;
  let i = i32(floor(q));
  var high = WARP[0].y;
  if (WARP[2].w > 1.0) { high = tallAt(unphase(x, WARP[1].w)); }
  return mix(textureLoad(lip, vec2i(i, 0), 0), textureLoad(lip, vec2i(min(i + 1, 511), 0), 0), fract(q)) * vec4f(1.0, high, 1.0, high);
}
`, [fieldLib]);
const col = (i) => wgslFn(`fn sprayCol${i}(m: mat4x4f) -> vec4f { return m[${i}]; }`);

const sprayFrag = wgslFn(/* wgsl */`
fn sprayFrag(P: vec3f, cam: vec3f, light: vec4f, uv: vec4f, atlas: texture_2d<f32>, s: sampler, field: texture_3d<f32>, sf: sampler, soft: f32, warp: mat4x4f) -> vec4f {
  WARP = warp;
  let c = textureSample(atlas, s, uv.xy);
  let d = textureSample(atlas, s, uv.xy + uv.zw * vec2f(0.016, 0.021));
  var a = clamp(c.r * light.a, 0.0, 1.0);
  // clouds thin out where they touch the water instead of being cut by it
  if (uv.y < 0.3334) { a *= smoothstep(-0.03, soft * mix(3.2, 1.0, smoothstep(14.0, 34.0, length(cam - P))), fieldAt(field, sf, P).r); }
  // and a thrown sheet has no root: it dissolves toward where it came from
  if (uv.y > 0.6667) { a *= smoothstep(0.02, 0.45, fract(uv.y * 3.0)) ; }
  // thinner toward the sun means lit, thicker means in its own shade
  let shade = clamp(0.88 + (c.r - d.r) * 1.5 + (c.g - 0.5) * 0.9, 0.35, 1.4);
  let colour = aerial(light.rgb * mix(vec3f(shade * shade, shade, sqrt(shade)), vec3f(shade), 0.55) * vec3f(0.90, 0.975, 1.02), cam, P);
  return vec4f(colour * a, a);
}
`, [fieldLib]);

/** [kind, how many] */
const KINDS = [[2, 1900], [3, 3000], [1, 4200], [5, 1800], [0, 3400], [6, 3600], [7, 2400], [4, 900]];

export class Spray {
  constructor({ lip, field, atlas }) {
    this.group = new THREE.Group();
    const field3 = texture3D(field), tex = texture(atlas);
    const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
    KINDS.forEach(([kind, many], order) => {
      const count = Math.max(1, Math.round(many * config.spray));
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(quad, 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.instanceCount = count;
      const m = flight({ corner: attribute('position', 'vec3'), idx: float(instanceIndex), kind: float(kind), count: float(count), time: U.time, cam: U.camPos, lip: texture(lip), field: field3, sf: sampler(field3), spit: U.spit, warp: U.warp, trackT: texture(trackTexture), leaps: U.leaps }).toVar();
      const c = [0, 1, 2].map((i) => col(i)({ m }));
      const mat = new THREE.NodeMaterial();
      mat.side = THREE.DoubleSide;
      mat.positionNode = vec3(c[0].xyz);
      mat.fragmentNode = sprayFrag({ P: varying(vec3(c[0].xyz), 'vP' + kind), cam: U.camPos, light: varying(c[1], 'vL' + kind), uv: varying(c[2], 'vU' + kind), atlas: tex, s: sampler(tex), field: field3, sf: sampler(field3), soft: float(kind === 2 ? 0.40 : kind === 3 ? 0.12 : 0.34), warp: U.warp });
      mat.transparent = true;
      mat.depthWrite = false;
      mat.blending = THREE.CustomBlending;
      mat.blendSrc = THREE.OneFactor;
      mat.blendDst = THREE.OneMinusSrcAlphaFactor;
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.userData.kind = kind;
      mesh.renderOrder = 20 + order;
      this.group.add(mesh);
    });
  }

  /** leaves out what cannot be seen now: splashes without a leap, rail spray without a board, the barrel's breath from outside */
  update({ leaps, board, open }) {
    for (const m of this.group.children) { const k = m.userData.kind; m.visible = k === 7 ? leaps : k === 6 ? board : k === 5 || k === 4 ? !open : true; }
  }
}
