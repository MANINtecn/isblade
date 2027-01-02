/* iso_mouse.js — [iso-mouse 29/12/2026] camera isometrica no PC: clicar no chao anda (dono: "teria que poder clicar no chao e andar, hoje so o WASD, ta injogavel").
   Esquerdo no chao = anda (segurando, segue o cursor); esquerdo no mob = da foco nele (chega no alcance e continua batendo, como no Albion); direito, Shift+esquerdo ou ESPACO = golpe parado na direcao do cursor. Espaco sem foco em cima de um mob = da foco nele; com foco, volta a bater no foco (dono 01/01/2027). Clicar no chao anda e para de bater, o foco continua marcado. WASD manda e cancela o clique.
   IsoMouse.init({ iso(), getS(), chaoCursor(cx,cy), mobEm(cx,cy), alcance(m), vai(x,z,y,marca), para(), indo(), teclas() }); .baixo(e) = true se tratou; .solta(e); .tick(dt) antes do golpe basico (liga S.isoAtk); .foco() = mob com foco; .alvo() = o mesmo, so enquanto esta atacando ele. */
(function(){
  'use strict';
  var M = window.IsoMouse = {}, op = null, anda = false, dir = false, cx = 0, cy = 0, tR = 0, preso = 0, perto = 1e9, gx = 0, gz = 0, sobre = false, foco = null, ataca = false, esp = false, tE = 0, anE = null;
  M.init = function(o){ op = o; };
  M.foco = function(){ return foco; };
  M.alvo = function(){ return ataca ? foco : null; };
  M.larga = function(){ if(foco){ foco = null; op.poe(null); } ataca = false; };
  function daFoco(m){ op.para(); foco = m; ataca = true; op.poe(m); }
  M.limpa = function(){ ataca = false; anda = dir = esp = false; tE = 0; if(op) op.getS().isoAtk = false; };
  function anda1(marca){ var p = op.chaoCursor(cx, cy), S = op.getS(); if(!p) return; if(Math.hypot(p.x - S.px, p.z - S.pz) < .7){ if(!marca) op.para(); return; } op.vai(p.x, p.z, p.y, marca); preso = 0; }
  M.baixo = function(e){
    if(!op || !op.iso() || e.pointerType !== 'mouse') return false; cx = e.clientX; cy = e.clientY; var S = op.getS();
    if(e.button === 2 || (e.button === 0 && e.shiftKey)){ M.limpa(); op.para(); dir = true; return true; }
    if(e.button !== 0) return true;
    M.limpa(); if(S.pdead) return true;
    var m = op.mobEm(cx, cy); if(m){ daFoco(m); return true; }
    anda = true; tR = .12; anda1(true); return true;
  };
  /* Espaco: segurou = continua batendo; toque rapido = pelo menos um golpe (vale por 0,6 s se outro golpe ainda estiver saindo) */
  M.espaco = function(){ var S = op && op.getS(); if(!op || !op.iso() || S.pdead) return; M.limpa(); if(foco){ ataca = true; return; } var m = op.mobEm(cx, cy); if(m){ daFoco(m); return; } op.para(); esp = true; tE = .6; anE = S.anim; };
  window.addEventListener('keyup', function(e){ if(e.code === 'Space') esp = false; }, true);
  M.solta = function(e){ if(!op || e.pointerType !== 'mouse') return; if(e.button === 2 || e.button === 0){ dir = false; } if(e.button === 0) anda = false; };
  window.addEventListener('pointermove', function(e){ if(e.pointerType === 'mouse'){ cx = e.clientX; cy = e.clientY; sobre = !!(e.target && (e.target.tagName === 'CANVAS' || e.target.id === 'gest' || e.target.id === 'nomesTela')); if(!(e.buttons & 1) && anda) M.solta({ pointerType: 'mouse', button: 0 }); if(!(e.buttons & 3)) dir = false; } }, true);      /* botao solto fora da janela: nao continua seguindo o cursor */
  window.addEventListener('pointerup', function(e){ M.solta(e); }, true);
  window.addEventListener('blur', function(){ M.limpa(); });
  /* [clique-l2 29/12/2026] a marca do clique do proprio L2: Engine.MarkProjector (textura Gui021 do Engine.u, 256 px x DrawScale 0,10 = 25,6 unidades = 1,28 m; fica ate 10 s ou ate chegar) */
  M.marca = function(T){
    var t = new T.TextureLoader().load('assets/ui/clique_chao_l2.png?v=1'); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    var g = new T.PlaneGeometry(1.28, 1.28, 4, 4); g.rotateX(-Math.PI / 2);
    var m = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.visible = false; m.renderOrder = 3; m.frustumCulled = false; return m;
  };
  /* deita no relevo: cada ponta da marca acompanha a altura do chao */
  M.poe = function(m, x, y, z, chao){
    var a = m.geometry.attributes.position; m.position.set(x, y + .05, z);
    for(var i = 0; i < a.count; i++){ var h = y; try { h = chao(x + a.getX(i), z + a.getZ(i)); } catch(_){} a.setY(i, isFinite(h) && Math.abs(h - y) < .6 ? h - y : 0); }
    a.needsUpdate = true; m.visible = true; m.userData.t = performance.now();
  };
  M.some = function(m){ if(m.visible && performance.now() - (m.userData.t || 0) > 10000) m.visible = false; };
  /* ponto do chao debaixo do cursor: desce pelo raio ate o primeiro chao de verdade. Telhado e muro nao contam (a altura so pode mudar conforme a distancia do personagem):
     antes a altura do telhado puxava o ponto para tras e o personagem andava ao contrario. */
  M.chao = function(r, S, alt){
    var o = r.origin, d = r.direction, py = S.py || 0; if(d.y > -.05) return null; var tp = (py - o.y) / d.y, X = o.x + d.x * tp, Z = o.z + d.z * tp, a = null;
    function f(t){ var x = o.x + d.x * t, z = o.z + d.z * t, g = alt(x, z), l = .7 + .6 * Math.hypot(x - S.px, z - S.pz); if(!isFinite(g) || Math.abs(g - py) > Math.min(9, l)) g = py; return o.y + d.y * t - g; }
    var t0 = Math.max(.5, (py + 9 - o.y) / d.y), t1 = (py - 9 - o.y) / d.y, n = 24, ant = t0;
    for(var i = 0; i <= n; i++){ var t = t0 + (t1 - t0) * i / n; if(f(t) <= 0){ var b = t, c = ant; for(var k = 0; k < 7; k++){ var q = (b + c) / 2; if(f(q) <= 0) b = q; else c = q; } a = b; break; } ant = t; }
    var x = X, z = Z; if(a !== null){ x = o.x + d.x * a; z = o.z + d.z * a; var ux = X - S.px, uz = Z - S.pz, vx = x - S.px, vz = z - S.pz, m = Math.hypot(ux, uz) * Math.hypot(vx, vz); if(Math.hypot(ux, uz) > 1.5 && m > 0 && (ux * vx + uz * vz) / m < .5){ x = X; z = Z; } }
    var h = alt(x, z); if(!isFinite(h) || Math.abs(h - py) > 9) h = py; return { x: x, y: h, z: z };
  };
  /* ponteiro do L2 conforme o que esta debaixo do mouse: espada no mob, mao no item do chao */
  var tP = 0, pt = '';
  function ponteiro(dt){
    if((tP -= dt) > 0) return; tP = .1; var n = '';
    if(!document.pointerLockElement && op.livre && op.livre() && sobre){ if(window.ChaoItens && ChaoItens.noPonto(cx, cy)) n = 'pegar'; else if(op.iso() && op.mobEm(cx, cy)) n = 'atacar'; }
    if(n !== pt){ if(pt) document.body.classList.remove('pt-' + pt); if(n) document.body.classList.add('pt-' + n); pt = n; }
  }
  M.tick = function(dt){
    if(op && !(window.QUAL && QUAL.touch)) ponteiro(dt);
    if(!op) return; var S = op.getS(); if(!op.iso() || S.pdead){ M.larga(); if(anda || dir || esp || S.isoAtk) M.limpa(); return; }
    if(tE > 0){ tE -= dt; if(S.anim && S.anim !== anE) tE = 0; }
    var bate = dir || esp || tE > 0;
    if(op.teclas()){ anda = false; ataca = false; }
    if(foco && (!op.vivo(foco) || Math.hypot(foco.x - S.px, foco.z - S.pz) > 45)){ if(ataca && op.indo()) op.para(); M.larga(); }
    if(foco && ataca){
      if(Math.hypot(foco.x - S.px, foco.z - S.pz) <= op.alcance(foco) - .25){ if(op.indo()) op.para(); bate = true; }
      else if(!S.anim) op.vai(foco.x, foco.z, 0, false);
    }
    if(anda && !S.anim){ tR -= dt; if(tR <= 0){ tR = .08; anda1(false); } }
    var g = op.indo(); if(g && !S.anim && !(S.stun > 0)){ var d = Math.hypot(g.x - S.px, g.z - S.pz); if(d < perto - .15 || Math.hypot(g.x - gx, g.z - gz) > .8){ perto = d; preso = 0; gx = g.x; gz = g.z; } else { preso += dt; if(preso > 1.2){ preso = 0; perto = 1e9; op.para(); anda = false; ataca = false; } } } else { preso = 0; if(!g) perto = 1e9; }      /* parede: nao chega mais perto ha 1,2 s = desiste */
    S.isoAtk = bate;
  };
})();
