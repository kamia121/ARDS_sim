import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Lung, Sim, PATIENTS, checkVent, recruitability, strainAt, trial } from '../src/lab/engine.js';
import { titrate } from '../src/lab/eit.js';
import { settle } from '../src/lab/worker.js';
import { SCENARIOS } from '../src/lab/scenarios.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);
const page = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const runs = new Map();
const run = id => { if (!runs.has(id)) { const s = SCENARIOS.find(x => x.id === id); runs.set(id, settle(s.patients.map(kind => ({ kind, seed: 7, regional: s.regional, from: s.from, to: s.titrate ? { ...s.to, peep: Math.round(trials[kind].crossing) } : s.to })))); } return runs.get(id); };
const tests = Object.fromEntries(['high', 'low'].map(k => [k, recruitability(new Lung(k, 7))]));
const trials = Object.fromEntries(['high', 'low'].map(k => [k, titrate(new Lung(k, 7))]));

test('an open unit reaches strain 1 at the specific elastance Chiumello measured', () => { near(strainAt(13.5), 1, 1e-9, 'strain'); assert.ok(strainAt(200) <= 2); });

test('delivered volume, pressures and end-expiratory pressure agree with the settings', () => {
  for (const kind of Object.keys(PATIENTS)) {
    const s = trial(new Lung(kind), { peep: 10, vt: 6, rr: 20 }, 15), b = s.breath;
    near(b.vtkg, 6, .1, `${kind} VT`); // A compliant lung has a time constant near 1 s, so 2 s of expiration leaves a little intrinsic PEEP.
    assert.ok(b.pee >= 9.99 && b.pee < 11, `${kind} total PEEP ${b.pee}`); near(b.pplat - b.pee, b.dp, 1e-9, 'driving pressure');
    near(b.pl, b.pplat - b.ppl, 1e-9, 'transpulmonary'); near(s.lastEI.gas.reduce((a, x) => a + x, 0), b.eilv, .02 * b.eilv, `${kind} unit gas sums to lung volume`);
  }
});

test('opening shows hysteresis: more lung is open at 10 cmH2O after 45 than after 0', () => {
  const up = new Lung('high'), down = new Lung('high'); up.hold(0, 10); up.hold(10, 3); down.hold(45, 15); down.hold(10, 3);
  assert.ok(down.openFraction() > up.openFraction() + .1);
});

test('results do not depend on the time step, the number of units or the seed', () => {
  const vent = { peep: 12, vt: 6, rr: 20 }, ref = trial(new Lung('high'), vent, 25).breath;
  const fine = new Sim(new Lung('high'), vent).run(25, .005), many = trial(new Lung('high', 7, 4000), vent, 25).breath, other = trial(new Lung('high', 23), vent, 25).breath;
  for (const b of [fine, many, other]) { near(b.dp, ref.dp, .5, 'driving pressure'); near(b.openEE, ref.openEE, .03, 'open share'); }
});

test('settings outside their range are rejected', () => { assert.throws(() => checkVent({ peep: NaN }), RangeError); assert.throws(() => checkVent({ vt: 0 }), RangeError); assert.throws(() => checkVent({ mode: 'x' }), RangeError); });

test('the evidence table quotes the model', () => {
  const row = (label, high, low) => assert.ok(page.includes(`<tr><th>${label}</th><td>${high}</td><td>${low}</td>`), `${label}: model gives ${high} and ${low}`), pct = x => `${Math.round(100 * x)}%`;
  row('Lung opened between 5 and 45 cmH2O', pct(tests.high.ct), pct(tests.low.ct)); row('Lung airless at 45 cmH2O', pct(tests.high.never), pct(tests.low.never));
  row('R/I ratio', tests.high.ri.toFixed(2), tests.low.ri.toFixed(2)); row('PEEP at EIT crossing, cmH2O', trials.high.crossing.toFixed(1), trials.low.crossing.toFixed(1));
  assert.ok(page.includes(`contains ${new Lung('high').n.toLocaleString('en-US')} units`));
  near(PATIENTS.high.tissue / new Lung('high').n, .1, .02, 'tissue per cell');
});

/* Each scenario's answer and the claims made in words must hold in the model. */
test('recruitability: PEEP lowers driving pressure only in the recruitable lung', () => {
  const [a, b] = run('recruitability');
  near(a.before.openEE, b.before.openEE, .03, 'similar open share at PEEP 5'); assert.ok(a.after.dp <= a.before.dp && b.after.dp > b.before.dp + 2 && a.after.openEE - a.before.openEE > .1 && b.after.over > .1);
});
test('too much PEEP overdistends the lung that cannot open', () => { const [a, b] = run('overdistension'); assert.ok(a.after.over > .5 && a.after.openEE - a.before.openEE < .05 && b.after.over < .1 && b.after.openEE - b.before.openEE > .15); });
test('the baby lung has more than twice the tidal strain of the healthy lung', () => { const [a, b] = run('baby'); assert.ok(b.before.dynamic > 2 * a.before.dynamic && b.after.dynamic > 2 * a.after.dynamic); });
test('APRV opens the recruitable lung, and in the other holds P high above the volume-controlled peak', () => {
  const [a, b] = run('aprv'); assert.ok(a.after.openEE - a.before.openEE > .1 && b.after.openEE - b.before.openEE < .05 && b.after.fill > b.before.fill && b.after.over > 3 * a.after.over);
  near(a.after.dynamic, a.before.dynamic, .05, 'tidal strain'); assert.ok(a.after.minute < a.before.minute && b.after.minute < b.before.minute); near(a.after.rr, b.after.rr, .7, 'release rate');
  const s = new Sim(new Lung('low'), { mode: 'aprv' }); const r = s.run(3); assert.ok((r.period - r.tlow) / r.period > .85, 'most of the cycle at P high'); near(r.tlow, .33, .1, 'release about a third of a second');
});
test('a longer release more than doubles tidal strain and adds cyclic collapse', () => {
  const [a, b] = run('release'); for (const p of [a, b]) { const k = p.after.dynamic / p.before.dynamic; assert.ok(k > 2 && k < 2.8, `ratio ${k}`); assert.ok(p.after.power > p.before.power); } assert.ok(a.after.cyclic > a.before.cyclic + .05);
});
test('a stiff chest wall raises plateau pressure and lowers transpulmonary pressure', () => { const [a, b] = run('wall'); assert.ok(b.after.pplat > a.after.pplat && b.after.pl < a.after.pl && b.after.openEE < a.after.openEE); near(b.after.pplat, 30, 1.5, 'plateau near 30'); });
test('EIT misses lung that never aerates, and its crossing is higher in the recruitable lung', () => {
  const { high, low } = trials; assert.ok(low.collapse[0] < .02 && low.never > .5 && high.collapse[0] > .1 && high.crossing > low.crossing + 3);
  assert.ok(high.over.every((x, k) => high.peep[k] >= 20 || x >= high.truthOver[k] - .01), 'EIT overdistension precedes the strain limit');
});
test('patient B gives up more minute ventilation on APRV because its release volume is smaller', () => { const [a, b] = run('aprv'); assert.ok(b.after.vtkg < 6 && b.after.vtkg < a.after.vtkg - 1); near(a.before.minute, b.before.minute, .1, 'baseline minute ventilation'); });
test('a short release leaves auto-PEEP that a long release removes', () => { const r = run('release'); for (const p of r) assert.ok(p.before.pee > 14 && p.after.pee < 7); });
test('at the same P high, a stiff chest wall lowers transpulmonary pressure by more than a third and recruits less', () => {
  const [a, b] = run('aprv-wall'); near(a.after.pplat, 28, .2, 'P high reached'); near(b.after.pplat, 28, .2, 'P high reached'); near(b.after.pl + b.after.ppl, b.after.pplat, 1e-9, 'pressures sum');
  assert.ok(b.after.pl < a.after.pl * 2 / 3 && b.after.openEE - b.before.openEE < (a.after.openEE - a.before.openEE) * .6);
});
test('scenario text is complete', () => { for (const s of SCENARIOS) { assert.ok(s.choices[s.answer] && s.aim && s.watch); const args = [run(s.id), s.titrate ? [trials.high, trials.low] : null], text = [...s.short(...args), ...s.explain(...args)]; assert.equal(text.length, 6); assert.ok(!/NaN|undefined/.test(text.join())); } });

test('the plain summaries say what the model shows', () => {
  const [ra, rb] = run('recruitability'); near(ra.after.dp, ra.before.dp, .5, 'driving pressure hardly moves'); assert.ok(rb.before.openEE < .5, 'less than half of the low-recruitability lung is open');
  const [ea, eb] = run('eit'); assert.ok(eb.after.over < eb.before.over && ea.after.openEE > ea.before.openEE, 'EIT-set PEEP');
});
test('the five groups of units account for the whole lung', () => { for (const id of ['release', 'overdistension']) for (const r of run(id)) { const q = r.after.states; near(q.safe + q.over + q.cyclic + q.closed + q.consolidated, 1, 1e-6, 'sum'); near(q.safe + q.over, r.after.openEE, .02, 'open'); near(q.cyclic, r.after.cyclic, 1e-9, 'cyclic'); } });
test('counting airless neighbours as units change gives the same result as counting them all', () => {
  const s = new Sim(new Lung('high'), { mode: 'aprv', term: .25 }); s.run(8); const L = s.lung; L.reweigh(); const bin = L.bin.slice(), W = L.W.slice(); L.weigh(); assert.deepEqual(L.bin, bin); W.forEach((w, b) => near(w, L.W[b], 1e-6, 'bin weight'));
});
