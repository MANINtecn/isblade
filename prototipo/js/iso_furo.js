/* iso_furo.js — [iso 29/12/2026] camera isometrica sem cortar as construcoes (dono: "a camera vai cortando essas texturas altas, deformando, apagando").
   Antes o plano de perto da camera fatiava muros e telhados. Agora tudo e desenhado inteiro; so o que esta NA FRENTE do personagem abre um furo redondo e macio em volta dele.
   Sempre um furo pequeno, do tamanho do corpo (so aparece quando algo tampa o corpo); atras de uma casa cresce, e dentro dela cresce mais. O chao nunca fura.
   Os materiais so ganham o corte com a isometrica ligada (nas outras cameras o shader e o de sempre).
   IsoFuro.liga(bool) ; .mat(material) ; .varre(raiz) = pecas grandes e paradas ; .tick(dt, camera, S) por quadro, depois de posicionar a camera. */
(function(){
  'use strict';
  var F = window.IsoFuro = { on: false, r: 0, coberto: false }, U = { uFuro: { value: null } }, mats = new Set(), pecas = [], vistos = new WeakSet(), tTeste = 0, alvoR = 1.1;
  U.uFuro.value = { x: 0, y: 0, z: 0, w: 0 };
  var VS = '\nvarying vec3 vFuroW;', CV = '\n#ifdef USE_INSTANCING\nvFuroW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvFuroW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif',
      FS = '\nvarying vec3 vFuroW; uniform vec4 uFuro;',
      CF = '\nif(uFuro.w > 0.0 && vFuroW.y > uFuro.y - 0.6){ vec3 fE = cameraPosition - uFuro.xyz; float fL = length(fE); fE /= fL; vec3 fP = vFuroW - uFuro.xyz; float fT = dot(fP, fE);' +
        ' if(fT > 0.35){ float fD = length(fP - fE * fT), fN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if(fD < uFuro.w * (0.93 + 0.07 * fN)) discard; } }\n';
  F.mat = function(m){
    if(!m || mats.has(m) || (m.userData && m.userData.soloDet) || m.isShaderMaterial) return; mats.add(m);
    var antes = m.onBeforeCompile, chave = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
    m.onBeforeCompile = function(s, r){
      if(antes) antes.call(this, s, r); if(!F.on) return; s.uniforms.uFuro = U.uFuro;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VS).replace('#include <project_vertex>', '#include <project_vertex>' + CV);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FS).replace('#include <clipping_planes_fragment>', CF + '#include <clipping_planes_fragment>');
    };
    m.customProgramCacheKey = function(){ return chave + (F.on ? '|furo' : ''); };
    m.addEventListener('dispose', function(){ mats.delete(m); });
    if(F.on) m.needsUpdate = true;
  };
  F.varre = function(raiz){
    raiz.traverse(function(o){
      if(!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || vistos.has(o)) return; vistos.add(o);
      var g = o.geometry; if(!g || !g.attributes || !g.attributes.position) return; if(!g.boundingBox) g.computeBoundingBox(); var b = g.boundingBox, e = o.matrixWorld.getMaxScaleOnAxis();
      if(Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) * e < 3) return;
      pecas.push(o); (Array.isArray(o.material) ? o.material : [o.material]).forEach(function(m){ if(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || (m.isMeshBasicMaterial && !m.transparent))) F.mat(m); });
    });
  };
  F.liga = function(on, raiz, prepara){
    on = !!on; if(on === F.on) return; F.on = on; F.r = 0; U.uFuro.value.w = 0; F.coberto = false; if(window.Oclusao) Oclusao.livre = false;
    window.__cenaIso = raiz; if(on && raiz) F.varre(raiz); mats.forEach(function(m){ m.needsUpdate = true; }); if(prepara) try { prepara(); } catch(_){}
  };
  /* a grade do mapa so sabe que ha construcao no caminho; aqui confere na malha se ela tampa MESMO o corpo (passar por cima do telhado do lado nao conta).
     Conferencia aos pedacos (ate ~1,5 ms por quadro) e so quando o personagem anda: nao engasga no celular. */
  var ES = new WeakMap(), job = null, ult = null, tV = 0; F.ms = 0;
  function esfera(o){ var e = ES.get(o); if(!e){ if(!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); e = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); ES.set(o, e); } return e; }
  function raio(ax, ay, az, bx, by, bz){ var A = new THREE.Vector3(ax, ay, az), B = new THREE.Vector3(bx - ax, by - ay, bz - az), d = B.length(), r = new THREE.Raycaster(A, B.divideScalar(d), .3, d), L = [], V = window.MapaVivo;
    function ve(o){ if(!o.isMesh || !o.visible) return; var m = o.material; if(Array.isArray(m) || m.transparent || (m.userData && m.userData.soloDet)) return; var e = esfera(o); if(r.ray.intersectsSphere(e) && e.center.distanceTo(A) - e.radius < d) L.push(o); }
    if(V && V.on){ for(var id in V.mapas) if(V.mapas[id].grupo) V.mapas[id].grupo.traverse(ve); } else pecas.forEach(function(o){ var q = o; while(q && q.visible) q = q.parent; if(!q) ve(o); });      /* masmorra: as pecas paradas da cena */
    L.sort(function(p, q){ return esfera(p).radius - esfera(q).radius; }); return { r: r, L: L, i: 0, bate: false }; }
  /* malha grande (piso e paredes da masmorra numa peca so): confere uma fatia de triangulos por vez */
  var va, vb, vc, vp, inv, rl; function testa(o, j, h){
    var g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count; if(n < 9000){ o.raycast(j.r, h); return true; }
    if(!va){ va = new THREE.Vector3(); vb = new THREE.Vector3(); vc = new THREE.Vector3(); vp = new THREE.Vector3(); inv = new THREE.Matrix4(); rl = new THREE.Ray(); }
    inv.copy(o.matrixWorld).invert(); rl.copy(j.r.ray).applyMatrix4(inv); var p = g.attributes.position, x = g.index, k = j.k || 0, fim = Math.min(n, k + 9000);
    if(!k){ if(!g.boundingBox) g.computeBoundingBox(); if(!rl.intersectsBox(g.boundingBox)) return true; }
    for(; k < fim; k += 3){ va.fromBufferAttribute(p, x ? x.getX(k) : k); vb.fromBufferAttribute(p, x ? x.getX(k + 1) : k + 1); vc.fromBufferAttribute(p, x ? x.getX(k + 2) : k + 2);
      if(rl.intersectTriangle(va, vb, vc, false, vp)){ var d = vp.applyMatrix4(o.matrixWorld).distanceTo(j.r.ray.origin); if(d > j.r.near && d < j.r.far){ h.push(1); j.k = 0; return true; } } }
    if(k < n){ j.k = k; return false; } j.k = 0; return true; }
  function anda(j){ var t0 = performance.now(), h = []; while(j.i < j.L.length && !j.bate && performance.now() - t0 < 1.5){ testa(j.L[j.i], j, h) && j.i++; if(h.length) j.bate = true; } F.ms = Math.max(F.ms * .99, performance.now() - t0); return j.bate || j.i >= j.L.length; }
  function V0(){ return !!(window.MapaVivo && MapaVivo.on); }
  F.tick = function(dt, cam, S){
    if(!F.on) return; var y = (S.py || 0), c = cam.position; tTeste -= dt;
    if(tTeste <= 0){ tTeste = .15; var V = window.MapaVivo, h = y + 1.3, t = V && V.on ? V.camera(S.px, h, S.pz, c.x, c.y, c.z) : null, perto = V && V.on ? t !== null && t < 1 : true;
      if(window.Oclusao) Oclusao.livre = perto; if(!V0() && (tV -= .15) <= 0 && window.__cenaIso){ tV = 3; F.varre(window.__cenaIso); }
      if(!perto){ F.coberto = false; alvoR = 1.15; job = ult = null; }
      else if(!job && (!ult || Math.hypot(S.px - ult[0], S.pz - ult[1]) + Math.abs(c.y - ult[2]) > .4)){ ult = [S.px, S.pz, c.y]; job = raio(S.px, h, S.pz, c.x, c.y, c.z); job.h = h; } }
    if(job && anda(job)){
      if(job.teto || !job.bate){ F.coberto = !!job.teto; alvoR = !job.teto ? 1.15 : job.bate ? 4.5 : V0() ? 2.6 : 3.4; job = null; }
      else { job = raio(S.px, job.h, S.pz, S.px, job.h + 13, S.pz); job.teto = true; } }
    F.r += (alvoR - F.r) * Math.min(1, dt * 7); var u = U.uFuro.value; u.x = S.px; u.y = y + 1.1; u.z = S.pz; u.w = F.r;
  };
})();
