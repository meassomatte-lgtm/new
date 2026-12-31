// La palla: disegno a pannelli arancio e panna, cuciture nere incise, grana della pelle, scritta davanti, stemma e valvola dietro.
// Assi: davanti = +Z (scritta), dietro = -Z (stemma e valvola), fianchi = +-X (croce delle cuciture), calotte arancio = +-Y.
import * as THREE from 'three';
import { BALL_R } from './moves.js';
import { cv, rnd, toTex } from './characters.js';

const D = Math.PI / 180, OVAL = { a: 61, e: 25, p: 2.35 }, SIDE = 20, TOP = 38.5;   // gradi: mezza larghezza e altezza dell'ovale, bordo della fascia panna al fianco e al centro
/** Lettere squadrate da maglia, disegnate a mano: uguali su ogni dispositivo. [larghezza, contorno, foro] su altezza 14. */
const G = {
  P: [10, [0, 0, 8.2, 0, 10, 1.8, 10, 7, 8.2, 8.8, 4.4, 8.8, 4.4, 11.6, 5.6, 11.6, 5.6, 14, 0, 14, 0, 11.6, 1.2, 11.6, 1.2, 2.4, 0, 2.4], [4.4, 2.6, 6.5, 2.6, 6.9, 3, 6.9, 5.8, 6.5, 6.2, 4.4, 6.2]],
  A: [11, [3.4, 0, 7.6, 0, 10, 11.6, 11, 11.6, 11, 14, 6.6, 14, 6.6, 11.6, 7.2, 11.6, 6.9, 10, 4.1, 10, 3.8, 11.6, 4.4, 11.6, 4.4, 14, 0, 14, 0, 11.6, 1, 11.6], [5.5, 2.9, 6.5, 7.6, 4.5, 7.6]],
  L: [9, [0, 0, 5.6, 0, 5.6, 2.4, 4.4, 2.4, 4.4, 11.4, 6.4, 11.4, 6.4, 9, 9, 9, 9, 14, 0, 14, 0, 11.6, 1.2, 11.6, 1.2, 2.4, 0, 2.4]],
  S: [9.6, [1.8, 0, 9.2, 0, 9.2, 4.6, 6.4, 4.6, 6.4, 2.7, 3.1, 2.7, 3.1, 5.2, 7.8, 5.2, 9.6, 7, 9.6, 12.2, 7.8, 14, .2, 14, .2, 9.2, 3, 9.2, 3, 11.3, 6.5, 11.3, 6.5, 8.2, 1.8, 8.2, 0, 6.4, 0, 1.8]],
  O: [10, [1.8, 0, 8.2, 0, 10, 1.8, 10, 12.2, 8.2, 14, 1.8, 14, 0, 12.2, 0, 1.8], [3.2, 2.8, 6.8, 2.8, 6.8, 11.2, 3.2, 11.2]],
  R: [10.8, [0, 0, 8.2, 0, 10, 1.8, 10, 6.4, 8.6, 7.9, 9.7, 11.6, 10.8, 11.6, 10.8, 14, 7.2, 14, 5.4, 8.6, 4.4, 8.6, 4.4, 11.6, 5.6, 11.6, 5.6, 14, 0, 14, 0, 11.6, 1.2, 11.6, 1.2, 2.4, 0, 2.4], [4.4, 2.6, 6.5, 2.6, 6.9, 3, 6.9, 5.6, 6.5, 6, 4.4, 6]],
  T: [10, [0, 0, 10, 0, 10, 5, 7.6, 5, 7.6, 2.8, 6.6, 2.8, 6.6, 11.6, 8, 11.6, 8, 14, 2, 14, 2, 11.6, 3.4, 11.6, 3.4, 2.8, 2.4, 2.8, 2.4, 5, 0, 5]] };

/** Scritta ad arco: le lettere al centro sono piu' alte, come sulle palle vere. */
function word(x, t, cx, base, w, h) {
  const gap = 1.1; let W = -gap; for (const c of t) W += G[c][0] + gap; const s = w / W, P = (px, py) => { const u = px / W * 2 - 1, k = .74 + .26 * (1 - u * u); return [cx + (px - W / 2) * s, base + (py / 14 - 1) * h * k - h * .05 * (1 - u * u)]; }; let ox = 0; x.beginPath();
  for (const c of t) { const [gw, ...R] = G[c]; for (const r of R) { for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; for (let q = 0; q < 6; q++) { const f = q / 6, p = P(ox + r[i] + (r[j] - r[i]) * f, r[i + 1] + (r[j + 1] - r[i + 1]) * f); i || q ? x.lineTo(...p) : x.moveTo(...p); } } x.closePath(); } ox += gw + gap; } x.fill('evenodd');
}

/** Distanza in gradi dalla cucitura piu' vicina e colore del pannello: a = longitudine dal davanti (0..90), e = latitudine (0..90). */
function panel(a, e) {
  const ce = Math.max(.05, Math.cos(e * D)), f = Math.pow(a / OVAL.a, OVAL.p) + Math.pow(e / OVAL.e, OVAL.p), r = Math.pow(f, 1 / OVAL.p), ga = r > 0 ? Math.pow(a / OVAL.a, OVAL.p - 1) / OVAL.a * Math.pow(r, 1 - OVAL.p) / ce : 0, ge = r > 0 ? Math.pow(e / OVAL.e, OVAL.p - 1) / OVAL.e * Math.pow(r, 1 - OVAL.p) : 1; const dO = (r - 1) / Math.max(1e-4, Math.hypot(ga, ge));
  const ca = Math.cos(a * D), b = SIDE + (TOP - SIDE) * ca * ca, sl = (TOP - SIDE) * 2 * ca * Math.sin(a * D) * D / ce, dB = (e - b) / Math.hypot(1, sl);
  const dZ = Math.asin(Math.min(1, Math.cos(e * D) * Math.cos(a * D))) / D, dE = dO > 0 ? e : 99; // cucitura verticale dei fianchi; quella orizzontale parte dalla punta dell'ovale
  return [Math.min(Math.abs(dO), Math.abs(dB), dZ, Math.max(dE, dO > 0 ? 0 : 99)), dO > 0 && dB < 0 ? 1 : 0];
}

let cache = null;
function textures(W) {
  const H = W / 2, qx = W / 4, qy = H / 2, n = qx * qy, dist = new Float32Array(n), cream = new Uint8Array(n); for (let j = 0; j < qy; j++) for (let i = 0; i < qx; i++) { const [d, c] = panel((i + .5) / qx * 90, (j + .5) / qy * 90); dist[j * qx + i] = d; cream[j * qx + i] = c; }
  const Q = (X, Y) => { let a = ((X / W * 360 - 90) % 360 + 360) % 360; if (a > 180) a = 360 - a; if (a > 90) a = 180 - a; const e = Math.abs(90 - (Y + .5) / H * 180); return Math.min(qy - 1, e / 90 * qy | 0) * qx + Math.min(qx - 1, a / 90 * qx | 0); };
  // grana: punti distribuiti in modo uniforme sulla sfera
  const h = new Float32Array(W * H), R = rnd(12), N = Math.round(W * W * .0105), rad = W / 2048 * 3.1, ph = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < N; k++) { const y = 1 - 2 * (k + .5) / N, e = Math.acos(y) / Math.PI * H + (R() - .5) * rad * 1.1, sn = Math.max(.02, Math.sqrt(1 - y * y)), u = (k * ph / (2 * Math.PI) % 1) * W + (R() - .5) * rad / sn, rx = rad / sn, am = .7 + R() * .3, x0 = Math.ceil(u - rx), x1 = Math.floor(u + rx), y0 = Math.max(0, Math.ceil(e - rad)), y1 = Math.min(H - 1, Math.floor(e + rad)); for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) { const a = (X - u) / rx, b = (Y - e) / rad, q = 1 - a * a - b * b; if (q > 0) { const i = Y * W + ((X % W) + W) % W, v = am * Math.sqrt(q); if (v > h[i]) h[i] = v; } } }
  // stampe: scritta davanti (u = .25), stemma e valvola dietro (u = .75)
  const pr = cv(W, H), p = pr.getContext('2d', { willReadFrequently: true }), U = W / 2048, F = '"Helvetica Neue",Arial,sans-serif'; p.fillStyle = '#fff'; p.textAlign = 'center'; p.textBaseline = 'middle'; p.save(); p.scale(U, U); word(p, 'PALASPORT', 512, 541, 452, 96); p.font = `700 21px ${F}`; p.fillText('MISURA 7 \u00b7 PESO UFFICIALE', 512, 570); p.font = `700 17px ${F}`; p.fillText('TOCCO IN PELLE', 512, 594);
  { const cx = 1412, cy = 512; p.strokeStyle = '#fff'; p.lineWidth = 4; for (const r of [62, 44]) { p.beginPath(); p.arc(cx, cy, r, 0, 7); p.stroke(); } p.font = `800 13px ${F}`; const t = 'PALASPORT \u2022 PALASPORT \u2022 '; for (let i = 0; i < t.length; i++) { const a = i / t.length * 6.2832; p.save(); p.translate(cx + Math.sin(a) * 53, cy - Math.cos(a) * 53); p.rotate(a); p.fillText(t[i], 0, 0); p.restore(); } p.lineWidth = 3.4; p.beginPath(); p.arc(cx, cy, 30, 0, 7); p.moveTo(cx - 30, cy); p.lineTo(cx + 30, cy); p.moveTo(cx, cy - 30); p.lineTo(cx, cy + 30); p.stroke(); for (const s of [-1, 1]) { p.beginPath(); p.arc(cx + s * 40, cy, 27, s > 0 ? 2.2 : -.94, s > 0 ? 4.08 : .94); p.stroke(); } p.font = `800 20px ${F}`; p.fillText('GONFIARE A', 1664, 502); p.fillText('0,5 \u2013 0,6 BAR', 1664, 526); } p.restore();
  const T = p.getImageData(0, 0, W, H).data, vx = W * .75, vy = H / 2, vr = 13 * U;
  const c = cv(W, H), x = c.getContext('2d'), im = x.createImageData(W, H), o = im.data, SW = 1.15, g = new Float32Array(W * H), sm = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const i = Y * W + X, q = Q(X, Y), d = dist[q], cr = cream[q], s = sm(SW - .28, SW + .28, d), pb = h[i], ink = T[i * 4 + 3] / 255, dv = Math.hypot(X - vx, Y - vy) / vr, va = 1 - sm(.85, 1.1, dv); let r0, g0, b0; if (cr) { r0 = 226; g0 = 206; b0 = 164; } else { r0 = 200; g0 = 92; b0 = 38; } const m = (.80 + .20 * pb) * (.86 + .14 * sm(SW, SW + 4.5, d)), k = ink * .92; r0 = r0 * m * (1 - k) + 26 * k; g0 = g0 * m * (1 - k) + 17 * k; b0 = b0 * m * (1 - k) + 13 * k; const w = s * (1 - va), l = i * 4; o[l] = r0 * w + 20 * (1 - w); o[l + 1] = g0 * w + 17 * (1 - w); o[l + 2] = b0 * w + 16 * (1 - w); o[l + 3] = 255; g[i] = pb * .55 * s * (1 - ink * .5) + 3.4 * sm(.25, SW + 1.5, d) + 1.1 * sm(SW, SW + 7, d) - 3 * va * (1 - .5 * sm(.35, .2, dv)); }
  x.putImageData(im, 0, 0);
  const nc = cv(W, H), nx = nc.getContext('2d'), ni = nx.createImageData(W, H), nn = ni.data, st = .55 * W / 2048; for (let Y = 0; Y < H; Y++) { const sn = Math.max(.12, Math.sin((Y + .5) / H * Math.PI)), up = Math.max(0, Y - 1) * W, dn = Math.min(H - 1, Y + 1) * W; for (let X = 0; X < W; X++) { const l = Y * W, a = (g[l + (X + 1) % W] - g[l + (X + W - 1) % W]) * st / sn, b = (g[dn + X] - g[up + X]) * st, L = 1 / Math.sqrt(a * a + b * b + 1), k = (l + X) * 4; nn[k] = 127.5 - a * L * 127.5; nn[k + 1] = 127.5 + b * L * 127.5; nn[k + 2] = 127.5 + L * 127.5; nn[k + 3] = 255; } } nx.putImageData(ni, 0, 0);
  return { map: toTex(c), nor: toTex(nc, false, true) };
}

/** q: livello di qualita' (gfx.q). Le immagini si disegnano una volta sola e restano per le partite successive. */
export function makeBall(q = {}) {
  const W = q.char === 'high' ? 2048 : 1024; if (!cache || cache.W !== W) { cache?.map.dispose(); cache?.nor.dispose(); cache = { W, ...textures(W) }; cache.map.anisotropy = cache.nor.anisotropy = 8; }
  const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, W > 1024 ? 56 : 36, W > 1024 ? 36 : 24), new THREE.MeshStandardMaterial({ map: cache.map, normalMap: cache.nor, normalScale: new THREE.Vector2(1, 1), roughness: .54, envMapIntensity: .85 })); m.castShadow = true; return m;
}
