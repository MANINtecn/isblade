/* Palcos NATIVOS do lobby do L2 Interlude (maps/Lobby.unr): salao do trono (selecao) e os 5 cenarios de raca (criacao).
   Lugares dos personagens = system/logongrp.dat; cameras e tempos = SceneManager do mapa; luz, ceu e neblina = Env.int/timeenv0.int ao meio-dia. Gerado por tools/lobby.
   Contas de cor em gama, como no cliente: textura x luz gravada (COLOR_0 x 2), sem tone mapping.   Uso: var P = PalcosL2.cria({ THREE, scene, camera, renderer, loader }) */
(function(){
  var ESC = 0.04;                       /* 1 uu do L2 = 0,04 do palco; os corpos em assets/personagens estao em uu, entao a escala e a mesma para todas as racas */
  var AMB = 150 / 255, SOL = 160 / 255; /* ActorAmbient e HSVActorLight das 12 h */
  function cria(o){
    var T = o.THREE, cena = o.scene, cam = o.camera, ren = o.renderer, A = { dados: null, nome: null, mapa: null, ESC: ESC }, cache = {}, tok = 0;
    var alvo = null, de = null, t0 = 0, dur = 0, tempo = 0, correm = [], fogo = [], olhar = new T.Vector3();
    ren.toneMapping = T.NoToneMapping; ren.shadowMap.enabled = false;
    if('outputColorSpace' in ren && T.LinearSRGBColorSpace) ren.outputColorSpace = T.LinearSRGBColorSpace; else if(T.LinearEncoding) ren.outputEncoding = T.LinearEncoding;
    if(T.ColorManagement && 'enabled' in T.ColorManagement) T.ColorManagement.enabled = false;
    function crua(t){ if(!t) return; if('colorSpace' in t) t.colorSpace = T.NoColorSpace || ''; else t.encoding = T.LinearEncoding; t.needsUpdate = !!t.image; }
    cam.near = 0.1; cam.far = 700;
    var k = ren.useLegacyLights === false || ren.physicallyCorrectLights ? Math.PI : (parseInt(T.REVISION, 10) >= 155 ? Math.PI : 1);
    var amb = new T.AmbientLight(0xffffff, AMB * k), sol = new T.DirectionalLight(0xffffff, SOL * k); cena.add(amb); cena.add(sol); cena.add(sol.target);
    /* ceu das 12 h: SkyBoxColor em cima, HazeringColor no horizonte, nuvens brancas (l2_skies.WhiteCloud) */
    var nuv = new T.TextureLoader().load('assets/maps/lobby/nuvens.jpg'); nuv.wrapS = nuv.wrapT = T.RepeatWrapping;
    var ceu = new T.Mesh(new T.SphereGeometry(500, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false, uniforms: { n: { value: nuv }, t: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D n; uniform float t; varying vec3 d; void main(){ vec3 v = normalize(d); float h = max(v.y, 0.0); vec3 c = mix(vec3(.737,.796,.878), vec3(.259,.486,.690), smoothstep(.02,.55,h)); vec2 u = v.xz / (h + .18); float a = texture2D(n, u * .22 + vec2(t * .004, 0.)).r; c = mix(c, vec3(1.), a * smoothstep(.03,.25,h) * .9); gl_FragColor = vec4(c, 1.); }' }));
    ceu.renderOrder = -10; ceu.frustumCulled = false; cena.add(ceu);
    /* sombra redonda aos pes (o cliente projeta uma mancha escura) */
    var cv = document.createElement('canvas'); cv.width = cv.height = 64; var x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(.35, 'rgba(0,0,0,.66)'); g.addColorStop(.7, 'rgba(0,0,0,.24)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var tsomb = new T.CanvasTexture(cv);
    A.sombra = function(){ var m = new T.Mesh(new T.PlaneGeometry(1.35, 1.35), new T.MeshBasicMaterial({ map: tsomb, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.renderOrder = 1; return m; };
    A.dadosProntos = fetch('assets/maps/lobby/palcos.json?v=2').then(function(r){ return r.json(); }).then(function(j){ A.dados = j; return j; });

    /* o que se mexe, como no cliente: StaticMesh.bSwayObject (arvores e capim) inclina ate 1 grau a partir do pe, em vaivem de meia volta = Frequency / 0,05 quadros (engine.dll);
       catavento = RotationRate do ator no mapa. Tudo no vertice (_bal = pe do objeto + meia volta em s; -1 = gira), sem objeto a mais na cena. A direcao do vento e escolha nossa: o mapa nao traz. */
    var uT = { value: 0 }, eixos = {};
    function mexe(mt, nome){
      var gi = eixos[nome] || (eixos[nome] = { value: new T.Vector4(0, 1, 0, 0) }), g = A.dados.palcos[nome].gira; if(g) gi.value.fromArray(g);
      mt.onBeforeCompile = function(s){
        s.uniforms.uT = uT; s.uniforms.uGira = gi;
        s.vertexShader = 'attribute vec4 _bal; uniform float uT; uniform vec4 uGira; float acaso(float n){ return fract(sin(n) * 43758.5453); }\n' + s.vertexShader.replace('#include <project_vertex>', [
          'vec4 mundo = modelMatrix * vec4(transformed, 1.0); vec3 rp = mundo.xyz - _bal.xyz;',
          'if(_bal.w > 0.0){ float sd = acaso(dot(_bal.xz, vec2(12.9898, 78.233))), f = uT / _bal.w + sd * 2.0, a = sin(3.14159265 * f) * 0.0174533, y = (acaso(floor(f) + sd * 91.7) - 0.5) * abs(a); mundo.xyz += cross(vec3(0.6, 0.0, -0.8), rp) * a + cross(vec3(0.0, 1.0, 0.0), rp) * y; }',
          'else if(_bal.w < 0.0){ float a = uT * uGira.w, c = cos(a); mundo.xyz = _bal.xyz + rp * c + cross(uGira.xyz, rp) * sin(a) + uGira.xyz * dot(uGira.xyz, rp) * (1.0 - c); }',
          'vec4 mvPosition = viewMatrix * mundo; gl_Position = projectionMatrix * mvPosition;'].join('\n'));
      };
      mt.customProgramCacheKey = function(){ return 'palco_mexe'; };
    }
    function prepara(raiz, nome){
      var c = [], f = [];
      raiz.traverse(function(m){
        if(!m.isMesh) return; m.matrixAutoUpdate = false; var mt = m.material, p = (mt.name || '').split('|'), modo = p[1]; crua(mt.map); mt.toneMapped = false; mt.side = T.DoubleSide;
        if(mt.map) mt.map.anisotropy = modo === 'chao' ? 8 : 2;
        mt.color.setScalar(mt.vertexColors ? 2 : 1); if(m.geometry.attributes._bal) mexe(mt, nome);
        if(modo === 'soma'){ mt.blending = T.AdditiveBlending; mt.transparent = true; mt.depthWrite = false; mt.fog = false; mt.color.setScalar(1); m.renderOrder = 3; f.push(mt); }
        if(modo === 'transp'){ mt.transparent = true; mt.opacity = .7; mt.depthWrite = false; m.renderOrder = 2; }
        if(/warter|water|fall_|waterfall/i.test(p[0]) && !/stone|rock/i.test(p[0]) && mt.map) c.push(mt.map);
      });
      return { raiz: raiz, correm: c, fogo: f, nome: nome };
    }
    A.carrega = function(nome, pronto){      /* troca de palco: um de cada vez na cena; os ja abertos ficam na memoria */
      var meu = ++tok;
      function poe(q){
        if(meu !== tok) return;
        if(A.mapa) cena.remove(A.mapa); A.mapa = q.raiz; A.nome = nome; correm = q.correm; fogo = q.fogo; cena.add(A.mapa);
        var salao = nome === 'salao'; ceu.visible = !salao; cena.background = new T.Color(salao ? 0x0b0810 : 0xbccbe0);
        cena.fog = salao ? new T.Fog(0x413346, 0, 160) : new T.Fog(0xd2d0c4, 20, 400);      /* ZoneInfo2 e ZoneInfo0: cor e distancias do mapa */
        amb.color.setHex(0xffffff); amb.intensity = (salao ? .62 : AMB) * k; sol.color.setHex(salao ? 0xffd8a4 : 0xffffff); sol.intensity = (salao ? .55 : SOL) * k;
        var c = A.dados.palcos[nome].cenas, q0 = (c.selecao || c.geral)[0]; olhar.fromArray(q0.frente);
        if(salao) sol.position.set(-olhar.x * 5 + 2, 5, -olhar.z * 5); else sol.position.set(.4996, .7499, -.4336).multiplyScalar(10);      /* direcao do NMovableSunLight0 */
        sol.target.position.set(0, 0, 0); if(pronto) pronto(A.dados.palcos[nome]);
      }
      A.dadosProntos.then(function(){
        if(cache[nome]) return poe(cache[nome]);
        o.loader.load('assets/maps/lobby/' + nome + '.glb?v=2', function(gl){ cache[nome] = prepara(gl.scene, nome); poe(cache[nome]); }, undefined, function(e){ console.warn('[palco]', nome, e); });
      });
    };
    var ray = new T.Raycaster(), baixo = new T.Vector3(0, -1, 0);
    A.chao = function(px, py, pz){           /* altura do piso no ponto (o z do logongrp e o do piso, com folga de poucos cm) */
      if(!A.mapa) return py; ray.set(new T.Vector3(px, py + 1.2, pz), baixo); ray.far = 3; A.mapa.updateMatrixWorld(true);
      var alvos = []; A.mapa.traverse(function(m){ if(m.isMesh && /chao|bsp_/.test(m.material.name)) alvos.push(m); });
      var h = ray.intersectObjects(alvos, false); return h.length ? h[0].point.y : py;
    };
    /* corpo e pecas do personagem com a luz de ator do cliente (Lambert, textura crua) */
    A.nativo = function(raiz){
      raiz.traverse(function(m){
        if(!m.isMesh || m.userData.nat === m.material) return; m.castShadow = m.receiveShadow = false; m.frustumCulled = false;
        var L = Array.isArray(m.material) ? m.material : [m.material], N = L.map(function(a){
          if(!a.isMeshStandardMaterial) return a; crua(a.map); var p = { name: a.name, map: a.map, color: a.color, side: a.side, transparent: a.transparent, opacity: a.opacity, alphaTest: a.alphaTest, depthWrite: a.depthWrite, fog: false };
          var b = new T.MeshLambertMaterial(p); b.toneMapped = false; if('skinning' in a) b.skinning = !!m.isSkinnedMesh; b.visible = a.visible; return b;
        }); m.material = Array.isArray(m.material) ? N : N[0]; m.userData.nat = m.material;
      });
    };
    /* camera: FOV horizontal de 60 graus do cliente (em tela estreita abre um pouco para caber a cena) */
    A.lente = function(){ var a = innerWidth / Math.max(1, innerHeight), v = 2 * Math.atan(Math.tan(Math.PI / 6) / a) * 180 / Math.PI; cam.aspect = a; cam.fov = Math.min(60, Math.max(30, v)); cam.updateProjectionMatrix(); };
    A.vai = function(cenaNome, corte){       /* para a ultima pose da sequencia; o tempo e o do mapa (0 = corte seco, como nas trocas de sexo) */
      var L = A.dados.palcos[A.nome].cenas[cenaNome]; if(!L) return false; var f = L[L.length - 1];
      alvo = { p: new T.Vector3().fromArray(f.pos), f: new T.Vector3().fromArray(f.frente).normalize() }; dur = corte ? 0 : f.t; t0 = tempo;
      de = { p: cam.position.clone(), f: olhar.clone() }; if(!dur){ cam.position.copy(alvo.p); olhar.copy(alvo.f); alvo = null; aponta(); } return true;
    };
    function aponta(){ cam.lookAt(cam.position.x + olhar.x, cam.position.y + olhar.y, cam.position.z + olhar.z); }
    A.atualiza = function(dt){
      tempo += dt; uT.value = tempo; ceu.material.uniforms.t.value = tempo; ceu.position.copy(cam.position);
      if(alvo){ var u = Math.min(1, (tempo - t0) / dur), s = u * u * (3 - 2 * u); cam.position.lerpVectors(de.p, alvo.p, s); olhar.copy(de.f).lerp(alvo.f, s).normalize(); aponta(); if(u >= 1) alvo = null; }
      for(var i = 0; i < correm.length; i++) correm[i].offset.y = (correm[i].offset.y - dt * .35) % 1;
      for(i = 0; i < fogo.length; i++) fogo[i].color.setScalar(.92 + Math.sin(tempo * 11 + i * 2) * .08 + Math.sin(tempo * 27 + i) * .05);
    };
    A.lente(); return A;
  }
  window.PalcosL2 = { cria: cria, ESC: ESC };
})();
