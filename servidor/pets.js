/* [pets 05/12/2026] Servitors e cubics do L2 simulados no SERVIDOR (dono: "matar os humanos": Summoner, Necromancer e Dark Avenger com os pets do L2).
   Dados: prototipo/data/l2_pets.json (tools/l2_dados/extrair_pets_l2.py: status do NPC do aCis + modelo) e data/armas/*.json -> suporte.tipo 'invoca' | 'cubo' | 'pet' | 'apaga' | 'trai' | 'petdebuff'.
   Servitor: segue o dono; ataca o alvo do dono (mob que ele acertou ou jogador inimigo que ele feriu) e defende quem bate no dono ou nele; o mob pode bater no pet
   (o pet entra na lista de alvos do mundo de mobs); morre, acaba o tempo (summonTotalLifeTime do aCis) ou e dispensado ao lancar a mesma invocacao de novo.
   Cubic: flutua junto do dono; a cada `delay` s tem `chance`% de agir no alvo do dono (Storm = raio magico com o power do aCis; Binding = prende 2 s), como o CubicInstance do aCis.
   Formula: status do NPC com as mesmas contas do statusMob (bonus de STR/CON/INT/MEN/DEX e lvMod) e os buffs do aCis (Servitor Haste, Shields, Empowerment...) por comBuffs.
   Ainda fora: cristal D que a invocacao gasta no L2 (o item nao existe no jogo), skills proprias dos pets (cura da Feline Queen etc.) e a aba de acoes (atacar/parar/seguir). */
const fs = require('fs'), path = require('path');
let D = { npcs: {}, tipos: {} }, M_UU = 2.25 / 44.5, dep = null;
const PID = 1000000;                                                                   /* id do pet = PID + id do dono (o mundo de mobs procura o alvo por id) */
function carrega(raiz){ try { D = JSON.parse(fs.readFileSync(path.join(raiz, 'data', 'l2_pets.json'), 'utf8')); M_UU = D.mUU || M_UU; } catch(e){ console.warn('pets: sem data/l2_pets.json', e.message); } }
function liga(d){ dep = d; }
const r2 = v => Math.round(v * 100) / 100;
function nivelTab(tab, lv){ if(!tab || !tab.length) return null; let r = tab[0][1]; for(const n of tab) if(lv >= n[0]) r = n[1]; return r; }
const lvDe = J => (J.pers && J.pers.level) || J.lv || 1;
function base(P){                                                                       /* status do NPC do aCis (mesmas contas do statusMob) */
  const n = P.npc, S = dep.SL2, lm = S.lvMod(n.nivel), i = S.bonus('int', n.int);
  return { lv: n.nivel, mob: true, hpMax: Math.round(n.hp * S.bonus('con', n.con)), pAtk: n.pAtk * S.bonus('str', n.str) * lm, mAtk: n.mAtk * lm * lm * i * i, pDef: n.pDef * lm, mDef: n.mDef * S.bonus('men', n.men) * lm, atkSpd: n.atkSpd, rCrit: n.crit || 4, dexB: S.bonus('dex', n.dex), runSpd: n.runSpd };
}
function status(P, t){ const s = dep.comBuffs(P, base(P), t), hp = dep.bSt(P, 'maxHp', t); if(hp.mul !== 1 || hp.add) s.hpMax = Math.round(s.hpMax * hp.mul + hp.add); return s; }      /* Warrior/Final Servitor: maxHp x1,2 */
const vivo = P => P && !P.morto;
function some(c, J, P, t, motivo){
  if(!P || P.morto) return; P.morto = true; P.mT = t; P.hp = 0;
  dep.envia(J, { t: 'pet', k: 'foi', m: motivo || 'morreu', n: P.nome });
}
/* ---- invocar ---- */
function invoca(c, J, S, t, i){
  const lv = lvDe(J), nid = nivelTab(S.npcs, lv), n = D.npcs[nid]; if(!n) return 'dados';
  let corpo, x = J.x - Math.sin(J.f || 0) * 1.6, z = J.z - Math.cos(J.f || 0) * 1.6, y = J.y;
  if(S.corpo){                                                                          /* Necromancer: precisa de um cadaver de mob perto (TARGET_CORPSE_MOB); cada corpo serve uma vez */
    const W = dep.mundoDe(c); let mo = null, bd = 1e9;
    if(W) for(const q of dep.mobsDoMundo(W)){ if(!q.morto || q.sugado) continue; const d = Math.hypot(q.x - J.x, q.z - J.z); if(d <= (S.raio || 20) + 1 && d < bd){ bd = d; mo = q; } }
    if(!mo) return 'corpo'; mo.sugado = true; mo.mT = t - 99; corpo = mo.id; x = mo.x; z = mo.z; y = mo.y;
  }
  const A = J.pet;
  if(vivo(A)){ some(c, J, A, t, 'dispensado'); if(A.sk === i) return 'ok'; }           /* lancar a mesma invocacao de novo dispensa o pet (a aba de acoes vem depois) */
  const P = { id: PID + J.id, pet: true, dono: J, c, sk: i, npc: n, nid, tipo: n.tipo, nome: n.nome, x, z, y, f: J.f || 0, ate: t + (S.vida || 1200), tAtk: t + .6, st: 0, stAte: 0, morto: false, bL2: null, mp: 0 };
  P.pmax = P.hp = base(P).hpMax; P.mp = Math.round(n.mp || 0); J.pet = P;
  dep.envia(J, { t: 'pet', k: 'veio', n: P.nome, vida: S.vida || 1200, nv: n.nivel });
  dep.difunde(c, { t: 'sup', k: 'invoca', de: J.id, x: r2(x), z: r2(z), c: corpo });      /* c = o corpo usado some (endDecayTask do aCis) */
  return '';
}
function cubo(c, J, S, t, d){
  const lv = lvDe(J), poder = S.cid === 3 && !S.cura ? CURA_CUBIC[Math.max(0, (S.poder || []).filter(n => lv >= n[0]).length - 1)] || CURA_CUBIC[0] : S.cura || nivelTab(S.poder, lv) || 0, alvos = [J];
  if(S.grupo && J.party) for(const Q of c.jog.values()) if(Q !== J && Q.party === J.party && !Q.morto && Math.hypot(Q.x - J.x, Q.z - J.z) <= (S.raio || 30)) alvos.push(Q);      /* Mass Summon Storm Cubic: o grupo todo ganha */
  for(const Q of alvos){
    Q.cubos = (Q.cubos || []).filter(k => k.ate > t && k.cid !== S.cid);
    if(Q.cubos.length >= 2) Q.cubos.shift();                                           /* ate 2 cubics (um de cada tipo) */
    Q.cubos.push({ cid: S.cid, poder, chance: S.chance || 30, delay: S.delay || 10, ate: t + (S.vida || 900), prox: t + 1 + Math.random() * 2 });
    dep.envia(Q, { t: 'pet', k: 'cubo', cid: S.cid, vida: S.vida || 900, n: S.cid === 6 ? 'Binding Cubic' : S.cid === 3 ? 'Life Cubic' : 'Storm Cubic' });
  }
  dep.difunde(c, { t: 'sup', k: 'invoca', de: J.id, x: r2(J.x), z: r2(J.z) });
  return '';
}
/* ---- skills no pet / no pet do inimigo ---- */
function petDe(J, t){ const P = J && J.pet; return vivo(P) ? P : null; }
function inimigos(c, A, t){ const L = []; for(const Q of c.jog.values()){ const P = petDe(Q, t); if(P && Q !== A && !dep.aliadoDe(c, A, Q, t)) L.push(P); } return L; }
function naMira(A, L, alc){ let b = null, bs = 1e9; for(const P of L){ const dx = P.x - A.x, dz = P.z - A.z, d = Math.hypot(dx, dz); if(d > alc + 1) continue; let da = Math.abs(Math.atan2(dx, dz) - (A.f || 0)); if(da > Math.PI) da = 2 * Math.PI - da; if(da > .6 && d > 2.5) continue; const sc = d + da * 6; if(sc < bs){ bs = sc; b = P; } } return b; }
function suporte(c, A, d, m, t){                                                         /* devolve '' (ok) ou o motivo da falha (skfalha) */
  const S = d.suporte;
  if(S.tipo === 'invoca') return invoca(c, A, S, t, m.i | 0);
  if(S.tipo === 'cubo') return cubo(c, A, S, t, d);
  if(S.tipo === 'pet'){
    const P = petDe(A, t); if(!P) return 'pet'; if(Math.hypot(P.x - A.x, P.z - A.z) > (d.range || 18) + 2) return 'longe';
    const lv = lvDe(A);
    if(S.k === 'cura'){ const v = nivelTab(S.tab, lv) || 0; P.hp = Math.min(P.pmax, P.hp + v); dep.envia(A, { t: 'pet', k: 'cura', v }); }
    else if(S.k === 'mp') P.mp += nivelTab(S.tab, lv) || 0;
    else if(S.k === 'limpa'){ if(P.bL2) for(const g in P.bL2) if(P.bL2[g].deb) delete P.bL2[g]; P.presoAte = 0; }
    else if(S.k === 'buff'){ const st = nivelTab(S.stn, lv); if(st && !dep.poeBuff(P, { st, ate: t + (S.dur || 1200), n: S.nome || 'buff', id: d.l2id || 0 }, t)) return 'buffforte'; }
    dep.difunde(c, { t: 'sup', k: 'petsup', de: A.id, x: r2(P.x), z: r2(P.z), fx: S.fx || undefined });
    return '';
  }
  if(S.tipo === 'apaga' || S.tipo === 'trai'){                                           /* Erase / Betray no pet inimigo da mira */
    const P = naMira(A, inimigos(c, A, t), S.raio || 18); if(!P) return 'semalvo';
    if(Math.random() * 100 >= (S.chance || 50)){ dep.envia(A, { t: 'pet', k: 'resistiu', n: P.nome }); return ''; }
    if(S.tipo === 'apaga') some(c, P.dono, P, t, 'apagado'); else { P.traiAte = t + (S.dur || 30); P.traiDe = A; dep.envia(P.dono, { t: 'pet', k: 'traiu', n: P.nome, s: S.dur || 30 }); }
    dep.difunde(c, { t: 'sup', k: 'petsup', de: A.id, x: r2(P.x), z: r2(P.z), fx: S.fx || undefined });
    return '';
  }
  if(S.tipo === 'petdebuff'){                                                            /* Mass Gloom / Mass Surrender to Fire: pets inimigos perto do ponto mirado */
    const alc = Math.min(S.alc || 27, typeof m.dist === 'number' ? m.dist : (S.alc || 27) * .6), px = A.x + Math.sin(A.f || 0) * alc, pz = A.z + Math.cos(A.f || 0) * alc, st = nivelTab(S.stn, lvDe(A));
    let n = 0; for(const P of inimigos(c, A, t)){ if(Math.hypot(P.x - px, P.z - pz) > (S.raio || 6) + 1) continue; if(Math.random() * 100 >= (S.chance || 80)) continue; if(st) dep.poeBuff(P, { st, ate: t + (S.dur || 120), n: S.nome || 'debuff', id: d.l2id || 0, deb: 1 }, t); n++; }
    dep.difunde(c, { t: 'sup', k: 'petsup', de: A.id, x: r2(px), z: r2(pz), fx: S.fx || undefined });
    return '';
  }
  return 'tipo';
}
/* ---- golpe que o pet leva de mob ---- */
function apanha(W, P, ev, t){
  if(!vivo(P)) return; const mo = W.mobDe ? W.mobDe(ev.de) : null; let dano = ev.dmg || 1;
  if(mo && mo.T && mo.T.l2){ const base_ = mo.T.dmg || 1, mul = Math.max(.2, Math.min(4, (ev.dmg || base_) / base_)), r = dep.SL2.fisico(dep.comBuffs(mo, dep.statusMob(mo), t), status(P, t)); dano = Math.max(1, Math.round(r.dano * mul)); }
  P.hp -= dano; dep.envia(P.dono, { t: 'pet', k: 'dano', id: P.id, d: dano }); if(P.hp <= 0) some(P.c, P.dono, P, t, 'morreu');
}
/* ---- o dono acertou alguem: o pet ajuda ---- */
function marcaMob(J, id, t){ J.petAlvo = id; J.petAlvoT = t; J.petAlvoJ = 0; }
function marcaJog(J, V, t){ if(!J || !V || J === V || J.isBot) return; J.petAlvoJ = V.id; J.petAlvoJT = t; J.petAlvo = 0; }
/* ---- laco (TICK do servidor) ---- */
function anda(P, tx, tz, ty, spd, dt, para){
  const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz); if(d < .01) return d;
  P.f = Math.atan2(dx, dz); if(d <= para) return d;
  const k = Math.min(d - para, spd * dt); P.x += dx / d * k; P.z += dz / d * k; if(typeof ty === 'number') P.y = (P.y === undefined ? ty : P.y + (ty - P.y) * Math.min(1, dt * 6)); return d;
}
function alvoMob(c, J, P, W, t){
  if(!W || !W.mobDe) return null;
  if(J.petAlvo && t - (J.petAlvoT || 0) < 15){ const mo = W.mobDe(J.petAlvo); if(mo && !mo.morto && Math.hypot(mo.x - P.x, mo.z - P.z) < 30) return mo; }
  let b = null, bd = 15; for(const mo of dep.mobsDoMundo(W)){ if(mo.morto || !mo.engaj || (mo.alvo !== J.id && mo.alvo !== P.id)) continue; const d = Math.hypot(mo.x - P.x, mo.z - P.z); if(d < bd){ bd = d; b = mo; } }      /* defende o dono e a si mesmo */
  return b;
}
function golpeMob(c, J, P, W, mo, st, t){
  const r = dep.SL2.fisico(st, dep.comBuffs(mo, dep.statusMob(mo), t)), dano = Math.max(1, Math.round(r.dano));
  const dono = !(J.petAlvo === mo.id && t - (J.petAlvoT || 0) < 3);
  const morto = W.hit({ id: J.id, x: P.x, z: P.z, y: P.y }, mo.id, dano, t, true);      /* o abate (XP, drop) vai para o dono */
  dep.envia(J, { t: 'mdan', id: mo.id, d: mo.T.armor ? Math.max(1, Math.round(dano * .85)) : dano, c: r.crit ? 1 : 0, pet: 1 });
  if(morto){ dep.abateMundo(c, W, morto); if(W.aoMatar) W.aoMatar(morto); }
  else if(dono && !mo.foco) mo.alvo = P.id;                                              /* o mob passa a bater no pet quando o dono nao esta batendo nele */
}
/* [01/01/2027] Life Cubic (Cubic.java, classe Heal): a cada 13 s cura quem do grupo, perto, estiver com a menor % de vida e tiver perdido mais que o poder (Cubic Heal 4051, niveis 1 a 8) */
const CURA_CUBIC = [201, 241, 281, 314, 339, 361, 382, 390];
function curaCubo(c, J, k, t){
  let V = null, pc = 1;
  for(const Q of c.jog.values()) if((Q === J || (J.party && Q.party === J.party)) && !Q.morto && Q.hp < Q.pmax && Math.hypot(Q.x - J.x, Q.z - J.z) <= 45 && Q.hp / Q.pmax < pc){ pc = Q.hp / Q.pmax; V = Q; }
  if(V && V.pmax - V.hp > k.poder) dep.curaJog(c, J, V, k.poder, t, 'l2');
}
function tickCubos(c, J, W, t){
  if(!J.cubos || !J.cubos.length) return; J.cubos = J.cubos.filter(k => k.ate > t); if(J.morto) return;
  for(const k of J.cubos){
    if(t < k.prox) continue; k.prox = t + k.delay; if(k.cid === 3){ curaCubo(c, J, k, t); continue; } if(Math.random() * 100 >= k.chance) continue;
    let V = null, mo = null;
    if(J.petAlvoJ && t - (J.petAlvoJT || 0) < 15){ V = c.jog.get(J.petAlvoJ); if(!V || V.morto || Math.hypot(V.x - J.x, V.z - J.z) > 20 || dep.aliadoDe(c, J, V, t)) V = null; }
    if(!V) mo = alvoMob(c, J, J, W, t);
    if(mo && Math.hypot(mo.x - J.x, mo.z - J.z) > 20) mo = null;
    if(!V && !mo) continue;
    const ax = V ? V.x : mo.x, az = V ? V.z : mo.z;
    dep.difunde(c, { t: 'cubo', de: J.id, cid: k.cid, x: r2(ax), z: r2(az) });
    if(k.cid === 6){ if(V) dep.ccJog(c, J, V, { e: 'prende', t: 2 }, t); else if(W.controla) W.controla(J, mo.id, 'prende', 2, t); continue; }      /* Binding Cubic: prende 2 s (regra DN) */
    if(V){ const r = dep.SL2.magico(dep.statusDe(J, t), dep.statusDe(V, t), k.poder); dep.fere(c, J, V, 0, t, 0, { fixo: Math.max(1, Math.round(r.dano)) }); }
    else { const r = dep.SL2.magico(dep.statusDe(J, t), dep.comBuffs(mo, dep.statusMob(mo), t), k.poder), dano = Math.max(1, Math.round(r.dano)), morto = W.hit(J, mo.id, dano, t, true); dep.envia(J, { t: 'mdan', id: mo.id, d: mo.T.armor ? Math.max(1, Math.round(dano * .85)) : dano, c: r.crit ? 1 : 0, pet: 1 }); if(morto){ dep.abateMundo(c, W, morto); if(W.aoMatar) W.aoMatar(morto); } }
  }
}
function tick(c, t, dt){
  const W = dep.mundoDe(c);
  for(const J of c.jog.values()){
    tickCubos(c, J, W, t);
    const P = J.pet; if(!P) continue;
    if(P.c !== c){ J.pet = null; continue; }                                             /* mudou de mapa: o pet fica para tras */
    if(P.morto){ if(t - P.mT > 3) J.pet = null; continue; }
    if(t > P.ate){ some(c, J, P, t, 'tempo'); continue; }
    const st = status(P, t); if(st.hpMax !== P.pmax){ P.hp = Math.round(P.hp * st.hpMax / Math.max(1, P.pmax)); P.pmax = st.hpMax; }
    P.hp = Math.min(P.pmax, P.hp + P.pmax * .003 * dt);                                  /* regeneracao lenta (hpRegen do NPC) */
    const spd = (st.runSpd || P.npc.runSpd || 120) * M_UU * (P.presoAte > t ? 0 : 1), atk = t >= P.tAtk;
    if(P.stAte < t) P.st = 0;
    if(P.traiAte > t){                                                                   /* Betray: ataca o proprio dono */
      if(J.morto) continue; const d = anda(P, J.x, J.z, J.y, spd, dt, 1.6);
      if(d <= 2.4 && atk){ P.tAtk = t + dep.SL2.intervaloGolpe(st); P.st = 2; P.stAte = t + .5; const r = dep.SL2.fisico(st, dep.statusDe(J, t)); dep.fere(c, P.traiDe && c.jog.get(P.traiDe.id) === P.traiDe ? P.traiDe : J, J, 0, t, 0, { fixo: Math.max(1, Math.round(r.dano)) }); }
      continue;
    }
    let V = null; if(J.petAlvoJ && t - (J.petAlvoJT || 0) < 15){ V = c.jog.get(J.petAlvoJ); if(!V || V.morto || V.hp <= 0 || Math.hypot(V.x - P.x, V.z - P.z) > 30 || dep.aliadoDe(c, J, V, t)) V = null; }
    const mo = V ? null : alvoMob(c, J, P, W, t);
    if(V || mo){
      const tx = V ? V.x : mo.x, tz = V ? V.z : mo.z, ty = V ? V.y : mo.y, alc = 1.6 + (mo ? Math.min(2, (mo.T && mo.T.size) || .8) : .3);
      const d = anda(P, tx, tz, ty, spd, dt, alc);
      if(d <= alc + .5 && atk){
        P.tAtk = t + dep.SL2.intervaloGolpe(st); P.st = 2; P.stAte = t + .5;
        if(V){ const r = dep.SL2.fisico(st, dep.statusDe(V, t)); dep.fere(c, J, V, 0, t, 0, { fixo: Math.max(1, Math.round(r.dano)) }); }
        else golpeMob(c, J, P, W, mo, st, t);
      }
      continue;
    }
    const d = Math.hypot(J.x - P.x, J.z - P.z);
    if(d > 40){ P.x = J.x - Math.sin(J.f || 0) * 1.6; P.z = J.z - Math.cos(J.f || 0) * 1.6; P.y = J.y; continue; }      /* ficou muito para tras: aparece junto do dono */
    const ox = J.x + Math.sin((J.f || 0) + 2.4) * 1.7, oz = J.z + Math.cos((J.f || 0) + 2.4) * 1.7;      /* atras e ao lado do dono */
    if(Math.hypot(ox - P.x, oz - P.z) > .8) anda(P, ox, oz, J.y, spd, dt, .3);
  }
}
/* pets vivos do canal entram como alvo do mundo de mobs */
function comPets(lista){ const o = lista.slice(); for(const J of lista){ const P = J.pet; if(vivo(P) && P.c && !(P.traiAte > 0 && false)) o.push(P); } return o; }
function snap(c, A, aoi){
  const p = [], q = [];
  for(const J of c.jog.values()){
    if(Math.abs(J.x - A.x) > aoi || Math.abs(J.z - A.z) > aoi) continue;
    const P = J.pet; if(P && P.c === c) p.push([P.id, J.id, P.tipo, r2(P.x), r2(P.z), r2(typeof P.y === 'number' ? P.y : 0), Math.round(P.f * 10) / 10, Math.round(P.hp), P.pmax, P.st, P.morto ? 1 : 0, P.nome, P.npc.nivel]);
    if(J.cubos) for(const k of J.cubos) q.push([J.id, k.cid]);
  }
  return { p, q };
}
function solta(J){ J.pet = null; J.cubos = null; }
/* [26/12/2026] Transfer Pain (transDam do aCis): `pct`% do dano do dono vai para o servitor perto (30 uu x .03 = 27 m), que fica com pelo menos 1 de vida */
function divide(J, dano, pct, t){ const P = J && J.pet; if(!(pct > 0) || !P || P.morto || Math.hypot(P.x - J.x, P.z - J.z) > 27) return dano; const q = Math.min(Math.floor(P.hp - 1), Math.floor(dano * pct / 100)); if(q <= 0) return dano; P.hp -= q; dep.envia(J, { t: 'pet', k: 'dano', id: P.id, d: q }); return Math.max(1, dano - q); }
/* cubic dado por NPC (Newbie Guide): mesma regra de sempre, sem skill do jogador */
const daCubo = (c, J, S, t) => cubo(c, J, S, t, {});
module.exports = { daCubo, divide, carrega, liga, suporte, apanha, marcaMob, marcaJog, tick, comPets, snap, solta, PID, dados: () => D };
