/* mapa_l2.js — Mapa de Dion (Alt+M, botao do mapa do menu) e radar (minimapa) no tema carmesim do L2.
   Dados: data/mapa_dion.json (gerado por tools/dion/gerar_mapa_dion.py a partir dos spawns e NPCs reais); imagens em assets/mapa/.
   Convencao: coordenadas "Dion local" (x, z); mundo = x + 1500. Norte = -z (para cima no mapa), leste = +x.
   API: MapaL2.alterna(), MapaL2.abre(), MapaL2.fecha(), MapaL2.radar() (chamado por updateCityMinimap em cidade.html). */
window.MapaL2 = (function(){
  'use strict';
  var A = 'assets/mapa/', V = '?v=2';
  var D = null, IMG = {}, pronto = false, carregando = false;
  var el = null, cv = null, cx2 = null, vp = null, tip = null, info = null, loopId = 0, aberto = false;
  var aba = 'regiao';
  var view = { regiao: { ix: 512, iy: 512, k: 0.42 }, vila: { ix: 320, iy: 300, k: 0.85 } };
  var opt = { zonas: true, npcs: true }, hits = [], W = 552, H = 410, dpr = 1, centrou = false, segue = true;      /* segue: o mapa acompanha o jogador ate ele arrastar; abrir ou 'Centralizar em voce' volta a acompanhar */
  var ICO = 18, NOME_ICO = { gatekeeper: 'Gatekeeper (teleporte)', templo: 'Templo', ferreiro: 'Ferreiro', orc: 'Guilda dos Orcs', armas: 'Armas e Armaduras',
    guerreiro: 'Guilda dos Guerreiros', armazem: 'Armazém', mercearia: 'Mercearia', darkelf: 'Guilda dos Elfos Negros' };
  var RAIOS = [70, 120, 200, 350], mm = { z: 1, rot: true };
  try { var q = JSON.parse(localStorage.getItem('isblade.radar') || '{}'); if(typeof q.z === 'number') mm.z = Math.max(0, Math.min(3, q.z | 0)); if(q.rot === false) mm.rot = false; } catch(_){}
  function salvaMM(){ try { localStorage.setItem('isblade.radar', JSON.stringify(mm)); } catch(_){} }

  /* ---------------- dados ---------------- */
  function carrega(cb){
    if(pronto){ cb && cb(); return; }
    if(carregando){ if(cb) (carrega._f = carrega._f || []).push(cb); return; }
    carregando = true; if(cb) (carrega._f = carrega._f || []).push(cb);
    fetch('data/mapa_dion.json' + V).then(function(r){ return r.json(); }).then(function(d){
      D = d; if(window.DionNpcs && DionNpcs.noMapa) DionNpcs.noMapa(D);      /* NPC que o GM mudou de lugar */
      var falta = 0, lista = { base: D.regiao.img, zon: D.regiao.zonas, vila: D.vila.img, ico: A + 'icones.png', arrow: A + 'radar_arrow.png', n: A + 'radar_n.png', pin: A + 'mapicon_mark.png' };
      Object.keys(lista).forEach(function(k){ falta++; var i = new Image(); i.onload = i.onerror = function(){ if(--falta === 0){ pronto = true; try { mascaraVila(); } catch(_){} (carrega._f || []).forEach(function(f){ try { f(); } catch(_){} }); carrega._f = []; } }; i.src = lista[k] + V; IMG[k] = i; });
    }).catch(function(e){ carregando = false; try { console.warn('mapa_l2: dados nao carregaram', e); } catch(_){} });
  }

  /* a vila nativa vira um recorte com borda suave, para entrar por cima do terreno (mapa em zoom e radar) */
  function mascaraVila(){
    var o = document.createElement('canvas'); o.width = o.height = 640; var c = o.getContext('2d'); c.drawImage(IMG.vila, 0, 0);
    c.globalCompositeOperation = 'destination-in'; var g = c.createRadialGradient(330, 300, 150, 330, 300, 300); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.62, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 640, 640); IMG.vilaM = o;
  }
  /* desenha a vila no referencial em unidades de Dion (origem = ponto 0,0 do chamador); u = px de tela por unidade */
  function vilaEm(c, u){
    if(!IMG.vilaM) return; var C = D.vila; c.save(); c.translate((0 - C.bx) / C.ax * u, (0 - C.bz) / C.az * u); c.scale(u / C.ax, u / C.az); c.drawImage(IMG.vilaM, 0, 0); c.restore();
  }

  /* ---------------- jogador ---------------- */
  var CAM = null, VD = null;      /* camera do jogo: cidade.html entrega em MapaL2.radar(camera) */
  function eu(){
    var S = window.S; if(!S || typeof S.px !== 'number') return null;
    var x = S.px - 1500, z = S.pz;
    var dentro = D && x > D.regiao.x0 - 20 && x < D.regiao.x1 + 20 && z > D.regiao.z0 - 20 && z < D.regiao.z1 + 20;
    /* [25/12] h = para onde a CAMERA olha; f = para onde o CORPO do personagem esta virado (0 = norte, sentido horario).
       Antes lia window.camera, que nao existe: h ficava 0, a seta apontava sempre para o norte e o radar nunca girava. */
    var h = 0, c = CAM;
    try { if(c && c.getWorldDirection){ var v = c.getWorldDirection(VD || (VD = new c.position.constructor())); h = Math.atan2(v.x, -v.z); } } catch(_){}
    return { x: x, z: z, h: h, f: Math.PI - (S.face || 0), dentro: !!dentro, nv: S.lvl || 1 };
  }
  function imgReg(x, z){ var R = D.regiao; return [(x - R.x0) / (R.x1 - R.x0) * R.n, (z - R.z0) / (R.z1 - R.z0) * R.n]; }
  function vilaUn(px, py){ var C = D.vila; return [(px - C.bx) / C.ax, (py - C.bz) / C.az]; }
  function imgVila(x, z){ var C = D.vila; return [C.ax * x + C.bx, C.az * z + C.bz]; }
  function proj(x, z){ return aba === 'vila' ? imgVila(x, z) : imgReg(x, z); }
  var BUSSOLA = ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'];
  function direcao(dx, dz){ var a = Math.atan2(dx, -dz); if(a < 0) a += Math.PI * 2; return BUSSOLA[Math.round(a / (Math.PI / 4)) % 8]; }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* chefe no mapa e no radar: area vermelha com aro dourado (rz = raio; 0 = sem area) e losango de meia-largura m */
  function marcaChefe(c, x, y, rz, m){
    c.save(); c.translate(x, y);
    if(rz){ c.beginPath(); c.arc(0, 0, rz, 0, 7); c.fillStyle = 'rgba(224,16,48,.42)'; c.fill(); c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 3.4; c.stroke(); c.strokeStyle = '#ffd34d'; c.lineWidth = 1.8; c.stroke(); }
    c.rotate(Math.PI / 4); c.shadowColor = 'rgba(0,0,0,.9)'; c.shadowBlur = 4; c.fillStyle = '#e01030'; c.strokeStyle = '#fff3c4'; c.lineWidth = 1.8; c.fillRect(-m, -m, m * 2, m * 2); c.shadowBlur = 0; c.strokeRect(-m, -m, m * 2, m * 2); c.restore();
  }
  /* spot recomendado para o nivel do jogador: o mais proximo com nivel entre nv-3 e nv+2; senao o mais proximo acima */
  function recomenda(p){
    if(!D || !p) return null; var best = null, bd = 1e12, alt = null, ad = 1e12;
    D.spots.forEach(function(s){
      var d = (s.x - p.x) * (s.x - p.x) + (s.z - p.z) * (s.z - p.z);
      if(s.nv >= p.nv - 3 && s.nv <= p.nv + 2){ if(d < bd){ bd = d; best = s; } }
      else if(s.nv > p.nv + 2){ if(d < ad){ ad = d; alt = s; } }
    });
    var s = best || alt; if(!s) return null; var dx = s.x - p.x, dz = s.z - p.z;
    return { s: s, dist: Math.round(Math.sqrt(dx * dx + dz * dz)), dir: direcao(dx, dz), ideal: !!best };
  }

  /* ---------------- destino marcado (alfinete) e guia de direcao ---------------- */
  var pin = null, modoPin = false, guiaG = null;
  try { var _pj = JSON.parse(localStorage.getItem('isblade.mapa_pin') || 'null'); if(_pj && isFinite(_pj.x) && isFinite(_pj.z)) pin = { x: +_pj.x, z: +_pj.z }; } catch(_){}
  function poePin(x, z){ pin = { x: x, z: z }; try { localStorage.setItem('isblade.mapa_pin', JSON.stringify(pin)); } catch(_){} sis('Destino marcado no mapa. A seta em volta do seu personagem aponta o caminho.'); }
  function limpaPin(msg){ if(!pin) return; pin = null; try { localStorage.removeItem('isblade.mapa_pin'); } catch(_){} if(msg) sis('Destino removido.'); }
  function sis(t){ try { if(window.Chat && Chat.sistema) Chat.sistema(t); } catch(_){} }
  function distPin(P){ if(!pin || !P) return null; var dx = pin.x - P.x, dz = pin.z - P.z; return { dx: dx, dz: dz, d: Math.sqrt(dx * dx + dz * dz) }; }
  /* seta-guia NATIVA das missoes do L2 (engine.dll, Canvas.DrawQuestArrow): efeito LineageEffect.e_u088_a preso ao personagem, a 0,75 da altura de colisao acima do centro dele,
     girado para o destino; perto do destino (128 uu = 6,4 m no L2; aqui CHEGA) ele some e entra o e_u088_b (chegada). */
  var CHEGA = 15, chegouAte = 0;      /* dono 25/12: o destino some um pouco antes de chegar em cima (no L2 sao 6,4 m, e o ponto pode cair dentro de casa ou muro) */
  var guiaFx = null, ALT = 1.0;      /* dono 23/12: na cintura (no L2 fica acima, a 0,75 da colisao; estava na cabeca) */
  function tiraGuia(){ if(guiaFx){ guiaFx.para(); guiaFx.ef.em.forEach(function(e){ e.P.length = 0; }); guiaFx = null; } }
  function guia(THREE, scene, S, agora){
    if(chegouAte && guiaG && S && typeof S.px === 'number'){ if(agora > chegouAte) chegouAte = 0; else { guiaG.position.set(S.px, (S.py || 0) + ALT, S.pz); guiaG.updateMatrixWorld(); } }      /* o efeito de chegada acompanha o personagem */
    if(!pin || !S || typeof S.px !== 'number' || S.px < 800){ tiraGuia(); return; }
    var dx = pin.x + 1500 - S.px, dz = pin.z - S.pz, chegou = Math.sqrt(dx * dx + dz * dz) < CHEGA;
    if(chegou){ limpaPin(false); sis('Você chegou ao destino marcado.'); }      /* primeiro tira o pino: nao depende de o efeito estar carregado */
    if(!window.L2FX || !L2FX.pronto || !window.__skillsQuentes){ if(chegou) tiraGuia(); return; }      /* so depois do aquecimento das skills: ele tira da cena tudo o que nasceu durante a carga */
    if(!guiaG){ guiaG = new THREE.Object3D(); scene.add(guiaG); }
    guiaG.position.set(S.px, (S.py || 0) + ALT, S.pz); guiaG.userData.face = Math.atan2(dx, dz); guiaG.updateMatrixWorld();
    if(chegou){ tiraGuia(); chegouAte = agora + 1700; if(L2FX.carregado('e_u088_b')) L2FX.toca('e_u088_b', { segue: guiaG, preso: true, face: guiaG.userData.face, dura: 1.6 }); return; }
    if(!guiaFx && L2FX.carregado('e_u088_a') && L2FX.carregado('e_u088_b')) guiaFx = L2FX.toca('e_u088_a', { segue: guiaG, preso: true, face: guiaG.userData.face });
  }

  /* ---------------- janela ---------------- */
  function monta(){
    if(el) return;
    el = document.createElement('div'); el.id = 'mapa-l2'; el.className = 'ui';
    el.innerHTML = '<div class="mp-tb"><b>Mapa — Dion</b><button type="button" class="mp-x" title="Fechar"></button></div>' +
      '<div class="mp-co"><div class="mp-abas"><button type="button" class="ab on" data-a="regiao">Região</button><button type="button" class="ab" data-a="vila">Vila</button><span class="esp"></span>' +
      '<button type="button" class="zm pin" title="Marcar destino: clique aqui e depois no mapa (botão direito remove)"></button><button type="button" class="zm eu" title="Centralizar em você"></button><button type="button" class="zm out" title="Diminuir"></button><button type="button" class="zm in" title="Ampliar"></button></div>' +
      '<div class="mp-vp"><canvas></canvas><div class="mp-tip"></div></div>' +
      '<div class="mp-leg"></div><div class="mp-info"></div></div>';
    document.body.appendChild(el);
    vp = el.querySelector('.mp-vp'); cv = el.querySelector('canvas'); cx2 = cv.getContext('2d'); tip = el.querySelector('.mp-tip'); info = el.querySelector('.mp-info');
    ['pointerdown', 'keydown', 'wheel', 'click'].forEach(function(ev){ el.addEventListener(ev, function(e){ e.stopPropagation(); }, ev === 'wheel' ? { passive: true } : false); });
    el.querySelector('.mp-x').addEventListener('click', fecha);
    el.querySelectorAll('.ab').forEach(function(b){ b.addEventListener('click', function(){ trocaAba(b.getAttribute('data-a')); }); });
    el.querySelector('.zm.in').addEventListener('click', function(){ zoom(1.35); });
    el.querySelector('.zm.out').addEventListener('click', function(){ zoom(1 / 1.35); });
    el.querySelector('.zm.eu').addEventListener('click', function(){ segue = true; centraEu(); });
    var bp = el.querySelector('.zm.pin');
    bp.addEventListener('click', function(){ modoPin = !modoPin; bp.classList.toggle('on', modoPin); vp.classList.toggle('mira', modoPin); });
    vp.addEventListener('contextmenu', function(e){ e.preventDefault(); limpaPin(true); });
    // legenda
    var leg = el.querySelector('.mp-leg'), h = '';
    D.faixas.forEach(function(f){ h += '<span><i style="background:' + f.cor + '"></i>' + (f.b >= 99 ? f.a + '+' : f.a + '-' + f.b) + '</span>'; });
    h += '<label><input type="checkbox" data-o="zonas" checked>Faixas de nível</label><label><input type="checkbox" data-o="npcs" checked>NPCs</label>';
    leg.innerHTML = h;
    leg.querySelectorAll('input').forEach(function(i){ i.addEventListener('change', function(){ opt[i.getAttribute('data-o')] = i.checked; }); });
    // pan / zoom
    var arr = null;
    vp.addEventListener('pointerdown', function(e){ arr = { x: e.clientX, y: e.clientY, ix: view[aba].ix, iy: view[aba].iy, mov: false }; vp.classList.add('arr'); try { vp.setPointerCapture(e.pointerId); } catch(_){} });
    vp.addEventListener('pointermove', function(e){
      if(arr){ var qe = ponto(e).q, dx = (e.clientX - arr.x) * qe, dy = (e.clientY - arr.y) * qe; if(Math.abs(dx) + Math.abs(dy) > 5){ arr.mov = true; segue = false; } if(!arr.mov) return; var v = view[aba]; v.ix = arr.ix - dx / v.k; v.iy = arr.iy - dy / v.k; tip.style.display = 'none'; return; }
      dica(e);
    });
    var solta = function(e){
      if(arr && !arr.mov && modoPin && e && e.type === 'pointerup'){
        var pt = ponto(e), v = view[aba], ix = v.ix + (pt.x - W / 2) / v.k, iy = v.iy + (pt.y - H / 2) / v.k, R = D.regiao, x, z;
        if(aba === 'vila'){ var u = vilaUn(ix, iy); x = u[0]; z = u[1]; } else { x = R.x0 + ix / R.n * (R.x1 - R.x0); z = R.z0 + iy / R.n * (R.z1 - R.z0); }
        poePin(x, z); modoPin = false; el.querySelector('.zm.pin').classList.remove('on'); vp.classList.remove('mira');
      }
      arr = null; vp.classList.remove('arr');
    };
    vp.addEventListener('pointerup', solta); vp.addEventListener('pointercancel', solta); vp.addEventListener('pointerleave', function(){ tip.style.display = 'none'; });
    vp.addEventListener('wheel', function(e){ e.preventDefault(); var pt = ponto(e); zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, pt.x, pt.y); }, { passive: false });
    if(window.L2Drag && L2Drag.makeDraggable) L2Drag.makeDraggable(el, { id: 'mapa', storageKey: 'isblade.pos_l2_mapa', width: 568, height: 500, defaultPos: function(){ return { x: Math.max(0, (innerWidth - 568) / 2), y: 50 }; },
      canDrag: function(e){ return !!(e.target && e.target.closest && e.target.closest('.mp-tb') && !e.target.closest('button')); } });
  }
  /* ponto do toque/mouse em px do mapa. No celular a janela e encolhida (scale) para caber: sem dividir pela escala o pino caia longe do dedo */
  function ponto(e){ var r = vp.getBoundingClientRect(), q = r.width ? vp.offsetWidth / r.width : 1; return { x: (e.clientX - r.left) * q, y: (e.clientY - r.top) * q, q: q }; }
  function limites(){ return aba === 'vila' ? [0.55, 4] : [0.4, 4.5]; }
  function zoom(f, sx, sy){
    var v = view[aba], L = limites(), nk = Math.max(L[0], Math.min(L[1], v.k * f)); if(sx == null){ sx = W / 2; sy = H / 2; }
    var wx = v.ix + (sx - W / 2) / v.k, wy = v.iy + (sy - H / 2) / v.k; v.k = nk; v.ix = wx - (sx - W / 2) / nk; v.iy = wy - (sy - H / 2) / nk;
  }
  function centraEu(){
    var p = eu(); if(!p || !p.dentro) return; var q = proj(p.x, p.z), v = view[aba]; v.ix = q[0]; v.iy = q[1];
    if(aba === 'regiao' && v.k < 1.1) v.k = 1.1; if(aba === 'vila' && v.k < 1) v.k = 1;
  }
  function trocaAba(a){ aba = a; el.querySelectorAll('.ab').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-a') === a); }); if(a === 'vila'){ var p = eu(); if(p && p.dentro){ var q = imgVila(p.x, p.z); if(q[0] > 0 && q[0] < 640 && q[1] > 0 && q[1] < 640){ view.vila.ix = q[0]; view.vila.iy = q[1]; } } } }
  function ajustaCanvas(){
    var w = Math.round(vp.clientWidth) || 552, h = Math.round(vp.clientHeight) || 410; dpr = Math.min(2, window.devicePixelRatio || 1);
    if(w !== W || h !== H || cv.width !== Math.round(w * dpr)){ W = w; H = h; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  }

  /* ---------------- desenho do mapa ---------------- */
  function texto(c, t, x, y, cor, tam, alin){
    c.font = (tam >= 12 ? '700 ' : '700 ') + (tam || 11) + 'px Tahoma, Arial, sans-serif'; c.textAlign = alin || 'center'; c.textBaseline = 'middle';
    c.lineWidth = 3; c.strokeStyle = 'rgba(8,5,4,.88)'; c.lineJoin = 'round'; c.strokeText(t, x, y); c.fillStyle = cor || '#f0e6c8'; c.fillText(t, x, y);
  }
  function icone(c, nome, x, y, s){
    var i = D.icones.indexOf(nome); if(i < 0) return; s = s || ICO;
    c.save(); c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 3; c.drawImage(IMG.ico, i * 18, 0, 18, 18, x - s / 2, y - s / 2, s, s); c.restore();
  }
  function seta(c, x, y, ang, t){
    c.save(); c.translate(x, y); c.rotate(ang); var s = t || 1;
    c.beginPath(); c.moveTo(0, -11 * s); c.lineTo(7.5 * s, 8 * s); c.lineTo(0, 4 * s); c.lineTo(-7.5 * s, 8 * s); c.closePath();
    c.fillStyle = '#d4283e'; c.strokeStyle = '#fff3d6'; c.lineWidth = 1.6; c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 4; c.fill(); c.stroke(); c.restore();
  }
  /* cone de visao nativo (radar_arrow do cliente): para onde a camera olha */
  function cone(c, x, y, ang, t, alfa){
    var i = IMG.arrow; if(!i || !i.width) return; c.save(); c.translate(x, y); c.rotate(ang); c.globalAlpha = alfa; c.drawImage(i, -t / 2, -t / 2, t, t); c.restore();
  }
  function desenha(){
    if(!pronto || !cv) return; ajustaCanvas();
    var c = cx2, v = view[aba], k = v.k, P = eu(); hits = [];
    if(segue && P && P.dentro){ var sg = proj(P.x, P.z); if(aba !== 'vila' || (sg[0] > 0 && sg[0] < 640 && sg[1] > 0 && sg[1] < 640)){ v.ix = sg[0]; v.iy = sg[1]; } }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#16110e'; c.fillRect(0, 0, W, H);
    var tx = W / 2 - v.ix * k, ty = H / 2 - v.iy * k;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    var S = function(ix, iy){ return [tx + ix * k, ty + iy * k]; };
    if(aba === 'regiao'){
      c.drawImage(IMG.base, tx, ty, 1024 * k, 1024 * k);
      if(k >= 0.55){ var o0 = imgReg(0, 0), uk = k * 1024 / (D.regiao.x1 - D.regiao.x0); c.save(); c.translate(tx + o0[0] * k, ty + o0[1] * k); vilaEm(c, uk); c.restore(); }
      if(opt.zonas) c.drawImage(IMG.zon, tx, ty, 1024 * k, 1024 * k);
    } else {
      c.drawImage(IMG.vila, tx, ty, 640 * k, 640 * k);
    }
    // rotulos de faixa de nivel (regiao)
    var ocup = [];
    function livre(x, y, w, h){ for(var i = 0; i < ocup.length; i++){ var o = ocup[i]; if(Math.abs(o[0] - x) < (o[2] + w) / 2 && Math.abs(o[1] - y) < (o[3] + h) / 2) return false; } ocup.push([x, y, w, h]); return true; }
    var rec = recomenda(P && P.dentro ? P : null);
    // chefes e locais primeiro (ganham prioridade nos rotulos)
    if(aba === 'regiao'){
      D.chefes.forEach(function(b){
        var q = S.apply(null, imgReg(b.x, b.z)), x = q[0], y = q[1]; if(x < -20 || y < -20 || x > W + 20 || y > H + 20) return;
        var rz = Math.max(15, 24 * 1024 * k / (D.regiao.x1 - D.regiao.x0)); marcaChefe(c, x, y, rz, 8); livre(x, y, 24, 24);
        var t = b.nome + ' Nv ' + b.nivel, ty = y - 19; if(!livre(x, ty, t.length * 6.6, 13)){ ty = y + 20; livre(x, ty, t.length * 6.6, 13); } texto(c, t, x, ty, '#ffd34d', 12);
        hits.push({ x: x, y: y, r: 9, h: '<b>' + esc(b.nome) + '</b><br>Chefe — Nv ' + b.nivel });
      });
      D.locais.forEach(function(l){
        var q = S.apply(null, imgReg(l.x, l.z)), x = q[0], y = q[1]; if(x < -20 || y < -20 || x > W + 20 || y > H + 20) return;
        c.save(); c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 3; c.drawImage(IMG.pin, x - 9, y - 17, 18, 18); c.restore(); livre(x, y - 8, 18, 18);
        if(livre(x, y + 8, l.nome.length * 6.4, 12)) texto(c, l.nome, x, y + 9, '#ffe3a0', 11);
      });
      // cidade
      var cq = S.apply(null, imgReg(105, -80));
      if(k < 1.0){ livre(cq[0], cq[1], 80, 40); texto(c, 'Vila de Dion', cq[0], cq[1] - 30 * Math.max(k / .42, 1) * .6, '#ffe9b0', 12); }
    }
    // faixas: rotulos
    if(aba === 'regiao' && opt.zonas){
      var lista = D.zonas.slice().sort(function(a, b){ return b.spawns - a.spawns; });
      lista.forEach(function(z){
        var min = z.faixa <= 3 ? 1 : (k < 0.8 ? 16 : k < 1.4 ? 7 : 2); if(z.spawns < min) return;
        var q = S.apply(null, imgReg(z.x, z.z)), x = q[0], y = q[1]; if(x < 10 || y < 8 || x > W - 10 || y > H - 8) return;
        var t = z.nome, w = t.length * 6.6 + 14; if(!livre(x, y, w, 14)) return;
        var rc = rec && Math.abs(rec.s.x - z.x) < 120 && Math.abs(rec.s.z - z.z) < 120 && z.mobs.some(function(m){ return m.nivel === rec.s.nv; });
        c.save(); c.fillStyle = z.cor; c.strokeStyle = rc ? '#fff3b0' : 'rgba(0,0,0,.75)'; c.lineWidth = rc ? 2 : 1.2; c.beginPath(); c.arc(x - w / 2 + 5, y, 4.2, 0, 7); c.fill(); c.stroke(); c.restore();
        texto(c, t, x + 4, y, rc ? '#fff3b0' : '#f5ecd2', 11);
        hits.push({ x: x, y: y, r: w / 2, h: '<b>' + esc(z.nome) + '</b> — ' + z.spawns + ' ponto' + (z.spawns > 1 ? 's' : '') + ' de caça<br>' + z.mobs.map(function(m){ return esc(m.nome) + ' (Nv ' + m.nivel + ')'; }).join('<br>') });
      });
    }
    // NPCs
    if(opt.npcs){
      var mostraIc = aba === 'vila' ? k >= 0.0 : k >= 0.55, grupos = [];
      D.npcs.forEach(function(n){
        if(aba === 'regiao' && !n.icone) return;
        var q = S.apply(null, proj(n.x, n.z)), x = q[0], y = q[1]; if(x < -20 || y < -20 || x > W + 20 || y > H + 20) return;
        if(aba === 'regiao'){ if(!mostraIc) return; var g = null; for(var i = 0; i < grupos.length; i++){ if(grupos[i].ic === n.icone && Math.abs(grupos[i].x - x) < 14 && Math.abs(grupos[i].y - y) < 14){ g = grupos[i]; break; } } if(g){ g.l.push(n); return; } grupos.push({ ic: n.icone, x: x, y: y, l: [n] }); }
        else {
          c.save(); c.beginPath(); c.arc(x, y, n.icone ? 2.8 : 2.2, 0, 7); c.fillStyle = n.icone ? '#ffd86a' : 'rgba(210,200,180,.85)'; c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineWidth = 1.3; c.fill(); c.stroke(); c.restore();
          hits.push({ x: x, y: y, r: 7, h: '<b>' + esc(n.nome) + '</b>' + (n.titulo ? '<br>' + esc(n.titulo) : '') });
        }
      });
      grupos.forEach(function(g){
        if(k < 0.55) return;                       // mapa inteiro: so o nome da vila
        hits.push({ x: g.x, y: g.y, r: 10, h: '<b>' + esc(NOME_ICO[g.ic]) + '</b><br>' + g.l.map(function(n){ return esc(n.nome) + (n.titulo ? ' — ' + esc(n.titulo) : ''); }).join('<br>') });
      });
    }
    // rotulos em portugues da vila nativa (o texto em ingles foi apagado da imagem)
    if(D.rotulos_vila && ((aba === 'vila') || (aba === 'regiao' && k >= 1.0)) && opt.npcs){
      D.rotulos_vila.forEach(function(r){
        var q = aba === 'vila' ? S(r.x, r.y) : (function(){ var u = vilaUn(r.x, r.y), m = imgReg(u[0], u[1]); return S(m[0], m[1]); })();
        if(q[0] < -40 || q[1] < -10 || q[0] > W + 40 || q[1] > H + 10) return; texto(c, r.t, q[0], q[1] + 1, '#f6ecd0', aba === 'vila' ? 11 : 10);
      });
    }
    // [prime] chefe da Prime vivo (zona de guerra) ou o proximo a nascer
    if(window.PrimeUI) PrimeUI.lista().forEach(function(b){
      var q = S.apply(null, proj(b.x, b.z)), x = q[0], y = q[1], b2 = S.apply(null, proj(b.x + PrimeUI.raio(), b.z)), r = Math.max(9, Math.hypot(b2[0] - x, b2[1] - y)); if(x < -40 || y < -40 || x > W + 40 || y > H + 40) return;
      c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = b.hora ? 'rgba(255,217,138,.10)' : 'rgba(200,20,40,.22)'; c.strokeStyle = b.hora ? 'rgba(255,217,138,.7)' : '#ff5060'; c.lineWidth = 1.5; c.fill(); c.stroke();
      c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = b.hora ? '#8a6a30' : '#e01030'; c.strokeStyle = '#ffe9c2'; c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 4; c.fillRect(-6, -6, 12, 12); c.strokeRect(-6, -6, 12, 12); c.restore();
      texto(c, b.nome + (b.hora ? ' · ' + b.hora : ' · ' + b.hp + '%'), x, y - 15, b.hora ? '#ffe3a0' : '#ff9aa6', 12);
      hits.push({ x: x, y: y, r: 12, h: '<b>' + esc(b.nome) + '</b><br>Prime de Dion' + (b.hora ? ' — nasce às ' + b.hora : ' — zona de guerra') });
    });
    // destino marcado
    if(pin){
      var dq = S.apply(null, proj(pin.x, pin.z)), dd = distPin(P);
      if(dq[0] > -20 && dq[1] > -20 && dq[0] < W + 20 && dq[1] < H + 20){
        c.save(); c.shadowColor = 'rgba(0,0,0,.85)'; c.shadowBlur = 4; c.drawImage(IMG.pin, dq[0] - 12, dq[1] - 23, 24, 24); c.restore();
        texto(c, 'Destino' + (dd && P.dentro ? ' · ' + Math.round(dd.d) + ' m' : ''), dq[0], dq[1] + 8, '#fff0b0', 11);
      }
    }
    // jogador
    if(P && P.dentro){
      var pq = S.apply(null, proj(P.x, P.z)), px = pq[0], py = pq[1], tt = performance.now() / 1000;
      if(px > -30 && py > -30 && px < W + 30 && py < H + 30){
        c.save(); c.beginPath(); c.arc(px, py, 11 + (tt * 9 % 10), 0, 7); c.strokeStyle = 'rgba(255,90,110,' + (0.7 - (tt * 9 % 10) / 16).toFixed(2) + ')'; c.lineWidth = 2; c.stroke(); c.restore();
        cone(c, px, py, P.h, 84, .5); seta(c, px, py, P.f, 1.05);
      }
    }
    // linha de informacoes
    if(P && P.dentro){
      var h = 'Você: <b>' + Math.round(P.x) + ', ' + Math.round(P.z) + '</b> &nbsp;·&nbsp; nível <b>' + P.nv + '</b>';
      if(rec){ var s = rec.s; h += '<br>' + (rec.ideal ? 'Para o seu nível: ' : 'Próxima área acima do seu nível: ') + '<b>' + esc(s.mob) + '</b> (Nv ' + s.nv + ') — <span class="dir">' + rec.dir + '</span>, ' + rec.dist + ' m'; }
      var dp = distPin(P); if(dp) h += '<br>Destino marcado: <b>' + Math.round(dp.d) + ' m</b> — <span class="dir">' + direcao(dp.dx, dp.dz) + '</span>';
      info.innerHTML = h;
    } else info.innerHTML = 'Você está fora de Dion (masmorra, arena ou outro mapa): o mapa mostra só a região de Dion.';
    if(aba === 'vila' && P && P.dentro){ var vv = imgVila(P.x, P.z); if(vv[0] < 0 || vv[0] > 640 || vv[1] < 0 || vv[1] > 640) info.innerHTML += '<br>Você está fora da vila: veja a aba Região.'; }
  }
  function dica(e){
    var pt = ponto(e), x = pt.x, y = pt.y, ach = null;
    for(var i = hits.length - 1; i >= 0; i--){ var h = hits[i], dx = h.x - x, dy = h.y - y; if(dx * dx + dy * dy <= h.r * h.r){ ach = h; break; } }
    if(!ach){ tip.style.display = 'none'; return; }
    tip.innerHTML = ach.h; tip.style.display = 'block'; var tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.min(W - tw - 4, x + 14) + 'px'; tip.style.top = Math.max(2, Math.min(H - th - 4, y + 12)) + 'px';
  }

  /* ---------------- abrir / fechar ---------------- */
  function loop(){ if(!aberto) return; desenha(); loopId = setTimeout(function(){ requestAnimationFrame(loop); }, 24); }
  function abre(){
    carrega(function(){
      monta(); try { document.exitPointerLock(); } catch(_){}
      el.classList.add('on'); aberto = true; segue = true; if(window.L2Drag && L2Drag.restore) L2Drag.restore('mapa'); if(window.L2Drag && L2Drag.bringToFront) L2Drag.bringToFront(el);
      if(!centrou){ centrou = true; centraEu(); view.regiao.k = Math.max(view.regiao.k, 0.55); var P = eu(); if(!(P && P.dentro)){ view.regiao.ix = 512; view.regiao.iy = 512; view.regiao.k = 0.42; } }
      clearTimeout(loopId); loop();
    });
  }
  function fecha(){ if(!el) return; el.classList.remove('on'); aberto = false; clearTimeout(loopId); }
  function alterna(){ if(aberto) fecha(); else abre(); }
  document.addEventListener('keydown', function(e){
    if(e.altKey && e.code === 'KeyM' && !e.ctrlKey && !e.metaKey){
      var t = e.target; if(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !e.altKey) return;
      e.preventDefault(); e.stopImmediatePropagation(); alterna();
    }
  }, true);
  function registraJanela(){
    if(window.UIJanelas && UIJanelas.registrar) UIJanelas.registrar({ id: 'mapa_l2', nome: 'Mapa', prioridade: 62, el: function(){ return el; }, aberta: function(){ return aberto; }, fechar: fecha });
    else setTimeout(registraJanela, 800);
  }
  registraJanela();

  /* ---------------- radar (minimapa redondo do L2) ---------------- */
  var rc = null, rctx = null, botoes = false;
  function botoesRadar(){
    if(botoes) return; var w = document.getElementById('minimap-wrap'); if(!w) return; botoes = true;
    function b(cls, tit, f){ var x = document.createElement('button'); x.type = 'button'; x.className = 'mm-b ' + cls; x.title = tit; x.addEventListener('click', function(e){ e.stopPropagation(); f(x); }); x.addEventListener('pointerdown', function(e){ e.stopPropagation(); }); w.appendChild(x); return x; }
    b('in', 'Ampliar radar', function(){ mm.z = Math.max(0, mm.z - 1); salvaMM(); });
    b('out', 'Diminuir radar', function(){ mm.z = Math.min(RAIOS.length - 1, mm.z + 1); salvaMM(); });
    var br = b('rot', 'Radar: gira com a câmera / norte fixo', function(x){ mm.rot = !mm.rot; x.classList.toggle('fix', !mm.rot); salvaMM(); }); br.classList.toggle('fix', !mm.rot);
    b('map', 'Mapa (Alt+M)', function(){ alterna(); });
  }
  function radar(camera){
    if(camera) CAM = camera;
    rc = rc || document.getElementById('minimap'); if(!rc) return false;
    botoesRadar(); if(!pronto){ carrega(); return true; }
    if(!rctx){ rc.width = 208; rc.height = 208; rctx = rc.getContext('2d'); }
    var c = rctx, S = 208, R = S / 2, P = eu(), un = RAIOS[mm.z];
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S);
    c.save(); c.beginPath(); c.arc(R, R, R - 1, 0, 7); c.clip(); c.fillStyle = '#17120f'; c.fillRect(0, 0, S, S);
    if(!P || !P.dentro){ c.fillStyle = 'rgba(200,190,170,.75)'; c.font = '700 13px Tahoma'; c.textAlign = 'center'; c.fillText('Sem mapa', R, R + 4); c.restore(); return true; }
    var u = R / un, ang = mm.rot ? -P.h : 0, ip = imgReg(P.x, P.z), kimg = u / (D.regiao.n / (D.regiao.x1 - D.regiao.x0));
    c.translate(R, R); c.rotate(ang);
    c.save(); c.scale(kimg, kimg); c.imageSmoothingQuality = 'high'; c.drawImage(IMG.base, -ip[0], -ip[1], 1024, 1024); c.restore();
    c.save(); c.translate(-P.x * u, -P.z * u); vilaEm(c, u); c.restore();
    c.save(); c.scale(kimg, kimg); c.globalAlpha = .55; c.drawImage(IMG.zon, -ip[0], -ip[1], 1024, 1024); c.restore();
    var raio2 = (un * 1.15) * (un * 1.15);
    /* [30/12/2026] chefe com destaque no radar (dono): area marcada como a dos spots, losango grande e nome com o nivel; perto e fora do radar, o losango fica na borda apontando o lado */
    D.chefes.forEach(function(b){
      var dx = b.x - P.x, dz = b.z - P.z, d = Math.sqrt(dx * dx + dz * dz), px = dx * u, pz = dz * u, lim = R - 13, fora = d * u > lim; if(fora && (d > 260 || Math.abs(b.nivel - P.nv) > 12)) return;
      if(fora){ px *= lim / (d * u); pz *= lim / (d * u); }
      c.save(); c.translate(px, pz); c.rotate(-ang); marcaChefe(c, 0, 0, fora ? 0 : Math.max(17, 24 * u), fora ? 8.5 : 9); if(!fora){ c.save(); c.lineWidth = 3; texto(c, b.nome + ' ' + b.nivel, 0, -22, '#ffd34d', 17); c.restore(); } c.restore();
    });
    if(un <= 120 && D.rotulos_vila) D.rotulos_vila.forEach(function(r){
      var uu = vilaUn(r.x, r.y), dx = uu[0] - P.x, dz = uu[1] - P.z; if(dx * dx + dz * dz > raio2) return;
      c.save(); c.translate(dx * u, dz * u); c.rotate(-ang); texto(c, r.t, 0, 0, '#f6ecd0', 9); c.restore();
    });
    c.rotate(-ang);   // volta ao referencial da tela
    c.setTransform(1, 0, 0, 1, 0, 0);
    // cone de visao (camera) e seta do jogador (corpo)
    cone(c, R, R, P.h + ang, 128, .5);
    if(pin){
      var qd = distPin(P), ax = qd.dx * u, az = qd.dz * u, ra = ang; var rx = ax * Math.cos(ra) - az * Math.sin(ra), rz = ax * Math.sin(ra) + az * Math.cos(ra), rl = Math.sqrt(rx * rx + rz * rz), lim = R - 14;
      if(rl > lim){ rx *= lim / rl; rz *= lim / rl; }
      c.save(); c.shadowColor = 'rgba(0,0,0,.9)'; c.shadowBlur = 3; c.drawImage(IMG.pin, R + rx - 9, R + rz - 17, 18, 18); c.restore();
    }
    if(window.PrimeUI) PrimeUI.lista().forEach(function(b){      /* [prime] losango do chefe no radar; longe, fica na borda apontando o lado */
      if(b.hora) return; var ax = (b.x - P.x) * u, az = (b.z - P.z) * u, rx = ax * Math.cos(ang) - az * Math.sin(ang), rz = ax * Math.sin(ang) + az * Math.cos(ang), rl = Math.hypot(rx, rz), lim = R - 12; if(rl > lim){ rx *= lim / rl; rz *= lim / rl; }
      c.save(); c.translate(R + rx, R + rz); c.rotate(Math.PI / 4); c.fillStyle = '#e01030'; c.strokeStyle = '#ffe9c2'; c.lineWidth = 1.2; c.shadowColor = 'rgba(0,0,0,.9)'; c.shadowBlur = 3; c.fillRect(-5, -5, 10, 10); c.strokeRect(-5, -5, 10, 10); c.restore();
    });
    seta(c, R, R, P.f + ang, 1.6);
    c.restore();
    // N do radar (nativo): sobre o aro, na direcao do norte
    var na = ang; c.drawImage(IMG.n, R + Math.sin(na) * (R - 9) - 8, R - Math.cos(na) * (R - 9) - 8, 16, 16);
    return true;
  }
  carrega();
  return { guia: guia, abre: abre, fecha: fecha, alterna: alterna, radar: radar, pronto: function(){ return pronto; }, recomenda: function(){ return recomenda(eu()); }, _dados: function(){ return D; } };
})();
