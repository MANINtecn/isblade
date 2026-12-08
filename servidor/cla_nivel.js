'use strict';
/* NIVEL DE CLA ate 5, com as tarefas dos niveis 4 e 5, reputacao e as skills de cla (08/12/2026, aprovado pelo dono; regras em SIEGE.md).
   Base no L2 (aCis Clan.levelUpClan / clanSkills.xml), reduzido: sem SP (nao temos) e sem nivel 6+.
   Tudo que o L2 entrega como item (Blood Mark, Alliance Manifesto, Seal of Aspiration) aqui fica guardado NO CLA (c.provas),
   porque nao ha troca entre jogadores para levar o item ate o lider.
   So mexe no objeto do cla (clas.js) que recebe; quem grava e avisa e o server.js. */

const NIVEL_MAX = 5, RAIO_JUNTOS = 40;
/* custo/exigencia de cada nivel. adena = chave da config da siege (ajustavel no painel) */
const SUBIR = {
  1: { adena: 'claNv1' },
  2: { adena: 'claNv2' },
  3: { adena: 'claNv3', prova: 'blood' },
  4: { prova: 'alliance' },
  5: { prova: 'aspiration' }
};
const PROVAS = { blood: 'Blood Mark', alliance: 'Alliance Manifesto', aspiration: 'Seal of Aspiration' };
/* tarefas (versoes curtas das quests 501 e 503, com mobs de Dion). Precisam de 'juntos' membros do cla perto do abate */
const TAREFAS = {
  4: { id: 'alliance', nome: 'Proof of Clan Alliance', texto: 'O clã caça junto e recolhe as três ervas da lealdade.', etapas: [
    [{ mob: 'l2_cursed_seer', n: 10, nome: 'Cursed Seer' }, { mob: 'l2_enku_orc_shaman', n: 15, nome: 'Enku Orc Shaman' }, { mob: 'l2_delu_lizardman_supplier', n: 15, nome: 'Delu Lizardman Supplier' }]
  ] },
  5: { id: 'aspiration', nome: 'Pursuit of Clan Ambition', texto: 'Primeiro os cristais; depois o guardião.', etapas: [
    [{ mob: 'l2_roughly_hewn_rock_golem', n: 30, nome: 'Roughly Hewn Rock Golem' }, { mob: 'l2_tumran_bugbear', n: 30, nome: 'Tumran Bugbear' }],
    [{ mob: 'l2_lizardmen_leader_hellion', n: 1, nome: 'Lizardmen Leader Hellion (guardião)' }]
  ] }
};
/* reputacao por chefe abatido, so para cla nivel 5 */
const REPUTACAO = { miniChefe: 50, chefeCampo: 100, boss: 500 };
/* skills de cla de nivel 5 do L2 (custo 500 por nivel). Clan Imperium ficou de fora: so abre canal de comando, que nao existe aqui */
const SKILLS = {
  370: { nome: 'Clan Vitality', stat: 'maxHp', mul: [1.03, 1.05, 1.06], efeito: 'vida máxima' },
  373: { nome: 'Clan Lifeblood', stat: 'regHp', mul: [1.03, 1.05, 1.06], efeito: 'regeneração de vida' },
  379: { nome: 'Clan Magic Protection', stat: 'mDef', mul: [1.06, 1.10, 1.12], efeito: 'defesa mágica' }
};
const CUSTO_SKILL = 500;

const nivel = c => (c && c.nivel) | 0;
const temProva = (c, p) => !!(c && c.provas && c.provas[p]);

/* painel do dono (testes): poe o cla no nivel que quiser; tarefa e provas pendentes saem; reputacao e skills ficam (so valem no 5) */
function definir(c, n){
  n = Number(n); if(!c) return 'Clã não encontrado.';
  if(!Number.isInteger(n) || n < 0 || n > NIVEL_MAX) return 'O nível do clã vai de 0 a ' + NIVEL_MAX + '.';
  c.nivel = n; delete c.tarefa; delete c.provas; return '';
}
/* o que falta para o proximo nivel (null no maximo) */
function proximo(c, cfg){
  const n = nivel(c) + 1, S = SUBIR[n]; if(!S) return null;
  return { nivel: n, adena: S.adena ? (cfg[S.adena] | 0) : 0, prova: S.prova ? PROVAS[S.prova] : '', temProva: S.prova ? temProva(c, S.prova) : true, tarefa: !!TAREFAS[n] };
}
/* o lider sobe o nivel pagando com a propria adena */
function subir(c, pers, cfg){
  if(!c) return 'Você não está em um clã.'; if(c.lider !== pers.id) return 'Só o líder sobe o nível do clã.';
  const P = proximo(c, cfg); if(!P) return 'O clã já está no nível máximo (' + NIVEL_MAX + ').';
  if(!P.temProva) return 'Falta o ' + P.prova + '.';
  const tem = (pers.inv && pers.inv.adena) | 0; if(P.adena > tem) return 'Subir para o nível ' + P.nivel + ' custa ' + P.adena.toLocaleString('pt-BR') + ' Adena.';
  if(P.adena) pers.inv.adena -= P.adena;
  const S = SUBIR[P.nivel]; if(S.prova && c.provas) delete c.provas[S.prova];
  c.nivel = P.nivel; delete c.tarefa; return '';
}
function iniciarTarefa(c, pers){
  if(!c) return 'Você não está em um clã.'; if(c.lider !== pers.id) return 'Só o líder começa a tarefa.';
  const n = nivel(c) + 1, T = TAREFAS[n]; if(!T) return 'Não há tarefa para o seu clã agora.';
  if(temProva(c, T.id)) return 'O clã já tem o ' + PROVAS[T.id] + '. Suba o nível.';
  if(c.tarefa) return 'A tarefa já está em andamento.';
  c.tarefa = { nivel: n, etapa: 0, prog: {} }; return '';
}
function tarefaDe(c){
  const n = nivel(c) + 1, T = TAREFAS[n]; if(!T) return null;
  const A = c.tarefa && c.tarefa.nivel === n ? c.tarefa : null, e = A ? A.etapa : 0;
  return { nome: T.nome, texto: T.texto, prova: PROVAS[T.id], concluida: temProva(c, T.id), andando: !!A, etapa: e + 1, etapas: T.etapas.length,
    alvos: T.etapas[e].map(a => ({ nome: a.nome, n: a.n, fez: A ? Math.min(a.n, A.prog[a.mob] | 0) : 0 })) };
}
/* abate de um mob por um membro do cla. juntos = quantos membros vivos do cla estavam perto.
   Devolve { mudou, avisos: [texto] }. */
function abate(c, tipo, categoria, juntos, cfg){
  const r = { mudou: false, avisos: [] }; if(!c) return r;
  const chefe = !!REPUTACAO[categoria];
  if(chefe && nivel(c) === 2 && !temProva(c, 'blood')){ (c.provas = c.provas || {}).blood = 1; r.mudou = true; r.avisos.push('O clã conquistou o Blood Mark! O líder já pode subir para o nível 3.'); }
  if(chefe && nivel(c) >= 5){ c.rep = (c.rep | 0) + REPUTACAO[categoria]; r.mudou = true; r.avisos.push('Reputação do clã +' + REPUTACAO[categoria] + ' (total ' + c.rep + ').'); }
  const A = c.tarefa; if(!A) return r;
  const T = TAREFAS[A.nivel]; if(!T || A.nivel !== nivel(c) + 1) return r;
  const alvo = T.etapas[A.etapa].find(a => a.mob === tipo); if(!alvo || juntos < (cfg.claJuntos | 0)) return r;
  if((A.prog[tipo] | 0) >= alvo.n) return r;
  A.prog[tipo] = (A.prog[tipo] | 0) + 1; r.mudou = true;
  const feitos = A.prog[tipo]; if(feitos === alvo.n || feitos % 5 === 0) r.avisos.push(T.nome + ': ' + alvo.nome + ' ' + feitos + '/' + alvo.n + '.');
  if(T.etapas[A.etapa].every(a => (A.prog[a.mob] | 0) >= a.n)){
    if(A.etapa + 1 < T.etapas.length){ A.etapa++; r.avisos.push(T.nome + ': etapa ' + (A.etapa + 1) + ' liberada.'); }
    else { (c.provas = c.provas || {})[T.id] = 1; delete c.tarefa; r.avisos.push('Tarefa concluída: o clã recebeu o ' + PROVAS[T.id] + '! O líder já pode subir o nível.'); }
  }
  return r;
}
function aprender(c, pers, id){
  if(!c) return 'Você não está em um clã.'; if(c.lider !== pers.id) return 'Só o líder compra skills de clã.';
  if(nivel(c) < 5) return 'As skills de clã exigem o nível 5.';
  const S = SKILLS[id]; if(!S) return 'Skill desconhecida.';
  const atual = (c.skills && c.skills[id]) | 0; if(atual >= S.mul.length) return S.nome + ' já está no nível máximo.';
  if((c.rep | 0) < CUSTO_SKILL) return 'Precisa de ' + CUSTO_SKILL + ' de reputação.';
  c.rep -= CUSTO_SKILL; (c.skills = c.skills || {})[id] = atual + 1; return '';
}
/* operacoes de status no formato das passivas do server.js: [stat, 'mul', valor] */
function ops(c){
  const l = []; if(!c || !c.skills || nivel(c) < 5) return l;
  for(const id in c.skills){ const S = SKILLS[id], n = c.skills[id] | 0; if(S && n > 0) l.push([S.stat, 'mul', S.mul[Math.min(n, S.mul.length) - 1]]); }
  return l;
}
const lista = c => Object.keys(SKILLS).map(id => { const S = SKILLS[id], n = (c.skills && c.skills[id]) | 0;
  return { id: +id, nome: S.nome, efeito: S.efeito, nivel: n, max: S.mul.length, agora: n ? Math.round((S.mul[n - 1] - 1) * 100) : 0, prox: n < S.mul.length ? Math.round((S.mul[n] - 1) * 100) : 0 }; });

/* tudo que a aba do cla mostra */
function resumo(c, cfg){
  return { nivel: nivel(c), max: NIVEL_MAX, exigeSiege: cfg.claSiege | 0, juntos: cfg.claJuntos | 0, proximo: proximo(c, cfg), tarefa: tarefaDe(c),
    rep: c.rep | 0, custoSkill: CUSTO_SKILL, skills: nivel(c) >= 5 ? lista(c) : [] };
}
module.exports = { definir, NIVEL_MAX, RAIO_JUNTOS, TAREFAS, REPUTACAO, SKILLS, CUSTO_SKILL, nivel, proximo, subir, iniciarTarefa, tarefaDe, abate, aprender, ops, resumo };
