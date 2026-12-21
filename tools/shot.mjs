// Build, open the page on the 4060, and save stills.
//   node tools/shot.mjs --views barrel,lip,exit,drone [--t 20] [--name look] [--size 1280x720] [--q high] [--bench] [--nobuild]
//   node tools/shot.mjs --cams "x,y,z,lx,ly,lz,fov;..." [--t 20]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import { serve, launch, assertGPU, watchPage, bye } from './lib/browser.mjs';

try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return fallback;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const times = String(arg('t', '20')).split(',').map(Number), name = arg('name', 'shot'), q = arg('q', 'high');
const [width, height] = String(arg('size', '1280x720')).split('x').map(Number);
const out = path.resolve(String(arg('out', '.shots')));
fs.mkdirSync(out, { recursive: true });
if (!arg('nobuild', false)) await build({ logLevel: 'error' });
const base = await serve(path.resolve('dist'));
const browser = await launch();
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
const errors = watchPage(page, { echo: !!arg('log', false) });
await page.goto(`${base}/?hud=0&hold=1&q=${q}`);
await assertGPU(page);
const started = Date.now();
await page.waitForFunction(() => window.__wr?.ready || window.__wrError, null, { timeout: 180000 });
const fail = await page.evaluate(() => window.__wrError);
if (fail) await bye(1, fail);
console.log(`[load] ${((Date.now() - started) / 1000).toFixed(1)} s`);
if (arg('without', null)) await page.evaluate((w) => { window.__wr.U.without.value = w; }, Number(arg('without')));
const views = await page.evaluate(() => window.__wr.views);
const cams = arg('cams', null);
const list = cams ? String(cams).split(';').map((c, i) => [`cam${i}`, c.split(',').map(Number)]) : String(arg('views', 'barrel,lip,exit,drone')).split(',').map((v) => [v, views[v]]);
const files = [], pod = arg('dolphins', null) ? { list: JSON.parse(String(arg('dolphins'))) } : arg('pod', null) ? String(arg('pod')).split(',').map(Number) : null, warp = arg('warp', null) ? JSON.parse(String(arg('warp'))) : null;
for (const t of times) for (const [tag, pose] of list) {
  await page.evaluate(([t, p, w, d]) => window.__wr.frame(t, p, w || undefined, d), [t, pose, warp, pod]);
  const file = path.join(out, `${name}-${tag}${times.length > 1 ? '-' + String(t).replace('.', '_') : ''}.png`);
  await page.screenshot({ path: file });
  files.push(file);
  if (errors.length) break;
}
if (arg('bench', false)) for (const [tag, pose] of list) {
  const ms = await page.evaluate(([t, p]) => window.__wr.bench(t, p), [times[0], pose]);
  console.log(`[bench] ${tag}: ${ms.toFixed(1)} ms/frame at ${width}x${height} (${q})`);
}
if (files.length > 1) {
  const cols = files.length <= 4 ? 2 : 3, w = 960, h = Math.round((w * height) / width);
  const scaled = files.map((_, i) => `[${i}:v]scale=${w}:${h}[v${i}]`).join(';'), layout = files.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|');
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `${scaled};${files.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${files.length}:layout=${layout}:fill=black`, '-frames:v', '1', '-q:v', '3', path.join(out, `${name}-sheet.jpg`)]);
}
if (errors.length) { console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 4).join('\n---\n').slice(0, 5000)); await bye(1); }
await bye(0);
