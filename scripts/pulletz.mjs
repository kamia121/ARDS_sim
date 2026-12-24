/*
 * Replays the maneuver of Pulletz 2012 (doi:10.1186/2049-6958-7-44) in the regional lung: a step from PEEP to 35 cmH2O,
 * held for a minute, then a passive release to the same PEEP. As in the study, the gas curves of the front and back
 * halves are fitted with two exponentials. The study found, in ARDS and at PEEP 0, 8 and 15, a longer fast time constant
 * at the back on inflation and a shorter one at the back on deflation. Run: node scripts/pulletz.mjs [patient] [seed]
 */
import { Sim } from '../src/lab/engine.js';
import { RegionalLung } from '../src/lab/regions.js';
import { pathToFileURL } from 'node:url';

const DT = .02, STEP = 2;
/** Least-squares fit of c + a1 exp(-t/fast) + a2 exp(-t/slow), both terms of one sign, on a grid of time constants. */
export function fit(y, dt) {
  let best = { error: Infinity }; const n = y.length;
  const solve3 = (S, Y) => { const M = S.map((r, i) => [...r, Y[i]]); for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) if (q !== p) { const f = M[q][p] / M[p][p]; for (let k = p; k < 4; k++) M[q][k] -= f * M[p][k]; } return M.map((r, i) => r[3] / r[i]); };
  for (let fast = .08; fast < 3; fast *= 1.08) for (let slow = fast * 1.5; slow < 30; slow *= 1.25) {
    const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Y = [0, 0, 0], u = Math.exp(-dt / fast), w = Math.exp(-dt / slow); let a = 1, b = 1, yy = 0;
    for (let j = 0; j < n; j++) { const X = [1, a, b]; for (let p = 0; p < 3; p++) { Y[p] += X[p] * y[j]; for (let q = 0; q < 3; q++) S[p][q] += X[p] * X[q]; } yy += y[j] * y[j]; a *= u; b *= w; }
    const c = solve3(S, Y); if (!(c[1] * c[2] > 0)) continue; const error = yy - c.reduce((t, x, p) => t + x * Y[p], 0);
    if (error < best.error) best = { error, fast, slow, share: c[1] / (c[1] + c[2]) };
  }
  return best;
}
const reach = (y, dt) => { const end = y.at(-1), k = y.findIndex(v => Math.abs(v - y[0]) >= .632 * Math.abs(end - y[0])); return k * dt; };
export function replay(kind, seed, peep, relative, n = 8000) {
  const lung = new RegionalLung(kind, seed, n, relative); lung.hold(35, 45); const s = new Sim(lung, { peep }); s.run(30, DT); const L = s.lung;
  const go = (target, seconds) => { const front = [], back = []; let paw = L.pa; for (let k = 0; k < seconds / DT; k++) { if (k % STEP === 0) { front.push(L.Vr[0] + L.Vr[1]); back.push(L.Vr[2] + L.Vr[3]); } paw += (target - paw) * (1 - Math.exp(-DT / .04)); L.step((paw - L.pa) / L.resistance * 1000, DT); } return Object.fromEntries(Object.entries({ front, back }).map(([k, y]) => [k, { ...fit(y, DT * STEP), t63: reach(y, DT * STEP) }])); };
  return { inflation: go(35, 60), deflation: go(peep, 20) };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [kind = 'high', seed = 7, back = 1] = process.argv.slice(2);
  for (const peep of [0, 8, 15]) { const r = replay(kind, +seed, peep, [1, 1, +back, +back]); console.log(kind, 'seed', seed, 'back x', back, 'PEEP', peep, Object.entries(r).map(([k, v]) => `${k}: ` + Object.entries(v).map(([h, f]) => `${h} fast ${f.fast.toFixed(2)} slow ${f.slow.toFixed(1)} share ${f.share.toFixed(2)} t63 ${f.t63.toFixed(2)}`).join(', ')).join(' | ')); }
}
