/* nomes_tela.js — [nomes-nitidos] 29/12/2026 (dono: "o nome dos mobs em cima fica muito borrado").
   O nome era uma placa 3D: saia na resolucao interna do jogo (1 a 1,5 no celular) e a tela (2,5 a 3,5) esticava. Agora e desenhado por cima da cena, na resolucao real da tela,
   em qualquer nivel de qualidade, com tamanho fixo como no L2. A placa 3D deixou de existir (menos uma textura e um desenho por mob).
   NomesTela.cria(THREE, { w, h, min, max, mundo, longe, prio, pinta(g) }) -> Object3D (vai no lugar do Sprite; o .visible dele e dos pais continua valendo)
     w, h  = area do desenho em px de tela; mundo = largura em metros (o tamanho acompanha a distancia, entre min e max px); sem mundo = tamanho fixo
     pinta = desenha em px de tela; chame obj.refaz() quando o texto mudar
   NomesTela.tick(camera) uma vez por quadro, com a camera ja posicionada. */
(function(){
  'use strict';
  var L = [], caixa = null, v = null, quadro = 0, ultimo = 0, W = 0, H = 0, D = 1;
  function dpr(){ return Math.min(3, Math.max(1, window.devicePixelRatio || 1)); }
  function camada(){
    if(caixa) return caixa; caixa = document.createElement('div'); caixa.id = 'nomesTela'; caixa.className = 'ui';
    caixa.style.cssText = 'left:0;top:0;right:0;bottom:0;overflow:hidden;z-index:1;pointer-events:none';
    var c = document.getElementById('scene'); if(c && c.parentNode) c.parentNode.insertBefore(caixa, c.nextSibling); else document.body.appendChild(caixa);
    setInterval(function(){ if(caixa.style.display !== 'none' && performance.now() - ultimo > 700) caixa.style.display = 'none'; }, 500);      /* cena parada (carregando, trocando de tela): nenhum nome solto */
    return caixa;
  }
  function pinta(r){
    var o = r.o, k = (o.max ? o.max / o.w : 1) * D, cv = r.el; r.d = D; r.sujo = false;
    cv.width = Math.ceil(o.w * k); cv.height = Math.ceil(o.h * k); cv.style.width = cv.width / D + 'px'; cv.style.height = cv.height / D + 'px';
    var g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); try { o.pinta(g); } catch(e){ console.warn('[nomes]', e); }
  }
  function mostra(r, sim){ if(r.on !== sim){ r.on = sim; r.el.style.display = sim ? 'block' : 'none'; } }
  function solta(r){ r.el.remove(); r.dentro = false; r.on = false; }
  function cria(THREE, o){
    v = v || new THREE.Vector3(); var obj = new THREE.Object3D(), el = document.createElement('canvas');
    el.style.cssText = 'position:absolute;left:0;top:0;display:none;transform-origin:0 0;will-change:transform';
    var r = { obj: obj, o: o, el: el, on: false, dentro: false, sujo: true, d: 0, fora: 0, tapado: false, op: 1 };
    obj.refaz = function(){ r.sujo = true; }; obj.apaga = function(){ solta(r); var i = L.indexOf(r); if(i >= 0) L.splice(i, 1); };
    L.push(r); return obj;
  }
  function tick(cam){
    var agora = performance.now(), i, r, p, o, e, dist, vis = []; ultimo = agora; if(!L.length) return;
    camada(); if(caixa.style.display === 'none') caixa.style.display = 'block';
    W = innerWidth; H = innerHeight; D = dpr(); var foco = H / (2 * Math.tan(cam.fov * Math.PI / 360)), c = cam.matrixWorld.elements;
    for(i = L.length - 1; i >= 0; i--){
      r = L[i]; o = r.o; var ok = true, topo = null;
      for(p = r.obj; p; p = p.parent){ if(!p.visible) ok = false; topo = p; }
      if(!topo.isScene){ mostra(r, false); if(!r.fora) r.fora = agora; else if(agora - r.fora > 3000){ solta(r); L.splice(i, 1); } continue; }      /* mob ou jogador que saiu da cena */
      r.fora = 0; if(!ok){ mostra(r, false); continue; }
      r.obj.updateWorldMatrix(true, false); e = r.obj.matrixWorld.elements; v.set(e[12], e[13], e[14]);
      dist = Math.hypot(v.x - c[12], v.y - c[13], v.z - c[14]); if(dist > o.longe){ mostra(r, false); continue; }
      v.project(cam); if(v.z > 1 || v.z < -1 || v.x < -1.15 || v.x > 1.15 || v.y < -1.1 || v.y > 1.25){ mostra(r, false); continue; }
      r.s = o.mundo ? Math.max(o.min, Math.min(o.max, o.mundo * foco / Math.max(.1, dist))) / o.max : 1;
      r.lw = (o.max || o.w) * r.s; r.lh = r.lw * o.h / o.w; r.tw = (r.obj.larg || o.w) / o.w * r.lw;
      r.x = (v.x * .5 + .5) * W; r.y = Math.max(r.lh + 2, (-v.y * .5 + .5) * H);      /* base do nome no ponto; chefe colado na camera nao perde o nome pelo topo */
      r.dist = dist; r.pr = r.obj.prio || o.prio || 0; r.alfa = Math.min(1, (o.longe - dist) / (o.longe * .15)); vis.push(r);
    }
    /* bando junto: o nome mais perto ganha, o que ficaria escrito por cima some (com folga para nao piscar) */
    if(quadro++ % 5 === 0){
      vis.sort(function(a, b){ return b.pr - a.pr || a.dist - b.dist; });
      for(i = 0; i < vis.length; i++){ var a = vis[i], tapa = false;
        for(var j = 0; j < i && !tapa; j++){ var b = vis[j]; if(b.tapado) continue;
          var ix = Math.min(a.x + a.tw / 2, b.x + b.tw / 2) - Math.max(a.x - a.tw / 2, b.x - b.tw / 2), iy = Math.min(a.y, b.y) - Math.max(a.y - a.lh, b.y - b.lh);
          tapa = ix > a.tw * .08 && iy > a.lh * (a.tapado ? .2 : .4); }
        a.tapado = tapa; }
    }
    for(i = 0; i < vis.length; i++){ r = vis[i];
      if(r.tapado){ mostra(r, false); continue; }
      if(r.sujo || r.d !== D) pinta(r); if(!r.dentro){ caixa.appendChild(r.el); r.dentro = true; }
      var tr = 'translate(' + Math.round((r.x - r.lw / 2) * D) / D + 'px,' + Math.round((r.y - r.lh) * D) / D + 'px)' + (r.s < .999 ? ' scale(' + r.s.toFixed(3) + ')' : '');      /* no pixel exato da tela: letra sem borrao */
      if(r.tr !== tr) r.el.style.transform = r.tr = tr; var op = Math.round(r.alfa * 10) / 10; if(r.op !== op) r.el.style.opacity = r.op = op;
      mostra(r, true);
    }
  }
  /* nome simples: contorno preto e a cor pedida. topo = linha pequena acima (CHEFE). */
  function texto(THREE, op){
    var toque = !!(window.QUAL && QUAL.touch), tam = (op.tam || 12) + (toque ? 0 : 1), h = op.topo ? tam * 2 + 8 : tam + 7, obj;
    obj = cria(THREE, { w: 240, h: h, longe: op.longe || 38, prio: op.prio || 0, pinta: function(g){
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.92)';
      var y = h - 4; g.font = 'bold ' + tam + 'px system-ui,Segoe UI,sans-serif'; g.lineWidth = 3; g.strokeText(obj.txt, 120, y); g.fillStyle = obj.cor; g.fillText(obj.txt, 120, y); obj.larg = Math.min(240, g.measureText(obj.txt).width + 4);
      if(op.topo){ g.font = 'bold ' + (tam - 4) + 'px system-ui,sans-serif'; g.strokeText(op.topo, 120, y - tam - 1); g.fillStyle = '#ff6a3a'; g.fillText(op.topo, 120, y - tam - 1); } } });
    obj.larg = 120; obj.txt = op.txt || ''; obj.cor = op.cor || '#ffffff';
    obj.muda = function(txt, cor){ if(obj.txt === txt && obj.cor === cor) return; obj.txt = txt; obj.cor = cor; obj.refaz(); };
    return obj;
  }
  window.NomesTela = { cria: cria, texto: texto, tick: tick, lista: function(){ return L; } };
})();
