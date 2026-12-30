/* Conjuracao nativa do L2 para os magos [dono 23/12/2026]: barrinha, sons e voz.
   BARRA: engine.dll, UCanvas::DrawDepthBar (tipo 2): 96 x 2 px, textura L2UI_CH3.Etc.Minibar_Magic, moldura Minibar_Back21/22/23 com 1 px de folga,
   comeca 44 px a esquerda do personagem, logo abaixo do nome, e ESVAZIA (tempo que falta / total). So aparece se a conjuracao passa de 410 ms no L2 (aCis).
   SONS: skillsoundgrp.dat (data/sons_skills_l2.json, tools/classes_l2/sons_skills_l2.py): cast ao comecar, shot ao soltar, explosion no alvo + voz da raca ao conjurar e ao soltar.
   TEMPO (dono 23/12/2026: 'segue como e no L2'): hitTime x 333 / Casting Spd., x0,7 com spiritshot, minimo 0,5 s (aCis, Creature.doCast). A magia sai no FIM (an.hitT = tempo).
   AJUSTE (dono 23/12/2026: 'lento demais'): Wind Strike (ataque padrao, 4 s) e Self Heal (5 s) com 2 s de base; ver AJUSTE em tools/classes_l2/sons_skills_l2.py.
   ANIMACAO (engine.dll, APawn::SetSkillAnim + skillgrp anim_char): Cast (curto/medio/longo) -> CastEnd repetindo ate completar -> gesto de soltar (MagicNotarget/Shot/Throw),
   com a magia no quadro AnimNotify_AttackShot do gesto. Se o tempo e menor que Cast + gesto, tudo acelera junto.
   EFEITO de quem conjura (CastingActions do skill.usk) nasce no comeco e acompanha o mago; o de soltar (ShotActions) sai com a magia.
   RECARGA: reuse x mReuse x 333 / Casting Spd., contada do comeco (staticReuse nao muda). DANO: calcCastBreak do aCis (chance em `quebra`); em PvP quem sorteia e o servidor (servidor/conjura.js).
   OUTROS JOGADORES: o servidor avisa 'conj' e 'conjfim'; remoto/tickRemoto refazem animacao, efeito, sons e voz no corpo deles (js/net.js).
   Fica do nosso jeito (regra de ouro): anda, mira e esquiva durante a conjuracao; a esquiva cancela a magia. */
(function(){
  var TEX = { back21: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAKElEQVQYGWO0tLDsYMADWEByx08cx6mECacMVIJyBWA3AB1KyCYK5AGOtwRCqgBPvwAAAABJRU5ErkJggg==', back22: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAJElEQVQYGWO0tLDsYMADGIFyeBUw4dEMlqJcAQvQkYRsoVAeAPmOAnEI6dJpAAAAAElFTkSuQmCC', back23: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAJElEQVQYGWO0tLDsYMADGIFyOBUANTMw4dEMlqJcAQvIHtoCAH8XAxsoMPugAAAAAElFTkSuQmCC', arrow: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAIAAAA8r+mnAAAAIUlEQVQIHWM8ZmLIgA2wWAoKYhNnYMIqChRkOf7+PVY5AMyNBDeSY2HSAAAAAElFTkSuQmCC', magic: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAIAAAA8r+mnAAAAHklEQVQIHWMUqPzPgA2wRNtiE2ZgYMIuzMDAiMsoAOWOA7Hsfl6lAAAAAElFTkSuQmCC' };
  var COL = { MHFighter: 0, FHFighter: 1, MDElf: 2, FDElf: 3, MDwarf: 4, FDwarf: 5, MElf: 6, FElf: 7, MHMagician: 8, FHMagician: 9, MOFighter: 12, FOFighter: 13 };      /* ordem das vozes no cliente; mago orc = 12/13 */
  var D = null, bufs = {}, at = null, el = null, fill = null;
  fetch('data/sons_skills_l2.json?v=8').then(function(r){ return r.json(); }).then(function(j){ D = j; }).catch(function(){});
  function id(sk){ return sk ? sk.idL2 || (sk.l2 && sk.l2.id) || 0 : 0; }
  function sons(sk){ return D && D.skills[id(sk)] || null; }
  function url(n, v){ return v ? 'assets/vozes/conjura/' + n + '.ogg' : 'assets/audio/' + n + '.wav'; }
  function pega(u){ if(bufs[u] || !window.Voz) return; var c = Voz._ctx(); if(!c) return; bufs[u] = 1;
    fetch(u).then(function(r){ if(!r.ok) throw 0; return r.arrayBuffer(); }).then(function(ab){ return new Promise(function(ok, no){ c.decodeAudioData(ab, ok, no); }); }).then(function(b){ bufs[u] = b; }).catch(function(){ bufs[u] = 2; }); }
  function vozDe(i, conj){ var k = window.Voz && COL[conj || Voz.conjunto()]; return i >= 0 && k !== undefined && D.vozes[i] ? D.vozes[i][k] : ''; }
  function toca(u, g){ var b = bufs[u], c = window.Voz && Voz._ctx(), v = c ? Voz._vol() * g : 0; if(!b) pega(u); if(!b || b === 1 || b === 2 || v <= 0) return null;
    if(c.state === 'suspended') c.resume(); var s = c.createBufferSource(), a = c.createGain(); s.buffer = b; a.gain.value = v; s.connect(a); a.connect(c.destination); s.start(0); return { s: s, a: a, c: c }; }
  function cala(h, t){ if(!h) return; try { h.a.gain.setTargetAtTime(0, h.c.currentTime, t / 3); h.s.stop(h.c.currentTime + t); } catch(e){} }
  /* [arqueiros 29/12/2026] skills fisicas (D.golpes): som ao puxar, ao soltar e no alvo, sem barra nem tempo de conjuracao */
  var gp = null; function golpe(sk){ return D && ((D.golpes || {})[id(sk)] || null); }
  function prepara(w, fis){ if(fis && D && w){ (w.skills || []).forEach(function(k){ var q = golpe(k); if(!q) return; for(var i = 0; i < 3; i++) if(q[i]) pega(url(q[i])); [q[3], q[4]].forEach(function(x){ var n = vozDe(x); if(n) pega(url(n, 1)); }); }); w = { skills: [] }; }
    if(!D || !w) return; [{ l2: { id: 2013 } }, w.basico].concat(w.skills || []).forEach(function(k){ var q = k && k.l2 && D.skills[k.l2.id]; if(!q) return;
    for(var i = 0; i < 3; i++) if(q[i]) pega(url(q[i])); [q[3], q[4]].forEach(function(x){ var n = vozDe(x); if(n) pega(url(n, 1)); }); }); }
  function barra(){ if(el) return; el = document.createElement('div'); el.id = 'conjuraL2'; el.style.cssText = 'position:fixed;left:0;top:0;width:98px;height:4px;pointer-events:none;z-index:24;display:none;will-change:transform';
    function p(css){ var d = document.createElement('div'); d.style.cssText = 'position:absolute;top:0;height:4px;background-size:100% 100%;image-rendering:pixelated;' + css; el.appendChild(d); return d; }
    p('left:0;width:8px;background-image:url(' + TEX.back21 + ')'); p('left:8px;width:82px;background-image:url(' + TEX.back22 + ')'); p('left:90px;width:8px;background-image:url(' + TEX.back23 + ')');
    fill = p('left:1px;top:1px;height:2px;width:96px;background-image:url(' + TEX.magic + ')'); document.body.appendChild(el); }
  function soltaSt(s, g){ if(s.solto) return; s.solto = true; s.fx.forEach(function(h){ h.para(); }); if(s.o) efeitos(s.q[8], s.o, 1); cala(s.som, .3); cala(s.voz, .12); var q = s.q; if(q[1]) toca(url(q[1]), .65 * g); var n = vozDe(q[4], s.conj); if(n) toca(url(n, 1), .8 * g); }
  function paraSt(s){ if(s.solto) return; s.fx.forEach(function(h){ h.para(); }); cala(s.som, .15); cala(s.voz, .1); }
  function solta(){ if(at) soltaSt(at, 1); }
  function fim(){ var s = at; at = null; if(s && !s.solto){ paraSt(s); if(s.o && s.o.cancela && s.an.conj) s.o.cancela(); } if(el) el.style.display = 'none'; }
  /* quadro (fracao do gesto) em que a magia sai, por raca: AnimNotify_AttackShot de animations/*.ukx; o resto e 0.326 */
  var SOLTA = { FDarkElf: { MagicNotarget: .465 } }, CAST = ['CastShort', 'CastMid', 'CastLong', ''], GESTO = ['MagicNotarget', 'MagicShot', 'MagicThrow'];
  /* nat = { cast, spd, mre }: status do personagem com os buffs. Skill fisica do aCis (marca 1) usa o Atk. Spd. e nao gasta spiritshot */
  function vel(q, nat){ return Math.max(50, (q[9] & 1 ? nat.spd : nat.cast) || 333); }
  function tempo(sk, nat, ss){ var q = sons(sk), h = q && q[6]; if(!h) return 0; if(q[9] & 4) return h / 1000; var t = h / 1000 * 333 / vel(q, nat) * (ss && !(q[9] & 1) ? .7 : 1); return h >= 500 ? Math.max(.5, t) : t; }
  var EF = null; fetch('data/efeitos_skills_l2.json?v=1').then(function(r){ return r.json(); }).then(function(j){ EF = j.skills; }).catch(function(){});      /* [26/12/2026] tempos das skills de guerreiro */
  function recarga(sk, nat){ var q = sons(sk); if(!q){ var f = EF && sk.l2 && EF[sk.l2.id]; if(!f || (f.t[1] & 2)) return sk.cd; return sk.cd * ((f.t[1] & 1 ? nat.pre : nat.mre) || 1) * 333 / Math.max(50, (f.t[1] & 1 ? nat.spd : nat.cast) || 333); }
    if(q[9] & 2) return sk.cd; return sk.cd * ((q[9] & 1 ? 1 : nat.mre) || 1) * 333 / vel(q, nat); }
  function quebra(an, dano, men, cancel){ var P = an && an.conj, q = P && sons(an.skill); if(!q || (q[9] & 1) || an.hit || !(dano > 0) || an.tt >= an.hitT - .2) return false;
    var bm = Math.floor(Math.pow(1.01, (men || 25) + .06) * 100 + .5) / 100, r = 15 + Math.sqrt(13 * dano) - (bm * 100 - 100) + (cancel || 0); return Math.random() * 100 < Math.max(1, Math.min(99, r)); }
  /* monta as fases; devolve false se a raca nao tem o pacote (ai o clipe antigo so estica) */
  function plano(an, q, o){
    var T = o.T || tempo(an.skill, o.nat, an.ss); if(!T) return null; var velho = an.hitT, L = 'ABCDEFGHIJKL'.indexOf(q[5]), C = o.rig && o.rig.conjPSA && o.rig.clips, P = { T: T, fase: -1 };
    if(L < 0) L = 4;      /* skills sem letra de magia no cliente (animacao propria de lutador): conjuracao media */
    var cn = CAST[L / 3 | 0], gn = GESTO[L % 3], g = C && C['C_' + gn], c = cn && C && C['C_' + cn], e = C && C.C_CastEnd;
    if(g && e){ var rel = ((SOLTA[o.rig.conjPSA] || {})[gn] || .326) * g.duration, cd = c ? c.duration : 0, k = Math.max(1, (cd + rel) / T);
      P.k = k; P.c = cd / k; P.g = T - rel / k; P.nc = c && 'C_' + cn; P.ng = 'C_' + gn; an.total = T + (g.duration - rel) / k; }
    else { P.velho = true; if(an.act) an.act.timeScale = velho / T; an.total = T + Math.max(.1, an.total - velho); }
    if(an.hitList) an.hitList.forEach(function(h){ h.t += T - velho; });
    an.hitT = T; an.lg = 0; an.conj = P; return P; }
  function fases(an, o){ var P = an.conj; if(!P || P.velho) { if(P && P.velho && an.hit && an.act && !P.fim){ P.fim = 1; an.act.timeScale = 1; } return; }
    var f = an.tt >= P.g ? 2 : an.tt >= P.c ? 1 : 0; if(f === 0 && !P.nc) f = 1; if(f === P.fase) return; P.fase = f;
    if(f === 0) o.toca(o.rig, P.nc, { once: true, speed: P.k, fade: .12 }); else if(f === 1) o.toca(o.rig, 'C_CastEnd', { speed: 1, fade: .1 }); else o.toca(o.rig, P.ng, { once: true, speed: P.k, fade: .08 }); }
  /* andar conjurando: as pernas correm (clipe de corrida da raca so com coxa/canela/pe) e o corpo segue na conjuracao */
  var pn = { r: 0, act: null, nome: '', rig: null };
  function pernas(o, anda, dt, pn){
    if(!o || !o.rig || !o.rig.drv) return; var alvo = anda ? 1 : 0; if(!alvo && !pn.act) return;
    if(alvo){ var n = o.pernas && o.pernas(); if(!n) return;
      if(pn.act && (pn.nome !== n || pn.rig !== o.rig)){ pn.act.stop(); pn.act = null; }
      if(!pn.act){ var src = o.rig.clips[n], k = 'P_' + n, cl = o.rig.clips[k]; if(!cl){ cl = src.clone(); cl.name = k; cl.tracks = cl.tracks.filter(function(t){ return /(Thigh|Calf|Foot|Toe)/i.test(t.name); }); o.rig.clips[k] = cl; }
        pn.act = o.rig.drv.mixer.clipAction(cl); pn.act.reset(); pn.act.play(); pn.nome = n; pn.rig = o.rig; } }
    pn.r = Math.max(0, Math.min(1, pn.r + (alvo ? dt : -dt) / .15)); if(!pn.r){ pn.act.stop(); pn.act = null; return; }
    var w = pn.r * .97; pn.act.setEffectiveWeight(w / (1 - w)); var b = o.corpo(), v = Math.hypot(b.vx, b.vz), fr = b.vx * Math.sin(b.f) + b.vz * Math.cos(b.f);
    pn.act.timeScale = (fr < -.35 * v ? -1 : 1) * Math.max(.5, Math.min(1.15, v / 6.2)); }
  function preso(o){ return { parent: true, userData: { face: o.corpo().f }, getWorldPosition: function(v){ var b = o.corpo(); this.userData.face = b.f; return v.set(b.x, b.y + 1, b.z); } }; }
  function efeitos(L, o, dura){ if(!L || !window.L2FX || !L2FX.pronto) return []; return L.map(function(n){ return L2FX.tem(n) && L2FX.toca(n, { segue: preso(o), face: o.corpo().f, dura: dura }); }).filter(Boolean); }
  /* [arco 30/12/2026] barra VERMELHA do arqueiro (aCis doAttackHitByBow: SetupGauge RED, tiro + recarga; textura L2UI_CH3.Minibar_Arrow). Mesma barra dos magos, mesmo lugar; esvazia ate a proxima flecha poder sair */
  var arc = null; function pinta(p, r, t){ barra(); if(!p){ el.style.display = 'none'; return; } if(el._t !== t){ el._t = t; fill.style.backgroundImage = 'url(' + TEX[t] + ')'; }
    el.style.display = 'block'; el.style.transform = 'translate(' + Math.round(p[0] - 45) + 'px,' + Math.round(p[1] - 1) + 'px)'; fill.style.width = Math.floor(96 * Math.min(1, r)) + 'px'; }
  function tickArco(tela){ if(!arc) return; var r = 1 - (performance.now() / 1000 - arc.ini) / arc.T; if(r <= 0){ arc = null; if(el) el.style.display = 'none'; return; } pinta(tela(), r, 'arrow'); }
  var ult = 0, cfg = null;
  /* ---- outro jogador ou bot conjurando: devolve o estado, ou null se a skill nao tem conjuracao nativa ---- */
  function remoto(sk, o){ var q = sons(sk); if(!q || !(o.T > 0)) return null; var an = { skill: sk, clipMode: true, tt: 0, hitT: .3, total: .6 }, g = o.volume(), n = vozDe(q[3], o.voz), s = { an: an, q: q, o: o, conj: o.voz, solto: false, pn: { r: 0, act: null, nome: '', rig: null }, ini: performance.now() / 1000 };
    plano(an, q, o); s.fx = efeitos(q[7], o, an.hitT); if(g > .02){ s.som = q[0] ? toca(url(q[0]), .55 * g) : null; s.voz = n ? toca(url(n, 1), .75 * g) : null; [q[1], q[2]].forEach(function(x){ if(x) pega(url(x)); }); var v = vozDe(q[4], o.voz); if(v) pega(url(v, 1)); }
    return s; }
  /* devolve false quando o gesto acabou (as pernas ainda descem suaves) */
  function tickRemoto(s, dt){ var an = s.an; an.tt = performance.now() / 1000 - s.ini; if(!an.hit && an.tt >= an.hitT){ an.hit = true; soltaSt(s, s.o.volume()); } var vivo = !s.morto && an.tt < an.total; if(vivo) fases(an, s.o); pernas(s.o, vivo && s.o.corpo().anda, dt, s.pn); return vivo; }
  function fimRemoto(s){ if(!s || s.morto) return; s.morto = true; paraSt(s); }
  window.ConjuraL2 = {
    tempo: tempo, recarga: recarga, quebra: quebra, remoto: remoto, tickRemoto: tickRemoto, fimRemoto: fimRemoto,
    /* o golpe/skill comecou */
    inicio: function(an, o){ if(!an || !an.skill || !an.clipMode) return; var q = sons(an.skill); if(!q) return; if(at) fim(); cfg = o; if(o) plano(an, q, o); var n = vozDe(q[3]);
      at = { an: an, q: q, o: o, solto: false, fx: o && an.conj ? efeitos(q[7], o, an.hitT) : [], som: q[0] ? toca(url(q[0]), .55) : null, voz: n ? toca(url(n, 1), .75) : null }; if(o && o.avisa && an.conj) o.avisa(an.conj.T); },
    arco: function(T){ if(T > 0) arc = { ini: performance.now() / 1000, T: T }; else if(arc){ arc = null; if(el) el.style.display = 'none'; } },
    /* a cada quadro: an = golpe atual (ou null); tela() -> [x, y] do ponto abaixo do nome, ou null */
    golpe: function(sk, fase){ var q = golpe(sk); if(!q) return false; if(fase === 'hit' && q[2]) toca(url(q[2]), .7); return true; },
    golpeIni: function(an){ gp = null; var q = an && an.skill && golpe(an.skill); if(!q) return; var n = vozDe(q[3]); gp = { an: an, q: q, som: q[0] ? toca(url(q[0]), .55) : null, voz: n ? toca(url(n, 1), .75) : null }; },
    tick: function(an, tela){ if(gp){ if(gp.an.hit || gp.an.hi > 0){ if(gp.q[1]) toca(url(gp.q[1]), .65); var vg = vozDe(gp.q[4]); if(vg) toca(url(vg, 1), .8); gp = null; } else if(an !== gp.an){ cala(gp.som, .15); cala(gp.voz, .1); gp = null; } }
      var ag = performance.now() / 1000, dt = Math.min(.1, ag - ult); ult = ag; if(cfg){ pernas(cfg, !!(an && an.conj && cfg.corpo().anda), dt, pn); if(at && an === at.an) fases(an, cfg); }
      if(!at){ tickArco(tela); return; } if(an !== at.an){ if(at.an.hit || at.an.hi > 0) solta(); fim(); return; }
      var r = 1 - an.tt / Math.max(.01, an.hitT); if(an.hit || an.hi > 0 || r <= 0){ if(!an.hit && !(an.hi > 0)) return; solta(); if(el) el.style.display = 'none'; return; }
      pinta(tela(), r, 'magic'); },
    /* true = os sons desta skill sao os nativos (o chamador nao toca o antigo) */
    trata: function(sk, fase){ var q = sons(sk); if(!q) return false; if(fase === 'hit' && q[2]) toca(url(q[2]), .7); return true; },
    prepara: prepara, _dbg: function(){ return { at: at && { tt: at.an.tt, hitT: at.an.hitT, total: at.an.total, conj: at.an.conj, pernas: pn.r, q: at.q, som: !!at.som, voz: !!at.voz, solto: at.solto }, ok: Object.keys(bufs).filter(function(k){ return bufs[k] !== 1 && bufs[k] !== 2; }).length, falha: Object.keys(bufs).filter(function(k){ return bufs[k] === 2; }) }; } };
})();
