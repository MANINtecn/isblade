/* Qualidade grafica: baixa / media / alta. Celular (toque) comeca em BAIXA; computador em ALTA. Escolha manual: Opcoes (O) ou ?q=baixa|media|alta (fica salvo).
   Alem do nivel fixo, a resolucao se ajusta sozinha: se o jogo roda abaixo de ~25 quadros/s a resolucao interna cai, e sobe de volta quando ha folga.
   O que cada nivel muda: resolucao interna (ratio), suavizacao de bordas (aa), brilho dos efeitos (bloom; usa alvos de ponto flutuante e e pesado), corte de objetos longe (cull).
   Script comum, carregar ANTES do codigo do jogo:  <script src="js/qualidade.js"></script>   -> window.QUAL */
(function(){
  var touch = false;
  try { touch = window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 1 && !window.matchMedia('(any-pointer: fine)').matches); } catch(e){}
  var NIVEIS = {
    baixa: { ratio: 1.5,  aa: true,  bloom: false, cull: true,  fps: 30, mobs: .6, anim: 28, nevoa: [38, 95], aniso: 1 },        /* aparelho basico (ex.: Redmi C13): 30 quadros/s travados, 60% dos monstros, anima so ate 28 m */
    media: { ratio: 2,    aa: true, bloom: false, cull: true,  fps: 45, mobs: .85, anim: 36, nevoa: [48, 120], aniso: 4 },      /* [nitidez 29/12/2026] (dono) 1,5 sem suavizar borrava em tela de 2,5 a 3,5; a resolucao dinamica desce se o aparelho nao aguentar */
    alta:  { ratio: 2,    aa: true,  bloom: true,  cull: false, fps: 0,  mobs: 1,  anim: 44, nevoa: [60, 150], aniso: 4 }   /* nevoa = [inicio, fim] em metros (arena/DG); antes era 22-62 e escondia mobs */
  };
  if(/arena/.test(location.pathname)){ NIVEIS.baixa.ratio = 1; NIVEIS.baixa.aa = false; }      /* [nitidez 29/12] a baixa mais nitida vale so em Dion por enquanto (teste pedido pelo dono) */
  var nome = null;
  try { var m = /[?&]q=(baixa|media|alta)/.exec(location.search); if(m){ nome = m[1]; localStorage.setItem('isblade.qualidade', nome); } } catch(e){}
  try { if(!nome) nome = localStorage.getItem('isblade.qualidade'); } catch(e){}
  /* celular: aparelho com folga (6+ nucleos e 4+ GB) ja comeca em MEDIA; a resolucao dinamica abaixo derruba se nao der */
  var forte = false; try { forte = (navigator.hardwareConcurrency || 0) >= 6 && (navigator.deviceMemory || 4) >= 4; } catch(e){}
  /* [mobile 25/12/2026] Android so comeca em MEDIA com 8 GB (4 GB com 8 nucleos fracos, como o Redmi C13, engasgava); se mesmo assim ficar lento, a proxima entrada ja vem em BAIXA (isblade.qualidadeAuto). Escolha do jogador manda. */
  var manual = !!NIVEIS[nome], ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  try { if(!ios && (navigator.deviceMemory || 4) < 8) forte = false; if(localStorage.getItem('isblade.qualidadeAuto') === 'baixa') forte = false; } catch(e){}
  if(!NIVEIS[nome]) nome = touch ? (forte ? 'media' : 'baixa') : 'alta';
  var lentas = 0;
  var base = NIVEIS[nome];
  /* ratio acima do dpr da tela nao muda nada (a pagina usa min(dpr, ratio)): limita ao dpr real, senao a "resolucao dinamica" gira em falso e dispara resize inutil */
  try { var dpr = window.devicePixelRatio || 1; if (base.ratio > dpr) base = Object.assign({}, base, { ratio: Math.max(1, dpr) }); } catch(e){}
  var Q = window.QUAL = { nivel: nome, touch: touch, ratio: base.ratio, max: base.ratio, aa: base.aa, bloom: base.bloom, cull: base.cull, fps: 0, fpsMax: base.fps, mobMult: base.mobs, animRaio: base.anim, nevoa: base.nevoa, aniso: base.aniso,
    
    /* [volta 26/12/2026] (dono) trocar a qualidade nao pode "deslogar": em Dion a pagina guarda a cena (window.__antesRecarregar), recarrega por tras dela e devolve o jogador ao mesmo ponto.
       Na arena, na dungeon e no Baium recarregar encerraria a luta: la o que da muda na hora (nitidez, brilho, quadros/s) e o resto entra na proxima carga. */
    recarrega: function(){ var vai = function(){ location.reload(); }; try { if(window.__antesRecarregar) return window.__antesRecarregar(vai); } catch(e){} vai(); },
    escolher: function(n){ if(!NIVEIS[n]) return; try { localStorage.setItem('isblade.qualidade', n); } catch(e){} if(/arena/.test(location.pathname)) Q.aoVivo(n); else Q.recarrega(); },
    aoVivo: function(n){ var b = NIVEIS[n]; manual = true; Q.max = Q.ratio = Math.min(b.ratio, Math.max(1, window.devicePixelRatio || 1)); Q.fpsMax = b.fps; Q.bloom = b.bloom; Q.animRaio = b.anim; boa = ruim = 0;
      try { window.dispatchEvent(new CustomEvent('isblade:qualidade', { detail: n })); window.dispatchEvent(new Event('resize')); } catch(e){} } };

  /* resolucao dinamica: mede o intervalo medio dos quadros a cada 2 s */
  var ult = 0, soma = 0, n = 0, boa = 0, ruim = 0, teto = 9, tetoT = 0, subiu = -1e9, livre = 0;
  function medir(t){
    requestAnimationFrame(medir);
    if(document.hidden){ ult = 0; return; }
    /* [nitidez 29/12] a carga engasga por natureza e nao diz nada do aparelho: so mede 5 s depois de o mundo ficar pronto (ou aos 25 s de pagina) */
    if(!livre){ if(window.__DION_PRONTO || t > 20000) livre = t + 5000; return; }
    if(t < livre) return;
    if(ult){ var d = t - ult; if(d < 500){ soma += d; n++; } }
    ult = t;
    if(n >= 60){
      var ms = soma / n; Q.fps = Math.round(1000 / ms); soma = 0; n = 0;
      if(touch && !manual && nome === 'media'){ lentas = ms > 42 ? lentas + 1 : Math.max(0, lentas - 1); if(lentas === 8) try { localStorage.setItem('isblade.qualidadeAuto', 'baixa'); } catch(e){} }
      var mudou = false;
      /* piso 0.75 (antes 0.55 deixava a imagem borrada sem ganho: o log mostrou 20-25 fps mesmo a 0.55, ou seja, gargalo e CPU, nao pixel); exige 2 janelas ruins seguidas */
      if(ms > 40 && Q.ratio > 0.75){ if(++ruim >= 2){ if(t - subiu < 20000){ teto = Q.ratio * 0.9; tetoT = t + 90000; } Q.ratio = Math.max(0.75, Math.round(Q.ratio * 0.8 * 100) / 100); ruim = 0; mudou = true; } boa = 0; }
      else if(ms <= 40) ruim = 0;
      if(mudou){}
      /* [nitidez 29/12] so subia com menos de 20 ms: uma engasgada na entrada deixava a imagem borrada o resto do jogo. Subiu e engasgou = fica 90 s abaixo daquele ponto (sem vai e volta) */
      else if(ms < (Q.fpsMax === 30 ? 36 : 28)){      /* [nitidez 29/12] com 30 quadros travados o quadro dura 33 ms: a baixa caia e nunca mais voltava */ var mx = t < tetoT ? Math.min(Q.max, teto) : Q.max, novo = Math.min(mx, Math.round(Q.ratio * 1.15 * 100) / 100); if(++boa >= 3 && novo > Q.ratio + .01){ Q.ratio = novo; boa = 0; subiu = t; mudou = true; } }
      else boa = 0;
      if(mudou) try { window.dispatchEvent(new Event('resize')); } catch(e){}      /* a pagina refaz o tamanho da tela com o novo ratio */
    }
  }
  requestAnimationFrame(medir);
})();
