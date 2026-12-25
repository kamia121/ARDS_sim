/* Page for the lung simulator: scenarios, ventilator controls, two live patients and the measurement panels. */
import { Lung, Sim, PATIENTS, DEFAULT_VENT } from './engine.js';
import { SCENARIOS } from './scenarios.js';
import { Foam } from './foam.js';
import { Strip, drawPV, drawTitration, drawRegions } from './charts.js';
import { RegionalLung, REGIONS } from './regions.js';
import { tidalImage, distribution, GRID } from './eit.js';
import { initPlay } from './play.js';
import { START, ventFor } from './cases.js';

const $ = id => document.getElementById(id), SEED = 7, NAMES = ['A', 'B'], COLORS = ['var(--lab-a)', 'var(--lab-b)'], TRACES = ['a', 'b']; // TRACES: chartTheme() keys for canvas drawing
const pct = x => `${Math.round(100 * x)}%`;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const press = (buttons, on) => buttons.forEach(b => b.setAttribute('aria-pressed', on(b)));

/* ---------- workers ---------- */
// One worker for each patient, so that both are computed at the same time.
const waiting = new Map(); let calls = 0;
const workers = NAMES.map(() => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { const f = waiting.get(data.id); waiting.delete(data.id); data.error ? f.reject(new Error(data.error)) : f.resolve(data.result); }; return w; });
const ask = message => new Promise((resolve, reject) => { const id = ++calls; waiting.set(id, { resolve, reject }); workers[id % workers.length].postMessage({ id, ...message }); });
const cache = new Map();
/** Titration and recruitability depend only on the patient, so each is computed once. */
const once = (type, kind) => { const key = `${type} ${kind}`; if (!cache.has(key)) cache.set(key, ask({ type, kind, seed: SEED })); return cache.get(key); };

/* ---------- patients ---------- */
/** Label, value, unit, when to highlight, extra text. The first six show by default. */
const READS = [
  ['Open lung', b => pct(b.openEE), 'of lung'],
  ['Overdistended', b => pct(b.over), 'of open lung', b => b.over > .1],
  ['Opens and closes', b => pct(b.cyclic), 'of lung', b => b.cyclic > .05],
  ['Driving pressure', b => b.dp.toFixed(1), 'cmH2O', b => b.dp > 15],
  ['Plateau pressure', b => b.pplat.toFixed(1), 'cmH2O', b => b.pplat > 30],
  ['Tidal or release volume', b => b.vtkg.toFixed(1), 'mL/kg'],
  ['Lung filled, end inspiration', b => pct(b.fill), 'of capacity', b => b.fill > .75],
  ['Transpulmonary, end inspiration', b => b.pl.toFixed(1), 'cmH2O'],
  ['Tidal / static strain', b => `${b.dynamic.toFixed(2)} / ${b.static.toFixed(2)}`],
  ['Alveolar pressure, end expiration', b => b.pee.toFixed(1), 'cmH2O'],
  ['Minute ventilation', b => b.minute.toFixed(1), 'L/min', undefined, b => `at ${b.rr.toFixed(0)}/min`],
  ['Mechanical power', b => b.power.toFixed(0), 'J/min']
];
/** The whole lung at the last breath, divided into five groups. */
const STATES = [['safe', 'Open'], ['over', 'Overdistended'], ['cyclic', 'Opens and closes'], ['closed', 'Collapsed, recruitable'], ['consolidated', 'Filled in, will not open']];
function stateBar() {
  const parts = STATES.map(([k]) => el('i', { className: k })), bar = el('div', { className: 'states' }, ...parts); bar.setAttribute('role', 'img');
  bar.show = q => { STATES.forEach(([k], i) => { parts[i].style.width = pct(q[k]); parts[i].textContent = q[k] >= .09 ? pct(q[k]) : ''; }); bar.setAttribute('aria-label', STATES.map(([k, label]) => `${label} ${pct(q[k])}`).join(', ')); };
  return bar;
}
const patients = NAMES.map((name, i) => {
  const root = el('section', { className: 'patient' }), select = el('select', { ariaLabel: `Lung of patient ${name}` }), line = el('div', { className: 'vline' });
  root.style.setProperty('--p', COLORS[i]);
  for (const [kind, p] of Object.entries(PATIENTS)) select.append(new Option(p.name, kind));
  let canvas = el('canvas', { className: 'lung' }), foam = null; canvas.setAttribute('role', 'img');
  try { foam = new Foam(canvas); } catch { canvas = el('p', { className: 'nogl', textContent: 'The lung picture needs WebGL 2, which this browser does not provide. The measurements below still update.' }); }
  const strip = el('canvas', { className: 'strip' }), flow = el('canvas', { className: 'strip' }), values = READS.map(() => el('dd')), reads = el('dl', { className: 'reads' }), title = el('h2', { textContent: `Patient ${name}` }), bar = stateBar(), stage = el('div', { className: 'stage' });
  READS.forEach(([label], k) => reads.append(el('div', { className: k > 5 ? 'extra' : [3, 4].includes(k) ? '' : 'lesson-read' }, el('dt', { textContent: label }), values[k])));
  stage.append(canvas); flow.classList.add('flow');
  root.append(el('header', {}, title, select), line, stage, bar, reads, strip, flow);
  $('patients').append(root);
  const p = { name, root, title, stage, bar, seen: true, select, line, canvas, foam, values, vent: { ...DEFAULT_VENT }, kind: 'high', shown: -1,
    paw: new Strip(strip, { label: 'Airway and alveolar pressure', unit: 'cmH2O', min: 0, max: 30, colors: [TRACES[i], 'axis'] }), flow: new Strip(flow, { label: 'Flow', unit: 'L/s', min: -1, max: 1, colors: [TRACES[i]] }) };
  select.onchange = () => { load(p, select.value, p.vent, 12, p.regional); leave(); refreshPanel(); };
  new IntersectionObserver(([e]) => { p.seen = e.isIntersecting; redraw = true; }).observe(stage);
  return p;
});
/** kind is the name of a patient, or a challenge case with its own lung and seed. */
function load(p, kind, vent, breaths = 12, regional = false, keep = false) {
  const own = typeof kind === 'object'; p.kind = kind; p.regional = regional; if (!own) p.select.value = kind; p.vent = { ...DEFAULT_VENT, ...vent }; p.sim = new Sim(own ? new Lung(kind.lung, kind.seed) : new (regional ? RegionalLung : Lung)(kind, SEED), p.vent); p.sim.run(breaths, .02); p.base = p.sim.breath; p.settled = null; p.shown = -1;
  p.foam?.setLung(p.sim.lung, keep); p.start = JSON.stringify(p.vent); describeVent(p); if (!keep) { p.paw.clear(); p.flow.clear(); readouts(p); }
}
function describeVent(p) {
  const v = p.vent; p.line.textContent = v.mode === 'vc' ? `VC  PEEP ${v.peep}  VT ${v.vt} mL/kg  RR ${v.rr}` : `APRV  ${v.phigh}/${v.plow}  T high ${v.thigh} s  release to ${pct(v.term)} of peak flow`;
}
function readouts(p) {
  // The breath during a rise in PEEP fills the lung to its new volume and returns almost nothing, so its numbers would mislead.
  const s = p.sim, b = s?.breath; if (!b || p.shown === s.breaths || b.vtkg < 1) return; p.shown = s.breaths;
  READS.forEach(([, value, unit, hot, extra], k) => { p.values[k].replaceChildren(value(b), ...(unit ? [' ', el('small', { textContent: extra ? `${unit} ${extra(b)}` : unit })] : [])); p.values[k].className = hot?.(b) ? 'hot' : ''; });
  p.foam?.setCyclic(s.lastEI.open, s.lastEE.open); p.bar.show(b.states);
  p.canvas.setAttribute('aria-label', p.covered ? 'The lung is hidden' : `Patient ${p.name}: ${pct(b.openEE)} of the lung open at end expiration, ${pct(b.over)} of open lung overdistended`);
  dirty = true;
}

/* ---------- ventilator ---------- */
const CONTROLS = {
  vc: [['peep', 'PEEP', 'cmH2O', 0, 24, 1], ['vt', 'Tidal volume', 'mL/kg', 4, 12, .5], ['rr', 'Rate', '/min', 10, 35, 1]],
  aprv: [['phigh', 'P high', 'cmH2O', 15, 40, 1], ['plow', 'P low', 'cmH2O', 0, 15, 1], ['thigh', 'T high', 's', 1, 8, .5], ['term', 'Release ends at', 'of peak flow', .1, .9, .05]]
};
let target = 'both', dirty = true;
const chosen = () => target === 'both' ? patients : [patients[+target]];
function change(patch) { for (const p of chosen()) { p.vent = { ...p.vent, ...patch }; p.sim.setVent(p.vent); p.settled = null; describeVent(p); } leave(); }
function showControls() {
  const v = chosen()[0].vent; press(document.querySelectorAll('[data-target]'), b => b.dataset.target === target); press(document.querySelectorAll('[data-mode]'), b => b.dataset.mode === v.mode);
  $('controls').replaceChildren(...CONTROLS[v.mode].map(([key, label, unit, min, max, step]) => {
    const text = x => `${key === 'term' ? pct(x) : x} ${unit}`, out = el('output', { textContent: text(v[key]) }), input = el('input', { type: 'range', min, max, step }); input.value = v[key];
    input.oninput = () => { out.textContent = text(+input.value); change({ [key]: +input.value }); };
    return el('label', {}, label, out, input);
  }));
}
document.querySelectorAll('[data-target]').forEach(b => b.onclick = () => { target = b.dataset.target; showControls(); });
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { change({ mode: b.dataset.mode }); showControls(); });

/* ---------- scenarios ---------- */
/** Label, value, number of decimals, multiplier. */
const COMPARE = [['Open lung, %', b => b.openEE, 0, 100], ['Overdistended, % of open lung', b => b.over, 0, 100], ['Opens and closes, %', b => b.cyclic, 0, 100], ['Driving pressure, cmH2O', b => b.dp, 1], ['Plateau pressure, cmH2O', b => b.pplat, 1], ['Transpulmonary pressure, cmH2O', b => b.pl, 1], ['Alveolar pressure, end expiration, cmH2O', b => b.pee, 1], ['Tidal strain', b => b.dynamic, 2], ['Static strain', b => b.static, 2]];
const compare = patients.map((p, i) => { const before = stateBar(), now = stateBar(), body = el('tbody'), root = el('div', { className: 'compare' }); root.style.setProperty('--p', COLORS[i]);
  root.append(el('h3', { textContent: `Patient ${p.name}` }), el('span', { textContent: 'Before' }), before, el('span', { textContent: 'Now' }), now, el('table', {}, el('thead', {}, el('tr', {}, ...['', 'Before', 'Now', 'Change'].map(textContent => el('th', { textContent })))), body)); $('compare').append(root); return { before, now, body }; });
/** Before is the patient as the scenario began. Now follows the lung breath by breath, and shows the settled result once that is known. */
function drawCompare() {
  $('compare-note').textContent = patients.some(p => JSON.stringify(p.vent) !== p.start) ? 'Before: the starting settings. Now: the present settings, updated with every breath.' : 'Nothing has changed yet, so both columns match. Press the orange button or move a ventilator control, and the Now column will change.';
  patients.forEach((p, i) => { const c = compare[i], a = p.settled?.before ?? p.base, b = p.settled?.after ?? p.sim.breath; c.before.show(a.states); c.now.show(b.states);
    c.body.replaceChildren(...COMPARE.map(([label, f, digits, by = 1]) => { const x = (f(a) * by).toFixed(digits), y = (f(b) * by).toFixed(digits), d = (y - x).toFixed(digits); return el('tr', {}, el('th', { textContent: label }), el('td', { textContent: x }), el('td', { textContent: y }), el('td', { className: +d ? 'moved' : '', textContent: +d ? `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(digits)}` : '0' })); })); });
}
let scenario = null, turn = 0, applied = false;
const chips = SCENARIOS.map(s => el('button', { type: 'button', textContent: s.name, onclick: () => open(s) })); $('scenarios').append(...chips);

function open(s) {
  scenario = s; applied = false; turn++; target = 'both'; press(chips, b => b.textContent === s.name);
  s.patients.forEach((kind, i) => load(patients[i], kind, s.from, 12, s.regional)); $('t-regions').hidden = !s.regional;
  // Each lesson shows the measurement that its question asks about.
  patients.forEach(p => READS.forEach(([label], k) => p.root.querySelector('.reads').children[k].classList.toggle('key', !!s.reads?.includes(label)))); showControls(); setSpeed(1);
  $('aim').textContent = s.aim; $('setup').textContent = s.setup; $('question').textContent = s.question; $('watch').textContent = s.watch; $('answer').hidden = true; $('answer').replaceChildren();
  $('apply').textContent = s.action; $('apply').disabled = true;
  $('choices').replaceChildren(...s.choices.map((text, i) => el('button', { type: 'button', textContent: text, onclick: () => { s.guess = i; press([...$('choices').children], b => b.textContent === text); $('apply').disabled = false; } })));
  tab(s.panel ?? 'pv'); history.replaceState(null, '', `#${s.id}`);
}
/** A manual change ends the comparison, because the explanation describes the scenario's own settings. */
function leave() { if (!scenario) return; scenario = null; turn++; press(chips, () => false); $('apply').disabled = true; [...$('choices').children].forEach(b => b.disabled = true); }
async function apply() {
  const s = scenario, mine = turn; if (!s || applied) return; applied = true; $('apply').disabled = true;
  [...$('choices').children].forEach((b, i) => { b.disabled = true; if (i === s.answer) b.classList.add('right'); else if (i === s.guess) b.classList.add('wrong'); });
  const change = to => { patients.forEach((p, i) => { p.vent = { ...p.vent, ...to[i] }; p.sim.setVent(p.vent); describeVent(p); }); showControls(); setSpeed(4); };
  if (!s.titrate) change([s.to, s.to]);
  if (matchMedia('(max-width: 900px)').matches) $('patients').scrollIntoView({ block: 'start', behavior: 'smooth' });
  $('answer').hidden = false; $('answer').replaceChildren(el('p', { textContent: 'Working out where both lungs settle…' }));
  try {
    const trials = s.titrate ? await Promise.all(s.patients.map(kind => once('titrate', kind))) : null; if (mine !== turn) return;
    // The EIT scenario moves each patient to the PEEP at which that patient's own curves cross.
    const to = trials ? trials.map(t => ({ ...s.to, peep: Math.round(t.crossing) })) : [s.to, s.to]; if (trials) { runTrials(); change(to); }
    const result = await Promise.all(s.patients.map((kind, i) => ask({ type: 'settle', patients: [{ kind, seed: SEED, from: s.from, to: to[i], regional: s.regional }] }).then(r => r[0]))); if (mine !== turn) return;
    const [lead, ...more] = s.short(result, trials);
    $('answer').replaceChildren(el('p', { className: 'lead', textContent: lead }), ...more.map(textContent => el('p', { textContent })), el('details', {}, el('summary', { textContent: 'Numbers and mechanism, in more depth' }), ...s.explain(result, trials).map(textContent => el('p', { textContent }))));
    patients.forEach((p, i) => { p.settled = result[i]; }); if (!s.panel) tab('compare'); dirty = true;
  } catch (error) { if (mine === turn) $('answer').replaceChildren(el('p', { textContent: `The comparison could not be computed: ${error.message}` })); }
}
$('apply').onclick = apply;
$('again').onclick = () => open(scenario ?? SCENARIOS.find(s => `#${s.id}` === location.hash) ?? SCENARIOS[0]);

/* ---------- measurement panels ---------- */
let panel = 'pv';
const tabs = ['pv', 'compare', 'regions', 'eit', 'tests'];
function tab(name) {
  panel = name; for (const t of tabs) { const on = t === name; $(`t-${t}`).setAttribute('aria-selected', on); $(`t-${t}`).tabIndex = on ? 0 : -1; $(`p-${t}`).hidden = !on; }
  refreshPanel();
}
tabs.forEach((t, i) => { $(`t-${t}`).onclick = () => tab(t); $(`t-${t}`).onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: tabs.length - 1 }[e.key]; if (d) { let k = (i + d) % tabs.length; if ($(`t-${tabs[k]}`).hidden) k = (k + d) % tabs.length; const n = tabs[k]; tab(n); $(`t-${n}`).focus(); } }; });
function refreshPanel() { dirty = true; if (panel === 'tests') showTests(); if (panel === 'eit') patients.forEach((p, i) => { if (eit[i].kind !== p.kind) { eit[i].trial = null; eit[i].kind = p.kind; showTrial(i); } }); }

async function showTests() {
  const kinds = patients.map(p => p.kind).join(); const r = await Promise.all(patients.map(p => once('tests', p.kind))); if (kinds !== patients.map(p => p.kind).join()) return;
  const rows = [['Airless at 5 and open at 45 cmH2O', x => pct(x.ct)], ['Still airless at 45 cmH2O', x => pct(x.never)], ['R/I ratio', x => x.ri.toFixed(2)], ['Volume recruited between PEEP 5 and 15, mL', x => Math.round(x.recruited)], ['Respiratory system compliance at PEEP 5, mL/cmH2O', x => Math.round(x.crs)]];
  $('tests').replaceChildren(el('thead', {}, el('tr', {}, el('th'), ...patients.map(p => el('th', { textContent: `${p.name}: ${PATIENTS[p.kind].name}` })))), el('tbody', {}, ...rows.map(([label, f]) => el('tr', {}, el('th', { textContent: label }), ...r.map(x => el('td', { textContent: f(x) }))))));
}

const map = label => { const c = el('canvas', { className: 'map', width: GRID, height: GRID }); c.setAttribute('role', 'img'); c.setAttribute('aria-label', label); return c; };
const eit = patients.map((p, i) => {
  const views = [['live', 'Where each breath goes'], ['lost', 'Collapse'], ['wide', 'Overdistension']].map(([key, title]) => { const canvas = map(`${title}, patient ${p.name}`), text = el('figcaption'); return { key, canvas, text, node: el('figure', {}, el('h4', { textContent: title }), canvas, text) }; });
  const chart = el('canvas', { className: 'chart' }); chart.setAttribute('role', 'img'); chart.setAttribute('aria-label', `Collapse and overdistension by PEEP, patient ${p.name}`);
  const run = el('button', { type: 'button', textContent: 'Run falling PEEP trial' }), use = el('button', { type: 'button', textContent: 'Set PEEP to the crossing', disabled: true }), result = el('p'), root = el('div', { className: 'eit' });
  root.style.setProperty('--p', COLORS[i]); root.append(el('h3', { textContent: `Patient ${p.name}` }), el('div', { className: 'maps' }, ...views.map(v => v.node)), el('div', { className: 'buttons' }, run, use), result, chart); $('eit').append(root);
  const e = { ...Object.fromEntries(views.map(v => [v.key, v])), chart, run, use, result, trial: null, kind: null };
  run.onclick = () => runTrial(i); use.onclick = () => { const old = target; target = String(i); change({ mode: 'vc', peep: Math.round(e.trial.crossing) }); target = old; showControls(); dirty = true; };
  return e;
});
$('truth').onchange = () => { dirty = true; };
async function runTrial(i) {
  const e = eit[i], kind = patients[i].kind; e.run.disabled = true; e.result.textContent = 'Running…';
  try { const trial = await once('titrate', kind); if (patients[i].kind !== kind) return; e.trial = trial; e.kind = kind; } catch (error) { e.result.textContent = error.message; return; } finally { e.run.disabled = false; }
  showTrial(i);
}
const runTrials = () => patients.forEach((_, i) => runTrial(i));
function showTrial(i) { const e = eit[i], t = e.trial; e.use.disabled = !t; e.result.textContent = t ? `The curves cross at PEEP ${t.crossing.toFixed(1)} cmH2O. Raising PEEP from 6 to 24 removed ${pct(t.delta)} collapse.` : 'Run the trial to fill in the two maps and the chart.'; dirty = true; }
function paint(canvas, rgb) { const g = canvas.getContext('2d'), image = g.createImageData(GRID, GRID); for (let k = 0; k < GRID * GRID; k++) { const [r, gr, b] = rgb(k); image.data.set([r, gr, b, 255], 4 * k); } g.putImageData(image, 0, 0); }
const BACK = [17, 20, 18], blend = (a, b, t) => a.map((x, k) => x + (b[k] - x) * Math.min(1, Math.max(0, t)));
function drawEit() {
  patients.forEach((p, i) => {
    const e = eit[i], s = p.sim, image = tidalImage(s.lung, s.lastEE.gas, s.lastEI.gas), top = Math.max(...image), { dorsal } = distribution(image);
    paint(e.live.canvas, k => { const v = image[k] / top; return v < .06 ? BACK : v < .55 ? blend([18, 44, 92], [60, 150, 220], v / .55) : blend([60, 150, 220], [240, 250, 255], (v - .55) / .45); });
    e.live.text.textContent = `${pct(dorsal)} goes to the back half`;
    const t = e.trial, peep = p.vent.mode === 'vc' ? p.vent.peep : null; e.chart.hidden = !t;
    if (!t) { for (const v of [e.lost, e.wide]) { paint(v.canvas, () => BACK); v.text.textContent = 'No trial yet'; } return; }
    const near = t.peep.reduce((a, x, k) => Math.abs(x - (peep ?? t.crossing)) < Math.abs(t.peep[a] - (peep ?? t.crossing)) ? k : a, 0), { collapseMap, overMap } = t.steps[near];
    for (const [v, values, color, share] of [[e.lost, collapseMap, [225, 230, 226], t.collapse[near]], [e.wide, overMap, [235, 90, 66], t.over[near]]]) { paint(v.canvas, k => t.best[k] ? blend([40, 58, 66], color, values[k] * 2) : BACK); v.text.textContent = `${pct(share)} at PEEP ${t.peep[near]}`; }
    const { truthCollapse, truthOver, ...seen } = t; drawTitration(e.chart, { ...seen, ...($('truth').checked ? { truthCollapse, truthOver } : {}), current: peep, title: 'Compliance lost at each PEEP' });
  });
}
const regions = patients.map((p, i) => { const chart = el('canvas', { className: 'chart' }), note = el('p'), root = el('div', { className: 'eit' }); chart.setAttribute('role', 'img'); root.style.setProperty('--p', COLORS[i]); root.append(el('h3', { textContent: `Patient ${p.name}` }), chart, note); $('regions').append(root); return { chart, note }; });
/** Pressure in each region from just before the breath out until the next breath in. */
function drawRelease() {
  patients.forEach((p, i) => {
    const s = p.sim, b = s.breath, { chart, note } = regions[i]; if (!b.trapped) return; const start = b.period - b.tlow, faint = b.openRegions.map(x => x < .05);
    drawRegions(chart, { rows: s.lastTrace.filter(r => r[0] >= start - .15).map(([t, ...rest]) => [t - start, ...rest]), names: REGIONS, faint });
    const words = REGIONS.map((name, r) => `${name.toLowerCase()} ${faint[r] ? 'almost no open lung' : b.trapped[r].toFixed(1)}`).join(', '); chart.setAttribute('aria-label', `Pressure left in each region of patient ${p.name}, cmH2O: ${words}`);
    note.textContent = `Pressure left at the end of the breath out, in cmH2O: ${words}. An expiratory hold on the ventilator would show ${b.holdPee.toFixed(1)}.`;
  });
}
function drawLoops() {
  const loops = [], limits = []; let yMax = 2, xMax = 40;
  patients.forEach((p, i) => { const s = p.sim, top = 3 * s.lastEI.v0 / 1000; loops.push({ points: s.lastLoop, color: TRACES[i], label: `Patient ${p.name}` }); limits.push({ points: [[0, top], [60, top]], color: TRACES[i], dash: [5, 4], label: `${p.name}: capacity of open lung` }); yMax = Math.max(yMax, top * 1.1); xMax = Math.max(xMax, Math.ceil(s.breath.pplat / 10 + .5) * 10); });
  drawPV($('pv'), { loops, limits, xMax, yMax: Math.ceil(yMax * 2) / 2 });
}

/* ---------- playback ---------- */
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, speed = 1, last = 0, owed = 0, hurry = 0;
/**
 * Runs time 20 times faster for a few seconds, so that a new setting takes effect while the player watches. Breaths at that
 * speed would flash, so the lung eases between ends of breaths out, and the numbers and traces wait until it has settled.
 */
const rush = seconds => { if (playing) hurry = seconds; else { patients.forEach(p => { if (shown(p)) { p.sim.run(20, .02); p.foam?.settle(null); p.paw.clear(); p.flow.clear(); readouts(p); } }); redraw = true; } };
const shown = p => !p.root.hidden;
const setSpeed = x => { speed = x; press(document.querySelectorAll('[data-speed]'), b => +b.dataset.speed === x); };
const showPlay = () => { $('play-pause').textContent = playing ? 'Pause' : 'Play'; };
$('play-pause').onclick = () => { playing = !playing; showPlay(); };
document.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => setSpeed(+b.dataset.speed));
$('skip').onclick = () => { for (const p of patients) { p.sim.run(40, .02); p.paw.clear(); p.flow.clear(); readouts(p); } redraw = true; };
const ct = on => { press(document.querySelectorAll('[data-ct]'), b => (b.dataset.ct === '1') === on); patients.forEach(p => { if (p.foam) p.foam.ct = on; }); redraw = true; };
document.querySelectorAll('[data-ct]').forEach(b => b.onclick = () => ct(b.dataset.ct === '1'));
let redraw = true, repaint = false; addEventListener('resize', () => { redraw = dirty = true; });
/** Lowers the resolution of the lung picture if the browser cannot keep up. */
let previous = 0, average = 16;
function slow(now) { const gap = now - previous; previous = now; if (gap > 250) return; average += (gap - average) * .02; if (average > 34 && Foam.limit > 1) { Foam.limit = Math.max(1, Foam.limit - .5); average = 16; } }
let settling = false, barAt = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000); last = now; if ($('simulator').hidden) return;
  slow(now);
  if (playing) {
    hurry -= dt; const fast = hurry > 0, done = settling && !fast; owed += dt * (fast ? 20 : speed); settling = fast; $('simulator').classList.toggle('rush', fast);
    const n = Math.floor(owed / .01); owed -= n * .01; const bar = fast && now - barAt > 500; if (bar) barAt = now;
    for (const p of patients) {
      if (!shown(p)) continue; if (done) { p.paw.clear(); p.flow.clear(); }
      for (let k = 0; k < n; k++) { p.sim.tick(.01); if (!fast) { p.paw.push(p.sim.t, [p.sim.paw, p.sim.lung.pa]); p.flow.push(p.sim.t, [p.sim.flow / 1000]); } }
      p.foam?.settle(fast ? p.sim.lastEE.gas : null); if (bar && p.sim.breath.vtkg >= 1) p.bar.show(p.sim.breath.states); if (!fast) readouts(p);
    }
  }
  if (playing || redraw || dirty) { for (const p of patients) { if (!shown(p)) continue; if ((p.seen || repaint) && !p.covered) p.foam?.draw(playing ? dt : 0); p.paw.draw(); p.flow.draw(); } redraw = repaint = false; }
  if (dirty) { dirty = false; if (view !== 'play') { if (panel === 'pv') drawLoops(); if (panel === 'eit') drawEit(); if (panel === 'regions') drawRelease(); if (panel === 'compare') drawCompare(); } }
}

/* ---------- page ---------- */
const dark = matchMedia('(prefers-color-scheme: dark)'), theme = () => document.documentElement.dataset.theme || (dark.matches ? 'dark' : 'light');
/** Labels the button and redraws every canvas, so that a change shows at once, also while paused. */
const showTheme = () => {
  const now = theme(); $('theme').textContent = now === 'dark' ? 'Light mode' : 'Dark mode';
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
  patients.forEach(p => { if (p.foam) p.foam.light = now === 'light'; }); repaint = redraw = dirty = true;
};
$('theme').onclick = () => { const next = theme() === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = next; try { localStorage.setItem('ards-theme', next); } catch {} showTheme(); };
dark.addEventListener('change', showTheme);
const PAGES = ['guide', 'evidence']; let view = null;
const play = initPlay({ $, el, press, rush,
  patient: { restart: (c, vent, breaths = 0, keep = false) => { const p = patients[0]; load(p, c, ventFor(START), 8, false, keep); p.vent = { ...DEFAULT_VENT, ...vent }; p.sim.setVent(vent); if (breaths) { p.sim.run(breaths, .02); if (!keep) readouts(p); } describeVent(p); redraw = true; }, set: vent => { patients[0].vent = { ...DEFAULT_VENT, ...vent }; patients[0].sim.setVent(vent); describeVent(patients[0]); }, breath: () => patients[0].sim.breath },
  reveal: (c, vent) => { const [a, b] = patients; b.root.hidden = !c; a.title.textContent = c ? 'Your setting' : 'Your patient'; b.title.textContent = 'Target setting'; $('patients').classList.toggle('one', !c); if (c) { load(b, c, ventFor(START), 8); b.vent = { ...DEFAULT_VENT, ...vent }; b.sim.setVent(vent); describeVent(b); } redraw = true; },
  cover: on => { const p = patients[0]; p.covered = on; p.root.classList.toggle('covered', on); p.shown = -1; readouts(p); redraw = true; } });
function route() {
  const id = location.hash.slice(1), scene = SCENARIOS.find(x => x.id === id), next = PAGES.includes(id) ? id : scene || id === 'lessons' ? 'lessons' : 'play', from = view; view = next;
  for (const name of PAGES) $(name).hidden = view !== name; $('simulator').hidden = PAGES.includes(view); if (!PAGES.includes(view)) $('simulator').dataset.view = view;
  document.querySelectorAll('[data-view-link]').forEach(a => a.dataset.viewLink === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); if (from !== view) scrollTo(0, 0); redraw = dirty = true;
  if (view === 'play') { scenario = null; turn++; hurry = 0; setSpeed(1); ct(false); play.enter(); }
  if (view === 'lessons') { hurry = 0; play.leave(); for (const p of patients) { p.root.hidden = false; p.title.textContent = `Patient ${p.name}`; } $('patients').classList.remove('one'); if (scene !== scenario || from !== 'lessons' || !scenario) open(scene ?? SCENARIOS[0]); }
}
$('more').onclick = () => { const on = $('patients').classList.toggle('all'); $('more').textContent = on ? 'Fewer measurements' : 'More measurements'; $('more').setAttribute('aria-expanded', on); };
addEventListener('hashchange', route);
showTheme(); showPlay(); ct(false); route(); requestAnimationFrame(t => { last = t; frame(t); });
