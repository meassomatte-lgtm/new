// Barra del tiro: capsula che si riempie dal rosso al verde, staffe sulla zona giusta, freccia sul livello.
// Al rilascio dice com'e' andata; se e' perfetto scintille, anello e scritta. I pezzi con il bagliore si disegnano una volta sola e poi si copiano.
import { clamp, lerp, ss } from './moves.js';

const W = 256, H = 236, X = 86, Y0 = 214, ALT = 176, TOP = 1.12, LARG = 20, TAU = Math.PI * 2; // misure in pixel dello schermo; X = centro della capsula
const F = (w, px) => `${w} ${px}px "Saira Condensed","Arial Narrow",sans-serif`;
const ESITI = { perfect: ['PERFETTO', '#8dffc4', '#2fe88f'], good: ['BUONO', '#d2ffdd', '#5fe08a'], early: ['PRESTO', '#ffe9a8', '#ffb92e'], late: ['TARDI', '#ffe9a8', '#ffb92e'], vearly: ['TROPPO PRESTO', '#ffd0c4', '#ff5a3c'], vlate: ['TROPPO TARDI', '#ffd0c4', '#ff5a3c'] };
const su = (v) => Y0 - clamp(v / TOP, 0, 1) * ALT;
const capsula = (x, cx, y0, y1, w) => { x.beginPath(); x.roundRect(cx - w / 2, y1, w, y0 - y1, w / 2); };

export class Barra {
  constructor(el) { this.el = el; this.x = el.getContext('2d'); this.a = 0; this.t = 0; this.fine = 0; this.e = null; this.sp = []; this.c = .773; this.w = .05; this.v = 0; this.k = 0; this.vis = false; }
  /** Ogni pezzo fisso finisce su un suo foglietto, alla risoluzione dello schermo. */
  pezzi() {
    const k = Math.min(2, Math.max(1, devicePixelRatio || 1)) * this.scala(); if (k === this.k) return; this.k = k; this.el.width = Math.round(W * k); this.el.height = Math.round(H * k); this.el.style.width = W * this.scala() + 'px'; this.el.style.height = H * this.scala() + 'px';
    const foglio = (w, h, f) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const x = c.getContext('2d'); x.scale(k, k); f(x); return c; };
    const sfuma = (x, a = 1) => { const g = x.createLinearGradient(0, Y0, 0, Y0 - ALT), z = this.c / TOP; for (const [p, c] of [[0, '150,18,42'], [z * .28, '214,58,44'], [z * .55, '240,138,40'], [z * .78, '236,206,64'], [z * .93, '96,226,86'], [z, '52,240,140'], [z * 1.09, '96,226,110'], [z * 1.17, '244,190,60'], [1, '240,84,52']]) g.addColorStop(Math.min(1, p), `rgba(${c},${a})`); return g; };
    this.fondo = foglio(W, H, (x) => {
      x.save(); x.translate(X + 8, Y0 - ALT * .52); x.scale(1, 1.9); const o = x.createRadialGradient(0, 0, 6, 0, 0, 62); o.addColorStop(0, 'rgba(8,11,16,.50)'); o.addColorStop(.55, 'rgba(8,11,16,.24)'); o.addColorStop(1, 'rgba(8,11,16,0)'); x.fillStyle = o; x.fillRect(-70, -70, 140, 140); x.restore(); // alone scuro: il neon si legge anche sul parquet chiaro
      capsula(x, X, Y0 + 6, Y0 - ALT - 6, LARG + 6); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 9 * k; x.fillStyle = 'rgba(17,21,28,.84)'; x.fill(); x.shadowBlur = 0; x.lineWidth = 1.2; x.strokeStyle = 'rgba(176,190,206,.55)'; x.stroke();
      capsula(x, X, Y0 + 3, Y0 - ALT - 3, LARG); x.lineWidth = 1.5; const g = x.createLinearGradient(0, Y0, 0, Y0 - ALT), z = this.c / TOP; for (const [p, c] of [[0, '#ff4a4a'], [z * .5, '#f29a3a'], [z * .85, '#8fe05a'], [z, '#4dffa0'], [Math.min(.97, z * 1.2), '#8ea0b2'], [1, '#8ea0b2']]) g.addColorStop(p, c); x.strokeStyle = g; x.stroke();
      capsula(x, X, Y0, Y0 - ALT, LARG - 7); x.fillStyle = 'rgba(54,62,74,.85)'; x.fill();
      x.strokeStyle = g; x.globalAlpha = .9; x.lineWidth = 1.6; const yb = Y0 - 4, yt = su(this.c * .62); x.beginPath(); x.moveTo(X - 19, yb); x.lineTo(X - 19, yt); x.moveTo(X - 22, yb); x.lineTo(X - 16, yb); x.moveTo(X - 22, yt); x.lineTo(X - 16, yt); x.stroke(); // metro di lato
      for (let i = 0; i < 9; i++) { x.globalAlpha = lerp(.75, .12, i / 8); x.fillStyle = '#e2502f'; x.fillRect(X + 17, Y0 - 9 - i * 7, 3.4, 5); } });
    this.pieno = foglio(W, H, (x) => { x.shadowColor = 'rgba(255,255,255,.35)'; x.shadowBlur = 5 * k; capsula(x, X, Y0, Y0 - ALT, LARG - 7); x.fillStyle = sfuma(x); x.fill(); x.shadowBlur = 0; const g = x.createLinearGradient(X - 7, 0, X + 7, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.38, 'rgba(255,255,255,.34)'); g.addColorStop(.7, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fill(); });
    this.tacche = foglio(W, H, (x) => { x.fillStyle = 'rgba(255,255,255,.62)'; for (let i = 1; i < 9; i++) { const l = i % 2 ? 6 : 9; x.fillRect(X - l / 2, Y0 - ALT * i / 9 - .7, l, 1.4); } });
    const staffa = (s) => foglio(56, 24, (x) => { x.lineJoin = 'round'; for (let i = 0; i < 3; i++) { x.strokeStyle = i ? '#7dffb4' : 'rgba(4,20,12,.75)'; x.shadowColor = '#1eff8e'; x.shadowBlur = i ? 7 * k : 0; x.lineWidth = i ? 2.6 : 5; x.beginPath(); x.moveTo(12, 12 + s * 5); x.lineTo(12, 12); x.lineTo(44, 12); x.lineTo(44, 12 + s * 5); x.stroke(); } });
    this.sopra = staffa(1); this.sotto = staffa(-1);
    this.freccia = foglio(44, 28, (x) => { x.shadowColor = '#7fe9ff'; x.shadowBlur = 6 * k; const g = x.createLinearGradient(8, 0, 36, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#9fe6f5'); x.fillStyle = g; x.beginPath(); x.moveTo(7, 14); x.lineTo(36, 5); x.lineTo(30, 14); x.lineTo(36, 23); x.closePath(); x.fill(); x.shadowBlur = 0; x.fillStyle = 'rgba(70,160,190,.5)'; x.beginPath(); x.moveTo(7, 14); x.lineTo(30, 14); x.lineTo(36, 23); x.closePath(); x.fill(); });
    this.lampo = foglio(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(240,255,220,1)'); g.addColorStop(.22, 'rgba(150,255,120,.75)'); g.addColorStop(1, 'rgba(40,255,130,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    this.scritte = {};
  }
  scala() { return innerHeight < 480 ? .80 : innerHeight > 1000 ? 1.15 : 1; }
  /** Scritta con il bagliore, inclinata come le altre grafiche. */
  scritta(t, c1, c2) {
    return this.scritte[t] ||= (() => { const k = this.k, c = document.createElement('canvas'); c.width = 170 * k; c.height = 44 * k; const x = c.getContext('2d'); x.scale(k, k); x.transform(1, 0, -.20, 1, 0, 0); let px = 27; x.font = F(800, px); while (x.measureText(t).width > 128) x.font = F(800, --px); const g = x.createLinearGradient(0, 8, 0, 34); g.addColorStop(0, '#ffffff'); g.addColorStop(.45, c1); g.addColorStop(1, c2); x.textBaseline = 'middle'; x.shadowColor = c2; x.shadowBlur = 9 * k; x.fillStyle = g; x.fillText(t, 18, 22); x.fillText(t, 18, 22); return c; })();
  }
  /** Tiro lasciato. e: esito dal motore; contro: 0..1 quanto era marcato; d: metri dal canestro. */
  esito(e, contro, libero, d = 0) {
    const E = ESITI[e] || ESITI.good; this.e = { id: e, testo: E[0], c1: E[1], c2: E[2], sotto: !libero && d > 11.8 ? 'DA METÀ CAMPO' : contro > .45 ? 'CONTRASTATO' : !libero && d > 8.7 ? 'DA LONTANO' : e === 'perfect' ? libero ? 'DALLA LUNETTA' : 'OTTIMALE' : '' }; this.fine = e === 'perfect' ? 1.05 : .85; this.t = 0; this.sp = [];
    if (e === 'perfect') for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + Math.random() * .3, v = 50 + Math.random() * 95; this.sp.push({ a, v, r: 9 + Math.random() * 6, l: 5 + Math.random() * 9, d: .35 + Math.random() * .4, c: i % 5 < 3 ? '#9dffa6' : '#ffa53d' }); }
  }
  via() { this.a = 0; this.fine = 0; this.e = null; this.vis = false; this.el.style.opacity = 0; }
  /** M: livello adesso (o null). Torna true se c'e' qualcosa da mostrare. */
  passo(dt, M) {
    if (M) { this.c = M.c; this.w = M.w; this.v = M.v; if (!M.done) { this.e = null; this.fine = 0; } } const on = !!M && !M.done || this.fine > 0; if (this.fine > 0) { this.fine -= dt; this.t += dt; }
    this.a = clamp(this.a + (on ? dt / .07 : -dt / .12), 0, 1); if (this.fine > 0 && this.fine < .2) this.a = Math.min(this.a, this.fine / .2); if (this.a <= 0) { if (this.vis) this.via(); return false; } this.vis = true; this.disegna(); return true;
  }
  disegna() {
    this.pezzi(); const x = this.x, k = this.k, P = (c, px, py, w, h) => x.drawImage(c, px, py, w, h), t = this.t, e = this.e, top = e && e.id === 'perfect', yc = su(this.c), y1 = su(this.c + this.w), y2 = su(this.c - this.w), yv = su(this.v), dentro = !e && Math.abs(this.v - this.c) < this.w;
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H); P(this.fondo, 0, 0, W, H);
    x.save(); x.beginPath(); x.rect(X - 14, yv, 28, Y0 + 8 - yv); x.clip(); P(this.pieno, 0, 0, W, H); x.restore(); P(this.tacche, 0, 0, W, H);
    { const h = Math.max(3, y2 - y1); x.fillStyle = dentro || top ? 'rgba(190,255,214,.95)' : 'rgba(77,255,160,.55)'; x.fillRect(X - 6.5, (y1 + y2) / 2 - h / 2, 13, h); } // il quadratino del perfetto, grande quanto lo e' davvero
    { const b = dentro || top ? 1 : .82, q = top ? 1 + .22 * Math.exp(-t * 9) : 1; x.globalAlpha = b; P(this.sopra, X - 28 * q, y1 - 12, 56 * q, 24); P(this.sotto, X - 28 * q, y2 - 12, 56 * q, 24); x.globalAlpha = 1; }
    if (dentro || top) { x.globalCompositeOperation = 'lighter'; const r = top ? lerp(30, 22, ss(t, 0, .3)) * (1 + .08 * Math.sin(t * 24)) : clamp(6 + this.w * 130, 8, 16); x.globalAlpha = top ? 1 - ss(t, .55, 1) * .6 : .7; P(this.lampo, X - r, yc - r, r * 2, r * 2); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }
    if (top) {
      const q = ss(t, 0, .35); x.lineWidth = 1.6; x.strokeStyle = `rgba(90,255,150,${.85 * (1 - ss(t, .25, .8))})`; x.beginPath(); x.arc(X, yc, lerp(12, 31, q), 0, TAU); x.stroke(); // anello
      x.strokeStyle = 'rgba(200,225,215,.55)'; x.lineWidth = 1.2; const L = 31, M = 17; x.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.moveTo(X + sx * L, yc + sy * (M - 7)); x.lineTo(X + sx * L, yc + sy * M); x.lineTo(X + sx * (L - 7), yc + sy * M); } x.stroke();
      x.lineCap = 'round'; for (const s of this.sp) { const u = t / s.d; if (u >= 1) continue; const d = s.r + s.v * t * (1 - u * .45), l = s.l * (1 - u), cx = Math.cos(s.a), sy = Math.sin(s.a); x.globalAlpha = 1 - u; x.strokeStyle = s.c; x.lineWidth = 2.5 * (1 - u * .5); x.beginPath(); x.moveTo(X + cx * d, yc + sy * d); x.lineTo(X + cx * (d + l), yc + sy * (d + l)); x.stroke(); } x.globalAlpha = 1;
    }
    P(this.freccia, X - 5, yv - 14, 44, 28);
    if (e) {
      const q = ss(t, 0, .12), f = Math.round(clamp(100 - Math.max(0, Math.abs(this.v - this.c) - this.w) * 260, 0, 100)), s = this.scritta(e.testo, e.c1, e.c2), ty = clamp(yc - 46, 6, H - 60); x.globalAlpha = q;
      x.fillStyle = e.c1; x.beginPath(); x.moveTo(X - 25, yv - 6); x.lineTo(X - 14, yv); x.lineTo(X - 25, yv + 6); x.closePath(); x.fill(); x.font = F(800, 17); x.textAlign = 'right'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 3 * k; x.fillText((top ? 100 : Math.min(f, 99)) + '%', X - 29, yv + .5); x.textAlign = 'left';
      if (e.sotto) { x.font = F(700, 14); x.fillStyle = /^(CON|DA )/.test(e.sotto) ? '#ffcf8a' : 'rgba(225,238,232,.9)'; x.lineJoin = 'round'; x.lineWidth = 3; x.strokeStyle = 'rgba(8,14,18,.72)'; x.strokeText(e.sotto, X + 42, yv + .5); x.fillText(e.sotto, X + 42, yv + .5); } x.shadowBlur = 0;
      x.strokeStyle = e.c1; x.lineWidth = 1.2; x.globalAlpha = q * .8; x.beginPath(); x.moveTo(X + 20, yc - 18); x.lineTo(X + 27, ty + 22); x.lineTo(X + 34, ty + 22); x.stroke(); x.globalAlpha = q; const z = top ? 1 + .35 * Math.exp(-t * 11) : 1; P(s, X + 22 - 85 * (z - 1), ty - 22 * (z - 1), 170 * z, 44 * z);
      if (top) for (const [dx, dy, r, o] of [[30, 8, 6, 0], [150, 10, 8, 1.3]]) { const m = r * (.7 + .3 * Math.sin(t * 13 + o)); x.fillStyle = '#eafff3'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, w = i % 2 ? m * .2 : m; x.lineTo(X + dx + Math.cos(a) * w, ty + dy + Math.sin(a) * w); } x.closePath(); x.fill(); }
      x.globalAlpha = 1;
    }
    this.el.style.opacity = this.a;
  }
  /** Accanto a chi tira, senza uscire dallo schermo. */
  posto(px, py) { const s = this.scala(), x = clamp(px + 78 * s - X * s + 6, 4, innerWidth - W * s * .92), y = clamp(py - H * s * .58, 58, innerHeight - H * s - 4); this.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
}
