// The film's soundtrack, laid out against the same clock as the picture and rendered ahead of time.
import { Sound } from './sound.js';
import { filmAt, CUES, CUTS, FILM_LENGTH } from '../film/film.js';

export async function renderSoundtrack(rate = 48000) {
  const ctx = new OfflineAudioContext(2, Math.ceil(FILM_LENGTH * rate), rate), s = new Sound(ctx);
  s.master.gain.setValueAtTime(0, 0);
  s.master.gain.linearRampToValueAtTime(0.86, 0.12);
  s.master.gain.setValueAtTime(0.86, FILM_LENGTH - 0.35);
  s.master.gain.linearRampToValueAtTime(0, FILM_LENGTH - 0.01);
  // the levels are set in steps small enough not to be heard, and jump with the picture at a cut
  for (let i = 0; i / 20 < FILM_LENGTH; i++) { const t = i / 20; s.set(filmAt(t), t, i === 0 || CUTS.some((c) => t > c - 1e-6 && t < c + 0.05 - 1e-6) ? 0.015 : 0.07); }
  for (const [t, kind, loud] of CUES) s.cue(kind, t, loud);
  return ctx.startRendering();
}

export function toWav(buffer) {
  const n = buffer.length, ch = 2, bytes = new Uint8Array(44 + n * ch * 2), v = new DataView(bytes.buffer), rate = buffer.sampleRate;
  const text = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const L = buffer.getChannelData(0), Rr = buffer.getChannelData(1);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, Rr[i])) * 32767, true); }
  return bytes;
}

/** The same instrument on a ride: follows the state and what has just happened. */
export function liveEars(ctx, output) {
  const s = new Sound(ctx, output);
  let next = 0;
  return {
    sound: s,
    update(S, events) {
      const at = ctx.currentTime + 0.01;
      s.set(S, at, 0.06);
      for (const [kind] of events) if (kind === 'pump' || kind === 'spit' || kind === 'wipe') s.cue(kind, at, 1);
      // dolphins on the open water: [_, what, how loud, where, how much later]
      for (const [kind, what, loud, pan, later] of events) {
        if (kind !== 'sea') continue;
        if (what === 'plunge') s.cue('splash', at + later, 1.25 * loud, pan);
        else if (what === 'leap') s.cue('splash', at, 0.5 * loud, pan);
        else if (what === 'blow') s.cue('blow', at, 1.2 * loud, pan);
        else if (what === 'call') s.cue(s.rand() < 0.6 ? 'clicks' : 'whistle', at, 0.9 * loud, pan);
      }
      if (S.pod.length && S.time > next) { next = S.time + 1.1 + s.rand() * 1.6; s.cue(s.rand() < 0.5 ? 'clicks' : 'whistle', at, 0.75); }
    },
  };
}
