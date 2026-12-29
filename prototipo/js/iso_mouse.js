/* iso_mouse.js — [iso-mouse 29/12/2026] camera isometrica no PC: clicar no chao anda (dono: "teria que poder clicar no chao e andar, hoje so o WASD, ta injogavel").
   Esquerdo no chao = anda (segurando, segue o cursor); esquerdo no mob = chega no alcance e bate (segurando, continua); direito ou Shift+esquerdo = golpe parado na direcao do cursor. WASD manda e cancela o clique.
   IsoMouse.init({ iso(), getS(), chaoCursor(cx,cy), mobEm(cx,cy), alcance(m), vai(x,z,y,marca), para(), indo(), teclas() }); .baixo(e) = true se tratou; .solta(e); .tick(dt) antes do golpe basico (liga S.isoAtk); .mob() = alvo do clique. */
(function(){
  'use strict';
  var M = window.IsoMouse = {}, op = null, anda = false, seg = false, mob = null, uma = false, dir = false, cx = 0, cy = 0, tR = 0, preso = 0, perto = 1e9, gx = 0, gz = 0, an0 = null;
  M.init = function(o){ op = o; };
  M.mob = function(){ return mob; };
  M.limpa = function(){ anda = seg = uma = dir = false; mob = null; if(op) op.getS().isoAtk = false; };
  function anda1(marca){ var p = op.chaoCursor(cx, cy), S = op.getS(); if(!p) return; if(Math.hypot(p.x - S.px, p.z - S.pz) < .7){ if(!marca) op.para(); return; } op.vai(p.x, p.z, p.y, marca); preso = 0; }
  M.baixo = function(e){
    if(!op || !op.iso() || e.pointerType !== 'mouse') return false; cx = e.clientX; cy = e.clientY; var S = op.getS();
    if(e.button === 2 || (e.button === 0 && e.shiftKey)){ M.limpa(); op.para(); dir = true; return true; }
    if(e.button !== 0) return true;
    M.limpa(); if(S.pdead) return true;
    var m = op.mobEm(cx, cy); if(m){ mob = m; seg = uma = true; an0 = S.anim; return true; }
    anda = true; tR = .12; anda1(true); return true;
  };
  M.solta = function(e){ if(!op || e.pointerType !== 'mouse') return; if(e.button === 2 || e.button === 0){ dir = false; } if(e.button === 0){ anda = false; seg = false; } };
  window.addEventListener('pointermove', function(e){ if(e.pointerType === 'mouse'){ cx = e.clientX; cy = e.clientY; } }, true);
  window.addEventListener('pointerup', function(e){ M.solta(e); }, true);
  window.addEventListener('blur', function(){ M.limpa(); });
  M.tick = function(dt){
    if(!op) return; var S = op.getS(); if(!op.iso() || S.pdead){ if(anda || mob || dir || S.isoAtk) M.limpa(); return; }
    var bate = dir;
    if(op.teclas()){ mob = null; anda = false; }
    if(anda && !S.anim){ tR -= dt; if(tR <= 0){ tR = .08; anda1(false); } }
    if(mob){
      if(uma && S.anim && S.anim !== an0) uma = false;      /* o golpe do clique ja saiu */
      if(mob.dead || (!seg && !uma)) { if(op.indo() && mob.dead) op.para(); mob = null; }
      else if(Math.hypot(mob.x - S.px, mob.z - S.pz) <= op.alcance(mob) - .25){ if(op.indo()) op.para(); bate = true; }
      else if(!S.anim) op.vai(mob.x, mob.z, 0, false);
    }
    var g = op.indo(); if(g && !S.anim && !(S.stun > 0)){ var d = Math.hypot(g.x - S.px, g.z - S.pz); if(d < perto - .15 || Math.hypot(g.x - gx, g.z - gz) > .8){ perto = d; preso = 0; gx = g.x; gz = g.z; } else { preso += dt; if(preso > 1.2){ preso = 0; perto = 1e9; op.para(); anda = false; mob = null; } } } else { preso = 0; if(!g) perto = 1e9; }      /* parede: nao chega mais perto ha 1,2 s = desiste */
    S.isoAtk = bate;
  };
})();
