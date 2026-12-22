// Stills and strips of the ride, stepped by hand so that every run gives the same pictures.
//   node tools/ride-stills.mjs --plan '[{"name":"a","t":3.2,"view":0,"yaw":-0.6,"pitch":0,"depth":-11}]' [--size 1920x1080] [--out .shots/ride] [--type jpg] [--nobuild] [--log 40]
//   a plan entry may give "ts": [..] or "from","to","step" for a strip; --sheet n puts everything on one sheet n wide
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import { serve, launch, assertGPU, watchPage, bye } from './lib/browser.mjs';

try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
const arg = (n, f) => { const i = process.argv.indexOf('--' + n); if (i < 0) return f; const v = process.argv[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const [width, height] = String(arg('size', '1920x1080')).split('x').map(Number), out = path.resolve(String(arg('out', '.shots/ride'))), type = arg('type', 'jpg');
fs.mkdirSync(out, { recursive: true });
if (!arg('nobuild', false)) await build({ logLevel: 'error' });
const base = await serve(path.resolve('dist')), browser = await launch(), page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 }), errors = watchPage(page);
await page.goto(`${base}/?hud=0&hold=1`);
await assertGPU(page);
await page.waitForFunction(() => window.__wr?.ready || window.__wrError, null, { timeout: 180000 });
const fail = await page.evaluate(() => window.__wrError);
if (fail) await bye(1, fail);
if (arg('log', false)) console.log(await page.evaluate(([long, at]) => {
  const r = window.__wr.ride(), hand = window.__wr.pilotAt(at), t0 = r.time, lines = [];
  for (let i = 0; i < long * 60; i++) { r.events.length = 0; r.step(1 / 60, hand(r)); const S = r.now();
    // where a leaping one stands in the picture: 0 is the middle, 1 the edge
    for (const d of S.school.list) if (d.air && Math.abs(d.blend - 0.5) < 0.008) { const { Vector3 } = window.__wr.THREE, p = S.pose, q = new Vector3(...d.at).sub(p.pos), right = new Vector3().crossVectors(p.look, p.up).normalize(), z = q.dot(p.look), k = Math.tan(p.fov * Math.PI / 360) * z; lines.push(`  apex ${(r.time - t0).toFixed(2)} at ${(q.dot(right) / k / 1.778).toFixed(2)} ${(q.dot(p.up) / k).toFixed(2)}, ${q.length().toFixed(1)} m off, ${d.up.toFixed(2)} m up, wall pod ${S.pod.length}`); }
    for (const e of r.events) if (e[0] === 'sea' || e[0] === 'wipe') lines.push(`${(r.time - t0).toFixed(2)} ${e.slice(1).map((q) => typeof q === 'number' ? q.toFixed(2) : q).join(' ')} ${e[0] === 'wipe' ? r.why : ''}`); }
  return lines.join('\n');
}, [Number(arg('log')), Number(arg('depth', -11))]));
const plan = JSON.parse(arg('plan', '[]')), files = [];
for (const p of plan) {
  const ts = p.ts || (p.from !== undefined ? Array.from({ length: Math.round((p.to - p.from) / p.step) + 1 }, (_, i) => p.from + i * p.step) : [p.t]);
  await page.evaluate((p) => {
    const r = window.__r = window.__wr.ride();
    r.view = p.view || 0;
    window.__t0 = r.time;
    window.__hand = p.keys ? () => ({ up: 0, down: 0, pump: 0, crouch: 0, ...p.keys }) : window.__wr.pilotAt(p.depth ?? -11);
  }, p);
  for (const [i, t] of ts.entries()) {
    const said = await page.evaluate(async ([p, t]) => {
      const r = window.__r;
      while (r.time - window.__t0 < t - 1e-6) {
        r.step(1 / 60, window.__hand(r));
        Object.assign(r.gaze, { yaw: p.yaw || 0, pitch: p.pitch || 0 });
        const S = r.now();
        // "near": [which, x, y, z] puts the eye beside one of them, to look at skin and water close up
        if (p.near) { const d = S.school.list[p.near[0]], { Vector3 } = window.__wr.THREE, at = new Vector3(...(p.fix ? window.__fix ??= [...d.at] : d.at)); if (p.level !== undefined) at.y = d.sea + p.level; const pos = at.clone().add(new Vector3(p.near[1], p.near[2], p.near[3])); S.pose = { pos, look: at.sub(pos).normalize(), up: new Vector3(0, 1, 0), fov: p.fov || 40 }; S.wet = 0; S.sheet = 0; S.exposure = 0.68; S.bend = 0; }
        if (r.time - window.__t0 > t - 0.06) await window.__wr.show(S);
      }
      return r.school.team.map((d) => `${d.state}:${d.x.toFixed(1)},${d.y.toFixed(2)},${d.z.toFixed(1)}`).join(' ') + ` | board ${r.x.toFixed(1)} s ${r.s.toFixed(1)}`;
    }, [p, t]);
    const file = path.join(out, `${p.name}${ts.length > 1 ? '-' + String(i).padStart(2, '0') : ''}.${type}`);
    await page.screenshot({ path: file, ...(type === 'jpg' ? { type: 'jpeg', quality: 94 } : {}), ...(p.clip ? { clip: p.clip } : {}) });
    files.push(file);
    console.log(path.basename(file), t.toFixed(2), said);
    if (errors.length) break;
  }
  if (errors.length) break;
}
if (arg('sheet', false) && files.length > 1 && !errors.length) {
  const cols = Number(arg('sheet')), w = Number(arg('cell', 640)), h = Math.round((w * (plan[0].clip?.height || height)) / (plan[0].clip?.width || width));
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}:v]scale=${w}:${h}:flags=lanczos[v${i}]`).join(';')};${files.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|')}:fill=black`, '-frames:v', '1', '-q:v', '2', path.join(out, String(arg('name', 'sheet')) + '.jpg')]);
}
if (errors.length) { console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 4).join('\n---\n').slice(0, 6000)); await bye(1); }
await bye(0);
