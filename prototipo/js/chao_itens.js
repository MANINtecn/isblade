/* chao_itens.js — [chao 29/12/2026] itens caidos no chao (dono: "o item cai no chao e a gente clica para pegar"). Modelos nativos do L2 (assets/itens_chao, gerado por
   tools/l2_dados/gerar_espolios.py); quem manda e o servidor (servidor/chao.js). Pegar: clique (PC) ou toque (celular) no item ou no nome; no PC tambem a tecla Z.
   Longe, o personagem anda ate la, como no L2.
   ChaoItens.init({ THREE, scene, camera(), getS(), envia(o), chao(x,z), loader, canvas, anda(x,z), andando(), para(), som(n), msg(t), livre(), prepara(raiz) })
   ChaoItens.recebe(m) = mensagens chao / chaosai / chaonao; .limpa() ao trocar de canal; .tick(dt) por quadro, antes do desenho; .perto(raio) pega o mais proximo. */
(function(){
  'use strict';
  var C = window.ChaoItens = {}, op = null, T3 = null, IT = new Map(), MODELOS = null, MAPA = {}, alvo = null, tPed = 0, v = null, fila = [], ESC = 4.2, LONGE = 48;      /* ESC: 3 = tamanho nativo (L2 x 0,03); um pouco maior porque a nossa camera fica mais longe */
  function dados(k){ var D = window.Loja && Loja.dados(); return (D && D.consumiveis[k]) || null; }
  function nome(i){ var n = i.k === 'adena' ? 'Adena' : ((dados(i.k) || {}).nome || i.k); return i.q > 1 ? n + ' (' + i.q.toLocaleString('pt-BR') + ')' : n; }
  function toque(){ return !!(window.QUAL && QUAL.touch); }
  C.init = function(o){
    op = o; T3 = o.THREE; v = new T3.Vector3();
    fetch('data/itens_chao.json?v=1').then(function(r){ return r.json(); }).then(function(j){ MAPA = j.itens; }).catch(function(){});
    o.loader.load('assets/itens_chao/itens_chao.glb?v=1', function(g){
      var M = {}, mats = {}; g.scene.traverse(function(n){ if(!n.isMesh) return; var p = n.parent && n.parent !== g.scene && n.parent.name ? n.parent : n, k = p.userData.name || p.name; (M[k] = M[k] || []).push(n);
        var m = n.material; mats[m.uuid] = mats[m.uuid] || new T3.MeshLambertMaterial({ map: m.map, side: T3.DoubleSide, alphaTest: m.alphaTest || 0, emissive: 0xffffff, emissiveMap: m.map, emissiveIntensity: .34 }); n.material = mats[m.uuid]; });
      MODELOS = M; try { if(op.prepara) op.prepara(g.scene); } catch(_){}
      IT.forEach(function(i){ if(i.obj) veste(i); });
    }, undefined, function(e){ console.warn('[chao] sem modelos', e); });
    window.addEventListener('pointerdown', aperta, true); window.addEventListener('pointerup', solta, true);
  };
  /* [brilho 29/12/2026] dono: "os itens nao estao brilhando; a adena quando cai fica brilhando, tem um brilhozinho". No cliente as moedas e cristais tem reflexo metalico (TexEnvMap no Shader do DropItemsTex);
     aqui o reflexo vira um lampejo em cruz que acende e apaga em cada item, mais uma luz fraca parada. UM desenho so para todos os itens (Points), leve no celular. */
  var B = null, BMAX = 48, SOBE = 18;
  function brilho(dt){
    if(!B){
      var g = new T3.BufferGeometry(); B = { p: new Float32Array(BMAX * 24), c: new Float32Array(BMAX * 24), f: new Float32Array(BMAX * 16), t: 0 };
      g.setAttribute('position', new T3.BufferAttribute(B.p, 3)); g.setAttribute('cor', new T3.BufferAttribute(B.c, 3)); g.setAttribute('fase', new T3.BufferAttribute(B.f, 2)); g.setDrawRange(0, 0);
      B.m = new T3.ShaderMaterial({ transparent: true, depthWrite: false, blending: T3.AdditiveBlending, uniforms: { t: { value: 0 }, alt: { value: 700 } },
        /* fase.y: 0 = luz parada, 1 = lampejo em cruz, 2 = brilho que sobe (so adena; fase.x = sorte de cada um), 3 = luz da adena */
        vertexShader: 'attribute vec3 cor;attribute vec2 fase;uniform float t,alt;varying vec3 vc;varying vec2 vf;void main(){vc=cor;vec3 p=position;float tam,b,mn=0.;' +
          'if(fase.y>1.5&&fase.y<2.5){float q=fase.x*7.31,c=fract(t*(.34+.16*fract(q*3.7))+fase.x),an=fase.x*41.+t*.7,r=.08+.36*fract(q);p+=vec3(cos(an)*r,c*(1.5+1.1*fract(q*5.1)),sin(an)*r);b=pow(sin(c*3.1416),.6)*(.6+.4*sin(t*11.+q*30.));tam=.3+.34*fract(q*9.3);mn=6.;b*=1.35;}' +
          'else{float c=fract(t*.6+fase.x);b=fase.y>.5&&fase.y<1.5?pow(max(0.,1.-abs(c-.18)/.18),1.6):.75+.25*sin(t*2.6+fase.x*6.28);tam=fase.y>2.5?3.2:fase.y>.5?1.15*(.35+.65*b):1.35;}' +
          'vf=vec2(fase.y,b);vec4 m=modelViewMatrix*vec4(p,1.);m.z+=fase.y>2.5?.5:.12;gl_Position=projectionMatrix*m;gl_PointSize=clamp(tam*projectionMatrix[1][1]*alt*.5/gl_Position.w,mn,170.);}',
        fragmentShader: 'varying vec3 vc;varying vec2 vf;void main(){vec2 q=gl_PointCoord*2.-1.;float d=length(q),a;if(vf.x>.5&&vf.x<2.5){vec2 k=abs(q);a=max(0.,1.-k.x*1.02)*exp(-k.y*26.)+max(0.,1.-k.y*1.02)*exp(-k.x*26.)+exp(-d*d*42.);a*=vf.y;}else{if(q.y>0.)d=length(vec2(q.x,q.y*3.6));a=pow(max(0.,1.-d),2.4)*(vf.x>2.5?.85:.5)*vf.y;}/* embaixo e achatada: o chao nao corta a luz em linha reta */if(a<.004)discard;gl_FragColor=vec4(mix(vc,vec3(1.),(vf.x>2.5?0.:min(vf.x,1.)*.45))*a,a);}' });
      B.o = new T3.Points(g, B.m); B.o.frustumCulled = false; B.o.renderOrder = 5; B.o.name = 'brilho_itens'; op.scene.add(B.o);
    }
    B.t += dt; var n = 0, S = op.getS();
    IT.forEach(function(i){ if(!i.obj || n + 2 + SOBE > BMAX * 8) return; var p = i.obj.position, dx = p.x - S.px, dz = p.z - S.pz; if(dx * dx + dz * dz > (i.k === 'adena' ? 2304 : 1156)) return;
      if(!i.cor){ var c = dados(i.k); i.cor = i.k === 'adena' ? [1, .8, .3] : c && c.preco >= 5000 ? [1, .68, .28] : [.62, .82, 1]; }
      for(var j = 0; j < 2; j++, n++){ var a = i.id * 2.4 + Math.floor(B.t * .6 + ((i.id * .37) % 1)) * 1.9; B.p[n * 3] = p.x + (j ? Math.sin(a) * .1 : 0); B.p[n * 3 + 1] = p.y + (j ? .14 : .08); B.p[n * 3 + 2] = p.z + (j ? Math.cos(a) * .1 : 0); B.c.set(i.cor, n * 3); B.f[n * 2] = (i.id * .37) % 1; B.f[n * 2 + 1] = j || (i.k === 'adena' ? 3 : 0); }
      /* [adena 29/12/2026] dono: "a adena tem um brilho proprio dela, varios efeitos subindo, da para ver de longe" */
      if(i.k === 'adena') for(j = 0; j < SOBE; j++, n++){ B.p[n * 3] = p.x; B.p[n * 3 + 1] = p.y + .05; B.p[n * 3 + 2] = p.z; B.c.set(i.cor, n * 3); B.f[n * 2] = (i.id * .37 + j * .618) % 1; B.f[n * 2 + 1] = 2; } });
    B.o.visible = n > 0; if(!n) return; B.m.uniforms.t.value = B.t; B.m.uniforms.alt.value = op.canvas.height || 700;
    var G = B.o.geometry; G.setDrawRange(0, n); G.attributes.position.needsUpdate = G.attributes.cor.needsUpdate = G.attributes.fase.needsUpdate = true;
  }
  function chaveModelo(k){ var m = MAPA[k] || MAPA.mat_1865; return m ? m[0].replace(/[\[\]\.:\/]/g, '') : ''; }      /* o GLTFLoader limpa esses caracteres do nome */
  function veste(i){
    if(!MODELOS || i.vestido) return; var L = MODELOS[chaveModelo(i.k)]; if(!L) return; i.vestido = true;
    L.forEach(function(m){ var c = new T3.Mesh(m.geometry, m.material); c.castShadow = false; c.receiveShadow = false; i.malha.add(c); });
    if(i.k === 'adena') for(var n = 1; n < 5; n++) L.forEach(function(m){ var c = new T3.Mesh(m.geometry, m.material); c.position.set(Math.sin(n * 2.1) * .022, n > 2 ? .006 : .001 * n, Math.cos(n * 2.1) * .022); c.rotation.y = n; i.malha.add(c); });      /* punhado de moedas */
  }
  function monta(i, de){
    var y = 0; try { y = op.chao(i.x, i.z) || 0; } catch(_){}
    i.y = y; i.obj = new T3.Group(); i.obj.position.set(i.x, y + .02, i.z); i.malha = new T3.Group(); i.malha.scale.setScalar(ESC); i.malha.rotation.y = i.id * 1.7; i.obj.add(i.malha); veste(i);
    if(window.NomesTela){
      var tq = toque(), f = tq ? 12 : 11, c = dados(i.k), raro = c && c.preco >= 5000;
      i.tag = NomesTela.cria(T3, { w: 190, h: f + 8, longe: tq ? 18 : 24, prio: raro ? -1 : -2, pinta: function(g){
        g.font = '700 ' + f + 'px Tahoma,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; var t = nome(i), w = Math.min(186, g.measureText(t).width); i.larg = w; i.tag.larg = w + 8;
        g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(t, 95, f / 2 + 4, 186); g.fillStyle = i.k === 'adena' ? '#ffe08a' : raro ? '#ffcf5a' : '#f2f2f2'; g.fillText(t, 95, f / 2 + 4, 186); } });
      i.tag.position.y = .42; i.obj.add(i.tag);
    }
    if(de){ i.t = 0; i.de = de; i.obj.position.set(de[0], y + .9, de[1]); if(i.tag) i.tag.visible = false; } else i.t = -1;
    op.scene.add(i.obj);
  }
  function tira(i){ if(i.obj){ op.scene.remove(i.obj); if(i.tag && i.tag.apaga) i.tag.apaga(); i.obj = null; } }
  C.recebe = function(m){
    if(!op) return;
    if(m.t === 'chao' && m.de && !C.dica){ var S0 = op.getS(); if(Math.hypot(m.de[0] - S0.px, m.de[1] - S0.pz) < 8){ C.dica = 1; try { if(!localStorage.getItem('isblade.dica_chao')){ localStorage.setItem('isblade.dica_chao', '1'); op.msg(toque() ? 'Toque no item caído para pegar.' : 'Clique no item caído ou aperte Z para pegar.'); } } catch(_){} } }      /* uma vez por aparelho */
    if(m.t === 'chao') (m.l || []).forEach(function(a){ if(IT.has(a[0])) return; IT.set(a[0], { id: a[0], k: a[1], q: a[2], x: a[3], z: a[4], de: m.de || null, novo: !!m.de }); });
    else if(m.t === 'chaosai'){ var i = IT.get(m.id); if(!i) return; IT.delete(m.id); if(alvo === i) alvo = null; if(m.v && i.obj && i.t < 0){ i.sai = .22; i.meu = window.Net && Net.id === m.v; if(i.tag) i.tag.visible = false; fila.push(i); if(i.meu) op.som('pegar'); } else tira(i); }
    else if(m.t === 'chaonao'){ var q = IT.get(m.id); if(q) q.ped = 0; op.som('impossivel'); op.msg(m.m === 'dono' ? 'Você não conseguiu pegar ' + (m.q > 1 ? m.q + ' ' : '') + m.n + ': outro jogador tem a preferência.' : m.m === 'cheia' ? 'Você já carrega o máximo desse item.' : 'Chegue mais perto do item.'); }
  };
  C.limpa = function(){ IT.forEach(tira); IT.clear(); fila.forEach(tira); fila = []; alvo = null; };
  C.total = function(){ return IT.size; };
  C.lista = function(){ return Array.from(IT.values()); };
  function pega(i){
    var S = op.getS(), t = performance.now(); if(!i || S.pdead) return; var d = Math.hypot(i.x - S.px, i.z - S.pz);
    if(d <= 2.4){ if(t - (i.ped || 0) < 900) return; i.ped = t; if(alvo === i){ alvo = null; op.para(); } op.envia({ t: 'pegar', id: i.id }); if(op.agacha) op.agacha(); return; }
    alvo = i; tPed = t; op.anda(i.x, i.z);
  }
  C.pega = pega;
  C.perto = function(raio){
    if(!op) return false; var S = op.getS(), t = performance.now(), b = null, bd = raio || 12;
    IT.forEach(function(i){ if(!i.obj || i.t >= 0 || t - (i.ped || 0) < 900) return; var d = Math.hypot(i.x - S.px, i.z - S.pz); if(d < bd){ bd = d; b = i; } });
    if(!b) return false; pega(b); return true;
  };
  /* item debaixo do ponteiro: o modelo ou o nome */
  C.noPonto = function(cx, cy){
    var cam = op.camera(), S = op.getS(), b = null, bd = 1e9, R = toque() ? 34 : 17;
    IT.forEach(function(i){
      if(!i.obj || !i.obj.visible || i.t >= 0 || Math.hypot(i.x - S.px, i.z - S.pz) > 26) return;
      v.set(i.x, i.y + .12, i.z).project(cam); if(v.z > 1) return; var px = (v.x + 1) / 2 * innerWidth, py = (1 - v.y) / 2 * innerHeight, d = Math.hypot(cx - px, cy - py);
      v.set(i.x, i.y + .44, i.z).project(cam); var ty = (1 - v.y) / 2 * innerHeight, meia = (i.larg || 60) / 2 + 6, n = Math.abs(cx - px) < meia && cy > ty - 24 && cy < ty + 6; if(n) d = Math.min(d, 6 + Math.abs(cx - px) * .1);
      if((n || d < R) && d < bd){ bd = d; b = i; } });
    return b;
  };
  var tq0 = null;
  function noJogo(e){ var t = e.target; return t === op.canvas || (t && t.id === 'nomesTela'); }
  function aperta(e){
    if(!op || !IT.size) return;
    if(e.pointerType === 'touch'){ tq0 = noJogo(e) ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null; return; }
    if(e.button !== 0 || !noJogo(e) || !op.livre()) return; var i = C.noPonto(e.clientX, e.clientY); if(i){ e.stopPropagation(); e.preventDefault(); pega(i); }
  }
  function solta(e){ if(!tq0 || e.pointerId !== tq0.id) return; var q = tq0; tq0 = null; if(performance.now() - q.t > 320 || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 16) return; var i = C.noPonto(e.clientX, e.clientY); if(i) setTimeout(function(){ pega(i); }, 0); }      /* toque curto; arrastar continua sendo o analogico ou a camera */
  C.tick = function(dt){
    if(!op) return; var S = op.getS(), n = 0;
    IT.forEach(function(i){
      var dx = i.x - S.px, dz = i.z - S.pz, d = dx * dx + dz * dz;
      if(d > LONGE * LONGE){ if(i.obj && d > 3600) tira(i); return; }
      if(!i.obj){ if(n++ > 3) return; monta(i, i.novo ? i.de : null); i.novo = false; }
      if(i.t >= 0){ i.t += dt / .42; var k = Math.min(1, i.t); i.obj.position.set(i.de[0] + (i.x - i.de[0]) * k, i.y + .02 + .9 * (1 - k) + Math.sin(k * Math.PI) * .9, i.de[1] + (i.z - i.de[1]) * k); i.malha.rotation.x = (1 - k) * 5;
        if(k >= 1){ i.t = -1; i.malha.rotation.x = 0; if(i.tag) i.tag.visible = true; if(d < 400) op.som((MAPA[i.k] || [])[1] || 'itemdrop_sack'); } }
    });
    for(var j = fila.length - 1; j >= 0; j--){ var f = fila[j]; f.sai -= dt; if(f.sai <= 0){ tira(f); fila.splice(j, 1); continue; } if(f.meu){ f.obj.position.x += (S.px - f.obj.position.x) * Math.min(1, dt * 12); f.obj.position.z += (S.pz - f.obj.position.z) * Math.min(1, dt * 12); f.obj.position.y += dt * 4; } f.malha.scale.setScalar(ESC * Math.max(.05, f.sai / .22)); }
    if(IT.size || (B && B.o.visible)) brilho(dt);
    if(alvo){ if(!IT.has(alvo.id) || S.pdead || performance.now() - tPed > 9000) alvo = null; else if(Math.hypot(alvo.x - S.px, alvo.z - S.pz) <= 2) pega(alvo); else if(!op.andando()) alvo = null; }      /* andou com as teclas = desistiu */
  };
})();
