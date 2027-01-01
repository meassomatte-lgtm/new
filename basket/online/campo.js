/* La partita vista dalla stanza: decide tutto lei. Nessun collegamento qui dentro, solo comandi che entrano e passi che escono. */
import { Sim, formazione, valido, seguita, allarga, impacca, spacca, FERMO, PASSI } from '../src/stato.js';
const AVANTI = 120, FOTO = 30, MUTO = 30;
const unaVolta = (a) => a[2] & 56 || a[3] || a[4];

export class Campo {
  constructor(carte, seed, a = 11) { this.s = new Sim(formazione(carte, seed, a)); this.n = 0; this.g = carte.map(() => ({ q: new Map(), ult: FERMO, arr: -1, vuoti: 0, resto: null })); this.fine = 0; }
  /** Comandi del giocatore i per i passi n0, n0+1, ... */
  ricevi(i, n0, L) {
    const g = this.g[i]; if (!Number.isInteger(n0) || n0 < 0 || !Array.isArray(L) || L.length > 12) return;
    L.forEach((a, j) => { a = valido(a, this.g.length); const n = n0 + j; if (!a || n >= this.n + AVANTI) return; g.vuoti = 0; /* anche se arriva tardi, chi gioca c'e': non e' un posto vuoto */ if (n > g.arr) g.arr = n; if (n >= this.n) g.q.set(n, a); else { /* in ritardo: una mossa o una palla rubata non va persa */ if (unaVolta(a)) g.resto = a; if (!g.q.size) g.ult = seguita(a); } });
  }
  /** Manda avanti il gioco di due passi e racconta che cosa e' successo. */
  avanti() {
    const t = this.n, c = [], s = this.s, fase = s.phase;
    for (let k = 0; k < PASSI; k++) {
      c.push(this.g.map((g) => {
        let a = g.q.get(this.n); if (a) { g.q.delete(this.n); g.vuoti = 0; } else { g.vuoti++; a = g.vuoti > MUTO ? FERMO : seguita(g.ult); }
        if (g.resto && !unaVolta(a)) a = [a[0], a[1], a[2] | g.resto[2] & 56, g.resto[3] || 0, g.resto[4] || 0]; g.resto = null; g.ult = a; return a;
      })); s.step(c[k].map(allarga)); this.n++;
    }
    if (s.over) this.fine += PASSI; const foto = this.n % FOTO === 0 || s.phase !== fase || s.over && this.fine === PASSI ? this.foto() : null; return { t, c, foto };
  }
  /** Lo stato completo. La stanza riparte proprio da quello che ha spedito: cosi' tutti hanno gli stessi numeri. */
  foto() { const d = impacca(this.s); spacca(this.s, structuredClone(d)); return d; }
  /** Prima di partire o di riprendere: via i comandi vecchi. */
  azzera() { for (const g of this.g) { g.q.clear(); g.ult = FERMO; g.arr = -1; g.vuoti = 0; g.resto = null; } }
  margine(i) { return this.g[i].arr - this.n; }
}
