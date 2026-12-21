// WGSL shared by every surface: the sky as a function of direction, and distance haze.
import { wgslFn } from 'three/tsl';
import { CONSTANTS } from '../core/env.js';

export const skyLib = wgslFn(/* wgsl */`
fn skyAnchor() -> f32 { return 0.0; }
${CONSTANTS}
// Clean trade-wind air: deep blue overhead, pale and bright at the horizon, white round the sun.
fn atmos(d: vec3f) -> vec3f {
  let h = clamp(d.y, 0.0, 1.0);
  let mu = max(dot(d, SUN), 0.0);
  let side = clamp(dot(normalize(d.xz + vec2f(1e-5, 0.0)), normalize(SUN.xz)) * 0.5 + 0.5, 0.0, 1.0);
  var col = mix(ZEN, vec3f(0.14, 0.50, 0.84), pow(1.0 - h, 2.6));
  let low = mix(HOR * vec3f(0.86, 0.93, 0.98), HOR * vec3f(1.22, 1.13, 1.05), side);
  col = mix(col, low, pow(1.0 - h, 9.0) * 0.92);
  col += GLOW * (pow(mu, 4.0) * 0.08 + pow(mu, 24.0) * 0.2 + pow(mu, 180.0) * 0.7);
  return col;
}
fn hazeAmount(cam: vec3f, wp: vec3f, dist: f32) -> f32 {
  let through = max(dist - 60.0, 0.0);
  return 1.0 - exp(-through * 0.00021 * exp(-max(min(cam.y, wp.y), 0.0) / 500.0));
}
fn aerial(col: vec3f, cam: vec3f, wp: vec3f) -> vec3f {
  let v = wp - cam;
  let dist = length(v);
  let d = v / max(dist, 1e-3);
  let f = hazeAmount(cam, wp, dist);
  let haze = atmos(normalize(vec3f(d.x, max(d.y, 0.0) * 0.5 + 0.012, d.z)));
  return mix(col, haze, f);
}
fn domeUV(d: vec3f) -> vec2f {
  let az = atan2(d.x, -d.z) / 6.28318530718 + 0.5;
  let el = asin(clamp(d.y, 0.0, 1.0));
  return vec2f(az, sqrt(el / 1.57079632679));
}
fn skyWithClouds(d: vec3f, dome: texture_2d<f32>, s: sampler, lod: f32) -> vec4f {
  let c = textureSampleLevel(dome, s, domeUV(d), lod);
  return vec4f(atmos(d) * (1.0 - c.a) + c.rgb, c.a);
}
`);
