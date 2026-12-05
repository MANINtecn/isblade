/* [levelup-l2 05/12/2026] dono: "nao temos o efeito visual do L2 de quando passa de level; hoje toca a trombeta do MU".
   No L2 o personagem fica dentro de uma coluna de luz dourada, com aneis abrindo no chao e luzes subindo em espiral pelo corpo, junto do som
   skillsound.levelup (assets/audio/l2_levelup.wav). Aqui no padrao refinado (skill estilo-fx-refinado): coluna translucida com raios finos subindo,
   dois aneis finos que se abrem, duas espirais de luz, lens flare no topo; tudo aditivo, sem peca macica. Dura ~3,2 s e segue o personagem.
   Uso: LevelUpL2.toca(scene, objeto3D_do_personagem, alturaDoPersonagem) */
(function(){
  var TX = null;
  function tela(w, h, f){ var c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return new THREE.CanvasTexture(c); }
  function tex(){
    if(TX) return TX;
    TX = {
      glow: tela(128, 128, function(g, w){ var h = w / 2, r = g.createRadialGradient(h, h, 0, h, h, h); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }),
      flare: tela(256, 256, function(g, w){ var h = w / 2; g.globalCompositeOperation = 'lighter';
        var r = g.createRadialGradient(h, h, 0, h, h, h * .3); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w);
        [[1, .03, 1], [.04, .7, .8]].forEach(function(q){ g.save(); g.translate(h, h); g.scale(q[0], q[1]); var s = g.createRadialGradient(0, 0, 0, 0, 0, h); s.addColorStop(0, 'rgba(255,255,255,' + q[2] + ')'); s.addColorStop(.35, 'rgba(255,255,255,' + q[2] * .3 + ')'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.beginPath(); g.arc(0, 0, h, 0, 6.2832); g.fill(); g.restore(); }); }),
      anel: tela(256, 256, function(g, w){ var h = w / 2; g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 12; g.lineWidth = 4; g.beginPath(); g.arc(h, h, h * .86, 0, 6.2832); g.stroke(); }),
      raios: tela(128, 256, function(g, w, hh){ g.globalCompositeOperation = 'lighter'; var sd = 11; function rnd(){ sd = (sd * 16807) % 2147483647; return sd / 2147483647; }
        for(var i = 0; i < 30; i++){ var x = rnd() * w, lw = 1 + rnd() * 4, y0 = rnd() * hh, len = hh * (.3 + rnd() * .6), a = .3 + rnd() * .6;
          for(var k = 0; k < 2; k++){ var yy = y0 - k * hh, lg = g.createLinearGradient(0, yy, 0, yy + len); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,' + a + ')'); lg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = lg; g.fillRect(x - lw, yy, lw * 2, len); } } }),
      sobe: tela(8, 128, function(g, w, hh){ var lg = g.createLinearGradient(0, hh, 0, 0); lg.addColorStop(0, '#fff'); lg.addColorStop(.3, '#999'); lg.addColorStop(1, '#000'); g.fillStyle = lg; g.fillRect(0, 0, w, hh); })
    };
    TX.raios.wrapS = TX.raios.wrapT = THREE.RepeatWrapping; TX.raios.repeat.set(3, 1);
    return TX;
  }
  function mat(o){ return Object.assign({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, o); }
  var OURO = 0xffcf6a, CLARO = 0xfff2c8, DUR = 3.2;
  function toca(scene, alvo, altura){
    if(!scene || !alvo) return;
    var T = tex(), H = Math.max(2.2, (altura || 2) + 1.4), g = new THREE.Group(), t0 = performance.now() / 1000;
    var raios = T.raios.clone(); raios.needsUpdate = true; raios.wrapS = raios.wrapT = THREE.RepeatWrapping; raios.repeat.set(3, 1);
    var cg = new THREE.CylinderGeometry(.7, .8, H, 28, 1, true); cg.translate(0, H / 2, 0);
    var col = new THREE.Mesh(cg, new THREE.MeshBasicMaterial(mat({ map: raios, alphaMap: T.sobe, color: OURO, opacity: 0, side: THREE.DoubleSide })));
    var veu = new THREE.Mesh(cg, new THREE.MeshBasicMaterial(mat({ map: T.sobe, color: OURO, opacity: 0, side: THREE.DoubleSide }))); veu.scale.set(1.05, 1, 1.05);
    var chao = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial(mat({ map: T.glow, color: OURO, opacity: 0 }))); chao.rotation.x = -Math.PI / 2; chao.position.y = .04;
    var aneis = [0, .45].map(function(atraso){ var a = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(mat({ map: T.anel, color: CLARO, opacity: 0 }))); a.rotation.x = -Math.PI / 2; a.position.y = .06; a.userData.atraso = atraso; return a; });
    var flare = new THREE.Sprite(new THREE.SpriteMaterial(mat({ map: T.flare, color: CLARO, opacity: 0 }))); flare.position.y = (altura || 2) + .35;
    var N = 36, pos = new Float32Array(N * 3), gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var pts = new THREE.Points(gp, new THREE.PointsMaterial(mat({ map: T.glow, color: CLARO, size: .16, opacity: 0 }))); pts.frustumCulled = false;
    g.add(veu, col, chao, flare, pts); aneis.forEach(function(a){ g.add(a); });
    [veu, col, chao, flare, pts].concat(aneis).forEach(function(o){ o.renderOrder = 7; });
    var p = new THREE.Vector3(); scene.add(g);
    function tick(){
      var t = performance.now() / 1000 - t0; if(t > DUR){ scene.remove(g); g.traverse(function(o){ if(o.geometry) o.geometry.dispose(); if(o.material){ if(o.material.map && o.material.map !== T.glow && o.material.map !== T.flare && o.material.map !== T.anel && o.material.map !== T.sobe) o.material.map.dispose(); o.material.dispose(); } }); return; }
      requestAnimationFrame(tick);
      try { alvo.getWorldPosition(p); g.position.copy(p); } catch(e){}
      var ent = Math.min(1, t / .35), sai = t > DUR - .9 ? Math.max(0, (DUR - t) / .9) : 1, k = ent * sai;
      col.material.opacity = .75 * k; veu.material.opacity = .2 * k; chao.material.opacity = .45 * k; raios.offset.y = -t * .6;
      col.scale.set(1 - .25 * (1 - ent), 1, 1 - .25 * (1 - ent));
      aneis.forEach(function(a){ var u = (t - a.userData.atraso) / 1.4; if(u < 0 || u > 1){ a.material.opacity = 0; return; } var r = .6 + u * 3.2; a.scale.set(r, r, r); a.material.opacity = .9 * (1 - u); });
      var fl = t < .6 ? t / .6 : Math.max(0, 1 - (t - .6) / 1.2); flare.material.opacity = .9 * fl; var fs = 1.2 + fl * 1.4; flare.scale.set(fs * 1.6, fs, 1);
      for(var i = 0; i < N; i++){ var hel = i % 2, f = i / N, u = ((t * .55 + f) % 1), a = u * 9 + hel * Math.PI + t * 2.2, r = .55 - u * .2;
        pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = u * H * .9; pos[i * 3 + 2] = Math.sin(a) * r; }
      gp.attributes.position.needsUpdate = true; pts.material.opacity = k;
    }
    tick();
  }
  window.LevelUpL2 = { toca: toca };
})();
