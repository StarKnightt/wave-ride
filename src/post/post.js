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
fn finish(p: vec2f, res: vec2f, src: texture_2d<f32>, bloom: texture_2d<f32>, s: sampler, exposure: f32, time: f32, fadeIn: f32, lens: vec4f, froth: texture_2d<f32>, wrapS: sampler) -> vec4f {
  let raw = p / res;
  let asp = vec2f(res.x / res.y, 1.0);
  // the curve of a small wide lens: corners stay where they are, the middle comes a little nearer
  let c0 = (raw - 0.5) * asp;
  let rr = dot(c0, c0);
  let most = 0.25 * dot(asp, asp);
  var uv = 0.5 + (raw - 0.5) * (1.0 + lens.z * rr) / (1.0 + lens.z * most);
  // --- water on the glass
  var veil = 0.0;
  var rim = 0.0;
  if (lens.x > 0.01) {
    let q0 = raw * asp;
    for (var k = 0; k < 3; k++) {
      let fk = f32(k);
      let size = 3.0 + 1.7 * fk;
      let q = q0 * size + vec2f(fk * 7.3, fk * 3.1);
      let id = floor(q);
      let h1 = lhash(id + fk * 17.0);
      // each place keeps a drop for a while, then another
      let life = 2.4 + 3.0 * h1.x;
      let turn = floor(time / life + h1.y);
      let age = fract(time / life + h1.y);
      let h2 = lhash(id * 1.37 + turn * 3.1 + fk);
      let h3 = lhash(id * 2.11 + turn * 1.7 + fk + 9.0);
      if (h2.x > lens.x * (0.34 - 0.05 * fk) - 0.03) { continue; }
      let slide = age * age * 0.16 * h3.y;
      let at = 0.34 + 0.20 * vec2f(h3.x, h2.y) + vec2f(0.03 * sin(age * 9.0 + h2.x * 6.0), slide);
      var d = fract(q) - at;
      // the middle of the glass is kept clear, and so is the place where the board shows
      let mid = ((id + at - vec2f(fk * 7.3, fk * 3.1)) / size - 0.5 * asp);
      if (length(mid * vec2f(0.9, 1.0)) < 0.33 || (abs(mid.x) < 0.30 && mid.y > 0.0)) { continue; }
      let radius = (0.10 + 0.17 * h1.y) * smoothstep(0.0, 0.03, age) * (1.0 - smoothstep(0.80, 1.0, age));
      // not a circle: pulled down by its weight, uneven at the edge
      let ang = atan2(d.y, d.x);
      let shape = 1.0 + 0.15 * sin(ang * 2.0 + h2.y * 6.0) + 0.10 * sin(ang * 3.0 + h3.x * 6.0) + 0.05 * sin(ang * 5.0 + h1.x * 6.0);
      d.y *= select(1.0, 0.82, d.y > 0.0);
      let l = length(d) / max(radius * shape, 1e-3);
      if (l < 1.0) {
        // too near to be sharp: a soft-edged lens that shows a small upside-down picture of everything
        let on = 1.0 - smoothstep(0.25, 1.0, l);
        let dome = sqrt(max(1.0 - l * l, 0.0));
        uv += (-d / size * (0.9 + 0.5 * h3.x) / asp * (0.35 + 0.65 * (1.0 - dome))) * on;
        veil = max(veil, min(on * 1.6, 1.0));
        // a spark of the sun in its upper edge
        rim += 0.35 * exp(-dot(d - vec2f(-0.25, -0.45) * radius, d - vec2f(-0.25, -0.45) * radius) / (radius * radius * 0.07));
        rim += (smoothstep(0.30, 0.75, l) * (1.0 - smoothstep(0.75, 1.0, l))) * (0.13 * d.y / max(radius, 1e-3) - 0.03);
      }
    }
  }
  if (lens.y > 0.01) {
    // a few big uneven tongues of water running off it, with clear glass between them
    let q = raw * asp + vec2f(0.0, -time * 1.25);
    let e = 0.012;
    let gone = 1.0 - lens.y;
    let f0 = tongues(q);
    let edgeAt = 0.30 + 0.42 * gone + 0.22 * gone * (1.0 - raw.y);
    let in0 = smoothstep(edgeAt, edgeAt + 0.16, f0);
    let slope = vec2f(tongues(q + vec2f(e, 0.0)) - f0, tongues(q + vec2f(0.0, e)) - f0) / e;
    let rimmed = in0 * (1.0 - in0) * 4.0;
    uv += clamp(slope * 0.0048, vec2f(-0.014), vec2f(0.014)) * in0;
    veil = max(veil, in0);
    rim += rimmed * clamp(-slope.y * 0.10 - slope.x * 0.05, -0.18, 0.55) + in0 * 0.05;
  }
  uv = clamp(uv, vec2f(0.001), vec2f(0.999));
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
  if (veil > 0.0) {
    // a dense turning spiral, so that bright drops melt into it instead of leaving copies of themselves
    let far = 17.0 * t * veil * res.y / 1080.0;
    let turn0 = lhash(p + fract(time) * 61.0).x * 6.2831853;
    var soft = vec3f(0.0);
    for (var i = 0; i < 22; i++) {
      let a = f32(i) * 2.3999632 + turn0;
      soft += min(textureSampleLevel(src, s, uv + far * sqrt((f32(i) + 0.5) / 22.0) * vec2f(cos(a), sin(a)), 0.0).rgb, vec3f(4.0));
    }
    soft /= 22.0;
    col = mix(col, min(soft, vec3f(6.0)), min(veil * 1.2, 1.0)) * (1.0 + clamp(rim, -0.4, 1.4));
  }
  col += textureSampleLevel(bloom, s, uv, 0.0).rgb * 0.022;
  if (lens.w > 0.001) {
    // under it: nothing but light and bubbles, turning over
    let a = time * 1.9;
    let m = mat2x2f(cos(a), sin(a), -sin(a), cos(a));
    let q = m * c0;
    let b1 = textureSampleLevel(froth, wrapS, q * 0.55 + vec2f(time * 0.9, time * 0.4), 1.0);
    let b2 = textureSampleLevel(froth, wrapS, q * 1.4 - vec2f(time * 0.5, time * 1.1), 0.0);
    let b3 = textureSampleLevel(froth, wrapS, q * 0.21 + vec2f(-time * 0.35, time * 0.5), 2.0);
    let thick = clamp(b3.g * 0.9 + b1.r * 0.45 + b2.r * 0.25 - 0.10, 0.0, 1.0);
    let up = clamp(0.5 + (m * vec2f(0.0, 1.0)).x * c0.x + (m * vec2f(0.0, 1.0)).y * c0.y, 0.0, 1.0);
    let grit = textureSampleLevel(froth, wrapS, q * 4.6 + vec2f(-time * 2.3, time * 1.7), 0.0).b * textureSampleLevel(froth, wrapS, q * 2.7 - vec2f(time * 1.3, -time * 2.1), 0.0).g;
    let lit = smoothstep(-0.1, 1.1, up);
    let wash = mix(vec3f(0.03, 0.27, 0.34), vec3f(1.30, 1.45, 1.45), thick) * mix(vec3f(0.22, 0.62, 0.68), vec3f(1.25), lit) + vec3f(1.6) * smoothstep(0.35, 0.7, grit) * lit;
    col = mix(col, wash, smoothstep(0.0, 1.0, clamp(lens.w * 1.9 - 0.9 * (1.0 - thick), 0.0, 1.0)));
  }
  col *= exposure;
  // film curve; colours keep most of their hue on the way up instead of all running to white
  let film = aces(col * 1.5);
  let l0 = max(dot(col, vec3f(0.2126, 0.7152, 0.0722)), 1e-4);
  let hue = min(col / l0 * aces(vec3f(l0 * 1.5)).g, vec3f(1.0));
  col = mix(mix(film, hue, 0.45), vec3f(1.0), smoothstep(5.0, 40.0, l0));
  let l = dot(col, vec3f(0.2126, 0.7152, 0.0722));
  col = clamp(mix(vec3f(l), col, 0.90), vec3f(0.0), vec3f(1.0));
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.72);
  var srgb = select(1.055 * pow(col, vec3f(1.0 / 2.4)) - 0.055, col * 12.92, col <= vec3f(0.0031308));
  // half a level of noise, only so the sky does not band
  let n = fract(sin(dot(p + vec2f(fract(time * 7.31) * 311.0, fract(time * 3.17) * 173.0), vec2f(12.9898, 78.233))) * 43758.5453);
  srgb += (n - 0.5) * (1.2 / 255.0);
  return vec4f(srgb * fadeIn, 1.0);
}
// thickness of water sliding down glass
fn tongues(q: vec2f) -> f32 {
  let w = q + vec2f(0.42 * (soft2(q * vec2f(1.1, 1.9) + 5.0) - 0.5) + 0.14 * (soft2(q * vec2f(3.0, 5.3) + 9.0) - 0.5), 0.0);
  // each layer lies at its own angle, so no grid can show
  let a = vec2f(w.x * 0.95 + w.y * 0.10, w.y * 0.55 - w.x * 0.31);
  let b = vec2f(w.x * 0.80 - w.y * 0.22, w.y * 0.60 + w.x * 0.60);
  return soft2(a * vec2f(3.1, 1.3)) * 0.60 + soft2(b * vec2f(6.3, 3.1) + 11.0) * 0.30 + soft2(a.yx * vec2f(9.0, 11.0) + 3.0) * 0.10;
}
fn soft2(p: vec2f) -> f32 {
  let i = floor(p);
  let f = p - i;
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(lhash(i).x, lhash(i + vec2f(1.0, 0.0)).x, u.x), mix(lhash(i + vec2f(0.0, 1.0)).x, lhash(i + vec2f(1.0, 1.0)).x, u.x), u.y);
}
fn lhash(p: vec2f) -> vec2f {
  var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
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
  constructor(renderer, froth) {
    this.froth = froth;
    this.renderer = renderer;
    this.width = this.height = 0;
    this.u = { res: uniform(new THREE.Vector2()), exposure: uniform(0.62), time: uniform(0), fadeIn: uniform(1), /** water drops, a sheet of water, how curved the lens is, how far under */ lens: uniform(new THREE.Vector4(0, 0, 0.13, 0)) };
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
    this.finalPass = makePass(finish({ p: screenCoordinate.xy, res: u.res, src: input, bloom, s: sampler(input), exposure: u.exposure, time: u.time, fadeIn: u.fadeIn, lens: u.lens, froth: texture(this.froth), wrapS: sampler(texture(this.froth)) }));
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
