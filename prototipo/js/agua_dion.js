/* Agua de Dion: o fosso do castelo e o lago do oeste, vindos dos WaterVolume do mapa (tools/dion/montar_agua.py -> assets/maps/dion/dion_agua.json).
   So a superficie (um retangulo por volume): o fundo ja existe no terreno. Translucida, com faixas suaves que correm devagar; entra na neblina do mapa.
   Uso: AguaDion.init(THREE, scene);  AguaDion.tick(dt) */
window.AguaDion = (function(){
  var A = {}, mat = null;
  function textura(THREE){
    var n = 128, c = document.createElement('canvas'); c.width = c.height = n; var g = c.getContext('2d'), im = g.createImageData(n, n), T = Math.PI * 2 / n;
    for(var y = 0; y < n; y++) for(var x = 0; x < n; x++){      /* soma de senos inteiros: repete sem emenda */
      var v = .5 + .16 * Math.sin(T * (3 * x + 1 * y)) + .12 * Math.sin(T * (2 * x - 5 * y) + 1.3) + .10 * Math.sin(T * (7 * x + 2 * y) + 2.1) + .07 * Math.sin(T * (1 * x + 9 * y) + .4), k = (y * n + x) * 4, b = Math.max(0, Math.min(255, Math.round(205 + (v - .5) * 90)));       /* quase branco: so uma leve ondulacao sobre a cor da agua */
      im.data[k] = im.data[k + 1] = im.data[k + 2] = b; im.data[k + 3] = 255; }
    g.putImageData(im, 0, 0); var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  A.init = function(THREE, scene){
    fetch('assets/maps/dion/dion_agua.json', { cache: 'no-cache' }).then(function(r){ return r.json(); }).then(function(D){
      var C = window.MapaVivo && MapaVivo.CFG && MapaVivo.CFG.dion, off = (C && C.fixo && C.fixo.pos) || [1500, 0, 0];
      var tex = textura(THREE);
      mat = new THREE.MeshPhongMaterial({ color: 0x3d7f86, map: tex, specular: 0xbfd8d8, shininess: 70, transparent: true, opacity: .8, depthWrite: false, fog: true });
      (D.agua || []).forEach(function(a){
        var w = a.x1 - a.x0, h = a.z1 - a.z0, geo = new THREE.PlaneGeometry(w, h); geo.rotateX(-Math.PI / 2);
        var uv = geo.attributes.uv; for(var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 22, uv.getY(i) * h / 22);          /* uma repeticao a cada 22 m */
        var m = new THREE.Mesh(geo, mat); m.position.set(off[0] + (a.x0 + a.x1) / 2, a.y + off[1], off[2] + (a.z0 + a.z1) / 2); m.renderOrder = 2; m.frustumCulled = true; m.name = 'agua_dion'; scene.add(m);
      });
    }).catch(function(e){ console.warn('[agua-dion]', e); });
  };
  A.tick = function(dt){ if(mat && mat.map){ mat.map.offset.x += dt * .012; mat.map.offset.y += dt * .007; } };
  return A;
})();
