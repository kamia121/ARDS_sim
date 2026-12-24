/*
 * Patients for the ventilator challenge. Each is a fictional lung described by the same parameters as PATIENTS in
 * engine.js. The table in cases.data.js holds the settled result of every setting a player can choose; it is written by
 * scripts/cases.mjs and checked in tests/play.test.mjs.
 */
import { TABLE } from './cases.data.js';

export const PEEPS = [5, 8, 10, 12, 14, 16, 18, 20, 22, 24], VTS = [4, 5, 6, 7, 8, 9, 10];
export const START = { mode: 'vc', peep: 8, vt: 8 };
/** The first patient is already at 6 mL/kg, so that the first decision is about PEEP alone. The others arrive on 8. */
export const arrival = round => ({ ...START, vt: round ? START.vt : 6 });
/** The rate follows tidal volume, so that minute ventilation stays close to 8.4 L/min at every setting. */
export const rate = vt => Math.round(120 / vt);
export const ventFor = ({ peep, vt }) => ({ mode: 'vc', peep, vt, rr: rate(vt) });

const lung = p => ({ v0: 1800, tissue: 1600, ppl0: 4, vref: 1000, ecw: 6, gradient: 9, ...p });
export const CASES = [
  { id: 'opens', lung: lung({ name: 'Highly recruitable', stable: .35, recruitable: .42 }), seed: 7, story: 'Severe ARDS two days after abdominal sepsis.',
    why: 'Much of this lung is collapsed but recruitable. PEEP keeps it open, so each breath is shared by more of the lung. The same PEEP stretches the lung that was already open. The two nearly balance, which is why driving pressure barely changes.' },
  { id: 'filled', lung: lung({ name: 'Poorly recruitable', stable: .40, recruitable: .07 }), seed: 11, story: 'Severe ARDS from pneumonia in both lower lobes.',
    why: 'Most of the airless lung is filled in, and pressure will not open it. Extra PEEP goes to the lung that is already open and overdistends it, so driving pressure climbs.' },
  { id: 'some', lung: lung({ name: 'Moderately recruitable', stable: .40, recruitable: .25 }), seed: 3, story: 'Moderate ARDS after a large aspiration.',
    why: 'Some of this lung opens with moderate PEEP. Beyond that there is little left to open, and extra PEEP mostly stretches the lung that is already open.' },
  { id: 'tiny', lung: lung({ name: 'Very small baby lung', stable: .24, recruitable: .08 }), seed: 5, story: 'Severe ARDS, day 9, with dense consolidation.',
    why: 'Only about a quarter of this lung takes in air. We call this small open part the baby lung, and it receives the whole breath. We protect it with low PEEP and a small tidal volume.' },
  { id: 'wall', lung: lung({ name: 'Recruitable, with a stiff chest wall', stable: .38, recruitable: .38, ppl0: 10, ecw: 13 }), seed: 9, story: 'Severe ARDS with a tense, distended abdomen.',
    why: 'The tense abdomen makes the chest wall stiff, and much of the airway pressure goes into moving it. Plateau pressure is 34 cmH2O at the target, above our usual limit of 30, but less than 1% of the lung is overdistended. Driving pressure stays flat here and does not tell us where to stop.' },
  { id: 'late', lung: lung({ name: 'Poorly recruitable', stable: .48, recruitable: .06 }), seed: 21, story: 'Moderate ARDS, day 6, after viral pneumonia.',
    why: 'Almost all of the lung that can open is already open. Extra PEEP opens very little and stretches the rest.' },
  { id: 'wet', lung: lung({ name: 'Highly recruitable', stable: .30, recruitable: .46, tissue: 1800 }), seed: 15, story: 'Severe ARDS a day after massive transfusion.',
    why: 'This heavy lung has collapsed under its own weight, and most of the collapsed part is recruitable. PEEP keeps it open.' }
];
export const caseOf = id => CASES.find(c => c.id === id);

/** Open and unharmed lung minus overstretched lung, as a share of the whole lung. */
const net = r => r.safe - r.over;
export const result = (id, { peep, vt }) => { const [safe, over, cyclic, closed, dp, pplat] = TABLE[id][PEEPS.indexOf(peep)][VTS.indexOf(vt)]; return { peep, vt, safe, over, cyclic, closed, dp, pplat }; };
/**
 * The target is the lowest PEEP whose result comes within 3 points of the best one found, at 6 mL/kg if that is as good as less.
 * Tidal volumes above 6 mL/kg are never the target. The model alone would allow them in a recruitable lung, because it shows
 * strain and not injury over days, whereas 6 mL/kg lowered mortality compared with 12 in patients (ARMA, NEJM 2000;342:1301).
 */
export const USUAL_VT = 6, CT_COST = 10, LOW_VT_COST = 5;
export function target(id) {
  const all = PEEPS.flatMap(peep => VTS.filter(vt => vt <= USUAL_VT).map(vt => result(id, { peep, vt }))), top = Math.max(...all.map(net)), good = all.filter(r => net(r) >= top - .03), low = Math.min(...good.map(r => r.peep));
  return good.filter(r => r.peep === low).reduce((a, b) => b.vt > a.vt ? b : a);
}
/**
 * 100 at the target. Lose 4 points for each 1% of lung lost or overstretched, 2 for each cmH2O of PEEP above the target, 10
 * for each mL/kg above 6, 5 for each mL/kg below the target and 10 for a CT. The cost of a smaller breath stands for the
 * carbon dioxide clearance and the fast rate that the model leaves out; without it, 4 mL/kg would never lose points.
 */
export function score(id, setting, ct = false) {
  const mine = result(id, setting), best = target(id);
  const lost = { lung: Math.round(400 * Math.max(0, net(best) - net(mine))), peep: 2 * Math.max(0, mine.peep - best.peep), high: 10 * Math.max(0, mine.vt - USUAL_VT), low: LOW_VT_COST * Math.max(0, best.vt - mine.vt), ct: ct ? CT_COST : 0 };
  return { points: Math.max(0, 100 - Object.values(lost).reduce((a, b) => a + b, 0)), lost, mine, best };
}
/** Five patients: two with the lung in view, one of each kind, then three hidden. */
export function deal(random = Math.random) {
  const pick = ids => ids[Math.floor(random() * ids.length)], shuffle = a => a.map(x => [random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const first = pick(['opens', 'wet']), second = pick(['filled', 'late']), rest = shuffle(CASES.map(c => c.id).filter(id => id !== first && id !== second));
  return [first, second, ...rest.slice(0, 3)].map((id, i) => ({ id, hidden: i > 1 }));
}
