/* Oclusao de Dion [26/12/2026] (Icaro: "se o occlusion culling ajudar principalmente a parte mobile, a gente vai ter que fazer").
   Na rua o jogo desenhava 160 a 330 pecas do mapa e so 17 a 75 apareciam: o resto estava atras das casas. O que se ve de cada ponto e calculado antes, no PC
   (tools/oclusao/calcular.mjs), e vem pronto em assets/maps/dion/dion_visivel.bin; aqui so se consulta a tabela quando a CAMERA muda de celula. Custo por quadro: quase zero.
   Tabela: duas grades (cidade 4 m, campo 16 m), 3 faixas de altura da camera acima do piso (ate 3 m, 8 m, 15 m), um bit por peca do GLB (userData.pi, numerada em mapa_vivo.js).
   Cada celula ja soma as 8 vizinhas. Na duvida (camera fora da grade ou alta demais, tabela que nao casa com o mapa) desenha tudo, como antes.
   Peca escondida sai da camada 0 (visible fica com o MapaVivo) e vai para a 1. Desligar para comparar: ?off=oclusao */
window.Oclusao = (function(){
  var O = { on: false, vis: 0, total: 0 }, G = null, NB = 0, N = 0, raiz = null, L = [], chave = '', nPecas = -1, tConta = 0;
  var FAIXA = [3, 8, 15], atual = null, atOff = 0;

  O.init = function(url){
    if(window.__OFF && __OFF.oclusao) return; if(typeof DecompressionStream === 'undefined'){ console.warn('[oclusao] navegador sem DecompressionStream: mapa inteiro'); return; }
    fetch(url).then(function(r){ if(!r.ok) throw new Error(r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }).then(function(ab){
      var d = new DataView(ab), p = 8, ng = d.getUint16(6, true), g, i, k; if(d.getUint32(0, true) !== 0x3156434f) throw new Error('formato'); N = d.getUint16(4, true); NB = (N + 7) >> 3; var gs = [];
      for(g = 0; g < ng; g++){ var q = { x: d.getFloat32(p, true), z: d.getFloat32(p + 4, true), p: d.getFloat32(p + 8, true), nx: d.getUint16(p + 12, true), nz: d.getUint16(p + 14, true), ax: d.getFloat32(p + 16, true), az: d.getFloat32(p + 20, true), ap: d.getFloat32(p + 24, true), anx: d.getUint16(p + 28, true), anz: d.getUint16(p + 30, true) }; p += 32; q.base = new Float32Array(ab.slice(p, p += q.nx * q.nz * 4)); gs.push(q); }
      for(g = 0; g < ng; g++){ var n = gs[g].nx * gs[g].nz * 3 * NB, b = gs[g].bits = new Uint8Array(ab, p, n); p += n; for(i = NB; i < n; i++) b[i] ^= b[i - NB]; q = gs[g]; if(q.anx){ var nb = q.nb = (q.anx * q.anz + 7) >> 3; n = q.nx * q.nz * 3 * nb; b = q.alvo = new Uint8Array(ab, p, n); p += n; for(i = nb; i < n; i++) b[i] ^= b[i - nb]; } }      /* faixa por faixa; cada celula veio como diferenca da anterior */
      G = gs; O.on = true; chave = '';
    }).catch(function(e){ console.warn('[oclusao] sem tabela, mapa inteiro:', e.message); });
  };

  /* PERSONAGENS (NPC, morador, mob, jogador, servitor) atras das casas: a tabela da cidade tambem diz quais quadrados de 8 m do chao aparecem de cada ponto.
     Quem esta num quadrado escondido fica invisivel SO durante o desenho (esconde antes, devolve depois): logica, colisao, som, mira e nomes nao mudam. O proprio jogador, quem voa e os grandoes (mais de 3 m) sempre aparecem. */
  /* E quem esta FORA DA TELA: mobs e jogadores tem frustumCulled = false (a caixa da malha parada nao cobre a animacao), entao eram animados e desenhados ate atras da camera. Aqui o corte e por uma esfera com folga em volta do esqueleto; vale em qualquer mapa. */
  var tmp = [], fr = null, mx = null, esf = null, vb = null; O.gente = 0; O.fora = 0;
  /* tamanho pelo esqueleto (barato), refeito a cada 4 a 7 s; 99 = sem esqueleto, nao mexe */
  var ficha = new WeakMap();      /* fora do userData: clone() copia o userData inteiro */
  function alto(g){ var u = ficha.get(g), a = performance.now(); if(!u) ficha.set(g, u = {}); if(a < u.t) return u.a; u.t = a + 4000 + Math.random() * 3000; var n = 0, y = 0, l = 0, p = g.position; g.updateMatrixWorld(true);
    var ml = u.m = [];
    g.traverse(function(q){ if(q.isMesh && !q.isInstancedMesh) ml.push(q); if(!q.isBone) return; n++; vb.setFromMatrixPosition(q.matrixWorld); y = Math.max(y, vb.y - p.y); l = Math.max(l, Math.abs(vb.x - p.x), Math.abs(vb.z - p.z)); }); return u.a = n ? Math.max(y + .4, l * 1.4) : 99; }
  O.antes = function(cena, cam, sombra){
    O.depois(); O.gente = O.fora = 0; if(window.__OFF && __OFF.oclusao) return; if(!fr){ fr = new THREE.Frustum(); mx = new THREE.Matrix4(); esf = new THREE.Sphere(); vb = new THREE.Vector3(); }
    cam.updateMatrixWorld(); fr.setFromProjectionMatrix(mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); var q = O.on && atual && atual.alvo ? atual : null, F = cena.children, o = cam.position, i, g, p, a;
    for(i = 0; i < F.length; i++){ g = F[i]; if(!g.isGroup || !g.visible || g === raiz) continue; p = g.position; var d = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z); if(d < 6) continue; a = alto(g); if(a > 90) continue;
      esf.center.set(p.x, p.y + a * .5, p.z); esf.radius = a * 1.1 + (sombra ? 5 : 1.5); if(!fr.intersectsSphere(esf)){ g.visible = false; g.userData.foraTela = true; tmp.push(g); O.fora++; continue; } g.userData.foraTela = false;
      if(!q || d < 16 || a > 3 || !escondido(q, p)){ if(window.Lod) Lod.por(ficha.get(g).m, d); continue; }
      g.visible = false; g.userData.foraTela = true; tmp.push(g); O.gente++; } };
  function escondido(q, p){ var ix = Math.round((p.x - q.ax) / q.ap), iz = Math.round((p.z - q.az) / q.ap); if(ix < 0 || iz < 0 || ix >= q.anx || iz >= q.anz) return false; var c = iz * q.anx + ix; if(q.alvo[atOff + (c >> 3)] & (1 << (c & 7))) return false;
    var bx = Math.round((p.x - q.x) / q.p), bz = Math.round((p.z - q.z) / q.p), bs = q.base[Math.max(0, Math.min(q.nz - 1, bz)) * q.nx + Math.max(0, Math.min(q.nx - 1, bx))]; return p.y - bs < 9 && p.y - bs > -3; }
  O.depois = function(){ for(var i = 0; i < tmp.length; i++) tmp[i].visible = true; tmp.length = 0; if(window.Lod) Lod.devolve(); };

  /* camada 0 = desenha. Dois motivos para sair dela: longe demais (corte do celular) e escondida (oclusao) */
  O.aplica = function(o){ var u = o.userData, f = !!(u.cortada || u.oculta); if(f === !!u._fora) return; u._fora = f; if(f){ o.layers.enable(1); o.layers.disable(0); } else { o.layers.enable(0); o.layers.disable(1); } };

  function lista(r){
    var m = 0; r.traverse(function(o){ if(o.isMesh) m++; }); if(raiz === r && m === nPecas) return; raiz = r; nPecas = m; L = []; chave = ''; r.updateMatrixWorld(true); var max = 0;
    r.traverse(function(o){ if(!o.isMesh || !o.userData.pi || !o.userData.pi.length) return; var g = o.geometry; if(!g.boundingSphere) g.computeBoundingSphere(); var s = g.boundingSphere.clone().applyMatrix4(o.matrixWorld);
      o.userData.pi.forEach(function(i){ if(i + 1 > max) max = i + 1; }); L.push({ o: o, pi: o.userData.pi, x: s.center.x, y: s.center.y, z: s.center.z, r: s.radius }); });
    O.total = L.length; if(max !== N){ console.warn('[oclusao] tabela de ' + N + ' pecas, mapa com ' + max + ': refazer com tools/oclusao/calcular.mjs'); O.on = false; }
  }

  O.tick = function(cam, r){
    if(!O.on || !r) return; var agora = performance.now(); if(r !== raiz || agora - tConta > 3000){ tConta = agora; lista(r); if(!O.on) return; }
    var c = cam.position, q = null, ce = 0, fx = -1, k = '', g;
    if(!O.livre) for(g = 0; g < G.length; g++){ var h = G[g], ix = Math.round((c.x - h.x) / h.p), iz = Math.round((c.z - h.z) / h.p); if(ix < 0 || iz < 0 || ix >= h.nx || iz >= h.nz) continue;
      ce = iz * h.nx + ix; var a = c.y - h.base[ce]; if(!(a >= -.4) || a > FAIXA[2]) continue; fx = a <= FAIXA[0] ? 0 : a <= FAIXA[1] ? 1 : 2; q = h; k = g + ':' + ce + ':' + fx; break; }
    if(k === chave) return; chave = k; atual = q; if(q && q.alvo) atOff = (fx * q.nx * q.nz + ce) * q.nb; var off = q ? (fx * q.nx * q.nz + ce) * NB : 0, b = q && q.bits, n = 0, i, j, perto = q && q.p > 8 ? 30 : 4;
    for(i = 0; i < L.length; i++){ var e = L[i], v = !q; if(!v){ for(j = 0; j < e.pi.length; j++){ var w = e.pi[j]; if(b[off + (w >> 3)] & (1 << (w & 7))){ v = true; break; } } if(!v && Math.hypot(e.x - c.x, e.y - c.y, e.z - c.z) - e.r < perto && e.r < 15) v = true; }
      if(v) n++; if(e.o.userData.oculta === !v) continue; e.o.userData.oculta = !v; O.aplica(e.o); }
    O.vis = n; O.chave = k;
  };
  return O;
})();
