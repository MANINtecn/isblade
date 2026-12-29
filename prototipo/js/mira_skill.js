/* MiraSkill [29/12/2026] (dono: "segurar a skill mostra a area no chao; soltar usa"): enquanto o botao ou a tecla esta apertado, desenha no chao, colado no relevo, onde a skill vai pegar. Toque curto = usa na hora de soltar.
   So para skill de ataque pronta. Buff, cura, recarga ou a opcao "Mostrar alcance das skills no chao" desligada: sai no ato, como antes.
   init({THREE, cena, chao(x,z), sk(i), livre(i), usa(i), mira(sk) -> {x, z, f, px, pz}})   aperta(i, quem) -> true se ficou mirando   solta(quem)   cancela()   tick(dt) por quadro.
   Custo: 1 malha pequena (ate 165 pontos), so enquanto o jogador segura. */
(function(){
  var o = null, T, q = null, U, tex = null, at = null, morto = {}, F = null;
  var M = window.MiraSkill = { get ativo(){ return !!at; } };
  var FS = 'uniform sampler2D uX; uniform vec3 uC; uniform float uR, uH, uW, uA, uT, uK; varying vec2 m; void main(){' +
    ' float L = length(m), d; if(uW > 0.0) d = min(uW * .5 - abs(m.x), min(m.y, uR - m.y)); else { d = uR - L; if(uH < 3.0) d = min(d, sin(clamp(uH - abs(atan(m.x, m.y)), -1.5, 1.5)) * L); }' +
    ' if(d < 0.0) discard; float px = fwidth(d) + .004;' +
    ' float fio = 1.0 - smoothstep(.03, .03 + max(px, .03), abs(d - .06));' +
    ' float dentro = .06 + .24 * exp(-d * 2.6) + .10 * exp(-pow((fract(uT * .8) - (uW > 0.0 ? m.y : L) / uR) * 7.0, 2.0));' +
    ' if(uA > 0.0){ float s = sin(uT * .16), c = cos(uT * .16); vec2 p = m / uR * 1.06; p = vec2(p.x * c - p.y * s, p.x * s + p.y * c); dentro += smoothstep(.22, .80, texture2D(uX, p * .5 + .5).g) * .55; }' +
    ' gl_FragColor = vec4(mix(uC, vec3(1.0), fio * .45), clamp(fio * .95 + dentro, 0.0, 1.0) * uK); }';
  M.init = function(op){ o = op; T = op.THREE; };
  function cria(){
    tex = new T.TextureLoader().load('assets/fx/l2/fx_m_t7015.jpg');
    U = { uX: { value: tex }, uC: { value: new T.Vector3(1, .8, .4) }, uR: { value: 1 }, uH: { value: 9 }, uW: { value: 0 }, uA: { value: 0 }, uT: { value: 0 }, uK: { value: 0 } };
    q = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ uniforms: U, vertexShader: 'attribute vec2 loc; varying vec2 m; void main(){ m = loc; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: FS, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, extensions: { derivatives: true }, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    q.frustumCulled = false; q.renderOrder = 4; q.visible = false; o.cena.add(q);
  }
  /* a mesma conta do acerto: circulo no ponto mirado, circulo em volta, leque ou faixa */
  function forma(sk){
    if(sk.area && sk.area.raio) return { t: 'a', r: +sk.area.raio };
    if(sk.linha) return { t: 'f', r: (+sk.linha.ini || .8) + (+sk.linha.comp || 8), w: 2 * (+sk.linha.larg || 1) };
    if(sk.caminho) return { t: 'f', r: +sk.lg || +sk.range || 8, w: 2 * (+sk.half || 1.3) };
    var r = +sk.range || 0; if(r < 1.5) return null;
    if(sk.proj) return { t: 'f', r: r, w: Math.max(1, +sk.proj.width || 1.2) };
    if(sk.mira) return { t: 'a', r: +(Array.isArray(sk.raio) ? sk.raio[0] : sk.raio) || 5.5 };
    return +sk.half >= 3 ? { t: 'c', r: r } : { t: 'l', r: r, h: Math.max(.35, +sk.half || 1.3) };
  }
  function malha(f){
    var P = [], I = [], n, a, i, j, h = f.t === 'l' ? Math.min(f.h, 3.1416) : 3.1416;
    if(f.t === 'f'){ n = 4; a = Math.max(8, Math.min(22, Math.ceil(f.r / 1.2))); for(j = 0; j <= a; j++) for(i = 0; i <= n; i++) P.push((i / n - .5) * f.w, j / a * f.r); }
    else { n = f.t === 'l' ? 16 : 32; a = 4; for(j = 0; j <= a; j++) for(i = 0; i <= n; i++){ var g = (i / n * 2 - 1) * h; P.push(Math.sin(g) * j / a * f.r, Math.cos(g) * j / a * f.r); } }
    for(j = 0; j < a; j++) for(i = 0; i < n; i++){ var k = j * (n + 1) + i; I.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
    q.geometry.dispose(); var G = q.geometry = new T.BufferGeometry(); G.setAttribute('loc', new T.Float32BufferAttribute(P, 2)); G.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(P.length / 2 * 3), 3)); G.setIndex(I);
    U.uR.value = f.r; U.uH.value = f.t === 'l' ? f.h : 9; U.uW.value = f.t === 'f' ? f.w : 0; U.uA.value = f.t === 'a' ? 1 : 0; F = f; F.x = 1e9;
  }
  function assenta(x, z, a){
    if(Math.abs(x - F.x) + Math.abs(z - F.z) < .04 && Math.abs(a - F.a) < .01) return; F.x = x; F.z = z; F.a = a;
    var L = q.geometry.attributes.loc.array, A = q.geometry.attributes.position, V = A.array, s = Math.sin(a), c = Math.cos(a), y0 = o.chao(x, z);
    for(var i = 0, n = L.length / 2; i < n; i++){ var u = L[i * 2], v = L[i * 2 + 1], X = u * c + v * s, Z = -u * s + v * c, h = o.chao(x + X, z + Z) - y0; if(!(Math.abs(h) < 4)) h = 0; V[i * 3] = X; V[i * 3 + 1] = h + .1; V[i * 3 + 2] = Z; }
    A.needsUpdate = true; q.position.set(x, y0, z);
  }
  M.aperta = function(i, quem){
    if(at && at.quem === quem || morto[quem]) return true;      /* tecla segurada repete: ja esta mirando (ou foi cancelada) */
    var sk = o && o.sk(i), f = sk && !sk.suporte && window.RemoteVis && RemoteVis.ligado() && o.livre(i) ? forma(sk) : null; if(!f) return false;
    if(at) M.solta(at.quem);
    if(!q) cria(); malha(f); at = { i: i, quem: quem, sk: sk, t: 0 }; U.uC.value.fromArray(window.MarcaArea ? MarcaArea.cor(sk) : [1, .82, .4]); return true;
  };
  M.solta = function(quem){ delete morto[quem]; if(!at || at.quem !== quem) return false; var i = at.i; some(); o.usa(i); return true; };
  M.cancela = function(){ if(!at) return false; morto[at.quem] = 1; some(); return true; };
  function some(){ at = null; if(q) q.visible = false; }
  M.tick = function(dt){
    if(!at) return; if(!o.livre(at.i)){ M.cancela(); return; }
    if(!q.parent) o.cena.add(q);      /* a faxina do aquecimento (limpaAquecimento) tira da cena o que nasce perto do jogador nos primeiros segundos */
    at.t += dt; var p = o.mira(at.sk), a = F.t === 'a'; assenta(a ? p.x : p.px, a ? p.z : p.pz, a ? 0 : p.f); q.visible = true; U.uT.value = at.t; U.uK.value = Math.min(1, at.t / .12);
  };
  window.addEventListener('blur', function(){ M.cancela(); morto = {}; });
  window.addEventListener('pointerdown', function(e){ if(e.button === 2 && at && at.quem.charAt(0) === 'k'){ e.preventDefault(); e.stopPropagation(); M.cancela(); } }, true);      /* botao direito desiste da skill */
})();
