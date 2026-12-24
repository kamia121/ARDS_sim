/*
 * Schematic axial slice shared by the lung picture and the EIT image. x runs right-to-left lung (about -1.22..1.22), y ventral to
 * dorsal (-1..1). Each lung spans inner(y) to outer(y); the left inner edge bulges for the heart.
 */
export const outer = y => .3 + .92 * Math.sqrt(Math.max(0, 1 - y * y));
export const inner = (y, side) => .2 + (side ? .3 : .1) * Math.exp(-(((y + .28) / .4) ** 2)) + .1 * Math.exp((-1 - y) / .12) + .1 * Math.exp((y - 1) / .12);
const STEPS = 200, tables = [0, 1].map(side => {
  const cum = new Float32Array(STEPS + 1);
  for (let i = 0; i < STEPS; i++) { const y = -1 + 2 * (i + .5) / STEPS; cum[i + 1] = cum[i] + Math.max(0, outer(y) - inner(y, side)) * 2 / STEPS; }
  return cum;
});
export const area = side => tables[side][STEPS];
/** Lung position for a unit at area-uniform height h (0 ventral, 1 dorsal) and lateral position u (0 medial, 1 lateral). */
export function place(side, h, u) {
  const cum = tables[side], goal = h * cum[STEPS]; let lo = 0, hi = STEPS;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= goal) lo = m; else hi = m; }
  const y = -1 + 2 * (lo + (goal - cum[lo]) / (cum[hi] - cum[lo] || 1)) / STEPS, a = inner(y, side), b = outer(y);
  return [(side ? 1 : -1) * (a + u * (b - a)), y];
}
