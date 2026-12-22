// Everything heard, made from noise and a few oscillators. One instrument, played two ways: laid out ahead for the film
// (rendered offline) or steered live on a ride.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// the loops take a moment to make; the film's soundtrack makes them while the page loads and the ride plays the same ones
const kept = new Map();
const once = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };

export class Sound {
  constructor(ctx, output = ctx.destination) {
    this.ctx = ctx;
    this.rand = rng(4471);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -11; limiter.knee.value = 12; limiter.ratio.value = 5; limiter.attack.value = 0.005; limiter.release.value = 0.28;
    this.master = this.gain(0.86);
    this.floor = this.filter('highpass', 42);
    // water over the microphone takes the top off everything
    this.ear = this.filter('lowpass', 19000, 0.5);
    this.master.connect(this.floor).connect(this.ear).connect(limiter).connect(output);
    this.air = this.gain(1);
    this.air.connect(this.master);
    // the tube: a long wet hall with hard walls
    const rate = ctx.sampleRate, hall = ctx.createConvolver(), tube = ctx.createConvolver();
    hall.buffer = once('hall ' + rate, () => this.impulse(3.2, 3.0, 0.4));
    tube.buffer = once('tube ' + rate, () => this.impulse(1.1, 3.4, 0.55, [0.011, 0.019, 0.031]));
    this.hall = this.gain(0.4); this.hall.connect(hall).connect(this.air);
    this.tube = this.gain(0); this.tubeIn = this.gain(1); this.tubeIn.connect(tube).connect(this.tube).connect(this.air);

    const white = this.white = once('white ' + rate, () => this.noise('white')), pink = this.pink = once('pink ' + rate, () => this.noise('pink')), brown = this.brown = once('brown ' + rate, () => this.noise('brown'));
    const surge = once('surge ' + rate, () => this.surging());
    // the roar: weight below, a hollow note in the middle, the curtain tearing down on the right, spray everywhere
    this.weight = this.layer(brown, [['lowpass', 190, 0.6]], { tube: 0.25 });
    this.hollow = this.layer(surge, [['bandpass', 210, 1.5]], { tube: 0.9 });
    this.hollow2 = this.layer(pink, [['bandpass', 430, 2.4]], { tube: 0.8 });
    this.curtain = this.layer(surge, [['bandpass', 950, 0.5]], { pan: 0.55, tube: 0.35 });
    this.wall = this.layer(pink, [['bandpass', 1900, 0.6]], { pan: -0.6, tube: 0.2 });
    this.hiss = this.layer(white, [['highpass', 3800, 0.5], ['lowpass', 11000, 0.5]], { pan: 0.25 });
    // the board: water running under it, and its rail when it bites
    this.run = this.layer(pink, [['bandpass', 1250, 0.7]]);
    this.chatter = this.layer(once('slap ' + rate, () => this.slaps()), [['lowpass', 900, 0.7]]);
    this.rail = this.layer(white, [['bandpass', 2600, 0.6]]);
    // outside
    this.wind = this.layer(pink, [['bandpass', 480, 0.5]]);
    this.sea = this.layer(surge, [['lowpass', 620, 0.5]], { hall: 0.3 });
    this.lap = this.layer(once('laps ' + rate, () => this.laps()), [['bandpass', 1100, 0.45]], { hall: 0.25 });
    this.distant = this.layer(brown, [['lowpass', 420, 0.5]], { hall: 0.5 });
    this.under = this.layer(brown, [['lowpass', 260, 0.9]]);
  }

  gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  filter(type, f, q = 0.7) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

  noise(kind) {
    const rate = this.ctx.sampleRate, buf = this.ctx.createBuffer(2, rate * 7, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let a = 0, b = 0, e = 0, l = 0;
      for (let i = 0; i < d.length; i++) {
        const w = this.rand() * 2 - 1;
        if (kind === 'white') d[i] = w * 0.5;
        else if (kind === 'pink') { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; e = 0.57 * e + w * 1.0526913; d[i] = (a + b + e + w * 0.1848) * 0.16; }
        else { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.2; }
      }
      this.seal(d, rate >> 2);
    }
    return buf;
  }
  /** cross-fades the ends, so a loop has no click */
  seal(d, n) { for (let i = 0; i < n; i++) { const f = i / n; d[i] = d[i] * f + d[d.length - n + i] * (1 - f); } }

  /** pink noise that heaves: water never falls evenly */
  surging() {
    const rate = this.ctx.sampleRate, long = rate * 11, buf = this.ctx.createBuffer(2, long, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c), src = this.pink ? this.pink.getChannelData(c) : this.noise('pink').getChannelData(c);
      let env = 0.7, to = 0.7, left = 0, slow = 0.7;
      for (let i = 0; i < long; i++) {
        if (left-- <= 0) { left = (0.05 + this.rand() * 0.22) * rate; to = 0.35 + this.rand() * 0.9; }
        env += (to - env) * 0.0007; slow = 0.8 + 0.2 * Math.sin((i / long) * Math.PI * 2 * 3 + c * 0.7);
        d[i] = src[i % src.length] * env * slow * 1.5;
      }
      this.seal(d, rate >> 1);
    }
    return buf;
  }
  /** the hull slapping over ripples */
  slaps() {
    const rate = this.ctx.sampleRate, long = rate * 6, buf = this.ctx.createBuffer(2, long, rate), L = buf.getChannelData(0), Rr = buf.getChannelData(1);
    let at = 0;
    while (at < long - rate * 0.2) {
      const loud = 0.2 + 0.8 * this.rand() ** 2, f = 90 + this.rand() * 170, fall = 0.012 + this.rand() * 0.03;
      let low = 0;
      for (let k = 0; k < rate * 0.14; k++) { const t = k / rate; low += ((this.rand() * 2 - 1) - low) * 0.25; const s = loud * Math.exp(-t / fall) * (Math.sin(2 * Math.PI * f * t) * 0.6 + low * 0.9); L[at + k] += s * 0.8; Rr[at + k] += s * (0.6 + 0.3 * this.rand()); }
      at += Math.floor((0.05 + this.rand() * 0.17) * rate);
    }
    return buf;
  }
  /** small water: drips and laps against the board on a calm sea */
  laps() {
    const rate = this.ctx.sampleRate, long = rate * 9, buf = this.ctx.createBuffer(2, long, rate), L = buf.getChannelData(0), Rr = buf.getChannelData(1);
    let at = rate * 0.2;
    while (at < long - rate) {
      // a gulp of water: a bubble whose note climbs as it closes
      const many = 2 + Math.floor(this.rand() * 5), pan = this.rand();
      for (let m = 0; m < many; m++) {
        const from = Math.floor(at + this.rand() * rate * 0.35), f = 380 + this.rand() * 900, up = 1 + this.rand() * 1.2, fall = 0.015 + this.rand() * 0.05, loud = 0.12 + 0.35 * this.rand();
        let ph = 0;
        for (let k = 0; k < rate * 0.2 && from + k < long; k++) { const t = k / rate; ph += (f * (1 + up * t * 5)) / rate; const s = loud * Math.exp(-t / fall) * Math.min(1, t * 900) * Math.sin(2 * Math.PI * ph); L[from + k] += s * (1 - pan * 0.7); Rr[from + k] += s * (0.3 + pan * 0.7); }
      }
      let low = 0; const n = Math.floor(rate * (0.3 + 0.5 * this.rand()));
      for (let k = 0; k < n && at + k < long; k++) { low += ((this.rand() * 2 - 1) - low) * 0.35; const e = Math.sin((Math.PI * k) / n) ** 2; L[Math.floor(at) + k] += low * e * 0.25; Rr[Math.floor(at) + k] += low * e * 0.22; }
      at += rate * (0.35 + this.rand() * 0.9);
    }
    return buf;
  }
  impulse(seconds, decay, bright, taps = []) {
    const rate = this.ctx.sampleRate, buf = this.ctx.createBuffer(2, Math.floor(rate * seconds), rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let low = 0;
      for (let i = 0; i < d.length; i++) { low += ((this.rand() * 2 - 1) - low) * bright; d[i] = low * Math.pow(1 - i / d.length, decay) * 0.5; }
      taps.forEach((t, k) => { d[Math.floor((t + c * 0.0013) * rate)] += 0.9 / (k + 1); });
    }
    return buf;
  }
  layer(buffer, filters, { pan = 0, tube = 0, hall = 0 } = {}) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer; src.loop = true; src.loopStart = 0; src.loopEnd = buffer.duration - 0.51;
    let node = src;
    const made = filters.map(([t, f, q]) => { const b = this.filter(t, f, q); node.connect(b); node = b; return b; }), level = this.gain(0);
    node.connect(level);
    let out = level;
    if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; level.connect(p); out = p; }
    out.connect(this.air);
    if (tube) { const g = this.gain(tube); out.connect(g).connect(this.tubeIn); }
    if (hall) { const g = this.gain(hall); out.connect(g).connect(this.hall); }
    src.start(0, this.rand() * 4);
    return { level: level.gain, tone: made[0].frequency };
  }
  move(param, v, at, glide) {
    const sent = this.sent ??= new Map(), was = sent.get(param);
    if (was !== undefined && Math.abs(v - was) < Math.max(Math.abs(was) * 0.012, 0.0003)) return;
    sent.set(param, v);
    param.setTargetAtTime(v, at, glide);
  }

  /** The state of things (film/film.js or ride/ride.js) turned into levels. */
  set(S, at, glide = 0.08) {
    const to = (p, v, g = glide) => this.move(p, v, at, g), inn = S.inside, far = S.drone, calm = S.flat, rise = S.rise, on = (1 - far) * (1 - calm), low = S.white, turn = clamp(Math.abs(S.turn) / 1.6), fast = clamp((S.speed - 5) / 8), t = S.time;
    const still = 1 - 0.38 * clamp((S.pod?.length || 0) / 3) * inn, heave = 0.86 + 0.14 * Math.sin(t * 1.7) * Math.sin(t * 0.61 + 1);
    to(this.weight.level, (on * lerp(0.24, 0.62, inn) * heave + 0.30 * far + calm * 0.50 * rise * rise) * still);
    to(this.weight.tone, lerp(120, 210, inn) + 80 * S.spit);
    to(this.hollow.level, still * on * inn * 1.45 * (0.8 + 0.5 * S.spit) * heave);
    to(this.hollow.tone, 185 + 60 * Math.sin(t * 0.9) * inn + 40 * S.spit, 0.2);
    to(this.hollow2.level, still * on * inn * 0.85);
    to(this.curtain.level, still * on * lerp(0.15, 0.72, inn) + 0.18 * far + calm * 0.20 * smooth(0.5, 1, rise));
    to(this.wall.level, still * on * inn * 0.24);
    to(this.hiss.level, still * on * lerp(0.06, 0.12, inn) * (0.7 + 0.3 * heave) + 0.10 * S.spit * on + 0.012 * calm);
    to(this.run.level, on * (0.06 + 0.13 * fast));
    to(this.run.tone, 900 + 900 * fast + 500 * turn);
    to(this.chatter.level, on * (0.16 + 0.22 * fast) * (1 - 0.5 * inn) + 0.03 * calm);
    to(this.rail.level, on * 0.22 * turn * turn, 0.05);
    to(this.rail.tone, 1800 + 1700 * turn);
    to(this.wind.level, 0.05 * on * (1 - inn) + 0.12 * far + 0.045 * calm);
    to(this.sea.level, 0.10 * far + calm * lerp(0.17, 0.34, rise) + 0.05 * on * (1 - inn), 0.3);
    to(this.lap.level, calm * 0.34 * (1 - 0.6 * rise), 0.2);
    to(this.distant.level, 0.55 * far, 0.05);
    to(this.under.level, 1.3 * low, 0.05);
    to(this.tube.gain, on * inn * 0.55, 0.12);
    // water over the lens is water over the microphone
    to(this.ear.frequency, clamp(19000 * Math.pow(0.02, Math.max(S.sheet * 0.75, low)), 320, 19000), 0.03);
  }

  burst(buffer, at, long) { const s = this.ctx.createBufferSource(); s.buffer = buffer; s.start(at, this.rand() * (buffer.duration - long - 0.2), long + 0.05); return s; }
  puff(buffer, at, { type = 'bandpass', f = 1000, f2 = f, q = 0.7, up = 0.01, long = 0.4, loud = 0.5, pan = 0, tube = 0.3, hall = 0.2 }) {
    const g = this.gain(0), b = this.filter(type, f, q), p = this.ctx.createStereoPanner(), e = this.gain(tube), h = this.gain(hall);
    b.frequency.setValueAtTime(f, at); b.frequency.exponentialRampToValueAtTime(f2, at + long);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + up); g.gain.exponentialRampToValueAtTime(0.0005, at + long);
    p.pan.value = pan;
    this.burst(buffer, at, long).connect(b).connect(g).connect(p).connect(this.air);
    p.connect(e).connect(this.tubeIn); p.connect(h).connect(this.hall);
  }

  /** One thing that happens once. */
  cue(kind, at, loud = 1, pan = null) {
    const r = () => this.rand();
    if (kind === 'boom') { this.puff(this.brown, at, { type: 'lowpass', f: 240, f2: 60, up: 0.05, long: 1.7, loud: 1.7 * loud, pan: 0.25, tube: 0.6 }); this.puff(this.pink, at + 0.05, { f: 900, f2: 400, up: 0.09, long: 1.3, loud: 0.5 * loud, pan: 0.4 }); }
    else if (kind === 'dunk') { this.puff(this.pink, at, { f: 1500, f2: 260, up: 0.012, long: 0.55, loud: 0.75 * loud }); for (let i = 0; i < 6; i++) this.bubble(at + 0.08 + r() * 0.6, 0.09 * loud, r() * 1.4 - 0.7); }
    else if (kind === 'spit') { this.puff(this.white, at, { f: 700, f2: 3600, q: 0.5, up: 1.15, long: 3.2, loud: 0.62 * loud, tube: 0.5 }); this.puff(this.brown, at, { type: 'lowpass', f: 130, f2: 420, up: 1.0, long: 3.0, loud: 1.7 * loud, tube: 0.7 }); }
    else if (kind === 'carve') { this.puff(this.white, at, { f: 1400, f2: 4200, q: 0.5, up: 0.35, long: 1.5, loud: 0.42 * loud, pan: 0.3 }); this.puff(this.pink, at + 0.1, { f: 600, f2: 1500, up: 0.3, long: 1.1, loud: 0.45 * loud }); }
    else if (kind === 'pump') this.puff(this.pink, at, { f: 500, f2: 1300, up: 0.05, long: 0.32, loud: 0.30 * loud, tube: 0.2 });
    else if (kind === 'splash') {
      const p = pan ?? 0.45 + r() * 0.2;
      this.puff(this.pink, at, { f: 700, f2: 2400, up: 0.02, long: 0.55, loud: 0.8 * loud, pan: p, hall: 0.4 }); this.puff(this.white, at + 0.03, { type: 'highpass', f: 2200, f2: 3800, up: 0.06, long: 0.9, loud: 0.20 * loud, pan: p });
      for (let i = 0; i < 9; i++) this.bubble(at + 0.1 + r() * 0.8, 0.10 * loud * r(), p + r() * 0.3 - 0.15);
    } else if (kind === 'clicks') this.clicks(at, loud, pan ?? -0.55);
    else if (kind === 'whistle') this.whistle(at, loud, pan ?? -0.5 + r() * 0.4);
    else if (kind === 'blow') { this.puff(this.white, at, { f: 1500, f2: 620, q: 0.8, up: 0.03, long: 0.34, loud: 0.34 * loud, pan: pan ?? 0.4, tube: 0.1, hall: 0.25 }); this.puff(this.pink, at + 0.42, { f: 700, f2: 1300, q: 1.2, up: 0.10, long: 0.22, loud: 0.10 * loud, pan: pan ?? 0.4, tube: 0 }); }
    else if (kind === 'wipe') { this.puff(this.brown, at, { type: 'lowpass', f: 500, f2: 90, up: 0.02, long: 2.3, loud: 2.4 * loud }); this.puff(this.white, at, { f: 1800, f2: 500, up: 0.01, long: 0.7, loud: 0.7 * loud }); for (let i = 0; i < 40; i++) this.bubble(at + 0.25 + r() * 2.1, 0.16 * r(), r() * 1.8 - 0.9); }
  }
  bubble(at, loud, pan) {
    const o = this.ctx.createOscillator(), g = this.gain(0), p = this.ctx.createStereoPanner(), f = 260 + this.rand() * 1100, long = 0.05 + this.rand() * 0.09;
    o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * (1.5 + this.rand()), at + long);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, at + long);
    p.pan.value = clamp(pan, -1, 1);
    o.connect(g).connect(p).connect(this.air); o.start(at); o.stop(at + long + 0.02);
  }
  /** a train of clicks that closes in on something and ends in a creak */
  clicks(at, loud, pan) {
    const rate = this.ctx.sampleRate, n = Math.floor(rate * 1.5), buf = this.ctx.createBuffer(1, n, rate), d = buf.getChannelData(0);
    let t = 0, gap = 0.055 + 0.03 * this.rand();
    while (t < 1.3) {
      const i0 = Math.floor(t * rate), e = 0.55 + 0.45 * Math.sin((Math.PI * t) / 1.3), f = 5200 + 2600 * this.rand();
      for (let k = 0; k < rate * 0.004 && i0 + k < n; k++) { const s = k / rate; d[i0 + k] += e * Math.exp(-s / 0.00042) * (Math.sin(2 * Math.PI * f * s) + 0.6 * Math.sin(2 * Math.PI * 2300 * s)); }
      gap = Math.max(0.0085, gap * 0.962); t += gap * (0.9 + 0.2 * this.rand());
    }
    const src = this.ctx.createBufferSource(), g = this.gain(0.85 * loud), p = this.ctx.createStereoPanner(), e = this.gain(0.5), lp = this.filter('lowpass', 9000);
    src.buffer = buf; p.pan.value = pan;
    src.connect(lp).connect(g).connect(p).connect(this.air); p.connect(e).connect(this.hall);
    src.start(at);
  }
  /** each animal has a tune of its own: up, over and down */
  whistle(at, loud, pan) {
    const tunes = [[[0, 5200], [0.18, 7600], [0.42, 10800], [0.6, 9200], [0.82, 6600]], [[0, 8800], [0.2, 6100], [0.4, 9000], [0.62, 6400], [0.8, 9600]], [[0, 4700], [0.3, 5600], [0.55, 9900], [0.66, 10400]]], tune = tunes[Math.floor(this.rand() * 3)];
    const o = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), g = this.gain(0), g2 = this.gain(0.12), p = this.ctx.createStereoPanner(), e = this.gain(0.9), end = tune[tune.length - 1][0], k = 0.62 + 0.10 * this.rand();
    o.frequency.setValueAtTime(tune[0][1] * k, at); o2.frequency.setValueAtTime(tune[0][1] * k * 2, at);
    for (const [t, f] of tune.slice(1)) { o.frequency.exponentialRampToValueAtTime(f * k, at + t); o2.frequency.exponentialRampToValueAtTime(f * k * 2, at + t); }
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.12 * loud, at + 0.06); g.gain.setValueAtTime(0.12 * loud, at + end - 0.12); g.gain.linearRampToValueAtTime(0, at + end);
    p.pan.value = pan;
    o.connect(g); o2.connect(g2).connect(g); g.connect(p).connect(this.air); p.connect(e).connect(this.hall);
    for (const q of [o, o2]) { q.start(at); q.stop(at + end + 0.05); }
  }
}
