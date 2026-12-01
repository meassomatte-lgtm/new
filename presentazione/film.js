// Graphic clips for the @measso.mex presentation video (assembled later with the user's own clips).
// 0-4.5 s  silver play-button plaque  "Prossima tappa: 100K"
// 4.5-9 s  search bar typing "creator di basket italiani" -> almost nothing comes up
// 9-13 s   stylised Italian peninsula drawn on  "In Italia siamo ancora in pochi"
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, spring, font, layout, glyph, text, fill, rrect, hash01, mulberry32 } = M;
const C = { black: '#0B0B0D', red: '#E03A2F', white: '#FFFFFF', grey: '#8E8E93', dark: '#1C1C1F' };
const ITAL = 'Display', UI = 'UI', HEAVY = 'Heavy';
const FAST = { stiffness: 340, damping: 17 };
const sp = (t, t0, cfg = FAST) => spring(t - t0, cfg);
const U = (t) => t / 0.5;
const CUT1 = 4.5, CUT2 = 9.0;

const HITS = [
  [U(0.1), 'plaque in', 'whoosh', { len: 0.7, from: 150, to: 800, gain: 0.16 }],
  [U(1.6), '100K', 'sub', { len: 1.2, gain: 0.4 }],
  [U(4.5), 'search', 'whoosh', { len: 0.4, from: 180, to: 900, gain: 0.14 }],
  [U(5.0), 'typing', 'type', { n: 18, len: 1.5, gain: 0.08 }],
  [U(7.3), 'POCHISSIMI', 'thud', { gain: 0.22, pitch: 110, to: 45 }],
  [U(9.0), 'italy', 'whoosh', { len: 0.5, from: 180, to: 900, gain: 0.14 }],
  [U(11.0), 'POCHI', 'thud', { gain: 0.2, pitch: 110, to: 45 }],
];

// ---------------------------------------------------------------- kit
function rise(ctx, str, x, y, f, color, t, t0, { align = 'center', stagger = 0.012, dur = 0.32 } = {}) {
  const L = layout(ctx, str, f, 0);
  const x0 = align === 'center' ? x - L.width / 2 : x;
  ctx.save(); ctx.beginPath(); ctx.rect(0, y - L.asc - 60, W, L.asc + L.desc + 66); ctx.clip();
  L.glyphs.forEach((g, j) => {
    const p = E.outQuint(prog(t, t0 + j * stagger, t0 + j * stagger + dur));
    if (p > 0) glyph(ctx, g.ch, x0 + g.cx, y + (1 - p) * (L.asc + L.desc + 30), f, color);
  });
  ctx.restore();
}
function slam(ctx, str, x, y, size, color, t, t0, bar) {
  const f = font(size, 900, HEAVY), L = layout(ctx, str, f, -0.02 * size), x0 = x - L.width / 2;
  const p = E.inOutCubic(prog(t, t0 - 0.12, t0 + 0.08));
  if (bar && p > 0) { ctx.fillStyle = bar; ctx.fillRect(x0 - 26, y - L.asc - 20, (L.width + 52) * p, L.asc + L.desc + 40); }
  L.glyphs.forEach((g, j) => {
    const k = sp(t, t0 + j * 0.018);
    if (k <= 0) return;
    const s = 1.6 - 0.6 * k;
    ctx.save(); ctx.globalAlpha = clamp(k * 3); glyph(ctx, g.ch, x0 + g.cx, y, f, color, s, s); ctx.restore();
  });
}
function bgGrid(ctx, t) {
  fill(ctx, C.black);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  const off = (t * 20) % 90;
  for (let x = -90 + off; x < W + 90; x += 90) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y < H; y += 90) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- 1. silver plaque
function plaque(ctx, cx, cy, w, t) {
  const h = w * 1.22;
  // tilt in 3-D: horizontal squash that settles, plus a light sweep
  const k = sp(t, 0.0, { stiffness: 110, damping: 15 });
  const ang = (1 - k) * 1.4;
  ctx.save(); ctx.translate(cx, cy + (1 - k) * 500); ctx.scale(Math.max(0.05, Math.cos(ang)), 1);
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 80; ctx.shadowOffsetY = 40;
  // frame
  const fr = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  fr.addColorStop(0, '#F4F4F6'); fr.addColorStop(0.35, '#9EA2A8'); fr.addColorStop(0.55, '#E6E8EB'); fr.addColorStop(1, '#7D8187');
  rrect(ctx, -w / 2, -h / 2, w, h, 26); ctx.fillStyle = fr; ctx.fill(); ctx.shadowColor = 'transparent';
  // inner panel
  const p = 34;
  const ip = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  ip.addColorStop(0, '#2A2C30'); ip.addColorStop(1, '#151618');
  rrect(ctx, -w / 2 + p, -h / 2 + p, w - 2 * p, h - 2 * p, 14); ctx.fillStyle = ip; ctx.fill();
  // play button (metal)
  const bw = w * 0.56, bh = bw * 0.7, by = -h * 0.1;
  const pb = ctx.createLinearGradient(-bw / 2, by - bh / 2, bw / 2, by + bh / 2);
  pb.addColorStop(0, '#FFFFFF'); pb.addColorStop(0.4, '#B8BCC2'); pb.addColorStop(0.6, '#EEF0F2'); pb.addColorStop(1, '#8D9197');
  rrect(ctx, -bw / 2, by - bh / 2, bw, bh, bh * 0.28); ctx.fillStyle = pb; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-bw * 0.13, by - bh * 0.24); ctx.lineTo(bw * 0.2, by); ctx.lineTo(-bw * 0.13, by + bh * 0.24); ctx.closePath();
  ctx.fillStyle = '#2A2C30'; ctx.fill();
  // channel name on the plaque
  text(ctx, 'measso_matte', 0, h * 0.3, font(w * 0.075, 700, UI), '#D7DADF', 'center', 1);
  // light sweep
  const sw = ((t - 0.6) % 3.2) / 3.2;
  if (t > 0.6) {
    ctx.save(); rrect(ctx, -w / 2, -h / 2, w, h, 26); ctx.clip();
    const x = lerp(-w * 1.2, w * 1.2, E.inOutSine(sw));
    const g = ctx.createLinearGradient(x - 120, 0, x + 120, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-w, -h, 2 * w, 2 * h); ctx.restore();
  }
  ctx.restore();
}
function sPlaque(ctx, t) {
  bgGrid(ctx, t);
  const glow = ctx.createRadialGradient(W / 2, 1100, 50, W / 2, 1100, 700);
  glow.addColorStop(0, `rgba(210,215,225,${0.22 * clamp(t / 1)})`); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  plaque(ctx, W / 2, 1120, 560, t);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 30;
  rise(ctx, 'Per puntare ai', W / 2, 330, font(84, 500, ITAL), C.white, t, 0.9);
  slam(ctx, '100K', W / 2, 560, 260, C.white, t, 1.6, C.red);
  ctx.restore();
}

// ---------------------------------------------------------------- 2. search
const Q = 'creator di basket italiani';
function sSearch(ctx, t) {
  bgGrid(ctx, t);
  const t0 = CUT1;
  // a generic search page card (no brand), rising in
  const k = sp(t, t0 - 0.1, { stiffness: 220, damping: 22 });
  const cx = W / 2, top = 760 + (1 - k) * 1300, w = 920, h = 1000;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 80; ctx.shadowOffsetY = 30;
  rrect(ctx, cx - w / 2, top, w, h, 40); ctx.fillStyle = '#F7F7F8'; ctx.fill(); ctx.shadowColor = 'transparent';
  // search bar
  const bx = cx - w / 2 + 50, bw = w - 100, by = top + 70, bh = 110;
  rrect(ctx, bx, by, bw, bh, bh / 2); ctx.fillStyle = C.white; ctx.fill();
  ctx.strokeStyle = '#DADCE0'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#5F6368'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(bx + 62, by + 50, 20, 0, M.TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx + 77, by + 65); ctx.lineTo(bx + 92, by + 80); ctx.stroke();
  const n = Math.floor(clamp((t - (t0 + 0.5)) / 1.5) * Q.length);
  const shown = Q.slice(0, n), f = font(46, 500, UI);
  text(ctx, shown, bx + 120, by + 70, f, '#202124', 'left');
  if (n < Q.length || Math.floor(t * 3) % 2 === 0) { const L = layout(ctx, shown, f, 0); ctx.fillStyle = '#1A73E8'; ctx.fillRect(bx + 124 + L.width, by + 30, 4, 52); }
  // results: loading skeletons, then the page stays almost empty
  const rl = t > t0 + 2.2;
  for (let i = 0; i < 3; i++) {
    const ry = by + 200 + i * 230;
    const a = rl ? (i === 0 ? 1 : 0.25) : clamp((t - (t0 + 2.0)) * 4) * (0.5 + 0.5 * Math.sin(t * 8 + i));
    if (a <= 0) continue;
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = '#E4E5E8';
    rrect(ctx, bx, ry, bw * 0.55, 34, 10); ctx.fill();
    rrect(ctx, bx, ry + 60, bw * 0.9, 24, 8); ctx.fill();
    rrect(ctx, bx, ry + 100, bw * 0.7, 24, 8); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 30;
  rise(ctx, 'Ho cercato', W / 2, 330, font(84, 500, ITAL), C.white, t, t0 + 0.2);
  if (t >= t0 + 2.6) {
    slam(ctx, 'POCHISSIMI', W / 2, 560, 158, C.white, t, t0 + 2.8, C.red);
    rise(ctx, 'risultati', W / 2, 670, font(64, 500, ITAL), C.white, t, t0 + 3.1);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 3. Italy
const ITALY = [[7.0,43.8],[7.6,44.1],[8.4,44.3],[8.9,44.4],[9.8,44.1],[10.3,43.5],[10.5,42.9],[11.1,42.4],[11.8,42.1],[12.4,41.6],[13.0,41.25],[13.8,41.2],[14.2,40.85],[14.4,40.6],[15.0,40.4],[15.3,40.0],[15.7,39.9],[16.0,39.4],[15.65,38.9],[15.65,38.25],[16.0,37.95],[16.6,38.4],[17.1,38.9],[17.2,39.4],[16.6,39.7],[16.9,40.4],[17.4,40.3],[18.0,40.0],[18.5,39.8],[18.5,40.2],[17.9,40.65],[16.9,41.1],[16.0,41.4],[15.9,41.9],[16.2,41.9],[15.6,41.95],[14.7,42.1],[14.2,42.45],[13.9,42.9],[13.6,43.5],[12.6,44.0],[12.3,44.5],[12.4,45.0],[12.3,45.4],[13.1,45.7],[13.7,45.65],[13.6,46.5],[12.4,47.0],[11.0,46.8],[10.4,46.5],[9.0,46.4],[8.4,46.3],[7.0,45.9],[6.8,45.0],[7.0,44.2],[7.0,43.8]];
const SICILY = [[12.4,37.8],[13.3,38.2],[14.0,38.0],[15.5,38.3],[15.1,37.5],[15.2,37.0],[15.1,36.65],[14.3,36.8],[13.2,37.2],[12.4,37.8]];
const SARDINIA = [[9.2,41.25],[9.8,40.9],[9.7,40.0],[9.6,39.2],[9.0,38.9],[8.4,38.9],[8.4,39.4],[8.5,40.0],[8.15,40.6],[8.3,40.9],[9.2,41.25]];
function proj([lon, lat]) {
  const sx = 82 * 0.743, sy = 82;   // px per degree, lon scaled by cos(42 deg)
  return [W / 2 + (lon - 12.4) * sx * 1.02, 1180 - (lat - 41.8) * sy * 1.02];
}
function drawShape(ctx, pts, p, fillA) {
  const P = pts.map(proj);
  // fill once drawn
  if (fillA > 0) {
    ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    ctx.fillStyle = `rgba(224,58,47,${0.22 * fillA})`; ctx.fill();
  }
  // outline drawn on
  let L = 0; const seg = [];
  for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(d); L += d; }
  ctx.save(); ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
  let left = L * p;
  for (let i = 1; i < P.length && left > 0; i++) {
    const d = seg[i - 1];
    if (left >= d) { ctx.lineTo(P[i][0], P[i][1]); left -= d; }
    else { const r = left / d; ctx.lineTo(lerp(P[i - 1][0], P[i][0], r), lerp(P[i - 1][1], P[i][1], r)); left = 0; }
  }
  ctx.strokeStyle = C.white; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(224,58,47,0.9)'; ctx.shadowBlur = 24; ctx.stroke();
  ctx.restore();
}
function sItaly(ctx, t) {
  bgGrid(ctx, t);
  const t0 = CUT2;
  const z = 1 + 0.06 * prog(t, t0, 13);
  ctx.save(); ctx.translate(W / 2, 1150); ctx.scale(z, z); ctx.translate(-W / 2, -1150);
  const p = E.inOutCubic(prog(t, t0, t0 + 1.8));
  const fa = E.outCubic(prog(t, t0 + 1.6, t0 + 2.3));
  drawShape(ctx, ITALY, p, fa);
  drawShape(ctx, SICILY, E.inOutCubic(prog(t, t0 + 0.9, t0 + 1.9)), fa);
  drawShape(ctx, SARDINIA, E.inOutCubic(prog(t, t0 + 0.7, t0 + 1.7)), fa);
  ctx.restore();
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 30;
  rise(ctx, 'In Italia siamo ancora', W / 2, 330, font(78, 500, ITAL), C.white, t, t0 + 0.4);
  slam(ctx, 'POCHI', W / 2, 560, 240, C.white, t, t0 + 2.0, C.red);
  ctx.restore();
}

// ---------------------------------------------------------------- assembly
function whip(ctx, t, tc, A, B, dir = 1, dur = 0.16) {
  const p = E.inOutCubic(prog(t, tc - dur, tc));
  if (p <= 0) { A(); return; }
  if (p >= 1) { B(); return; }
  ctx.save(); ctx.translate(-dir * p * W, 0); A(); ctx.restore();
  ctx.save(); ctx.translate(dir * (1 - p) * W, 0); B(); ctx.restore();
}
let GRAIN = null;
function makeGrain() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  const c = cv.getContext('2d'); const im = c.createImageData(512, 512); const R = mulberry32(9);
  for (let i = 0; i < im.data.length; i += 4) { const v = R() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 9; }
  c.putImageData(im, 0, 0); return cv;
}
M.film({
  fonts: [font(100, 900, HEAVY), font(100, 500, ITAL), font(40, 700, UI), font(40, 500, UI)],
  hits: HITS,
  init() { GRAIN = makeGrain(); },
  draw(ctx, u, t) {
    const a = () => sPlaque(ctx, t), b = () => sSearch(ctx, t), c = () => sItaly(ctx, t);
    if (t < CUT1) whip(ctx, t, CUT1, a, b, 1);
    else if (t < CUT2) whip(ctx, t, CUT2, b, c, -1);
    else c();
  },
  post(ctx, u) {
    if (!GRAIN) return;
    const f = Math.floor(u * 8);
    const ox = -Math.floor(hash01(f, 3) * 512), oy = -Math.floor(hash01(f, 5) * 512);
    for (let x = ox; x < W; x += 512) for (let y = oy; y < H; y += 512) ctx.drawImage(GRAIN, x, y);
  },
});
