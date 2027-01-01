// Time out: chi parla, che cosa dice, chi ascolta, le mani al centro e l'urlo. Solo spettacolo: la partita non lo sa.
import { ss } from './moves.js';

/** Secondi dall'inizio del time out. */
const T = { a0: 2.75, a1: 4.95, b0: 5.15, b1: 7.05, mani: 7.15, conta: 7.75, su: 8.55 };
const somma = (L, k) => L.reduce((s, p) => s + p.stats[k], 0), una = (L) => L[Math.random() * L.length | 0];

/** Che cosa dirsi, guardando come sta andando: [chi comincia, chi risponde]. */
export function frasi(S, team, A, B) {
  const noi = S.players.filter(p => p.team === team), loro = S.players.filter(p => p.team !== team), d = S.score[team] - S.score[1 - team], caldo = [...loro].sort((x, y) => y.stats.pts - x.stats.pts)[0], lungo = noi.filter(p => p !== B).sort((x, y) => y.r.reb - x.r.reb)[0], L = [];
  if (somma(loro, 'tpm') >= 2) L.push(['Usciamo forte sui tiratori: niente triple facili.', 'Sì, e sui blocchi cambiamo sempre.']);
  if (caldo.stats.pts >= 6) L.push([`${caldo.name} ha già ${caldo.stats.pts} punti. Aiutiamo prima!`, 'Lo teniamo lontano dall’area, poi aiuto.']);
  if (somma(noi, 'to') >= 3) L.push([`Già ${somma(noi, 'to')} palle perse: passaggi semplici.`, 'Giusto: due mani sulla palla e calma.']);
  if (somma(loro, 'reb') >= somma(noi, 'reb') + 3) L.push(['Ci stanno mangiando a rimbalzo.', 'Tagliafuori tutti, poi si corre!']);
  if (B.stats.fgm >= 3 && B.stats.fgm * 2 >= B.stats.fga) L.push([`${B.name}, hai la mano calda. Ti cerchiamo!`, 'Un blocco per me: se raddoppiano, scarico.']);
  if (noi.reduce((s, p) => s + p.st, 0) / noi.length < .45) L.push(['Respiriamo. In attacco prendiamoci tempo.', 'Giriamo palla e troviamo il tiro giusto.']);
  if (!L.length || Math.random() < .25) L.push(d >= 6 ? ['Siamo avanti, ma non si molla niente.', 'Una difesa dura e la chiudiamo.'] : d <= -6 ? ['Un possesso alla volta: si parte dalla difesa.', `Poi palla dentro a ${lungo.name}!`] : una([['È tutta aperta: serve una difesa dura.', `Blocco alto di ${lungo.name} e attacco il canestro.`], ['In difesa parliamo: chiamate i blocchi!', `${A.name}, taglia quando ti guardo: la palla arriva.`], ['Palla che gira, e si tira da smarcati.', 'Larghi sull’arco: io attacco e scarico.']]));
  return una(L);
}

export class Consiglio {
  constructor(S, squadre) {
    this.S = S; this.cerchio = [0, 1].map(t => S.players.filter(p => p.team === t).map(p => ({ p, h: S.huddle(p) }))); this.nome = squadre[0].name; this.colore = squadre[0];
    for (const g of this.cerchio) { const c = g[0].h[2]; g.sort((a, b) => a.h[0] - b.h[0] || a.h[1] - b.h[1]); /* il primo e' di faccia alla telecamera */ g.forEach((o, i) => { o.i = i; o.c = c; }); }
    const [B, A] = this.cerchio[0]; this.A = A.p; this.B = B.p; this.testi = frasi(S, 0, this.A, this.B); this.stato = new Map(S.players.map(p => [p, { parla: 0, mani: 0, su: 0, gesto: 0, i: 0, c: [0, 1, 0], look: [0, 0, 0], t: 0, stanco: 0 }]));
  }
  /** Il fumetto di adesso, o null. */
  get voce() {
    const S = this.S, t = S.pt; if (S.tout?.st !== 2) return null; if (t > T.a0 && t < T.a1) return { p: this.A, testo: this.testi[0] }; if (t > T.b0 && t < T.b1) return { p: this.B, testo: this.testi[1] };
    return t > T.su ? { urlo: `${this.nome}!` } : t > T.conta ? { urlo: ['Uno…', 'Uno, due…', 'Uno, due, tre…'][Math.min(2, (t - T.conta) / .26 | 0)], conta: true } : null;
  }
  /** Posa di p per l'animazione. */
  di(p) {
    const t = this.S.pt, g = this.cerchio[p.team], me = g.find(o => o.p === p), i = me.i, q = this.stato.get(p), [, , cx, cz] = me.h, primo = t < T.b0 - .1, chi = g[primo ? 1 : 0] || g[0], parla = chi === me && t > (primo ? T.a0 : T.b0) - .1 && t < (primo ? T.a1 : T.b1);
    q.i = i; q.t = t; q.parla = parla ? 1 : 0; q.gesto = ((t - T.a0) / .95 | 0) % 3; q.stanco = !parla && t < T.mani && i === 2 ? 1 : 0; q.mani = t > T.mani && t < T.su ? ss(t, T.mani, T.mani + .25) : 0; q.su = t >= T.su ? 1 : 0;
    const col = t > T.conta && t < T.su ? Math.max(0, Math.sin((t - T.conta) / .26 * Math.PI)) * .06 : 0; /* le mani battono il conto */ q.c[0] = cx + [-.05, .03, .03][i]; q.c[1] = 1.02 + i * .035 - col; q.c[2] = cz + [0, .04, -.04][i];
    if (q.mani) { q.look[0] = cx; q.look[1] = 1.05; q.look[2] = cz; } else if (q.su) { q.look[0] = cx; q.look[1] = 2.3; q.look[2] = cz; } else { const o = parla ? g[(i + 1 + ((t / 1.3 | 0) % 2)) % g.length] : chi, h = o.h; /* chi parla guarda un po' l'uno e un po' l'altro; gli altri guardano lui */ q.look[0] = h[0]; q.look[1] = o.p.h * .93; q.look[2] = h[1]; }
    return q;
  }
}
