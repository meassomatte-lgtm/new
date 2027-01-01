// La stanza online vista dal gioco: collegamento, invito, chi c'e' e chi e' pronto. La partita vera e propria e' in gara.js.
import { Gara } from './gara.js';
const CASA = 'https://palasport.palasport.workers.dev', LETTERE = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', CODICE = /^\/s\/([2-9A-HJ-NP-Z]{6})\/?$/;
const caso = (n, L) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => L[b % L.length]).join('');
const tieni = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch { /* senza memoria si entra con un posto nuovo */ } return v; };

export class Online {
  constructor(app) { this.app = app; this.code = null; this.st = null; this.gara = null; this.rtt = null; this.stato = 'fuori'; this.nota = ''; this.qui = !!document.querySelector('meta[name="stanze"]'); this.invito = CODICE.exec(location.pathname)?.[1] || null; }
  /** La versione pubblicata altrove non ha le stanze: si passa a quella online portandosi dietro il proprio giocatore. */
  get casa() { const s = this.app.save, d = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ me: s.me, home: s.cfg.home })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return `${CASA}/#io=${d}`; }
  static ospite() { const m = /^#io=([\w-]{20,4000})$/.exec(location.hash); if (!m) return null; try { history.replaceState(null, '', location.pathname + location.search); return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); } catch { return null; } }
  get link() { return `${location.origin}/s/${this.code}`; }
  get io() { return this.st?.p[this.st.io]; }
  get altro() { return this.st?.p[this.st.io ^ 1]; }
  get nome() { return this.altro?.n || this.rivale || 'l’altra persona'; }
  get carta() { const s = this.app.save; return { ...s.me, team: s.cfg.home }; }

  // ---------------------------------------------------------------- collegamento
  crea() { const c = caso(6, LETTERE); tieni('palasport-mia', c); this.entra(c); }
  /** Sono qui con il link di qualcun altro? */
  get ospite() { return tieni('palasport-mia') !== this.code; }
  entra(code) { if (this.code === code && this.ws) return; this.code = code; this.voglio = true; this.prove = 0; this.nota = ''; this.g = tieni('palasport-posto') || tieni('palasport-posto', caso(20, 'abcdefghijkmnpqrstuvwxyz23456789')); try { if (location.pathname !== `/s/${code}`) history.replaceState(null, '', `/s/${code}`); } catch { /* indirizzo bloccato */ } this.apri(); }
  esci() { this.voglio = false; this.manda({ x: 1 }); this.ws?.close(); this.ws = null; this.code = this.st = this.gara = this.rivale = null; this.stato = 'fuori'; clearInterval(this.pt); clearTimeout(this.rt); try { history.replaceState(null, '', '/'); } catch { /* indirizzo bloccato */ } }
  apri() {
    clearTimeout(this.rt); this.stato = this.prove ? 'riprova' : 'entra'; this.cambia(); let ws; try { ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws/${this.code}?g=${this.g}`); } catch { return this.cade(); } this.ws = ws; const mio = () => this.ws === ws;
    ws.onopen = () => { if (!mio()) return; this.stato = 'dentro'; this.prove = 0; this.nota = ''; this.manda({ e: this.carta }); this.nascosto = false; if (document.hidden) this.presenza(false); clearInterval(this.pt); this.vivo = performance.now(); let era = this.vivo; const p = () => { const ora = performance.now(), dorme = ora - era > 2500; era = ora; if (dorme) this.vivo = ora; if (ora - this.vivo > 3500) { /* linea muta, per esempio dal wi-fi alla rete del telefono: si rientra da capo */ clearInterval(this.pt); this.ws = null; try { ws.close(); } catch { /* gia' chiusa */ } this.gara?.ferma(); return this.cade(); } this.manda({ p: Math.round(ora) }); }; p(); this.pt = setInterval(p, 1000); this.cambia(); };
    ws.onmessage = (m) => { if (!mio()) return; this.vivo = performance.now(); let d; try { d = JSON.parse(m.data); } catch { return; } this.legge(d); };
    ws.onclose = (e) => { if (!mio()) return; this.ws = null; clearInterval(this.pt); this.gara?.ferma(); const N = { 4001: 'La stanza si è messa in pausa perché era ferma da un po’.', 4002: 'Questa stanza è aperta in un’altra scheda.', 4003: 'La stanza è già al completo: ci sono due persone. Creane una nuova.', 4005: 'La stanza ha chiuso il collegamento.' }[e.code]; if (N) { this.nota = N; this.stato = 'chiusa'; this.st = null; if (this.app.match?.net) this.app.lasciata(N); this.cambia(); } else if (this.voglio) this.cade(); };
  }
  cade() { this.prove++; this.stato = 'riprova'; this.cambia(); this.rt = setTimeout(() => this.apri(), Math.min(4000, 400 * this.prove)); }
  manda(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  /** Scheda nascosta, telefono in tasca o schermo da girare: la stanza mette in pausa per tutti. */
  presenza(si) { if (this.nascosto === !si) return; this.nascosto = !si; this.manda({ v: si ? 0 : 1 }); }

  legge(d) {
    if (d.c) { this.gara?.arriva(d); return; }
    if (d.p !== undefined) { const r = Math.max(1, performance.now() - d.p); this.rtt = this.rtt === null ? r : this.rtt + (r - this.rtt) * (r < this.rtt ? .5 : .15); if (this.gara) this.gara.rtt = this.rtt; return; }
    if (d.st) { const era = this.st; this.st = d.st; if (this.altro?.n) this.rivale = this.altro.n; if (d.st.f === 'atrio' && this.app.match?.net && !this.carico && (d.st.x === 'lasciata' || era?.f !== 'atrio')) this.app.lasciata(d.st.x ? `${this.nome} non è più in campo.` : 'La stanza è ripartita da capo.'); this.cambia(); return; }
    if (d.via) { if (this.gara?.seed === d.via.seed && this.app.match?.net === this.gara && !this.carico) { this.manda({ c: 1 }); return; } this.carica(d.via); return; }
    if (d.ini) { this.gara?.via(d.ini, performance.now()); this.partita?.(); this.partita = null; this.cambia(); return; }
    if (d.pausa) { this.gara?.ferma(); if (!document.hidden && !this.app.tv) { this.nascosto = null; this.presenza(true); } this.cambia(); }
  }
  async carica(v) {
    const g = new Gara({ carte: v.carte, seed: v.seed, a: v.a, io: v.io, manda: (o) => this.manda(o) }); g.seed = v.seed; g.rtt = this.rtt ?? 80; g.online = this; this.gara = g; this.carico = true; this.rivale = v.carte[v.io ^ 1].name; const via = new Promise(r => { this.partita = r; });
    await this.app.sfida(g, v.carte[v.io ^ 1], async () => { this.carico = false; if (this.gara !== g) return; this.manda({ c: 1 }); await Promise.race([via, new Promise(r => { const t = setInterval(() => { if (this.gara !== g || !this.code || this.stato === 'chiusa' || this.st?.f === 'atrio') { clearInterval(t); r(); } if (g.fase !== 'ferma') clearInterval(t); }, 300); })]); });
  }
  pronto(si = true) { this.manda({ r: si ? 1 : 0 }); }
  /** Si torna sulla pagina: se il telefono aveva chiuso la linea si rientra subito. */
  sveglia() { if (this.voglio && !this.ws && this.stato === 'riprova') this.apri(); }
  /** La mia scheda e' cambiata (nome, squadra, aspetto). */
  aggiorna() { if (this.ws) this.manda({ e: this.carta }); }
  cambia() { this.app.ui?.stanza?.(); this.app.hud?.attesa(); this.app.rivincita?.(); }
  /** Che cosa scrivere sopra la partita quando non si gioca. */
  avviso(ora) {
    const g = this.gara; if (!g || g.finita) return null; if (!this.ws || this.stato !== 'dentro') return ['Linea persa', 'Mi sto ricollegando…']; if (g.fase === 'ferma') return [`Aspetto ${this.nome}`, 'Si riprende quando torna in campo.']; if (g.fase === 'via' && g.n) return [String(Math.max(1, Math.ceil((g.parte - ora) / 1000))), 'Si riprende']; if (g.muta > .8) return ['Linea lenta', 'Aspetto notizie dalla stanza…']; return null;
  }
}
