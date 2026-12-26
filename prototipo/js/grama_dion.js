/* Grama e vento de Dion [26/12/2026] (dono: "vi isso em grama em outro game, para dar movimento sem pesar").
   GRAMA: as 4 camadas do proprio mapa do L2 (TerrainInfo.DecoLayers: 2 capins, flor e pedrinha). So existe em volta do jogador: 4 malhas desenhadas por instancia (4 chamadas no total).
   VENTO: tudo no vertice, na placa de video. Capim: a raiz fica parada e a ponta anda. Arvores: StaticMesh.bSwayObject do cliente = ate 1 grau a partir do pe, vaivem de 5 s;
     o quanto cada vertice anda vem pronto em dion_vento.bin (preso ao hash do mapa entregue: se nao bater, as arvores so ficam paradas).
   Arquivos: tools/dion/montar_grama.py e tools/assets_web/vento_dion.mjs.
   Uso: GramaDion.vento(THREE, gltf, bytes) (mapa_vivo.js, antes da fusao);  GramaDion.tick(THREE, scene, x, z, nivel) todo quadro.  Desligar para comparar: GramaDion.mostra(false) no console do navegador. */
window.GramaDion = (function(){
  var G = { tufos: 0 }, U = { uT: { value: 0 }, uP: { value: null }, uR: { value: 60 } }, RAIO = { baixa: 40, media: 50, alta: 60 }, TETO = [3000, 400, 1000, 800];
  var est = 0, D = null, grupo = null, ux = 1e9, uz = 1e9, ligado = true, tErro = -1e9;

  /* --- arvores --- */
  G.hash = function(){ var m = window.ASSETS_WEB && ASSETS_WEB.m; return (window.AssetsWeb && AssetsWeb.ligado && m && m['assets/maps/dion/dion.glb']) || ''; };
  G.baixaVento = function(){ var h = G.hash(); return h ? fetch('assets/maps/dion/dion_vento.bin?v=' + h, { priority: 'low' }).then(function(r){ return r.ok ? r.arrayBuffer() : null; }).catch(function(){ return null; }) : Promise.resolve(null); };
  function balanca(m){
    if(m.userData.vento) return; m.userData.vento = 1;
    var antes = m.onBeforeCompile, chave = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
    m.onBeforeCompile = function(s, r){
      if(antes) antes.call(this, s, r); s.uniforms.uT = U.uT;
      s.vertexShader = 'attribute vec4 _vento; uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' +
        'if(_vento.w > 0.0){ float vA = sin(3.14159265 * (uT / (_vento.w * 0.1) + _vento.z * 0.0078125)) * 0.0174533 * 0.25; transformed += vec3(0.8 * _vento.x, 128.0 - _vento.y, 0.6 * _vento.x) * vA; }');      /* inclina no rumo (0.8, 0, 0.6) */
    };
    m.customProgramCacheKey = function(){ return chave + '|ventoDion'; }; m.needsUpdate = true;
  }
  G.vento = function(THREE, g, buf){
    if(!buf || !g.parser || !g.parser.associations || buf.byteLength < 20) return 0;
    var dv = new DataView(buf), h = '', i; for(i = 0; i < 16; i++) h += String.fromCharCode(dv.getUint8(i));
    if(h.slice(0, 4) !== 'VEN1' || h.slice(4).trim() !== G.hash()){ console.warn('[vento-dion] o arquivo de vento e de outra versao do mapa: rode tools/assets_web/vento_dion.mjs'); return 0; }
    var n = dv.getUint32(16, true), off = 20 + n * 8, M = {}, feitas = 0;
    for(i = 0; i < n; i++){ var c = dv.getUint32(24 + i * 8, true); M[dv.getUint16(20 + i * 8, true) + '_' + dv.getUint16(22 + i * 8, true)] = [off, c]; off += c * 4; }
    g.scene.traverse(function(o){
      if(!o.isMesh) return; var a = g.parser.associations.get(o); if(!a || a.meshes === undefined) return; var q = M[a.meshes + '_' + (a.primitives || 0)];
      if(!q || o.geometry.attributes.position.count !== q[1]) return;
      o.geometry.setAttribute('_vento', new THREE.BufferAttribute(new Uint8Array(buf, q[0], q[1] * 4), 4)); balanca(o.material); feitas++;
    });
    return feitas;
  };

  /* --- grama --- */
  function material(THREE, m0, pedra, alto){
    var m = new THREE.MeshLambertMaterial({ map: m0.map, alphaTest: .45, side: THREE.DoubleSide }); m.name = 'grama_' + m0.name;
    m.onBeforeCompile = function(s){
      s.uniforms.uT = U.uT; s.uniforms.uP = U.uP; s.uniforms.uR = U.uR;
      s.vertexShader = 'uniform float uT, uR; uniform vec3 uP;\n' + s.vertexShader.replace('#include <begin_vertex>',
        'vec3 gB = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz; vec3 transformed = position * (1.0 - smoothstep(uR * 0.72, uR, distance(gB.xz, uP.xz)));')      /* na borda do alcance o tufo cresce do chao: nao "pipoca" */
        .replace('#include <project_vertex>', 'vec4 gQ = instanceMatrix * vec4(transformed, 1.0);\n' + (pedra ? '' :
          'float gW = clamp(position.y / ' + alto.toFixed(3) + ', 0.0, 1.0); gW *= gW * length(instanceMatrix[1].xyz);\n' +
          'float gO = sin(uT * 1.9 + gB.x * 0.16 + gB.z * 0.11) * 0.6 + sin(uT * 3.7 + gB.x * 0.9 + gB.z * 1.3) * 0.4; gQ.x += gW * 0.055 * (gO + 0.35); gQ.z += gW * 0.041 * (gO + 0.35);\n') +
          'vec4 mvPosition = modelViewMatrix * gQ; gl_Position = projectionMatrix * mvPosition;');
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');      /* os dois lados da folha com a mesma luz do chao */
    };
    m.customProgramCacheKey = function(){ return 'gramaDion' + (pedra ? 'P' : alto.toFixed(3)); };
    return m;
  }
  function carrega(THREE, scene, nivel){
    est = 1; U.uP.value = new THREE.Vector3(); U.uR.value = RAIO[nivel] || 60;
    Promise.all([fetch('assets/maps/dion/dion_grama.bin?v=1', { priority: 'low' }).then(function(r){ if(!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); }),
      new Promise(function(ok, erro){ new THREE.GLTFLoader().load('assets/maps/dion/dion_grama.glb?v=1', ok, undefined, erro); })]).then(function(q){
      var b = q[0], dv = new DataView(b), n = dv.getUint16(4, true), p = 24, i, k; if(dv.getUint32(0, true) !== 0x314D5247) throw new Error('formato');
      var esc = []; for(i = 0; i < 4; i++, p += 4) esc.push(dv.getFloat32(p, true));
      D = { n: n, lado: dv.getUint16(6, true), x0: dv.getFloat32(8, true), z0: dv.getFloat32(12, true), y0: dv.getFloat32(16, true), py: dv.getFloat32(20, true), ini: new Uint32Array(b, p, 4 * (n * n + 1)), esc: esc };
      D.passo = D.n * D.lado / 65535; p += D.ini.byteLength; D.u16 = new Uint16Array(b, p); D.u8 = new Uint8Array(b, p);
      var C = MapaVivo.CFG.dion.fixo.pos; grupo = new THREE.Group(); grupo.name = 'grama_dion'; grupo.position.set(C[0], C[1], C[2]); G.camadas = [];
      for(i = 0; i < 4; i++){
        var o = q[1].scene.getObjectByName('deco' + i), P = o.geometry.attributes.position, alto = 0; for(k = 0; k < P.count; k++) alto = Math.max(alto, P.getY(k));
        var I = new THREE.InstancedMesh(o.geometry, material(THREE, o.material, i === 1, alto), TETO[i]);
        I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.count = 0; I.frustumCulled = false; I.castShadow = I.receiveShadow = false; I.raycast = function(){}; grupo.add(I); G.camadas.push(I);
      }
      grupo.updateMatrixWorld(true); grupo.traverse(function(o){ o.matrixAutoUpdate = false; });
      return Promise.resolve(window.__prepShaders ? __prepShaders(grupo) : null).then(function(){ scene.add(grupo); est = 2; });      /* [preparo] shaders e texturas antes de aparecer */
    }).catch(function(e){ console.warn('[grama-dion]', e); est = 0; tErro = performance.now(); });
  }
  function planta(x, z){
    var C = grupo.position, R = U.uR.value, lx = x - C.x, lz = z - C.z, n = D.n, L = D.lado, t = 0, nc = n * n + 1; ux = x; uz = z;
    var a0 = Math.max(0, Math.floor((lx - R - D.x0) / L)), a1 = Math.min(n - 1, Math.floor((lx + R - D.x0) / L)), b0 = Math.max(0, Math.floor((lz - R - D.z0) / L)), b1 = Math.min(n - 1, Math.floor((lz + R - D.z0) / L));
    for(var i = 0; i < 4; i++){
      var I = G.camadas[i], A = I.instanceMatrix.array, c = 0, max = TETO[i];
      for(var b = b0; b <= b1; b++) for(var a = a0; a <= a1; a++){
        for(var k = D.ini[i * nc + b * n + a], f = D.ini[i * nc + b * n + a + 1]; k < f && c < max; k++){
          var px = D.x0 + D.u16[k * 4] * D.passo, pz = D.z0 + D.u16[k * 4 + 1] * D.passo; if((px - lx) * (px - lx) + (pz - lz) * (pz - lz) > R * R) continue;
          var g = D.u8[k * 8 + 6] * .0245437, e = D.u8[k * 8 + 7] / 255 * D.esc[i], s = Math.sin(g) * e, q = Math.cos(g) * e, o = c++ * 16;
          A[o] = q; A[o + 1] = 0; A[o + 2] = -s; A[o + 3] = 0; A[o + 4] = 0; A[o + 5] = e; A[o + 6] = 0; A[o + 7] = 0; A[o + 8] = s; A[o + 9] = 0; A[o + 10] = q; A[o + 11] = 0;
          A[o + 12] = px; A[o + 13] = D.y0 + D.u16[k * 4 + 2] * D.py; A[o + 14] = pz; A[o + 15] = 1;
        }
      }
      I.count = c; I.visible = c > 0; I.instanceMatrix.clearUpdateRanges(); I.instanceMatrix.addUpdateRange(0, c * 16); I.instanceMatrix.needsUpdate = true; t += c;
    }
    G.tufos = t;
  }
  G.tick = function(THREE, scene, x, z, nivel){
    U.uT.value = performance.now() / 1000 % 3600;
    if(est === 0){ if(ligado && window.MapaVivo && MapaVivo.pronto('dion') && Math.abs(x - 1500) < 800 && performance.now() - tErro > 30000) carrega(THREE, scene, nivel); return; }      /* so depois do mapa: nao atrasa a entrada */
    if(est !== 2) return;
    var perto = ligado && Math.abs(x - 1500) < 800 && MapaVivo.pronto('dion'); grupo.visible = perto; if(!perto) return;
    U.uP.value.set(x, 0, z); if(Math.abs(x - ux) + Math.abs(z - uz) > 3) planta(x, z);
  };
  G.mostra = function(v){ ligado = v !== false; };
  G.raio = function(r){ U.uR.value = r; ux = 1e9; };
  return G;
})();
