// Stato della partita da copiare, spedire e rimettere a posto: serve al gioco online. Nessuna grafica: gira uguale nel browser e nella stanza.
import { Sim } from './sim.js';
import { ROLES } from './ruoli.js';
const FISSI = new Set(['cfg', 'D', 'rnd', 'ev', 'players', 'user', 'free', 'uno', 'z0', 'ball', 'gara']), FISSI_P = new Set(['team', 'name', 'h', 'r', 'user', 'id', 'auto']), NIENTE = new Set();
export const PASSI = 2; // passi da 1/60 in ogni messaggio

/** Impostazioni del motore per due o piu' persone. Devono essere identiche nella stanza e in ogni telefono o computer. */
export function formazione(carte, seed, target = 11, mode = 'uno') { return { mode, target, diff: 1, seed, players: carte.map((c, i) => ({ team: i % 2, name: c.name, h: c.h, r: { ...ROLES[c.role].r }, user: true })) }; }

// ------------------------------------------------------------------ comandi
export const MOSSE = ['front', 'legs', 'back', 'spin', 'low', 'hesi', 'step'];
const TASTI = ['spr', 'stance', 'shoot', 'fake', 'steal', 'screen', 'call', 'lob'], SCATTO = 8 | 16 | 32; // finta, ruba e blocco valgono una volta sola
export const FERMO = [0, 0, 0];
/** Comando in tre numeri: direzione x, direzione z, tasti. In fondo, solo se servono, mossa e compagno a cui passare. */
export function stringi(c) {
  if (!c) return FERMO; let x = Math.round(c.mx * 100) || 0, z = Math.round(c.mz * 100) || 0, b = 0; TASTI.forEach((k, i) => { if (c[k]) b |= 1 << i; }); const m = c.move ? MOSSE.indexOf(c.move) + 1 : 0, p = c.pass >= 0 ? c.pass + 1 : 0; return m || p ? [x, z, b, m, p] : [x, z, b];
}
export function allarga(a) { const c = { mx: a[0] / 100, mz: a[1] / 100, move: a[3] ? MOSSE[a[3] - 1] : null, pass: a[4] ? a[4] - 1 : -1 }; TASTI.forEach((k, i) => { c[k] = !!(a[2] & 1 << i); }); return c; }
/** Quando il comando nuovo non e' ancora arrivato si va avanti con l'ultimo, senza ripetere mosse, finte e palle rubate. */
export const seguita = (a) => [a[0], a[1], a[2] & ~SCATTO];
export const uguali = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && (a[3] || 0) === (b[3] || 0) && (a[4] || 0) === (b[4] || 0);
/** Un comando arrivato dalla rete: numeri interi, mai fuori misura. */
export function valido(a, n) {
  if (!Array.isArray(a) || a.length < 3 || a.length > 5 || !a.every(Number.isInteger)) return null; let [x, z, b, m = 0, p = 0] = a; const l = Math.hypot(x, z); if (l > 100) { x = Math.round(x / l * 100); z = Math.round(z / l * 100); } if (b < 0 || b > 255 || m < 0 || m > MOSSE.length || p < 0 || p > n) return null; return m || p ? [x, z, b, m, p] : [x, z, b];
}

// ------------------------------------------------------------------ copia e spedizione
function versa(v, o, fissi, f) { for (const k in v) if (!fissi.has(k)) o[k] = f(v[k], k); for (const k in o) if (!fissi.has(k) && !(k in v)) o[k] = undefined; }
/** Copia lo stato di a dentro b, che tiene i propri oggetti giocatore e palla. giro[i] = posto in b del giocatore i di a. */
export function copia(a, b, giro) {
  const gia = new Map(); a.players.forEach((p, i) => gia.set(p, b.players[giro ? giro[i] : i])); gia.set(a.ball, b.ball);
  const f = (v, k) => {
    if (v === null || typeof v !== 'object' || k === 'path') return v; let o = gia.get(v); if (o) return o;
    if (Array.isArray(v)) { gia.set(v, o = new Array(v.length)); for (let i = 0; i < v.length; i++) o[i] = f(v[i]); if (v.v) o.v = f(v.v); /* presa della palla: posizione e velocita' */ } else if (v instanceof Set) { gia.set(v, o = new Set()); for (const e of v) o.add(f(e)); } else { gia.set(v, o = {}); for (const q in v) o[q] = f(v[q], q); } return o;
  };
  versa(a, b, FISSI, f); a.players.forEach((p, i) => versa(p, b.players[giro ? giro[i] : i], FISSI_P, f)); versa(a.ball, b.ball, NIENTE, f); return b;
}
/** Lo stato in una forma che si puo' spedire. Il rimbalzo previsto non viaggia: si ricalcola. */
export function impacca(s) {
  const P = s.players, f = (v) => typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v === null || typeof v !== 'object' ? v : P.includes(v) ? { '@': v.id } : Array.isArray(v) ? (v.v ? { $: v.map(f), v: f(v.v) } : v.map(f)) : v instanceof Set ? { '#': [...v].map(f) } : g(v, NIENTE), g = (v, fissi) => { const o = {}; for (const k in v) if (!fissi.has(k) && k !== 'rb' && v[k] !== undefined) o[k] = f(v[k]); return o; };
  return { s: g(s, FISSI), p: P.map(p => g(p, FISSI_P)), b: g(s.ball, NIENTE) };
}
export function spacca(s, d) {
  const P = s.players, f = (v) => v === null || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(f) : '@' in v ? P[v['@']] : '#' in v ? new Set(v['#'].map(f)) : '$' in v ? Object.assign(v.$.map(f), { v: f(v.v) }) : g(v), g = (v) => { const o = {}; for (const k in v) o[k] = f(v[k]); return o; };
  versa(d.s, s, FISSI, f); P.forEach((p, i) => versa(d.p[i], p, FISSI_P, f)); versa(d.b, s.ball, NIENTE, f); s.rb = null; s.foresee(); return s;
}

// ------------------------------------------------------------------ dal punto di vista di chi gioca
/** Ognuno vede se stesso e la propria squadra dalla parte "di casa": si scambiano le due squadre, e con loro i lati del campo. */
export function specchia(v) { for (const k of ['score', 'fouls', 'to', 'byQ']) v[k] = [v[k][1], v[k][0]]; v.poss ^= 1; v.arrow ^= 1; v.side = -v.side; if (v.run.t >= 0) v.run.t ^= 1; if (v.ball.last >= 0) v.ball.last ^= 1; for (const o of [v.next, v.toReq, v.tout]) if (o && o.team >= 0) o.team ^= 1; }
export function voltaEvento(e, giro, volta) { const o = { ...e }; for (const k of ['pid', 'on', 'a', 'b']) if (Number.isInteger(o[k])) o[k] = giro[o[k]]; if (o.type === 'pass') o.to = giro[o.to]; if (o.ast >= 0) o.ast = giro[o.ast]; if (volta) { if (o.team >= 0) o.team ^= 1; if (o.winner >= 0) o.winner ^= 1; } return o; }
export { Sim };
