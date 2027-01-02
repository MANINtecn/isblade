/* Celular (toque): tela "gire o celular", botoes na tela e tela cheia. So age em aparelho de toque (pointer: coarse). Pensado para aparelhos basicos (ex.: Redmi C13, ~800x360 px).
   - Botao principal DINAMICO: ATACAR (segurar repete; e o ataque padrao, window.__atkToque da pagina); perto de portal, NPC, bau ou porta vira FALAR / ENTRAR / ABRIR (tecla E). O aviso "Pressione [E]" some no toque.
   - [25/12/2026] Leque no canto inferior direito: ATACAR no canto, esquiva e 3 skills no 1o arco, pulo e 3 skills no 2o. O botao 1/2 troca a pagina dos atalhos: skills 1-6 e 7-12 (a barra do computador some no toque).
   - EDITAR BOTOES: o lapis liga o modo de edicao: arraste cada botao, "Salvar" grava no aparelho (isblade.mb_layout2), "Padrao" restaura.
   - Menu nativo do L2 e radar no canto superior direito (tocar no radar abre o mapa). O bloqueio saiu: a tecla C virou a janela de Acoes e o computador tambem nao bloqueia mais.
   Pulo e esquiva mandam as MESMAS teclas do teclado; skills por L2Hud.triggerSlot. O analogico de mover e arrastar o lado esquerdo da tela. Sem custo por quadro. */
(function(){
  var touch = false;
  try { touch = window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 1 && !window.matchMedia('(any-pointer: fine)').matches); } catch(e){}
  if(!touch) return;
  var pagina = /arena/i.test(location.pathname) ? 'arena' : (/cidade/i.test(location.pathname) ? 'cidade' : 'outra');
  var LAY = 'isblade.mb_layout2', pag = 0, editando = false;
  var CSS =
    'body.is-touch #lockhint,body.is-touch #portal-prompt{opacity:0!important;pointer-events:none!important}' +   /* o botao principal mostra a acao; o aviso fica no DOM so para o jogo dizer quando ha o que usar */
    '#mbgira{position:fixed;inset:0;z-index:2147483000;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;overflow:hidden;background:#000;color:#f6e7c4;font:600 18px system-ui,sans-serif;text-align:center;padding:24px}' +
    '#mbgira .gCapa{display:block;width:150vw;max-width:none;height:auto;margin:0 -25vw 26px;-webkit-mask-image:radial-gradient(closest-side,#000 72%,transparent);mask-image:radial-gradient(closest-side,#000 72%,transparent)}#mbgira .gBt{display:block;padding:15px 34px;border:1px solid #cdaa6e;border-radius:3px;background:linear-gradient(#8e1a24,#4c0a11);color:#f6e7c4;font:700 19px Cinzel,Georgia,serif;letter-spacing:.04em;box-shadow:0 0 22px rgba(190,40,50,.45),inset 0 1px 0 rgba(255,220,170,.25)}#mbgira strong{color:#f6e7c4;font:700 21px Cinzel,Georgia,serif}#mbgira .gFone{display:block;width:34px;height:60px;border:2px solid #cdaa6e;border-radius:7px;animation:gFone 2.4s ease-in-out infinite}@keyframes gFone{0%,25%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}@media (prefers-reduced-motion:reduce){#mbgira .gFone{animation:none;transform:rotate(-90deg)}}' +
    '#mbgira small{color:#b9ad97;font-weight:400;font-size:13px;max-width:290px;line-height:1.45}' +
    '@media (orientation:portrait){#mbgira{display:flex}}' +
    'html,body{overscroll-behavior:none}' +
    '#mb{position:fixed;inset:0;z-index:60;display:none;pointer-events:none;user-select:none;-webkit-user-select:none;touch-action:none}' +
    'body.is-touch #mb{display:block}' +
    '#mb .b{position:absolute;pointer-events:auto;display:flex;align-items:center;justify-content:center;border-radius:50%;border:1.5px solid rgba(205,170,110,.6);background:rgba(14,8,8,.5);color:#f4e9d2;font:700 11px system-ui,sans-serif;text-align:center;line-height:1.1;touch-action:none;-webkit-tap-highlight-color:transparent;overflow:hidden;opacity:.86;box-sizing:border-box}' +
    '#mb .b:active,#mb .b.on{background:rgba(190,40,50,.5);transform:scale(.93);opacity:1}' +
    '#mb .atk{font-size:13px;border-color:rgba(255,52,40,.95);color:#ffb7ad;background:rgba(70,6,4,.5);opacity:.92;letter-spacing:.04em}' +
    '#mb .atk.usar{border-color:rgba(120,230,170,.9);color:#c8ffe2;background:rgba(10,40,30,.55);animation:mbpulsa 1.2s ease-in-out infinite}@keyframes mbpulsa{0%,100%{box-shadow:0 0 0 0 rgba(120,230,170,.5)}50%{box-shadow:0 0 0 9px rgba(120,230,170,0)}}' +
    '#mb .ac svg{width:56%;height:56%;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '#mb .sk{border-color:rgba(205,170,110,.7);color:#f4e9d2;opacity:.95}#mb .sk.vazio{opacity:.28}#mb .sk .ic{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}#mb .sk .ic img{width:100%!important;height:100%!important;object-fit:cover;border-radius:50%!important}#mb .pg{font-size:12px;opacity:.86}#mb .sk.tiro{box-shadow:0 0 0 2px #6fb8ff,0 0 10px #6fb8ff}' +
    '#mb .poc.vazio{opacity:.85;border-style:dashed}#mb .poc.vazio .ic{filter:grayscale(.7);opacity:.6}#mb .poc .qt{position:absolute;left:0;right:0;bottom:1px;font:bold 11px/12px Tahoma,Arial,sans-serif;color:#fff;text-shadow:0 0 2px #000,0 0 2px #000,0 1px 2px #000;pointer-events:none}' +
    'body.mb-tira #mb{z-index:9600}body.mb-tira #mb .sk:not(.poc){outline:2px solid rgba(255,209,102,.7);opacity:1}#mb .sk.saindo .ic{opacity:.25}' +
    '#mb .aca{border-radius:6px;opacity:.9;background:rgba(14,8,8,.5)}#mb .aca .ic{position:absolute;inset:0;pointer-events:none}#mb .aca .ic img{width:100%;height:100%;display:block}#mb .aca.vazio{opacity:.4;border-style:dashed}body.mb-equipa.mb-acao #mb .aca{opacity:1;outline:2px solid #ffd166}' +
    '#mb .sk svg{width:72%;height:72%}#mb .sk .k{display:none}' +
    '#mb .sk .cd{position:absolute;left:0;bottom:0;width:100%;background:rgba(0,0,0,.6);height:0}#mb .sk .ct{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:15px;color:#fff;text-shadow:0 1px 3px #000}' +
    'body.mb-edit #mb .b{outline:2px dashed rgba(255,214,102,.9);outline-offset:2px;opacity:1}' +
    '#mbfs,#mbedit{position:fixed;z-index:75;padding:0;border:1px solid rgba(205,170,110,.5);border-radius:4px;background:rgba(14,8,8,.66);color:#e8dcc0;font:700 11px Tahoma,Arial,sans-serif;display:none;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#mbfs{left:8px;top:98px;height:30px;padding:0 10px}' +
    '#mbedit{right:196px;top:6px;width:34px;height:34px;font-size:15px}' +
    '#mbfs:active,#mbedit:active{background:rgba(190,40,50,.5)}' +
    '#mbcam{position:fixed;z-index:75;right:236px;top:6px;width:34px;height:34px;padding:0;border:1px solid rgba(205,170,110,.5);border-radius:4px;background:rgba(14,8,8,.66);color:#e8dcc0;display:none;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}#mbcam svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}#mbcam.on{border-color:#ffd166;color:#ffd166;background:rgba(96,30,16,.75)}body.is-touch #mbcam{display:flex}#mbcamDica{position:fixed;right:196px;top:46px;z-index:76;max-width:250px;padding:6px 10px;border:1px solid rgba(205,170,110,.5);border-radius:3px;background:rgba(10,6,6,.86);color:#f4e9d2;font:12px/1.35 Tahoma,Arial,sans-serif;pointer-events:none}#mbcamDica b{display:block;color:#ffd166}' +
    'body.is-touch #mbedit{display:flex!important}body.is-touch #mbfs{display:flex}' +
    '#mbbar{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:80;display:none;gap:8px;align-items:center;padding:6px 10px;border-radius:10px;background:rgba(7,12,24,.82);box-shadow:inset 0 0 0 1px rgba(255,214,102,.7);color:#ffe9b0;font:600 12px system-ui,sans-serif}' +
    '#mbbar button{font:700 12px system-ui,sans-serif;padding:6px 10px;border-radius:7px;border:0;background:rgba(120,196,255,.25);color:#fff}body.mb-janela #mbfs,body.mb-janela #expBox,body.mb-janela #chatBox:not(.on){visibility:hidden}body.is-touch #lojaWin{max-height:none!important}body.is-touch #netMenu{z-index:9000;top:8px;left:calc(50% - min(46vw,215px));max-height:calc(100vh - 16px)}body.is-touch #netMenu .h small{display:none}body.is-touch #netMenu .h button{width:44px;height:32px;font-size:24px}body.mb-edit #mbbar{display:flex}body.mb-equipa #mb{z-index:9600}body.mb-equipa #mb .sk{outline:2px solid #ffd166;opacity:1}' +
    /* HUD no toque: so as barras; os botoes I C S Q O abrem pela engrenagem; minimapa recolhido */
    'body.is-touch #mu-hotbar-host{display:none!important}' +
    /* nome + nivel entre as barras de vida e estamina, com o fio de XP embaixo (antes ficavam escondidos: no celular nao se via o nivel) */
    'body.is-touch .mu-hud-nameplate{grid-area:hb!important;justify-self:center!important;align-self:center!important;display:flex!important;gap:6px!important;align-items:center!important;white-space:nowrap}' +
    'body.is-touch .mu-player-class{display:none!important}body.is-touch .mu-player-name{font-size:9px!important;letter-spacing:.1em!important;max-width:30vw;overflow:hidden;text-overflow:ellipsis}' +
    'body.is-touch .mu-player-lvl{font-size:10px!important;padding:2px 6px!important}' +
    'body.is-touch .mu-exp-strip{grid-area:hb!important;align-self:end!important;justify-self:center!important;display:block!important;width:min(100%,190px)!important;height:3px!important}' +
    'body.is-touch .mu-sys-wrap{display:none!important;position:fixed!important;right:52px;top:48px;gap:6px;z-index:75;pointer-events:auto}body.is-touch.sys-aberto .mu-sys-wrap{display:flex!important}' +
    'body.is-touch #mu-hud-bottom{grid-template-areas:"hp hb mp"!important;grid-template-rows:auto!important;padding-bottom:max(4px,env(safe-area-inset-bottom))!important}' +
    'body.is-touch .mu-bar-slot{height:16px!important;width:clamp(120px,24vw,200px)!important}body.is-touch #netHud{display:none}body.is-touch .mu-bar-text{font-size:8px!important;padding:0 8px!important}' +
    /* [25/12/2026] barra do computador some; menu do L2 no topo direito; radar redondo embaixo dele */
    'body.is-touch #l2-shortcut-wnd{display:none!important}' +
    'body.is-touch #l2-menu-wnd{left:auto!important;right:6px!important;top:4px!important;bottom:auto!important;transform:scale(.88)!important;transform-origin:top right!important}' +
    'body.is-touch #l2-status-wnd{left:6px!important;top:6px!important;transform:none!important}' +
    'body.is-touch #map-panel .atmo-bar-box,body.is-touch #teleport-bar{display:none!important}' +
    'body.is-touch #minimap-wrap{display:block!important;width:82px!important;height:82px!important;border:0!important;outline:0!important;border-radius:50%!important;background:transparent!important;box-shadow:0 0 0 2px rgba(205,170,110,.65),0 2px 8px rgba(0,0,0,.7)!important;overflow:hidden!important}' +
    'body.is-touch #map-panel{top:52px!important;right:10px!important}body.is-touch #minimap{border-radius:50%}' +
    'body.is-touch #chatBtn{left:8px!important;top:98px!important;height:30px;padding:0 10px!important;border:1px solid rgba(205,170,110,.5)!important;border-radius:4px!important;background:rgba(14,8,8,.66)!important;color:#e8dcc0!important;font:700 11px Tahoma,Arial,sans-serif!important}' +
    'body.is-touch #chatBox.toq{top:auto;bottom:6px;left:calc(50% - min(165px,21vw));width:min(330px,42vw);font-size:11px}body.is-touch #chatBox.toq.on{bottom:auto;top:8px;z-index:9000}body.is-touch #chatBox.toq:not(.on) #chatLog{max-height:62px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end}' +
    'body.is-touch #lojaPocao{display:none!important}' +                       /* a pocao fica nos atalhos */
    '@media (max-height:335px){body.is-touch #minimap-wrap{width:64px!important;height:64px!important}}' +
    'body.is-touch #netBtn{padding:5px 9px!important;font-size:9.5px!important;letter-spacing:.08em!important}body.is-touch #btnReturnCity{left:96px!important;top:98px!important;height:30px;box-sizing:border-box;padding:0 12px!important;border:1px solid rgba(205,170,110,.5)!important;border-radius:4px!important;background:rgba(14,8,8,.66)!important;color:#e8dcc0!important;font:700 11px Tahoma,Arial,sans-serif!important;letter-spacing:0!important;text-transform:none!important;box-shadow:none!important}body.is-touch.mb-arena #expBox{display:none!important}body.is-touch #banner{top:17%;width:min(52vw,460px)}body.is-touch #banner .t{font-size:18px;letter-spacing:.08em}body.is-touch #banner .s{font-size:11px;letter-spacing:.04em;color:#e8dcc0;text-shadow:0 1px 2px #000}body.is-touch #netBtn{top:46px!important;left:10px!important}' +
    /* [30/12/2026] dono: moldura do L2 nos slots e espada no lugar de ATACAR. Texturas do auto-farm do servidor dele (tools/ui_l2/botoes_toque.py) */
    '#mb .atk,#mb .sk,#mb .ac,#mb .pg{border:0!important;background:url(assets/ui/mobile/slot.png?v=1) center/100% 100% no-repeat!important;opacity:.96}' +
    '#mb .sk.vazio{opacity:.72}#mb .poc.vazio{opacity:.8;border:0}#mb .atk:active,#mb .atk.on,#mb .sk:active,#mb .sk.on,#mb .ac:active,#mb .ac.on,#mb .pg:active,#mb .pg.on{background-image:url(assets/ui/mobile/slot_on.png?v=1)!important}' +
    '#mb .sk .ic,#mb .sk .cd{border-radius:50%}#mb .sk .ic{inset:5%;overflow:hidden}#mb .sk:not(.vazio)::after{content:"";position:absolute;inset:0;background:url(assets/ui/mobile/aro.png?v=1) center/100% 100% no-repeat;pointer-events:none}#mb .sk .cd{left:5%;width:90%;border-radius:0}#mb .poc.vazio .ic{inset:20%}' +
    '#mb .atk .esp{width:64%;height:64%;pointer-events:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.8))}#mb .atk.usar{color:#c8ffe2;border-radius:50%}#mb .ac svg{width:44%;height:44%;color:#d9b777;filter:drop-shadow(0 1px 1px #000)}#mb .pg{color:#e2c48c}' +
    '#mb .aca{border:1px solid #6b5636;box-shadow:inset 0 0 0 1px #14100b,0 1px 3px rgba(0,0,0,.7)}' +
    /* chat sempre na tela: tira curta embaixo no centro; tocar nela abre para escrever */
    'body.is-touch #chatBox.toq:not(.on) #chatLog{pointer-events:auto;min-height:18px;max-height:34px;padding:2px 4px;background:linear-gradient(90deg,transparent,rgba(8,6,6,.42) 12%,rgba(8,6,6,.42) 88%,transparent)}body.is-touch #chatBox.toq:not(.on) #chatLog div.velha{opacity:.8}body.is-touch #chatBox.toq:not(.on) #chatLog:empty::before{content:"Toque para conversar";color:#b9ad97;text-align:center}';
  var I = {
    pul: '<svg viewBox="0 0 24 24"><path d="M6 14l6-6 6 6M6 19l6-6 6 6"/></svg>',
    esq: '<svg viewBox="0 0 24 24"><path d="M5 7l5 5-5 5M12 7l5 5-5 5"/></svg>'
  };
  /* posicoes padrao em px a partir do canto inferior direito: {r: borda direita, b: borda de baixo, w: tamanho}. Leque: skills em meia-lua ao redor do ATACAR. */
  function padrao(){
    var alt = Math.min(innerHeight, innerWidth), baixa = alt < 335, k = baixa ? .88 : (alt > 500 ? 1.25 : 1), W = Math.round(78 * k), w = Math.round(46 * k), cx = 12 + W / 2, cy = 12 + W / 2, L = { atk: { r: 12, b: 12, w: W } };
    function poe(id, graus, R, tam){ var a = graus * Math.PI / 180; tam = tam || w; L[id] = { r: Math.round(cx - R * k * Math.cos(a) - tam / 2), b: Math.max(4, Math.round(cy + R * k * Math.sin(a) - tam / 2)), w: tam }; }
    poe('esq', 188, 92); poe('s0', 153, 92); poe('s1', 118, 92); poe('s2', 84, 92);
    poe('pul', 190, 148); poe('s3', 168, 148); poe('s4', 146, 148); poe('s5', 124, 148); poe('pag', 104, 146, Math.round(36 * k)); poe('poc', 82, 142, Math.round(40 * k));      /* [pocao-extra] fora dos 6 de skill */
    for(var q = 0; q < 3; q++) L['a' + q] = { r: 102 + (2 - q) * 42, b: innerHeight - 94, w: 34 };      /* [acoes 29/12/2026] 3 espacos de acao ao lado do radar */
    return L;
  }
  function salvo(){ try { return JSON.parse(localStorage.getItem(LAY) || 'null') || {}; } catch(e){ return {}; } }
  function aplica(b, l){ b.style.right = l.r + 'px'; b.style.bottom = l.b + 'px'; b.style.width = b.style.height = l.w + 'px'; }
  function ini(){
    document.body.classList.add('is-touch'); if(/arena\.html/.test(location.pathname) || document.getElementById('btnReturnCity')) document.body.classList.add('mb-arena');
    var sair = document.getElementById('btnReturnCity'); if(sair) sair.textContent = 'sair para Dion';
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var g = document.createElement('div'); g.id = 'mbgira'; g.innerHTML = (function(){                    /* [giro-toque] Android: o 1o toque ja entra em tela cheia e deita a tela (abaixo); iPhone nao deixa travar */
      var d = document.documentElement, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      return (!ios && (d.requestFullscreen || d.webkitRequestFullscreen) && screen.orientation && screen.orientation.lock)
        ? '<img src="icons/capa.jpg" alt="L2 Ikarus" class="gCapa"><span class="gBt">Toque para jogar</span>'
        : '<img src="icons/capa.jpg" alt="L2 Ikarus" class="gCapa"><span class="gFone"></span><strong>Gire o celular</strong><small>O jogo é jogado com o celular deitado. Se a tela não girar, desligue o bloqueio de rotação.</small>';
    })(); if(!window.__casca) document.body.appendChild(g);      /* [casca] em jogo.html o aviso e da moldura */
    var de = document.documentElement, f = document.createElement('button'); f.id = 'mbfs'; f.type = 'button'; f.textContent = 'tela cheia';
    f.onclick = function(){ if(window.__casca) return window.__casca.toque(); try { (de.requestFullscreen || de.webkitRequestFullscreen).call(de); } catch(e){} try { screen.orientation.lock('landscape'); } catch(e){} f.style.display = 'none'; };
    document.addEventListener('fullscreenchange', function(){ f.style.display = document.fullscreenElement ? 'none' : ''; });
    if(!(de.requestFullscreen || de.webkitRequestFullscreen)) f.style.display = 'none';          /* iPhone: sem tela cheia; instalar o app (PWA) resolve */
    if(window.__casca || window.matchMedia('(display-mode: fullscreen)').matches) f.style.display = 'none';
    document.body.appendChild(f);
    /* ---- giro FORCADO: horizontal sempre, sem pedir; segura o celular em pe ou mexendo nao tira do jogo ---- */
    function travaGiro(){ if(window.__casca) return; try { var pr = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if(pr && pr.catch) pr.catch(function(){}); } catch(e){} }
    var ultFs = 0;
    function forcaTelaCheia(){
      if(window.__casca) return window.__casca.toque();
      if(!document.fullscreenElement && window.matchMedia('(display-mode: fullscreen)').matches) return travaGiro();      /* [aviso-tela 26/12/2026] app instalado JA abre em tela cheia: pedir de novo so fazia o navegador mostrar 'para sair da tela cheia, arraste...' */
      if(navigator.userActivation && !navigator.userActivation.isActive) return travaGiro();      /* no toque so vale quando o dedo solta: pedir ao encostar era recusado e ainda travava o pedido certo por 1,5 s */
      var fs = document.fullscreenElement || document.webkitFullscreenElement, t = Date.now();
      if(!fs && t - ultFs > 1500 && (de.requestFullscreen || de.webkitRequestFullscreen)){ ultFs = t;
        try { var r = (de.requestFullscreen || de.webkitRequestFullscreen).call(de, { navigationUI: 'hide' }); if(r && r.then) r.then(travaGiro, travaGiro); else travaGiro(); } catch(e){ travaGiro(); } }
      else travaGiro();
    }
    var luz = null;
    function mantemTelaLigada(){ try { if(navigator.wakeLock && !luz && document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(function(l){ luz = l; l.addEventListener('release', function(){ luz = null; }); }).catch(function(){}); } catch(e){} }
    travaGiro();                                                    /* app instalado (PWA): trava na hora; no navegador exige tela cheia (primeiro toque) */
    ['pointerdown', 'touchend', 'click'].forEach(function(ev){ document.addEventListener(ev, function(){ forcaTelaCheia(); mantemTelaLigada(); }, { capture: true, passive: true }); });
    document.addEventListener('fullscreenchange', travaGiro);
    document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible'){ travaGiro(); mantemTelaLigada(); } });
    window.addEventListener('orientationchange', travaGiro);
    try { history.pushState({ g: 1 }, '', location.href); window.addEventListener('popstate', function(){ try { history.pushState({ g: 1 }, '', location.href); } catch(e){} }); } catch(e){}      /* gesto/botao voltar sem querer nao fecha o jogo */
    if(pagina !== 'outra'){
      /* [30/12/2026] dono: o lapis (mover botoes) e a camera que segue a mira sairam da tela e foram para Opcoes > Jogo (js/opcoes_l2.js; na arena, a janela antiga ganha as duas linhas aqui) */
      window.MobileHud = { editar: function(){ if(window.toggleCfg) try { toggleCfg(false); } catch(_){} editar(true); }, segue: function(v){ return window.__camSegue ? window.__camSegue(v) : localStorage.getItem('isblade.cam_segue') === '1'; } };
      setTimeout(function(){ var cf = document.getElementById('cfg'), cc = document.getElementById('cfgCam'); if(!cf || !cc || cf.classList.contains('l2opt') || !cc.closest('label')) return;
        var l = document.createElement('label'), bt = document.createElement('button'); l.innerHTML = '<input type="checkbox"><span>Câmera segue a mira<small>O golpe vai onde está o V da mira. Desligado: a mira escolhe o alvo mais perto.</small></span>';
        var ck = l.querySelector('input'); ck.checked = !!MobileHud.segue(); ck.addEventListener('change', function(){ MobileHud.segue(ck.checked); });
        bt.type = 'button'; bt.className = 'l2-cfg-btn sub'; bt.textContent = 'MOVER OS BOTÕES DA TELA'; bt.style.width = '100%'; bt.addEventListener('click', function(e){ e.stopPropagation(); MobileHud.editar(); });
        var o = cc.closest('label'); o.after(l); l.after(bt); }, 3000);
      var bar = document.createElement('div'); bar.id = 'mbbar'; bar.innerHTML = 'Arraste os botões &nbsp;<button type="button" id="mbsalva">Salvar</button><button type="button" id="mbpadrao">Padrão</button>'; document.body.appendChild(bar);
      bar.querySelector('#mbsalva').onclick = function(){ editar(false); };
      bar.querySelector('#mbpadrao').onclick = function(){ try { localStorage.removeItem(LAY); } catch(e){} posiciona(); };
      montaBotoes();
    }
  }
  var botoes = {}, ESPADA = '<img class="esp" src="assets/ui/mobile/espada.png?v=1" alt="Atacar" draggable="false">';
  function posiciona(){ var P = padrao(), S = salvo(); Object.keys(botoes).forEach(function(id){ aplica(botoes[id], S[id] || P[id]); }); }
  function editar(on){ editando = on; document.body.classList.toggle('mb-edit', on); if(on){ document.body.classList.remove('sys-aberto', 'mapa-aberto'); } }
  function tecla(tipo, key, code){ try { window.dispatchEvent(new KeyboardEvent(tipo, { key: key, code: code || '', bubbles: true, cancelable: true })); } catch(e){} }
  function botao(id, cls, txt, aperta, solta){
    var b = document.createElement('div'); b.className = 'b ' + cls; b.innerHTML = txt; b.dataset.id = id;
    var ativo = null, arrasta = null;
    b.addEventListener('pointerdown', function(e){
      e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch(x){} ativo = e.pointerId;
      if(editando){ arrasta = true; return; }
      b.classList.add('on'); aperta(e);
    });
    b.addEventListener('pointermove', function(e){
      if(!arrasta || !editando) return; var w = b.offsetWidth;
      var r = Math.max(0, Math.min(innerWidth - w, Math.round(innerWidth - e.clientX - w / 2))), bt = Math.max(0, Math.min(innerHeight - w, Math.round(innerHeight - e.clientY - w / 2)));
      b.style.right = r + 'px'; b.style.bottom = bt + 'px';
    });
    function fim(){
      if(ativo === null) return; ativo = null;
      if(arrasta){ arrasta = null; var S = salvo(); S[id] = { r: parseInt(b.style.right, 10) || 0, b: parseInt(b.style.bottom, 10) || 0, w: b.offsetWidth }; try { localStorage.setItem(LAY, JSON.stringify(S)); } catch(e){} return; }
      b.classList.remove('on'); if(solta) solta();
    }
    b.addEventListener('pointerup', fim); b.addEventListener('pointercancel', fim); b.addEventListener('lostpointercapture', fim);
    ['touchstart', 'contextmenu'].forEach(function(n){ b.addEventListener(n, function(e){ e.preventDefault(); }); });
    botoes[id] = b; return b;
  }
  var modoUsar = false, seguraAtk = false;
  function rotulo(t){ t = (t || '').toLowerCase(); return /falar/.test(t) ? 'FALAR' : /portal|dungeon|entrar|sair|duelo|pvp|arena|retorn/.test(t) ? 'ENTRAR' : (/bau|baú|porta/.test(t) ? 'ABRIR' : 'USAR'); }
  function montaBotoes(){
    var mb = document.createElement('div'); mb.id = 'mb';
    var atk = botao('atk', 'atk', ESPADA, function(){
      if(modoUsar){ window.__soUsar = true; try { tecla('keydown', 'e', 'KeyE'); } finally { window.__soUsar = false; } setTimeout(function(){ tecla('keyup', 'e', 'KeyE'); }, 60); return; }
      seguraAtk = true; if(window.__atkToque) window.__atkToque(true);
    }, function(){ if(seguraAtk){ seguraAtk = false; if(window.__atkToque) window.__atkToque(false); } });
    mb.appendChild(atk);
    mb.appendChild(botao('esq', 'ac esq', I.esq, function(){ tecla('keydown', 'Shift', 'ShiftLeft'); }, function(){ tecla('keyup', 'Shift', 'ShiftLeft'); }));
    mb.appendChild(botao('pul', 'ac pul', I.pul, function(){ tecla('keydown', ' ', 'Space'); }, function(){ tecla('keyup', ' ', 'Space'); }));
    var bp = botao('pag', 'pg', '1/2', function(){ pag = pag ? 0 : 1; bp.textContent = pag ? '2/2' : '1/2'; espelha(); }); mb.appendChild(bp);
    var sk = [];
    for(var i = 0; i < 6; i++){ (function(i){
      var b = botao('s' + i, 'sk', '<span class="ic"></span><span class="k"></span><span class="cd"></span><span class="ct"></span>', function(e){
        var n = i + pag * 6, H = window.L2Hud;
        if(window._selectedSkillToPlace && H){
          guarda(n); return;
        }
        if(H && H.slots[n] && e) pega(e, n, b);
        if(H && H.slots[n] && document.body.classList.contains('mb-janela')) return;      /* janela aberta = arrumando a barra: a skill sai so no toque curto (pega) */
        if(H && H.slots[n] && H.slots[n].type === 'skill' && window.MiraSkill && MiraSkill.aperta(H.slots[n].skillSlot, 't' + i)) return;      /* [mira-skill] segurar mostra a area no chao; soltar usa; arrastar para fora desiste */
        if(H && typeof H.triggerSlot === 'function') H.triggerSlot(n);
        else if(window.MuHudRef) window.MuHudRef.triggerSlot(n);
      }, function(){ if(window.MiraSkill) MiraSkill.solta('t' + i); });
      b._ic = b.querySelector('.ic'); b._cd = b.querySelector('.cd'); b._ct = b.querySelector('.ct'); b.classList.add('vazio');
      mb.appendChild(b); sk.push(b);
    })(i); }
    /* [pocao-extra 26/12/2026] dono: a pocao de HP nao pode tomar um slot de habilidade. Botao so dela, com a quantidade e a recarga; sem pocao fica a garrafa apagada, mostrando que o lugar e dela */
    var poc = botao('poc', 'sk poc vazio', '<span class="ic"><img src="assets/icones/pocao_vida.png" alt="Poção de vida"></span><span class="cd"></span><span class="ct"></span><span class="qt"></span>', function(){ if(!poc._n){ try { Chat.sistema('Sem poção de HP. Compre na loja: ela aparece aqui sozinha.'); } catch(_){} return; } if(window.usarConsumivel) window.usarConsumivel('pocao_vida'); });
    poc._cd = poc.querySelector('.cd'); poc._ct = poc.querySelector('.ct'); poc._qt = poc.querySelector('.qt'); poc._n = null; poc._ate = 0; mb.appendChild(poc);
    /* [acoes 29/12/2026] dono: "3 slotzinhos pequenos" para acoes (pegar, dancar, sentar, grupo, montaria no futuro). Puxe a acao da janela Actions e solte aqui; segurar 0,6 s esvazia. Guardado no aparelho, por personagem */
    var ac = [], AK = 'isblade.acoes_toque.' + (function(){ try { return localStorage.getItem('isblade_active_character_id') || ''; } catch(e){ return ''; } })(), AV = null;
    try { AV = JSON.parse(localStorage.getItem(AK) || 'null'); } catch(e){} if(!Array.isArray(AV)) AV = ['Pickup', 'sitstand', 'socialdance'];
    function acMostra(){ for(var i = 0; i < 3; i++){ var c = AV[i] && window.__acaoCarga ? window.__acaoCarga(AV[i]) : null; ac[i]._ic.innerHTML = c ? '<img src="' + c.ico + '" alt="' + c.name + '">' : ''; ac[i].classList.toggle('vazio', !c); } }
    function acPoe(i, cmd){ AV[i] = cmd; try { localStorage.setItem(AK, JSON.stringify(AV)); } catch(e){} acMostra(); }
    [0, 1, 2].forEach(function(i){
      var tm = 0, b = botao('a' + i, 'aca', '<span class="ic"></span>', function(){ clearTimeout(tm); if(AV[i]) tm = setTimeout(function(){ tm = 0; acPoe(i, null); try { navigator.vibrate && navigator.vibrate(15); } catch(x){} }, 600); else tm = 0; if(!AV[i]) try { Chat.sistema('Espaço de ação: abra Actions e arraste uma ação para cá.'); } catch(_){} },
        function(){ if(!tm) return; clearTimeout(tm); tm = 0; var c = window.__acaoCarga && window.__acaoCarga(AV[i]); if(c) window.__acaoL2(c.id, c.name); });
      b._ic = b.querySelector('.ic'); mb.appendChild(b); ac.push(b);
    }); acMostra();
    function pocao(){
      var I = window.__invDados && window.__invDados(); if(!I || !I.srv) return;
      var n = I.consum.pocao_vida | 0, L = window.Loja && Loja.dados && Loja.dados(), rc = ((L && L.consumiveis && L.consumiveis.pocao_vida) || {}).recarga || 10, ag = performance.now() / 1000;
      if(poc._n !== null && n === poc._n - 1) poc._ate = ag + rc;
      if(n !== poc._n){ poc._n = n; poc._qt.textContent = !n ? '' : n > 999 ? Math.floor(n / 1000) + 'k' : n; poc.classList.toggle('vazio', !n); }
      var f = Math.max(0, poc._ate - ag), t = f > 0 ? String(Math.ceil(f)) : ''; if(poc._t !== t){ poc._t = t; poc._ct.textContent = t; poc._qt.style.display = t ? 'none' : ''; } poc._cd.style.height = f > 0 ? Math.round(f / rc * 100) + '%' : '0';
    }
    /* [limpa-slot 26/12/2026] dono: segurar o botao e arrastar para fora tira a habilidade; em cima de outro botao, troca de lugar. Em combate a skill continua saindo no ato (nada espera o segurar);
       com uma janela aberta e hora de arrumar: arrasta direto e a skill so sai no toque curto. */
    function pega(e, n, b){
      var H = window.L2Hud, d = H.slots[n], x0 = e.clientX, y0 = e.clientY, pid = e.pointerId, jan = document.body.classList.contains('mb-janela'), g = null, morto = false, off = pag * 6;
      var tm = setTimeout(function(){ if(!jan && window.MiraSkill && MiraSkill.ativo) tm = setTimeout(ergue, 1100); else ergue(); }, 450);      /* mirando uma skill: so vira 'tirar da barra' segurando mais tempo */
      function ergue(){
        clearTimeout(tm); if(g || morto || H.slots[n] !== d) return;
        g = document.createElement('div'); g.style.cssText = 'position:fixed;left:' + x0 + 'px;top:' + y0 + 'px;width:44px;height:44px;margin:-54px 0 0 -22px;z-index:2147480001;pointer-events:none;border:1px solid #ffd166;box-shadow:0 2px 8px #000;background:#000';
        g.innerHTML = '<div style="position:absolute;inset:0;overflow:hidden">' + b._ic.innerHTML + '</div><span style="position:absolute;left:50%;bottom:100%;transform:translateX(-50%);white-space:nowrap;padding:2px 6px;margin-bottom:4px;background:rgba(10,6,6,.85);color:#f4e9d2;font:bold 11px Tahoma,Arial,sans-serif"></span>';
        g._t = g.querySelector('span'); var im = g.querySelector('img'); if(im) im.style.cssText = 'width:100%;height:100%;display:block';
        document.body.appendChild(g); document.body.classList.add('mb-tira'); b.classList.add('saindo'); dica(x0, y0); try { navigator.vibrate && navigator.vibrate(15); } catch(x){}
      }
      function onde(x, y){      /* indice do botao embaixo do dedo; -1 = fora de tudo; -2 = ainda perto demais do proprio botao */
        for(var i = 0; i < 6; i++){ var r = sk[i].getBoundingClientRect(), D = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2); if(D <= r.width / 2 + 5) return i + off; }
        return Math.hypot(x - x0, y - y0) < 50 ? -2 : -1;
      }
      function dica(x, y){ var o = onde(x, y); g._t.textContent = o === -1 ? 'Solte para tirar' : o === -2 || o === n ? 'Arraste para fora' : 'Trocar de lugar'; }
      function anda(q){
        if(q.pointerId !== pid || morto) return;
        if(!jan && window.MiraSkill && MiraSkill.ativo && onde(q.clientX, q.clientY) !== -2 && onde(q.clientX, q.clientY) !== n) MiraSkill.cancela();
        if(!g){ var D = Math.hypot(q.clientX - x0, q.clientY - y0); if(jan && D > 8) ergue(); else if(!jan && D > 14){ morto = true; clearTimeout(tm); } if(!g) return; }
        g.style.left = q.clientX + 'px'; g.style.top = q.clientY + 'px'; dica(q.clientX, q.clientY);
      }
      function solta(q){
        if(q.pointerId !== pid) return; clearTimeout(tm);
        window.removeEventListener('pointermove', anda, true); window.removeEventListener('pointerup', solta, true); window.removeEventListener('pointercancel', solta, true);
        if(!g){ if(jan && q.type === 'pointerup') H.triggerSlot(n); return; }
        g.remove(); document.body.classList.remove('mb-tira'); b.classList.remove('saindo'); if(q.type !== 'pointerup') return;
        var o = onde(q.clientX, q.clientY); if(o === -2 || o === n || H.slots[n] !== d) return;
        if(o === -1) H.slots[n] = null; else { H.slots[n] = H.slots[o]; H.slots[o] = d; }
        H.saveSlots(); H.sync(); espelha();
      }
      window.addEventListener('pointermove', anda, true); window.addEventListener('pointerup', solta, true); window.addEventListener('pointercancel', solta, true);
    }
    document.body.appendChild(mb); posiciona();
    function guarda(n){
      var H = window.L2Hud; if(!H || !window._selectedSkillToPlace) return;
      H.slots[n] = Object.assign({}, window._selectedSkillToPlace);
      H.saveSlots(); H.sync(); espelha();
      window._selectedSkillToPlace = null; document.body.classList.remove('mb-equipa');
      document.querySelectorAll('.l2-sk-row.selected').forEach(function(el){ el.classList.remove('selected'); });
      try { if(window.banner) window.banner('ATALHO PRONTO', 'Atalho ' + (n + 1), '#ffd166'); } catch(_) {}
    }
    /* [arrasta-toque 26/12/2026] o dedo puxa um item da mochila ou uma skill da janela e solta no botao de atalho (o arrastar do navegador nao existe no toque). Usado por inventario_ui, status e skills_ui */
    window.__mbArrasta = function(ev, carga){
      if(ev.pointerType === 'mouse') return; var x0 = ev.clientX, y0 = ev.clientY, pid = ev.pointerId, g = null;
      function anda(e){
        if(e.pointerId !== pid) return;
        if(!g){
          if(Math.hypot(e.clientX - x0, e.clientY - y0) < 8) return;
          g = document.createElement('div'); g.style.cssText = 'position:fixed;width:40px;height:40px;margin:-20px 0 0 -20px;z-index:2147480001;pointer-events:none;border:1px solid #ffd166;box-shadow:0 2px 8px #000;background:#000 center/cover no-repeat;overflow:hidden';
          if(carga.ico) g.style.backgroundImage = 'url("' + carga.ico + '")'; else g.innerHTML = carga.svg || ''; document.body.appendChild(g);
          window._selectedSkillToPlace = carga; document.body.classList.add('mb-equipa');      /* acende os botoes e passa eles para a frente da janela */
        }
        g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px';
      }
      function solta(e){
        if(e.pointerId !== pid) return;
        window.removeEventListener('pointermove', anda, true); window.removeEventListener('pointerup', solta, true); window.removeEventListener('pointercancel', solta, true);
        if(!g) return; g.remove();
        if(!(e.type === 'pointerup' && window.__mbSolta(e.clientX, e.clientY))){ window._selectedSkillToPlace = null; document.body.classList.remove('mb-equipa'); }
      }
      window.addEventListener('pointermove', anda, true); window.addEventListener('pointerup', solta, true); window.addEventListener('pointercancel', solta, true);
    };
    window.__mbSolta = function(x, y){      /* [arrasta-toque 26/12/2026] item da mochila solto com o dedo em cima de um botao de atalho (js/inventario_ui.js) */
      var lx = document.querySelector('#inv .l2-inv-trash'), cl = window._selectedSkillToPlace, rl = lx && lx.getBoundingClientRect(); if(rl && rl.width && cl && cl.isConsum && window.__invLixo && x >= rl.left - 5 && x <= rl.right + 5 && y >= rl.top - 5 && y <= rl.bottom + 5){ window._selectedSkillToPlace = null; document.body.classList.remove('mb-equipa'); __invLixo('__c_' + cl.consumKey); return true; }      /* [lixeira 02/01/2027] */
      if(cl && cl.consumKey === 'adena'){ window._selectedSkillToPlace = null; document.body.classList.remove('mb-equipa'); var fo = document.elementFromPoint(x, y); if(window.__invChao && !(fo && fo.closest && fo.closest('#inv'))) __invChao('adena', x, y); return true; }      /* [adena 02/01/2027] soltou fora da mochila = joga no chao; adena nao vira atalho */
      var rp = poc.getBoundingClientRect(), cg = window._selectedSkillToPlace; if(cg && cg.type === 'item' && x >= rp.left - 5 && x <= rp.right + 5 && y >= rp.top - 5 && y <= rp.bottom + 5 && /pocao_vida/.test(JSON.stringify(cg))){ window._selectedSkillToPlace = null; document.body.classList.remove('mb-equipa'); return true; }      /* a pocao ja mora no botao dela: soltar ali nao ocupa habilidade */
      if(cg && cg.type === 'acao') for(var a = 0; a < 3; a++){ var ra = ac[a].getBoundingClientRect(); if(x >= ra.left - 5 && x <= ra.right + 5 && y >= ra.top - 5 && y <= ra.bottom + 5){ window._selectedSkillToPlace = null; document.body.classList.remove('mb-equipa'); acPoe(a, cg.id); return true; } }
      for(var i = 0; i < 6; i++){ var r = sk[i].getBoundingClientRect(), dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2); if(dx * dx + dy * dy <= Math.pow(r.width / 2 + 5, 2)){ guarda(i + pag * 6); return true; } }
      return false;
    };
    setInterval(function(){                                       /* espelha icone e recarga da barra; troca ATACAR por ENTRAR/ABRIR perto de portal, bau ou porta */
      var pr = document.getElementById('portal-prompt'), ver = !editando && !!(pr && getComputedStyle(pr).display !== 'none' && pr.textContent.trim());
      modoUsar = ver; atk.classList.toggle('usar', ver); var tx = ver ? rotulo(pr.textContent) : ''; if(atk._tx !== tx){ atk._tx = tx; if(tx) atk.textContent = tx; else atk.innerHTML = ESPADA; }
      document.body.classList.toggle('mb-equipa', !!window._selectedSkillToPlace); document.body.classList.toggle('mb-acao', !!window._selectedSkillToPlace && window._selectedSkillToPlace.type === 'acao');
      espelha(); pocao();
    }, 150);
    function espelha(){
      var l2 = document.querySelectorAll('.l2-sc-slot'), nat = l2.length > 0 && window.L2Hud, fila = nat ? l2 : document.querySelectorAll('.mu-hotbar-slot'), p = nat ? '.l2-sc-' : '.slot-', off = pag * 6;
      if(!nat && fila.length < 12) off = 0;
      for(var i = 0; i < 6; i++){
        var s = fila[i + off], b = sk[i]; if(!s || !b) continue;
        var ic = s.querySelector(p + 'icon'), cd = s.querySelector(p + 'cd-fill'), ct = s.querySelector(p + 'cd-txt'), au = nat && s.querySelector('.l2-sc-auto-border');
        var h = ((!nat || window.L2Hud.slots[i + off]) && ic) ? ic.innerHTML : '';
        if(b._h !== h){ b._h = h; b._ic.innerHTML = h; b.classList.toggle('vazio', !h); }
        var ch = cd ? cd.style.height || '0' : '0', tx = ct ? ct.textContent : '', ti = !!(au && au.style.display === 'block');
        if(b._ch !== ch){ b._ch = ch; b._cd.style.height = ch; }
        if(b._tx !== tx){ b._tx = tx; b._ct.textContent = tx; }
        if(b._ti !== ti){ b._ti = ti; b.classList.toggle('tiro', ti); }
      }
    }
    /* ---- janelas: cabem inteiras na tela do celular (encolhe e encosta) e o X ganha area de toque de dedo ---- */
    var X = document.createElement('div'); X.id = 'mbx'; X.style.cssText = 'position:fixed;width:44px;height:44px;z-index:2147480000;display:none;touch-action:none'; document.body.appendChild(X);
    X.addEventListener('pointerdown', function(e){ e.preventDefault(); e.stopPropagation(); }); X.addEventListener('click', function(e){ e.stopPropagation(); var f = X._j; X.style.display = 'none'; if(f){ if(f.fechar) f.fechar(); else UIJanelas.fecharTopo(); } });
    var FORA = { chat: 1, painel_morte: 1, pergunta_res: 1, pergunta_item: 1, netPed: 1 }, EXTRA = ['l2-sysmenu', 'siegeWin', 'claWin', 'tronoWin'];
    function encaixa(el){
      var cs = getComputedStyle(el); if(cs.position !== 'fixed' && cs.position !== 'absolute') return null;
      var w = el.offsetWidth, h = el.offsetHeight; if(!w || !h || w >= innerWidth - 4) return null;
      var k = Math.min(1, (innerHeight - 6) / h, (innerWidth - 6) / w); k = Math.floor(k * 100) / 100;
      if(k < 1 || el._escala < 1){ if(el._escala !== k || cs.transform === 'none'){ el._escala = k; el.style.setProperty('transform-origin', '0 0', 'important'); el.style.setProperty('transform', k < 1 ? 'scale(' + k + ')' : 'none', 'important'); } }
      var r = el.getBoundingClientRect(), x = Math.max(3, Math.min(innerWidth - r.width - 3, r.left)), y = Math.max(3, Math.min(innerHeight - r.height - 3, r.top));
      if(!el.classList.contains('l2-dragging') && (Math.abs(x - r.left) > 1 || Math.abs(y - r.top) > 1)){
        el.style.setProperty('left', Math.round(el.offsetLeft + x - r.left) + 'px', 'important'); el.style.setProperty('top', Math.round(el.offsetTop + y - r.top) + 'px', 'important');
        el.style.setProperty('right', 'auto', 'important'); el.style.setProperty('bottom', 'auto', 'important'); r = el.getBoundingClientRect(); }
      return r;
    }
    function janelas(){
      if(!window.UIJanelas) return; var L = UIJanelas.obterJanelasAbertas(), topo = null, zt = -1;
      if(window._selectedSkillToPlace && !L.some(function(j){ return /^(stp|skp|inv|status|skills|inventario)/.test(j.id); })) window._selectedSkillToPlace = null;      /* fechou a janela sem escolher o atalho */
      L.forEach(function(j){ if(FORA[j.id]) return; var el = null; try { el = j.el(); } catch(e){} if(!el) return; var r = encaixa(el); if(!r) return; var z = +getComputedStyle(el).zIndex || 0; if(z >= zt){ zt = z; topo = [j, r]; } });
      EXTRA.forEach(function(id){ var el = document.getElementById(id); if(el && el.offsetWidth) encaixa(el); });
      document.body.classList.toggle('mb-janela', L.length > 0);
      if(topo && !document.body.classList.contains('mb-equipa')){ X._j = topo[0]; X.style.left = Math.round(topo[1].right - 32) + 'px'; X.style.top = Math.round(topo[1].top - 12) + 'px'; X.style.display = 'block'; } else X.style.display = 'none';
    }
    setInterval(janelas, 180);
    var mw = document.getElementById('minimap-wrap'); if(mw) mw.addEventListener('click', function(){ if(window.MapaL2) MapaL2.alterna(); });
    window.addEventListener('resize', posiciona);
  }
  if(document.body) ini(); else document.addEventListener('DOMContentLoaded', ini);
})();
