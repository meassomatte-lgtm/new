// Le dieci squadre: colori ripresi dalle divise di casa, loghi in assets/logos.
// base maglia · shorts pantaloncini · trim bordi collo/maniche · line filetto · side fianchi · belt vita · text numeri · c colori d'interfaccia e campo
export const TEAMS = [
  { id: 'vipers', name: 'Vipers', abb: 'VIP', base: '#5fc52e', shorts: '#15181a', trim: '#14261a', line: '#5fc52e', side: '#15181a', sideLine: '#2d7d1f', strim: '#5fc52e', sline: '#15181a', belt: '#5fc52e', text: '#12331c', stext: '#5fc52e', outline: '#8be25a', style: 'fascia', c: '#5fc52e', c2: '#0e2415', fl: '#0f1f15', sleeve: '#15181a' },
  { id: 'dragons', name: 'Dragons', abb: 'DRA', base: '#4a2380', shorts: '#4a2380', trim: '#e8792b', line: '#f3a257', side: '#e8792b', sideLine: '#f3a257', strim: '#e8792b', sline: '#f3a257', belt: '#e8792b', text: '#f08a3c', stext: '#f08a3c', outline: '#2c1152', style: 'graffi', c: '#e8792b', c2: '#35165f', fl: '#2a1150', sleeve: '#4a2380' },
  { id: 'foxes', name: 'Foxes', abb: 'FOX', base: '#ec6a1c', shorts: '#ec6a1c', trim: '#26282b', line: '#ffffff', side: '#f4f1ec', sideLine: '#26282b', strim: '#26282b', sline: '#ffffff', belt: '#26282b', text: '#ffffff', stext: '#ffffff', outline: '#a03e08', style: 'spalle', c: '#ec6a1c', c2: '#212429', fl: '#1d1f23', sleeve: '#26282b' },
  { id: 'eagles', name: 'Eagles', abb: 'EAG', base: '#9c1424', shorts: '#9c1424', trim: '#cda765', line: '#e9cf98', side: '#cda765', sideLine: '#e9cf98', strim: '#cda765', sline: '#8a0f1d', belt: '#cda765', text: '#dfc083', stext: '#dfc083', outline: '#560812', style: 'piume', c: '#b3182b', c2: '#cda765', fl: '#34080f', sleeve: '#9c1424' },
  { id: 'lions', name: 'Lions', abb: 'LIO', base: '#54248f', shorts: '#54248f', trim: '#cfa75a', line: '#efd79c', side: '#cfa75a', sideLine: '#efd79c', strim: '#cfa75a', sline: '#54248f', belt: '#cfa75a', text: '#e2c27f', stext: '#e2c27f', outline: '#2d0f55', style: 'piume', c: '#6a2fb3', c2: '#cfa75a', fl: '#260d45', sleeve: '#54248f' },
  { id: 'panthers', name: 'Panthers', abb: 'PAN', base: '#15181c', shorts: '#15181c', trim: '#37a9d6', line: '#15181c', side: '#23282e', sideLine: '#37a9d6', strim: '#37a9d6', sline: '#15181c', belt: '#37a9d6', text: '#5cc3ea', stext: '#5cc3ea', outline: '#0a2836', style: 'fascia', c: '#37a9d6', c2: '#0c1116', fl: '#0c1116', sleeve: '#15181c' },
  { id: 'rhinos', name: 'Rhinos', abb: 'RHI', base: '#5d6066', shorts: '#5d6066', trim: '#b3202e', line: '#eceef0', side: '#eceef0', sideLine: '#b3202e', strim: '#b3202e', sline: '#eceef0', belt: '#b3202e', text: '#f4f4f4', stext: '#f4f4f4', outline: '#8a1420', style: 'fascia', c: '#b3202e', c2: '#3b3e43', fl: '#25272b', sleeve: '#2c2e32' },
  { id: 'sharks', name: 'Sharks', abb: 'SHA', base: '#1f9aa0', shorts: '#0f5f7c', trim: '#0d2f45', line: '#ffffff', side: '#0f6f86', sideLine: '#59c9cc', strim: '#ffffff', sline: '#0d2f45', belt: '#0d2f45', text: '#ffffff', stext: '#ffffff', outline: '#0b4055', style: 'onde', c: '#1f9aa0', c2: '#0b3247', fl: '#0b3247', sleeve: '#0d2f45' },
  { id: 'gorillas', name: 'Gorillas', abb: 'GOR', base: '#1f7fe0', shorts: '#14213f', trim: '#14213f', line: '#ffffff', side: '#14213f', sideLine: '#ffffff', strim: '#ffffff', sline: '#1f7fe0', belt: '#14213f', text: '#ffffff', stext: '#ffffff', outline: '#0f1e3d', style: 'fascia', c: '#1f7fe0', c2: '#111d3a', fl: '#111d3a', sleeve: '#14213f' },
  { id: 'falcons', name: 'Falcons', abb: 'FAL', base: '#0f4a30', shorts: '#0f4a30', trim: '#c39c56', line: '#e6cd92', side: '#c39c56', sideLine: '#e6cd92', strim: '#c39c56', sline: '#0f4a30', belt: '#c39c56', text: '#dcbb78', stext: '#dcbb78', outline: '#06281a', style: 'piume', c: '#17734a', c2: '#c39c56', fl: '#08291b', sleeve: '#0f4a30' },
];
export const teamById = (id) => TEAMS.find(t => t.id === id) || TEAMS[0];

const LOGO = {};
export async function loadLogos(ids = TEAMS.map(t => t.id)) {
  await Promise.all(ids.filter(i => !LOGO[i]).map(id => new Promise((ok) => { const im = new Image(); im.onload = im.onerror = ok; im.src = new URL(`../assets/logos/${id}.webp`, import.meta.url).href; LOGO[id] = im; })));
  return LOGO;
}
export const logo = (id) => LOGO[id];
export const logoUrl = (id) => new URL(`../assets/logos/${id}.webp`, import.meta.url).href;
/** Divisa di un giocatore della squadra t. */
export const kitOf = (t, number, name) => ({ ...t, team: t.name, logo: LOGO[t.id], number, name });

// Compagni e avversari: nomi di fantasia, un aspetto diverso per ciascuno.
export const NAMES = ['Rossetti', 'Barlow', 'Okafor', 'Moretti', 'Diallo', 'Hayes', 'Vukic', 'Santoro', 'Whitfield', 'Kovač', 'Amadi', 'Ferrante', 'Coleman', 'Tavares', 'Brandt', 'Gallo', 'Mbaye', 'Prescott', 'Novak', 'Serra', 'Holloway', 'Dubois', 'Conte', 'Jokinen', 'Traoré', 'Villa', 'Lambert', 'Adeyemi', 'Ricci', 'Sterling'];
