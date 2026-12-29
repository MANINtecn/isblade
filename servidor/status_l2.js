'use strict';
/* Status e dano NATIVOS do L2 (fase 5, dono 02/12/2026: "tudo igual ao L2 nativo"). Formulas do aCis (Formulas.java + skills/funcs/Func*Mod.java):
     P.Atk = (P.Atk da arma, ou o base da classe sem arma) x bonus STR x (nivel+89)/100
     M.Atk = (M.Atk da arma, ou o base) x nivelMod^2 x bonus INT^2
     P.Def = (base da classe - valor "nu" de cada peca vestida + P.Def das pecas) x nivelMod       (nu: elmo 12, peitoral 31 | 15 mago, calca 18 | 8 mago, luvas 8, botas 7)
     M.Def = (base - joias nuas (colar 13, brincos 9+9, aneis 5+5) + M.Def das joias) x bonus MEN x nivelMod
     HP max = tabela da classe no nivel x bonus CON;  MP max = tabela x bonus MEN
   Golpe fisico = 70 x P.Atk / P.Def (critico x2; soulshot dobra o P.Atk); skill fisica = 70 x (P.Atk + poder) / P.Def; magia = 91 x raiz(M.Atk) / M.Def x poder (spiritshot x2 no M.Atk; critico magico x4).
   Dados: prototipo/data/l2_status.json (tools/l2_dados/extrair_status_l2.py) e as pecas em prototipo/data/itens.json (campo l2). */
const fs = require('fs'), path = require('path');
let N = null, ITENS = null, BASES = {};
function carrega(raiz){
  const ler = f => JSON.parse(fs.readFileSync(path.join(raiz, 'data', f), 'utf8'));
  N = ler('l2_status.json'); ITENS = ler('itens.json'); BASES = {}; (ITENS.bases || []).forEach(b => { BASES[b.id] = b; });
  try { CONJ = ler('l2_conjuntos.json'); } catch(e){ console.warn('sem l2_conjuntos.json:', e.message); }
  for(const k in (ITENS.migra || {})) if(!BASES[k] && BASES[ITENS.migra[k]]) BASES[k] = BASES[ITENS.migra[k]];
  return N;
}
const BON = { str: [1.036, 34.845], int: [1.020, 31.375], dex: [1.009, 19.360], wit: [1.050, 20.000], con: [1.030, 27.632], men: [1.010, -0.060] };
const bonus = (k, v) => Math.floor(Math.pow(BON[k][0], Math.min(99, Math.max(0, Math.round(v))) - BON[k][1]) * 100 + .5) / 100;
const lvMod = lv => (100 - 11 + (lv | 0)) / 100;

/* classe do jogo -> molde do aCis (raca + Fighter|Mystic) */
const MAGOS = new Set(['humanmystic', 'elvenmystic', 'darkmystic', 'humanwizard', 'elvenwizard', 'darkwizard', 'cleric', 'elemental', 'spellsinger', 'spellhowler', 'bishop', 'l2mystic', 'mago', 'clerico', 'necromancer', 'warlock', 'prophet', 'archmage', 'soultaker', 'arcanalord', 'cardinal', 'hierophant', 'elvenoracle', 'elementalsummoner', 'elvenelder', 'mysticmuse', 'elementalmaster', 'evassaint', 'shillienoracle', 'phantomsummoner', 'shillienelder', 'stormscreamer', 'spectralmaster', 'shilliensaint']);
const RACA = {}; 'elvenfighter elfknight templeknight evastemplar swordsinger swordmuse elvenscout plainswalker windrider silverranger moonlightsentinel elvenmystic elvenwizard spellsinger mysticmuse elementalsummoner elementalmaster elvenoracle elvenelder evassaint'.split(' ').forEach(c => { RACA[c] = 'elven'; });
'darkfighter palusknight shillienknight shillientemplar bladedancer spectraldancer assassin abysswalker ghosthunter phantomranger ghostsentinel darkmystic darkwizard spellhowler stormscreamer phantomsummoner spectralmaster shillienoracle shillienelder shilliensaint'.split(' ').forEach(c => { RACA[c] = 'dark'; });      /* [26/12/2026] a lista estava pela metade: 28 classes de elfo e elfo negro (as 3as profissoes, os ageis, os suportes) lutavam com atributos de humano */
const ehMago = classe => MAGOS.has(classe);
const molde = classe => (RACA[classe] || 'human') + (ehMago(classe) ? 'Mystic' : 'Fighter');
const NU = { helmet: 12, chest: [31, 15], legs: [18, 8], gloves: 8, boots: 7 };
const NU_JOIA = { neck: 13, rear: 9, lear: 9, rfinger: 5, lfinger: 5 };
const nuDe = (slot, mago) => { const v = NU[slot]; return Array.isArray(v) ? v[mago ? 1 : 0] : v; };

/* itens vestidos -> { arma, pecas:{slot:l2}, joias:{slot:l2} } (a partir do inventario salvo ou de uma lista de bases) */
/* [26/12/2026] bonus de SET COMPLETO e ESCUDO do L2 (data/l2_conjuntos.json): antes so apareciam na janela do item */
let CONJ = { sets: [], escudos: {} };
const ESTRUT = ['chest', 'legs', 'helmet', 'gloves', 'boots'];
function conjuntoDe(eqBases){
  const o = { ops: [], atr: null, nome: '' }, id = s => (eqBases[s] && eqBases[s].l2 && eqBases[s].l2.id) | 0; if(!id('chest')) return o;
  for(const S of CONJ.sets){ if(S.p.chest !== id('chest') || !ESTRUT.every(s => !S.p[s] || S.p[s] === id(s))) continue;
    o.nome = S.n; o.atr = S.atr || null; o.ops = S.ops.slice(); if(S.escudo && S.escudo === id('shield')) o.ops = o.ops.concat(S.eops);
    if(S.e6 && ESTRUT.every(s => !S.p[s] || ((eqBases[s]._en | 0) >= 6))) o.ops = o.ops.concat(S.e6); break; }
  return o;
}
/* encantamento (aCis FuncEnchant original): os 3 primeiros valem um tanto e os seguintes o dobro (arma) ou o triplo (defesa) */
const ENC_P = { S: [5, 6, 10], A: [4, 5, 8], B: [3, 4, 6], C: [3, 4, 6], D: [2, 2, 4] }, ENC_M = { S: 4, A: 3, B: 3, C: 3, D: 2 };
const encPAtk = (grau, arma, en) => { const q = ENC_P[grau]; return q && en > 0 ? q[arma === 'BOW' ? 2 : /^(BIGBLUNT|BIGSWORD|DUALFIST|DUAL)$/.test(arma || '') ? 1 : 0] * (Math.min(3, en) + 2 * Math.max(0, en - 3)) : 0; };
const encMAtk = (grau, en) => (ENC_M[grau] || 0) * (Math.min(3, en) + 2 * Math.max(0, en - 3)), encDef = en => Math.min(3, en) + 3 * Math.max(0, en - 3);
function vestido(eqBases){
  const o = { arma: null, pecas: {}, joias: {} };
  for(const s in eqBases){ const b = eqBases[s]; if(!b || !b.l2) continue;
    if(s === 'weapon') o.arma = b.l2; else if(NU[s] !== undefined) o.pecas[s] = b.l2; else if(NU_JOIA[s] !== undefined) o.joias[s] = b.l2; }
  return o;
}
function basesDoPers(pers){
  const inv = pers.inv || {}, itens = inv.items || [], eq = inv.equip || {}, out = {};
  for(const s in eq){ const it = itens.find(i => i.uid === eq[s]); if(it) out[s] = BASES[it.base] || null; if(it && out[s]) out[s] = Object.assign({}, out[s], { _en: it.en | 0 }); }
  return out;
}

/* [itens 03/12] penalidade de grau do aCis (Player.refreshExpertisePenalty + PlayerStatus): a expertise e o maior grau liberado pelo nivel
   (itens.json -> graus: D 20, C 40, B 52, A 61, S 76). Arma acima = -20 de precisao; cada peca acima = 1 ponto (peca inteira = 2, ate 4):
   corrida e conjuracao x0,84 por ponto e -2 de evasao por ponto. */
const ORDEM_GRAU = ['sem', 'D', 'C', 'B', 'A', 'S'];
function penalidadeGrau(lv, eqBases){
  const G = (ITENS && ITENS.graus) || {}; let exp = 0;
  ORDEM_GRAU.forEach((g, i) => { if(G[g] && lv >= (G[g].nivel | 0)) exp = i; });
  let arma = false, armadura = 0;
  for(const s in (eqBases || {})){ const b = eqBases[s]; if(!b) continue; const gi = ORDEM_GRAU.indexOf(b.grau || 'sem'); if(gi <= exp) continue;
    if(s === 'weapon') arma = true; else armadura += b.full ? 2 : 1; }
  return { arma, armadura: Math.min(4, armadura), expertise: ORDEM_GRAU[exp] };
}

/* [arqueiros 29/12/2026] por tipo de arma (aCis items/*.xml): precisao somada (accCombat) e variacao do dano (random_damage, %; as outras 10) */
const ACC_ARMA = { BOW: -3, DAGGER: -3, POLE: -3, BLUNT: 4, BIGBLUNT: 4, DUALFIST: 4, FIST: 4 }, RND_ARMA = { BOW: 5, DAGGER: 5, DUALFIST: 5, FIST: 5, BLUNT: 20, BIGBLUNT: 20 };

/* status completos de quem tem nivel, classe e itens (classe -> molde; bots usam o conjunto do grau) */
function status(classe, lv, eqBases){
  const cjS = conjuntoDe(eqBases || {}), t0 = N.classes[molde(classe)], t = cjS.atr ? Object.assign({}, t0) : t0; if(cjS.atr) for(const k in cjS.atr) t[k] = Math.max(1, t[k] + cjS.atr[k]);      /* set que muda STR, CON, INT... */
  const mago = ehMago(classe), v = vestido(eqBases || {}), L = Math.max(1, lv | 0), lm = lvMod(L);
  const tb = (N.tabelas || {})[classe] || t, noNv = q => q[Math.min(L, q.length) - 1];      /* [26/12/2026] vida, MP e CP da propria profissao (aCis: cada classe tem a sua tabela; antes todas usavam a da classe inicial) */
  const en = (eqBases && eqBases.weapon && eqBases.weapon._en) | 0;
  let pd = t.pDef; for(const s in v.pecas){ pd += (v.pecas[s].pDef || 0) - nuDe(s, mago) + encDef((eqBases[s] && eqBases[s]._en) | 0); }
  let md = t.mDef; for(const s in v.joias){ md += (v.joias[s].mDef || 0) - NU_JOIA[s] + encDef((eqBases[s] && eqBases[s]._en) | 0); }
  const eS = eqBases && eqBases.shield, esc = eS && eS.l2 && CONJ.escudos[eS.l2.id];
  const wP = v.arma ? (v.arma.pAtk || 0) : t.pAtk, wM = v.arma ? (v.arma.mAtk || 0) : t.mAtk, grA = (eqBases && eqBases.weapon && eqBases.weapon.grau) || 'sem', encP = en ? encPAtk(grA, v.arma && v.arma.arma, en) : 0, encM = en ? encMAtk(grA, en) : 0;
  const iT = bonus('int', t.int), mT = bonus('men', t.men), cT = bonus('con', t.con), dB = bonus('dex', t.dex), aE = Math.sqrt(Math.round(t.dex)) * 6 + L;
  const pen = penalidadeGrau(L, eqBases), pK = Math.pow(0.84, pen.armadura);
  return { lv: L, classe, mago, rCrit: v.arma ? (v.arma.rCrit || 8) : 4, atkSpd: v.arma ? (v.arma.pAtkSpd || 300) : 300,
    pAtk: (wP + encP) * bonus('str', t.str) * lm, mAtk: (wM + encM) * lm * lm * iT * iT, pDef: pd * lm, mDef: md * mT * lm,
    hpMax: Math.round(noNv(tb.hp) * cT), mpMax: Math.round(noNv(tb.mp) * mT), dexB: dB, strB: bonus('str', t.str),
    cpMax: Math.round(noNv(tb.cp || tb.hp) * cT),                                       /* CP = tabela da classe x bonus CON (aCis FuncMaxCpMul) */
    cpReg: Math.max(1, ((t.hpReg || 1.5) + (L > 10 ? (L - 1) / 10 : .5)) * lm * cT),                                     /* CP a cada 3 s (aCis calcCpRegen; parado x1,1, correndo x0,7) */
    mpReg: Math.max(1, (0.9 + 0.3 * ((L - 1) / 10)) * lm * mT),                                                          /* MP a cada 3 s (aCis calcMpRegen; parado x1,1, correndo x0,7) */
    acc: Math.floor(aE) + ((v.arma && ACC_ARMA[v.arma.arma]) || 0) - (pen.arma ? 20 : 0), rnd: ((v.arma && RND_ARMA[v.arma.arma]) || 10) / 100, eva: Math.floor(aE) - 2 * pen.armadura - (esc ? 8 : 0),                                                                             /* precisao e esquiva = raiz(DEX) x 6 + nivel (aCis FuncAtkAccuracy / FuncAtkEvasion) */
    castSpd: Math.floor(333 * bonus('wit', t.wit) * pK), runSpd: Math.floor((t.runSpd || 115) * dB * pK), mReuse: 1, pReuse: 1,                /* conjuracao 333 x WIT; velocidade = runSpd da classe x DEX (x penalidade de grau) */
    shR: esc ? esc[0] : 0, shD: esc ? esc[1] + encDef(eS._en | 0) : 0, shA: 120, conjunto: cjS.nome || undefined, _ops: cjS.ops,      /* escudo: chance de bloqueio (x bonus DEX), defesa e angulo */
    pen,                                                                                                                  /* penalidade de grau: { arma, armadura (0-4), expertise } */
    carga: Math.floor(69000 * cT),                                                                                         /* carga maxima = 69000 x bonus CON (aCis getMaxLoad) */
    atr: { str: t.str, dex: t.dex, con: t.con, int: t.int, wit: t.wit, men: t.men } };
}
const statusPers = pers => status(pers.classe, pers.level, basesDoPers(pers));

/* conjunto de um bot: o melhor item de cada lugar do grau (armadura do tipo da classe) */
const SEM_GRAU = ['sem', 'D', 'C'];
function melhor(slot, grau, tipoArm, ehArma, mago){
  const c = (ITENS.bases || []).filter(b => b.slot === slot && b.grau === grau && b.l2 && (!tipoArm || b.tipo === tipoArm) && (!ehArma || (mago ? b.l2.tipo && /mago|cajado/.test(b.l2.tipo) : b.l2.tipo === 'arma 1 mao')));
  const k = slot === 'weapon' ? (mago ? 'mAtk' : 'pAtk') : (slot === 'neck' || slot === 'rear' || slot === 'lear' || slot === 'rfinger' || slot === 'lfinger') ? 'mDef' : 'pDef';
  return c.sort((a, b) => (b.l2[k] || 0) - (a.l2[k] || 0))[0] || null;
}
const TANQUES = /knight|paladin|avenger|templar|guardiao/;
function statusBot(classe, lv, grau){
  grau = grau || (lv >= 40 ? 'C' : lv >= 20 ? 'D' : 'sem'); const mago = ehMago(classe), tipo = mago ? 'robe' : 'heavy', eq = {};
  eq.weapon = melhor('weapon', grau, null, true, mago);
  for(const s of ['chest', 'legs']) eq[s] = melhor(s, grau, tipo);
  for(const s of ['helmet', 'gloves', 'boots']) eq[s] = melhor(s, grau); if(TANQUES.test(classe)) eq.shield = melhor('shield', grau);
  for(const s of ['neck', 'rear', 'lear', 'rfinger', 'lfinger']) eq[s] = melhor(s, grau);
  return status(classe, lv, eq);
}

/* mob: base do aCis x os mesmos modificadores do jogador (nivel, STR/INT/MEN/CON) */
function statusMob(tipo, nivelPadrao){
  let m = N.mobs[tipo], lv = m && m.nivel; if(!m){ lv = nivelPadrao || 1; m = N.porNivel[Math.min(85, Math.max(1, lv))] || N.porNivel[20]; }
  const lm = lvMod(lv), i = bonus('int', m.int);
  return { lv, mob: true, hpMax: Math.round(m.hp * bonus('con', m.con)), pAtk: m.pAtk * bonus('str', m.str) * lm, mAtk: m.mAtk * lm * lm * i * i, pDef: m.pDef * lm, mDef: m.mDef * bonus('men', m.men) * lm, atkSpd: m.atkSpd, rCrit: m.crit || 4, dexB: bonus('dex', m.dex), mpMax: Math.round((m.mp || 0) * bonus('men', m.men)), cla: m.cla || null, claR: (m.claR || 0) * .03, andar: (m.walkSpd || 0) * .05 };      /* claR: alcance do pedido de ajuda (escala 0,03 das skills) */
}

/* dano */
const aleat = (p) => 1 - (p || .1) + Math.random() * 2 * (p || .1);                     /* arma: random_damage 5-10% no aCis */
function fisico(A, V, o){ o = o || {};
  if(o.blow){ if(o.esc === 2) return { dano: 1, crit: false }; if(o.esc) V = Object.assign({}, V, { pDef: V.pDef + (V.shD || 0) });      /* [26/12/2026] golpe de adaga (aCis calcBlowDamage): vale o poder da skill, sem somar o P.Atk; o dano critico (Death Whisper, Critical Power) entra sempre */
    const db = 70 * ((o.poder || 0) * (o.ss ? o.ssb || 1 : 1) * (A.cAtk || 1) + (A.cAtkAdd || 0) * 6.5) / Math.max(1, V.pDef) * (o.semVar ? 1 : aleat(A.rnd || .1)); return { dano: Math.max(1, Math.round(db)), crit: true }; }
  const crit = o.crit !== undefined ? o.crit : Math.random() * 100 < (o.critSk !== undefined ? o.critSk * (A.strB || 1) : A.rCrit * (A.dexB || 1));      /* skill fisica: critico da propria skill x bonus STR (aCis baseCritRate); a maioria nao tem */      /* chance em % = rCrit x bonus DEX (aCis: FuncAtkCritical x10, calcCrit: taxa > rnd(1000)) */
  if(o.esc === 2) return { dano: 1, crit: false, bloq: 2 }; if(o.esc) V = Object.assign({}, V, { pDef: V.pDef + (V.shD || 0) });      /* escudo (aCis calcPhysDam): soma a defesa dele; bloqueio perfeito = 1 de dano */
  let atk = A.pAtk * (o.ss ? 2 : 1) + (o.poder || 0) * (o.ss ? o.ssb || 1 : 1), d = 70 * atk / Math.max(1, V.pDef) * (crit ? 2 * (A.cAtk || 1) : 1) + (A.cAtkAdd && crit ? A.cAtkAdd * 70 / Math.max(1, V.pDef) : 0);      /* cAtk: Death Whisper, Focus Attack (dano critico do aCis) */
  d *= o.semVar ? 1 : aleat(A.rnd || .1); return { dano: Math.max(1, Math.round(d)), crit };
}
function magico(A, V, poder, o){ o = o || {}; if(o.esc === 2) return { dano: 1, crit: false }; if(o.esc) V = Object.assign({}, V, { mDef: V.mDef + (V.shD || 0) });
  const crit = o.crit !== undefined ? o.crit : Math.random() * 100 < Math.min(20, 5 * (A.mCrit || 1)), m = A.mAtk * (o.ss === 2 ? 4 : o.ss ? 2 : 1);      /* [soulshot 05/12] Blessed Spiritshot: M.Atk x4 (aCis) */      /* critico magico base: 5% (aCis calcMCrit) */
  let d = 91 * Math.sqrt(m) / Math.max(1, V.mDef) * poder * (crit ? 4 : 1); d *= o.semVar ? 1 : aleat(.05); return { dano: Math.max(1, Math.round(d)), crit };
}
const intervaloGolpe = A => 500000 / Math.max(50, A.atkSpd * (A.dexB || 1)) / 1000;           /* segundos entre golpes: 500000 / vel. de ataque (aCis) */

module.exports = { conjuntoDe, encPAtk, encMAtk, encDef, carrega, penalidadeGrau, status, statusPers, statusBot, statusMob, fisico, magico, intervaloGolpe, bonus, lvMod, ehMago, molde, dados: () => N };
