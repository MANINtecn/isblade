/* L2FX: toca os EFEITOS NATIVOS do Lineage 2 (emissores do Unreal 2 lidos do lineageeffect.u do cliente; dono 28/11/2026: visual igual ao L2).
   Dados: data/fx_l2.json (gerado por tools/classes_l2/exportar_fx_l2.py) = { efeito: [emissor, ...] }, texturas e malhas em assets/fx/l2/.
   Reproduz as propriedades do Unreal 2 (UT2004/L2): SpriteEmitter e MeshEmitter - quantidade, ritmo, vida, atraso, posicao (caixa/esfera/polar),
   velocidade (inclusive a partir do centro), gravidade, perda de velocidade, giro, revolucao, cor no tempo, multiplicador de cor, opacidade,
   fade in/out, tamanho no tempo, quadros da textura, estilo de desenho (aditivo, alfa), direcao (alinhado a velocidade / plano) e sistema de coordenadas.
   Unidades: 1 unidade do L2 = 0,05 do jogo (humano do L2 ~45 uu = 2,25 m). Eixos: Unreal (X frente, Y direita, Z cima) -> jogo (frente, cima, lado).
   Uso: L2FX.init(THREE, cena); L2FX.tick(dt) todo quadro;
        var h = L2FX.toca('el_hydro_blast_ta', {x, y, z, face, escala, segue: object3D, dura: s});  h.para();  h.solta()  */
(function(){
  var F = window.L2FX = { pronto: false };
  var T, cena, DB = null, TEXEXT = {}, TX = {}, MALHA = {}, vivos = [], K = 0.05, GEO = null;
  function leve(){ return !!(window.QUAL && (QUAL.nivel === 'baixa' || QUAL.touch)); }
  F.init = function(THREE_, cena_){
    if(T) return; T = THREE_; cena = cena_;
    fetch('data/fx_l2.json?v=12').then(function(r){ return r.json(); }).then(function(j){ DB = j; TEXEXT = j._tex || {}; refina(DB); F.pronto = true; try{ F.aquece(); }catch(e){ console.warn('L2FX aquece', e); } }).catch(function(e){ console.warn('L2FX: sem data/fx_l2.json', e); });
  };
  /* ACABAMENTO sobre o efeito nativo (refinar, nao substituir): o emissor do L2 fica, so muda o que fica estranho no nosso voo (mais lento que o FlyingTime do L2).
     Hurricane (dono 02/12/2026: "deveria ser melhor visivelmente do que o Twister"): os aneis FlowIn nasciam inclinados ao acaso e ficavam para tras
     encolhendo 4 s (elipses gigantes); agora ficam deitados, presos ao redemoinho e se fechando sem parar (puxam o ar para dentro), e ganha o rastro de
     vento do Twister maior (o Hurricane e o Twister evoluido). */
  function refina(D){
    /* Soulshot no alvo (soulshot.int do cliente): Atk = _c, critico = AtkCr = _e. O critico so chega do servidor depois do golpe, entao _x = so as pecas que o critico soma por cima do _c [30/12/2026] */
    for(var gs = 505; gs <= 510; gs++) if(D['e_u' + gs + '_e']) D['e_u' + gs + '_x'] = D['e_u' + gs + '_e'].filter(function(E){ return E.Texture && /^fx_m_t(1021|0105|0085)$/.test(E.Texture.ref); });
    if(D.m_u003_c) D.m_u003_c[0].UseColorScale = false;      /* [corpo 24/12/2026] morcego do Corpse Life Drain: no cliente a escala de cor (alfa 0) vem desligada; aplicada, ele sumia */
    /* seta-guia das missoes (Canvas.DrawQuestArrow: e_u088_a guia, e_u088_b chegada): regras do Unreal que as skills nao usam aqui -> so nestes dois.
       malha com o material dela, opaca (o alfa da textura e mascara de brilho) e sem a cor da particula (UseParticleColor desligado); giro Y = pitch e Z = roll; VelocityScale (sobe e desce) */
    ['e_u088_a', 'e_u088_b'].forEach(function(n){ (D[n] || []).forEach(function(E){ E._ue = true; if(E.classe === 'MeshEmitter' && E.UseMeshBlendMode !== false){ E._opaca = true; delete E.ColorMultiplierRange; } }); });
    Object.keys(D).forEach(function(n){ (Array.isArray(D[n]) ? D[n] : []).forEach(function(E){ if(E.classe === 'MeshEmitter' || E.classe === 'VertMeshEmitter') E._ue = true; }); });      /* giro das malhas nos eixos do Unreal (Z = roll, em torno da linha do voo; X = yaw; Y = pitch) em TODOS os efeitos: antes Y e Z estavam trocados e a peca tombava [dono 23/12/2026: 'fiel ao L2'] */
    (D.e_u004_a || []).forEach(function(E){ var s = E.SizeScale; if(s && s.length && s[0].RelativeTime > 0) s.unshift({ RelativeTime: 0, RelativeSize: 1 }); });      /* subir de nivel: no Unreal o tamanho parte de 1 ate a primeira chave (o anel abre de dentro para fora) */
    /* nevoa do chao = os fiapos nativos do envenenado (a_u000_a) espalhados + a fumaca cheia do L2 (textura fx_m_t1002, a do Hate/Eruption) no mesmo roxo. No corpo: o nativo mais um pouco dessa fumaca, para aparecer no nosso voo de camera */
    if(D.a_u000_a){ var fx = function(p){ return Object.assign(JSON.parse(JSON.stringify(D.a_u000_a[0])), p); }, mm = function(a, b){ return { X: { Min: a, Max: b }, Y: { Min: a, Max: b }, Z: { Min: a, Max: b } }; };
      var chao = { _disco: true, RespawnDeadParticles: true, StartLocationShape: 2, StartLocationRange: null, VelocityLossRange: null, Acceleration: [0, 0, 0] }, fum = { Texture: { ref: 'fx_m_t1002', tipo: 'Texture' }, TextureUSubdivisions: 2, TextureVSubdivisions: 4, SubdivisionEnd: 7, UseRandomSubdivision: true,
        ColorScale: [{ RelativeTime: 0, Color: [.62, .30, .72, 1] }, { RelativeTime: 1, Color: [.42, .20, .55, 1] }] };
      D.area_veneno = [
        fx(Object.assign({ Name: 'Bruma', MaxParticles: 34, InitialParticlesPerSecond: 16, LifetimeRange: { Min: 2.6, Max: 4 }, StartLocationPolarRange: { X: { Min: 0, Max: 360 }, Y: { Min: 90, Max: 90 }, Z: { Min: 0, Max: 78 } }, StartLocationOffset: [0, 0, 12], StartVelocityRange: { X: { Min: -6, Max: 6 }, Y: { Min: -6, Max: 6 }, Z: { Min: 1, Max: 6 } },
          StartSizeRange: mm(20, 28), SizeScale: [{ RelativeTime: 0, RelativeSize: 1 }, { RelativeTime: 1, RelativeSize: 1.7 }], SpinsPerSecondRange: { X: { Min: .01, Max: .05 } }, FadeInEndTime: .7, FadeOutStartTime: 1.5, Opacity: .8 }, chao, fum)),
        fx(Object.assign({ Name: 'Fiapos', MaxParticles: 30, InitialParticlesPerSecond: 14, LifetimeRange: { Min: 1.8, Max: 3 }, StartLocationPolarRange: { X: { Min: 0, Max: 360 }, Y: { Min: 90, Max: 90 }, Z: { Min: 0, Max: 84 } }, StartLocationOffset: [0, 0, 14], StartVelocityRange: { X: { Min: -8, Max: 8 }, Y: { Min: -8, Max: 8 }, Z: { Min: 6, Max: 16 } },
          StartSizeRange: mm(9, 13), SizeScale: [{ RelativeTime: 0, RelativeSize: 1.2 }, { RelativeTime: 1, RelativeSize: 2.4 }], ColorScale: [{ RelativeTime: 0, Color: [.85, .5, .95, 1] }, { RelativeTime: 1, Color: [.6, .35, .75, 1] }], FadeInEndTime: .4, FadeOutStartTime: 1, Opacity: 1 }, chao)) ];
      D.corpo_veneno = [D.a_u000_a[0], fx(Object.assign({ Name: 'Bruma', MaxParticles: 6, InitialParticlesPerSecond: 8, LifetimeRange: { Min: 1.1, Max: 1.6 }, StartLocationRange: { X: { Min: -9, Max: 9 }, Y: { Min: -9, Max: 9 }, Z: { Min: -8, Max: 10 } }, StartVelocityRange: { X: { Min: -6, Max: 6 }, Y: { Min: -6, Max: 6 }, Z: { Min: 6, Max: 14 } }, VelocityLossRange: null, Acceleration: [0, 0, 0],
        StartSizeRange: mm(13, 18), SizeScale: [{ RelativeTime: 0, RelativeSize: 1 }, { RelativeTime: 1, RelativeSize: 1.6 }], FadeInEndTime: .3, FadeOutStartTime: .6, Opacity: .75 }, fum))]; }
    /* Ice Bolt: no arquivo do L2 o gelo nasce 1 s depois do comeco do efeito e quebra aos 3 s. Aqui o efeito so comeca no acerto, entao tudo anda 1 s para a frente: acertou = congelou, quebra 2 s depois [24/12/2026] */
    (D.el_ice_bolt_ta || []).forEach(function(E){ var d = E.InitialDelayRange; if(d) E.InitialDelayRange = { Min: Math.max(0, d.Min - 1), Max: Math.max(0, d.Max - 1) }; });
    var h = D.el_hurricane_fl, tw = D.el_twister_fl; if(!h) return;
    h.forEach(function(E){
      if(E.Name === 'FlowIn'){ E.StartVelocityRange = { X: { Min: 0, Max: 0 }, Y: { Min: 0, Max: 0 }, Z: { Min: -0.08, Max: -0.08 } }; E.RespawnDeadParticles = true; E.AutomaticInitialSpawning = true;
        E.CoordinateSystem = 1; E.LifetimeRange = { Min: 0.55, Max: 0.7 }; E.SizeScale = [{ RelativeTime: 0, RelativeSize: 1 }, { RelativeTime: 1, RelativeSize: 0.15 }];
        E.ColorScale = [{ RelativeTime: 0, Color: [1, 1, 1, 0] }, { RelativeTime: 0.25, Color: [1, 1, 1, 1] }, { RelativeTime: 1, Color: [1, 1, 1, 0] }]; }
      if(E.Name === 'Wind') E.Opacity = 1;
    });
    if(tw && !h.some(function(E){ return E.Name === 'Smog'; })){ var s = tw.filter(function(E){ return E.Name === 'Smog'; })[0];
      if(s){ s = JSON.parse(JSON.stringify(s)); s.StartSizeRange = { X: { Min: 24, Max: 24 }, Y: { Min: 90, Max: 90 }, Z: { Min: 90, Max: 90 } }; s.Opacity = 0.75; s.ColorMultiplierRange = { X: { Min: 0.7, Max: 0.7 }, Y: { Min: 0.85, Max: 0.85 }, Z: { Min: 1, Max: 1 } }; h.push(s); } }
  }
  /* um material de cada tipo que nunca e descartado: sem ele o three.js apaga o shader quando o ultimo efeito some e recompila no proximo golpe (travadinha) [30/12/2026] */
  F.aquece = function(){ if(!T || F._quente) return; F._quente = 1; if(!GEO) GEO = new T.PlaneGeometry(1, 1); [1, 3, 5].forEach(function(ds){ var g = new T.InstancedBufferGeometry(); g.copy(GEO); g.instanceCount = 0;
      ['iP', 'iC', 'iS', 'iD'].forEach(function(k, i){ g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(i === 1 || i === 2 ? 4 : 3), i === 1 || i === 2 ? 4 : 3)); }); var m = new T.Mesh(g, matSprite({ DrawStyle: ds })); m.frustumCulled = false; cena.add(m); }); };
  F._vivos = function(){ return vivos; };      /* depuracao */
  /* true quando malhas e texturas do efeito ja baixaram (sem isto a peca opaca aparece preta no primeiro instante); a primeira chamada comeca a baixar */
  F.carregado = function(nome){
    if(!DB || !DB[nome]) return false; var ok = true, ve = function(n){ var t = tex(n); if(t && !(t.image && t.image.complete !== false && t.image.width)) ok = false; };
    DB[nome].forEach(function(E){ if(E.Texture) ve(E.Texture.ref); if(E.StaticMesh){ var m = MALHA[E.StaticMesh.ref]; if(!m){ malha(E.StaticMesh.ref, function(){}); ok = false; } else if(!m.pronta) ok = false; else (m.grupos || []).forEach(function(g){ if(g.tex) ve(g.tex); }); } });
    return ok;
  };
  F.tem = function(nome){ return !!(DB && DB[nome]); };
  function tex(n){
    if(!n) return null; if(TX[n]) return TX[n];
    var t = new T.TextureLoader().load('assets/fx/l2/' + n + '.' + (TEXEXT[n] || 'png') + '?v=1'); t.wrapS = t.wrapT = T.RepeatWrapping; if(T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    return (TX[n] = t);
  }
  function malha(n, cb){
    var m = MALHA[n]; if(m && m.pronta) return cb(m); if(m){ m.esp.push(cb); return; }
    m = MALHA[n] = { pronta: false, esp: [cb] };
    fetch('assets/fx/l2/' + n + '.json?v=1').then(function(r){ return r.json(); }).then(function(J){
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(J.p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(J.uv, 2));
      var idx = [], ini = 0; m.grupos = [];
      (J.g || []).forEach(function(q, k){ idx.push.apply(idx, q.i); g.addGroup(ini, q.i.length, k); ini += q.i.length; m.grupos.push(q); });
      g.setIndex(idx); g.computeBoundingSphere(); m.geo = g; m.pronta = true; m.esp.forEach(function(f){ f(m); }); m.esp = [];
    }).catch(function(){ m.pronta = true; m.geo = null; m.esp.forEach(function(f){ f(m); }); m.esp = []; });
  }
  var VM = {};
  function vmalha(n, cb){      /* malha animada por vertice (VertMesh .3d -> json {q: quadros, uv, i, tex}) */
    var m = VM[n]; if(m && m.pronta) return cb(m); if(m){ m.esp.push(cb); return; }
    m = VM[n] = { pronta: false, esp: [cb] };
    fetch('assets/fx/l2/vm_' + n + '.json?v=1').then(function(r){ return r.json(); }).then(function(J){ m.J = J; m.pronta = true; m.esp.forEach(function(f){ f(m); }); m.esp = []; })
      .catch(function(){ m.pronta = true; m.esp.forEach(function(f){ f(m); }); m.esp = []; });
  }
  /* ---------- utilidades do Unreal ---------- */
  function rr(r, d){ if(r == null) return d; if(typeof r === 'number') return r; var a = r.Min != null ? r.Min : d, b = r.Max != null ? r.Max : a; return a + (b - a) * Math.random(); }
  function rv(r){ r = r || {}; return [rr(r.X, 0), rr(r.Y, 0), rr(r.Z, 0)]; }
  function curva(L, u, campo, def){                       /* chaves [{RelativeTime, X}] */
    if(L && !Array.isArray(L)) L = [L];      /* lista com uma chave so vem como objeto */
    if(!L || !L.length) return def; L = L.filter(function(k){ return k && k[campo] != null; }); if(!L.length) return def; if(u <= (L[0].RelativeTime || 0)) return L[0][campo];
    for(var i = 1; i < L.length; i++){ var a = L[i - 1], b = L[i], ta = a.RelativeTime || 0, tb = b.RelativeTime || 0; if(u <= tb){ var k = (u - ta) / Math.max(1e-6, tb - ta); var va = a[campo], vb = b[campo];
      if(Array.isArray(va)) return va.map(function(x, j){ return x + (vb[j] - x) * k; }); return va + (vb - va) * k; } }
    return L[L.length - 1][campo];
  }
  function ue(v){ return [v[0] * K, v[2] * K, v[1] * K]; }            /* Unreal (X,Y,Z) -> jogo (x, y=cima, z) no espaco local do efeito */
  /* ---------- materiais ---------- */
  var VS = 'attribute vec3 iP; attribute vec4 iC; attribute vec4 iS; attribute vec3 iD; varying vec2 vUv; varying vec4 vC; varying float vF; uniform vec2 uSub; uniform float uDir; uniform vec3 uN;' +
    ' void main(){ vUv = uv; vC = iC; vF = iS.w; vec2 c = (uv - 0.5) * iS.xy; float s = sin(iS.z), co = cos(iS.z); c = vec2(c.x * co - c.y * s, c.x * s + c.y * co);' +
    '  if(uDir > 2.5){ vec3 n = (uDir < 3.5 && length(iD) > 1e-5) ? normalize(iD) : normalize(uN); vec3 a = abs(n.y) < 0.99 ? normalize(cross(n, vec3(0.0, 1.0, 0.0))) : vec3(1.0, 0.0, 0.0); vec3 b = cross(n, a); gl_Position = projectionMatrix * viewMatrix * vec4(iP + a * c.x + b * c.y, 1.0); return; }' +
    '  vec4 mv = viewMatrix * vec4(iP, 1.0);' +
    '  if(uDir > 0.5){ vec4 d = viewMatrix * vec4(iD, 0.0); vec2 dir = length(d.xy) > 1e-5 ? normalize(d.xy) : vec2(0.0, 1.0); vec2 lat = vec2(-dir.y, dir.x); mv.xy += lat * c.x + dir * c.y; }' +
    '  else mv.xy += c;' +
    '  gl_Position = projectionMatrix * mv; }';
  /* quadros da textura contados por COLUNA, como no Unreal [24/12/2026]: antes era por linha e quase toda skill mostrava o pedaco errado */
  /* [26/12/2026] o quase preto da textura (ate 0,055) nao soma luz: a borda do quadrado aparecia nos feixes */
  var FS = 'uniform sampler2D uTex; uniform vec2 uSub; uniform float uAlfa; uniform float uLum; varying vec2 vUv; varying vec4 vC; varying float vF;' +
    ' void main(){ vec2 uv = vUv; if(uSub.x * uSub.y > 1.0){ float f = floor(vF + 0.5); uv = vec2((floor(f / uSub.y) + vUv.x) / uSub.x, 1.0 - (mod(f, uSub.y) + (1.0 - vUv.y)) / uSub.y); }' +
    '  vec4 t = texture2D(uTex, uv); if(uLum > 0.5) t.a = max(t.r, max(t.g, t.b)); if(uAlfa > 0.5){ gl_FragColor = vec4(t.rgb * vC.rgb, t.a * vC.a); if(gl_FragColor.a < 0.01) discard; } else { gl_FragColor = vec4(max(t.rgb - 0.055, 0.0) * 1.058 * vC.rgb * vC.a, 1.0); } }';
  function estilo(ds){ ds = ds == null ? 3 : ds; return (ds === 1 || ds === 4 || ds === 0) ? 'alfa' : (ds === 5 || ds === 2) ? 'escurece' : 'soma'; }
  function matSprite(E){
    var st = estilo(E.DrawStyle), m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS.replace(/}\s*$/, st === 'escurece' ? '\n gl_FragColor.rgb = 1.0 - gl_FragColor.rgb;\n#include <colorspace_fragment>\n gl_FragColor.rgb = 1.0 - gl_FragColor.rgb;\n}' : st === 'soma' ? '}' : '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'), transparent: true, depthWrite: false, side: T.DoubleSide,      /* mesma cor na qualidade baixa (desenho direto na tela, sem o passo final) [24/12/2026: em todos os efeitos]. Luz somada vai sem converter: convertida, somava demais e estourava para branco */
      blending: st === 'alfa' ? T.NormalBlending : st === 'escurece' ? T.CustomBlending : T.AdditiveBlending, blendSrc: T.ZeroFactor, blendDst: T.OneMinusSrcColorFactor,      /* Darken do Unreal: fundo x (1 - cor) */
      uniforms: { uLum: { value: (E.Texture && TEXEXT[E.Texture.ref] === 'jpg') ? 1 : 0 }, uTex: { value: tex(E.Texture && E.Texture.ref) }, uSub: { value: new T.Vector2(E.TextureUSubdivisions || 1, E.TextureVSubdivisions || 1) }, uAlfa: { value: st === 'alfa' ? 1 : 0 },
        uDir: { value: E.UseDirectionAs || 0 }, uN: { value: new T.Vector3().fromArray(ue(E.ProjectionNormal || [0, 0, 1])) } } });
    return m;
  }
  /* ---------- emissor ---------- */
  function Emissor(E, ef){
    this.E = E; this.ef = ef; this.P = []; this.atraso = rr(E.InitialDelayRange, 0); this.t = 0; this.feitos = 0; this.acc = 0;
    var max = E.MaxParticles != null ? E.MaxParticles : 10; if(leve()) max = Math.max(1, Math.ceil(max * 0.6)); this.max = Math.max(1, Math.min(120, max));
    this.repete = E.RespawnDeadParticles !== false; this.vida0 = E.LifetimeRange || { Min: 4, Max: 4 };
    var vm = (rr(this.vida0, 4) + rr(this.vida0, 4)) / 2 || 1;
    this.ritmo = E.AutomaticInitialSpawning === false ? (E.InitialParticlesPerSecond || 0) : this.max / vm; if(E.AutomaticInitialSpawning === false && !this.ritmo) this.ritmo = 1e6;
    this.relativo = E.CoordinateSystem === 1 || E.CoordinateSystem === 4;
    /* efeito que VOA (ShotActions do skill.usk, preso ao projetil): no L2 o corpo do projetil acompanha o voo. Emissor que nasce de uma vez
       (max <= 4, sem repetir ou com rajada inicial) vai junto do projetil; so o que solta particulas sem parar (rastro) fica para tras no mundo. [02/12/2026 dono: skill que voa tem que voar] */
    if(ef.o.voa && !this.relativo && E.CoordinateSystem !== 2){ var mx0 = E.MaxParticles != null ? E.MaxParticles : 10; if(mx0 <= 4 || E.RespawnDeadParticles === false || E.AutomaticInitialSpawning === false) this.relativo = true; }
    if(ef.o.preso || ef.o.cola) this.relativo = true;      /* o cliente reposiciona o efeito a cada quadro */
    this.malha = E.classe === 'MeshEmitter';
    if(this.malha){ var self = this; this.objs = []; if(E.StaticMesh) malha(E.StaticMesh.ref, function(m){ self.mm = m; }); }
    else if(E.classe === 'VertMeshEmitter'){ var s2 = this; this.vmal = true; this.objs = []; if(E.VertexMesh) vmalha(E.VertexMesh.ref, function(m){ s2.vm = m.J; }); }
    else if(E.classe === 'SpriteEmitter' || E.classe === 'BeamEmitter'){ this.feixe = E.classe === 'BeamEmitter';
      var g = new T.InstancedBufferGeometry(); g.copy(GEO); g.instanceCount = 0;
      this.aP = new T.InstancedBufferAttribute(new Float32Array(this.max * 3), 3); this.aC = new T.InstancedBufferAttribute(new Float32Array(this.max * 4), 4);
      this.aS = new T.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.aD = new T.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
      [this.aP, this.aC, this.aS, this.aD].forEach(function(a){ a.setUsage(T.DynamicDrawUsage); });
      g.setAttribute('iP', this.aP); g.setAttribute('iC', this.aC); g.setAttribute('iS', this.aS); g.setAttribute('iD', this.aD);
      this.mesh = new T.Mesh(g, matSprite(E)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; cena.add(this.mesh);
      if(this.feixe) this.mesh.material.uniforms.uDir.value = 1;      /* feixe = sprite esticado do inicio ao fim, alinhado a direcao do feixe */
    } else this.inativo = true;                                 /* BeamEmitter: ainda nao */
  }
  Emissor.prototype.nasce = function(){
    var E = this.E, p = { t: 0, vida: Math.max(0.05, Math.min(rr(this.vida0, 4), this.ef.o.vmax ? this.ef.o.vmax - this.ef.t : 99)) }, loc;
    var sh = E.StartLocationShape || 0;
    if(sh === 2){ var pr = E.StartLocationPolarRange || {}, th = rr(pr.X, 0) * Math.PI / 180, ph = rr(pr.Y, 0) * Math.PI / 180, r = rr(pr.Z, 0);
      if(E._disco) r = Math.sqrt(Math.random()) * pr.Z.Max; loc = [r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph)]; }      /* posicao polar do Unreal: X = volta no chao, Y = inclinacao (90 = deitado). Antes trocadas: penas, bolhas e po saiam em pe [24/12/2026: em todos os efeitos] */
    else if(sh === 1){ var R = rr(E.SphereRadiusRange, 0), u = Math.random() * 2 - 1, a = Math.random() * 6.2832, s = Math.sqrt(1 - u * u); loc = [R * s * Math.cos(a), R * s * Math.sin(a), R * u]; }
    else loc = rv(E.StartLocationRange);
    var of = E.StartLocationOffset || [0, 0, 0]; var ul = [loc[0] + of[0], loc[1] + of[1], loc[2] + of[2]];
    var vel = rv(E.StartVelocityRange);
    if(E.GetVelocityDirectionFrom === 1 || E.GetVelocityDirectionFrom === 2){ var L = Math.hypot(loc[0], loc[1], loc[2]) || 1, mag = Math.hypot(vel[0], vel[1], vel[2]) || rr(E.StartVelocityRadialRange, 0), sg = E.GetVelocityDirectionFrom === 1 ? 1 : -1; vel = [loc[0] / L * mag * sg, loc[1] / L * mag * sg, loc[2] / L * mag * sg]; }
    p.l = ue(ul); p.v = ue(vel);
    if(!this.relativo){ var w = this.ef.paraMundo(p.l), wv = this.ef.dirMundo(p.v); p.l = w; p.v = wv; }
    p.perda = ue(rv(E.VelocityLossRange)).map(Math.abs);
    var szP = this.malha || this.vmal ? 1 : 100, sz = rv(E.StartSizeRange || { X: { Min: szP, Max: szP } });      /* [26/12/2026] malha sem tamanho no cliente = tamanho natural (saia 100x maior) */ if(E.UniformSize || !E.StartSizeRange || !E.StartSizeRange.Y) sz[1] = sz[2] = sz[0]; p.sz = sz;
    var cw = E.SpinCCWorCW ? E.SpinCCWorCW[0] : 0.5, dir = Math.random() < cw ? -1 : 1;
    p.r0 = rv(E.StartSpinRange).map(function(x){ return x * 6.2832; }); p.rs = rv(E.SpinsPerSecondRange).map(function(x, i){ return x * 6.2832 * (E._ue ? (Math.random() >= (E.SpinCCWorCW ? E.SpinCCWorCW[i] : 0.5) ? -1 : 1) : dir); });      /* _ue: sentido por eixo, so inverte quando o sorteio passa de SpinCCWorCW */
    p.cm = E.ColorMultiplierRange ? rv(E.ColorMultiplierRange) : [1, 1, 1];
    p.rev = E.UseRevolution ? rv(E.RevolutionsPerSecondRange) : null;
    var su = E.TextureUSubdivisions || 1, sv = E.TextureVSubdivisions || 1, s0 = E.SubdivisionStart || 0, s1 = E.SubdivisionEnd != null ? E.SubdivisionEnd : su * sv;
    p.sub = E.UseRandomSubdivision ? s0 + Math.floor(Math.random() * Math.max(1, s1 - s0)) : -1; p.s0 = s0; p.s1 = Math.max(s0 + 1, s1);
    if(this.feixe){ var bp = (E.BeamEndPoints && (Array.isArray(E.BeamEndPoints) ? E.BeamEndPoints[0] : E.BeamEndPoints)) || {}; var fo = ue(rv(bp.offset || { Z: { Min: -100, Max: -100 } })); p.fx = this.relativo ? fo : this.ef.dirMundo(fo); }
    this.P.push(p); this.feitos++;
  };
  Emissor.prototype.tick = function(dt, parando){
    if(this.inativo) return false; var E = this.E; this.t += dt;
    if(this.ef.o.preso){ if(this.mesh && !this.mesh.parent) cena.add(this.mesh); if(this.objs) this.objs.forEach(function(ob0){ if(!ob0.parent) cena.add(ob0); }); }      /* a varredura do aquecimento (RemoteVis.limpaAquecimento) tira da cena o que nasce perto do jogador nos primeiros 8 s */
    if(this.t >= this.atraso && !parando){
      if(this.repete || this.feitos < this.max){ this.acc += this.ritmo * dt; while(this.acc >= 1 && this.P.length < this.max && (this.repete || this.feitos < this.max)){ this.acc -= 1; this.nasce(); } if(this.acc > this.max) this.acc = 0; }
    }
    var acel = ue(E.Acceleration || [0, 0, 0]), self = this, vivosN = 0;
    if(!this.relativo && this.ef.yaw){ acel = this.ef.dirMundo(acel); }
    for(var i = this.P.length - 1; i >= 0; i--){
      var p = this.P[i]; p.t += dt; if(p.t >= p.vida){ this.P.splice(i, 1); continue; }
      p.v[0] += acel[0] * dt; p.v[1] += acel[1] * dt; p.v[2] += acel[2] * dt;
      if(p.perda){ p.v[0] -= p.v[0] * p.perda[0] * dt; p.v[1] -= p.v[1] * p.perda[1] * dt; p.v[2] -= p.v[2] * p.perda[2] * dt; }
      if(E.MaxAbsVelocity){ var mx = ue(E.MaxAbsVelocity).map(Math.abs); for(var j = 0; j < 3; j++) if(mx[j] > 0) p.v[j] = Math.max(-mx[j], Math.min(mx[j], p.v[j])); }
      var vs = E._ue && E.UseVelocityScale ? ue(curva(E.VelocityScale, (p.t / p.vida * ((E.VelocityScaleRepeats || 0) + 1)) % 1, 'RelativeVelocity', [1, 1, 1])) : null;
      if(vs){ p.l[0] += p.v[0] * vs[0] / K * dt; p.l[1] += p.v[1] * vs[1] / K * dt; p.l[2] += p.v[2] * vs[2] / K * dt; }
      else { p.l[0] += p.v[0] * dt; p.l[1] += p.v[1] * dt; p.l[2] += p.v[2] * dt; }
      if(p.rev && p.rev[2]){ var ang = p.rev[2] * 6.2832 * dt, c = Math.cos(ang), s = Math.sin(ang), x = p.l[0], z = p.l[2]; if(this.relativo){ p.l[0] = x * c - z * s; p.l[2] = x * s + z * c; } else { var o = this.ef.origem(); x -= o[0]; z -= o[2]; p.l[0] = o[0] + x * c - z * s; p.l[2] = o[2] + x * s + z * c; } }
    }
    var n = this.P.length;
    if(this.mesh){
      for(var k = 0; k < n; k++){ var q = this.P[k], u = q.t / q.vida, w = this.relativo ? this.ef.paraMundo(q.l) : q.l, cor = this.cor(q, u), tam = this.tam(q, u);
        if(this.feixe && q.fx){ var fxw = this.relativo ? this.ef.dirMundo(q.fx) : q.fx; w = [w[0] + fxw[0] / 2, w[1] + fxw[1] / 2, w[2] + fxw[2] / 2]; tam = [tam[0], Math.hypot(fxw[0], fxw[1], fxw[2]) / 2]; }
        this.aP.setXYZ(k, w[0], w[1], w[2]); this.aC.setXYZW(k, cor[0], cor[1], cor[2], cor[3]);
        var fr = q.sub >= 0 ? q.sub : (q.s0 + Math.min(q.s1 - q.s0 - 1, Math.floor(u * (q.s1 - q.s0))));
        this.aS.setXYZW(k, tam[0] * 2, tam[1] * 2, q.r0[0] + q.rs[0] * q.t, fr);
        var dv = this.feixe && q.fx ? (this.relativo ? this.ef.dirMundo(q.fx) : q.fx) : (this.relativo ? this.ef.dirMundo(q.v) : q.v); this.aD.setXYZ(k, dv[0], dv[1], dv[2]); }
      this.mesh.geometry.instanceCount = n; [this.aP, this.aC, this.aS, this.aD].forEach(function(a){ a.needsUpdate = true; });
    } else if(this.malha && this.mm && this.mm.geo){
      while(this.objs.length < n){ var mats = this.mm.grupos.map(function(gq){ var st = (self.E.UseMeshBlendMode && gq.bl === 0) ? 'alfa' : estilo(self.E.DrawStyle);
          if(st === 'alfa' && TEXEXT[gq.tex] === 'jpg') st = 'soma';      /* textura sem alfa: soma de luz */
          var mb = new T.MeshBasicMaterial({ map: tex(gq.tex), transparent: true, depthWrite: false, side: self.E.RenderTwoSided === false ? T.FrontSide : T.DoubleSide, blending: st === 'alfa' ? T.NormalBlending : st === 'escurece' ? T.CustomBlending : T.AdditiveBlending, alphaTest: st === 'alfa' && gq.op ? 0.02 : 0 });
          if(self.E._opaca){ mb.transparent = false; mb.depthWrite = true; mb.alphaTest = 0; mb.blending = T.NormalBlending; }
          if(st === 'escurece'){ mb.blendSrc = T.ZeroFactor; mb.blendDst = T.OneMinusSrcColorFactor; }      /* Darken do Unreal (DrawStyle 5) tambem nas malhas: o redemoinho do Prominence escurece o fundo */
          if(st === 'soma' && !self.E._opaca){ mb.toneMapped = false; mb.onBeforeCompile = function(s){ s.fragmentShader = s.fragmentShader.replace('#include <colorspace_fragment>', ''); }; mb.customProgramCacheKey = function(){ return 'l2soma'; }; }      /* luz somada na qualidade baixa: mesma forca da alta */
          return mb; });
        var ob = new T.Mesh(this.mm.geo, mats.length ? mats : new T.MeshBasicMaterial()); ob.frustumCulled = false; ob.renderOrder = 6; cena.add(ob); this.objs.push(ob); }
      for(var m = 0; m < this.objs.length; m++){
        var o = this.objs[m]; if(m >= n){ o.visible = false; continue; } o.visible = true; var q2 = this.P[m], u2 = q2.t / q2.vida, w2 = this.relativo ? this.ef.paraMundo(q2.l) : q2.l, c2 = this.cor(q2, u2), t2 = this.tamM(q2, u2);
        var lim = 6 / Math.max(1e-3, (this.mm.geo.boundingSphere ? this.mm.geo.boundingSphere.radius : 50) * K);      /* teto de 6 m de raio (malha gigante envolvia a camera) */
        o.position.set(w2[0], w2[1], w2[2]); o.scale.set(Math.min(lim, t2[0]) * K, Math.min(lim, t2[2]) * K, Math.min(lim, t2[1]) * K);
        o.rotation.set(q2.r0[2] + q2.rs[2] * q2.t, (this.ef.yaw || 0) - q2.r0[0] - q2.rs[0] * q2.t, q2.r0[1] + q2.rs[1] * q2.t, 'YZX');
        var mt = Array.isArray(o.material) ? o.material : [o.material]; mt.forEach(function(mm){ if(mm.color){ var adit = mm.blending === T.AdditiveBlending || mm.blending === T.CustomBlending; mm.color.setRGB(c2[0] * (adit ? c2[3] : 1), c2[1] * (adit ? c2[3] : 1), c2[2] * (adit ? c2[3] : 1)); mm.opacity = adit ? 1 : c2[3]; } });
      }
    }
    else if(this.vmal && this.vm){
      var VMJ = this.vm, nq = VMJ.q.length;
      while(this.objs.length < n){ var gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(VMJ.q[0].slice(), 3)); gg.setAttribute('uv', new T.Float32BufferAttribute(VMJ.uv, 2)); gg.setIndex(VMJ.i);
        var st2 = estilo(self.E.DrawStyle), mt2 = new T.MeshBasicMaterial({ map: tex(VMJ.tex), transparent: true, depthWrite: false, side: self.E.RenderTwoSided === false ? T.FrontSide : T.DoubleSide, blending: (self.E.UseMeshBlendMode !== false) ? T.NormalBlending : (st2 === 'alfa' ? T.NormalBlending : T.AdditiveBlending) });
        var ob2 = new T.Mesh(gg, mt2); ob2.frustumCulled = false; ob2.renderOrder = 6; ob2.userData.q = -1; cena.add(ob2); this.objs.push(ob2); }
      for(var v2 = 0; v2 < this.objs.length; v2++){
        var o2 = this.objs[v2]; if(v2 >= n){ o2.visible = false; continue; } o2.visible = true; var q3 = this.P[v2], u3 = q3.t / q3.vida, w3 = this.relativo ? this.ef.paraMundo(q3.l) : q3.l, c3 = this.cor(q3, u3), t3 = this.tamM(q3, u3);
        var fq = Math.min(nq - 1, Math.floor(u3 * nq)); if(o2.userData.q !== fq){ o2.userData.q = fq; o2.geometry.attributes.position.array.set(VMJ.q[fq]); o2.geometry.attributes.position.needsUpdate = true; }
        o2.position.set(w3[0], w3[1], w3[2]); o2.scale.set(t3[0] * K, t3[2] * K, t3[1] * K);
        o2.rotation.set(q3.r0[2] + q3.rs[2] * q3.t, (this.ef.yaw || 0) - q3.r0[0] - q3.rs[0] * q3.t, q3.r0[1] + q3.rs[1] * q3.t, 'YZX');
        o2.material.color.setRGB(c3[0], c3[1], c3[2]); o2.material.opacity = c3[3];
      }
    }
    return n > 0 || (!parando && (this.repete || this.feitos < this.max) && this.t < this.atraso + 30);
  };
  Emissor.prototype.cor = function(p, u){
    var E = this.E, c = [1, 1, 1, 1];
    if(E.ColorScale && E.ColorScale.length && E.UseColorScale !== false){ var rep = E.ColorScaleRepeats || 0, uu = rep ? (u * (rep + 1)) % 1 : u; var cc = curva(E.ColorScale, uu, 'Color', [1, 1, 1, 1]); if(Array.isArray(cc) && cc.length >= 4) c = [cc[0], cc[1], cc[2], cc[3]]; }
    c[0] *= p.cm[0]; c[1] *= p.cm[1]; c[2] *= p.cm[2];
    var op = E.Opacity != null ? E.Opacity : 1, a = c[3] * op;
    if(E.FadeIn && E.FadeInEndTime > 0 && p.t < E.FadeInEndTime) a *= p.t / E.FadeInEndTime;
    if(E.FadeOut && p.t > (E.FadeOutStartTime || 0)) a *= Math.max(0, 1 - (p.t - (E.FadeOutStartTime || 0)) / Math.max(1e-3, p.vida - (E.FadeOutStartTime || 0)));
    c[3] = a; return c;
  };
  Emissor.prototype.escala = function(u){ var E = this.E; if(!E.UseSizeScale || !E.SizeScale || !E.SizeScale.length) return 1; var rep = E.SizeScaleRepeats || 0, uu = rep ? (u * (rep + 1)) % 1 : u; return curva(E.SizeScale, uu, 'RelativeSize', 1); };
  Emissor.prototype.tam = function(p, u){ var s = this.escala(u) * (this.ef.escala || 1); return [Math.min(6, p.sz[0] * s * K), Math.min(6, p.sz[1] * s * K)]; };      /* teto de 6 m: sprite gigante perto da camera clareava a tela inteira */
  Emissor.prototype.tamM = function(p, u){ var s = this.escala(u) * (this.ef.escala || 1); return [p.sz[0] * s, p.sz[1] * s, p.sz[2] * s]; };
  Emissor.prototype.solta = function(){ var self2 = this; if(this.mesh){ cena.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); } if(this.objs) this.objs.forEach(function(o){ cena.remove(o); if(o.geometry && o.geometry !== (self2.mm && self2.mm.geo)) o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(function(m){ m.dispose(); }); }); };
  /* ---------- efeito (conjunto de emissores) ---------- */
  function Efeito(nome, o){
    this.o = o; this.yaw = o.face != null ? o.face - Math.PI / 2 : 0; this.escala = o.escala || 1; this.t = 0; this.parando = false; this.dura = o.dura || (o.segue ? 0 : 1.6);      /* solto no mundo: para de soltar particulas em 1,6 s (como o LifeSpan do efeito no L2) */
    var self = this; this.em = (DB[nome] || []).map(function(E){ return new Emissor(E, self); });
    if(!o.dura && !o.segue) this.em.forEach(function(e){ if(e.atraso <= 3.6) self.dura = Math.max(self.dura, e.atraso + .3); });      /* parte que nasce tarde (gelo quebrando) tambem aparece */
  }
  Efeito.prototype.origem = function(){ var s = this.o.segue; if(s){ var v = new T.Vector3(); s.getWorldPosition(v); return [v.x, v.y + (this.o.y0 || 0), v.z]; } return [this.o.x || 0, this.o.y || 0, this.o.z || 0]; };
  Efeito.prototype.dirMundo = function(v){ var c = Math.cos(this.yaw), s = Math.sin(this.yaw), e = this.escala; return [(v[0] * c + v[2] * s) * e, v[1] * e, (-v[0] * s + v[2] * c) * e]; };
  Efeito.prototype.paraMundo = function(l){ var o = this.origem(), d = this.dirMundo(l); return [o[0] + d[0], o[1] + d[1], o[2] + d[2]]; };
  Efeito.prototype.tick = function(dt){
    this.t += dt; if(this.o.segue && this.o.segue.parent){ var a = this.o.segue.userData; if(a && a.face != null) this.yaw = a.face - Math.PI / 2; }
    if(this.dura && this.t > this.dura) this.parando = true;
    if(this.o.segue && !this.o.segue.parent){ this.parando = true; if(this.o.voa && !this.someu){ this.someu = true; this.em.forEach(function(e){ if(e.relativo) e.P.length = 0; }); } }      /* projetil acertou: o corpo some (o efeito do alvo assume), o rastro termina sozinho */
    var vivo = false, self = this; this.em.forEach(function(e){ if(e.tick(dt, self.parando)) vivo = true; });
    if(!vivo || (this.t > 40 && !this.o.preso)){ this.em.forEach(function(e){ e.solta(); }); return true; } return false;
  };
  F.toca = function(nome, o){
    if(!F.pronto || !DB[nome] || !T) return null; o = o || {};
    if(!GEO){ GEO = new T.PlaneGeometry(1, 1); }
    var ef = new Efeito(nome, o); vivos.push(ef); if(F.aoTocar) F.aoTocar(nome, o, ef);      /* acabamento por cima do nativo (js/vfx_l2.js) */
    return { para: function(){ ef.parando = true; }, ef: ef };
  };
  F.tick = function(dt){ dt = Math.min(dt, 0.1); for(var i = vivos.length - 1; i >= 0; i--){ var fim; try { fim = vivos[i].tick(dt); } catch(e){ fim = true; if(!F._avisou){ F._avisou = 1; console.warn('L2FX: efeito com erro, descartado', e); } try { vivos[i].em.forEach(function(x){ x.solta(); }); } catch(_){} } if(fim) vivos.splice(i, 1); } };      /* um efeito com problema nunca trava o jogo */
})();
