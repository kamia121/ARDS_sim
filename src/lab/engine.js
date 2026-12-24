/*
 * Lung mechanics for the lung simulator. Educational, uncalibrated: no patient data were fitted.
 *
 * The lung is `n` parallel units (default 16,000) stacked from ventral (h = 0) to dorsal (h = 1). A unit is open or
 * closed. Its state follows the virtual-trajectory model of Bates & Irvin (J Appl Physiol 2002;93:705): x moves toward
 * open (1) at a rate proportional to pressure above the unit's opening pressure, and toward closed (0) at a rate
 * proportional to pressure below its closing pressure. That gives hysteresis and time dependence without prescribing
 * either, which is what makes a short release phase behave differently from a long one.
 *
 * Open units share one stress-strain law. Specific lung elastance was about 13.5 cmH2O in controls and in ARDS alike
 * (Chiumello, AJRCCM 2008;178:346), so an open unit reaches strain 1 at a transpulmonary pressure of 13.5 cmH2O and
 * the ARDS lung is stiff only because few units are open.
 */
export const PBW = 70, UNITS = 16000, LAYERS = 40, BINS = 2 * LAYERS; // each layer has a plain and a stress-raised bin
export const STRAIN_LIMIT = 1.5; // lower end of the injurious range in healthy pigs, Protti AJRCCM 2011;183:1354
export const PRESSURE_CEILING = 60; // airway pressure at which a volume-controlled breath is cut off
export const RISER = 1.6; // stress multiplication where open lung borders airless lung, Cressoni AJRCCM 2014;189:149
const STRAIN_MAX = 2, K = 13.5 / Math.LN2, SLOPE0 = STRAIN_MAX / K; // strain(13.5) = 1
const COLLAPSED = 0.8;

export const strainAt = p => p >= 0 ? STRAIN_MAX * (1 - Math.exp(-p / K)) : -COLLAPSED * (1 - Math.exp(p * SLOPE0 / COLLAPSED));
/** Share of units at this strain that are past their own limit; limits vary around STRAIN_LIMIT with an SD of about 0.15. */
export const overShare = strain => 1 / (1 + Math.exp(-(strain - STRAIN_LIMIT) / .083));
const stressed = (t, level) => level && t > 0 ? t * RISER : t;
export const strainSlope = p => p >= 0 ? SLOPE0 * Math.exp(-p / K) : SLOPE0 * Math.exp(p * SLOPE0 / COLLAPSED);

/*
 * stable / recruitable / the rest consolidated, as fractions of units.
 * v0: gas volume (mL) at zero transpulmonary pressure if every unit were open. tissue: lung weight (g).
 * ppl0, vref, ecw: mean pleural pressure (cmH2O) at lung gas volume vref (mL) and chest wall elastance (cmH2O/L).
 * gradient: ventral-to-dorsal superimposed pressure (cmH2O).
 */
export const PATIENTS = {
  high: { name: 'High recruitability', stable: .38, recruitable: .40, v0: 1800, tissue: 1700, ppl0: 4, vref: 1000, ecw: 6, gradient: 9 },
  low: { name: 'Low recruitability', stable: .40, recruitable: .07, v0: 1700, tissue: 1500, ppl0: 4, vref: 1000, ecw: 6, gradient: 8 },
  wall: { name: 'High recruitability, stiff chest wall', stable: .38, recruitable: .40, v0: 1800, tissue: 1700, ppl0: 10, vref: 1000, ecw: 13, gradient: 9 },
  healthy: { name: 'Healthy lung', stable: .97, recruitable: .03, v0: 2000, tissue: 900, ppl0: 0, vref: 2000, ecw: 6, gradient: 4 }
};
export const DEFAULT_VENT = { mode: 'vc', peep: 8, vt: 6, rr: 20, ie: 1 / 3, phigh: 28, plow: 0, thigh: 5, term: .75 };
export const RESISTANCE = 12; // cmH2O per L/s, airway opening to alveoli
const VALVE = .04, PAUSE = .3, TOP_MEAN = 11, TOP_SD = 5, TCP_MEAN = 3, TCP_SD = 3, OPEN_RATE = 1, CLOSE_RATE = 1;

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s += 0x6D2B79F5; let t = Math.imul(s ^ s >>> 15, 1 | s); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/** Smooth value noise in [0,1], used so that consolidation forms patches rather than salt and pepper. */
function noise2(random) {
  const g = Float32Array.from({ length: 256 }, random), f = t => t * t * (3 - 2 * t), at = (i, j) => g[(i & 15) * 16 + (j & 15)];
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = f(x - i), b = f(y - j); return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
}

const NEAR = 6;
/** Six nearest units on the same side, found on a coarse grid. */
function neighbours({ n, u, h, side }) {
  const G = Math.ceil(Math.sqrt(n / 8)), cells = Array.from({ length: 2 * G * G }, () => []), out = new Uint16Array(n * NEAR), at = v => Math.min(G - 1, v * G | 0);
  for (let i = 0; i < n; i++) cells[side[i] * G * G + at(h[i]) * G + at(u[i])].push(i);
  for (let i = 0; i < n; i++) {
    const found = [], a = at(u[i]), b = at(h[i]);
    for (let q = Math.max(0, b - 1); q <= Math.min(G - 1, b + 1); q++) for (let r = Math.max(0, a - 1); r <= Math.min(G - 1, a + 1); r++) for (const j of cells[side[i] * G * G + q * G + r]) if (j !== i) found.push([(u[j] - u[i]) ** 2 + (h[j] - h[i]) ** 2, j]);
    found.sort((x, y) => x[0] - y[0]); for (let k = 0; k < NEAR; k++) out[i * NEAR + k] = found[k] ? found[k][1] : i;
  }
  return out;
}

export class Lung {
  constructor(kind = 'high', seed = 7, n = UNITS) {
    if (typeof kind !== 'object' && !Object.hasOwn(PATIENTS, kind)) throw new RangeError(`Unknown patient: ${kind}`);
    const p = typeof kind === 'object' ? kind : PATIENTS[kind], random = rng(seed), F = () => new Float32Array(n);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    Object.assign(this, { kind, seed, n, p, h: F(), u: F(), side: new Uint8Array(n), layer: new Uint8Array(n), bin: new Uint8Array(n), v0: F(), top: F(), tcp: F(), ro: F(), rc: F(), x: F(), open: new Uint8Array(n), kindOf: new Uint8Array(n) });
    this.W = new Float64Array(BINS); this.strain = new Float64Array(BINS); this.g = new Float64Array(BINS);
    for (let b = 0; b < BINS; b++) this.g[b] = p.gradient * (((b >> 1) + .5) / LAYERS - .5);
    const noise = noise2(random), score = F(), weights = F(); let sum = 0;
    for (let i = 0; i < n; i++) {
      const h = this.h[i] = random(); this.u[i] = random(); this.side[i] = i & 1; this.layer[i] = Math.min(LAYERS - 1, h * LAYERS | 0); this.bin[i] = 2 * this.layer[i];
      score[i] = h + 1.1 * (noise(this.u[i] * 3 + 5 * this.side[i], h * 4) - .5) + .12 * gauss();
      sum += weights[i] = .75 + .5 * random();
    }
    // Aerated lung lies ventrally, recruitable lung below it and consolidated lung in the most dorsal patches.
    Array.from(score.keys()).sort((a, b) => score[a] - score[b]).forEach((i, rank) => { const q = rank / n; this.kindOf[i] = q < p.stable ? 0 : q < p.stable + p.recruitable ? 1 : 2; });
    for (let i = 0; i < n; i++) {
      this.v0[i] = p.v0 * weights[i] / sum;
      const k = this.kindOf[i];
      this.top[i] = k === 2 ? 1e3 : Math.max(2, TOP_MEAN + TOP_SD * gauss());
      this.tcp[i] = k === 0 ? -1e3 : Math.min(this.top[i] - 2, TCP_MEAN + TCP_SD * gauss());
      this.ro[i] = OPEN_RATE * Math.exp(gauss()); this.rc[i] = CLOSE_RATE * Math.exp(gauss());
      if (k === 0) this.x[i] = this.open[i] = 1;
    }
    this.live = Uint16Array.from(this.kindOf.keys()).filter(i => this.kindOf[i] === 1); // the only units that ever change state
    this.near = neighbours(this); this.airless = new Uint8Array(n); this.flips = [];
    // users[from[i]] to users[from[i + 1]] are the units that count unit i among their neighbours.
    const from = this.from = new Uint32Array(n + 2); for (const j of this.near) from[j + 2]++; for (let i = 2; i < n + 2; i++) from[i] += from[i - 1];
    const users = this.users = new Uint16Array(n * NEAR); this.near.forEach((j, k) => { users[from[j + 1]++] = k / NEAR | 0; });
    this.weigh();
    this.pa = 5; this.V = 0; this.settle(5);
  }
  clone() { const c = Object.assign(Object.create(Lung.prototype), this); for (const k of ['x', 'open', 'bin', 'W', 'strain', 'airless', 'flips', 'was', 'g']) c[k] = this[k].slice(); return c; }
  /** Sorts open units into plain and stress-raised bins by how many of their neighbours are airless. */
  weigh() {
    const { n, near, open, W, v0, airless } = this; W.fill(0); this.flips.length = 0; this.was = open.slice();
    for (let i = 0; i < n; i++) {
      let closed = 0; for (let k = i * NEAR; k < (i + 1) * NEAR; k++) closed += 1 - open[near[k]];
      airless[i] = closed; this.rebin(i); if (open[i]) W[this.bin[i]] += v0[i];
    }
    this.stale = 0;
  }
  rebin(i) { this.bin[i] = 2 * this.layer[i] + (this.airless[i] >= 3 ? 1 : 0); }
  /** The same result as weigh, visiting only the units next to one that has just opened or closed. */
  reweigh() {
    const { flips, from, users, was, open, airless, bin, W, v0 } = this;
    for (const i of flips) {
      const d = was[i] - open[i]; if (!d) continue; was[i] = open[i]; // a unit that opened and closed again has changed nothing
      for (let k = from[i]; k < from[i + 1]; k++) { const j = users[k], old = bin[j]; airless[j] += d; this.rebin(j); if (open[j] && bin[j] !== old) { W[old] -= v0[j]; W[bin[j]] += v0[j]; } }
    }
    flips.length = 0; this.stale = 0;
  }
  pleural(V = this.V) { return this.p.ppl0 + this.p.ecw * (V - this.p.vref) / 1000; }
  /** Static gas volume at airway pressure P with the present set of open units. */
  volumeAt(P) {
    let lo = 0, hi = 3.2 * this.p.v0;
    for (let k = 0; k < 40; k++) { const V = (lo + hi) / 2, base = P - this.pleural(V); let sum = 0; for (let b = 0; b < BINS; b++) sum += this.W[b] * (1 + strainAt(stressed(base - this.g[b], b & 1))); if (sum > V) lo = V; else hi = V; }
    return (lo + hi) / 2;
  }
  settle(P) { this.V = this.volumeAt(P); this.pa = P; this.solve(); }
  /** Alveolar pressure at which the open units hold the present gas volume. */
  solve() {
    const ppl = this.pleural(); let P = this.pa, lo = -200, hi = 400;
    for (let k = 0; k < 60; k++) {
      let v = 0, d = 0;
      for (let b = 0; b < BINS; b++) { const t = P - ppl - this.g[b]; const s = stressed(t, b & 1); v += this.W[b] * (1 + strainAt(s)); d += this.W[b] * strainSlope(s) * (t > 0 && b & 1 ? RISER : 1); }
      const e = v - this.V; if (Math.abs(e) < 1e-4) break;
      if (e > 0) hi = P; else lo = P;
      const next = P - e / d; P = next > lo && next < hi ? next : (lo + hi) / 2;
    }
    this.pa = P; for (let b = 0; b < BINS; b++) this.strain[b] = strainAt(stressed(P - ppl - this.g[b], b & 1));
  }
  /** Advance opening and closing by dt at the present pressures. */
  recruit(dt) {
    const { live, flips, bin, top, tcp, ro, rc, x, open, v0, W, g } = this, base = this.pa - this.pleural(); let changed = false;
    for (let k = 0; k < live.length; k++) {
      const i = live[k], t = base - g[bin[i]];
      if (t > top[i]) { if (x[i] < 1 && (x[i] += dt * ro[i] * (t - top[i])) >= 1) { x[i] = 1; if (!open[i]) { open[i] = 1; W[bin[i]] += v0[i]; flips.push(i); changed = true; } } }
      else if (t < tcp[i]) { if (x[i] > 0 && (x[i] -= dt * rc[i] * (tcp[i] - t)) <= 0) { x[i] = 0; if (open[i]) { open[i] = 0; W[bin[i]] -= v0[i]; flips.push(i); changed = true; } } }
    }
    return changed;
  }
  /** Gas flow in mL/s for dt seconds. */
  step(flow, dt) { this.V = Math.max(1, this.V + flow * dt); this.solve(); if (this.recruit(dt)) this.stale += dt; if (this.stale > .1) { this.reweigh(); this.solve(); } }
  hold(P, seconds, dt = .02) { for (let t = 0; t < seconds; t += dt) { this.settle(P); this.recruit(dt); this.reweigh(); } this.settle(P); }
  openFraction() { let s = 0; for (let i = 0; i < this.n; i++) s += this.open[i]; return s / this.n; }
  openV0() { let s = 0; for (const w of this.W) s += w; return s; }
  unitGas(out = new Float32Array(this.n)) { for (let i = 0; i < this.n; i++) out[i] = this.open[i] ? this.v0[i] * (1 + this.strain[this.bin[i]]) : 0; return out; }
}

export function checkVent(vent) {
  const v = { ...DEFAULT_VENT, ...vent };
  for (const [k, lo, hi] of [['peep', 0, 40], ['vt', 1, 20], ['rr', 4, 40], ['ie', .1, .8], ['phigh', 5, 60], ['plow', 0, 30], ['thigh', .5, 15], ['term', .05, .95]]) if (!(v[k] >= lo && v[k] <= hi)) throw new RangeError(`${k} must be ${lo} to ${hi}`);
  if (v.mode !== 'vc' && v.mode !== 'aprv') throw new RangeError('mode must be vc or aprv');
  return v;
}

/**
 * A passive patient on a ventilator. `tick` advances real time; when a breath ends, `breath` holds its measurements.
 * Volume control: constant flow, then a 0.3 s end-inspiratory pause that supplies the plateau pressure.
 * APRV: P high held for T high, then release to P low until expiratory flow falls to `term` of its peak.
 */
export class Sim {
  constructor(lung, vent = {}) { this.lung = lung; this.t = 0; this.setVent(vent); this.phase = 'insp'; this.tp = 0; this.paw = lung.pa; this.flow = 0; this.breath = null; this.breaths = 0; this.start(); }
  setVent(vent) { this.vent = checkVent(vent); }
  start() {
    const L = this.lung;
    this.ee = { V: L.V, p: L.pa, open: L.open.slice(), gas: L.unitGas(), v0: L.openV0(), t: this.t };
    this.work = 0; this.vin = 0; this.loop = []; this.trace = []; this.limited = false; this.breathMode = this.vent.mode;
  }
  tick(dt = .01) {
    const L = this.lung, v = this.vent, aprv = this.breathMode === 'aprv', R = L.resistance ?? RESISTANCE; let flow;
    if (this.phase === 'insp') {
      if (aprv) { this.paw += (v.phigh - this.paw) * (1 - Math.exp(-dt / VALVE)); flow = (this.paw - L.pa) / R * 1000; }
      else {
        const ti = 60 / v.rr * v.ie, active = Math.max(.2, ti - PAUSE);
        if (L.pa >= PRESSURE_CEILING) this.limited = true;
        flow = this.tp < active - 1e-9 && !this.limited ? v.vt * PBW / active : 0; this.paw = L.pa + flow / 1000 * R;
      }
    } else {
      const target = aprv ? v.plow : v.peep;
      this.paw += (target - this.paw) * (1 - Math.exp(-dt / VALVE)); flow = (this.paw - L.pa) / R * 1000;
      this.peak = Math.max(this.peak, -flow);
    }
    const before = L.V; L.step(flow, dt); const dV = L.V - before;
    if (this.phase === 'insp' && dV > 0) { this.work += this.paw * dV / 1000; this.vin += dV; }
    this.flow = flow; this.t += dt; this.tp += dt; this.loop.push([this.paw, L.V / 1000]); if (L.P) this.trace.push([this.t - this.ee.t, this.paw, ...L.P]);
    if (this.phase === 'insp') { if (this.tp >= (aprv ? v.thigh : 60 / v.rr * v.ie) - 1e-9) this.endInspiration(); }
    else {
      const done = aprv ? (this.tp > .08 && -flow <= this.peak * v.term && -flow < this.last) || this.tp > 3 : this.tp >= 60 / v.rr * (1 - v.ie) - 1e-9;
      this.last = -flow; if (done) this.endBreath();
    }
  }
  endInspiration() {
    const L = this.lung; let over = 0, v0 = 0, sum = 0;
    for (let b = 0; b < BINS; b++) { v0 += L.W[b]; sum += L.W[b] * L.strain[b]; over += L.W[b] * overShare(L.strain[b]); }
    this.ei = { V: L.V, p: L.pa, ppl: L.pleural(), open: L.open.slice(), bin: L.bin.slice(), gas: L.unitGas(), v0, strain: sum / v0, over: over / v0, strains: L.strain.slice(), held: L.P && Array.from(L.P) };
    this.phase = 'exp'; this.tp = 0; this.peak = 0; this.last = Infinity;
  }
  endBreath() {
    const L = this.lung, { ee, ei } = this, period = this.t - ee.t; let cyclic = 0;
    for (let i = 0; i < L.n; i++) if (ei.open[i] && !L.open[i]) cyclic++;
    // Every unit falls in one of five groups: open and within its strain limit, open past it, opening and closing, closed, or consolidated.
    const states = { safe: 0, over: 0, cyclic: cyclic / L.n, closed: 0, consolidated: 0 };
    for (let i = 0; i < L.n; i++) if (ei.open[i]) { if (L.open[i]) { const o = overShare(ei.strains[ei.bin[i]]); states.over += o; states.safe += 1 - o; } } else states[L.kindOf[i] === 2 ? 'consolidated' : 'closed']++;
    for (const k of ['safe', 'over', 'closed', 'consolidated']) states[k] /= L.n;
    const vt = ei.V - L.V, dp = ei.p - L.pa;
    this.breath = {
      mode: this.breathMode, period, rr: 60 / period, tlow: this.tp, vt, vtkg: vt / PBW, pplat: ei.p, pee: L.pa, dp, crs: dp > .1 ? vt / dp : NaN, ppl: ei.ppl, pl: ei.p - ei.ppl,
      eelv: L.V, eilv: ei.V, openEE: L.openFraction(), openEI: ei.open.reduce((a, b) => a + b, 0) / L.n, cyclic: cyclic / L.n, states,
      // Dynamic strain is tidal, static strain is what end-expiratory pressure holds; both relative to the open lung's resting volume.
      dynamic: vt / ei.v0, static: ei.strain - vt / ei.v0, strain: ei.strain, over: ei.over,
      fill: ei.V / (ei.v0 * (1 + STRAIN_MAX)), // end-inspiratory gas as a share of the most the open lung can hold
      power: .098 * 60 / period * this.work, minute: 60 / period * vt / 1000,
      limited: this.limited, meanPaw: this.loop.reduce((a, p) => a + p[0], 0) / this.loop.length
    };
    this.lastEE = { gas: L.unitGas(), open: L.open.slice() }; this.lastEI = ei; this.lastLoop = this.loop; if (L.P) { this.lastTrace = this.trace; this.breath.trapped = Array.from(L.P); this.breath.held = this.ei.held; this.breath.holdPee = L.occluded(); this.breath.openRegions = L.openByRegion(); } this.breaths++;
    this.phase = 'insp'; this.tp = 0; this.start();
  }
  run(breaths, dt = .01) { const stop = this.breaths + breaths; while (this.breaths < stop) this.tick(dt); return this.breath; }
}

/** Runs `breaths` breaths on a copy of the lung and returns the last. */
export function trial(lung, vent, breaths = 12) { const s = new Sim(lung.clone(), vent); s.run(breaths); return s; }

/**
 * Two bedside-style measures of recruitability, each made on a copy.
 * ct: share of the lung that is airless at 5 and aerated at 45 cmH2O (Gattinoni, NEJM 2006;354:1775).
 * ri: recruitment-to-inflation ratio, PEEP 15 then a single long expiration to 5 (Chen, AJRCCM 2020;201:178).
 */
export function recruitability(lung) {
  const base = new Lung(lung.kind, lung.seed, lung.n); new Sim(base, { peep: 5 }).run(8);
  const ct = base.clone(); ct.hold(5, 3); const at5 = ct.openFraction(); ct.hold(45, 20); const at45 = ct.openFraction();
  const low = trial(base, { peep: 5 }, 6), hi = trial(base, { peep: 15 }, 40), L = hi.lung.clone();
  const V15 = L.volumeAt(15), closed = base.clone(); closed.hold(5, 6); const dEELV = V15 - closed.volumeAt(5), crs = low.breath.crs;
  const recruited = dEELV - crs * 10;
  return { at5, at45, ct: at45 - at5, ri: recruited / 10 / crs, recruited, never: 1 - at45, crs };
}
