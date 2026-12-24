/* Barra de carregamento do jogo [dono 24/12/2026: esconder MB e downloads; mostrar a barra andando e uma frase]. Usada em carregando.html, cidade.html e arena.html.
   alvo(p): ate onde a barra pode ir agora (ela anda aos poucos e nunca volta); fim(frase): 100%. As frases trocam sozinhas; nada de tamanho de arquivo, contagem ou "baixando" na tela. */
(function(){
  var FRASES = ['Renderizando o mundo…', 'Erguendo as muralhas…', 'Acendendo as tochas…', 'Despertando as criaturas…', 'Afiando as lâminas…', 'Reunindo os espíritos elementais…', 'Abrindo os portões…'];
  var fi = 0, v = 0, a = 5, iv = 0, ivF = 0, acabou = false, ID = { barra: 'l2LoadingBarFill', pct: 'l2LoadingPercent', frase: 'l2LoadingStatus' };
  function el(k){ return document.getElementById(ID[k]); }
  function pinta(){ var b = el('barra'), t = el('pct'), p = Math.floor(v); if(b) b.style.width = p + '%'; if(t) t.textContent = p + '%'; }
  function frase(t){ var e = el('frase'); if(e) e.textContent = t || FRASES[fi++ % FRASES.length]; }
  function anda(){ if(acabou) return; v = Math.max(v, v + (a - v) * .07); pinta(); }
  function liga(){ if(iv || acabou) return; frase(); iv = setInterval(anda, 100); ivF = setInterval(function(){ frase(); }, 2400); }
  window.BarraCarga = {
    usa: function(ids){ ID = ids; },
    alvo: function(p){ if(acabou) return; a = Math.max(a, Math.min(100, p)); liga(); },
    fim: function(t){ acabou = true; clearInterval(iv); clearInterval(ivF); v = 100; pinta(); if(t) frase(t); }
  };
})();
