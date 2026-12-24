/*
 * A lung whose regions fill and empty at their own speeds.
 *
 * The lung is divided into four regions from front to back. Each has its own alveolar pressure and its own airway
 * resistance, and all share one central airway and one pleural pressure. The regional resistances are equal because no
 * study was found that measured them in ARDS, so differences in speed come from how much lung is open and how far it is
 * stretched. Splitting the total resistance evenly between central and regional airways is an assumption.
 *
 * `pa` is the conductance-weighted mean of the regional pressures. With that definition the airway equation of the
 * undivided lung still holds, so Sim runs either kind.
 */
import { Lung, RESISTANCE, RISER, BINS, LAYERS, strainAt, strainSlope } from './engine.js';

export const REGIONS = ['Front', 'Middle front', 'Middle back', 'Back'];
const N = REGIONS.length, SPAN = BINS / N, CENTRAL = RESISTANCE / 2;

export class RegionalLung extends Lung {
  /** resistance: relative resistance of each region, front to back. */
  constructor(kind, seed, n, relative = [1, 1, 1, 1]) {
    super(kind, seed, n); this.base = this.g.slice();
    const conductance = relative.reduce((a, x) => a + 1 / x, 0); this.R = relative.map(x => (RESISTANCE - CENTRAL) * x * conductance);
    this.P = new Float64Array(N); this.Vr = new Float64Array(N); this.C = new Float64Array(N); this.settle(5);
  }
  clone() { const c = super.clone(); for (const k of ['P', 'Vr', 'C']) c[k] = this[k].slice(); return c; }
  /** Gas volume and compliance of region r at alveolar pressure P. */
  gas(r, P, ppl) {
    let v = 0, d = 0;
    for (let b = r * SPAN; b < (r + 1) * SPAN; b++) { const w = this.W[b]; if (w <= 0) continue; const t = P - ppl - this.base[b], raised = b & 1 && t > 0, s = raised ? t * RISER : t; v += w * (1 + strainAt(s)); d += w * strainSlope(s) * (raised ? RISER : 1); }
    return [v, d];
  }
  /** The single pressure an end-expiratory hold would show, once gas has stopped moving between regions. */
  occluded() { const even = { ...this, P: null, g: this.base }; Object.setPrototypeOf(even, Lung.prototype); even.strain = this.strain.slice(); even.solve(); return even.pa; }
  /** Share of units open in each region. */
  openByRegion() { const all = new Array(N).fill(0), open = all.slice(); for (let i = 0; i < this.n; i++) { const r = this.layer[i] * N / LAYERS | 0; all[r]++; open[r] += this.open[i]; } return open.map((x, r) => x / all[r]); }
  aerated(r) { let w = 0; for (let b = r * SPAN; b < (r + 1) * SPAN; b++) w += this.W[b]; return w > .5; }
  settle(P) {
    if (!this.P) return super.settle(P); // called once by the constructor of Lung, before the regions exist
    this.g.set(this.base); this.V = this.volumeAt(P); const ppl = this.pleural();
    for (let r = 0; r < N; r++) { this.P[r] = P; this.Vr[r] = this.gas(r, P, ppl)[0]; }
    this.V = this.Vr.reduce((a, b) => a + b, 0); this.solve();
  }
  solve() {
    if (!this.P) return super.solve();
    const ppl = this.pleural(); let sum = 0, flow = 0;
    for (let r = 0; r < N; r++) {
      if (!this.aerated(r)) { this.C[r] = 0; continue; }
      let P = this.P[r], lo = -200, hi = 400;
      for (let k = 0; k < 60; k++) {
        const [v, d] = this.gas(r, P, ppl), e = v - this.Vr[r]; this.C[r] = d; if (Math.abs(e) < 1e-4) break;
        if (e > 0) hi = P; else lo = P; const next = P - e / d; P = next > lo && next < hi ? next : (lo + hi) / 2;
      }
      this.P[r] = P; sum += 1 / this.R[r]; flow += P / this.R[r];
    }
    this.pa = flow / sum; this.resistance = CENTRAL + 1 / sum;
    for (let r = 0; r < N; r++) {
      if (!this.C[r]) this.P[r] = this.pa; // a region with no open lung is exposed to the pressure at the central airway
      for (let b = r * SPAN; b < (r + 1) * SPAN; b++) { this.g[b] = this.base[b] + this.pa - this.P[r]; const t = this.pa - ppl - this.g[b]; this.strain[b] = strainAt(b & 1 && t > 0 ? t * RISER : t); }
    }
  }
  /** Shares the flow between regions, then lets gas move between them. Implicit in pressure, so a very small region stays stable. */
  step(flow, dt) {
    const y = this.R.map((R, r) => this.C[r] ? 1 / (R / 1000 + dt / this.C[r]) : 0); let sum = 0, driven = flow;
    for (let r = 0; r < N; r++) { sum += y[r]; driven += y[r] * this.P[r]; }
    const junction = driven / sum; for (let r = 0; r < N; r++) if (y[r]) this.Vr[r] = Math.max(.1, this.Vr[r] + y[r] * (junction - this.P[r]) * dt);
    this.V = this.Vr.reduce((a, b) => a + b, 0); this.solve(); if (this.recruit(dt)) this.stale += dt; if (this.stale > .1) { this.reweigh(); this.solve(); }
  }
}
