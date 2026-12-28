/* VenenoL2 [24/12/2026] (ideia do Icaro): Poison, Curse: Poison, Poisonous Cloud e Corpse Plague deixam uma AREA ENVENENADA no chao; quem pisa nela fica com a nevoa e perde vida, quem sai para de perder.
   Visual nativo do L2: a nevoa no corpo e a_u000_a (efeito que o engine.dll do Interlude usa no estado "envenenado", FNAbnormalStat_DOT_POISON); a nevoa do chao e a mesma fumaca espalhada (area_veneno, em l2fx.js).
   O dano e do servidor (server.js pocaVeneno -> mensagens poca/pocaf); aqui so o desenho. [24/12, dono] cada batida mostra o numero (pequeno e lilas: DanoTela 'v') e o veneno e rapido: area.cada s por batida, area.dura s no chao, com o MESMO dano total do L2. [25/12] mata mob; jogador para em 1 de vida.
   init({THREE, cena, mobs(), pos(id), eu(), chao(x,z), bate(p)}); poca({id,a,x,z,r,d,v}); fim(id); corpo(nome, o); tick(dt) */
(function(){
  var o = null, T, L = [], V = window.VenenoL2 = {};
  function leve(){ return !!(window.QUAL && (QUAL.nivel === 'baixa' || QUAL.touch)); }
  V.init = function(op){ o = op; T = op.THREE; if(window.MarcaArea) MarcaArea.init(op); if(window.L2FX){ var iv = setInterval(function(){ if(!L2FX.pronto) return; clearInterval(iv); ['area_veneno', 'corpo_veneno', 'a_u001_a', 'a_u008_a'].forEach(function(n){ L2FX.carregado(n); }); }, 1500); } };
  /* mancha no chao que acompanha o relevo: roxo da fumaca, borda viva para saber o limite */
  var VS = 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var FS = 'uniform float uT; uniform float uK; varying vec2 q; float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }' +
    /* nevoa rasteira: dois ruidos que se torcem devagar em volta do centro, com vaos onde o chao aparece; mais densa perto da borda. O limite exato e o circulo do marca_area.js, que fica aceso */
    ' void main(){ float r = length(q); if(r > 1.0) discard; float g = uT * .22 + r * 1.6, s = sin(g), c = cos(g); vec2 p = vec2(q.x * c - q.y * s, q.x * s + q.y * c);' +
    ' float a = n(p * 2.6 + vec2(uT * .10, 3.0)), b = n(p * 6.5 - vec2(uT * .22, a * 1.6)), w = a * .6 + b * .4; w = smoothstep(.30, .78, w);' +
    ' float dens = w * (.35 + .45 * r) * (1.0 - smoothstep(.80, 1.0, r + (b - .5) * .10)); float fio = pow(1.0 - abs(b - .5) * 2.0, 7.0) * w;' +
    ' vec3 cor = mix(vec3(.10, .03, .15), vec3(.46, .18, .60), clamp(w * .7 + fio * .6, 0.0, 1.0)); gl_FragColor = vec4(cor, clamp(dens + fio * .22 * (1.0 - r), 0.0, .72) * uK);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  function mancha(p){
    var N = 32, A = 6, P = [], U = [], I = [], i, j;
    for(j = 0; j <= A; j++) for(i = 0; i <= N; i++){ var r = j / A, a = i / N * 6.28319, x = Math.cos(a) * r, z = Math.sin(a) * r; P.push(x * p.r, o.chao(p.x + x * p.r, p.z + z * p.r) - p.y + .08, z * p.r); U.push(x, z); }
    for(j = 0; j < A; j++) for(i = 0; i < N; i++){ var k = j * (N + 1) + i; I.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
    var m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uT: { value: 0 }, uK: { value: 0 } } }));
    m.position.set(p.x, p.y, p.z); m.renderOrder = 3; m.frustumCulled = false; o.cena.add(m); return m;
  }
  function tira(p){ if(p.fx) p.fx.para(); if(p.q) p.q.fim(); if(p.m){ o.cena.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); p.m = null; } }
  V.fim = function(id){ L.forEach(function(p){ if(p.id === id){ p.d = Math.min(p.d, p.t + .6); if(p.q){ p.q.fim(); p.q = null; } } }); };
  V.poca = function(m){
    if(!o || !(m.r > 0) || !(m.d > 0)) return; V.fim(m.id);
    var p = { id: m.id, a: m.a, x: m.x, z: m.z, r: m.r, d: m.d, v: m.v || 0, c: m.c || 1, t: 0, t0: performance.now(), k: 0, b: 0, y: o.chao(m.x, m.z) }; p.m = mancha(p); if(window.MarcaArea && MarcaArea.ativo) p.q = MarcaArea.mostra(p.x, p.z, p.r, MarcaArea.cor({ l2: { tipo: 'POISON' } }), p.d + 5, true);
    if(window.L2FX && L2FX.tem('area_veneno')) p.fx = L2FX.toca('area_veneno', { x: p.x, y: p.y, z: p.z, escala: p.r / 5, dura: Math.max(.5, p.d - .8) });
    L.push(p);
  };
  /* efeito nativo no corpo de quem esta sofrendo dano continuo */
  V.corpo = function(nome, q){ if(window.L2FX && L2FX.tem(nome)) L2FX.toca(nome, q); };
  V.noMob = function(m, nome){ if(m && m.g && !m.dead) V.corpo(nome, { segue: m.g, y0: Math.min(2.4, 1.0 * ((m.T && m.T.size) || 1)), escala: Math.max(.8, Math.min(1.8, ((m.T && m.T.size) || 1))), dura: 1.2 }); };
  V.noJogador = function(id, nome){ var q = o && o.pos(id); if(q) V.corpo(nome, { x: q.x, y: q.y + 1.0, z: q.z, dura: 1.2 }); };
  V.dentro = function(x, z){ return L.some(function(p){ return Math.hypot(x - p.x, z - p.z) <= p.r; }); };
  /* numero de uma batida do dano continuo num mob */
  V.numMob = function(m, d, y, cam){ if(m && window.DanoTela) DanoTela.num(d, { x: m.x, y: y, z: m.z, seg: m }, 'v', 'dot' + (m.nid != null ? m.nid : m.id), '', cam); };
  V._L = L;
  V.tick = function(dt){
    if(!o) return;
    for(var i = L.length - 1; i >= 0; i--){
      var p = L[i]; p.t = (performance.now() - p.t0) / 1000;      /* relogio real: com poucos quadros a area nao pode ficar na tela mais que no servidor */
      if(p.t >= p.d){ tira(p); L.splice(i, 1); continue; }
      p.m.material.uniforms.uT.value = p.t; p.m.material.uniforms.uK.value = Math.min(1, p.t / .4, (p.d - p.t) / .5);
      if(p.t < p.b) continue; p.b += p.c; var nevoa = p.t >= p.k; if(nevoa) p.k += 1;      /* batida a cada p.c s; a nevoa no corpo, a cada 1 s */
      var e = o.eu(), D = o.mobs().filter(function(m){ return !m.dead && !m.pet && Math.hypot(m.x - p.x, m.z - p.z) <= p.r + .45; });
      D.sort(function(a, b){ return Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z); });
      if(nevoa) D.slice(0, leve() ? 3 : 6).forEach(function(m){ if(Math.hypot(m.x - e.x, m.z - e.z) < 45) V.noMob(m, 'corpo_veneno'); });
      if(o.bate) try { o.bate(p, D); } catch(_){}
    }
  };
})();
