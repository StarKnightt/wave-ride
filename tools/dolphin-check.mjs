// Rides for some minutes without drawing and measures what the open-water dolphins do: how near they come to the board,
// the eye, the wall and the lip, how often they leap, how soon one is in view.
//   node tools/dolphin-check.mjs [--minutes 4]
globalThis.location = { search: '' };
const { Ride } = await import('../src/ride/ride.js');
const { surfaceAt } = await import('../src/wave/surface.js');
const { Vector3 } = await import('three/webgpu');
const minutes = Number(process.argv[process.argv.indexOf('--minutes') + 1]) || 4;
const hand = (depth) => (r) => { const lag = depth - r.s; return { up: r.v < 8.2 || (lag > 1 && r.v < 9.0) ? 1 : 0, down: r.v > 9.6 ? 1 : 0, pump: lag > -1.5 ? 1 : 0, crouch: lag < -4 ? 1 : 0 }; };
const wild = (r) => { const t = r.time; return { up: Math.sin(t * 1.3) > 0.3 ? 1 : 0, down: Math.sin(t * 1.3) < -0.4 ? 1 : 0, pump: Math.sin(t * 0.21) > -0.3 ? 1 : 0, crouch: Math.sin(t * 0.21) < -0.8 ? 1 : 0 }; };
let bad = false;
for (const [name, steer, view] of [['deep', hand(-14), 0], ['middle', hand(-8), 0], ['mouth', hand(-3), 0], ['open face', hand(8), 0], ['wild', wild, 0], ['drone', hand(-8), 1]]) {
  const r = new Ride(); r.view = view;
  const start = r.time, leaps = [], P = new Vector3(), A = new Vector3();
  let board = 99, eye = 99, lipNear = 99, wall = 99, seen = null, cost = 0, lipAt = '', airNear = 99, pairs = 0, each = 99;
  for (let i = 0; i < minutes * 3600; i++) {
    r.events.length = 0; r.step(1 / 60, steer(r));
    const S = r.now();
    for (const e of r.events) if (e[0] === 'sea' && e[1] === 'leap') { const t = r.time - start; if (leaps.length && t - leaps.at(-1) < 1) pairs++; else leaps.push(t); }
    if (S.hidden) continue;
    for (const a of S.school.list) for (const b of S.school.list) if (a !== b) each = Math.min(each, Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]));
    for (const d of S.school.list) {
      const o = d.matrix.elements, F = new Vector3(o[0], o[1], o[2]);
      const inView = P.set(...d.at).sub(S.pose.pos), z = inView.dot(S.pose.look), k = Math.tan((S.pose.fov * Math.PI) / 360) * z, right = A.crossVectors(S.pose.look, S.pose.up).normalize();
      if (seen === null && z > 0 && d.up > -0.75 && Math.abs(inView.dot(right)) < k * 1.7 && Math.abs(inView.dot(S.pose.up)) < k * 0.95) seen = r.time - start;
      for (const s of [-1.1, -0.55, 0, 0.55, 1.05]) {
        P.set(...d.at).addScaledVector(F, s); P.y -= 0.5 * S.school.list[0].size * d.arch * s * s;
        const near = P.distanceTo(S.board.p) - 0.25; if (near < board) board = near;
        eye = Math.min(eye, P.distanceTo(S.pose.pos) - 0.25);
        if (d.up > -0.4 && i % 4 === 0) {
          // the falling lip and the face, as points of the sheet at this x
          for (let v = 8; v <= 18.5; v += 0.5) { const q = surfaceAt(r.warp, P.x, v).p, gap = Math.hypot(q[1] - P.y, q[2] - P.z) - 0.25; if (v > 13) { if (gap < lipNear) { lipNear = gap; lipAt = `${(r.time - start).toFixed(1)} s, x ${P.x.toFixed(1)} z ${P.z.toFixed(1)}, ${d.air ? 'in the air' : 'swimming'}`; } } else wall = Math.min(wall, gap); }
          if (d.air) airNear = Math.min(airNear, near);
        }
      }
    }
  }
  const gaps = leaps.slice(1).map((t, i) => t - leaps[i]);
  console.log(`${name.padEnd(10)} first in view ${seen?.toFixed(1)} s | ${leaps.length} leaps (${pairs} pairs), ${Math.min(...gaps).toFixed(1)}-${Math.max(...gaps).toFixed(1)} s apart | nearest: board ${board.toFixed(1)} m, in the air ${airNear.toFixed(1)} m, eye ${eye.toFixed(1)} m, wall ${wall.toFixed(1)} m, lip ${lipNear.toFixed(1)} m (${lipAt}), each other ${each.toFixed(1)} m`);
  if (!(seen < 3) || board < 0.3 || eye < 0.5 || lipNear < 0.05 || airNear < 1.5) { bad = true; console.log('  FAIL'); }
}
process.exit(bad ? 1 : 0);
