/* Writes src/lab/cases.data.js: the settled result of every setting in the ventilator challenge. Takes about two minutes. */
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Lung, Sim } from '../src/lab/engine.js';

export const START_VENT = { mode: 'vc', peep: 8, vt: 8, rr: 15 };
/** [safe, over, cyclic, closed, driving pressure, plateau pressure] after 30 breaths at one setting. */
export function settleCase({ lung, seed }, peep, vt) {
  const s = new Sim(new Lung(lung, seed), START_VENT); s.run(8, .02); s.setVent({ mode: 'vc', peep, vt, rr: Math.round(120 / vt) }); const b = s.run(30, .02), q = b.states;
  return [q.safe, q.over, q.cyclic, q.closed].map(x => +x.toFixed(3)).concat(+b.dp.toFixed(1), +b.pplat.toFixed(1));
}
if (!isMainThread) parentPort.on('message', ({ job, c, peep, vts }) => parentPort.postMessage({ job, row: vts.map(vt => settleCase(c, peep, vt)) }));
else if (process.argv[1] === new URL(import.meta.url).pathname) {
  const file = new URL('../src/lab/cases.data.js', import.meta.url); if (!fs.existsSync(file)) fs.writeFileSync(file, 'export const TABLE = {};\n');
  const { CASES, PEEPS, VTS } = await import('../src/lab/cases.js');
  const jobs = CASES.flatMap(c => PEEPS.map(peep => ({ c: { lung: c.lung, seed: c.seed }, id: c.id, peep, vts: VTS }))), rows = []; let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, os.availableParallelism() - 1) }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData }), give = () => { if (next < jobs.length) { const { id, ...job } = jobs[next]; w.postMessage({ job: next++, ...job }); } else { w.terminate(); resolve(); } };
    w.on('message', ({ job, row }) => { rows[job] = row; give(); }); w.on('error', reject); give();
  })));
  const text = CASES.map(c => `  ${c.id}: [\n${jobs.map((j, k) => j.id === c.id ? `    ${JSON.stringify(rows[k])}` : null).filter(Boolean).join(',\n')}\n  ]`).join(',\n');
  fs.writeFileSync(file, `// Written by scripts/cases.mjs. Rows are PEEP, columns are tidal volume; see settleCase for the order of the values.\nexport const TABLE = {\n${text}\n};\n`);
}
