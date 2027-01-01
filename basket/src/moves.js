// Misure del campo, mosse e traiettorie della palla "in mano".
// Matematica pura: la usano sia la simulazione sia le animazioni (e domani il server online).

export const COURT = { HL: 14.325, HW: 7.62, HOOP: 12.75, RIM_Y: 3.05, RIM_R: .2286, BOARD: 13.13, BOARD_W: .915, BOARD_Y0: 2.90, BOARD_Y1: 3.97, ARC: 7.24, CORNER_X: 6.71, FT: 8.535 };
export const BALL_R = .12, G = 9.81;

/** Palleggi. lat/fwd = spostamento in metri, risk = palla esposta, pow = quanto sbilancia il difensore. */
export const MOVES = {
  front: { name: 'Cambio frontale', d: .42, lat: .95, fwd: .35, swap: true, risk: .50, pow: .92, cost: .035, carry: 0.45 },
  low: { name: 'Cambio basso', d: .34, lat: .50, fwd: .40, swap: true, risk: .15, pow: .66, cost: .030, carry: 0.6 },
  legs: { name: 'Sotto le gambe', d: .50, lat: .70, fwd: .10, swap: true, risk: .10, pow: .82, cost: .035, carry: 0.3 },
  back: { name: 'Dietro la schiena', d: .54, lat: 1.0, fwd: .45, swap: true, risk: .10, pow: .98, cost: .045, carry: 0.5 },
  spin: { name: 'Virata', d: .64, lat: .85, fwd: 1.15, swap: true, risk: .22, pow: 1.08, cost: .060, carry: 0.3 },
  hesi: { name: 'Esitazione', d: .46, lat: 0, fwd: .15, swap: false, risk: .10, pow: .70, cost: .030, carry: 0.35 },
  step: { name: 'Passo indietro', d: .50, lat: 0, fwd: -1.55, swap: false, risk: .08, pow: .90, cost: .050, carry: 0 },
};
export const SHOT = { rel: .58, min: .36, max: .84, jump: .27, fakeTap: .15, fakeD: .46, full: .75 };
export const PASS_REL = .19, PASS_D = .44;
/** Schiacciate: nome, quanto resti appeso al ferro, elevazione in piu' che serve. */
export const DUNKS = { one: { name: 'Schiacciata a una mano', hang: .56, up: 0 }, two: { name: 'Schiacciata a due mani', hang: .80, up: 0 }, toma: { name: 'Tomahawk', hang: .60, up: .05 }, mill: { name: 'Mulinello', hang: .60, up: .12 }, rev: { name: 'Schiacciata rovesciata', hang: .66, up: .04 } };
/** Elevazione (m) che serve per schiacciare e quella che si ha: altezza, dote di schiacciatore, fiato. */
export const dunkNeed = (h) => 3.26 - h * 1.30, dunkLift = (r, st = 1) => ((3.2 + 1.4 * r) * (.90 + .10 * st)) ** 2 / (2 * G);

export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const hyp = Math.hypot;
const L3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Raccordo morbido: parte da b0 con la velocita' che la palla aveva (b0.v) e in T secondi entra nella traiettoria r. */
const from = (b0, r, t, T) => {
  if (!b0 || t >= T) return r; const v = b0.v, g = v ? t * (1 - t / T) ** 2 : 0, e = ss(t, 0, T), o = [0, 0, 0];
  for (let i = 0; i < 3; i++) o[i] = lerp(b0[i] + (v ? v[i] * g : 0), r[i], e); if (o[1] < BALL_R) o[1] = BALL_R; return o;
};
const bounce = (s, H) => BALL_R + (H - BALL_R) * Math.pow(Math.abs(Math.cos(Math.PI * s)), .85);

/** Parametri del palleggio normale: altezza e posizione in base a velocita' e protezione. */
export function dribbleShape(p) {
  const k = p.h / 1.95, sp = hyp(p.vx, p.vz), run = clamp(sp / 6, 0, 1), pr = p.prk ?? (p.protect ? 1 : 0);
  return { H: lerp(lerp(.80, 1.02, run), .66, pr) * k, x: lerp(lerp(.36, .33, run), .47, pr) * k, z: lerp(lerp(.26, .62, run), -.10, pr) * k, period: lerp(lerp(.62, .50, run), .56, pr) };
}

/**
 * Posizione della palla rispetto al giocatore: [x (+ = sinistra), y, z (+ = avanti)], in metri.
 * p: {h, hand, dr, dribbling, protect, act, vx, vz, hold:[x,y,z]}
 */
export function ballLocal(p) {
  const r = rawLocal(p), a = p.act; if (a && a.kind === 'move' || p.dribbling && !a) return r;
  const y = r[1], w = ss(y, .55, .72) * (1 - ss(y, p.h * .90, p.h)), R = .27, z = r[2] / R; if (w <= 0 || z * z >= 1) return r;      // la palla gira attorno al busto, non lo attraversa
  const b = a ? a.b0 : p.db, s = b && Math.abs(b[0]) > .02 ? Math.sign(b[0]) : p.hand, x = r[0] * s, n = R * (1 - z * z) * w; return x >= n ? r : [s * n, y, r[2]];
}
function rawLocal(p) {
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
      return from(a.b0, r, a.t, a.d * .34);
    }
    if (a.kind === 'shot') return shotLocal(a, p, k);
    if (m === 'fake') {
      const set = [-.13, p.h + .06, .24], lo = [-.12, 1.02 * k, .32], t = a.t;
      return from(a.b0, L3(lo, set, ss(t, .06, .24) * (1 - ss(t, .28, .46))), t, .14);
    }
    if (m === 'pass') {
      const w0 = [0, 1.22 * k, .30], w1 = a.lob ? [0, p.h + .22, .42] : [0, 1.34 * k, .66 * k];
      return from(a.b0, L3(w0, w1, ss(a.t, .07, PASS_REL + .03)), a.t, .13);
    }
    if (m === 'layup') {
      const side = a.side, t = a.t, tj = a.tj, lo = [side * .16, 1.02 * k, .34], up = [side * .20, p.h * 1.27, .42];
      return from(a.b0, L3(lo, up, ss(t, tj * .7, a.rel + .03)), t, Math.max(.15, tj * .6));
    }
    if (m === 'dunk') {
      const t = a.t, tj = a.tj, R = a.rel, D = R - tj, y = p.h, T0 = Math.max(.15, tj * .6), st = a.style || 'one', lo = [st === 'two' || st === 'rev' ? 0 : -.16, 1.02 * k, .32], up = [st === 'two' ? 0 : -.10, y * 1.30 - .13, st === 'rev' ? -.40 : .46], arc = (o) => { o[1] += .15 * Math.sin(Math.PI * clamp((t - R + .20) / .20, 0, 1) ** 2.2); return o; }; // sale sopra il ferro, poi va giu' di forza
      if (st === 'mill') { // giro completo del braccio: davanti, giu', dietro, sopra la testa
        const f = lerp(.25, 5.05, ss(t, tj * .55, R - .02)), r = lerp(.52, .74, ss(f, 1.5, 4.2)) * k, c = [lerp(-.16, -.40, Math.sin(clamp((f - .25) / 4.8, 0, 1) * Math.PI)), y * .86 + r * -Math.sin(f), Math.cos(f) * r * .92 + .06]; return from(a.b0, arc(L3(c, up, ss(t, R - .11, R))), t, T0); }
      const back = st === 'two' ? [0, y * 1.24, -.06] : st === 'toma' ? [-.20, y * 1.10, -.34] : st === 'rev' ? [0, y * 1.12, .34] : [-.26, y * 1.22, -.10], q = L3(lo, back, ss(t, tj * .7, tj + D * .52)), u = ss(t, tj + D * (st === 'toma' ? .55 : .36), R), o = L3(q, up, u); if (st === 'toma') o[1] += .16 * Math.sin(Math.PI * u) * k; return from(a.b0, arc(o), t, T0);
    }
    if (m === 'catch' && a.tl !== undefined) { // rimbalzo: presa in alto a due mani, poi la palla scende davanti al viso e si tiene sotto il mento finche' si atterra
      const t = a.t, tl = a.tl, y0 = a.b0[1], top = [0, clamp(y0 + .02, 1.3 * k, p.h * 1.27), .30 * k], chin = [0, 1.36 * k, .31], q = L3(top, chin, ss(t, Math.min(.07, tl * .3), Math.max(.26, tl * .92))); return from(a.b0, L3(q, [h * .14, 1.14 * k, .32], ss(t, tl + .02, tl + .24)), t, .15); }
    if (m === 'catch') return from(a.b0, [h * .14, 1.12 * k, .32], a.t, a.d);
    if (m === 'inb') return [0, (1.05 + .55 * ss(a.t, .3, .7)) * k, .34];
  }
  if (p.dribbling) {
    const s = dribbleShape(p), x = h * s.x, y = bounce(p.dr, s.H); return p.db ? from(p.db, [x, y, s.z], p.dbt, .20) : [x, y, s.z];
  }
  return p.db ? from(p.db, [h * .14, 1.12 * k, .32], p.dbt, .20) : [h * .14, 1.12 * k, .32];
}
function shotLocal(a, p, k) {
  const t = a.t, dip = [-.10, .98 * k, .30], set = [-.13, p.h + .10, .20], end = [-.15, p.h * 1.245, .36];
  if (a.n === 'ft') {     // tiro libero: piu' lento
    return from(a.b0, t < .47 ? L3(dip, set, ss(t, .18, .48)) : L3(L3(dip, set, ss(t, .18, .48)), end, ss(t, .42, SHOT.rel + .04)), t, .25);
  }
  return from(a.b0, L3(L3(dip, set, ss(t, .10, .42)), end, ss(t, .37, SHOT.rel + .04)), t, .18);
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
