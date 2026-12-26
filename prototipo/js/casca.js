/* casca.js — [casca] 26/12/2026: no Android o navegador sai da tela cheia (e solta a trava deitada) a cada troca de pagina; por isso o "Toque para jogar"
   voltava na selecao, na criacao e na entrada do mundo. As paginas do jogo abrem DENTRO de jogo.html, que nunca troca: um toque so vale ate o fim.
   Vai no topo do <head> de carregando, selecao, criacao, cidade e arena. Computador, iPhone (nao deixa travar) e app instalado (o manifesto ja trava) seguem sem a casca. */
(function(){
  try { if(window.parent !== window && window.parent.__casca){ window.__casca = window.parent.__casca; return; } } catch(e){}      /* ja dentro da casca */
  try {
    if(window.top !== window) return;
    var mm = function(q){ return window.matchMedia(q).matches; }, de = document.documentElement;
    var toque = mm('(pointer: coarse)') || ('ontouchstart' in window && navigator.maxTouchPoints > 1 && !mm('(any-pointer: fine)'));
    var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var app = mm('(display-mode: standalone)') || (mm('(display-mode: fullscreen)') && !document.fullscreenElement);
    if(!toque || ios || app || !(de.requestFullscreen || de.webkitRequestFullscreen) || !(screen.orientation && screen.orientation.lock)) return;
    location.replace('jogo.html#' + location.pathname.split('/').pop() + location.search);
  } catch(e){}
})();
