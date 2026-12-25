/* Visibilidade das skills dos OUTROS jogadores (18/11/2026).
   1) aviso(): marca no chao, por ~0,5 s, a area que a skill de um inimigo vai acertar (faixa, cone ou losango), para dar tempo de esquivar/bloquear mesmo quando o efeito
      bonito atrasa, e para o celular (efeito reduzido) nao perder a leitura do golpe. Pool fixo de 8 marcas (sem alocar nada na hora do golpe), formas angulares, aditivo, 1 textura cada.
   2) cota(): limite de efeitos completos de skill de outros por janela de 0,4 s (celular: 2; PC: 5). O aviso do chao e' SEMPRE mostrado; so o enfeite e' cortado.
   Uso: RemoteVis.init(THREE, scene, alturaDoChao(x,z)?)  ->  RemoteVis.aviso(e, sk, f) / RemoteVis.cota() */
(function(){
  var T, cena, alt = null, pool = [], i0 = 0, tex = {}, geo = null, geoC = null, janela = 0, usados = 0;
  var COR = 0xff5a3a, DUR = .55;
  function touch(){ return !!(window.QUAL && (QUAL.touch || QUAL.nivel === 'baixa')); }
  function canvasTex(desenha){
    var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d'); desenha(g); var t = new T.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  function criaTexturas(){
    /* faixa (retangulo) e cone (triangulo) apontam para +Z do plano; losango = area em volta do lutador. Bordas retas, miolo mais fraco que a borda (le-se o contorno) */
    tex.faixa = canvasTex(function(g){ var d = g.createLinearGradient(0, 0, 0, 128); d.addColorStop(0, 'rgba(255,255,255,.95)'); d.addColorStop(.5, 'rgba(255,255,255,.28)'); d.addColorStop(1, 'rgba(255,255,255,.1)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 6; g.strokeRect(3, 3, 122, 122); });
    tex.cone = canvasTex(function(g){ var d = g.createLinearGradient(0, 128, 0, 0); d.addColorStop(0, 'rgba(255,255,255,.08)'); d.addColorStop(1, 'rgba(255,255,255,.95)'); g.fillStyle = d; g.beginPath(); g.moveTo(64, 2); g.lineTo(126, 126); g.lineTo(2, 126); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke(); });
    tex.circulo = canvasTex(function(g){ var d = g.createRadialGradient(64, 64, 2, 64, 64, 63); d.addColorStop(0, 'rgba(255,255,255,.10)'); d.addColorStop(.82, 'rgba(255,255,255,.34)'); d.addColorStop(.93, 'rgba(255,255,255,.95)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); });
    tex.losango = canvasTex(function(g){ var d = g.createRadialGradient(64, 64, 4, 64, 64, 64); d.addColorStop(0, 'rgba(255,255,255,.08)'); d.addColorStop(.8, 'rgba(255,255,255,.45)'); d.addColorStop(1, 'rgba(255,255,255,.95)'); g.fillStyle = d; g.beginPath(); g.moveTo(64, 2); g.lineTo(126, 64); g.lineTo(64, 126); g.lineTo(2, 64); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke(); });
  }
  function init(THREE_, cena_, altFn){
    if(T) return; T = THREE_; cena = cena_; alt = altFn || null; criaTexturas();
    geo = new T.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, .5);      /* plano deitado, base na origem e ponta em +Z */
    geoC = new T.PlaneGeometry(1, 1); geoC.rotateX(-Math.PI / 2);      /* mesmo plano, centrado (area em volta do lutador) */
    for(var i = 0; i < 8; i++){
      var m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: COR, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 4; m.userData = { t: 1, dur: DUR }; cena.add(m); pool.push(m);
    }
  }
  function marca(x, z, f, comp, larg, forma, centrado){
    var m = pool[i0++ % pool.length], y = (alt ? alt(x, z) : 0) + .09;
    m.geometry = centrado ? geoC : geo; m.material.map = tex[forma]; m.material.needsUpdate = true;
    m.position.set(x, y, z); m.rotation.set(0, f, 0); m.scale.set(larg, 1, comp);
    m.userData.t = 0; m.visible = true; m.material.opacity = .6;
  }
  /* e = jogador remoto (x, z, team, arma), sk = skill (range, half, suporte, proj, area), f = direcao do golpe */
  function aviso(e, sk, f){
    if(!T || !sk || sk.suporte || sk.area) return;
    if(window.Net && Net.hostil && !Net.hostil(e)) return;      /* aliado/grupo/mesmo time: sem marca */
    if(sk.proj){ if(ON) meu(sk, e.x, e.z, f, null, COR); return; }      /* [telegrafo] skill que voa de inimigo: faixa vermelha ate o alcance */
    var r = +sk.range || 0, h = +sk.half || 0; if(r < .5) return;
    if(h >= 3){ var d = r * 2; marca(e.x, e.z, Math.PI / 4, d * .72, d * .72, 'losango', true); return; }      /* area em volta do lutador: losango (quadrado girado) */
    var larg = Math.max(1.2, Math.min(r * 2 * Math.tan(Math.min(h, 1.4)), r * 2.2));
    marca(e.x, e.z, f, r, larg, h < .5 ? 'faixa' : 'cone', false);
  }
  /* [telegrafo 19/12] ALCANCE DAS SKILLS NO CHAO (pedido do dono): o jogo nao tem target, entao a skill mostra no chao onde vai acertar, como o aviso dos chefes.
     Forma por tipo: faixa (proj / half pequeno), cone, circulo em volta de quem lanca (half >= 3) ou circulo no ponto mirado (area). Cor = a da skill (css). Dura ate o golpe cair.
     Liga/desliga em CONFIGURACOES ("Mostrar alcance das skills no chao", salvo em isblade.telegrafo). */
  var ON = true, poolM = [], iM = 0;
  try { ON = localStorage.getItem('isblade.telegrafo') !== '0'; } catch(_){}
  function ligado(v){ if(v === undefined) return ON; ON = !!v; try { localStorage.setItem('isblade.telegrafo', ON ? '1' : '0'); } catch(_){} var c = document.getElementById('cfgTelegrafo'); if(c) c.checked = ON; return ON; }
  function ligaCheckbox(){ var c = document.getElementById('cfgTelegrafo'); if(!c) return; c.checked = ON; c.addEventListener('change', function(){ ligado(c.checked); }); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligaCheckbox); else setTimeout(ligaCheckbox, 0);
  function marcaM(x, z, f, comp, larg, forma, centrado, cor, dur){
    if(!poolM.length){ for(var i = 0; i < 6; i++){ var q = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); q.visible = false; q.frustumCulled = false; q.renderOrder = 4; q.userData = { t: 1, dur: .6 }; cena.add(q); poolM.push(q); } }
    var m = poolM[iM++ % poolM.length], y = (alt ? alt(x, z) : 0) + .1;
    m.geometry = centrado ? geoC : geo; m.material.map = tex[forma]; m.material.color.setHex(cor); m.material.needsUpdate = true;
    m.position.set(x, y, z); m.rotation.set(0, f, 0); m.scale.set(larg, 1, comp);
    m.userData.t = 0; m.userData.dur = dur; m.visible = true; m.material.opacity = .7;
  }
  /* sk = skill do JSON da arma; (x, z, f) = quem lanca; mira = {x,z} do ponto mirado (skill de area); cor opcional (inimigo = vermelho) */
  /* [marca-fixa 24/12] durS = a marca fica ate a magia cair (conjuracao); segue() -> {x,z,f}: faixa/cone acompanha quem conjura, porque a magia sai para onde ele mira no fim. Devolve funcao que apaga (magia cancelada) */
  function meu(sk, x, z, f, mira, cor, durS, segue){
    if(ON && T && sk && !sk.suporte && sk.area && sk.area.raio && window.MarcaArea && MarcaArea.ativo){      /* [marca-area 24/12] area: circulo magico do L2 (marca_area.js) */
      var A = Math.min(+sk.range || 8, 8), Pm = mira && typeof mira.x === 'number' ? mira : { x: x + Math.sin(f) * A, z: z + Math.cos(f) * A }, du = Math.max(.45, Math.min(1.6, ((+sk.dur || 1) * (+sk.hitk || .5)) || .7), +sk.area.delay || .8, durS || 0), h = MarcaArea.mostra(Pm.x, Pm.z, sk.area.raio, MarcaArea.cor(sk), du); return h && h.fim;
    }
    var i0 = iM; meu0(sk, x, z, f, mira, cor, durS); if(iM === i0) return null; var m = poolM[i0 % poolM.length], n = m.userData.n = (m.userData.n || 0) + 1; m.userData.segue = segue && !(sk.area && sk.area.raio) ? segue : null; return function(){ if(m.userData.n === n) m.visible = false; }; }
  function meu0(sk, x, z, f, mira, cor, durS){
    if(!ON || !T || !sk || sk.suporte) return;
    var c = cor; if(c === undefined){ c = parseInt(String(sk.css || '#ffd166').slice(1), 16); if(!(c >= 0)) c = 0xffd166; }
    var dur = Math.max(.45, Math.min(1.6, ((+sk.dur || 1) * (+sk.hitk || .5)) || .7)); if(durS > dur) dur = durS;
    if(sk.area && sk.area.raio){ var P = mira && typeof mira.x === 'number' ? mira : { x: x + Math.sin(f) * Math.min(+sk.range || 8, 8), z: z + Math.cos(f) * Math.min(+sk.range || 8, 8) }, d = sk.area.raio * 2; marcaM(P.x, P.z, 0, d, d, 'circulo', true, c, Math.max(dur, +sk.area.delay || .8)); return; }
    var r = +sk.range || 0, h = +sk.half || 0; if(r < .5) return;
    if(sk.proj){ var w = Math.max(1, +sk.proj.width || 1.2); marcaM(x, z, f, r, w, 'faixa', false, c, dur); return; }
    if(h >= 3){ var dd = r * 2; marcaM(x, z, 0, dd, dd, 'circulo', true, c, dur); return; }
    var larg = Math.max(1.2, Math.min(r * 2 * Math.tan(Math.min(h, 1.4)), r * 2.2));
    marcaM(x, z, f, r, larg, h < .5 ? 'faixa' : 'cone', false, c, dur);
  }
  function tickM(dt){
    for(var i = 0; i < poolM.length; i++){
      var m = poolM[i]; if(!m.visible) continue;
      m.userData.t += dt / m.userData.dur; var u = m.userData.t;
      if(u >= 1){ m.visible = false; m.material.opacity = 0; continue; }
      if(m.userData.segue){ var q = m.userData.segue(); m.position.set(q.x, (alt ? alt(q.x, q.z) : 0) + .1, q.z); if(m.geometry !== geoC) m.rotation.y = q.f; }
      m.material.opacity = u < .75 ? .55 + .15 * Math.sin(u * 14) : .6 * (1 - (u - .75) / .25);      /* pulsa ate o golpe e some */
    }
  }
  function tick(dt){
    tickM(dt);
    for(var i = 0; i < pool.length; i++){
      var m = pool[i]; if(!m.visible) continue;
      m.userData.t += dt / DUR; var u = m.userData.t;
      if(u >= 1){ m.visible = false; m.material.opacity = 0; continue; }
      m.material.opacity = .6 * (1 - u * u);
    }
  }
  function cota(){
    var agora = performance.now(); if(agora - janela > 400){ janela = agora; usados = 0; }
    usados++; return usados <= (touch() ? 2 : 5);
  }
  /* o aquecimento das skills dispara efeitos: os do Guerreiro nascem NA POSICAO DO JOGADOR (usam S.px/ponta da espada), os das outras armas em (-3000,-3000). Alguns (rochas, fissuras, marcas)
     nascem com atraso e nao somem sozinhos. Varre por ~8 s essas duas areas e tira da cena SO o que nao existia antes (antes = conjunto dos filhos da cena no inicio) e e' malha/sprite/pontos
     sem esqueleto (jogadores sao Group, nunca entram). */
  function limpaAquecimento(cena_, antes, cx, cz){
    var n = 0, iv = setInterval(function(){
      n++; cena_.children.slice().forEach(function(o){
        if(antes && antes.has(o)) return;
        if(!(o.isMesh || o.isSprite || o.isPoints) || o.isSkinnedMesh) return;
        var x = o.position.x, z = o.position.z;
        if((Math.abs(x + 3000) < 300 && Math.abs(z + 3000) < 300) || (Math.abs(x - cx) < 30 && Math.abs(z - cz) < 30)) cena_.remove(o);
      });
      if(n > 32) clearInterval(iv);
    }, 250);
  }
  window.RemoteVis = { init: init, meu: meu, ligado: ligado, aviso: aviso, tick: tick, cota: cota, limpaAquecimento: limpaAquecimento };
})();
