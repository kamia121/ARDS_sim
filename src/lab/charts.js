// Canvas-2D charts. Colors come from the theme tokens at each draw. No dependencies.
// Canvases take their size from CSS: give each one an explicit width and height.

const FONT = '11px "IBM Plex Sans", system-ui, sans-serif';
const HEAD = 16; // height of the title row

export function chartTheme() {
  const css = getComputedStyle(document.documentElement);
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--mon-bg', '#111412'), grid: v('--mon-grid', '#1e2420'),
    regions: ['#f0c066', '#8fd0a4', '#6fb1e6', '#c39bf2'].map((c, i) => v(`--region-${i + 1}`, c)),
    axis: v('--mon-axis', '#8e9389'), text: v('--mon-text', '#ece9e1'),
    a: v('--lab-a', '#74b0e4'), b: v('--lab-b', '#e08a74'),
    over: v('--lab-over', '#cf604e'), collapse: v('--lab-collapse', '#8d9994'),
  };
}

/* ---------- helpers ---------- */

function setup(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return null;
  const dpr = globalThis.devicePixelRatio || 1;
  const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;
  const g = canvas.getContext('2d'), th = chartTheme();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalAlpha = 1;
  g.setLineDash([]);
  g.fillStyle = th.bg;
  g.fillRect(0, 0, w, h);
  g.font = FONT;
  g.lineJoin = 'round';
  return { g, w, h, th };
}

const width = (g, s) => g.measureText(s).width;

function fit(g, s, max) {
  s = String(s ?? '');
  if (width(g, s) <= max) return s;
  while (s && width(g, s + '…') > max) s = s.slice(0, -1);
  return s ? s + '…' : '';
}

function text(g, s, x, y, color, align = 'left', base = 'middle') {
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = base;
  g.fillText(s, x, y);
}

function line(g, x1, y1, x2, y2, color, lw = 1) {
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw));
  return p * ([1, 2, 2.5, 5, 10].find(m => m * p >= raw * 0.999) ?? 10);
}

// Tick step that keeps labels at least `gap` px apart over `px` pixels.
const stepFor = (span, px, gap) => niceStep(span / Math.max(1, Math.floor(px / gap)));

function ticks(lo, hi, step) {
  const out = [];
  for (let i = Math.ceil(lo / step - 1e-6); i * step <= hi + step * 1e-6; i++) out.push(+(i * step).toFixed(6));
  return out;
}

// Horizontal gridlines and y tick labels. Returns the plot's left edge.
function yAxis(g, th, { lo, hi, top, bottom, right, format = String, gap = 22 }) {
  const t = ticks(lo, hi, stepFor(hi - lo, bottom - top, gap));
  const left = Math.ceil(Math.max(...t.map(v => width(g, format(v))))) + 7;
  for (const v of t) {
    const y = bottom - (v - lo) / (hi - lo) * (bottom - top);
    line(g, left, Math.round(y) + 0.5, right, Math.round(y) + 0.5, th.grid);
    text(g, format(v), left - 5, y, th.axis, 'right');
  }
  return left;
}

const hits = (r, boxes) => boxes.some(b => r.x < b.x + b.w + 3 && b.x < r.x + r.w + 3 && r.y < b.y + b.h && b.y < r.y + r.h);

/* ---------- sweep waveform ---------- */

const CAP = 2100;

export class Strip {
  constructor(canvas, { seconds = 12, label = '', unit = '', min = 0, max = 1, colors = [] } = {}) {
    Object.assign(this, { canvas, seconds, label, unit, min, max, colors });
    this.t = new Float64Array(CAP);
    this.v = [];
    this.clear();
  }

  clear() {
    this.head = this.n = 0;
    this.lo = this.min;
    this.hi = this.max > this.min ? this.max : this.min + 1;
  }

  push(t, values) {
    const last = (this.head + CAP - 1) % CAP;
    if (this.n && t < this.t[last]) this.clear(); // time restarted
    // Coalesce samples closer than 1/2048 of the window so the ring always spans it.
    const merge = this.n > 1 && t - this.t[(this.head + CAP - 2) % CAP] < this.seconds / 2048;
    const i = merge ? (this.head + CAP - 1) % CAP : this.head;
    this.t[i] = t;
    for (let s = 0; s < values.length; s++) {
      const x = values[s];
      (this.v[s] ??= new Float32Array(CAP).fill(NaN))[i] = x;
      if (x > this.hi || x < this.lo) this.#expand(x);
    }
    if (!merge) {
      this.head = (this.head + 1) % CAP;
      this.n = Math.min(CAP, this.n + 1);
    }
  }

  #expand(x) {
    if (!Number.isFinite(x)) return;
    const step = niceStep((Math.max(this.hi, x) - Math.min(this.lo, x)) / 4);
    if (x > this.hi) this.hi = Math.ceil(x / step) * step;
    else this.lo = Math.floor(x / step) * step;
  }

  draw() {
    const c = setup(this.canvas);
    if (!c) return;
    const { g, w, h, th } = c;
    const { lo, hi, seconds } = this;
    const top = HEAD + 4, bottom = h - 7, right = w - 4;
    text(g, fit(g, this.unit ? `${this.label} (${this.unit})` : this.label, w - 8), 2, 8, th.axis);
    const left = yAxis(g, th, { lo, hi, top, bottom, right, gap: 18 });
    const pw = right - left;
    const Y = v => bottom - (v - lo) / (hi - lo) * (bottom - top);
    if (lo < 0) line(g, left, Math.round(Y(0)) + 0.5, right, Math.round(Y(0)) + 0.5, th.axis);
    if (!this.n) return;
    const now = this.t[(this.head + CAP - 1) % CAP];
    const since = now - seconds * 0.97; // the rest of the window is the blank gap
    const phase = t => (t / seconds) % 1;
    g.lineWidth = 1.75;
    this.v.forEach((vals, s) => {
      g.strokeStyle = th[this.colors[s]] ?? this.colors[s] ?? (s ? th.b : th.a);
      g.beginPath();
      let px = 2, pt = -Infinity;
      for (let k = this.n; k > 0; k--) {
        const i = (this.head - k + CAP) % CAP, t = this.t[i], v = vals[i];
        if (t <= since || !Number.isFinite(v)) { pt = -Infinity; continue; }
        const p = phase(t), x = left + p * pw;
        if (p < px || t - pt > seconds * 0.1) g.moveTo(x, Y(v));
        else g.lineTo(x, Y(v));
        px = p;
        pt = t;
      }
      g.stroke();
    });
    const cx = left + phase(now) * pw;
    line(g, cx, top, cx, bottom, th.grid, 2);
  }
}

/* ---------- pressure-volume ---------- */

export function drawPV(canvas, { loops = [], limits = [], xMax = 60, yMax = 3 } = {}) {
  const c = setup(canvas);
  if (!c) return;
  const { g, w, h, th } = c;
  const title = 'Lung gas volume (L)';
  text(g, title, 2, 8, th.axis);
  // Loop key: right of the title, wrapping to further rows when it does not fit.
  let kx = width(g, title) + 16, row = 0;
  loops.forEach((l, i) => {
    if (!l.label) return;
    const s = fit(g, l.label, w - 18), need = width(g, s) + 14;
    if (kx + need > w - 2) { kx = 2; row++; }
    const y = 8 + row * 14, color = th[l.color] ?? l.color ?? (i ? th.b : th.a);
    line(g, kx, y, kx + 10, y, color, 2);
    text(g, s, kx + 14, y, th.text);
    kx += need + 10;
  });
  const top = HEAD + 6 + row * 14, bottom = h - 30, right = w - 8;
  const left = yAxis(g, th, { lo: 0, hi: yMax, top, bottom, right });
  const X = p => left + p / xMax * (right - left), Y = v => bottom - v / yMax * (bottom - top);
  for (const p of ticks(0, xMax, stepFor(xMax, right - left, 34))) {
    const x = Math.round(X(p)) + 0.5;
    line(g, x, top, x, bottom, th.grid);
    text(g, String(p), x, bottom + 9, th.axis, 'center');
  }
  text(g, 'Pressure (cmH2O)', right, h - 7, th.axis, 'right');

  const path = pts => {
    g.beginPath();
    pts.forEach(([p, v], i) => (i ? g.lineTo(X(p), Y(v)) : g.moveTo(X(p), Y(v))));
  };
  g.save();
  g.beginPath();
  g.rect(left, top, right - left, bottom - top + 1);
  g.clip();
  g.lineWidth = 1.75;
  for (const l of limits) {
    g.strokeStyle = th[l.color] ?? l.color ?? th.axis;
    g.setLineDash(Array.isArray(l.dash) ? l.dash : [5, 4]);
    path(l.points);
    g.stroke();
  }
  g.setLineDash([]);
  loops.forEach((l, i) => {
    g.strokeStyle = th[l.color] ?? l.color ?? (i ? th.b : th.a);
    path(l.points);
    g.closePath();
    g.stroke();
  });
  g.restore();

  // Direct labels for the limit curves, as near their visible right end as space allows.
  const boxes = [];
  for (const l of limits) {
    if (!l.label) continue;
    const seen = l.points.filter(([p, v]) => p >= 0 && p <= xMax && v >= 0 && v <= yMax).sort((a, b) => a[0] - b[0]);
    if (!seen.length) continue;
    const s = fit(g, l.label, right - left - 4), tw = width(g, s);
    let box;
    search: for (let f = 1; f >= 0; f -= 0.05) {
      const [p, v] = seen[Math.round(f * (seen.length - 1))];
      for (const dy of [-16, 4, -30, 18]) {
        const r = {
          x: Math.max(left + 2, Math.min(X(p) - tw, right - tw - 2)),
          y: Math.max(top, Math.min(Y(v) + dy, bottom - 13)), w: tw, h: 12,
        };
        if (!hits(r, boxes)) { box = r; break search; }
      }
    }
    if (!box) continue;
    boxes.push(box);
    g.fillStyle = th.bg;
    g.fillRect(box.x - 2, box.y, box.w + 4, box.h);
    text(g, s, box.x, box.y + 6.5, th[l.color] ?? l.color ?? th.axis);
  }
}

/* ---------- PEEP titration ---------- */

export function drawTitration(canvas, { peep = [], collapse = [], over = [], truthCollapse, truthOver, crossing = null, current = null, title = '' } = {}) {
  const c = setup(canvas);
  if (!c || !peep.length) return;
  const { g, w, h, th } = c;
  text(g, fit(g, title, w - 4), 2, 8, th.axis);
  const series = [
    { y: truthCollapse, color: th.collapse, name: 'collapsed (actual)', truth: true },
    { y: truthOver, color: th.over, name: 'overdistended (actual)', truth: true },
    { y: collapse, color: th.collapse, name: 'collapse' },
    { y: over, color: th.over, name: 'overdistension' },
  ].filter(s => s.y?.length);
  const peak = Math.max(0, ...series.flatMap(s => s.y.filter(Number.isFinite))) * 100;
  const yMax = Math.max(20, Math.ceil(peak / 10 - 1e-6) * 10);
  // A key under the title names the lines, because their ends run together at high PEEP.
  let kx = 2, rows = 1;
  for (const s of [...series].sort((a, b) => !!a.truth - !!b.truth)) {
    const need = width(g, s.name) + 24; if (kx > 2 && kx + need > w) { kx = 2; rows++; }
    const y = HEAD + rows * 15 - 6; g.setLineDash(s.truth ? [4, 3] : []); line(g, kx, y, kx + 18, y, s.color, 2); g.setLineDash([]); text(g, s.name, kx + 23, y, th.text); kx += need + 12;
  }
  // Two rows above the plot hold the marker labels.
  const head = HEAD + rows * 15, top = head + 32, bottom = h - 30, right = w - 8;
  const left = yAxis(g, th, { lo: 0, hi: yMax, top, bottom, right, format: v => `${v}%` });
  let lo = Math.min(...peep), hi = Math.max(...peep);
  if (lo === hi) { lo -= 1; hi += 1; }
  const X = p => left + 6 + (p - lo) / (hi - lo) * (right - left - 12);
  const Y = f => bottom - f * 100 / yMax * (bottom - top);
  const order = peep.map((_, i) => i).sort((i, j) => peep[i] - peep[j]);
  let edge = -Infinity;
  for (const i of order) {
    const s = String(+peep[i].toFixed(1)), x = X(peep[i]), half = width(g, s) / 2;
    line(g, x, bottom, x, bottom + 3, th.axis);
    if (x - half < edge + 6) continue;
    edge = x + half;
    text(g, s, x, bottom + 10, th.axis, 'center');
  }
  text(g, 'PEEP (cmH2O)', right, h - 7, th.axis, 'right');

  const boxes = [], stems = [];
  const marker = (value, label, color, strong) => {
    if (value == null || !Number.isFinite(value) || value < lo || value > hi) return;
    const x = X(value), tw = width(g, label);
    const r = { x: Math.max(2, Math.min(x - tw / 2, w - tw - 2)), y: head + 3, w: tw, h: 12 };
    if (hits(r, boxes)) r.y += 13;
    // Keep the label clear of an earlier marker's line.
    for (const sx of stems) {
      if (r.x - 3 < sx && sx < r.x + tw + 3) r.x = Math.max(2, Math.min(x <= sx ? sx - tw - 4 : sx + 4, w - tw - 2));
    }
    boxes.push(r);
    stems.push(x);
    g.globalAlpha = strong ? 1 : 0.45;
    line(g, x, r.y + 12, x, bottom, color);
    g.globalAlpha = 1;
    if (!strong) line(g, x, bottom - 7, x, bottom, color, 2);
    text(g, label, r.x, r.y + 6, color);
  };
  marker(crossing, `crossing ${crossing?.toFixed(1)}`, th.text, true);
  marker(current, `set ${current == null ? '' : +current.toFixed(1)}`, th.axis, false);

  for (const s of series) {
    g.globalAlpha = s.truth ? 0.6 : 1;
    g.setLineDash(s.truth ? [5, 4] : []);
    g.strokeStyle = g.fillStyle = s.color;
    g.lineWidth = 1.75;
    g.beginPath();
    const pts = order.filter(i => Number.isFinite(s.y[i])).map(i => [X(peep[i]), Y(s.y[i])]);
    pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    if (!s.truth) for (const [x, y] of pts) { g.beginPath(); g.arc(x, y, 2.25, 0, 2 * Math.PI); g.fill(); }
    g.globalAlpha = 1;
  }
  g.setLineDash([]);
  g.globalAlpha = 1;
}

/* ---------- regional pressure during the breath out ---------- */

/** rows: [seconds from the start of the breath out, airway pressure, then one pressure for each region]. faint marks regions with almost no open lung. */
export function drawRegions(canvas, { rows = [], names = [], faint = [] } = {}) {
  const c = setup(canvas);
  if (!c || rows.length < 2) return;
  const { g, w, h, th } = c;
  text(g, fit(g, 'Pressure in each region (cmH2O)', w - 4), 2, 8, th.axis);
  const series = [{ name: 'Airway', color: th.axis, dash: [4, 3] }, ...names.map((name, r) => ({ name: faint[r] ? `${name} (almost no open lung)` : name, color: th.regions[r], faint: faint[r] }))];
  let kx = 2, key = 1;
  for (const s of series) {
    const need = width(g, s.name) + 24; if (kx > 2 && kx + need > w) { kx = 2; key++; }
    const y = HEAD + key * 15 - 6; g.globalAlpha = s.faint ? 0.45 : 1; g.setLineDash(s.dash ?? []); line(g, kx, y, kx + 18, y, s.color, 2); g.setLineDash([]); g.globalAlpha = 1; text(g, s.name, kx + 23, y, th.text); kx += need + 12;
  }
  const top = HEAD + key * 15 + 10, bottom = h - 30, right = w - 8, lo = rows[0][0], hi = rows.at(-1)[0];
  const yMax = Math.max(20, Math.ceil(Math.max(...rows.flatMap(r => r.slice(1))) / 5) * 5);
  const left = yAxis(g, th, { lo: 0, hi: yMax, top, bottom, right });
  const X = t => left + (t - lo) / (hi - lo) * (right - left), Y = p => bottom - Math.max(0, p) / yMax * (bottom - top);
  const step = stepFor(hi - lo, right - left, 48);
  for (const t of ticks(lo, hi, step)) { line(g, X(t), bottom, X(t), bottom + 3, th.axis); text(g, String(t), X(t), bottom + 10, th.axis, 'center'); }
  text(g, 'Seconds from the start of the breath out', right, h - 7, th.axis, 'right');
  series.forEach((s, k) => {
    g.globalAlpha = s.faint ? 0.45 : 1; g.setLineDash(s.dash ?? []); g.strokeStyle = s.color; g.lineWidth = 2; g.beginPath();
    rows.forEach((r, j) => (j ? g.lineTo(X(r[0]), Y(r[k + 1])) : g.moveTo(X(r[0]), Y(r[k + 1])))); g.stroke();
  });
  g.setLineDash([]); g.globalAlpha = 1;
}
