// Interfaccia durante la partita: tabellino, barra di tiro, messaggi, suggerimenti, statistiche.
import * as THREE from 'three';
import { logoUrl } from './teams.js';
const $ = (s, r = document) => r.querySelector(s), v3 = new THREE.Vector3();
const TIM = { perfect: ['Perfetto', '#25d366'], good: ['Buono', '#b9f0c8'], early: ['Presto', '#ffd34d'], late: ['Tardi', '#ffd34d'], vearly: ['Troppo presto', '#ff6a4d'], vlate: ['Troppo tardi', '#ff6a4d'] };
export const LEGEND = {
  tasti: { att: [['WASD', 'muovi'], ['Maiusc', 'scatta'], ['Spazio', 'tieni e lascia: tiro'], ['E', 'passa'], ['J', 'frontale'], ['K', 'gambe'], ['L', 'schiena'], ['I', 'virata'], ['F', 'finta']], dif: [['WASD', 'muovi'], ['C', 'scivola in difesa'], ['Spazio', 'salta e stoppa'], ['J', 'ruba'], ['Maiusc', 'scatta']], off: [['WASD', 'smarcati'], ['E', 'chiama palla'], ['Spazio', 'salta a rimbalzo']], ft: [['Spazio', 'tieni premuto e lascia quando la barra arriva al verde']] },
  pad: { att: [['A', 'tieni e lascia: tiro'], ['B', 'passa'], ['X', 'finta'], ['Levetta destra', 'palleggi'], ['RT', 'scatta'], ['Y', 'blocco']], dif: [['LT', 'scivola in difesa'], ['A', 'salta'], ['X', 'ruba'], ['RT', 'scatta']], off: [['B', 'chiama palla'], ['A', 'salta a rimbalzo']], ft: [['A', 'tieni premuto e lascia quando la barra arriva al verde']] } };
export class Hud {
  constructor(app) {
    this.app = app; this.el = $('#hud'); this.a = $('#bug .a'); this.b = $('#bug .b'); this.clk = $('#clk'); this.per = $('#per'); this.sc = $('#sc'); this.ms = $('#msg'); this.mt = $('#meter'); this.tim = $('#tim'); this.tag = $('#tag'); this.pop = $('#pop'); this.hintEl = $('#hint'); this.st = $('#stats'); this.touch = $('#touch'); this.q = []; this.mT = 0; this.tT = 0; this.c = {};
  }
  start(m) {
    this.m = m; this.c = {}; this.mode = null; this.q = []; this.mT = this.tT = 0; this.ms.classList.remove('on'); this.tim.classList.remove('on'); this.st.hidden = true; this.pop.hidden = true; this.tag.style.opacity = 0; this.mt.className = ''; for (const [e, t] of [[this.a, m.H], [this.b, m.A]]) { e.style.background = t.fl; e.style.boxShadow = `inset 0 -4px 0 ${t.c}`; e.style.setProperty('--g', t.c); e.classList.remove('hit'); $('img', e).src = logoUrl(t.id); $('img', e).alt = t.name; $('b', e).textContent = '0'; }
    $('#bug').hidden = m.free; this.el.hidden = false; this.chrome(m.intro <= 0); this.hintT = 40;
  }
  chrome(on) { for (const e of [$('#bug'), $('#pause')]) e.style.visibility = on ? '' : 'hidden'; this.live = on; if (!on) { this.touch.hidden = true; this.hintEl.hidden = true; } }
  stop() { this.el.hidden = true; this.touch.hidden = true; this.m = null; }
  introEnd() { this.chrome(true); this.fade(); }
  fade() { const f = $('#fade'); f.classList.add('on'); clearTimeout(this.fT); this.fT = setTimeout(() => f.classList.remove('on'), 330); }
  /** Canestro: il punteggio scatta e dal tabellino esce lo stemma. o = {n punti, t titolo, p chi, big}. */
  score(s, team, o) {
    $('b', this.a).textContent = s[0]; $('b', this.b).textContent = s[1]; if (!o || !this.m || !this.live) return; const T = team ? this.m.A : this.m.H, e = team ? this.b : this.a, p = this.pop, R = $('#bug').getBoundingClientRect(), low = innerWidth < 1000 || innerHeight < 480; const room = low ? R.width : Math.min(o.big ? 372 : 336, (team ? innerWidth - R.right : R.left) - 24);
    e.classList.remove('hit'); p.hidden = true; void e.offsetWidth; e.classList.add('hit'); p.className = (team ? 'b' : 'a') + (o.big ? ' big' : o.n === 1 ? ' sm' : '') + (low ? ' low' : ''); const cr = low ? (o.big ? 84 : o.n === 1 ? 50 : 70) : o.big ? 138 : o.n === 1 ? 76 : 104, S = p.style; S.width = room + 'px'; S.left = (low ? R.left : team ? R.right : R.left - room) + 'px'; S.top = (low ? R.bottom + 3 : R.top) + 'px'; S.setProperty('--g', T.c); S.setProperty('--f', T.fl); S.setProperty('--cw', cr + 'px'); S.setProperty('--o', team ? '-102%' : '102%'); S.setProperty('--cx', (low ? 0 : (team ? -1 : 1) * (room - 60)) + 'px');
    $('img', p).src = logoUrl(T.id); $('.plt>b', p).textContent = '+' + o.n; $('strong', p).textContent = o.t; $('small', p).textContent = o.p; p.hidden = false; this.pT = o.big ? 3 : 2.3;
  }
  msg(t, sub, big, team) { const o = { t, sub, big, team }; if (this.mT > .5 && this.cur?.big && !big) { this.q = [o]; return; } this.show(o); }
  show(o) { this.cur = o; const [b, s] = this.ms.children; b.textContent = o.t; s.textContent = o.sub || ''; this.ms.classList.toggle('big', !!o.big); this.ms.classList.add('on'); this.mT = o.big ? 2.0 : 1.7; }
  shot(t, e) { const [w, c] = TIM[t] || TIM.good; if (e.kind === 'layup' || e.kind === 'dunk') return; this.tim.textContent = w + (e.contest > .45 ? ', contrastato' : ''); this.tim.style.color = c; this.tim.classList.add('on'); this.tT = 1.3; this.mt.className = 'on done' + (t === 'perfect' ? ' perfect' : ''); this.kT = .55; }
  at(p, y, dx = 0) { v3.set(p.x, y, p.z).project(this.app.gfx.cam); return [(v3.x * .5 + .5) * innerWidth + dx, (-v3.y * .5 + .5) * innerHeight, v3.z < 1]; }
  legend(mode) { const k = this.app.input.kind, L = LEGEND[k]; this.hintEl.replaceChildren(); if (!L || !this.app.opt.hints) { this.hintEl.hidden = true; return; } this.hintEl.hidden = false; for (const [a, b] of L[mode]) { const s = document.createElement('span'), q = document.createElement('kbd'); q.textContent = a; s.append(q, b); this.hintEl.append(s); } }
  update(dt) {
    const m = this.m; if (!m) return; const S = m.sim, u = m.me; if (this.mT > 0 && (this.mT -= dt) <= 0) { this.ms.classList.remove('on'); if (this.q.length) this.show(this.q.shift()); } if (this.tT > 0 && (this.tT -= dt) <= 0) this.tim.classList.remove('on'); if (this.pT > 0 && (this.pT -= dt) <= 0) this.pop.hidden = true;
    const c = m.clock(), sc = String(Math.max(0, Math.ceil(S.sc))), pr = m.cfg.mode === 'punti' ? `ai ${m.cfg.target}` : S.q > 4 ? 'suppl.' : `${S.q}° quarto`; if (c !== this.c.c) this.clk.textContent = this.c.c = c; if (pr !== this.c.p) this.per.textContent = this.c.p = pr; if (sc !== this.c.s) { this.sc.textContent = this.c.s = sc; this.sc.classList.toggle('low', S.sc < 5 && S.phase === 'live'); }
    if (!this.live || !u) return; const has = S.holder === u, mine = S.holder && S.holder.team === u.team, mode = S.phase === 'ft' && S.ftq.p === u ? 'ft' : has || m.free ? 'att' : mine || (!S.holder && S.poss === u.team) ? 'off' : 'dif', k = this.app.input.kind, key = mode + k + this.app.opt.hints; if (key !== this.mode) { this.mode = key; this.touch.dataset.m = mode === 'ft' ? 'att' : mode; this.touch.hidden = k !== 'touch'; this.legend(mode); }
    const v = m.C[u.id].v, M = S.meter(u); this.kT = (this.kT || 0) - dt; if (M && (!M.done || this.kT > 0) && !m.paused) { const [x, y] = this.at(v, v.y + u.h * .55, 0), side = 62; this.mt.style.transform = `translate(${x + side}px,${Math.min(y - 63, innerHeight - 200)}px)`; const top = 1.12; if (!M.done) this.mt.className = 'on'; const [z, f] = this.mt.children; f.style.height = Math.min(100, M.v / top * 100) + '%'; z.style.bottom = (M.c - M.w) / top * 100 + '%'; z.style.height = 2 * M.w / top * 100 + '%'; } else if (this.kT < 0) this.mt.className = '';
    if (this.tT > 0) { const [x, y] = this.at(v, u.h + .35); this.tim.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; }
    const pm = has && S.phase === 'live' && m.pm; if (pm) { const o = m.C[pm.id].v, [x, y, ok] = this.at(o, pm.h + .28), X = Math.max(50, Math.min(innerWidth - 50, x)), Y = Math.max(76, Math.min(innerHeight - 30, y)); this.tag.style.opacity = ok ? .95 : 0; this.tag.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; const t = pm.name; if (this.c.t !== t) this.tag.textContent = this.c.t = t; } else this.tag.style.opacity = 0;
  }
  // ---------------------------------------------------------------- statistiche
  table(m) {
    const f = document.createElement('div'); f.className = 'tms'; [[m.H, 0], [m.A, 1]].forEach(([t, n]) => { const h = document.createElement('div'); h.className = 'tt'; const i = new Image(); i.src = logoUrl(t.id); i.alt = ''; const a = document.createElement('span'); a.textContent = t.name; const b = document.createElement('b'); b.textContent = m.sim.score[n]; h.append(i, a, b); const T = document.createElement('table'); const R = (c, tag = 'td') => { const r = document.createElement('tr'); c.forEach(x => { const e = document.createElement(tag); e.textContent = x; r.append(e); }); T.append(r); return r; }; R(['Giocatore', 'Punti', 'Rimb.', 'Assist', 'Rec.', 'Stopp.', 'Tiri', 'Da 3'], 'th');
      m.sim.players.filter(p => p.team === n).forEach(p => { const s = p.stats, r = R([p.name, s.pts, s.reb, s.ast, s.stl, s.blk, `${s.fgm}/${s.fga}`, `${s.tpm}/${s.tpa}`]); if (p === m.me) r.className = 'me'; }); const w = document.createElement('div'); w.append(h, T); f.append(w); }); return f;
  }
  panel(title, btns) { const s = this.st; this.quiet();  s.replaceChildren(); const h = document.createElement('h2'); h.textContent = title; h.style.fontSize = '34px'; s.append(h, this.table(this.m)); const r = document.createElement('div'); r.className = 'row'; r.style.marginTop = '16px'; r.style.fontFamily = 'Barlow,sans-serif'; btns.forEach(([t, f, c]) => { const b = document.createElement('button'); b.textContent = t; b.className = c || 'ghost'; b.onclick = f; r.append(b); }); s.append(r); s.hidden = false; r.firstChild.focus({ preventScroll: true }); }
  breakOn(m) { this.app.releaseLock?.(); setTimeout(() => { if (this.m === m && m.sim.phase === 'break') this.panel(`Fine ${m.qname().toLowerCase()}`, [['Continua', () => { m.sim.pt = 9; }, 'go']]); }, 900); }
  /** Toglie dallo schermo tutto quello che riguarda l'azione. */
  quiet() { this.pop.hidden = true; this.q = []; this.mT = this.tT = 0; this.ms.classList.remove('on'); this.tim.classList.remove('on'); this.mt.className = ''; this.tag.style.opacity = 0; this.touch.hidden = true; this.hintEl.hidden = true; this.live = false; }
  breakOff() { this.st.hidden = true; this.mode = null; this.live = true; }
  over() { this.quiet(); $('#pause').style.visibility = 'hidden'; }
}
