/* [siege etapa 4] 08/12: o trono do castelo de Dion. Desenha o artefato durante a siege, o aviso "[E] Gravar o Selo" e a barra de conjuracao.
   Regras no servidor (servidor/siege_trono.js). TronoUI.msg(m, Net) e chamado pelo js/net.js. */
window.TronoUI = (function(){
  var D = {}, est = null, obj = null, net = null, aviso = null, barra = null, cast = null, loop = false;
  function el(css){ var d = document.createElement('div'); d.style.cssText = css; document.body.appendChild(d); return d; }
  function monta(){
    if(!window.THREE || !window.colunaCidade || !colunaCidade.parent || !est) return false; var s = colunaCidade.parent;
    var g = new THREE.Group(); g.name = 'TRONO_SIEGE';
    var pedra = new THREE.MeshStandardMaterial({ color: 0x5a4a38, roughness: .85 }), ouro = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffb020, emissiveIntensity: 1, roughness: .25, metalness: .4 });
    var base = new THREE.Mesh(new THREE.CylinderGeometry(.7, .95, .5, 8), pedra); base.position.y = .25; g.add(base);
    var cristal = new THREE.Mesh(new THREE.OctahedronGeometry(.42, 0), ouro); cristal.scale.set(1, 2.1, 1); cristal.position.y = 2; g.add(cristal);
    var halo = new THREE.Mesh(new THREE.OctahedronGeometry(.7, 0), new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.set(1, 1.9, 1); halo.position.y = 2; g.add(halo);
    var y = est.y; if(window.getGroundHeight){ var h = getGroundHeight(est.x, est.z, est.y); if(Math.abs(h - est.y) <= 4) y = h; }
    g.position.set(est.x, y, est.z); g.userData = { cristal: cristal, halo: halo }; s.add(g); obj = g; return true;
  }
  function tira(){ if(obj && obj.parent) obj.parent.remove(obj); obj = null; }
  function perto(){ var S = window.S; return !!(est && est.on && S && Math.hypot(S.px - est.x, S.pz - est.z) <= est.raio - .5); }
  function pinta(){
    var agora = performance.now();
    if(est && est.on && !obj) monta();
    if(obj){ var t = agora / 1000; obj.userData.cristal.rotation.y = t * .9; obj.userData.halo.rotation.y = -t * .5; obj.userData.cristal.position.y = obj.userData.halo.position.y = 2 + Math.sin(t * 1.5) * .12; }
    var p = perto() && !cast && !(window.S && S.pdead);
    if(p && !aviso){
      aviso = el('position:fixed;left:50%;top:62%;transform:translateX(-50%);z-index:60;padding:10px 18px;background:rgba(14,10,16,.92);border:1px solid #ffd166;color:#f4ead4;font:600 15px system-ui;cursor:pointer;user-select:none;text-align:center');
      aviso.id = 'tronoAviso'; aviso.addEventListener('pointerdown', function(e){ e.preventDefault(); e.stopPropagation(); if(net) net.selo('conjurar'); });
    }
    if(aviso){ aviso.style.display = p ? 'block' : 'none'; var txt = 'Pressione <b style="color:#ffd166">[E]</b> ou toque para gravar o Selo no trono' + (est && est.dono ? '<br><small>Castelo do clã ' + est.dono.replace(/[<>&]/g, '') + '</small>' : ''); if(p && aviso._t !== txt){ aviso._t = txt; aviso.innerHTML = txt; } }
    if(cast){
      var k = Math.min(1, (agora - cast.t0) / (cast.seg * 1000));
      if(!barra){ barra = el('position:fixed;left:50%;top:70%;transform:translateX(-50%);z-index:60;width:min(420px,80vw);background:rgba(14,10,16,.92);border:1px solid #ffd166;padding:6px;font:600 13px system-ui;color:#f4ead4;text-align:center'); barra.id = 'tronoBarra'; barra.innerHTML = '<div></div><div style="height:10px;background:#2a1d12;margin-top:5px"><i style="display:block;height:100%;background:linear-gradient(90deg,#ff9a20,#ffe08a);width:0"></i></div><small>Não se mova. Esc cancela.</small>'; }
      barra.firstChild.textContent = 'Seal of Ruler  ' + Math.ceil(cast.seg * (1 - k)) + ' s'; barra.querySelector('i').style.width = (k * 100) + '%';
    } else if(barra){ barra.remove(); barra = null; }
  }
  function liga(){ if(loop) return; loop = true; (function f(){ requestAnimationFrame(f); try { pinta(); } catch(e){ console.warn('[trono]', e); loop = false; } })(); }
  window.addEventListener('keydown', function(e){
    if(/^(input|textarea|select)$/i.test((e.target && e.target.tagName) || '')) return;
    if(cast && e.key === 'Escape'){ if(net) net.selo('parar'); return; }
    if((e.key === 'e' || e.key === 'E') && perto() && !cast){ e.preventDefault(); e.stopImmediatePropagation(); if(net && !e.repeat) net.selo('conjurar'); }
  }, true);
  D.msg = function(m, N){
    net = N;
    if(m.t === 'trono'){ if(!m.on){ est = null; cast = null; tira(); } else { est = m; } liga(); }
    else if(m.t === 'selo'){ cast = m.st === 'conjurando' ? { t0: performance.now(), seg: m.seg } : null; if(m.st === 'feito' && window.banner) try { banner('CASTELO TOMADO', 'Dion pertence ao seu clã', '#ffd166'); } catch(e){} liga(); }
  };
  /* morreu no castelo durante a siege: o reaparecimento e do servidor (atacante 10 s na cidade, defensor no patio do castelo) */
  D.morteSiege = function(){ var S = window.S; if(!est || !est.on || !est.area || !S) return false; var a = est.area; return S.px > a[0] && S.px < a[1] && S.pz > a[2] && S.pz < a[3]; };
  D.estado = function(){ return { trono: est, objeto: !!obj, conjurando: !!cast, perto: perto() }; };
  return D;
})();
