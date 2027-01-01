// Carica players.json e costruisce giocatori personalizzabili (corpo, divisa, capelli, accessori).
import * as THREE from 'three';

const A = new URL('../assets/', import.meta.url).href;
let DB = null;

async function gunzip(url, onProgress) { // JSON con dentro i dati gzip in base64: un formato che qualsiasi hosting serve senza problemi
  const r = await fetch(url);
  if (!r.ok) throw new Error('File mancante: ' + url);
  const t = atob((await r.json()).gzip), buf = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) buf[i] = t.charCodeAt(i);
  if (onProgress) onProgress();
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).arrayBuffer();
}
const loadImg = (n) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Immagine mancante: ' + n)); i.src = A + n; });

const TEX = ['skin_light.webp', 'skin_dark.webp', 'head_masks.webp', 'lashes.webp',
  ...['short01', 'short02', 'short03', 'short04', 'afro01', 'ponytail01', 'bob02', 'long01'].map(h => `hair_${h}.webp`),
  ...['001', '006', '009', '012'].map(b => `brow_eyebrow${b}.webp`)];

const SHOE_TEX = ['scarpa_graffio', 'scarpa_classica', 'scarpa_n'];   /* le versioni _m sono piccole: telefono e livelli leggeri */
export async function loadCharacters(onProgress = () => {}, big = false) {
  if (DB) return DB; const TX = [...TEX, ...SHOE_TEX.map(t => t + (big ? '' : '_m') + '.webp')];
  let n = 0; const tick = () => onProgress(++n / (TX.length + 1));
  const [raw, ...imgs] = await Promise.all([gunzip(A + 'players.json', tick), ...TX.map(t => loadImg(t).then(i => (tick(), i)))]);
  const hl = new Uint32Array(raw, 0, 1)[0];
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hl)));
  const o = 4 + hl, parts = {};
  const g = (T, d) => new T(raw, o + d[0], d[1]);
  for (const [k, p] of Object.entries(head.parts)) {
    const q = g(Uint16Array, p.pos), pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = p.lo[i % 3] + q[i] / 65535 * (p.hi[i % 3] - p.lo[i % 3]);
    parts[k] = { n: p.np, pos, ds: p.ds, d: g(Int8Array, p.d), r: p.r ? g(Int8Array, p.r) : null, wi: g(Uint8Array, p.wi), wq: g(Uint8Array, p.wq), pidx: g(Uint16Array, p.pidx), uv: g(Uint16Array, p.uv), idx: g(Uint16Array, p.idx), attr: p.attr ? g(Uint8Array, p.attr) : null };
  }
  const img = {}; TX.forEach((t, i) => img[t.replace(/(_m)?\.webp/, '')] = imgs[i]);
  DB = { ...head, parts, img, tex: {}, boneIndex: Object.fromEntries(head.bones.map((b, i) => [b[0], i])) };
  return DB;
}

// ---------------------------------------------------------------- opzioni aspetto
export const SKIN_TONES = ['#f3d3bd', '#e8bf9f', '#d9a57e', '#c68c62', '#a96f48', '#8a5636', '#6d4229', '#533120', '#3d2418', '#2b1912'];
export const HAIR_COLORS = ['#0c0a09', '#1f1511', '#3a2519', '#5e3c22', '#8a5a2e', '#b98a4a', '#d9bf86', '#8c2f1c', '#8f8f92', '#e9e6df', '#2a4fd0', '#c02a4e'];
export const HAIRS = [
  { id: 'rasato', name: 'Rasato' }, { id: 'pelato', name: 'Pelato' }, { id: 'sfumato', name: 'Sfumato', mesh: 'short04', fade: true },
  { id: 'corto', name: 'Corto', mesh: 'short01' }, { id: 'mosso', name: 'Mosso', mesh: 'short02' }, { id: 'ciuffo', name: 'Ciuffo', mesh: 'short03' },
  { id: 'afro', name: 'Afro', mesh: 'afro01' }, { id: 'coda', name: 'Coda', mesh: 'ponytail01' }, { id: 'caschetto', name: 'Caschetto', mesh: 'bob02' }, { id: 'lungo', name: 'Lungo', mesh: 'long01' }];
export const BEARDS = [{ id: 'no', name: 'Senza' }, { id: 'ombra', name: 'Ombra' }, { id: 'corta', name: 'Corta' }, { id: 'piena', name: 'Piena' }];
export const EYES = [['Castani', '#4a2c17'], ['Nocciola', '#7a5426'], ['Verdi', '#4e6b3a'], ['Azzurri', '#4d7fa8'], ['Grigi', '#7b858c'], ['Neri', '#1c110b']];
export const BROWS = ['001', '009', '012', '006'];
export const FACES = [{ id: 'std', name: 'Ovale' }, { id: 'long', name: 'Lungo' }, { id: 'round', name: 'Tondo' }, { id: 'square', name: 'Squadrato' }];

export const SHOES = [{ id: 'graffio', name: 'Graffio' }, { id: 'classica', name: 'Classica' }];

export const DEFAULT_LOOK = {
  gender: 'm', race: 'african', tone: 6, face: 'std', noseWide: .2, noseLong: 0, lips: .2, build: 0, height: 1.93,
  hair: 'sfumato', hairColor: 0, beard: 'corta', brows: 0, eyes: 0, glasses: 'no', headband: false, headbandColor: '#ffffff',
  sleeveL: false, sleeveR: false, wristL: false, wristR: false, legL: false, legR: false, accColor: '#111111', socks: 'alte', sockColor: '#ffffff',
  shoeModel: 'graffio', shoeMain: '#c5161d', shoeAccent: '#f6f5f1', shoeSole: '#b81219',
};

function morphWeights(k) {
  const m = {};
  if (k.race === 'caucasian') m.caucasian = 1; else if (k.race === 'asian') m.asian = 1; else if (k.race === 'mix') m.caucasian = .5;
  if (k.gender === 'f') { m.female = 1; m.femAsian = m.asian || 0; m.femCauc = m.caucasian || 0; } /* donna + etnia: correzione del viso */
  if (k.build < 0) m.slim = -k.build; else m.strong = k.build;
  m.tall = THREE.MathUtils.clamp((k.height - 1.88) * .8, 0, .3);
  if (k.face === 'long') m.faceLong = 1; if (k.face === 'round') m.faceRound = 1; if (k.face === 'square') m.faceSquare = 1;
  m.noseWide = k.noseWide || 0; m.noseLong = k.noseLong || 0; m.lips = k.lips || 0;
  return m;
}

// ---------------------------------------------------------------- geometria
function buildGeo(part, mw, attrName) {
  const D = DB, P = D.parts[part], n = P.n, pos = P.pos.slice();
  D.morphs.forEach((m, k) => {
    const w = mw[m]; if (!w) return; const s = w * P.ds[k] / 127, o = k * n * 3;
    if (P.r) for (let i = 0; i < n * 3; i++) pos[i] += (P.d[o + i] + P.r[o + i] / 254) * s; else for (let i = 0; i < n * 3; i++) pos[i] += P.d[o + i] * s;
  });
  const nor = new Float32Array(n * 3), idx = P.idx, pi = P.pidx;
  for (let i = 0; i < idx.length; i += 3) {
    const a = pi[idx[i]] * 3, b = pi[idx[i + 1]] * 3, c = pi[idx[i + 2]] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [a, b, c]) { nor[q] += x; nor[q + 1] += y; nor[q + 2] += z; }
  }
  const m = pi.length, p = new Float32Array(m * 3), nn = new Float32Array(m * 3), uv = new Float32Array(m * 2), si = new Uint8Array(m * 4), sw = new Uint8Array(m * 4);
  const at = P.attr ? new Float32Array(m) : null;
  for (let i = 0; i < m; i++) {
    const j = pi[i], l = Math.hypot(nor[j * 3], nor[j * 3 + 1], nor[j * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) { p[i * 3 + k] = pos[j * 3 + k]; nn[i * 3 + k] = nor[j * 3 + k] / l; }
    uv[i * 2] = P.uv[i * 2] / 65535; uv[i * 2 + 1] = P.uv[i * 2 + 1] / 65535;
    for (let k = 0; k < 4; k++) { si[i * 4 + k] = P.wi[j * 4 + k]; sw[i * 4 + k] = P.wq[j * 4 + k]; }
    if (at) at[i] = P.attr[j] / 1000;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  if (at) g.setAttribute('edge', new THREE.BufferAttribute(at, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.2);
  return g;
}

/* La fascia stringe i capelli: ogni punto dei capelli che cade sotto la fascia rientra appena sotto il tessuto. */
function squeeze(hair, band) {
  const N = 40, b = band.attributes.position, h = hair.attributes.position; let cx = 0, cz = 0;
  for (let i = 0; i < b.count; i++) { cx += b.getX(i); cz += b.getZ(i); } cx /= b.count; cz /= b.count;
  const R = new Float32Array(N), C = new Float32Array(N), lo = new Float32Array(N).fill(9), up = new Float32Array(N).fill(-9);
  for (let i = 0; i < b.count; i++) { const x = b.getX(i) - cx, z = b.getZ(i) - cz, y = b.getY(i), a = Math.floor((Math.atan2(z, x) / Math.PI * .5 + .5) * N) % N; R[a] += Math.hypot(x, z); C[a]++; lo[a] = Math.min(lo[a], y); up[a] = Math.max(up[a], y); }
  for (let k = 0; k < 2; k++) for (let a = 0; a < N; a++) if (!C[a]) { const q = C[(a + 1) % N] ? (a + 1) % N : (a + N - 1) % N; if (C[q]) { R[a] = R[q]; C[a] = C[q]; lo[a] = lo[q]; up[a] = up[q]; } }
  for (let i = 0; i < h.count; i++) {
    const x = h.getX(i) - cx, z = h.getZ(i) - cz, y = h.getY(i), r = Math.hypot(x, z), u = (Math.atan2(z, x) / Math.PI * .5 + .5) * N - .5, a = (Math.floor(u) + N) % N, q = (a + 1) % N, f = u - Math.floor(u); if (!C[a] || !C[q]) continue;
    const L = (A, B) => A * (1 - f) + B * f, d = Math.max(0, L(lo[a], lo[q]) - y, y - L(up[a], up[q])), lim = L(R[a] / C[a], R[q] / C[q]) - .005 + Math.max(0, d - .010) * 1.5;
    if (r > lim) h.setXYZ(i, cx + x * lim / r, y, cz + z * lim / r);
  }
  hair.computeVertexNormals();
}

// ---------------------------------------------------------------- texture condivise
const rgb = (h) => { const c = parseInt(h.slice(1), 16); return [c >> 16, c >> 8 & 255, c & 255]; };
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function toTex(c, srgb = true, rep = false) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function heightToNormal(h, n, k) {
  const c = cv(n), x = c.getContext('2d'), d = x.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = h[j * n + (i + 1) % n] - h[j * n + (i + n - 1) % n], b = h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i];
    const l = Math.hypot(a * k, b * k, 1), o = (j * n + i) * 4;
    d.data[o] = (-a * k / l * .5 + .5) * 255; d.data[o + 1] = (b * k / l * .5 + .5) * 255; d.data[o + 2] = (1 / l * .5 + .5) * 255; d.data[o + 3] = 255;
  }
  x.putImageData(d, 0, 0); return c;
}
function rnd(s) { return () => ((s = Math.imul(s ^ s >>> 15, 1 | s), s ^= s + Math.imul(s ^ s >>> 7, 61 | s), (s ^ s >>> 14) >>> 0) / 4294967296); }
function vnoise(n, f, r) {   // rumore periodico
  const g = Float32Array.from({ length: f * f }, r), o = new Float32Array(n * n), s = t => t * t * (3 - 2 * t);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n * f, y = j / n * f, a = x | 0, b = y | 0, u = s(x - a), v = s(y - b), a1 = (a + 1) % f, b1 = (b + 1) % f;
    o[j * n + i] = (g[b * f + a] * (1 - u) + g[b * f + a1] * u) * (1 - v) + (g[b1 * f + a] * (1 - u) + g[b1 * f + a1] * u) * v;
  }
  return o;
}
function sharedTex() {
  const T = DB.tex; if (T.pore) return T;
  const r = rnd(7), n = 256;
  { const h = new Float32Array(n * n), a = vnoise(n, 64, r), b = vnoise(n, 110, r); for (let i = 0; i < n * n; i++) h[i] = a[i] * .6 + b[i] * .5; T.pore = toTex(heightToNormal(h, n, 1.3), false, true); }
  { // maglia traspirante: fori + pieghe
    const h = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i % 8) - 3.5, v = ((j + ((i >> 3) & 1) * 4) % 8) - 3.5; h[j * n + i] = Math.min(1, Math.hypot(u, v) / 3.2); }
    T.mesh = toTex(heightToNormal(h, n, 1.1), false, true);
  }
  { // pieghe morbide verticali del tessuto
    const m = 512, h = new Float32Array(m * m), a = vnoise(m, 7, r), b = vnoise(m, 13, r), c = vnoise(m, 5, r);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = j * m + i, w = i / m * Math.PI * 2; h[k] = .5 + .5 * Math.sin(w * 9 + a[k] * 7 + c[k] * 5) * (.35 + .65 * b[k]); }
    T.folds = toTex(heightToNormal(h, m, 16), false, true);
  }
  T.knit = (() => { const h = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = Math.abs(Math.sin(i / n * Math.PI * 32)) * .8 + .2 * Math.abs(Math.sin(j / n * Math.PI * 64)); return toTex(heightToNormal(h, n, 1.6), false, true); })();
  return T;
}
function hairTex(name) {
  const T = DB.tex; if (T[name]) return T[name];
  const im = DB.img[name], t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return T[name] = t;
}
let px = {};
function pixels(name) { if (px[name]) return px[name]; const im = DB.img[name], c = cv(im.width, im.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return px[name] = x.getImageData(0, 0, im.width, im.height); }

function skinCanvas(k, size) {
  const tone = rgb(SKIN_TONES[k.tone]), L = pixels('skin_light'), D = pixels('skin_dark'), M = pixels('head_masks');
  const dk = THREE.MathUtils.smoothstep(k.tone, 3, 6), mL = [214, 172, 140], mD = [104, 68, 48];
  const S = L.width, c = cv(S), x = c.getContext('2d'), out = x.createImageData(S, S), o = out.data, r = rnd(11);
  const hc = rgb(HAIR_COLORS[k.hairColor]), H = HAIRS.find(h => h.id === k.hair) || HAIRS[0];
  const beard = { no: 0, ombra: .34, corta: .74, piena: .93 }[k.beard] || 0, dens = { ombra: .5, corta: .8, piena: 1 }[k.beard] || 0;
  // quanto e' coperto il cuoio capelluto dai capelli dipinti
  const scalp = H.id === 'pelato' ? .10 : H.id === 'rasato' ? .86 : H.fade ? .8 : .72;
  for (let i = 0; i < S * S; i++) {
    const q = i * 4, sc = M.data[q] / 255, be = M.data[q + 1] / 255, fd = M.data[q + 2] / 255;
    const n = r(), n2 = r();
    let ha = scalp * sc; if (H.id === 'rasato' || H.fade) ha *= .25 + .75 * Math.min(1, fd * 1.5);
    ha *= .80 + .35 * n; ha = Math.min(1, ha);
    let bv = beard * be * (dens >= 1 ? .85 + .3 * n2 : (n2 < dens ? 1.05 : .6)); bv = Math.min(1, bv);
    const a = 1 - (1 - ha) * (1 - bv);
    for (let j = 0; j < 3; j++) {
      const l = L.data[q + j] / mL[j], d = D.data[q + j] / mD[j];
      let v = tone[j] * (l * (1 - dk) + d * dk);
      const hv = hc[j] * (.72 + .5 * n) + 4;
      v = v * (1 - a) + hv * a; o[q + j] = v > 255 ? 255 : v;
    }
    o[q + 3] = 255;
  }
  x.putImageData(out, 0, 0);
  if (size && size !== S) { const c2 = cv(size); c2.getContext('2d').drawImage(c, 0, 0, size, size); return c2; }
  return c;
}

function irisTex(color) {
  const T = DB.tex, key = 'iris' + color; if (T[key]) return T[key];
  const n = 256, c = cv(n), x = c.getContext('2d'), r = rnd(5);
  x.fillStyle = '#e9e4df'; x.fillRect(0, 0, n, n);
  let g = x.createRadialGradient(128, 128, 40, 128, 128, 128); g.addColorStop(0, 'rgba(240,236,232,0)'); g.addColorStop(1, 'rgba(196,120,105,.55)'); x.fillStyle = g; x.fillRect(0, 0, n, n);
  const R = 45, [a, b, d] = rgb(color);
  g = x.createRadialGradient(128, 128, 12, 128, 128, R); g.addColorStop(0, `rgb(${a * 1.5 | 0},${b * 1.5 | 0},${d * 1.5 | 0})`); g.addColorStop(.75, color); g.addColorStop(1, '#0a0706');
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, R, 0, 7); x.fill();
  for (let i = 0; i < 150; i++) { const t = r() * 6.283, l = r(); x.strokeStyle = l > .5 ? 'rgba(255,235,200,.13)' : 'rgba(0,0,0,.16)'; x.beginPath(); x.moveTo(128 + Math.cos(t) * 20, 128 + Math.sin(t) * 20); x.lineTo(128 + Math.cos(t) * R * (.7 + .3 * r()), 128 + Math.sin(t) * R * (.7 + .3 * r())); x.stroke(); }
  x.fillStyle = '#050404'; x.beginPath(); x.arc(128, 128, 20, 0, 7); x.fill();
  return T[key] = toTex(c);
}

// ---------------------------------------------------------------- divise
/** kit: vedi teams.js (base, shorts, trim, line, side, text, style, logo, number, name...) */
const NUMFONT = '"Saira Condensed","Barlow Condensed","Arial Narrow",Impact,sans-serif';
function feather(x, u, y, len, w, dir, lift) { // una piuma: punta verso l'interno e in alto
  x.beginPath(); x.moveTo(u, y + w); x.quadraticCurveTo(u + dir * len * .55, y + w * .9 - lift * .3, u + dir * len, y - lift); x.quadraticCurveTo(u + dir * len * .45, y - w * .5 - lift * .35, u, y - w * .55); x.closePath();
}
function sidePanel(x, kit, u, y0, y1, w, hw, shorts) { // fianco: u centro in px, w larghezza, hw larghezza del disegno verso l'interno
  const st = kit.style, H = y1 - y0;
  if (st === 'piume') {
    for (const d of [-1, 1]) { const n = shorts ? 13 : 12; for (let i = n; i >= 0; i--) { const k = i / n, y = y0 + H * (k * .92 + .06), L = hw * (shorts ? .95 - .5 * k : .5 + .5 * k) * (i % 2 ? 1 : .82); x.fillStyle = i % 2 ? kit.side : kit.sideLine; feather(x, u, y, L, H / n * .62, d, L * .75); x.fill(); x.strokeStyle = kit.base; x.lineWidth = w * .05; x.stroke(); } }
    x.fillStyle = kit.side; x.fillRect(u - w * .32, y0, w * .64, H);
  } else if (st === 'graffi') {
    x.fillStyle = kit.side; x.fillRect(u - w * .45, y0, w * .9, H);
    for (const d of [-1, 1]) for (let i = 0; i < 7; i++) { const y = y0 + H * (.30 + i * .11); x.fillStyle = i % 2 ? kit.sideLine : kit.side; x.beginPath(); x.moveTo(u + d * w * .4, y + H * .045); x.lineTo(u + d * hw * (.75 + .25 * (i % 3) / 2), y - H * .10); x.lineTo(u + d * w * .4, y - H * .015); x.fill(); }
    x.strokeStyle = kit.base; x.lineWidth = w * .06; for (const d of [-.22, .22]) { x.beginPath(); x.moveTo(u + d * w, y0); x.lineTo(u + d * w, y1); x.stroke(); }
  } else if (st === 'onde') {
    x.fillStyle = kit.side; x.fillRect(u - w * .35, y0, w * .7, H); x.lineCap = 'round';
    for (const d of [-1, 1]) for (let i = 0; i < 12; i++) { const y = y0 + H * (.18 + i * .07), L = hw * (.4 + .6 * i / 12); x.strokeStyle = i % 2 ? kit.sideLine : kit.side; x.lineWidth = w * .12; x.beginPath(); x.moveTo(u + d * w * .3, y); x.quadraticCurveTo(u + d * L * .6, y - H * .03, u + d * L, y + H * .03); x.stroke(); }
  } else {
    x.fillStyle = kit.side; x.beginPath(); x.moveTo(u - w * .42, y0); x.lineTo(u - w * .62, y1); x.lineTo(u + w * .62, y1); x.lineTo(u + w * .42, y0); x.fill();
    x.strokeStyle = kit.sideLine; x.lineWidth = w * .12; x.beginPath(); x.moveTo(u - w * .50, y0); x.lineTo(u - w * .70, y1); x.moveTo(u + w * .50, y0); x.lineTo(u + w * .70, y1); x.stroke();
  }
}
export function jerseyCanvas(kit, W = 1024) {
  const H = W * .75, c = cv(W, H), x = c.getContext('2d'), ky = H / .715;   // 1 m = W px in orizzontale; in verticale H px = .715 m
  x.fillStyle = kit.base; x.fillRect(0, 0, W, H);
  for (const cx of [.25, .75]) for (const s of [-1, 1]) sidePanel(x, kit, (cx + s * .232) * W, H * .30, H, W * .052, W * .085);
  if (kit.style === 'spalle') { x.fillStyle = kit.side; for (const cx of [.25, .75]) for (const s of [-1, 1]) { x.beginPath(); x.moveTo((cx + s * .075) * W, 0); x.lineTo((cx + s * .3) * W, 0); x.lineTo((cx + s * .3) * W, H * .20); x.lineTo((cx + s * .15) * W, H * .13); x.fill(); } }
  if (kit.style === 'onde') { x.globalAlpha = .55; x.lineWidth = H * .012; for (let j = 0; j < 7; j++) { x.strokeStyle = j % 2 ? kit.side : kit.trim; x.beginPath(); for (let i = 0; i <= 80; i++) { const u = i / 80; x.lineTo(u * W, H * (.80 + j * .028) + Math.sin(u * 25.13 + j * .9) * H * .016 * (1 + j * .2)); } x.stroke(); } x.globalAlpha = 1; }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const T = (t, u, y, h, wmax, ow, ls = 0) => { x.save(); x.translate(u * W, H - y * ky); x.font = `800 ${h * ky}px ${NUMFONT}`; if (ls && 'letterSpacing' in x) x.letterSpacing = ls * ky + 'px'; const w = x.measureText(t).width; x.scale(Math.min(1.12, wmax * W / w), 1); if (ow) { x.lineWidth = ow * ky; x.strokeStyle = kit.outline; x.strokeText(t, 0, 0); } x.fillStyle = kit.text; x.fillText(t, 0, 0); x.restore(); };
  if (kit.logo && kit.logo.width) { x.imageSmoothingQuality = 'high'; const s = .262; x.drawImage(kit.logo, (.25 - s / 2) * W, H - (.372 + s / 2) * ky, s * W, s * ky); }
  else T(kit.team || kit.city || '', .25, .36, .06, .27, .006);
  T(String(kit.number), .25 + .098, .528, .062, .08, .003);
  T((kit.name || '').toUpperCase(), .75, .540, .052, .26, .004, .003); T(String(kit.number), .75, .375, .235, .27, .012);
  return c;
}
function shortsCanvas(kit, W = 768) {
  const H = W / 2, c = cv(W, H), x = c.getContext('2d'); x.fillStyle = kit.shorts || kit.base; x.fillRect(0, 0, W, H);
  if (kit.style === 'onde') { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, kit.base); g.addColorStop(.6, kit.shorts); x.globalAlpha = .55; x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
  const k2 = { ...kit, base: kit.shorts, side: kit.style === 'fascia' ? kit.shorts : kit.side, sideLine: kit.style === 'fascia' ? kit.strim : kit.sideLine };
  for (const o of [0, .5]) sidePanel(x, k2, (.25 + o) * W, 0, H, W * .085, W * .105, true);
  x.fillStyle = kit.belt || kit.trim; x.fillRect(0, 0, W, H * .085); x.fillStyle = kit.line; x.fillRect(0, H * .038, W, H * .012);
  x.fillStyle = kit.stext || kit.text; x.font = `800 ${H * .15}px ${NUMFONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(kit.number), .145 * W, H * .80);
  if (kit.logo && kit.logo.width) { const s = H * .17; x.globalAlpha = .92; x.drawImage(kit.logo, .645 * W - s / 2, H * .80 - s / 2, s, s); }
  return c;
}

/** Materiale di stoffa: bordo colorato usando la distanza dal taglio, pieghe + trama. */
function clothMat(map, trim, trimW, T, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? .78, metalness: 0, side: THREE.DoubleSide, normalMap: T.folds, normalScale: new THREE.Vector2(o.fold ?? .55, o.fold ?? .55), envMapIntensity: .8 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTrim = { value: new THREE.Color(trim) }; s.uniforms.uTrim2 = { value: new THREE.Color(o.trim2 || trim) }; s.uniforms.uTW = { value: trimW }; s.uniforms.tMesh = { value: T.mesh };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float edge; varying float vEdge;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvEdge = edge;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge; uniform vec3 uTrim, uTrim2; uniform float uTW; uniform sampler2D tMesh;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float aw = fwidth(vEdge)+.0004; float tb = 1.-smoothstep(uTW-aw,uTW+aw,vEdge); float tl = smoothstep(uTW*.62-aw,uTW*.62+aw,vEdge)*tb;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uTrim,uTrim2,tl), tb);
        if(!gl_FrontFacing) diffuseColor.rgb *= .45;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D( normalMap, vNormalMapUv * vec2(${(o.fu ?? 1.6).toFixed(2)},${(o.fv ?? .8).toFixed(2)}) ).xyz * 2.0 - 1.0; mapN.xy *= normalScale;
        vec3 mn = texture2D( tMesh, vNormalMapUv * vec2(${(o.mu ?? 30).toFixed(1)},${(o.mv ?? 22).toFixed(1)}) ).xyz * 2.0 - 1.0; mapN.xy += mn.xy * .35;
        normal = normalize( tbn * mapN );`);
  };
  m.customProgramCacheKey = () => 'cloth' + (o.fu ?? '') + (o.mu ?? '') + (o.fv ?? '') + (o.mv ?? '');
  return m;
}
/** Scarpa: una maschera uguale per tutti (R colore principale, G suola, B ombre); i colori li mette il giocatore. */
function shoeMat(k, hi) {
  const tx = (n) => { if (DB.tex[n]) return DB.tex[n]; const t = new THREE.Texture(DB.img[n]); t.anisotropy = 8; t.needsUpdate = true; return DB.tex[n] = t; }, n = hi ? 1.25 : .9;
  const m = new THREE.MeshPhysicalMaterial({ map: tx('scarpa_' + (k.shoeModel === 'classica' ? 'classica' : 'graffio')), normalMap: tx('scarpa_n'), normalScale: new THREE.Vector2(n, n), roughness: .86, clearcoat: hi ? .05 : 0, clearcoatRoughness: .5, envMapIntensity: .65 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uMain = { value: new THREE.Color(k.shoeMain) }; s.uniforms.uAcc = { value: new THREE.Color(k.shoeAccent) }; s.uniforms.uSole = { value: new THREE.Color(k.shoeSole) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uMain, uAcc, uSole;')
      .replace('#include <map_fragment>', 'vec3 sk = texture2D( map, vMapUv ).rgb; diffuseColor.rgb = mix( mix( uAcc, uMain, sk.r ), uSole, sk.g ) * sk.b * .97;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, .58, sk.g );');
  };
  m.customProgramCacheKey = () => 'scarpa';
  return m;
}

function skinMat(map, T, q) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: .52, metalness: 0, normalMap: T.pore, normalScale: new THREE.Vector2(.16, .16), clearcoat: q ? .16 : 0, clearcoatRoughness: .42, envMapIntensity: .9 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `vec3 mapN = texture2D( normalMap, vNormalMapUv * 22.0 ).xyz * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize( tbn * mapN );`)
      // luce che filtra nella pelle: bordo ombra leggermente rosso
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float fr = pow(1.-saturate(dot(normal,geometryViewDir)),3.); reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.30,.10,.06)*(.25+fr); }`);
  };
  m.customProgramCacheKey = () => 'skin';
  return m;
}

// ---------------------------------------------------------------- personaggio
export class Character {
  constructor(look, kit, opt = {}) {
    this.look = { ...DEFAULT_LOOK, ...look }; this.kit = kit; this.opt = opt;
    this.root = new THREE.Group(); this.bones = []; this.meshes = [];
    this.rebuild();
  }
  setLook(look) { this.look = { ...this.look, ...look }; this.rebuild(); }
  setKit(kit) { this.kit = kit; this.rebuild(); }
  dispose() { this.meshes.forEach(m => { m.geometry.dispose(); const l = m.material; if (l.map && l.map.isCanvasTexture && !Object.values(DB.tex).includes(l.map)) l.map.dispose(); l.dispose(); }); this.skeleton?.dispose(); this.root.clear(); this.meshes = []; }
  rebuild() {
    this.dispose();
    const D = DB, k = this.look, T = sharedTex(), mw = this.mw = morphWeights(k), J = D.joints, nb = D.bones.length;
    // articolazioni con i morph applicati
    const j = this.joints = J[0].map((p, i) => new THREE.Vector3(...p.map((v, a) => { let s = v; D.morphs.forEach((m, q) => { if (mw[m]) s += (J[q + 1][i][a] - v) * mw[m]; }); return s; })));
    this.jn = Object.fromEntries([...D.bones.map(b => b[0]), ...D.extra].map((n, i) => [n, j[i]]));
    const bones = this.bones = D.bones.map(([n, p], i) => { const b = new THREE.Bone(); b.name = n; return b; });
    D.bones.forEach(([n, p], i) => { if (p >= 0) { bones[p].add(bones[i]); bones[i].position.copy(j[i]).sub(j[p]); } else { bones[i].position.copy(j[i]); this.root.add(bones[i]); } });
    this.B = Object.fromEntries(bones.map(b => [b.name, b]));
    const inv = j.slice(0, nb).map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
    this.skeleton = new THREE.Skeleton(bones, inv);
    const hi = this.opt.quality !== 'low';
    const add = (part, mat, o = {}) => {
      const g = buildGeo(part, mw), m = new THREE.SkinnedMesh(g, mat); m.bind(this.skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = o.shadow !== false; m.receiveShadow = true; m.name = part; if (o.order) m.renderOrder = o.order;
      this.root.add(m); this.meshes.push(m); return m;
    };
    const solid = (c, r = .8, nm) => new THREE.MeshStandardMaterial({ color: c, roughness: r, normalMap: nm || T.knit, normalScale: new THREE.Vector2(.5, .5), side: THREE.DoubleSide });
    add('body', skinMat(toTex(skinCanvas(k, this.opt.skinSize)), T, hi));
    // occhi
    const eg = new THREE.SphereGeometry(1, 20, 14);
    for (const s of [0, 1]) {
      const e = [0, 1, 2, 3].map(a => { let v = D.eyes[s][0][a]; D.morphs.forEach((m, q) => { if (mw[m]) v += (D.eyes[s][q + 1][a] - D.eyes[s][0][a]) * mw[m]; }); return v; });
      const g = eg.clone(), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.acos(THREE.MathUtils.clamp(z, -1, 1)) / Math.PI, l = Math.hypot(x, y) || 1; uv.setXY(i, .5 + x / l * a * .98, .5 + y / l * a * .98); }
      const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: irisTex(EYES[k.eyes][1]), roughness: .28, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1 }));
      m.scale.setScalar(e[3] * .985); m.position.set(e[0], e[1], e[2]).sub(this.jn.head); this.B.head.add(m); this.meshes.push(m); m.castShadow = false;
      (this.eyes ||= [])[s] = m;
    }
    const hc = new THREE.Color(HAIR_COLORS[k.hairColor]);
    const hairM = (n, o = {}) => new THREE.MeshStandardMaterial({ map: hairTex(n), color: hc.clone().multiplyScalar(o.k ?? 1.9).addScalar(.012), alphaTest: o.at ?? .42, side: THREE.DoubleSide, roughness: .62, envMapIntensity: .7, alphaToCoverage: hi });
    const H = HAIRS.find(h => h.id === k.hair);
    const hm = H && H.mesh && add('hair_' + H.mesh, hairM('hair_' + H.mesh, H.mesh === 'afro01' ? { k: 1.5, at: .5 } : {}));
    add('brow_eyebrow' + BROWS[k.brows], new THREE.MeshStandardMaterial({ map: hairTex('brow_eyebrow' + BROWS[k.brows]), color: hc.clone().multiplyScalar(.8), transparent: true, depthWrite: false, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }), { shadow: false, order: 1 });
    add('lashes', new THREE.MeshStandardMaterial({ map: hairTex('lashes'), color: '#0a0806', transparent: true, depthWrite: false, side: THREE.DoubleSide }), { shadow: false, order: 1 });
    // divisa
    const kit = this.kit;
    if (kit) {
      const jm = this.jerseyMesh = add('jersey', clothMat(toTex(jerseyCanvas(kit, this.opt.kitSize || 1024)), kit.trim, .018, T, { trim2: kit.line }));
      add('shorts', clothMat(toTex(shortsCanvas(kit)), kit.strim || kit.trim, .016, T, { trim2: kit.sline || kit.line, fu: 1.4, fv: .5, mu: 40, mv: 16, fold: .8 }));
    }
    if (k.socks !== 'no') add(k.socks === 'alte' ? 'sockHigh' : 'sockLow', solid(k.sockColor, .92));
    add('shoes', shoeMat(k, hi));
    for (const s of ['L', 'R']) {
      if (k['sleeve' + s]) add('sleeve' + s, solid(k.accColor, .7)); if (k['wrist' + s]) add('wrist' + s, solid(k.accColor, .95)); if (k['leg' + s]) add('legsleeve' + s, solid(k.accColor, .7));
    }
    if (k.headband) { const f = add('headband', solid(k.headbandColor, .95)); if (hm) squeeze(hm.geometry, f.geometry); }
    if (k.glasses !== 'no') this.addGlasses(k.glasses);
    this.scaleK = k.height / (1.96 * this.heightFactor(mw)); this.root.scale.setScalar(this.scaleK);
  }
  heightFactor(mw) { // altezza reale del modello con i morph, dal punto piu' alto della testa
    const h0 = DB.joints[0][DB.bones.length + DB.extra.indexOf('headTop')][1]; return this.jn.headTop.y / h0;
  }
  addGlasses(type) {
    const eL = this.eyes[0].position, eR = this.eyes[1].position, g = new THREE.Group(), y = eL.y + .001, z = Math.max(eL.z, eR.z) + .0235, dx = Math.abs(eL.x);
    const dark = type === 'sole', sport = type === 'sport';
    const fr = new THREE.MeshPhysicalMaterial({ color: sport ? '#e8e8e8' : '#0d0d0f', roughness: .3, clearcoat: 1 });
    const gl = new THREE.MeshPhysicalMaterial({ color: dark ? '#08090c' : '#dfe9ef', roughness: .05, transparent: true, opacity: dark ? .93 : .16, clearcoat: 1, envMapIntensity: 2 });
    const cx = [(eL.x + eR.x) / 2];
    for (const s of [-1, 1]) {
      const w = sport ? .031 : .026, h = sport ? .021 : .019, sh = new THREE.Shape(), r = sport ? .012 : .010;
      sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r); sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h); sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r); sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
      const pts = sh.getPoints(8).map(p => new THREE.Vector3(p.x, p.y, 0)).filter((p, i, a) => !i || p.distanceTo(a[i - 1]) > 1e-4); if (pts[0].distanceTo(pts.at(-1)) < 1e-4) pts.pop();
      const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 60, sport ? .0026 : .0019, 6, true), fr), lens = new THREE.Mesh(new THREE.ShapeGeometry(sh, 6), gl);
      for (const m of [rim, lens]) { m.position.set(cx[0] + s * dx * 1.03, y, z); m.rotation.y = s * .16; g.add(m); }
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.003, .006, .115), fr); arm.position.set(cx[0] + s * (dx * 1.03 + w + .009), y + .006, z - .062); arm.rotation.y = s * -.07; g.add(arm);
    }
    const br = new THREE.Mesh(new THREE.TorusGeometry(.0075, .0019, 6, 14, Math.PI), fr); br.position.set(cx[0], y + .001, z + .003); g.add(br);
    if (sport) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.087, .087, .011, 40, 1, true, Math.PI * .62, Math.PI * .76 + .99), new THREE.MeshStandardMaterial({ color: '#111', side: THREE.DoubleSide })); st.scale.z = 1.15; st.position.set(cx[0], y + .006, z - .105); }
    g.traverse(m => { if (m.isMesh) { m.castShadow = false; this.meshes.push(m); } }); this.B.head.add(g);
  }
}
export { DB as charDB, toTex, cv, rnd, vnoise, heightToNormal };
