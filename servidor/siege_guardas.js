'use strict';
/* Etapa 3 da siege (08/12/2026): GUARDAS NPC do castelo de Dion enquanto ele e do servidor. Posicoes e status do aCis (prototipo/data/siege_guardas.json).
   Sao mobs do mundo de Dion de cada canal da cidade (mesmo combate, mesma formula do L2), sem XP nem drop, e nao renascem durante a siege (no aCis o retorno e de 3 h).
   guardaPct (painel) diz quantos nascem: o L2 tem ~360, o que pesa no navegador. */
const fs = require('fs'), path = require('path');
const Obras = require('./siege_obras');
let D = null;
function dados(){ if(!D) D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'prototipo', 'data', 'siege_guardas.json'), 'utf8')); return D; }
/* escolhe pct% de cada grupo, espalhados por igual */
function escolhidos(pct){
  const l = []; pct = Math.max(0, Math.min(100, +pct || 0)); if(!pct) return l;
  for(const g of dados().grupos){
    const n = g.guardas.length, k = Math.max(1, Math.round(n * pct / 100));
    for(let i = 0; i < k; i++) l.push(g.guardas[Math.floor((i + .5) * n / k)]);
  }
  return l;
}
/* portao de pe barra o guarda (o chao do servidor nao conhece os portoes) */
function barra(vivas, cfg, m, nx, nz){
  for(const o of Obras.OBRAS){
    if(o.k !== 'portao' || Math.abs(m.y - o.y) > 6 || Math.abs(nx - o.x) > 2.8 || Obras.vida(o, vivas, cfg) <= 0) continue;
    if((m.z - o.z) * (nz - o.z) <= 0) return true;
  }
  return false;
}
function cria(W, g){
  const [tipo, x, z, y, h] = g, T = dados().tipos[tipo]; if(!T) return null;
  const chao = W.G.chao(x, z, y), yy = chao !== null && Math.abs(chao - y) < 3 ? chao : y, f = Math.atan2(Math.cos(h / 65536 * 6.2832), Math.sin(h / 65536 * 6.2832));
  const id = W.novoId ? W.novoId() : W.prox++;
  const m = { id, dif: W.difMapa, tipo, T, x, z, y: yy, hx: x, hz: z, hy: yy, f, hp: T.hp, max: T.hp, agr: true, visao: T.visao, engaj: false, volta: false, vt: 0, st: 0, stT: 0, alvo: 0, dano: new Map(), foco: null, morto: false, mT: 0, chefe: false, guarda: true,
    _st: Object.assign({ lv: T.l2.nivel, mob: true, hpMax: T.hp, rCrit: 40, dexB: 1 }, T.st) };
  W.mobs.set(id, m); return m;
}
/* chamado de tempos em tempos para o mundo de Dion de um canal. S = { id da siege ou 0, pct, vivas, cfg } */
function sincroniza(W, S, t){
  if(!W) return 0;
  if(!S.id || W.siegeId !== S.id){
    if(W.siegeId){ for(const m of [...W.mobs.values()]) if(m.guarda) W.mobs.delete(m.id); W.siegeId = 0; }
    if(!S.id) return 0;
    W.siegeId = S.id; let n = 0;
    for(const g of escolhidos(S.pct)){ const m = cria(W, g); if(m){ n++; m.poupa = S.poupa; m.barra = (nx, nz) => barra(S.vivas, S.cfg, m, nx, nz); } }
    return n;
  }
  for(const m of [...W.mobs.values()]) if(m.guarda && m.morto && t - m.mT > 4) W.mobs.delete(m.id);
  return 0;
}
module.exports = { sincroniza, escolhidos, dados };
