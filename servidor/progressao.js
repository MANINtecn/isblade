/* Progressao (servidor): nivel, XP, pontos e atributos. Fonte dos numeros: prototipo/data/progressao.json.
   O servidor e o dono; o cliente so recebe o resultado (mensagem `prog`). */
const fs = require('fs'), path = require('path');
const ARQ = path.join(__dirname, '..', 'prototipo', 'data', 'progressao.json');
let P = null;
function carrega(){ try { P = JSON.parse(fs.readFileSync(ARQ, 'utf8')); } catch(e){ console.error('progressao: sem', ARQ, e.message); P = P || { nivelMax: 400, pontosPorNivel: 2, curvaXp: { abatesMin: 6, abatesBase: 40, abatesRef: 30, expoente: 1.87, xpMobBase: 10, xpMobPorNivel: 2.2 }, classes: {}, mobsNivel: {}, xpPorAbate: {} }; } return P; }
carrega();
/* [l2-xp] 29/11/2026 (dono): XP igual ao L2. Tabela de nivel, perda na morte e exp/adena de cada mob vem do aCis (prototipo/data/l2_progressao.json,
   tools/l2_dados/extrair_progressao.py); os rates (RateXp, RateDropAdena, MaxLevel...) vem de servidor/rates.js e o painel do servidor muda sem reiniciar. */
const Rates = require('./rates'), ARQ_L2 = path.join(__dirname, '..', 'prototipo', 'data', 'l2_progressao.json');
let L2 = null; try { L2 = JSON.parse(fs.readFileSync(ARQ_L2, 'utf8')); } catch(e){ console.error('progressao: sem', ARQ_L2, e.message); }
const NIVEL_MAX = () => (Rates.get().MaxLevel | 0) || (L2 ? L2.nivelMaxL2 : (P.nivelMax | 0)) || 80;
const abates = L => { const c = P.curvaXp; return Math.max(c.abatesMin, c.abatesBase * Math.pow(L / c.abatesRef, c.expoente)); };
const xpMob = L => P.curvaXp.xpMobBase + P.curvaXp.xpMobPorNivel * L;
const xpNeedVelho = L => Math.round(abates(L) * xpMob(L));
function xpNeed(L){                                                         /* XP para sair do nivel L: diferenca da tabela do L2 (acima do Nv 80 do L2: +50% por nivel) */
  if(!L2) return xpNeedVelho(L); const T = L2.xpTotal, top = T.length - 2;
  if(L <= top) return Math.max(1, T[L + 1] - T[L]);
  return Math.round((T[top + 1] - T[top]) * Math.pow(1.5, L - top));
}
const chefinho = tipo => (P.chefinhos && P.chefinhos[tipo] && P.chefinhos[tipo].semPenaAte ? P.chefinhos[tipo] : null);      /* [30/12/2026] Kracha: no L2 e mob de missao (0 de XP e de adena); aqui vale a mediana do nivel x o peso da tabela */
/* mob do L2 (tipo 'l2_<nome>'): os numeros do aCis; outro mob: a mediana dos monstros do L2 do nivel dele x o peso da tabela (vida efetiva) */
function mobL2(dif, tipo){
  const m = L2 && L2.mobs[tipo]; if(m && m.exp > 0) return { nivel: m.nivel, exp: m.exp, adena: m.adena, peso: 1 };
  const t = P.mobsNivel[dif] && P.mobsNivel[dif][tipo]; if(!t) return null;
  const md = L2 && (L2.porNivel[t[0]] || L2.porNivel[Math.min(85, Math.max(1, t[0]))]); return { nivel: t[0], exp: md ? md.exp : xpMob(t[0]), adena: md ? md.adena : null, peso: t[1] || 1 };
}
/* adena do abate como no L2: chance de cair (chance/1.000.000) e quantidade entre min e max, x RateDropAdena */
function adenaAbate(dif, tipo){
  const m = mobL2(dif, tipo); if(!m || !m.adena) return 0; const [a, b, ch] = m.adena;
  if(Math.random() * 1e6 >= ch) return 0; return Math.max(1, Math.round((a + Math.random() * (b - a)) * m.peso * Rates.get().RateDropAdena));
}
const nivelMob = (dif, tipo) => { const m = mobL2(dif, tipo); return m ? m.nivel : 0; };      /* [espolios] */
const pontosTotais = L => (P.pontosPorNivel | 0) * Math.max(0, L - 1);
const ATTRS = ['for', 'int', 'agi', 'vit'];
const classeDe = p => (P.classes[p && p.classe] ? p.classe : 'guerreiro');
const gasto = a => ATTRS.reduce((s, k) => s + ((a && a[k]) | 0), 0);

/* atributo total = inicial da classe + crescimento por nivel + pontos distribuidos */
function statsDe(p){
  const c = P.classes[classeDe(p)] || { inicial: {}, porNivel: {} }, L = Math.max(1, p.level | 0), out = {};
  for(const k of ATTRS) out[k] = (c.inicial[k] | 0) + (c.porNivel[k] | 0) * (L - 1) + (NAT ? 0 : ((p.attr && p.attr[k]) | 0));      /* [L2] dono 02/12/2026: atributos so do L2 - pontos distribuidos nao contam mais */
  return out;
}
const pontosLivres = p => NAT ? 0 : Math.max(0, pontosTotais(Math.max(1, p.level | 0)) - gasto(p.attr));

/* XP de um abate: nivel/peso do mob na dificuldade da dungeon x fator pela diferenca de nivel */
function xpAbate(dif, tipo, lvJog){
  if(L2){ const m = mobL2(dif, tipo); if(!m) return 0; let v = m.exp * m.peso * Rates.get().RateXp; const cf = chefinho(tipo), d = cf && lvJog <= cf.semPenaAte ? 0 : lvJog - m.nivel;      /* aCis (Monster.calculateExpAndSp): exp x RateXp; jogador mais de 5 niveis acima: x (5/6)^(diferenca - 5) */
    if(d > 5) v *= Math.pow(5 / 6, d - 5); return Math.max(1, Math.round(v)); }
  const t = P.mobsNivel[dif] && P.mobsNivel[dif][tipo]; if(!t) return 0;
  const f = P.xpPorAbate, d = lvJog - t[0]; let fator = 1;
  if(d > f.semPenalidade) fator = Math.max(f.minimo, 1 - f.penalidadePorNivel * (d - f.semPenalidade));
  else if(d < 0){ fator = 1 + Math.min(f.bonusMax, f.bonusPorNivel * -d); const lim = f.acimaLimite === undefined ? 8 : f.acimaLimite; if(-d > lim) fator = Math.max(f.minimo, fator - (f.acimaPenalidade || .2) * (-d - lim)); }      /* [auditoria 13/11] mob muito acima: o bonus vira penalidade (sem carona nem power-level) */
  return Math.max(1, Math.round(xpMob(t[0]) * t[1] * fator));
}

/* dados que o cliente recebe (mensagem `prog` e boas-vindas) */
let NAT = null; const setNat = f => { NAT = f; };      /* [fase5] status nativos do L2 (servidor/status_l2.js) injetados pelo server.js */
function info(p){ return { nat: NAT ? NAT(p) : undefined, lvl: p.level, xp: p.xp | 0, need: xpNeed(p.level), max: NIVEL_MAX(), classe: classeDe(p), pontos: pontosLivres(p), attr: Object.assign({ for: 0, int: 0, agi: 0, vit: 0 }, p.attr || {}), st: statsDe(p) }; }

/* soma xp; retorna true se subiu de nivel */
function ganha(p, v){
  p.xp = (p.xp | 0) + v; let subiu = false; const max = NIVEL_MAX();
  while(p.level < max && p.xp >= xpNeed(p.level)){ p.xp -= xpNeed(p.level); p.level++; subiu = true; }
  if(p.level >= max) p.xp = Math.min(p.xp, xpNeed(max) - 1);
  return subiu;
}

/* morte estilo L2 (progressao.json -> morte): perde uma fracao do XP do nivel, sem descer de nivel; devolve quanto perdeu */
function perde(p){
  const M = P.morte || { perdaXp: .04, nivelMin: 10 }, L = Math.max(1, p.level | 0); if(L < (M.nivelMin | 0)) return 0;
  const pc = (L2 && L2.perdaMorte[Math.min(L, L2.perdaMorte.length - 1)] != null) ? L2.perdaMorte[Math.min(L, L2.perdaMorte.length - 1)] / 100 : (+M.perdaXp || 0);      /* [l2-xp] % da tabela do L2 (10% no Nv 1 ... 1% no Nv 80) */
  const v = Math.min(p.xp | 0, Math.floor(xpNeed(L) * pc)); p.xp = (p.xp | 0) - v; return v;
}

/* distribui pontos: gasta = {for:n,...}; valida inteiros >= 0 e dentro dos pontos livres. Retorna true/false */
function distribui(p, gastar){
  if(NAT || !gastar || typeof gastar !== 'object') return false; let total = 0;      /* [L2] sem pontos de atributo */ const add = {};
  for(const k of ATTRS){ const n = gastar[k] === undefined ? 0 : Number(gastar[k]); if(!Number.isInteger(n) || n < 0 || n > 100000) return false; add[k] = n; total += n; }
  if(total <= 0 || total > pontosLivres(p)) return false;
  p.attr = p.attr || { for: 0, int: 0, agi: 0, vit: 0 }; for(const k of ATTRS) p.attr[k] = (p.attr[k] | 0) + add[k];
  return true;
}
const reseta = p => { p.attr = { for: 0, int: 0, agi: 0, vit: 0 }; return true; };           /* reset sempre gratis (decisao do dono) */

/* vida maxima que o servidor aceita do cliente: base + equipamento + nivel + vitalidade */
const pmaxMax = p => NAT ? Math.max(50, NAT(p).hp) : 400 + (p.level | 0) * 20 + 6 * Math.max(0, statsDe(p).vit - ((P.classes[classeDe(p)] || { inicial: {} }).inicial.vit | 0)) + 200;

module.exports = { chefinho, setNat, perde, adenaAbate, nivelMob, Rates, recarrega: carrega, dados: () => P, NIVEL_MAX, xpNeed, xpMob, abates, pontosTotais, pontosLivres, statsDe, classeDe, xpAbate, info, ganha, distribui, reseta, pmaxMax, ATTRS };
