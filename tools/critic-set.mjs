// Everything the critic needs to judge a build, in one folder: a strip of 8 moving frames per shot, one full-size still of each,
// and the still next to reference photos.
//   node tools/critic-set.mjs 3        -> .shots/critic3/
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import { serve, launch, assertGPU, watchPage, bye } from './lib/browser.mjs';

const out = path.resolve('.shots', `critic${process.argv[2] || 3}`);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
await build({ logLevel: 'error' });
const base = await serve(path.resolve('dist')), browser = await launch(), page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }), errors = watchPage(page);
await page.goto(`${base}/?hud=0&hold=1&q=high`);
await assertGPU(page);
await page.waitForFunction(() => window.__wr?.ready || window.__wrError, null, { timeout: 180000 });
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
const stack = (files, cols, w, h, file) => {
  const cells = files.map((_, i) => `[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:black,setsar=1[v${i}]`).join(';'), layout = files.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|');
  ff(...files.flatMap((f) => ['-i', f]), '-filter_complex', `${cells};${files.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${files.length}:layout=${layout}:fill=black`, '-frames:v', '1', '-q:v', '2', file);
};
const save = async (t, name) => { await page.evaluate((t) => window.__wr.film(t), t); const f = path.join(out, name); await page.screenshot({ path: f }); return f; };
const SHOTS = { '1-barrel': [0, 5.1, 0, ['barrel', 'lip']], '2-drone': [5.3, 8.5, 6.8, ['drone']], '3-squeeze': [8.7, 13.5, 10.9, ['barrel', 'lip']], '4a-dolphins-arrive': [13.8, 19.2, 17.4, ['dolphins', 'face', 'barrel']], '4b-dolphins-beside': [19.4, 26.8, 20.4, ['dolphins', 'face', 'barrel']], '5-exit': [28, 33.6, 30.6, ['exit', 'barrel']], '6-carve': [34, 40.8, 36.5, ['exit', 'drone']], '7-next-wave': [41.4, 50, 49, ['face', 'exit', 'drone']] };
for (const [name, [a, b, still, dirs]] of Object.entries(SHOTS)) {
  const strip = [];
  for (let i = 0; i < 8; i++) strip.push(await save(a + ((b - a) * i) / 7, `_${i}.png`));
  stack(strip, 2, 960, 540, path.join(out, `strip-${name}.jpg`));
  // the same shot a tenth of a second apart, to see how things move
  const fast = [];
  for (let i = 0; i < 6; i++) fast.push(await save(still + i * 0.1, `_${i}.png`));
  stack(fast, 3, 640, 360, path.join(out, `motion-${name}.jpg`));
  const full = await save(still, `still-${name}.png`), photos = dirs.filter((d) => fs.existsSync(path.join('refs', d))).flatMap((d) => fs.readdirSync(path.join('refs', d)).filter((f) => /jpe?g|png|webp/i.test(f)).slice(0, 3).map((f) => path.join('refs', d, f))).slice(0, 3);
  stack([full, ...photos], 2, 960, 540, path.join(out, `pair-${name}.jpg`));
}
for (const f of fs.readdirSync(out)) if (f.startsWith('_')) fs.rmSync(path.join(out, f));
console.log(fs.readdirSync(out).join('\n'));
if (errors.length) await bye(1, errors.slice(0, 3).join('\n'));
await bye(0);
