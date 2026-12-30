// Dalla simulazione alla posa: passi, corsa, palleggio, tiro, difesa, esultanze.
import * as THREE from 'three';
import { Rig, qEuler } from './rig.js';
import { SHOT, MOVES, BALL_R, dribbleShape, clamp, lerp, ss, wrap, hyp } from './moves.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), tmp = V(), tmp2 = V(), SIDE = { L: 1, R: -1 };
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const PER = [[.4, 1.25], [1.5, 1.02], [3, .76], [4.5, .67], [6, .60], [7.6, .545]];
const period = (v) => { for (let i = 1; i < PER.length; i++) if (v < PER[i][0]) { const a = PER[i - 1], b = PER[i]; return lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]), 0, 1)); } return .545; };

export class Animator {
  constructor(ch, id = 0) {
    this.ch = ch; this.rig = new Rig(ch); this.id = id; this.t = id * 1.7; this.ph = id * .37 % 1; this.S = ch.scaleK;
    this.foot = { L: this.mkFoot(), R: this.mkFoot() }; this.init = false; this.warp = -1;
    this.k = { drop: .03, pitch: 0, roll: 0, hyaw: 0, sp: .05, sy: 0, sr: 0, hy: 0, hp: 0, width: .13, air: 0, comp: 0, compV: 0, stag: 0, hx: 0, hz: 0 };
    this.h = { L: { p: V(.3, .9, .1), w: 0, pole: V(1, 0, -1), curl: .4, roll: 0 }, R: { p: V(-.3, .9, .1), w: 0, pole: V(-1, 0, -1), curl: .4, roll: 0 } };
    this.pv = V(); this.acc = V(); this.wasAir = false;
  }
  mkFoot() { return { x: 0, z: 0, y: 0, yaw: 0, pitch: 0, sw: false, s: 0, fx: 0, fz: 0, fy: 0, tx: 0, tz: 0, tyaw: 0, idle: false }; }

  /** p: stato del giocatore (interpolato) · ball: {x,y,z} mondo · ctx: {hold, look:[x,y,z], open, stance...} */
  update(dt, p, ball, ctx = {}) {
    dt = Math.min(dt, .05); const S = this.S, k = this.k, P = this.rig.pose, R = this.rig, a = p.act, an = a ? a.n : '', at = a ? a.t : 0, has = !!ctx.has; this.t += dt;
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), v = hyp(p.vx, p.vz), vf = (p.vx * sy + p.vz * cy), vl = (p.vx * cy - p.vz * sy);
    const reset = !this.init || (p.warp || 0) !== this.warp || hyp(p.x - this.lx, p.z - this.lz) > 1.2; if (reset) { this.resetFeet(p); this.pv.set(p.vx, 0, p.vz); }
    this.lx = p.x; this.lz = p.z; this.acc.lerp(tmp.set((p.vx - this.pv.x) / Math.max(dt, .001), 0, (p.vz - this.pv.z) / Math.max(dt, .001)), 1 - Math.exp(-9 * dt)); this.pv.set(p.vx, 0, p.vz); const af = clamp(this.acc.x * sy + this.acc.z * cy, -14, 14), al = clamp(this.acc.x * cy - this.acc.z * sy, -14, 14);
    const air = p.y > .02, run = ss(v, 1.6, 6.2), mv = ss(v, .3, 1.4); ctx.K = p.h / 1.95;
    // ---------------------------------------------------------- parametri del corpo
    let T = { drop: .025 + .03 * mv, width: lerp(.125, .055, run), sp: .05 + .10 * run, pitch: .02 + .10 * run + af * .009, roll: -al * .010 - vl * .012, hyaw: 0, sy: 0, sr: 0, hx: 0, hz: 0, rate: 9, out: .12, lead: 0 };
    if (has && p.dribbling) { T.drop = p.protect ? .17 : lerp(.105, .07, run); T.sp = p.protect ? .30 : lerp(.17, .20, run); T.width = lerp(.19, .07, run); T.sy = p.protect ? p.hand * .55 : -p.hand * .10; }
    if (p.stance) { T.drop = .185; T.sp = .30; T.pitch = .10; T.width = .27; T.out = .30; T.roll *= .5; }
    const M = a && a.kind === 'move' ? an : null, u = a ? clamp(at / a.d, 0, 1) : 0, H0 = M ? a.h0 : p.hand;
    if (M) {
      const bell = Math.sin(Math.PI * u); T.rate = 15; T.drop = { front: .16, low: .27, legs: .19, back: .13, spin: .14, hesi: .06, step: .12 }[M] + .03 * bell; T.sp = { front: .24, low: .42, legs: .28, back: .10, spin: .16, hesi: .06, step: .02 }[M]; T.width = { front: .24, low: .27, legs: .17, back: .18, spin: .13, hesi: .15, step: .16 }[M];
      const d = -H0; T.roll = { front: -.16, low: -.12, legs: -.05, back: -.12, spin: .05, hesi: 0, step: 0 }[M] * d * lerp(-.7, 1, ss(u, .15, .7)); T.sy = { front: .32, low: .22, legs: .30, back: -.35, spin: .1, hesi: .15, step: 0 }[M] * d * Math.cos(Math.PI * u) * -1; T.hx = d * .05 * lerp(-1, 1, u) * (M === 'spin' ? 0 : 1); T.lead = M === 'legs' ? -H0 : 0; if (M === 'hesi') { T.drop = lerp(.15, -.0, bell); T.sp = .05; } if (M === 'step') T.pitch = lerp(.18, -.14, ss(u, .1, .6));
    }
    if (a && a.kind === 'shot') { const cr = an === 'ft' ? ss(at, .05, .28) * (1 - ss(at, .32, .55)) : ss(at, 0, .16) * (1 - ss(at, .20, .34)); T = { ...T, drop: .03 + .17 * cr, sp: .05 + .12 * cr - .05 * ss(at, .3, .5), pitch: a.stepb ? -.10 : .0, width: .12, sy: .16, roll: 0, rate: 18, out: .08 }; }
    if (an === 'fake') { const cr = ss(at, .02, .22) * (1 - ss(at, .28, .44)); T.drop = .15 - .10 * cr; T.sp = .16 - .10 * cr; T.width = .15; T.sy = .12; T.rate = 16; }
    if (a && a.kind === 'fin') { const j = ss(at, a.tj - .16, a.tj) * (1 - ss(at, a.tj, a.tj + .14)); T.drop = .05 + .15 * j; T.sp = .10; T.pitch = .10; T.rate = 16; if (an === 'dunk') { const w = ss(at, a.tj + .04, a.rel - .12) * (1 - ss(at, a.rel - .10, a.rel + .02)); T.sp = lerp(.05, -.22, w) + .35 * ss(at, a.rel - .04, a.rel + .08); T.sy = -.25 * w; } else T.sy = -a.side * .18 * ss(at, a.tj, a.rel); }
    if (an === 'pass') { T.sp = .08 + .16 * ss(at, .06, .16) * (1 - ss(at, .24, .36)); T.drop = .08; T.rate = 16; }
    if (an === 'steal') { const r = ss(at, 0, .13) * (1 - ss(at, .22, .44)); T.drop = .20; T.sp = .34 + .16 * r; T.width = .24; T.sy = -(a.side || 1) * .4 * r; T.rate = 16; }
    if (an === 'contest') { T.drop = .04; T.sp = 0; T.width = .16; T.rate = 14; }
    if (an === 'jump') { T.sp = air ? -.04 : .2; T.drop = air ? 0 : .2; T.rate = 18; }
    if (an === 'stag') { const w = 1 - ss(at, a.d * .5, a.d); T.sp = -.20 * w; T.pitch = -.16 * w; T.roll = (a.dx * cy - a.dz * sy) * -.22 * w; T.drop = .16; T.width = .22; T.rate = 14; }
    if (an === 'screen') { T.drop = .09; T.width = .27; T.sp = .06; }
    if (an === 'cele') { T.drop = .02 + .05 * Math.abs(Math.sin(this.t * 5)); T.sp = -.05; } if (an === 'sad') { T.sp = .22; T.drop = .02; }
    let fall = 0; if (an === 'fall') { fall = ss(at, 0, .30) * (1 - ss(at, 1.05, a.d)); T.rate = 16; }
    const D = (n, r = T.rate) => { k[n] = damp(k[n], T[n], r, dt); }; for (const n of ['drop', 'sp', 'pitch', 'roll', 'width', 'sy', 'sr', 'hx', 'hz']) D(n);
    // molla di atterraggio
    if (this.wasAir && !air) k.compV += clamp(-(this.lvy || -2), 0, 5) * .55; this.wasAir = air; this.lvy = p.vy; k.compV += (-k.comp * 190 - k.compV * 19) * dt; k.comp += k.compV * dt; k.comp = clamp(k.comp, -.02, .22);
    // ---------------------------------------------------------- passi
    this.steps(dt, p, v, vf, vl, run, T, air, M, u);
    const strafe = v > .5 ? clamp(Math.atan2(vl, Math.max(Math.abs(vf), .001)) * Math.sign(vf || 1), -.7, .7) * (vf < -.3 ? -.5 : 1) : 0; k.hyaw = damp(k.hyaw, M || a && a.kind ? strafe * .3 : strafe * .55, 9, dt);
    const ph = this.ph * Math.PI * 2, st = v > .35 && !air ? mv : 0, duty = this.duty, bob = Math.cos(2 * (ph - Math.PI * duty));
    P.hip.set(k.hx + st * .018 * Math.sin(ph - Math.PI * duty + Math.PI / 2) * (1 - run * .5), R.hipY - k.drop - k.comp - .012 + st * lerp(.010, -.030, run) * bob, k.hz - .02 - k.sp * .16); const breath = Math.sin(this.t * 1.9) * .004; P.hip.y += breath * (1 - st);
    const tw = st * lerp(.09, .20, run) * Math.cos(ph); let hipP = k.pitch, hipRo = k.roll + st * .035 * Math.sin(ph) * (1 - run * .4);
    P.sp = k.sp + breath * 2; P.sy = k.sy - k.hyaw * .9 + tw * 1.9; P.sr = -k.roll * .5;
    if (fall > 0) { P.hip.y = lerp(P.hip.y, .17, fall); P.hip.z -= .18 * fall; hipP = lerp(hipP, -.42, fall); P.sp = lerp(P.sp, .28, fall); }
    if (an === 'dunk' && p.hang > 0) hipP = -.10;
    qEuler(P.hipR, hipP, k.hyaw - tw, hipRo);
    // ---------------------------------------------------------- piedi in spazio modello
    const W2M = (x, y, z, o) => { const dx = x - p.x, dz = z - p.z; return o.set((cy * dx - sy * dz) / S, (y - p.y) / S, (sy * dx + cy * dz) / S); };
    k.air = damp(k.air, air ? 1 : 0, air ? 22 : 30, dt); let need = 0;
    for (const s of ['L', 'R']) {
      const f = this.foot[s], pf = P.foot[s], sg = SIDE[s]; W2M(f.x, f.y + p.y, f.z, pf.p); pf.yaw = wrap(f.yaw - p.yaw); pf.pitch = f.pitch; pf.air = false; pf.out = T.out;
      if (k.air > .001) { // gambe in volo
        let ax = sg * .125, ay = P.hip.y - R.legLen * .93, az = -.10, pt = .62; const vy = p.vy || 0;
        if (an === 'layup') { const drive = (a.side > 0) === (s === 'L'), e = ss(at, a.tj, a.tj + .16) * (1 - ss(at, a.rel + .06, a.d - .05)); if (drive) { ay = lerp(ay, P.hip.y - .52, e); az = lerp(az, .26, e); pt = lerp(.6, .35, e); } else { az = -.16 - .1 * e; pt = .75; } }
        else if (an === 'dunk') { const e = ss(at, a.tj, a.tj + .2); const w = p.hang > 0 ? .4 : 1; ay = P.hip.y - R.legLen * lerp(.9, s === 'L' ? .62 : .74, e * w); az = (s === 'L' ? .10 : -.30) * e; pt = .7; }
        else if (an === 'shoot') { ay = P.hip.y - R.legLen * lerp(.965, .985, ss(at, .4, .6)); az = .02 + (a.stepb ? .12 : .03); pt = lerp(.75, .25, ss(at, .62, .95)); }
        else if (an === 'jump') { ay = P.hip.y - R.legLen * (vy > 0 ? .88 : .94); az = -.14 + (s === 'L' ? .10 : -.04); pt = lerp(.8, .3, clamp(-vy / 3, 0, 1)); }
        const wA = k.air; pf.p.x = lerp(pf.p.x, ax, wA); pf.p.y = lerp(pf.p.y, Math.max(ay - R.leg[s].toeY, -p.y / S), wA); pf.p.z = lerp(pf.p.z, az, wA); pf.yaw = lerp(pf.yaw, sg * .12, wA); pf.pitch = lerp(pf.pitch, pt, wA); pf.air = true;
      }
      if (fall > 0) { pf.p.x = lerp(pf.p.x, sg * .22, fall); pf.p.z = lerp(pf.p.z, .52 + (s === 'L' ? .12 : 0), fall); pf.p.y = lerp(pf.p.y, 0, fall); pf.yaw = lerp(pf.yaw, sg * .3, fall); pf.pitch = lerp(pf.pitch, -.25, fall); }
      // il bacino scende se la gamba non arriva
      if (!air && !f.sw) { const l = R.leg[s]; tmp.copy(l.U0).applyQuaternion(P.hipR).add(P.hip); qEuler(R.W.hips, pf.pitch, pf.yaw, 0); tmp2.copy(l.A0).applyQuaternion(R.W.hips).add(pf.p); tmp2.y += l.toeY; const dx = tmp.x - tmp2.x, dz = tmp.z - tmp2.z, dh = hyp(dx, dz), Lm = R.legLen * .992, mh = Math.sqrt(Math.max(.05, Lm * Lm - dh * dh)); need = Math.max(need, tmp.y - tmp2.y - mh); }
    }
    this.sink = damp(this.sink || 0, clamp(need, 0, .22), need > (this.sink || 0) ? 40 : 12, dt); P.hip.y -= this.sink;
    // ---------------------------------------------------------- sguardo
    const lk = ctx.look; if (lk) { W2M(lk[0], lk[1], lk[2], tmp); const hyw = clamp(Math.atan2(tmp.x, tmp.z), -1.25, 1.25), hd = Math.hypot(tmp.x, tmp.z); T.hy = hyw - (P.sy * .8 + k.hyaw - tw * .2); T.hp = clamp(-Math.atan2(tmp.y - 1.75, Math.max(hd, .3)), -.75, .6) - hipP * .8 - P.sp * .55; } else { T.hy = 0; T.hp = 0; }
    if (an === 'sad') T.hp = .45; if (an === 'cele') T.hp = -.25; k.hy = damp(k.hy, clamp(T.hy, -1.1, 1.1), 10, dt); k.hp = damp(k.hp, T.hp, 10, dt); P.hy = k.hy; P.hp = k.hp; P.hr = -k.roll * .4;
    R.torso();
    // ---------------------------------------------------------- mani
    this.hands(dt, p, ball, ctx, { a, an, at, M, u, H0, v, run, st, ph, air, fall, vf }, W2M); R.limbs();
    if (this.ch.eyes) { this.bl = (this.bl ?? 2) - dt; const b = this.bl < .1 ? 1 : 0; if (this.bl < 0) this.bl = 2 + (Math.sin(this.t * 97) * .5 + .5) * 3; }
    this.ch.root.position.set(p.x, p.y, p.z); this.ch.root.rotation.y = p.yaw; this.init = true; this.warp = p.warp || 0;
  }

  resetFeet(p) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); for (const n of ['L', 'R']) { const f = this.foot[n], w = SIDE[n] * .14 * this.S; Object.assign(f, { x: p.x + c * w, z: p.z - s * w, y: 0, yaw: p.yaw + SIDE[n] * .14, pitch: 0, sw: false, s: 0 }); } }

  /** Pianificatore dei passi: il piede d'appoggio resta fermo nel mondo, l'altro vola verso il prossimo appoggio. */
  steps(dt, p, v, vf, vl, run, T, air, M, u) {
    const S = this.S, side = Math.abs(vl) / (v + .01), low = p.stance || M; let per = period(v); if (low) per = lerp(per, .50, .75); per = lerp(per, Math.min(per, .56), side * .6); const duty0 = this.duty = lerp(lerp(.62, .31, ss(v, 1.2, 6)), .5, low ? .6 : 0); const sd = p.stance || M ? ss(side, .45, .85) : 0; if (sd > 0) { const p2 = clamp(1.28 / Math.max(v, .5), .30, .62); per = lerp(per, p2, sd); this.duty = lerp(duty0, clamp(.44 / (Math.max(v, .5) * p2), .32, .62), sd); } const duty = this.duty; const moving = v > .35, ux = moving ? p.vx / v : 0, uz = moving ? p.vz / v : 0;
    const home = (n, yaw, x, z, w, o) => { const sg = SIDE[n], c = Math.cos(yaw), s = Math.sin(yaw), lx = sg * w * S, lz = ((T.lead || 0) * sg * .20 - .015) * S; o[0] = x + c * lx + s * lz; o[1] = z - s * lx + c * lz; return o; }, o = this._o ||= [0, 0];
    if (air) { for (const n of ['L', 'R']) { const f = this.foot[n]; home(n, p.yaw, p.x, p.z, .15, o); f.x = o[0]; f.z = o[1]; f.yaw = p.yaw + SIDE[n] * .14; f.y = 0; f.pitch = 0; f.sw = false; } this.mv = false; return; }
    if (moving && !this.mv) { // parte con il piede piu' arretrato
      const bk = (n) => (this.foot[n].x - p.x) * ux + (this.foot[n].z - p.z) * uz; this.ph = bk('L') < bk('R') ? duty : (duty + .5) % 1; }
    this.mv = moving; if (moving) this.ph = (this.ph + dt / per) % 1;
    for (const n of ['L', 'R']) {
      const f = this.foot[n], sg = SIDE[n], other = this.foot[n === 'L' ? 'R' : 'L']; const out = sg * (p.stance ? .32 : .14);
      if (moving) {
        const q = (this.ph + (n === 'R' ? .5 : 0)) % 1, sw = q >= duty;
        if (sw && (!f.sw || f.idle)) { f.rx = undefined; f.sw = true; f.idle = false; f.fx = f.x; f.fz = f.z; f.fy = f.y; f.fp = f.pitch; f.fyaw = f.yaw; }
        if (sw) {
          const s = (q - duty) / (1 - duty), Ts = (1 - duty) * per, A = Math.min(v * duty * per * .5, .60); if (f.rx === undefined || s < f.ps) { f.rx = f.x - p.x; f.rz = f.z - p.z; } f.ps = s;
          home(n, p.yaw, 0, 0, this.k.width, o); const tx = o[0] + ux * A, tz = o[1] + uz * A, s2 = s * s, s3 = s2 * s, h1 = s3 - 2 * s2 + s, h2 = 3 * s2 - 2 * s3, h3 = s3 - s2, m0 = -Ts * .55, m1 = -Ts * .45; f.x = p.x + f.rx * (1 - h2) + tx * h2 + p.vx * (m0 * h1 + m1 * h3); f.z = p.z + f.rz * (1 - h2) + tz * h2 + p.vz * (m0 * h1 + m1 * h3);
          const lift = lerp(.06, .40, ss(v, 1.4, 7)) * (low ? .5 : 1) * (vf < -.5 ? .6 : 1); f.y = (lerp(f.fy, 0, s) + lift * Math.sin(Math.PI * Math.pow(s, .72)) * (1 - .25 * s)) * S; f.pitch = lerp(lerp(f.fp, .25 + .85 * run, ss(s, 0, .3)), vf > 1 && !low ? -.28 : .05, ss(s, .35, .95)); f.yaw = f.fyaw + wrap(p.yaw + out - f.fyaw) * ss(s, 0, .85);
        } else { if (f.sw) { f.sw = false; f.y = 0; } const qs = q / duty; f.y = 0; f.pitch = damp(f.pitch, (vf > .5 ? ss(qs, .5, 1) * lerp(.55, .95, run) : ss(qs, .7, 1) * .3), 26, dt); this.pivot(f, p, out, dt); const far = hyp(f.x - p.x, f.z - p.z) / S; if (far > .95) { f.x = lerp(f.x, p.x, .10); f.z = lerp(f.z, p.z, .10); } }
      } else {
        home(n, p.yaw, p.x, p.z, this.k.width, o);
        if (f.sw) { f.s = f.idle ? f.s + dt / .20 : Math.max(f.s, 0) + dt / .16; if (!f.idle) { f.idle = true; f.s = 0; f.fx = f.x; f.fz = f.z; f.fy = f.y; f.fp = f.pitch; f.fyaw = f.yaw; } const s = clamp(f.s, 0, 1), e = ss(s, 0, 1); f.x = lerp(f.fx, o[0], e); f.z = lerp(f.fz, o[1], e); f.y = lerp(f.fy, 0, e) + .045 * Math.sin(Math.PI * s) * S; f.pitch = lerp(f.fp, 0, e); f.yaw = f.fyaw + wrap(p.yaw + out - f.fyaw) * e; if (s >= 1) { f.sw = false; f.idle = false; f.y = 0; f.s = 0; } }
        else { f.pitch = damp(f.pitch, 0, 14, dt); f.y = 0; this.pivot(f, p, out, dt); const er = hyp(f.x - o[0], f.z - o[1]) / S, ey = Math.abs(wrap(p.yaw + out - f.yaw)); if (!other.sw && (er > .11 || ey > .42)) { f.sw = true; f.idle = true; f.s = 0; f.fx = f.x; f.fz = f.z; f.fy = 0; f.fp = f.pitch; f.fyaw = f.yaw; } }
      }
    }
  }
  pivot(f, p, out, dt) { const e = wrap(p.yaw + out - f.yaw), m = .75; if (Math.abs(e) > m) { f.yaw += (Math.abs(e) - m) * Math.sign(e) * (1 - Math.exp(-25 * dt)); f.pitch = Math.max(f.pitch, .3); } }

  hands(dt, p, ball, ctx, q, W2M) {
    const { a, an, at, M, u, H0, v, run, st, ph, air, fall } = q, R = this.rig, P = R.pose, L = R.armLen, S = this.S, K = ctx.K, has = !!ctx.has, rb = BALL_R / S; const B = W2M(ball.x, ball.y, ball.z, this._B ||= V());
    const A0 = a ? a.src || a : null, post = a && a.kind === 'shot' && a.done, fin = a && a.kind === 'fin';
    for (const s of ['L', 'R']) {
      const sg = SIDE[s], h = this.h[s], sh = R.P['uarm' + s], t = tmp.set(0, 0, 0), pole = tmp2.set(sg * .55, -.25, -.8); let w = 0, c = null, fp = null, curl = .38, roll = .1, rate = 14, abs = false; const mine = (p.hand > 0) === (s === 'L');
      // --- braccio libero: oscilla con la corsa
      const sw = -sg * Math.cos(ph) * st; t.set(sg * lerp(.05, .015, run), -L * lerp(.965, .62, run) + Math.max(0, sw) * L * .22 * run, L * lerp(.10, .22, run) + sw * L * lerp(.20, .50, run)); if (sw > 0) t.x -= sg * .10 * run * sw; curl = lerp(.38, .75, run);
      if (p.stance) { const on = ctx.onBall, up = on ? (s === 'R') : false; t.set(sg * (up ? .12 : on ? .30 : .36), up ? -.02 : -L * .52, L * (up ? .62 : .52)); t.y += Math.sin(this.t * 7 + sg) * .02; pole.set(sg, -.7, -.35); curl = .12; roll = -1.3; }
      else if (ctx.open) { t.set(-sg * .02, -L * .22, L * .62); pole.set(sg * .8, -.8, -.2); curl = .15; roll = -.9; }
      if (an === 'screen') { t.set(-sg * .16, -L * .42, L * .30); pole.set(sg, -.5, .3); curl = .8; }
      if (an === 'contest') { t.set(sg * .04, s === 'R' ? L * .93 : -L * .3, s === 'R' ? L * .22 : L * .55); curl = .08; rate = 20; roll = -1.2; }
      if (an === 'jump') { const e = ctx.reb ? 1 : s === 'R' ? 1 : .55; W2M(ball.x, ball.y, ball.z, t).sub(sh); const l = t.length() || 1, m = L * .985; if (l > m) t.multiplyScalar(m / l); if (hyp(t.x, t.z) > L * .7 || t.y < .1) t.set(sg * .06, L * .93, L * .22); if (e < 1) { t.set(sg * .36, L * .02, L * .45); } curl = .1; rate = 18; pole.set(sg * .8, 0, -.4); roll = -1.2; }
      if (an === 'steal') { const r = ss(at, 0, .12) * (1 - ss(at, .24, .44)); if ((a.side > 0) === (s === 'L')) { W2M(ball.x, ball.y, ball.z, t).sub(sh); const l = t.length() || 1; t.multiplyScalar(Math.min(1, L * .97 / l)); t.lerp(tmp2.set(sg * .3, -L * .4, L * .5), 1 - r); pole.set(sg * .8, -.6, -.3); rate = 26; curl = .1; } }
      if (an === 'stag') { t.set(sg * L * .72, -L * (.15 + (s === 'L' ? .1 : 0)), L * .25); pole.set(sg * .3, -.8, -.5); rate = 12; curl = .2; }
      if (an === 'cele') { const b = Math.sin(this.t * 9 + sg); if (a.v === 0) { t.set(sg * .16, L * .92, L * .10 + b * .03); curl = .9; } else if (a.v === 1) { s === 'R' ? t.set(-.02, -L * .05 + Math.abs(b) * .16, L * .42) : t.set(sg * .1, -L * .8, .05); curl = 1; } else { t.set(sg * L * .80, L * .28 + b * .04, L * .1); curl = .1; } }
      if (an === 'sad') { t.set(sg * .05, -L * .60, -.0); pole.set(sg, -.05, -.3); curl = .3; }
      // --- mani sulla palla
      if (has || post || (fin && at < a.rel + .5)) {
        if (a && a.kind === 'shot') {
          if (s === 'R') { if (!post) { const e = ss(at, .10, .36); c = [lerp(-.55, 0, e), lerp(-.35, -.55, e), lerp(-.55, -.80, e)]; fp = [0, 1, lerp(.5, -.3, e)]; w = 1; pole.set(-.25, -.5, .85); } else { const e = ss(at, A0.t0r ??= at, A0.t0r + .10), d = ss(at, .92, 1.12); t.set(.03, lerp(L * .955, -L * .6, d), lerp(L * .30, L * .2, d)); rate = 26; pole.set(-.3, -.4, .8); this.snap = e * (1 - d); curl = .25; } }
          else { if (at < SHOT.rel - .06 && !post) { c = [.94, -.05, -.25]; fp = [0, 1, .15]; w = 1; pole.set(.75, -.6, .3); } else { const d = ss(at, .85, 1.1); t.set(.10, lerp(L * .74, -L * .7, d), lerp(L * .50, .1, d)); pole.set(.55, -.8, .35); rate = 12; curl = .1; roll = -.8; } }
        } else if (an === 'fake' || an === 'catch' || an === 'inb' || (!a && !p.dribbling)) { const e = an === 'fake' ? ss(at, .08, .24) * (1 - ss(at, .30, .44)) : 0; c = s === 'R' ? [lerp(-.92, 0, e), lerp(-.2, -.55, e), lerp(-.35, -.8, e)] : [.92, -.15, -.25]; fp = [0, lerp(.35, 1, e), lerp(1, 0, e)]; w = an === 'catch' ? ss(at, .0, .10) : 1; pole.set(sg * .8, -.75, -.15); if (e) pole.set(sg * .5, -.6, .5); }
        else if (an === 'pass') { if (!a.done) { c = [sg * .80, -.05, -.55]; fp = [0, .55, .9]; w = 1; pole.set(sg * .9, -.5, -.1); } else { t.set(-sg * .06, a.lob ? L * .55 : -L * .02, L * .95); rate = 30; curl = .1; roll = -1.5; } }
        else if (an === 'layup') { const hand = (a.side > 0) === (s === 'L'); if (at < a.rel) { if (hand) { const e = ss(at, a.tj * .6, a.tj + .12); c = [sg * lerp(.85, .1, e), lerp(-.2, -.85, e), lerp(-.3, -.35, e)]; fp = [0, lerp(.4, .5, e), 1]; w = 1; pole.set(sg * .4, -.6, .4); } else { if (at < a.tj + .06) { c = [sg * .92, -.1, -.2]; fp = [0, .5, 1]; w = 1; pole.set(sg * .8, -.7, 0); } else t.set(sg * .22, L * .1, L * .45); } } else if (hand) { t.set(0, L * .93, L * .34); curl = .3; } }
        else if (an === 'dunk') { if (at < a.rel) { if (s === 'R') { const e = ss(at, a.tj, a.rel); c = [lerp(-.8, -.1, e), lerp(-.3, .35, e), lerp(-.3, -.9, e)]; fp = [0, 1, .3]; w = 1; pole.set(-.8, -.2, -.4); } else if (at < a.tj + .08) { c = [.92, -.1, 0]; fp = [0, .4, 1]; w = 1; } else t.set(.34, L * .25, L * .35); } else if (s === 'R') { if (p.hang > 0) { W2M(ctx.rim[0], 3.09, ctx.rim[2], t).sub(sh); abs = true; rate = 40; curl = .9; } else { t.set(0, L * .8, L * .4); } } }
        else if (M || p.dribbling) { // palleggio e cambi
          const dsh = dribbleShape(p), Hh = dsh.H / S, first = M ? (H0 > 0) === (s === 'L') : mine, sw2 = M && MOVES[M].swap, ctl = M ? (sw2 ? (u < .5 ? first : !first) : first) : mine;
          const hover = Hh * (M === 'low' ? .56 : .74);
          if (ctl) {
            const near = M === 'back' && u < .42; const by = B.y; const on = near || by > hover - rb * .4; c = M && sw2 && u < .5 ? (near ? [sg * .5, .1, .85 * (u < .2 ? -1 : 1) * -1] : [sg * .82, .52, -.1]) : [sg * .30, .95, -.12]; if (near) c = [sg * lerp(.6, .3, u / .42), .35, lerp(.2, -.8, u / .42)]; fp = near ? [-sg * .5, -.75, .1] : [-sg * .25, -.30, 1]; w = on ? 1 : .0;
            t.copy(B).sub(sh); t.x += sg * .03; t.y = Math.max(hover + rb, by + rb) - sh.y; if (M && u > .5) { t.x = lerp(t.x, sg * .34 * K / S - sh.x, .5); } rate = 26; curl = .18; roll = -1.35; pole.set(sg * .85, -.1, -.75); if (near) pole.set(sg, -.2, .2);
          } else { t.set(sg * .16, -L * .50, L * (.46 + .12 * run)); pole.set(sg * .75, -1, -.35); if (p.protect || (ctx.press && !M)) t.set(sg * .24, -L * .20, L * .62); curl = .3; roll = -.6; rate = 11; if (run > .6 && !p.protect) t.set(sg * .03, -L * .55 + Math.max(0, sw) * .1, L * (.2 + .45 * sw)); if (M === 'spin') t.set(sg * .2, -L * .25, L * .35); }
        }
      }
      if (fall > 0) { t.lerp(tmp2.set(sg * .28, -L * .9, -L * .42), fall); curl = .05; }
      // --- uscita
      if (!abs) t.applyAxisAngle(V.up ||= new THREE.Vector3(0, 1, 0), P.sy * .55 + this.k.hyaw * .5); t.add(sh); h.p.x = damp(h.p.x, t.x, rate, dt); h.p.y = damp(h.p.y, t.y, rate, dt); h.p.z = damp(h.p.z, t.z, rate, dt); h.pole.lerp(pole.normalize(), 1 - Math.exp(-14 * dt)); h.curl = damp(h.curl, w > 0 ? .30 : curl, 14, dt); h.roll = damp(h.roll, roll, 10, dt); h.w = damp(h.w, w, w > h.w ? 30 : 16, dt);
      const o = P.hand[s]; o.p.copy(h.p); o.pole.copy(h.pole); o.curl = h.curl; o.roll = h.roll; o.o = 0;
      if (c) { h.c ||= V(...c); h.c.lerp(tmp.set(...c).normalize(), 1 - Math.exp(-22 * dt)).normalize(); h.f ||= V(...fp); h.f.lerp(tmp.set(...fp).normalize(), 1 - Math.exp(-22 * dt)); }
      if (h.w > .01 && h.c && (has || (a && a.done))) { const n = o.n.copy(h.c).negate(), f = o.f.copy(h.f); f.addScaledVector(n, -f.dot(n)).normalize(); tmp.copy(B).addScaledVector(h.c, rb + .016).addScaledVector(f, -R.arm[s].palm); this.miss = tmp.distanceTo(sh) - L; if (this.miss < .45) { o.p.lerp(tmp, h.w); o.o = h.w; } }
      if (h.w > .3) h.p.lerp(o.p, h.w * .8);
      if (s === 'R' && post && this.snap > 0) { o.n.set(0, -.85, -.5); o.f.set(0, -.45, .9); o.o = this.snap * .9; }
    }
    if (!post) this.snap = 0;
  }
}
