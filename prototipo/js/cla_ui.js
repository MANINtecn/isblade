/* Mestre de Clas: janela do NPC onde se cria e se evolui o cla (08/12/2026; regras em SIEGE.md).
   Abre pelo dialogo do NPC (l2_npcs.js, papel 'cla'). Quem manda e' o servidor: aqui so' pede ({t:'cla', k:'ver'|'criar'|'subir'|'tarefa'|'aprender'}) e desenha o que ele responde. */
window.ClaUI = (function(){
  var U = {}, desenha = null, nome = 'Mestre de Clãs', conf = '', aviso = '', digitado = { nome: '', sigla: '' };
  function esc(s){ return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(n){ return (n | 0).toLocaleString('pt-BR'); }
  function cabeca(){ return '<div id="cla-janela" class="l2-html-header"><span class="l2-html-name">' + esc(nome) + '</span><span class="l2-html-sub">&lt;Clã&gt;</span></div>'; }
  function texto(h){ return '<div class="l2-html-text">' + h + '</div>'; }
  function linha(acao, rotulo, extra){ return '<table class="l2-html-table"><tr><td><a class="l2-html-link" data-cl="' + acao + '"' + (extra || '') + '><span class="l2-html-bullet">◆</span>' + rotulo + '</a></td></tr></table>'; }
  var divisor = '<div class="l2-html-divider"></div>';
  var CAMPO = 'style="box-sizing:border-box;width:100%;margin:4px 0;padding:8px;border-radius:6px;border:1px solid #6b5426;background:#0d0a0a;color:#fff;font:inherit"';

  function semCla(cf){
    return texto('Você ainda não tem um clã. Para fundar um, é preciso o <b>nível ' + (cf.nv | 0) + '</b> e <b>' + num(cf.adena) + ' Adena</b>.<br>Para entrar em um clã que já existe, peça o convite ao líder.') +
      '<input id="cla-nome" maxlength="16" placeholder="Nome do clã" value="' + esc(digitado.nome) + '" ' + CAMPO + '>' +
      '<input id="cla-sigla" maxlength="4" placeholder="SIGLA (2 a 4 letras)" value="' + esc(digitado.sigla) + '" ' + CAMPO + '>' + linha('criar', 'Fundar o clã');
  }
  function comCla(C){
    var P = C.progresso || { nivel: 0, skills: [] }, lider = C.souLider, X = P.proximo, T = P.tarefa, h;
    h = texto('<font color="#e5b338">' + esc(C.nome) + ' [' + esc(C.sigla) + ']</font> · <b>nível ' + P.nivel + '</b> · ' + C.membros.length + ' membro(s)' +
      (P.exigeSiege && P.nivel < P.exigeSiege ? '<br>Para a siege o clã precisa do <b>nível ' + P.exigeSiege + '</b>.' : '')) + divisor;
    if(X){
      var pede = []; if(X.adena) pede.push(num(X.adena) + ' Adena do líder'); if(X.prova) pede.push(esc(X.prova) + (X.temProva ? ' <font color="#7dff9a">(conquistado)</font>' : ' <font color="#ff7a7a">(falta)</font>'));
      h += texto('<b>Próximo: nível ' + X.nivel + '</b><br>' + (pede.join(' + ') || 'sem custo') + (X.nivel === 3 && !X.temProva ? '<br>O Blood Mark vem quando alguém do clã derrota um chefe.' : '') + (X.nivel === 5 ? '<br>No nível 5 o clã ganha acesso às skills de clã.' : ''));
    } else h += texto('O clã está no nível máximo.');
    if(T && !T.concluida){
      h += texto('<font color="#e5b338">' + esc(T.nome) + '</font><br>' + esc(T.texto) + ' Cada abate conta com pelo menos ' + P.juntos + ' membro(s) do clã por perto.' +
        (T.andando ? '<br><br>Etapa ' + T.etapa + ' de ' + T.etapas + ':<br>' + T.alvos.map(function(a){ return esc(a.nome) + ' <b>' + a.fez + '/' + a.n + '</b>'; }).join('<br>') : (lider ? '' : '<br>O líder precisa começar a tarefa.')));
      if(!T.andando && lider) h += linha('tarefa', 'Começar a tarefa');
    }
    if(lider && X && X.temProva) h += linha('subir', conf === 'subir' ? 'Confirmar: subir para o nível ' + X.nivel : 'Subir o clã para o nível ' + X.nivel);
    if(!lider && X) h += texto('Só o líder sobe o nível do clã.');
    if(P.skills && P.skills.length){
      h += divisor + texto('<b>Skills do clã</b> · reputação <b>' + P.rep + '</b> (vem dos chefes) · cada nível custa ' + P.custoSkill);
      P.skills.forEach(function(s){
        h += texto(esc(s.nome) + ' · Nv ' + s.nivel + '/' + s.max + ' · ' + esc(s.efeito) + (s.nivel ? ' +' + s.agora + '%' : ''));
        if(lider && s.nivel < s.max && P.rep >= P.custoSkill) h += linha('aprender', 'Aprender ' + esc(s.nome) + ' (+' + s.prox + '%)', ' data-id="' + s.id + '"');
      });
    }
    return h;
  }
  function pede(k, o){ if(!window.Net || !Net.claPede || !Net.claPede(k, o)){ if(desenha) desenha(cabeca() + texto('Sem conexão com o servidor.')); } }
  /* redesenha com o que o servidor mandou por ultimo (Net.cla / Net.claCfg) */
  U.atualiza = function(){
    if(!desenha || !document.getElementById('cla-janela') || !window.Net) return;
    var h = cabeca() + (Net.cla ? comCla(Net.cla) : semCla(Net.claCfg || { nv: 10, adena: 2000 })) + (aviso ? texto('<font color="#ff7a7a">' + esc(aviso) + '</font>') : '') + divisor + linha('ver', 'Atualizar');
    desenha(h);
    var janela = document.getElementById('cla-janela'), corpo = janela && janela.parentNode; if(!corpo) return;
    [].forEach.call(corpo.querySelectorAll('input'), function(i){
      ['keydown', 'keyup', 'keypress'].forEach(function(ev){ i.addEventListener(ev, function(e){ if(e.key !== 'Escape') e.stopPropagation(); }); });
      i.addEventListener('input', function(){ digitado[i.id === 'cla-nome' ? 'nome' : 'sigla'] = i.value; });
    });
    [].forEach.call(corpo.querySelectorAll('[data-cl]'), function(a){ a.addEventListener('click', function(){
      var k = a.getAttribute('data-cl'); aviso = '';
      if(k === 'subir' && conf !== 'subir'){ conf = 'subir'; U.atualiza(); return; }
      conf = '';
      if(k === 'criar') pede('criar', { nome: digitado.nome, sigla: digitado.sigla });
      else if(k === 'aprender') pede('aprender', { id: +a.getAttribute('data-id') });
      else pede(k);
    }); });
  };
  U.erro = function(m){ aviso = m || ''; U.atualiza(); };
  U.abrir = function(renderSub, n){ desenha = renderSub; nome = n || nome; conf = ''; aviso = ''; renderSub(cabeca() + texto('Consultando os registros...')); pede('ver'); };
  return U;
})();
