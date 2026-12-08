'use strict';
/* SIEGE do castelo de Dion — etapa 1 (08/12/2026; regras em SIEGE.md): estado no servidor, agenda e fases.
   O dono do jogo agenda, inicia, encerra e cancela pelo painel do site (/api/admin/siege) ou pelo F10.
   Estado em <DATA_DIR>/siege.json (fora do git): sobrevive a reinicio do servidor (o sync da VPS reinicia a cada atualizacao).
   Como no L2 (aCis Siege.java): ao comecar e ao terminar, os portoes do castelo voltam fechados. Dono null = o castelo e do servidor.
   Ainda NAO tem: portoes com vida, guardas, trono, inscricao de clas (proximas etapas). */
const fs = require('fs'), path = require('path');

const SEMANA = 7 * 86400e3, MIN = 60e3;
const AVISOS_ANTES = [1440, 60, 10, 1], AVISOS_FIM = [60, 30, 10, 5, 1];
const LIM = { minMembros: [1, 35], duracaoMin: [1, 240] };
const PADRAO = () => ({ dono: null, cfg: { minMembros: 5, duracaoMin: 120 }, agenda: null, andamento: null, historico: [] });

let ARQ = null, E = PADRAO(), H = { aviso(){}, portoes(){} }, faltaAntes = null, faltaFimAntes = null;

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
function inicia(origem, fim, quem){
  const agora = Date.now();
  E.andamento = { inicio: agora, fim: fim || agora + E.cfg.duracaoMin * MIN, origem };
  faltaFimAntes = null; faltaAntes = null;
  H.portoes('fechado');
  anota('siege iniciada (' + origem + '), termina ' + quandoTxt(E.andamento.fim), quem);
  H.aviso('A SIEGE do castelo de Dion COMEÇOU! Termina ' + quandoTxt(E.andamento.fim) + '.');
}
function encerra(motivo, quem){
  if(!E.andamento) return;
  E.andamento = null; faltaFimAntes = null; faltaAntes = null;
  H.portoes('fechado');
  avancaAgenda(Date.now());
  anota('siege encerrada (' + motivo + ')', quem);
  H.aviso('A siege do castelo de Dion terminou. ' + (E.dono ? 'O castelo tem um novo senhor.' : 'O castelo continua com o servidor.'));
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
    if(agora < fim) inicia('agenda', fim);                       /* servidor reiniciou no meio: entra com o tempo que sobrou */
    else anota('siege de ' + quandoTxt(E.agenda.quando) + ' perdida (servidor desligado)');
    avancaAgenda(agora); grava(); return;
  }
  if(faltaAntes !== null) for(const m of AVISOS_ANTES) if(faltaAntes > m * MIN && falta <= m * MIN) H.aviso('A siege do castelo de Dion começa em ' + tempoTxt(m) + '.');
  faltaAntes = falta;
}

function estado(){
  return { agora: Date.now(), dono: E.dono, cfg: Object.assign({}, E.cfg), agenda: E.agenda && Object.assign({}, E.agenda),
    andamento: E.andamento && Object.assign({}, E.andamento), historico: E.historico.slice(0, 20) };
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
      if(!Number.isInteger(v) || v < LIM[k][0] || v > LIM[k][1]) return falha(k + ' tem que ser um número inteiro de ' + LIM[k][0] + ' a ' + LIM[k][1] + '.');
      if(v !== E.cfg[k]) novo[k] = v;
    }
    if(Object.keys(novo).length){ anota('config: ' + Object.keys(novo).map(k => k + ' ' + E.cfg[k] + ' -> ' + novo[k]).join(', '), quem); Object.assign(E.cfg, novo); }
  } else return falha('Ação desconhecida.');
  grava();
  return { ok: true, estado: estado() };
}
/* texto para quem entra no jogo durante a siege */
const avisoEntrada = () => E.andamento ? 'Siege do castelo de Dion em andamento. Termina ' + quandoTxt(E.andamento.fim) + '.' : '';

function init(dir, hooks, semRelogio){
  ARQ = path.join(dir, 'siege.json'); E = PADRAO(); faltaAntes = faltaFimAntes = null;
  try { const o = JSON.parse(fs.readFileSync(ARQ, 'utf8')); Object.assign(E, o); E.cfg = Object.assign(PADRAO().cfg, o.cfg); if(!Array.isArray(E.historico)) E.historico = []; } catch(e){}
  if(hooks) H = Object.assign({ aviso(){}, portoes(){} }, hooks);
  if(!semRelogio) setInterval(() => { try { tick(); } catch(e){ console.error('siege:', e.message); } }, 1000).unref();
}
module.exports = { init, tick, estado, comando, avisoEntrada, emAndamento: () => !!E.andamento, dono: () => E.dono };
