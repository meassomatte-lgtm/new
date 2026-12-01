// "Obiettivo 5000": YouTube Studio screenshot on an iPhone, subscriber counter 0 -> 2639 -> 5000.
// 6 s, timings in seconds. Pure function of time.
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, spring, font, layout, glyph, text, fill, rrect, hash01, mulberry32 } = M;
const C = { black: '#0B0B0D', red: '#E03A2F', white: '#FFFFFF', grey: '#2C2C2E', bg: '#0F0F0F' };
const ITAL = 'Display', UI = 'UI', HEAVY = 'Heavy';
const FAST = { stiffness: 340, damping: 17 };
const sp = (t, t0, cfg = FAST) => spring(t - t0, cfg);
const U = (t) => t / 0.5;

const NOW = 2639, GOAL = 5000;
const HITS = [
  [U(0.0), 'phone in', 'whoosh', { len: 0.6, from: 180, to: 900, gain: 0.16 }],
  [U(0.5), 'count up', 'riser', { len: 1.8, gain: 0.1 }],
  [U(3.2), 'OBIETTIVO', 'thud', { gain: 0.22, pitch: 110, to: 45 }],
  [U(3.0), 'count to goal', 'riser', { len: 1.6, gain: 0.1 }],
  [U(4.6), 'goal reached', 'sub', { len: 1.2, gain: 0.4 }],
];

function count(t) {
  if (t < 0.5) return 0;
  if (t < 2.3) return Math.round(NOW * E.outCubic(prog(t, 0.5, 2.3)));
  if (t < 3.0) return NOW;
  return Math.round(lerp(NOW, GOAL, E.inOutCubic(prog(t, 3.0, 4.6))));
}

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

// the screenshot's own number lives at x 325..535, baseline 523 (image px); we paint over it
function phone(ctx, IMG, t, cx, top, w) {
  const img = IMG.studio, b = 22, sw = w - 2 * b, sc = sw / img.width, sh = img.height * sc, h = sh + 2 * b, r = 96;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 90; ctx.shadowOffsetY = 40;
  rrect(ctx, cx - w / 2, top, w, h, r); ctx.fillStyle = '#1A1A1C'; ctx.fill(); ctx.shadowColor = 'transparent';
  const edge = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  edge.addColorStop(0, '#6A6A70'); edge.addColorStop(0.5, '#2A2A2E'); edge.addColorStop(1, '#55555B');
  rrect(ctx, cx - w / 2, top, w, h, r); ctx.strokeStyle = edge; ctx.lineWidth = 8; ctx.stroke();
  const sx = cx - w / 2 + b, sy = top + b;
  ctx.save(); rrect(ctx, sx, sy, sw, sh, r - b); ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh);
  const X = (v) => sx + v * sc, Y = (v) => sy + v * sc;
  // cover the static number, draw the live one
  ctx.fillStyle = C.bg; ctx.fillRect(X(318), Y(452), 300 * sc, 86 * sc);
  const n = count(t);
  const pulse = 1 + 0.12 * Math.exp(-Math.max(0, t - 4.6) * 6) * (t >= 4.6 ? 1 : 0);
  ctx.save(); ctx.translate(X(326), Y(523)); ctx.scale(pulse, pulse);
  text(ctx, String(n), 0, 0, font(82 * sc, 800, UI), t >= 4.6 ? C.red : C.white, 'left', -1 * sc);
  ctx.restore();
  // progress bar toward the goal, under "Iscritti totali"
  const bk = clamp(sp(t, 0.6) * 1.2);
  if (bk > 0) {
    const bx = X(326), by = Y(610), bw = (1110 - 326) * sc * bk, bh = 16 * sc;
    rrect(ctx, bx, by, bw, bh, bh / 2); ctx.fillStyle = C.grey; ctx.fill();
    const f = clamp(n / GOAL);
    if (f > 0) { rrect(ctx, bx, by, bw * f, bh, bh / 2); ctx.fillStyle = C.red; ctx.fill(); }
    text(ctx, `${Math.round(f * 100)}% verso ${GOAL}`, bx, by + 50 * sc, font(36 * sc, 700, UI), '#C8C8CC', 'left');
  }
  ctx.restore();
  rrect(ctx, cx - 80, sy + 20, 160, 46, 23); ctx.fillStyle = '#000'; ctx.fill();
  ctx.restore();
  return { X, Y };
}

function scene(ctx, t, IMG) {
  fill(ctx, C.black);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  const off = (t * 20) % 90;
  for (let x = -90 + off; x < W + 90; x += 90) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y < H; y += 90) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  const dk = sp(t, 0, { stiffness: 120, damping: 20 });
  const glow = 0.85 + 0.15 * (t >= 4.6 ? Math.exp(-(t - 4.6) * 3) : 0);
  ctx.beginPath(); ctx.arc(W / 2, 1180, 520 * dk, 0, M.TAU); ctx.fillStyle = `rgba(224,58,47,${glow})`; ctx.fill();

  // camera: phone rises, then pushes into the counter
  const k = sp(t, -0.2);
  const w = 860, top = 640 + (1 - k) * 1400;
  const z = 1 + 0.35 * E.inOutCubic(prog(t, 0.8, 1.8));
  const img = IMG.studio, sc = (w - 44) / img.width;
  const fx = W / 2, fy = 640 + 22 + 520 * sc;      // zoom about the number's row, phone stays centred
  ctx.save();
  ctx.translate(fx, lerp(fy, 1060, (z - 1) / 0.35)); ctx.scale(z, z); ctx.translate(-fx, -fy);
  phone(ctx, IMG, t, W / 2, top, w);
  ctx.restore();

  const band = ctx.createLinearGradient(0, 0, 0, 640);
  band.addColorStop(0, 'rgba(11,11,13,0.95)'); band.addColorStop(0.75, 'rgba(11,11,13,0.85)'); band.addColorStop(1, 'rgba(11,11,13,0)');
  ctx.fillStyle = band; ctx.fillRect(0, 0, W, 640);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 30;
  // before the goal: what we have; then the goal
  const out = E.inBack(prog(t, 2.7, 3.0), 1.4);
  if (out < 1) {
    ctx.save(); ctx.translate(-out * W, 0);
    rise(ctx, 'Siamo già in', W / 2, 300, font(84, 500, ITAL), C.white, t, 0.4);
    slam(ctx, String(count(t)), W / 2, 470, 190, C.white, t, 0.55);
    ctx.restore();
  }
  if (t >= 2.8) {
    rise(ctx, 'Il prossimo', W / 2, 300, font(84, 500, ITAL), C.white, t, 2.9);
    slam(ctx, 'OBIETTIVO', W / 2, 470, 190, C.white, t, 3.2, C.red);
  }
  ctx.restore();
  // goal pill
  const gk = sp(t, 4.65);
  if (gk > 0) {
    const f = font(52, 900, HEAVY), L = layout(ctx, '5000 ISCRITTI', f, 2), pw = L.width + 90, ph = 110;
    ctx.save(); ctx.translate(W / 2, 1760); ctx.scale(gk, gk); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30;
    rrect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2); ctx.fillStyle = C.white; ctx.fill();
    text(ctx, '5000 ISCRITTI', 0, 19, f, C.black, 'center', 2);
    ctx.restore();
  }
}

let GRAIN = null;
function makeGrain() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  const c = cv.getContext('2d'); const im = c.createImageData(512, 512); const R = mulberry32(9);
  for (let i = 0; i < im.data.length; i += 4) { const v = R() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 9; }
  c.putImageData(im, 0, 0); return cv;
}

M.film({
  fonts: [font(100, 900, HEAVY), font(100, 500, ITAL), font(40, 800, UI), font(40, 600, UI)],
  images: { studio: 'assets/studio.png' },
  hits: HITS,
  init() { GRAIN = makeGrain(); },
  draw(ctx, u, t, IMG) { scene(ctx, t, IMG); },
  post(ctx, u) {
    if (!GRAIN) return;
    const f = Math.floor(u * 8);
    const ox = -Math.floor(hash01(f, 3) * 512), oy = -Math.floor(hash01(f, 5) * 512);
    for (let x = ox; x < W; x += 512) for (let y = oy; y < H; y += 512) ctx.drawImage(GRAIN, x, y);
  },
});
