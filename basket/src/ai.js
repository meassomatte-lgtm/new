// Cervello dei bot: attacco con spaziature, tagli, blocchi e scarichi; difesa a uomo con aiuto.
import { COURT as C, SHOT, clamp, lerp, hyp, ss, isThree, MOVES } from './moves.js';

const SPOTS = [[0, 8.0], [-5.6, 5.4], [5.6, 5.4], [-6.85, .5], [6.85, .5], [-2.5, 4.3], [2.5, 4.3], [-2.4, .9], [2.4, .9]];   // [x, distanza dal canestro lungo z]
const cmd0 = () => ({ mx: 0, mz: 0, spr: false, stance: false, shoot: false, fake: false, pass: -1, move: null, steal: false, screen: false, contest: false });

function go(c, p, x, z, o = {}) {   // vai verso un punto rallentando all'arrivo
  const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz), stop = o.stop ?? .18; if (d < stop) return d; const k = o.full ? 1 : clamp(d / (o.slow ?? 1.1), .22, 1); c.mx = dx / d * k; c.mz = dz / d * k; c.spr = !!o.spr && d > (o.sprD ?? 1.6); return d;
}
/** Quanto e' libera la linea tra due punti rispetto agli avversari (metri). */
function lane(S, x0, z0, x1, z1, opp, from = .1) { let m = 9; const dx = x1 - x0, dz = z1 - z0, l = dx * dx + dz * dz || 1; for (const q of opp) { const u = clamp(((q.x - x0) * dx + (q.z - z0) * dz) / l, 0, 1); if (u < from) continue; m = Math.min(m, hyp(x0 + dx * u - q.x, z0 + dz * u - q.z)); } return m; }

export function think(S, p, dt) {
  const c = cmd0(), b = S.ball, A = p.ai, h = b.holder; A.t -= dt;
  if (S.phase === 'ft') return ftThink(S, p, c);
  if (S.phase === 'over' || S.phase === 'tip' || S.phase === 'dead' || S.phase === 'break') return c;
  if (S.inb && S.inb.p === p && (S.phase === 'made' || S.phase === 'inbound')) {
    if (S.phase === 'made') { if (S.inb.t > .5) go(c, p, clamp(b.x, -3, 3), b.z, { spr: true, stop: .3 }); } else if (S.inb.made) go(c, p, S.inb.x, S.inb.z, { slow: .7, stop: .12, spr: true }); return c;
  }
  // --- palla vagante, passaggio in arrivo, rimbalzo
  if (b.st === 'pass') { if (b.to === p) { const T = Math.max(.05, b.T - b.pt), tx = b.x + b.vx * T, tz = b.z + b.vz * T; go(c, p, tx, tz, { full: true, stop: .12, spr: hyp(tx - p.x, tz - p.z) > 1.5 }); c.look = Math.atan2(b.x - p.x, b.z - p.z); return c; } }
  if (S.phase === 'live' && (b.st === 'loose' || (b.st === 'shot' && b.shot && (b.shot.t > .30)))) return loose(S, p, c);
  const off = S.poss === p.team;
  if (h === p) return handler(S, p, c, dt);
  if (off) return offBall(S, p, c, dt);
  return defend(S, p, c, dt);
}

function ftThink(S, p, c) {
  const f = S.ftq, b = S.ball; if (f.p === p) { if (b.holder === p) { if (S.pt > 1.1) { const a = p.act; if (!a) { c.shoot = true; p.ai.rel = SHOT.rel + (S.rnd() + S.rnd() - 1) * lerp(.17, .05, p.r.ft ?? .7); } else if (a.n === 'ft') c.shoot = a.t < p.ai.rel; } } return c; }
  if (b.st === 'shot' && f.i === f.n - 1 && b.shot && b.shot.t > .75 && Math.abs(p.z) > C.HL - 6.4) return loose(S, p, c); return c;
}

function loose(S, p, c) {
  const b = S.ball, dirS = b.z > 0 ? 1 : -1; let tx = b.x, tz = b.z, inAir = b.y > 1.2 || b.vy > 1;
  if (b.st === 'shot') { // stima dove cade un eventuale rimbalzo
    const s = b.shot, hz = S.dir(s.team) * C.HOOP; if (!s.hit) { const sx = s.x, r = Math.min(2.6, 1.1 + s.d * .16); const ang = Math.atan2(-sx, hz - s.z); tx = Math.sin(ang) * r * .8; tz = hz - S.dir(s.team) * .2 + Math.cos(ang) * r * .55 * 0 - S.dir(s.team) * r * .55; } else { const T = fall(b, 2.4); tx = b.x + b.vx * T; tz = b.z + b.vz * T; }
    // taglia fuori
    if (!s.hit) { const mine = S.opps(p).map(q => [hyp(q.x - p.x, q.z - p.z), q]).sort((x, y) => x[0] - y[0])[0][1]; if (p.team !== s.team && hyp(mine.x - tx, mine.z - tz) < 4.5) { tx = lerp(mine.x, tx, .55); tz = lerp(mine.z, tz, .55); } else if (p.team === s.team && (p.r.reb < .5 || S.dHoop(p) > 7)) { return retreat(S, p, c); } }
  } else if (inAir) { const T = fall(b, 2.2); tx = b.x + b.vx * T; tz = b.z + b.vz * T; } else { tx = b.x + b.vx * .25; tz = b.z + b.vz * .25; }
  tx = clamp(tx, -C.HW, C.HW); tz = clamp(tz, -C.HL, C.HL);
  const me = hyp(tx - p.x, tz - p.z), better = S.players.filter(q => q.team === p.team && q !== p && hyp(tx - q.x, tz - q.z) < me - .3).length;
  if (better >= (inAir ? 2 : 1) && !(S.user && S.user.team === p.team && better === 1 && hyp(tx - S.user.x, tz - S.user.z) < me)) { return S.poss === p.team ? offBall(S, p, c, 0) : retreat(S, p, c); }
  go(c, p, tx, tz, { full: true, spr: true, stop: .12, sprD: 1.2 }); if (inAir && b.vy < 0 && !p.y && me < .75) { const T = fall(b, S.reach(p) + .42); if (T < .36 && T >= 0 && b.y > S.reach(p) - .1) c.shoot = true; } return c;
}
function fall(b, y) { const g = 9.81, d = b.vy * b.vy + 2 * g * (b.y - y); return d <= 0 ? .15 : clamp((b.vy + Math.sqrt(d)) / g, 0, 2); }
function retreat(S, p, c) { const h = S.hoop(p.team ^ 1), s = p.id % 3 - 1; go(c, p, s * 2.6, h.z - Math.sign(h.z) * (4.2 + Math.abs(s)), { spr: true, sprD: 4 }); return c; }

// ------------------------------------------------------------------ attacco con palla
function handler(S, p, c, dt) {
  const A = p.ai, dir = S.dir(p.team), hp = S.hoop(p.team), d = S.dHoop(p), g = S.guard(p), a = p.act, sc = S.sc, late = sc < 5 || (S.cfg.mode === 'quarti' && S.clock < 3.5);
  A.hold = (A.hold || 0) + dt; if (S.phase !== 'live') return c;
  if (a && a.kind === 'shot') { c.shoot = a.t < A.rel; return c; }
  if (a && a.kind === 'fin') { // scarico in extremis
    if (a.t < a.rel - .10 && a.n === 'layup' && !A.dish) { const c1 = S.contest(p); if (c1 > .72 && S.rnd() < .10) { const m = open(S, p)[0]; if (m && m.v > .8) { c.pass = m.q.id; A.dish = 1; } } } return c;
  }
  A.dish = 0; if (a && a.n === 'fake') { if (a.t > .40) A.afterFake = .5; return c; } if (a && (a.kind === 'pass' || a.n === 'stag')) return c;
  const U = S.user, um = U && U.team === p.team && U !== p ? U : null;
  // compagno umano che chiama palla
  if (um && um.cmd && um.cmd.call && A.hold > .25) { const l = lane(S, p.x, p.z, um.x, um.z, S.opps(p)); if (l > .55) { c.pass = um.id; return c; } }
  if (p.used) { if (A.t <= 0 || late) { A.t = .12; const m = open(S, p)[0], sh = S.shotPct(p) * (isThree(p.x, p.z, dir) ? 3 : 2); if (sh > .85 || late || A.hold > 3) return shootNow(S, p, c); if (m && m.v > .35) { c.pass = m.q.id; return c; } } return c; }
  if (a && a.kind === 'move') { // concatena o vai a canestro
    if (a.t / a.d > .78) { if (a.n === 'step' && d < 8.6) return shootNow(S, p, c); const x = drive(S, p, g, hp); c.mx = x[0]; c.mz = x[1]; c.spr = true; A.drive = 1.1; } return c;
  }
  if (Math.abs(p.z - hp.z) > 15.5 || p.z * dir < -1) { // porta palla
    if (um && A.hold > .5 && um.z * dir > p.z * dir - 6 && S.nearest(um, S.opps(um)).d > 1.6 && lane(S, p.x, p.z, um.x, um.z, S.opps(p)) > .8 && S.rnd() < .06) { c.pass = um.id; return c; }
    const tx = clamp(p.x * .7, -3, 3); go(c, p, tx, dir * 4, { full: true, spr: g.d < 3 || S.opps(p).filter(q => q.z * dir > p.z * dir).length < 3 }); avoid(S, p, c, g); if (g.d < 1.3 && S.rnd() < .02) c.move = pick(S, p); return c;
  }
  const att = U && p.team !== U.team ? S.D.att : 1; const think = A.t <= 0; if (think) A.t = (.13 + S.rnd() * .10) * (2 - Math.min(1, att)); if (A.drive > 0) A.drive -= dt;
  const three = isThree(p.x, p.z, dir), pct = S.shotPct(p), ev = pct * (three ? 3 : 2), thr = lerp(.55, 1.06, ss(sc, 1.5, 15)) + (A.hold < .6 && g.d > 1.9 ? -.10 : 0), okD = d < 8.4;
  if (late && d < 12 && (sc < 1.6 || S.clock < 1.5 && S.cfg.mode === 'quarti')) return shootNow(S, p, c);
  if (A.drive > 0) { // penetrazione in corso
    const v = drive(S, p, g, hp); c.mx = v[0]; c.mz = v[1]; c.spr = true;
    if (d < 3.7 && hyp(p.vx, p.vz) > 2.4) { const con = S.contest(p); if (con > .62 && think) { const m = open(S, p)[0]; if (m && m.v > .78 && S.rnd() < .7) { c.pass = m.q.id; return c; } } if (d < 3.3 || con < .4) { c.shoot = true; A.rel = SHOT.rel; return c; } }
    if (d < 1.5) { return shootNow(S, p, c); }
    const help = S.opps(p).filter(q => S.dHoop(q, p.team) < d - .2 && hyp(q.x - p.x, q.z - p.z) < 1.7).length; if (think && help >= 1) { const m = open(S, p)[0]; if (m && m.v > .85) { c.pass = m.q.id; return c; } if (d < 5.5 && help >= 2 && S.rnd() < .25) return shootNow(S, p, c); if (S.rnd() < .16 * p.r.hnd && g.d < 1.4) { c.move = S.rnd() < .4 ? 'spin' : pick(S, p); return c; } if (S.rnd() < .10) A.drive = 0; } return c;
  }
  if (think) {
    if (okD && g.d > (three ? 1.6 - (sc < 7 ? .6 : 0) + (sc > 17 ? .4 : 0) : 1.0) && ev > thr) { return shootNow(S, p, c); }
    const m = open(S, p)[0]; if (m && A.hold > .5 && m.v > Math.max(ev, .72) + (m.q === um ? -.12 : .06) && S.rnd() < (m.q === um ? .75 : .32)) { c.pass = m.q.id; if (S.rnd() < .45) A.cut = 1.5; return c; }
    if (A.hold > 2.6 && m && S.rnd() < .18 && m.v > .35) { c.pass = m.q.id; if (S.rnd() < .5) A.cut = 1.5; return c; }
    const free = lane(S, p.x, p.z, hp.x, hp.z, S.opps(p), .08); if (d < 10.5 && free > .6 && S.rnd() < .6 * att && p.st > .15) { A.drive = 1.4; return c; }
    if (d < 9.6 && g.d < 2.1 && p.st > .18 && S.rnd() < (.17 + .24 * p.r.hnd) * (.4 + .6 * att)) { c.move = pick(S, p, d); return c; }
    if (d < 7.2 && g.d < 1.5 && S.rnd() < .03) { c.fake = true; return c; }
    if (A.hold > 1.5 && S.rnd() < .07 && p.st > .2) A.drive = .9;
    if (!A.sp || S.rnd() < .05) A.sp = [clamp((S.rnd() - .5) * 8, -4.6, 4.6), hp.z - dir * (7.6 + S.rnd() * 1.2)];
  }
  if (A.sp) { go(c, p, A.sp[0], A.sp[1], { slow: 2.5, stop: .5 }); c.mx *= .75; c.mz *= .75; } c.stance = g.d < 1.0 && hyp(c.mx, c.mz) < .3; return c;
}
function avoid(S, p, c, g) { if (g.p && g.d < 1.7) { const dx = p.x - g.p.x, s = Math.abs(dx) > .1 ? Math.sign(dx) : p.hand > 0 ? 1 : -1; c.mx += s * .7; } }
function drive(S, p, g, hp) { // direzione verso il ferro aggirando il difensore
  let dx = hp.x - p.x, dz = hp.z - p.z; const d = hyp(dx, dz) || 1; dx /= d; dz /= d; for (const q of S.opps(p)) { const ex = q.x - p.x, ez = q.z - p.z, e = hyp(ex, ez); if (e > 2.3 || e < .01) continue; const f = (ex * dx + ez * dz) / e; if (f < .1) continue; const side = Math.sign(ex * dz - ez * dx) || 1, k = (2.3 - e) / 2.3 * 1.3; dx += -side * dz * k * .9; dz += side * dx * k * .9; } const l = hyp(dx, dz) || 1; return [dx / l, dz / l];
}
function pick(S, p, d = 8) { const r = S.rnd(), k = p.r.hnd; if (r < .22) return 'front'; if (r < .42) return 'legs'; if (r < .56) return 'low'; if (r < .56 + .16 * k) return 'back'; if (r < .72 + .10 * k) return 'hesi'; if (r < .90 && d < 8) return 'spin'; return d < 8 && d > 4 ? 'step' : 'front'; }
function shootNow(S, p, c) { const A = p.ai, s = isThree(p.x, p.z, S.dir(p.team)) ? p.r.thr : p.r.mid; c.shoot = true; A.rel = clamp(SHOT.rel + (S.rnd() + S.rnd() + S.rnd() - 1.5) * lerp(.30, .13, s), .40, .80); return c; }
/** Compagni ordinati per valore atteso se ricevono ora. */
function open(S, p) {
  const O = S.opps(p); return S.mates(p).map(q => { const l = lane(S, p.x, p.z, q.x, q.z, O), g = S.nearest(q, O).d, th = isThree(q.x, q.z, S.dir(p.team)), d = S.dHoop(q); let v = S.shotPct(q, ss(g, 2.4, .7) * .8) * (th ? 3 : 2); if (d > 9.5) v = .3; if (l < .7) v *= .35; if (g < 1) v *= .8; if (q.act && (q.act.n === 'fall' || q.act.n === 'screen')) v *= .3; if (hyp(q.x - p.x, q.z - p.z) < 1.6) v *= .5; return { q, v }; }).sort((x, y) => y.v - x.v);
}

// ------------------------------------------------------------------ attacco senza palla
function offBall(S, p, c, dt) {
  const A = p.ai, dir = S.dir(p.team), hp = S.hoop(p.team), h = S.holder && S.holder.team === p.team ? S.holder : S.ball.st === 'pass' ? S.ball.to : null, b = S.ball; c.look = Math.atan2(b.x - p.x, b.z - p.z);
  if (S.phase === 'inbound' || S.phase === 'made') { const k = S.mates(p).findIndex(q => q !== S.inb.p) , other = S.mates(p).find(q => q !== S.inb.p), first = !other || other.user ? !other : p.r.hnd >= other.r.hnd; if (first && !(other && other.user)) go(c, p, clamp(S.inb.x * 1.2, -4, 4) + (S.inb.made ? 1.6 : 0) - Math.sign(S.inb.x) * (S.inb.made ? 0 : 3.4), clamp(S.inb.z, -C.HL, C.HL) + dir * (S.inb.made ? 4.2 : 1.2), { slow: 2 }); else go(c, p, (p.id % 2 ? 1 : -1) * 4.6, S.inb.made ? 0 : clamp(S.inb.z + dir * 4, -10, 10), { slow: 2, spr: S.inb.made }); return c; }
  // blocco richiesto dal giocatore
  if (S.screen && S.screen.by === p) {
    const s = S.screen, u = s.for, q = S.guard(u).p; s.t += dt; if (S.holder !== u || s.t > 4.2) { S.screen = null; p.act = p.act && p.act.n === 'screen' ? null : p.act; } else if (!s.set) {
      const l = [Math.cos(u.yaw), -Math.sin(u.yaw)], tx = q.x + l[0] * s.side * .62, tz = q.z + l[1] * s.side * .62; if (go(c, p, tx, tz, { spr: true, stop: .16, slow: .6, sprD: 1.2 }) < .24 && !p.y) { s.set = S.t; p.act = { n: 'screen', t: 0, d: 2.6 }; S.emit('screen', { pid: p.id }); } return c;
    } else { const pass = hyp(u.x - p.x, u.z - p.z), beyond = S.dHoop(u) < S.dHoop(p) - .2; if (S.t - s.set > 2.2 || (S.t - s.set > .35 && (beyond || pass > 2.8))) { p.act = null; S.screen = null; A.cut = 1.9; } return c; }
  }
  if (A.cut > 0) { A.cut -= dt; const far = go(c, p, clamp(p.x * .25, -1, 1), hp.z - dir * .9, { full: true, spr: true, sprD: .8 }); if (far < .9) { A.cut = 0; A.spot = null; } return c; }
  A.spT = (A.spT || 0) - dt; const ref = h || S.ball;
  if (!A.spot || A.spT <= 0) {
    A.spT = 1.6 + S.rnd() * 1.8; let best = null, bs = 1e9; const oth = S.mates(p).filter(q => q !== h); const big = p.r.thr < .45;
    for (const s of SPOTS) { const x = s[0], z = hp.z - dir * s[1]; let v = hyp(x - p.x, z - p.z) * .30; v += 9 / (1 + hyp(x - ref.x, z - ref.z)); for (const q of oth) { const t = q.ai.spot && !q.user ? q.ai.spot : [q.x, q.z]; v += 8 / (.8 + hyp(x - t[0], z - t[1])); } const inside = s[1] < 1.2 && Math.abs(x) < 3 || Math.abs(x) === 2.5; v += inside ? (big ? -1.1 : 2.4) : (big ? 1.0 : 0); v += S.rnd() * 1.6; if (v < bs) { bs = v; best = [x, z]; } } A.spot = best;
    const g = S.nearest(p, S.opps(p)); if (h && g.p && S.dHoop(p) > 4 && hyp(g.p.x - ref.x, g.p.z - ref.z) < hyp(p.x - ref.x, p.z - ref.z) - .9 && S.rnd() < .34) A.cut = 1.4;
  }
  const back = p.z * dir < -1; const far = go(c, p, A.spot[0], A.spot[1], { slow: 1.6, stop: .28, spr: back || hyp(A.spot[0] - p.x, A.spot[1] - p.z) > 5, sprD: 2 }); if (far < 1 && S.nearest(p, S.opps(p)).d > 1.6) c.openHands = true; return c;
}

// ------------------------------------------------------------------ difesa
function assign(S) { // ogni difensore prende l'uomo piu' adatto; si ricalcola a ogni cambio di possesso
  const off = S.players.filter(q => q.team === S.poss), def = S.players.filter(q => q.team !== S.poss); let best = null, bs = 1e9; for (const o of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) { let v = 0; o.forEach((k, i) => { v += Math.abs(def[i].h - off[k].h) * 14 + hyp(def[i].x - off[k].x, def[i].z - off[k].z) * .10; if (def[i].man === off[k]) v -= 2.2; }); if (v < bs) { bs = v; best = o; } } def.forEach((q, i) => q.man = off[best[i]]); S.assignFor = S.poss; S.assignT = S.t;
}
function defend(S, p, c, dt) {
  if (S.assignFor !== S.poss || !p.man || p.man.team === p.team) assign(S);
  const A = p.ai, D = S.user && p.team === S.user.team ? { react: .20, bite: .28, steal: .8, help: .8 } : S.D, m = p.man, team = m.team, hp = S.hoop(team), dir = S.dir(team), h = S.holder && S.holder.team === team ? S.holder : null, b = S.ball;
  const kk = 1 - Math.exp(-dt / Math.max(.03, D.react * .55)); A.seenX = lerp(A.seenX ?? m.x, m.x, kk); A.seenZ = lerp(A.seenZ ?? m.z, m.z, kk); if (hyp(A.seenX - m.x, A.seenZ - m.z) > 4) { A.seenX = m.x; A.seenZ = m.z; }
  const mx = A.seenX + m.vx * .10, mz = A.seenZ + m.vz * .10, dH = hyp(mx - hp.x, mz - hp.z) || 1, on = h === m || (b.st === 'pass' && b.to === m); let tx, tz; c.look = Math.atan2(b.x - p.x, b.z - p.z);
  // aiuto: il portatore ha battuto il suo uomo
  if (h && !on) {
    const g = S.players.find(q => q.team === p.team && q.man === h), dh = S.dHoop(h); const beat = !g || S.dHoop(g, team) > dh + .15 || (g.act && (g.act.n === 'stag' || g.act.n === 'fall'));
    if (beat && dh < 7.5 && dh > .8) { const others = S.players.filter(q => q.team === p.team && q !== g && q !== p); const mine = S.dHoop(p, team) + hyp(p.x - h.x, p.z - h.z) * .3; if (others.every(q => S.dHoop(q, team) + hyp(q.x - h.x, q.z - h.z) * .3 >= mine - .05) && (A.helpT = (A.helpT || 0) + dt) > D.react * .8 && (A.helpOk ??= S.rnd()) < D.help) { const k = clamp(1.5 / dh, .25, .75); tx = lerp(h.x, hp.x, k); tz = lerp(h.z, hp.z, k); go(c, p, tx, tz, { full: true, spr: true, sprD: .9, stop: .15 }); c.stance = hyp(p.x - h.x, p.z - h.z) < 1.4; tryStop(S, p, c, h, D); return c; } } else { A.helpT = 0; A.helpOk = undefined; }
  }
  if (S.phase !== 'live' || (m.z * dir < -.5 && !on)) { // rientro
    const k = S.phase === 'live' ? .35 : .55; tx = lerp(mx, hp.x, k); tz = lerp(mz, hp.z, k); if (S.inb && m === S.inb.p) { tx = 0; tz = hp.z - dir * 7; } if (tz * dir < 1.2) tz = dir * 1.2; go(c, p, tx, tz, { spr: true, sprD: 2.5, slow: 1.4 }); return c;
  }
  if (on) {
    let gap = dH > 10 ? 2.8 : dH > 8.6 ? 1.55 : 1.18; if (m.r.thr < .4 && dH > 6.5) gap += .5; if (m.used) gap = .8; const k = clamp(gap / dH, 0, .85); tx = lerp(mx, hp.x, k); tz = lerp(mz, hp.z, k); const d = hyp(p.x - m.x, p.z - m.z), beaten = S.dHoop(p, team) > S.dHoop(m) + .1; const e = go(c, p, tx, tz, { slow: .5, stop: .08 }); c.stance = !beaten && e < 2.2; if (!c.stance || beaten) { c.spr = e > .8; }
    tryStop(S, p, c, m, D); if (!c.shoot && !c.steal && d < 1.35 && m.act === null && S.rnd() < .0045 * D.steal * (.4 + p.r.stl) && !beaten) c.steal = true; if (!c.shoot && m.act && m.act.kind === 'move' && MOVES[m.act.n].risk > .3 && d < 1.3 && S.rnd() < .010 * D.steal) c.steal = true; return c;
  }
  const dB = hyp(mx - b.x, mz - b.z), k = clamp(.16 + dB * .028, .16, .45); tx = lerp(lerp(mx, hp.x, k), b.x, clamp(dB * .018, 0, .16)); tz = lerp(lerp(mz, hp.z, k), b.z, clamp(dB * .018, 0, .16)); const e = go(c, p, tx, tz, { slow: .9, stop: .15 }); c.spr = e > 2.4; c.stance = e < 1.2 && S.dHoop(m) < 9; tryStop(S, p, c, m, D); return c;
}
function tryStop(S, p, c, m, D) { // contesta e stoppa
  const a = m.act, A = p.ai, d = hyp(p.x - m.x, p.z - m.z); if (!a || p.y > 0) { if (!a) A.sawShot = null; return; }
  if (a.n === 'fake' && A.sawShot !== a) { A.sawShot = a; if (d < 2.0 && S.rnd() < D.bite) { A.jumpAt = S.t + .16 + D.react * .35; } }
  if ((a.kind === 'shot' && a.n !== 'ft') || a.kind === 'fin') { if (A.sawShot !== a) { A.sawShot = a; const near = d < 1.9, w = a.kind === 'fin' ? Math.max(.05, a.rel - .34) : .30; A.jumpAt = near && S.rnd() < (a.kind === 'fin' ? .62 : .42) ? S.t + Math.max(D.react * .6, w - a.t) + S.rnd() * .12 : 0; } if (d > 1.15) { c.mx = (m.x - p.x) / d; c.mz = (m.z - p.z) / d; c.spr = d > 1.8; } else { c.mx = c.mz = 0; } if (d < 2) c.contest = true; }
  if (A.jumpAt && S.t >= A.jumpAt) { A.jumpAt = 0; if (d < 1.9) c.shoot = true; }
}
