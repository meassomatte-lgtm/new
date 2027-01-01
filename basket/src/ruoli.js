// I ruoli e le loro abilita'. Li leggono sia il gioco sia la stanza online.
export const ROLES = {
  completo: { name: 'Completo', text: 'Sa fare tutto', r: { spd: .74, hnd: .74, thr: .72, mid: .74, fin: .74, def: .68, stl: .60, blk: .50, reb: .58, str: .58, dnk: .68, ft: .78 } },
  regista: { name: 'Playmaker', text: 'Palleggio e assist', r: { spd: .86, hnd: .92, thr: .72, mid: .70, fin: .68, def: .62, stl: .70, blk: .28, reb: .40, str: .40, dnk: .48, ft: .82 } },
  tiratore: { name: 'Tiratore', text: 'Micidiale da fuori', r: { spd: .72, hnd: .70, thr: .94, mid: .88, fin: .60, def: .58, stl: .52, blk: .36, reb: .45, str: .46, dnk: .46, ft: .92 } },
  schiacciatore: { name: 'Ala volante', text: 'Penetra e schiaccia', r: { spd: .84, hnd: .72, thr: .54, mid: .62, fin: .88, def: .66, stl: .56, blk: .62, reb: .66, str: .66, dnk: .96, ft: .66 } },
  centro: { name: 'Centro', text: 'Rimbalzi e stoppate', r: { spd: .52, hnd: .46, thr: .40, mid: .56, fin: .84, def: .78, stl: .42, blk: .92, reb: .94, str: .94, dnk: .88, ft: .58 } } };
