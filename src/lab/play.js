/* The ventilator challenge: five patients, two controls, one decision each. */
import { CASES, PEEPS, VTS, CT_COST, USUAL_VT, arrival, caseOf, deal, rate, score, ventFor } from './cases.js';

const pct = x => `${Math.round(100 * x)}%`, name = ({ peep, vt }) => `PEEP ${peep} and ${vt} mL/kg`;
const verdict = points => points >= 90 ? 'Excellent' : points >= 70 ? 'Close' : points >= 40 ? 'Some way off' : 'Far from the target';

/** Every deduction, with the points it cost, so that the list adds up to the score. */
export function feedback({ lost, mine, best }) {
  const out = [], cost = n => `(−${n} points)`, more = key => mine[key] - best[key] >= .01;
  if (lost.lung) {
    const why = [['over', 'was overdistended'], ['closed', 'stayed collapsed even though pressure could open it'], ['cyclic', 'opened and closed with every breath']].filter(([key]) => more(key)).map(([key, what]) => `${pct(mine[key])} of the lung ${what}, compared with ${pct(best[key])} at the target`);
    out.push(`${why.length ? `${why.join('. ')}` : 'Slightly less of the lung was open and unharmed than at the target'} ${cost(lost.lung)}.`);
  }
  if (lost.high) out.push(`Your tidal volume was above ${USUAL_VT} mL/kg ${cost(lost.high)}. We count this even when the lung looks fine, as this model does not show every harm of a larger breath. Mortality was 31% at 6 mL/kg and 40% at 12 mL/kg in a trial of 861 patients (ARMA, 2000).`);
  if (lost.low) out.push(`Your tidal volume was smaller than this lung needed ${cost(lost.low)}. The rate has to rise to ${rate(mine.vt)} breaths/min to make up for it, and small breaths clear less carbon dioxide, which this model does not show.`);
  if (lost.peep) out.push(`Your PEEP was above the target ${cost(lost.peep)}. We choose the lowest PEEP that does nearly as well as the best one, as high PEEP can lower blood pressure, which this model does not show.`);
  if (lost.ct) out.push(`You used a CT ${cost(lost.ct)}.`);
  if (!out.length) out.push('Your setting did as well as the target, and you lost no points.');
  return out;
}

export function initPlay({ $, el, patient, reveal, rush, cover, press }) {
  let round, k, phase, setting, ct, points, tried, peak, timer;
  const input = (key, list, label, unit, hint) => {
    const out = el('output'), range = el('input', { type: 'range', min: 0, max: list.length - 1, step: 1 }); range.setAttribute('aria-describedby', `hint-${key}`);
    const show = () => { range.value = list.indexOf(setting[key]); out.textContent = `${setting[key]} ${unit}`; range.setAttribute('aria-valuetext', out.textContent); };
    range.oninput = () => { setting = { ...setting, [key]: list[+range.value] }; show(); adjust(false); }; range.onchange = () => adjust(true);
    return { range, show, node: el('label', {}, label, out, range, el('small', { id: `hint-${key}`, textContent: hint })) };
  };
  const peep = input('peep', PEEPS, 'PEEP', 'cmH2O', 'Pressure left in the lung when a breath ends. It keeps the lung open.');
  const vt = input('vt', VTS, 'Tidal volume', 'mL/kg', 'Size of each breath, for each kg of predicted body weight. The breathing rate changes to keep the air delivered each minute about the same.');
  $('play-controls').append(peep.node, vt.node);

  function adjust(done) {
    if (phase !== 'set') return;
    // Lung that high pressure has opened tends to stay open, so coming back down starts again from the same lung.
    if (done && setting.peep < peak) { peak = setting.peep; patient.restart(caseOf(round[k].id), ventFor(setting), 8, true); } else { peak = Math.max(peak, setting.peep); patient.set(ventFor(setting)); }
    rush(3); clearTimeout(timer); timer = setTimeout(note, 3100); drawTried(true);
  }
  /** Keeps the driving pressure measured at each PEEP, as one would at the bedside. */
  function note() { if (phase !== 'set') return; const b = patient.breath(); tried.set(`${setting.vt} ${setting.peep}`, b.dp); drawTried(); }
  function drawTried(measuring = false) {
    const pts = PEEPS.filter(p => tried.has(`${setting.vt} ${p}`) || measuring && p === setting.peep).map(p => [p, tried.get(`${setting.vt} ${p}`)]);
    $('tried').replaceChildren(...(pts.length ? pts.map(([p, dp]) => el('tr', { className: p === setting.peep ? 'now' : '' }, el('th', { textContent: `PEEP ${p}` }), dp === undefined ? el('td', { textContent: 'Measuring…' }) : el('td', {}, Object.assign(el('i'), { style: `width:${Math.min(100, dp * 4)}%` }), dp.toFixed(1)))) : [el('tr', {}, el('td', { textContent: 'Move PEEP to start the list.' }))]));
    $('tried-title').textContent = `Driving pressure at each PEEP you try, ${setting.vt} mL/kg`;
  }
  const total = () => points.reduce((a, b) => a + b.points, 0);
  function progress() { $('round').textContent = phase === 'end' ? 'All five patients' : `Patient ${k + 1} of 5`; $('total').textContent = `${total()} points`; $('dots').replaceChildren(...round.map((_, i) => el('i', { className: i < points.length ? (points[i].points >= 70 ? 'good' : 'poor') : i === k ? 'now' : '' }))); }

  function start() { round = deal(); points = []; k = 0; begin(); }
  function begin() {
    const { id, hidden } = round[k], c = caseOf(id); phase = 'set'; setting = (({ peep, vt }) => ({ peep, vt }))(arrival(k)); peak = setting.peep; ct = false; tried = new Map(); clearTimeout(timer);
    $('play').dataset.phase = phase; $('intro').hidden = k > 0; $('story').textContent = c.story;
    $('task').textContent = k === 0 ? 'Move PEEP up and down and watch the lung. Try to make as much of the bar blue as you can while keeping the orange small, and then lock in your setting. Leave tidal volume at 6 mL/kg for this patient.'
      : k === 1 ? 'This patient arrives on 8 mL/kg. You lose points above 6 mL/kg, so lower the tidal volume first and then find the PEEP. Watch driving pressure as you watch the lung, as we will hide the next three lungs.'
      : 'We cannot see the lung at the bedside, so this one is hidden. Lower the tidal volume first, and then try PEEP in both directions. Find the lowest driving pressure, and use the highest PEEP that keeps it within about 0.5 cmH2O of that. If it climbs from the start, there is little to recruit. If it never climbs, look at the history, as driving pressure cannot tell us where to stop.';
    $('verdict').hidden = true; $('end').hidden = true; $('lock').hidden = false; $('scan').hidden = !hidden; $('scan').disabled = false; $('scan').textContent = `Look with a CT (−${CT_COST} points)`;
    for (const x of [peep, vt]) { x.range.disabled = false; x.show(); }
    // Ten breaths let the first driving pressure reflect the setting on arrival.
    patient.restart(c, ventFor(setting), 10); reveal(null); cover(hidden); drawTried(); progress(); timer = setTimeout(note, 300);
  }
  function lock() {
    if (phase !== 'set') return; phase = 'shown'; clearTimeout(timer); $('play').dataset.phase = phase; const { id } = round[k], c = caseOf(id), r = score(id, setting, ct); points.push({ ...r, id });
    for (const x of [peep, vt]) x.range.disabled = true; $('lock').hidden = $('scan').hidden = true; cover(false);
    patient.restart(c, ventFor(setting), 8, true); reveal(c, ventFor(r.best)); rush(3);
    $('verdict').hidden = false;
    $('verdict').replaceChildren(el('h2', { textContent: `${verdict(r.points)}: ${r.points} points` }), el('p', { textContent: `You chose ${name(setting)}. The target for this lung was ${name(r.best)}.` }), ...feedback(r).map(textContent => el('p', { textContent })), el('p', {}, el('strong', { textContent: `${c.lung.name}. ` }), c.why),
      el('button', { type: 'button', className: 'primary', textContent: k === 4 ? 'See all five' : 'Next patient', onclick: () => { next(); $('play').scrollIntoView({ block: 'start' }); } }));
    progress(); $('verdict').scrollIntoView({ block: 'nearest' });
  }
  function next() { if (k === 4) finish(); else { k++; begin(); } }
  function finish() {
    phase = 'end'; $('play').dataset.phase = phase; $('verdict').hidden = true; let best = 0; try { best = +localStorage.getItem('ards-best-2') || 0; localStorage.setItem('ards-best-2', Math.max(best, total())); } catch {}
    $('story').textContent = `You scored ${total()} of 500.${best ? total() > best ? ` That beats your earlier best of ${best}.` : ` Your best so far is ${best}.` : ''}`;
    const [a, b] = points, same = { peep: a.best.peep, vt: a.best.vt }, there = score(b.id, same);
    $('task').textContent = `Compare the targets. PEEP ${same.peep} was right for your first patient. In your second patient, the same setting would have overdistended ${pct(there.mine.over)} of the lung and scored ${there.points} points.`;
    $('end').hidden = false;
    $('results').replaceChildren(el('thead', {}, el('tr', {}, ...['Patient', 'You', 'Target', 'Points'].map(t => el('th', { textContent: t })))), el('tbody', {}, ...points.map(p => el('tr', {}, el('th', {}, caseOf(p.id).lung.name, el('small', { textContent: caseOf(p.id).story })), ...[`${p.mine.peep} / ${p.mine.vt}`, `${p.best.peep} / ${p.best.vt}`, p.points].map(t => el('td', { textContent: t }))))));
    progress();
  }
  $('lock').onclick = lock; $('restart').onclick = start; $('skip-lesson').onclick = () => { location.hash = '#recruitability'; };
  $('scan').onclick = () => { ct = true; $('scan').disabled = true; $('scan').textContent = 'CT taken'; cover(false); };
  return { enter() { if (!round || phase === 'end') start(); else if (phase === 'shown') next(); else begin(); }, leave() { clearTimeout(timer); delete $('play').dataset.phase; cover(false); reveal(null); } };
}
