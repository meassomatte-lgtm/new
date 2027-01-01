// Suoni: registrazioni vere (assets/audio, assets/voci) su canali regolabili: musica, tifo, effetti, speaker, volume generale.
// Se i file non arrivano, gli effetti principali vengono sintetizzati, cosi' il gioco non resta mai muto.
import { FX, CROWD } from './sounds.js';
const A = new URL('../assets/audio/', import.meta.url).href, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a, b) => a + Math.random() * (b - a);
/** a e b: inizio e fine (secondi, a tempo di battuta) del tratto che si ripete una volta prima del finale. */
export const TRACKS = [{ id: 'luci-accese', name: 'Luci accese', a: 6.4, b: 57.6 }, { id: 'campetto', name: 'Campetto', a: 13.521, b: 54.085 }];
export const SOUND = { music: true, game: true, crowd: true, fx: true, voice: true, mv: .6, cv: .6, fv: 1, vv: .9 };
/** Voce dello speaker: piu' riprese della stessa parola, scelte a caso. */
const VOCI = { tripla: ['tripla1', 'tripla2', 'tripla3'], dunk: ['schiacciata1'], block: ['stoppata1', 'stoppata2'], time: ['timeout1', 'timeout2'], due: ['dafuori1', 'dafuori2'] };
const HERE = { d: 1, pan: 0 };

/** Un suono finito si stacca da solo: in una partita ne partono migliaia e, lasciati attaccati, col tempo appesantiscono audio e memoria. */
const stacca = (s, ...n) => s.addEventListener('ended', () => { s.disconnect(); for (const k of n) k.disconnect(); }, { once: true });
export class Audio2 {
  constructor(opt = {}, ctx) { this.o = { ...SOUND, ...opt }; this.vol = .8; this.x = null; this.cx = ctx; this.last = {}; this.mode = 'menu'; this.tr = -1; this.exc = 0; }
  // ---------------------------------------------------------------- avvio e canali
  start() {
    if (this.x) { if (this.x.state !== 'running' && !document.hidden) this.x.resume?.(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C && !this.cx) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
    try {
      const x = this.x = this.cx || new C({ latencyHint: 'interactive' }), G = (v, to) => { const g = x.createGain(); g.gain.value = v; g.connect(to); return g; };
      const lim = x.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .16; lim.connect(x.destination);
      this.out = G(this.vol, lim); this.cdk = G(1, this.out); this.bus = { music: G(0, this.out), crowd: G(0, this.cdk), fx: G(0, this.out), voice: G(0, this.out) }; this.speakers(); this.duck = G(1, this.bus.music); this.ml = x.createBiquadFilter(); this.ml.type = 'lowpass'; this.ml.frequency.value = 20000; this.ml.Q.value = .4; this.ml.connect(this.duck);
      this.rv = x.createConvolver(); this.rv.buffer = this.hall(); this.rv.connect(this.rvg = G(1, this.bus.fx)); this.rc = x.createConvolver(); this.rc.buffer = this.rv.buffer; this.rc.connect(G(.5, this.bus.crowd));
      const n = x.sampleRate * 2 | 0; this.nb = x.createBuffer(1, n, x.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.apply(); if (!this.cx) document.addEventListener('visibilitychange', () => document.hidden ? x.suspend?.() : x.resume?.()); this.ready = Promise.all([this.file('fx.mp3').then(b => this.fxb = b && this.sync(b)), this.file('crowd.mp3').then(b => { if (this.crb = b && this.sync(b)) this.bed(); })]); if (this.street) this.outdoor(); if (!this.cx) this.radio();
    } catch (e) { console.warn('Audio non disponibile', e); this.x = null; }
  }
  /** Coda di un palazzetto: prime riflessioni sparse, poi un riverbero che perde prima gli acuti. */
  hall() {
    const x = this.x, sr = x.sampleRate, n = sr * 2.1 | 0, B = x.createBuffer(2, n, sr); for (let k = 0; k < 2; k++) { const d = B.getChannelData(k); let lo = 0, a = 1; for (let i = 0; i < n; i++) { const t = i / sr; a = .62 * Math.exp(-t * 2.2) + .03; lo += a * ((Math.random() * 2 - 1) - lo); d[i] = lo * Math.exp(-t * 3.3) * clamp(t / .03, 0, 1) * .55; } for (let r = 0; r < 16; r++) { const i = (.011 + Math.random() * .085) * sr | 0; d[i] += (Math.random() < .5 ? -1 : 1) * .55 * Math.exp(-i / sr * 16); } let e = 0; for (let i = 0; i < n; i++) e += d[i] * d[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e; } return B;
  }
  async file(n) { try { const r = await fetch(A + n); if (!r.ok) throw new Error(n + ' ' + r.status); const b = await r.arrayBuffer(); return await new Promise((ok, ko) => { const p = this.x.decodeAudioData(b, ok, ko); p?.catch?.(ko); }); } catch (e) { console.warn('Suono non caricato', n, e); return null; } }
  /** I decoder mp3 aggiungono ritardi diversi: il segnale in testa al file dice dove comincia davvero. */
  sync(b) { const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * .32 | 0); let m = 0, i = 0; for (let k = 0; k < n; k++) m = Math.max(m, Math.abs(d[k])); while (i < n && Math.abs(d[i]) < m * .4) i++; b.t0 = m > .1 ? i / b.sampleRate : .15; return b; }
  set(k, v) { this.o[k] = v; this.apply(); if (k === 'music' || k === 'game') this.radio(); }
  setVol(v) { this.vol = v; if (this.out) this.out.gain.setTargetAtTime(v, this.x.currentTime, .05); }
  apply() { if (!this.x) return; const t = this.x.currentTime, o = this.o, S = (g, v, k = .12) => g.gain.setTargetAtTime(v, t, k), play = this.mode !== 'menu'; S(this.bus.music, o.music && (o.game || !play) ? o.mv * (this.mode === 'game' ? .42 : 1) : 0, .35); S(this.bus.crowd, o.crowd ? o.cv * (this.mode === 'menu' ? .32 : this.mode === 'pause' ? .4 : 1) : 0, .3); S(this.bus.fx, o.fx ? o.fv : 0); S(this.bus.voice, o.voice ? o.vv : 0); this.ml.frequency.setTargetAtTime(this.mode === 'pause' ? 700 : 20000, t, .12); }
  /** Dove siamo: 'menu', 'game' oppure 'pause'. */
  scene(m) { if (m === this.mode) return; const g = this.mode; this.mode = m; if (!this.x) return; this.apply(); this.radio(); if (m === 'menu' || g === 'menu') { this.mood(.1); this.defend(false); } }

  // ---------------------------------------------------------------- campetto: strada, retina di catena, asfalto
  /** false = palazzetto, true = strada: cambiano ambiente, riverbero, pubblico e materiali. */
  place(v) { if (!!v === !!this.street) return; this.street = !!v; if (this.x) this.outdoor(); }
  async outdoor() {
    const v = this.street, x = this.x; this.rvg.gain.setTargetAtTime(v ? .13 : 1, x.currentTime, .2); this.vwet.gain.setTargetAtTime(v ? 0 : 1, x.currentTime, .2); this.tm = -1; this.df = null; this.mood(0); this.defend(false); if (!v) { const s = this.amb; this.amb = null; if (s) { s.g.gain.setTargetAtTime(0, x.currentTime, .3); s.s.stop(x.currentTime + 1.5); } return; }
    if (this.wants() && this.cur && this.cur.T.id !== 'campetto' && !this.busy) { this.tr = TRACKS.findIndex(t => t.id === 'campetto') - 1; this.halt(.8); this.next(); } else if (!this.cur) this.tr = TRACKS.findIndex(t => t.id === 'campetto') - 1;
    this.yd ||= Promise.all(['strada', 'catena', 'asfalto'].map(n => this.file(n + '.mp3'))).then(([a, b, c]) => { for (const q of [b, c]) if (q) { const d = q.getChannelData(0); let m = 0, i = 0; for (const s of d) m = Math.max(m, Math.abs(s)); while (i < d.length && Math.abs(d[i]) < m * .12) i++; q.t0 = Math.max(0, i / q.sampleRate - .012); } return this.ys = { strada: a, catena: b, asfalto: c }; }); await this.yd;
    if (!this.street || this.amb || !this.ys.strada) return; const s = x.createBufferSource(), g = x.createGain(); s.buffer = this.ys.strada; s.loop = true; s.loopStart = .06; s.loopEnd = s.buffer.duration - .06; g.gain.value = 0; s.connect(g); g.connect(this.bus.crowd); s.start(0, Math.random() * 18); g.gain.setTargetAtTime(5.5, x.currentTime, .8); this.amb = { s, g };
  }
  yard(n, g, o = {}, P = HERE) { const b = this.street && this.ys?.[n]; if (!b) return false; if (!this.o.fx) return true; const x = this.x, t = x.currentTime, s = x.createBufferSource(), v = x.createGain(), f = x.createBiquadFilter(); s.buffer = b; s.playbackRate.value = o.rate || rnd(.95, 1.05); f.type = 'lowpass'; f.frequency.value = Math.min(o.lp || 18000, 18000 - (1 - P.d) * 9000); v.gain.value = g * P.d * rnd(.9, 1.1); s.connect(f); f.connect(v); let w = v; if (P.pan && x.createStereoPanner) { w = x.createStereoPanner(); w.pan.value = P.pan * .75; v.connect(w); } w.connect(this.bus.fx); w.connect(this.rv); s.start(t, b.t0); stacca(s, f, v, w); return true; }
  /** Palla contro la recinzione: la rete trema. */
  fence(P, v = 4) { const k = clamp(v / 9, .15, 1); this.hit('ring', .25 * k, { rate: rnd(.55, .7), rv: .2 }, P); if (this.o.fx) for (let i = 0; i < 6; i++) this.noise(rnd(.05, .12), rnd(2600, 5200), 3.5, .34 * k * (1 - i * .14) * (P?.d ?? 1), { at: i * rnd(.028, .05), att: .003 }); }

  // ---------------------------------------------------------------- musica: brani a rotazione
  wants() { return this.o.music && (this.mode === 'menu' || this.o.game); }
  radio() { if (!this.x || this.cx) return; clearTimeout(this.rt); if (!this.wants()) { this.rt = setTimeout(() => { if (!this.wants()) this.halt(0); }, 1500); return; } if (!this.cur && !this.busy) this.next(); }
  halt(f = .6) { const c = this.cur; clearTimeout(this.nt); this.cur = null; if (!c) return; const t = this.x.currentTime; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, f / 3 + .01); try { c.s.stop(t + f + .1); } catch { } }
  async next() {
    if (!this.x || this.busy) return; this.busy = true; if (this.tr < 0) this.tr = Math.random() * TRACKS.length | 0; else this.tr = (this.tr + 1) % TRACKS.length; const T = TRACKS[this.tr], b = await this.file(T.id + '.mp3'); this.busy = false; if (!b) { if (!this.bad) { this.bad = 1; this.next(); } return; } this.bad = 0; if (!this.wants()) return;
    const x = this.x, s = x.createBufferSource(), g = x.createGain(), t = x.currentTime + .05; this.halt(1.2); s.buffer = b; s.loop = true; s.loopStart = T.a; s.loopEnd = Math.min(T.b, b.duration); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(1, t + .25); s.connect(g); g.connect(this.ml); s.start(t); const c = this.cur = { s, g, T }; this.onTrack?.(T);
    // primo giro, ripetizione del tratto centrale, finale; poi tocca al prossimo brano
    const arm = () => { if (this.cur !== c) return; const p = x.currentTime - t; if (p > T.b + .5) { s.loop = false; const end = T.b + (T.b - T.a) + 1.4 - p; this.nt = setTimeout(() => { if (this.cur === c) { x.state === 'running' ? this.next() : arm(); } }, Math.max(.3, end) * 1000); } else this.nt = setTimeout(arm, 700); }; arm();
  }
  dip(k = .45, d = 1.1) { if (!this.x) return; const t = this.x.currentTime, g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, .05); g.setTargetAtTime(1, t + d, .5); }

  // ---------------------------------------------------------------- pubblico
  loop(n, to) { const x = this.x, [o, d] = CROWD[n][0], s = x.createBufferSource(), g = x.createGain(); s.buffer = this.crb; s.loop = true; s.loopStart = this.crb.t0 + o; s.loopEnd = s.loopStart + d; g.gain.value = 0; s.connect(g); g.connect(to); s.start(0, s.loopStart + Math.random() * d * .9); g.src = s; if (n !== 'claps') { const s2 = x.createBufferSource(), v = x.createGain(), v2 = x.createGain(); s2.buffer = s.buffer; s2.loop = true; s2.loopStart = s.loopStart; s2.loopEnd = s.loopEnd; s2.playbackRate.value = rnd(.885, .925); v.gain.value = v2.gain.value = .72; s.disconnect(); s.connect(v); v.connect(g); s2.connect(v2); v2.connect(g); s2.start(0, s.loopStart + Math.random() * d * .9); } /* due strati con durata diversa: l'insieme non si ripete mai uguale */ return g; }
  bed() { this.L = { bed: this.loop('bed', this.bus.crowd), hot: this.loop('hot', this.bus.crowd), claps: this.loop('claps', this.bus.crowd) }; this.mood(this.exc); }
  mood(k) { this.exc = k; if (!this.L) return; if (this.street) { for (const n of ['bed', 'hot', 'claps']) this.L[n].gain.setTargetAtTime(0, this.x.currentTime, .3); return; } const t = this.x.currentTime; if (t - (this.tm || -1) < .15 && !this.cx) return; this.tm = t; this.L.bed.gain.setTargetAtTime(.42 + k * .22, t, .5); this.L.hot.gain.setTargetAtTime(.02 + .42 * Math.pow(clamp(k, 0, 1), 1.5), t, k > (this.k0 || 0) ? .22 : 1.1); this.k0 = k; }
  /** Applausi ritmati quando la squadra di casa difende. */
  defend(on) { if (this.street) on = false; if (!this.L || on === this.df) return; this.df = on; if (on && this.L.claps.src) this.L.claps.src.playbackRate.setTargetAtTime(rnd(.95, 1.06), this.x.currentTime, .1); this.L.claps.gain.setTargetAtTime(on ? .26 : 0, this.x.currentTime, on ? .5 : .35); }
  say(n, g, o = {}) { if (!this.crb || !this.o.crowd || this.street) return; const x = this.x, [a, d] = CROWD[n][0], t = x.currentTime + (o.at || 0), s = x.createBufferSource(), v = x.createGain(), r = o.rate || rnd(.95, 1.05); s.buffer = this.crb; s.playbackRate.value = r; v.gain.value = g; const D = Math.min(d, o.d || d); if (D < d) v.gain.setTargetAtTime(0, t + D / r - .9, .3); s.connect(v); v.connect(this.bus.crowd); v.connect(this.rc); s.start(t, this.crb.t0 + a, D); stacca(s, v); }
  any(L) { let n; do n = L[Math.random() * L.length | 0]; while (L.length > 1 && n === this.last[L[0]]); return this.last[L[0]] = n; }
  /** k 0..1: quanto esulta il pubblico di casa. */
  cheer(k = 1, long = 1.6) { if (!this.x) return; if (k > .8) { this.say(this.any(['cheer3', 'cheer4']), .95 * k); this.say(this.any(['cheer1', 'cheer2']), .7 * k, { at: .06 }); this.dip(.4, 1 + long * .5); } else this.say(this.any(['cheer1', 'cheer2', 'cheer4']), .18 + .8 * k, { d: 2.2 + long * 1.6 }); if (long > 3) for (let i = 1; i < long / 2.4; i++) this.say(this.any(['cheer3', 'cheer4']), .8 * k, { at: i * 2.6 }); }
  ooh(k = 1) { if (this.x) this.say(this.any(['ooh1', 'ooh2']), .75 * k); }
  aww(k = 1) { if (this.x) this.say('aww', .8 * k); }
  boo(k = 1) { if (this.x) this.say('boo', .5 * k); }

  // ---------------------------------------------------------------- speaker
  /** Impianto del palazzetto: la voce esce dalle casse appese e torna indietro con due echi sempre piu' scuri. */
  speakers() { const x = this.x, v = this.vin = x.createGain(), w = this.vwet = x.createGain(), f = x.createBiquadFilter(), fb = x.createGain(); v.connect(this.bus.voice); f.type = 'lowpass'; f.frequency.value = 2600; fb.gain.value = .30; w.gain.value = this.street ? 0 : 1; for (const [t, g] of [[.095, .30], [.172, .22]]) { const d = x.createDelay(.5), a = x.createGain(); d.delayTime.value = t; a.gain.value = g; v.connect(d); d.connect(a); a.connect(f); if (t > .1) { a.connect(fb); fb.connect(d); } } f.connect(w); w.connect(this.bus.voice); }
  /** Scarica le voci prima che servano. */
  voices() { if (!this.x) return; this.vb ||= {}; for (const n of Object.values(VOCI).flat()) this.vb[n] ||= this.file('../voci/' + n + '.mp3').then(b => { if (b) { const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < .03) i++; b.t0 = Math.max(0, i / b.sampleRate - .01); } return b; }); }
  /** Lo speaker annuncia l'azione; musica e tifo si abbassano un momento. g: forza (in casa urla di piu'). */
  async speaker(k, g = 1, at = .1) { const L = VOCI[k]; if (!this.x || !L || !this.o.voice) return; this.voices(); const t0 = this.x.currentTime, b = await this.vb[this.any(L)], x = this.x, t = x.currentTime; if (!b || t - t0 > .6) return; /* arrivata tardi: meglio tacere */ const s = x.createBufferSource(), a = x.createGain(), q = this.spk; if (q) { q.a.gain.setTargetAtTime(0, t, .03); try { q.s.stop(t + .2); } catch { } } s.buffer = b; s.playbackRate.value = rnd(.985, 1.02); a.gain.value = g; s.connect(a); a.connect(this.vin); s.start(t + at, b.t0); this.spk = { s, a }; s.onended = () => { if (this.spk?.s === s) this.spk = null; a.disconnect(); }; this.dip(.38, .9); const c = this.cdk.gain; c.cancelScheduledValues(t); c.setTargetAtTime(.62, t + at, .05); c.setTargetAtTime(1, t + at + 1.1, .35); }

  // ---------------------------------------------------------------- effetti
  /** Suona una variante a caso del gruppo n, mai la stessa due volte di fila. P: vicinanza e lato rispetto alla telecamera. */
  hit(n, g, o = {}, P = HERE) {
    if (!this.fxb) return false; if (!this.o.fx) return true; const x = this.x, V = FX[n]; let i; if (o.i !== undefined) i = o.i; else do i = Math.random() * V.length | 0; while (V.length > 1 && i === this.last[n]); this.last[n] = i;
    const [a, d] = V[i], t = x.currentTime + (o.at || 0), s = x.createBufferSource(), v = x.createGain(), far = 1 - P.d; let e = s; s.buffer = this.fxb; s.playbackRate.value = (o.rate || rnd(.96, 1.04)) * (n === 'buzz' ? 1 : rnd(.985, 1.015)); const lp = Math.min((o.lp || 20000) * (o.lp ? rnd(.86, 1.12) : 1), far > .25 ? 16000 - far * 13000 : 20000); if (lp < 18000) { const f = x.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = .3; e.connect(f); e = f; }
    v.gain.value = g * P.d * rnd(.88, 1.10); e.connect(v); let w = v; if (P.pan && x.createStereoPanner) { w = x.createStereoPanner(); w.pan.value = P.pan * .75; v.connect(w); } w.connect(this.bus.fx); const r = x.createGain(); r.gain.value = (o.rv ?? .22) * (1 + far * 1.4); w.connect(r); r.connect(this.rv); s.start(t, this.fxb.t0 + a, d + .02); stacca(s, e, v, w, r); return true;
  }
  /** v: velocita' verticale della palla. Un palleggio basso e' sordo e leggero, uno forte e' secco e risuona. */
  bounce(v = 5, P) { const k = clamp(v / 7, 0, 1.15); if (this.yard('asfalto', .16 + .62 * Math.pow(k, 1.3), { rate: rnd(.96, 1.04) * (1.06 - k * .08), lp: 1800 + 13000 * k * k }, P)) return; if (this.hit('bounce', .22 + 1.0 * Math.pow(k, 1.35), { rate: rnd(.97, 1.03) * (1.05 - k * .06), lp: 1500 + 15000 * k * k, rv: .10 + .22 * k }, P)) return; const g = Math.min(1, k) * (P?.d ?? 1); this.tone(118, .11, .5 * g, 'sine', { to: .5 }); this.noise(.035, 900, .8, .3 * g); }
  hand(P, k = 1) { if (!this.hit('hand', .6 * k, { rv: .10 }, P)) this.noise(.04, 1500, .7, .07); }
  pass(P) { if (!this.hit('pass', .6, { rv: .12 }, P)) this.noise(.04, 1200, .7, .07); }
  /** Ferro: ogni urto pesa quanto la palla e' veloce; quelli forti fanno anche cantare il metallo. */
  rim(v = 3, P) { const t = this.x?.currentTime || 0, k = clamp(v / 6, 0, 1), again = t - (this.tr0 || -9) < .16; this.tr0 = t; if (this.hit('rim', (.30 + 1.0 * k) * (again ? .6 : 1), { rate: rnd(.94, 1.07) * (again ? 1.06 : 1), lp: 5000 + 14000 * k, rv: .34 }, P)) { if (k > .3) this.hit('ring', .15 + .45 * k, { rate: rnd(.95, 1.05), rv: .4 }, P); return; } for (const [f, a] of [[412, .16], [673, .10], [1130, .07], [1790, .04]]) this.tone(f, .35, a * k, 'sine'); this.noise(.05, 2200, 1, .10 * k); }
  board(v = 4, P) { const k = clamp(v / 7, 0, 1); if (this.hit('board', .32 + .95 * k, { rate: rnd(.95, 1.04), lp: 4000 + 14000 * k, rv: .34 }, P)) return; this.tone(150, .14, .42 * k, 'sine', { to: .7 }); this.noise(.06, 600, .7, .25 * k); }
  swish(clean, P) { if (this.yard('catena', clean ? 2.3 : 1.7, { rate: rnd(.94, 1.08) }, P)) return; if (this.hit('swish', clean ? 1.7 : 1.1, { rate: rnd(.95, 1.08), rv: clean ? .30 : .22 }, P)) return; this.noise(.26, 4200, .9, clean ? .3 : .2, { to: 1500, att: .03 }); }
  squeak(P, k = 1) { const t = this.x?.currentTime || 0; if (t - (this.sq || -9) < .09) return; this.sq = t; if (this.street) { if (this.o.fx) this.noise(rnd(.07, .13), rnd(1500, 2600), .7, .16 * k * (P?.d ?? 1), { to: rnd(700, 1100), att: .012 }); return; } /* sull'asfalto la suola gratta, non stride */ this.hit('squeak', .55 * k, { rate: rnd(.88, 1.16), rv: .30 }, P); }
  step(P, k = 1) { const t = this.x?.currentTime || 0; if (t - (this.st || -9) < .03) return; this.st = t; this.hit('step', .40 * k, { rate: rnd(.9, 1.1), rv: .10 }, P); }
  /** Corpi che si urtano: tonfo sordo, piu' secco quando il colpo e' forte. */
  body(P, k = .5) { const t = this.x?.currentTime || 0; if (t - (this.bd || -9) < .07) return; this.bd = t; this.hit('bounce', .20 + .55 * k, { rate: rnd(.52, .66), lp: 420 + 900 * k, rv: .08 }, P); this.hit('hand', .12 + .40 * k, { rate: rnd(.55, .75), lp: 1800 + 2600 * k, rv: .08 }, P); }
  /** Caduta a terra. */
  fall(P) { this.hit('bounce', .8, { rate: rnd(.44, .52), lp: 700, rv: .18 }, P); this.hit('step', .7, { rate: rnd(.6, .7), rv: .2, at: .07 }, P); this.hit('hand', .5, { rate: rnd(.6, .8), rv: .15, at: rnd(.13, .19) }, P); }
  /** Spinta del piede quando si salta. */
  push(P, k = 1) { this.hit('step', .55 * k, { rate: rnd(.82, .96), rv: .12 }, P); }
  /** Fruscio di braccia e maglia. */
  whoosh(P, k = 1, r = 1) { if (!this.o.fx) return; this.noise(rnd(.10, .15), rnd(900, 1300) * r, .8, .34 * k * (P?.d ?? 1), { to: rnd(300, 480) * r, att: .03 }); }
  /** Palla contro il sostegno di ferro. */
  steel(P, v = 3) { const k = clamp(v / 7, .1, 1); this.hit('rim', .25 + .5 * k, { rate: rnd(.58, .70), lp: 1800 + 3000 * k, rv: .3 }, P); this.hit('bounce', .3 + .4 * k, { rate: rnd(.8, .95), lp: 2500, rv: .2 }, P); }
  /** Rilascio perfetto. */
  perfect() { if (!this.o.fx) return; const q = [1, 1.122, .944][Math.random() * 3 | 0]; this.tone(1318 * q, .10, .045, 'sine', { att: .004 }); this.tone(1976 * q, .20, .035, 'sine', { at: .055, att: .004 }); }
  land(P) { this.hit('step', .8, { rate: rnd(.72, .8), rv: .2 }, P); }
  whistle(k) { if (!this.hit('whistle', .55, { i: k ? 1 : 0, rate: rnd(.98, 1.02), rv: .4 })) this.tone(2950, .42, .06, 'sine', { att: .01 }); }
  buzzer(short) { this.dip(.3, 1.6); if (!this.hit('buzz', .75, { i: short ? 1 : 0, rate: 1, rv: .5 })) for (const f of [233, 236, 311]) this.tone(f, short ? .5 : 1.25, .13, 'sawtooth', { lp: 1800, att: .01 }); }
  dunk(P) { this.hit('rim', 1.15, { rate: .82, rv: .5 }, P); this.hit('board', 1.0, { rate: .80, rv: .5 }, P); this.hit('ring', .7, { rate: .8, rv: .5, at: .05 }, P); this.tone(66, .35, .55, 'sine', { to: .55 }); }
  /** Grafica d'apertura: stemma che sbatte, scontro col fulmine, luci che si spengono. */
  slam(k = 1) { this.tone(rnd(60, 68), .55, .75 * k, 'sine', { to: .45 }); this.noise(.28, 300, .5, .5 * k, { type: 'lowpass', to: 70 }); this.hit('board', .8 * k, { rate: rnd(.58, .66), rv: .5 }); this.hit('bounce', .7 * k, { rate: rnd(.5, .56), rv: .4 }); }
  clash() { this.slam(1.1); this.hit('ring', .8, { rate: rnd(.5, .56), rv: .6 }); this.hit('rim', .9, { rate: rnd(.6, .68), rv: .6, at: .02 }); this.noise(.5, 5200, .6, .22, { to: 700, att: .004 }); this.noise(1.1, 1900, 2.2, .07, { to: 260, at: .06, att: .02 }); }
  off() { this.tone(330, .85, .10, 'sawtooth', { to: .10, lp: 1100, att: .01 }); for (const a of [0, .09, .21]) this.hit('hand', .5, { rate: rnd(1.5, 1.8), rv: .4, at: a }); }
  boom() { this.tone(62, .9, .7, 'sine', { to: .5 }); this.noise(.7, 220, .5, .5, { type: 'lowpass', to: 60 }); this.noise(1.3, 1800, .4, .06, { att: .05 }); }
  tick() { this.tone(1100, .05, .05, 'square', { lp: 2500 }); }
  ui(go) { if (!this.x || !this.o.fx) return; if (go) this.hit('bounce', .5, { rate: 1.05, rv: .3 }); else this.hit('hand', .5, { rate: 1.25, rv: .15 }); }
  organ(n) { if (!this.x || !this.o.crowd || this.street) return; const tr = Math.pow(2, [-3, -1, 0, 2, 4][Math.random() * 5 | 0] / 12), S = [[392, 523, 659], [440, 587, 698], [523, 659, 784]][n % 3].map(f => f * tr), q = { to2: this.rc }; S.forEach((f, i) => { this.tone(f, .22, .03, 'square', { lp: 2200, at: i * .16, att: .01, ...q }); this.tone(f / 2, .22, .04, 'triangle', { at: i * .16, att: .01, ...q }); }); this.tone(S[2] * 1.335, .6, .03, 'square', { lp: 2200, at: .5, att: .01, ...q }); }
  // sintesi: effetti di scena e riserva se mancano le registrazioni
  tail(a, o) { a.connect(o.to2 || this.bus.fx); if (o.to2) return a; const r = this.x.createGain(); r.gain.value = .3; a.connect(r); r.connect(this.rv); return r; }
  noise(dur, freq, q, g, o = {}) { const x = this.x; if (!x) return; const t = x.currentTime + (o.at || 0), s = x.createBufferSource(); s.buffer = this.nb; const f = x.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(freq, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur); f.Q.value = q; const a = x.createGain(); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(g, .0002), t + (o.att || .004)); a.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f); f.connect(a); const r = this.tail(a, o); s.start(t, Math.random() * .5, dur + .05); stacca(s, f, a, r); }
  tone(f, dur, g, type = 'sine', o = {}) { const x = this.x; if (!x) return; const t = x.currentTime + (o.at || 0), s = x.createOscillator(); s.type = type; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(f * o.to, t + dur); const a = x.createGain(); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(g, .0002), t + (o.att || .003)); a.gain.exponentialRampToValueAtTime(.0001, t + dur); let n = s; if (o.lp) { const l = x.createBiquadFilter(); l.frequency.value = o.lp; s.connect(l); n = l; } n.connect(a); const r = this.tail(a, o); s.start(t); s.stop(t + dur + .05); stacca(s, n, a, r); }
}
