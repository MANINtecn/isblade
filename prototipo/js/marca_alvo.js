/* [marca-alvo 05/12/2026] dono: "esse circulo de marcacao nos mobs e boss... para mobs 1 modelo, para players um mais voltado ao pvp e para boss um outro".
   Tres marcas de chao no padrao refinado (skill estilo-fx-refinado): linha fina com miolo claro e queda suave, sem dente de serra, sem peca macica.
     mob : anel fino branco-azulado + 4 setas nos cantos apontando para dentro, girando devagar (vermelho quando o mob esta agressivo)
     pvp : anel duplo vermelho com marcas de mira em cruz e um pulso que se abre para fora
     boss: circulo maior com anel de runas, dois arcos dourado/laranja girando em sentidos opostos, brilho no chao e poucas luzes subindo
   Custo: 2 a 4 planos com textura de canvas (feita uma vez) e uma atualizacao por quadro so da marca visivel. Sem luz, sem sombra.
   Uso: var g = MarcaAlvo.cria('mob'|'pvp'|'boss'); scene.add(g); g.userData.cor(0xff5a4a) troca a cor da marca (mob agressivo). */
(function(){
  var TX = {};
  function tela(n, f){ var c = document.createElement('canvas'); c.width = c.height = n; var g = c.getContext('2d'); f(g, n / 2); var t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
  function traco(g, w, cor, blur, fn){ g.save(); g.strokeStyle = cor; g.fillStyle = cor; g.lineWidth = w; g.shadowColor = cor; g.shadowBlur = blur; fn(); g.restore(); }
  function arco(g, h, r, a0, a1){ g.beginPath(); g.arc(h, h, r, a0, a1); g.stroke(); }
  /* tudo branco: a cor vem do material (uma textura serve para qualquer cor) */
  function tex(k){
    if(TX[k]) return TX[k];
    if(k === 'sombra') TX[k] = tela(128, function(g, h){ var r = g.createRadialGradient(h, h, h * .55, h, h, h); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(.55, 'rgba(0,0,0,.55)'); r.addColorStop(.8, 'rgba(0,0,0,.35)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, h * 2, h * 2); });
    if(k === 'brilho') TX[k] = tela(128, function(g, h){ var r = g.createRadialGradient(h, h, 0, h, h, h); r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(.5, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, h * 2, h * 2); });
    if(k === 'mob') TX[k] = tela(512, function(g, h){
      traco(g, 5, '#fff', 14, function(){ arco(g, h, h * .8, 0, 6.2832); });
      traco(g, 2, 'rgba(255,255,255,.55)', 6, function(){ arco(g, h, h * .66, 0, 6.2832); });
      for(var i = 0; i < 4; i++){ var a = i * Math.PI / 2 + Math.PI / 4; g.save(); g.translate(h, h); g.rotate(a);
        traco(g, 0, '#fff', 12, function(){ g.beginPath(); g.moveTo(h * .985, -h * .09); g.lineTo(h * .86, 0); g.lineTo(h * .985, h * .09); g.lineTo(h * .945, 0); g.closePath(); g.fill(); }); g.restore(); }
    });
    if(k === 'pvp') TX[k] = tela(512, function(g, h){
      traco(g, 6, '#fff', 16, function(){ for(var i = 0; i < 4; i++) arco(g, h, h * .8, i * Math.PI / 2 + .26, (i + 1) * Math.PI / 2 - .26); });
      traco(g, 3, 'rgba(255,255,255,.8)', 8, function(){ arco(g, h, h * .64, 0, 6.2832); });
      traco(g, 4, '#fff', 10, function(){ for(var i = 0; i < 4; i++){ var a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); g.beginPath(); g.moveTo(h + c * h * .7, h + s * h * .7); g.lineTo(h + c * h * .95, h + s * h * .95); g.stroke(); } });
      traco(g, 0, '#fff', 10, function(){ for(var i = 0; i < 4; i++){ var a = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); g.beginPath(); g.arc(h + c * h * .8, h + s * h * .8, 7, 0, 6.2832); g.fill(); } });
    });
    if(k === 'pulso') TX[k] = tela(256, function(g, h){ traco(g, 4, '#fff', 10, function(){ arco(g, h, h * .9, 0, 6.2832); }); });
    if(k === 'runas') TX[k] = tela(1024, function(g, h){
      traco(g, 4, '#fff', 12, function(){ arco(g, h, h * .92, 0, 6.2832); arco(g, h, h * .74, 0, 6.2832); });
      /* faixa de runas: sinais finos entre os dois aneis (tracos, pontos e losangos alternados, todos para dentro do anel) */
      var N = 40; for(var i = 0; i < N; i++){ var a = i / N * 6.2832; g.save(); g.translate(h, h); g.rotate(a); g.translate(h * .83, 0);
        traco(g, 2.5, 'rgba(255,255,255,.9)', 6, function(){ var t = i % 4; g.beginPath();
          if(t === 0){ g.moveTo(-h * .05, 0); g.lineTo(h * .05, 0); g.stroke(); }
          else if(t === 1){ g.moveTo(0, -h * .03); g.lineTo(h * .035, 0); g.lineTo(0, h * .03); g.lineTo(-h * .035, 0); g.closePath(); g.stroke(); }
          else if(t === 2){ g.arc(0, 0, h * .012, 0, 6.2832); g.fill(); }
          else { g.moveTo(-h * .04, -h * .02); g.lineTo(h * .04, -h * .02); g.moveTo(-h * .04, h * .02); g.lineTo(h * .04, h * .02); g.stroke(); } }); g.restore(); }
    });
    if(k === 'arcos') TX[k] = tela(1024, function(g, h){
      traco(g, 7, '#fff', 18, function(){ arco(g, h, h * .6, -.9, .9); arco(g, h, h * .6, Math.PI - .9, Math.PI + .9); });
      traco(g, 2.5, 'rgba(255,255,255,.7)', 6, function(){ arco(g, h, h * .53, 0, 6.2832); });
    });
    return TX[k];
  }
  function plano(t, tam, cor, op, aditivo, y){
    var m = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam), new THREE.MeshBasicMaterial({ map: tex(t), color: cor, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending }));
    m.rotation.x = -Math.PI / 2; m.position.y = y || 0; m.renderOrder = 5; return m;
  }
  var COR = { mob: 0xcfeaff, pvp: 0xff3434, boss: 0xffa53a };
  function cria(tipo){
    var g = new THREE.Group(), cor = COR[tipo] || COR.mob, partes = [];
    g.add(plano('sombra', 2.5, 0x000000, tipo === 'boss' ? .45 : .35, false, .005));   /* sombra suave por baixo: a linha aparece em chao claro e escuro */
    if(tipo === 'mob'){
      var anel = plano('mob', 2.1, cor, .95, false, .02), luz = plano('mob', 2.1, cor, .45, true, .025); g.add(anel, luz); partes.push(anel, luz);
      g.userData.tick = function(t){ anel.rotation.z = luz.rotation.z = t * .35; };
    } else if(tipo === 'pvp'){
      var mira = plano('pvp', 2.2, cor, .95, false, .02), luzP = plano('pvp', 2.2, cor, .5, true, .025), pulso = plano('pulso', 2.2, cor, .6, true, .03); g.add(mira, luzP, pulso); partes.push(mira, luzP, pulso);
      g.userData.tick = function(t){ var k = (t * .9) % 1; pulso.scale.setScalar(.75 + k * .55); pulso.material.opacity = .65 * (1 - k); mira.rotation.z = luzP.rotation.z = -t * .25; };
    } else {
      var chao = plano('brilho', 3, cor, .35, true, .01), runas = plano('runas', 2.4, 0xffd27a, .9, false, .02), runasL = plano('runas', 2.4, 0xffd27a, .4, true, .025);
      var arcos = plano('arcos', 2.4, cor, .95, true, .03), arcos2 = plano('arcos', 2, 0xfff0c0, .55, true, .035);
      g.add(chao, runas, runasL, arcos, arcos2); partes.push(runas, runasL, arcos);
      var NP = 12, pos = new Float32Array(NP * 3), fz = []; for(var i = 0; i < NP; i++) fz.push([Math.random() * 6.28, .55 + Math.random() * .35, Math.random()]);
      var gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      var pts = new THREE.Points(gp, new THREE.PointsMaterial({ map: tex('brilho'), color: cor, size: .09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .9 })); pts.frustumCulled = false; g.add(pts);
      g.userData.tick = function(t){ runas.rotation.z = runasL.rotation.z = t * .12; arcos.rotation.z = -t * .5; arcos2.rotation.z = t * .7; chao.material.opacity = .28 + Math.sin(t * 2) * .07;
        for(var i = 0; i < NP; i++){ var f = fz[i], k = (t * .3 + f[2]) % 1, a = f[0] + t * .2; pos[i * 3] = Math.cos(a) * f[1]; pos[i * 3 + 1] = k * 1.2; pos[i * 3 + 2] = Math.sin(a) * f[1]; }
        gp.attributes.position.needsUpdate = true; pts.material.opacity = .9; };
    }
    g.userData.tipo = tipo;
    g.userData.cor = function(c){ partes.forEach(function(p){ if(p.material.color.getHex() !== c) p.material.color.setHex(c); }); };
    g.userData.corBase = cor;
    /* anima so quando a marca esta na tela */
    g.children[0].onBeforeRender = function(){ if(g.userData.tick) g.userData.tick(performance.now() / 1000); };
    return g;
  }
  window.MarcaAlvo = { cria: cria };
})();
