// Fisica della palla: gravita', pavimento, tabellone, ferro, retina.
import { COURT as C, BALL_R as R, G, hyp } from './moves.js';
const TUBE = .010;

/** Urto con una scatola di centro c e semilati h: k = rimbalzo, f = quanta velocita' laterale resta. Ritorna la forza. */
function box(b, cx, cy, cz, hx, hy, hz, k, f) {
  const dx = b.x - cx, dy = b.y - cy, dz = b.z - cz, qx = Math.max(-hx, Math.min(hx, dx)), qy = Math.max(-hy, Math.min(hy, dy)), qz = Math.max(-hz, Math.min(hz, dz)); let nx = dx - qx, ny = dy - qy, nz = dz - qz, l = hyp(nx, ny, nz);
  if (l >= R) return 0; let p = R - l;
  if (l > 1e-5) { nx /= l; ny /= l; nz /= l; } else { const ex = hx - Math.abs(dx), ey = hy - Math.abs(dy), ez = hz - Math.abs(dz); nx = ny = nz = 0; if (ez <= ex && ez <= ey) { nz = dz < 0 ? -1 : 1; p += ez; } else if (ex <= ey) { nx = dx < 0 ? -1 : 1; p += ex; } else { ny = dy < 0 ? -1 : 1; p += ey; } }
  b.x += nx * p; b.y += ny * p; b.z += nz * p; return hitN(b, nx, ny, nz, k, f);
}
/** Rimbalzo lungo la normale n. */
function hitN(b, nx, ny, nz, k, f) { const vn = b.vx * nx + b.vy * ny + b.vz * nz; if (vn >= 0) return 0; const tx = b.vx - vn * nx, ty = b.vy - vn * ny, tz = b.vz - vn * nz; b.vx = tx * f - vn * k * nx; b.vy = ty * f - vn * k * ny; b.vz = tz * f - vn * k * nz; return -vn; }
/** Trave del sostegno, nel piano x = 0. */
function beam(b, s, z0, y0, z1, y1, r) { const az = b.z * s, dz = z1 - z0, dy = y1 - y0, u = Math.max(0, Math.min(1, ((az - z0) * dz + (b.y - y0) * dy) / (dz * dz + dy * dy))), nz = az - z0 - dz * u, ny = b.y - y0 - dy * u, l = hyp(b.x, ny, nz), m = r + R; if (l >= m || l < 1e-5) return 0; const k = (m - l) / l; b.x += b.x * k; b.y += ny * k; b.z += nz * k * s; return hitN(b, b.x / m, ny / m, nz / m * s, .5, .9); }
/** Tutto cio' che sta intorno al campo: sostegno del canestro, tavolo dei giudici, prime file. */
function around(b, s, ax, az, ev) {
  let v = 0; if (az > 13 && ax < 1.2) { if (b.y < 1.4) v = box(b, 0, .545, s * 17.55, .575, .545, 1.05, .5, .85); if (b.y > .8 && b.y < 4.1) v = Math.max(v, beam(b, s, 17.3, 1, 14.1, 3.35, .15), beam(b, s, 17.9, 1, 14.1, 3.75, .08), beam(b, s, 14.1, 3.3, 13.2, 3.3, .11), beam(b, s, 14.1, 3.72, 13.2, 3.72, .06)); if (b.y > 3.9) v = Math.max(v, box(b, 0, 4.42, s * 13.67, .39, .29, .23, .45, .85)); if (v > .8) ev && ev('steel', v); }
  if (b.x < -8.4 && Math.abs(b.z) < 4 && b.y < 1) { v = box(b, -9.15, .38, 0, .35, .38, 3.8, .45, .85); if (v > .8) ev && ev('steel', v * .7); }
  const qx = ax - 6.7, qz = az - 13.9, cr = qx > 0 && qz > 0, d = (cr ? hyp(qx, qz) : Math.max(qx, qz)) - 3; if (d + .35 + R <= 0) return; // distanza dalla prima fila
  const H = d < 1.9 ? 1.2 : 2.15 + (d - 1.9) * .4, up = H + R - b.y, inn = d + .35 + R; if (up <= 0) return;
  let nx = 0, nz = 0; if (cr) { const l = hyp(qx, qz); nx = -qx / l * Math.sign(b.x); nz = -qz / l * s; } else if (qx > qz) nx = -Math.sign(b.x); else nz = -s;
  if (inn < up || inn < .5) { const p = Math.min(inn, .05); b.x += nx * p; b.z += nz * p; v = hitN(b, nx, 0, nz, .32, .7); } // addosso alla prima fila
  else { b.y += Math.min(up, .05); v = hitN(b, 0, 1, 0, .3, .6); b.vx += nx * 1.1; b.vz += nz * 1.1; } // tra gli spettatori: la ributtano in campo
  if (v > .8) ev && ev('fans', v);
}

/** Campetto: palo e bracci del canestro, rete di recinzione, panchine. */
export const YARD = { X: 10.3, Z: 17.2, POLE: 14.95, PR: .085 };
function yard(b, s, ax, az, ev) {
  let v = 0; if (az > 13.2 && ax < 1.2) { const px = b.x, pz = az - YARD.POLE, l = hyp(px, pz), m = YARD.PR + R; if (l < m && l > 1e-5 && b.y < 3.9) { b.x += px / l * (m - l); b.z += pz / l * (m - l) * s; v = hitN(b, px / l, 0, pz / l * s, .55, .9); } if (b.y > 2.6 && b.y < 4.2) v = Math.max(v, beam(b, s, YARD.POLE, 3.1, 13.2, 3.1, .05), beam(b, s, YARD.POLE, 3.75, 13.2, 3.75, .05)); if (v > .8) ev && ev('steel', v); }
  const fx = ax + R - YARD.X, fz = az + R - YARD.Z; if (fx > 0) { const n = -Math.sign(b.x); b.x += n * Math.min(fx, .05); v = hitN(b, n, 0, 0, .34, .72); if (v > .8) ev && ev('fence', v); } if (fz > 0) { b.z -= s * Math.min(fz, .05); v = hitN(b, 0, 0, -s, .34, .72); if (v > .8) ev && ev('fence', v); }
  for (const k of [-1, 1]) if (ax > 9 && Math.abs(b.z - 6.4 * k) < 1.4 && b.y < .9) { v = box(b, Math.sign(b.x) * 9.72, .24, 6.4 * k, .22, .24, .95, .45, .85); if (v > .8) ev && ev('steel', v * .6); }
}

/** Avanza la palla di dt secondi. b: {x,y,z,vx,vy,vz}. ev(tipo, forza) segnala i contatti. Ritorna true se e' canestro. */
export function stepBall(b, dt, ev) {
  b.vy -= G * dt; const py = b.y;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  let scored = 0;
  if (b.y < R) {
    b.y = R; if (b.vy < 0) { const v = -b.vy; b.vy = v > .6 ? v * .76 : 0; b.vx *= .90; b.vz *= .90; if (v > .5) ev && ev('bounce', v); }
    if (b.vy === 0) { const f = Math.exp(-.7 * dt); b.vx *= f; b.vz *= f; }
  }
  const s = b.z > 0 ? 1 : -1, hz = s * C.HOOP, ax = Math.abs(b.x), az = b.z * s;
  if (b.street) { if (ax > 8.8 || az > 13.2) yard(b, s, ax, az, ev); } else if (ax > 8.4 || az > 13.7) around(b, s, ax, az, ev);
  if (b.y > 2.2 && az > C.HOOP - 1.2) {
    // tabellone: lastra vera, bordi compresi
    const bz = az;
    if (bz > 12.9 && ax < 1.1) { const v = box(b, 0, 3.435, s * (C.BOARD + .025), C.BOARD_W, .535, .025, .68, .95); if (v > .4) ev && ev('board', v); }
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
    else if (py < C.RIM_Y && b.y >= C.RIM_Y && e < C.RIM_R && b.vy > 0) { b.y = C.RIM_Y - .005; b.vy *= -.3; } // dal basso non si entra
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
    const b = { x: from[0], y: from[1], z: from[2], vx: v[0], vy: v[1], vz: v[2], street: o.street }; let ok = 0, touch = 0;
    for (let k = 0; k < 60 * SUB * 3.2; k++) { if (stepBall(b, DT / SUB, t => { if (t === 'rim' || t === 'board') touch = 1; }) === dir) { ok = 1; break; } if (b.y < 2.45 && b.vy < 0 && k > 30) break; }
    last = v; if (!!ok === !!make && (make || touch || o.air || i > 45)) return { v, made: !!ok };
  }
  return { v: last, made: false };
}
