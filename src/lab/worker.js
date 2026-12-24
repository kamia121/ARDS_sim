import { Lung, Sim, recruitability } from './engine.js';
import { titrate } from './eit.js';
import { RegionalLung } from './regions.js';

/** Settled measurements for each patient before and after a change of settings, from a fresh lung. */
export function settle(patients) {
  return patients.map(({ kind, seed, from, to, regional }) => { const sim = new Sim(new (regional ? RegionalLung : Lung)(kind, seed), from), before = sim.run(25); sim.setVent(to); return { before, after: sim.run(40) }; });
}
if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function') self.onmessage = ({ data }) => {
  try {
    const lung = () => new Lung(data.kind, data.seed);
    const result = data.type === 'settle' ? settle(data.patients) : data.type === 'titrate' ? titrate(lung()) : recruitability(lung());
    self.postMessage({ id: data.id, result });
  } catch (error) { self.postMessage({ id: data.id, error: error.message }); }
};
