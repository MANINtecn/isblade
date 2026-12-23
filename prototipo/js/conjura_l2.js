/* Conjuracao nativa do L2 para os magos [dono 23/12/2026]: barrinha, sons e voz.
   BARRA: engine.dll, UCanvas::DrawDepthBar (tipo 2): 96 x 2 px, textura L2UI_CH3.Etc.Minibar_Magic, moldura Minibar_Back21/22/23 com 1 px de folga,
   comeca 44 px a esquerda do personagem, logo abaixo do nome, e ESVAZIA (tempo que falta / total). So aparece se a conjuracao passa de 410 ms no L2 (aCis).
   SONS: skillsoundgrp.dat (data/sons_skills_l2.json, tools/classes_l2/sons_skills_l2.py): cast ao comecar, shot ao soltar, explosion no alvo + voz da raca ao conjurar e ao soltar.
   O tempo e o do proprio golpe no jogo (an.hitT): nada aqui muda o ritmo do combate. */
(function(){
  var TEX = { back21: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAKElEQVQYGWO0tLDsYMADWEByx08cx6mECacMVIJyBWA3AB1KyCYK5AGOtwRCqgBPvwAAAABJRU5ErkJggg==', back22: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAJElEQVQYGWO0tLDsYMADGIFyeBUw4dEMlqJcAQvQkYRsoVAeAPmOAnEI6dJpAAAAAElFTkSuQmCC', back23: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAJElEQVQYGWO0tLDsYMADGIFyOBUANTMw4dEMlqJcAQvIHtoCAH8XAxsoMPugAAAAAElFTkSuQmCC', magic: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAIAAAA8r+mnAAAAHklEQVQIHWMUqPzPgA2wRNtiE2ZgYMIuzMDAiMsoAOWOA7Hsfl6lAAAAAElFTkSuQmCC' };
  var COL = { MHFighter: 0, FHFighter: 1, MDElf: 2, FDElf: 3, MDwarf: 4, FDwarf: 5, MElf: 6, FElf: 7, MHMagician: 8, FHMagician: 9, MOFighter: 12, FOFighter: 13 };      /* ordem das vozes no cliente; mago orc = 12/13 */
  var D = null, bufs = {}, at = null, el = null, fill = null;
  fetch('data/sons_skills_l2.json?v=1').then(function(r){ return r.json(); }).then(function(j){ D = j; }).catch(function(){});
  function id(sk){ return sk ? sk.idL2 || (sk.l2 && sk.l2.id) || 0 : 0; }
  function sons(sk){ return D && D.skills[id(sk)] || null; }
  function url(n, v){ return v ? 'assets/vozes/conjura/' + n + '.ogg' : 'assets/audio/' + n + '.wav'; }
  function pega(u){ if(bufs[u] || !window.Voz) return; var c = Voz._ctx(); if(!c) return; bufs[u] = 1;
    fetch(u).then(function(r){ if(!r.ok) throw 0; return r.arrayBuffer(); }).then(function(ab){ return new Promise(function(ok, no){ c.decodeAudioData(ab, ok, no); }); }).then(function(b){ bufs[u] = b; }).catch(function(){ bufs[u] = 2; }); }
  function vozDe(i){ var k = window.Voz && COL[Voz.conjunto()]; return i >= 0 && k !== undefined && D.vozes[i] ? D.vozes[i][k] : ''; }
  function toca(u, g){ var b = bufs[u], c = window.Voz && Voz._ctx(), v = c ? Voz._vol() * g : 0; if(!b) pega(u); if(!b || b === 1 || b === 2 || v <= 0) return null;
    if(c.state === 'suspended') c.resume(); var s = c.createBufferSource(), a = c.createGain(); s.buffer = b; a.gain.value = v; s.connect(a); a.connect(c.destination); s.start(0); return { s: s, a: a, c: c }; }
  function cala(h, t){ if(!h) return; try { h.a.gain.setTargetAtTime(0, h.c.currentTime, t / 3); h.s.stop(h.c.currentTime + t); } catch(e){} }
  function prepara(w){ if(!D || !w) return; [w.basico].concat(w.skills || []).forEach(function(k){ var q = k && k.l2 && D.skills[k.l2.id]; if(!q) return;
    for(var i = 0; i < 3; i++) if(q[i]) pega(url(q[i])); [q[3], q[4]].forEach(function(x){ var n = vozDe(x); if(n) pega(url(n, 1)); }); }); }
  function barra(){ if(el) return; el = document.createElement('div'); el.id = 'conjuraL2'; el.style.cssText = 'position:fixed;left:0;top:0;width:98px;height:4px;pointer-events:none;z-index:24;display:none;will-change:transform';
    function p(css){ var d = document.createElement('div'); d.style.cssText = 'position:absolute;top:0;height:4px;background-size:100% 100%;image-rendering:pixelated;' + css; el.appendChild(d); return d; }
    p('left:0;width:8px;background-image:url(' + TEX.back21 + ')'); p('left:8px;width:82px;background-image:url(' + TEX.back22 + ')'); p('left:90px;width:8px;background-image:url(' + TEX.back23 + ')');
    fill = p('left:1px;top:1px;height:2px;width:96px;background-image:url(' + TEX.magic + ')'); document.body.appendChild(el); }
  function solta(){ if(!at || at.solto) return; at.solto = true; cala(at.som, .3); cala(at.voz, .12); var q = at.q; if(q[1]) toca(url(q[1]), .65); var n = vozDe(q[4]); if(n) toca(url(n, 1), .8); }
  function fim(){ if(at && !at.solto){ cala(at.som, .15); cala(at.voz, .1); } at = null; if(el) el.style.display = 'none'; }
  window.ConjuraL2 = {
    /* o golpe/skill comecou */
    inicio: function(an){ if(!an || !an.skill || !an.clipMode) return; var q = sons(an.skill); if(!q) return; if(at) fim(); var n = vozDe(q[3]);
      at = { an: an, q: q, solto: false, som: q[0] ? toca(url(q[0]), .55) : null, voz: n ? toca(url(n, 1), .75) : null }; },
    /* a cada quadro: an = golpe atual (ou null); tela() -> [x, y] do ponto abaixo do nome, ou null */
    tick: function(an, tela){ if(!at) return; if(an !== at.an){ if(at.an.hit || at.an.hi > 0) solta(); fim(); return; }
      var r = 1 - an.tt / Math.max(.01, an.hitT); if(an.hit || an.hi > 0 || r <= 0){ solta(); if(el) el.style.display = 'none'; return; }
      var p = tela(); barra(); if(!p){ el.style.display = 'none'; return; }
      el.style.display = 'block'; el.style.transform = 'translate(' + Math.round(p[0] - 45) + 'px,' + Math.round(p[1] - 1) + 'px)'; fill.style.width = Math.floor(96 * Math.min(1, r)) + 'px'; },
    /* true = os sons desta skill sao os nativos (o chamador nao toca o antigo) */
    trata: function(sk, fase){ var q = sons(sk); if(!q) return false; if(fase === 'hit' && q[2]) toca(url(q[2]), .7); return true; },
    prepara: prepara, _dbg: function(){ return { at: at && { tt: at.an.tt, hitT: at.an.hitT, q: at.q, som: !!at.som, voz: !!at.voz, solto: at.solto }, ok: Object.keys(bufs).filter(function(k){ return bufs[k] !== 1 && bufs[k] !== 2; }).length, falha: Object.keys(bufs).filter(function(k){ return bufs[k] === 2; }) }; } };
})();
