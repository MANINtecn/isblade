/* Ceu no padrao L2: cupula leve que segue a camera (degrade horizonte -> alto, nuvens finas e esticadas tipo cirro, estrelas pequenas a noite).
   [lua-sangue 28/11/2026] a noite tem a LUA DE SANGUE com olho (referencia: lua vermelha de Shilen do L2; textura assets/fx/lua_sangue.png, gerada por tools/ceu/lua_sangue.py) que cruza o ceu de leste a oeste entre 19h e 5h. Hora do jogo IGUAL para todos: sai do relogio real (1 dia = CICLO s), comeca 10:00 na hora 0.
   Uso:  CeuL2.init(THREE, scene, camera)              cria a cupula (cor do horizonte = cor da neblina: a borda do chao some no ceu)
         CeuL2.hora()                                   hora do jogo 0..24 (para a luz da pagina)
         CeuL2.cor(hora, corDia, alvo)                 cor do horizonte na hora (dia = corDia do mapa) -> alvo (THREE.Color)
         CeuL2.noite(hora)                              0 (dia) .. 1 (noite)
         CeuL2.atualiza(corHorizonte, noite)           a pagina chama no seu ciclo (ou CeuL2.automatico({...}) para os mapas abertos)
   Qualidade baixa: sem nuvens (so o degrade e as estrelas). */
window.CeuL2 = (function(){
  var C = {}, CICLO = 2400, dome = null, mat = null, cam = null, T3 = null, t0 = performance.now();
  var PAL = null;
  function pal(){
    if(PAL) return PAL; var c = function(h){ return new T3.Color(h); };
    PAL = { por: c(0xd97736), noite: c(0x050c1e), aurora: c(0xe0a860), alto: { dia: c(0x2a63a8), por: c(0x5e3518), noite: c(0x01030a), aurora: c(0x35666e) } };
    return PAL;
  }
  C.hora = function(){ return ((Date.now() / 1000 / CICLO + 10 / 24) % 1) * 24; };
  /* pesos das fases: [dia, por do sol, noite, aurora] */
  function fases(h){
    function L(a, b, k){ return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; }
    var D = [1, 0, 0, 0], P = [0, 1, 0, 0], N = [0, 0, 1, 0], A = [0, 0, 0, 1];
    if(h >= 7 && h < 16.5) return D;
    if(h >= 16.5 && h < 19) return L(D, P, (h - 16.5) / 2.5);
    if(h >= 19 && h < 21) return L(P, N, (h - 19) / 2);
    if(h >= 21 || h < 5) return N;
    if(h < 6) return L(N, A, h - 5);
    return L(A, D, h - 6);
  }
  function mistura(w, cs, alvo){ alvo.setRGB(0, 0, 0); for(var i = 0; i < 4; i++){ alvo.r += cs[i].r * w[i]; alvo.g += cs[i].g * w[i]; alvo.b += cs[i].b * w[i]; } return alvo; }
  C.noite = function(h){ var w = fases(h); return w[2] + w[1] * .35 + w[3] * .35; };
  C.cor = function(h, corDia, alvo){ var p = pal(); return mistura(fases(h), [corDia, p.por, p.noite, p.aurora], alvo); };
  var _alto = null, _dia = null;
  function corAlto(h, alvo){ var p = pal(); return mistura(fases(h), [p.alto.dia, p.alto.por, p.alto.noite, p.alto.aurora], alvo); }

  var VS = 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99999; }';
  var FS = [
    'uniform vec3 uHor; uniform vec3 uAlto; uniform float uNoite; uniform float uT; uniform float uNuv; uniform sampler2D uLuaTex; uniform vec3 uLuaDir; uniform float uLuaK; uniform vec2 uIris; uniform float uPup; uniform float uPisca; uniform float uPulso;',
    'varying vec3 vD;',
    'float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }',
    'void main(){ vec3 vN = normalize(vD);',      /* direcao normalizada por pixel (interpolada sem normalizar esticava a lua) */
    '  float y = clamp(vN.y, -1.0, 1.0);',
    '  float k = pow(clamp(y, 0.0, 1.0), 0.55);',
    '  vec3 c = mix(uHor, uAlto, k);',
    '  if(y > 0.02){',
    '    vec2 q = vN.xz / (y + 0.12);',
    '    if(uNuv > 0.5){',                                               /* cirro: ruido esticado num eixo (faixas finas e quebradas) */
    '      vec2 r = vec2(q.x * 0.55 + uT * 0.012, q.y * 2.6);',
    '      float n = vn(r) * 0.55 + vn(r * 2.1 + 3.7) * 0.3 + vn(r * 4.3 + 9.1) * 0.15;',
    '      float m = smoothstep(0.56, 0.82, n) * smoothstep(0.02, 0.25, y) * (1.0 - smoothstep(0.75, 1.0, y));',
    '      vec3 cn = mix(vec3(1.0, 0.97, 0.92), uHor * 1.25 + 0.08, 0.35) * (1.0 - uNoite * 0.85);',
    '      c = mix(c, cn, m * 0.55);',
    '    }',
    '    float st = 0.0;',                                               /* [estrelas 28/11] pontos REDONDOS de borda suave numa posicao sorteada da celula (antes a celula inteira acendia = quadrado) */
    '    for(int L = 0; L < 2; L++){ float es = L == 0 ? 26.0 : 58.0; vec2 cq = q * es + float(L) * 17.3; vec2 g = floor(cq), f = fract(cq); float s = h21(g);',
    '      if(s > (L == 0 ? 0.993 : 0.985)){ vec2 o = vec2(h21(g + 7.1), h21(g + 3.3)) * 0.6 + 0.2; float rr = (L == 0 ? 0.11 : 0.07) * (0.6 + 0.6 * h21(g + 1.9)); float d = length(f - o);',
    '        st += (1.0 - smoothstep(rr * 0.35, rr, d)) * (L == 0 ? 1.0 : 0.6) * (0.6 + 0.4 * sin(uT * 2.0 + s * 60.0)); } }',
    '    c += vec3(0.85, 0.9, 1.0) * st * uNoite * smoothstep(0.08, 0.4, y);',
    '  }',
    '  if(uLuaK > 0.01){',                                              /* lua de sangue: disco com textura + halo vermelho */
    '    vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), uLuaDir)); vec3 up = cross(uLuaDir, rt); float cl = dot(vN, uLuaDir);',
    '    if(cl > 0.9){ vec2 lu = vec2(dot(vN, rt), dot(vN, up)) / 0.075; float hd = length(lu); vec4 tx = vec4(0.0);',
    '      vec3 cor = vec3(0.0);',
    '      if(hd < 1.0){ tx = texture2D(uLuaTex, vec2(0.5 - lu.x * 0.5, 0.5 + lu.y * 0.5));',
    /* [olho-vivo 28/11/2026] a iris e desenhada aqui (a textura e a lua SEM iris): segue o jogador (uIris), pisca (uPisca), pupila em fenda que dilata (uPup), brilho no ritmo do coracao (uPulso). Coordenadas iguais as de tools/ceu/lua_sangue.py */
    '        vec2 g = vec2(-lu.x, -lu.y); float am = 1.0 - (g.x / 0.5) * (g.x / 0.5); float alt = 0.22 * am, abre = alt * (1.0 - uPisca);',
    '        float dentro = am > 0.0 ? 1.0 - smoothstep(abre - 0.012, abre, abs(g.y)) : 0.0;',
    '        float palp = am > 0.0 ? (1.0 - smoothstep(alt - 0.01, alt, abs(g.y))) * (1.0 - dentro) : 0.0;',
    '        vec2 q = g - uIris; float ri = length(q) / 0.17; float fib = 0.75 + 0.25 * sin(atan(q.y, q.x) * 46.0 + ri * 4.0);',
    '        vec3 irisC = vec3(1.0, (0.88 - 0.45 * ri) * fib, (0.32 - 0.25 * ri) * fib) * (1.0 - 0.35 * smoothstep(0.55, 1.0, ri));',
    '        float mi = 1.0 - smoothstep(0.96, 1.02, ri);',
    '        float fen = abs(q.x) / max(sqrt(max(1.0 - (q.y / 0.18) * (q.y / 0.18), 0.0)), 0.03), py = step(abs(q.y), 0.18);',
    '        float pup = (1.0 - smoothstep(uPup * 0.6, uPup, fen)) * py, aroP = (1.0 - smoothstep(uPup, uPup * 1.5, fen)) * (1.0 - pup) * py;',
    '        vec3 olho = mix(tx.rgb, irisC * (1.1 + 0.4 * uPulso), mi); olho = mix(olho, vec3(0.55, 0.03, 0.02), aroP); olho = mix(olho, vec3(0.02, 0.0, 0.0), pup);',
    '        cor = mix(tx.rgb, olho, dentro); cor = mix(cor, vec3(0.32, 0.03, 0.02), palp);',
    '        vec2 gg = g / vec2(0.55, 0.3); cor += vec3(1.0, 0.35, 0.08) * exp(-dot(gg, gg) * 3.0) * (0.1 + 0.2 * uPulso) * (1.0 - uPisca); }',
    '      c += vec3(0.6, 0.04, 0.02) * exp(-max(hd - 0.95, 0.0) * 1.6) * (0.32 + 0.3 * uPulso) * uLuaK * (1.0 - tx.a);',
    '      c = mix(c, cor * 1.2, tx.a * uLuaK); } }',
    '  gl_FragColor = vec4(c, 1.0);',
    window.CorViva ? '#include <tonemapping_fragment>\n#include <colorspace_fragment>' : '',      /* [cor-viva 24/12] sem o brilho (celular) o ceu saia sem a correcao de tela, azul-marinho */
    '}'
  ].join('\n');

  C.init = function(THREE, scene, camera){
    if(dome || (window.__OFF && __OFF.ceu)) return C; T3 = THREE; cam = camera; _alto = new THREE.Color(); _dia = new THREE.Color();
    var baixa = !!(window.QUAL && QUAL.nivel === 'baixa');
    mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { uHor: { value: new THREE.Color(0x78b8e0) }, uAlto: { value: new THREE.Color(0x2a63a8) }, uNoite: { value: 0 }, uT: { value: 0 }, uNuv: { value: baixa ? 0 : 1 },
        uLuaTex: { value: new THREE.TextureLoader().load('assets/fx/lua_sangue_base.png') }, uLuaDir: { value: new THREE.Vector3(0, .5, 1).normalize() }, uLuaK: { value: 0 },
        uIris: { value: new THREE.Vector2() }, uPup: { value: .05 }, uPisca: { value: 0 }, uPulso: { value: 0 } } });
    dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), mat); dome.frustumCulled = false; dome.renderOrder = -1000; dome.name = 'ceuL2';
    scene.add(dome);
    dome.onBeforeRender = function(){ var r = cam.far * .9; dome.scale.set(r, r, r); dome.position.copy(cam.position); var tt = (performance.now() - t0) / 1000, dt = Math.min(.1, Math.max(0, tt - (mat.uniforms.uT.value || 0))); mat.uniforms.uT.value = tt; if(mat.uniforms.uLuaK.value > .01) olhoVivo(tt, dt); };
    return C;
  };
  /* [olho-vivo 28/11/2026] o olho da lua olha para o jogador: a iris vai para o lado em que o personagem esta (no plano da lua), com tremidas de olho de verdade;
     pisca a cada 5-11 s; a pupila em fenda respira e afina quando o jogador corre (dash); o brilho bate no ritmo de um coracao. Custo: so uniforms (nada novo na cena). */
  var OV = { ix: 0, iy: 0, sx: 0, sy: 0, sT: 0, pT: 6, pk: 0, pup: .05 };
  var _rt = null, _up = null, _d = null;
  function olhoVivo(tt, dt){
    var U = mat.uniforms, L = U.uLuaDir.value, S = window.S;
    _rt = _rt || new T3.Vector3(); _up = _up || new T3.Vector3(); _d = _d || new T3.Vector3();
    _rt.set(0, 1, 0).cross(L).normalize(); _up.copy(L).cross(_rt);
    var tx = 0, ty = 0;
    if(S && typeof S.px === 'number'){ _d.set(S.px, (S.py || 0) + 1.5, S.pz).sub(cam.position); var ox = _d.dot(_rt), oy = _d.dot(_up), n = Math.hypot(ox, oy) || 1, k = Math.min(1, n / 2.5);
      tx = -(ox / n) * .2 * k; ty = -(oy / n) * .065 * k; }                 /* coordenadas da textura (x e y invertidos em relacao a lu) */
    OV.sT -= dt; if(OV.sT <= 0){ OV.sT = .35 + Math.random() * 1.4; OV.sx = (Math.random() - .5) * .035; OV.sy = (Math.random() - .5) * .015; }   /* tremidas */
    var a = Math.min(1, dt * 5); OV.ix += (tx + OV.sx - OV.ix) * a; OV.iy += (ty + OV.sy - OV.iy) * a; U.uIris.value.set(OV.ix, OV.iy);
    OV.pT -= dt; if(OV.pT <= 0){ OV.pk = .001; OV.pT = 5 + Math.random() * 6; }                      /* piscar: fecha e abre em ~0,22 s */
    if(OV.pk > 0){ OV.pk += dt / .22; U.uPisca.value = Math.sin(Math.min(1, OV.pk) * Math.PI); if(OV.pk >= 1){ OV.pk = 0; U.uPisca.value = 0; } }
    var alvoP = (S && S.sprint) ? .032 : .05 + .012 * Math.sin(tt * .7); OV.pup += (alvoP - OV.pup) * Math.min(1, dt * 3); U.uPup.value = OV.pup;
    var b = tt % 1.15, p = Math.exp(-Math.pow(b / .07, 2)) + .65 * Math.exp(-Math.pow((b - .24) / .07, 2)); U.uPulso.value = Math.min(1, p);   /* tum-tum */
  }

  C.atualiza = function(corHor, noite, h){
    if(!mat) return; mat.uniforms.uHor.value.copy(corHor); mat.uniforms.uNoite.value = noite;
    var hh = h === undefined ? C.hora() : h; corAlto(hh, mat.uniforms.uAlto.value);
    var pn = ((hh - 19 + 24) % 24) / 10;                                         /* lua: 0 = nasce no leste (19h) .. 1 = se poe no oeste (5h) */
    if(pn <= 1){ var az = -1.25 + 2.5 * pn, el = .12 + .16 * Math.sin(Math.PI * pn);      /* [lua-baixa 28/11/2026] dono: lua mais baixa no horizonte (antes subia ate 42 graus; agora 7-16 graus: o disco tem raio de 4,3 graus e nao encosta no horizonte) */ mat.uniforms.uLuaDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize(); }
    mat.uniforms.uLuaK.value = pn <= 1 ? Math.min(1, noite * 1.25) * Math.min(1, pn * 12, (1 - pn) * 12) : 0;
  };
  /* mapas abertos: ciclo proprio a cada 1/4 s. o = {corDia, fundo:true (pinta scene.background), neblina:scene.fog, luzes:[{luz, int, corNoite?}]} */
  C.automatico = function(scene, o){
    var cor = new T3.Color(), dia = new T3.Color(o.corDia), noiteCor = new T3.Color(0x5577bb);
    o.luzes.forEach(function(l){ l.cor0 = l.luz.color.clone(); });
    function passo(){
      var h = C.hora(), n = C.noite(h); C.cor(h, dia, cor);
      if(scene.background && scene.background.isColor) scene.background.copy(cor); if(scene.fog) scene.fog.color.copy(cor);
      o.luzes.forEach(function(l){ l.luz.intensity = l.int * (1 - .55 * n); if(l.sol) l.luz.color.copy(l.cor0).lerp(noiteCor, n * .8); });
      C.atualiza(cor, n, h);
    }
    passo(); return setInterval(passo, 250);
  };
  return C;
})();
