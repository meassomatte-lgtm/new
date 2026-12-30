// Fisica della palla: gravita', pavimento, tabellone, ferro, retina.
import { COURT as C, BALL_R as R, G, hyp } from './moves.js';
const TUBE = .010;

/** Avanza la palla di dt secondi. b: {x,y,z,vx,vy,vz}. ev(tipo, forza) segnala i contatti. Ritorna true se e' canestro. */
export function stepBall(b, dt, ev) {
  b.vy -= G * dt; const py = b.y;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  let scored = 0;
  if (b.y < R) {
    b.y = R; if (b.vy < 0) { const v = -b.vy; b.vy = v > .6 ? v * .76 : 0; b.vx *= .90; b.vz *= .90; if (v > .5) ev && ev('bounce', v); }
    if (b.vy === 0) { const f = Math.exp(-.7 * dt); b.vx *= f; b.vz *= f; }
  }
  const s = b.z > 0 ? 1 : -1, hz = s * C.HOOP;
  if (b.y > 2.2 && Math.abs(b.z) > C.HOOP - 1.2) {
    // tabellone
    const bz = b.z * s;
    if (Math.abs(b.x) < C.BOARD_W + R * .6 && b.y > C.BOARD_Y0 - R * .6 && b.y < C.BOARD_Y1 + R * .6) {
      const f = C.BOARD - bz, k = bz - (C.BOARD + .05);
      if (f < R && f > -.03) { if (b.vz * s > 0) { const v = Math.abs(b.vz); b.vz *= -.68; b.vx *= .94; b.vy *= .96; b.z = s * (C.BOARD - R); if (v > .4) ev && ev('board', v); } }
      else if (k < R && k > -.03) { if (b.vz * s < 0) { b.vz *= -.6; b.z = s * (C.BOARD + .05 + R); } }
    }
    // ferro (toro)
    const dx = b.x, dz = b.z - hz, d = hyp(dx, dz) || 1e-6, qx = dx / d * C.RIM_R, qz = dz / d * C.RIM_R;
    const nx = dx - qx, ny = b.y - C.RIM_Y, nz = dz - qz, l = hyp(nx, ny, nz);
    if (d > 1e-3 && l < R + TUBE && l > 1e-6) {
      const ux = nx / l, uy = ny / l, uz = nz / l, vn = b.vx * ux + b.vy * uy + b.vz * uz;
      b.x += ux * (R + TUBE - l); b.y += uy * (R + TUBE - l); b.z += uz * (R + TUBE - l);
      if (vn < 0) { const j = -(1 + .56) * vn; b.vx += j * ux; b.vy += j * uy; b.vz += j * uz; b.vx *= .97; b.vz *= .97; if (vn < -.3) ev && ev('rim', -vn); }
    }
    // staffa tra ferro e tabellone
    if (Math.abs(b.x) < .10 && b.y < C.RIM_Y + R && b.y > C.RIM_Y - R && bz > C.HOOP + C.RIM_R && b.vy < 0) { b.vy *= -.5; b.y = C.RIM_Y + R; b.vx += (b.x >= 0 ? 1 : -1) * .5; }
    const e = hyp(b.x, b.z - hz);
    if (py >= C.RIM_Y && b.y < C.RIM_Y && e < C.RIM_R) scored = s;
    // retina: frena e centra
    if (b.y < C.RIM_Y && b.y > C.RIM_Y - .42 && e < C.RIM_R - .02 && b.vy < 0) {
      const f = Math.exp(-9 * dt); b.vx *= f; b.vz *= f; b.vx -= b.x * 30 * dt; b.vz -= (b.z - hz) * 30 * dt; if (b.vy < -2.6) b.vy += 34 * dt;
    }
  }
  return scored;
}
export const SUB = 4, DT = 1 / 60;

/** Velocita' iniziale per passare da (x,y,z) al punto (tx,ty,tz) con angolo th. */
export function launch(x, y, z, tx, ty, tz, th) {
  const dx = tx - x, dz = tz - z, d = hyp(dx, dz) || 1e-3, dy = ty - y; let q = d * Math.tan(th) - dy;
  if (q < .08) { th = Math.min(1.45, Math.atan((dy + .35) / d) + .2); q = Math.max(.08, d * Math.tan(th) - dy); }
  const v = Math.sqrt(G * d * d / (2 * Math.cos(th) ** 2 * q)); const h = v * Math.cos(th);
  return [dx / d * h, v * Math.sin(th), dz / d * h];
}

/** Cerca un tiro che la fisica fa davvero finire dentro (make) o fuori, cosi' ogni rimbalzo e' credibile. */
export function planShot(from, dir, make, rnd, o = {}) {
  const hz = dir * C.HOOP, d = hyp(from[0], from[2] - hz), gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * .87;
  const ux = -from[0] / (d || 1), uz = (hz - from[2]) / (d || 1); let last = null;
  for (let i = 0; i < 90; i++) {
    let long, lat, th = o.th || (d < 2 ? 1.12 : d < 4 ? .98 : .90) + gauss() * .03; const wide = 1 + i / 90;
    if (make) { long = gauss() * .055 * wide + .02; lat = gauss() * .045 * wide; }
    else { const s = o.bad || .5; long = (rnd() < .58 ? 1 : -1) * (.13 + rnd() * .22 * (1 + s)) ; lat = gauss() * .16 * (1 + s); if (o.air && i < 30) long = -(.55 + rnd() * .5); }
    let tx = ux * long - uz * lat, tz = hz + uz * long + ux * lat, ty = C.RIM_Y + .02;
    if (o.bank) { const m = 2 * (C.BOARD - R) * dir - hz; tz = m + (make ? gauss() * .05 : (rnd() - .4) * .5); tx = (make ? gauss() * .04 : gauss() * .4); ty = C.RIM_Y + .30 + gauss() * .06; }
    const v = launch(from[0], from[1], from[2], tx, ty, tz, th);
    const b = { x: from[0], y: from[1], z: from[2], vx: v[0], vy: v[1], vz: v[2] }; let ok = 0, touch = 0;
    for (let k = 0; k < 60 * SUB * 3.2; k++) { if (stepBall(b, DT / SUB, t => { if (t === 'rim' || t === 'board') touch = 1; }) === dir) { ok = 1; break; } if (b.y < 2.45 && b.vy < 0 && k > 30) break; }
    last = v; if (!!ok === !!make && (make || touch || o.air || i > 45)) return { v, made: !!ok };
  }
  return { v: last, made: false };
}
