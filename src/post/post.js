// Three things happen to the picture after it is drawn: a little light spills from what is truly bright, the range
// is brought down to a screen's the way a small action camera does it, and edges are cleaned.
import * as THREE from 'three/webgpu';
import { wgslFn, texture, sampler, uniform, screenCoordinate } from 'three/tsl';
import { config } from '../config.js';
import { makePass, runPass, makeTarget } from '../core/gpu.js';

const bloomDown = wgslFn(/* wgsl */`
fn bloomDown(p: vec2f, res: vec2f, src: texture_2d<f32>, s: sampler, first: f32) -> vec4f {
  let uv = p / res;
  let t = 1.0 / vec2f(textureDimensions(src));
  var c = textureSampleLevel(src, s, uv, 0.0).rgb * 4.0;
  c += textureSampleLevel(src, s, uv + t * vec2f(-1.0, -1.0), 0.0).rgb;
  c += textureSampleLevel(src, s, uv + t * vec2f(1.0, -1.0), 0.0).rgb;
  c += textureSampleLevel(src, s, uv + t * vec2f(-1.0, 1.0), 0.0).rgb;
  c += textureSampleLevel(src, s, uv + t * vec2f(1.0, 1.0), 0.0).rgb;
  c *= 0.125;
  if (first > 0.5) {
    c = min(c, vec3f(24.0));
    let l = dot(c, vec3f(0.2126, 0.7152, 0.0722));
    c *= smoothstep(0.55, 2.2, l);
  }
  return vec4f(c, 1.0);
}
`);

const bloomUp = wgslFn(/* wgsl */`
fn bloomUp(p: vec2f, res: vec2f, small: texture_2d<f32>, same: texture_2d<f32>, s: sampler) -> vec4f {
  let uv = p / res;
  let t = 1.0 / vec2f(textureDimensions(small));
  var c = textureSampleLevel(small, s, uv, 0.0).rgb * 4.0;
  c += textureSampleLevel(small, s, uv + t * vec2f(-1.0, 0.0), 0.0).rgb * 2.0;
  c += textureSampleLevel(small, s, uv + t * vec2f(1.0, 0.0), 0.0).rgb * 2.0;
  c += textureSampleLevel(small, s, uv + t * vec2f(0.0, -1.0), 0.0).rgb * 2.0;
  c += textureSampleLevel(small, s, uv + t * vec2f(0.0, 1.0), 0.0).rgb * 2.0;
  c += textureSampleLevel(small, s, uv + t * vec2f(-1.0, -1.0), 0.0).rgb;
  c += textureSampleLevel(small, s, uv + t * vec2f(1.0, -1.0), 0.0).rgb;
  c += textureSampleLevel(small, s, uv + t * vec2f(-1.0, 1.0), 0.0).rgb;
  c += textureSampleLevel(small, s, uv + t * vec2f(1.0, 1.0), 0.0).rgb;
  return vec4f(c / 16.0 + textureSampleLevel(same, s, uv, 0.0).rgb, 1.0);
}
`);


const finish = wgslFn(/* wgsl */`
fn finish(p: vec2f, res: vec2f, src: texture_2d<f32>, bloom: texture_2d<f32>, s: sampler, exposure: f32, time: f32, fadeIn: f32) -> vec4f {
  let uv = p / res;
  let t = 1.0 / res;
  var col = textureSampleLevel(src, s, uv, 0.0).rgb;
  // edges between very bright and dark keep stair steps after averaging in linear light: smooth along them
  let m0 = seen(col, exposure);
  let nw = seen(textureSampleLevel(src, s, uv + t * vec2f(-0.5, -0.5), 0.0).rgb, exposure);
  let ne = seen(textureSampleLevel(src, s, uv + t * vec2f(0.5, -0.5), 0.0).rgb, exposure);
  let sw = seen(textureSampleLevel(src, s, uv + t * vec2f(-0.5, 0.5), 0.0).rgb, exposure);
  let se = seen(textureSampleLevel(src, s, uv + t * vec2f(0.5, 0.5), 0.0).rgb, exposure);
  let lo = min(m0, min(min(nw, ne), min(sw, se)));
  let hi = max(m0, max(max(nw, ne), max(sw, se)));
  let edge = smoothstep(0.12, 0.26, hi - lo);
  let blur = (textureSampleLevel(src, s, uv + vec2f(t.x, 0.0), 0.0).rgb + textureSampleLevel(src, s, uv - vec2f(t.x, 0.0), 0.0).rgb
            + textureSampleLevel(src, s, uv + vec2f(0.0, t.y), 0.0).rgb + textureSampleLevel(src, s, uv - vec2f(0.0, t.y), 0.0).rgb) * 0.25;
  col = max(col + clamp(col - blur, vec3f(-0.2), vec3f(0.2)) * 0.35 * (1.0 - edge), vec3f(0.0));
  if (edge > 0.0) {
    var dir = vec2f(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * 0.03, 0.008)), vec2f(-6.0), vec2f(6.0)) * t;
    var sum = vec3f(0.0);
    var wsum = 0.0;
    for (var i = 0; i < 4; i++) {
      let c = textureSampleLevel(src, s, uv + dir * ((f32(i) + 0.5) / 4.0 - 0.5), 0.0).rgb;
      let w = 1.0 / (1.0 + dot(c, vec3f(0.2126, 0.7152, 0.0722)) * exposure * 1.5);
      sum += c * w;
      wsum += w;
    }
    col = mix(col, sum / wsum, edge);
  }
  col += textureSampleLevel(bloom, s, uv, 0.0).rgb * 0.022;
  col *= exposure;
  // film curve; colours keep most of their hue on the way up instead of all running to white
  let film = aces(col * 1.5);
  let l0 = max(dot(col, vec3f(0.2126, 0.7152, 0.0722)), 1e-4);
  let hue = min(col / l0 * aces(vec3f(l0 * 1.5)).g, vec3f(1.0));
  col = mix(mix(film, hue, 0.45), vec3f(1.0), smoothstep(5.0, 40.0, l0));
  let l = dot(col, vec3f(0.2126, 0.7152, 0.0722));
  col = clamp(mix(vec3f(l), col, 0.90), vec3f(0.0), vec3f(1.0));
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.58);
  var srgb = select(1.055 * pow(col, vec3f(1.0 / 2.4)) - 0.055, col * 12.92, col <= vec3f(0.0031308));
  // half a level of noise, only so the sky does not band
  let n = fract(sin(dot(p + vec2f(fract(time * 7.31) * 311.0, fract(time * 3.17) * 173.0), vec2f(12.9898, 78.233))) * 43758.5453);
  srgb += (n - 0.5) * (1.2 / 255.0);
  return vec4f(srgb * fadeIn, 1.0);
}
fn seen(c: vec3f, exposure: f32) -> f32 {
  let l = dot(c, vec3f(0.2126, 0.7152, 0.0722)) * exposure * 1.5;
  return sqrt(l / (1.0 + l));
}
fn aces(c: vec3f) -> vec3f {
  let inm = mat3x3f(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  let outm = mat3x3f(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  let v = inm * c;
  let a = v * (v + 0.0245786) - 0.000090537;
  let b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(outm * (a / b), vec3f(0.0), vec3f(1.0));
}
`);

const LEVELS = 6;

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.width = this.height = 0;
    this.u = { res: uniform(new THREE.Vector2()), exposure: uniform(0.62), time: uniform(0), fadeIn: uniform(1) };
  }

  setSize(w, h) {
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.dispose();
    const u = this.u;
    u.res.value.set(w, h);
    this.scene = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, samples: config.msaa });
    const input = texture(this.scene.texture);
    this.down = [];
    this.up = [];
    let bw = w, bh = h, from = input;
    for (let i = 0; i < LEVELS; i++) {
      bw = Math.max(1, bw >> 1);
      bh = Math.max(1, bh >> 1);
      const rt = makeTarget(bw, bh), res = uniform(new THREE.Vector2(bw, bh));
      this.down.push({ rt, res, pass: makePass(bloomDown({ p: screenCoordinate.xy, res, src: from, s: sampler(from), first: i === 0 ? 1 : 0 })) });
      from = texture(rt.texture);
    }
    for (let i = LEVELS - 2; i >= 0; i--) {
      const d = this.down[i], rt = makeTarget(d.rt.width, d.rt.height);
      const smallTex = texture(i === LEVELS - 2 ? this.down[LEVELS - 1].rt.texture : this.up[this.up.length - 1].rt.texture);
      this.up.push({ rt, pass: makePass(bloomUp({ p: screenCoordinate.xy, res: d.res, small: smallTex, same: texture(d.rt.texture), s: sampler(smallTex) })) });
    }
    const bloom = texture(this.up[this.up.length - 1].rt.texture);
    this.finalPass = makePass(finish({ p: screenCoordinate.xy, res: u.res, src: input, bloom, s: sampler(input), exposure: u.exposure, time: u.time, fadeIn: u.fadeIn }));
  }

  render(scene, camera, output = null) {
    const r = this.renderer;
    r.setRenderTarget(this.scene);
    r.setClearColor(0x000000, 0);
    r.render(scene, camera);
    for (const d of this.down) runPass(r, d.pass, d.rt);
    for (const u of this.up) runPass(r, u.pass, u.rt);
    runPass(r, this.finalPass, output);
  }

  dispose() {
    this.scene?.dispose();
    for (const d of this.down || []) d.rt.dispose();
    for (const u of this.up || []) u.rt.dispose();
  }
}
