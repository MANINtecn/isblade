/* MarcaArea [24/12/2026] (dono: "a demarcacao usada ta generica prototipo"): a marca no chao das skills de AREA. Antes eram duas, uma em cima da outra (disco chapado do remote_vis + anel tracejado do elemental_fx).
   Agora e uma so: o circulo magico do proprio cliente do L2 (fx_m_t7015), colado no relevo, na cor do elemento, com a borda fina no raio exato da skill.
   mostra(x, z, r, cor, seg) -> { fim(), q }: aparece desenhando a volta, uma onda anda do centro a borda e chega na hora do golpe, e apaga. No mesmo ponto nao empilha: so acerta o tempo.
   init(op) recebe o mesmo op do VenenoL2 ({THREE, cena, chao(x,z)}). cor(sk) = cor pela natureza da skill. */
(function(){
  var o = null, T, tex = null, L = [], M = window.MarcaArea = { ativo: false };
  var EL = { fogo: [1, .42, .10], agua: [.30, .66, 1], vento: [.50, .92, .86], terra: [.90, .62, .26], luz: [1, .90, .58], sombra: [.62, .28, .95] }, TIPO = { POISON: [.70, .34, 1], BLEED: [1, .16, .16], DOT: [.62, .28, .95], MDOT: [.62, .28, .95] };
  EL[1] = EL.vento; EL[2] = EL.fogo; EL[3] = EL.agua; EL[4] = EL.terra; EL[5] = EL.luz; EL[6] = EL.sombra;      /* numeros do aCis (l2.el) */
  M.cor = function(sk){
    var t = sk && sk.l2 && sk.l2.tipo, e = String((sk && (sk.el || (sk.l2 && sk.l2.el))) || '').toLowerCase(); if(TIPO[t]) return TIPO[t]; if(EL[e]) return EL[e];
    var c = parseInt(String((sk && sk.css) || '').slice(1), 16); return c >= 0 ? [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255] : [1, .82, .4];
  };
  M.init = function(op){ o = op; T = op.THREE; tex = new T.TextureLoader().load('assets/fx/l2/fx_m_t7015.jpg'); tex.anisotropy = 4;      /* vista de lado sem borrar */ M.ativo = true; };
  var VS = 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  /* uS = raio em metros (linha com a mesma grossura em qualquer tamanho); uN = quanto da volta ja foi desenhada; uU = 0..1 ate o golpe */
  var FS = 'uniform sampler2D uX; uniform vec3 uC; uniform float uS, uN, uU, uT, uF, uK; varying vec2 q;' +
    ' float selo(vec2 p, float a){ float s = sin(a), c = cos(a); p = vec2(p.x * c - p.y * s, p.x * s + p.y * c); vec3 t = texture2D(uX, p * .5 + .5).rgb; return smoothstep(.22, .80, t.g) + t.b * t.b * .20; }' +
    ' void main(){ float r = length(q); if(r > 1.0) discard; float m = (1.0 - r) * uS, px = fwidth(m) + .004;' +
    ' float volta = smoothstep(0.0, .06, uN * 1.06 - fract(atan(q.y, q.x) / 6.28319 + .25));' +
    ' float fio = (1.0 - smoothstep(.03, .03 + max(px, .03), abs(m - .07))) + .45 * (1.0 - smoothstep(.012, .012 + max(px, .02), abs(m - .24)));' +
    ' float d = selo(q * 1.06, uT * .16); d = min(d, 1.0) * step(r, .985);' +
    ' float on = exp(-pow((r - uU) * uS * 1.5, 2.0)) * step(r, uU + .2) * .30 * step(.001, uU);' +
    ' float luz = (fio + d * .8) * volta + on + exp(-m * 3.2) * .22 * volta;' +
    ' luz *= 1.0 + uF * 1.1; float base = .15 * smoothstep(.15, 1.0, r) * volta;' +                         /* leve sombra por baixo: a marca se le ate no gramado claro */
    ' float a = clamp(luz + base, 0.0, 1.0); vec3 c = mix(uC, vec3(1.0), clamp(fio * .35 * volta + d * d * .45 + uF * .35, 0.0, .8));' +
    ' gl_FragColor = vec4(mix(uC * .12, c, clamp(luz / max(a, .001), 0.0, 1.0)), a * uK); }';
  M.disco = function(x, z, r){      /* malha redonda que acompanha o relevo; uv = -1..1 */
    var y0 = o.chao(x, z), N = 64, A = Math.max(6, Math.min(12, Math.ceil(r * 1.2))), P = [], U = [], I = [], i, j;
    for(j = 0; j <= A; j++) for(i = 0; i <= N; i++){ var k = j / A * 1.01, a = i / N * 6.28319, u = Math.cos(a) * k, v = Math.sin(a) * k, h = o.chao(x + u * r, z + v * r) - y0; if(!(Math.abs(h) < 4)) h = 0; P.push(u * r, h + .1, v * r); U.push(u, v); }
    for(j = 0; j < A; j++) for(i = 0; i < N; i++){ var n = j * (N + 1) + i; I.push(n, n + N + 1, n + 1, n + 1, n + N + 1, n + N + 2); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.userData.y0 = y0; return g;
  };
  M.mostra = function(x, z, r, cor, seg, fica){      /* fica = depois do golpe o circulo continua aceso de leve no chao (area de veneno) */
    if(!M.ativo || !(r > 0) || !isFinite(x) || !isFinite(z)) return null; seg = Math.max(.2, seg || .6);
    for(var i = 0; i < L.length; i++){ var p = L[i]; if(!p.sai && Math.abs(p.r - r) < .1 && Math.hypot(p.x - x, p.z - z) < .4){ p.d = p.t + seg; if(fica && !p.fica) p.fica = p.t; return p; } }
    if(L.length > 9) tira(L.shift());
    var g = M.disco(x, z, r), m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, extensions: { derivatives: true }, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { uX: { value: tex }, uC: { value: new T.Vector3().fromArray(cor || [1, .82, .4]) }, uS: { value: r }, uN: { value: 0 }, uU: { value: 0 }, uT: { value: 0 }, uF: { value: 0 }, uK: { value: 1 } } });
    var q = new T.Mesh(g, m); q.position.set(x, g.userData.y0, z); q.frustumCulled = false; q.renderOrder = 4; o.cena.add(q);
    var n = { x: x, z: z, r: r, t: 0, d: seg, sai: 0, fica: fica ? .001 : 0, q: q, fim: function(){ if(!n.sai) n.sai = .001; n.corta = 1; } }; L.push(n); return n;
  };
  function tira(n){ o.cena.remove(n.q); n.q.geometry.dispose(); n.q.material.dispose(); }
  M._L = L;
  M.tick = function(dt){
    for(var i = L.length - 1; i >= 0; i--){
      var n = L[i], u = n.q.material.uniforms; n.t += dt; if(!n.sai && n.t >= n.d) n.sai = .001; else if(n.sai) n.sai += dt;
      if(n.sai > .3){ tira(n); L.splice(i, 1); continue; }
      var k = Math.min(1, n.t / .28); u.uT.value = n.t; u.uN.value = 1 - (1 - k) * (1 - k); u.uU.value = n.fica ? 0 : Math.min(1, n.t / n.d); var f = n.fica ? n.t - n.fica : 0, base = n.fica ? Math.max(.42 + .06 * Math.sin(f * 3), 1 - f / .5) : 1;
      u.uF.value = n.fica ? Math.max(0, 1 - f / .25) : n.sai && !n.corta ? Math.max(0, 1 - n.sai / .18) : 0; u.uK.value = base * (n.sai ? 1 - n.sai / .3 : 1);      /* acertou: um clarao curto e apaga; cancelou: so apaga */
    }
  };
})();
