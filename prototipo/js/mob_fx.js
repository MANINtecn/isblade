/* Habilidades nativas dos mobs [23/12/2026] (dono: 'mobs normais com suas habilidades mais bonitas ... mostrando onde vao pegar').
   Servidor (mobs_mundo.js, habIa) manda `mhab`: f 0 = comecou a conjurar (k = skill, T = segundos); f 1 = direcao travada, marca no chao por `w` s (q = [forma, x, z, y, ang, a, b]); f 2 = cancelou.
   EFEITOS: os do proprio cliente do L2 (data/skills_mobs.json -> L2FX): ca em quem conjura, fl voando, ta em quem foi atingido. MARCA: nossa (no-target): faixa, leque ou circulo colados no relevo;
   a borda diz o limite exato e a cor diz o elemento.
   MARCA QUE SOME [dono 24/12/2026]: aviso de 0,8 s ou mais aparece inteiro, some e deixa o chao limpo por um instante (`limpo`) antes do golpe: o jogador le e lembra. Nao enche mais, para nao virar relogio;
   a hora do golpe quem mostra e o proprio mob (gesto e efeito nas maos). Aviso curto (so chefes) fica como era: enche ate o dano. Tempo, area e dano do golpe nao mudam. */
(function(){
  var D = null, H = {}, C = null, vivos = [], voos = [], chefes = [], G_F = null, VOO = 18, COR = { 0: [1, .30, .16], 1: [.42, .95, .78], 2: [1, .46, .10], 3: [.36, .66, 1], 4: [.86, .62, .30], 5: [1, .92, .62], 6: [.70, .34, 1] };
  fetch('data/skills_mobs.json?v=2').then(function(r){ return r.json(); }).then(function(j){ D = j.skills; H = j.mobs; }).catch(function(){});
  var VS = 'attribute vec2 aM; varying vec2 vM; void main(){ vM = aM; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  /* vM = posicao dentro da marca em metros: x de lado, y para a frente. A distancia ate a borda sai por conta exata em cada ponto (canto e curva sempre limpos). uF: 0 faixa, 1 leque, 2 circulo. */
  var FS = ['uniform vec3 uCor; uniform float uU, uFim, uT, uA, uB, uF, uE, uO; varying vec2 vM;',
    'void main(){ float r = length(vM), e, av, tr;',
    ' if(uF < .5){ e = min(uB * .5 - abs(vM.x), uA - vM.y); av = vM.y / uA; tr = vM.x; }',
    ' else { e = uA - r; av = r / uA; float th = atan(vM.x, vM.y); tr = th * r; if(uF < 1.5) e = min(e, r * sin(clamp(uB - abs(th), -1.5708, 1.5708))); }',
    ' if(e < 0.0) discard; float px = fwidth(e) + .004, nasce = uF < 1.5 ? smoothstep(0.0, 1.1, r) : 1.0;',      /* junto do mob a marca nasce suave, sem corte */
    ' float linha = smoothstep(0.0, px, e) * (1.0 - smoothstep(.035, .035 + max(px, .03), e));',
    ' float halo = exp(-e * 7.0) * .38, enche = step(av, uU), d = (uU - av) * uA;',
    ' float frente = enche * exp(-d * 2.6);',                                                            /* onda que anda ate a hora do dano */
    ' float fio = pow(.5 + .5 * sin(tr * 7.0 + sin(vM.y * 1.7 - uT * 5.0) * 1.3), 10.0) * (.5 + .5 * sin(av * uA * 1.6 - uT * 8.0));',      /* fios de energia correndo para a frente */
    ' float miolo = mix(.05 + enche * (.09 + .22 * max(fio, 0.0)), 0.02, uE);',
    ' float a = linha * .9 + halo + miolo + frente * mix(.42, .30, uE); a = mix(a, .75 * exp(-e * .9) + .25, uFim);',
    ' gl_FragColor = vec4(mix(uCor, vec3(1.0, .98, .92), clamp(linha * .5 + frente * .45 + uFim * .6, 0.0, 1.0)), clamp(a, 0.0, 1.0) * nasce * uO); }'].join('\n');
  function marca(q, el){
    var T = C.T, k = q[0], x0 = q[1], z0 = q[2], y0 = q[3], a = q[5], b = q[6], s = Math.sin(q[4]), c = Math.cos(q[4]), nu, nv, P = [], M = [], I = [], i, j;
    if(k === 'rect'){ nu = Math.max(8, Math.ceil(a / .75)); nv = Math.max(4, Math.ceil(b / 1.2)); } else { nu = Math.max(8, Math.ceil(a / 1.2)); nv = k === 'cone' ? 18 : 40; }
    for(i = 0; i <= nu; i++) for(j = 0; j <= nv; j++){ var u = i / nu, v = j / nv, l, w;
      if(k === 'rect'){ l = u * a; w = (v - .5) * b; }
      else { var r = u * a * 1.03, th = k === 'cone' ? (v * 2 - 1) * (b + .04) : v * 6.28319;/* malha um pouco maior: quem corta a curva e o desenho */ l = Math.cos(th) * r; w = Math.sin(th) * r; }
      var x = x0 + s * l + c * w, z = z0 + c * l - s * w, y = C.chao(x, z, y0); if(!(Math.abs(y - y0) < 4)) y = y0;
      P.push(x, y + .09, z); M.push(w, l); if(i < nu && j < nv){ var n = i * (nv + 1) + j; I.push(n, n + 1, n + nv + 1, n + 1, n + nv + 2, n + nv + 1); } }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aM', new T.Float32BufferAttribute(M, 2)); g.setIndex(I);
    var cor = COR[el] || COR[0], m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: T.DoubleSide, extensions: { derivatives: true }, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { uCor: { value: new T.Vector3(cor[0], cor[1], cor[2]) }, uU: { value: 0 }, uFim: { value: 0 }, uT: { value: 0 }, uA: { value: a }, uB: { value: b }, uF: { value: k === 'rect' ? 0 : k === 'cone' ? 1 : 2 }, uE: { value: window.MobFx.estilo }, uO: { value: 0 } } });
    var o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; C.cena.add(o); return o; }
  function limpo(w){ return w >= .8 ? Math.min(.45, w * .4) : 0; }      /* segundos de chao limpo antes do golpe */
  function forca(k, w){ var L = limpo(w); return Math.max(0, Math.min(1, k / .12, L ? (w - L - k) / .16 : 1)); }      /* k = segundos desde que a marca apareceu */
  function local(q){ if(C.base){ q = q.slice(); q[3] = C.base(q[3]); } return q; }      /* Torre: o servidor manda a altura do andar, a pagina conta do zero */
  function some(o){ if(!o) return; C.cena.remove(o); o.geometry.dispose(); o.material.dispose(); }
  function fx(L, o){ return (L || []).map(function(n){ return window.L2FX && L2FX.pronto && L2FX.tem(n) ? L2FX.toca(n, o) : null; }).filter(Boolean); }
  function altura(m){ return ((m.T && m.T.altura) || 1.8) * (m.esc || 1); }
  function dentro(q, x, z){ var dx = x - q[1], dz = z - q[2], d = Math.hypot(dx, dz); if(q[0] === 'hex') return d <= q[5]; var s = Math.sin(q[4]), c = Math.cos(q[4]), f = dx * s + dz * c, l = dx * c - dz * s;
    return q[0] === 'rect' ? f > -.6 && f < q[5] && Math.abs(l) < q[6] / 2 + .35 : d < q[5] + .35 && Math.abs(Math.atan2(l, f)) < q[6] + .35 / Math.max(1, d); }
  function alvos(){ var S = C.eu(), L = S.pdead ? [] : [{ x: S.px, z: S.pz, y: S.py }]; try { if(window.Net && Net.alvos) L = L.concat(Net.alvos()); } catch(_){} return L; }
  function estoura(s, a, ang){ if(s.D.tipo === 'deb') return;      /* so aparece em quem pegou o debuff: o servidor avisa (sup) */
    var h = C.chao(a.x, a.z, a.y === undefined ? s.q[3] : a.y); fx(s.D.fx.ta, { x: a.x, y: h + 1, z: a.z, face: ang }); }
  /* flecha (Bow Attack, tiro do arqueiro) e lanca (Spear Attack): haste, ponta e rastro; o cliente nao tem efeito para elas */
  function proj(tp){ var T = C.T, g = new T.Group(); if(!G_F) G_F = { p: new T.ConeGeometry(.045, .24, 6).rotateX(Math.PI / 2), h: new T.CylinderGeometry(.014, .014, 1.15, 6).rotateX(Math.PI / 2), a: new T.PlaneGeometry(.12, .24).rotateX(Math.PI / 2),
      mp: new T.MeshBasicMaterial({ color: 0xe8eef8 }), mh: new T.MeshBasicMaterial({ color: 0x8a6a44 }), ma: new T.MeshBasicMaterial({ color: 0xf4f0e6, side: T.DoubleSide }) };
    var p = new T.Mesh(G_F.p, G_F.mp), h = new T.Mesh(G_F.h, G_F.mh); p.position.z = .65; g.add(p); g.add(h);
    if(tp === 'lanca'){ g.scale.set(2.2, 2.2, 1.7); } else for(var i = 0; i < 2; i++){ var a = new T.Mesh(G_F.a, G_F.ma); a.position.z = -.5; a.rotation.z = i * Math.PI / 2; g.add(a); }
    C.cena.add(g); return g; }
  function acaba(s){ if(s.m.hab === s) s.m.hab = null; s.fx.forEach(function(h){ h.para(); }); s.fx = []; }
  function solta(s){
    s.solto = true; s.tf = 0; s.fx.forEach(function(h){ h.para(); }); s.fx = []; var q = s.q; if(!q) return;
    if(q[0] === 'rect'){ var p = { x: q[1], z: q[2], ang: q[4] }, y = q[3] + altura(s.m) * .6, no = { parent: true, userData: { face: q[4] }, getWorldPosition: function(v){ return v.set(p.x, p.y, p.z); } }; p.y = y;
      voos.push({ s: s, p: p, no: no, d: 0, y0: altura(s.m) * .6, h: fx(s.D.fx.fl, { segue: no, voa: true, face: q[4], escala: 1.2 }), g: s.D.proj ? proj(s.D.proj) : null}); return; }
    if(q[0] === 'hex'){ estoura(s, { x: q[1], z: q[2], y: q[3] }, q[4]);
      var nv = s.D.varios ? (C.fraco && C.fraco() ? 3 : s.D.varios) : 0;      /* [prime] area grande do Baium: o mesmo efeito em mais pontos, um logo depois do outro */
      for(var iv = 0; iv < nv; iv++) (function(j){ setTimeout(function(){ var av = j / nv * 6.283 + .5; estoura(s, { x: q[1] + Math.sin(av) * q[5] * .62, z: q[2] + Math.cos(av) * q[5] * .62, y: q[3] }, av); }, 70 * (j + 1)); })(iv);
      return; }
    var L = alvos().filter(function(a){ return dentro(q, a.x, a.z); }); if(L.length) L.slice(0, 1).forEach(function(a){ estoura(s, a, q[4]); });
    else estoura(s, { x: q[1] + Math.sin(q[4]) * q[5] * .6, z: q[2] + Math.cos(q[4]) * q[5] * .6, y: q[3] }, q[4]); }      /* errou: o golpe pega o ar na frente do mob */
  window.MobFx = {
    limpo: limpo, forca: forca,
    estilo: 0,      /* 0 = miolo com energia; 1 = so o contorno e a onda */
    recebe: function(e, ctx){ if(!C) C = ctx(); if(!D) return; var m = C.mob(e.id); if(!m || m.dead) return; var S = C.eu(); if(e.f === 4){ m.x = m.tx = e.p[0]; m.z = m.tz = e.p[2]; m._px = m.x; m._pz = m.z; if(C.pula) C.pula(m, e.p); return; }      /* [prime] Zaken some e aparece noutro ponto */
      if(Math.hypot(m.x - S.px, m.z - S.pz) > 70) return;
      if(e.f === 2){ if(m.hab){ some(m.hab.g); m.hab.g = null; m.hab.fim = true; acaba(m.hab); } return; }
      if(e.f === 0){ if(!D[e.k]) return; if(m.hab) acaba(m.hab); var s = m.hab = { m: m, k: e.k, D: D[e.k], t: 0, T: e.T, fx: [], q: null, g: null, w: 0 };
        var no = s.no = { parent: true, userData: { face: m.face }, getWorldPosition: function(v){ this.userData.face = m.face; return v.set(m.x, m.g.position.y + altura(m) * .55, m.z); } };
        s.fx = fx(s.D.fx.ca, { segue: no, face: m.face, dura: e.T, escala: Math.max(.8, Math.min(1.6, altura(m) / 1.8)) }); vivos.push(s); return; }
      if(e.f === 3){ var v = C.mob(e.a); if(v && D[e.k]) fx(D[e.k].fx.ta, { x: v.x, y: v.g.position.y + altura(v) * .5, z: v.z, face: v.face }); return; }      /* cura */
      var h = m.hab; if(!h || h.solto) return; h.q = local(e.q); h.w = e.w; h.t = Math.max(h.t, h.T - e.w); h.tm = 0; h.g = marca(h.q, h.D.tipo === 'deb' ? 6 : h.D.el); },
    /* clipe do mob enquanto conjura; true = cuidei da animacao */
    anim: function(m){ var s = m.hab, a = m.acoes; if(!s) return false; var nome = s.D.clipe && a[s.D.clipe] ? s.D.clipe : a.hab ? 'hab' : 'atk', cl = a[nome] && a[nome].getClip(); if(!cl) return false; var dur = cl.duration / 1.25, gp = nome === s.D.clipe ? s.D.golpe : .55, ini = Math.min(s.T, dur * gp);      /* [prime] gesto proprio da skill, no instante do golpe que o cliente marca */
      if(!s.gesto && s.t < s.T - ini){ C.toca(m, 'atkwait', { vel: 1.25, fade: .2 }); return true; }
      if(!s.gesto){ s.gesto = true; C.toca(m, nome, { uma: true, forcar: true, fade: .12, vel: 1.25 * Math.max(1, dur * gp / Math.max(.2, s.T - s.t)) }); }
      return true; },
    tick: function(dt){ if(!C) return; var i;
      for(i = vivos.length - 1; i >= 0; i--){ var s = vivos[i], u; s.t += dt;
        if(s.m.dead || s.fim){ some(s.g); acaba(s); vivos.splice(i, 1); continue; }
        if(s.g){ s.tm += dt; u = s.g.material.uniforms; u.uT.value = s.tm; if(!s.solto){ u.uU.value = limpo(s.w) ? 1 : Math.min(1, s.tm / Math.max(.1, s.w)); u.uO.value = forca(s.tm, s.w); } }
        if(!s.solto && s.t >= s.T){ if(!s.q && s.t < s.T + .5) continue; solta(s); }
        if(s.solto){ s.tf += dt; if(s.g && limpo(s.w)){ some(s.g); s.g = null; } if(s.g){ u = s.g.material.uniforms; var v = s.tf / .28; u.uU.value = 1; u.uFim.value = Math.max(0, 1 - v); u.uO.value = Math.max(0, 1 - v); if(v >= 1){ some(s.g); s.g = null; } } if(s.tf > .9){ acaba(s); vivos.splice(i, 1); } } }
      for(i = voos.length - 1; i >= 0; i--){ var f = voos[i], q = f.s.q, fim = false; f.d += VOO * dt; f.p.x = q[1] + Math.sin(q[4]) * f.d; f.p.z = q[2] + Math.cos(q[4]) * f.d; f.p.y = C.chao(f.p.x, f.p.z, q[3]) + Math.max(.9, Math.min(1.6, f.y0));
        if(f.g){ f.g.position.set(f.p.x, f.p.y, f.p.z); f.g.rotation.y = q[4]; }
        var L = alvos(); for(var j = 0; j < L.length; j++) if(dentro(q, L[j].x, L[j].z) && Math.hypot(L[j].x - f.p.x, L[j].z - f.p.z) < .9){ estoura(f.s, L[j], q[4]); fim = true; break; }
        if(fim || f.d >= q[5]){ f.no.parent = null; if(f.g) C.cena.remove(f.g); voos.splice(i, 1); } }
      for(i = chefes.length - 1; i >= 0; i--){ var c = chefes[i], U = c.g.material.uniforms, k = c.t += dt, w = (k - c.d) / c.w, mo = w < 1 && C.mob(c.id); if(k < c.d) continue;
        if(w < 1 && (!mo || mo.dead)){ some(c.g); chefes.splice(i, 1); continue; }      /* chefe caiu antes do golpe: a marca some */
        U.uT.value = k; U.uU.value = limpo(c.w) ? 1 : Math.min(1, w); if(w < 1) U.uO.value = forca(k - c.d, c.w); else { var r = 1 - (k - c.d - c.w) / .28; U.uFim.value = U.uO.value = Math.max(0, r); if(r <= 0){ some(c.g); chefes.splice(i, 1); } } } },
    /* golpes marcados dos chefes (mtele): [forma, x, z, y, ang, a, b, espera, duracao] */
    chefe: function(e, ctx){ if(!C) C = ctx(); if(!e || !e.L) return; var S = C.eu(); e.L.forEach(function(q){ if(Math.hypot(q[1] - S.px, q[2] - S.pz) > 80) return; chefes.push({ g: marca(local(q), 0), id: e.id, t: 0, d: q[7] || 0, w: Math.max(.2, q[8] || .8) }); }); },
    projDe: function(m, ctx){ if(!C) C = ctx(); var L = D && H[m.type] || [], i; for(i = 0; i < L.length; i++) if(D[L[i]].proj) return proj(D[L[i]].proj); return null; },
    _dbg: function(){ return { vivos: vivos, voos: voos, chefes: chefes, D: D }; } };
})();
