import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Lung, Sim } from '../src/lab/engine.js';
import { RegionalLung } from '../src/lab/regions.js';
import { settle } from '../src/lab/worker.js';
import { SCENARIOS } from '../src/lab/scenarios.js';
import { replay } from '../scripts/pulletz.mjs';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);
const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('regions keep the gas they are given, and at rest they share one pressure', () => {
  const s = new Sim(new RegionalLung('high', 7, 8000), { mode: 'aprv' }); s.run(5); const L = s.lung;
  near(L.Vr.reduce((a, b) => a + b, 0), L.V, 1e-6, 'regional volumes sum'); near(L.unitGas().reduce((a, x) => a + x, 0), L.V, .02 * L.V, 'unit gas sums');
  const V = L.V; for (let k = 0; k < 500; k++) L.step(0, .01); near(L.V, V, .5, 'no gas is lost with the airway closed'); near(Math.max(...L.P) - Math.min(...L.P), 0, .2, 'pressures equalize');
});
test('when there is time to empty, the regional lung behaves like the undivided one', () => {
  const [a, b] = [Lung, RegionalLung].map(K => new Sim(new K('high', 7), { peep: 10 }).run(25)); near(a.dp, b.dp, .5, 'driving pressure'); near(a.openEE, b.openEE, .02, 'open share');
});
// A region with almost no open lung empties within a few steps, so its pressure is approximate and the lesson does not quote it.
test('the regional pressures that the lesson quotes do not depend on the time step', () => {
  for (const kind of ['high', 'low']) { const [a, b] = [.01, .005].map(dt => new Sim(new RegionalLung(kind, 7, 8000), { mode: 'aprv' }).run(12, dt)); a.trapped.forEach((p, r) => { if (a.openRegions[r] >= .05) near(p, b.trapped[r], .5, `${kind} region ${r}`); }); }
});
test('a short release leaves the least pressure at the back, whichever lung is drawn', () => {
  const s = SCENARIOS.find(x => x.id === 'aprv-regions');
  for (const seed of [7, 23]) for (const { before, after } of settle(s.patients.map(kind => ({ kind, seed, regional: true, from: s.from, to: s.to })))) {
    assert.ok(Math.max(...before.trapped) - Math.min(...before.trapped) < 1, 'even on volume control'); assert.equal(after.trapped.indexOf(Math.min(...after.trapped)), 3); assert.ok(after.trapped[0] - after.trapped[3] > 3); assert.ok(after.holdPee > after.trapped[3] + 2 && after.holdPee < after.trapped[0]);
  }
});
// The table in the evidence page: at which PEEP the back half fills more slowly and empties faster than the front half.
for (const [kind, column] of [['high', 1], ['low', 2]]) for (const seed of [7, 23]) test(`the comparison with Pulletz 2012 is reported as it came out: ${kind}, lung ${seed}`, () => {
  const at = { inflation: [], deflation: [] };
  for (const peep of [0, 8, 15]) { const r = replay(kind, seed, peep); if (r.inflation.back.t63 > r.inflation.front.t63) at.inflation.push(peep); if (r.deflation.back.t63 < r.deflation.front.t63) at.deflation.push(peep); }
  const words = { '': 'Not at any PEEP', 0: 'PEEP 0 only', '0,8,15': 'PEEP 0, 8 and 15' }, cell = label => page.match(new RegExp(`<th>${label}</th>(.*?)</tr>`))[1].split('</td>')[column].replace('<td>', '');
  assert.equal(cell('Back fills more slowly'), words[at.inflation.join()]); assert.equal(cell('Back empties faster'), words[at.deflation.join()]);
});
test('tripling resistance at the back slows emptying there at every PEEP', () => { for (const peep of [0, 8, 15]) { const r = replay('high', 7, peep, [1, 1, 3, 3]).deflation; assert.ok(r.back.t63 > r.front.t63, `PEEP ${peep}`); } });
