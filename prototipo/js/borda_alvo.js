/* Borda acesa no alvo mirado [24/12/2026] (dono: 'o mob recebe uma bordinha iluminada ... na hora que estou mirando eu saberia se chegaria no alvo'; referencia: L2 Lu4).
   So acende no mob (ou chefe) que o ATAQUE PADRAO alcanca. Como funciona: o mob mirado e desenhado sozinho numa mascara (silhueta + profundidade); um retangulo em volta dele pinta a linha onde a mascara termina.
   A linha segue o recorte e a animacao de verdade, e some atras de parede, arvore ou do proprio jogador (profundidade ponto a ponto). Custo: 1 desenho a mais do mob mirado; sem alvo, custo zero.
   API: BordaAlvo.init(THREE, renderer, cena, prep, leve); BordaAlvo.alvo(raiz ou null) por quadro; BordaAlvo.desenha(camera, dt) logo antes de desenhar a cena. */
(function(){
  var T = null, R = null, RT = null, Q = null, U = null, LV = 29, LEVE = false, raiz = null, quer = null, forca = 0, tam = null, cx = null, MM = null, MMAP = new WeakMap(), INFO = new WeakMap(), V = null, C0 = null;
  var VS = 'uniform vec4 uR; varying vec2 vU; void main(){ vec2 p = mix(uR.xy, uR.zw, position.xy * .5 + .5); vU = p * .5 + .5; gl_Position = vec4(p, 0.0, 1.0); }';
  function fs(n){ return ['uniform sampler2D uM, uD; uniform vec2 uPx; uniform float uL, uH, uF, uNear, uFar; varying vec2 vU;',
    'float lin(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }',
    'void main(){',
    '  float c = texture2D(uM, vU).r, linha = 0.0, halo = 0.0, peso = 0.0, dentro = 0.0, dz = c > .5 ? texture2D(uD, vU).r : 1.0;',
    '  for(int i = 0; i < ' + n + '; i++){ float a = float(i) * ' + (6.28318 / n).toFixed(5) + '; vec2 d = vec2(cos(a), sin(a)) * uPx;',
    '    float l = texture2D(uM, vU + d * uL).r; linha = max(linha, l); dentro += 1.0 - l; if(l > .5) dz = min(dz, texture2D(uD, vU + d * uL).r);',
    '    for(int k = 1; k <= 3; k++){ float r = float(k) / 3.0, w = 1.15 - r; vec2 u = vU + d * (uL + uH * r); float h = texture2D(uM, u).r; halo += h * w; peso += w; if(h > .5) dz = min(dz, texture2D(uD, u).r); } }',
    '  halo /= peso; dentro /= float(' + n + ');',
    '  float fora = 1.0 - c, a = fora * max(linha, min(1.0, halo * 1.5) * .75) + c * min(1.0, dentro * 1.5) * .55; a *= uF;',
    '  if(a < .01 || dz >= 1.0) discard;',
    '  vec3 cor = mix(vec3(1.0, .66, .20), vec3(1.0, .93, .74), max(fora * linha, c));',
    '  float z = max(uNear * 1.01, lin(dz) - .7); gl_FragDepth = clamp(uFar * (z - uNear) / (z * (uFar - uNear)), 0.0, 1.0);',      /* 70 cm para a frente: a linha dos pes nao afunda no chao */
    '  gl_FragColor = vec4(cor, a);',
    '}'].join('\n'); }
  /* silhueta chapada; textura recortada (asa, pelo, capa) respeita o recorte */
  function matDe(m){
    if(!m || !m.map || !(m.alphaTest > 0 || m.transparent)) return MM;
    var x = MMAP.get(m.map); if(!x){ x = new T.MeshBasicMaterial({ map: m.map, alphaTest: .45, side: T.DoubleSide, fog: false, toneMapped: false }); x.onBeforeCompile = branco; x.customProgramCacheKey = function(){ return 'borda-alvo'; }; MMAP.set(m.map, x); }
    return x;
  }
  function branco(sh){ sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, ' gl_FragColor = vec4(1.0); }'); }
  function serve(n){ if(!n.isMesh || !n.material || (n.userData && n.userData.aura)) return false; var m = Array.isArray(n.material) ? n.material[0] : n.material; return m && m.visible !== false && m.blending !== T.AdditiveBlending && !(m.transparent && m.depthWrite === false); }
  /* esfera do modelo relativa a raiz (uma vez por modelo) */
  function esfera(r){ var i = INFO.get(r); if(i) return i; var b = new T.Box3(), t = new T.Box3(); r.updateMatrixWorld(true); r.traverse(function(n){ if(serve(n)){ t.setFromObject(n); if(isFinite(t.max.y)) b.union(t); } });
    var s = new T.Sphere(); if(b.isEmpty()) s.set(new T.Vector3(0, 1, 0), 2); else { b.getBoundingSphere(s); s.center.sub(V.setFromMatrixPosition(r.matrixWorld)); }
    i = { y: s.center.y, r: s.radius * 1.3 + Math.hypot(s.center.x, s.center.z) }; INFO.set(r, i); return i; }
  function alvoRT(){
    R.getDrawingBufferSize(tam); var k = LEVE ? .6 : 1, w = Math.max(2, Math.round(tam.x * k)), h = Math.max(2, Math.round(tam.y * k));
    if(!RT){ RT = new T.WebGLRenderTarget(w, h, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: true }); RT.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); U.uM.value = RT.texture; U.uD.value = RT.depthTexture; }
    else if(RT.width !== w || RT.height !== h){ RT.setSize(w, h); }
  }
  function mascara(r, cam){
    var troca = []; r.traverse(function(n){ if(serve(n)){ troca.push(n, n.material); n.material = Array.isArray(n.material) ? n.material.map(matDe) : matDe(n.material); n.layers.enable(LV); } });
    var ant = R.getRenderTarget(), lay = cam.layers.mask, a = R.getClearAlpha(), ac = R.autoClear, sh = R.shadowMap.autoUpdate; R.getClearColor(C0);
    try{ cam.layers.set(LV); R.autoClear = true; R.shadowMap.autoUpdate = false; R.setRenderTarget(RT); R.setClearColor(0x000000, 0); R.render(r, cam); }
    finally { R.setRenderTarget(ant); R.setClearColor(C0, a); R.autoClear = ac; R.shadowMap.autoUpdate = sh; cam.layers.mask = lay; for(var i = 0; i < troca.length; i += 2) troca[i].material = troca[i + 1]; }
  }
  var B = window.BordaAlvo = {
    init: function(T3, renderer, cena, prep, leve){
      T = T3; R = renderer; LEVE = !!leve; V = new T.Vector3(); tam = new T.Vector2(); C0 = new T.Color();
      MM = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, fog: false, toneMapped: false });
      U = { uM: { value: null }, uD: { value: null }, uR: { value: new T.Vector4(-1, -1, 1, 1) }, uPx: { value: new T.Vector2() }, uL: { value: 2 }, uH: { value: 8 }, uF: { value: 0 }, uNear: { value: .1 }, uFar: { value: 2000 } };
      Q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: fs(LEVE ? 8 : 16), transparent: true, depthWrite: false, depthTest: true, fog: false }));
      Q.frustumCulled = false; Q.renderOrder = 4; Q.visible = false; Q.name = 'borda-alvo'; cena.add(Q);
      /* preparo: compila antes do 1o alvo (regra: nada compila ao entrar na tela) */
      try{ alvoRT(); if(prep) prep(Q, true); var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
        g.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Uint16Array(12), 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
        var G = new T.Group(), o = new T.Bone(), tx = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); tx.needsUpdate = true;
        [new T.MeshBasicMaterial(), new T.MeshBasicMaterial({ map: tx, alphaTest: .5 })].forEach(function(m){ var s = new T.SkinnedMesh(g, m); s.add(new T.Bone()); s.bind(new T.Skeleton([s.children[0]])); s.frustumCulled = false; var e = new T.Mesh(g, m); e.frustumCulled = false; G.add(s, e); });
        mascara(G, new T.PerspectiveCamera()); }catch(e){ console.warn('[borda-alvo] preparo', e); }
    },
    alvo: function(r){ quer = r && r.visible !== false ? r : null; },      /* chefe ainda escondido (antes da luta) nao acende */
    desenha: function(cam, dt){
      if(!Q) return; dt = Math.min(.05, dt || .016);
      if(quer && quer !== raiz && (forca < .35 || !raiz)){ raiz = quer; forca = Math.min(forca, .2); }
      forca = quer && quer === raiz ? Math.min(1, forca + dt / .09) : Math.max(0, forca - dt / .13);      /* acende e apaga rapido, sem piscar */
      if(forca <= 0 || !raiz || !raiz.parent){ raiz = null; forca = 0; Q.visible = false; return; }
      try{
        var i = esfera(raiz); raiz.updateWorldMatrix(true, false); V.setFromMatrixPosition(raiz.matrixWorld); V.y += i.y; cam.updateMatrixWorld(); V.applyMatrix4(cam.matrixWorldInverse); var z = -V.z;
        if(z < -i.r){ Q.visible = false; return; }
        alvoRT(); mascara(raiz, cam);
        var pr = devicePixelRatio && R.getPixelRatio() || 1, P = cam.projectionMatrix.elements;
        if(z < i.r * 1.2) U.uR.value.set(-1, -1, 1, 1);
        else { var x = V.x * P[0] / z, y = V.y * P[5] / z, rx = i.r * P[0] / (z - i.r * .5) + .04, ry = i.r * P[5] / (z - i.r * .5) + .04; U.uR.value.set(Math.max(-1, x - rx), Math.max(-1, y - ry), Math.min(1, x + rx), Math.min(1, y + ry)); }
        U.uPx.value.set(pr / tam.x, pr / tam.y); U.uL.value = 1.6; U.uH.value = 8; U.uF.value = forca; U.uNear.value = cam.near; U.uFar.value = cam.far; Q.visible = true;
      }catch(e){ Q.visible = false; if(!B._erro){ B._erro = 1; console.warn('[borda-alvo]', e); } }
    },
    _dbg: function(){ return { raiz: raiz, forca: forca, Q: Q, RT: RT, U: U }; }
  };
})();
