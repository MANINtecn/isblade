/* VfxL2 [24/12/2026] LEI DAS SKILLS (Icaro): a skill e a do L2; aqui entra so o acabamento moderno e leve POR CIMA do efeito nativo (luz, particulas, rastro, impacto).
   Como liga: L2FX.toca(nome) chama VfxL2.toca; TEMAS diz o acabamento pelo nome do efeito nativo. Quem nao esta em TEMAS continua so com o nativo.
   Custo: TODAS as particulas saem num unico desenho (a conta do movimento e da placa de video); sem luz nova na cena (reaproveita a lampada que ja existe).
   volta({x, y, z, alvo(), d, morcego, chegou}) = a vida roubada vindo do alvo ate quem lancou, seguindo a pessoa.
   init({THREE, cena, chao(x,z), luz}); tick(dt) */
(function(){
  var V = window.VfxL2 = {}, o = null, T, N = 700, t = 0, prox = 0, ate = 0, geo, mat, malha, A = {}, voos = [], vivos = [], luz = { k: 0, d: .2, t: 9 };
  function leve(){ return !!(window.QUAL && (QUAL.nivel === 'baixa' || QUAL.touch)); }
  function r(a, b){ return a + (b - a) * Math.random(); }
  function n(q){ return leve() ? Math.ceil(q * .5) : q; }
  var SAIDA = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  /* forma: 0 brilho macio, 1 risco na direcao do movimento, 2 lasca (losango fino que gira), 3 nevoa */
  var VS = 'attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; attribute vec4 a3; uniform float uT; varying vec2 q; varying vec3 vC; varying float vA; varying float vF;' +
    ' void main(){ float age = uT - a0.w, u = age / a1.w; if(age < 0.0 || u >= 1.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }' +
    ' float d = a3.x; vec3 p = a0.xyz + a1.xyz * (d > 0.01 ? (1.0 - exp(-d * age)) / d : age); p.y -= 0.5 * a3.y * age * age; vec3 v = a1.xyz * exp(-d * age); v.y -= a3.y * age;' +
    ' q = position.xy * 2.0; vC = a2.xyz; vF = a3.w; vA = smoothstep(0.0, 0.1, u) * (1.0 - u) * (1.0 - u * 0.4); float s = a2.w * mix(1.0, a3.z, u); vec4 mv = viewMatrix * vec4(p, 1.0); vec2 c = position.xy * s;' +
    ' if(vF > 0.5 && vF < 1.5){ vec2 w = (viewMatrix * vec4(v, 0.0)).xy; float l = length(w); vec2 dir = l > 0.001 ? w / l : vec2(0.0, 1.0); c = vec2(-dir.y, dir.x) * c.x * 0.2 + dir * c.y * (0.8 + min(l * 0.14, 1.8)); }' +
    ' else if(vF > 1.5 && vF < 2.5){ float g = a0.w * 57.0 + age * 9.0; c = vec2(c.x * 0.34, c.y); c = vec2(c.x * cos(g) - c.y * sin(g), c.x * sin(g) + c.y * cos(g)); }' +
    ' mv.xy += c; gl_Position = projectionMatrix * mv; }';
  var FS = 'varying vec2 q; varying vec3 vC; varying float vA; varying float vF; void main(){ float k; vec3 c = vC;' +
    ' if(vF > 1.5 && vF < 2.5){ float d = abs(q.x) + abs(q.y); if(d > 1.0) discard; k = 0.45 + 0.55 * step(q.x, 0.0) * (1.0 - d); c = mix(c, vec3(1.0), 0.35 * (1.0 - d)); }' +
    ' else { float d = dot(q, q); if(d > 1.0) discard; k = (1.0 - d) * (1.0 - d); if(vF < 1.5){ c = mix(c, vec3(1.0), k * k * 0.6); k *= 0.5 + 0.9 * k; } else k *= 0.22; }' +
    ' gl_FragColor = vec4(c * k * vA * 1.9, 1.0); }';      /* luz somada: sem conversao, senao estoura para branco na qualidade baixa */
  V.init = function(op){
    o = op; T = op.THREE; geo = new T.InstancedBufferGeometry(); geo.copy(new T.PlaneGeometry(1, 1)); geo.instanceCount = N;
    ['a0', 'a1', 'a2', 'a3'].forEach(function(k){ A[k] = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4); A[k].setUsage(T.DynamicDrawUsage); geo.setAttribute(k, A[k]); });
    mat = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: { value: 0 } } });
    malha = new T.Mesh(geo, mat); malha.frustumCulled = false; malha.renderOrder = 7; malha.visible = false; o.cena.add(malha);
    if(window.L2FX) L2FX.aoTocar = V.toca;
  };
  /* solta uma particula: p posicao, v velocidade, l vida, s tamanho, c cor, f forma, g cresce ate, a arrasto, q queda, b atraso */
  function solta(p, v, l, s, c, f, g, a, q, b){
    var i = prox; prox = (prox + 1) % N; b = b || 0;
    A.a0.setXYZW(i, p[0], p[1], p[2], t + b); A.a1.setXYZW(i, v[0], v[1], v[2], l); A.a2.setXYZW(i, c[0], c[1], c[2], s); A.a3.setXYZW(i, a || 0, q || 0, g == null ? 1 : g, f || 0);
    ate = Math.max(ate, t + b + l); V._sujo = true;
  }
  function esfera(k){ var a = r(0, 6.283), y = r(-1, 1), h = Math.sqrt(1 - y * y); return [Math.cos(a) * h * k, y * k, Math.sin(a) * h * k]; }
  /* clarao que ilumina de verdade o chao e quem esta perto: uma lampada so, a mais recente fica com ela */
  function acende(x, y, z, cor, k, d){ if(!o.luz) return; luz.x = x; luz.y = y; luz.z = z; luz.cor = cor; luz.k = k; luz.d = d; luz.t = 0; }

  var GELO = [.42, .72, 1], VENTO = [.62, .8, 1], SANGUE = [1, .1, .12];
  /* geada no chao: mancha que acompanha o relevo e derrete */
  var FG = 'uniform float uK; varying vec2 q; float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }' +
    ' void main(){ float d = length(q), a = atan(q.y, q.x), w = vn(vec2(a * 4.0, 1.0)) * 0.35 + vn(q * 6.0) * 0.25; float k = 1.0 - smoothstep(0.35, 0.9, d + w * 0.6); float fio = smoothstep(0.75, 1.0, 1.0 - abs(vn(q * 9.0) - 0.5) * 2.0);' +
    ' gl_FragColor = vec4(mix(vec3(0.34, 0.52, 0.72), vec3(0.85, 0.95, 1.0), fio), k * (0.38 + 0.4 * fio) * uK);' + SAIDA;
  function geada(x, z, R, dur){
    var S = 20, AN = 4, P = [], U = [], I = [], i, j, y = o.chao(x, z);
    for(j = 0; j <= AN; j++) for(i = 0; i <= S; i++){ var a = i / S * 6.28319, k = j / AN, cx = Math.cos(a) * k, cz = Math.sin(a) * k; P.push(cx * R, o.chao(x + cx * R, z + cz * R) - y + .06, cz * R); U.push(cx, cz); }
    for(j = 0; j < AN; j++) for(i = 0; i < S; i++){ var q = j * (S + 1) + i; I.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
    var m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: FG, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uK: { value: 0 } } }));
    m.position.set(x, y, z); m.renderOrder = 3; o.cena.add(m); var tt = 0;
    vivos.push(function(dt){ tt += dt; m.material.uniforms.uK.value = Math.min(1, tt / .12, (dur - tt) / 1.0); if(tt < dur) return false; o.cena.remove(m); g.dispose(); m.material.dispose(); return true; });
  }
  /* energia juntando nas maos enquanto conjura */
  function junta(p, cor, q, d){ for(var i = 0; i < n(q); i++){ var e = esfera(r(.7, 1.1)), l = r(.35, .5); solta([p[0] + e[0], p[1] + e[1] * .7, p[2] + e[2]], [-e[0] / l, -e[1] * .7 / l, -e[2] / l], l, r(.1, .18), cor, i % 3 ? 0 : 1, .3, 0, 0, r(0, d)); } acende(p[0], p[1] + .4, p[2], cor, 1.6, d + .5); }

  var TEMAS = {
    el_wind_strike_ca: function(p){ junta(p, VENTO, 18, .7); },
    el_wind_strike_fl: function(p, e){ voos.push({ e: e, t: 0, ac: 0, cor: VENTO }); },
    el_wind_strike_ta: function(p, e){
      var i, c = Math.cos(e.yaw), s = Math.sin(e.yaw);
      solta(p, [0, 0, 0], .18, .9, [.2, .3, .42], 0, 2.4);
      for(i = 0; i < n(26); i++){ var a = r(0, 6.283), v = r(5, 11), h = Math.cos(a) * v; solta([p[0] - s * Math.cos(a) * .3, p[1] + Math.sin(a) * .3, p[2] - c * Math.cos(a) * .3], [-s * h + c * r(0, 2), Math.sin(a) * v, -c * h - s * r(0, 2)], r(.3, .5), r(.5, .85), [.45, .68, 1], 1, .5, 3.4, 0); }      /* leque de cortes de ar, de frente para o golpe */
      for(i = 0; i < n(16); i++){ var q = esfera(r(1.4, 3)); solta([p[0] + q[0] * .22, p[1] + q[1] * .22, p[2] + q[2] * .22], [q[0], Math.abs(q[1]) * .7 + .5, q[2]], r(.5, .9), r(.5, .8), [.4, .6, .85], 3, 1.9, 2.2, -.4); }
      acende(p[0], p[1] + .3, p[2], VENTO, 5, .3); },
    el_ice_bolt_ca: function(p){ junta(p, GELO, 18, .8); },
    el_ice_bolt_ta: function(p){
      var i, y = o.chao(p[0], p[2]);
      solta(p, [0, 0, 0], .22, 1.7, GELO, 0, 1.6);
      for(i = 0; i < n(16); i++){ var a = r(0, 6.283), v = r(1.6, 4); solta(p, [Math.cos(a) * v, r(1.5, 4.2), Math.sin(a) * v], r(.5, .85), r(.16, .32), GELO, 2, .7, .6, 9.5, i % 4 ? 0 : r(0, .1)); }      /* lascas que saltam e caem */
      for(i = 0; i < n(14); i++){ var a2 = r(0, 6.283), v2 = r(1.2, 3); solta([p[0], y + r(.4, 1.3), p[2]], [Math.cos(a2) * v2, r(1, 3), Math.sin(a2) * v2], r(.5, .8), r(.14, .28), GELO, 2, .6, .6, 9.5, 2 + r(0, .06)); }      /* o gelo quebra junto com o nativo */
      for(i = 0; i < n(9); i++){ var b = r(0, 6.283), w = r(.5, 1.3); solta([p[0] + Math.cos(b) * .5, y + .25, p[2] + Math.sin(b) * .5], [Math.cos(b) * w, r(.05, .25), Math.sin(b) * w], r(1, 1.7), r(.8, 1.2), [.22, .36, .5], 3, 1.8, 1.6, 0, r(0, .15)); }      /* ar gelado rente ao chao */
      for(i = 0; i < n(12); i++){ var g = r(0, 6.283), R = r(.1, .8); solta([p[0] + Math.cos(g) * R, y + r(.3, 1.8), p[2] + Math.sin(g) * R], [r(-.15, .15), r(-.35, -.1), r(-.15, .15)], r(.8, 1.4), r(.08, .15), [.8, .92, 1], 0, .4, 0, 0, r(.1, .8)); }
      geada(p[0], p[2], 1.15, 3); acende(p[0], p[1] + .3, p[2], GELO, 6, .4); }
  };
  /* [24/12/2026] buffs e maldicoes: a cor e a do proprio efeito do L2; at = quando o golpe principal do nativo aparece */
  function escuro(c, k){ return [c[0] * k, c[1] * k, c[2] * k]; }
  function depois(at, f){ if(!at) return f(); var k = 0; vivos.push(function(dt){ k += dt; if(k < at) return false; f(); return true; }); }
  function vivo(c){ return [c[0] * c[0] * .7, c[1] * c[1] * .7, c[2] * c[2] * .7]; }      /* faisca pequena na cor, sem virar bolinha branca */
  function bencao(p, cor, at, qt){      /* luz que sobe do chao em volta da pessoa */
    var y = o.chao(p[0], p[2]), i; qt = qt || 14;
    for(i = 0; i < n(qt); i++){ var a = r(0, 6.283), R = r(.45, .8); solta([p[0] + Math.cos(a) * R, y + r(0, .5), p[2] + Math.sin(a) * R], [-Math.sin(a) * .5, r(1, 2.1), Math.cos(a) * .5], r(.8, 1.3), r(.07, .15), vivo(cor), i % 3 ? 0 : 1, .3, .5, 0, at + r(0, .5)); }
    for(i = 0; i < n(qt * .4); i++){ var b2 = r(0, 6.283), R2 = r(.4, .7); solta([p[0] + Math.cos(b2) * R2, y + r(0, .3), p[2] + Math.sin(b2) * R2], [0, r(2.2, 3.4), 0], r(.45, .7), r(.24, .4), cor, 1, .3, 1, 0, at + r(0, .3)); }
    solta([p[0], y + 1, p[2]], [0, .4, 0], .5, 1.4, escuro(vivo(cor), .4), 0, 1.5, 0, 0, at); depois(at, function(){ acende(p[0], y + 1.2, p[2], cor, 3.5, .45); }); }
  function maldicao(p, cor, at){      /* nevoa que fecha em volta do alvo e brilho que escorre para baixo */
    var y = o.chao(p[0], p[2]), i;
    for(i = 0; i < n(10); i++){ var a = r(0, 6.283), l = r(.8, 1.3); solta([p[0] + Math.cos(a) * 1.2, y + r(.3, 1.6), p[2] + Math.sin(a) * 1.2], [-Math.cos(a) * .9 - Math.sin(a) * 1.1, r(-.25, .15), -Math.sin(a) * .9 + Math.cos(a) * 1.1], l, r(.7, 1.1), escuro(cor, .55), 3, .8, .5, 0, at + r(0, .3)); }
    for(i = 0; i < n(12); i++){ var b2 = r(0, 6.283), R = r(.3, .7); solta([p[0] + Math.cos(b2) * R, y + r(1.4, 2.1), p[2] + Math.sin(b2) * R], [Math.sin(b2) * .3, r(-1.5, -.6), -Math.cos(b2) * .3], r(.7, 1.1), r(.08, .17), vivo(cor), i % 3 ? 0 : 1, .3, .3, 0, at + r(0, .5)); }
    solta([p[0], y + 1.1, p[2]], [0, 0, 0], .3, 1.5, escuro(vivo(cor), .8), 0, .3, 0, 0, at); depois(at, function(){ acende(p[0], y + 1, p[2], cor, 3.5, .4); }); }
  function estouro(p, cor, at, qt){ var y = o.chao(p[0], p[2]); for(var i = 0; i < n(qt); i++){ var e = esfera(r(2.4, 5)); solta([p[0], y + 1, p[2]], [e[0], Math.abs(e[1]) * .6 + .3, e[2]], r(.35, .6), r(.2, .38), cor, 1, .3, 3, 2, at); } depois(at, function(){ acende(p[0], y + 1.2, p[2], cor, 4, .35); }); }
  var AZUL = [.3, .55, 1], ROXO = [.78, .4, .82], BRASA = [1, .42, .2], OURO = [1, .76, .38], ANIL = [.26, .36, 1], CLARO = [.72, .8, 1];
  [['m_u004_a', AZUL], ['m_u007_a', ROXO], ['m_u008_a', BRASA], ['m_u009_a', VENTO], ['m_u010_a', VENTO], ['m_u016_a', CLARO], ['m_u018_a', ANIL], ['m_u021_a', BRASA], ['m_u030_a', OURO], ['m_u036_a', ANIL], ['m_u044_a', OURO]].forEach(function(q){ TEMAS[q[0]] = function(p){ junta(p, q[1], 16, .7); }; });
  TEMAS.m_u004_b = function(p){ bencao(p, AZUL, 0); };
  TEMAS.m_u007_b = function(p){ maldicao(p, ROXO, .1); };
  TEMAS.m_u008_b = function(p){ bencao(p, BRASA, .4); estouro(p, BRASA, 1.35, 12); };
  TEMAS.m_u009_c = function(p){ maldicao(p, VENTO, 0); };
  TEMAS.m_u010_c = function(p){ var y = o.chao(p[0], p[2]); bencao(p, VENTO, .4, 8); for(var i = 0; i < n(26); i++){ var a = i * .8, l = r(.6, .9), v = r(2.4, 3.6); solta([p[0] + Math.cos(a) * .75, y + i / n(26) * 1.7, p[2] + Math.sin(a) * .75], [-Math.sin(a) * v, r(.5, 1.1), Math.cos(a) * v], l, r(.22, .36), [.4, .6, .85], 1, .4, 2.6, 0, .4 + i * .02); } };
  TEMAS.m_u016_b = function(p){ bencao(p, CLARO, .7); };
  TEMAS.m_u018_b = function(p){ maldicao(p, ANIL, .5); };
  TEMAS.m_u021_b = function(p){ estouro(p, BRASA, 0, 16); };
  TEMAS.m_u030_b = function(p){ bencao(p, OURO, .4); };
  TEMAS.m_u036_b = function(p){ bencao(p, ANIL, .2, 18); };
  TEMAS.m_u044_b = function(p){ bencao(p, OURO, .9, 10); estouro(p, OURO, 2, 10); };
  TEMAS.s_u009_a = function(p){ bencao(p, OURO, 1.4, 10); };
  TEMAS.s_u012_a = function(p){ bencao(p, [1, .3, .24], 1.4, 10); };
  TEMAS.s_u017_b = function(p){ estouro(p, CLARO, 0, 14); bencao(p, CLARO, .1, 8); };
  TEMAS.m_u003_a = TEMAS.s_u020_a = function(p){ junta(p, SANGUE, 16, .7); };
  TEMAS.s_u020_b = function(p){ estouro(p, SANGUE, 0, 12); };
  /* [corpo 24/12/2026] drenos de cadaver: ta = o que estoura no corpo, vo = o que voa ate quem lancou (Corpse Life Drain = o morcego preto do L2; Life Scavenge = a gota de vida) */
  var CORPO = { 46: { ta: ['s_u020_b'], vo: ['s_u020_c'] }, 1151: { ta: [], vo: ['m_u003_c', 'm_u003_b'] } };
  V.corpoPrepara = function(id){ var c = CORPO[id]; if(c && window.L2FX) c.ta.concat(c.vo).forEach(function(n){ L2FX.carregado(n); }); };      /* baixa a malha antes, para o morcego aparecer ja na 1a vez */
  V.temas = TEMAS; V.solta = solta;
  V.toca = function(nome, q, ef){ if(!o || !TEMAS[nome]) return; try { TEMAS[nome](ef.origem(), ef); } catch(e){ if(!V._av){ V._av = 1; console.warn('VfxL2', nome, e); } } };

  /* a vida roubada volta: q.d segundos do alvo ate a pessoa, seguindo ela mesmo correndo. morcego = morceguinhos; senao gotas de sangue (como no L2) */
  /* o morcego sai de quem lancou, vai ate o corpo em q.ida segundos, e dali comeca a volta */
  function vai(q){
    var k = 0, a = q.alvo && q.alvo(), g = new T.Group(); if(!a) a = q; a = { x: a.x, y: a.y, z: a.z };
    g.position.set(a.x, a.y, a.z); g.userData.face = Math.atan2(q.x - a.x, q.z - a.z); o.cena.add(g); CORPO[q.id].vo.forEach(function(n){ L2FX.toca(n, { segue: g, voa: true, face: g.userData.face, escala: 1.6 }); });
    vivos.push(function(dt){ k += dt / q.ida; var u = Math.min(1, k); g.position.set(a.x + (q.x - a.x) * u, a.y + (q.y - a.y) * u + Math.sin(u * 3.1416) * .5, a.z + (q.z - a.z) * u);
      if(k < 1) return false; o.cena.remove(g); V.volta(Object.assign({}, q, { ida: 0, d: Math.max(.3, q.d - q.ida) })); return true; });
  }
  V.volta = function(q){
    if(!o) { if(q.chegou) setTimeout(q.chegou, q.d * 1000); return; }
    if(q.ida && CORPO[q.id] && window.L2FX && L2FX.pronto) return vai(q);
    var k = 0, bs = [], qt = q.morcego && window.ElementalFX && ElementalFX.morcego ? (leve() ? 3 : 5) : 0, G = qt || (leve() ? 5 : 9), i, L = [], fim = false;
    for(i = 0; i < G; i++) L.push({ a: r(0, 6.283), r: r(.5, 1.3), h: r(.3, 1.3), at: i / G * .16, ac: 0, ant: null });
    for(i = 0; i < qt; i++){ var b = ElementalFX.morcego(r(1.7, 2.2)); b.visible = false; o.cena.add(b); bs.push(b); }
    var nat = CORPO[q.id], voo = null, va = null, FIO = [.62, .015, .03];      /* dreno de cadaver: fios finos de sangue acompanhando o efeito nativo */
    for(i = 0; i < n(12); i++){ var e = esfera(r(1.2, 3)); solta([q.x, q.y, q.z], [e[0], Math.abs(e[1]) + .6, e[2]], r(.4, .7), nat ? r(.12, .24) : r(.2, .36), nat ? FIO : SANGUE, nat ? 1 : i % 2, .4, 1.5, 6); }      /* a mordida */
    acende(q.x, q.y + .3, q.z, SANGUE, 4, .3);
    if(nat && window.L2FX && L2FX.pronto){
      nat.ta.forEach(function(n){ L2FX.toca(n, { x: q.x, y: q.y, z: q.z }); });
      voo = new T.Group(); voo.position.set(q.x, q.y, q.z); voo.userData.face = 0; o.cena.add(voo); nat.vo.forEach(function(n){ L2FX.toca(n, { segue: voo, voa: true, face: 0, escala: q.id === 1151 ? 1.6 : 1.3 }); }); }
    vivos.push(function(dt){
      k += dt / q.d; var al = q.alvo && q.alvo(), acabou = !al;
      if(voo && al){ var w = Math.min(1, k), e = w * w * (3 - 2 * w), sb = Math.sin(w * 3.1416) * .9, vx = q.x + (al.x - q.x) * e, vz = q.z + (al.z - q.z) * e; voo.position.set(vx, q.y + (al.y - q.y) * e + sb, vz); if(!va) va = Math.atan2(al.x - q.x, al.z - q.z); voo.userData.face = va; }
      if(voo && (k >= 1 || acabou)){ o.cena.remove(voo); voo = null; }
      if(al) L.forEach(function(g, i){
        var u = Math.max(0, Math.min(1, (k - g.at) / (1 - g.at - (1 - i / G) * .08))), s = u * u * (3 - 2 * u), abre = Math.sin(Math.min(1, u * 1.15) * 3.1416), px = Math.cos(g.a + u * 3) * g.r * abre, pz = Math.sin(g.a + u * 3) * g.r * abre;
        var x = q.x + (al.x - q.x) * s + px, y = q.y + (al.y - q.y) * s + g.h * abre, z = q.z + (al.z - q.z) * s + pz;
        if(bs[i]){ var b = bs[i]; b.visible = u > 0 && u < 1; b.bate(dt); if(g.ant) b.mira(x - g.ant[0], y - g.ant[1], z - g.ant[2]); b.position.set(x, y, z); b.alfa(Math.min(1, u * 10)); }
        if(u > 0 && u < 1){ g.ac += dt * (leve() ? 20 : 48); while(g.ac > 1){ g.ac--; solta([x + r(-.04, .04), y - .05, z + r(-.04, .04)], [r(-.2, .2), r(-.3, .1), r(-.2, .2)], r(.28, .5), nat ? r(.09, .17) : bs[i] ? r(.16, .28) : r(.24, .4), nat ? FIO : SANGUE, 0, .2, 0, nat ? .3 : 1); } }
        if(u >= 1 && !g.fim){ g.fim = true; solta([al.x, al.y, al.z], [0, .3, 0], .28, nat ? .28 : .55, nat ? FIO : SANGUE, 0, .3); }
        g.ant = [x, y, z]; });
      if(k < 1 && !acabou) return false;
      bs.forEach(function(b){ b.solta(); }); if(!acabou && !fim){ fim = true; for(var i = 0; i < n(12); i++){ var a = r(0, 6.283); solta([al.x + Math.cos(a) * .45, al.y - r(.2, .9), al.z + Math.sin(a) * .45], [0, r(.8, 1.8), 0], r(.4, .7), r(.09, .17), SANGUE, i % 3 ? 0 : 1, .3, 1, 0, r(0, .15)); } acende(al.x, al.y, al.z, SANGUE, 3, .3); if(q.chegou) q.chegou(); }
      return true; });
  };
  V.tick = function(dt){
    if(!o) return; dt = Math.min(dt, .1); t += dt; var i;
    for(i = vivos.length - 1; i >= 0; i--){ var f = true; try { f = vivos[i](dt); } catch(e){ if(!V._av2){ V._av2 = 1; console.warn('VfxL2', e); } } if(f) vivos.splice(i, 1); }
    for(i = voos.length - 1; i >= 0; i--){
      var w = voos[i], ob = w.e.o.segue; w.t += dt; if(!ob || !ob.parent || w.e.parando || w.t > 6){ voos.splice(i, 1); continue; }
      var p = w.e.origem(), ant = w.p || p, q = Math.min(8, (w.ac += dt * (leve() ? 34 : 80)) | 0); w.ac -= q | 0;
      for(var j = 0; j < q; j++){ var u = j / Math.max(1, q), g = (w.t - dt * u) * 20 + (j % 2) * 3.1416, c = Math.cos(w.e.yaw), s = Math.sin(w.e.yaw), R = .24, h = Math.cos(g) * R;      /* dois fios de ar em espiral atras do golpe */
        solta([p[0] + (ant[0] - p[0]) * u - s * h, p[1] + (ant[1] - p[1]) * u + Math.sin(g) * R, p[2] + (ant[2] - p[2]) * u - c * h], [-s * Math.cos(g) * .5 + c * 2.4, Math.sin(g) * .5, -c * Math.cos(g) * .5 - s * 2.4], r(.28, .46), r(.2, .34), [.26, .42, .62], 1, .3, 2, 0); }
      w.p = p; acende(p[0], p[1], p[2], w.cor, 2.4, .12);
    }
    mat.uniforms.uT.value = t; malha.visible = t < ate; if(V._sujo){ V._sujo = false; for(var k in A) A[k].needsUpdate = true; }
    if(o.luz && luz.k){ luz.t += dt; var f2 = 1 - luz.t / luz.d; if(f2 <= 0){ o.luz.intensity = 0; luz.k = 0; } else { o.luz.position.set(luz.x, luz.y, luz.z); o.luz.color.setRGB(luz.cor[0], luz.cor[1], luz.cor[2]); o.luz.intensity = luz.k * f2 * 3; } }
  };
})();
