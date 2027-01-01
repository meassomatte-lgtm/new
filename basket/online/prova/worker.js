/* Palasport, stanza di prova: due persone sullo stesso campetto visto dall'alto, per misurare il ritardo vero.
   Il server decide le posizioni e chi prende la palla; il telefono o il PC muove subito il proprio giocatore. */
import { DurableObject } from 'cloudflare:workers';
import pagina from './pagina.html';

const CODICE = /^[2-9A-HJ-NP-Z]{8}$/, GIOC = /^[a-z0-9]{12,40}$/;
const HZ = 30, DT = 1 / HZ, VEL = 6, HW = 7.2, HL = 13.6, PRESA = .85;
const FERMO = 3 * 60e3, POSTO = 10e3, MAX_MSG = 90;
const lim = (v, a, b) => Math.min(b, Math.max(a, v));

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
    if (u.pathname !== '/' && !(via[1] === 's' && via.length === 3 && CODICE.test(via[2]))) return new Response('Pagina non trovata', { status: 404 });
    const n = crypto.randomUUID();
    return new Response(req.method === 'HEAD' ? null : pagina.replaceAll('__N__', n), { headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${n}'; style-src 'nonce-${n}'; connect-src 'self' wss://${u.host}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` } });
  }
};

export class Stanza extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.posti = [null, null]; this.punti = [0, 0]; this.palla = { x: 0, z: 7 }; this.giro = null; this.tick = 0; this.mossa = Date.now(); this.citta = null;
    /* stanza ripartita da zero: chi era collegato rientra da solo */
    for (const ws of ctx.getWebSockets()) ws.close(4004, 'riparti');
  }
  async fetch(req) {
    const g = new URL(req.url).searchParams.get('g'), [cl, ws] = Object.values(new WebSocketPair()), P = this.posti, ora = Date.now();
    let i = P.findIndex(p => p && p.g === g);
    if (i < 0) i = P.findIndex(p => !p || (!p.ws && ora - p.via > POSTO));
    if (i < 0) { ws.accept(); ws.close(4003, 'piena'); return new Response(null, { status: 101, webSocket: cl }); }
    this.ctx.acceptWebSocket(ws); const v = P[i];
    if (v && v.g === g) { if (v.ws) v.ws.close(4002, 'altrove'); v.ws = ws; v.coda = []; v.ack = 0; }
    else { P[i] = { g, ws, via: 0, x: i ? 3 : -3, z: 3, coda: [], cr: 10, ack: 0, m: null, n: 0, sec: 0 }; this.punti = [0, 0]; }
    this.mossa = ora; this.giro ??= setInterval(() => this.passo(), 1000 / HZ);
    this.manda(P[i], { h: i, in: req.cf?.colo || null, hz: HZ });
    this.ctx.waitUntil(this.dove());
    return new Response(null, { status: 101, webSocket: cl });
  }
  /* in quale citta' gira questa stanza */
  async dove() {
    if (!this.citta) try { this.citta = /colo=(\w+)/.exec(await (await fetch('https://www.cloudflare.com/cdn-cgi/trace', { signal: AbortSignal.timeout(4000) })).text())?.[1] || null; } catch { /* solo un'informazione */ }
    for (const p of this.posti) if (p) this.manda(p, { c: this.citta });
  }
  manda(p, o) { if (p.ws) try { p.ws.send(JSON.stringify(o)); } catch { /* si sta chiudendo */ } }
  webSocketMessage(ws, t) {
    const p = this.posti.find(q => q && q.ws === ws); if (!p) return;
    const sec = Math.floor(Date.now() / 1000); if (p.sec !== sec) { p.sec = sec; p.n = 0; }
    if (++p.n > MAX_MSG || typeof t !== 'string' || t.length > 120) return ws.close(4005, 'troppi messaggi');
    let d; try { d = JSON.parse(t); } catch { return; }
    if (Number.isFinite(d?.p)) return this.manda(p, { p: d.p });
    if (Array.isArray(d?.i) && d.i.length === 3 && d.i.every(Number.isFinite)) { if (p.coda.length < 12) p.coda.push(d.i); this.mossa = Date.now(); return; }
    if (Array.isArray(d?.m) && d.m.length === 2 && d.m.every(Number.isFinite)) p.m = d.m.map(v => lim(Math.round(v), 0, 9999));
  }
  webSocketClose(ws) { this.esce(ws); }
  webSocketError(ws) { this.esce(ws); }
  esce(ws) {
    const p = this.posti.find(q => q && q.ws === ws); if (p) { p.ws = null; p.via = Date.now(); p.m = null; }
    if (!this.posti.some(q => q?.ws)) { clearInterval(this.giro); this.giro = null; }
  }
  passo() {
    const P = this.posti, B = this.palla, ora = Date.now();
    if (ora - this.mossa > FERMO) { for (const p of P) if (p?.ws) { const w = p.ws; this.esce(w); w.close(4001, 'pausa'); } return; }
    P.forEach((p, i) => { if (!p?.ws) return;
      /* un comando vale un passo: chi ha la rete a scatti recupera i comandi arretrati, ma nessuno corre piu' forte degli altri */
      p.cr = Math.min(10, p.cr + 1.1); const quanti = Math.min(p.coda.length, Math.floor(p.cr)); p.cr -= quanti;
      for (const [q, x, z] of p.coda.splice(0, quanti)) { const l = Math.max(1, Math.hypot(x, z)); p.x = lim(p.x + x / l * VEL * DT, -HW, HW); p.z = lim(p.z + z / l * VEL * DT, .4, HL); p.ack = q;
        if (Math.hypot(p.x - B.x, p.z - B.z) < PRESA) { this.punti[i]++; this.nuova(); for (const q2 of P) if (q2) this.manda(q2, { b: i }); } } });
    const g = P.map(p => p?.ws ? [+p.x.toFixed(3), +p.z.toFixed(3)] : null), m = ++this.tick % HZ ? undefined : P.map(p => p?.ws ? p.m : null);
    for (const p of P) if (p) this.manda(p, { s: ora, a: p.ack, g, b: [B.x, B.z], n: this.punti, m });
  }
  /* la palla nuova nasce alla stessa distanza dai due, cosi' la gara e' giusta */
  nuova() {
    const P = this.posti.filter(p => p?.ws); let top = null, ts = -1e9;
    for (let k = 0; k < 40; k++) { const x = (Math.random() * 2 - 1) * (HW - .6), z = 1 + Math.random() * (HL - 1.6), d = P.map(p => Math.hypot(p.x - x, p.z - z)), s = Math.min(4, ...d) * 2 - (d.length > 1 ? Math.abs(d[0] - d[1]) * 3 : 0); if (s > ts) { ts = s; top = { x: +x.toFixed(2), z: +z.toFixed(2) }; } }
    this.palla = top;
  }
}
