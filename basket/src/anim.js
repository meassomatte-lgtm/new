// Dalla simulazione alla posa: passi, corsa, palleggio, tiro, difesa, esultanze.
import * as THREE from 'three';
import { Rig, qEuler } from './rig.js';
import { Gait } from './gait.js';
import { SHOT, MOVES, BALL_R, dribbleShape, clamp, lerp, ss, wrap, hyp } from './moves.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), tmp = V(), tmp2 = V(), tmp3 = V(), V2 = V(), V3 = V(), V2b = V(), V4 = V(), SIDE = { L: 1, R: -1 };
const RIM = .2286;
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
/** Molla a smorzamento critico: raggiunge il bersaglio accelerando e frenando, senza strappi. */
const spr = (o, n, t, w, dt) => { const vn = n + '_', v = o[vn] || 0, e = Math.exp(-w * dt), d = o[n] - t, c = (v + w * d) * dt; o[n] = t + (d + c) * e; o[vn] = (v - w * c) * e; };
const spr3 = (p, v, t, w, dt) => { const e = Math.exp(-w * dt); for (const i of ['x', 'y', 'z']) { const d = p[i] - t[i], c = (v[i] + w * d) * dt; p[i] = t[i] + (d + c) * e; v[i] = (v[i] - w * c) * e; } return p; };
const PER = [[.4, 1.25], [1.5, 1.0], [1.9, .86], [2.4, .765], [3.2, .705], [4.5, .655], [6, .585], [7.6, .525]];
const period = (v) => { for (let i = 1; i < PER.length; i++) if (v < PER[i][0]) { const a = PER[i - 1], b = PER[i]; return lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]), 0, 1)); } return .525; };

export class Animator {
  constructor(ch, id = 0) {
    this.ch = ch; this.rig = new Rig(ch); this.id = id; this.t = id * 1.7; this.ph = id * .37 % 1; this.S = ch.scaleK;
    this.foot = { L: this.mkFoot(), R: this.mkFoot() }; this.init = false; this.warp = -1;
    this.k = { drop: .03, pitch: 0, roll: 0, hyaw: 0, sp: .05, sy: 0, sr: 0, hy: 0, hp: 0, width: .13, air: 0, comp: 0, compV: 0, stag: 0, hx: 0, hz: 0 };
    const H = () => ({ v: V(), out: V(), ov: V(), n: V(0, -1, 0), nv: V(), f: V(0, 0, 1), fv: V(), polev: V(), ow: 0 }); this.h = { L: { ...H(), p: V(.3, .9, .1), w: 0, pole: V(1, 0, -1), curl: .4, roll: 0 }, R: { ...H(), p: V(-.3, .9, .1), w: 0, pole: V(-1, 0, -1), curl: .4, roll: 0 } };
    this.pv = V(); this.acc = V(); this.wasAir = false; this.G = new Gait(); this.gw = 0; this.bk = 0;
  }
  mkFoot() { return { x: 0, z: 0, y: 0, yaw: 0, pitch: 0, sw: false, s: 0, fx: 0, fz: 0, fy: 0, tx: 0, tz: 0, tyaw: 0, idle: false }; }

  /** p: stato del giocatore (interpolato) · ball: {x,y,z} mondo · ctx: {hold, look:[x,y,z], open, stance...} */
  update(dt, p, ball, ctx = {}) {
    dt = Math.min(dt, .05); const S = this.S, k = this.k, P = this.rig.pose, R = this.rig, a = p.act, an = a ? a.n : '', at = a ? a.t : 0, has = !!ctx.has; this.t += dt;
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), reset = !this.init || (p.warp || 0) !== this.warp || hyp(p.x - this.lx, p.z - this.lz) > 1.2; { const e = reset ? 1 : 1 - Math.exp(-20 * dt); this.vx = lerp(this.vx || 0, p.vx, e); this.vz = lerp(this.vz || 0, p.vz, e); } // il passo segue la velocita' con un filo di inerzia: un urto non fa saltare i piedi
    const v = hyp(this.vx, this.vz), vf = this.vx * sy + this.vz * cy, vl = this.vx * cy - this.vz * sy; if (reset) { this.resetFeet(p); this.pv.set(p.vx, 0, p.vz); this.lvy = 0; this.ly = p.y; } this.rs = reset;
    this.lx = p.x; this.lz = p.z; this.acc.lerp(tmp.set((p.vx - this.pv.x) / Math.max(dt, .001), 0, (p.vz - this.pv.z) / Math.max(dt, .001)), 1 - Math.exp(-9 * dt)); this.pv.set(p.vx, 0, p.vz); const af = clamp(this.acc.x * sy + this.acc.z * cy, -14, 14), al = clamp(this.acc.x * cy - this.acc.z * sy, -14, 14);
    const air = p.y > .02, run = ss(v, 1.6, 6.2), mv = ss(v, .3, 1.4); ctx.K = p.h / 1.95;
    // ---------------------------------------------------------- parametri del corpo
    const base = .025 + .03 * mv, lean0 = .02 + .10 * run;
    let T = { drop: .025 + .03 * mv, width: lerp(.125, .055, run), sp: .05 + .09 * run, pitch: .02 + .10 * run + clamp(af, -13, 9) * lerp(.0125, .0075, run), roll: -al * .016 - vl * .010, hyaw: 0, sy: 0, sr: 0, hx: 0, hz: 0, rate: 9, out: .12, lead: 0, base, lean: lean0 };
    if (has && p.dribbling) { T.drop = p.protect ? .17 : lerp(.105, .07, run); T.sp = p.protect ? .30 : lerp(.16, .165, run); T.width = lerp(.19, .07, run); T.sy = p.protect ? p.hand * .55 : -p.hand * .10; }
    if (p.stance) { T.drop = .185; T.sp = .30; T.pitch = .10; T.width = .27; T.out = .30; T.roll *= .5; }
    const M = a && a.kind === 'move' ? an : null, u = a ? clamp(at / a.d, 0, 1) : 0, H0 = M ? a.h0 : p.hand;
    if (M) {
      const bell = Math.sin(Math.PI * u); T.rate = 15; T.drop = { front: .16, low: .27, legs: .19, back: .13, spin: .14, hesi: .06, step: .12 }[M] + .03 * bell; T.sp = { front: .24, low: .42, legs: .28, back: .10, spin: .16, hesi: .06, step: .02 }[M]; T.width = { front: .24, low: .27, legs: .17, back: .18, spin: .13, hesi: .15, step: .16 }[M];
      const d = -H0; T.roll = { front: -.16, low: -.12, legs: -.05, back: -.12, spin: .05, hesi: 0, step: 0 }[M] * d * lerp(-.7, 1, ss(u, .15, .7)); T.sy = { front: .32, low: .22, legs: .30, back: -.35, spin: .1, hesi: .15, step: 0 }[M] * d * Math.cos(Math.PI * u) * -1; T.hx = d * .05 * lerp(-1, 1, u) * (M === 'spin' ? 0 : 1); T.lead = M === 'legs' ? -H0 : 0; if (M === 'hesi') { T.drop = lerp(.15, -.0, bell); T.sp = .05; } if (M === 'step') T.pitch = lerp(.18, -.14, ss(u, .1, .6));
    }
    if (a && a.kind === 'shot') { const cr = an === 'ft' ? ss(at, .05, .28) * (1 - ss(at, .32, .55)) : ss(at, 0, .16) * (1 - ss(at, .20, .34)); T = { ...T, drop: .03 + .17 * cr, sp: .05 + .12 * cr - .05 * ss(at, .3, .5), pitch: a.stepb ? -.10 : .0, width: .12, sy: .16, roll: 0, rate: 18, out: .08 }; }
    if (an === 'fake') { const cr = ss(at, .02, .22) * (1 - ss(at, .28, .44)); T.drop = .15 - .10 * cr; T.sp = .16 - .10 * cr; T.width = .15; T.sy = .12; T.rate = 16; }
    if (a && a.kind === 'fin') { const j = ss(at, a.tj - .16, a.tj) * (1 - ss(at, a.tj, a.tj + .14)); T.drop = .05 + .15 * j; T.sp = .10; T.pitch = .10; T.rate = 16; if (an === 'dunk') { const w = ss(at, a.tj + .04, a.rel - .12) * (1 - ss(at, a.rel - .10, a.rel + .02)); T.sp = lerp(.05, { two: -.30, toma: -.34, rev: -.26 }[a.style] || -.22, w) + .35 * ss(at, a.rel - .04, a.rel + .08); T.sy = ({ two: 0, rev: 0, toma: -.34, mill: -.46 }[a.style] ?? -.25) * w; } else T.sy = -a.side * .18 * ss(at, a.tj, a.rel); }
    if (an === 'pass') { T.sp = .08 + .16 * ss(at, .06, .16) * (1 - ss(at, .24, .36)); T.drop = .08; T.rate = 16; }
    if (an === 'steal') { /* resta in posizione di difesa: parte solo la mano, le spalle la accompagnano appena */ const r = ss(at, 0, .11) * (1 - ss(at, .17, a.d)); T.drop = .185; T.sp = .30 + .07 * r; T.pitch = .10; T.width = .27; T.out = .30; T.sy = -(a.side || 1) * .20 * r; T.rate = 14; }
    if (an === 'contest') { T.drop = .04; T.sp = 0; T.width = .16; T.rate = 14; }
    if (an === 'jump') { T.sp = air ? -.04 : .2; T.drop = air ? 0 : .2; T.rate = 18; if (a.reb && !a.up) { const e = ss(at, a.ld - .11, a.ld - .03); /* negli ultimi istanti le gambe spingono: il corpo sale gia' quando i piedi si staccano */ T.drop = lerp(.25, -.01, e); T.sp = lerp(.24, .02, e); T.width = .20; T.rate = lerp(13, 17, e); } }
    if (an === 'catch') { if (a.tl !== undefined) { const e = ss(at, .04, a.tl); T.sp = lerp(-.06, .20, e); T.drop = air ? .03 : .19 * (1 - ss(at, a.tl + .05, a.tl + .20)); T.width = .21; T.rate = air ? 11 : 14; } else if (a.low) { const e = Math.sin(Math.PI * clamp(at / a.d + .25, 0, 1)); T.drop = .27 * e; T.sp = .55 * e; T.rate = 17; } }
    if (ctx.rch > 0 && !a) { T.sp = lerp(T.sp, -.05, ctx.rch); T.drop = lerp(T.drop, .01, ctx.rch); }
    if (an === 'stag') { const w = 1 - ss(at, a.d * .5, a.d); T.sp = -.20 * w; T.pitch = -.16 * w; T.roll = (a.dx * cy - a.dz * sy) * -.22 * w; T.drop = .16; T.width = .22; T.rate = 14; }
    if (an === 'screen') { T.drop = .09; T.width = .27; T.sp = .06; }
    if (an === 'cele') { T.drop = .02 + .05 * Math.abs(Math.sin(this.t * 5)); T.sp = -.05; } if (an === 'sad') { T.sp = .22; T.drop = .02; }
    const par = !a && !air && ctx.par; if (par) { /* time out: in cerchio, chinati verso il centro */ const q = 1 - ss(v, .4, 1.4), b = Math.sin(this.t * 5.1) * .5 + Math.sin(this.t * 3.3 + 1) * .5; T.width = lerp(T.width, par.stanco ? .20 : .155, q); T.sp = lerp(T.sp, par.su ? -.04 : par.mani ? .30 : par.parla ? .15 + .05 * b : par.stanco ? .52 : .12, q); T.drop = lerp(T.drop, par.su ? .02 + .05 * Math.abs(Math.sin(par.t * 9)) : par.mani ? .09 : par.stanco ? .15 : .03, q); T.sy = par.parla ? .10 * Math.sin(this.t * 2.3) : par.mani ? .22 * q : 0; T.sr = par.parla ? .03 * b : 0; T.rate = 8; }
    let fall = 0; if (an === 'fall') { fall = ss(at, 0, .30) * (1 - ss(at, 1.05, a.d)); T.rate = 16; }
    const D = (n, r = T.rate) => { spr(k, n, T[n], r * 1.65, dt); }; for (const n of ['drop', 'sp', 'pitch', 'roll', 'width', 'sy', 'sr', 'hx', 'hz']) D(n);
    // molla di atterraggio
    if (dt > 0) { const y1 = (p.y - (this.ly ?? p.y)) / dt, j = y1 - (this.lvy || 0); this.ly = p.y; this.lvy = y1; if (j > .3 && !(p.hang > 0)) k.comp_ = (k.comp_ || 0) + Math.min(j, 4.2) / S * (air ? .8 : .92); spr(k, 'comp', 0, air ? 24 : 12.5, dt); k.comp = clamp(k.comp, -.02, .24); }
    // ---------------------------------------------------------- passi
    this.steps(dt, p, v, vf, vl, run, T, air, M, u);
    const strafe = v > .5 ? clamp(Math.atan2(vl, Math.max(Math.abs(vf), .001)) * Math.sign(vf || 1), -.7, .7) * (vf < -.3 ? -.5 : 1) : 0; spr(k, 'hyaw', M || a && a.kind ? strafe * .3 : strafe * .55, 14, dt); k.st = k.st ?? 0; spr(k, 'st', v > .35 && !air ? mv : 0, 22, dt);
    const ph = this.ph * Math.PI * 2, st = clamp(k.st, 0, 1), duty = this.duty, bob = Math.cos(2 * (ph - Math.PI * duty));
    const G = this.G, gb = G.body(this.ph), g = this.gw * st, g1 = 1 - g; // g: quanto contano i cicli registrati
    P.hip.set(k.hx + g1 * st * .018 * Math.sin(ph - Math.PI * duty + Math.PI / 2) * (1 - run * .5), R.hipY - k.drop - k.comp - .012 + g1 * st * lerp(.010, -.030, run) * bob, k.hz - .02 - k.sp * .16); if (g > 0) { const l = R.leg.L, y = gb.y * R.legLen + l.A0.y + l.toeY - l.U0.y - Math.max(0, k.drop - T.base) - k.comp; P.hip.y = lerp(P.hip.y, y, g); P.hip.x += gb.dx * R.legLen * g; P.hip.z = lerp(P.hip.z, k.hz - l.U0.z, g); } const breath = Math.sin(this.t * 1.9) * .004; P.hip.y += breath * (1 - st);
    const tw = g1 * st * lerp(.09, .20, run) * Math.cos(ph) - g * gb.hy, lean = g * (gb.tl + k.pitch - T.lean); let hipP = lerp(k.pitch, lean * .45, g), hipRo = k.roll + g1 * st * .035 * Math.sin(ph) * (1 - run * .4) + g * gb.hr;
    P.sp = lerp(k.sp, lean * .55 + Math.max(0, k.sp - .05 - .09 * run), g) + breath * 2; P.sy = k.sy - k.hyaw * .9 + (g1 * st * lerp(.09, .20, run) * Math.cos(ph)) * 1.9 + g * (gb.cy - gb.hy); P.sr = -k.roll * .5 + g * (gb.cr - gb.hr) * .8;
    if (fall > 0) { P.hip.y = lerp(P.hip.y, .17, fall); P.hip.z -= .18 * fall; hipP = lerp(hipP, -.42, fall); P.sp = lerp(P.sp, .28, fall); }
    if (an === 'dunk') { this.hs = p.hang > 0 ? (this.hs || 0) + dt * 7.5 : 0; } spr(k, 'hg', an === 'dunk' && p.hang > 0 ? 1 : 0, 20, dt); if (k.hg > .002) { hipP = lerp(hipP, -.16 - .20 * Math.sin(this.hs || 0), Math.min(1, k.hg)); } // appeso: il corpo dondola
    qEuler(P.hipR, hipP, k.hyaw - tw, hipRo);
    // ---------------------------------------------------------- piedi in spazio modello
    const W2M = (x, y, z, o) => { const dx = x - p.x, dz = z - p.z; return o.set((cy * dx - sy * dz) / S, (y - p.y) / S, (sy * dx + cy * dz) / S); };
    spr(k, 'air', air ? 1 : 0, air ? 32 : 28, dt); k.air = clamp(k.air, 0, 1); const fresh = k.air > .001 && !this.inAir; this.inAir = k.air > .001; let need = 0;
    for (const s of ['L', 'R']) {
      const f = this.foot[s], pf = P.foot[s], sg = SIDE[s]; W2M(f.x, f.y, f.z, pf.p); pf.yaw = wrap(f.yaw - p.yaw); pf.pitch = f.pitch; pf.air = f.sw ? ss(f.ps || 0, 0, .16) : 0; pf.out = T.out;
      if (k.air > .001) { // gambe in volo
        let ax = sg * .125, ay = P.hip.y - R.legLen * .93, az = -.10, pt = .62; const vy = p.vy || 0;
        if (an === 'layup') { const drive = (a.side > 0) === (s === 'L'), e = ss(at, a.tj, a.tj + .16) * (1 - ss(at, a.rel + .06, a.d - .05)); if (drive) { ay = lerp(ay, P.hip.y - .52, e); az = lerp(az, .26, e); pt = lerp(.6, .35, e); } else { az = -.16 - .1 * e; pt = .75; } }
        else if (an === 'dunk') { const e = ss(at, a.tj, a.tj + .2), h = ss(at, a.rel, a.rel + .14), L0 = s === 'L', st = a.style, tk = { one: [.60, .80], two: [.70, .70], toma: [.58, .70], mill: [.62, .72], rev: [.66, .62] }[st] || [.62, .74], fz = { one: [.20, -.30], two: [-.16, -.22], toma: [.16, -.34], mill: [.24, -.26], rev: [.02, -.16] }[st] || [.1, -.3]; ay = P.hip.y - R.legLen * lerp(lerp(.9, tk[L0 ? 0 : 1], e), L0 ? .86 : .92, h); az = lerp(fz[L0 ? 0 : 1] * e, .30 * Math.sin(this.hs || 0) + (L0 ? .05 : -.03), h); pt = .7; }
        else if (an === 'shoot') { ay = P.hip.y - R.legLen * lerp(.965, .985, ss(at, .4, .6)); az = .02 + (a.stepb ? .12 : .03); pt = lerp(.75, .25, ss(at, .62, .95)); }
        else { // stacco a gambe distese, ginocchia raccolte in cima, gambe pronte per l'atterraggio: un solo movimento continuo, anche se intanto si prende la palla
          const up = ss(vy, 1.1, 3.0), dn = ss(-vy, .5, 2.6), tk = 1 - Math.max(up, dn), d = s === 'L' ? .05 : -.05; ax = sg * lerp(.125, .175, tk); ay = R.legLen * lerp(lerp(.865, .985, up), .945, dn); az = lerp(lerp(-.19 + d, -.03 + d * .5, up), .05 + d * .6, dn); pt = lerp(lerp(.62, .95, up), .12, dn); }
        { const fx = an === 'layup' || an === 'dunk' || an === 'shoot', q = k['lg' + s] ||= { x: ax, y: 0, z: az, p: pt }, oy = fx ? P.hip.y - ay : ay; /* altezza del piede sotto l'anca */ if (fx || fresh || dt <= 0) { q.x = ax; q.y = oy; q.z = az; q.p = pt; q.x_ = q.y_ = q.z_ = q.p_ = 0; if (!fx) ay = P.hip.y - oy; } else { spr(q, 'x', ax, 22, dt); spr(q, 'y', oy, 30, dt); spr(q, 'z', az, 22, dt); spr(q, 'p', pt, 24, dt); ax = q.x; ay = P.hip.y - q.y; az = q.z; pt = q.p; } }
        const wA = k.air; pf.p.x = lerp(pf.p.x, ax, wA); pf.p.y = lerp(pf.p.y, Math.max(ay - R.leg[s].toeY, -p.y / S), wA); pf.p.z = lerp(pf.p.z, az, wA); pf.yaw = lerp(pf.yaw, sg * .12, wA); pf.pitch = lerp(pf.pitch, pt, wA); pf.air = 1;
      }
      if (fall > 0) { pf.p.x = lerp(pf.p.x, sg * .22, fall); pf.p.z = lerp(pf.p.z, .52 + (s === 'L' ? .12 : 0), fall); pf.p.y = lerp(pf.p.y, 0, fall); pf.yaw = lerp(pf.yaw, sg * .3, fall); pf.pitch = lerp(pf.pitch, -.25, fall); }
      if (!air && pf.pitch < 0) pf.p.y = Math.max(pf.p.y, Math.sin(-pf.pitch) * .15 - .004); // punta alta: il tallone tocca il parquet, non ci entra
      // il bacino scende se la gamba non arriva
      if (!air && !f.sw) { const l = R.leg[s]; tmp.copy(l.U0).applyQuaternion(P.hipR).add(P.hip); if (g > .02) { // gamba dietro al limite: e' il tallone che si stacca, non il bacino che scende
          const qs = clamp(((this.ph + (s === 'R' ? .5 : 0)) % 1) / duty, 0, 1), lim = .982 - (this.bw > .5 ? .02 : lerp(.030, .003, this.gait)) * ss(qs, .66, 1.04); // prima dello stacco il ginocchio comincia gia' a piegarsi
          const far = (q) => { const cp = Math.cos(q), sp = Math.sin(q), z = cp * l.A0.z + sp * l.A0.y, y = cp * l.A0.y - sp * l.A0.z + l.toeY; return Math.hypot(tmp.x - pf.p.x - z * Math.sin(pf.yaw), tmp.y - pf.p.y - y, tmp.z - pf.p.z - z * Math.cos(pf.yaw)) - R.legLen * lim; }; const lo0 = pf.pitch, hi0 = 1.30; if (tmp.z > pf.p.z && lo0 < hi0 && far(lo0) > 0) { let lo = lo0, hi = hi0; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; far(m) > 0 ? lo = m : hi = m; } pf.pitch = lerp(lo0, hi, g * ss(tmp.z - pf.p.z, 0, .12)); if (dt > 0) f.pitch_ = lerp(f.pitch_ || 0, clamp((pf.pitch - (f.pp ?? pf.pitch)) / dt, 0, 14), .5); f.pitch = pf.pitch; } f.pp = pf.pitch; }
        qEuler(R.W.hips, pf.pitch, pf.yaw, 0); tmp2.copy(l.A0).applyQuaternion(R.W.hips).add(pf.p); tmp2.y += l.toeY; const dx = tmp.x - tmp2.x, dz = tmp.z - tmp2.z, dh = hyp(dx, dz), Lm = R.legLen * lerp(.975, .988, g), mh = Math.sqrt(Math.max(.05, Lm * Lm - dh * dh)); need = Math.max(need, tmp.y - tmp2.y - mh); }
    }
    this.sink ??= 0; spr(this, 'sink', clamp(need, 0, .22), need > this.sink ? 60 : 20, dt); P.hip.y -= this.sink; // in volo verso il ferro il corpo sale quanto serve perche' la mano arrivi alla palla
    { k.up ??= 0; const m = this.mn > 8 ? 0 : this.mn; this.mn = 9; spr(k, 'up', air && an === 'catch' && a.tl !== undefined ? clamp(k.up + m + .04, 0, .15) * (1 - ss(at, a.tl * .4, a.tl * .9)) : air && a && a.kind === 'fin' ? (a.done ? (p.hang > 0 && this.gd !== undefined ? clamp(k.up + this.gd, -.5, .42) : 0) : clamp(k.up + m + .05, 0, .50)) : 0, a && a.kind === 'fin' && !a.done ? 36 : p.hang > 0 ? 17 : 9, dt); this.gd = undefined; P.hip.y += k.up; if (air) for (const s of ['L', 'R']) P.foot[s].p.y = Math.max(P.foot[s].p.y + k.up * k.air, -p.y / S); }
    // ---------------------------------------------------------- sguardo
    const lk = ctx.look; if (lk) { W2M(lk[0], lk[1], lk[2], tmp); const hyw = clamp(Math.atan2(tmp.x, tmp.z), -1.25, 1.25), hd = Math.hypot(tmp.x, tmp.z); T.hy = hyw - (P.sy * .8 + k.hyaw - tw * .2); T.hp = clamp(-Math.atan2(tmp.y - 1.75, Math.max(hd, .3)), -.75, .6) - hipP * .8 - P.sp * .55; } else { T.hy = 0; T.hp = 0; }
    if (par && lk && !par.su && !par.mani) { const c = (this.t * .42 + par.i * .37) % 1; T.hp += par.parla ? .05 * Math.sin(this.t * 6.5) : .13 * Math.max(0, Math.sin(c * 31)) * (c < .42 ? 1 : 0); /* chi ascolta ogni tanto annuisce */ } if (an === 'sad') T.hp = .45; if (an === 'cele') T.hp = -.25; spr(k, 'hy', clamp(T.hy, -1.1, 1.1), 13, dt); spr(k, 'hp', T.hp, 13, dt); P.hy = k.hy; P.hp = k.hp; P.hr = -k.roll * .4;
    R.torso();
    // ---------------------------------------------------------- mani
    this.hands(dt, p, ball, ctx, { a, an, at, M, u, H0, v, run, st, ph, air, fall, vf }, W2M); R.dt = this.rs ? -1 : dt; const uL = R.P.uarmL.y, uR = R.P.uarmR.y; R.limbs(); this.h.L.cr = R.P.uarmL.y - uL; this.h.R.cr = R.P.uarmR.y - uR; /* quanto sale la spalla quando il braccio e' in alto */
    if (this.ch.eyes) { this.bl = (this.bl ?? 2) - dt; const b = this.bl < .1 ? 1 : 0; if (this.bl < 0) this.bl = 2 + (Math.sin(this.t * 97) * .5 + .5) * 3; }
    this.ch.root.position.set(p.x, p.y, p.z); this.ch.root.rotation.y = p.yaw; this.init = true; this.warp = p.warp || 0; { const c = R.P.chest; this.cx = p.x + S * (cy * c.x + sy * c.z); this.cz = p.z + S * (cy * c.z - sy * c.x); }
  }

  /** Spinta ricevuta (verso e velocita' nel mondo): il busto cede e torna su. */
  bump(dx, dz, v) { const y = this.ch.root.rotation.y, c = Math.cos(y), s = Math.sin(y), k = this.k, f = Math.min(v, 7) * .62; k.roll_ = (k.roll_ || 0) - (dx * c - dz * s) * f; k.pitch_ = (k.pitch_ || 0) + (dx * s + dz * c) * f; k.comp_ = (k.comp_ || 0) + f * .10; }
  resetFeet(p) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); for (const n of ['L', 'R']) { const f = this.foot[n], w = SIDE[n] * .14 * this.S; Object.assign(f, { x: p.x + c * w, z: p.z - s * w, y: 0, y_: 0, yaw: p.yaw + SIDE[n] * .14, pitch: 0, pitch_: 0, vx: 0, vz: 0, sw: false, idle: false, s: 0 }); } }

  /** Pianificatore dei passi: il piede d'appoggio resta fermo nel mondo, l'altro vola verso il prossimo appoggio. */
  steps(dt, p, v, vf, vl, run, T, air, M, u) {
    const S = this.S, LL = this.rig.legLen * S, side = Math.abs(vl) / (v + .01), low = p.stance || M || p.protect; let per = period(v); if (low) per = lerp(per, .50, .75); per = lerp(per, Math.min(per, .56), side * .6);
    let duty = lerp(lerp(.62, .31, ss(v, 1.2, 6)), .5, low ? .6 : 0); const sd = low ? ss(side, .45, .85) : 0; if (sd > 0) { const p2 = clamp(1.28 / Math.max(v, .5), .30, .62); per = lerp(per, p2, sd); duty = lerp(duty, clamp(.44 / (Math.max(v, .5) * p2), .32, .62), sd); }
    // cicli registrati: camminata, corsa, all'indietro
    const G = this.G, vs = v / Math.sqrt(9.81 * LL); if (v > .3) { if (vf < -.35 * v) this.bk = 1; else if (vf > 0) this.bk = 0; } this.bw = damp(this.bw || 0, this.bk, 14, dt); this.gait = damp(this.gait || 0, ss(v, 1.75, 2.35), 11, dt); this.gw = damp(this.gw, low ? 0 : ss(Math.abs(vf) / (v + .01), .30, .62), 13, dt); if (this.gw < .002) this.gw = 0;
    G.set(vs, this.gait, this.bw); const gw = this.gw, gp = G.str * LL / Math.max(v, .25); this.duty = damp(this.duty ?? duty, lerp(duty, G.duty, gw), 12, dt); this.per = per = damp(this.per ?? per, lerp(per, clamp(gp, .42, 2.6), gw), 12, dt); duty = this.duty; const moving = v > (this.mv ? .24 : .42), ux = moving ? this.vx / v : 0, uz = moving ? this.vz / v : 0;
    const home = (n, yaw, x, z, w, o) => { const sg = SIDE[n], c = Math.cos(yaw), s = Math.sin(yaw), lx = sg * w * S, lz = ((T.lead || 0) * sg * .20 - .015) * S; o[0] = x + c * lx + s * lz; o[1] = z - s * lx + c * lz; return o; }, o = this._o ||= [0, 0];
    if (air) { for (const n of ['L', 'R']) { const f = this.foot[n]; if (this.k.air > .96) { home(n, p.yaw, p.x, p.z, .15, o); f.x = o[0]; f.z = o[1]; f.yaw = p.yaw + SIDE[n] * .14; f.y = f.y_ = 0; f.pitch = .3; f.pitch_ = 0; f.vx = this.vx * .3; f.vz = this.vz * .3; f.sw = f.idle = false; } } this.mv = false; return; }
    if (moving && !this.mv) { // parte con il piede piu' arretrato
      const bk = (n) => (this.foot[n].x - p.x) * ux + (this.foot[n].z - p.z) * uz; this.ph = bk('L') < bk('R') ? duty : (duty + .5) % 1; }
    this.mv = moving; if (moving) this.ph = (this.ph + dt / per) % 1; if (gw > 0) G.feet(this.ph);
    for (const n of ['L', 'R']) {
      const f = this.foot[n], g = G[n], sg = SIDE[n], other = this.foot[n === 'L' ? 'R' : 'L'], out = sg * (p.stance ? .32 : lerp(.14, .09, gw)), q = (this.ph + (n === 'R' ? .5 : 0)) % 1;
      let sw = moving ? q >= duty : f.sw, s = 0, Tr = 0;
      if (!moving && !f.sw) { home(n, p.yaw, p.x, p.z, this.k.width, o); if (!other.sw && (hyp(f.x - o[0], f.z - o[1]) / S > .11 || Math.abs(wrap(p.yaw + out - f.yaw)) > .42)) { sw = true; f.idle = true; f.s = 0; } }
      if (sw && moving && !f.sw && q - duty > .3 * (1 - duty)) sw = false; // troppo tardi per staccarsi in questo passo: resta appoggiato fino al prossimo
      if (sw && !f.sw) { f.sw = true; f.idle = !moving; f.lt = p.yaw + out; f.er = wrap(f.lt - f.yaw); f.rm = 1; f.s = 0; f.ps = 0; f.tx = undefined; f.hx = f.x; f.hz = f.z; f.gx = undefined; } else if (sw && f.idle === moving) { f.idle = !moving; if (f.idle) f.s = Math.min(f.ps, .8); }
      const x0 = f.x, z0 = f.z; if (sw) { // piede in volo: a ogni istante ricalcola la curva che lo porta, da dov'e' e con la velocita' che ha, al prossimo appoggio
        const Ts = f.idle ? .24 : (1 - duty) * per; if (f.idle) { f.s += dt / Ts; s = f.s; } else s = Math.max((q - duty) / (1 - duty), Math.min(1, f.ps + dt / Ts * .5)); s = clamp(s, 0, 1); f.ps = s; Tr = Math.max((1 - s) * Ts, dt);
        const A = f.idle ? 0 : Math.min(v * duty * per * .5, .60); home(n, p.yaw + clamp((p.yv || 0) * Tr, -.5, .5), 0, 0, this.k.width, o); const gx = p.x + this.vx * Tr + o[0] + ux * A, gz = p.z + this.vz * Tr + o[1] + uz * A; if (f.tx === undefined) { f.tx = gx; f.tz = gz; } const e = 1 - Math.exp(-dt * lerp(26, 5, s)); f.tx = lerp(f.tx, gx, e); f.tz = lerp(f.tz, gz, e);
        const T = Math.min(1, dt / Tr), T2 = T * T, T3 = T2 * T; for (const c of ['x', 'z']) { const vn = 'v' + c, v0 = f[vn] || 0, D = f['t' + c] - f['h' + c]; f['h' + c] += v0 * Tr * (T3 - 2 * T2 + T) + D * (3 * T2 - 2 * T3); f[vn] = v0 * (3 * T2 - 4 * T + 1) + D / Tr * (6 * T - 6 * T2); const m = hyp(f.vx, f.vz), mx = v * 2.6 + 3.2; if (m > mx) { f.vx *= mx / m; f.vz *= mx / m; } }
        const w = Math.pow(s, .68), bl = 16 * w * w * (1 - w) * (1 - w), lift = f.idle ? .045 : lerp(.05, .40, ss(v, 1.0, 7)) * (low ? .5 : 1) * (vf < -.5 ? .6 : 1); let ny = lift * bl * (1 - .15 * s) * S, np = f.idle ? .12 * bl : lerp(.25 + .85 * run, vf > 1 && !low ? -.28 : .05, ss(s, .25, .92));
        if (gw > 0 && !f.idle) { f.fl = true; this.fly(f, g, p, sg, ux, uz, gw, LL, ny, np, dt); } else { f.dm = 0; if (f.fl) { f.fl = false; f.hx = f.x + (f.wx || 0) * dt; f.hz = f.z + (f.wz || 0) * dt; f.vx = f.wx || 0; f.vz = f.wz || 0; } f.x = f.hx; f.z = f.hz; spr(f, 'y', ny, 62, dt); spr(f, 'pitch', np, f.idle ? 30 : 34, dt); }
        { /* il piede in volo si gira insieme al corpo, senza mai perdere il verso */ const ty = p.yaw + out, dy = wrap(ty - f.lt), rm = 1 - ss(s, 0, .85), q = clamp(f.er + dy, -4, 4), e = clamp(q * (f.rm > .001 ? 1 - Math.min(1, rm / f.rm) : 1), -14 * dt - Math.abs(dy), 14 * dt + Math.abs(dy)); f.yaw += e; f.er = q - e; f.rm = rm; f.lt = ty; } if (dt > 0 && !this.rs) { const dx = f.x - x0, dz = f.z - z0, l = hyp(dx, dz), m = (v * 2.7 + 3.6) * dt; if (l > m) { f.x = x0 + dx * m / l; f.z = z0 + dz * m / l; if (f.fl) { f.gx = f.x - f.X; f.gz = f.z - f.Z; } else { f.hx = f.x; f.hz = f.z; } } } if (f.idle && s >= 1) sw = false;
      }
      if (!sw) {
        if (f.sw) { if (f.fl) { f.vx = lerp(f.vx, f.wx || 0, gw); f.vz = lerp(f.vz, f.wz || 0, gw); } f.sw = f.idle = f.fl = false; f.s = 0; } const e = Math.exp(-34 * dt), g1 = moving ? gw : 0; f.x += (f.vx || 0) * dt * .7; f.z += (f.vz || 0) * dt * .7; f.vx = (f.vx || 0) * e; f.vz = (f.vz || 0) * e; const qs = moving ? q / duty : 0;
        const ty = g1 * Math.max(0, g.y * LL) * (1 - ss(qs, .10, .50)), tp = moving ? lerp(vf > .5 ? ss(qs, .45, 1) * lerp(.45, .95, run) : ss(qs, .7, 1) * .3, g.p < 0 ? g.p * (1 - ss(qs, .15, .50)) : g.p, g1) : 0;
        if (g1 > .5) { const n = f.dm !== 1; f.dm = 1; this.track(f, 'y', ty, n, 42, dt); this.track(f, 'pitch', tp, n, 34, dt); this.aim(f, g, p, sg, ux, uz, LL); f.Xp = f.X; f.Zp = f.Z; f.pt = this.t; } else { f.dm = 0; spr(f, 'y', ty, 62, dt); spr(f, 'pitch', tp, 34, dt); } this.pivot(f, p, out, dt); const far = hyp(f.x - p.x, f.z - p.z) / S; if (far > .98) { const e = 1 - Math.exp(-6 * dt); f.x = lerp(f.x, p.x, e); f.z = lerp(f.z, p.z, e); }
      }
      if (f.y < 0) f.y = 0;
    }
  }
  /** Gamba in volo: segue il ciclo registrato rispetto all'anca, raccordato con il punto da cui il piede si e' staccato. */
  fly(f, g, p, sg, ux, uz, gw, LL, ny, np, dt) {
    this.aim(f, g, p, sg, ux, uz, LL); const x0 = f.x, z0 = f.z, id = dt > 0 ? 1 / Math.max(dt, .001) : 0, nw = f.dm !== 2, ok = f.dm === 1 && f.Xp !== undefined; f.dm = 2;
    if (nw || f.gx === undefined) { f.gx = f.x - f.X; f.gz = f.z - f.Z; f.gx_ = ok ? (f.vx || 0) - (f.X - f.Xp) * id : 0; f.gz_ = ok ? (f.vz || 0) - (f.Z - f.Zp) * id : 0; const m = hyp(f.gx_, f.gz_); if (m > 4) { f.gx_ *= 4 / m; f.gz_ *= 4 / m; } }
    spr(f, 'gx', 0, 15, dt); spr(f, 'gz', 0, 15, dt); f.x = lerp(f.hx, f.X + f.gx, gw); f.z = lerp(f.hz, f.Z + f.gz, gw); f.wx = (f.x - x0) * id; f.wz = (f.z - z0) * id;
    this.track(f, 'y', lerp(ny, Math.max(0, g.y * LL), gw), nw, lerp(15, 26, this.gait), dt); this.track(f, 'pitch', lerp(np, g.p, gw), nw, lerp(14, 22, this.gait), dt);
  }
  /** Dove il ciclo registrato vuole la punta del piede, nel mondo. */
  aim(f, g, p, sg, ux, uz, LL) { const d = this.bw > .5 ? -1 : 1, w = Math.max(.045, g.x) * sg * LL, c = Math.cos(p.yaw), n = Math.sin(p.yaw); f.X = p.x + ux * d * g.z * LL + c * w; f.Z = p.z + uz * d * g.z * LL - n * w; }
  /** Segue t senza ritardo; quando la curva cambia, parte da dov'era e con la velocita' che aveva, e la differenza si spegne piano. */
  track(f, n, t, fresh, w, dt) { const o = 'g' + n, l = 'l' + n; if (fresh) { f[o] = f[n] - t; f[o + '_'] = f[n + '_'] || 0; f[l] = undefined; } const r = f[l] === undefined || dt <= 0 ? 0 : (t - f[l]) / dt; if (f[l] === undefined && !fresh) f[o] = f[n] - t; if (f['f' + n]) { f[o + '_'] -= r; f['f' + n] = 0; } if (fresh) f['f' + n] = 1; f[l] = t; spr(f, o, 0, w, dt); f[n + '_'] = r + f[o + '_']; f[n] = t + f[o]; }
  pivot(f, p, out, dt) { const e = wrap(p.yaw + out - f.yaw), m = .75; if (Math.abs(e) > m) { f.yaw += (Math.abs(e) - m) * Math.sign(e) * (1 - Math.exp(-25 * dt)); f.pitch = Math.max(f.pitch, .3); } }

  hands(dt, p, ball, ctx, q, W2M) {
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    const { a, an, at, M, u, H0, v, run, st, ph, air, fall } = q, R = this.rig, P = R.pose, L = R.armLen, S = this.S, K = ctx.K, has = !!ctx.has, rb = BALL_R / S; const B = W2M(ball.x, ball.y, ball.z, this._B ||= V());
    if (this.gw > 0) this.G.arms((this.ph + .06 / Math.max(this.per, .3)) % 1); const A0 = a ? a.src || a : null, post = a && a.kind === 'shot' && a.done, fin = a && a.kind === 'fin';
    for (const s of ['L', 'R']) {
      const sg = SIDE[s], h = this.h[s], sh = R.P['uarm' + s], t = tmp.set(0, 0, 0), pole = tmp2.set(sg * .55, -.25, -.8); let w = 0, c = null, fp = null, gp = null, vb = B, curl = .38, roll = .1, rate = 14, abs = false; const mine = (p.hand > 0) === (s === 'L');
      // --- braccio libero: oscilla con la corsa
      const sw = -sg * Math.cos(ph) * st; t.set(sg * lerp(.05, .015, run), -L * lerp(.965, .62, run) + Math.max(0, sw) * L * .22 * run, L * lerp(.10, .22, run) + sw * L * lerp(.20, .50, run)); if (sw > 0) t.x -= sg * .10 * run * sw; curl = lerp(.38, .75, run);
      const gt = this.gw * st, ga = s === 'L' ? this.G.aL : this.G.aR; V2.set(sg * ga[2], ga[1], ga[0]).multiplyScalar(L).applyAxisAngle(V.up ||= new THREE.Vector3(0, 1, 0), -(P.sy * .55 + this.k.hyaw * .5)); // polso registrato
      if (gt > .01) { t.lerp(V2, gt); pole.lerp(V3.set(sg * ga[5], ga[4], ga[3]).normalize(), gt); curl = lerp(curl, lerp(.42, .62, this.gait), gt); rate = lerp(rate, 20, gt); }
      const swing = V4.copy(t);
      if (p.stance) { const on = ctx.onBall, up = on ? (s === 'R') : false; t.set(sg * (up ? .12 : on ? .30 : .36), up ? -.02 : -L * .52, L * (up ? .62 : .52)); t.y += Math.sin(this.t * 7 + sg) * .02; pole.set(sg, -.7, -.35); curl = .12; roll = -1.3; }
      else if (ctx.open) { t.set(-sg * .02, -L * .22, L * .62); pole.set(sg * .8, -.8, -.2); curl = .15; roll = -.9; }
      if (ctx.recv > 0 && !a) { W2M(ball.x, ball.y, ball.z, V3).sub(sh); V3.x += sg * .13; V3.y = clamp(V3.y, -L * .4, L * .5); V3.clampLength(0, L * lerp(.62, .97, ss(ctx.recv, .2, .9))); t.lerp(V3, ctx.recv); pole.set(sg * .9, -.7, -.1); curl = .12; roll = -1.0; rate = lerp(15, 24, ctx.recv); }
      if (an === 'screen') { t.set(-sg * .16, -L * .42, L * .30); pole.set(sg, -.5, .3); curl = .8; }
      if (an === 'contest') { t.set(sg * .04, s === 'R' ? L * .93 : -L * .3, s === 'R' ? L * .22 : L * .55); curl = .08; rate = 12.5; roll = -1.2; }
      if ((an === 'jump' && a.reb) || (ctx.rch > 0 && !a)) { /* rimbalzo: mani pronte all'altezza delle spalle, poi su tutte e due verso la palla, una per lato */
        const q = an === 'jump' ? a.up ? 1 - .75 * ss(-(p.vy || 0), .9, 2.9) /* scendendo a vuoto le braccia si abbassano */ : ss(at, a.ld - .10, a.ld + .02) * .6 : ctx.rch; W2M(ball.x, ball.y, ball.z, V3).sub(sh); V3.x += sg * .135; V3.y -= .05; const far = ss(hyp(V3.x, V3.z), L * .55, L * 1.1); V3.lerp(tmp3.set(sg * .05, L * .92, L * .30), Math.max(far, 1 - ss(V3.y, -L * .1, L * .4))); const l = V3.length() || 1, m = L * .985; if (l > m) V3.multiplyScalar(m / l);
        t.lerp(an === 'jump' ? tmp3.set(sg * .16, L * .10, L * .46) : t, an === 'jump' ? 1 : 0); t.lerp(V3, q); pole.set(sg * .9, lerp(-.6, -.05, q), lerp(-.1, -.35, q)); curl = .10; rate = an === 'jump' ? a.up ? 21 : 12 : 14; roll = lerp(-.7, -1.25, q); }
      else if (an === 'jump') { const e = ctx.reb ? 1 : s === 'R' ? 1 : .55; W2M(ball.x, ball.y, ball.z, t).sub(sh); const l = t.length() || 1, m = L * .985; if (l > m) t.multiplyScalar(m / l); if (hyp(t.x, t.z) > L * .7 || t.y < .1) t.set(sg * .06, L * .93, L * .22); if (e < 1) { t.set(sg * .36, L * .02, L * .45); } curl = .1; rate = 12.5; pole.set(sg * .8, 0, -.4); roll = -1.2; }
      if (an === 'steal') { const r = ss(at, 0, .11) * (1 - ss(at, .17, a.d)); if ((a.side > 0) === (s === 'L')) { W2M(ball.x, ball.y, ball.z, t).sub(sh); const l = t.length() || 1; t.multiplyScalar(Math.min(1, L * .97 / l)); t.lerp(tmp2.set(sg * .32, -L * .46, L * .52), 1 - r); pole.set(sg * .8, -.6, -.3); rate = 26; curl = .1; } }
      if (an === 'stag') { t.set(sg * L * .72, -L * (.15 + (s === 'L' ? .1 : 0)), L * .25); pole.set(sg * .3, -.8, -.5); rate = 12; curl = .2; }
      if (an === 'cele') { const b = Math.sin(this.t * 9 + sg); if (a.v === 0) { t.set(sg * .16, L * .92, L * .10 + b * .03); curl = .9; } else if (a.v === 1) { s === 'R' ? t.set(-.02, -L * .05 + Math.abs(b) * .16, L * .42) : t.set(sg * .1, -L * .8, .05); curl = 1; } else { t.set(sg * L * .80, L * .28 + b * .04, L * .1); curl = .1; } }
      if (an === 'sad') { t.set(sg * .05, -L * .60, -.0); pole.set(sg, -.05, -.3); curl = .3; }
      if (!a && !air && ctx.par) { // time out: gesti di chi parla, mani sui fianchi o sulle ginocchia di chi ascolta, poi tutte al centro
        const q = ctx.par, m = Math.sin(this.t * 6.3), n = Math.sin(this.t * 3.7 + 1), d = s === 'R', g = this._q ||= { p: V(), n: V(), f: V(), r: 9 }, H = P.hip;
        const fianco = () => { g.p.set(H.x + sg * .225, H.y + .085, H.z - .055); g.n.set(-sg, -.12, .10).normalize(); g.f.set(-sg * .10, -.42, .9).normalize(); gp = g; pole.set(sg, -.1, -.55); curl = .42; };
        if (v > .45) { /* sta ancora arrivando */ }
        else if (q.su) { d ? t.set(-.02, L * .93, L * .22) : t.set(.16, -L * .10 + m * .03, L * .42); pole.set(sg * .7, -.5, -.3); curl = .95; roll = -.6; rate = 17; }
        else if (q.mani) { if (d) { /* palmo in giu', una sull'altra */ W2M(q.c[0], q.c[1], q.c[2], g.p); g.f.set(g.p.x - sh.x, 0, g.p.z - sh.z).normalize(); g.n.set(0, -1, 0); g.p.addScaledVector(g.f, -R.arm.R.palm); const l = V3.copy(g.p).sub(sh).length(); if (l > L * .975) g.p.sub(sh).multiplyScalar(L * .975 / l).add(sh); gp = g; pole.set(-.8, -.6, -.2); curl = .08; } else fianco(); }
        else if (q.parla) { rate = 11; roll = -.7; curl = .2; pole.set(sg * .8, -.9, -.2); if (q.gesto === 0) t.set(sg * (.10 + .04 * n), -L * (.40 - .09 * m), L * (.60 + .05 * n)); else if (q.gesto === 1) { if (d) { t.set(.02 + .05 * n, -L * (.10 - .05 * m), L * .86); curl = .5; roll = -1.1; } else fianco(); } else d ? t.set(.10, -L * (.28 - .13 * m), L * .56) : t.set(-.06, -L * .50, L * .52); }
        else if (q.stanco) { /* appena sopra il ginocchio */ const F = P.foot[s].p, l = R.legLen * .5, dy = H.y - F.y - .06, k = Math.sqrt(Math.max(.004, l * l - dy * dy * .25)); g.p.set(lerp(H.x + sg * .10, F.x, .42) + sg * .01, F.y + .06 + dy * .60, lerp(H.z, F.z, .45) + k * .80 + .075); g.n.set(0, -.62, -.78).normalize(); g.f.set(-sg * .30, -.74, .60).normalize(); gp = g; pole.set(sg, .05, -.25); curl = .40; }
        else fianco();
        if (gp) { t.copy(gp.p).sub(sh); abs = true; }
      }
      // --- mani sulla palla
      if (has || post || (fin && (at < a.rel + .5 || p.hang > 0 || (an === 'dunk' && air)))) {
        if (a && a.kind === 'shot') {
          if (s === 'R') { if (!post) { const e = ss(at, .10, .36); c = [lerp(-.55, 0, e), lerp(-.35, -.55, e), lerp(-.55, -.80, e)]; fp = [0, 1, lerp(.5, -.3, e)]; w = 1; pole.set(-.25, -.5, .85); } else { const e = ss(at, A0.t0r ??= at, A0.t0r + .10), d = ss(at, .92, 1.12); t.set(.03, lerp(L * .955, -L * .6, d), lerp(L * .30, L * .2, d)); rate = 26; pole.set(-.3, -.4, .8); this.snap = e * (1 - d); curl = .25; } }
          else { if (at < SHOT.rel - .06 && !post) { c = [.94, -.05, -.25]; fp = [0, 1, .15]; w = 1; pole.set(.75, -.6, .3); } else { const d = ss(at, .85, 1.1); t.set(.10, lerp(L * .74, -L * .7, d), lerp(L * .50, .1, d)); pole.set(.55, -.8, .35); rate = 12; curl = .1; roll = -.8; } }
        } else if (an === 'fake' || an === 'catch' || an === 'inb' || (!a && !p.dribbling)) { const e = an === 'fake' ? ss(at, .08, .24) * (1 - ss(at, .30, .44)) : 0; c = s === 'R' ? [lerp(-.92, 0, e), lerp(-.2, -.55, e), lerp(-.35, -.8, e)] : [.92, -.15, -.25]; fp = [0, lerp(.35, 1, e), lerp(1, 0, e)]; w = an === 'catch' ? ss(at, .0, a.tl !== undefined ? .06 : .10) : 1; pole.set(sg * .8, -.75, -.15); if (e) pole.set(sg * .5, -.6, .5); else { /* palla in alto: mani ai lati con le dita in su; sotto il mento: gomiti larghi */ const hi = ss(B.y * S, p.h * .78, p.h * 1.08); if (hi > 0) { c = [c[0], lerp(c[1], -.22, hi), lerp(c[2], -.42, hi)]; fp = [0, lerp(fp[1], 1, hi), lerp(fp[2], .05, hi)]; pole.set(sg * .9, lerp(-.75, -.15, hi), lerp(-.15, -.30, hi)); } if (an === 'catch') { /* mentre la presa si chiude il braccio resta teso verso la palla */ t.copy(B).sub(sh); t.x += sg * .13; const l = t.length() || 1; if (l > L * .985) t.multiplyScalar(L * .985 / l); rate = 24; if (a.tl !== undefined) pole.x = sg * 1.15; } } }
        else if (an === 'pass') { if (!a.done) { c = [sg * .80, -.05, -.55]; fp = [0, .55, .9]; w = 1; pole.set(sg * .9, -.5, -.1); } else { t.set(-sg * .06, a.lob ? L * .55 : -L * .02, L * .95); rate = 30; curl = .1; roll = -1.5; } }
        else if (an === 'layup') { const hand = (a.side > 0) === (s === 'L'); if (at < a.rel) { if (hand) { const e = ss(at, a.tj * .6, a.tj + .12); c = [sg * lerp(.85, .1, e), lerp(-.2, -.85, e), lerp(-.3, -.35, e)]; fp = [0, lerp(.4, .5, e), 1]; w = 1; pole.set(sg * .4, -.6, .4); } else { if (at < a.tj + .06) { c = [sg * .92, -.1, -.2]; fp = [0, .5, 1]; w = 1; pole.set(sg * .8, -.7, 0); } else t.set(sg * .22, L * .1, L * .45); } } else if (hand) { t.set(0, L * .93, L * .34); curl = .3; } }
        else if (an === 'dunk') {
          const st = a.style, two = st === 'two' || st === 'rev', e = ss(at, a.tj, a.rel), grip = (off) => { // la mano passa sopra il ferro con la palla, poi le dita si agganciano e il polso scende
              const rx = ctx.rim[0], rz = ctx.rim[2], q = Math.atan2(p.x - rx, p.z - rz) + off, ox = Math.sin(q), oz = Math.cos(q), g = this._g ||= { i: V(), f: V(), n: V(), p: V() }, e = ss(at - a.rel, .03, .17), fi = lerp(-.55, 1.32, e), cf = Math.cos(fi), sf = Math.sin(fi), full = R.arm[s].palm / .82;
              g.i.set(-(cy * ox - sy * oz), 0, -(sy * ox + cy * oz)); g.f.copy(g.i).multiplyScalar(cf); g.f.y = sf; g.n.copy(g.i).multiplyScalar(sf); g.n.y = -cf; W2M(rx + ox * RIM, 3.05 - (ctx.rim[3] || 0) * (.35 - oz * Math.sign(rz) * RIM), rz + oz * RIM, g.p).addScaledVector(g.n, -.022).addScaledVector(g.f, -.010 - full);
              gp = g; t.copy(g.p).sub(sh); const hz = hyp(t.x, t.z), Lx = L * .965, d = t.y - (h.cr || 0) - Math.sqrt(Math.max(.04, Lx * Lx - hz * hz)); this.gd = this.gd === undefined ? d : Math.max(this.gd, d); abs = true; rate = 25; curl = lerp(.25, 1.18, ss(at - a.rel, .05, .13)); roll = -1.4; pole.set(sg * .8, -.1, .5); };
          if (at < a.rel) {
            if (two) { c = [sg * lerp(.92, .72, e), lerp(-.1, .1, e), lerp(-.2, st === 'rev' ? .1 : -.55, e)]; fp = [0, 1, lerp(.5, -.2, e)]; w = 1; pole.set(sg * .9, -.2, lerp(-.1, .5, e)); }
            else if (s === 'R') { c = st === 'mill' ? [-.35, lerp(-.2, .30, e), lerp(-.5, -.8, e)] : [lerp(-.8, -.1, e), lerp(-.3, .35, e), lerp(-.3, -.9, e)]; fp = [0, 1, .3]; w = 1; pole.set(-.8, -.2, st === 'toma' ? .5 : -.4); }
            else if (at < a.tj + .08) { c = [.92, -.1, 0]; fp = [0, .4, 1]; w = 1; } else t.set(.34, L * .25, L * .35);
          } else if (p.hang > 0) { if (s === 'R') grip(two ? .52 * (st === 'rev' ? -1 : 1) : .20); else if (two) grip(-.52 * (st === 'rev' ? -1 : 1)); else t.set(.42, -L * .15, L * .30); } else t.set(sg * .22, L * (s === 'R' || two ? .55 : -.1), L * .42);
        }
        else if (M || p.dribbling) { // palleggio e cambi
          const dsh = dribbleShape(p), Hh = dsh.H / S, first = M ? (H0 > 0) === (s === 'L') : mine, sw2 = M && MOVES[M].swap, ctl = M ? (sw2 ? (u < .5 ? first : !first) : first) : mine;
          const hover = Hh * (M === 'low' ? .56 : .74);
          if (ctl) {
            const near = M === 'back' ? 1 - ss(u, .30, .46) : 0, top = hover - rb * .1, gap = (B.y - top) / .10; // massimo morbido fra l'altezza della mano e la palla
            const vy = top + .10 * Math.log1p(Math.exp(clamp(gap, -30, 30))) * (gap > 30 ? 0 : 1) + (gap > 30 ? B.y - top : 0), up = ss(vy - B.y, .02, .30); vb = V2.set(lerp(B.x, lerp(B.x, sg * .32 * K / S, .35), up), lerp(vy, B.y, near), B.z);
            c = [sg * lerp(M && sw2 && u < .5 ? .72 : .30, .45, near), lerp(.90, .35, near), lerp(-.12, lerp(.2, -.8, clamp(u / .42, 0, 1)), near)]; fp = [-sg * lerp(.25, .5, near), lerp(lerp(-.30, -.05, up), -.75, near), lerp(1, .1, near)]; w = 1;
            t.copy(vb).sub(sh); rate = 22; curl = .18; roll = -1.35; pole.set(sg * .85, -.1, -.75); if (near > .5) pole.set(sg, -.2, .2);
          } else { t.set(sg * .16, -L * .50, L * (.46 + .12 * run)); pole.set(sg * .75, -1, -.35); if (p.protect || (ctx.press && !M)) t.set(sg * .24, -L * .20, L * .62); curl = .3; roll = -.6; rate = 11; if (!p.protect && !M) t.lerp(swing, gt * lerp(.35, .85, run)); if (M === 'spin') t.set(sg * .2, -L * .25, L * .35); }
        }
      }
      if (fall > 0) { t.lerp(tmp2.set(sg * .28, -L * .9, -L * .42), fall); curl = .05; }
      // --- uscita
      if (!abs) t.applyAxisAngle(V.up ||= new THREE.Vector3(0, 1, 0), P.sy * .55 + this.k.hyaw * .5); t.add(sh);
      /* la mano si ferma sul corpo di chi ha vicino, non ci entra */
      if (ctx.near && !abs && !(c && has)) for (const o of ctx.near) { W2M(o.x, o.y, o.z, V3); const top = V3.y + o.h / S * .93; if (t.y > top + .12 || t.y < V3.y + .45) continue; const r = .205 / S, dx = t.x - sh.x, dz = t.z - sh.z, fx = sh.x - V3.x, fz = sh.z - V3.z, A = dx * dx + dz * dz, Bq = fx * dx + fz * dz, C2 = fx * fx + fz * fz - r * r; if (A < 1e-4 || C2 <= 0 || Bq >= 0) continue; const D = Bq * Bq - A * C2; if (D <= 0) continue; const u = (-Bq - Math.sqrt(D)) / A; if (u >= 1) continue; const k = ss(1 - Math.sqrt(Math.max(0, r * r - D / A)) / r, 0, .3) * (1 - ss(t.y, top, top + .12)); t.x = lerp(t.x, sh.x + dx * u, k); t.z = lerp(t.z, sh.z + dz * u, k); }
      const o = P.hand[s], held = has || (fin && !a.done), on = !!c && held; if (this.rs) { h.p.copy(t); h.v.set(0, 0, 0); h.w = h.w_ = 0; h.out.copy(t); h.ov.set(0, 0, 0); }
      // quando la mano lascia la palla riparte da dov'era, con la stessa velocita'
      if ((h.on && !on) || (h.gp && !gp)) { h.p.copy(h.out); h.v.copy(h.ov).clampLength(0, h.gp ? 1.5 : 7); h.w = h.w_ = 0; h.gr = h.gr_ = 0; } h.on = on; h.gp = !!gp;
      if (on) { const n = V3.set(...c).normalize(); if (!h.c) { h.c = n.clone(); h.cv = V(); h.g = V(...fp).normalize(); h.gv = V(); } if (h.w < .02) { h.c.copy(n); h.cv.set(0, 0, 0); h.g.set(...fp).normalize(); h.gv.set(0, 0, 0); } spr3(h.c, h.cv, n, 34, dt); h.c.normalize(); spr3(h.g, h.gv, V3.set(...fp).normalize(), 34, dt); }
      spr3(h.p, h.v, t, Math.min(rate * 1.6, 40), dt); spr(h, 'w', on ? w : 0, on ? (h.full ? 42 : 27) : 24, dt); h.full = on && (h.full || h.w > .97); h.w = clamp(h.w, 0, 1); spr3(h.pole, h.polev, pole.normalize(), 20, dt); spr(h, 'curl', on ? .30 : curl, 22, dt); spr(h, 'roll', roll, 17, dt);
      let ow = 0; o.p.copy(h.p); { const rx = o.p.x - sh.x, ry = o.p.y - sh.y, rz = o.p.z - sh.z, g = L * L * .165 - rx * rx - ry * ry - rz * rz, e = L * L * .07, q = (g + Math.sqrt(g * g + e * e)) * .5; o.p.z += (Math.sqrt(rz * rz + q) - Math.sqrt(rz * rz + 1e-5)) * ss(rz, -.35 * L, .05 * L); } if (on) { const n = V3.copy(h.c).negate(), f = V2b.copy(h.g); f.addScaledVector(n, -f.dot(n)).normalize(); tmp.copy(vb).addScaledVector(h.c, rb + .016).addScaledVector(f, -R.arm[s].palm); this.miss = tmp.distanceTo(sh) - L; this.mn = Math.min(this.mn, this.miss); const q = h.w * (1 - ss(this.miss, .16, .52)); o.p.lerp(tmp, q); ow = q; spr3(h.n, h.nv, n, h.ow < .05 ? 400 : 60, dt); spr3(h.f, h.fv, f, h.ow < .05 ? 400 : 60, dt); }
      if (gp) { h.gr ??= 0; spr(h, 'gr', 1, gp.r || 38, dt); o.p.lerp(gp.p, h.gr); ow = 1; spr3(h.n, h.nv, gp.n, 60, dt); spr3(h.f, h.fv, gp.f, 60, dt); }
      if (s === 'R' && post && this.snap > 0) { ow = this.snap * .9; spr3(h.n, h.nv, V3.set(0, -.85, -.5), 36, dt); spr3(h.f, h.fv, V3.set(0, -.45, .9), 36, dt); }
      spr(h, 'ow', ow, gp && gp.r || 38, dt); h.ow = clamp(h.ow, 0, 1); o.pole.copy(h.pole); o.curl = h.curl; o.roll = h.roll; o.o = h.ow; o.n.copy(h.n); o.f.copy(h.f);
      if (dt > 0 && !this.rs) { // il braccio e' veloce ma umano: niente mano che si teletrasporta o che scavalca la spalla in un fotogramma
        const hold = on || gp, da = V3.copy(h.out).sub(sh), db = V4.copy(o.p).sub(sh), la = da.length(), lb = db.length(); if (la > .05 && lb > .05) { da.divideScalar(la); db.divideScalar(lb); const g = da.angleTo(db), m = (hold ? 32 : 24) * dt; if (g > m && g < 3.1) { db.lerpVectors(da.clone().multiplyScalar(Math.sin(g - m)), db.clone().multiplyScalar(Math.sin(m)), .5).normalize(); o.p.copy(sh).addScaledVector(db, lb); } }
        V3.copy(o.p).sub(h.out); const l = V3.length(), m = (hold ? 24 : 15) * dt; if (l > m) o.p.copy(h.out).addScaledVector(V3, m / l);
      }
      if (dt > 0) { h.ov.copy(o.p).sub(h.out).divideScalar(dt); h.out.copy(o.p); }
    }
    if (!post) this.snap = 0;
  }
}
