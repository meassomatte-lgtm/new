// Avvio, ciclo di gioco e passaggi tra menu e partita.
import * as THREE from 'three';
import { Gfx, LEVELS } from './gfx.js';
import { Arena } from './arena.js';
import { loadCharacters, Character, HAIRS } from './characters.js';
import { Animator } from './anim.js';
import { loadLogos, teamById, kitOf, TEAMS } from './teams.js';
import { Match } from './game.js';
import { Input } from './input.js';
import { Audio2 } from './audio.js';
import * as Save from './save.js';
import { Hud } from './hud.js';
import { Ui } from './ui.js';
import { loadFonts } from './fonts.js';
import { Online } from './online.js';
import { clamp } from './moves.js';

const $ = (s) => document.querySelector(s), Q = new URLSearchParams(location.search);

const MISURA = 'palasport-grafica'; // il livello a cui la grafica automatica e' scesa su questo dispositivo
class App {
  constructor() {
    this.save = Save.load(); { const o = Online.ospite(); if (o) { Save.arriva(this.save, o); Save.store(this.save); } } this.online = new Online(this); this.opt = this.save.opt; this.input = new Input(); this.audio = new Audio2(this.opt.snd); this.audio.vol = this.opt.vol; this.audio.onTrack = () => this.ui?.track?.(); this.off = [0, 0]; this.state = 'boot';
  }
  store() { Save.store(this.save); }
  /** Mentre si gioca il mouse viene catturato: il cursore sparisce e i gesti non si fermano al bordo dello schermo. Se il browser non vuole, si gioca lo stesso. */
  grab() { const c = $('#c'), no = () => { this.noGrab = (this.noGrab || 0) + 1; }; if (this.noGrab > 2 || this.state !== 'play' || document.pointerLockElement || !c.requestPointerLock) return; try { c.requestPointerLock()?.catch?.(no); } catch { no(); } }
  releaseLock() { if (document.pointerLockElement) { this.freed = true; document.exitPointerLock(); } }
  level() { if (Q.get('q')) return Q.get('q'); const o = this.opt.quality; if (o !== 'auto') return o; if (this.auto) return this.auto; try { const m = localStorage.getItem(MISURA); if (m === 'media' || m === 'bassa') return this.auto = m; } catch { /* niente memoria: si misura di nuovo */ } const mob = matchMedia('(pointer:coarse)').matches; let g = ''; try { const c = document.createElement('canvas').getContext('webgl2'), e = c.getExtension('WEBGL_debug_renderer_info'); g = e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; c.getExtension('WEBGL_lose_context')?.loseContext(); } catch { } return this.auto = /swiftshader|llvmpipe|basic render/i.test(g) ? 'bassa' : mob ? ((navigator.deviceMemory || 8) <= 3 ? 'bassa' : 'media') : /intel/i.test(g) && !/arc/i.test(g) ? 'media' : 'alta'; }
  bar(k, t) { $('#loadb').style.width = Math.round(k * 100) + '%'; if (t) $('#loadt').textContent = t; }
  async boot() {
    if (!document.createElement('canvas').getContext('webgl2')) { this.bar(0, 'Questo browser non riesce a mostrare la grafica 3D. Aggiornalo o prova con Chrome, Edge o Safari recenti.'); return; }
    this.hud = new Hud(this); this.ui = new Ui(this); await Promise.all([loadFonts(), loadLogos()]); this.bar(.12, 'Scaldano i giocatori…'); await loadCharacters(k => this.bar(.12 + k * .5), this.level() === 'alta'); this.bar(.64, 'Si accendono le luci…'); await tick(); await this.world(); this.bar(.8, 'Entra il pubblico…'); await this.demo(k => this.bar(.8 + k * .18)); this.bind(); this.ui.show(this.online.invito ? 'amico' : 'home'); this.state = 'menu'; Save.backup(this.save); this.last0 = performance.now(); this.r0 = 0; requestAnimationFrame(t => this.loop(t)); this.bar(1); setTimeout(() => { $('#load').classList.add('off'); window.READY = 1; }, 60); setTimeout(() => $('#load').hidden = true, 700);
  }
  /** La scheda grafica puo' azzerarsi (driver, risparmio energetico, telefono in tasca): si mette in pausa e si ricostruisce la scena. */
  watch() { const c = $('#c'); c.addEventListener('webglcontextlost', (e) => { if (c !== $('#c')) return; /* e' la tela di prima, spenta da noi cambiando grafica: l'avviso arriva dopo, a cose fatte */ e.preventDefault(); if (this.state === 'play') this.pause(true); this.lost = true; { let n = 0; const i = setInterval(() => { if (!this.lost || c !== $('#c')) return clearInterval(i); if (!document.hidden && ++n > 9) { clearInterval(i); this.riparti(); } }, 1000); } /* se il browser non la ridà, si ricarica */ const l = $('#load'); l.hidden = false; l.classList.remove('off'); this.bar(.1, 'La scheda grafica si è fermata un momento: la riavvio…'); });
    c.addEventListener('webglcontextrestored', () => { this.lost = false; setTimeout(() => { try { this.arena.relight(); this.gfx.size(); this.setOff(); } catch (e) { console.error(e); } this.last0 = performance.now(); if (this.busy) return; $('#load').classList.add('off'); this.cvT = setTimeout(() => $('#load').hidden = true, 520); }, 120); }); }
  /** Sceglie il posto: palazzetto o campetto (che si costruisce la prima volta che serve). */
  async venue(street) {
    this.audio.place(street);
    if (street) { if (!this.yard) { const { Campetto } = await import('./campetto.js'); this.yard = new Campetto(this.gfx.scene, this.gfx.r, this.gfx.q); } await this.yard.ready; this.hall.on(false); this.yard.on(true); this.arena = this.yard; }
    else if (this.arena !== this.hall) { this.yard.on(false); if (this.gfx.level !== 'alta') { this.yard.dispose(); this.yard = null; } this.hall.on(true); this.arena = this.hall; }
  }
  async world() { this.yard = null; this.gfx = new Gfx($('#c'), this.level()); this.hall = this.arena = new Arena(this.gfx.scene, this.gfx.r, this.gfx.q); const c = this.save.cfg; this.arena.setTeams(teamById(c.home), teamById(c.away)); await this.arena.ready; this.watch(); }
  async demo(on) { const c = this.save.cfg; if (this.arena !== this.hall) { this.match?.dispose(); this.match = null; await this.venue(false); this.arena.setTeams(teamById(c.home), teamById(c.away)); } const m = new Match(this, { home: c.home, away: c.away, mode: 'quarti', qlen: 600, diff: 2, me: null, demo: true }); await m.load(on); this.match?.dispose(); this.match = m; for (let i = 0; i < 60 * 9; i++) m.sim.step(); m.cam.cut = true; }
  bind() {
    addEventListener('resize', () => { this.gfx.size(); this.setOff(); }); $('#pause').onclick = () => this.pause(true); document.addEventListener('visibilitychange', () => { this.online.presenza(!document.hidden); if (!document.hidden) this.online.sveglia(); if (document.hidden && this.state === 'play' && !this.match.net) this.pause(true); else if (!document.hidden && this.state !== 'menu') this.awake(); });
    this.input.mine = () => { const m = this.match; return !!m?.me && (m.sim.holder === m.me || m.sim.phase === 'ft'); }; this.input.onGrab = () => this.grab(); document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) return; if (!this.freed && this.state === 'play') { this.pause(true); this.esc = performance.now(); } this.freed = false; }); // Esc libera il mouse e mette in pausa
    this.input.bindTouch($('#zone'), $('#knob'), $('#base'), [...document.querySelectorAll('#touch button')]); this.input.bindDribble($('#drib')); document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.body,.tabs,#stats,#guida,input')) e.preventDefault(); }, { passive: false }); for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false }); this.input.onKind = () => { this.hud.mode = null; };
    const F = $('#full'); if (document.fullscreenEnabled) F.hidden = false; F.onclick = () => document.fullscreenElement ? document.exitFullscreen().catch(() => { }) : this.fs(); document.addEventListener('fullscreenchange', () => { F.setAttribute('aria-label', document.fullscreenElement ? 'Esci da schermo intero' : 'Schermo intero'); if (!document.fullscreenElement && this.state === 'play' && this.wasFs) this.pause(true); this.wasFs = !!document.fullscreenElement; });
    addEventListener('pointerdown', () => this.audio.start(), { capture: true }); addEventListener('keydown', () => this.audio.start(), { capture: true }); document.addEventListener('click', (e) => { if (this.busy && e.target.closest('#menu')) { e.stopPropagation(); e.preventDefault(); } }, { capture: true }); /* mentre si carica i menu sotto non rispondono */ document.addEventListener('click', (e) => { if (e.target.closest('#menu button')) this.audio.ui(e.target.closest('.go')); });
    $('#turnx').onclick = () => { this.portOk = true; }; const po = matchMedia('(orientation:portrait) and (pointer:coarse)'); this.turned = () => { const v = po.matches && !this.portOk && this.state === 'play'; if (v !== this.tv) { this.tv = v; $('#turn').classList.toggle('on', v); if (this.match?.net) this.online.presenza(!v && !document.hidden); } return v; };
    const c = document; let d = null; c.addEventListener('pointerdown', (e) => { if (this.pv && e.target.closest('canvas')) d = e.clientX; }); c.addEventListener('pointermove', (e) => { if (d !== null && this.pv) { if (Math.abs(e.clientX - d) > 1) $('.giro')?.classList.add('via'); this.pv.yaw += (e.clientX - d) * .009; d = e.clientX; } }); c.addEventListener('pointerup', () => d = null); c.addEventListener('pointercancel', () => d = null); document.addEventListener('gesturestart', (e) => e.preventDefault());
    addEventListener('keydown', (e) => { if (this.state === 'play' || !/^Arrow(Up|Down)$/.test(e.code) || /INPUT/.test(e.target.tagName)) return; e.preventDefault(); this.nav(e.code === 'ArrowDown' ? 1 : -1); });
  }
  nav(d) { const L = [...document.querySelectorAll('#menu button, #menu input, #stats button')].filter(e => e.offsetParent), i = L.indexOf(document.activeElement); L[(i + d + L.length) % L.length]?.focus(); }
  fs() { const e = document.documentElement; try { e.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { }); } catch { } }
  /** Parte dello schermo non coperta dal menu, in pixel: li' sta il personaggio. Pannello di lato oppure dal basso, secondo com'e' tenuto lo schermo. */
  freeRect() {
    const W = innerWidth, H = innerHeight, s = $('#menu .scr'), r = s?.getBoundingClientRect(), css = getComputedStyle(document.documentElement), px = (n) => parseFloat(css.getPropertyValue(n)) || 0; let o = { l: 0, t: 0, r: W, b: H }; if (r && r.height) o = r.width > W * .8 ? { l: 0, t: 0, r: W, b: r.top } : { l: r.right, t: 0, r: W - px('--sr'), b: H }; o.t = px('--st');
    const m = $('#menu'); m.style.setProperty('--fl', o.l + 'px'); m.style.setProperty('--fr', W - o.r + 'px'); m.style.setProperty('--fb', H - o.b + 'px'); return this.free = o;
  }
  setOff() { if (this.pv) { this.freeRect(); return; } const W = innerWidth, H = innerHeight, c = this.gfx.cam, p = W < H; let [x, y] = this.off; if (p) { y = Math.max(x, y) * 1.0; x = 0; } if (x || y) c.setViewOffset(W, H, -W * x, H * y, W, H); else c.clearViewOffset(); c.aspect = W / H; c.updateProjectionMatrix(); }

  // ---------------------------------------------------------------- schermate
  onScreen(n) { const ed = n === 'giocatore'; if (this.state === 'play' || this.state === 'pause') { this.off = [0, 0]; } else { this.off = ed ? [.20, 0] : n === 'home' ? [.10, 0] : [.18, 0]; } if (ed && !this.pv) this.openEditor(); else if (!ed && this.pv) this.closeEditor(); this.setOff(); $('#full').style.visibility = this.state === 'play' ? 'hidden' : ''; }
  openEditor() { const m = this.save.me; const c = new Character(m.look, kitOf(teamById(this.save.cfg.home), m.number, m.name), { quality: 'high', skinSize: 1024, kitSize: 1024 }); this.match.root.visible = false; this.gfx.scene.add(c.root); this.pv = { c, an: new Animator(c, 0), yaw: .25, k: null, t: 0, z: 'io' }; }
  closeEditor() { if (this.gfx.bloom) this.gfx.bloom.strength = .34; this.gfx.scene.remove(this.pv.c.root); this.pv.c.dispose(); this.pv = null; this.match.root.visible = true; this.match.cam.cut = true; this.store(); }
  zoom(t) { if (this.pv) { this.pv.z = t; this.pv.yaw = t === 'scarpe' ? .85 : t === 'viso' || t === 'capelli' ? .38 : .25; } }
  later(f) { clearTimeout(this.lt); this.lt = setTimeout(f, 50); }
  lookChanged() { this.store(); this.later(() => { if (!this.pv) return; this.pv.c.setLook(this.save.me.look); this.pv.an = new Animator(this.pv.c, 0); }); }
  kitChanged() { this.store(); this.later(() => { if (!this.pv) return; const m = this.save.me; this.pv.c.setKit(kitOf(teamById(this.save.cfg.home), m.number, m.name)); this.pv.an = new Animator(this.pv.c, 0); }); }
  teamsChanged() { this.store(); const c = this.save.cfg; this.arena.setTeams(teamById(c.home), teamById(c.away)); if (this.pv) this.kitChanged(); this.stale = true; }
  randomLook() { const r = (n) => Math.random() * n | 0, k = this.save.me.look, tone = r(10), f = k.gender === 'f'; Object.assign(k, { tone, race: tone < 3 ? ['caucasian', 'asian', 'mix'][r(3)] : tone < 5 ? 'mix' : 'african', face: ['std', 'long', 'round', 'square'][r(4)], noseWide: Math.random() * 1.2 - .5, lips: Math.random() * .8, hair: HAIRS[r(HAIRS.length)].id, hairColor: r(6), beard: f ? 'no' : ['no', 'ombra', 'corta', 'piena'][r(4)], brows: r(4), eyes: r(6), glasses: r(5) ? 'no' : r(2) ? 'vista' : 'sport', headband: !r(3), build: Math.random() * 1.6 - .7 }); this.lookChanged(); }
  camCut() { if (this.match) { this.match.cam.cut = true; this.match.cam.yaw = null; } }
  /** Copre lo schermo mentre si carica. Uno alla volta: se due caricamenti si accavallano, il secondo aspetta. */
  async cover(t, f) { while (this.busy) await wait(40); this.busy = true; const l = $('#load'); clearTimeout(this.cvT); /* quello di prima non deve nascondere questo */ l.hidden = false; this.bar(0, t); await tick(); l.classList.remove('off'); await wait(30); let bad = null; try { await f(); } catch (e) { bad = e; console.error(e); } finally { this.busy = false; this.last0 = performance.now(); } if (bad) try { await this.rescue(); } catch (e) { console.error(e); return this.riparti(); } if (this.via) return; l.classList.add('off'); this.cvT = setTimeout(() => l.hidden = true, 520); }
  /** Ultima difesa: se la grafica non riparte la pagina si ricarica da sola. Le scelte e il giocatore sono gia' salvati. */
  riparti() {
    if (this.via) return; this.via = this.busy = true; const l = $('#load'), K = 'palasport-riparti'; clearTimeout(this.cvT); l.hidden = false; l.classList.remove('off'); let L = []; try { L = JSON.parse(sessionStorage.getItem(K) || '[]').filter(x => Date.now() - x < 180000); } catch { /* si riprova lo stesso */ }
    if (L.length > 1) return this.bar(1, 'La scheda grafica non risponde. Chiudi le altre schede pesanti e ricarica la pagina.'); if (L.length) this.opt.quality = 'bassa'; /* ci e' gia' ricascata: si riparte leggeri */ this.store(); try { sessionStorage.setItem(K, JSON.stringify([...L, Date.now()])); } catch { return this.bar(1, 'Ricarica la pagina per continuare.'); } this.bar(.9, 'Riavvio la grafica…'); setTimeout(() => location.reload(), 350);
  }
  /** Qualcosa non si e' caricato: si torna al menu, sempre. */
  async rescue() { if (this.safe || !this.gfx.vivo()) throw new Error('ripristino fallito'); this.safe = true; this.busy = true; try { this.hud.stop(); this.input.on = false; this.bar(.4, 'Qualcosa non si è caricato: torno al menu…'); await wait(900); await this.demo(k => this.bar(.4 + k * .6)); this.off = [0, 0]; this.state = 'menu'; this.ui.show('home'); } finally { this.busy = false; } this.safe = false; }
  async setQuality() {
    if (this.level() === this.gfx.level) return; await this.cover('Cambio la grafica…', () => this.level() === this.gfx.level ? 0 /* due scelte di fila: ci ha gia' pensato la prima */ : entro((async () => {
      if (this.pv) this.closeEditor(); this.match?.dispose(); this.match = null; const o = $('#c'), n = o.cloneNode(), v = this.gfx; v.level = ''; o.replaceWith(n); try { v.r.dispose(); v.r.forceContextLoss(); } catch (e) { console.error(e); } this.bar(.1); await wait(60); /* il browser libera la memoria della grafica di prima */
      await this.world(); this.bar(.5); await this.demo(k => this.bar(.5 + k * .5)); this.setOff();
    })(), 40)); if (this.via) return; if (this.ui.cur) this.ui.show(this.ui.cur); }

  // ---------------------------------------------------------------- partita
  async play(o = {}) {
    if (this.busy) return; const c = { ...this.save.cfg, ...o, me: structuredClone(this.save.me) }; this.last = o; this.audio.start(); this.touchOpt(); this.awake(); if (this.opt.full && document.fullscreenEnabled && !document.fullscreenElement) this.fs();
    await this.cover(c.mode === 'libero' ? 'Si apre la palestra…' : c.mode === 'uno' ? 'Si va al campetto…' : 'Entrano le squadre…', async () => { this.state = 'load'; if (this.pv) this.closeEditor(); this.hud.stop(); this.match?.dispose(); this.match = null; await this.venue(c.mode === 'uno'); this.arena.setTeams(teamById(c.home), teamById(c.away)); this.ui.hide(); const m = new Match(this, c); await m.load(k => this.bar(k)); this.match = m; this.off = [0, 0]; this.setOff(); this.state = 'play'; this.input.on = true; this.input.hit.clear(); this.hud.start(m); $('#full').style.visibility = 'hidden'; document.activeElement?.blur(); });
  }
  /** Si entra in campo contro un'altra persona. pronta() torna quando la stanza da' il via a tutti e due. */
  async sfida(net, rivale, pronta) {
    while (this.busy) await wait(80); this.last = null; this.rivincita = null; this.audio.start(); this.touchOpt(); this.awake(); const S = this.save, r = Save.pulisci(rivale), c = { mode: 'uno', diff: 1, home: S.cfg.home, away: teamById(rivale.team).id, me: structuredClone(S.me), rivale: r, net };
    await this.cover('Si va al campetto…', async () => { this.state = 'load'; if (this.pv) this.closeEditor(); this.input.on = false; this.hud.stop(); $('#guida').hidden = true; this.match?.dispose(); this.match = null; await this.venue(true); this.arena.setTeams(teamById(c.home), teamById(c.away)); this.ui.hide(); const m = new Match(this, c); await m.load(k => this.bar(k * .96)); this.match = m; this.off = [0, 0]; this.setOff(); this.bar(1, `Aspetto ${r.name || 'l’altra persona'}…`); await pronta(); this.state = 'play'; this.input.on = true; this.input.hit.clear(); this.input.held.clear(); this.hud.start(m); $('#full').style.visibility = 'hidden'; document.activeElement?.blur(); });
  }
  /** L'altra persona se n'e' andata, o la stanza si e' chiusa, a partita in corso. */
  async lasciata(t) { while (this.busy) await wait(80); const m = this.match; if (!m?.net || this.state === 'menu' || m.chiusa) return; m.chiusa = true; m.net.ferma(); this.input.on = false; this.releaseLock(); this.ui.hide(); this.state = 'end'; this.hud.panel('Partita finita prima', [['Torna alla stanza', () => this.stanza(), 'go'], ['Torna al menu', () => this.menu()]], t); $('#full').style.visibility = ''; }
  async stanza() { await this.menu(true); }
  pause(on) { const m = this.match; if (on) this.releaseLock(); if (on && this.state === 'play' && !m.sim.over) { this.state = 'pause'; if (!m.net) m.paused = true; /* online non ci si ferma: la partita va avanti */ this.input.on = false; $('#touch').hidden = $('#guida').hidden = true; this.ui.show('pausa'); this.ui.focusFirst(); } else if (!on && this.state === 'pause') { this.state = 'play'; m.paused = false; this.input.on = true; this.input.held.clear(); this.input.hit.clear(); this.ui.hide(); this.hud.mode = null; $('#full').style.visibility = 'hidden'; document.activeElement?.blur(); } }
  /** Comandi a schermo secondo le scelte: mano, grandezza, vibrazione. */
  touchOpt() { const t = $('#touch'), o = this.opt; t.classList.toggle('sx', !!o.left); t.style.setProperty('--u', o.tsize); this.input.haptic = o.shake; }
  /** Schermo sempre acceso mentre si gioca. */
  async awake() { try { if (!this.wl || this.wl.released) this.wl = await navigator.wakeLock?.request('screen'); } catch { } }
  /** Alla prima partita col telefono si spiegano i comandi, a gioco fermo. */
  guide(m, poi) {
    if (!poi && m.net) return; const pc = this.input.kind === 'tasti', k = pc ? 'tipc' : 'tip'; if (this.opt[k] || this.input.kind === 'pad' || (this.state !== 'play' && !poi)) return poi?.(); const g = $('#guida'); g.querySelector('dl').replaceChildren(...(pc ? [['WASD', 'Muoviti. Con Maiusc scatti.'], ['Clic sinistro', 'Tieni premuto e lascia quando la barra è sul verde. Un clic veloce è una finta. ' + (m.uno ? 'Dopo la finta puoi solo tirare: se riparti è doppio palleggio.' : 'Dopo la finta puoi solo passare o tirare: se riparti è doppio palleggio.') + ''], ['Clic destro', 'Un clic passa la palla sotto le gambe. Tienilo premuto e sposta il mouse: di lato cambi mano, su fai la virata, giù la passi dietro la schiena.'], ['In difesa', 'Ti abbassi da solo quando sei vicino. Clic destro ruba, clic sinistro salta.'], ['A rimbalzo', 'Vai sul cerchio a terra: lì scende la palla. Quando leggi «Salta!» premi il clic sinistro.'], ...(m.uno ? [] : [['E', 'Passa la palla, o chiamala.']])] : [['Pollice sinistro', 'Muoviti. Spingi fino in fondo per scattare.'], ['Tiro', 'Tieni premuto e lascia quando la barra è sul verde. Un tocco veloce è una finta. ' + (m.uno ? 'Dopo la finta puoi solo tirare: se riparti è doppio palleggio.' : 'Dopo la finta puoi solo passare o tirare: se riparti è doppio palleggio.') + ''], ['Cerchio dei palleggi', 'Scorri di lato per cambiare mano, su per la virata, giù per la schiena. Un tocco passa sotto le gambe.'], ['In difesa', 'Tieni Difendi per scivolare, Ruba e Salta al momento giusto.'], ['A rimbalzo', 'Vai sul cerchio a terra: lì scende la palla. Quando il pulsante diventa verde, salta.']]).flatMap(([a, b]) => ['dt', 'dd'].map((t, i) => { const e = document.createElement(t); e.textContent = i ? b : a; return e; }))); g.hidden = false; if (!poi) { m.paused = true; this.input.on = false; } g.querySelector('button').textContent = poi ? 'Ho capito' : 'Ho capito, si gioca'; g.querySelector('button').onclick = () => { g.hidden = true; this.opt[k] = true; this.store(); if (poi) return poi(); if (this.match === m && this.state === 'play') { m.paused = false; this.input.on = true; this.input.hit.clear(); } };
  }
  onEnd(m) { this.input.on = false; this.releaseLock(); const w = m.sim.score[0] > m.sim.score[1]; if (m.net) return this.fineSfida(m, w); this.hud.panel(w ? 'Vittoria!' : 'Sconfitta', [['Rivincita', () => this.play(this.last), 'go'], ['Torna al menu', () => this.menu()]]); this.state = 'end'; $('#full').style.visibility = ''; }
  fineSfida(m, w) {
    const o = this.online; if (m.chiusa) return; this.ui.hide(); this.hud.panel(w ? 'Vittoria!' : 'Sconfitta', [['Rivincita', () => { o.pronto(!o.io?.ok); }, 'go'], ['Torna alla stanza', () => { o.pronto(false); this.stanza(); }], ['Esci', () => this.menu()]], ' '); this.state = 'end'; $('#full').style.visibility = '';
    this.rivincita = () => { const s = $('#stats'), n = s.querySelector('.note'), b = s.querySelector('.go'); if (this.match !== m || !n || !b) return; const io = o.io?.ok, c = o.altro; n.textContent = !c ? `${o.nome} non è più nella stanza.` : io ? `Aspetto ${o.nome}…` : c.ok ? `${o.nome} vuole la rivincita!` : ''; b.disabled = !c; b.textContent = io ? 'Annulla' : 'Rivincita'; }; this.rivincita();
  }
  async menu(stanza) { if (this.match?.net && !stanza || !stanza && this.online.code) this.online.esci(); this.rivincita = null; this.input.on = false; this.releaseLock(); await this.cover('Torno negli spogliatoi…', async () => { this.state = 'load'; this.hud.stop(); this.ui.hide(); await this.demo(k => this.bar(k)); this.state = 'menu'; this.ui.show(stanza ? 'amico' : 'home'); if (this.opt.quality === 'auto' && this.gfx.scale < .72) { this.done = false; this.bt = 5.5; } /* in partita ha faticato: si riprova la misura */ }); }

  // ---------------------------------------------------------------- ciclo
  loop(t) {
    requestAnimationFrame(x => this.loop(x)); this.audio.scene(this.state === 'play' || this.state === 'end' ? 'game' : this.state === 'pause' ? 'pause' : 'menu'); if (this.busy || this.lost || !this.match || this.gfx.battito(t, this.mano ??= matchMedia('(pointer:coarse)').matches)) return; let ms = Math.max(0, t - this.last0); this.last0 = t; const raw = ms; if (Math.abs(ms - (this.ms ?? ms)) < 4) ms = this.ms = (this.ms ?? ms) + (ms - (this.ms ?? ms)) * .12; else this.ms = undefined; // toglie il tremolio dell'orologio del browser
    const dt = Math.min(.1, Math.max(0, ms / 1000)); const I = this.input.read(); if (this.input.kind === 'pad' && this.state !== 'play') { if (I.hit.has('tiro')) document.activeElement?.click?.(); const y = I.y > .6 ? 1 : I.y < -.6 ? -1 : 0; if (y && y !== this.ny) this.nav(y); this.ny = y; }
    if (I.hit.has('tempo') && this.state === 'play') this.match?.askTO(); if (this.match?.sim.phase === 'timeout' && this.state === 'play' && (I.hit.has('tiro') || I.hit.has('passa'))) this.match.sim.skipTO();
    if (I.hit.has('pausa') && !(performance.now() - this.esc < 400)) this.state === 'play' ? this.pause(true) : this.state === 'pause' ? this.pause(false) : 0;
    if (this.turned()) return; if (raw < 200 && !this.match?.show?.on) { this.gfx.adapt(raw, dt); this.bench(raw, dt); } if (this.busy || !this.match) return; this.frame(dt, I);
  }
  /** Un errore in un fotogramma non deve mai fermare lo schermo: si annota una volta e si disegna lo stesso. */
  prova(f) { try { f(); } catch (e) { const k = String(e?.message || e); this.visti ||= new Set(); if (!this.visti.has(k)) { this.visti.add(k); console.error(e); } } }
  frame(dt, I) { const m = this.match; this.prova(() => this.pv ? this.preview(dt) : m.update(dt, this.state === 'play' ? I : null)); this.prova(() => this.hud.update(dt)); if (m.show?.on) m.show.render(this.gfx); else this.gfx.render(this.arena); }
  /** Chi tocca la scelta della grafica fa ripartire la misura da zero. */
  rimisura() { this.auto = null; this.done = false; this.bt = 0; try { localStorage.removeItem(MISURA); } catch { /* niente da togliere */ } }
  /** Con la grafica automatica, se nel menu il computer fatica si passa al livello sotto. */
  bench(ms, dt) { if (this.opt.quality !== 'auto' || this.state !== 'menu' || this.pv || this.done || Q.get('q')) return; this.bt = (this.bt || 0) + dt; if (this.bt < 7) return; if (this.gfx.scale < .8 && this.gfx.level !== 'bassa') { this.auto = this.gfx.level === 'alta' ? 'media' : 'bassa'; this.bt = 0; try { localStorage.setItem(MISURA, this.auto); } catch { /* vale per questa volta */ } this.setQuality(); } else this.done = true; }
  /** Cosa si inquadra per ogni scheda: centro e altezza della zona, larghezza, distanza. La distanza e' fissa e si adatta l'angolo: cosi' il personaggio ha le stesse proporzioni su telefono, tablet e computer. */
  preview(dt) {
    const p = this.pv, k = this.save.me.look, cam = this.gfx.cam; p.t += dt; const H = k.height, Z = { io: [H * .505, H * 1.07, .98, 5.6], viso: [H - .150, .47, .44, 1.45], capelli: [H - .125, .54, .46, 1.55], abiti: [H * .505, H * 1.07, .98, 5.1], scarpe: [.205, .47, .66, 1.75] }[p.z]; p.k ||= [...Z]; const e = 1 - Math.exp(-dt * 6); for (let i = 0; i < 4; i++) p.k[i] += (Z[i] - p.k[i]) * e;
    p.an.update(dt, p.s ||= { h: H, x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0, yaw: 0, hand: -1, dr: 0, act: null, hang: 0, warp: 0 }, { x: 0, y: 0, z: 9 }, { look: [Math.sin(LATO) * 3 - Math.sin(p.yaw) * 1.5 + .3 * Math.sin(p.t * .5), H * .95, 1 + Math.cos(LATO + p.yaw) * 3] }); p.s.h = H; p.s.yaw = p.yaw + LATO; p.s.warp = Math.round(p.yaw * 8);
    if (this.gfx.bloom) this.gfx.bloom.strength = .10;
    const W = innerWidth, Hp = innerHeight, f = this.free || this.freeRect(), fw = Math.max(80, f.r - f.l - 16), fh = Math.max(80, f.b - f.t - 44), [y, a, w, d] = p.k, s = Math.max(a / fh, w / fw) * Hp, fov = clamp(2 * Math.atan(s / 2 / d) * 180 / Math.PI, 6, 80), t = p.t0 = clamp((p.t0 ?? 0) + (p.z === 'scarpe' ? dt : -dt) * 2.4, 0, 1), up = .03 + .24 * t * t * (3 - 2 * t);
    cam.position.set(Math.sin(LATO) * d, y + up * d, 1 + Math.cos(LATO) * d); cam.lookAt(0, y, 1); cam.fov = fov; cam.aspect = W / Hp; cam.setViewOffset(W, Hp, W / 2 - (f.l + f.r) / 2, Hp / 2 - (f.t + 12 + (f.b - f.t - 36) / 2), W, Hp); this.arena.update(dt, { x: 0, y: 0, z: 90 }, { x: 0, z: 0 });
  }
}
const LATO = .40; // inquadratura di tre quarti: il canestro non spunta dietro la testa
const tick = () => new Promise(r => setTimeout(r, 0)), wait = (ms) => new Promise(r => setTimeout(r, ms));
/** Aspetta p, ma non oltre sec secondi di pagina attiva: un computer lento che sta lavorando non conta come fermo. */
const entro = (p, sec) => new Promise((ok, no) => { let n = 0; const i = setInterval(() => { if (!document.hidden && ++n > sec * 4) { clearInterval(i); no(new Error('tempo scaduto')); } }, 250); p.then(v => { clearInterval(i); ok(v); }, e => { clearInterval(i); no(e); }); });
const app = window.APP = new App(); app.boot().catch(e => { console.error(e); $('#loadt').textContent = 'Qualcosa non si è caricato. Ricarica la pagina per riprovare.'; });
