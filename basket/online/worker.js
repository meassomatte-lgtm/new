/* Palasport online: consegna il gioco e tiene le stanze. Chi apre il link di invito finisce nella stanza di quel codice. */
import { DurableObject } from 'cloudflare:workers';
import { Campo } from './campo.js';
import { ROLES } from '../src/ruoli.js';

const CODICE = /^[2-9A-HJ-NP-Z]{6}$/, GIOC = /^[a-z0-9]{12,40}$/, SQUADRA = /^[a-z]{3,12}$/;
const INTRO = 8300, RIPRESA = 3000, POSTO = 10e3, ASSENTE = 90e3, FERMI = 20 * 60e3, CARICA = 120e3, MAX_MSG = 120;

export default {
  async fetch(req, env) {
    const u = new URL(req.url), via = u.pathname.split('/');
    if (via[1] === 'ws' && via.length === 3) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Serve una connessione WebSocket', { status: 426 });
      let da = ''; try { da = new URL(req.headers.get('Origin')).host; } catch { /* origine assente o non valida */ }
      if (da !== u.host || !CODICE.test(via[2]) || !GIOC.test(u.searchParams.get('g') || '')) return new Response('Richiesta non valida', { status: 403 });
      return env.STANZE.getByName(via[2]).fetch(req);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Metodo non ammesso', { status: 405 });
    const invito = via[1] === 's' && via.length === 3 && CODICE.test(via[2]); if (u.pathname !== '/' && !invito) return new Response('Pagina non trovata', { status: 404 });
    /* la pagina del gioco: sa che qui ci sono le stanze, e il link di invito ha la sua anteprima */
    const r = await env.ASSETS.fetch(new URL('/', u)), T = invito ? 'Ti sfido a basket' : 'Palasport', D = invito ? 'Uno contro uno al campetto: apri il link ed entri nella mia stanza.' : 'Basket in 3D: tre contro tre al palazzetto, uno contro uno al campetto.';
    const testa = `<base href="/"><meta name="stanze" content="1"><meta property="og:type" content="website"><meta property="og:title" content="${T}"><meta property="og:description" content="${D}"><meta property="og:image" content="${u.origin}/assets/invito.jpg"><meta name="robots" content="noindex">`;
    const p = new HTMLRewriter().on('meta[charset]', { element(e) { e.after(testa, { html: true }); } }).transform(r), H = new Headers(p.headers); H.set('Cache-Control', 'no-cache'); H.delete('ETag'); H.set('X-Content-Type-Options', 'nosniff'); H.set('Referrer-Policy', 'no-referrer'); H.set('X-Frame-Options', 'DENY');
    return new Response(req.method === 'HEAD' ? null : p.body, { status: r.status, headers: H });
  }
};

/** La scheda di chi entra: solo i campi previsti, mai piu' lunghi del dovuto. */
function scheda(c) {
  if (!c || typeof c !== 'object' || !c.look || typeof c.look !== 'object' || !Object.hasOwn(ROLES, c.role) || !SQUADRA.test(c.team)) return null; const look = {}; let n = 0;
  for (const [k, v] of Object.entries(c.look)) { if (++n > 40 || !/^[A-Za-z]{2,16}$/.test(k)) return null; if (typeof v === 'string' ? v.length <= 16 : typeof v === 'boolean' || Number.isFinite(v)) look[k] = v; }
  const h = look.height = Math.round(Math.min(2.15, Math.max(1.75, +look.height || 1.93)) * 100) / 100; return { name: String(c.name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12) || 'Ospite', number: Number.isInteger(c.number) ? Math.min(99, Math.max(0, c.number)) : 7, role: c.role, team: c.team, h, look };
}

/** Una stanza per due persone. Fasi: atrio (ci si aspetta), carica, gioca, pausa (manca qualcuno), fine (rivincita?). */
export class Stanza extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.posti = [null, null]; this.fase = 'atrio'; this.campo = null; this.dati = null; this.giro = this.orologio = null; this.mossa = Date.now(); this.da = 0;
    for (const ws of ctx.getWebSockets()) ws.close(4004, 'riparti'); /* stanza ripartita da zero: chi era collegato rientra da solo */
  }
  get inGara() { return this.fase === 'carica' || this.fase === 'gioca' || this.fase === 'pausa'; }
  async fetch(req) {
    const g = new URL(req.url).searchParams.get('g'), [cl, ws] = Object.values(new WebSocketPair()), P = this.posti, ora = Date.now();
    let i = P.findIndex(p => p && p.g === g); if (i < 0) i = P.findIndex(p => !p); if (i < 0) i = P.findIndex(p => !p.ws && ora - p.via > 3000);
    if (i < 0) { ws.accept(); ws.close(4003, 'piena'); return new Response(null, { status: 101, webSocket: cl }); }
    this.ctx.acceptWebSocket(ws); const v = P[i], gara = this.inGara && v;
    if (v?.ws && v.ws !== ws) v.ws.close(4002, 'altrove');
    P[i] = { g, ws, carta: v && (v.g === g || gara) ? v.carta : null, pronto: false, pieno: false, nascosto: false, via: 0, n: 0, sec: 0 };
    this.mossa = ora; this.orologio ??= setInterval(() => this.controlla(), 1000); if (gara) { this.pausa(); this.manda(P[i], { via: { ...this.dati, io: i } }); } this.annuncia();
    return new Response(null, { status: 101, webSocket: cl });
  }
  manda(p, o) { if (p?.ws) try { p.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch { /* si sta chiudendo */ } }
  annuncia(x) { const L = this.posti.map(p => p && { n: p.carta?.name ?? null, num: p.carta?.number, sq: p.carta?.team, ru: p.carta?.role, ok: p.pronto, on: !!p.ws && !(this.inGara && p.nascosto) }); this.posti.forEach((p, i) => this.manda(p, { st: { io: i, f: this.fase, p: L, x } })); }
  webSocketMessage(ws, t) {
    const i = this.posti.findIndex(q => q && q.ws === ws), p = this.posti[i]; if (!p) return; const sec = Math.floor(Date.now() / 1000); if (p.sec !== sec) { p.sec = sec; p.n = 0; }
    if (++p.n > MAX_MSG || typeof t !== 'string' || t.length > 2400) return ws.close(4005, 'troppi messaggi'); let d; try { d = JSON.parse(t); } catch { return; } if (!d || typeof d !== 'object') return;
    if (Array.isArray(d.i)) { if (this.fase === 'gioca') this.campo.ricevi(i, d.i[0], d.i[1]); return; }
    if (Number.isFinite(d.p)) return this.manda(p, { p: d.p }); this.mossa = Date.now();
    if (d.e) { const c = scheda(d.e); if (c) { p.carta = c; if (!this.inGara) this.annuncia(); } return; }
    if ('r' in d && !this.inGara && p.carta) { p.pronto = !!d.r; if (this.posti.every(q => q?.ws && q.carta && q.pronto)) this.carica(); else this.annuncia(); return; }
    if (d.c && this.inGara) { p.pieno = true; return this.prova(); }
    if ('v' in d) { const v = !!d.v; if (v === p.nascosto) return v ? undefined : this.prova(); p.nascosto = v; if (v && this.fase === 'gioca') this.pausa(); if (v) this.annuncia(); else this.prova(); return; }
    if (d.x) { this.posti[i] = null; ws.close(1000, 'ciao'); this.lascia(); }
  }
  webSocketClose(ws) { this.esce(ws); try { ws.close(); } catch { /* gia' chiuso */ } }
  webSocketError(ws) { this.esce(ws); }
  esce(ws) { const p = this.posti.find(q => q && q.ws === ws); if (!p) return; p.ws = null; p.pieno = p.pronto = false; p.via = Date.now(); if (this.fase === 'gioca') this.pausa(); this.annuncia(); this.vuota(); }
  /** Qualcuno se n'e' andato di sua volonta', o non e' tornato: la partita si chiude e la stanza resta aperta. */
  lascia() { if (this.inGara) { this.fase = 'atrio'; this.basta(); for (const p of this.posti) if (p) p.pronto = false; this.annuncia('lasciata'); } else { for (const p of this.posti) if (p) p.pronto = false; this.annuncia(); } this.vuota(); }
  vuota() { if (!this.posti.some(p => p?.ws)) { clearInterval(this.orologio); this.orologio = null; this.basta(); if (!this.posti.some(p => p && Date.now() - p.via < ASSENTE)) { this.posti = [null, null]; this.fase = 'atrio'; this.campo = null; } } }
  basta() { clearInterval(this.giro); this.giro = null; }

  carica() {
    const C = this.posti.map(p => p.carta), seed = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1 || 1, a = +this.env.PUNTI || 11; this.campo = new Campo(C, seed, a); this.dati = { seed, a, carte: C }; this.fase = 'carica'; this.da = Date.now();
    this.posti.forEach((p, i) => { p.pronto = p.pieno = false; this.manda(p, { via: { ...this.dati, io: i } }); }); this.annuncia();
  }
  /** Si parte, o si riprende, quando ci sono tutti. */
  prova() { if (!this.inGara || this.fase === 'gioca') return; if (!this.posti.every(p => p?.ws && p.pieno && !p.nascosto)) return this.annuncia(); const c = this.campo, primo = c.n === 0, ms = primo ? INTRO : RIPRESA; c.azzera(); const s = primo ? undefined : c.foto(); this.fase = 'gioca'; this.n0 = c.n; this.t0 = Date.now() + ms; for (const p of this.posti) this.manda(p, { ini: { n: c.n, in: ms, s } }); this.annuncia(); this.giro ??= setInterval(() => this.passo(), 1000 / 60); }
  pausa() { if (this.fase !== 'gioca') return; this.fase = 'pausa'; this.da = Date.now(); this.basta(); for (const p of this.posti) this.manda(p, { pausa: 1 }); }
  passo() {
    const c = this.campo, ora = Date.now(); let n = this.n0 + Math.floor((ora - this.t0) * 60 / 1000); if (n - c.n > 90) { this.n0 = c.n; this.t0 = ora; n = c.n; } this.mossa = ora;
    while (c.n + 2 <= n) { const r = c.avanti(), a = `{"t":${r.t},"c":${JSON.stringify(r.c)},`, z = r.foto ? `,"s":${JSON.stringify(r.foto)}}` : '}'; this.posti.forEach((p, i) => this.manda(p, `${a}"m":${c.margine(i)}${z}`)); }
    if (c.fine > 90) { this.fase = 'fine'; this.basta(); return this.annuncia(); } const m = c.g.findIndex(g => g.vuoti > 120); if (m >= 0 && !c.s.over) { if (this.posti[m]) this.posti[m].nascosto = true; this.pausa(); this.annuncia(); }
  }
  /** Una volta al secondo: posti lasciati, pause troppo lunghe, stanze dimenticate. */
  controlla() {
    const ora = Date.now(), P = this.posti; if (ora - this.mossa > FERMI) { for (const p of P) p?.ws?.close(4001, 'pausa'); return; }
    if (this.fase === 'pausa' && ora - this.da > ASSENTE || this.fase === 'carica' && ora - this.da > CARICA) { P.forEach((p, i) => { if (p && (!p.ws || p.nascosto || !p.pieno)) { p.ws?.close(4001, 'pausa'); P[i] = null; } }); return this.lascia(); }
    if (!this.inGara) { let v = 0; P.forEach((p, i) => { if (p && !p.ws && ora - p.via > POSTO) { P[i] = null; v = 1; } }); if (v) this.annuncia(); }
  }
}
