/* Elenco dei file della versione online, con misura e impronta, per caricarli e controllarli uno per uno. */
import { createHash } from 'node:crypto'; import { readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { extname, join } from 'node:path';
const qui = new URL('..', import.meta.url).pathname, VIA = new Set(readFileSync(join(qui, '.assetsignore'), 'utf8').split('\n').map(r => r.trim()).filter(Boolean)), SERVER = ['online/worker.js', 'online/campo.js', 'src/sim.js', 'src/ai.js', 'src/ball.js', 'src/moves.js', 'src/stato.js', 'src/ruoli.js'];
const cerca = (d) => readdirSync(join(qui, d), { withFileTypes: true }).flatMap(f => !d && (VIA.has(f.name) || f.name === '_headers') ? [] : f.isDirectory() ? cerca(d + f.name + '/') : [d + f.name]);
const voce = (p) => { const b = readFileSync(join(qui, p)); return [p, b.length, createHash('sha256').update(b).digest('hex')]; };
const o = { file: cerca('').sort().map(voce), server: SERVER.map(voce), intestazioni: readFileSync(join(qui, '_headers'), 'utf8') };
writeFileSync(join(qui, 'online/elenco.json'), JSON.stringify(o)); console.log(o.file.length, 'file,', o.file.reduce((a, f) => a + f[1], 0), 'byte', [...new Set(o.file.map(f => extname(f[0])))].join(' '));
