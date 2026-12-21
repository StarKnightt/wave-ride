// Draws cross-sections of the wave to .shots/profile.png, to shape it without the page.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { handles, pointAt } from '../src/wave/shape.js';
const xs = [75, 36, 15, 8, 3, 0, -3.2, -6.4, -9.8, -14, -19, -24, -28, -55, -80];
const cw = 480, ch = 260, cols = 4, rows = Math.ceil(xs.length / cols), W = cw * cols, H = ch * rows, buf = Buffer.alloc(W * H * 3, 250);
const dot = (x, y, c, r = 1) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = Math.round(x) + i, Y = Math.round(y) + j; if (X >= 0 && Y >= 0 && X < W && Y < H) buf.set(c, (Y * W + X) * 3); } };
xs.forEach((x, n) => {
  const ox = (n % cols) * cw, oy = Math.floor(n / cols) * ch, sc = 14;
  const at = (z, y) => [ox + cw * 0.55 + z * sc, oy + ch * 0.75 - y * sc];
  const inside = (q) => q[0] > ox && q[0] < ox + cw - 2 && q[1] > oy && q[1] < oy + ch;
  for (let z = -18; z < 15; z += 0.05) { const q = at(z, 0); if (inside(q)) dot(q[0], q[1], [200, 200, 200], 0); }
  for (let y = -2; y < 9; y++) { const q = at(0, y); dot(q[0], q[1], [255, 120, 120], 1); }
  const h = handles(x);
  for (let v = 0; v < 31; v += 0.002) { const q = at(...pointAt(h, v)); if (inside(q)) dot(q[0], q[1], v > 17.5 && v < 18.5 ? [220, 30, 30] : v > 18 ? [20, 60, 160] : [10, 140, 130], 1); }
  for (let j = 0; j < ch; j++) dot(ox, oy + j, [0, 0, 0], 0);
  for (let i = 0; i < cw; i++) dot(ox + i, oy, [0, 0, 0], 0);
});
fs.mkdirSync('.shots', { recursive: true });
fs.writeFileSync('.shots/profile.ppm', Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), buf]));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', '.shots/profile.ppm', '.shots/profile.png']);
fs.rmSync('.shots/profile.ppm');
