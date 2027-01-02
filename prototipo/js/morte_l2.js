/* MorteL2 [25/12/2026] (dono: 'quero aquela janelinha nativa mesmo do L2, quando morre'): as duas janelas nativas do Interlude.
   1) RestartMenuWnd (interface.xdat 0113 + RestartMenuWnd.uc): 128x128 no centro, fundo L2UI_CH3 system2_back, botoes bigbutton 96x23 em y 6/30/54/78/102. So aparece o botao do lugar que existe para o jogador
      (HandleDie esconde os outros); hoje so ha a vila: sysstring 372 'To Village'. Quando houver Clan Hall, Castle e Siege HQ, e so passar em `lugares`.
   2) DialogBox (0016): 306x128, fundo calculate12_back, botoes btn1_normal 76x23 em y 100: a pergunta de ressurreicao (systemmsg 1510, ConfirmDlg do aCis). Botoes no tema carmesim (ikarustm), como o resto da interface.
   3) dialogo(texto, max, resposta) [02/01/2027]: a mesma DialogBox para a lixeira do inventario; com max > 1 abre o NumberPad do xdat (teclas calculate1_*, 28x28, a partir de 313,7) e a caixa de quantidade.
      resposta(n): 0 = cancelou, n = quantidade.
   mostra({village: fn, ...}); some(); pergunta(nome, resposta(0|1)); cancela() */
(function(){
  var M = window.MorteL2 = {}, TX = 'assets/ui/exported/L2UI_CH3/Texture/', TK = 'assets/ui/ikarustm/', resp = null;
  var LUG = [['village', 'To Village', 6], ['agit', 'To Clan Hall', 30], ['castle', 'To Castle', 54], ['camp', 'To Siege HQ', 78], ['original', 'Fixed', 102]];
  var css = '.ml2{position:fixed;left:50%;top:50%;z-index:70;transform:translate(-50%,-50%);font:12px Tahoma,Arial,sans-serif;color:#dcdcdc;text-shadow:1px 1px 0 #000;user-select:none;-webkit-user-select:none;touch-action:manipulation;cursor:default}' +
    '#painelMorte{width:128px;height:128px;background:url("' + TX + 'system2_back.png") no-repeat 0 0/128px 128px}' +
    '#perguntaRes{z-index:71;width:306px;height:128px;background:url("' + TX + 'calculate12_back.png") no-repeat 0 0/512px 128px}' +
    '#perguntaItem{z-index:10050;width:306px;height:128px;background:url("' + TX + 'calculate12_back.png") no-repeat 0 0/512px 128px}#perguntaItem.num{margin-left:-64px}#perguntaItem.num::before{content:"";position:absolute;left:306px;top:0;width:128px;height:128px;background:url("' + TX + 'calculate1_back.png") no-repeat 0 0}#perguntaItem p{position:absolute;left:41px;top:9px;width:258px;margin:0;line-height:16px}' +
    '#perguntaItem input{position:absolute;left:75px;top:73px;width:156px;height:17px;box-sizing:border-box;margin:0;padding:0 4px;border:1px solid #4a4031;border-radius:0;background:#0b0b0b;color:#dcdcdc;font:12px Tahoma,Arial,sans-serif;text-align:right;outline:none}' +
    '#perguntaItem .t{background-size:auto;height:28px}' +
    '#perguntaRes p{position:absolute;left:41px;top:9px;width:250px;margin:0;line-height:16px}' +
    '.ml2 button{position:absolute;border:0;padding:0;color:#dcdcdc;font:12px/23px Tahoma,Arial,sans-serif;text-shadow:1px 1px 0 #000;height:23px;cursor:pointer;background:none no-repeat 0 0/128px 32px}' +
    '.ml2 .g{left:16px;width:96px;background-image:url("' + TK + 'bigbutton.png")}.ml2 .g:hover,.ml2 .g:focus-visible{background-image:url("' + TK + 'bigbutton_over.png");color:#fff}.ml2 .g:active{background-image:url("' + TK + 'bigbutton_down.png")}' +
    '.ml2 .p{top:100px;width:76px;background-image:url("' + TK + 'Btn1_normal.png")}.ml2 .p:hover,.ml2 .p:focus-visible{background-image:url("' + TK + 'btn1_normal_over.png");color:#fff}.ml2 .p:active{background-image:url("' + TK + 'Btn1_normalOn.png")}' +
    '.ml2 button:focus{outline:none}@media (pointer:coarse){.ml2{transform:translate(-50%,-50%) scale(1.6)}#perguntaRes{transform:translate(-50%,-50%) scale(1.25)}}';
  function estilo(){ if(document.getElementById('ml2css')) return; var s = document.createElement('style'); s.id = 'ml2css'; s.textContent = css; document.head.appendChild(s); }
  function avisa(id, on){ try { if(on && document.exitPointerLock) document.exitPointerLock(); } catch(_){} if(window.UIJanelas) UIJanelas.notificar(id, on); }
  function botao(pai, cls, txt, x, y, fn){ var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = txt; if(x !== null) b.style.left = x + 'px'; if(y !== null) b.style.top = y + 'px';
    b.addEventListener('click', function(e){ e.stopPropagation(); try { SFX.play('ui'); } catch(_){} fn(); }); pai.appendChild(b); }
  function janela(id){ estilo(); var el = document.createElement('div'); el.id = id; el.className = 'ml2'; ['pointerdown', 'mousedown', 'touchstart'].forEach(function(n){ el.addEventListener(n, function(e){ e.stopPropagation(); }, { passive: true }); }); document.body.appendChild(el); return el; }
  M.mostra = function(lugares){ if(document.getElementById('painelMorte')) return; var el = janela('painelMorte'); LUG.forEach(function(L){ if(lugares[L[0]]) botao(el, 'g', L[1], null, L[2], function(){ M.some(); lugares[L[0]](); }); }); if(resp) atras(false); avisa('painel_morte', true); };
  M.some = function(){ var el = document.getElementById('painelMorte'); if(el){ el.remove(); avisa('painel_morte', false); } };
  function fecha(v){ var el = document.getElementById('perguntaRes'), f = resp; resp = null; if(el){ el.remove(); avisa('pergunta_res', false); } atras(true); if(f) f(v); }
  function atras(v){ var q = document.getElementById('painelMorte'); if(q) q.style.visibility = v ? '' : 'hidden'; }      /* a pergunta e translucida: o menu sai de tras enquanto ela esta aberta */
  M.pergunta = function(nome, f){ if(resp) fecha(0); resp = f; var el = janela('perguntaRes'), p = document.createElement('p'); p.textContent = nome + ' is making an attempt at resurrection. Do you want to continue with this resurrection?'; el.appendChild(p);
    botao(el, 'p', 'OK', 75, null, function(){ fecha(1); }); botao(el, 'p', 'Cancel', 155, null, function(){ fecha(0); }); atras(false); avisa('pergunta_res', true); };
  /* ---- pergunta da lixeira (DialogBox + NumberPad) ---- */
  var respI = null;
  function fechaI(n){ var el = document.getElementById('perguntaItem'), f = respI; respI = null; if(el){ el.remove(); avisa('pergunta_item', false); } if(f) f(n); }
  M.cancelaItem = function(){ if(respI) fechaI(0); };
  M.dialogo = function(texto, max, f){
    if(respI) fechaI(0); respI = f; var el = janela('perguntaItem'), p = document.createElement('p'), cx = null; p.textContent = texto; el.appendChild(p);
    function val(){ return Math.min(max, Math.floor(+cx.value.replace(/\D/g, '')) || 0); }
    function ok(){ var n = cx ? val() : 1; if(n > 0) fechaI(n); }
    if(max > 1){
      el.classList.add('num'); cx = document.createElement('input'); cx.type = 'text'; cx.inputMode = 'none'; cx.autocomplete = 'off'; cx.setAttribute('aria-label', 'Quantidade'); el.appendChild(cx);
      cx.addEventListener('input', function(){ var n = val(); cx.value = n || ''; });
      [['1', 0, 0], ['2', 1, 0], ['3', 2, 0], ['4', 0, 1], ['5', 1, 1], ['6', 2, 1], ['7', 0, 2], ['8', 1, 2], ['9', 2, 2], ['0', 0, 3], ['all', 1, 3, 57, 28], ['bs', 3, 0, 28, 57], ['c', 3, 2, 28, 57]].forEach(function(K){
        botao(el, 't', '', 313 + K[1] * 29, 7 + K[2] * 29, function(){ cx.value = K[0] === 'all' ? max : K[0] === 'c' ? '' : K[0] === 'bs' ? cx.value.slice(0, -1) : (Math.min(max, +(cx.value + K[0])) || ''); cx.focus(); });
        var b = el.lastChild, u = function(s){ return 'url("' + TX + 'calculate1_' + K[0] + s + '.png")'; }; b.setAttribute('aria-label', { all: 'Tudo', bs: 'Apagar', c: 'Limpar' }[K[0]] || K[0]); b.style.width = (K[3] || 28) + 'px'; b.style.height = (K[4] || 28) + 'px'; b.style.backgroundImage = u('');
        b.onpointerenter = function(){ b.style.backgroundImage = u('_over'); }; b.onpointerleave = b.onpointerup = function(){ b.style.backgroundImage = u(''); }; b.onpointerdown = function(){ b.style.backgroundImage = u('_down'); };
      });
    }
    if(max === 0) botao(el, 'p', 'OK', 115, null, ok);      /* so aviso: um botao */
    else { botao(el, 'p', 'OK', 75, null, ok); botao(el, 'p', 'Cancel', 155, null, function(){ fechaI(0); }); }
    el.addEventListener('keydown', function(e){ e.stopPropagation(); if(e.key === 'Enter'){ e.preventDefault(); ok(); } else if(e.key === 'Escape'){ e.preventDefault(); fechaI(0); } });
    avisa('pergunta_item', true); if(cx) cx.focus();
  };
  M.cancela = function(){ if(resp) fecha(0); };      /* voltou para a vila ou ja levantou: a proposta cai */
})();
