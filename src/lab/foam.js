/*
 * Lung picture. Each unit is a cell of a power diagram (a Voronoi diagram whose cells grow with their volume), so open
 * units push their neighbours apart, airless units pack into solid tissue, and the slice swells with lung volume.
 * Pass 1 finds the cell that owns each pixel with the depth buffer; pass 2 draws septa, shading and the chest wall.
 */
import { place, area, inner, outer } from './shape.js';

const VS_CELL = `#version 300 es
in vec2 corner; in vec4 cell; in vec4 tint; in float id;
uniform vec4 view; out vec2 q; flat out float r; flat out vec4 c; flat out float n;
void main(){ r=cell.z; q=corner*r*2.4; c=tint; n=id; gl_Position=vec4((cell.xy+q-view.xy)*view.zw*vec2(1,-1),0,1); }`;
const FS_CELL = `#version 300 es
precision highp float; in vec2 q; flat in float r; flat in vec4 c; flat in float n;
layout(location=0) out vec4 a; layout(location=1) out vec4 b;
void main(){ float d2=dot(q,q); if(d2>5.76*r*r) discard; gl_FragDepth=clamp(.5+(d2-r*r)*90.,0.,1.); a=c; b=vec4(mod(n,256.)/255.,floor(n/256.)/255.,clamp(sqrt(d2)/r/2.,0.,1.),1); }`;
const VS_FULL = `#version 300 es
in vec2 corner; out vec2 p; void main(){ p=corner; gl_Position=vec4(corner,0,1); }`;
const FS_FULL = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform sampler2D A,B; uniform vec4 view,rect; uniform float scale,wall,ct,round,walls,light; uniform vec2 px;
float hash(vec2 v){ return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 v){ vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
float outer(float y){ return .3+.92*sqrt(max(0.,1.-y*y)); }
float inner(float y,float s){ float k=(y+.28)/.4; return .2+(s>0.?.3:.1)*exp(-k*k)+.1*exp((-1.-y)/.12)+.1*exp((y-1.)/.12); }
float lungEdge(vec2 w){ float s=sign(w.x),x=abs(w.x); if(abs(w.y)>1.) return -(abs(w.y)-1.)-.02; return min(min(outer(w.y)-x,x-inner(w.y,s)),(1.-abs(w.y))*.8); }
vec3 air(float s){ // strain 0..2 -> cool, amber, red
  vec3 c0=vec3(.29,.52,.62),c1=vec3(.58,.79,.85),c2=vec3(.95,.76,.33),c3=vec3(.90,.30,.17);
  return s<.8?mix(c0,c1,s/.8):s<1.2?mix(c1,c2,(s-.8)/.4):mix(c2,c3,clamp((s-1.2)/.35,0.,1.)); }
void main(){
  vec2 w=p*vec2(1,-1)/view.zw+view.xy; float e=lungEdge(w/scale)*scale; vec2 uv=rect.xy+(p*.5+.5)*rect.zw;
  float soft=2.*px.y/view.w/rect.w;
  // The tissue drawing follows the page theme. The CT density picture keeps its dark field.
  float day=light*(1.-ct); vec3 bg=mix(vec3(.055,.066,.062),vec3(.988,.984,.969),day);
  // chest wall with ribs, heart and vertebra
  vec2 t=w/scale; float ch=length(t/vec2(1.42,1.2))-1.; vec3 body=mix(mix(vec3(.24,.20,.19),vec3(.76,.64,.59),day),mix(vec3(.17,.155,.15),vec3(.85,.76,.71),day),smoothstep(-.03,.03,ch))+(.03*noise(t*14.)-.015)*(1.-ct);
  float rib=smoothstep(.030,.018,abs(ch+.055))*smoothstep(.42,.62,abs(sin(atan(t.y,t.x)*7.+.4))); body=mix(body,mix(vec3(.58,.55,.49),vec3(.97,.95,.87),day),rib*mix(.75,1.,day));
  float heart=length((t-vec2(.07,-.27))/vec2(.40,.44)); body=mix(body,mix(mix(vec3(.42,.20,.19),vec3(.70,.37,.35),day),mix(vec3(.27,.13,.13),vec3(.58,.28,.27),day),heart)+.03*noise(t*20.),smoothstep(1.03,.97,heart));
  float sp=min(length((t-vec2(0.,.80))/vec2(.17,.15)),length((t-vec2(0.,1.03))/vec2(.05,.12))); body=mix(body,mix(vec3(.62,.59,.53),vec3(.96,.93,.85),day)-.10*noise(t*40.),smoothstep(1.05,.96,sp));
  body=mix(body,mix(vec3(.13,.11,.105),vec3(.52,.40,.37),day),smoothstep(1.1,.9,length((t-vec2(0.,.955))/vec2(.06,.045))));
  if(ct>.5) body=vec3(dot(body,vec3(.33)))*1.9+.03;
  vec3 col=mix(body,bg,smoothstep(-.005,.005,ch));
  if(e>-soft){
    vec4 a=texture(A,uv),b=texture(B,uv); vec3 lung;
    if(ct>.5){ float g=0.; for(int i=0;i<13;i++){ float t=float(i)*2.4; vec2 k=clamp(uv+wall*1.7*sqrt(float(i)/13.)*vec2(cos(t),sin(t))*px,rect.xy,rect.xy+rect.zw); g+=texture(A,k).a; } g/=13.; lung=vec3(.80-.86*g)+.03*(hash(floor(uv/px/2.))-.5); }
    else {
      float same=0.; for(int i=0;i<16;i++){ float t=float(i)*.3927; float rr=(i%2==0?1.:.55)*wall*(1.-.45*a.r); vec2 k=uv+rr*vec2(cos(t),sin(t))*px; vec4 q=texture(B,clamp(k,rect.xy,rect.xy+rect.zw)); same+=abs(q.r-b.r)+abs(q.g-b.g)<.001?1.:0.; } same/=16.;
      float n1=noise(w*70.),n2=noise(w*23.+7.);
      vec3 tissue=mix(vec3(.54,.18,.18),vec3(.42,.14,.16),n2)*(.82+.36*n1); vec3 dead=mix(vec3(.27,.17,.20),vec3(.21,.14,.175),n2)*(.85+.3*n1);
      vec3 septum=mix(vec3(.45,.20,.19),vec3(.62,.30,.24),n1); float open=step(.5,a.a);
      vec3 f=air(a.r*2.); f=mix(f,vec3(.70,.55,.98),a.b*open*.9); f*=1.10-.42*b.b*b.b; f+=.10*smoothstep(.55,.0,b.b);
      float edge=smoothstep(.45,.95,same); vec3 openc=mix(septum*.75,f,mix(1.,edge,walls));
      vec3 shut=mix(tissue,dead,step(.5,a.g))*(.86+.14*same);
      lung=mix(shut,openc,open);
    }
    lung=mix(lung*.55,lung,smoothstep(0.,.035,e)); col=mix(col,lung,smoothstep(-soft,soft,e));
  }
  if(round>0.){ float d=length(p); col=mix(col,mix(vec3(.72,.70,.66),vec3(.40,.41,.38),day),smoothstep(.965,.975,d)); col=mix(col,bg,smoothstep(.99,1.,d)); }
  o=vec4(col,1);
}`;

function program(gl, vs, fs, attribs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return { p, u: name => gl.getUniformLocation(p, name) };
}

/** Inner and outer edge of each lung at 513 heights, because working them out for every unit in every frame is slow. */
const EDGES = [0, 1].map(side => Float32Array.from({ length: 1028 }, (_, k) => { const y = Math.min(1, (k >> 1) / 256 - 1); return k & 1 ? outer(y) : inner(y, side); }));
const AREAS = [area(0), area(1)], VIEW = 1.3, ASPECT = 1.19;
/** Packs unit discs inside the two lungs. Positions persist, so the picture moves continuously with the breath. */
class Packing {
  constructor(lung) {
    const n = this.n = lung.n; this.x = new Float32Array(n); this.y = new Float32Array(n); this.r = new Float32Array(n); this.next = new Int32Array(n);
    // Units are kept in slots ordered by position, so that neighbours in the picture are neighbours in memory.
    const key = i => lung.side[i] * 1e6 + Math.floor(lung.h[i] * Math.sqrt(n / 2)) * 1e3 + lung.u[i] * 999, keys = Float64Array.from({ length: n }, (_, i) => key(i));
    this.unit = Uint16Array.from({ length: n }, (_, i) => i).sort((a, b) => keys[a] - keys[b]); this.side = Uint8Array.from(this.unit, i => lung.side[i]);
    this.unit.forEach((i, k) => { [this.x[k], this.y[k]] = place(lung.side[i], lung.h[i], lung.u[i]); });
    this.scale = 1; this.pairs = new Uint16Array(n * 16); this.count = this.moved = 0;
  }
  /** vol: tissue plus gas (mL) in each slot. */
  update(vol, iterations) {
    const { n, side, x, y, r, next } = this, sum = [0, 0]; for (let i = 0; i < n; i++) sum[side[i]] += vol[i];
    const scale = Math.min(1.16, Math.max(.9, Math.cbrt((sum[0] + sum[1]) / 3300))), f = scale / this.scale; this.scale = scale;
    const k = [0, 1].map(s => Math.sqrt(AREAS[s] * scale * scale * .94 / Math.PI / sum[s])); let big = 0;
    for (let i = 0; i < n; i++) { r[i] = k[side[i]] * Math.sqrt(vol[i]); if (r[i] > big) big = r[i]; x[i] *= f; y[i] *= f; }
    this.moved += Math.abs(f - 1) + .1; if (iterations > 9 || !this.count || this.moved > 1) this.pair(big);
    const { pairs } = this;
    for (let it = 0; it < iterations; it++) {
      if (iterations > 9 && it % 8 === 7) this.pair(big);
      for (let k = 0, end = this.count; k < end; k += 2) {
        const i = pairs[k], j = pairs[k + 1], dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy, m = r[i] + r[j]; if (d2 >= m * m || d2 === 0) continue;
        const d = Math.sqrt(d2), push = .25 * (m - d) / d; x[i] -= dx * push; y[i] -= dy * push; x[j] += dx * push; y[j] += dy * push;
      }
      for (let i = 0; i < n; i++) this.confine(i, scale);
    }
  }
  /** Lists the pairs close enough to touch within the next few frames, so that each frame visits only those. */
  pair(big) {
    const { n, side, x, y, r, next } = this, reach = 1.25, size = 2 * big * reach, G = Math.ceil(3.2 / size), at = v => Math.min(G - 1, Math.max(0, (v + 1.6) / size | 0));
    const heads = this.heads?.length === G * G ? this.heads : (this.heads = new Int32Array(G * G)); heads.fill(-1); let c = 0;
    for (let i = 0; i < n; i++) { const q = at(y[i]) * G + at(x[i]); next[i] = heads[q]; heads[q] = i; }
    for (let b = 0; b < G; b++) for (let a = 0; a < G; a++) for (let i = heads[b * G + a]; i >= 0; i = next[i]) {
      for (let q = Math.max(0, b - 1); q <= Math.min(G - 1, b + 1); q++) for (let p = Math.max(0, a - 1); p <= Math.min(G - 1, a + 1); p++) for (let j = heads[q * G + p]; j >= 0; j = next[j]) {
        if (j <= i || side[j] !== side[i]) continue;
        const dx = x[j] - x[i], dy = y[j] - y[i], m = (r[i] + r[j]) * reach; if (dx * dx + dy * dy >= m * m) continue;
        if (c + 2 > this.pairs.length) { const more = new Uint16Array(this.pairs.length * 2); more.set(this.pairs); this.pairs = more; }
        this.pairs[c++] = i; this.pairs[c++] = j;
      }
    }
    this.count = c; this.moved = 0;
  }
  /** Keeps a disc inside its lung. */
  confine(i, scale) {
    const s = this.side[i] ? 1 : -1, pad = this.r[i] / scale * .8; let y = this.y[i] / scale, x = this.x[i] / scale * s; const t = .985 - pad * .5;
    y = Math.max(-t, Math.min(t, y)); const e = EDGES[this.side[i]], q = (y + 1) * 256, c = q | 0, f = q - c, lo = e[2 * c] + (e[2 * c + 2] - e[2 * c]) * f + pad, hi = e[2 * c + 1] + (e[2 * c + 3] - e[2 * c + 1]) * f - pad;
    x = lo < hi ? Math.max(lo, Math.min(hi, x)) : (lo + hi) / 2; this.x[i] = x * s * scale; this.y[i] = y * scale;
  }
}

export class Foam {
  static limit = 2; // most device pixels drawn for each CSS pixel
  constructor(canvas) {
    this.canvas = canvas; const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false }); if (!gl) throw new Error('WebGL 2 is not available');
    this.cell = program(gl, VS_CELL, FS_CELL, ['corner', 'cell', 'tint', 'id']); this.full = program(gl, VS_FULL, FS_FULL, ['corner']);
    this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.data = gl.createBuffer(); this.fbo = gl.createFramebuffer(); this.ct = this.light = false;
    // Inset lenses: centre in lung coordinates, magnification, and place on the canvas as fractions (x, y from top, width).
    this.lenses = [{ at: [.72, -.5], zoom: 5.5 }, { at: [.62, .6], zoom: 5.5 }];
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  }
  /** keep: the same lung starting again, so the picture eases from where it is. */
  setLung(lung, keep = false) {
    if (keep && this.lung?.n === lung.n) { this.lung = lung; return; }
    this.lung = lung; this.gas = new Float32Array(lung.n); this.rest = null; this.back = 0; this.pack = new Packing(lung); this.vol = new Float32Array(lung.n); this.buf = new Float32Array(lung.n * 9); this.cyclic = new Float32Array(lung.n); this.fresh = true;
    this.jitter = Float32Array.from({ length: lung.n }, (_, i) => .15 * (((i * 7919) % 997) / 498.5 - 1));
  }
  /** While time runs fast, the picture eases toward the lung at the end of a breath out (gas in each unit, mL). Null returns it to the live breath. */
  settle(gas) { if (this.rest && !gas) this.back = .6; this.rest = gas; }
  setCyclic(ei, ee) { const c = this.cyclic; for (let i = 0; i < c.length; i++) c[i] = ei[i] && !ee[i] ? 1 : 0; }
  resize() {
    const { gl, canvas } = this, dpr = Math.min(Foam.limit, devicePixelRatio || 1), W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr); if (W === this.W && H === this.H) return;
    canvas.width = this.W = W; canvas.height = this.H = H; this.tex?.forEach(t => gl.deleteTexture(t)); if (this.depth) gl.deleteRenderbuffer(this.depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    this.tex = [0, 1].map(k => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, gl.TEXTURE_2D, t, 0); return t; });
    this.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  }
  /** Main slice on the left, two round lenses stacked on the right; on a tall canvas the lenses sit below. */
  views() {
    if (this.W < this.H * 1.3 && this.W > this.H * 1.1) return [{ x: 0, y: 0, w: this.W, h: this.H, view: [0, 0, 1 / VIEW * this.H / this.W, 1 / VIEW], round: 0 }]; // no room for lenses
    const { W, H } = this, wide = W > H * 1.3, h = wide ? Math.min(H, W * .74 / ASPECT) : Math.min(W / ASPECT, H * .72), w = h * ASPECT, d = (wide ? Math.min(H / 2, W - w) : Math.min(H - h, W / 2)) * .94, z = 1 / VIEW, k = this.pack.scale;
    const at = (x, y, w, h, view, round) => ({ x: Math.round(x), y: Math.round(H - y - h), w: Math.round(w), h: Math.round(h), view, round }), cx = w + (W - w) / 2;
    const boxes = wide ? [[cx - d / 2, H / 4 - d / 2], [cx - d / 2, 3 * H / 4 - d / 2]] : [[W / 4 - d / 2, h], [3 * W / 4 - d / 2, h]];
    return [at(wide ? 0 : (W - w) / 2, wide ? (H - h) / 2 : 0, w, h, [0, 0, z / ASPECT, z], 0), ...this.lenses.map((l, i) => at(...boxes[i], d, d, [l.at[0] * k, l.at[1] * k, z * l.zoom, z * l.zoom], 1))];
  }
  draw(dt = 0) {
    const { gl, lung, pack, buf, vol, gas, rest } = this; if (!lung || !this.canvas.clientWidth) return; this.resize();
    const tissue = lung.p.tissue / lung.n, { open, bin, strain, v0, kindOf, n } = lung, { unit } = pack;
    const ease = this.fresh || !dt && !rest ? 1 : rest ? 1 - Math.exp(-dt / .45) : this.back > dt ? dt / this.back : 1; if (!rest) this.back = Math.max(0, this.back - dt);
    for (let q = 0; q < n; q++) { const i = unit[q], to = rest ? rest[i] : open[i] ? v0[i] * (1 + strain[bin[i]]) : 0; gas[i] = ease === 1 ? to : gas[i] + (to - gas[i]) * ease; vol[q] = tissue + gas[i]; }
    pack.update(vol, this.fresh ? 80 : 3); this.fresh = false;
    for (let q = 0, k = 0; q < n; q++, k += 9) {
      const i = unit[q]; buf[k] = pack.x[q]; buf[k + 1] = pack.y[q]; buf[k + 2] = pack.r[q] * 1.08; buf[k + 3] = 0;
      const shown = gas[i] > .5 * v0[i] ? 1 : 0, s = shown ? gas[i] / v0[i] - 1 : 0; buf[k + 4] = Math.max(0, Math.min(1, (s + (s > .9 ? this.jitter[i] : 0)) / 2)); buf[k + 5] = kindOf[i] === 2 ? 1 : 0; buf[k + 6] = this.cyclic[i];
      buf[k + 7] = this.ct ? (vol[q] - tissue) / vol[q] : shown; buf[k + 8] = i;
    }
    const views = this.views();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.W, this.H); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.cell.p); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.data); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.DYNAMIC_DRAW);
    for (const [loc, size, off] of [[1, 4, 0], [2, 4, 16], [3, 1, 32]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 36, off); gl.vertexAttribDivisor(loc, 1); }
    gl.enable(gl.SCISSOR_TEST);
    for (const v of views) { gl.viewport(v.x, v.y, v.w, v.h); gl.scissor(v.x, v.y, v.w, v.h); gl.uniform4fv(this.cell.u('view'), v.view); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.DEPTH_TEST); gl.scissor(0, 0, this.W, this.H); gl.clearColor(...this.light && !this.ct ? [.988, .984, .969] : [.055, .066, .062], 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.full.p); for (const loc of [1, 2, 3]) { gl.disableVertexAttribArray(loc); gl.vertexAttribDivisor(loc, 0); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); const u = this.full.u; gl.uniform1i(u('A'), 0); gl.uniform1i(u('B'), 1);
    gl.uniform2f(u('px'), 1 / this.W, 1 / this.H); gl.uniform1f(u('scale'), pack.scale); gl.uniform1f(u('ct'), this.ct ? 1 : 0); gl.uniform1f(u('light'), this.light ? 1 : 0);
    const mean = Math.sqrt((AREAS[0] + AREAS[1]) / n / Math.PI) * pack.scale;
    for (const v of views) {
      gl.viewport(v.x, v.y, v.w, v.h); gl.scissor(v.x, v.y, v.w, v.h); gl.uniform4fv(u('view'), v.view); gl.uniform4f(u('rect'), v.x / this.W, v.y / this.H, v.w / this.W, v.h / this.H);
      gl.uniform1f(u('wall'), Math.max(.9, mean * v.view[3] * v.h / 2 * (this.ct ? 1 : .2))); gl.uniform1f(u('round'), v.round);
      // Walls thinner than a pixel would only tint the lung, so they fade out in small pictures.
      const radius = mean * v.view[3] * v.h / 2; gl.uniform1f(u('walls'), Math.min(1, Math.max(.12, (radius - 2) / 5))); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.SCISSOR_TEST);
  }
}
