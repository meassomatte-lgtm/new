// Risolve la posa dello scheletro: busto, cinematica inversa di braccia e gambe, mani.
// Convenzioni: spazio del modello, +Z avanti, +X sinistra del giocatore, Y in alto (metri del modello non scalato).
import * as THREE from 'three';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const m4 = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q(), q3 = Q(), eul = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

function basis(out, d, h) { t3.crossVectors(d, h).normalize(); t4.crossVectors(t3, d).normalize(); m4.makeBasis(d, t4, t3); return out.setFromRotationMatrix(m4); }
export const qEuler = (out, x, y, z) => out.setFromEuler(eul.set(x, y, z, 'YXZ'));

/** Vicino alla massima estensione l'arto rallenta, cosi' gomito e ginocchio non scattano. */
const soft = (d, L, k, w) => { const r = d / L; return r <= k ? d : L * (k + w * (1 - Math.exp(-(r - k) / w))); };
export class Rig {
  constructor(ch) {
    this.ch = ch; this.B = ch.B; const j = this.j = ch.jn; this.W = {}; this.P = {};
    for (const n of Object.keys(ch.B)) { this.W[n] = Q(); this.P[n] = V(); }
    this.arm = {}; this.leg = {};
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, S = j['uarm' + s], E = j['farm' + s], H = j['hand' + s];
      const dir = H.clone().sub(S).normalize(), pole = E.clone().sub(S); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); const h = V().crossVectors(pole, dir).normalize();
      const d1 = E.clone().sub(S), d2 = H.clone().sub(E), f = j['miA' + s].clone().sub(H).normalize(), th = j['inA' + s].clone().sub(j['pinky' + s]); const n = V().crossVectors(f, th).normalize().multiplyScalar(sg);
      this.arm[s] = { sg, L1: d1.length(), L2: d2.length(), i1: basis(Q(), d1.clone().normalize(), h).invert(), i2: basis(Q(), d2.clone().normalize(), h).invert(), d2: d2.clone().normalize(), iH: basis(Q(), f, n).invert(), f, n, curl: V().crossVectors(f, n).normalize(), S0: S.clone().sub(j['clav' + s]), C0: j['clav' + s].clone().sub(j.chest), palm: j['miA' + s].distanceTo(H) * .82 };
      const U = j['uleg' + s], K = j['lleg' + s], A = j['foot' + s], ld = A.clone().sub(U).normalize(), lp = Z.clone().addScaledVector(ld, -ld.z).normalize(), lh = V().crossVectors(lp, ld).normalize(), e1 = K.clone().sub(U), e2 = A.clone().sub(K);
      this.leg[s] = { sg, L1: e1.length(), L2: e2.length(), i1: basis(Q(), e1.clone().normalize(), lh).invert(), i2: basis(Q(), e2.clone().normalize(), lh).invert(), U0: U.clone().sub(j.hips), A0: A.clone().sub(j['toe' + s]), toeY: j['toe' + s].y + .011 };
    }
    this.legLen = this.leg.L.L1 + this.leg.L.L2; this.armLen = this.arm.L.L1 + this.arm.L.L2; this.hipY = j.hips.y + .011;
    this.pose = { hip: V(), hipR: Q(), sp: 0, sy: 0, sr: 0, hy: 0, hp: 0, hr: 0, foot: { L: { p: V(), yaw: 0, pitch: 0 }, R: { p: V(), yaw: 0, pitch: 0 } }, hand: { L: { p: V(), pole: V(), o: 0, f: V(), n: V(), curl: .35, roll: 0 }, R: { p: V(), pole: V(), o: 0, f: V(), n: V(), curl: .35, roll: 0 } } };
  }
  set(n, parent) { const b = this.B[n]; if (parent) b.quaternion.copy(this.W[parent]).invert().multiply(this.W[n]); else b.quaternion.copy(this.W[n]); }
  /** Prima parte: bacino e busto; dopo questa si conoscono le spalle (P.uarmL/R). */
  torso() {
    const p = this.pose, W = this.W, P = this.P, j = this.j; W.hips.copy(p.hipR); P.hips.copy(p.hip); this.B.hips.position.copy(p.hip); this.set('hips');
    const ch = [['spine1', 'hips', .30], ['spine2', 'spine1', .32], ['chest', 'spine2', .38]];
    for (const [n, a, k] of ch) { qEuler(q1, p.sp * k, p.sy * k, p.sr * k); W[n].copy(W[a]).multiply(q1); P[n].copy(j[n]).sub(j[a]).applyQuaternion(W[a]).add(P[a]); this.set(n, a); }
    for (const s of ['L', 'R']) { const a = this.arm[s]; P['clav' + s].copy(a.C0).applyQuaternion(W.chest).add(P.chest); P['uarm' + s].copy(a.S0).applyQuaternion(W.chest).add(P['clav' + s]); }
    P.neck.copy(j.neck).sub(j.chest).applyQuaternion(W.chest).add(P.chest); qEuler(q1, p.hp * .4 - p.sp * .25, p.hy * .4, p.hr * .4); W.neck.copy(W.chest).multiply(q1); this.set('neck', 'chest');
    P.head.copy(j.head).sub(j.neck).applyQuaternion(W.neck).add(P.neck); qEuler(q1, p.hp * .6 - p.sp * .25, p.hy * .6, p.hr * .6); W.head.copy(W.neck).multiply(q1); this.set('head', 'neck');
  }
  limbs() {
    const p = this.pose, W = this.W, P = this.P;
    for (const s of ['L', 'R']) {
      // ---- braccio
      const a = this.arm[s], h = p.hand[s], S = P['uarm' + s]; t1.copy(h.p).sub(S); const el = t1.y / Math.max(t1.length(), .01), fw = t1.dot(t2.set(0, 0, 1).applyQuaternion(W.chest)) / this.armLen;
      const up = Math.max(0, el) * .42 + Math.max(0, t1.length() / this.armLen - .85) * Math.max(0, el) * .8; qEuler(q1, 0, -a.sg * THREE.MathUtils.clamp(fw, -.3, .8) * .22, a.sg * up); W['clav' + s].copy(W.chest).multiply(q1); this.set('clav' + s, 'chest'); S.copy(a.S0).applyQuaternion(W['clav' + s]).add(P['clav' + s]);
      const dir = t1.copy(h.p).sub(S); let D = dir.length() || .01; dir.divideScalar(D); D = Math.max(soft(D, a.L1 + a.L2, .95, .046), Math.abs(a.L1 - a.L2) + .06);
      const pole = t2.copy(h.pole); pole.addScaledVector(dir, -pole.dot(dir)); const pl = pole.length(); if (pl < 1e-3) pole.set(a.sg, 0, -.3); pole.normalize(); /* il gomito accompagna il braccio e gli gira attorno a velocita' limitata: mai un ribaltamento */ { const e = (this._e ||= { L: null, R: null }), g = (this._g ||= { L: V(), R: V() }); if (!e[s] || this.dt < 0) e[s] = pole.clone(); else { const q = e[s], w = 16 * this.dt; q.applyQuaternion(q2.setFromUnitVectors(g[s], dir)); q.addScaledVector(dir, -q.dot(dir)).normalize(); const an = Math.atan2(t3.crossVectors(q, pole).dot(dir), q.dot(pole)) * (1 - Math.exp(-this.dt * 26)) * Math.min(1, pl * 1.6); q.applyAxisAngle(dir, THREE.MathUtils.clamp(an, -w, w)); pole.copy(q); } g[s].copy(dir); } const ca = (a.L1 * a.L1 - a.L2 * a.L2 + D * D) / (2 * D), ha = Math.sqrt(Math.max(0, a.L1 * a.L1 - ca * ca)); const hx = this._h ||= V(); hx.crossVectors(pole, dir).normalize();
      const E = P['farm' + s].copy(S).addScaledVector(dir, ca).addScaledVector(pole, ha), H = P['hand' + s].copy(S).addScaledVector(dir, D); const d1 = (this._a ||= V()).copy(E).sub(S).normalize(), d2 = (this._b ||= V()).copy(H).sub(E).normalize();
      basis(W['uarm' + s], d1, hx).multiply(a.i1); basis(W['farm' + s], d2, hx).multiply(a.i2);
      if (h.o > 0) { const f = (this._f ||= V()).copy(h.f), n = (this._n ||= V()).copy(h.n).normalize(); f.addScaledVector(n, -f.dot(n)).normalize(); basis(q2, f, n).multiply(a.iH); } else q2.identity();
      q3.copy(W['farm' + s]).multiply(q1.setFromAxisAngle(a.d2, a.sg * h.roll)); if (h.o > 0) q3.slerp(q2, h.o); /* il polso ruota veloce ma non si capovolge in un fotogramma */ { const e = (this._w ||= { L: null, R: null }); q1.copy(W['farm' + s]).invert().multiply(q3); if (!e[s] || this.dt < 0) e[s] = q1.clone(); else e[s].rotateTowards(q1, 24 * this.dt); q3.copy(W['farm' + s]).multiply(e[s]); } W['hand' + s].copy(q3);
      // avambraccio: distribuisce la torsione del polso
      q1.copy(W['farm' + s]).invert().multiply(W['hand' + s]); const tw = 2 * Math.atan2(q1.x * a.d2.x + q1.y * a.d2.y + q1.z * a.d2.z, q1.w); q1.setFromAxisAngle(a.d2, THREE.MathUtils.clamp(((tw + Math.PI * 3) % (Math.PI * 2)) - Math.PI, -1.7, 1.7) * .55); this.B['ftw' + s].quaternion.copy(q1);
      this.set('uarm' + s, 'clav' + s); this.set('farm' + s, 'uarm' + s); this.set('hand' + s, 'farm' + s);
      const c = h.curl; this.B['inA' + s].quaternion.setFromAxisAngle(a.curl, c * .75); this.B['inB' + s].quaternion.setFromAxisAngle(a.curl, c * 1.05); this.B['miA' + s].quaternion.setFromAxisAngle(a.curl, c * .95); this.B['miB' + s].quaternion.setFromAxisAngle(a.curl, c * 1.25); this.B['thA' + s].quaternion.setFromAxisAngle(a.curl, c * .25); this.B['thB' + s].quaternion.setFromAxisAngle(a.curl, c * .5);
      // ---- gamba
      const l = this.leg[s], ft = p.foot[s], U = P['uleg' + s].copy(l.U0).applyQuaternion(W.hips).add(P.hips); qEuler(q1, ft.pitch, ft.yaw, 0); const A = P['foot' + s].copy(l.A0).applyQuaternion(q1).add(ft.p); A.y += l.toeY;
      const dl = t1.copy(A).sub(U); let DL = dl.length(); dl.divideScalar(DL); DL = Math.max(.22, soft(DL, l.L1 + l.L2, .965, .032)); const hy = Math.atan2(2 * (W.hips.w * W.hips.y + W.hips.x * W.hips.z), 1 - 2 * (W.hips.y * W.hips.y + W.hips.x * W.hips.x)); const ky = hy + Math.sin(ft.yaw - hy) * .62 + l.sg * (ft.out ?? .10);
      const lp = t2.set(Math.sin(ky), .12, Math.cos(ky)); lp.addScaledVector(dl, -lp.dot(dl)).normalize(); const cl = (l.L1 * l.L1 - l.L2 * l.L2 + DL * DL) / (2 * DL), hl = Math.sqrt(Math.max(0, l.L1 * l.L1 - cl * cl)); hx.crossVectors(lp, dl).normalize(); const K = P['lleg' + s].copy(U).addScaledVector(dl, cl).addScaledVector(lp, hl); A.copy(U).addScaledVector(dl, DL); d1.copy(K).sub(U).normalize(); d2.copy(A).sub(K).normalize();
      basis(W['uleg' + s], d1, hx).multiply(l.i1); basis(W['lleg' + s], d2, hx).multiply(l.i2); W['foot' + s].copy(q1); qEuler(W['toe' + s], Math.min(ft.pitch, 0) + Math.max(0, ft.pitch) * (.06 + .86 * (+ft.air || 0)), ft.yaw, 0); this.set('uleg' + s, 'hips'); this.set('lleg' + s, 'uleg' + s); this.set('foot' + s, 'lleg' + s); this.set('toe' + s, 'foot' + s);
    }
  }
}
