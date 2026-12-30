// Misure del campo, mosse e traiettorie della palla "in mano".
// Matematica pura: la usano sia la simulazione sia le animazioni (e domani il server online).

export const COURT = { HL: 14.325, HW: 7.62, HOOP: 12.75, RIM_Y: 3.05, RIM_R: .2286, BOARD: 13.13, BOARD_W: .915, BOARD_Y0: 2.90, BOARD_Y1: 3.97, ARC: 7.24, CORNER_X: 6.71, FT: 8.535 };
export const BALL_R = .12, G = 9.81;

/** Palleggi. lat/fwd = spostamento in metri, risk = palla esposta, pow = quanto sbilancia il difensore. */
export const MOVES = {
  front: { name: 'Cambio frontale', d: .42, lat: .95, fwd: .35, swap: true, risk: .50, pow: .92, cost: .035 },
  low: { name: 'Cambio basso', d: .34, lat: .50, fwd: .40, swap: true, risk: .15, pow: .66, cost: .030 },
  legs: { name: 'Sotto le gambe', d: .50, lat: .70, fwd: .10, swap: true, risk: .10, pow: .82, cost: .035 },
  back: { name: 'Dietro la schiena', d: .54, lat: 1.0, fwd: .45, swap: true, risk: .10, pow: .98, cost: .045 },
  spin: { name: 'Virata', d: .64, lat: .85, fwd: 1.15, swap: true, risk: .22, pow: 1.08, cost: .060 },
  hesi: { name: 'Esitazione', d: .46, lat: 0, fwd: .15, swap: false, risk: .10, pow: .70, cost: .030 },
  step: { name: 'Passo indietro', d: .50, lat: 0, fwd: -1.55, swap: false, risk: .08, pow: .90, cost: .050 },
};
export const SHOT = { rel: .58, min: .36, max: .84, jump: .27, fakeTap: .15, fakeD: .46, full: .75 };
export const PASS_REL = .15, PASS_D = .36;

export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const hyp = Math.hypot;
const L3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const bounce = (s, H) => BALL_R + (H - BALL_R) * Math.pow(Math.abs(Math.cos(Math.PI * s)), .85);

/** Parametri del palleggio normale: altezza e posizione in base a velocita' e protezione. */
export function dribbleShape(p) {
  const k = p.h / 1.95, sp = hyp(p.vx, p.vz), run = clamp(sp / 6, 0, 1), pr = p.protect ? 1 : 0;
  return { H: lerp(lerp(.80, 1.02, run), .66, pr) * k, x: lerp(lerp(.36, .33, run), .47, pr) * k, z: lerp(lerp(.26, .62, run), -.10, pr) * k, period: lerp(lerp(.62, .50, run), .56, pr) };
}

/**
 * Posizione della palla rispetto al giocatore: [x (+ = sinistra), y, z (+ = avanti)], in metri.
 * p: {h, hand, dr, dribbling, protect, act, vx, vz, hold:[x,y,z]}
 */
export function ballLocal(p) {
  const k = p.h / 1.95, h = p.hand, a = p.act;
  if (a) {
    const u = clamp(a.t / a.d, 0, 1), m = a.n;
    if (a.kind === 'move') {
      let r; const X = .34 * k;
      const c = Math.cos(Math.PI * clamp(u, 0, 1)), H = p.act.h0;       // h0 = mano di partenza
      if (m === 'front') r = [H * X * c, bounce(u, .74 * k), .46 * k];
      else if (m === 'low') r = [H * X * .85 * c, bounce(u, .46 * k), .40 * k];
      else if (m === 'legs') r = [H * X * .92 * c, bounce(clamp(u * 1.08, 0, 1), .66 * k), (u < .5 ? lerp(.34, -.02, u * 2) : lerp(-.02, -.20, ss(u, .5, .72)) + .42 * ss(u, .74, 1)) * k];
      else if (m === 'back') {
        const w = ss(u, .05, .95), y = u < .38 ? lerp(.86, .74, u / .38) * k : bounce(lerp(.18, 1, (u - .38) / .62), .82 * k);
        r = [H * (X + .06) * Math.cos(Math.PI * w), y, lerp(.22, -.40, Math.sin(Math.PI * clamp(u * 1.02, 0, 1))) * k];
      } else if (m === 'spin') {
        const sw = ss(u, .55, .95); r = [H * lerp(.30, -.34, sw) * k, u < .55 ? lerp(.92, .98, u / .55) * k : bounce(lerp(0, 1, (u - .55) / .45), .92 * k), lerp(.22, .36, u) * k];
      } else if (m === 'hesi') r = [H * lerp(X, .04, Math.sin(Math.PI * u) ** 1.2), bounce(u, .82 * k), .44 * k];
      else r = [H * .30 * k, bounce(clamp(u * 1.6, 0, 1), .84 * k), .34 * k];
      return a.b0 && u < .22 ? L3(a.b0, r, ss(u, 0, .22)) : r;
    }
    if (a.kind === 'shot') return shotLocal(a, p, k);
    if (m === 'fake') {
      const set = [-.13, p.h + .06, .24], lo = [-.12, 1.02 * k, .32], t = a.t;
      if (t < .10) return L3(a.b0 || lo, lo, ss(t, 0, .10));
      return L3(lo, set, ss(t, .08, .24) * (1 - ss(t, .30, .46)));
    }
    if (m === 'pass') {
      const w0 = [0, 1.22 * k, .30], w1 = a.lob ? [0, p.h + .22, .42] : [0, 1.34 * k, .66 * k];
      return a.t < .07 ? L3(a.b0 || w0, w0, a.t / .07) : L3(w0, w1, ss(a.t, .06, PASS_REL + .01));
    }
    if (m === 'layup') {
      const side = a.side, t = a.t, tj = a.tj, lo = [side * .16, 1.02 * k, .34], up = [side * .20, p.h * 1.27, .42];
      if (t < tj * .5) return L3(a.b0 || lo, lo, ss(t, 0, tj * .5));
      return L3(lo, up, ss(t, tj * .75, a.rel));
    }
    if (m === 'dunk') {
      const t = a.t, tj = a.tj, lo = [-.16, 1.02 * k, .32], back = [-.26, p.h * 1.22, -.10], up = [-.10, p.h * 1.30, .46];
      if (t < tj * .5) return L3(a.b0 || lo, lo, ss(t, 0, tj * .5));
      const q = L3(lo, back, ss(t, tj * .7, tj + .18)); return L3(q, up, ss(t, tj + .18, a.rel));
    }
    if (m === 'catch') return L3(a.b0, [h * .14, 1.12 * k, .32], ss(a.t, 0, a.d));
    if (m === 'inb') return [0, (1.05 + .55 * ss(a.t, .3, .7)) * k, .34];
  }
  if (p.dribbling) {
    const s = dribbleShape(p), x = h * s.x, y = bounce(p.dr, s.H); return [x, y, s.z];
  }
  return [h * .14, 1.12 * k, .32];
}
function shotLocal(a, p, k) {
  const t = a.t, dip = [-.10, .98 * k, .30], set = [-.13, p.h + .10, .20], end = [-.15, p.h * 1.245, .36];
  if (a.n === 'ft') {     // tiro libero: piu' lento
    if (t < .25) return L3(a.b0 || dip, dip, ss(t, 0, .25)); return t < .5 ? L3(dip, set, ss(t, .22, .48)) : L3(set, end, ss(t, .46, SHOT.rel + .03));
  }
  if (t < .16) return L3(a.b0 || dip, dip, ss(t, 0, .16));
  if (t < .42) return L3(dip, set, ss(t, .14, .40));
  return L3(set, end, ss(t, .42, SHOT.rel + .02));
}

/** Da coordinate locali del giocatore a coordinate del campo. */
export function toWorld(p, l, out = [0, 0, 0]) {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  out[0] = p.x + c * l[0] + s * l[2]; out[1] = p.y + l[1]; out[2] = p.z - s * l[0] + c * l[2]; return out;
}
export function toLocal(p, w) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), x = w[0] - p.x, z = w[2] - p.z; return [c * x - s * z, w[1] - p.y, s * x + c * z]; }

export const isThree = (x, z, dir) => {   // dir = segno del canestro attaccato
  const dz = z * dir; if (dz > COURT.HL - 4.27) return Math.abs(x) >= CORNER; return hyp(x, z - dir * COURT.HOOP) >= COURT.ARC;
};
const CORNER = COURT.CORNER_X;
