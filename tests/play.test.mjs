import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, PEEPS, VTS, START, USUAL_VT, arrival, deal, result, score, target } from '../src/lab/cases.js';
import { TABLE } from '../src/lab/cases.data.js';
import { feedback } from '../src/lab/play.js';
import { settleCase, START_VENT } from '../scripts/cases.mjs';

const settings = PEEPS.flatMap(peep => VTS.map(vt => ({ peep, vt }))), GAIN = ['opens', 'wet'], LITTLE = ['filled', 'late', 'tiny'];

test('the stored table matches the model', () => {
  assert.equal(START.peep, START_VENT.peep); assert.equal(START.vt, START_VENT.vt);
  CASES.forEach((c, k) => { const i = (3 * k + 1) % PEEPS.length, j = (2 * k + 1) % VTS.length; assert.deepEqual(settleCase(c, PEEPS[i], VTS[j]), TABLE[c.id][i][j], `${c.id}: run node scripts/cases.mjs`); });
});
test('the target scores 100, nothing scores more, and a CT costs points', () => { for (const c of CASES) { const t = target(c.id); assert.equal(score(c.id, t).points, 100); assert.equal(score(c.id, t, true).points, 90); assert.ok(settings.every(s => { const { points } = score(c.id, s); return points >= 0 && points <= 100; })); } });
test('no target uses a tidal volume above 6 mL/kg, and larger breaths always cost points', () => { for (const c of CASES) { assert.ok(target(c.id).vt <= USUAL_VT); for (const { peep, vt } of settings) if (vt > USUAL_VT) assert.ok(score(c.id, { peep, vt }).points <= 100 - 10 * (vt - USUAL_VT)); } });
test('recruitable lungs need more PEEP, and each group would do badly at the target of the other', () => {
  for (const a of GAIN) for (const b of LITTLE) { const x = target(a), y = target(b); assert.ok(x.peep >= y.peep + 8, `${a} ${b}`); assert.ok(score(b, { peep: x.peep, vt: 6 }).points < 70 && score(a, { peep: y.peep, vt: 6 }).points < 70, `${a} ${b}`); }
});
test('driving pressure gives the clue the task text promises', () => {
  const dp = (id, peep) => result(id, { peep, vt: 6 }).dp;
  for (const id of [...GAIN, 'wall']) assert.ok(Math.abs(dp(id, 16) - dp(id, 5)) < .6, `${id} level`); for (const id of LITTLE) assert.ok(dp(id, 16) - dp(id, 5) > 2, `${id} climbs`);
});
test('a stiff chest wall needs more PEEP than its plateau pressure suggests', () => { const t = target('wall'); assert.ok(t.peep >= 18 && t.pplat > 30 && t.over < .02, JSON.stringify(t)); });
test('a game has five different patients, one of each kind first, and hides the last three', () => {
  for (let k = 0; k < 200; k++) { const g = deal(); assert.equal(new Set(g.map(x => x.id)).size, 5); assert.ok(GAIN.includes(g[0].id) && ['filled', 'late'].includes(g[1].id)); assert.deepEqual(g.map(x => x.hidden), [false, false, true, true, true]); }
});
test('feedback always explains a score', () => { for (const c of CASES) for (const s of settings) { const r = score(c.id, s), text = feedback(r); assert.ok(text.length && !/NaN|undefined/.test(text.join())); assert.equal(text.some(t => t.includes('lost no points')), r.points === 100, `${c.id} ${JSON.stringify(s)}`); } });
test('the feedback accounts for every point', () => {
  for (const c of CASES) for (const s of settings) for (const ct of [false, true]) {
    const r = score(c.id, s, ct), listed = [...feedback(r).join(' ').matchAll(/−(\d+) points/g)].reduce((sum, m) => sum + +m[1], 0);
    assert.equal(r.points, Math.max(0, 100 - listed), `${c.id} ${JSON.stringify(s)}`);
  }
});
test('the first patient can be solved by PEEP alone, and one setting for everyone does not win', () => {
  assert.equal(arrival(0).vt, USUAL_VT); assert.equal(arrival(1).vt, START.vt);
  for (const id of GAIN) assert.equal(Math.max(...PEEPS.map(peep => score(id, { peep, vt: arrival(0).vt }).points)), 100);
  for (const { peep, vt } of settings) assert.ok(CASES.reduce((sum, c) => sum + score(c.id, { peep, vt }).points, 0) / CASES.length <= 70, `${peep} ${vt}`);
});
test('the driving pressure rule in the task text scores at least 75 in every patient at 6 mL/kg', () => {
  for (const c of CASES) { const dp = PEEPS.map(peep => result(c.id, { peep, vt: 6 }).dp), low = Math.min(...dp), peep = PEEPS.filter((_, i) => dp[i] <= low + .5 + 1e-9).at(-1); assert.ok(score(c.id, { peep, vt: 6 }).points >= 75, `${c.id} ${peep}`); }
});
test('the numbers quoted for the stiff chest wall hold', () => { const t = target('wall'); assert.equal(Math.round(t.pplat), 34); assert.ok(t.over < .01); });
