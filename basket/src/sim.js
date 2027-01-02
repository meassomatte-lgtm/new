// Simulazione 3 contro 3 e 1 contro 1 (campetto). Nessuna grafica: passo fisso 1/60, ingressi -> stato + eventi.
import { COURT as C, BALL_R, G, MOVES, SHOT, PASS_REL, PASS_D, clamp, lerp, ss, wrap, hyp, ballLocal, toWorld, toLocal, dribbleShape, isThree, DUNKS, dunkNeed, dunkLift } from './moves.js';
import { stepBall, planShot, SUB, DT } from './ball.js';
import { think } from './ai.js';

export const DIFF = [
  { name: 'Facile', react: .34, shot: -.21, steal: .35, bite: .60, speed: .89, help: .4, att: .30 },
  { name: 'Normale', react: .24, shot: -.13, steal: .6, bite: .40, speed: .93, help: .6, att: .46 },
  { name: 'Difficile', react: .16, shot: -.06, steal: .85, bite: .28, speed: .97, help: .8, att: .70 },
  { name: 'Leggenda', react: .10, shot: .02, steal: 1.1, bite: .16, speed: 1.01, help: 1, att: 1 }];
export const NOCMD = { mx: 0, mz: 0, spr: false, stance: false, shoot: false, fake: false, pass: -1, move: null, steal: false, screen: false };
const MANI = .44; // distanza dal centro del corpo a cui si riceve
const blankStats = () => ({ pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pf: 0 });

export class Sim {
  constructor(cfg) {
    this.cfg = { mode: 'quarti', qlen: 120, target: 21, diff: 1, seed: (Math.random() * 1e9) | 0, ...cfg };
    this.rs = this.cfg.seed >>> 0 || 1; this.rnd = () => { let s = this.rs; s = Math.imul(s ^ s >>> 15, 1 | s); s ^= s + Math.imul(s ^ s >>> 7, 61 | s); this.rs = s; return ((s ^ s >>> 14) >>> 0) / 4294967296; };
    this.D = DIFF[this.cfg.diff]; this.t = 0; this.ev = [];
    this.players = this.cfg.players.map((q, i) => ({ h: 1.95, r: {}, ...q, id: i, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, st: 1, hand: -1, dr: 0, dribbling: false, used: false, act: null, stance: false, protect: false, hang: 0, cool: 0, rt: -9, rn: 0, fm: 0, touch: 0, combo: 0, lastMove: '', comboT: 0, stats: blankStats(), ai: { t: this.rnd() * .3, seenX: 0, seenZ: 0 }, cmd: { ...NOCMD } }));
    const um = this.players.filter(p => p.user); this.user = um.length === 1 ? um[0] : null; /* con piu' persone in campo nessuno ha aiuti che gli altri non hanno */
    this.ball = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, st: 'dead', holder: null, last: 0, lastP: null, shot: null, spin: 0 };
    this.score = [0, 0]; this.fouls = [0, 0]; this.q = 1; this.clock = this.cfg.mode === 'quarti' ? this.cfg.qlen : 0; this.sc = 24; this.side = 1; this.poss = 0; this.arrow = 0; this.byQ = [[], []];
    this.assist = { p: null, t: -9 }; this.pin = null; this.pinT = this.scrT = -9; this.over = false; this.free = this.cfg.mode === 'libero'; this.uno = this.cfg.mode === 'uno'; this.z0 = this.uno ? 0 : -C.HL; this.clr = true; this.ball.street = this.uno; this.screen = null; this.to = this.free || this.uno ? [0, 0] : [2, 2]; this.toReq = this.tout = null; this.run = { t: -1, n: 0 }; if (this.free) this.setFree(true); else if (this.uno) this.setupCheck(0); else this.setTip();
  }
  emit(type, o = {}) { this.ev.push({ type, ...o }); }
  dir(team) { return this.uno ? 1 : (team === 0 ? -1 : 1) * this.side; }                 // al campetto si attacca tutti nello stesso canestro
  hoop(team) { return { x: 0, z: this.dir(team) * C.HOOP }; }          // canestro in cui attacca "team"
  dHoop(p, team = p.team) { return hyp(p.x, p.z - this.dir(team) * C.HOOP); }
  mates(p) { return this.players.filter(q => q.team === p.team && q !== p); }
  opps(p) { return this.players.filter(q => q.team !== p.team); }
  get holder() { return this.ball.holder; }
  reach(p) { return p.h * 1.32 + p.y; }
  nearest(p, list) { let b = null, d = 1e9; for (const q of list) { const e = hyp(q.x - p.x, q.z - p.z); if (e < d) { d = e; b = q; } } return { p: b, d }; }
  /** Difensore davanti a p rispetto a un punto. */
  guard(p) { const h = this.hoop(p.team); let b = null, s = 1e9; for (const q of this.opps(p)) { const d = hyp(q.x - p.x, q.z - p.z); const dot = d > .01 ? ((q.x - p.x) * (h.x - p.x) + (q.z - p.z) * (h.z - p.z)) / d / (this.dHoop(p) || 1) : 1; const v = d * (dot > -.2 ? 1 : 1.7); if (v < s) { s = v; b = q; } } return b ? { p: b, d: hyp(b.x - p.x, b.z - p.z) } : { p: null, d: 9 }; }

  // ----------------------------------------------------------------- fasi
  place(p, x, z, yaw) { Object.assign(p, { x, z, yaw: yaw ?? p.yaw, y: 0, vx: 0, vz: 0, vy: 0, act: null, hang: 0, yv: 0, db: null, prk: 0, qt: 0, sq: 0, dribbling: false, used: false, stance: false, protect: false }); p.warp = (p.warp || 0) + 1; }
  /** Allenamento libero: un solo giocatore, la palla torna sempre a lui. */
  setFree(first) { const p = this.user, b = this.ball; if (first) this.place(p, 0, this.dir(0) * 3.5, this.dir(0) > 0 ? 0 : Math.PI); this.phase = 'live'; this.pt = 0; this.sc = 24; p.st = 1; if (p.act && p.act.kind !== 'move') p.act = null; Object.assign(b, { x: p.x, y: 1.2, z: p.z, vx: 0, vy: 0, vz: 0, reb: 0 }); this.give(p); this.poss = 0; }
  setTip() {
    this.phase = 'tip'; this.pt = 0; const b = this.ball; Object.assign(b, { st: 'dead', holder: null, x: 0, y: 1.6, z: 0, vx: 0, vy: 0, vz: 0, shot: null });
    for (const t of [0, 1]) {
      const P = this.players.filter(p => p.team === t), d = this.dir(t); const big = [...P].filter(p => !p.user || P.length === 1).sort((a, c) => c.h - a.h)[0]; const o = P.filter(p => p !== big);
      this.place(big, 0, -d * .62, d > 0 ? 0 : Math.PI); big.tip = true; this.place(o[0], -3.4 * d, -d * 2.4, d > 0 ? 0 : Math.PI); this.place(o[1], 3.6 * d, -d * 1.6, d > 0 ? 0 : Math.PI);
    }
  }
  /** Campetto: palla in cima, il difensore la passa a chi attacca ("check") e si riparte. */
  setupCheck(team) {
    const A = this.players.find(p => p.team === team), D = this.players.find(p => p.team !== team), b = this.ball; this.place(A, 0, C.HOOP - 8.5, 0); this.place(D, 0, C.HOOP - 6.3, Math.PI); for (const p of [A, D]) { p.st = Math.min(1, p.st + .22); p.cool = 0; }
    this.phase = 'check'; this.pt = 0; this.ck = { a: A, d: D }; this.clr = true; b.reb = 0; Object.assign(b, { x: D.x, y: 1.2, z: D.z, vx: 0, vy: 0, vz: 0 }); this.give(D); D.act = null; this.setPoss(team, 24, true); this.emit('warp'); this.emit('check', { team });
  }
  dead(team, x, z, msg, o = {}) {
    if (this.phase === 'over') return; if (this.free) { this.phase = 'dead'; this.pt = 0; this.dropBall(); return; } this.phase = 'dead'; this.pt = 0; this.next = { team, x, z, ...o }; if (!this.uno) this.emit('whistle'); if (msg) this.emit('msg', { text: msg, sub: o.sub, team });
    const h = this.ball.holder; if (h) { h.dribbling = false; if (h.act && h.act.kind) h.act = null; this.dropBall(); }
  }
  dropBall() { const b = this.ball; if (b.holder) { b.lastP = b.holder; b.last = b.holder.team; b.vx = b.holder.vx * .4; b.vz = b.holder.vz * .4; b.vy = 0; b.holder = null; } b.st = 'loose'; b.shot = null; }
  setupInbound(n) {
    const T = n.team, d = this.dir(T), P = this.players.filter(p => p.team === T), O = this.players.filter(p => p.team !== T);
    const cand = P.filter(p => !p.user), inb = cand.sort((a, c) => a.r.hnd - c.r.hnd)[0], R = P.filter(p => p !== inb);
    const sgn = n.x >= 0 ? 1 : -1, x = n.x, z = clamp(n.z, -C.HL + 1, C.HL - 1);
    this.place(inb, sgn * (C.HW + .42), z, sgn > 0 ? -Math.PI / 2 : Math.PI / 2);
    R.forEach((p, i) => { const fx = sgn * (i ? -1.5 : 3.2), fz = clamp(z + (i ? d * 2.6 : -d * 1.6), -C.HL + 1, C.HL - 1); this.place(p, fx, fz, Math.atan2(sgn * 9 - fx, z - fz)); });
    O.forEach((p, i) => { const m = P[i]; const h = this.hoop(T); const mk = R[i] || inb; const tx = mk === inb ? sgn * 5.6 : lerp(mk.x, h.x, .18), tz = mk === inb ? lerp(z, h.z, .16) : lerp(mk.z, h.z, .18); this.place(p, tx, tz, Math.atan2(sgn * 8 - tx, z - tz)); });
    this.phase = 'inbound'; this.pt = 0; this.inb = { p: inb, got: true, x: sgn * (C.HW + .42), z, t: 0, made: false }; this.give(inb, 'inb'); this.spread(); this.setPoss(T, n.sc ?? 24, true); this.emit('warp');
  }
  setPoss(team, sc = 24, force) { if (this.poss !== team || force) { if (this.uno && this.poss !== team && this.phase === 'live') this.clr = false; /* palla recuperata: prima di tirare si esce dall'arco */ this.poss = team; this.sc = sc; this.emit('poss', { team }); this.players.forEach(p => { p.ai.role = null; p.ai.drive = 0; }); } }
  give(p, act) {
    const b = this.ball, w = [b.x, b.y, b.z], b0 = toLocal(p, w); { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), q = clamp(6 / (hyp(b.vx - p.vx, b.vy || 0, b.vz - p.vz) || 1), 0, 1), x = (b.vx - p.vx) * q, z = (b.vz - p.vz) * q; b0.v = [c * x - s * z, (b.vy || 0) * q, s * x + c * z]; } p.db = null; b.holder = p; b.out = false; b.st = 'held'; b.last = p.team; b.lastP = p; b.shot = null; p.dribbling = false; p.used = false; p.dr = 0; p.gt = this.t; p.pvt = null; p.told = p.dd = false; p.cdT = 0; this.hc = 0;
    p.act = act === 'inb' ? { n: 'inb', t: 0, d: 99, kind: 'hold' } : { n: 'catch', t: 0, d: .24, kind: 'catch', b0 }; p.ai.hold = 0;
  }
  setFT(p, n) {
    const d = this.dir(p.team), z = d * (C.HL - 5.9); this.phase = 'ft'; this.pt = 0; this.ftq = { p, n, i: 0, wait: 0 };
    this.place(p, 0, z, d > 0 ? 0 : Math.PI); const O = this.opps(p), M = this.mates(p);
    const F = (q, x, dz) => this.place(q, x, d * (C.HOOP - dz), x > 0 ? -Math.PI / 2 : Math.PI / 2);
    F(O[0], -2.75, .55); F(O[1], 2.75, .55); F(M[0], 2.75, 1.7); this.place(O[2], -3.4, d * (C.HL - 8.6), d > 0 ? 0 : Math.PI); this.place(M[1], 3.0, d * (C.HL - 8.9), d > 0 ? 0 : Math.PI);
    this.give(p); p.act = null; this.setPoss(p.team, 14, true); this.emit('warp'); this.emit('ftstart', { pid: p.id, n });
  }
  // Time out come da regolamento FIBA: due nel primo tempo, tre nel secondo, uno a supplementare (due nelle partite a punti).
  // Si prenota quando si vuole; lo si ottiene alla prima palla ferma, oppure dopo un canestro subito.
  askTO(team) {
    if (!this.to || this.over || this.phase === 'timeout' || this.phase === 'break') return false; if (this.toReq) { if (this.toReq.team !== team) return false; this.toReq = null; this.emit('toAsk', { team, off: 1 }); return true; }
    if (this.to[team] <= 0) return false; this.toReq = { team }; this.emit('toAsk', { team }); return true;
  }
  startTO(next) {
    const team = this.toReq.team; this.toReq = null; this.to[team]--; this.run = { t: -1, n: 0 }; this.phase = 'timeout'; this.pt = 0; this.tout = { team, next, st: 0 }; const h = this.ball.holder; if (h) { h.dribbling = false; this.dropBall(); } this.ball.shot = null; for (const p of this.players) if (!p.y && !(p.act && ['fall', 'stag'].includes(p.act.n))) p.act = null; this.emit('timeout', { team, left: this.to[team] });
  }
  /** Posto di p nel cerchio davanti alla propria panchina: [x, z, centro x, centro z]. */
  huddle(p) { const i = p.user ? 0 : 1 + this.mates(p).filter(q => q.id < p.id && !q.user).length - (this.user && this.user.team === p.team ? 0 : 1), cx = -(C.HW - 1.7), cz = p.team ? -7.4 : 7.4, a = [Math.PI, 1.02, -1.02][i % 3]; return [cx + Math.cos(a) * .78, cz + Math.sin(a) * .78, cx, cz]; }
  /** Secondi che mancano alla ripresa. */
  get toLeft() { return this.phase === 'timeout' ? Math.max(0, (this.tout.end || 9.9) - this.pt) : 0; }
  skipTO() { const T = this.tout; if (this.phase === 'timeout' && T.st === 2 && this.pt > 2.9 && !T.end) { T.end = this.pt + .32; T.st = 3; this.emit('cut'); } }
  timeoutStep() {
    const T = this.tout, b = this.ball; if (!T.st && this.pt > 1.75) { T.st = 1; this.emit('cut'); }
    else if (T.st === 1 && this.pt > 2.05) { T.st = 2; for (const p of this.players) { const [x, z, cx, cz] = this.huddle(p), k = 2.1; this.place(p, cx + (x - cx) * k, cz + (z - cz) * k, Math.atan2(cx - x, cz - z)); } Object.assign(b, { st: 'dead', holder: null, shot: null, x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0 }); this.emit('huddle', { team: T.team }); }
    else if (T.st === 2 && this.pt > 9.55) { T.st = 3; T.end = 9.87; this.emit('cut'); }
    else if (T.st === 3 && this.pt > T.end) { const n = T.next; this.tout = null; this.players.forEach(p => { p.st = Math.min(1, p.st + .4); }); this.emit('toend', { team: T.team }); if (n.I) this.setupBase(n.I); else if (n.ft) this.setFT(n.ft, n.n); else this.setupInbound(n); }
  }
  /** Rimessa dal fondo a giocatori gia' schierati, dopo un time out chiesto su canestro subito. */
  setupBase(I) {
    const inb = I.p, T = inb.team, d = this.dir(T), s = -d, h = this.hoop(T), R = this.mates(inb), O = this.opps(inb), f = d > 0 ? 0 : Math.PI, q = I.x >= 0 ? 1 : -1; this.place(inb, I.x, I.z, f);
    R.forEach((p, i) => { const x = i ? -3.4 * q : 1.6 * q, z = s * (C.HL - (i ? 7.5 : 3.8)); this.place(p, x, z, Math.atan2(I.x - x, I.z - z)); }); O.forEach((p, i) => { const m = R[i]; if (m) { const k = .16 + i * .05; this.place(p, lerp(m.x, h.x, k), lerp(m.z, h.z, k), f + Math.PI); } else this.place(p, 0, s * (C.HL - 12.5), f + Math.PI); });
    this.phase = 'inbound'; this.pt = 0; this.inb = { p: inb, got: true, x: I.x, z: I.z, t: 0, made: true }; this.give(inb, 'inb'); this.spread(); this.setPoss(T, 24, true); this.emit('warp');
  }
  endQuarter() {
    this.byQ[0].push(this.score[0]); this.byQ[1].push(this.score[1]); this.emit('buzzer');
    const last = this.q >= 4, tie = this.score[0] === this.score[1];
    if (last && !tie) return this.finish();
    this.toReq = null; this.phase = 'break'; this.pt = 0; this.dropBall(); this.ball.st = 'dead'; for (const p of this.players) if (!p.y) p.act = null; this.emit('qend', { q: this.q });
  }
  finish() { this.phase = 'over'; this.pt = 0; this.over = true; this.ball.shot = null; if (this.ball.holder) this.dropBall(); const w = this.score[0] > this.score[1] ? 0 : 1; this.players.forEach(p => { if (!p.y) p.act = { n: p.team === w ? 'cele' : 'sad', t: 0, d: 99, v: p.id % 3 }; }); this.emit('over', { winner: w }); }
  nextQuarter() {
    this.q++; if (this.q === 3) { this.side *= -1; this.to = [3, 3]; } else if (this.q > 4) this.to = [1, 1]; this.clock = this.q > 4 ? Math.max(60, this.cfg.qlen / 2) : this.cfg.qlen; this.fouls = [0, 0]; this.arrow ^= 1; const t = this.arrow;
    this.players.forEach(p => { p.st = Math.min(1, p.st + .45); }); this.emit('qstart', { q: this.q }); this.setupInbound({ team: t, x: 9, z: 0 });
  }

  // ----------------------------------------------------------------- azioni
  startMove(p, name, cmd) {
    const M = MOVES[name], a = p.act; if (!M || this.holder !== p || p.y > 0 || p.used) return false;
    if (a && !(a.kind === 'catch' || (a.kind === 'move' && a.t / a.d > .66))) return false;
    if (this.phase !== 'live') return false;
    const b0 = this.grab(p), vx = p.vx, vz = p.vz; this.endMove(p); p.dribbling = true; const yaw = p.yaw, f = [Math.sin(yaw), Math.cos(yaw)], l = [Math.cos(yaw), -Math.sin(yaw)], h = p.hand, tired = .65 + .35 * p.st;
    const im = hyp(cmd.mx, cmd.mz), sd = M.swap ? -h : 0; let dx = l[0] * sd * M.lat + f[0] * M.fwd, dz = l[1] * sd * M.lat + f[1] * M.fwd;
    if (im > .2) { const k = name === 'step' ? .35 : .55; dx += cmd.mx / im * k; dz += cmd.mz / im * k; }
    p.act = { n: name, kind: 'move', t: 0, d: M.d * (1.06 - .12 * p.r.hnd), h0: h, b0, yaw0: yaw, dx: dx * tired, dz: dz * tired, cx: vx * M.carry, cz: vz * M.carry };
    p.combo = this.t - p.comboT < 2.2 ? p.combo + 1 : 1; const same = p.lastMove === name && this.t - p.comboT < 2.6; p.comboT = this.t; p.lastMove = name; p.st = Math.max(0, p.st - M.cost); this.emit('move', { pid: p.id, name });
    // duello con il difensore
    let best = null, bd = 2.2; for (const q of this.opps(p)) { const d = hyp(q.x - p.x, q.z - p.z); if (d < bd && !(q.act && (q.act.n === 'stag' || q.act.n === 'fall'))) { bd = d; best = q; } }
    if (best) {
      const q = best, n = hyp(dx, dz) || 1, wrong = -(q.vx * dx + q.vz * dz) / n; let pr = .27 + .55 * (p.r.hnd - q.r.def) + .30 * (M.pow - .8) + .16 * clamp(wrong / 2.2, -.6, 1);
      pr += q.act && q.act.n === 'steal' ? .10 + .09 * q.rn : 0; pr += q.stance ? -.10 : .05; pr -= same ? .20 : 0; pr += p.combo === 2 && !same ? .08 : p.combo > 3 ? -.12 : 0; pr *= .6 + .4 * p.st; if (!q.user && p.user) pr -= (this.cfg.diff - 1) * .07; if (bd > 1.6) pr *= .6;
      p.act.duel = { q, win: this.rnd() < clamp(pr, .04, .82), pow: M.pow, risk: M.risk };
    }
    return true;
  }
  startShot(p, cmd) {
    if (this.uno && !this.clr) { if (p.user) { p.sq = 0; this.emit('noclear', { pid: p.id }); } return false; }
    const a = p.act; if (this.holder !== p || p.y > 0) return false; if (a && !(a.kind === 'catch' || (a.kind === 'move' && a.t / a.d > (a.n === 'step' ? .55 : .62)))) return false;
    const d = this.dHoop(p), hp = this.hoop(p.team), ux = (hp.x - p.x) / (d || 1), uz = (hp.z - p.z) / (d || 1), vt = p.vx * ux + p.vz * uz, sp = hyp(p.vx, p.vz), b0 = this.grab(p), dir = this.dir(p.team), behind = p.z * dir > C.HOOP + .25;
    this.endMove(p); const shut = p.used; this.close(p); const g = this.guard(p);
    if ((d < 4.1 && (vt > 1.9 || (d < 1.9 && sp > 1)) || this.dunkOk(p, cmd.spr, shut)) && !shut) {
      const front = this.opps(p).some(q => { const e = hyp(q.x - p.x, q.z - p.z), k = ((q.x - p.x) * ux + (q.z - p.z) * uz); return e < 1.5 && k > .25 && e * e - k * k < .30; });
      const need = dunkNeed(p.h), canDunk = !!this.dunkOk(p, cmd.spr, shut) && (!front || (p.user ? cmd.spr : this.rnd() < p.r.dnk * .55)), style = canDunk && this.dunkStyle(p, front, vt);
      const u = [-ux, -uz], tk = Math.min(d - .05, canDunk ? lerp(1.55, 2.15, ss(sp, 4, 7)) : 1.85), P1 = [hp.x + u[0] * tk, hp.z + u[1] * tk]; if (behind) P1[1] = Math.min(p.z * dir, C.HOOP + .2) * dir;
      const end = canDunk ? .50 : 1.0; const lat = canDunk && style !== 'two' && style !== 'rev' ? .10 : 0, P2 = [hp.x + u[0] * (canDunk && lat ? .46 : end) - uz * lat * -1, hp.z + u[1] * (canDunk && lat ? .46 : end) - ux * lat]; // la mano, non il corpo, arriva al centro del ferro
      if (P2[1] * dir > C.HOOP + .12) P2[1] = dir * (C.HOOP + .12);
      const tj = clamp(hyp(P1[0] - p.x, P1[1] - p.z) / Math.max(4.2, sp), .16, .60), vy = canDunk ? Math.sqrt(2 * G * (need + .10 + DUNKS[style].up)) : 3.45, side = p.x * dir > .15 ? 1 : p.x * dir < -.15 ? -1 : p.hand;
      p.act = { n: canDunk ? 'dunk' : 'layup', kind: 'fin', t: 0, tj, vy, rel: tj + (canDunk ? vy / G : .27), d: tj + 2 * vy / G + (canDunk ? .11 + DUNKS[style].hang : .12), side: canDunk ? -1 : side, style, b0, c0: this.uno ? this.contest(p) : 0, P0: [p.x, p.z], V0: [p.vx, p.vz], P1, P2 };
      p.st = Math.max(0, p.st - (canDunk ? .10 : .05)); return true;
    }
    p.act = { n: 'shoot', kind: 'shot', t: 0, d: 1.12, b0, held: true, relT: 0, done: false, v0: sp, stepb: a && a.n === 'step', three: isThree(p.x, p.z, dir) };
    return true;
  }
  /** Si puo' schiacciare da qui, adesso? Serve elevazione, fiato e rincorsa; i lunghi ci arrivano anche da fermi sotto canestro. */
  dunkOk(p, spr, shut = p.used) {
    if (this.holder !== p || p.y > 0 || shut || !this.clr) return false; const d = this.dHoop(p), hp = this.hoop(p.team), vt = (p.vx * (hp.x - p.x) + p.vz * (hp.z - p.z)) / (d || 1), dir = this.dir(p.team); if (p.z * dir > C.HOOP + .25 || p.st < .12) return false;
    const x = dunkLift(p.r.dnk, p.st) - dunkNeed(p.h); return x > .03 + (this.uno ? .55 * Math.max(0, this.contest(p) - .12) : 0) && ((d > .75 && d < (spr ? 4.5 : 3.9) && vt > (d < 2.2 ? 1.6 : 2.5)) || (x > .28 && d < 1.7));
  }
  dunkStyle(p, front, vt) {
    const c = this.contest(p), x = dunkLift(p.r.dnk, p.st) - dunkNeed(p.h), dir = this.dir(p.team), under = Math.abs(p.x) > (C.HOOP - p.z * dir) * 1.25 && x > .12, r = this.rnd(); if (vt < 2) return 'two'; if (under && c < .5) return 'rev'; if (front || c > .45) return r < .5 ? 'two' : 'one';
    if (x > .24 && vt > 3.6 && c < .2 && r < .34) return 'mill'; if (x > .13 && r < .64) return 'toma'; return r < .82 ? 'two' : 'one';
  }
  /** Allo stacco: chi e' piantato davanti a chi schiaccia viene spostato, o finisce nel poster. */
  poster(p, a) {
    for (const q of this.opps(p)) { const ax = a.P2[0] - p.x, az = a.P2[1] - p.z, l = ax * ax + az * az || 1, u = clamp(((q.x - p.x) * ax + (q.z - p.z) * az) / l, 0, 1), d = hyp(p.x + ax * u - q.x, p.z + az * u - q.z); if (d > .72 || u < .2 || (q.act && q.act.n === 'fall')) continue; a.over = q.id;
      if (!(q.y > 0) && this.rnd() < clamp(.45 + .7 * (p.r.dnk - q.r.blk) + .3 * (p.r.str - q.r.str), .1, .9)) { const n = hyp(ax, az) || 1; q.act = this.rnd() < .25 * p.r.dnk ? { n: 'fall', t: 0, d: 1.55 } : { n: 'stag', t: 0, d: .7, dx: ax / n * .8, dz: az / n * .8 }; q.ai.jumpAt = 0; } }
  }
  meter(p = this.user) {   // per la barra di tiro
    const a = p && p.act; if (!a || a.kind !== 'shot') return null; const w = this.window(p, a);
    return { v: a.done ? a.relT / SHOT.full : a.t / SHOT.full, c: SHOT.rel / SHOT.full, w: w / SHOT.full, done: a.done, timing: a.timing };
  }
  /** Mezza zona verde, in secondi. Per le persone dipende da quanto si e' lontani: larga sotto canestro, ridotta sull'arco, un soffio da meta' campo. */
  window(p, a) { const s = a.n === 'ft' ? p.r.ft ?? .7 : a.three ? p.r.thr : p.r.mid; if (p.user && a.n !== 'ft') return clamp((.026 + .032 * s) * (.12 + 1.24 / (1 + Math.pow(this.dHoop(p) / 6.2, 3.8))) * (1 - .36 * this.contest(p)) * (1 - .2 * (1 - p.st)), .0088, .075);
    return clamp(.026 + .032 * s - .018 * (a.n === 'ft' ? 0 : this.contest(p)) - .010 * (1 - p.st) - (a.n === 'ft' ? 0 : .0055 * clamp(this.dHoop(p) - 7.2, 0, 4)), .016, .06); } /* da lontano la zona verde si stringe */
  contest(p) {
    const h = this.hoop(p.team), d0 = this.dHoop(p) || 1; let c = 0;
    for (const q of this.opps(p)) {
      if (q.act && q.act.n === 'fall') continue; const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz), dot = d > .05 ? (dx * (h.x - p.x) + dz * (h.z - p.z)) / d / d0 : 1;
      let k = ss(d, 1.85, .50) * (q.y > .08 ? .95 : q.act && q.act.n === 'contest' ? .70 : q.stance ? .48 : .36); k *= dot > .3 ? 1 : dot > -.2 ? .75 : .38; k *= 1 + clamp((q.h - p.h) * 1.6, -.25, .3); if (q.act && q.act.n === 'stag') k *= .4; c = 1 - (1 - c) * (1 - clamp(k, 0, 1));
    }
    return clamp(c, 0, 1);
  }
  /** Quanto vale il tempismo perfetto a questa distanza: tutto fino a poco oltre l'arco, meta' a otto metri e mezzo, quasi niente da meta' campo. */
  far(d) { return 1 / (1 + Math.pow(Math.max(0, d - 7) / 2.1, 2.2)); }
  /** Probabilita' base (tempismo "buono") di segnare da dove si trova p. */
  shotPct(p, c = this.contest(p)) {
    const d = this.dHoop(p), dir = this.dir(p.team), th = isThree(p.x, p.z, dir); let b;
    if (d < 2.3) b = .52 + .22 * p.r.fin; else if (th) b = .285 + .25 * p.r.thr - .075 * Math.max(0, d - 7.5); else b = lerp(.42, .33, ss(d, 2.3, 6.5)) + .20 * p.r.mid;
    return clamp(b * (1 - c * .55) * (.82 + .18 * p.st), .01, .97);
  }
  release(p) {
    if (this.holder !== p) { p.act.done = true; p.act.held = false; return; } // la palla non e' piu' sua: niente tiro fantasma
    const a = p.act, b = this.ball, w = toWorld(p, ballLocal(p)), dir = this.dir(p.team), c = a.n === 'ft' ? 0 : Math.max(this.contest(p), (a.c0 || 0) * .95); /* al campetto conta anche chi ti stava addosso quando sei partito */ let pct, tim = 'ok', e = 0;
    const three = a.n !== 'ft' && isThree(a.x0 ?? p.x, a.z0 ?? p.z, dir), bot = !p.user;
    if (a.kind === 'fin') {
      if (a.n === 'dunk') pct = .97 - c * .42; else pct = (.66 + .30 * p.r.fin) * (1 - c * (this.uno ? .80 : .55)) * (.85 + .15 * p.st);
    } else {
      const win = this.window(p, a); e = a.relT - SHOT.rel; const ae = Math.abs(e);
      if (a.n === 'ft') pct = .56 + .30 * (p.r.ft ?? .7); else { pct = this.shotPct(p, c); if (a.v0 > 3.2 && !a.stepb) pct *= .88; }
      if (ae <= win) { tim = 'perfect'; pct += (1 - pct) * .74 * Math.pow(1 - c, 1.4) * this.far(this.dHoop(p)); } else if (ae <= win + (bot || a.n === 'ft' ? .045 : .028 + .4 * win)) { tim = 'good'; pct *= bot || a.n === 'ft' ? 1.05 : lerp(1.05, .88, ss(this.dHoop(p), 6, 8.5)); } else if (ae <= win + .12) { tim = e < 0 ? 'early' : 'late'; pct *= .66; } else { tim = e < 0 ? 'vearly' : 'vlate'; pct *= .28; }
    }
    if (bot) pct += (p.team === (this.user ? this.user.team : -1) ? 0 : this.D.shot);
    const make = this.rnd() < clamp(pct, .01, .99); a.timing = tim; a.done = true;
    b.x = w[0]; b.y = w[1]; b.z = w[2]; b.holder = null; b.st = 'shot'; b.last = p.team; b.lastP = p;
    let v, made;
    if (a.n === 'dunk') { b.y = clamp(w[1], 3.12, 3.40); if (make) { b.x = clamp(w[0], -.05, .05); b.z = dir * (C.HOOP + clamp(w[2] * dir - C.HOOP, -.05, .05)); v = [0, -6.2, 0]; made = true; p.hang = DUNKS[a.style].hang; if (a.over !== undefined || c > .68) { const q = a.over !== undefined ? this.players[a.over] : this.nearest(p, this.opps(p)).p; if (q) this.emit('poster', { pid: p.id, on: q.id }); } } else { b.x = clamp(w[0], -.12, .12); b.z = dir * (C.HOOP + clamp(w[2] * dir - C.HOOP, -.10, .06)); b.y = 3.30; v = [(this.rnd() - .5) * 4, 2.6, -dir * (2.4 + this.rnd() * 2)]; made = false; } }
    else {
      const d = hyp(w[0], w[2] - dir * C.HOOP), bank = a.n === 'layup' && Math.abs(w[0]) > .16 && w[2] * dir < C.HOOP + .1; const r = planShot(w, dir, make, this.rnd, { bank, street: this.uno, th: a.n === 'layup' ? 1.12 : undefined, bad: clamp(Math.abs(e) * 5, 0, 1), air: tim[0] === 'v' && !make && this.rnd() < .22 }); v = r.v; made = r.made;
    }
    b.vx = v[0]; b.vy = v[1]; b.vz = v[2]; b.shot = { p, team: p.team, three, ft: a.n === 'ft', made, pct, timing: tim, contest: c, type: a.n, style: a.style, t: 0, d: this.dHoop(p), hit: false, tried: new Set(), foul: a.foul || null, x: p.x, z: p.z };
    if (a.n !== 'ft') { /* i tiri si contano quando si sa se c'e' fallo */ }
    this.emit('shot', { pid: p.id, kind: a.n, three, timing: tim, contest: c, e, ft: a.n === 'ft', d: b.shot.d });
  }
  shootingFoul(q, p) { this.addFoul(q); const a = p.act; const f = { by: q, n: a && a.three ? 3 : 2 }; if (this.ball.shot) this.ball.shot.foul = f; else if (a) a.foul = f; this.emit('foul', { pid: q.id, on: p.id, shooting: true }); }
  addFoul(q) { q.stats.pf++; this.fouls[q.team]++; }
  startPass(p, to, lob) {
    if (this.holder !== p || !to || to === p) return false; const a = p.act; if (a && !(a.kind === 'catch' || a.kind === 'move' || a.n === 'inb' || a.n === 'fake' || (a.kind === 'fin' && a.t < a.rel - .08) || (a.kind === 'shot' && !a.done && a.n !== 'ft' && a.t < SHOT.rel))) return false;
    const air = p.y > 0, b0 = this.grab(p), dl = hyp(to.x - p.x, to.z - p.z) || 1, ux = (to.x - p.x) / dl, uz = (to.z - p.z) / dl, alto = !lob && !this.uno && this.opps(p).some(q => { const dx = q.x - p.x, dz = q.z - p.z, f = dx * ux + dz * uz; return f > .1 && f < Math.min(1.15, dl - .5) && Math.abs(dx * uz - dz * ux) < .45; }); /* con l'avversario addosso sulla linea si passa da sopra la testa */ this.endMove(p); p.act = { n: 'pass', kind: 'pass', t: 0, d: PASS_D, to, b0, lob: !!lob || alto, alto, done: false, air, yawT: Math.atan2(to.x - p.x, to.z - p.z) }; this.close(p); return true;
  }
  throwPass(p) {
    if (this.holder !== p) { p.act.done = true; return; }
    const a = p.act, to = a.to, b = this.ball, w = toWorld(p, ballLocal(p)); a.done = true; let d = hyp(to.x - w[0], to.z - w[2]), T = d / (d > 9 ? 15.5 : 12.8), tx = to.x, tz = to.z;
    for (let i = 0; i < 3; i++) { const l = Math.min(T, .55) * .82; tx = to.x + to.vx * l; tz = to.z + to.vz * l; { const ux = w[0] - tx, uz = w[2] - tz, D = hyp(ux, uz) || 1, o = Math.min(MANI, D * .4) / D; tx += ux * o; tz += uz * o; } /* si passa alle mani, davanti al petto */ d = hyp(tx - w[0], tz - w[2]); T = Math.max(.14, d / (d > 9 ? 15.5 : 12.8)); }
    let lob = a.lob; if (!lob) for (const q of this.opps(p)) { const u = ((q.x - w[0]) * (tx - w[0]) + (q.z - w[2]) * (tz - w[2])) / (d * d || 1); if (u > .12 && u < .9 && hyp(w[0] + (tx - w[0]) * u - q.x, w[2] + (tz - w[2]) * u - q.z) < .75) lob = true; }
    if (lob) T *= a.alto ? 1.28 : 1.55; tx = clamp(tx, -C.HW + .3, C.HW - .3); const ty = 1.38 * to.h / 1.95;
    Object.assign(b, { x: w[0], y: w[1], z: w[2], vx: (tx - w[0]) / T, vz: (tz - w[2]) / T, vy: (ty - w[1]) / T + .5 * G * T, st: 'pass', holder: null, to, T, pt: 0, tried: new Set(), from: p, shot: null, last: p.team, lastP: p, tx, tz }); this.emit('pass', { pid: p.id, to: to.id, lob });
    if (this.phase === 'inbound' || this.phase === 'check') this.phase = 'live';
  }
  /** La palla e' a portata di mani: davanti al corpo (fino a lim radianti dal petto), ne' troppo bassa ne' troppo alta. */
  hands(q, r, lim = 1.3) { const b = this.ball, dx = b.x - q.x, dz = b.z - q.z; return hyp(dx, dz) < r && b.y > q.y + .30 && b.y < this.reach(q) + .05 && Math.abs(wrap(Math.atan2(dx, dz) - q.yaw)) < lim; }
  /** Sta arrivando un passaggio a p: in volo, o gia' nelle mani di chi lo lancia. */
  incoming(p) { const b = this.ball, h = b.holder; return b.st === 'pass' ? b.to === p : !!(h && h !== p && h.act && h.act.n === 'pass' && !h.act.done && h.act.to === p); }
  loose(vx, vy, vz, by) { const b = this.ball, h = b.holder; if (h) { h.dribbling = false; h.act = { n: 'stag', t: 0, d: .4, dx: 0, dz: 0 }; h.cool = .5; } b.holder = null; b.st = 'loose'; b.vx = vx; b.vy = vy; b.vz = vz; b.shot = null; if (by) { b.last = by.team; b.lastP = by; } }

  // ----------------------------------------------------------------- passo
  /** userCmd: i comandi dell'unica persona in campo, oppure un elenco con un comando per ogni giocatore. */
  step(userCmd) {
    this.ev = []; this.t += DT; this.pt += DT; const P = this.players, b = this.ball;
    for (const p of P) { p.cmd = p.user && !p.auto && this.phase !== 'timeout' ? (Array.isArray(userCmd) ? userCmd[p.id] : p === this.user ? userCmd : null) || NOCMD : think(this, p, DT); if (p.cool > 0) p.cool -= DT; }
    const U = this.user, uc = U && U.cmd; if (uc && uc.screen && this.holder === U && !this.screen && this.phase === 'live') { const m = this.mates(U).sort((x, y) => y.r.str - x.r.str || hyp(x.x - U.x, x.z - U.z) - hyp(y.x - U.x, y.z - U.z))[0]; if (m) { this.screen = { by: m, for: U, side: -U.hand, t: 0 }; this.scrT = this.t; this.emit('screen', { pid: m.id }); } } if (this.screen && this.holder !== this.screen.for) this.screen = null;
    this.phaseStep(); for (const p of P) this.playerStep(p); this.collide(); { const vx = b.vx, vz = b.vz, h = b.holder; this.ballStep(); this.rules(); if (h !== b.holder || hyp(b.vx - vx, b.vz - vz) > .8) b.chT = this.t; } this.foresee();
    return this.ev;
  }
  /** Rimbalzo in arrivo: la stessa fisica della palla, fatta correre in avanti. path[i] = dove sara' la palla fra i passi da 1/60; x, z = dove scende ad altezza di presa. */
  foresee() {
    const b = this.ball, s = b.shot, on = this.phase === 'live' && !b.holder && !b.out && (b.st === 'loose' || (b.st === 'shot' && s && s.hit && !s.made && !s.ft)); if (!on) { this.rb = null; return; }
    const k = this.rb; if (k && k.ch === b.chT && this.t - k.t0 < .2) { k.i = Math.round((this.t - k.t0) / DT); if (k.i >= k.end) this.rb = null; return; }
    if (b.y < 2.3 && b.vy * b.vy < 2 * G * (2.5 - b.y) || b.vy < 0 && b.y < 2.3) { this.rb = null; return; }
    const q = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, street: b.street }, path = [[q.x, q.y, q.z]]; let inn = false, end = 0; for (let i = 1; i < 130; i++) { for (let j = 0; j < SUB; j++) if (stepBall(q, DT / SUB, null)) inn = true; path.push([q.x, q.y, q.z]); end = i; if (inn || (q.y < 2.3 && q.vy < 0)) break; }
    const e = path[end]; this.rb = { t0: this.t, ch: b.chT, i: 0, path, end, in: inn, x: e[0], z: e[2] };
  }
  /** Fra quanto la palla scende all'altezza y (secondi), e dove. */
  when(y) { const r = this.rb; if (!r || r.in) return null; let i = r.end; while (i > r.i && r.path[i][1] < y) i--; const p = r.path[i]; return { T: (i - r.i) * DT, x: p[0], z: p[2] }; }
  /** Salto a rimbalzo possibile adesso: quanto caricare sulle gambe prima di staccare, e dove andare. */
  board(p) {
    if (!this.rb || this.rb.in) return null; const v = this.leap(p), tf = .25, w = this.when(this.reach(p) + v * tf - G * tf * tf / 2 - .03); if (!w) return null; const d = hyp(w.x - p.x, w.z - p.z), ld = w.T - tf; return { v, tf, d, ld, x: w.x, z: w.z, ok: d < .55 + 2.3 * (Math.max(ld, .08) + tf) && ld > -.16 && ld < (p.user ? [.55, .46, .36, .28][this.cfg.diff] : .30) };
  }
  leap(p) { return lerp(3.1, 3.75, Math.max(p.r.blk, p.r.reb)) * (.85 + .15 * p.st); }
  phaseStep() {
    const b = this.ball;
    if (this.phase === 'tip') {
      const J = this.players.filter(p => p.tip); if (this.pt > 1.0 && !this.tossed) { this.tossed = true; this.emit('whistle'); b.st = 'toss'; b.vy = 6.1; b.y = 1.7; }
      if (this.tossed) { b.vy -= G * DT; b.y += b.vy * DT; if (b.vy < .9 && !J[0].y && !this.tipJ) { this.tipJ = true; J.forEach(p => { p.act = { n: 'jump', t: 0, d: .8, kind: 'jump' }; p.vy = 3.5; p.y = .01; }); }
        if (this.tipJ && b.vy < 0 && b.y < 3.12) { const w = this.rnd() < clamp(.5 + (J[0].h - J[1].h) * 2 + (J[0].r.reb - J[1].r.reb) * .5, .2, .8) ? J[0] : J[1]; const m = this.mates(w).sort((x, y) => (y.user ? 1 : 0) - (x.user ? 1 : 0) || y.r.hnd - x.r.hnd)[0]; J.forEach(p => p.tip = false); this.tossed = this.tipJ = false; this.phase = 'live'; this.arrow = w.team ^ 1; b.lastP = w; b.last = w.team; const T = .55; Object.assign(b, { st: 'pass', to: m, T, pt: 0, tried: new Set(this.opps(w).map(q => q.id)), from: w, tx: m.x, tz: m.z, vx: (m.x - b.x) / T, vz: (m.z - b.z) / T, vy: (1.3 - b.y) / T + .5 * G * T }); this.setPoss(w.team, 24, true); this.emit('tip', { team: w.team }); } }
    } else if (this.free) { if (this.phase === 'dead' && this.pt > .7 && !this.user.y && !(this.user.act && this.user.act.kind === 'fin')) this.setFree();
    } else if (this.phase === 'check') { const k = this.ck; if (this.pt > .75 && b.holder === k.d && !k.d.act) this.startPass(k.d, k.a);
    } else if (this.phase === 'dead') {
      if (this.uno && this.pt < 4 && this.players.some(p => p.y > 0 || (p.act && p.act.kind === 'fin'))) this.pt = Math.min(this.pt, 1.1); // si aspetta che chi schiaccia torni a terra
      if (this.toReq && !this.next.cut && this.pt > 1.0) { if (this.pt > 3 || !this.players.some(p => p.y > 0)) this.startTO(this.next); return; } if (this.pt > 1.15 && !this.next.cut) { this.next.cut = 1; this.emit('cut'); }
      if (this.pt > 1.45) { const n = this.next; if (this.uno) this.setupCheck(n.team); else if (n.ft) this.setFT(n.ft, n.n); else this.setupInbound(n); }
    } else if (this.phase === 'made') {
      const I = this.inb; I.t += DT; const p = I.p, dB = hyp(b.x - p.x, b.z - p.z); if (this.toReq && (this.toReq.team === p.team || I.ft) && I.t < 5) { if (I.t > 1.1 && !this.players.some(q => q.y > 0 || (q.act && q.act.kind === 'fin'))) this.startTO({ I: { p, x: I.x, z: I.z } }); return; }
      if ((I.t > .55 && dB < .75 && b.y < 1.6) || I.t > 2.4) { if (dB > 1.4) { b.x = p.x; b.z = p.z; b.y = 1; } this.give(p); p.act = null; I.got = true; this.phase = 'inbound'; this.pt = 0; }
    } else if (this.phase === 'ft') {
      const f = this.ftq; if (f.wait > 0) { f.wait -= DT; if (f.wait <= 0) { Object.assign(b, { vx: 0, vy: 0, vz: 0 }); this.place(f.p, f.p.x, f.p.z, f.p.yaw); b.x = f.p.x; b.y = 1.2; b.z = f.p.z; this.give(f.p); f.p.act = null; this.pt = 0; } }
    } else if (this.phase === 'timeout') this.timeoutStep();
    else if (this.phase === 'break') { if (this.pt > 5) this.nextQuarter(); }
  }
  playerStep(p) {
    const c = p.cmd, b = this.ball, has = b.holder === p, live = this.phase === 'live', D = p.user || !this.user || p.team === this.user.team ? 1 : this.D.speed; let a = p.act;
    if (a) { a.t += DT; if (a.t >= a.d && !(p.y > 0 && (a.kind === 'shot' || a.kind === 'fin' || a.n === 'jump' || a.kind === 'pass'))) { if (has) { p.db = this.grab(p); p.dbt = 0; } if (a.kind === 'move') { this.endMove(p); p.dr = 0; if (a.n === 'spin') p.yaw = wrap(a.yaw0); } p.act = a = null; } } p.dbt = (p.dbt || 0) + DT; if (p.dbt > .25) p.db = null;
    // --- comandi con la palla
    if (has && (live || this.phase === 'ft')) {
      if (this.phase === 'ft') { if (this.ftq.p === p && !a && ((c.shoot && !p.shPrev && this.pt > .35) || this.pt > 10)) { p.act = a = { n: 'ft', kind: 'shot', t: 0, d: 1.2, b0: this.grab(p), held: true, relT: 0, done: false, v0: 0 }; } }
      else {
        // i tasti premuti un attimo prima del tempo restano in attesa: le mosse si legano una all'altra
        if (p.user) { if (c.move) { p.qm = c.move; p.qt = .34; } if (c.shoot && !p.shPrev) { p.sq = .34; p.qt = 0; } p.qt -= DT; p.sq -= DT; if (p.act && p.act.kind !== 'move' && p.act.kind !== 'catch') p.qt = p.sq = 0; }
        if (p.user && p.used && (!a || a.n === 'fake')) { // doppio palleggio: subito con una mossa di palleggio, dopo un avviso se si insiste a ripartire. Nel 3 contro 3 c'e' piu' margine, perche' la levetta serve anche a scegliere a chi passare
          p.cdT = !a && hyp(c.mx, c.mz) > .6 ? (p.cdT || 0) + DT : 0; if (p.cdT > .2 && !p.told) { p.told = true; this.emit('closed', { pid: p.id }); } if (p.qt > 0 || p.cdT > (this.uno || this.free ? .8 : 1.5)) { p.qt = p.cdT = 0; p.dd = true; } }
        const mv = p.user ? (p.qt > 0 ? p.qm : null) : c.move, sh = p.user ? p.sq > 0 : c.shoot && !p.shPrev;
        if (mv && this.startMove(p, mv, c)) { a = p.act; p.qt = 0; }
        else if (c.pass >= 0) { if (this.startPass(p, this.players[c.pass], c.lob)) a = p.act; }
        else if (c.fake && (!a || a.kind === 'catch')) { if (this.uno && !this.clr && p.dribbling) { if (p.user) this.emit('noclear', { pid: p.id }); /* fuori dall'arco non si e' ancora usciti: chiudere qui vorrebbe dire restare bloccati */ } else this.startFake(p), a = p.act; }
        else if (sh) { if (this.startShot(p, c)) { a = p.act; p.sq = 0; } }
      }
    } else if (!has && (live || this.phase === 'made') && !p.y && (!a || a.n === 'contest' || (a.n === 'steal' && a.done))) {
      let up = c.shoot && !p.shPrev; if (!up && p.user && !p.auto && !this.cfg.diff && !a && this.rb) { const r = this.board(p); up = !!r && r.ok && r.d < .5 && r.ld < .08 && r.ld > -.05; } // a Facile, sul cerchio si salta da soli
      if (up) this.startJump(p); else if (c.steal && p.cool <= 0 && this.t - p.rt > .75 && this.holder && this.holder.team !== p.team) { /* la mano piu' vicina alla palla; chi ci prova di continuo perde via via efficacia ed equilibrio */ p.rn = this.t - p.rt < 2.2 ? Math.min(p.rn + 1, 3) : 0; p.rt = this.t; p.act = a = { n: 'steal', t: 0, d: .34 + .05 * p.rn, done: false, side: (b.x - p.x) * Math.cos(p.yaw) - (b.z - p.z) * Math.sin(p.yaw) >= 0 ? 1 : -1 }; p.st = Math.max(0, p.st - .02); this.emit('reach', { pid: p.id }); }
      else if (c.contest && !a) p.act = { n: 'contest', t: 0, d: .5 };
    }
    p.shPrev = c.shoot; a = p.act; if (a && a.t === 0) a.t = DT;
    // --- avanzamento delle azioni
    let ctrl = 1, yawT = null, yawR = 11;
    const hp = this.hoop(p.team), toHoop = Math.atan2(hp.x - p.x, hp.z - p.z);
    if (a) {
      if (a.kind === 'move') {
        const M = MOVES[a.n], u = a.t / a.d; ctrl = 0; const k = 1 / a.d * 1.45 * Math.sin(Math.PI * clamp(u * .92 + .06, 0, 1)) * 1.08; const q = 1 - Math.exp(-13 * DT), e = ss(u, .50, 1), r = 1 - ss(u, .1, .9), im = Math.max(1, hyp(c.mx, c.mz)), vo = lerp(4.1, 4.7, p.r.spd) * .92; // slancio: la corsa di prima entra nella mossa e la mossa esce nella corsa
        p.vx += (lerp(a.dx * k + a.cx * r, c.mx / im * vo, e) - p.vx) * q; p.vz += (lerp(a.dz * k + a.cz * r, c.mz / im * vo, e) - p.vz) * q;
        if (a.n === 'spin') { const e = ss(u, .06, .90); p.yaw = wrap(a.yaw0 + a.h0 * 2 * Math.PI * e); yawR = 0; p.yv = 0; }
        if (a.duel && !a.resolved && u > .46) { a.resolved = true; this.duel(p, a); }
      } else if (a.kind === 'shot') {
        ctrl = 0; const f = Math.exp(-(p.y > 0 ? .8 : 8.5) * DT); p.vx *= f; p.vz *= f; yawT = toHoop; yawR = 16;
        if (a.held && !c.shoot) { a.held = false; a.relT = a.t; if (a.t < SHOT.fakeTap && a.n !== 'ft') { p.act = null; this.startFake(p, a); a = p.act; } }
        if (a.kind === 'shot') {
          if (a.n !== 'ft' && a.t >= SHOT.jump && !a.jumped) { a.jumped = true; p.vy = a.stepb ? 2.75 : 2.95; p.y = .001; a.x0 = p.x; a.z0 = p.z; this.emit('jump', { pid: p.id }); }
          if (!a.done && a.t >= SHOT.max) { if (a.held) a.relT = a.t; a.held = false; }
          if (!a.done && !a.held && a.t >= SHOT.min && a.t >= Math.min(a.relT, SHOT.max)) this.release(p);
        }
      } else if (a.kind === 'fin') this.finishStep(p, a), ctrl = 0, yawT = a.t < a.rel ? toHoop + (a.style === 'rev' && a.t > a.tj - .06 ? Math.PI : 0) : null, yawR = a.style === 'rev' ? 13 : 9;
      else if (a.kind === 'pass') { ctrl = a.air ? 0 : .45; yawT = Math.abs(wrap(a.yawT - p.yaw)) > 1.2 ? a.yawT : null; yawR = 14; if (!a.done && a.t >= PASS_REL) this.throwPass(p); }
      else if (a.n === 'fake') { ctrl = .06; yawT = toHoop; }
      else if (a.n === 'steal') { ctrl = [1, 1, .85, .65][p.rn]; if (!a.done && a.t > .13) { a.done = true; this.trySteal(p); } }
      else if (a.n === 'stag') { ctrl = .10; const k = (1 - a.t / a.d) * 1.9; const q = 1 - Math.exp(-7 * DT); p.vx += (a.dx * k - p.vx) * q; p.vz += (a.dz * k - p.vz) * q; }
      else if (a.n === 'fall') { ctrl = 0; const f = Math.exp(-6 * DT); p.vx *= f; p.vz *= f; }
      else if (a.reb) { ctrl = 0; this.boardStep(p, a); }
      else if (a.n === 'jump') { ctrl = p.y > 0 ? 0 : .2; if (a.t < .12) { const f = Math.exp(-2.4 * DT); p.vx *= f; p.vz *= f; } }
      else if (a.n === 'screen') ctrl = 0, p.vx *= .7, p.vz *= .7; else if (a.n === 'inb' || a.n === 'cele' || a.n === 'sad') { ctrl = 0; p.vx *= .8; p.vz *= .8; }
      else if (a.n === 'contest') ctrl = .8;
    }
    // --- movimento
    const rec = !has && !p.y && (!a || a.n === 'contest' || a.n === 'screen') && this.incoming(p), m = Math.min(1, hyp(c.mx, c.mz)), sp0 = hyp(p.vx, p.vz); p.stance = !!c.stance && !has && (!a || a.n === 'steal'); /* si resta piegati in difesa anche allungando la mano */ p.protect = has && !!c.stance; p.fm = has && !p.act && !p.protect && m < .25 && sp0 < .8 ? Math.min((p.fm || 0) + DT, 3) : 0; /* da quanto sta fermo con la palla scoperta */ p.prk = clamp((p.prk || 0) + (p.protect ? 1 : -1) * DT / .22, 0, 1); if (sp0 > 3.0) p.fwd = true; else if (sp0 < 2.3) p.fwd = false; let sprint = c.spr && m > .3 && p.st > .03 && !p.stance && !p.protect;
    let vm = sprint ? lerp(6.1, 7.4, p.r.spd) : lerp(4.1, 4.7, p.r.spd); if (has) vm *= p.protect ? .52 : sprint ? .90 : .92; if (p.stance) vm = lerp(3.7, 4.5, p.r.def); vm *= (.80 + .20 * Math.min(1, p.st * 2.2)) * D; if (rec && sp0 > 2 && Math.abs(wrap(Math.atan2(p.vx, p.vz) - p.yaw)) > 1.3) vm = Math.min(vm, 4.4); /* girati verso la palla non si corre a tutta */
    if (has && p.used) { if (!p.act && !p.pvt && sp0 < .6) p.pvt = [p.x, p.z]; const q = p.pvt, ox = q ? p.x - q[0] : 0, oz = q ? p.z - q[1] : 0, o = hyp(ox, oz); vm = o > .05 && ox * c.mx + oz * c.mz > 0 ? .6 * clamp(1 - o / .38, 0, 1) : .6; sprint = false; } if (this.phase === 'ft' && this.ftq && this.ftq.p === p) ctrl = 0; if (this.phase === 'tip' || this.phase === 'check') ctrl = 0; if (this.phase === 'ft' && b.st !== 'shot' && this.ftq.wait <= 0) ctrl = 0;
    if (p.y > 0) ctrl = 0;
    if (ctrl > 0) {
      const tx = m > .05 ? c.mx / Math.max(1, hyp(c.mx, c.mz)) * vm : 0, tz = m > .05 ? c.mz / Math.max(1, hyp(c.mx, c.mz)) * vm : 0, ex = tx - p.vx, ez = tz - p.vz, e = hyp(ex, ez), top = (m > .05 ? (sprint ? 16.5 : 20.5) : 18.5) * ctrl, w = e * 10.5 > top ? top / e : 10.5; /* la spinta cresce e cala in un attimo, mai di colpo: si parte e ci si ferma morbidi */ let jx = ex * w - (p.ax || 0), jz = ez * w - (p.az || 0); const jl = hyp(jx, jz), J = 210 * DT; if (jl > J) { jx *= J / jl; jz *= J / jl; } p.ax = (p.ax || 0) + jx; p.az = (p.az || 0) + jz; p.vx += p.ax * DT; p.vz += p.az * DT; if (ctrl < 1) { const l = hyp(p.vx, p.vz), mx = vm * Math.max(ctrl, .12); if (l > mx) { const f = Math.exp(-7 * DT); p.vx *= f; p.vz *= f; } }
    } else p.ax = p.az = 0;
    // vicino alle righe si frena in anticipo: niente muro invisibile
    const own = this.uno && has && live && p.user && !p.auto, ox = own && c.mx * p.x > 0 && Math.abs(c.mx) > .35, oz = own && p.z > 7 && c.mz > .35;
    const kin = a && a.kind === 'fin', wall = !kin && !(this.inb && this.inb.p === p && (this.phase === 'inbound' || this.phase === 'made')), mX = has ? .28 : -.25;
    const zc = (C.HL + this.z0) / 2, zh = (C.HL - this.z0) / 2; let LX = C.HW - mX, LZ = zh - mX; if (this.uno) { /* il limite rientra piano, senza strappi, quando si raccoglie la palla vicino alla riga */ LX = p.wx = ox ? C.HW + .25 : Math.max(LX, (p.wx ?? LX) - 1.2 * DT); LZ = p.wz = oz ? zh + .25 : Math.max(LZ, (p.wz ?? LZ) - 1.2 * DT); }
    if (wall) for (const [n, L, o0] of [['x', LX, 0], ['z', LZ, zc]]) { const s = p[n] < o0 ? -1 : 1, o = p['v' + n] * s, mx = Math.max(0, (L - (p[n] - o0) * s) * 6.5); if (o > mx) p['v' + n] -= s * (o - mx) * (p.y > 0 ? .35 : .55); }
    if (p.y > 0 || p.vy > 0) { if (p.hang > 0) { p.hang -= DT; p.vy = 0; if (a && a.n === 'dunk') p.y += (Math.max(.3, 3.12 - 1.24 * p.h) - p.y) * (1 - Math.exp(-8 * DT)); } else { p.vy -= G * DT; p.y += p.vy * DT; } if (p.y <= 0) { p.y = 0; p.vy = 0; this.emit('land', { pid: p.id }); } }
    if (!(a && a.kind === 'fin' && a.t < a.rel)) { p.x += p.vx * DT; p.z += p.vz * DT; }
    const sp = hyp(p.vx, p.vz); p.st = clamp(p.st + (sprint && sp > 4 ? -.050 : sp > 2.5 ? .018 : .055) * DT * (p.stance ? .4 : 1), 0, 1);
    // limiti del campo
    if (wall) { const X = LX, Z = LZ, pz = p.z - zc; const back = (v, L) => { const o = Math.abs(v) - L; return Math.sign(v) * (o > .14 ? Math.abs(v) - .045 : L); }; if (Math.abs(p.x) > X) { p.x = back(p.x, X); if (p.vx * p.x > 0) p.vx *= .7; } if (Math.abs(pz) > Z) { p.z = zc + back(pz, Z); if (p.vz * pz > 0) p.vz *= .7; } }
    // --- orientamento
    if (rec && hyp(b.x - p.x, b.z - p.z) > .3) { yawT = Math.atan2(b.x - p.x, b.z - p.z); yawR = 15; if (sp > 3.4) { const d = Math.atan2(p.vx, p.vz); yawT = wrap(d + clamp(wrap(yawT - d), -2.2, 2.2)); } /* in piena corsa si riceve di lato, girando le spalle quanto basta */ }
    else if (live && !has && !p.y && b.st === 'loose' && b.y < 1.6 && (!a || a.n === 'contest')) { const d = hyp(b.x - p.x, b.z - p.z); if (d > .15 && d < 1.3) { yawT = Math.atan2(b.x - p.x, b.z - p.z); yawR = 14; } } /* palla vagante a un passo: ci si gira per raccoglierla con le mani */
    if (yawT === null && yawR) {
      const h = this.holder; if (a && (a.kind === 'fin' || a.n === 'inb')) yawT = a.n === 'inb' ? Math.atan2(-p.x * .6, -p.z * .3) : null;
      else if (a && a.n === 'fall') yawT = null; else if (has) { const near = this.dHoop(p) < 10.5; yawT = p.fwd || (!near && sp > .8) ? Math.atan2(p.vx, p.vz) : near ? toHoop : null; yawR = 9; }
      else if (p.stance || (a && (a.n === 'jump' || a.n === 'steal' || a.n === 'contest'))) { const tx = h && h.team !== p.team ? h.x : b.x, tz = h && h.team !== p.team ? h.z : b.z; if (hyp(tx - p.x, tz - p.z) > .25) yawT = Math.atan2(tx - p.x, tz - p.z); yawR = 12; }
      else if (p.fwd) yawT = Math.atan2(p.vx, p.vz); else if (c.look !== undefined) yawT = c.look; else if (hyp(b.x - p.x, b.z - p.z) > .4) { yawT = Math.atan2(b.x - p.x, b.z - p.z); yawR = 6; }
    }
    // il corpo si gira accelerando e frenando, mai di colpo
    { const w = yawT !== null && yawR ? clamp(wrap(yawT - p.yaw) * 12, -yawR, yawR) : 0; p.yv = (p.yv || 0) + clamp(w - (p.yv || 0), -160 * DT, 160 * DT); p.yaw = wrap(p.yaw + p.yv * DT); }
    // --- palleggio
    if (has && !p.act) {
      if (!p.dribbling && !p.used && sp > .55 && (live)) { p.db = this.grab(p); p.dbt = DT; p.dribbling = true; p.dr = .02; }
      if (p.dribbling) { const q = p.dr; p.dr += DT / dribbleShape(p).period; if (q < .5 && p.dr >= .5) this.emit('bounce', { v: 4 + sp * .3, x: p.x, z: p.z }); if (p.dr >= 1) p.dr -= 1; }
    } else if (has && p.act.kind === 'move') { const u = p.act.t / p.act.d; if (!p.act.bn && u > .5) { p.act.bn = 1; this.emit('bounce', { v: 5, x: p.x, z: p.z }); } }
    if (has) { const l = ballLocal(p), o = p.lb; p.lv = o && this.t - p.lbt < .03 ? [(l[0] - o[0]) / DT, (l[1] - o[1]) / DT, (l[2] - o[2]) / DT] : null; p.lb = l; p.lbt = this.t; }
  }
  /** Dove sta la palla adesso rispetto al giocatore, con la sua velocita'. */
  grab(p) { const b = ballLocal(p).slice(), v = p.lv && this.t - (p.lbt || 0) < .03 ? p.lv : null; if (v) { const q = Math.min(1, 6 / (hyp(v[0], v[1], v[2]) || 1)); b.v = [v[0] * q, v[1] * q, v[2] * q]; } return b; }
  /** Raccoglie la palla: se stava palleggiando il palleggio e' chiuso, da qui si passa o si tira (regola del doppio palleggio). */
  close(p) { if (p.dribbling) p.used = true; p.dribbling = false; }
  /** Chiude un cambio di mano, anche se interrotto da un'altra azione dopo il rimbalzo. */
  endMove(p) { const a = p.act; if (a && a.kind === 'move' && MOVES[a.n].swap && a.t / a.d > .5) p.hand = -a.h0; }
  startFake(p) { const was = p.dribbling || p.used; p.act = { n: 'fake', kind: 'fake', t: 0, d: SHOT.fakeD, b0: this.grab(p) }; this.close(p); this.emit('fake', { pid: p.id }); for (const q of this.opps(p)) q.ai.fakeSeen = this.t; return was; }
  startJump(p) {
    const r = this.board(p); p.st = Math.max(0, p.st - .035); if (r && r.ok) { p.act = { n: 'jump', kind: 'jump', t: 0, reb: true, ld: clamp(r.ld, .07, .6), d: 9, up: false }; return; } // rimbalzo: si carica sulle gambe e si stacca per prenderla nel punto piu' alto
    p.act = { n: 'jump', kind: 'jump', t: 0, d: .5, ld: 0, up: true }; p.vy = this.leap(p); p.y = .001; this.emit('jump', { pid: p.id });
  }
  /** Salto a rimbalzo: durante il carico e in volo il corpo va incontro alla palla. */
  boardStep(p, a) {
    const b = this.ball; if (!a.up) { if (b.holder || this.phase !== 'live' || !this.rb) { p.act = null; return; } const r = this.board(p), left = Math.max(0, a.ld - a.t); if (r) { const T = left + r.tf, l = r.d || 1, go = Math.max(0, r.d - .24) / Math.max(T, .12), m = Math.min(go, p.user ? 3.3 : 2.5) / l, q = 1 - Math.exp(-14 * DT); p.vx += ((r.x - p.x) * m - p.vx) * q; p.vz += ((r.z - p.z) * m - p.vz) * q; a.ld = clamp(a.t + r.ld, a.t, a.ld + .05); } if (a.t >= Math.max(a.ld, .07)) { a.up = true; a.t1 = a.t; p.vy = this.leap(p); p.y = .001; this.emit('jump', { pid: p.id }); } }
    else if (p.y <= 0 && a.t > a.t1 + .1) p.act = null;
  }
  finishStep(p, a) {
    const t = a.t; if (t < a.rel) { // la rincorsa curva partendo dalla velocita' che avevo
      const D1 = a.tj, D2 = a.rel - a.tj, H = (A, B, m0, m1, T, D) => { const q = 1 - T; return A * q * q * (1 + 2 * T) + B * T * T * (3 - 2 * T) + m0 * D * T * q * q - m1 * D * T * T * q; }, P = (i) => { const s1 = (a.P1[i] - a.P0[i]) / D1, s2 = (a.P2[i] - a.P1[i]) / D2, m = s1 * .65 + s2 * .35; return t < D1 ? H(a.P0[i], a.P1[i], lerp(a.V0[i], s1, .12), m, t / D1, D1) : H(a.P1[i], a.P2[i], m, s2 * .75, (t - D1) / D2, D2); }; const nx = P(0), nz = P(1); p.vx = clamp((nx - p.x) / DT, -9, 9); p.vz = clamp((nz - p.z) / DT, -9, 9); p.x = nx; p.z = nz;
      if (!a.jumped && t >= a.tj) { a.jumped = true; p.vy = a.vy; p.y = .001; this.emit('jump', { pid: p.id }); if (a.n === 'dunk') this.poster(p, a); }
    } else { if (!a.done) { if (this.holder === p) this.release(p); a.done = true; } const f = Math.exp(-(a.n === 'dunk' && (p.hang > 0 || t < a.rel + .1) ? 20 : t < a.rel + .12 ? 6 : 3) * DT); p.vx *= f; p.vz *= f; }
  }
  duel(p, a) {
    const { q, win, pow, risk } = a.duel, d = hyp(q.x - p.x, q.z - p.z), n = hyp(a.dx, a.dz) || 1; if (q.y > 0) return;
    if (win) {
      const crit = this.rnd() < clamp(.05 + .22 * (p.r.hnd - q.r.def) + (pow > .9 ? .05 : 0) + (p.combo > 1 ? .03 : 0), 0, .2) && d < 1.9;
      q.act = crit ? { n: 'fall', t: 0, d: 1.55 } : { n: 'stag', t: 0, d: .34 + .42 * pow, dx: -a.dx / n, dz: -a.dz / n }; if (crit) this.emit('ankle', { pid: p.id, on: q.id }); else this.emit('beat', { pid: p.id, on: q.id });
    } else if (d < 1.25 && this.rnd() < risk * .22 * (.5 + q.r.stl)) { this.stolen(q, p); }
  }
  stolen(q, p) { q.stats.stl++; p.stats.to++; const l = hyp(q.x - p.x, q.z - p.z) || 1; const clean = this.rnd() < .5; this.emit('steal', { pid: q.id, on: p.id }); this.loose((q.x - p.x) / l * 2.4 + (this.rnd() - .5) * 2, 1.4, (q.z - p.z) / l * 2.4 + (this.rnd() - .5) * 2, q); if (clean) { q.act = null; this.give(q); this.setPoss(q.team, 24); } }
  trySteal(q) {
    const p = this.holder; if (!p || p.team === q.team || p.y > 0) return; const d = hyp(p.x - q.x, p.z - q.z), w = [this.ball.x, this.ball.y, this.ball.z], db = hyp(w[0] - q.x, w[2] - q.z); if (d > 1.65) return;
    const M = p.act && p.act.kind === 'move' ? MOVES[p.act.n] : null; let pr = (q.user ? p.user ? -.04 : .05 : .08) + .22 * q.r.stl - .14 * p.r.hnd + (db < .95 ? .12 : -.05) + (M ? M.risk * .24 - .05 : 0) + (p.protect ? -.11 : 0) + (p.dribbling && this.ball.y < .55 ? .05 : 0) + (p.act && p.act.n === 'fake' ? .05 : 0) + (1 - p.st) * .06 + .18 * clamp(((p.fm || 0) - .8) / 1.2, 0, 1); if (!q.user && p.user) pr *= this.D.steal; if (q.user && this.uno) pr += [.09, .06, .03, 0][this.cfg.diff]; pr /= 1 + .6 * q.rn;
    if (this.rnd() < clamp(pr, .01, .45)) return this.stolen(q, p);
    const behind = Math.cos(p.yaw - Math.atan2(q.x - p.x, q.z - p.z)) < -.3; if (d < 1.25 && this.rnd() < .05 + .07 * q.rn + (behind ? .12 : 0)) { this.addFoul(q); this.emit('foul', { pid: q.id, on: p.id }); const bonus = !this.uno && this.fouls[q.team] >= 5; this.dead(p.team, p.x >= 0 ? 9 : -9, p.z, 'Fallo di ' + q.name, bonus ? { ft: p, n: 2, sub: 'Bonus: due tiri liberi' } : { sub: this.uno ? 'Palla in cima' : undefined, sc: Math.max(this.sc, 14) }); return; }
  }
  /** Uno contro uno: chi difende piantato davanti non si sposta a spallate. Per passare bisogna batterlo con un palleggio o girargli attorno. */
  wall(h, q, dx, dz) { if (this.holder !== h || (h.act && h.act.kind !== 'catch') || q.y > .05 || (q.act && (q.act.n === 'stag' || q.act.n === 'fall'))) return 0; const hp = this.hoop(h.team), l = hyp(hp.x - h.x, hp.z - h.z) || 1, f = (dx * (hp.x - h.x) + dz * (hp.z - h.z)) / l; return f > .35 ? 1 + 7 * clamp((f - .35) / .4, 0, 1) * (q.act && q.act.n === 'steal' ? Math.max(0, .85 - .25 * q.rn) : 1) : 0; }
  /** Un attimo prima dello scontro chi corre si prepara e frena: niente botte a tutta velocita' che cambiano direzione di colpo. */
  brace(a, c, dx, dz, gap, ma, mc) {
    const fly = (p) => p.y > 0 || (p.act && p.act.kind === 'fin'), r = a.vx * dx + a.vz * dz - (c.vx * dx + c.vz * dz), cap = 2.9 + gap * 8.5; if (r <= cap || this.phase === 'ft') return; const fa = fly(a), fc = fly(c); if (fa && fc) return;
    const w = Math.min(r - cap, .8), ka = fa ? 0 : fc ? 1 : mc / (ma + mc), kc = 1 - ka; a.vx -= dx * w * ka; a.vz -= dz * w * ka; c.vx += dx * w * kc; c.vz += dz * w * kc;
  }
  /** Dopo un cambio di scena nessuno parte addosso a un altro. */
  spread() {
    const P = this.players, fix = this.ball.holder; for (let k = 0; k < 24; k++) { let go = false; for (let i = 0; i < P.length - 1; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], c = P[j]; let dx = c.x - a.x, dz = c.z - a.z, d = hyp(dx, dz); if (d >= .95) continue; go = true; if (d < 1e-3) { dx = Math.cos(i * 2 + j); dz = Math.sin(i * 2 + j); d = 1e-3; } else { dx /= d; dz /= d; } const o = .95 - d + .01, ka = a === fix ? 0 : c === fix ? 1 : .5; a.x -= dx * o * ka; a.z -= dz * o * ka; c.x += dx * o * (1 - ka); c.z += dz * o * (1 - ka); } if (!go) break; }
  }
  /** Contatti: i corpi si frenano a vicenda in pochi istanti (mai in un colpo solo) e non si attraversano. */
  collide() {
    const P = this.players, R = .60, fin = (p) => p.act && p.act.kind === 'fin' && p.act.t < p.act.rel, mass = (p) => (p.act && p.act.n === 'screen' ? 12 : p.act && p.act.kind === 'fin' ? 6 : p.act && (p.act.n === 'stag' || p.act.n === 'fall') ? .35 : p.stance ? 2.2 : 1) * (.8 + .5 * (p.r.str ?? .5)) * (this.holder === p ? .9 : 1);
    for (let i = 0; i < P.length - 1; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], c = P[j]; let dx = c.x - a.x, dz = c.z - a.z, d = hyp(dx, dz); if (d >= R) { if (d < R + .55) this.brace(a, c, dx / d, dz / d, d - R, mass(a), mass(c)); continue; } if (d < 1e-3) { dx = Math.cos(i * 2 + j); dz = Math.sin(i * 2 + j); d = 1; } else { dx /= d; dz /= d; }
      const fa = fin(a), fc = fin(c); let ma = mass(a), mc = mass(c); if (this.uno && this.phase === 'live') { const w = this.wall(a, c, dx, dz) - this.wall(c, a, -dx, -dz); if (w > 0) mc *= w; else if (w < 0) ma *= -w; } if ((this.ball.st === 'shot' || this.rb) && a.team !== c.team && !a.y && !c.y) { /* taglia fuori: chi sta fra l'avversario e il canestro tiene la posizione */ const Z = this.ball.z > 0 ? C.HOOP : -C.HOOP, da = hyp(a.x, a.z - Z), dc = hyp(c.x, c.z - Z); if (da < dc - .25) ma *= 2.4; else if (dc < da - .25) mc *= 2.4; } if (fa && !fc) ma = 1e6; else if (fc && !fa) mc = 1e6; const ka = mc / (ma + mc), kc = ma / (ma + mc), deep = R - Math.min(d, R), o = Math.min(deep * (deep > .16 ? .5 : .28), .06);
      if (!fa) { a.x -= dx * o * ka; a.z -= dz * o * ka; } if (!fc) { c.x += dx * o * kc; c.z += dz * o * kc; }
      const r = a.vx * dx + a.vz * dz - (c.vx * dx + c.vz * dz); if (r > 0) { const w = Math.min(r * clamp(.13 + deep * 3.6, 0, 1), 1.9); a.vx -= dx * w * ka; a.vz -= dz * w * ka; c.vx += dx * w * kc; c.vz += dz * w * kc; }
      { const key = i * 8 + j, L = this.bump ||= {}; if (r > 2.4 && this.t - (L[key] ?? -9) > .6) { L[key] = this.t; this.emit('contact', { a: a.id, b: c.id, v: r, foe: a.team !== c.team, x: a.x + dx * d / 2, z: a.z + dz * d / 2, dx, dz }); } }
      // fallo sul tiro
      const h = this.holder || (this.ball.shot && this.ball.shot.t < .15 ? this.ball.shot.p : null); if (h && (h === a || h === c)) { const q = h === a ? c : a, s = h.act; if (q.team !== h.team && s && (s.kind === 'shot' || s.kind === 'fin') && s.n !== 'ft' && !s.fchk && q.y > .05 && s.t > .2) { s.fchk = true; const v = hyp(q.vx, q.vz); if (this.rnd() < .13 + .07 * clamp(v - .5, 0, 3)) this.shootingFoul(q, h); } }
    }
  }
  ballStep() {
    const b = this.ball, h = b.holder; if (h) {
      const w = toWorld(h, ballLocal(h)); b.vx = (w[0] - b.x) / DT; b.vy = (w[1] - b.y) / DT; b.vz = (w[2] - b.z) / DT; b.x = w[0]; b.y = w[1]; b.z = w[2];
      // stoppata mentre la palla e' ancora in mano
      const a = h.act; if (a && ((a.kind === 'shot' && a.t > .45 && a.n !== 'ft') || (a.kind === 'fin' && a.t > a.tj + .10))) this.blockCheck(h, a); return;
    }
    if (b.st === 'dead' || b.st === 'toss') return;
    if (b.st === 'pass' && b.to && b.to.user && b.pt < b.T) { /* chi e' comandato da una persona puo' cambiare direzione a palla in volo: il passaggio lo accompagna un poco, come fa un compagno che legge il movimento */
      const q = b.to, r = Math.max(b.T - b.pt, .10), l = Math.min(r, .35), rx = clamp(q.x + q.vx * l, -C.HW + .2, C.HW - .2), rz = q.z + q.vz * l, D = hyp(b.x - rx, b.z - rz) || 1, o = Math.min(MANI, D * .4) / D, ex = (rx + (b.x - rx) * o - b.x) / r - b.vx, ez = (rz + (b.z - rz) * o - b.z) / r - b.vz, e = hyp(ex, ez), k = Math.min(1, 9 * DT / (e || 1)); b.vx += ex * k; b.vz += ez * k; }
    const ev = (t, v) => { if (t === 'rim' || t === 'board') { if (b.shot) b.shot.hit = true; b.rimT = this.t; } this.emit(t, { v, x: b.x, z: b.z }); if (t === 'bounce') b.floor = this.t; if (t === 'fans' || t === 'steel' || t === 'fence') b.out = true; /* sostegno, tavolo, pubblico e recinzione sono fuori campo: anche se la palla rimbalza dentro, e' uscita */ }; let sc = 0;
    for (let i = 0; i < SUB; i++) sc = stepBall(b, DT / SUB, ev) || sc; this.bodies(b);
    if (sc) this.scored(sc);
    if (b.shot) { b.shot.t += DT; if (b.shot.t < .22 && !b.shot.ft && b.shot.type !== 'dunk') this.blockCheck(b.shot.p, b.shot); }
  }
  /** La palla libera rimbalza sui corpi invece di attraversarli; un passaggio addosso a un avversario viene deviato. */
  bodies(b) {
    if (b.st !== 'loose' && b.st !== 'pass' && !(b.st === 'shot' && b.shot && b.shot.t > .25)) return;
    for (const q of this.players) {
      if (q.act && q.act.n === 'fall') continue; const dx = b.x - q.x, dz = b.z - q.z, d = hyp(dx, dz), R = .17 + BALL_R; if (d >= R || d < 1e-4 || b.y < q.y + .05 || b.y > q.y + q.h + BALL_R * .7) continue; if (b.st === 'pass' && (q === b.from || b.pt < .06)) continue;
      const top = b.y - q.y - q.h * .94, nx = dx / d, nz = dz / d; if (top > 0 && b.vy < 0) { b.vy *= -.45; b.vx += nx * 1.2; b.vz += nz * 1.2; b.y = q.y + q.h + BALL_R * .72; this.emit('body', { v: 2, x: b.x, z: b.z }); continue; } // sulla testa
      const vn = (b.vx - q.vx) * nx + (b.vz - q.vz) * nz; b.x = q.x + nx * R; b.z = q.z + nz * R; if (vn < 0) { b.vx -= vn * 1.35 * nx; b.vz -= vn * 1.35 * nz; b.vy *= .8; if (vn < -1) this.emit('body', { v: -vn, x: b.x, z: b.z }); if (b.st === 'pass') { b.st = 'loose'; q.cool = Math.max(q.cool, .22); this.emit('deflect'); } if (b.st !== 'shot') { b.last = q.team; b.lastP = q; } }
    }
  }
  blockCheck(p, s) {
    const b = this.ball; s.tried ||= new Set(); for (const q of this.opps(p)) {
      if (q.y < .05 || s.tried.has(q.id)) continue; const f = [Math.sin(q.yaw), Math.cos(q.yaw)], hx = q.x + f[0] * .32, hz = q.z + f[1] * .32, d = hyp(b.x - hx, b.z - hz); const top = this.reach(q) + .10;
      if (d < .42 && b.y < top && b.y > q.y + q.h * .85) {
        s.tried.add(q.id); const pr = s.n === 'dunk' || s.type === 'dunk' ? .05 + .12 * q.r.blk : (s.n === 'layup' || s.type === 'layup' ? .10 : .04) + .30 * q.r.blk + (q.user ? .22 : 0); if (this.rnd() < pr) {
          q.stats.blk++; p.stats.fga++; if (isThree(p.x, p.z, this.dir(p.team)) && s.n !== 'layup') p.stats.tpa++; if (p.act) { p.act.done = true; if (p.act.kind === 'shot') p.act.held = false; } this.emit('block', { pid: q.id, on: p.id }); b.holder = null; p.dribbling = false; b.st = 'loose'; b.shot = null; b.last = q.team; b.lastP = q; b.blk = this.t; const k = 3 + this.rnd() * 3; b.vx = f[0] * k + (this.rnd() - .5) * 3; b.vz = f[1] * k + (this.rnd() - .5) * 3; b.vy = .5 + this.rnd() * 2; p.cool = .35; return true;
        }
      }
    }
  }
  scored(s) {
    const b = this.ball, sh = b.shot; if (this.phase !== 'live' && this.phase !== 'ft') return; const team = this.uno ? (sh ? sh.team : this.poss) : this.dir(0) === s ? 0 : 1; this.emit('swish', { x: 0, z: s * C.HOOP, clean: sh && !sh.hit }); let pts = 2, p = sh ? sh.p : this.players.find(q => q.team === team && q === b.lastP) || this.players.find(q => q.team === team);
    if (sh && sh.ft) { this.score[team]++; p.stats.pts++; p.stats.ftm++; p.stats.fta++; this.emit('score', { team, pts: 1, pid: p.id, ft: true }); sh.res = true; return; }
    if (this.uno) pts = sh && sh.three ? 2 : 1; else if (sh && sh.three) pts = 3; this.score[team] += pts; p.stats.pts += pts; p.stats.fgm++; p.stats.fga++; if (sh && sh.three) { p.stats.tpm++; p.stats.tpa++; }
    if (this.assist.p && this.assist.p !== p && this.assist.p.team === team && this.assist.to === p && this.t - this.assist.t < 5) { this.assist.p.stats.ast++; }
    this.emit('score', { team, pts, three: !!(sh && sh.three), pid: p.id, kind: sh ? sh.type : 'tap', style: sh && sh.style, clean: sh && !sh.hit, foul: !!(sh && sh.foul), ast: this.assist.p && this.assist.to === p && this.t - this.assist.t < 5 ? this.assist.p.id : -1 }); this.assist = { p: null, t: -9 }; { const R = this.run; if (R.t === team) R.n += pts; else this.run = { t: team, n: pts }; const v = team ^ 1; if (this.run.n >= 7 && this.to[v] > 0 && !this.toReq && (v || !this.user) && this.rnd() < .6) { this.askTO(v); this.run.n = 0; } } // chi subisce un parziale si ferma a ragionare
    const win = this.cfg.mode === 'punti' && this.score[team] >= this.cfg.target; const foul = sh && sh.foul; b.shot = null; b.st = 'loose'; if (win) return this.finish();
    if (this.uno) { if (this.score[team] >= this.cfg.target && this.score[team] - this.score[team ^ 1] >= 2) return this.finish(); if (foul) this.emit('msg', { text: 'Canestro e fallo!', team }); this.phase = 'dead'; this.pt = 0; this.next = { team }; return; } // chi segna tiene palla
    if (this.clock <= 0 && this.cfg.mode === 'quarti') return;
    if (foul) { this.dead(team, 0, 0, 'Canestro e fallo!', { ft: p, n: 1, sub: 'Tiro libero aggiuntivo' }); return; }
    // rimessa dal fondo
    if (this.free) { this.phase = 'dead'; this.pt = 0; return; }
    const T = team ^ 1, P = this.players.filter(q => q.team === T && !q.user), hz = s * C.HOOP; const inb = P.sort((a, c) => hyp(a.x, a.z - hz) - hyp(c.x, c.z - hz))[0]; this.phase = 'made'; this.pt = 0; this.setPoss(T, 24, true); this.inb = { p: inb, got: false, x: 1.5 * (this.rnd() < .5 ? 1 : -1), z: s * (C.HL + .45), t: 0, made: true };
  }
  missDone(sh) { // tiro sbagliato: statistiche ed eventuale fallo
    if (sh.res) return; sh.res = true; const p = sh.p; if (sh.ft) { p.stats.fta++; return; } if (sh.foul && this.uno) { this.dead(p.team, 0, 0, 'Fallo sul tiro', { sub: 'Palla in cima' }); return; } if (sh.foul) { this.dead(p.team, 0, 0, 'Fallo sul tiro di ' + sh.foul.by.name, { ft: p, n: sh.three ? 3 : 2, sub: sh.three ? 'Tre tiri liberi' : 'Due tiri liberi' }); return; } p.stats.fga++; if (sh.three) p.stats.tpa++; this.emit('miss', { pid: p.id, team: p.team, air: !sh.hit });
  }
  rules() {
    const b = this.ball, P = this.players, live = this.phase === 'live', h = b.holder; if (this.free) { this.sc = 24; this.lt = b.st === 'loose' ? (this.lt || 0) + DT : 0; if (this.lt > 2.4 && this.phase === 'live') { this.lt = 0; this.phase = 'dead'; this.pt = .5; } }
    if (live && h && h.dd) { h.dd = false; h.stats.to++; if (this.uno || this.free) this.emit('whistle'); if (this.free) this.emit('msg', { text: 'Doppio palleggio', sub: 'Si ricomincia', team: h.team }); this.dead(h.team ^ 1, h.x >= 0 ? 9 : -9, h.z, 'Doppio palleggio'); return; }
    if (live || (this.phase === 'inbound' && this.inb.got)) {
      if (this.cfg.mode === 'quarti' && live) { const q = this.clock; this.clock = Math.max(0, this.clock - DT); if (q > 0 && this.clock === 0) this.emit('buzzer'); }
      if ((this.cfg.mode === 'punti' || this.uno) && live) this.clock += DT;
      if (this.uno) { if (live) this.sc = Math.max(.01, this.sc - DT); if (live && h && !this.clr && isThree(h.x, h.z, 1)) { this.clr = true; this.emit('cleared', { pid: h.id }); }
        if (live && h && !h.y && !(h.act && h.act.kind === 'fin')) {
          if (h.user && this.t - h.gt > .35 && (Math.abs(h.x) > C.HW - .08 || h.z > C.HL - .08)) { h.stats.to++; this.dead(h.team ^ 1, 0, 0, 'Piede fuori'); return; }
          this.hc = h.used && !(h.act && h.act.kind === 'shot') ? (this.hc || 0) + DT : 0; if (this.hc > 5) { h.stats.to++; this.emit('whistle'); this.dead(h.team ^ 1, 0, 0, 'Cinque secondi'); return; } } }
      else if (live && h) { const q = this.sc; this.sc -= DT; if (this.sc <= 0 && !(h.act && h.act.done)) { this.sc = 24; h.stats.to++; this.emit('buzzer', { short: 1 }); this.dead(h.team ^ 1, 9, h.z, 'Infrazione di 24 secondi'); return; } if (Math.ceil(q) !== Math.ceil(this.sc) && this.sc < 5) this.emit('tick'); }
      else if (live && b.st !== 'shot') this.sc = Math.max(.01, this.sc - DT);
    }
    if (live && this.cfg.mode === 'quarti' && this.clock <= 0 && b.st !== 'shot' && !(h && h.act && h.act.kind === 'fin' && h.act.jumped)) return this.endQuarter();
    if (!live && this.phase !== 'ft') { if (this.phase === 'inbound') this.inboundStep(); return; }
    // tiro libero: esito
    if (this.phase === 'ft') { const f = this.ftq, s = b.shot; if (b.st === 'shot' && s && s.ft) { const done = s.res || (s.t > .5 && b.y < C.RIM_Y - .15 && b.vy < 0); if (done || s.t > 3) { if (!s.res) this.missDone(s); const mk = s.made && s.res && this.ev; f.i++; if (f.i >= f.n) { b.shot = null; b.st = 'loose'; if (this.wentIn) { } this.phase = 'live'; if (s.made) this.afterFT(f.p.team); if (this.cfg.mode === 'punti' && this.score[f.p.team] >= this.cfg.target) this.finish(); } else { b.shot = null; b.st = 'loose'; f.wait = 1.1; if (this.cfg.mode === 'punti' && this.score[f.p.team] >= this.cfg.target) this.finish(); } } else if (f.i === f.n - 1 && s.t > .55) { /* i giocatori possono entrare in area */ } } return; }
    // passaggio in volo
    if (b.st === 'pass') {
      b.pt += DT; const to = b.to;
      for (const q of P) { if (q === b.from || q.act && (q.act.n === 'fall')) continue; const d = hyp(b.x - q.x, b.z - q.z); if (q === to) { if (this.hands(q, b.pt > b.T - .05 ? .88 : .70)) { this.caught(q); return; } } /* si prende solo con le mani davanti: altrimenti la palla sbatte sul corpo */ else if (q.team !== b.last) { if (!b.tried.has(q.id) && b.pt > .05 && b.y < this.reach(q) - .05 && this.hands(q, .62, 1.6)) { b.tried.add(q.id); const k = this.rnd(), pr = .14 + .46 * q.r.stl; if (k < pr) { q.stats.stl++; b.from.stats.to++; this.emit('steal', { pid: q.id, on: b.from.id, pass: true }); this.give(q); this.setPoss(q.team, 24); return; } if (k < pr + .06) { b.vx *= -.2; b.vz *= -.2; b.vy = 1.5; b.st = 'loose'; b.last = q.team; b.lastP = q; this.emit('deflect'); return; } } } else if (b.pt > .2 && this.hands(q, .5)) { this.caught(q); return; } }
      if (b.pt > b.T + .28) b.st = 'loose';
    }
    // tiro finito male
    if (b.st === 'shot' && b.shot) { const s = b.shot; if ((s.t > .4 && b.y < 2.55 && b.vy < 0) || (b.floor === this.t)) { this.missDone(s); if (this.phase !== 'live') return; s.over = true; b.shot = null; b.st = 'loose'; b.reb = this.t; } else if (s.hit && b.y < 3.6 && b.vy < 0 && !s.made) { this.tryGrab(true); if (b.holder) return; } }
    if (b.st === 'loose') { this.tryGrab(false); if (b.holder) return; }
    // fuori
    if (!b.holder && b.st !== 'dead' && (b.out || (b.y <= BALL_R + .02 && (Math.abs(b.x) > C.HW + BALL_R * .3 || b.z > C.HL + BALL_R * .3 || b.z < this.z0 - BALL_R * .3)) || Math.abs(b.x) > C.HW + 3 || b.z > C.HL + 3 || b.z < this.z0 - 3)) { if (b.shot) { this.missDone(b.shot); if (this.phase !== 'live') return; } const T = b.last ^ 1; if (b.lastP && b.lastP.team === this.poss && !b.reb) b.lastP.stats.to++; this.dead(T, b.x >= 0 ? 9 : -9, b.z, 'Palla fuori', { sc: T === this.poss ? Math.max(this.sc, 1) : 24 }); }
  }
  afterFT(team) { const s = this.dir(team), T = team ^ 1, P = this.players.filter(q => q.team === T && !q.user), hz = s * C.HOOP; const inb = P.sort((a, c) => hyp(a.x, a.z - hz) - hyp(c.x, c.z - hz))[0]; this.phase = 'made'; this.pt = 0; this.setPoss(T, 24, true); this.inb = { p: inb, got: false, x: 1.5, z: s * (C.HL + .45), t: 0, made: true, ft: true }; }
  caught(q) { const b = this.ball, f = b.from, same = f.team === q.team; this.give(q); if (same) { this.assist = { p: f, to: q, t: this.t }; if (this.poss !== q.team) this.setPoss(q.team, 24); } else this.setPoss(q.team, 24); this.emit('catch', { pid: q.id }); }
  tryGrab(rim) {
    const b = this.ball; let best = null, bs = 1e9; for (const q of this.players) {
      if (rim && this.rb && this.rb.in) return; /* sta entrando: non si tocca */ if (q.cool > 0 || (this.uno && (Math.abs(q.x) > C.HW - .02 || q.z > C.HL - .02)) || (q.act && (q.act.n === 'fall' || q.act.kind === 'fin' && !q.act.done)) || (rim && q.y < .05)) continue; const d = hyp(b.x - q.x, b.z - q.z), me = q.user, jr = q.act && q.act.reb && q.y > 0, R = (q.act && q.act.n === 'stag' ? .4 : jr ? .70 : q.y > 0 ? .62 : .58) + (me ? [.14, .10, .05, 0][this.cfg.diff] * (this.poss === q.team ? .4 : 1) : 0); if (d > R || b.y > this.reach(q) + .06 || b.y < q.y - .1) continue; const v = hyp(b.vx, b.vz); if (v > 10) continue; const s = d - q.r.reb * .15 - q.y * .3 + this.rnd() * .25 - (me ? [.25, .15, .06, 0][this.cfg.diff] * (this.poss === q.team ? .4 : 1) : 0); if (s < bs) { bs = s; best = q; }
    }
    if (!best) return; const q = best; const foe = this.nearest(q, this.opps(q)).d; if (this.rnd() < (foe < 1.15 ? .20 : .05) * (q.user ? .5 : 1)) { q.cool = .12; /* a contatto la palla puo' sfuggire, da soli quasi mai */ if (b.y > 1.5) { b.vx += (this.rnd() - .5) * 2.4; b.vz += (this.rnd() - .5) * 2.4; b.vy = Math.abs(b.vy) * .5 + 1; b.last = q.team; b.lastP = q; } return; }
    const s = b.shot; if (s && !s.res) { this.missDone(s); if (this.phase !== 'live') return; } const reb = b.reb && this.t - b.reb < 4 || rim, off = q.team === this.poss; if (reb) { q.stats.reb++; this.emit('rebound', { pid: q.id, off }); } b.reb = 0; const air = q.y > 0; this.give(q); if (air) { const tl = (q.vy + Math.sqrt(q.vy * q.vy + 2 * G * q.y)) / G; q.act = { n: 'catch', t: 0, d: tl + .16, tl, kind: 'catch', b0: q.act.b0 }; } else if (q.act.b0[1] > 1.7) q.act.d = .36; else if (q.act.b0[1] < .7) { q.act.low = true; q.act.d = .30; } if (off) this.sc = Math.max(this.sc, 14); this.setPoss(q.team, 24);
  }
  inboundStep() {
    const I = this.inb, p = I.p, b = this.ball; if (b.holder !== p) return; I.t += DT; const d = hyp(p.x - I.x, p.z - I.z);
    if (I.made && d > .3 && !p.act) { if (this.pt > 2.2 && Math.abs(p.z) > C.HL + .12) { I.x = p.x; I.z = p.z; } else if (this.pt < 5) return; } if (I.made && !(p.act && p.act.n === 'inb') && !(p.act && p.act.n === 'pass')) { p.act = { n: 'inb', t: 0, d: 99, kind: 'hold' }; this.pt = Math.max(this.pt, 0); I.ready = this.t; if (hyp(p.x - I.x, p.z - I.z) > .3) this.place2(p, I.x, I.z); }
    if (p.act && p.act.n === 'inb' && p.act.t > .75) {
      let best = null, s = -1e9; for (const q of this.mates(p)) { const dd = hyp(q.x - p.x, q.z - p.z), g = this.nearest(q, this.opps(q)).d; let v = Math.min(g, 2.5) * 1.2 - Math.abs(dd - 4) * .22 + (q.user ? 1.8 : 0) + q.r.hnd; if (dd > 12) v -= 3; if (q.user && q.cmd && q.cmd.call) v += 5; if (v > s) { s = v; best = q; } }
      if (s > 1.2 || p.act.t > 2.6) { p.act.b0 = null; this.startPass(p, best); }
    }
  }
  place2(p, x, z) { p.x = x; p.z = z; p.vx = p.vz = 0; }
}
