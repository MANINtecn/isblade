/* sombra_sol.js — [sombra 29/12/2026] sombra do sol em Dion (dono, comparando com o Albion no celular: "o que falta pra nos?"). O sol nunca projetou sombra; so havia a pintada no chao, muito borrada.
   1) CASAS E ARVORES: mapa de sombra desenhado so quando o personagem anda bastante (o cenario nao se mexe): nos outros quadros nao custa desenho nenhum.
   2) PERSONAGENS: a propria silhueta animada deitada no chao, como no L2, so nos mais perto; os outros ganham uma mancha macia (um desenho para todos).
   3) LUZ DE BORDA: contorno claro em quem tem esqueleto (jogador, NPC, mob), para destacar do chao.
   A direcao do sol fica parada em Dion (mesmo lado da sombra pintada do L2, conferido de cima: cai para +x e +z); cor e forca continuam seguindo a hora.
   SombraSol.borda(THREE) antes de compilar materiais; .init(THREE, renderer, scene, key, { nivel, chao(x,z,y), eu() }); .mapa(grupo) em cada mapa carregado; .tick(dt, x, y, z) antes do desenho. Desligar: ?off=sombra */
(function(){
  'use strict';
  var S = window.SombraSol = { on: false, ms: 0, refez: 0, n: 0 }, T, R, cena, key, op, cfg, dir, cx = 1e9, cz = 1e9, pede = false, tPede = 0, grupos = [];
  var CFG = { baixa: { r: 55, px: 2048, per: 4, raio: 18 }, media: { r: 60, px: 2048, per: 9, raio: 24 }, alta: { r: 80, px: 4096, per: 22, raio: 34 } };
  function off(){ try { if(localStorage.getItem('isblade.sombra') === '0') return true; } catch(e){} return !!(window.__OFF && __OFF.sombra); }

  S.borda = function(THREE){
    if(off()) return; var C = THREE.ShaderChunk; if(!C.normal_vertex || !C.opaque_fragment || !C.normal_pars_fragment || C.normal_pars_fragment.indexOf('vPers') >= 0) return;
    C.normal_pars_vertex += '\nvarying float vPers;\n'; C.normal_pars_fragment += '\nvarying float vPers;\n#define TEM_PERS\n';
    C.normal_vertex += '\n#ifdef USE_SKINNING\nvPers = 1.0;\n#else\nvPers = 0.0;\n#endif\n';
    C.opaque_fragment = '#if defined( TEM_PERS ) && ( defined( STANDARD ) || defined( LAMBERT ) )\nif(vPers > .5){ float bR = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0); outgoingLight = outgoingLight * 1.3 + (diffuseColor.rgb * 1.3 + .07) * vec3(1.0, .96, .86) * (bR * bR) * 1.1 * clamp(normal.y * .5 + .7, 0.0, 1.0); }\n#endif\n' + C.opaque_fragment;
  };

  S.init = function(THREE, renderer, scene, luz, o){
    if(off()) return; T = THREE; R = renderer; cena = scene; key = luz; op = o; cfg = CFG[o.nivel] || CFG.media; dir = new T.Vector3(-64, 92, -34).normalize();
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false; key.castShadow = true;
    var s = key.shadow, c = s.camera; s.mapSize.set(cfg.px, cfg.px); s.bias = -.0006; s.normalBias = .06; s.radius = 1.4; s.intensity = .72;      /* o chao ja tem a sombra pintada do L2 por baixo */
    c.left = c.bottom = -cfg.r; c.right = c.top = cfg.r; c.near = 1; c.far = 260; c.updateProjectionMatrix();
    var sm = R.shadowMap, desenha = sm.render; sm.render = function(L){ if(pede && L.indexOf(key) >= 0) refaz(desenha); };      /* o three chama isto dentro de cada desenho: so trabalha quando pedido, e so com o mapa */
    preparaGente(); S.on = true;
  };
  S.mapa = function(g){
    if(!S.on) return; grupos = grupos.filter(function(q){ return q.parent; }); if(grupos.indexOf(g) < 0) grupos.push(g); tPede = 0;
    g.traverse(function(o){ if(!o.isMesh) return; var m = o.material, solo = m && m.userData && m.userData.soloDet; o.receiveShadow = !(m && m.isMeshBasicMaterial); o.castShadow = !solo && !Array.isArray(m) && !m.isMeshBasicMaterial && !m.transparent; });
  };
  var camS = null;
  function refaz(desenha){
    var t0 = performance.now(), sm = R.shadowMap; pede = false; if(!camS){ camS = new T.OrthographicCamera(); camS.layers.enableAll(); }      /* todas as camadas: a oclusao esconde pecas da vista, mas elas fazem sombra */
    sm.needsUpdate = true; key.shadow.needsUpdate = true;
    var caixa = new T.Scene(); caixa.children = grupos; try { desenha.call(sm, [key], caixa, camS); } catch(e){ S.erro = String(e && e.stack); console.warn('[sombra]', e); S.on = false; } S.ms = performance.now() - t0; S.refez++;
  }

  /* ---- personagens ---- */
  var pai = null, chars = new Map(), tLista = 0, blob = null, perto = [], longe = [], tmpM = null, fumo = { value: .5 };
  function preparaGente(){
    pai = new T.Object3D(); pai.name = 'sombras_gente'; pai.matrixAutoUpdate = false; cena.add(pai); tmpM = new T.Matrix4();
    var c = document.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 2, 32, 32, 32); d.addColorStop(0, 'rgba(0,0,0,1)'); d.addColorStop(.45, 'rgba(0,0,0,.6)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64);
    var pl = new T.PlaneGeometry(1, 1); pl.rotateX(-Math.PI / 2);
    blob = new T.InstancedMesh(pl, new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: .42, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 64);
    blob.frustumCulled = false; blob.count = 0; blob.renderOrder = 1; blob.raycast = function(){}; pai.add(blob);
  }
  function matGente(){
    var u = { uSP: { value: new T.Vector3() }, uSN: { value: new T.Vector3(0, 1, 0) }, uSL: { value: dir } };
    var m = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .5, depthWrite: false, fog: false, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp });      /* cada ponto do chao escurece uma vez so */
    m.onBeforeCompile = function(s){ s.uniforms.uSP = u.uSP; s.uniforms.uSN = u.uSN; s.uniforms.uSL = u.uSL;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSP, uSN, uSL;').replace('#include <project_vertex>',
        'vec4 sW = modelMatrix * vec4(transformed, 1.0); float sH = max(0.0, dot(sW.xyz - uSP, uSN)); sW.xyz += uSN * .03 - uSL * (sH / max(.2, dot(uSL, uSN))); vec4 mvPosition = viewMatrix * sW; gl_Position = projectionMatrix * mvPosition;'); };
    m.customProgramCacheKey = function(){ return 'sombra-gente'; }; m.userData.u = u; return m;
  }
  function serve(o){ var m = o.material; if(!o.isMesh || o.isInstancedMesh || !m || Array.isArray(m) || m.isShaderMaterial || m.isMeshBasicMaterial || m.blending !== T.NormalBlending || (m.transparent && !m.depthWrite) || m.opacity < .5) return false; return true; }
  function noop(){}
  function monta(g){
    var c = chars.get(g); if(!c){ c = { g: g, mat: matGente(), l: [], x: 1e9, z: 1e9 }; chars.set(g, c); }
    var tem = new Map(); c.l.forEach(function(p){ tem.set(p.o, p); }); var nova = [];
    g.traverse(function(o){ if(!serve(o)) return; var p = tem.get(o); if(p){ tem.delete(o); nova.push(p); return; }
      var t; if(o.isSkinnedMesh){ t = new T.SkinnedMesh(o.geometry, c.mat); t.bindMode = o.bindMode; t.skeleton = o.skeleton; t.bindMatrix = o.bindMatrix; t.bindMatrixInverse = o.bindMatrixInverse; } else t = new T.Mesh(o.geometry, c.mat);
      t.matrixAutoUpdate = false; t.matrixWorldAutoUpdate = false; t.matrixWorld = o.matrixWorld; t.updateMatrixWorld = noop; t.updateWorldMatrix = noop; t.frustumCulled = false; t.renderOrder = 1; t.raycast = noop; pai.add(t); nova.push({ o: o, t: t }); });
    tem.forEach(function(p){ pai.remove(p.t); }); c.l = nova; return c;
  }
  function larga(c){ c.l.forEach(function(p){ pai.remove(p.t); }); c.mat.dispose(); chars.delete(c.g); }
  var info = new WeakMap();
  function gente(g){ var a = performance.now(), u = info.get(g); if(!u || a > u.t){ var n = 0, h = 0; g.traverse(function(o){ if(o.isSkinnedMesh) n++; if(o.isBone) h++; }); u = { s: n > 0 && h > 0, t: a + 3000 + Math.random() * 3000 }; info.set(g, u); } return u.s; }
  function visivel(o, g){ while(o){ if(!o.visible) return false; if(o === g) return true; o = o.parent; } return false; }
  function chao(c, p){
    if(Math.hypot(p.x - c.x, p.z - c.z) < .25) return; c.x = p.x; c.z = p.z; var y = op.chao(p.x, p.z, p.y); if(!isFinite(y)) y = p.y; var a = op.chao(p.x + .6, p.z, y), b = op.chao(p.x, p.z + .6, y); c.y = y;
    var nx = isFinite(a) && Math.abs(a - y) < .5 ? (y - a) / .6 : 0, nz = isFinite(b) && Math.abs(b - y) < .5 ? (y - b) / .6 : 0; if(c.mat) c.mat.userData.u.uSN.value.set(nx, 1, nz).normalize(); else (c.n = c.n || new T.Vector3()).set(nx, 1, nz).normalize();
  }
  var bl = new WeakMap(), q0 = null, cima = null, esc = null, pos = null;
  function tickGente(dt, x, z){
    if((tLista -= dt) <= 0){ tLista = .35; perto = []; longe = []; var F = cena.children, eu = op.eu && op.eu(), i, L = [];
      for(i = 0; i < F.length; i++){ var g = F[i]; if(!g.isGroup || (!g.visible && !g.userData.foraTela) || /^MAPA_/.test(g.name)) continue; var d = Math.hypot(g.position.x - x, g.position.z - z); if(d > 45 || !gente(g)) continue; L.push([g === eu ? -1 : d, g]); }
      L.sort(function(a, b){ return a[0] - b[0]; }); L.forEach(function(e, k){ if(k < cfg.per && e[0] < cfg.raio) perto.push(monta(e[1])); else longe.push(e[1]); });
      chars.forEach(function(c){ if(perto.indexOf(c) < 0) larga(c); }); }
    var n = 0; perto.forEach(function(c){ var v = c.g.visible && !!c.g.parent && !c.g.userData.foraTela, p = c.g.position; if(v){ chao(c, p); c.mat.userData.u.uSP.value.set(p.x, c.y, p.z); c.mat.opacity = fumo.value; }
      c.l.forEach(function(q){ var on = v && visivel(q.o, c.g); q.t.visible = on; if(on){ q.t.geometry = q.o.geometry; n++; } }); });
    if(!q0){ q0 = new T.Quaternion(); cima = new T.Vector3(0, 1, 0); esc = new T.Vector3(); pos = new T.Vector3(); }
    var k = 0; longe.forEach(function(g){ if(k >= 64 || !g.visible || !g.parent || g.userData.foraTela) return; var b = bl.get(g); if(!b) bl.set(g, b = { x: 1e9, z: 1e9 }); chao(b, g.position); q0.setFromUnitVectors(cima, b.n); pos.set(g.position.x, b.y + .04, g.position.z); esc.set(1.5, 1, 1.5); blob.setMatrixAt(k++, tmpM.compose(pos, q0, esc)); });
    S.lista = [perto, longe];
    blob.count = k; blob.visible = k > 0; if(k) blob.instanceMatrix.needsUpdate = true; S.n = n;
  }

  S.tick = function(dt, x, y, z){
    if(!S.on) return; var em = x > 800; 
    fumo.value = .4 + .18 * Math.min(1, Math.max(0, (key.intensity - 1.3) / 1.7)); blob.material.opacity = fumo.value * .8;
    tPede -= dt;
    if(em && grupos.length && (Math.hypot(x - cx, z - cz) > cfg.r * .3 || tPede <= 0)){ var tx = 2 * cfg.r / cfg.px; cx = Math.round(x / tx) * tx; cz = Math.round(z / tx) * tx; S.cy = y; pede = true; tPede = faltam() ? 2.5 : 1e9; }
    if(em && S.cy !== undefined){ key.target.position.set(cx, S.cy, cz); key.position.set(cx + dir.x * 130, S.cy + dir.y * 130, cz + dir.z * 130); key.target.updateMatrixWorld(); }
    tickGente(dt, x, z);
  };
  function faltam(){ var V = window.MapaVivo && MapaVivo.mapas; for(var k in V) if(V[k].grupo && V[k].fila) return true; return false; }      /* pecas do mapa ainda subindo para a placa: refaz ate chegar tudo */
})();
