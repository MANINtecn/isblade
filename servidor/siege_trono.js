'use strict';
/* Etapa 4 da siege (08/12/2026): o TRONO do castelo de Dion. O lider de um cla atacante grava o Selo do Soberano (Seal of Ruler, skill 246 do L2: 180 s) no artefato.
   Condicoes do aCis (TakeCastle): lider do cla, siege em andamento, a ate 200 unidades (8 m), lado atacante. Dano comum NAO interrompe (a skill nao e magica);
   andar, morrer, sair ou levar controle (atordoar, prender, medo, paralisar) interrompe. Quem termina primeiro toma o castelo (server.js chama Siege.tomar). */
const ART = { x: 1736.2, y: -30.0, z: 595.9, raio: 8, alto: 6 };      /* artefato 35105 do castles.xml (22073;161778;-2672) no nosso mapa */
const FOLGA = 1.2;                                                    /* quanto o conjurador pode "escorregar" sem contar como andar */
const conj = new Map();                                               /* claId -> { J, x, z, fim, seg } */

const perto = J => Math.hypot(J.x - ART.x, J.z - ART.z) <= ART.raio && (typeof J.y !== 'number' || !J.y || Math.abs(J.y - ART.y) <= ART.alto);
const caido = J => !!J.morto || J.hp <= 0;
function de(J){ for(const [cla, q] of conj) if(q.J === J) return cla; return ''; }
/* devolve '' (comecou) ou o motivo da recusa. d = { siege, cla (id do cla principal do jogador), lider (e lider dele), pode (lado atacante), seg, agora } */
function comeca(J, d){
  if(!d.siege) return 'Só durante a siege.';
  if(!d.cla) return 'Você precisa de um clã.';
  if(!d.lider) return 'Só o líder do clã pode gravar o Selo.';
  if(!d.pode) return 'Seu clã não está atacando este castelo.';
  if(caido(J)) return 'Você está caído.';
  if(!perto(J)) return 'Longe demais do trono.';
  if(conj.has(d.cla)) return 'O Selo já está sendo gravado pelo seu clã.';
  conj.set(d.cla, { J, x: J.x, z: J.z, fim: d.agora + d.seg, seg: d.seg });
  return '';
}
/* chamado varias vezes por segundo. Devolve { cancelados: [{cla, J, motivo}], vencedor: {cla, J} ou null } */
function tick(agora, siege, vivo){
  const cancelados = []; let vencedor = null;
  for(const [cla, q] of [...conj]){
    const J = q.J; let motivo = '';
    if(!siege) motivo = 'a siege terminou';
    else if(!vivo(J)) motivo = 'o líder saiu';
    else if(caido(J)) motivo = 'o líder caiu';
    else if(Math.hypot(J.x - q.x, J.z - q.z) > FOLGA || !perto(J)) motivo = 'o líder se moveu';
    if(motivo){ conj.delete(cla); cancelados.push({ cla, J, motivo }); continue; }
    if(!vencedor && agora >= q.fim) vencedor = { cla, J };
  }
  if(vencedor){ for(const [cla, q] of conj) if(cla !== vencedor.cla) cancelados.push({ cla, J: q.J, motivo: 'o castelo foi tomado' }); conj.clear(); }
  return { cancelados, vencedor };
}
/* atordoou, prendeu, paralisou: devolve o cla cujo Selo caiu (ou '') */
function controle(J){ const cla = de(J); if(cla) conj.delete(cla); return cla; }
function para(J){ return controle(J); }
module.exports = { ART, perto, comeca, tick, controle, para, de };
