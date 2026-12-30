/* iso_furo.js — [iso 29/12/2026] camera isometrica sem cortar as construcoes (dono: "a camera vai cortando essas texturas altas, deformando, apagando").
   Antes o plano de perto da camera fatiava muros e telhados. Agora tudo e desenhado inteiro; so o que esta NA FRENTE do personagem abre um furo redondo e macio em volta dele.
   Sempre um furo pequeno, do tamanho do corpo (so aparece quando algo tampa o corpo); atras de uma casa cresce, e dentro dela cresce mais. O chao nunca fura.
   [casas 30/12/2026] dono: "ficou uma bolha em volta do personagem". Em Dion vale a PLANTA das casas (assets/maps/dion/dion_casas.png, tools/iso_casas/planta.py): dentro de uma casa o telhado dela
   sai inteiro (paredes do lado da camera baixas, as do fundo em pe); atras de uma casa, ela abaixa por inteiro (sem pontilhado). Arvore na frente: some aos poucos, sem borda. O furo redondo so sobra onde nao ha planta (masmorra, outros mapas).
   Os materiais so ganham o corte com a isometrica ligada (nas outras cameras o shader e o de sempre).
   IsoFuro.liga(bool) ; .mat(material) ; .varre(raiz) = pecas grandes e paradas ; .tick(dt, camera, S) por quadro, depois de posicionar a camera. */
(function(){
  'use strict';
  var F = window.IsoFuro = { on: false, r: 0, coberto: false }, U = { uFuro: { value: null }, uPl: { value: null }, uPlo: { value: null }, uCs: { value: null } }, mats = new Set(), pecas = [], vistos = new WeakSet(), tTeste = 0, alvoR = 1.1;
  function v4(){ return { x: 0, y: 0, z: 0, w: 0 }; }
  U.uFuro.value = v4(); U.uPlo.value = v4(); U.uCs.value = new Float32Array(12);
  var VS = '\nvarying vec3 vFuroW;', CV = '\n#ifdef USE_INSTANCING\nvFuroW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvFuroW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif',
      FS = '\nvarying vec3 vFuroW; uniform vec4 uFuro; uniform sampler2D uPl; uniform vec4 uPlo; uniform vec4 uCs[3];\nfloat casaEm(vec2 p){ return floor(texture2D(uPl, (p - uPlo.xy) * uPlo.z).r * 255.0 + 0.5); }',
      /* uPlo = canto x, canto z, 1/lado, ligada; uCs = numero da casa, quanto (0 a 1), altura do piso, 1 dentro / 2 atras. A camera isometrica olha sempre da mesma diagonal (+x +z) */
      /* uPlo.w = 2: andar da Torre (planta de alturas de js/torre.js). Do lado da camera a parede desce a 1 m do piso; do fundo, a 5 m */
      CASA = '\nif(uPlo.w > 1.5){ float cV = casaEm(vFuroW.xz); if(cV < 254.5){ float cS = dot(vFuroW.xz - uFuro.xz, vec2(0.7071)); if(vFuroW.y > cV * 0.25 - 16.0 + uCs[0].z + mix(5.0, 1.0, smoothstep(-6.0, -1.0, cS))) discard; } }' +
        '\nelse if(uPlo.w > 0.5 && uCs[0].x + uCs[1].x + uCs[2].x > 0.0 && distance(vFuroW.xz, uFuro.xz) < 60.0){ float cE = casaEm(vFuroW.xz); if(cE > 0.5) for(int k = 0; k < 3; k++){ vec4 cs = uCs[k]; if(abs(cs.x - cE) > 0.5) continue;' +
        ' float cA = cs.w > 1.5 ? 0.9 : abs(casaEm(vFuroW.xz + 1.5) - cE) > 0.5 ? 0.9 : abs(casaEm(vFuroW.xz - 1.5) - cE) > 0.5 ? 3.4 : 2.4; if(vFuroW.y > cs.z + cA + (1.0 - cs.y) * 12.0) discard; } }\n',
      ARV = '\nif(uPlo.w > 0.5 && vFuroW.y > uFuro.y - 0.2){ vec3 fE = normalize(cameraPosition - uFuro.xyz), fP = vFuroW - uFuro.xyz; float fT = dot(fP, fE); if(fT > 0.6){ float fD = length(fP - fE * fT), fN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if(fN < 0.85 * (1.0 - smoothstep(1.2, 5.0, fD))) discard; } }\n',
      RE_ARV = /leaf|bark|tree/i,
      CF = '\nif(uPlo.w < 0.5 && uFuro.w > 0.0 && vFuroW.y > uFuro.y - 0.6){ vec3 fE = cameraPosition - uFuro.xyz; float fL = length(fE); fE /= fL; vec3 fP = vFuroW - uFuro.xyz; float fT = dot(fP, fE);' +
        ' if(fT > 0.35){ float fD = length(fP - fE * fT), fN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if(fD < uFuro.w * (0.93 + 0.07 * fN)) discard; } }\n';
  F.mat = function(m){
    if(!m || mats.has(m) || (m.userData && m.userData.soloDet) || m.isShaderMaterial) return; mats.add(m);
    var antes = m.onBeforeCompile, chave = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
    m.onBeforeCompile = function(s, r){
      if(antes) antes.call(this, s, r); if(!F.on) return; for(var k in U) s.uniforms[k] = U[k];
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VS).replace('#include <project_vertex>', '#include <project_vertex>' + CV);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FS).replace('#include <clipping_planes_fragment>', CF + (RE_ARV.test(this.name || '') ? ARV : CASA) + '#include <clipping_planes_fragment>');
    };
    m.customProgramCacheKey = function(){ return chave + (F.on ? RE_ARV.test(this.name || '') ? '|furoA' : '|furoC' : ''); };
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
    on = !!on; if(on === F.on) return; F.on = on; if(on) planta(); casas.length = 0; U.uCs.value.fill(0); F.r = 0; U.uFuro.value.w = 0; F.coberto = false; if(window.Oclusao) Oclusao.livre = false;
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
  /* ---- planta das casas de Dion ---- */
  var PLT = null, PL = null, PX = 850, PZ = -640, LADO = 1320, casas = [], tC = 0; F.casas = casas;
  function planta(){
    if(PL || !window.MapaVivo || !MapaVivo.mapas || !MapaVivo.mapas.dion) return; PL = { ok: false };
    new THREE.ImageLoader().load('assets/maps/dion/dion_casas.png?v=1', function(im){
      var n = im.width, c = document.createElement('canvas'); c.width = c.height = n; var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); var d = g.getImageData(0, 0, n, n).data, id = new Uint8Array(n * n), h = new Uint8Array(n * n), s = new Uint8Array(n * n);
      for(var i = 0, j = 0; i < id.length; i++, j += 4){ id[i] = d[j]; h[i] = d[j + 1]; s[i] = d[j + 2] > 127 ? 1 : 0; } c.width = c.height = 1;
      var t = new THREE.DataTexture(id, n, n, THREE.RedFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; U.uPl.value = PLT = t;
      PL = { ok: true, n: n, id: id, h: h, s: s }; }, undefined, function(){ PL = null; console.warn('[iso] sem a planta das casas'); });
  }
  /* andar da Torre: refaz a planta quando o personagem sobe ou desce 2 m (escada) */
  var TP = null, tTo = 0, tTx = null, tVar = 0;
  function tickTorre(dt, S, y){
    var T = Torre3; if((tVar -= dt) <= 0 && window.__cenaIso){ tVar = 3; F.varre(window.__cenaIso); }
    if((tTo -= dt) <= 0 && (!TP || Math.abs(T.baseY - TP.ref) > 2)){ tTo = .4; var P = T.planta(); if(!P) return false; if(tTx) tTx.dispose(); TP = P; tTx = new THREE.DataTexture(P.d, P.n, P.n, THREE.RedFormat, THREE.UnsignedByteType); tTx.magFilter = tTx.minFilter = THREE.NearestFilter; tTx.generateMipmaps = false; tTx.unpackAlignment = 1; tTx.needsUpdate = true; }
    if(!TP) return false; var o = U.uPlo.value, f = U.uFuro.value; U.uPl.value = tTx; o.x = TP.x0; o.y = TP.z0; o.z = 1 / TP.lado; o.w = 2; f.x = S.px; f.y = y + 1.1; f.z = S.pz; f.w = 0; U.uCs.value[2] = TP.ref - T.baseY; F.coberto = false; return true;
  }
  function px(x, z){ var a = Math.floor((x - PX) / LADO * PL.n), b = Math.floor((z - PZ) / LADO * PL.n); return a < 0 || b < 0 || a >= PL.n || b >= PL.n ? -1 : b * PL.n + a; }
  /* de quem o personagem esta dentro, e que casas ficam entre ele e a camera (marcha pela planta: ~40 leituras, nada de malha) */
  function olha(c, S, y){
    var p = px(S.px, S.pz), den = p >= 0 && PL.s[p] ? PL.id[p] : 0, q = {}, L = [], dx = c.x - S.px, dy = c.y - y - 1.1, dz = c.z - S.pz, D = Math.hypot(dx, dy, dz), k;
    if(den) L.push([den, 1]);
    for(var s = .7; s < D - 1; s += .5){ var f = s / D, i = px(S.px + dx * f, S.pz + dz * f); if(i < 0 || !(k = PL.id[i]) || k === den || PL.h[i] / 2 - 80 < y + 1.1 + dy * f + .2) continue; if((q[k] = (q[k] || 0) + 1) === 2) L.push([k, 2]); }
    return L.slice(0, 3); }
  function tickCasas(dt, c, S, y){
    if((tC -= dt) <= 0){ tC = .08; var L = olha(c, S, y), ag = performance.now();
      casas.forEach(function(e){ e.viu = false; });
      L.forEach(function(l){ var e = casas.filter(function(o){ return o.id === l[0] && o.modo === l[1]; })[0]; if(!e){ if(casas.length >= 3){ var v = casas.filter(function(o){ return !o.viu; })[0]; if(!v) return; casas.splice(casas.indexOf(v), 1); } casas.push(e = { id: l[0], modo: l[1], a: 0, y: y, t: 0 }); } e.viu = true; e.t = ag; });
      F.coberto = L.some(function(l){ return l[1] === 1; }); if(window.Oclusao) Oclusao.livre = casas.length > 0; }
    for(var i = casas.length - 1; i >= 0; i--){ var e = casas[i], on = e.viu || performance.now() - e.t < 350; e.a += ((on ? 1 : 0) - e.a) * Math.min(1, dt * 8); if(e.viu) e.y += (y - e.y) * Math.min(1, dt * 6); if(!on && e.a < .02) casas.splice(i, 1); }
    for(i = 0; i < 3; i++){ var u = U.uCs.value, o = casas[i], b = i * 4; u[b] = o ? o.id : 0; u[b + 1] = o ? o.a : 0; u[b + 2] = o ? o.y : 0; u[b + 3] = o ? o.modo : 0; } }
  function V0(){ return !!(window.MapaVivo && MapaVivo.on); }
  F.tick = function(dt, cam, S){
    if(!F.on) return; var y = (S.py || 0), c = cam.position; tTeste -= dt;
    if(window.Torre3 && Torre3.on && tickTorre(dt, S, y)) return;
    if(!PL) planta(); var emD = !!(PL && PL.ok && V0() && px(S.px, S.pz) >= 0); U.uPlo.value.x = PX; U.uPlo.value.y = PZ; U.uPlo.value.z = 1 / LADO; U.uPlo.value.w = emD ? 1 : 0;
    if(emD){ U.uFuro.value.x = S.px; U.uFuro.value.y = y + 1.1; U.uFuro.value.z = S.pz; U.uPl.value = PLT; tickCasas(dt, c, S, y); return; }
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
