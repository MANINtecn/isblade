/* [pagina-unica] 09/11/2026: Cruma, Fortaleza e Pantano dentro do mundo aberto da cidade (sem trocar de pagina nem de conexao).
   Cada mapa fica no lugar dele no mapa-mundi (MundoCampo.dados.mapas: pos + rotY, a rotacao Y do jogo): mundo = R(rotY) * local + pos.
   Carrega por proximidade (fora da muralha, a 230 m da entrada; 170 no celular basico) (modelo + walkgrid) e solta quando o jogador se afasta. Chao em camadas e colisao = mesmo walkgrid do torre.js.
   Uso: MapaVivo.init(THREE, scene, { baixa });  MapaVivo.tick(x, z)  (todo quadro, barato);
        MapaVivo.chao(x, z, y) -> altura do chao do mapa perto de y (null = fora dos mapas carregados);
        MapaVivo.bloq(x0, z0, x1, z1, y) -> null (nao esta num mapa: vale o terreno) | true (parede/borda) | false (livre);
        MapaVivo.pronto(id);  MapaVivo.spawn(id) -> [x, z, y] no mundo;  MapaVivo.CFG (nome por id). */
window.MapaVivo = (function(){
  var V = { mapas: {} }, THREE = null, scene = null, opt = {};
  var CFG = V.CFG = {
    curuma:   { pasta: 'curuma',        glb: 'curuma.glb',        grid: 'curuma_walkgrid',        chaoMin: -222.9, nome: 'Torre de Cruma',     niveis: '1-15',  spawn: [-50, 12, -195], regiao: 1 },
    fortress: { pasta: 'fortress',      glb: 'fortress.glb',      grid: 'fortress_walkgrid',      chaoMin: -36.4,  nome: 'Fortaleza',          niveis: '15-30', spawn: [0, 27, 3.5],    regiao: 2 },
    dion:     { pasta: 'dion',          glb: 'dion.glb',          grid: 'dion_walkgrid',          chaoMin: -110,   nome: 'Dion',               niveis: 'Cidade', spawn: [72, -42, -45.4], regiao: 9, fixo: { pos: [1500, 0, 0], rotY: 0, x0: -647, x1: 664, z0: -633, z1: 679 } },      /* [dion] 21/11/2026: cidade-base (substitui Talking Island); fora da grade do mundo, em x ~1500 */
    pantano:  { pasta: 'blazing_swamp', glb: 'blazing_swamp.glb', grid: 'blazing_swamp_walkgrid', chaoMin: -30.8,  nome: 'Pantano Flamejante', niveis: '30-45', spawn: [14.9, -43.9, 3.7], regiao: 3 }
  };
  var ALTURA = 2.0, RAIO = .5, PASSO = 1.04;
  var OFF = [[0, 0], [RAIO, 0], [-RAIO, 0], [0, RAIO], [0, -RAIO]];
  var PTS = [[0, 0], [RAIO, 0], [-RAIO, 0], [0, RAIO], [0, -RAIO], [RAIO * .7, RAIO * .7], [-RAIO * .7, RAIO * .7], [RAIO * .7, -RAIO * .7], [-RAIO * .7, -RAIO * .7]];

  function local(M, x, z){ var dx = x - M.X.x, dz = z - M.X.z; return [dx * M.X.c - dz * M.X.s, dx * M.X.s + dz * M.X.c]; }
  function mundo(M, x, z){ return [x * M.X.c + z * M.X.s + M.X.x, -x * M.X.s + z * M.X.c + M.X.z]; }
  /* walkgrid (mesmo formato do torre.js): camadas de chao por celula */
  function camadas(M, ix, iz){
    var G = M.G; if(ix < 0 || iz < 0 || ix >= G.n || iz >= G.n) return null;
    var i = iz * G.n + ix, a = M.offs[i], b = M.offs[i + 1], out = [];
    for(var k = a; k < b; k++){ var p = G.base + G.stride * k; out.push({ h: M.dv.getInt16(p, true) / G.hs, l: M.dv.getUint8(p + 2) / G.ls, m: M.dv.getUint8(p + 3) }); }
    return out;
  }
  function celula(M, x, z){ return [Math.floor((x - M.G.x0) / M.G.cel), Math.floor((-z - M.G.y0) / M.G.cel)]; }
  function sonda(M, x, z, y){
    var c = celula(M, x, z), L = camadas(M, c[0], c[1]); if(!L) return { chao: null, bloq: true };
    var melhor = null, bloq = false;
    for(var i = 0; i < L.length; i++){
      var q = L[i];
      if(q.h < M.C.chaoMin){ if(q.h > y - 3) bloq = true; continue; }
      if(q.h > y + PASSO){ if(q.h < y + ALTURA) bloq = true; continue; }
      if(q.l >= ALTURA){ if(melhor === null || q.h > melhor) melhor = q.h; } else if(q.h > y - .35) bloq = true;
    }
    return { chao: melhor, bloq: bloq };
  }
  function camadaDe(M, ix, iz, y){ var L = camadas(M, ix, iz); if(!L) return null; var b = null; for(var i = 0; i < L.length; i++){ if(L[i].h <= y + PASSO && (b === null || L[i].h > b.h)) b = L[i]; } return b; }
  function arestaBloq(M, x0, z0, x1, z1, y){
    var a = celula(M, x0, z0), b = celula(M, x1, z1); if(a[0] === b[0] && a[1] === b[1]) return false;
    if(a[0] !== b[0]){ var q = camadaDe(M, Math.min(a[0], b[0]), a[1], y); if(q && (q.m & 1)) return true; }
    if(a[1] !== b[1]){ var q2 = camadaDe(M, a[0], Math.min(a[1], b[1]), y); if(q2 && (q2.m & 2)) return true; }
    return false;
  }
  function cruza(M, x0, z0, x1, z1, y){ for(var i = 0; i < OFF.length; i++){ if(arestaBloq(M, x0 + OFF[i][0], z0 + OFF[i][1], x1 + OFF[i][0], z1 + OFF[i][1], y)) return true; } return false; }
  function livre(M, x, z, y){ for(var i = 0; i < PTS.length; i++){ if(sonda(M, x + PTS[i][0], z + PTS[i][1], y).bloq) return false; } return true; }
  /* chao local perto de y: sobe ate PASSO, desce ate 3 m; longe = a camada mais alta abaixo (queda) */
  function chaoLocal(M, x, z, y){
    var c = celula(M, x, z), L = camadas(M, c[0], c[1]); if(!L) return null; var b = null, baixo = null, perto = null;
    for(var i = 0; i < L.length; i++){ var h = L[i].h; if(h < M.C.chaoMin + .3 || L[i].l < ALTURA) continue;
      if(h <= y + PASSO && h >= y - 3 && (b === null || h > b)) b = h;
      if(h <= y + PASSO && h >= y - 6 && (baixo === null || h > baixo)) baixo = h;      /* queda curta; mais fundo que isso (subsolo da Cruma, buraco na grade) nao conta: vale o terreno */
      if(Math.abs(h - y) <= 2.5 && (perto === null || Math.abs(h - y) < Math.abs(perto - y))) perto = h; }      /* emenda terreno/mapa: o chao do mapa pode ficar um pouco acima do terreno */
    return b !== null ? b : (perto !== null ? perto : baixo);
  }

  /* [emenda] 10/11/2026: o terreno esculpido e o chao do mapa nao coincidem (desencontro tipico de 3,5 a 6 m): quando o chao do mapa ficava acima do terreno, o
     personagem andava ENTERRADO no terreno por baixo do mapa ("caiu num buraco"). Dentro de um mapa vale o chao do mapa ate TOL m de diferenca (sobe/desce ate ele);
     onde a coluna tem chao do mapa mas so mais longe que isso, a passagem e bloqueada (motivo 'estrutura') em vez de deixar andar enterrado. */
  var TOL = 6.5;
  function chaoProx(M, x, z, y){
    var c = celula(M, x, z), L = camadas(M, c[0], c[1]); if(!L) return { h: null, acima: false }; var b = null, bd = 1e9, up = 1e9;
    for(var i = 0; i < L.length; i++){ var h = L[i].h; if(h < M.C.chaoMin + .3 || L[i].l < ALTURA) continue; var d = Math.abs(h - y); if(d < bd){ bd = d; b = h; } if(h > y && h - y < up) up = h - y; }
    /* acima = o chao do mapa fica ACIMA do terreno entre TOL e 14 m (a superficie visivel e a dele: o personagem andaria enterrado). Chao mais alto que isso (sobre um
       penhasco) ou abaixo do terreno (colina por cima do mapa) nao conta: ali o terreno e o que se ve e se pisa */
    return { h: (b !== null && bd <= TOL) ? b : null, acima: up > TOL && up <= 14 };
  }
  /* [etapas] 10/11/2026 (dono: "quando vai carregar a outra parte do mapa trava"): o carregamento era um bloco so (baixar + ler o GLB + subir tudo para a placa
     de uma vez no primeiro quadro). Agora: 1) baixa os bytes de longe (so rede, nada na cena); 2) le o GLB perto; 3) sobe para a placa aos poucos, o mais
     perto do jogador primeiro, com limite de triangulos/texturas por quadro. A distancia e ate a BORDA DA REGIAO do mapa (antes era ate a entrada). */
  function lg(M, m){ if(window.__MV_LOG) console.log('[mapa-vivo] ' + M.id + ' ' + m + ' @' + Math.round(performance.now())); }
  function ab(r){ if(!r.ok) throw new Error('http ' + r.status + ' ' + r.url); return r.arrayBuffer(); }
  function baixa(M){
    if(M.bytes) return Promise.resolve(M.bytes);
    if(M.bpend) return M.bpend;
    var base = 'assets/maps/' + M.C.pasta + '/', C = M.C, t0 = performance.now(), tk = M.tok;
    M.bpend = fetch(base + C.grid + '.json', { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(j){
      var v = '?v=' + (j.versao || 0), op = { priority: 'low' };
      return Promise.all([fetch(base + C.grid + '.bin' + v, op).then(ab), (window.AssetsWeb ? window.AssetsWeb.busca(base + C.glb + v, op) : fetch(base + C.glb + v, op)).then(ab), (M.id === 'dion' && window.GramaDion) ? GramaDion.baixaVento() : null]).then(function(q){
        M.bpend = null; if(M.tok !== tk) return null;
        M.bytes = { j: j, bin: q[0], glb: q[1], vento: q[2], v: v }; lg(M, 'baixou ' + Math.round(q[1].byteLength / 1e5) / 10 + ' MB em ' + Math.round(performance.now() - t0) + ' ms'); return M.bytes;
      });
    }).catch(function(e){ M.bpend = null; M.erroT = performance.now(); console.warn('[mapa-vivo] ' + M.id, e); return null; });
    return M.bpend;
  }
  /* [fusao] 10/11/2026: a Fortaleza vem com 658 pecas e 658 materiais, mas so 292 materiais distintos; cada peca era uma chamada de desenho (o gargalo do
     celular). Junta as pecas OPACAS que usam o mesmo material numa peca so (geometria leve: ~50 mil triangulos por mapa). Transparentes ficam como estao. */
  function chaveMat(m){
    var t = function(x){ return x ? x.uuid : 0; }, c = function(x){ return x ? x.getHex() : 0; };
    return [m.type, c(m.color), c(m.emissive), t(m.map), t(m.normalMap), t(m.emissiveMap), t(m.roughnessMap), t(m.metalnessMap), t(m.aoMap), t(m.alphaMap), m.roughness, m.metalness, m.opacity, m.emissiveIntensity, m.alphaTest, m.side, m.vertexColors ? 1 : 0, m.flatShading ? 1 : 0].join('|');
  }
  function chaveAttr(g){
    var n = Object.keys(g.attributes).sort(), s = n.map(function(k){ var a = g.attributes[k]; return k + ':' + a.itemSize; }).join(',');
    return s + '|' + (g.index ? 'i' : 'n') + '|' + (Object.keys(g.morphAttributes || {}).length ? 'm' : '');
  }
  var TILE_PADRAO = 100;      /* celular basico (opt.baixa): 250 m (menos chamadas de desenho; os mapas tem ~100 mil triangulos, o gargalo e' a chamada e nao o triangulo) */
  function funde(lista, raiz){
    TILE_PADRAO = opt.baixa ? 250 : 100;
    raiz.updateMatrixWorld(true);
    var grupos = new Map(), resto = [], out = [];
    var cat = { transp: 0, arr: 0, outros: 0 };
    lista.forEach(function(o){
      var m = o.material;
      if(window.__MV_LOG){ if(m && !Array.isArray(m) && (m.transparent || m.opacity < 1)) cat.transp++; else if(Array.isArray(m)) cat.arr++; else if(o.isSkinnedMesh || (o.geometry.groups && o.geometry.groups.length)) cat.outros++; }
      if(o.isSkinnedMesh || Array.isArray(m) || !m || m.transparent || m.opacity < 1 || !o.geometry.attributes.position || (o.geometry.morphAttributes && Object.keys(o.geometry.morphAttributes).length) || (o.geometry.groups && o.geometry.groups.length)){ resto.push(o); return; }
      var bs = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere), cw = bs.center.clone().applyMatrix4(o.matrixWorld);      /* quadra de TILE m pelo centro da peca: mantem o descarte do que esta fora da tela */
      var k = chaveMat(m) + '#' + chaveAttr(o.geometry) + '#' + Math.floor(cw.x / (window.__MV_TILE || TILE_PADRAO)) + ',' + Math.floor(cw.z / (window.__MV_TILE || TILE_PADRAO)), L = grupos.get(k); if(!L){ L = []; grupos.set(k, L); } L.push(o);
    });
    var antes = lista.length; if(window.__MV_LOG) console.log('[mapa-vivo] fusao: nao fundiveis ' + JSON.stringify(cat) + ', grupos fundidos ' + grupos.size);
    grupos.forEach(function(L){
      if(L.length < 2){ resto.push(L[0]); return; }
      /* [fusao-quantizada] 19/11/2026: a entrega (assets_web) vem em meshopt com atributos QUANTIZADOS (Int8/Int16 normalizados) e/ou INTERCALADOS; o codigo antigo copiava o array cru e quebrava
         ('offset is out of bounds') -> a fusao falhava em silencio e a Fortaleza ficava com 1578 chamadas de desenho (celular: 6-9 fps). Agora le cada atributo ja desnormalizado
         (getX..getW) para Float32, aplica a matriz do mundo na posicao e a normal-matriz nas normais, e junta. */
      var nomes = Object.keys(L[0].geometry.attributes), nv = 0, ni = 0, i, j, mw = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
      L.forEach(function(o){ var g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
      var G = new THREE.BufferGeometry(), G_ = ['getX', 'getY', 'getZ', 'getW'];
      nomes.forEach(function(nome){
        var s0 = L[0].geometry.attributes[nome].itemSize, arr = new Float32Array(nv * s0), off = 0;
        L.forEach(function(o){
          var a = o.geometry.attributes[nome], n = a.count, base = off; mw.copy(o.matrixWorld); nm.getNormalMatrix(mw);
          for(i = 0; i < n; i++){ for(j = 0; j < s0; j++) arr[base + i * s0 + j] = a[G_[j]](i); }
          if(nome === 'position'){ for(i = 0; i < n; i++){ v.set(arr[base + i * 3], arr[base + i * 3 + 1], arr[base + i * 3 + 2]).applyMatrix4(mw); arr[base + i * 3] = v.x; arr[base + i * 3 + 1] = v.y; arr[base + i * 3 + 2] = v.z; } }
          else if(nome === 'normal'){ for(i = 0; i < n; i++){ v.set(arr[base + i * 3], arr[base + i * 3 + 1], arr[base + i * 3 + 2]).applyMatrix3(nm).normalize(); arr[base + i * 3] = v.x; arr[base + i * 3 + 1] = v.y; arr[base + i * 3 + 2] = v.z; } }
          off += n * s0;
        });
        G.setAttribute(nome, new THREE.BufferAttribute(arr, s0));
      });
      var idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), vo = 0, io = 0;
      L.forEach(function(o){ var g = o.geometry, cnt = g.attributes.position.count; if(g.index){ var ia = g.index.array; for(j = 0; j < ia.length; j++) idx[io++] = ia[j] + vo; } else { for(j = 0; j < cnt; j++) idx[io++] = vo + j; } vo += cnt; });
      G.setIndex(new THREE.BufferAttribute(idx, 1)); G.computeBoundingSphere();
      var me = new THREE.Mesh(G, L[0].material); me.name = 'MAPA_FUSAO'; me.userData.pi = [].concat.apply([], L.map(function(o){ return o.userData.pi || []; })); me.castShadow = false; me.receiveShadow = L[0].receiveShadow; me.visible = false; raiz.add(me); out.push(me);
      L.forEach(function(o){ if(o.parent) o.parent.remove(o); o.geometry.dispose(); });
    });
    return resto.concat(out);
  }
  /* [chamas 08/12] as chamas do L2 vieram como placa opaca (fundo preto) e parada: viram luz somada (o preto some) e a labareda treme por conta propria (so temos um quadro da textura) */
  var CHAMA = { value: 0 }, RE_CHAMA = /Default_Flame|fire_glow/i;
  function chamas(raiz){
    var feitas = new Map();
    raiz.traverse(function(o){
      if(!o.isMesh || Array.isArray(o.material) || !o.material || !RE_CHAMA.test(o.material.name || '')) return;
      var a = o.material, m = feitas.get(a);
      if(!m){
        m = new THREE.MeshBasicMaterial({ map: a.map, color: /glow/i.test(a.name) ? 0xff9a3c : 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }); m.name = a.name;
        m.onBeforeCompile = function(sh){
          sh.uniforms.uChama = CHAMA;
          sh.fragmentShader = 'uniform float uChama;\n' + sh.fragmentShader.replace('#include <map_fragment>', [
            '#ifdef USE_MAP',
            '  vec2 uvC = vMapUv; float alto = clamp(1.0 - fract(uvC.y), 0.0, 1.0);',
            '  uvC.x += (sin(uvC.y * 17.0 + uChama * 11.0) * 0.045 + sin(uvC.y * 31.0 - uChama * 17.0) * 0.022) * alto;',
            '  uvC.y += sin(uvC.x * 13.0 + uChama * 9.0) * 0.028 * alto;',
            '  diffuseColor *= texture2D(map, uvC);',
            '  diffuseColor.rgb *= 0.9 + 0.1 * sin(uChama * 13.0) + 0.06 * sin(uChama * 29.0);',
            '#endif'].join('\n'));
        };
        m.customProgramCacheKey = function(){ return 'chama-l2'; };
        feitas.set(a, m);
      }
      o.material = m; o.renderOrder = 4; o.onBeforeRender = function(){ CHAMA.value = (performance.now() % 100000) / 1000; };
    });
  }
  function carrega(M){
    M.estado = 1; var tk = ++M.tok, base = 'assets/maps/' + M.C.pasta + '/';
    baixa(M).then(function(B){
      if(!B || M.tok !== tk || M.estado !== 1){ if(!B && M.tok === tk) M.estado = 0; return; }
      var j = B.j; M.G = { n: j.n, cel: j.celula, x0: j.x0, y0: j.y0, hs: j.altura_escala, ls: j.livre_escala, base: 4 * (j.n * j.n + 1), stride: j.bytes_por_camada || 3 };
      M.offs = new Uint32Array(B.bin, 0, j.n * j.n + 1); M.dv = new DataView(B.bin);
      var t0 = performance.now();
      new THREE.GLTFLoader().parse(B.glb, base, function(g){
        B.glb = null;                                                                     /* bytes do GLB nao precisam mais ficar na memoria */
        if(M.tok !== tk || M.estado !== 1){ libera(g.scene); return; }
        lg(M, 'leu o GLB em ' + Math.round(performance.now() - t0) + ' ms');
        try { chamas(g.scene); } catch(e){ console.warn('[chamas]', e); }
        var fila = [], vistos = new Map(), dup = 0, tot = 0, lamb = new Map();
        g.scene.traverse(function(o){ if(o.isMesh){ o.castShadow = false; o.receiveShadow = !opt.baixa; o.visible = false; (Array.isArray(o.material) ? o.material : [o.material]).forEach(function(m){ m.side = THREE.DoubleSide; }); o.userData.pi = [fila.length]; fila.push(o);      /* [oclusao] numero da peca no GLB: a tabela de visibilidade (js/oclusao.js) usa */
          /* o three cria UMA textura por referencia do GLB (mesma imagem usada em varios materiais = varias subidas para a placa); junta as repetidas */
          if(opt.baixa && !Array.isArray(o.material) && o.material.isMeshStandardMaterial){      /* celular basico: Lambert (sem metal/rugosidade/normal), uma copia por material original */
            var mo = o.material, L = lamb.get(mo); if(!L){ L = new THREE.MeshLambertMaterial({ map: mo.map, color: mo.color, side: mo.side, transparent: mo.transparent, opacity: mo.opacity, alphaTest: mo.alphaTest, depthWrite: mo.depthWrite, emissive: mo.emissive, emissiveMap: mo.emissiveMap, emissiveIntensity: mo.emissiveIntensity, fog: mo.fog, vertexColors: mo.vertexColors }); L.userData.lamb = 1; L.name = mo.name;      /* [chao-dion] o nome identifica o chao (SoloDetalhe) */ lamb.set(mo, L); } o.material = L; }
          (Array.isArray(o.material) ? o.material : [o.material]).forEach(function(m){ MAPS_TEX.forEach(function(k){
            var t = m[k]; if(!t || !t.isTexture) return; tot++; var im = t.image || (t.source && t.source.data); if(!im) return; var L = vistos.get(im); if(!L){ vistos.set(im, [t]); return; }
            for(var q = 0; q < L.length; q++){ var u = L[q]; if(u === t){ dup++; return; } if(u.wrapS === t.wrapS && u.wrapT === t.wrapT && u.flipY === t.flipY && u.minFilter === t.minFilter && u.magFilter === t.magFilter && u.colorSpace === t.colorSpace && u.offset.equals(t.offset) && u.repeat.equals(t.repeat) && u.rotation === t.rotation){ m[k] = u; dup++; return; } }
            L.push(t); }); });
        } });
        lg(M, 'texturas: ' + tot + ' referencias, ' + dup + ' repetidas juntadas');
        if(B.vento) try { lg(M, 'vento: ' + GramaDion.vento(THREE, g, B.vento) + ' pecas balancam'); B.vento = null; } catch(e){ console.warn('[vento-dion]', e); }      /* [grama-dion] antes da fusao */
        var n0 = fila.length, tF = performance.now(); try{ if(!window.__MV_SEM_FUSAO) fila = funde(fila, g.scene); }catch(e){ console.warn('[mapa-vivo] fusao', e); } lg(M, 'pecas: ' + n0 + ' -> ' + fila.length + ' (chamadas de desenho) em ' + Math.round(performance.now() - tF) + ' ms');
        if(window.SoloDetalhe) fila.forEach(function(o){ (Array.isArray(o.material) ? o.material : [o.material]).forEach(function(m){ SoloDetalhe.seTerreno(THREE, m, { baixa: opt.baixa }); }); });   /* [solo-detalhe] chao do mapa nitido de perto (antes do preparo de shaders abaixo) */
        if(window.IsoFuro) fila.forEach(function(o){ (Array.isArray(o.material) ? o.material : [o.material]).forEach(function(m){ IsoFuro.mat(m); }); });      /* [iso] furo em volta do personagem; so vale na camera isometrica */
        var gr = new THREE.Group(); gr.add(g.scene); gr.position.set(M.X.x, M.X.y, M.X.z); gr.rotation.y = M.X.r; gr.name = 'MAPA_' + M.id;
        if(window.SombraSol) SombraSol.mapa(gr);      /* [sombra] quem projeta e quem recebe */
        scene.add(gr); gr.updateMatrixWorld(true); gr.traverse(function(o){ o.matrixAutoUpdate = false; });
        if(window.PlacasDion && M.id === 'dion') try { lg(M, 'placas acesas: ' + PlacasDion.liga(THREE, gr, { baixa: opt.baixa })); } catch(e){ console.warn('[placas]', e); }      /* [placas] antes do preparo de shaders */
        var c = new THREE.Vector3();
        fila.forEach(function(o){ var gm = o.geometry; if(!gm.boundingSphere) gm.computeBoundingSphere(); c.copy(gm.boundingSphere.center); o.localToWorld(c); o.userData.mvx = c.x; o.userData.mvz = c.z; o.userData.mvr = gm.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(); o.userData.mvtri = (gm.index ? gm.index.count : (gm.attributes.position ? gm.attributes.position.count : 0)) / 3; });
        M.grupo = gr; M.fila = fila; M.tri0 = fila.length; M.tSubir = performance.now(); ordena(M, V.px, V.pz);
        /* [preparo] 16/11/2026 REGRA: shaders do mapa compilam AGORA (ainda longe, pecas escondidas), nao quando cada peca entra na tela. Texturas continuam subindo aos poucos em sobe(). */
        if(opt.preparar){ M.prep = true; var tp = performance.now(); Promise.resolve(opt.preparar(gr, true)).then(function(){ M.prep = false; lg(M, 'shaders prontos em ' + Math.round(performance.now() - tp) + ' ms'); }, function(){ M.prep = false; }); }
      }, function(e){ console.warn('[mapa-vivo] ' + M.id, e); M.estado = 0; M.erroT = performance.now(); });
    });
  }
  function dSup(o, x, z){ var u = o.userData; return Math.max(0, Math.hypot(u.mvx - x, u.mvz - z) - (u.mvr || 0)); }      /* distancia ate a SUPERFICIE da esfera da peca: o chao grande embaixo do jogador conta como perto */
  function ordena(M, x, z){ M.tOrd = performance.now(); M.xOrd = x; M.zOrd = z; M.fila.sort(function(a, b){ return dSup(b, x, z) - dSup(a, x, z); }); }   /* o ultimo da fila e o mais perto */
  var MAPS_TEX = ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'lightMap', 'alphaMap'];
  function sobe(M){
    var f = M.fila; if(!f || !f.length || M.prep) return;                                         /* [preparo] espera os shaders */
    if(Math.hypot(V.px - M.xOrd, V.pz - M.zOrd) > 60) ordena(M, V.px, V.pz);                      /* o jogador andou: refaz a ordem */
    var t0 = performance.now(), orc = opt.baixa ? 2.5 : 5, rd = opt.renderer, n = 0;
    while(f.length && (n === 0 || performance.now() - t0 < orc)){                              /* orcamento de TEMPO por quadro (pelo menos 1 peca) */
      var o = f[f.length - 1], mats = Array.isArray(o.material) ? o.material : [o.material];
      if(rd && rd.initTexture) mats.forEach(function(m){ MAPS_TEX.forEach(function(k){ var t = m[k]; if(t && t.isTexture && !t.userData._mv){ t.userData._mv = 1; rd.initTexture(t); } }); });
      f.pop(); o.visible = true; n++;
    }
    if(!M.usavel && (!f.length || dSup(f[f.length - 1], V.px, V.pz) > 90)){ M.usavel = true; lg(M, 'entorno pronto (a ' + Math.round(performance.now() - M.tSubir) + ' ms, faltam ' + f.length + ' pecas longe)'); }
    if(!f.length){ M.fila = null; M.estado = 2; lg(M, 'pronto: ' + M.tri0 + ' pecas subiram em ' + Math.round(performance.now() - M.tSubir) + ' ms'); }
  }
  function libera(o){
    o.traverse(function(n){ if(n.geometry) n.geometry.dispose(); if(n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach(function(m){ for(var k in m){ if(m[k] && m[k].isTexture) m[k].dispose(); } m.dispose(); }); });
  }
  function solta(M){
    M.tok++; if(M.grupo){ scene.remove(M.grupo); libera(M.grupo); M.grupo = null; }
    M.G = null; M.offs = null; M.dv = null; M.estado = 0; M.usavel = false; M.fila = null; M.bytes = null; M.bpend = null;
  }
  V.init = function(T, sc, o){
    THREE = T; scene = sc; opt = o || {}; var D = window.MundoCampo && MundoCampo.dados; if(!D || !D.mapas) return false;
    Object.keys(CFG).forEach(function(id){
      var C = CFG[id], P = D.mapas[id] || (C.fixo && { pos: C.fixo.pos, rotY: C.fixo.rotY }); if(!P) return;
      var M = V.mapas[id] = { id: id, C: C, estado: 0, tok: 0, pts: [], dReg: 1e9, X: { x: P.pos[0], y: P.pos[1], z: P.pos[2], r: P.rotY, c: Math.cos(P.rotY), s: Math.sin(P.rotY) } };
      M.centro = mundo(M, C.spawn[0], C.spawn[1]);
    });
    /* pontos de amostra da regiao de cada mapa (a cada 12 m) para medir a distancia ate a borda dela */
    var porReg = {}; for(var id in CFG) porReg[CFG[id].regiao] = id;
    Object.keys(CFG).forEach(function(id){ var C = CFG[id], M = V.mapas[id]; if(!C.fixo || !M) return;      /* mapa fora da grade do mundo: pontos de amostra = o proprio retangulo dele */
      for(var lx = C.fixo.x0; lx <= C.fixo.x1; lx += 12) for(var lz = C.fixo.z0; lz <= C.fixo.z1; lz += 12){ var w = mundo(M, lx, lz); M.pts.push(w[0], w[1]); } });
    for(var x = D.x0; x < D.x0 + D.nx * D.passo; x += 12) for(var z = D.z0; z < D.z0 + D.nz * D.passo; z += 12){ var r = MundoCampo.regiao(x, z); if(r >= 1 && r <= 3 && V.mapas[porReg[r]]) V.mapas[porReg[r]].pts.push(x, z); }
    V.on = true; return true;
  };
  V.px = 0; V.pz = 0; var tReg = 0;
  /* baixa os bytes de longe (PRE), le o GLB perto (PERTO), solta longe; um mapa por vez na memoria da placa */
  V.tick = function(x, z){
    if(!V.on) return; V.px = x; V.pz = z;
    var pre = opt.baixa ? 300 : 450, perto = opt.baixa ? 130 : 200, longe = perto + 160, now = performance.now(), fora = Math.hypot(x, z) > 90, ocupado = false, id;
    if(now - tReg > 400){ tReg = now;
      for(id in V.mapas){ var Mm = V.mapas[id]; if(Mm.mantem && Mm.dReg < 60) Mm.mantem = false; }      /* o jogador chegou: dali em diante vale a regra normal */
      for(id in V.mapas){ var M0 = V.mapas[id], P = M0.pts, md = 1e18; for(var k = 0; k < P.length; k += 2){ var dd = (P[k] - x) * (P[k] - x) + (P[k + 1] - z) * (P[k + 1] - z); if(dd < md) md = dd; } M0.dReg = Math.sqrt(md); }
    }
    for(id in V.mapas){ var Mq = V.mapas[id]; if(Mq.estado === 1) ocupado = true; if(Mq.fila) sobe(Mq); }
    for(id in V.mapas){
      var M = V.mapas[id], d = M.dReg;
      if(M.estado === 0 && fora && d < perto && !ocupado && !(M.erroT && now - M.erroT < 15000)){
        if(opt.baixa) for(var o in V.mapas) if(o !== id && V.mapas[o].estado !== 0 && V.mapas[o].dReg > 40) solta(V.mapas[o]);      /* celular basico: um mapa so na memoria da placa */
        carrega(M); ocupado = true; }
      else if(M.estado === 0 && fora && d < pre && !M.bytes && !M.bpend && !(M.erroT && now - M.erroT < 15000)){ var baixando = false; for(var q in V.mapas) if(V.mapas[q].bpend) baixando = true; if(!baixando) baixa(M); }
      else if(M.estado === 2 && d > longe && !M.mantem) solta(M);
      else if(M.estado === 1 && d > longe + 100 && !M.mantem) solta(M);                         /* o carregamento em curso e descartado */
      else if(M.estado === 0 && M.bytes && d > pre + 150) M.bytes = null;           /* afastou-se: larga os bytes baixados */
    }
  };
  /* [dion] carrega um mapa agora, sem esperar o jogador chegar perto (a cidade-base: o jogador nasce nela); fica na memoria ate o jogador entrar nela */
  V.precarrega = function(id){ var M = V.mapas[id]; if(!M) return false; M.mantem = true; if(M.estado === 0) carrega(M); return true; };
  V.info = function(){ var o = {}; for(var id in V.mapas){ var M = V.mapas[id]; o[id] = { estado: M.estado, bytes: !!M.bytes, baixando: !!M.bpend, fila: M.fila ? M.fila.length : 0, usavel: !!M.usavel, dReg: Math.round(M.dReg) }; } return o; };
  V.pronto = function(id){ var M = V.mapas[id]; return !!(M && (M.estado === 2 || M.usavel)); };
  V.pisos = function(id, x, z){ var M = V.mapas[id]; if(!M || !M.G) return []; var l = local(M, x, z), c = celula(M, l[0], l[1]); return (camadas(M, c[0], c[1]) || []).map(function(q){ return q.h + M.X.y; }).filter(function(h){ return h > M.C.chaoMin + M.X.y + .3; }); };      /* [oclusao] alturas dos pisos no ponto */
  V.porRegiao = function(r){ for(var id in CFG) if(CFG[id].regiao === r) return id; return null; };
  function foraDaRegiao(M, x, z){ if(M.C.fixo) return false; return !!(window.MundoCampo && MundoCampo.pronto && MundoCampo.regiao(x, z) !== M.C.regiao && MundoCampo.anda(x, z)); }
  V.chao = function(x, z, y){
    var best = null;
    for(var id in V.mapas){
      var M = V.mapas[id]; if(M.estado !== 2 && !M.usavel) continue;
      if(foraDaRegiao(M, x, z)) continue;
      var l = local(M, x, z), yy = (y === undefined ? 1e4 : y) - M.X.y, h = chaoLocal(M, l[0], l[1], yy);
      if(h === null && y !== undefined) h = chaoProx(M, l[0], l[1], yy).h;                /* [emenda] chao do mapa um pouco acima/abaixo do terreno */
      if(h !== null){ h += M.X.y; if(best === null || (y !== undefined ? Math.abs(h - y) < Math.abs(best - y) : h > best)) best = h; }
    }
    return best;
  };
  /* movimento do jogador de (x0,z0) para (x1,z1) na altura y: so vale quando o destino tem chao de um mapa carregado */
  V.bloq = function(x0, z0, x1, z1, y){
    if(window.PortoesDion && PortoesDion.bloq(x0, z0, x1, z1, y)){ V.motivo = 'portao'; return true; }      /* [portoes-dion] portao fechado do castelo/fortaleza */
    for(var id in V.mapas){
      var M = V.mapas[id]; if(M.estado !== 2 && !M.usavel) continue;
      if(foraDaRegiao(M, x1, z1)) continue;                /* [borda] 13/11: o walkgrid passa da regiao do mapa; no campo em volta vale o terreno (era parede invisivel) */
      var b = local(M, x1, z1), yl = y - M.X.y, h = chaoLocal(M, b[0], b[1], yl);
      if(h === null){ var cp = chaoProx(M, b[0], b[1], yl); h = cp.h; if(h === null){ if(cp.acima && MundoCampo.regiao(x1, z1) === M.C.regiao){ V.motivo = 'estrutura'; return true; } continue; } }      /* [emenda] so chao do mapa longe demais: nao deixa andar enterrado */
      if(Math.abs(h - yl) > TOL) continue;
      var a = local(M, x0, z0), yr = Math.min(Math.max(yl, h - PASSO), h + PASSO);
      V.motivo = 'parede';
      return !(livre(M, b[0], b[1], h) && !cruza(M, a[0], a[1], b[0], b[1], yr));
    }
    return null;
  };
  /* [camera] 03/12/2026 (dono: "quando eu abaixo a camera ... vejo por baixo do chao" / "dentro de uma casa vejo textura por tras da textura"):
     a camera vai da cabeca do personagem (p) ate onde quer ficar (c); anda pelo segmento em passos de 0,3 m na grade de chao do mapa e para antes do primeiro
     ponto proibido: dentro do chao, dentro do teto/laje de cima, ou atravessando parede (aresta bloqueada) abaixo do teto. Devolve a fracao livre 0..1
     (1 = nada no caminho) ou null quando a cabeca nao esta num mapa carregado. So le a grade (barato, serve no celular); nao mexe em mira nem colisao. */
  var CAM_PASSO = .3, CAM_PISO = .3, CAM_TETO = 1.0, CAM_ABERTO = 20, CAM_MURO = 2.6, CAM_PORTA = 2.4;
  function camLivre(M, x, z, y, ant, yAnt){
    var c = celula(M, x, z), L = camadas(M, c[0], c[1]); if(!L || !L.length) return false;
    var q = null; for(var i = 0; i < L.length; i++){ if(L[i].h < M.C.chaoMin + .3) continue; if(L[i].h <= y + .2 && (q === null || L[i].h > q.h)) q = L[i]; }
    if(!q) return false;                                                                 /* abaixo de todo chao = dentro da terra */
    if(y < q.h + CAM_PISO) return false;                                                 /* dentro do piso */
    var teto = q.l < CAM_ABERTO;                                                         /* ha laje/teto em cima desta camada */
    if(teto && y > q.h + q.l - CAM_TETO) return false;                                   /* dentro do teto */
    if(ant && (ant[0] !== c[0] || ant[1] !== c[1]) && (teto || y < q.h + CAM_MURO)){      /* parede: so abaixo do teto (ou de um muro baixo, ao ar livre) */
      var a = ant, b = c;
      if(a[0] !== b[0]){ var r = camadaDe(M, Math.min(a[0], b[0]), a[1], q.h + .5); if(r && (r.m & 1)) return false; }
      if(a[1] !== b[1]){ var r2 = camadaDe(M, a[0], Math.min(a[1], b[1]), q.h + .5); if(r2 && (r2.m & 2)) return false; }
    }
    /* porta/janela: a grade so sabe que ali passa gente; acima da altura da porta e fachada. Mudar de 'dentro' (com teto) para 'fora' (ou o contrario) so por baixo dela */
    /* (o teto muda de altura na fachada: interior 7,4 m, alpendre 13,5 m, ceu aberto) */
    var tAbs = teto ? q.h + q.l : 1e4;
    if(ant && ant.tAbs !== undefined && Math.abs(ant.tAbs - tAbs) > 3 && y > Math.min(q.h, ant.h) + CAM_PORTA) return false;
    c.tAbs = tAbs; c.h = q.h;
    return c;
  }
  V.camera = function(px, py, pz, cx, cy, cz){
    for(var id in V.mapas){
      var M = V.mapas[id]; if(M.estado !== 2 && !M.usavel) continue;
      if(foraDaRegiao(M, px, pz)) continue;
      var A = local(M, px, pz), B = local(M, cx, cz), ya = py - M.X.y, yb = cy - M.X.y;
      var ini = camLivre(M, A[0], A[1], ya, null, ya); if(!ini) continue;               /* a cabeca nao esta neste mapa */
      var dx = B[0] - A[0], dz = B[1] - A[1], dy = yb - ya, d = Math.sqrt(dx * dx + dz * dz + dy * dy), n = Math.max(1, Math.ceil(d / CAM_PASSO)), ant = ini, yAnt = ya;
      for(var k = 1; k <= n; k++){
        var t = k / n, x = A[0] + dx * t, z = A[1] + dz * t, y = ya + dy * t, c = camLivre(M, x, z, y, ant, yAnt);
        if(!c) return Math.max(0, (k - 1) / n - .25 / Math.max(d, .01));                 /* para 25 cm antes do obstaculo */
        ant = c; yAnt = y;
      }
      return 1;
    }
    return null;
  };
  V.spawn = function(id){ var M = V.mapas[id]; if(!M) return null; var p = mundo(M, M.C.spawn[0], M.C.spawn[1]); return [p[0], p[1], M.C.spawn[2] + M.X.y]; };
  V.estado = function(){ var o = {}; for(var id in V.mapas) o[id] = V.mapas[id].estado; return o; };
  return V;
})();
