'use strict';
/* SIEGE do castelo de Dion — etapa 1 (08/12/2026; regras em SIEGE.md): estado no servidor, agenda e fases.
   O dono do jogo agenda, inicia, encerra e cancela pelo painel do l2ikarus.com (/api/admin/siege-site) ou pelo F10.
   Estado em <DATA_DIR>/siege.json (fora do git): sobrevive a reinicio do servidor (o sync da VPS reinicia a cada atualizacao).
   Como no L2 (aCis Siege.java): ao comecar e ao terminar, os portoes do castelo voltam fechados. Dono null = o castelo e do servidor.
   Ainda NAO tem: portoes com vida, guardas, trono, inscricao de clas (proximas etapas). */
const fs = require('fs'), path = require('path');

const SEMANA = 7 * 86400e3, MIN = 60e3;
const AVISOS_ANTES = [1440, 60, 10, 1], AVISOS_FIM = [60, 30, 10, 5, 1];
const LIM = { minMembros: [1, 35], duracaoMin: [1, 240], dropChance: [0, 100], fechaHoras: [0, 160], claSiege: [0, 5], claJuntos: [1, 20], claNv1: [0, 100000000], claNv2: [0, 100000000], claNv3: [0, 100000000], obraVida: [1, 500], guardaPct: [0, 100], seloSeg: [5, 600] };
const ITEM = 'insignia_trono', VAGAS = 5, DROP_CHEFE = { miniChefe: 3, chefeCampo: 5, boss: 10 };
const PADRAO = () => ({ dono: null, cfg: { minMembros: 5, duracaoMin: 120, dropChance: 2, fechaHoras: 42, claSiege: 4, claJuntos: 3, claNv1: 20000, claNv2: 100000, claNv3: 250000, obraVida: 100, guardaPct: 25, seloSeg: 180 }, insc: {}, agenda: null, andamento: null, historico: [] });

let ARQ = null, E = PADRAO(), H = { aviso(){}, portoes(){}, cla(){ return null; }, clas(){ return []; }, nivelCla(){ return 'Sem acesso aos clãs.'; } }, faltaAntes = null, faltaFimAntes = null;

function grava(){
  if(!ARQ) return;
  try { fs.mkdirSync(path.dirname(ARQ), { recursive: true }); fs.writeFileSync(ARQ + '.tmp', JSON.stringify(E, null, 1)); fs.renameSync(ARQ + '.tmp', ARQ); }
  catch(e){ console.error('siege: nao salvou', e.message); }
}
function anota(txt, quem){
  const linha = new Date().toISOString() + ' ' + (quem || 'servidor') + ' ' + txt;
  E.historico.unshift(linha); E.historico.length = Math.min(E.historico.length, 40);
  console.log('[siege] ' + linha);
}
const quandoTxt = ms => new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const tempoTxt = min => min >= 1440 ? (min / 1440) + ' dia' : min >= 60 ? (min / 60) + ' hora' : min + (min === 1 ? ' minuto' : ' minutos');

/* agenda que ja passou: semanal pula para a proxima semana no futuro; avulsa some */
function avancaAgenda(agora){
  if(!E.agenda || E.agenda.quando > agora) return;
  if(!E.agenda.semanal){ E.agenda = null; return; }
  while(E.agenda.quando <= agora) E.agenda.quando += SEMANA;
}
/* INSCRICAO (SIEGE.md): E.insc[claPrincipal] = { total, quem: { persId: { nome, n } } }. H.cla(id) -> { nome, sigla, nivel (do principal), membros (cla + aliado) } ou null (cla desfeito / virou aliado) */
function classificacao(){
  const l = [];
  for(const id in E.insc){ const C = H.cla(id); if(C) l.push({ id, nome: C.nome, sigla: C.sigla, membros: C.membros, nivel: C.nivel | 0, total: E.insc[id].total, quando: E.insc[id].quando, apto: C.membros >= E.cfg.minMembros && (C.nivel | 0) >= E.cfg.claSiege }); }
  l.sort((a, b) => (b.total - a.total) || (a.quando - b.quando));      /* empate: quem chegou antes a esse total */
  const vagas = VAGAS - (E.dono ? 1 : 0); let usadas = 0;
  for(const c of l){ c.dentro = c.apto && c.id !== E.dono && usadas < vagas; if(c.dentro) usadas++; }
  return l;
}
/* prazo (dono 08/12): junta de segunda a sexta. As entregas fecham 'fechaHoras' antes da siege agendada (42 h antes de domingo 18h = sexta a meia-noite); 0 = so quando comecar */
const fechaEm = () => E.agenda ? E.agenda.quando - E.cfg.fechaHoras * 3600e3 : 0;
const fechado = agora => !!E.andamento || (!!E.agenda && (agora || Date.now()) >= fechaEm());
function entregar(claId, persId, nome, n, doCla){
  if(E.andamento) return 'A siege já começou: as inscrições estão fechadas.';
  if(fechado()) return 'As entregas desta siege fecharam ' + quandoTxt(fechaEm()) + '.';
  n = Math.floor(+n || 0); if(!claId || n < 1) return 'Nada para entregar.';
  const r = E.insc[claId] || (E.insc[claId] = { total: 0, quem: {}, quando: 0 }), q = r.quem[persId] || (r.quem[persId] = { nome, n: 0 });
  r.total += n; r.quando = Date.now(); q.nome = nome; q.n += n; q.cla = doCla || claId;      /* de qual cla veio (principal ou aliado), para o relatorio do lider */ grava(); return '';
}
const inscricaoDe = claId => E.insc[claId] || null;
/* quantas Insignias o mob solta (0 = nada): comum pela chance do painel; mini-chefe e chefes dao um punhado garantido */
function drop(categoria, sorte){
  if(!(E.cfg.dropChance > 0)) return 0;
  if(DROP_CHEFE[categoria]) return DROP_CHEFE[categoria];
  return (sorte === undefined ? Math.random() : sorte) * 100 < E.cfg.dropChance ? 1 : 0;
}
/* no comeco da siege: define quem entra; o que foi entregue e consumido, tambem de quem ficou de fora (decisao do dono) */
function fechaInscricao(){
  const l = classificacao(), dentro = l.filter(c => c.dentro).map(c => ({ id: c.id, nome: c.nome, sigla: c.sigla, total: c.total }));
  E.insc = {};
  return dentro;
}
function inicia(origem, fim, quem){
  const agora = Date.now(), clas = fechaInscricao();
  if(E.dono && !H.cla(E.dono)) E.dono = null;      /* cla desfeito: o castelo volta para o servidor */
  E.andamento = { inicio: agora, fim: fim || agora + E.cfg.duracaoMin * MIN, origem, clas, obras: {}, trocas: 0, aberto: origem === 'manual' && !clas.length };      /* aberto = teste sem inscritos: qualquer cla ataca */
  faltaFimAntes = null; faltaAntes = null;
  H.portoes('fechado');
  anota('siege iniciada (' + origem + '), termina ' + quandoTxt(E.andamento.fim), quem);
  anota('clas na siege: ' + (clas.map(c => c.sigla + ' (' + c.total + ')').join(', ') || 'nenhum'), quem);
  H.aviso('A SIEGE do castelo de Dion COMEÇOU! Termina ' + quandoTxt(E.andamento.fim) + '.' + (clas.length ? ' Atacam: ' + clas.map(c => c.nome).join(', ') + '.' : ''));
}
function encerra(motivo, quem){
  if(!E.andamento) return;
  E.andamento = null; faltaFimAntes = null; faltaAntes = null;
  H.portoes('fechado');
  avancaAgenda(Date.now());
  anota('siege encerrada (' + motivo + ')', quem);
  const C = E.dono && H.cla(E.dono);
  H.aviso('A siege do castelo de Dion terminou. ' + (C ? 'O castelo pertence ao clã ' + C.nome + '!' : 'O castelo continua com o servidor.'));
}
function tick(agora){
  agora = agora || Date.now();
  if(E.andamento){
    const falta = E.andamento.fim - agora;
    if(falta <= 0){ encerra('tempo'); grava(); return; }
    if(faltaFimAntes !== null) for(const m of AVISOS_FIM) if(faltaFimAntes > m * MIN && falta <= m * MIN) H.aviso('Faltam ' + tempoTxt(m) + ' para o fim da siege de Dion.');
    faltaFimAntes = falta; return;
  }
  if(!E.agenda) return;
  const falta = E.agenda.quando - agora;
  if(falta <= 0){
    const fim = E.agenda.quando + E.cfg.duracaoMin * MIN;
    /* regra do dono: siege marcada sem nenhum cla apto e cancelada (as Insignias entregues continuam valendo); o "Iniciar agora" do admin comeca de qualquer jeito, para teste */
    if(agora < fim && classificacao().some(c => c.dentro)) inicia('agenda', fim);                       /* servidor reiniciou no meio: entra com o tempo que sobrou */
    else if(agora < fim){ anota('siege cancelada: nenhum cla inscrito'); H.aviso('A siege do castelo de Dion foi cancelada: nenhum clã se inscreveu.'); }
    else anota('siege de ' + quandoTxt(E.agenda.quando) + ' perdida (servidor desligado)');
    avancaAgenda(agora); grava(); return;
  }
  if(faltaAntes !== null) for(const m of AVISOS_ANTES) if(faltaAntes > m * MIN && falta <= m * MIN) H.aviso('A siege do castelo de Dion começa em ' + tempoTxt(m) + '.');
  faltaAntes = falta;
}

function estado(){
  return { agora: Date.now(), dono: E.dono, cfg: Object.assign({}, E.cfg), agenda: E.agenda && Object.assign({}, E.agenda),
    andamento: E.andamento && Object.assign({}, E.andamento), vagas: VAGAS - (E.dono ? 1 : 0), classificacao: classificacao(), fechaEm: fechaEm(), fechado: fechado(), clas: H.clas(), historico: E.historico.slice(0, 20) };
}
/* acao: iniciar | encerrar | agendar {quando (ms), semanal} | cancelar | config {minMembros, duracaoMin}; devolve { ok, erro, estado } */
function comando(acao, d, quem){
  d = d || {};
  const falha = erro => ({ erro, estado: estado() });
  if(acao === 'iniciar'){
    if(E.andamento) return falha('A siege já está em andamento.');
    inicia('manual', 0, quem);
  } else if(acao === 'encerrar'){
    if(!E.andamento) return falha('Não há siege em andamento.');
    encerra('pelo admin', quem);
  } else if(acao === 'agendar'){
    const q = Number(d.quando);
    if(!isFinite(q) || q <= Date.now()) return falha('Escolha um dia e horário no futuro.');
    if(q > Date.now() + 60 * 86400e3) return falha('Agende para no máximo 60 dias à frente.');
    E.agenda = { quando: q, semanal: !!d.semanal }; faltaAntes = null;
    anota('siege agendada para ' + quandoTxt(q) + (d.semanal ? ' (toda semana)' : ''), quem);
    H.aviso('Siege do castelo de Dion marcada: ' + quandoTxt(q) + '.');
  } else if(acao === 'cancelar'){
    if(!E.agenda) return falha('Não há siege agendada.');
    E.agenda = null; faltaAntes = null; anota('agenda cancelada', quem);
    H.aviso('A siege agendada do castelo de Dion foi cancelada.');
  } else if(acao === 'config'){
    const novo = {};
    for(const k in LIM){
      if(d[k] === undefined) continue;
      const v = Number(d[k]);
      if(!(k === 'dropChance' ? isFinite(v) : Number.isInteger(v)) || v < LIM[k][0] || v > LIM[k][1]) return falha(k + ' tem que ser um número de ' + LIM[k][0] + ' a ' + LIM[k][1] + '.');
      if(v !== E.cfg[k]) novo[k] = v;
    }
    if(Object.keys(novo).length){ anota('config: ' + Object.keys(novo).map(k => k + ' ' + E.cfg[k] + ' -> ' + novo[k]).join(', '), quem); Object.assign(E.cfg, novo); }
  } else if(acao === 'devolver'){      /* painel do dono: castelo volta para o servidor (para testar de novo) */
    if(E.andamento) return falha('Encerre a siege antes de devolver o castelo.');
    if(!E.dono) return falha('O castelo já é do servidor.');
    E.dono = null; anota('castelo devolvido ao servidor', quem); H.aviso('O castelo de Dion voltou para o servidor.');
  } else if(acao === 'cla_nivel'){      /* painel do dono: muda o nivel de um cla (para testar) */
    const erro = H.nivelCla(String(d.cla || ''), d.nivel); if(erro) return falha(erro);
    anota('nivel do cla ' + String(d.cla) + ' -> ' + Number(d.nivel), quem);
  } else return falha('Ação desconhecida.');
  grava();
  return { ok: true, estado: estado() };
}
/* texto para quem entra no jogo durante a siege */
const avisoEntrada = () => E.andamento ? 'Siege do castelo de Dion em andamento. Termina ' + quandoTxt(E.andamento.fim) + '.' : '';

function init(dir, hooks, semRelogio){
  ARQ = path.join(dir, 'siege.json'); E = PADRAO(); faltaAntes = faltaFimAntes = null;
  try { const o = JSON.parse(fs.readFileSync(ARQ, 'utf8')); Object.assign(E, o); E.cfg = Object.assign(PADRAO().cfg, o.cfg); if(!E.insc || typeof E.insc !== 'object') E.insc = {}; if(!Array.isArray(E.historico)) E.historico = []; } catch(e){}
  if(hooks) H = Object.assign({ aviso(){}, portoes(){}, cla(){ return null; }, clas(){ return []; }, nivelCla(){ return 'Sem acesso aos clãs.'; } }, hooks);
  if(!semRelogio) setInterval(() => { try { tick(); } catch(e){ console.error('siege:', e.message); } }, 1000).unref();
}
const cfg = () => Object.assign({}, E.cfg);
/* [etapa 2] portoes e torres: a vida fica em andamento.obras (sobrevive a reinicio; gravada no maximo a cada 3 s) */
let tObra = 0;
const obras = () => E.andamento ? (E.andamento.obras || (E.andamento.obras = {})) : null;
const salvaObras = ja => { const t = Date.now(); if(ja || t - tObra > 3000){ tObra = t; grava(); } };
/* quem pode bater: clas inscritos (e o aliado deles, que chega aqui como o principal), nunca o dono do castelo. Siege iniciada na mao sem nenhum inscrito = teste: qualquer um */
function podeAtacar(claId){
  if(!E.andamento || (claId && claId === E.dono)) return false;
  if(E.andamento.aberto) return true;
  return !!claId && (E.andamento.clas || []).some(c => c.id === claId);
}
/* [etapa 4] o Selo foi gravado: lados invertem, portoes voltam com 50% da vida, torres de vida voltam e as de armadilha saem (midVictory do aCis); guardas renascem (server.js) */
function tomar(claId, meia){
  const A = E.andamento; if(!A || !claId || claId === E.dono) return false;
  const C = H.cla(claId); if(!C) return false;
  const antes = E.dono, V = antes && H.cla(antes);
  A.clas = (A.clas || []).filter(c => c.id !== claId);
  if(V && !A.clas.some(c => c.id === antes)) A.clas.push({ id: antes, nome: V.nome, sigla: V.sigla, total: 0 });      /* quem perdeu o castelo passa a atacar */
  E.dono = claId; A.trocas = (A.trocas || 0) + 1; A.obras = meia(E.cfg);
  H.portoes('fechado');
  anota('castelo tomado por ' + C.nome + (V ? ' (era de ' + V.nome + ')' : ' (era do servidor)'));
  H.aviso('O clã ' + C.nome + ' gravou o Selo e TOMOU o castelo de Dion!');
  grava(); return true;
}
const avisa = txt => { anota(txt); H.aviso(txt); };
module.exports = { tomar, andamento: () => E.andamento, obras, salvaObras, podeAtacar, avisa, cfg, ITEM, entregar, inscricaoDe, drop, classificacao, init, tick, estado, comando, avisoEntrada, emAndamento: () => !!E.andamento, dono: () => E.dono };
