// Salvataggio: ogni valore letto viene controllato, quelli non validi tornano a quello di partenza.
// Una copia di riserva subentra se il salvataggio principale e' illeggibile.
import { TEAMS } from './teams.js';
import { DEFAULT_LOOK, HAIRS, BEARDS, FACES, SHOES, SKIN_TONES, HAIR_COLORS, EYES } from './characters.js';
import { ROLES } from './game.js';
import { SOUND } from './audio.js';
const KEY = 'palasport', BAK = 'palasport-copia';
export const DEF = { me: { name: 'Rookie', number: 7, role: 'completo', look: { ...DEFAULT_LOOK, race: 'caucasian', tone: 2, hair: 'corto', hairColor: 2, beard: 'ombra', eyes: 1, noseWide: 0, lips: .1 } }, cfg: { home: 'vipers', away: 'dragons', mode: 'quarti', qlen: 120, target: 21, diff: 0, opp: 1 }, opt: { quality: 'auto', vol: .8, cam: 'azione', hints: true, full: true, shake: true, gri: true, left: false, tsize: 1, tip: false, tipc: false, tipr: false, snd: { ...SOUND } } };

const ids = (L) => L.map(e => e.id), num = (a, b) => (v) => typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : undefined, int = (a, b) => (v) => Number.isInteger(v) && v >= a && v <= b ? v : undefined, one = (...L) => (v) => L.includes(v) ? v : undefined;
const like = (d) => typeof d === 'boolean' ? (v) => typeof v === 'boolean' ? v : undefined : /^#/.test(d) ? (v) => /^#[0-9a-f]{6}$/i.test(v) ? v : undefined : typeof d === 'number' ? num(-1, 1) : (v) => typeof v === 'string' ? v : undefined;
/** Regole per i campi che accettano solo certi valori; gli altri devono avere lo stesso tipo di quello di partenza. */
const RULES = {
  me: { name: (v) => typeof v === 'string' ? v.slice(0, 12) : undefined, number: int(0, 99), role: one(...Object.keys(ROLES)) },
  look: { gender: one('m', 'f'), race: one('african', 'caucasian', 'asian', 'mix'), tone: int(0, SKIN_TONES.length - 1), face: one(...ids(FACES)), lips: num(0, 1), height: num(1.75, 2.15), hair: one(...ids(HAIRS)), hairColor: int(0, HAIR_COLORS.length - 1), beard: one(...ids(BEARDS)), brows: int(0, 3), eyes: int(0, EYES.length - 1), glasses: one('no', 'vista', 'sport'), socks: one('alte', 'basse'), shoeModel: one(...ids(SHOES)) },
  cfg: { home: one(...ids(TEAMS)), away: one(...ids(TEAMS)), mode: one('quarti', 'punti'), qlen: one(60, 120, 180, 300), target: one(11, 15, 21, 31), diff: int(0, 3), opp: int(0, 2) },
  opt: { quality: one('auto', 'alta', 'media', 'bassa'), vol: num(0, 1), cam: one('azione', 'tv'), tsize: num(.8, 1.3) }, snd: { mv: num(0, 1), cv: num(0, 1), fv: num(0, 1), vv: num(0, 1) } };
function clean(d, s, group) {
  const o = {}, R = RULES[group] || {}; for (const k in d) { const v = s && typeof s === 'object' ? s[k] : undefined; if (d[k] && typeof d[k] === 'object') o[k] = clean(d[k], v, k); else { const w = v === undefined || v === null ? undefined : (R[k] || like(d[k]))(v); o[k] = w === undefined ? d[k] : w; } } return o;
}
/** Controlla il giocatore di un'altra persona (o arrivato con un link), come si fa con i salvataggi. */
export const pulisci = (me) => clean(DEF.me, me, 'me');
const read = (k) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } };
export function load() { const s = clean(DEF, read(KEY) || read(BAK) || {}); if (s.cfg.home === s.cfg.away) s.cfg.away = TEAMS.find(t => t.id !== s.cfg.home).id; return s; }
export function arriva(s, o) { s.me = pulisci(o?.me); const h = RULES.cfg.home(o?.home); if (h) { if (s.cfg.away === h) s.cfg.away = s.cfg.home; s.cfg.home = h; } }
export function store(s) { try { const t = JSON.stringify(s); localStorage.setItem(KEY, t); return true; } catch { return false; } }
/** Da chiamare quando il gioco e' partito bene: da qui in poi questa e' la copia di riserva. */
export function backup(s) { try { localStorage.setItem(BAK, JSON.stringify(s)); } catch { } }
