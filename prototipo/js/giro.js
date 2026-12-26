/* giro.js — tela deitada AUTOMATICA em todas as paginas (celular/tablet).
   - Ao abrir: tenta travar em horizontal na hora (funciona no app instalado/PWA).
   - No navegador o Android so deixa travar em tela cheia: o 1o toque em qualquer lugar entra em tela cheia + trava.
   - iPhone/iPad (sem trava): aviso "Gire o celular" enquanto estiver em pe.
   Em PC nao faz nada. Independente do mobile.js (que cuida dos botoes do jogo): os dois podem estar na mesma pagina. */
(function(){
  if(window.__giro) return; window.__giro = 1;
  var touch = false;
  try { touch = window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 1 && !window.matchMedia('(any-pointer: fine)').matches); } catch(e){}
  if(!touch) return;
  if(window.__casca){ ['pointerdown', 'touchend', 'click'].forEach(function(ev){ document.addEventListener(ev, window.__casca.toque, { capture: true, passive: true }); }); return; }      /* [casca] dentro de jogo.html quem cuida da tela e a moldura */
  var de = document.documentElement, ult = 0;
  function trava(){ try { var p = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if(p && p.catch) p.catch(function(){}); } catch(e){} }
  function telaCheia(ev){
      if(ev && ev.target && ev.target.closest && ev.target.closest('#instala')) return;      /* o botao de instalar precisa do toque so para ele */
      if(!document.fullscreenElement && window.matchMedia('(display-mode: fullscreen)').matches) return trava();      /* [aviso-tela 26/12/2026] app instalado JA abre em tela cheia: pedir de novo so fazia o navegador mostrar 'para sair da tela cheia, arraste...' */
      if(navigator.userActivation && !navigator.userActivation.isActive) return trava();      /* no toque so vale quando o dedo solta: pedir ao encostar era recusado e ainda travava o pedido certo por 1,5 s */
    var fs = document.fullscreenElement || document.webkitFullscreenElement, t = Date.now();
    var rf = de.requestFullscreen || de.webkitRequestFullscreen;
    if(!fs && rf && t - ult > 1500){ ult = t;
      try { var r = rf.call(de, { navigationUI: 'hide' }); if(r && r.then) r.then(trava, trava); else trava(); } catch(e){ trava(); } }
    else trava();
  }
  window.__giroToque = telaCheia;
  /* [giro-toque] 17/11/2026: onde da' para travar (Android: tela cheia + trava), o aviso vira "Toque para jogar": um toque e a tela deita sozinha.
     iPhone/iPad nao deixam travar: continua "Gire o celular". Usado tambem pelo aviso do mobile.js (#mbgira). */
  var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var podeTravar = !ios && !!(de.requestFullscreen || de.webkitRequestFullscreen) && !!(screen.orientation && screen.orientation.lock);
  window.__giroTexto = function(){
    return podeTravar
      ? '<img src="icons/capa.jpg" alt="L2 Ikarus" class="gCapa"><span class="gBt">Toque para jogar</span>'
      : '<img src="icons/capa.jpg" alt="L2 Ikarus" class="gCapa"><span class="gFone"></span><strong>Gire o celular</strong><small>O jogo é jogado com o celular deitado. Se a tela não girar, desligue o bloqueio de rotação.</small>';
  };
  trava();
  ['pointerdown', 'touchend', 'click'].forEach(function(ev){ document.addEventListener(ev, telaCheia, { capture: true, passive: true }); });
  document.addEventListener('fullscreenchange', trava);
  window.addEventListener('orientationchange', trava);
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') trava(); });
  /* aviso de reserva (iPhone e quem recusou tela cheia); o mobile.js ja tem o seu (#mbgira) */
  function aviso(){
    if(document.getElementById('mbgira') || document.getElementById('giroAviso')) return;
    var st = document.createElement('style');
    st.textContent = '#giroAviso{position:fixed;inset:0;z-index:2147483000;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;overflow:hidden;background:#000;color:#f6e7c4;font:600 18px system-ui,sans-serif;text-align:center;padding:24px}#giroAviso .gCapa{display:block;width:150vw;max-width:none;height:auto;margin:0 -25vw 26px;-webkit-mask-image:radial-gradient(closest-side,#000 72%,transparent);mask-image:radial-gradient(closest-side,#000 72%,transparent)}#giroAviso .gBt{display:block;padding:15px 34px;border:1px solid #cdaa6e;border-radius:3px;background:linear-gradient(#8e1a24,#4c0a11);color:#f6e7c4;font:700 19px Cinzel,Georgia,serif;letter-spacing:.04em;box-shadow:0 0 22px rgba(190,40,50,.45),inset 0 1px 0 rgba(255,220,170,.25)}#giroAviso strong{color:#f6e7c4;font:700 21px Cinzel,Georgia,serif}#giroAviso .gFone{display:block;width:34px;height:60px;border:2px solid #cdaa6e;border-radius:7px;animation:gFone 2.4s ease-in-out infinite}@keyframes gFone{0%,25%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}@media (prefers-reduced-motion:reduce){#giroAviso .gFone{animation:none;transform:rotate(-90deg)}}#giroAviso small{font-weight:400;font-size:13px;color:#b9ad97;max-width:290px;line-height:1.45}@media (orientation:portrait){#giroAviso{display:flex}}';
    document.head.appendChild(st);
    var g = document.createElement('div'); g.id = 'giroAviso'; g.innerHTML = window.__giroTexto(); document.body.appendChild(g);
  }
  if(document.body) aviso(); else document.addEventListener('DOMContentLoaded', aviso);
})();
