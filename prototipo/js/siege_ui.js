/* Arauto de Dion: janela de inscricao da siege (08/12/2026, regras em SIEGE.md).
   Abre pelo dialogo do NPC (l2_npcs.js, papel 'siege'). Quem manda e' o servidor: aqui so' pede ({t:'siege', k:'ver'|'entregar'}) e desenha a resposta. */
window.SiegeUI = (function(){
  var U = {}, desenha = null, nome = 'Arauto de Dion';
  function esc(s){ return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function quando(ms){ return new Date(ms).toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function cabeca(){ return '<div id="sg-janela" class="l2-html-header"><span class="l2-html-name">' + esc(nome) + '</span><span class="l2-html-sub">&lt;Siege do castelo de Dion&gt;</span></div>'; }
  function pede(k, o){ if(!window.Net || !Net.siege || !Net.siege(k, o)){ if(desenha) desenha(cabeca() + '<div class="l2-html-text">Sem conexão com o servidor.</div>'); } }
  U.abrir = function(renderSub, n){ desenha = renderSub; nome = n || nome; renderSub(cabeca() + '<div class="l2-html-text">Consultando os registros...</div>'); pede('ver'); };
  U.msg = function(m){
    if(m.ok || m.erro) try { Chat.sistema(m.ok || m.erro); } catch(e){}
    if(!desenha || !document.getElementById('sg-janela')) return;      /* a janela ja foi fechada ou trocou de pagina */
    var h = cabeca() + '<div class="l2-html-text">';
    if(m.andamento) h += '<font color="#ff7a7a">A siege está em andamento</font> e termina ' + esc(quando(m.andamento.fim)) + '.';
    else if(m.agenda) h += 'Próxima siege: <font color="#e5b338">' + esc(quando(m.agenda.quando)) + '</font>.<br>' + (m.fechado ? '<font color="#ff7a7a">As entregas desta siege já fecharam.</font>' : 'Entregas até <b>' + esc(quando(m.fechaEm)) + '</b>.');
    else h += 'Ainda não há data marcada. O que você entregar fica registrado para a próxima siege.';
    h += '<br><br>Entram os <b>' + (m.vagas | 0) + '</b> clãs que mais entregarem a Insígnia do Trono, com pelo menos <b>' + (m.min | 0) + '</b> membro(s) somando o aliado' + (m.nvMin ? ' e <b>clã nível ' + (m.nvMin | 0) + '</b>' : '') + '. Quem ficar de fora perde o que entregou.</div><div class="l2-html-divider"></div><div class="l2-html-text">';
    if(!m.cla) h += 'Você não está em um clã. Crie um ou entre em um (menu Clã) para inscrever.';
    else h += 'Clã: <font color="#e5b338">' + esc(m.cla.nome) + ' [' + esc(m.cla.sigla) + ']</font>' + (m.cla.sou === 'aliado' ? ' (você é do clã aliado)' : '') + ' · nível ' + (m.cla.nivel | 0) + ' · ' + (m.cla.membros | 0) + ' membro(s)<br>' +
      (m.nvMin && (m.cla.nivel | 0) < m.nvMin ? '<font color="#ff7a7a">Seu clã ainda não tem o nível ' + (m.nvMin | 0) + '. Se não chegar até a siege, o que entregar se perde.</font><br>' : '') +
      'Entregues pelo clã: <b>' + (m.cla.total | 0) + '</b> · por você: <b>' + (m.cla.meu | 0) + '</b><br>Com você agora: <b>' + (m.tem | 0) + '</b>';
    if(m.ok) h += '<br><br><font color="#7dff9a">' + esc(m.ok) + '</font>';
    if(m.erro) h += '<br><br><font color="#ff7a7a">' + esc(m.erro) + '</font>';
    h += '</div>';
    if(m.cla && m.tem > 0 && !m.andamento && !m.fechado) h += '<table class="l2-html-table"><tr><td><a class="l2-html-link" data-sg="tudo"><span class="l2-html-bullet">◆</span>Entregar todas (' + (m.tem | 0) + ')</a></td></tr></table>';
    h += '<div class="l2-html-divider"></div><div class="l2-html-text">';
    if(!m.ranking || !m.ranking.length) h += 'Nenhum clã entregou ainda.';
    else h += m.ranking.map(function(c, i){
      return (i + 1) + '. <b>' + esc(c.nome) + '</b> [' + esc(c.sigla) + '] — ' + (c.total | 0) + ' ' + (c.dentro ? '<font color="#7dff9a">dentro</font>' : c.apto ? '<font color="#aaa">fora</font>' : '<font color="#ff7a7a">' + ((c.nivel | 0) < (m.nvMin | 0) ? 'falta nível' : 'faltam membros') + '</font>');
    }).join('<br>');
    h += '</div><table class="l2-html-table"><tr><td><a class="l2-html-link" data-sg="ver"><span class="l2-html-bullet">◆</span>Atualizar</a></td></tr></table>';
    desenha(h);
    var janela = document.getElementById('sg-janela'), corpo = janela && janela.parentNode;
    if(corpo) [].forEach.call(corpo.querySelectorAll('[data-sg]'), function(a){ a.addEventListener('click', function(){ if(a.getAttribute('data-sg') === 'tudo') pede('entregar'); else pede('ver'); }); });
  };
  return U;
})();
