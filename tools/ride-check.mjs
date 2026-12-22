// Uses the page the way a visitor does: title, film, ride, every key, a wipeout; then lets the pilot ride and measures frames.
//   node tools/ride-check.mjs [--nobuild] [--long 40]
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import { serve, launch, assertGPU, watchPage, bye } from './lib/browser.mjs';

const arg = (n, f) => { const i = process.argv.indexOf('--' + n); return i < 0 ? f : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
const out = path.resolve('.shots');
fs.mkdirSync(out, { recursive: true });
if (!arg('nobuild', false)) await build({ logLevel: 'error' });
const base = await serve(path.resolve('dist')), browser = await launch();
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }), page = await context.newPage(), errors = watchPage(page);
let failed = false;
const expect = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed = true; };
const shot = (n) => page.screenshot({ path: path.join(out, `ui-${n}.png`) }), wait = (ms) => page.waitForTimeout(ms);
const ride = (f) => page.evaluate(`(() => { const r = window.__wr.player.ride; return ${f}; })()`);

await page.goto(`${base}/?nostar`);
await assertGPU(page);
await wait(300);
await shot('1-loading');
await page.waitForSelector('#start:not([hidden])', { timeout: 180000 });
await wait(2000);
await shot('2-start');
await page.click('#play');
await wait(5000);
await page.mouse.move(200, 200);
await wait(300);
await shot('3-film');
const clock = await page.textContent('#clock');
expect(/0:0[3-9]/.test(clock), `the film runs (clock ${clock})`);
await page.click('#pause');
const at = await page.textContent('#clock');
await wait(1300);
expect(at === await page.textContent('#clock'), 'pause holds it');
await page.click('#toride');
await wait(700);
await shot('4-ride');
expect(await page.isVisible('#hint'), 'the keys are explained');
const v0 = await ride('r.v');
await page.keyboard.down('KeyA'); await wait(650); await page.keyboard.up('KeyA');
const v1 = await ride('r.v');
expect(v1 > v0 + 0.25, `A climbs the face (${v0.toFixed(2)} to ${v1.toFixed(2)})`);
await page.keyboard.down('KeyD'); await wait(650); await page.keyboard.up('KeyD');
const v2 = await ride('r.v');
expect(v2 < v1 - 0.25, `D drops down it (${v2.toFixed(2)})`);
const s0 = await ride('r.speed');
await page.keyboard.down('KeyW'); await wait(1500); await page.keyboard.up('KeyW');
const s1 = await ride('r.speed');
expect(s1 > s0 + 0.4, `W gives speed (${s0.toFixed(1)} to ${s1.toFixed(1)} m/s)`);
await page.keyboard.down('Space'); await wait(900);
expect(await ride('r.crouch') > 0.8, 'space crouches'); await shot('5-crouch');
const s2 = await ride('r.speed');
expect(s2 < s1, `and lets the curl catch up (${s2.toFixed(1)} m/s)`);
await page.keyboard.up('Space');
await page.keyboard.press('KeyC'); await wait(900); await shot('6-drone');
expect(await page.textContent('#look span') === 'drone', 'C changes to the drone');
await page.keyboard.press('KeyC');
await page.keyboard.press('KeyR'); await wait(200);
expect(Math.abs(await ride('r.x') + 11.5) < 2, 'R starts over');
// hold the crouch until the wave catches up
await page.keyboard.down('Space');
let down = false;
for (let i = 0; i < 200 && !down; i++) { await wait(100); down = await ride('r.down > 0.8'); }
await page.keyboard.up('Space');
await shot('7-wipeout');
expect(down, `falling behind the curl wipes out (${await page.textContent('#why')})`);
await wait(1200);
expect(await page.isVisible('#over'), 'the wipeout screen is up');
await shot('7-over');
await page.keyboard.press('Enter'); await wait(500);
expect(await ride('r.down === 0') && await page.isVisible('#ride'), 'and Enter rides again');
expect(await page.evaluate(() => document.pointerLockElement?.id === 'view'), 'with the mouse locked');
await page.evaluate(() => document.exitPointerLock()); await wait(400);
expect(await page.isVisible('#paused'), 'losing the mouse (Esc) pauses'); await wait(700); await shot('7-paused');
const still = await ride('r.time'); await wait(500);
expect(still === await ride('r.time'), 'the wave stands still');
await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await wait(300);
expect(await page.isVisible('#controls'), 'arrow keys and Enter reach the controls'); await shot('7-controls');
await page.keyboard.press('Escape'); await wait(200); await page.keyboard.press('Escape'); await wait(1700);
expect(await page.isVisible('#ride') && await ride('r.time') > still, 'Esc goes back, and back into the ride');
// every end can be reached: too high, too low
for (const [key, word] of [['KeyA', 'high'], ['KeyD', 'low']]) {
  await page.keyboard.press('KeyR'); await page.keyboard.down(key);
  let why = '';
  for (let i = 0; i < 80 && !why; i++) { await wait(100); why = await ride('r.down > 0 ? r.why : ""'); }
  await page.keyboard.up(key);
  expect(why.includes(word), `holding ${key}: ${why || 'nothing happens'}`);
}
// a good rider stays in, and the frames hold
await page.keyboard.press('KeyR');
await page.evaluate(() => { window.__wr.player.pilot = window.__wr.pilotAt(-11); window.__gaps = []; let l = 0; const f = (n) => { if (l) window.__gaps.push(n - l); l = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
const long = Number(arg('long', 30));
let best = 0, dolphins = false;
for (let i = 0; i < long; i++) { await wait(1000); best = Math.max(best, await ride('r.best')); if (!dolphins && await ride('r.pod > 0.95')) { dolphins = true; await shot('8-dolphins'); } if (i === 20) await shot('9-later'); }
const gaps = (await page.evaluate(() => window.__gaps)).sort((a, b) => a - b), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
console.log(`[ride] best ${best.toFixed(1)} s in the barrel, wipeouts ${await ride('r.runs')}, ${gaps.length} frames, mean ${mean.toFixed(1)} ms, p99 ${gaps[Math.floor(gaps.length * 0.99)].toFixed(1)} ms, resolution scale ${await page.evaluate(() => window.__wr.scale)}`);
expect(best > 12, 'a steady hand stays in the barrel');
expect(dolphins, 'and the dolphins come');
if (errors.length) { failed = true; console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 5).join('\n---\n').slice(0, 4000)); }
await context.close();
await bye(failed ? 1 : 0);
