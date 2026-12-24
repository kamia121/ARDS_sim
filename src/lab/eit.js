/*
 * Electrical impedance tomography computed from the lung model: tidal change in regional gas, on a 32 x 32 grid and
 * blurred to EIT's coarse resolution. Collapse and overdistension follow Costa (Intensive Care Med 2009;35:1132):
 * each pixel's compliance is compared with the best compliance that pixel reached during a falling PEEP trial.
 */
import { Sim, PBW } from './engine.js';
import { place } from './shape.js';

export const GRID = 32, PEEPS = [24, 22, 20, 18, 16, 14, 12, 10, 8, 6];
const SIGMA = 1.6, KERNEL = Array.from({ length: 11 }, (_, i) => Math.exp(-((i - 5) ** 2) / (2 * SIGMA ** 2))), KSUM = KERNEL.reduce((a, b) => a + b);

const maps = new WeakMap();
function pixels(lung) {
  let map = maps.get(lung.h);
  if (!map) {
    map = new Uint16Array(lung.n);
    for (let i = 0; i < lung.n; i++) { const [x, y] = place(lung.side[i], lung.h[i], lung.u[i]), c = v => Math.min(GRID - 1, Math.max(0, Math.floor((v + 1) / 2 * GRID))); map[i] = c(y * .84) * GRID + c(x * .7); }
    maps.set(lung.h, map);
  }
  return map;
}
function blur(a) {
  for (const [s, t] of [[1, GRID], [GRID, 1]]) {
    const out = new Float32Array(a.length);
    for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) { let v = 0; for (let k = 0; k < 11; k++) { const q = c + k - 5; if (q >= 0 && q < GRID) v += KERNEL[k] * a[r * t + q * s]; } out[r * t + c * s] = v / KSUM; }
    a = out;
  }
  return a;
}
/** Regional tidal volume (mL per pixel) between two sets of unit gas volumes. */
export function tidalImage(lung, ee, ei) { const map = pixels(lung), a = new Float32Array(GRID * GRID); for (let i = 0; i < lung.n; i++) a[map[i]] += ei[i] - ee[i]; return blur(a); }

/** Share of ventilation in the dorsal half, and centre of ventilation (0 ventral to 1 dorsal). */
export function distribution(image) { let sum = 0, dorsal = 0, cov = 0; for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) { const v = Math.max(0, image[r * GRID + c]); sum += v; if (r >= GRID / 2) dorsal += v; cov += v * (r + .5) / GRID; } return { dorsal: dorsal / sum, cov: cov / sum }; }

/** Falling PEEP trial from 24 to 6 cmH2O after opening the lung at 40 cmH2O, on a copy of the lung. */
export function titrate(lung, { vt = 6, rr = 20, breaths = 12 } = {}) {
  const L = lung.clone(); L.hold(40, 15); const steps = [];
  for (const peep of PEEPS) {
    const sim = new Sim(L, { mode: 'vc', peep, vt, rr }), b = sim.run(breaths, .02), image = tidalImage(L, sim.lastEE.gas, sim.lastEI.gas);
    // sim.lastEE is the end of the last breath and lastEI its peak, so their difference is one tidal volume.
    steps.push({ peep, image: image.map(v => Math.max(0, v) / b.dp), dp: b.dp, crs: b.crs, pplat: b.pplat, open: b.openEE, over: b.over });
  }
  const size = GRID * GRID, best = new Float32Array(size), at = new Uint8Array(size); let total = 0;
  for (let i = 0; i < size; i++) { steps.forEach((s, k) => { if (s.image[i] > best[i]) { best[i] = s.image[i]; at[i] = k; } }); }
  const peak = Math.max(...best); for (let i = 0; i < size; i++) { if (best[i] < .08 * peak) best[i] = 0; total += best[i]; }
  steps.forEach((s, k) => {
    s.collapseMap = new Float32Array(size); s.overMap = new Float32Array(size); let c = 0, o = 0;
    for (let i = 0; i < size; i++) if (best[i]) { const loss = best[i] - s.image[i]; if (k > at[i]) { c += loss; s.collapseMap[i] = loss / best[i]; } else if (k < at[i]) { o += loss; s.overMap[i] = loss / best[i]; } }
    s.collapse = c / total; s.overdist = o / total;
  });
  const openMax = steps[0].open, rising = [...steps].reverse(); let crossing = null;
  for (let k = 1; k < rising.length; k++) { const a = rising[k - 1], b = rising[k], d0 = a.collapse - a.overdist, d1 = b.collapse - b.overdist; if (d0 >= 0 && d1 < 0) { crossing = a.peep + (b.peep - a.peep) * d0 / (d0 - d1); break; } }
  if (crossing === null) crossing = rising[0].collapse < rising[0].overdist ? rising[0].peep : rising.at(-1).peep;
  const bestCrs = steps.reduce((a, b) => b.crs > a.crs ? b : a).peep;
  return {
    peep: rising.map(s => s.peep), collapse: rising.map(s => s.collapse), over: rising.map(s => s.overdist),
    truthCollapse: rising.map(s => 1 - s.open / openMax), truthOver: rising.map(s => s.over), crs: rising.map(s => s.crs), pplat: rising.map(s => s.pplat),
    crossing, bestCrs, delta: rising[0].collapse - rising.at(-1).collapse, never: 1 - openMax, best: Array.from(best), steps: rising.map(s => ({ collapseMap: Array.from(s.collapseMap), overMap: Array.from(s.overMap) }))
  };
}
