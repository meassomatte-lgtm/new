// Comandi: tastiera, mouse, gamepad e touch. Tutto finisce in un unico stato.
const KEYS = { KeyW: 'su', ArrowUp: 'su', KeyS: 'giu', ArrowDown: 'giu', KeyA: 'sx', ArrowLeft: 'sx', KeyD: 'dx', ArrowRight: 'dx', ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'tiro', KeyE: 'passa', KeyF: 'finta', KeyJ: 'front', KeyK: 'legs', KeyL: 'back', KeyI: 'spin', KeyU: 'low', KeyO: 'hesi', KeyQ: 'blocco', KeyC: 'difendi', ControlLeft: 'difendi', KeyP: 'pausa', KeyT: 'tempo', Escape: 'pausa' };
export const MOVE_KEYS = ['front', 'legs', 'back', 'spin', 'low', 'hesi'];
export class Input {
  constructor() {
    this.held = new Set(); this.hit = new Set(); this.stick = { x: 0, y: 0, id: null }; this.th = new Set(); this.kind = matchMedia('(pointer:coarse)').matches ? 'touch' : 'tasti'; this.on = false; this.pad = null; this.pb = [];
    const typing = (e) => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName);
    addEventListener('keydown', (e) => { const k = KEYS[e.code]; if (!k || typing(e)) return; if (this.on || k === 'pausa') { if (k !== 'pausa' || this.on) e.preventDefault(); if (!e.repeat) { this.press(k); this.setKind('tasti'); } } });
    addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) this.held.delete(k); }); addEventListener('blur', () => this.release()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); });
    addEventListener('mousedown', (e) => { if (!this.on || this.kind === 'touch' || e.target.tagName !== 'CANVAS') return; this.setKind('tasti'); this.onGrab?.(); if (e.button === 0) this.press('tiro'); else if (e.button === 2) { if (this.mine?.() ?? true) this.rb = { x: 0, y: 0, n: 0, last: '', at: 0, t: performance.now() }; else this.fire('front'); /* senza palla: si prova a rubare */ } });
    addEventListener('mousemove', (e) => { if (this.rb) this.swipe(e.movementX, e.movementY); }); addEventListener('mouseup', (e) => { if (e.button === 0) this.held.delete('tiro'); else if (e.button === 2 && this.rb) { if (!this.rb.n) this.fire('legs'); this.rb = null; } }); addEventListener('contextmenu', (e) => { if (this.on || e.target.tagName === 'CANVAS') e.preventDefault(); });
  }
  /** Una mossa: si preme e si lascia subito. */
  fire(k) { this.press(k); setTimeout(() => this.held.delete(k), 60); }
  /** Palleggi col mouse: tasto destro premuto e uno spostamento verso la mossa, anche piu' volte di fila. */
  swipe(dx, dy) { if (Math.hypot(dx, dy) > 240) return; /* col mouse catturato il browser a volte inventa un salto: nessuna mano va cosi' */ const g = this.rb, t = performance.now(); if (t - g.t > 160) g.x = g.y = 0; g.t = t; g.x += dx; g.y += dy; if (Math.hypot(g.x, g.y) < 26) return; const k = Math.abs(g.x) > Math.abs(g.y) ? (g.x < 0 ? 'padL' : 'padR') : g.y < 0 ? 'spin' : 'back'; g.x = g.y = 0; if (k !== g.last || t - g.at > 420) { g.last = k; g.at = t; g.n++; this.fire(k); } else g.at = Math.max(g.at, t - 200);
  }
  /** Lascia andare tutto: tasti, levetta e pulsanti a schermo. */
  release() { this.rb = null; this.held.clear(); this.th.clear(); this.pb.length = 0; this.rs = false; this.drop?.(); }
  setKind(k) { if (this.kind !== k) { this.kind = k; this.onKind?.(k); } }
  press(k) { this.held.add(k); this.hit.add(k); }
  /** Levetta e pulsanti a schermo. */
  bindTouch(zone, knob, base, buttons) {
    const R = 58; const move = (t) => { let dx = t.clientX - this.stick.cx, dy = t.clientY - this.stick.cy; const l = Math.hypot(dx, dy) || 1; if (l > R * 1.5) { this.stick.cx += dx / l * (l - R * 1.5); this.stick.cy += dy / l * (l - R * 1.5); dx = t.clientX - this.stick.cx; dy = t.clientY - this.stick.cy; base.style.transform = `translate(${this.stick.cx}px,${this.stick.cy}px)`; } const m = Math.min(1.5, l / R), k = Math.min(l, R) / l; this.stick.x = dx / l * Math.min(1, Math.max(0, (m - .14) / .7)); this.stick.y = dy / l * Math.min(1, Math.max(0, (m - .14) / .7)); this.stick.spr = m > 1.12; if (this.stick.spr !== this.spr0) { this.spr0 = this.stick.spr; if (this.spr0) this.buzz(6); } knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; base.dataset.s = this.stick.spr ? '1' : ''; };
    zone.addEventListener('pointerdown', (e) => { if (this.stick.id !== null) return; this.setKind('touch'); zone.setPointerCapture(e.pointerId); this.stick.id = e.pointerId; this.stick.cx = e.clientX; this.stick.cy = e.clientY; base.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; base.classList.add('on'); move(e); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.stick.id) move(e); }); const end = (e) => { if (e.pointerId !== this.stick.id) return; Object.assign(this.stick, { id: null, x: 0, y: 0, spr: false }); base.classList.remove('on'); knob.style.transform = ''; }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end); this.drop = () => { end({ pointerId: this.stick.id }); buttons.forEach(b => b.classList.remove('giu')); };
    for (const b of buttons) { const dn = (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); this.setKind('touch'); b.classList.add('giu'); this.press(b.dataset.k); this.buzz(8); }, up = () => { b.classList.remove('giu'); this.held.delete(b.dataset.k); }; b.addEventListener('pointerdown', dn); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up); b.addEventListener('contextmenu', (e) => e.preventDefault()); }
  }
  /** Tocco leggero del telefono, se l'utente non l'ha spento. */
  buzz(ms) { if (this.haptic !== false) try { navigator.vibrate?.(ms); } catch { } }
  /** Cerchio dei palleggi: si scorre in una direzione, anche piu' volte di fila senza staccare il dito. */
  bindDribble(el) {
    let id = null, x = 0, y = 0, n = 0, last = '', at = 0; const b = el.lastElementChild, fire = (k) => { this.press(k); setTimeout(() => this.held.delete(k), 60); this.buzz(8); n++; }, end = (e) => { if (e.pointerId !== id) return; id = null; if (!n && e.type === 'pointerup') fire('legs'); el.classList.remove('on'); b.style.transform = ''; };
    el.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); this.setKind('touch'); el.setPointerCapture(e.pointerId); id = e.pointerId; x = e.clientX; y = e.clientY; n = 0; last = ''; el.classList.add('on'); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const dx = e.clientX - x, dy = e.clientY - y, l = Math.hypot(dx, dy); if (l < 20) return; const k = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'padL' : 'padR') : dy < 0 ? 'spin' : 'back', t = performance.now(); x += dx * (1 - 14 / l); y += dy * (1 - 14 / l); /* l'origine segue il dito: basta invertire il gesto */ b.style.transform = `translate(${dx / l * 20}px,${dy / l * 20}px)`; if (k !== last || t - at > 420) { last = k; at = t; fire(k); } else at = Math.max(at, t - 200); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end); el.addEventListener('contextmenu', (e) => e.preventDefault()); const d = this.drop; this.drop = () => { d?.(); end({ pointerId: id, type: '' }); };
  }
  gamepad() {
    const g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.mapping === 'standard'); this.gx = this.gy = 0; if (!g) { if (this.pb.length) this.release(); return; } const B = ['tiro', 'passa', 'finta', 'blocco', 'low', 'hesi', 'difendi', 'sprint', 'tempo', 'pausa', null, null, null, null, null, null]; // A tiro/salto, B passa, X finta/ruba, Y blocco, LB basso, RB esitazione, LT proteggi, RT sprint
    const ax = g.axes, l = Math.hypot(ax[0], ax[1]); if (l > .18) { this.gx = ax[0]; this.gy = ax[1]; this.setKind('pad'); } g.buttons.forEach((b, i) => { const k = B[i]; if (!k) return; if (b.pressed && !this.pb[i]) { this.press(k); this.setKind('pad'); } else if (!b.pressed && this.pb[i]) this.held.delete(k); this.pb[i] = b.pressed; });
    const rx = ax[2] || 0, ry = ax[3] || 0, r = Math.hypot(rx, ry); if (r > .7 && !this.rs) { this.rs = true; this.setKind('pad'); this.press(Math.abs(rx) > Math.abs(ry) ? (rx < 0 ? 'padL' : 'padR') : ry < 0 ? 'spin' : 'back'); setTimeout(() => ['padL', 'padR', 'spin', 'back'].forEach(k => this.held.delete(k)), 60); } else if (r < .35) this.rs = false; // levetta destra: palleggi
  }
  /** Direzione e pressioni dall'ultima lettura. */
  read() {
    this.gamepad(); const h = this.held; let x = (h.has('dx') ? 1 : 0) - (h.has('sx') ? 1 : 0), y = (h.has('giu') ? 1 : 0) - (h.has('su') ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } if (this.stick.id !== null) { x = this.stick.x; y = this.stick.y; } else if (this.gx || this.gy) { x = this.gx; y = this.gy; }
    const o = { x, y, sprint: h.has('sprint') || !!this.stick.spr, held: h, hit: this.hit }; this.hit = new Set(); return o;
  }
}
