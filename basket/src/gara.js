// La partita online vista da chi gioca. I propri comandi valgono subito: il motore corre qui qualche passo avanti rispetto alla stanza,
// e quando arriva cio' che e' successo davvero si torna indietro, si corregge e si rifanno i passi. Le correzioni si vedono sciogliersi, non scattare.
import { Sim, formazione, copia, spacca, stringi, allarga, seguita, uguali, specchia, voltaEvento, FERMO, PASSI } from './stato.js';
import { DT } from './ball.js';
import { clamp, wrap, hyp } from './moves.js';
const GIRO = 255, LUNGO = 45;
const DECISIVI = new Set(['score', 'block', 'steal', 'foul', 'msg', 'whistle', 'over', 'poss', 'buzzer', 'rebound', 'beat', 'ankle', 'poster', 'qend', 'qstart', 'tip', 'ftstart', 'timeout', 'huddle', 'toend', 'toAsk', 'screenCall']); // si annunciano solo quando la stanza li conferma
const MIEI = new Set(['noclear', 'closed']), FITTI = new Set(['bounce', 'rim', 'board', 'steel', 'fence', 'body', 'fans']);

/** Il campo come lo vede una persona: stessa forma del motore, cosi' grafica, telecamera e tabellino non si accorgono della differenza. */
class Vista extends Sim { step(c) { return this.gara.passo(c); } }

export class Gara {
  /** carte: chi gioca, nell'ordine della stanza. a: punti per vincere. io: il mio posto. manda: spedisce alla stanza. */
  constructor({ carte, seed, a, io, manda }) {
    const F = formazione(carte, seed, a), mia = F.players[io].team, ord = F.players.map((p, i) => i).sort((a, b) => (F.players[a].team !== mia) - (F.players[b].team !== mia) || (b === io) - (a === io) || a - b);
    this.io = io; this.manda = manda; this.volta = mia === 1; this.giro = []; ord.forEach((i, j) => { this.giro[i] = j; }); this.C = new Sim(F); this.P = new Sim(F);
    this.vista = new Vista({ ...F, players: ord.map(i => ({ ...F.players[i], team: F.players[i].team === mia ? 0 : 1, user: i === io })) }); this.vista.gara = this;
    this.n = this.cn = 0; this.mie = []; this.usati = []; this.ult = F.players.map(() => FERMO); this.posta = []; this.visti = []; this.marg = []; this.agg = 0; this.aggs = []; this.fase = 'ferma'; this.parte = 0; this.rtt = 60; this.muta = 0; this.err = 0; this.sc = F.players.map(() => [0, 0, 0, 0]); this.sb = [0, 0, 0]; this.mostra();
  }
  get finita() { return this.C.over; }
  /** Non si gioca: manca qualcuno, o si aspetta il via. */
  fermo(ora) { return !this.finita && (this.fase === 'ferma' || this.fase === 'via' && ora < this.parte); }
  /** La stanza da' il via (o riprende): passo di partenza, tra quanti millisecondi, e lo stato se non e' l'inizio. */
  via(d, ora) { this.n = this.cn = d.n; this.posta = []; this.mie = []; this.usati = []; this.visti = []; this.marg = []; this.agg = 0; this.ult = this.ult.map(() => FERMO); if (d.s) spacca(this.C, d.s); copia(this.C, this.P); this.sc.forEach(o => o.fill(0)); this.sb.fill(0); this.parte = ora + d.in - this.rtt - 70; this.fase = 'via'; this.mostra(); }
  ferma() { this.fase = 'ferma'; }
  arriva(m) { this.posta.push(m); if (Number.isFinite(m.m)) { const a = m.m + m.t + m.c.length; if (a < 0) return; this.marg.push([m.m, this.aggs[a & GIRO] ?? this.agg]); if (this.marg.length > 45) this.marg.shift(); } }
  /** Quanto tempo di gioco far passare. Si accelera o si rallenta di un soffio, in modo che i comandi arrivino alla stanza appena prima di servire. */
  avanza(dt, ora) {
    const vero = (ora - (this.prima ?? ora)) / 1000; this.prima = ora; if (dt > .099 && vero > dt) dt = Math.min(vero, .3); /* sotto i dieci fotogrammi al secondo la grafica rallenta, la partita no: l'altra persona non aspetta */
    if (this.fase === 'ferma') return 0; if (this.fase === 'via') { if (ora < this.parte) return 0; this.fase = 'corre'; const k = Math.round((ora - this.parte) * .06); if (k > 5) this.salta(k); return dt; } if (this.finita) return dt;
    const att = this.posta.reduce((s, m) => s + m.c.length, 0); if (this.n - this.cn - att > LUNGO) { this.muta += dt; return 0; } this.muta = 0;
    if (this.marg.length < 4) return dt; const L = this.marg.map(([m, a]) => m - a + this.agg).sort((a, b) => a - b), low = L[Math.min(3, L.length >> 2)], ult = this.marg.slice(-5).reduce((v, [m, a]) => Math.max(v, m - a + this.agg), -1e9); /* un singhiozzo della linea non conta: si salta avanti solo se si resta indietro davvero */
    if (ult < -10) { this.salta(Math.ceil(3 - ult)); return dt; } const r = clamp((2 - low) * .014, -.06, .06); this.agg += r * dt * 60; return dt * (1 + r);
  }
  salta(k) { const a = seguita(this.mie[this.n - 1 & GIRO] || FERMO); k = Math.min(k, LUNGO); for (let i = 0; i < k; i++) this.mie[this.n + i & GIRO] = a; this.n += k; this.agg += k; this.dritto = true; }

  /** Un passo da 1/60 con il comando di adesso. Restituisce gli eventi da mostrare e da far sentire. */
  passo(cmd) {
    const ev = [], P = this.P; if (this.finita) { /* partita finita: si resta in campo senza piu' parlare con la stanza */ this.leggi(ev); for (const e of P.step([])) if (!DECISIVI.has(e.type)) ev.push(this.volgi(e)); this.n++; this.mostra(); return ev; }
    this.leggi(ev); const n = this.n, a = stringi(cmd); this.mie[n & GIRO] = a; this.aggs[n & GIRO] = this.agg; if (n % PASSI === PASSI - 1) { const L = []; for (let i = PASSI - 1; i >= 0; i--) L.push(this.mie[n - i & GIRO] || FERMO); this.manda({ i: [n - PASSI + 1, L] }); }
    this.avanti(n, ev); this.n++; const d = Math.exp(-DT * 11), db = Math.exp(-DT * 14); for (const o of this.sc) for (let i = 0; i < 4; i++) o[i] *= d; for (let i = 0; i < 3; i++) this.sb[i] *= db; this.mostra(); return ev;
  }
  avanti(k, ev) { const c = this.ult.map((u, i) => i === this.io ? this.mie[k & GIRO] || FERMO : seguita(u)); this.usati[k & GIRO] = c; this.passa(this.P.step(c.map(allarga)), k, false, ev); }
  /** Quello che e' successo davvero. Se e' diverso da come lo si era immaginato, si rifanno i passi da li' a adesso. */
  leggi(ev) {
    let no = !!this.dritto; const salto = no; this.dritto = false;
    for (const m of this.posta) {
      m.c.forEach((c, j) => { if (m.t + j !== this.cn) return; const u = this.usati[this.cn & GIRO]; if (!u || this.cn >= this.n || !c.every((a, i) => uguali(a, u[i]))) no = true; this.passa(this.C.step(c.map(allarga)), this.cn, true, ev); this.ult = c; this.cn++; });
      if (m.s && m.t + m.c.length === this.cn) { spacca(this.C, m.s); no = true; }
    } this.posta.length = 0; if (this.cn > this.n) { this.n = this.cn; no = true; } if (!no) return;
    const P = this.P, b = P.ball, pr = P.players.map(p => [p.x, p.y, p.z, p.yaw, p.warp || 0]), pb = [b.x, b.y, b.z]; copia(this.C, P); for (let k = this.cn; k < this.n; k++) this.avanti(k, ev); if (this.finita) { this.sc.forEach(o => o.fill(0)); return; }
    P.players.forEach((p, i) => { const o = this.sc[i], q = pr[i], dx = q[0] - p.x, dz = q[2] - p.z; if (salto || q[4] !== (p.warp || 0) || hyp(dx + o[0], dz + o[2]) > 2.2) { o.fill(0); return; } o[0] += dx; o[1] += q[1] - p.y; o[2] += dz; o[3] = wrap(o[3] + q[3] - p.yaw); if (i !== this.io) this.err = Math.max(this.err, hyp(dx, dz)); });
    const o = this.sb, d = [pb[0] - b.x, pb[1] - b.y, pb[2] - b.z]; if (salto || Math.hypot(o[0] + d[0], o[1] + d[1], o[2] + d[2]) > 4) o.fill(0); else for (let i = 0; i < 3; i++) o[i] += d[i];
  }
  /** Suoni ed effetti si fanno sentire una volta sola, al primo passaggio; canestri, falli e palle rubate aspettano la conferma. */
  passa(E, k, vero, ev) {
    for (let e of E) {
      const t = e.type; if (MIEI.has(t) && e.pid !== this.io) continue; if (DECISIVI.has(t)) { if (vero) { ev.push(this.volgi(e)); continue; } if (t !== 'score' || e.kind !== 'dunk') continue; e = { type: 'colpo', pid: e.pid }; }
      const key = e.type + (e.pid ?? e.a ?? ''), w = FITTI.has(t) ? 7 : 16; if (this.visti.some(v => v[0] === key && Math.abs(v[1] - k) <= w)) continue; this.visti.push([key, k]); if (k >= this.n - 24) ev.push(this.volgi(e));
    }
    if (this.visti.length > 80) this.visti = this.visti.filter(v => v[1] > this.cn - 40);
  }
  volgi(e) { return voltaEvento(e, this.giro, this.volta); }
  /** Porta nella vista lo stato di adesso, piu' quel che resta delle correzioni. */
  mostra() {
    const V = this.vista, P = this.P, vecchi = V.players.map(p => p.act); copia(P, V, this.giro); if (this.volta) specchia(V);
    V.players.forEach((p, j) => { const a = vecchi[j], b = p.act; if (a && b && a.n === b.n && a.kind === b.kind && Math.abs((V.t - b.t) - a.da) < .22) { for (const q in a) if (!(q in b) && q !== 'da') delete a[q]; p.act = Object.assign(a, b); } else if (b) b.da = V.t - b.t; }); // la stessa azione resta lo stesso oggetto: l'animazione non riparte
    P.players.forEach((p, i) => { const o = this.sc[i], v = V.players[this.giro[i]]; v.x += o[0]; v.z += o[2]; v.y = p.y + o[1] < .015 ? p.y > 0 ? .001 : 0 : p.y + o[1]; v.yaw = wrap(v.yaw + o[3]); }); const b = V.ball; b.x += this.sb[0]; b.y = Math.max(.12, b.y + this.sb[1]); b.z += this.sb[2];
  }
}
