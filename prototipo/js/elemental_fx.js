/* Efeitos do MAGO ELEMENTAL (classe teste 28/11/2026: skills NATIVAS do Sorcerer do L2 refeitas sem target, na mira).
   Base visual = a chama nativa do L2 (FX_E_T flame_a00..07 -> assets/fx/elemental/chama_l2.jpg, 8 quadros em tira, so o brilho).
   Cada efeito e UM sistema de particulas (1 desenho por efeito): leve no celular.
     Aura Bolt      (ataque padrao) -> ElementalFX.criarBolt(escala)          projetil {group, update, impacto, dispose} (ligado em MagoFX2.cria.aura_bolt)
     Prominence     (skill 1)       -> ElementalFX.criarDisco(escala)          disco de fogo que voa e estoura no 1o alvo (MagoFX2.cria.prominence_disco)
     Blazing Circle (skill 2)       -> ElementalFX.area('blazing_circle', x, z, T, raio, sk, cx, cz)   3 discos vao ate o ponto da mira e estouram em area
     Rain of Fire   (skill 3)       -> ElementalFX.area('rain_fire', x, z, T, raio)    aviso; bolas de fogo caem na area
   Toda skill tem o clarao (Optical Lens Flare: nucleo losango + feixe anamorfico com falloff).
   Uso: ElementalFX.init(THREE, cena); ElementalFX.tick(dt) todo quadro. */
(function(){
  var E = window.ElementalFX = { pronto: false };
  var T, cena, tex = null, vivos = [], AL = 7;
  function alea(){ AL = (AL * 16807) % 2147483647; return AL / 2147483647; }
  function rnd(a, b){ return a + (b - a) * alea(); }
  function leve(){ return !!(window.QUAL && (QUAL.nivel === 'baixa' || QUAL.touch)); }
  function kf(k, t){ if(t <= k[0][0]) return k[0][1]; for(var i = 1; i < k.length; i++) if(t <= k[i][0]){ var a = k[i - 1], b = k[i], u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]); return a[1] + (b[1] - a[1]) * u; } return k[k.length - 1][1]; }
  var FOGO = [[0.75, 0.12, 0.02], [1.0, 0.93, 0.62]], AURA = [[0.42, 0.12, 0.85], [0.92, 0.88, 1.0]], VENTO = [[0.35, 0.5, 0.75], [1.0, 1.0, 1.0]], FLASH = [[0.05, 0.5, 0.55], [0.85, 1.0, 1.0]];
  /* paletas dos outros magos do L2 (28/11: Spellsinger = agua/gelo, Spellhowler = vento/sombra, Bishop = luz de cura) */
  var P = { fogo: FOGO, aura: AURA, vento: VENTO, flash: FLASH, agua: [[0.03, 0.22, 0.8], [0.7, 0.93, 1.0]], gelo: [[0.25, 0.55, 0.9], [0.95, 1.0, 1.0]], sol: [[1.0, 0.55, 0.08], [1.0, 1.0, 0.85]],
    ventoverde: [[0.12, 0.5, 0.25], [0.85, 1.0, 0.85]], ventoazul: [[0.1, 0.3, 0.95], [0.8, 0.93, 1.0]],      /* vento do L2 (Wind Strike, Twister, Hurricane): azul e branco */ sombra: [[0.3, 0.04, 0.42], [0.9, 0.62, 1.0]], sangue: [[0.55, 0.02, 0.05], [1.0, 0.55, 0.55]], veneno: [[0.18, 0.45, 0.04], [0.8, 1.0, 0.45]], cura: [[0.45, 0.55, 0.12], [1.0, 1.0, 0.75]] };
  E.P = P;      /* VENTO = Aura Flare (icone branco-azulado), FLASH = Aura Flash (icone turquesa) */

  E.init = function(THREE_, cena_){
    if(T) return; T = THREE_; cena = cena_;
    tex = new T.TextureLoader().load('assets/fx/elemental/chama_l2.jpg?v=1'); tex.wrapS = T.ClampToEdgeWrapping;
    if(window.MagoFX2 && MagoFX2.cria && window.Proxy && !MagoFX2.cria._orig){ var orig = MagoFX2.cria; MagoFX2.cria = new Proxy(orig, { get: function(o, k){ if(k === '_orig') return o; if(typeof k === 'string' && k.indexOf('l2:') === 0) return function(e){ return criarL2(k, e); }; return o[k]; }, set: function(o, k, v){ o[k] = v; return true; } }); }      /* projeteis 'l2:...' = efeitos nativos */
    if(window.MagoFX2 && MagoFX2.cria){ MagoFX2.cria.aura_bolt = E.criarBolt; MagoFX2.cria.prominence_disco = E.criarDisco; MagoFX2.cria.sono = E.criarSono; MagoFX2.cria.morcegos = criarMorcegos;
      Object.keys(ORBES).forEach(function(k){ MagoFX2.cria[k] = function(e){ return orbe(e, ORBES[k]); }; });
      Object.keys(DISCOS).forEach(function(k){ MagoFX2.cria[k] = function(e){ var c = P[DISCOS[k]], d = disco(e || 1, c); return { group: d.group, update: function(dt){ d.tick(dt); }, impacto: function(p){ explosao(p.x, 1.0, p.z, 0.8, c); }, dispose: d.dispose }; }; }); }       /* projeteis por proj.visual (data/armas/elemental.json) */
    E.pronto = true;
  };
  /* ---------- EFEITOS NATIVOS DO L2 (js/l2fx.js): skill com `fxl2` usa o efeito original do cliente ---------- */
  function chao(x, z){ try { return window.fxChao ? window.fxChao(x, z) || 0 : 0; } catch(e){ return 0; } }
  function l2(nomes, o){ if(!window.L2FX || !L2FX.pronto || !nomes) return false; var ok = false; (Array.isArray(nomes) ? nomes : [nomes]).forEach(function(n){ if(n && L2FX.tem(n) && L2FX.toca(n, o)) ok = true; }); return ok; }
  E.l2 = l2;
  /* golpe em volta (Whirlwind, Thunder Storm, Tribunal) ganha a onda no chao; `jaConjurou` = o efeito de conjurar ja saiu no comeco do proprio golpe (VfxL2.acompanha), aqui so o do instante do acerto (_cs, _ra) [26/12/2026] */
  E.l2Conjura = function(sk, x, z, face){ if(!sk || !sk.fxl2) return false; var L = sk.fxl2.ca || [], V = window.VfxL2;
    if(V && V.jaConjurou && V.jaConjurou(sk)) L = L.filter(function(n){ return /_(cs|ra)$/.test(n); });
    if(V && V.giro && sk.fx === 'golpe' && !sk.proj && !sk.area && sk.half >= 3) V.giro(sk, x, z);
    var W = sk.l2 && sk.l2.armas, mao = W && W.indexOf('BOW') >= 0 && !sk.suporte && window.fxMaoArco && fxMaoArco(x, z);      /* [30/12/2026] skill de arco: o engine.dll prende na mao do arco (SkillEffectInit: GetLHandBoneName + AttachToBone); antes saia parado na altura do quadril */
    return l2(L, mao ? { segue: mao, cola: 1, vmax: .6, face: face, dura: .5 } : { x: x, y: chao(x, z) + 1.0, z: z, face: face, dura: 1.0 }); };
  E.l2Alvo = function(sk, x, z, face, y){ return !!(sk && sk.fxl2 && l2(sk.fxl2.ta, { x: x, y: (y != null ? y : chao(x, z) + 1.0), z: z, face: face })); };
  /* projetil 'l2:<voa>|<alvo>|<reserva>': o que voa e o efeito do L2 preso ao projetil; no acerto toca o do alvo */
  function criarL2(vis, escala){
    var pp = vis.slice(3).split('|'), fl = pp[0] ? pp[0].split('+') : [], ta = pp[1] ? pp[1].split('+') : [], res = pp[2] || '';
    var raiz = new T.Group(), alvo = null, base = null; raiz.userData.face = 0;
    if(!fl.length || !(window.L2FX && L2FX.pronto)){ var f = res && (ORBES[res] ? function(e){ return orbe(e, ORBES[res]); } : (M2cria(res))); if(f){ base = f(escala); raiz.add(base.group); } }
    var tocou = false;
    return { group: raiz,
      update: function(dt, prog, p){ if(p) raiz.userData.face = Math.atan2(p.dx, p.dz); if(!tocou && fl.length && raiz.parent){ tocou = true; l2(fl, { segue: raiz, voa: true, face: raiz.userData.face, escala: escala || 1 }); } if(base && base.update) base.update(dt, prog, p); },
      impacto: function(p){ var y = raiz.position.y + (raiz.parent && raiz.parent.position ? raiz.parent.position.y : 0); if(!(ta.length && l2(ta, { x: p.x, y: y - 0.3, z: p.z, face: raiz.userData.face }))){ if(base && base.impacto) base.impacto(p); } },
      dispose: function(){ if(base && base.dispose) base.dispose(); if(raiz.parent) raiz.parent.remove(raiz); } };
  }
  function M2cria(k){ var c = window.MagoFX2 && MagoFX2.cria && MagoFX2.cria._orig; return c && c[k]; }
  E.tick = function(dt){ for(var i = vivos.length - 1; i >= 0; i--) if(vivos[i](dt)) vivos.splice(i, 1); };

  /* ---------- sistema de particulas: cada particula = quadrado virado para a camera ----------
     p = posicao inicial, v = velocidade (m/s), b = nasce em (s), l = vida (s), s = tamanho (m), g = cresce (x no fim), q = 0 chama do L2 / 1 clarao (lens flare)
     laco = repete (projetil). Cor = mistura de duas cores pelo brilho da chama (borda escura -> miolo claro). */
  var VS = 'attribute vec3 aP; attribute vec3 aV; attribute vec4 aD; attribute vec2 aC; attribute float aQ; uniform float uT; uniform float uLaco; uniform float uGrav;' +
    ' varying vec2 vUv; varying float vA; varying float vF; varying float vQ;' +
    ' void main(){ float age = uT - aD.x; if(uLaco > 0.5) age = mod(age, aD.y); float u = age / aD.y; vQ = aQ;' +
    '  if(age < 0.0 || u > 1.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }' +
    '  vec3 p = aP + aV * age; p.y -= 0.5 * uGrav * age * age * step(0.5, 1.0 - aQ);' +
    '  float s = aD.z * mix(1.0, aD.w, u); vA = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.55, 1.0, u)); vF = floor(mod(aC.x * 7.0 + age * 18.0 + float(gl_VertexID / 4) * 3.0, 8.0));' +
    '  vec4 mv = modelViewMatrix * vec4(p, 1.0); vec2 c = vec2(mod(float(gl_VertexID), 2.0), floor(mod(float(gl_VertexID), 4.0) / 2.0)); vUv = c;' +
    '  mv.xy += (c - vec2(0.5, aQ > 0.5 ? 0.5 : 0.18)) * vec2(aQ > 0.5 ? s * 3.2 : s * 0.55, s); gl_Position = projectionMatrix * mv; }';
  var FS = 'uniform sampler2D uTex; uniform vec3 uC1; uniform vec3 uC2; uniform float uK; varying vec2 vUv; varying float vA; varying float vF; varying float vQ;' +
    ' void main(){ if(vA <= 0.0) discard; vec3 c;' +
    '  if(vQ > 0.5){ vec2 q = (vUv - 0.5) * vec2(3.2, 2.0); float d = abs(q.x) * 1.6 + abs(q.y) * 1.6; float nuc = pow(max(0.0, 1.0 - d), 3.0);' +
    '   float fx = exp(-q.y * q.y * 260.0) * pow(max(0.0, 1.0 - abs(q.x) / 1.6), 2.2); c = uC2 * (nuc * 1.6 + fx * 0.9) + uC1 * nuc * 0.6; }' +
    '  else { float l = texture2D(uTex, vec2((vF + vUv.x) / 8.0, vUv.y)).r; c = mix(uC1, uC2, smoothstep(0.5, 1.0, l)) * l * l * 1.5; }' +
    '  gl_FragColor = vec4(c * vA * uK, 1.0); }';
  function sistema(lista, cores, opt){
    opt = opt || {}; var n = lista.length, P = new Float32Array(n * 12), V = new Float32Array(n * 12), D = new Float32Array(n * 16), C = new Float32Array(n * 8), Q = new Float32Array(n * 4), idx = [], i, k;
    for(i = 0; i < n; i++){ var q = lista[i], fr = alea();
      for(k = 0; k < 4; k++){ var j = i * 4 + k; P.set(q.p, j * 3); V.set(q.v || [0, 0, 0], j * 3); D.set([q.b || 0, q.l, q.s, q.g == null ? 1 : q.g], j * 4); C.set([fr, 0], j * 2); Q[j] = q.q || 0; }
      idx.push(i * 4, i * 4 + 1, i * 4 + 3, i * 4, i * 4 + 3, i * 4 + 2); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aP', new T.BufferAttribute(P, 3)); g.setAttribute('aV', new T.BufferAttribute(V, 3)); g.setAttribute('aD', new T.BufferAttribute(D, 4)); g.setAttribute('aC', new T.BufferAttribute(C, 2)); g.setAttribute('aQ', new T.BufferAttribute(Q, 1)); g.setIndex(idx);
    var m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uLaco: { value: opt.laco ? 1 : 0 }, uGrav: { value: opt.grav || 0 }, uTex: { value: tex }, uC1: { value: new T.Vector3().fromArray(cores[0]) }, uC2: { value: new T.Vector3().fromArray(cores[1]) }, uK: { value: opt.k || 1 } } });
    var me = new T.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 5; return me;
  }
  function solta(o){ var pa = o.parent; if(!pa) return; pa.remove(o); if(pa.userData && pa.userData.fxSup && pa.parent && !pa.children.length) pa.parent.remove(pa); }
  function some(me){ solta(me); me.geometry.dispose(); me.material.dispose(); }
  /* efeito solto no mundo: dura `dur`; upd(t) opcional */
  function efeito(x, y, z, lista, cores, dur, opt, upd){
    if(!T || !cena) return null; var me = sistema(lista, cores, opt); me.position.set(x, y, z); cena.add(me); var t = 0;
    vivos.push(function(dt){ t += dt; me.material.uniforms.uT.value = t; if(upd) upd(t, me); if(t >= dur){ some(me); return true; } return false; }); return me;
  }
  function clarao(lista, y, s, b, l){ lista.push({ p: [0, y, 0], b: b || 0, l: l || 0.35, s: s, g: 0.6, q: 1 }); }

  /* ---------- aviso no chao: anel fino com marcas (some no tempo T) ---------- */
  var VSR = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var FSR = 'uniform float uT; uniform float uD; uniform vec3 uC; varying vec2 vUv; void main(){ vec2 q = vUv * 2.0 - 1.0; float r = length(q), a = atan(q.y, q.x);' +
    ' float anel = smoothstep(0.035, 0.0, abs(r - 0.94)) + 0.55 * smoothstep(0.02, 0.0, abs(r - 0.78)) * step(0.5, fract(a * 2.546 + uT * 0.6));' +
    ' float enche = smoothstep(0.03, 0.0, abs(r - min(0.94, uT / uD * 0.94))) * 0.8 + (1.0 - smoothstep(0.0, 0.94, r)) * 0.12;' +
    ' float k = (anel + enche) * (1.0 - smoothstep(uD, uD + 0.12, uT)); gl_FragColor = vec4(uC * k, 1.0); }';
  function aviso(x, z, raio, Tt, cor, sk){
    if(!T || !cena) return; if(window.MarcaArea && MarcaArea.ativo){ MarcaArea.mostra(x, z, raio, sk ? MarcaArea.cor(sk) : cor || [1, .42, .08], Tt); return; }      /* [marca-area 24/12] uma marca so */
    var m = new T.ShaderMaterial({ vertexShader: VSR, fragmentShader: FSR, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { uT: { value: 0 }, uD: { value: Math.max(0.2, Tt) }, uC: { value: new T.Vector3().fromArray(cor || [1, 0.42, 0.08]) } } });
    var me = new T.Mesh(new T.PlaneGeometry(raio * 2, raio * 2), m); me.rotation.x = -Math.PI / 2; me.position.set(x, 0.06, z); me.renderOrder = 4; cena.add(me); var t = 0;
    vivos.push(function(dt){ t += dt; m.uniforms.uT.value = t; if(t > Tt + 0.15){ solta(me); me.geometry.dispose(); m.dispose(); return true; } return false; });
  }

  /* ---------- explosao de chamas do L2 (impactos) ---------- */
  function explosao(x, y, z, R, cores, b0){
    var L = [], n = leve() ? 9 : 18, i, a, v; b0 = b0 || 0;
    for(i = 0; i < n; i++){ a = rnd(0, 6.283); v = rnd(0.6, 2.4) * R; L.push({ p: [Math.cos(a) * 0.2 * R, rnd(0, 0.3), Math.sin(a) * 0.2 * R], v: [Math.cos(a) * v, rnd(1.6, 4.2) * R, Math.sin(a) * v], b: b0 + rnd(0, 0.08), l: rnd(0.45, 0.8), s: rnd(1.1, 1.9) * R, g: 1.6 }); }
    for(i = 0; i < (leve() ? 6 : 12); i++){ a = rnd(0, 6.283); v = rnd(3, 7) * R; L.push({ p: [0, 0.3, 0], v: [Math.cos(a) * v, rnd(2, 6), Math.sin(a) * v], b: b0, l: rnd(0.3, 0.55), s: rnd(0.18, 0.32), g: 0.3 }); }
    clarao(L, 0.6 * R, 1.5 * R, b0, 0.25);
    return efeito(x, y, z, L, cores, b0 + 0.9, { grav: 6, k: 0.75 });
  }
  E.explosao = function(x, z, R){ explosao(x, 0, z, R || 1, FOGO); };

  /* ---------- clarao de conjuracao no mago (todas as skills) ---------- */
  function conjuraCor(x, z, cores){ var L = []; clarao(L, 1.5, 0.9, 0, 0.28); for(var i = 0; i < (leve() ? 4 : 8); i++){ var a = rnd(0, 6.283); L.push({ p: [Math.cos(a) * 0.5, 0.4, Math.sin(a) * 0.5], v: [0, rnd(1.5, 3), 0], b: rnd(0, 0.12), l: rnd(0.3, 0.5), s: rnd(0.5, 0.8), g: 0.4 }); } efeito(x, 0, z, L, cores, 0.7); }
  /* cura do L2 (Bishop): brilho dourado-verde sobe em volta de quem foi curado */
  E.cura = function(x, z, grande){
    if(!T || !cena) return; var L = [], n = leve() ? 8 : 16, i;
    for(i = 0; i < n; i++){ var a = rnd(0, 6.283), r = rnd(0.2, 0.8); L.push({ p: [Math.cos(a) * r, rnd(0, 0.4), Math.sin(a) * r], v: [0, rnd(1.6, 3.4), 0], b: rnd(0, 0.35), l: rnd(0.5, 0.8), s: rnd(0.5, 0.9) * (grande ? 1.3 : 1), g: 0.4 }); }
    clarao(L, 1.2, grande ? 1.8 : 1.2, 0, 0.3); efeito(x, 0, z, L, P.cura, 1.3, { k: 0.9 });
  };
  E.conjura = function(x, z, aura){ var L = []; clarao(L, 1.5, 0.9, 0, 0.28); for(var i = 0; i < (leve() ? 4 : 8); i++){ var a = rnd(0, 6.283); L.push({ p: [Math.cos(a) * 0.5, 0.4, Math.sin(a) * 0.5], v: [0, rnd(1.5, 3), 0], b: rnd(0, 0.12), l: rnd(0.3, 0.5), s: rnd(0.5, 0.8), g: 0.4 }); } efeito(x, 0, z, L, aura ? AURA : FOGO, 0.7); };

  /* ---------- AURA BOLT (ataque padrao): esfera de aura lilas com chamas puxadas para tras ---------- */
  E.criarBolt = function(escala){
    escala = escala || 1; var L = [], n = leve() ? 7 : 14, i;
    clarao(L, 0, 1.0, 0, 0.18); L[0].g = 1;                                  /* nucleo (laco curto = pulsa) */
    for(i = 0; i < n; i++){ var a = rnd(0, 6.283); L.push({ p: [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0], v: [Math.cos(a) * 0.4, Math.sin(a) * 0.4 + 0.3, -rnd(3, 6)], b: rnd(0, 0.3), l: rnd(0.22, 0.32), s: rnd(0.5, 0.85), g: 0.35 }); }
    var me = sistema(L, AURA, { laco: true, k: 1.6 }), raiz = new T.Group(); raiz.add(me); raiz.scale.setScalar(escala); var t = 0;
    return { group: raiz,
      update: function(dt){ t += dt; me.material.uniforms.uT.value = t; },
      impacto: function(p){ explosao(p.x, 1.1, p.z, 0.55, AURA); },
      dispose: function(){ solta(raiz); me.geometry.dispose(); me.material.dispose(); } };
  };

  /* ---------- ORBES (projeteis dos magos): esfera com chamas do L2 tingidas pela paleta; no acerto explode (ou sobe uma coluna) na mesma cor ---------- */
  var ORBES = { energy_bolt: { c: 'sol', t: 0.8 }, hydro: { c: 'agua', t: 1.2, col: 1 }, gelo: { c: 'gelo', t: 1.0 }, sol: { c: 'sol', t: 1.5, col: 1 }, wind: { c: 'ventoazul', t: 0.9 },
    sombra: { c: 'sombra', t: 1.5, col: 1 }, sangue: { c: 'sangue', t: 1.1 }, ventania: { c: 'ventoverde', t: 1.3 } };
  function orbe(escala, o){
    var cores = P[o.c], L = [], i; clarao(L, 0, 1.0 * o.t, 0, 0.2); L[0].g = 1;
    for(i = 0; i < (leve() ? 6 : 12); i++){ var a = rnd(0, 6.283); L.push({ p: [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0], v: [Math.cos(a) * 0.4, Math.sin(a) * 0.4 + 0.3, -rnd(3, 6)], b: rnd(0, 0.3), l: rnd(0.22, 0.32), s: rnd(0.5, 0.85) * o.t, g: 0.35 }); }
    var me = sistema(L, cores, { laco: true, k: 1.4 }), raiz = new T.Group(); raiz.add(me); raiz.scale.setScalar(escala || 1); var t = 0;
    return { group: raiz, update: function(dt){ t += dt; me.material.uniforms.uT.value = t; },
      impacto: function(p){ if(o.col) coluna(p.x, p.z, 0, 1.1 * o.t, cores); else explosao(p.x, 1.0, p.z, 0.6 * o.t, cores); },
      dispose: function(){ solta(raiz); me.geometry.dispose(); me.material.dispose(); } };
  }
  var DISCOS = { aqua_swirl: 'agua', hurricane: 'ventoazul', twister: 'ventoazul' };
  /* ---------- MORCEGOS (Vampiric Touch / Vampiric Claw; dono 02/12/2026: "uns morcegos pequenos minimalescos" no lugar das chamas vermelhas) ----------
     Silhueta minima: corpinho + 2 asas recortadas que batem, olhos vermelhos. Voando: 3-4 morceguinhos rodeiam o ponto do projetil.
     No acerto: uma revoada sai do alvo, se espalha e volta para quem lancou (a vida roubada), sumindo ao chegar. */
  var MORC = null;
  function morcGeo(){
    if(MORC) return MORC;
    var asa = [[0, 0.05], [0.07, 0.07], [0.15, 0.06], [0.24, 0.02], [0.2, -0.02], [0.17, -0.06], [0.12, -0.03], [0.08, -0.07], [0.04, -0.03], [0, -0.04]];      /* bordo de fuga recortado (x = para fora, y = para frente) */
    var pos = []; for(var i = 1; i < asa.length - 1; i++){ pos.push(0, 0, 0, asa[i][0], 0, asa[i][1], asa[i + 1][0], 0, asa[i + 1][1]); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    var corpo = new T.SphereGeometry(0.035, 6, 4); corpo.scale(0.8, 0.7, 1.5);
    var olho = new T.SphereGeometry(0.011, 4, 3);
    MORC = { asa: g, corpo: corpo, olho: olho }; return MORC;
  }
  function morcego(esc){
    var G = morcGeo(), m = new T.MeshBasicMaterial({ color: 0x1c060a, side: T.DoubleSide, transparent: true, depthWrite: false }),
      mo = new T.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
    var b = new T.Group(), pe = new T.Group(), pd = new T.Group(), ae = new T.Mesh(G.asa, m), ad = new T.Mesh(G.asa, m);
    ad.scale.x = -1; pe.add(ae); pd.add(ad); b.add(pe); b.add(pd); b.add(new T.Mesh(G.corpo, m));
    [-1, 1].forEach(function(s){ var o = new T.Mesh(G.olho, mo); o.position.set(0.012 * s, 0.012, 0.045); b.add(o); });
    b.scale.setScalar(esc || 1); b.renderOrder = 6; b.userData = { m: m, mo: mo, f: rnd(0, 6.28), vf: rnd(16, 22) };
    b.bate = function(dt){ var u = b.userData; u.f += u.vf * dt; var a = Math.sin(u.f) * 0.95; pe.rotation.z = -a; pd.rotation.z = a; };      /* bater de asas */
    b.alfa = function(k){ b.userData.m.opacity = k; b.userData.mo.opacity = k; };
    b.mira = function(dx, dy, dz){ var h = Math.hypot(dx, dz); b.rotation.set(-Math.atan2(dy, h || 1e-4) , Math.atan2(dx, dz), 0, 'YXZ'); };
    b.solta = function(){ if(b.parent) b.parent.remove(b); m.dispose(); mo.dispose(); };
    return b;
  }
  function revoada(x0, y0, z0, x1, y1, z1, esc, n){
    if(!T || !cena) return; var bs = [], t = 0, volta = x1 != null;
    for(var i = 0; i < n; i++){ var b = morcego(esc * rnd(0.8, 1.15)), a = rnd(0, 6.283), sp = rnd(2.2, 3.6);
      b.userData.p = new T.Vector3(x0 + rnd(-0.15, 0.15), y0 + rnd(-0.2, 0.2), z0 + rnd(-0.15, 0.15)); b.userData.v = new T.Vector3(Math.cos(a) * sp, rnd(1.2, 3.0), Math.sin(a) * sp);
      b.userData.b = rnd(0, 0.12); b.userData.d = rnd(0.55, 0.8); b.userData.lado = rnd(-1.2, 1.2); b.visible = false; cena.add(b); bs.push(b); }
    var fim = 0.45 + 0.12 + 0.8 + 0.1, ant = new T.Vector3();
    vivos.push(function(dt){ t += dt; var vivo = false;
      bs.forEach(function(b){ var u = b.userData, tl = t - u.b; if(tl < 0){ vivo = true; return; } b.visible = true; b.bate(dt); ant.copy(u.p);
        if(tl < 0.45){ u.v.multiplyScalar(Math.pow(0.12, dt)); u.p.addScaledVector(u.v, dt); u.q0 = u.p.clone(); b.alfa(Math.min(1, tl / 0.08)); }      /* espalha a partir do alvo */
        else { var k = Math.min(1, (tl - 0.45) / u.d), e = k * k * (3 - 2 * k);
          if(volta){ var mx = (u.q0.x + x1) / 2 + (z1 - u.q0.z) * 0.18 * u.lado, mz = (u.q0.z + z1) / 2 - (x1 - u.q0.x) * 0.18 * u.lado, my = Math.max(u.q0.y, y1) + 1.2;      /* curva ate quem lancou */
            u.p.set((1 - e) * (1 - e) * u.q0.x + 2 * (1 - e) * e * mx + e * e * x1, (1 - e) * (1 - e) * u.q0.y + 2 * (1 - e) * e * my + e * e * y1, (1 - e) * (1 - e) * u.q0.z + 2 * (1 - e) * e * mz + e * e * z1); }
          else { u.p.y += 3 * dt; u.p.x += u.v.x * 0.6 * dt; u.p.z += u.v.z * 0.6 * dt; }
          b.alfa(k > 0.75 ? Math.max(0, (1 - k) / 0.25) : 1); if(k >= 1) b.visible = false; }
        if(b.visible){ vivo = true; b.position.copy(u.p); b.mira(u.p.x - ant.x, u.p.y - ant.y, u.p.z - ant.z); } });
      if(!vivo || t > fim + 0.3){ bs.forEach(function(b){ b.solta(); }); return true; } return false; });
  }
  E.revoada = revoada; E.morcego = morcego;
  function criarMorcegos(escala){
    var esc = escala || 1, raiz = new T.Group(), n = leve() ? 3 : 4, bs = [], t = 0, ini = null, wp = new T.Vector3(), ant = [];
    for(var i = 0; i < n; i++){ var b = morcego(esc * 1.6); b.visible = false; bs.push(b); ant.push(new T.Vector3()); }
    return { group: raiz,
      update: function(dt, prog, p){ t += dt; if(!raiz.parent) return; raiz.getWorldPosition(wp); if(!ini){ ini = wp.clone(); if(p && p.v) ini.set(wp.x - p.dx * p.v * dt, wp.y, wp.z - p.dz * p.v * dt); }      /* de onde saiu (a revoada volta para ca) */
        bs.forEach(function(b, i){ if(!b.parent) cena.add(b); b.visible = true; b.bate(dt); var a = t * 7 + i / n * 6.283, r = 0.35 * esc;
          var x = wp.x + Math.cos(a) * r, y = wp.y + Math.sin(a * 1.3) * 0.12 + 0.05, z = wp.z + Math.sin(a) * r;
          if(ant[i].lengthSq() > 0) b.mira(x - ant[i].x, y - ant[i].y, z - ant[i].z); b.position.set(x, y, z); ant[i].set(x, y, z); }); },
      impacto: function(p){ var y = (ini ? ini.y : chao(p.x, p.z) + 1.2);
        explosao(p.x, y, p.z, 0.3, P.sangue);
        /* [lei das skills 24/12/2026] acertou: quem traz a vida de volta e o servidor (mensagem dreno -> VfxL2.volta). Errou: os morcegos se espalham e somem, nao voltam */
        if(!p.vis && !p.hit && !(p.mh && p.mh.length) && performance.now() - (E.drenoT || 0) > 1500) revoada(p.x, y, p.z, null, y, null, esc, leve() ? 3 : 4); },
      dispose: function(){ bs.forEach(function(b){ b.solta(); }); solta(raiz); } };
  }
  /* ---------- SLEEP: esfera de sono lilas-azulada, lenta; no acerto, nuvenzinha de sono ---------- */
  E.criarSono = function(escala){
    var L = [], i; clarao(L, 0, 0.9, 0, 0.25); L[0].g = 1;
    for(i = 0; i < (leve() ? 5 : 10); i++){ var a = rnd(0, 6.283); L.push({ p: [Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0], v: [Math.cos(a) * 0.3, 0.4, -rnd(1.5, 3)], b: rnd(0, 0.4), l: rnd(0.35, 0.5), s: rnd(0.5, 0.8), g: 0.4 }); }
    var me = sistema(L, [[0.2, 0.2, 0.7], [0.8, 0.85, 1.0]], { laco: true, k: 1.3 }), raiz = new T.Group(); raiz.add(me); raiz.scale.setScalar(escala || 1); var t = 0;
    return { group: raiz, update: function(dt){ t += dt; me.material.uniforms.uT.value = t; },
      impacto: function(p){ nuvemSono(p.x, p.z, 0.05, 1.6); }, dispose: function(){ solta(raiz); me.geometry.dispose(); me.material.dispose(); } };
  };
  /* ---------- PROMINENCE: aviso; no tempo T uma coluna de fogo sobe do chao e estoura ---------- */
  function prominence(x, z, Tt, R, cores){ aviso(x, z, R, Tt, cores ? cores[1] : null); coluna(x, z, Tt, R, cores || FOGO); }
  function coluna(x, z, Tt, R, cores){
    var L = [], n = leve() ? 12 : 24, i, a, r;
    for(i = 0; i < n; i++){ a = rnd(0, 6.283); r = rnd(0, 0.55) * R; L.push({ p: [Math.cos(a) * r, rnd(0, 0.4), Math.sin(a) * r], v: [Math.cos(a) * 0.3, rnd(4.5, 9), Math.sin(a) * 0.3], b: Tt + rnd(0, 0.45), l: rnd(0.55, 0.85), s: rnd(1.3, 2.1) * R * 0.5, g: 1.25 }); }
    for(i = 0; i < (leve() ? 8 : 16); i++){ a = i / 16 * 6.283; L.push({ p: [Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3], v: [Math.cos(a) * R * 3.2, 0.6, Math.sin(a) * R * 3.2], b: Tt, l: 0.4, s: 1.2 * R * 0.6, g: 1.4 }); }   /* onda no chao */
    for(i = 0; i < (leve() ? 8 : 18); i++){ a = rnd(0, 6.283); L.push({ p: [0, 1, 0], v: [Math.cos(a) * rnd(1, 4), rnd(6, 12), Math.sin(a) * rnd(1, 4)], b: Tt + rnd(0, 0.2), l: rnd(0.5, 0.8), s: rnd(0.15, 0.28), g: 0.3 }); }       /* fagulhas */
    clarao(L, 0.8, 1.7 * R * 0.6, Tt, 0.3);
    efeito(x, 0, z, L, cores, Tt + 1.4, { grav: 7, k: 0.7 });
  }
  /* ---------- RAIN OF FIRE: aviso; bolas de fogo caem do ceu dentro da area ---------- */
  function rainFire(x, z, Tt, R, ticks){
    aviso(x, z, R, Tt); var tk = ticks && ticks.length ? ticks : [0, 0.25, 0.5, 0.75, 1.0], k;
    for(k = 0; k < tk.length; k++)(function(k){
      var a = rnd(0, 6.283), r = rnd(0, 0.7) * R, ix = Math.cos(a) * r, iz = Math.sin(a) * r, tc = Tt + tk[k], dq = 0.32, L = [], i;
      for(i = 0; i < (leve() ? 4 : 8); i++) L.push({ p: [ix - 5 + rnd(-0.2, 0.2), 11 + rnd(-0.2, 0.2), iz - 2], v: [5 / dq, -11 / dq, 2 / dq], b: tc - dq + i * 0.025, l: dq - i * 0.025, s: rnd(1.1, 1.6), g: 0.7 });
      efeito(x, 0, z, L, FOGO, tc + 0.05);
      setTimeout(function(){ explosao(x + ix, 0, z + iz, 0.8, FOGO); }, tc * 1000);
    })(k);
  }
  /* ---------- SLEEPING CLOUD: aviso lilas; nuvem de sono (chamas do L2 tingidas de lilas, lentas) cobre a area ---------- */
  var SONO = [[0.25, 0.1, 0.55], [0.75, 0.7, 1.0]];
  function nuvemSono(x, z, Tt, R, cores, dura){
    aviso(x, z, R, Tt, cores ? cores[1] : [0.55, 0.35, 1.0]); var L = [], n = leve() ? 14 : 28, i, a, r;
    for(i = 0; i < n; i++){ a = rnd(0, 6.283); r = Math.sqrt(alea()) * R * 0.85; L.push({ p: [Math.cos(a) * r, rnd(0.1, 0.6), Math.sin(a) * r], v: [Math.cos(a) * 0.4, rnd(0.2, 0.7), Math.sin(a) * 0.4], b: Tt + rnd(0, 0.5), l: rnd(1.4, 2.0), s: rnd(2.0, 3.2), g: 1.4 }); }
    clarao(L, 0.6, 2.2, Tt, 0.3);
    efeito(x, 0, z, L, cores || SONO, Tt + (dura || 2.6), { k: 0.55 });
  }
  /* area do L2 com algo voando (Flame Strike: el_flame_strike_fl): a bola sai de quem conjura e chega no ponto junto com a explosao [02/12/2026] */
  function voaAte(fl, cx, cz, x, z, Tt){
    var g = new T.Group(), y0 = chao(cx, cz) + 1.2, y1 = chao(x, z) + 0.6, t = 0, face = Math.atan2(x - cx, z - cz); g.userData.face = face; g.position.set(cx, y0, cz); cena.add(g);
    l2(fl, { segue: g, voa: true, face: face });
    vivos.push(function(dt){ t += dt; var u = Math.min(1, t / Tt); g.position.set(cx + (x - cx) * u, y0 + (y1 - y0) * u, cz + (z - cz) * u); if(u >= 1){ cena.remove(g); return true; } return false; });
  }
  E.area = function(fx, x, z, Tt, R, sk, cx, cz){
    if(!T || !cena) return; Tt = Math.max(0.15, Tt || 0.6); R = R || 2;
    if(sk && sk.fxl2 && sk.fxl2.ta && window.L2FX && L2FX.pronto){ aviso(x, z, R, Tt, null, sk); if(sk.fxl2.fl && cx != null) voaAte(sk.fxl2.fl, cx, cz, x, z, Tt); setTimeout(function(){ if(sk.area && sk.area.solo) l2(sk.fxl2.ta, { x: x, y: chao(x, z) + 0.1, z: z, face: 0, escala: sk.fxl2.ta.indexOf('bl_poison_cloud_ta') >= 0 ? R / 10 : Math.max(1, R / 4) }); else E.l2Alvo(sk, x, z, 0, chao(x, z) + 0.1); }, Tt * 1000); return; }      /* [area-veneno] a explosao do Poisonous Cloud vai ate ~10 m no L2 (200 uu): encolhe para caber na marca */      /* efeito nativo no ponto (o aviso fica: da para sair) */
    if(fx === 'blazing_circle'){ blazing(x, z, Tt, R, cx, cz); return; }
    if(fx === 'prominence') prominence(x, z, Tt, R);
    else if(fx === 'rain_fire') rainFire(x, z, Tt, R, sk && sk.area && sk.area.ticks);
    else if(fx === 'sleeping_cloud') nuvemSono(x, z, Tt, R);
    else if(fx === 'flame_strike') prominence(x, z, Tt, R);
    else if(fx === 'poison_cloud') nuvemSono(x, z, Tt, R, P.veneno, 3.2);
  };
  /* ---------- DISCO DE FOGO (Prominence e os discos do Blazing Circle): disco deitado que gira, espiral de fogo ---------- */
  var FSD = 'uniform float uT; uniform float uK; uniform vec3 uA; uniform vec3 uB; varying vec2 vUv; void main(){ vec2 q = vUv * 2.0 - 1.0; float r = length(q), a = atan(q.y, q.x);' +
    ' float sp = 0.5 + 0.5 * sin(a * 5.0 - r * 10.0 + uT * 16.0); float corpo = (1.0 - smoothstep(0.72, 1.0, r)) * (0.3 + 0.7 * sp) * smoothstep(0.08, 0.3, r);' +
    ' float nuc = exp(-r * r * 9.0); vec3 c = mix(uA, uB, clamp(sp * (1.0 - r) + nuc, 0.0, 1.0));' +
    ' gl_FragColor = vec4(c * (corpo * 1.5 + nuc * 1.4) * uK, 1.0); }';
  function disco(escala, cores){ cores = cores || [[0.85, 0.16, 0.02], [1.0, 0.8, 0.45]];
    var raiz = new T.Group(), giro = new T.Group(); raiz.add(giro); raiz.scale.setScalar(escala || 1);
    var md = new T.ShaderMaterial({ vertexShader: VSR, fragmentShader: FSD, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uT: { value: 0 }, uK: { value: 1 }, uA: { value: new T.Vector3().fromArray(cores[0]) }, uB: { value: new T.Vector3().fromArray(cores[1]) } } });
    var pl = new T.Mesh(new T.PlaneGeometry(2.2, 2.2), md); pl.rotation.x = -Math.PI / 2; pl.frustumCulled = false; pl.renderOrder = 5; giro.add(pl);
    var t = 0;      /* so o disco (dono 28/11: sem os foguinhos em cima) */
    return { group: raiz,
      tick: function(dt){ t += dt; md.uniforms.uT.value = t; giro.rotation.y -= Math.min(dt * 14, 0.6); raiz.rotation.z = 0.18 * Math.sin(t * 5); },
      dispose: function(){ solta(raiz); pl.geometry.dispose(); md.dispose(); } };
  }
  /* Prominence: projetil (MagoFX2.cria.prominence_disco); acerta o primeiro alvo e estoura (estouro curto, sem coluna) */
  E.criarDisco = function(escala){
    var d = disco(escala || 1);
    return { group: d.group, update: function(dt){ d.tick(dt); }, impacto: function(p){ explosao(p.x, 1.0, p.z, 0.85, FOGO); }, dispose: d.dispose };
  };
  /* ---------- AURA FLARE: rajada curta de aura branca (como o icone) para a frente (alcance da skill) com clarao no fim ---------- */
  function auraFlare(x, z, face, sk, cores){
    var Rr = (sk && sk.range) || 4.5, dx = Math.sin(face), dz = Math.cos(face), L = [], n = leve() ? 10 : 20, i;
    for(i = 0; i < n; i++){ var sp = rnd(-0.35, 0.35), v = Rr / 0.4 * rnd(0.8, 1.05), cx = Math.sin(face + sp), cz = Math.cos(face + sp); L.push({ p: [dx * 0.6, 1.2 + rnd(-0.15, 0.15), dz * 0.6], v: [cx * v, rnd(-0.3, 0.8), cz * v], b: rnd(0, 0.12), l: 0.5, s: rnd(1.2, 1.9), g: 2.2 }); }
    clarao(L, 1.2, 1.0, 0, 0.18); L.push({ p: [dx * Rr * 0.85, 1.2, dz * Rr * 0.85], b: 0.3, l: 0.32, s: 2.6, g: 0.5, q: 1 });
    efeito(x, 0, z, L, cores || VENTO, 0.9, { k: 1.0 });
  }
  /* ---------- AURA FLASH: clarao de aura que estoura em volta do mago e empurra (onda turquesa-branca ate o raio, como o icone) ---------- */
  function auraFlash(x, z, R){
    var L = [], n = leve() ? 16 : 32, i, a;
    for(i = 0; i < n; i++){ a = i / n * 6.283; var v = (R - 0.5) / 0.3; L.push({ p: [Math.cos(a) * 0.5, 0.6, Math.sin(a) * 0.5], v: [Math.cos(a) * v, 0.5, Math.sin(a) * v], b: 0, l: 0.34, s: rnd(1.0, 1.5), g: 1.6 }); }
    clarao(L, 1.2, 3.2, 0, 0.3); clarao(L, 1.2, 1.6, 0.08, 0.35);
    efeito(x, 0, z, L, FLASH, 0.8, { k: 1.1 });
  }
  /* ---------- BLAZING CIRCLE (dono 28/11): 3 discos de fogo saem do mago e vao juntos ate o alvo (ponto da mira); la estouram em area (o 3 e so visual) ---------- */
  function blazing(x, z, Tt, R, cx, cz){
    if(cx === undefined){ cx = x; cz = z; } var n = 3, k;
    for(k = 0; k < n; k++)(function(k){
      var d = disco(0.75), g = d.group, t = 0, lado = (k - 1) * 1.6, feito = false, dx = x - cx, dz = z - cz, L0 = Math.hypot(dx, dz) || 1, px = -dz / L0, pz = dx / L0;
      g.position.set(cx, 1.3, cz); cena.add(g);
      vivos.push(function(dt){ t += dt; d.tick(dt); var u = Math.min(1, t / Tt), cur = Math.sin(u * Math.PI) * lado;
        g.position.set(cx + dx * u + px * cur, 1.3 + 0.6 * Math.sin(u * Math.PI) - 0.7 * u, cz + dz * u + pz * cur);
        if(u >= 1 && !feito){ feito = true; d.dispose(); return true; } return false; });
    })(k);
    setTimeout(function(){ explosao(x, 0.4, z, 1.1, FOGO); for(var i = 0; i < 3; i++){ var a = i / 3 * 6.283 + 0.5; explosao(x + Math.cos(a) * R * 0.45, 0.3, z + Math.sin(a) * R * 0.45, 0.6, FOGO, 0.06 * (i + 1)); } }, Tt * 1000);
  }
  E.swing = function(fx, x, z, face, sk){
    if(!T || !cena) return; var R = (sk && sk.range) || 6;
    if(sk && sk.fxl2 && window.L2FX && L2FX.pronto){ var foi = E.l2Conjura(sk, x, z, face); if(!sk.proj && !sk.area && !sk.suporte && sk.fxl2.ta){ var d = Math.min(R, 3) * (sk.half >= 3 ? 0 : 0.8); E.l2Alvo(sk, x + Math.sin(face) * d, z + Math.cos(face) * d, face); if(sk.fx === 'golpe' && sk.half < 3 && window.VfxL2 && VfxL2.golpe) VfxL2.golpe(sk, x + Math.sin(face) * d, z + Math.cos(face) * d, { px: x, pz: z, face: face, nativo: false }); foi = true; } return; }      /* conjuracao (e golpe a frente) nativos. [29/11/2026 dono] skill do L2 com efeito nativo = SO o nativo: sem clarao/particulas nossas por cima */
    if(fx === 'aura_flare'){ auraFlare(x, z, face, sk); return; }
    if(fx === 'aura_flash'){ auraFlash(x, z, R); return; }
    if(fx === 'aura_burn'){ auraFlare(x, z, face, sk, P.aura); return; }
    if(sk && sk.cores && P[sk.cores]){ conjuraCor(x, z, P[sk.cores]); return; }
    E.conjura(x, z, fx === 'sleep');
  };
})();
