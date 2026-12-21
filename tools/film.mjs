// Stills of the film at given times, on the 4060, and a contact sheet of them.
//   node tools/film.mjs --t 0.6,3,7 [--name film] [--size 1280x720] [--q high] [--cols 3] [--cell 640] [--bench] [--nobuild]
//   node tools/film.mjs --from 14 --to 20 --step 1
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import { serve, launch, assertGPU, watchPage, bye } from './lib/browser.mjs';

try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); if (i < 0) return fallback; const v = process.argv[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const name = arg('name', 'film'), q = arg('q', 'high'), [width, height] = String(arg('size', '1280x720')).split('x').map(Number);
const out = path.resolve(String(arg('out', '.shots')));
fs.mkdirSync(out, { recursive: true });
if (!arg('nobuild', false)) await build({ logLevel: 'error' });
const base = await serve(path.resolve('dist'));
const browser = await launch();
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
const errors = watchPage(page);
await page.goto(`${base}/?hud=0&hold=1&q=${q}`);
await assertGPU(page);
await page.waitForFunction(() => window.__wr?.ready || window.__wrError, null, { timeout: 180000 });
const fail = await page.evaluate(() => window.__wrError);
if (fail) await bye(1, fail);
let times = [];
if (arg('from', null) !== null) for (let t = Number(arg('from')); t <= Number(arg('to')) + 1e-6; t += Number(arg('step', 0.5))) times.push(Number(t.toFixed(4)));
else if (arg('t', null)) times = String(arg('t')).split(',').map(Number);
const files = [];
for (const t of times) {
  await page.evaluate((t) => window.__wr.film(t), t);
  const file = path.join(out, `${name}-${t.toFixed(2).replace('.', '_')}.png`);
  await page.screenshot({ path: file });
  files.push(file);
  if (errors.length) break;
}
if (files.length > 1 && !errors.length) {
  const cols = Number(arg('cols', 3)), w = Number(arg('cell', 640)), h = Math.round((w * height) / width);
  const scaled = files.map((_, i) => `[${i}:v]scale=${w}:${h}[v${i}]`).join(';'), layout = files.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|');
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `${scaled};${files.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${files.length}:layout=${layout}:fill=black`, '-frames:v', '1', '-q:v', '3', path.join(out, `${name}-sheet.jpg`)]);
}
if (arg('bench', false)) {
  let worst = 0;
  for (const t of [0.5, 2, 4, 5.3, 6.5, 7.6, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27.5, 29.5, 31, 33, 35, 37, 38.5, 40, 42, 44, 46, 48]) { const ms = await page.evaluate((t) => window.__wr.benchFilm(t, 60), t); worst = Math.max(worst, ms); console.log(`[bench] ${t} s: ${ms.toFixed(1)} ms/frame at ${width}x${height} (${q})`); }
  console.log(`[bench] worst ${worst.toFixed(1)} ms = ${(1000 / worst).toFixed(0)} fps`);
}
if (errors.length) { console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 4).join('\n---\n').slice(0, 5000)); await bye(1); }
await bye(0);
