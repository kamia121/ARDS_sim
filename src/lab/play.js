/* The ventilator challenge: five patients, two controls, one decision each. */
import { CASES, PEEPS, VTS, START, CT_COST, USUAL_VT, caseOf, deal, rate, score, ventFor } from './cases.js';

const pct = x => `${Math.round(100 * x)}%`, name = ({ peep, vt }) => `PEEP ${peep} and ${vt} mL/kg`;
const verdict = points => points >= 90 ? 'Right on target' : points >= 70 ? 'Close' : points >= 40 ? 'Some way off' : 'Far from the target';

/** What went wrong or right with a setting, in the order that matters most. */
export function feedback({ mine, best }) {
  const out = [];
  if (mine.over - best.over > .03) out.push(`${pct(mine.over)} of the lung was overdistended, compared with ${pct(best.over)} at the target.`);
  if (mine.closed - best.closed > .03) out.push(`${pct(mine.closed)} of the lung stayed collapsed even though it was recruitable, compared with ${pct(best.closed)} at the target.`);
  if (mine.vt > USUAL_VT) out.push(`You lose points for a tidal volume above ${USUAL_VT} mL/kg even when the lung looks fine, as this model does not show every harm of a larger breath. Mortality was 31% at 6 mL/kg and 40% at 12 mL/kg in a trial of 861 patients (ARMA, 2000).`);
  if (mine.peep > best.peep && !out.length) out.push('Your PEEP was higher than this lung needed. High PEEP can lower blood pressure, which this model does not show.');
  if (!out.length) out.push('Your setting opened about as much lung as the target did without overdistending it.');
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
  const vt = input('vt', VTS, 'Tidal volume', 'mL/kg', 'Size of each breath. The rate adjusts to match.');
  $('play-controls').append(peep.node, vt.node);

  function adjust(done) {
    if (phase !== 'set') return;
    // Lung that high pressure has opened tends to stay open, so coming back down starts again from the same lung.
    if (done && setting.peep < peak) { peak = setting.peep; patient.restart(caseOf(round[k].id), ventFor(setting)); } else { peak = Math.max(peak, setting.peep); patient.set(ventFor(setting)); }
    rush(3); clearTimeout(timer); timer = setTimeout(note, 3100);
  }
  /** Keeps the driving pressure measured at each PEEP, as one would at the bedside. */
  function note() { if (phase !== 'set') return; const b = patient.breath(); tried.set(`${setting.vt} ${setting.peep}`, b.dp); drawTried(); }
  function drawTried() {
    const pts = PEEPS.filter(p => tried.has(`${setting.vt} ${p}`)).map(p => [p, tried.get(`${setting.vt} ${p}`)]);
    $('tried').replaceChildren(...(pts.length ? pts.map(([p, dp]) => el('tr', { className: p === setting.peep ? 'now' : '' }, el('th', { textContent: `PEEP ${p}` }), el('td', {}, Object.assign(el('i'), { style: `width:${Math.min(100, dp * 4)}%` }), dp.toFixed(1)))) : [el('tr', {}, el('td', { textContent: 'Move PEEP to start the list.' }))]));
    $('tried-title').textContent = `Driving pressure at each PEEP you try, ${setting.vt} mL/kg`;
  }
  const total = () => points.reduce((a, b) => a + b.points, 0);
  function progress() { $('round').textContent = phase === 'end' ? 'All five patients' : `Patient ${k + 1} of 5`; $('total').textContent = `${total()} points`; $('dots').replaceChildren(...round.map((_, i) => el('i', { className: i < points.length ? (points[i].points >= 70 ? 'good' : 'poor') : i === k ? 'now' : '' }))); }

  function start() { round = deal(); points = []; k = 0; begin(); }
  function begin() {
    const { id, hidden } = round[k], c = caseOf(id); phase = 'set'; setting = { ...START }; peak = START.peep; ct = false; tried = new Map(); clearTimeout(timer);
    $('play').dataset.phase = phase; $('intro').hidden = k > 0; $('story').textContent = c.story;
    $('task').textContent = k === 0 ? 'Move PEEP and watch the lung. Try to make as much of the bar blue as you can while keeping the orange small, and then lock in your setting.'
      : k === 1 ? 'Try the same thing in this patient. This lung may respond differently.'
      : 'We cannot see the lung at the bedside, so this one is hidden. Raise PEEP one step at a time and watch driving pressure. If it stays level, we are probably recruiting lung. If it climbs, we are probably overdistending the lung that is already open.';
    $('verdict').hidden = true; $('end').hidden = true; $('lock').hidden = false; $('scan').hidden = !hidden; $('scan').disabled = false; $('scan').textContent = `Look with a CT (−${CT_COST} points)`;
    for (const x of [peep, vt]) { x.range.disabled = false; x.show(); }
    patient.restart(c, ventFor(setting)); reveal(null); cover(hidden); drawTried(); progress(); timer = setTimeout(note, 300);
  }
  function lock() {
    if (phase !== 'set') return; phase = 'shown'; clearTimeout(timer); $('play').dataset.phase = phase; const { id } = round[k], c = caseOf(id), r = score(id, setting, ct); points.push({ ...r, id });
    for (const x of [peep, vt]) x.range.disabled = true; $('lock').hidden = $('scan').hidden = true; cover(false);
    patient.restart(c, ventFor(setting)); reveal(c, ventFor(r.best)); rush(3);
    $('verdict').hidden = false;
    $('verdict').replaceChildren(el('h2', { textContent: `${verdict(r.points)}: ${r.points} points` }), el('p', { textContent: `You chose ${name(setting)}. The target for this lung was ${name(r.best)}.` }), ...feedback(r).map(textContent => el('p', { textContent })), el('p', {}, el('strong', { textContent: `${c.lung.name}. ` }), c.why),
      el('button', { type: 'button', className: 'primary', textContent: k === 4 ? 'See all five' : 'Next patient', onclick: () => { if (k === 4) finish(); else { k++; begin(); } $('play').scrollIntoView({ block: 'start' }); } }));
    progress(); $('verdict').scrollIntoView({ block: 'nearest' });
  }
  function finish() {
    phase = 'end'; $('play').dataset.phase = phase; $('verdict').hidden = true; let best = 0; try { best = +localStorage.getItem('ards-best') || 0; localStorage.setItem('ards-best', Math.max(best, total())); } catch {}
    $('story').textContent = `You scored ${total()} of 500.${best ? total() > best ? ` That beats your earlier best of ${best}.` : ` Your best so far is ${best}.` : ''}`;
    $('task').textContent = 'Compare the targets. Every patient had ARDS, but the PEEP that helped one patient would have overdistended another.';
    $('end').hidden = false;
    $('results').replaceChildren(el('thead', {}, el('tr', {}, ...['Patient', 'You', 'Target', 'Points'].map(t => el('th', { textContent: t })))), el('tbody', {}, ...points.map(p => el('tr', {}, el('th', { textContent: caseOf(p.id).lung.name }), ...[`${p.mine.peep} / ${p.mine.vt}`, `${p.best.peep} / ${p.best.vt}`, p.points].map(t => el('td', { textContent: t }))))));
    progress();
  }
  $('lock').onclick = lock; $('restart').onclick = start; $('skip-lesson').onclick = () => { location.hash = '#recruitability'; };
  $('scan').onclick = () => { ct = true; $('scan').disabled = true; $('scan').textContent = 'CT taken'; cover(false); };
  return { enter() { if (!round) start(); else if (phase === 'end') start(); else begin(); }, leave() { clearTimeout(timer); cover(false); reveal(null); } };
}
