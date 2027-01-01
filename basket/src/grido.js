// Grafiche delle azioni: TRIPLAAA, SCHIACCIATA, STOPPATA, TIME OUT. Ogni squadra ha il suo disegno (assets/gridi) e il suo effetto.
// La targa sbatte sullo schermo, la creatura le esplode alle spalle, poi passa un riflesso e tutto sfuma.
import { GRIDI } from './gridi.js';
import { teamById } from './teams.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a, b) => a + Math.random() * (b - a), pick = (L) => L[Math.random() * L.length | 0];
const W = 780, H = 640, CX = 390, CY = 335, TILT = -.166;
/** Effetto di ogni squadra: fx genere, c colori delle particelle, r raggi alle spalle. */
const STYLE = {
  vipers: { fx: ['bolt'], c: ['#b6ff7a', '#5fe03a', '#eaffd0'], r: '#3fae35' }, dragons: { fx: ['ember'], c: ['#ffb14a', '#ff7a2a', '#ffe08a', '#a45cff'], r: '#e8702a' }, foxes: { fx: ['streak', 'ember'], c: ['#ff8a3a', '#ffffff', '#ffc08a'], r: '#ec6a1c' },
  eagles: { fx: ['feather'], c: ['#a51c2c', '#e2c27f', '#7c0f1d'], r: '#c8982f' }, lions: { fx: ['slash', 'spark'], c: ['#ffdf8a', '#cfa75a', '#ffffff'], r: '#8a4fd0' }, panthers: { fx: ['slash', 'bolt'], c: ['#62f3ff', '#37a9d6', '#dffcff'], r: '#1f9fd0' },
  rhinos: { fx: ['spark', 'chip'], c: ['#ffd9a0', '#ffffff', '#e0384a'], k: ['#9aa0a8', '#5d6066', '#33363b'], r: '#b3202e' }, sharks: { fx: ['drop'], c: ['#dffcff', '#7fe0ea', '#39b3c4'], r: '#1f9aa0' }, gorillas: { fx: ['chip', 'bolt'], c: ['#9fd2ff', '#4a9cff', '#eaf5ff'], k: ['#3c5878', '#223754', '#5f7ea3'], r: '#1f7fe0' },
  falcons: { fx: ['feather'], c: ['#1d6b47', '#dcbb78', '#0f4a30'], r: '#c39c56' } };
/** Durata e istante del colpo di ogni scritta. */
const KIND = { tripla: { d: 2.05, hit: .17 }, due: { d: 1.8, hit: .17 }, dunk: { d: 2.0, hit: .20 }, block: { d: 1.45, hit: .15, k: .84 }, time: { d: 2.3, hit: .16 } };
const IMG = {};
const sheet = (id) => IMG[id] ||= new Promise((ok) => { const i = new Image(); i.onload = () => { i.ok = true; (i.decode?.() || Promise.resolve()).catch(() => { }).then(() => ok(i)); }; i.onerror = () => ok(null); i.src = new URL(`../assets/gridi/${id}.webp`, import.meta.url).href; }).then(i => { IMG[id].i = i; if (!i) delete IMG[id]; return i; });

export class Grido {
  constructor(el) { this.el = el; this.x = el.getContext('2d'); this.on = false; this.P = []; this.sheen = document.createElement('canvas'); }
  load(ids) { return Promise.all(ids.map(sheet)); }
  /** Un disegno gia' passato dalla scheda grafica non fa scatti quando compare. */
  warm(ids) { const e = this.el; if (this.on) return; e.width = e.height = 8; for (const id of ids) { const i = IMG[id]?.i; if (i) this.x.drawImage(i, 0, 0, 8, 8); } }
  /** kind: tripla, dunk, block, time, due. side: -1 o 1, da che parte arriva la stoppata. Torna false se il disegno non c'e'. */
  play(kind, id, sub = '', o = {}) {
    const I = IMG[id]?.i, G = GRIDI[id]; if (!I || !G) return false; this.I = I; this.G = G; this.k = kind; this.K = KIND[kind]; this.S = STYLE[id]; this.T = teamById(id); this.sub = sub; this.t = 0; this.P.length = 0; this.hit = this.out = false; this.side = o.side || 1; this.lo = !!o.low; this.on = true;
    const b = G.tripla; this.ox = b[4] + b[2] / 2; this.oy = b[5] + b[3] / 2; this.size(o); this.el.hidden = false; this.sh = null; this.draw(); return true;
  }
  size(o) { const q = Math.min(o.low ? 1 : 2, devicePixelRatio || 1), k = this.K.k || 1, wd = o.w * k, c = this.el; c.style.width = wd + 'px'; c.style.height = wd * H / W + 'px'; c.style.top = o.top + 'px'; c.style.marginLeft = (o.x || 0) - wd / 2 + 'px'; c.width = Math.round(wd * q); c.height = Math.round(wd * q * H / W); this.s = c.width / W; }
  stop() { this.on = false; this.el.hidden = true; this.P.length = 0; }
  update(dt) { if (!this.on) return; this.t += dt; if (this.t >= this.K.d) return this.stop(); if (!this.hit && this.t >= this.K.hit) { this.hit = true; this.burst(); } const g = { ember: -160, feather: 90, spark: 700, drop: 820, chip: 900, streak: 0 }; for (const p of this.P) { p.a += dt; if (g[p.n] === undefined) continue; p.vy += g[p.n] * dt; const f = Math.exp(-dt * (p.n === 'feather' ? 3.2 : p.n === 'ember' ? 2 : .9)); p.vx *= f; p.vy *= f; if (p.n === 'feather') p.vx += Math.cos(p.a * 5 + p.r0) * 130 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.w * dt; } this.P = this.P.filter(p => p.a < p.m); this.flow(dt); this.draw(); }
  add(n, x, y, vx, vy, m, s, c, o = {}) { this.P.push({ n, x, y, vx, vy, m: m * rnd(.75, 1.2), s, c, a: 0, r: rnd(0, TAU), r0: rnd(0, TAU), w: rnd(-5, 5), ...o }); }
  /** Punto sul bordo della targa, inclinata come nel disegno. */
  edge() { const u = rnd(-1, 1), top = Math.random() < .5 ? -1 : 1, x = u * 290, y = top * 78; return [CX + x * Math.cos(TILT) - y * Math.sin(TILT), CY + x * Math.sin(TILT) + y * Math.cos(TILT), u, top]; }
  burst() {
    const S = this.S, n = this.lo ? .5 : 1, N = (v) => Math.round(v * n); for (const f of S.fx) {
      if (f === 'bolt') for (let i = 0; i < N(9); i++) { const [x, y, u, v] = this.edge(); this.bolt(x, y, Math.atan2(v * .9, u) + rnd(-.3, .3), rnd(70, 190), rnd(0, .35)); }
      else if (f === 'slash') for (let i = 0; i < 3; i++) this.add('slash', CX - 60 + i * 74, CY - 10, 0, 0, .62, 1, S.c[0], { a: -i * .055, w: 0, l: rnd(470, 560), m: .62 });
      else for (let i = 0; i < N({ ember: 34, feather: 20, spark: 40, drop: 40, chip: 15, streak: 16 }[f]); i++) { const [x, y, u, v] = this.edge(), k = rnd(.5, 1.25); if (f === 'ember') this.add(f, x, y, u * 260 * k, v * 130 * k - 60, .95, rnd(2, 5.5), pick(S.c)); else if (f === 'feather') this.add(f, x, y - 30, u * 560 * k, v * 260 * k - 190, 1.5, rnd(15, 29), pick(S.c)); else if (f === 'spark') this.add(f, x, y, u * 620 * k + rnd(-90, 90), v * 220 * k - 160, .6, rnd(1.4, 3), pick(S.c)); else if (f === 'drop') this.add(f, x, y, u * 420 * k, -rnd(120, 470), .85, rnd(2.5, 7.5), pick(S.c)); else if (f === 'chip') this.add(f, x, y, u * 480 * k, v * 120 * k - 250, .8, rnd(6, 15), pick(S.k)); else this.add(f, x - 60, CY + rnd(-190, 170), rnd(900, 1700), 0, .34, rnd(1.5, 5), pick(S.c)); }
    }
  }
  /** Quello che continua dopo il colpo: braci, fulmini, piume. */
  flow(dt) { if (!this.hit || this.t > this.K.d - .45) return; this.fl = (this.fl || 0) + dt; const q = this.lo ? .12 : .055; while (this.fl > q) { this.fl -= q; const f = this.S.fx[0], [x, y, u, v] = this.edge(); if (f === 'ember' || f === 'streak') this.add('ember', x, y, rnd(-30, 30), rnd(-90, -20), .9, rnd(1.5, 4), pick(this.S.c)); else if (this.S.fx.includes('bolt') && Math.random() < .32) this.bolt(x, y, Math.atan2(v * .9, u) + rnd(-.4, .4), rnd(50, 130), 0); else if (f === 'spark' && Math.random() < .3) this.add('spark', x, y, rnd(-160, 160), rnd(-200, -40), .4, 1.6, pick(this.S.c)); } }
  bolt(x, y, a, len, wait) { const L = [[x, y]], n = 5 + (Math.random() * 4 | 0); for (let i = 1; i <= n; i++) { a += rnd(-.55, .55); x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; L.push([x, y]); } this.add('bolt', 0, 0, 0, 0, .22, 1, pick(this.S.c), { L, a: -wait }); }

  // ---------------------------------------------------------------- disegno
  piece(n, al = 1, k = 1) { const q = this.G[n]; if (!q) return; const x = this.x; x.globalAlpha = al; x.drawImage(this.I, q[0], q[1], q[2], q[3] * k, q[4] - this.ox, q[5] - this.oy, q[2], q[3] * k); x.globalAlpha = 1; }
  /** Posizione della targa: ogni scritta entra a modo suo. */
  plate(t) {
    const h = this.K.hit, u = t - h, e = clamp(t / h, 0, 1), o = { x: 0, y: 0, sx: 1, sy: 1, r: 0, a: clamp(t / .07, 0, 1) }; if (u < 0) { const k = e * e; if (this.k === 'dunk') { o.y = -340 * (1 - k); o.sy = 1.12; } else if (this.k === 'block') { o.x = -this.side * 640 * (1 - k); o.sx = 1.12; o.r = this.side * .05 * (1 - k); } else if (this.k === 'time') { const s = 1.35 - .35 * k; o.sx = o.sy = s; } else { const s = 2.7 - 1.74 * k; o.sx = o.sy = s; o.r = -.16 * (1 - k); } return o; }
    const w = Math.exp(-9 * u), c = Math.cos(u * 26); if (this.k === 'dunk') { o.sx = 1 + .13 * w * c; o.sy = 1 - .17 * w * c; o.y = 16 * w * c; } else if (this.k === 'block') { o.x = this.side * 26 * w * Math.sin(u * 26); o.sx = 1 - .10 * w * c; } else if (this.k !== 'time') o.sx = o.sy = 1 - .07 * w * c; const z = 1 + u * .014; o.sx *= z; o.sy *= z; return o;
  }
  rays(t, a) { const x = this.x, c = this.S.r, g = x.createRadialGradient(0, 0, 40, 0, 0, 350); g.addColorStop(0, c + 'cc'); g.addColorStop(.45, c + '55'); g.addColorStop(1, c + '00'); x.save(); x.translate(CX, CY - 20); x.scale(1.06, .84); x.rotate(t * .22); x.globalAlpha = a; x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.beginPath(); for (let i = 0; i < 14; i++) { const b = i / 14 * TAU, w = .085 + .05 * ((i * 7) % 3); x.moveTo(0, 0); x.lineTo(Math.cos(b - w) * 350, Math.sin(b - w) * 350); x.lineTo(Math.cos(b + w) * 350, Math.sin(b + w) * 350); } x.fill(); x.restore(); }
  part(p) {
    if (p.a < 0) return; const x = this.x, k = p.a / p.m, f = 1 - k; x.save(); x.fillStyle = x.strokeStyle = p.c; if (p.n === 'bolt') { x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round'; x.beginPath(); p.L.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.globalAlpha = f * .45; x.lineWidth = 9; x.stroke(); x.globalAlpha = f; x.lineWidth = 2.6; x.strokeStyle = '#ffffff'; x.stroke(); x.restore(); return; }
    if (p.n === 'slash') { const g = clamp(k / .28, 0, 1), L = p.l, a = clamp((1 - k) / .55, 0, 1); x.translate(p.x, p.y); x.rotate(-1.02); x.globalCompositeOperation = 'lighter'; const d = -L / 2 + L * g, s0 = -L / 2 + L * clamp((k - .3) / .7, 0, 1) * .55; for (const [w, al, c] of [[21, .35, p.c], [9, 1, '#ffffff']]) { x.globalAlpha = a * al; x.fillStyle = c; x.beginPath(); x.moveTo(s0, 0); x.quadraticCurveTo((s0 + d) / 2, -w, d, 0); x.quadraticCurveTo((s0 + d) / 2, w * .5, s0, 0); x.fill(); } x.restore(); return; }
    x.translate(p.x, p.y); if (p.n === 'ember') { x.globalCompositeOperation = 'lighter'; x.globalAlpha = f * .35; x.beginPath(); x.arc(0, 0, p.s * 2.6, 0, TAU); x.fill(); x.globalAlpha = f; x.beginPath(); x.arc(0, 0, p.s * (.5 + f * .5), 0, TAU); x.fill(); }
    else if (p.n === 'spark' || p.n === 'streak' || p.n === 'drop') { const v = Math.hypot(p.vx, p.vy); x.rotate(Math.atan2(p.vy, p.vx)); x.globalAlpha = Math.min(1, f * 1.6); if (p.n === 'drop') { x.beginPath(); x.ellipse(0, 0, p.s * (1 + v / 900), p.s, 0, 0, TAU); x.fill(); } else { if (p.n === 'spark') x.globalCompositeOperation = 'lighter'; const l = p.n === 'spark' ? 5 + v * .035 : 190; x.beginPath(); x.moveTo(-l, 0); x.lineTo(0, -p.s); x.lineTo(p.s, 0); x.lineTo(0, p.s); x.fill(); } }
    else if (p.n === 'feather') { x.rotate(p.r * .5); x.globalAlpha = Math.min(1, f * 2.2); const s = p.s; x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(-s * .2, -s * .44, s, 0); x.quadraticCurveTo(-s * .2, s * .40, -s, 0); x.fill(); x.strokeStyle = 'rgba(255,240,205,.75)'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(-s * 1.25, 0); x.lineTo(s * .8, 0); x.stroke(); }
    else { x.rotate(p.r); x.globalAlpha = Math.min(1, f * 2.5); const s = p.s; x.beginPath(); x.moveTo(-s, -s * .4); x.lineTo(s * .2, -s * .8); x.lineTo(s, s * .1); x.lineTo(s * .1, s * .8); x.closePath(); x.fill(); } x.restore();
  }
  draw() {
    const x = this.x, s = this.s, t = this.t, K = this.K, u = t - K.hit, out = clamp((t - (K.d - .24)) / .24, 0, 1), vis = 1 - out * out, sk = u >= 0 ? Math.exp(-u * 10) * (this.k === 'time' ? 3 : 11) : 0; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, this.el.width, this.el.height); x.setTransform(s, 0, 0, s, Math.sin(t * 91) * sk * s, Math.cos(t * 77) * sk * s - out * 26 * s);
    const ap = clamp(u / .12, 0, 1) * vis; if (ap > 0) { const g = x.createRadialGradient(CX, CY, 60, CX, CY, 340); g.addColorStop(0, 'rgba(6,5,8,.62)'); g.addColorStop(.6, 'rgba(6,5,8,.30)'); g.addColorStop(1, 'rgba(6,5,8,0)'); x.globalAlpha = ap; x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalAlpha = 1; this.rays(t, ap * (.55 + .45 * Math.exp(-u * 3))); }
    if (u >= 0 && u < .42) { const k = u / .42; x.save(); x.translate(CX, CY); x.scale(1, .7); x.globalCompositeOperation = 'lighter'; x.globalAlpha = (1 - k) ** 2 * .7; x.strokeStyle = this.S.c[0]; x.lineWidth = 34 * (1 - k) + 2; x.beginPath(); x.arc(0, 0, 90 + 280 * (1 - (1 - k) ** 3), 0, TAU); x.stroke(); x.restore(); }
    for (const p of this.P) if (p.n === 'bolt' || p.n === 'streak' || p.n === 'drop') this.part(p);
    const cr = clamp(u / .30, 0, 1), back = cr <= 0 ? 0 : 1 + 2.5 * (cr - 1) ** 3 + 1.5 * (cr - 1) ** 2, br = 1 + .010 * Math.sin(t * 5), cs = (.5 + .5 * back) * br, M = () => { x.translate(CX, CY + (1 - back) * 60); x.rotate((1 - back) * -.05 + .006 * Math.sin(t * 3.1)); x.scale(cs, cs); }; if (u > 0) { x.save(); M(); this.piece('dietro', clamp(u / .07, 0, 1) * vis); x.restore(); }
    const q = this.plate(t), pa = q.a * vis, P = () => { x.translate(CX + q.x, CY + q.y); x.rotate(q.r); x.scale(q.sx, q.sy); }; x.save(); P(); this.piece(this.k, pa); const fl = u >= 0 ? Math.exp(-u * 13) : 0; if (fl > .03) { x.globalCompositeOperation = 'lighter'; this.piece(this.k, fl * vis); } this.shine(u - .34, vis); x.restore();
    if (u > 0 && this.G.davanti) { x.save(); M(); this.piece('davanti', clamp(u / .07, 0, 1) * vis, this.k === 'time' && this.T.id === 'vipers' ? .54 : 1); /* tra TIME e OUT la zanna sembrerebbe un apostrofo */ x.restore(); }
    for (const p of this.P) if (p.n !== 'bolt' && p.n !== 'streak' && p.n !== 'drop') this.part(p); if (this.sub) this.name(clamp((u - .16) / .2, 0, 1), vis);
  }
  /** Riflesso di luce che attraversa la scritta. */
  shine(t, vis) {
    const d = .5, k = t / d; if (k < 0 || k > 1 || this.lo) return; const q = this.G[this.k], c = this.sheen, x = c.getContext('2d'), m = .5; if (this.sh !== this.k) { c.width = q[2] * m | 0; c.height = q[3] * m | 0; this.sh = this.k; } const w = c.width, h = c.height, X = -w * .2 + w * 1.4 * k; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h); x.drawImage(this.I, q[0], q[1], q[2], q[3], 0, 0, w, h); x.globalCompositeOperation = 'source-in'; const g = x.createLinearGradient(X - 46, 0, X + 46, 26); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); this.x.globalCompositeOperation = 'lighter'; this.x.globalAlpha = vis; this.x.drawImage(c, q[4] - this.ox, q[5] - this.oy, q[2], q[3]); this.x.globalAlpha = 1; }
  /** Nome di chi ha fatto l'azione, su una striscia inclinata come la targa. */
  name(k, vis) { if (!k) return; const x = this.x, e = 1 - (1 - k) ** 3; x.save(); x.translate(CX + 58, CY + 128); x.rotate(TILT); x.font = '800 33px "Saira Condensed",sans-serif'; const w = Math.min(470, x.measureText(this.sub).width + 52); x.globalAlpha = vis * e; x.translate((1 - e) * -60, 0); x.fillStyle = 'rgba(9,8,11,.9)'; x.beginPath(); x.moveTo(-w / 2 + 9, -23); x.lineTo(w / 2 + 9, -23); x.lineTo(w / 2 - 9, 23); x.lineTo(-w / 2 - 9, 23); x.fill(); x.fillStyle = this.S.c[0]; x.fillRect(-w / 2 - 7, 19, w, 4.5); x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(this.sub, 0, 0, w - 34); x.restore(); }
}
