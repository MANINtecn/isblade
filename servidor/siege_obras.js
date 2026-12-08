'use strict';
/* Etapa 2 da siege (08/12/2026): PORTOES com vida e TORRES DE CONTROLE do castelo de Dion. So existem durante a siege.
   Vida e defesa do L2 (aCis doors.xml e castles.xml). Muralhas (3 e 4) so caem com golem de cerco no L2, que ainda nao temos: ficam de fora.
   Posicoes: portoes = centro da peca no mapa (assets/maps/dion/dion_portoes.json, x + 1500); torres = coordenadas do castles.xml convertidas
   com o mesmo ajuste dos portoes (x = .04*L2x + 853,7; z = .04*L2y - 5869,7; y = .04*L2z + 77,4).
   Para o combate cada obra e um alvo com id proprio (>= BASE), vale para todos os canais; a vida fica em siege.json (andamento.obras). */
const BASE = 900000, ALCANCE = 26;
const portao = (id, porta, nome, x, y, z, hp) => ({ id: BASE + id, k: 'portao', porta, nome, x, y, z, hp, pDef: 644, mDef: 518, r: 3.6 });
const torre = (id, tipo, nome, x, y, z) => ({ id: BASE + id, k: tipo, nome, x, y, z, hp: 10000, pDef: 837, mDef: 674, r: 1.6 });
const OBRAS = [
  portao(1, 1, 'Portão externo', 1748.3, -41.1, 392.2, 253200), portao(2, 2, 'Portão externo', 1743.0, -41.1, 392.2, 253200),
  portao(5, 5, 'Portão interno', 1738.6, -30.8, 494.0, 126600), portao(6, 6, 'Portão interno', 1733.8, -30.8, 494.0, 126600),
  portao(7, 7, 'Portão do muro de trás', 1783.0, -25.4, 583.6, 126600), portao(8, 8, 'Porta da torre', 1769.5, -11.7, 589.5, 126600), portao(9, 9, 'Portão do muro de trás', 1729.2, -25.4, 632.4, 126600),
  torre(21, 'vida', 'Torre de Vida', 1744.7, -25.4, 402.5), torre(22, 'vida', 'Torre de Vida', 1733.6, -25.5, 630.8), torre(23, 'vida', 'Torre de Vida', 1736.2, -24.1, 570.9),
  torre(24, 'armadilha', 'Torre de Armadilhas', 1737.9, -32.8, 611.1), torre(25, 'armadilha', 'Torre de Armadilhas', 1784.8, -25.7, 588.6)
];
const POR_ID = new Map(OBRAS.map(o => [o.id, o]));

const max = (o, cfg) => Math.max(1, Math.round(o.hp * ((cfg.obraVida | 0) || 100) / 100));
/* vivas = { id: vida que resta } guardado na siege; sem registro = inteira */
const vida = (o, vivas, cfg) => vivas[o.id] === undefined ? max(o, cfg) : vivas[o.id];

/* lista enviada ao cliente: [id, tipo, nome, x, z, y, vida, max, raio] (so as de pe) */
function lista(vivas, cfg){
  const l = [];
  for(const o of OBRAS){ const v = vida(o, vivas, cfg); if(v > 0) l.push([o.id, o.k, o.nome, o.x, o.z, o.y, v, max(o, cfg), o.r]); }
  return l;
}
/* alvo "mob" para a formula de dano do L2 (statusMob usa _st quando ja existe) */
function alvo(id){
  const o = POR_ID.get(id); if(!o) return null;
  return { id: o.id, tipo: 'obra_siege', x: o.x, z: o.z, T: {}, obra: o, _st: { lv: 80, mob: true, hpMax: o.hp, pAtk: 1, mAtk: 1, pDef: o.pDef, mDef: o.mDef, atkSpd: 300, rCrit: 0, dexB: 1 } };
}
/* aplica o dano; devolve { dano, caiu: obra ou null, aviso } */
function bate(vivas, cfg, id, dano){
  const o = POR_ID.get(id); if(!o) return null;
  const antes = vida(o, vivas, cfg); dano = Math.max(0, Math.floor(+dano || 0)); if(antes <= 0 || !dano) return null;
  const v = vivas[id] = Math.max(0, antes - dano), r = { dano: antes - v, caiu: null, aviso: '' };
  if(v <= 0){
    r.caiu = o;
    const resta = OBRAS.filter(q => q.k === o.k && vida(q, vivas, cfg) > 0).length;
    if(o.k === 'portao') r.aviso = o.nome + ' do castelo de Dion foi destruído!';
    else r.aviso = o.nome + ' destruída!' + (resta ? ' Restam ' + resta + '.' : ' Não resta nenhuma.');
  }
  return r;
}
/* castelo trocou de dono: portoes com 50%, torres de armadilha fora, torres de vida inteiras (sem registro) */
function meia(cfg){ const v = {}; for(const o of OBRAS){ if(o.k === 'portao') v[o.id] = Math.round(max(o, cfg) / 2); else if(o.k === 'armadilha') v[o.id] = 0; } return v; }
const perto = (J, id) => { const o = POR_ID.get(id); return !!o && Math.hypot(J.x - o.x, J.z - o.z) <= ALCANCE; };
module.exports = { meia, BASE, OBRAS, lista, alvo, bate, perto, vida, max };
