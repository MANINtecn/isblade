'use strict';
/* SA (Special Ability) DAS ARMAS E SOUL CRYSTAL (26/12/2026, dono: "se e o SA da arma, pode fazer, deixar para montar, com uma certa dificuldade").
   Efeitos e receitas = aCis (prototipo/data/l2_sa.json, gerado por tools/l2_dados/extrair_sa.py). Regras do dono = prototipo/data/soul_crystal.json:
   cristal 0 a 5 nos mobs Nv 30+ de Dion, 5 a 12 so na Prime, acima disso so no Baium; arma S pede cristal 15 (no L2 = 13).
   Como no L2: usa-se o cristal no mob com menos da metade da vida e quem o derruba pode subir 1 nivel; so um cristal na mochila; chefe vale para o grupo todo, sem usar.
   Tres disparos: passivas da arma (ops), no critico do golpe comum (crit) e ao lancar magia (cast). */
const fs = require('fs'), path = require('path');
const DADOS = path.join(__dirname, '..', 'prototipo', 'data');
let SA = {}, R = {}, X = null, sorte = Math.random;
function carrega(){ SA = JSON.parse(fs.readFileSync(path.join(DADOS, 'l2_sa.json'), 'utf8')).armas; R = JSON.parse(fs.readFileSync(path.join(DADOS, 'soul_crystal.json'), 'utf8')); }
carrega();
const CORES = { red: 'vermelho', green: 'verde', blue: 'azul' }, idC = (cor, nv) => 'sc_' + cor + '_' + nv, leC = id => { const m = /^sc_(red|green|blue)_(\d+)$/.exec(id || ''); return m ? { cor: m[1], nv: +m[2] } : null; };
const daBase = b => /^l2_\d+$/.test(b || '') ? SA[b.slice(3)] || null : null;
const saDe = J => J && J.pers && !J.isBot && X ? daBase(X.Inv.armaBase(J.pers)) : null;
const VAZIO = [], ops = pers => { const e = pers && X ? daBase(X.Inv.armaBase(pers)) : null; return (e && e.ops) || VAZIO; };
const mul = (J, st) => { const e = saDe(J); let v = 1; if(e && e.ops) for(const o of e.ops) if(o[0] === st && o[1] === 'mul') v *= o[2]; return v; };
const soma = (J, st) => { const e = saDe(J); let v = 0; if(e && e.ops) for(const o of e.ops) if(o[0] === st && o[1] === 'add') v += o[2]; return v; };
/* Back Blow: o critico extra so vale por tras do alvo (60 graus, como no aCis) */
function costas(J, V, s){ const q = soma(J, 'critCostas'); if(!q || !V) return s; let d = Math.abs((V.f || 0) - Math.atan2(V.x - J.x, V.z - J.z)) % 6.2832; if(d > Math.PI) d = 6.2832 - d; return d <= 1.0472 ? Object.assign({}, s, { rCrit: s.rCrit + q / 10 }) : s; }
/* ---- efeitos ---- */
const imune = mo => !!(mo.chefe || mo.prime || mo.lacaio && mo.prime || (mo.T && (mo.T.golpes || mo.T.isMiniBoss)) || /^(chefe|mini_boss|boss)/.test(mo.tipo || ''));      /* raid do L2: quase nada pega */
const RES = { ROOT: 'rootVuln', PARALYZE: 'paralyzeVuln', STUN: 'stunVuln', POISON: 'poisonVuln', BLEED: 'bleedVuln', MUTE: 'derangementVuln', DEBUFF: 'derangementVuln' };
/* Formulas.calcSkillSuccess do aCis */
function pega(e, A, V, mob, t){
  if(mob && imune(V)) return false; const SL = X.SL2, sV = mob ? X.statusMobB(V, t) : X.statusDe(V, t), M = mob ? SL.dados().mobs[V.tipo] || {} : (sV.atr || {});
  const con = /STUN|BLEED|POISON/.test(e.t), b = SL.bonus(con ? 'con' : 'men', M[con ? 'con' : 'men'] || 25), dl = e.ml + e.ld - (sV.lv || 1);
  let c = e.pw * (2 - Math.sqrt(b)) * X.bSt(V, RES[e.t] || '-', t).mul * (e.ld ? 1 + (dl < 0 ? .01 : .005) * dl : 1);
  if(e.mag) c *= Math.sqrt(X.statusDe(A, t).mAtk) / Math.max(1, sV.mDef) * 11;
  return sorte() * 100 < Math.max(1, Math.min(99, c));
}
const NOME = { 3024: 'Critical Poison', 3020: 'Critical Bleed', 3016: 'Critical Stun', 3022: 'Critical Drain', 3574: 'Critical Slow', 1201: 'Dryad Root', 1168: 'Curse: Poison', 1164: 'Curse: Weakness', 1222: 'Curse: Chaos', 3049: 'Magic Damage', 3075: 'Magic Paralyze', 3074: 'Magic Silence', 1044: 'Regeneration', 1035: 'Mental Shield', 1045: 'Bless the Body', 1077: 'Focus' };
function vida(A, d){ d = Math.round(d); if(!d || A.morto) return; if(d > 0 && A.hp >= A.pmax) return; A.hp = Math.max(1, Math.min(A.pmax, A.hp + d)); X.envia(A, { t: 'sahp', d }); }      /* a vida do jogador e do cliente dele: manda so a diferenca */
function aplica(c, A, V, mob, e, t){
  const tp = e.t, W = mob ? X.mundoDe(c) : null;
  if(tp === 'DRAIN'){ vida(A, e.pw); return true; }
  if(tp === 'MDAM'){ if(mob) X.magiaMob(c, A, V, e.pw, t); else X.fere(c, A, V, 0, t, 0, { nat: { mag: true, ss: 0, poder: e.pw }, sa: 1 }); return true; }
  if(!pega(e, A, V, mob, t)) return false;
  if(tp === 'STUN' || tp === 'PARALYZE'){ if(mob){ const r = W && W.dorme(A, V.id, 2, t); if(r && r.ok) X.envia(A, { t: 'mfxr', k: 'dorme', id: V.id, ok: 1, mt: '' }); } else X.ccJog(c, A, V, { e: 'stun', t: 2 }, t); }      /* controle de 2 s: regra Dragon Nest do dono */
  else if(tp === 'ROOT'){ if(mob){ const r = W && W.controla(A, V.id, 'prende', 2, t, ''); if(r && r.ok) X.envia(A, { t: 'mfxr', k: 'prende', id: V.id, ok: 1, mt: '' }); } else X.ccJog(c, A, V, { e: 'prende', t: 2 }, t); }
  else if(tp === 'POISON' || tp === 'BLEED'){
    const s = { l2tipo: tp, l2id: e.id, area: { ticks: Array.from({ length: e.n }, (_, i) => i * e.cada) } };
    if(mob) X.continuo(V, s, e.total, () => !V.morto && W.mobDe(V.id) === V && c.jog.get(A.id) === A, q => X.dotMob(c, W, A, V, q, tp));
    else X.continuo(V, s, e.total, () => !V.morto && c.jog.get(V.id) === V && c.jog.get(A.id) === A, q => X.fere(c, A, V, 0, X.agora(), 0, { fixo: q, dot: 1, sa: 1, fx: tp === 'BLEED' ? 'a_u001_a' : 'corpo_veneno' }));
  }
  else if(e.st){      /* Slow, Weakness, Chaos, Silence */
    const n = NOME[e.id]; if(!X.poeBuff(V, { st: e.st, ate: t + e.dur, n, id: e.id, deb: 1 }, t)) return false;
    X.difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: X.r2(A.x), z: X.r2(A.z), l: mob ? [] : [V.id], dur: e.dur, atk: 0, def: 0, n, st: e.st, id: e.id, g: e.st.grupo[1], deb: 1, mb: mob ? [V.id] : undefined });
  } else return false;
  if(mob && W && W.acorda) W.acorda(A, V.id);
  return true;
}
/* critico do golpe comum (Weapon.castSkillOnCrit) */
function critou(c, A, V, mob, t){
  const s = saDe(A); if(!s || !V || V.morto) return; if(s.hpCrit && A.hp > s.hpCrit) vida(A, -s.hpCrit);      /* Critical Anger: cada critico custa 12 de vida */
  if(s.crit && sorte() * 100 < s.crit.ch) aplica(c, A, V, mob, s.crit, t);
}
/* golpe comum corpo a corpo: HP Drain devolve 3% do dano */
function golpeou(A, dano){ const p = soma(A, 'absorbDam') + X.bSt(A, 'absorbDam', X.agora()).add;      /* SA + Vampiric Rage, Dance of the Vampire, Prophecy of Wind */ if(p > 0 && dano > 0 && X.Inv.armaTipo(A.pers) !== 'BOW') vida(A, Math.floor(dano * p / 100)); }
/* magia ofensiva que acertou: uma vez por lancamento em cada alvo (Weapon.castSkillOnMagic: o disparo so sai se for do mesmo lado da magia) */
function magiaMa(c, A, V, mob, t){
  const s = saDe(A), e = s && s.cast; if(!e || e.t === 'BUFF' || !V || V.morto) return; const k = (mob ? 'm' : 'j') + V.id, u = A.saM = A.saM || {}; if(t - (u[k] || 0) < .5) return; for(const q in u) if(t - u[q] > 5) delete u[q]; u[k] = t;
  if(sorte() * 100 < e.ch) aplica(c, A, V, mob, e, t);
}
/* magia boa (cura ou bencao): a bencao da arma vai em quem recebeu */
function magiaBoa(c, A, V, t){
  const s = saDe(A), e = s && s.cast; if(!e || e.t !== 'BUFF' || !V || V.morto || sorte() * 100 >= e.ch) return; const n = NOME[e.id];
  if(!X.poeBuff(V, { st: e.st, ate: t + e.dur, n, id: e.id }, t)) return;
  X.difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: X.r2(A.x), z: X.r2(A.z), l: [V.id], dur: e.dur, atk: 0, def: 0, n, st: e.st, id: e.id, g: e.st.grupo[1] });
}
/* arco Miser: chance de gastar menos soulshots */
function tiros(base, n){ const e = daBase(base); return e && e.miser && n > e.miser[1] && sorte() * 100 < e.miser[0] ? e.miser[1] : n; }

/* ---- montar no ferreiro ---- */
const cristais = inv => Object.keys((inv && inv.consum) || {}).filter(k => leC(k) && inv.consum[k] > 0);
const fala = (J, m) => X.envia(J, { t: 'chat', n: 'Sistema', m, c: 's' });
function pedir(pers, cor){
  const inv = X.Inv.garante(pers); if(!CORES[cor]) return 'Escolha a cor do cristal.'; if((pers.level | 0) < R.nivelMin) return 'O Soul Crystal é entregue a partir do nível ' + R.nivelMin + '.';
  if(cristais(inv).length) return 'Você já tem um Soul Crystal. Dois na mochila causam ressonância e nenhum sobe.';
  return X.Inv.dar(pers, idC(cor, 0), 1) ? '' : 'Não foi possível entregar o cristal.';
}
function falta(inv, uid, alvo){
  const it = inv.items.find(i => i.uid === uid), e = SA[alvo]; if(!it || !e || !e.de || it.base !== 'l2_' + e.de) return { erro: 'Essa arma não recebe esse efeito.' }; if(e.sem) return { erro: 'Esse efeito ainda não está disponível.' };
  const c = idC(e.cor, e.nv); if(!(inv.consum[c] > 0)) return { erro: 'Falta o Soul Crystal ' + CORES[e.cor] + ' nível ' + e.nv + '.' };
  if((inv.consum[e.gem[0]] | 0) < e.gem[1]) return { erro: 'Faltam ' + (e.gem[1] - (inv.consum[e.gem[0]] | 0)) + ' ' + X.Inv.loja().consumiveis[e.gem[0]].nome + '.' };
  if(inv.adena < (e.ad || 0)) return { erro: 'Adena insuficiente (precisa de ' + e.ad + ').' }; return { erro: '', it, e, c };
}
/* nunca falha e o encantamento fica (maintainEnchantment do multisell) */
function montar(pers, uid, alvo){
  const inv = X.Inv.garante(pers), r = falta(inv, uid, String(alvo | 0)); if(r.erro) return r;
  X.Inv.tirar(pers, r.c, 1); X.Inv.tirar(pers, r.e.gem[0], r.e.gem[1]); inv.adena -= r.e.ad || 0;
  r.it.base = 'l2_' + (alvo | 0); const b = X.Inv.base(r.it.base); r.it.stats = Object.assign({}, b.stats); return { erro: '', nome: b.name, efeito: r.e.n, uid };
}

/* ---- cair e subir ---- */
const faixa = (a, b) => a + Math.floor(sorte() * (b - a + 1));
function gemas(J, L, n, onde){ const g = []; for(const [id, ch, a, b] of L || []){ if(sorte() >= ch) continue; const w = faixa(a, b) * (n || 1), q = onde ? w : X.Inv.dar(J.pers, id, w); if(q) g.push({ id, qtd: q }); } if(g.length && onde) X.Chao.solta(onde.c, g, onde.x, onde.z, J); else if(g.length){ X.envia(J, { t: 'drop', adena: 0, itens: [], cons: g }); X.envia(J, { t: 'inv', inv: J.pers.inv }); X.grava(); } return g; }
function sobe(J, F){      /* um abate, uma chance */
  const inv = J.pers.inv, L = cristais(inv); if(!L.length) return ''; if(L.length > 1 || inv.consum[L[0]] > 1){ fala(J, 'Os Soul Crystals causaram ressonância e não absorveram a alma.'); return 'ressonancia'; }
  const c = leC(L[0]); if(!F.niveis.includes(c.nv)){ fala(J, 'O Soul Crystal nível ' + c.nv + ' se recusa a absorver esta alma.'); return 'recusa'; }
  if(sorte() >= F.chance){ fala(J, 'O Soul Crystal não conseguiu absorver a alma.'); return 'falhou'; }
  X.Inv.tirar(J.pers, L[0], 1); X.Inv.dar(J.pers, idC(c.cor, c.nv + 1), 1); X.grava(); X.envia(J, { t: 'inv', inv: J.pers.inv }); X.envia(J, { t: 'cristal', nv: c.nv + 1, cor: c.cor }); fala(J, 'O Soul Crystal absorveu a alma e subiu para o nível ' + (c.nv + 1) + '!'); return 'subiu';
}
const regra = (c, m) => m.lacaio ? (m.prime ? R.lacaios : null) : m.prime || m.guarda || c.mapa !== 'cidade' ? null : ((m.T && m.T.l2 && m.T.l2.nivel) | 0) >= R.campo.nivelMob ? R.campo : null;
function abate(c, m, K){ const F = regra(c, m); if(!F || !K || !K.pers || K.isBot) return ''; gemas(K, F.gemas, 1, X.Chao && typeof m.x === 'number' ? { c, x: m.x, z: m.z } : null); const u = m.absorve && m.absorve[K.id]; return !F.usar || u ? sobe(K, F) : ''; }      /* LAST_HIT do aCis: so quem usou o cristal nele */
function chefe(id, quem){ const F = R.chefes[id] || R.chefes.padrao; for(const q of quem){ gemas(q.J, R.chefes.gemas, q.n); sobe(q.J, F); } }      /* chefe: FULL_PARTY, sem precisar usar o cristal */
/* skill 2096 do aCis: 26 de MP, 1,2 s, recarga 3 s, alcance 300 (9 m) */
function usar(c, J, id, alvo, t){
  const k = leC(id), W = X.mundoDe(c); if(!k || !(J.pers.inv.consum[id] > 0)) return 'Você não tem esse Soul Crystal.'; if(J.morto || !W) return 'Aqui não há alma para absorver.';
  if(t < (J.scT || 0)) return 'Soul Crystal: aguarde ' + Math.ceil(J.scT - t) + ' s.';
  const perto = m => m && !m.morto && Math.hypot(m.x - J.x, m.z - J.z) <= 9 + (m.r || .5); let m = W.mobDe && W.mobDe(alvo | 0);
  if(!perto(m)){ m = null; let bs = 1e9; for(const q of X.mobsDoMundo(W)){ if(!perto(q)) continue; const d = Math.hypot(q.x - J.x, q.z - J.z); let a = Math.abs(Math.atan2(q.x - J.x, q.z - J.z) - (J.f || 0)) % 6.2832; if(a > Math.PI) a = 6.2832 - a; if(a > .61 && d > 2.5) continue; if(d + a * 6 < bs){ bs = d + a * 6; m = q; } } }
  if(!m) return 'Mire num mob para usar o Soul Crystal.'; const F = regra(c, m); if(!F) return m.prime ? 'Neste chefe o cristal absorve sozinho quando ele cair.' : 'Este mob é fraco demais para o Soul Crystal.';
  if(!F.niveis.includes(k.nv)) return 'O Soul Crystal nível ' + k.nv + ' se recusa a absorver esta alma.'; if(m.hp >= m.max * .5) return 'O mob precisa estar com menos da metade da vida.';
  J.scT = t + 3; if(!X.gastaMp(J, 26)) return 'MP insuficiente.'; X.envia(J, { t: 'scuso', id: m.id, d: 1.2, cor: k.cor });
  setTimeout(() => { if(J.morto || c.jog.get(J.id) !== J) return; if(m.morto){ fala(J, 'O mob caiu antes do Soul Crystal terminar.'); return; } (m.absorve = m.absorve || {})[J.id] = 1; fala(J, 'O Soul Crystal está preso à alma do mob: derrube-o agora.'); }, 1200); return '';
}
module.exports = { imune, init: ctx => { X = ctx; }, carrega, daBase, saDe, ops, mul, soma, costas, critou, golpeou, magiaMa, magiaBoa, tiros, pedir, montar, abate, chefe, usar, cristais, leC, idC, regras: () => R, dados: () => SA, sorteia: f => { sorte = f || Math.random; } };
