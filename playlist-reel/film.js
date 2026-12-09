// "Playlist pre-partita" for @measso.mex. No captions: only the user's clip, a voice-over and UI.
// 0-3.2 user's clip · 3.2-5.1 Spotify logo floating · 5.1-7.85 laptop list scrolling (perspective, DOF)
// 7.85-10.65 pointing emoji · 10.65-16 phone: comment typed under the post. Timings in seconds.
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, spring, font, layout, text, fill, cover, rrect, hash01, mulberry32 } = M;
const C = { black: '#08080A', green: '#1ED760', white: '#FFFFFF', grey: '#A7A7A7', dark: '#121212', card: '#1E1E1E' };
const UI = 'UI', HEAVY = 'Heavy';
const sp = (t, t0, cfg = { stiffness: 340, damping: 17 }) => spring(t - t0, cfg);
const U = (t) => t / 0.5;
const CUT = { logo: 3.2, laptop: 4.9, emoji: 7.35, post: 9.7 };

const HITS = [
  [U(3.2), 'logo', 'sub', { len: 1.2, gain: 0.35 }],
  [U(4.9), 'laptop', 'whoosh', { len: 0.5, from: 180, to: 900, gain: 0.14 }],
  [U(8.23), 'tu', 'thud', { gain: 0.22, pitch: 110, to: 45 }],
  [U(9.7), 'phone', 'whoosh', { len: 0.5, from: 180, to: 900, gain: 0.14 }],
  [U(10.45), 'tap comment', 'click', { gain: 0.14 }],
  [U(11.55), 'typing', 'type', { n: 22, len: 1.8, gain: 0.08 }],
  [U(13.5), 'send', 'click', { gain: 0.14 }],
  [U(13.75), 'comment lands', 'pop', { pitch: 'C6', gain: 0.12 }],
];

// ---------------------------------------------------------------- 1. the user's clip
function sClip(ctx, t, IMG) {
  const i = Math.max(1, Math.min(96, Math.floor(t * 30) + 1));
  fill(ctx, C.black);
  if (IMG['v' + i]) cover(ctx, IMG['v' + i], 0, 0, W, H);
}

// ---------------------------------------------------------------- 2. logo floating
let LOGO = null;
function makeLogo(img) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 960;
  const c = cv.getContext('2d');
  c.beginPath(); c.arc(480, 480, 470, 0, M.TAU); c.clip();
  c.drawImage(img, 600 - 480, 600 - 480, 960, 960, 0, 0, 960, 960);
  return cv;
}
// After-Effects-style reveal (user's Pinterest reference): a spark flies in, the mark draws on as a
// glowing white outline, fills green, then becomes a thick 3-D disc that tilts, floats and recedes.
const ARCS = [[-0.62, 0.30, -0.1, 0.62, 0.20], [-0.55, 0.05, -0.02, 0.50, 0.15], [-0.47, -0.17, 0.04, 0.38, 0.11]];   // x0, y0(from centre, up+), bend, x1, thickness (in r)
function logoPath(ctx, r, i) {
  const [x0, y0, bend, x1] = ARCS[i];
  const yy = -y0 * r;
  ctx.beginPath();
  ctx.moveTo(x0 * r, yy);
  ctx.quadraticCurveTo(0, yy - 0.16 * r + bend * r, x1 * r, yy + (0.12 - i * 0.02) * r);
}
function sLogo(ctx, t) {
  fill(ctx, C.black);
  const lt = t - CUT.logo, D = CUT.laptop - CUT.logo;          // 1.7 s
  const R = mulberry32(5);
  for (let i = 0; i < 30; i++) {
    const x = R() * W, y0 = R() * H, z = 0.3 + R() * 0.7;
    const y = (y0 - lt * 80 * z + H) % H;
    ctx.beginPath(); ctx.arc(x, y, 1.5 + z * 4, 0, M.TAU); ctx.fillStyle = `rgba(30,215,96,${0.1 + 0.3 * z})`; ctx.fill();
  }
  const cx = W / 2, cy = 960, r = 300;
  const pOut = E.inOutCubic(prog(lt, 0.12, 0.45));           // outline draws
  const pFill = E.outCubic(prog(lt, 0.38, 0.62));            // colour fills
  const p3d = E.inOutCubic(prog(lt, 0.55, 0.95));            // thickness grows
  const pOff = E.inCubic(prog(lt, D - 0.3, D));              // recede at the end
  // spark flying in
  if (lt < 0.2) {
    const q = E.outCubic(prog(lt, 0, 0.2));
    const sx = lerp(-80, cx - r, q), sy = lerp(cy + 260, cy, q);
    ctx.save(); ctx.shadowColor = C.green; ctx.shadowBlur = 40; ctx.fillStyle = C.green;
    ctx.beginPath(); ctx.moveTo(sx + 26, sy); ctx.lineTo(sx - 18, sy - 18); ctx.lineTo(sx - 8, sy); ctx.lineTo(sx - 18, sy + 18); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // glow
  const gk = clamp(pFill + 0.3 * pOut) * (1 - pOff);
  const gl = ctx.createRadialGradient(cx, cy, 50, cx, cy, 800);
  gl.addColorStop(0, `rgba(30,215,96,${0.45 * gk})`); gl.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
  // 3-D pose: slow yaw/pitch wobble, float, and the final recede
  const yaw = lerp(0, 0.55, p3d) + 0.12 * Math.sin(lt * 2.4) * p3d;
  const pitch = lerp(0, -0.25, p3d);
  const sc = (0.85 + 0.25 * p3d) * (1 - 0.85 * pOff);
  const bob = Math.sin(lt * 3) * 18 * p3d;
  ctx.save();
  ctx.translate(cx, cy + bob - pOff * 200); ctx.scale(sc, sc);
  // extrusion: stacked darker discs along the depth direction
  const depth = 70 * p3d, dx = Math.sin(yaw) * depth, dy = -Math.sin(pitch) * depth;
  const fx = Math.cos(yaw), fy = Math.cos(pitch);
  for (let i = 18; i >= 1 && depth > 1; i--) {
    const k = i / 18;
    ctx.save(); ctx.translate(dx * k, dy * k); ctx.scale(fx, fy);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, M.TAU); ctx.fillStyle = `rgb(${Math.round(8 + 10 * (1 - k))},${Math.round(90 + 40 * (1 - k))},${Math.round(40 + 20 * (1 - k))})`; ctx.fill();
    ctx.restore();
  }
  // face
  ctx.save(); ctx.scale(fx, fy);
  if (pFill > 0 && LOGO) {
    ctx.save(); ctx.globalAlpha = pFill;
    ctx.shadowColor = 'rgba(30,215,96,0.8)'; ctx.shadowBlur = 70 * (1 - p3d * 0.5);
    ctx.drawImage(LOGO, -r, -r, 2 * r, 2 * r);
    ctx.restore();
    // specular sweep on the face
    if (p3d > 0) {
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, M.TAU); ctx.clip();
      const x = lerp(-r * 1.6, r * 1.6, prog(lt, 0.7, 1.4));
      const g = ctx.createLinearGradient(x - 120, -r, x + 120, r);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(-r, -r, 2 * r, 2 * r); ctx.restore();
    }
  }
  // outline draw-on (white, glowing), fades as the fill arrives
  const oa = 1 - pFill * 0.9;
  if (pOut > 0 && oa > 0.02) {
    ctx.save(); ctx.globalAlpha = oa; ctx.strokeStyle = C.white; ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,255,255,0.9)'; ctx.shadowBlur = 25;
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + pOut * M.TAU); ctx.stroke();
    ARCS.forEach((a, i) => {
      const q = clamp((pOut - i * 0.12) / 0.64);
      if (q <= 0) return;
      ctx.save(); ctx.lineWidth = a[4] * r * 0.9; ctx.setLineDash([2000 * q, 4000]);
      logoPath(ctx, r, i); ctx.stroke(); ctx.restore();
    });
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------- 3. laptop list (perspective + DOF)
const SONGS = [
  ['Till I Collapse', 'Eminem'], ['Lose Yourself', 'Eminem'], ['HUMBLE.', 'Kendrick Lamar'], ['POWER', 'Kanye West'],
  ['Remember the Name', 'Fort Minor'], ["Can't Hold Us", 'Macklemore'], ['Stronger', 'Kanye West'], ['SICKO MODE', 'Travis Scott'],
  ['All I Do Is Win', 'DJ Khaled'], ['Jump Around', 'House of Pain'], ['Thunderstruck', 'AC/DC'], ['Eye of the Tiger', 'Survivor'],
  ['Seven Nation Army', 'The White Stripes'], ['We Will Rock You', 'Queen'], ['Believer', 'Imagine Dragons'], ['Hall of Fame', 'The Script'],
  ['Centuries', 'Fall Out Boy'], ['Numb / Encore', 'JAY-Z, Linkin Park'], ['DNA.', 'Kendrick Lamar'], ['Started From the Bottom', 'Drake'],
  ['Mo Bamba', 'Sheck Wes'], ['X Gon’ Give It to Ya', 'DMX'], ['Black Skinhead', 'Kanye West'], ['Unstoppable', 'Sia'],
];
let STRIP = null; const ROW = 190;
function makeStrip() {
  const n = SONGS.length * 3, cv = document.createElement('canvas'); cv.width = 1080; cv.height = n * ROW;
  const c = cv.getContext('2d'); c.fillStyle = C.dark; c.fillRect(0, 0, cv.width, cv.height);
  const R = mulberry32(17);
  for (let i = 0; i < n; i++) {
    const [title, artist] = SONGS[i % SONGS.length], y = i * ROW;
    // abstract cover art
    const g = c.createLinearGradient(60, y + 25, 200, y + 165);
    const h1 = Math.floor(R() * 360), h2 = (h1 + 60 + R() * 120) % 360;
    g.addColorStop(0, `hsl(${h1},70%,55%)`); g.addColorStop(1, `hsl(${h2},65%,35%)`);
    c.fillStyle = g; c.fillRect(60, y + 25, 140, 140);
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.arc(60 + 40 + R() * 60, y + 25 + 40 + R() * 60, 20 + R() * 30, 0, M.TAU); c.fill();
    c.font = font(62, 800, UI); c.fillStyle = C.white; c.textAlign = 'left'; c.fillText(title, 240, y + 92);
    c.font = font(40, 500, UI); c.fillStyle = C.grey; c.fillText(artist, 240, y + 148);
    if (i % 7 === 2) { c.fillStyle = C.green; c.beginPath(); c.arc(1010, y + 95, 12, 0, M.TAU); c.fill(); }
  }
  return cv;
}
let PERS = null, MASK = null;
function scrollY(t) {
  // three finger swipes, each decelerating, like the reference
  const sw = [[4.9, 2200], [5.7, 2600], [6.5, 2400]];
  let y = 200;
  sw.forEach(([t0, d]) => { y += d * E.outQuint(prog(t, t0, t0 + 0.75)); });
  return y + (t - 4.9) * 80;
}
function laptopFrame(t) {
  const c = PERS.getContext('2d');
  c.fillStyle = C.black; c.fillRect(0, 0, W, H);
  // screen plane seen from low and left: far rows (top) small and shifted right, near rows (bottom) huge
  const yTop = 230, yBot = H + 200, sy0 = scrollY(t);
  const N = 160;
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N;
    const vA = sy0 + 1700 * a, vB = sy0 + 1700 * b;          // list rows, linear in a
    const ya = lerp(yTop, yBot, a * a), yb = lerp(yTop, yBot, b * b);   // packed far (top), huge near (bottom)
    const scale = lerp(0.55, 2.3, a), x0 = lerp(250, -260, a);
    const sv = ((vA % STRIP.height) + STRIP.height) % STRIP.height, sh = vB - vA;
    if (sv + sh > STRIP.height) continue;
    c.drawImage(STRIP, 0, sv, 1080, sh, x0, ya, 1080 * scale, yb - ya + 1);
  }
  return PERS;
}
function sLaptop(ctx, t) {
  fill(ctx, C.black);
  const P = laptopFrame(t);
  // depth of field: soft everywhere, sharp band around the focus row
  ctx.save(); ctx.filter = 'blur(10px)'; ctx.drawImage(P, 0, 0); ctx.restore();
  const m = MASK.getContext('2d');
  m.globalCompositeOperation = 'copy'; m.drawImage(P, 0, 0);
  m.globalCompositeOperation = 'destination-in';
  const g = m.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.42, 'rgba(0,0,0,0)'); g.addColorStop(0.58, 'rgba(0,0,0,1)');
  g.addColorStop(0.78, 'rgba(0,0,0,1)'); g.addColorStop(0.95, 'rgba(0,0,0,0)');
  m.fillStyle = g; m.fillRect(0, 0, W, H);
  ctx.drawImage(MASK, 0, 0);
  // laptop top bezel + screen glow
  const bz = ctx.createLinearGradient(0, 0, 0, 300);
  bz.addColorStop(0, 'rgba(5,5,6,1)'); bz.addColorStop(0.7, 'rgba(5,5,6,0.9)'); bz.addColorStop(1, 'rgba(5,5,6,0)');
  ctx.fillStyle = bz; ctx.fillRect(0, 0, W, 300);
  const vg = ctx.createRadialGradient(W * 0.5, H * 0.62, H * 0.2, W * 0.5, H * 0.6, H * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- 4. pointing emoji
function sEmoji(ctx, t) {
  // the laptop keeps scrolling, darker, behind
  ctx.save(); sLaptop(ctx, Math.min(t, 7.1) + Math.max(0, t - 7.35) * 0.15); ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
  const k = sp(t, 7.35, { stiffness: 260, damping: 14 });
  const hit = t >= 8.23 ? Math.exp(-(t - 8.23) * 5) : 0;
  const s = (0.3 + 0.7 * k) * (1 + 0.18 * hit) * (1 + 0.04 * Math.sin((t - 7.35) * 5));
  ctx.save(); ctx.translate(W / 2, 980); ctx.scale(s, s); ctx.rotate(0.06 * Math.sin((t - 7.35) * 3));
  ctx.font = '520px "Noto Color Emoji"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 60;
  ctx.fillText('\u{1FAF5}', 0, 0);
  ctx.restore();
  if (hit > 0.02) {
    ctx.beginPath(); ctx.arc(W / 2, 980, 340 + (1 - hit) * 300, 0, M.TAU);
    ctx.strokeStyle = `rgba(30,215,96,${0.7 * hit})`; ctx.lineWidth = 12; ctx.stroke();
  }
}

// ---------------------------------------------------------------- 5. comment on the post
const SONG = 'Till I Collapse – Eminem \u{1F525}';
function sPost(ctx, t, IMG) {
  fill(ctx, C.black);
  const gl = ctx.createRadialGradient(W / 2, 1050, 60, W / 2, 1050, 900);
  gl.addColorStop(0, 'rgba(30,215,96,0.22)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
  const k = sp(t, CUT.post - 0.15, { stiffness: 220, damping: 22 });
  const w = 760, h = 1560, cx = W / 2, top = 200 + (1 - k) * 1500, r = 80, b = 20;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 80; ctx.shadowOffsetY = 40;
  rrect(ctx, cx - w / 2, top, w, h, r); ctx.fillStyle = '#1A1A1C'; ctx.fill(); ctx.shadowColor = 'transparent';
  rrect(ctx, cx - w / 2, top, w, h, r); ctx.strokeStyle = '#55555B'; ctx.lineWidth = 7; ctx.stroke();
  const sx = cx - w / 2 + b, sy = top + b, sw = w - 2 * b, sh = h - 2 * b;
  ctx.save(); rrect(ctx, sx, sy, sw, sh, r - b); ctx.clip();
  ctx.fillStyle = C.black; ctx.fillRect(sx, sy, sw, sh);
  // the post: the user's own clip (a still) as the video, header with handle
  // the post preview: the frame where he faces the camera; it reframes into the visible top part
  // of the screen as the comment sheet rises, so the face stays in view
  const still = IMG.v79;
  const skp = E.outQuint(prog(t, 10.65, 11.15));
  const ph = lerp(sh, sh * 0.4, skp);
  if (still) cover(ctx, still, sx, sy, sw, ph, { fy: lerp(0.4, 0.33, skp), zoom: lerp(1, 1.15, skp) });
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(sx, sy, sw, ph);
  // right-side action column: like, comment, share
  const ax = sx + sw - 70;
  const icon = (y, draw) => { ctx.save(); ctx.translate(ax, y); ctx.strokeStyle = C.white; ctx.fillStyle = C.white; ctx.lineWidth = 6; draw(); ctx.restore(); };
  icon(sy + sh * 0.55, () => { ctx.beginPath(); ctx.moveTo(0, 18); ctx.bezierCurveTo(-40, -10, -22, -38, 0, -18); ctx.bezierCurveTo(22, -38, 40, -10, 0, 18); ctx.stroke(); });
  const cy0 = sy + sh * 0.65;
  icon(cy0, () => { ctx.beginPath(); ctx.ellipse(0, 0, 28, 24, 0, 0, M.TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-14, 20); ctx.lineTo(-24, 34); ctx.lineTo(-4, 24); ctx.stroke(); });
  icon(sy + sh * 0.75, () => { ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(24, -18); ctx.lineTo(10, 24); ctx.closePath(); ctx.stroke(); });
  text(ctx, '@measso.mex', sx + 40, sy + sh - 90, font(34, 800, UI), C.white, 'left');
  // tap on the comment icon
  const tp = prog(t, 10.45, 11.05);
  if (tp > 0 && tp < 1) { ctx.beginPath(); ctx.arc(ax, cy0, 24 + tp * 60, 0, M.TAU); ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - tp)})`; ctx.lineWidth = 5; ctx.stroke(); }
  // comment sheet slides up
  const sk = E.outQuint(prog(t, 10.65, 11.15));
  if (sk > 0) {
    const shTop = sy + sh * lerp(1, 0.38, sk);
    rrect(ctx, sx, shTop, sw, sh, 36); ctx.fillStyle = '#1C1C1E'; ctx.fill();
    ctx.fillStyle = '#48484A'; rrect(ctx, cx - 40, shTop + 16, 80, 8, 4); ctx.fill();
    // existing comments (neutral placeholders: grey bars, no invented text)
    for (let i = 0; i < 3; i++) {
      const y = shTop + 90 + i * 100;
      ctx.beginPath(); ctx.arc(sx + 60, y + 22, 26, 0, M.TAU); ctx.fillStyle = '#3A3A3C'; ctx.fill();
      ctx.fillStyle = '#3A3A3C'; rrect(ctx, sx + 110, y, 180, 18, 9); ctx.fill(); rrect(ctx, sx + 110, y + 30, 360 - i * 60, 18, 9); ctx.fill();
    }
    // the new comment lands at the top of the list
    const ck = sp(t, 13.75);
    if (ck > 0) {
      const y = shTop + 70;
      ctx.save(); ctx.globalAlpha = clamp(ck * 2);
      ctx.fillStyle = '#1C1C1E'; ctx.fillRect(sx, y - 10, sw, 110);
      ctx.beginPath(); ctx.arc(sx + 60, y + 32, 28 * ck, 0, M.TAU); ctx.fillStyle = C.green; ctx.fill();
      text(ctx, 'tu', sx + 110, y + 18, font(32, 800, UI), C.grey, 'left');
      text(ctx, SONG, sx + 110, y + 66, font(40, 700, UI), C.white, 'left');
      ctx.restore();
    }
    // input bar + keyboard
    const ib = sy + sh - (sk > 0 ? 0 : 0);
    const kb = E.outQuint(prog(t, 11.3, 11.65)) * (1 - E.inCubic(prog(t, 13.6, 13.95)));
    const kbH = 520 * kb;
    const inY = sy + sh - kbH - 120;
    ctx.fillStyle = '#2C2C2E'; ctx.fillRect(sx, inY - 10, sw, 130);
    rrect(ctx, sx + 30, inY + 10, sw - 160, 90, 45); ctx.fillStyle = '#3A3A3C'; ctx.fill();
    const n = Math.floor(clamp((t - 11.55) / 1.8) * [...SONG].length);
    const typed = t < 13.65 ? [...SONG].slice(0, n).join('') : '';
    text(ctx, typed, sx + 60, inY + 70, font(38, 600, UI), C.white, 'left');
    if (t > 11.35 && t < 13.65 && Math.floor(t * 3) % 2 === 0) { const L = layout(ctx, typed, font(38, 600, UI), 0); ctx.fillStyle = C.green; ctx.fillRect(sx + 62 + L.width, inY + 34, 3, 44); }
    ctx.beginPath(); ctx.arc(sx + sw - 70, inY + 55, 40, 0, M.TAU); ctx.fillStyle = n > 0 && t < 13.65 ? C.green : '#48484A'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx + sw - 70, inY + 72); ctx.lineTo(sx + sw - 70, inY + 38); ctx.moveTo(sx + sw - 84, inY + 52); ctx.lineTo(sx + sw - 70, inY + 38); ctx.lineTo(sx + sw - 56, inY + 52);
    ctx.strokeStyle = C.black; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
    const tap2 = prog(t, 11.2, 11.65), tap3 = prog(t, 13.5, 14.0);
    [[tap2, sx + 200, inY + 55], [tap3, sx + sw - 70, inY + 55]].forEach(([p, x, y]) => { if (p > 0 && p < 1) { ctx.beginPath(); ctx.arc(x, y, 22 + p * 55, 0, M.TAU); ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - p)})`; ctx.lineWidth = 5; ctx.stroke(); } });
    if (kbH > 1) {
      const ky = sy + sh - kbH;
      ctx.fillStyle = '#2A2A2C'; ctx.fillRect(sx, ky, sw, kbH);
      const rows = [10, 9, 7], kw = (sw - 40) / 10;
      const R = mulberry32(3);
      rows.forEach((cnt, r) => {
        const off = (sw - cnt * kw) / 2;
        for (let i = 0; i < cnt; i++) {
          const kx = sx + off + i * kw + 4, kyy = ky + 30 + r * 120;
          const lit = t > 11.55 && t < 13.45 && Math.floor(R() * 30) === Math.floor((t * 14) % 30);
          rrect(ctx, kx, kyy, kw - 8, 100, 12); ctx.fillStyle = lit ? '#8E8E93' : '#4A4A4D'; ctx.fill();
        }
      });
      rrect(ctx, sx + sw * 0.25, ky + 30 + 3 * 120, sw * 0.5, 100, 12); ctx.fillStyle = '#4A4A4D'; ctx.fill();
    }
  }
  ctx.restore();
  rrect(ctx, cx - 75, sy + 20, 150, 44, 22); ctx.fillStyle = '#000'; ctx.fill();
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
  for (let i = 0; i < im.data.length; i += 4) { const v = R() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 8; }
  c.putImageData(im, 0, 0); return cv;
}
M.film({
  fonts: [font(100, 900, HEAVY), font(40, 800, UI), font(40, 600, UI), font(40, 500, UI), '100px "Noto Color Emoji"'],
  images: { logo: 'assets/spotify_logo.jpg', ...Object.fromEntries(Array.from({ length: 96 }, (_, i) => ['v' + (i + 1), `assets/clip/f${String(i + 1).padStart(3, '0')}.jpg`])) },
  hits: HITS,
  init(ctx, IMG) {
    GRAIN = makeGrain(); STRIP = makeStrip(); LOGO = makeLogo(IMG.logo);
    PERS = document.createElement('canvas'); PERS.width = W; PERS.height = H;
    MASK = document.createElement('canvas'); MASK.width = W; MASK.height = H;
  },
  draw(ctx, u, t, IMG) {
    const S = [() => sClip(ctx, t, IMG), () => sLogo(ctx, t), () => sLaptop(ctx, t), () => sEmoji(ctx, t), () => sPost(ctx, t, IMG)];
    const cuts = [CUT.logo, CUT.laptop, CUT.emoji, CUT.post];
    const i = cuts.findIndex((c) => t < c);
    if (i === -1) { S[4](); return; }
    if (i === 0) { S[0](); return; }          // hard cut out of the user's clip
    whip(ctx, t, cuts[i], S[i], S[i + 1], i % 2 ? -1 : 1);
  },
  post(ctx, u) {
    if (!GRAIN) return;
    const f = Math.floor(u * 8);
    const ox = -Math.floor(hash01(f, 3) * 512), oy = -Math.floor(hash01(f, 5) * 512);
    for (let x = ox; x < W; x += 512) for (let y = oy; y < H; y += 512) ctx.drawImage(GRAIN, x, y);
  },
});
