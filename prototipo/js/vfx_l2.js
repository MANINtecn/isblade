/* VfxL2 [24/12/2026] LEI DAS SKILLS (Icaro): a skill e a do L2; aqui entra so o acabamento moderno e leve POR CIMA do efeito nativo (luz, particulas, rastro, impacto).
   Como liga: L2FX.toca(nome) chama VfxL2.toca; TEMAS diz o acabamento pelo nome do efeito nativo. Quem nao esta em TEMAS continua so com o nativo.
   Custo: TODAS as particulas saem num unico desenho (a conta do movimento e da placa de video); sem luz nova na cena (reaproveita a lampada que ja existe).
   volta({x, y, z, alvo(), d, morcego, chegou}) = a vida roubada vindo do alvo ate quem lancou, seguindo a pessoa.
   golpe(sk, x, z, {px, pz, face, part, parts, tam, meu}) = impacto de skill de golpe no alvo; o rastro da arma e do escudo sai sozinho (acompanha).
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
    iniGolpes(); if(window.L2FX) L2FX.aoTocar = V.toca;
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
  /* [26/12/2026] buffs, curas e provocacoes dos tanks: coluna de luz curta, brilho que sobe e onda no chao, na cor do efeito nativo */
  function pilar(p, cor, at, h){ var y = o.chao(p[0], p[2]), i; for(i = 0; i < n(10); i++){ var a = i / n(10) * 6.283, R = r(.55, .95); solta([p[0] + Math.cos(a) * R, y + r(0, .3), p[2] + Math.sin(a) * R], [0, r(3.4, 5) * (h || 1), 0], r(.5, .8), r(.4, .7), cor, 1, .2, 1.4, 0, at + r(0, .25)); } }
  function ondaChao(p, cor, at, R){ placa([p[0], o.chao(p[0], p[2]) + .09, p[2]], [1, 0, 0], [0, 0, 1], R * 2, .5, cor, 0, at); }
  var SANTO = [1, .86, .56], LARANJA = [1, .5, .22], FERRO = [.95, .62, .72], SOL = [1, .58, .16];
  TEMAS.wh_holy_weapon_ta = function(p){ ondaChao(p, SANTO, 0, 2.6); ondaChao(p, escuro(SANTO, .6), .18, 3.4); pilar(p, SANTO, 0, 1.2); bencao(p, SANTO, .1, 26); };      /* Angelic Icon e Holy Weapon (o cliente usa o mesmo efeito) */
  TEMAS.mo_ultimate_defence_ca = function(p, e){ if(!e.o._par && window.L2FX) L2FX.toca('mo_ultimate_defence_ta', { x: p[0], y: p[1], z: p[2], _par: true }); ondaChao(p, FERRO, 0, 2.4); pilar(p, FERRO, .05, .7); estouro(p, FERRO, 0, 16); bencao(p, FERRO, .15, 12); };      /* no L2 os dois saem juntos no alvo; o servidor so manda o primeiro */
  TEMAS.mo_vengence_ca = function(p){ ondaChao(p, LARANJA, 0, 3); ondaChao(p, escuro(RUBRO, .8), .15, 4.4); estouro(p, LARANJA, .05, 26); pilar(p, LARANJA, .05, .8); };
  TEMAS.wh_greater_heal_ta = function(p){ ondaChao(p, SANTO, .05, 1.7); bencao(p, SANTO, .1, 20); };
  TEMAS.wh_heal_ta = function(p){ bencao(p, SANTO, .1, 10); };
  TEMAS.mo_majesty_ta = function(p){ ondaChao(p, SOL, 0, 2); pilar(p, SOL, 0, .8); bencao(p, SOL, .1, 10); };
  TEMAS.mo_iron_will_ta = function(p){ ondaChao(p, CLARO, 0, 1.8); bencao(p, CLARO, .1, 12); };
  TEMAS.mo_war_cry_ta = function(p){ ondaChao(p, SOL, 0, 2.2); estouro(p, SOL, 0, 12); };
  TEMAS.mo_battle_roar_ta = function(p){ ondaChao(p, SOL, 0, 2.4); estouro(p, SOL, 0, 16); };
  TEMAS.mo_reflect_damage_ta = function(p){ estouro(p, FERRO, .1, 14); bencao(p, FERRO, .1, 8); };
  TEMAS.ph_hate_ta = function(p){ ondaChao(p, RUBRO, 0, 2.2); estouro(p, LARANJA, 0, 14); };
  TEMAS.wh_resurrection_ta = function(p){ bencao(p, SANTO, 0, 14); ondaChao(p, SANTO, 2.75, 2.4); pilar(p, SANTO, 2.75, 1.2); };
  TEMAS.at_shield_slam_ta = function(p){ if(V._emGolpe) return; var S = window.S || {}, perto = Math.hypot(p[0] - S.px, p[2] - S.pz) < 6; V.golpe({ l2: { id: 353 }, fxl2: { ta: ['at_shield_slam_ta'] } }, p[0], p[2], { px: perto ? S.px : p[0], pz: perto ? S.pz : p[2] - 1, nativo: false, meu: perto }); };      /* chega pelo aviso do servidor (debuff), sem direcao */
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
  /* ================= [26/12/2026] PESO NOS GOLPES (dono: "Shield Stun, ele mexe o braco e so"; "toda skill tem efeito") =================
     Vale para TODA skill de golpe, pelo tipo dela (V.tipo), por cima do efeito nativo do alvo (at_shield_stun_ta, p_u004_a...): clarao curto no contato, faiscas na direcao do golpe,
     onda de choque na escudada e no atordoamento, risco do corte/estocada e rastro da arma ou do escudo. So visual: nada aqui muda tempo, recarga nem area.
     V.golpe(sk, x, z, {px, pz, face, part, parts, tam, meu, nativo})  = o golpe acertou em (x, z).   Custo: 1 desenho a mais (placas) + 1 do rastro, sempre os mesmos objetos. */
  var NP = 28, pg, pm, pB = {}, pprox = 0, pate = 0, fita = null;
  /* placa: forma 0 onda (anel que abre), 1 risco do corte (meia-lua que varre), 2 risco reto (estocada, flecha) */
  var PVS = 'attribute vec4 b0; attribute vec4 b1; attribute vec4 b2; attribute vec4 b3; uniform float uT; varying vec2 q; varying vec3 vC; varying float vU; varying float vF; varying float vS;' +
    ' void main(){ float u = (uT - b0.w) / b1.w; if(u < 0.0 || u >= 1.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } q = position.xy * 2.0; vC = b3.xyz; vU = u; vF = b3.w; vS = b0.w * 7.3 + b2.w;' +
    ' vec3 p = b0.xyz + (b1.xyz * position.x + b2.xyz * position.y) * b2.w; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; if(b1.y == 0.0 && b2.y == 0.0){ vec4 g = projectionMatrix * vec4(mv.xyz * (1.0 - 0.7 / max(1.5, length(mv.xyz))), 1.0); gl_Position.z = g.z / g.w * gl_Position.w; } }';      /* onda deitada: a profundidade vem 0,7 m para a camera, senao o relevo corta o anel */
  var PFS = 'varying vec2 q; varying vec3 vC; varying float vU; varying float vF; varying float vS; void main(){ float k = 0.0, b = 0.0, f = 1.0 - vU;' +
    ' if(vF < 0.5){ float r = length(q), R = 0.94 - 0.76 * f * f * f, w = 0.05 + 0.2 * f, d = R - r; if(d < -0.05 || r > 1.0) discard; float a = atan(q.y, q.x); float fio = 0.62 + 0.38 * sin(a * 11.0 + vS) * sin(a * 23.0 - vS * 2.0);' +
    '   k = (d < 0.0 ? 1.0 + d * 20.0 : exp(-d / w) * mix(1.0, fio, min(1.0, d * 6.0))) * f * sqrt(f); b = exp(-abs(d) * 30.0) * f; }' +
    ' else if(vF < 1.5){ float x = q.x, c = 0.62 * (1.0 - x * x) - 0.3, larg = max(0.001, 0.3 * (1.0 - x * x)); float d = (c - q.y) / larg; if(d < -0.25 || d > 1.0) discard;' +
    '   float cab = min(1.0, vU * 3.4) * 2.6 - 1.3, atr = clamp((cab - x) * 3.0, 0.0, 1.0), sai = clamp(1.0 - (vU * 2.4 - 0.7 - x * 0.7), 0.0, 1.0); k = (d < 0.0 ? 1.0 + d * 4.0 : (1.0 - d) * (1.0 - d)) * atr * sai * (1.0 - x * x); b = exp(-abs(d) * 9.0) * atr * sai * (1.0 - x * x); }' +
    ' else { float x = q.x, y = abs(q.y), larg = 0.34 * (1.0 - abs(x)) * (0.35 + 0.65 * f); if(y > larg) discard; float d = y / larg; k = (1.0 - d) * (1.0 - d) * f * (0.4 + 0.6 * smoothstep(-1.0, 0.4, x)); b = exp(-d * 7.0) * f; }' +
    ' gl_FragColor = vec4((vC * k + vec3(1.0) * b * 0.55) * 1.35, 1.0); }';
  function iniGolpes(){
    pg = new T.InstancedBufferGeometry(); pg.copy(new T.PlaneGeometry(1, 1)); pg.instanceCount = NP;
    ['b0', 'b1', 'b2', 'b3'].forEach(function(k){ pB[k] = new T.InstancedBufferAttribute(new Float32Array(NP * 4), 4); pB[k].setUsage(T.DynamicDrawUsage); pg.setAttribute(k, pB[k]); }); for(var i = 0; i < NP; i++){ pB.b0.setW(i, -99); pB.b1.setW(i, 1); }
    var mt = new T.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uT: mat.uniforms.uT } });
    pm = new T.Mesh(pg, mt); pm.frustumCulled = false; pm.renderOrder = 7; pm.visible = false; o.cena.add(pm); fita = novaFita();
  }
  /* placa em p, com os lados ao longo de U e V (vetores de tamanho 1), s metros de lado */
  function placa(p, U, W, s, l, c, f, b){ var i = pprox; pprox = (pprox + 1) % NP; b = b || 0; pB.b0.setXYZW(i, p[0], p[1], p[2], t + b); pB.b1.setXYZW(i, U[0], U[1], U[2], l); pB.b2.setXYZW(i, W[0], W[1], W[2], s); pB.b3.setXYZW(i, c[0], c[1], c[2], f); pate = Math.max(pate, t + b + l); V._sujoP = true; }
  /* ---------- rastro da arma ou do escudo: uma fita so, com curva suave entre os quadros ---------- */
  function novaFita(){
    var P = 10, SUB = 3, N2 = (P - 1) * SUB + 1, g = new T.BufferGeometry(), I = [], uv = new Float32Array(N2 * 4), i; for(i = 0; i < N2 - 1; i++){ var q = i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    for(i = 0; i < N2; i++){ uv[i * 4] = uv[i * 4 + 2] = i / (N2 - 1); uv[i * 4 + 3] = 1; }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(N2 * 6), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(I);
    var m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uC: { value: new T.Vector3(1, 1, 1) }, uK: { value: 0 }, uE: { value: 0 } },
      fragmentShader: 'uniform vec3 uC; uniform float uK; uniform float uE; varying vec2 q; void main(){ float a = (1.0 - q.x) * smoothstep(0.0, mix(0.03, 0.3, uE), q.x), y = q.y, corpo = mix(y * y * y * 0.75, (1.0 - (y * 2.0 - 1.0) * (y * 2.0 - 1.0)) * 0.55, uE), fio = mix(smoothstep(0.86, 0.97, y) * (1.0 - smoothstep(0.985, 1.0, y)), pow(1.0 - abs(y * 2.0 - 1.0), 6.0) * 0.4, uE); gl_FragColor = vec4((uC * corpo * a * a * 0.8 + vec3(1.0) * fio * a * a * a * 0.8) * uK, 1.0); }' }));
    m.frustumCulled = false; m.renderOrder = 7; m.visible = false; o.cena.add(m); return { m: m, P: P, SUB: SUB, pts: [], k: 0 };
  }
  function fitaTick(on, a, b, cor, esc, dt){
    var F = fita, L = F.pts, i, j, s; if(on){ if(!F.k) L.length = 0; F.k = 1; L.unshift([a.x, a.y, a.z, b.x, b.y, b.z]); if(L.length > F.P) L.length = F.P; F.m.material.uniforms.uC.value.set(cor[0], cor[1], cor[2]); F.m.material.uniforms.uE.value = esc ? 1 : 0; }
    else if(F.k){ F.k = Math.max(0, F.k - dt / .16); if(!F.k) L.length = 0; }
    var n2 = L.length; F.m.visible = n2 > 2 && F.k > 0; if(!F.m.visible) return; F.m.material.uniforms.uK.value = F.k;
    var A2 = F.m.geometry.attributes.position, X = A2.array, k = 0, Q = function(i){ return L[Math.max(0, Math.min(n2 - 1, i))]; };
    for(i = 0; i < F.P - 1; i++) for(s = 0; s < F.SUB + (i === F.P - 2 ? 1 : 0); s++){ var u = s / F.SUB, p0 = Q(i - 1), p1 = Q(i), p2 = Q(i + 1), p3 = Q(i + 2); for(j = 0; j < 6; j++) X[k++] = .5 * (2 * p1[j] + (p2[j] - p0[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * u * u * u); }
    A2.needsUpdate = true;
  }
  /* ---------- que golpe e este ---------- */
  var DOURADO = [1, .74, .42], ACO = [.55, .72, 1], AZULF = [.3, .62, 1], RUBRO = [1, .36, .14], SONICO = [1, .5, .74], VENTOF = [.7, .85, 1];
  var CORTA = { at_shield_stun_ta: DOURADO, at_shield_slam_ta: DOURADO, at_stun_attack_ta: DOURADO, at_shock_blast_ta: RUBRO, at_shock_blast_ra: RUBRO, at_sting_ta: RUBRO, s_u001_b: AZULF, p_u004_a: ACO, at_fatal_strike_ta: ACO, s_u015_a: SONICO, s_u015_b: SONICO, at_sonic_rage_ta: SONICO, m_u006_d: RUBRO, m_u006_e: RUBRO, s_u003_b: VENTOF, s_u509_b: [1, .62, .3], s_u509_c: [1, .62, .3] };      /* cor tirada do efeito nativo do alvo */
  V.tipo = function(sk){
    var l = sk.l2 || {}, f = sk.fxl2 || {}, ta = (f.ta || [])[0] || '';
    if(sk.proj && sk.proj.flecha || (l.armas || []).indexOf('BOW') >= 0 && (l.armas || []).length === 1) return 'flecha';
    if(l.id === 92 || l.id === 352 || l.id === 353) return 'escudo';
    if(/stun_attack|shield_stun|shock_blast/.test(ta) || l.tipo === 'STUN') return 'pancada';
    if(l.tipo === 'BLOW' || /at_sting/.test(ta)) return 'estocada';
    return 'corte'; };
  V.cor = function(sk){ var f = (sk.fxl2 && sk.fxl2.ta) || []; for(var i = 0; i < f.length; i++) if(CORTA[f[i]]) return CORTA[f[i]]; return ACO; };
  function norm(v){ var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cone(p, D, abre, q, v0, v1, c, s0, s1, cai){ for(var i = 0; i < n(q); i++){ var e = esfera(abre), d = norm([D[0] + e[0], D[1] + e[1], D[2] + e[2]]), v = r(v0, v1); var k = r(.2, .55), g = r(.45, .8); solta([p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k], [d[0] * v, d[1] * v, d[2] * v], r(.22, .46), r(s0, s1), [c[0] * g, c[1] * g, c[2] * g], 1, .3, 3.2, cai == null ? 7 : cai); } }
  function poeira(x, z, q, v, c){ var y = o.chao(x, z); for(var i = 0; i < n(q); i++){ var a = r(0, 6.283), w = r(v * .6, v); solta([x + Math.cos(a) * .35, y + .18, z + Math.sin(a) * .35], [Math.cos(a) * w, r(.1, .5), Math.sin(a) * w], r(.5, .85), r(.7, 1.1), c || [.34, .29, .22], 3, 1.9, 2.4, 0); } }
  V.golpe = function(sk, x, z, q){
    if(!o || !pm || !sk) return; q = q || {}; try {
      var tp = V.tipo(sk), c = V.cor(sk), tam = Math.max(.7, Math.min(2.6, q.tam || 1)), dx = x - (q.px != null ? q.px : x), dz = z - (q.pz != null ? q.pz : z), L = Math.hypot(dx, dz), face = L > .2 ? Math.atan2(dx, dz) : (q.face || 0);
      var D = [Math.sin(face), 0, Math.cos(face)], S2 = [Math.cos(face), 0, -Math.sin(face)], C2 = [0, 1, 0], y0 = o.chao(x, z), rec = Math.min(L * .5, .45 * tam), p = [x - D[0] * rec, y0 + 1.15 * tam, z - D[2] * rec], fim = !q.part || q.part === q.parts, m = Math.min(1.5, .75 + tam * .25);
      if(t - (V._tG || -9) > .25){ V._tG = t; V._nG = 0; } var nG = V._nG++;      /* golpe em area pegando muitos: do 4o alvo em diante so o basico */
      if(q.nativo !== false && nG < (leve() ? 2 : 4) && sk.fxl2 && window.L2FX && (!q.part || q.part === 1 || !leve())){ V._emGolpe = true; try { (sk.fxl2.ta || []).forEach(function(nm){ if(L2FX.tem(nm)) L2FX.toca(nm, { x: p[0], y: p[1], z: p[2], face: face, escala: Math.min(1.7, m) }); }); } finally { V._emGolpe = false; } }
      if(nG > 6) return;
      if(tp === 'escudo' || tp === 'pancada'){
        solta(p, [0, 0, 0], .1, 1 * m, [.3, .23, .13], 0, 1.7); placa(p, S2, C2, 2.7 * m, .26, escuro(c, .7), 0); placa([p[0] + D[0] * .5, p[1], p[2] + D[2] * .5], S2, C2, 3.4 * m, .32, escuro(c, .3), 0, .05);
        if(nG < 3){ placa([x, y0 + .09, z], [1, 0, 0], [0, 0, 1], 4.2 * m, .4, escuro(c, .5), 0, .03); poeira(x, z, 8, 3.2); }
        cone(p, D, .75, 18, 5, 12, escuro(c, .75), .26, .48); cone(p, C2, 1, 8, 2, 5, [1, .9, .7], .2, .32, 12);
        if(tp === 'pancada') risco(p, D, S2, c, 2.6 * m, q);
        acende(p[0], p[1] + .2, p[2], c, 7, .22);
      } else if(tp === 'estocada'){
        solta(p, [0, 0, 0], .1, .9 * m, escuro(c, .5), 0, 1.6); placa([p[0] + D[0] * .35, p[1], p[2] + D[2] * .35], D, C2, 3 * m, .2, c, 2); placa([p[0] + D[0] * .35, p[1], p[2] + D[2] * .35], D, S2, 3 * m, .2, c, 2); placa(p, S2, C2, 1.5 * m, .22, escuro(c, .8), 0);
        cone(p, D, .32, 18, 7, 14, c, .28, .5, 4); acende(p[0], p[1], p[2], c, 5, .18);
      } else if(tp === 'flecha'){
        solta(p, [0, 0, 0], .1, .8 * m, escuro(c, .5), 0, 1.5); placa(p, D, C2, 2.2 * m, .16, c, 2); placa(p, S2, C2, 1.7 * m, .24, escuro(c, .8), 0); cone(p, [-D[0], .35, -D[2]], .7, 12, 3, 7, c, .22, .38); 
        for(var i = 0; i < n(5); i++){ var e = esfera(1); solta(p, [e[0] * 2 - D[0] * 1.5, r(1, 3), e[2] * 2 - D[2] * 1.5], r(.4, .6), r(.1, .17), [.8, .68, .5], 2, .8, .8, 9.5); } acende(p[0], p[1], p[2], c, 4, .16);
      } else {
        solta(p, [0, 0, 0], .1, 1 * m, escuro(c, .45), 0, 1.6); var Dc = risco(p, D, S2, c, 3 * m, q); cone(p, norm([D[0] * .55 + Dc[0], D[1] * .55 + Dc[1], D[2] * .55 + Dc[2]]), .42, fim ? 20 : 11, 6, 13, c, .28, .52, 5); if(fim && nG < 3) placa(p, S2, C2, 1.9 * m, .22, escuro(c, .45), 0); acende(p[0], p[1], p[2], c, 5, .18);
      }
      if(q.meu && window.S && nG < 1) window.S.shake = Math.max(window.S.shake || 0, tp === 'escudo' || tp === 'pancada' ? .3 : tp === 'flecha' ? .08 : .18);
    } catch(e){ if(!V._av3){ V._av3 = 1; console.warn('VfxL2 golpe', e); } }
  };
  /* o risco do corte segue o caminho de verdade da lamina; sem lamina a vista, alterna a inclinacao a cada golpe */
  function risco(p, D, S2, c, s, q){
    var U = null, L = q.meu && fita && !fita.m.material.uniforms.uE.value ? fita.pts : []; if(L.length > 3){ var a = L[0], b = L[Math.min(L.length - 1, 4)], v = [a[3] - b[3], a[4] - b[4], a[5] - b[5]], k = v[0] * D[0] + v[2] * D[2]; v = [v[0] - D[0] * k, v[1], v[2] - D[2] * k]; if(Math.hypot(v[0], v[1], v[2]) > .35) U = norm(v); }
    if(!U){ var g = ((q.part || 1) % 2 ? -.55 : .55) + r(-.12, .12), sg = (q.part || 1) % 2 ? 1 : -1; U = [S2[0] * Math.cos(g) * sg, Math.sin(g) * sg, S2[2] * Math.cos(g) * sg]; }
    var W = [D[1] * U[2] - D[2] * U[1], D[2] * U[0] - D[0] * U[2], D[0] * U[1] - D[1] * U[0]], dt2 = .35; W = norm([W[0] + D[0] * dt2, W[1] + D[1] * dt2, W[2] + D[2] * dt2]); placa(p, U, W, s, .24, c, 1); return U; }
  /* golpe girando em volta (Whirlwind, Thunder Storm, Tribunal...): onda no chao ate o alcance da skill */
  V.giro = function(sk, x, z){ if(!o || !pm) return; var c = V.cor(sk), y = o.chao(x, z), R = Math.min(9, (sk.range || 3) + .6); placa([x, y + .1, z], [1, 0, 0], [0, 0, 1], R * 2, .38, escuro(c, .75), 0); placa([x, y + 1, z], [1, 0, 0], [0, 0, 1], R * 1.8, .3, escuro(c, .4), 0, .03); poeira(x, z, 10, R * 1.6); };
  /* ---------- acompanha o golpe do proprio jogador: rastro e o efeito de conjurar (Casting do L2), que nos lutadores so saia no acerto (golpe) ou nunca (buff, cura, provocar) ---------- */
  var ult = null, tA, tB, tM;
  /* [30/12/2026] flecha das skills de arco: a flecha brilhante do L2 (js/flecha_l2.js) com um fio de luz continuo que afina atras dela, brilho na ponta, poucas fagulhas e a luz andando junto.
     Ataque padrao nao passa por aqui (no L2 ele nao tem efeito na flecha) */
  var fioG, fioM;
  function fio(c){
    if(!fioG){ var S = 16, P = [], I = [], i; for(i = 0; i <= S; i++){ var uu = Math.pow(i / S, 1.6); P.push(uu, -1, 0, uu, 1, 0); if(i < S){ var q = i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      fioG = new T.BufferGeometry(); fioG.setAttribute('position', new T.Float32BufferAttribute(P, 3)); fioG.setIndex(I);
      fioM = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uC: { value: new T.Vector3(1, 1, 1) }, uL: { value: 1 } },
        vertexShader: 'uniform float uL; varying vec2 q; void main(){ q = position.xy; vec3 d = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0)); vec3 p = (modelMatrix * vec4(0.0, 0.0, 0.62, 1.0)).xyz - d * position.x * uL; vec3 l = normalize(cross(d, cameraPosition - p)); p += l * position.y * mix(0.13, 0.03, position.x) * smoothstep(0.0, 0.16, position.x); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
        fragmentShader: 'uniform vec3 uC; varying vec2 q; void main(){ float y = 1.0 - q.y * q.y, m = pow(y, 5.0), f = (1.0 - q.x) * (1.0 - q.x) * smoothstep(0.0, 0.1, q.x); gl_FragColor = vec4((uC * y * 0.55 + mix(uC, vec3(1.0), 0.6) * m * 0.7) * f, 1.0); }' }); }
    var h = new T.Mesh(fioG, fioM); h.frustumCulled = false; h.renderOrder = 7; h.userData.fixo = true; h.userData.L = .1; h.onBeforeRender = function(){ fioM.uniforms.uC.value.set(c[0], c[1], c[2]); fioM.uniforms.uL.value = h.userData.L; fioM.uniformsNeedUpdate = true; }; return h;
  }
  V.flecha = function(g, sk){ if(!o || !pm) return; var c = V.cor(sk), a = null, ac = 0, tot = 0, d = [Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y)], h = fio(c); g.add(h);
    vivos.push(function(dt){ if(!g.parent) return true; var p = [g.position.x, g.position.y, g.position.z], i, e;
      if(!a){ a = p; for(i = 0; i < n(12); i++){ e = esfera(1); solta(p, [d[0] * 3 + e[0] * 2.4, e[1] * 2.4, d[2] * 3 + e[2] * 2.4], r(.2, .36), r(.16, .3), c, 1, .3, 4); } acende(p[0], p[1], p[2], c, 5, .2); return false; }
      var L = Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]), q = Math.min(4, (ac += L * (leve() ? .5 : 1.1)) | 0); ac -= q; tot += L; h.userData.L = Math.min(leve() ? 2.4 : 3.4, .1 + tot);
      for(i = 0; i < q; i++){ e = esfera(1); var u = r(0, 1); solta([p[0] + (a[0] - p[0]) * u, p[1], p[2] + (a[2] - p[2]) * u], [d[0] * 5 + e[0] * 1.2, e[1] * 1.2, d[2] * 5 + e[2] * 1.2], r(.18, .34), r(.1, .18), c, 1, .2, 5, 1); }
      acende(p[0], p[1], p[2], c, 3, .12); a = p; return false; }); };
  function ehGolpe(sk){ return sk.fx === 'golpe' && !sk.suporte; }
  V.jaConjurou = function(sk){ var a = window.S && window.S.anim; return !!(a && a.skill === sk && a._vfxCa); };
  function acompanha(dt){
    var a = window.S && window.S.anim, rig = window.vrm, on = false, sk = a && a.skill; if(!rig || !rig.root) return;
    if(a !== ult){ ult = a; if(sk && sk.fxl2 && !a.conj && !a.item && /^e_s/.test(sk.pose || '') && window.L2FX && L2FX.pronto){ a._vfxCa = true; if(ehGolpe(sk) || sk.suporte) (sk.fxl2.ca || []).forEach(function(nm){ if(!/_(cs|ra)$/.test(nm) && L2FX.tem(nm)) { var W = sk.l2 && sk.l2.armas, arco = !sk.suporte && W && W.indexOf('BOW') >= 0 && rig.root.getObjectByName('Bip01_L_Hand'), dq = Math.max(.4, a.hitT || .5);      /* skill de arco: preso na mao do arco e some quando a flecha sai */
      L2FX.toca(nm, arco ? { segue: arco, cola: 1, vmax: dq, face: window.S.face, dura: dq } : { segue: rig.root, y0: 1, face: window.S.face, dura: dq }); } }); } }
    if(sk && sk.suporte && a._vfxCa && a.hit && !a._vfxCs){ a._vfxCs = true; (sk.fxl2.ca || []).forEach(function(nm){ if(/_(cs|ra)$/.test(nm) && L2FX.tem(nm)) L2FX.toca(nm, { segue: rig.root, y0: 1, face: window.S.face, dura: .5 }); }); }
    if(sk && ehGolpe(sk) && !sk.proj && !sk.area && a.clipMode && a.tt > a.hitT * .4 && a.tt < a.hitT + .14){
      if(!tA){ tA = new T.Vector3(); tB = new T.Vector3(); tM = new T.Vector3(); }
      var esc = V.tipo(sk) === 'escudo', ob = esc ? (rig._ossoEsc || (rig._ossoEsc = rig.root.getObjectByName('Shield_L_Bone') || rig.root.getObjectByName('Bip01_L_Hand'))) : arma(rig);
      if(ob){ ob.updateWorldMatrix(true, false); if(esc){ ob.getWorldPosition(tA); tB.copy(tA); tA.y -= .42; tB.y += .42; } else { var pt = ponta(ob); tA.copy(pt).multiplyScalar(.3); tB.copy(pt); ob.localToWorld(tA); ob.localToWorld(tB); } on = true; fitaTick(true, tA, tB, V.cor(sk), esc, dt); }
    }
    if(!on) fitaTick(false, null, null, null, 0, dt);
  }
  function arma(rig){ var L = [rig.swd1h, rig.stfL2, rig.sword, rig.stf]; for(var i = 0; i < L.length; i++) if(L[i] && L[i].visible && L[i].parent) return L[i]; return null; }
  /* ponta da arma no espaco dela: o canto mais longe da mao ao longo do lado comprido (medido uma vez por modelo) */
  function ponta(ob){
    var g0 = null; ob.traverse(function(c){ if(!g0 && c.isMesh && c.visible) g0 = c.geometry; }); if(!g0) return tM.set(-1, 0, 0); if(ob._ptG === g0) return ob._pt;
    var B = new T.Box3(), b = new T.Box3(), M = new T.Matrix4(), inv = new T.Matrix4(); ob.updateWorldMatrix(true, true); inv.copy(ob.matrixWorld).invert();
    ob.traverse(function(c){ if(c.isMesh && c.geometry){ if(!c.geometry.boundingBox) c.geometry.computeBoundingBox(); b.copy(c.geometry.boundingBox).applyMatrix4(M.multiplyMatrices(inv, c.matrixWorld)); B.union(b); } });
    var e = ['x', 'y', 'z'].map(function(k){ var a = B.min[k], z = B.max[k]; return { k: k, v: Math.abs(a) > Math.abs(z) ? a : z, s: z - a }; }).sort(function(a, z){ return z.s - a.s; })[0];
    ob._pt = new T.Vector3(); ob._pt[e.k] = e.v; ob._ptG = g0; return ob._pt; }
  V.tick = function(dt){
    if(!o) return; dt = Math.min(dt, .1); t += dt; var i; try { acompanha(dt); } catch(e){ if(!V._av4){ V._av4 = 1; console.warn('VfxL2 rastro', e); } }
    for(i = vivos.length - 1; i >= 0; i--){ var f = true; try { f = vivos[i](dt); } catch(e){ if(!V._av2){ V._av2 = 1; console.warn('VfxL2', e); } } if(f) vivos.splice(i, 1); }
    for(i = voos.length - 1; i >= 0; i--){
      var w = voos[i], ob = w.e.o.segue; w.t += dt; if(!ob || !ob.parent || w.e.parando || w.t > 6){ voos.splice(i, 1); continue; }
      var p = w.e.origem(), ant = w.p || p, q = Math.min(8, (w.ac += dt * (leve() ? 34 : 80)) | 0); w.ac -= q | 0;
      for(var j = 0; j < q; j++){ var u = j / Math.max(1, q), g = (w.t - dt * u) * 20 + (j % 2) * 3.1416, c = Math.cos(w.e.yaw), s = Math.sin(w.e.yaw), R = .24, h = Math.cos(g) * R;      /* dois fios de ar em espiral atras do golpe */
        solta([p[0] + (ant[0] - p[0]) * u - s * h, p[1] + (ant[1] - p[1]) * u + Math.sin(g) * R, p[2] + (ant[2] - p[2]) * u - c * h], [-s * Math.cos(g) * .5 + c * 2.4, Math.sin(g) * .5, -c * Math.cos(g) * .5 - s * 2.4], r(.28, .46), r(.2, .34), [.26, .42, .62], 1, .3, 2, 0); }
      w.p = p; acende(p[0], p[1], p[2], w.cor, 2.4, .12);
    }
    pm.visible = t < pate; if(V._sujoP){ V._sujoP = false; for(var k2 in pB) pB[k2].needsUpdate = true; }
    mat.uniforms.uT.value = t; malha.visible = t < ate; if(V._sujo){ V._sujo = false; for(var k in A) A[k].needsUpdate = true; }
    if(o.luz && luz.k){ luz.t += dt; var f2 = 1 - luz.t / luz.d; if(f2 <= 0){ o.luz.intensity = 0; luz.k = 0; } else { o.luz.position.set(luz.x, luz.y, luz.z); o.luz.color.setRGB(luz.cor[0], luz.cor[1], luz.cor[2]); o.luz.intensity = luz.k * f2 * 3; } }
  };
})();
