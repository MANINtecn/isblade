/* PRIME DE DION [26/12/2026] (dono: chefes de endgame todo dia das 20h as 22h). Regras no servidor (servidor/prime.js).
   Aqui: entrada e saida da zona de guerra (mensagens nativas do L2), o limite dela no chao, quem lidera o dano, a marca no mapa (js/mapa_l2.js le PrimeUI.lista) e a musica nativa de chefe. */
window.PrimeUI = (function(){
  var E = null, dentro = '', anel = null, chip = null, ultTxt = '', DX = 1500;
  function S(){ return window.S; }
  function sis(t){ try { Chat.sistema(t); } catch(_){} }
  function mata(o){ if(!o) return; if(o.parent) o.parent.remove(o); o.geometry.dispose(); o.material.dispose(); }
  /* limite da zona: fita baixa colada no relevo, montada uma vez */
  function poeAnel(b){
    if(!window.THREE || !window.colunaCidade || !colunaCidade.parent || !window.PrimeCena) return;
    var R = E.raio, N = 180, P = [], U = [], I = [], cx = b.x + DX, cz = b.z, y0 = S().py || 0, ant = null, salto = 0;
    for(var i = 0; i <= N; i++){ var a = i / N * 6.28319, x = cx + Math.sin(a) * R, z = cz + Math.cos(a) * R, h = PrimeCena.chao(x, z, y0); if(!isFinite(h) || Math.abs(h - y0) > 30) h = ant === null ? y0 : ant; if(ant !== null && h - ant > 2 && salto < 6){ h = ant; salto++; } else salto = 0; ant = h;      /* telhado e muro nao puxam a linha para cima */
      P.push(x, h + .05, z, x, h + 1.1, z); U.push(i, 0, i, 1); if(i < N){ var k = i * 2; I.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); } }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    var m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uT; varying vec2 v; void main(){ float q = 1.0 - v.y, a = q * q * q * .5 + smoothstep(.93, 1.0, q) * .45; a *= .78 + .22 * sin(v.x * .7 - uT * 1.6); gl_FragColor = vec4(mix(vec3(.85, .06, .10), vec3(1.0, .55, .40), smoothstep(.9, 1.0, q)), a); }' });
    var o = new THREE.Mesh(g, m); o.name = 'PRIME_ZONA'; o.renderOrder = 4; o.userData.id = b.id + '|' + b.x + '|' + b.z; colunaCidade.parent.add(o); anel = o;
  }
  function chefe3d(b){ try { return b.m && window.PrimeCena.mob(b.m); } catch(_){ return null; } }
  function pinta(){
    var s = S(), L = E && E.L || [], b = null, d = 1e9;
    if(s && typeof s.px === 'number') L.forEach(function(q){ var k = Math.hypot(s.px - DX - q.x, s.pz - q.z); if(k < d){ d = k; b = q; } });
    if(anel && (!b || d > 150 || anel.userData.id !== b.id + '|' + b.x + '|' + b.z)){ mata(anel); anel = null; }
    if(b && !anel && d < 130) poeAnel(b);
    var agora = b && d <= E.raio ? b.id : '';
    if(agora !== dentro){ if(agora) sis('Você entrou em uma zona de combate. Aqui o PvP é livre: só o seu grupo, clã e aliança não se ferem.'); else if(dentro) sis('Você saiu da zona de combate.'); dentro = agora; }
    if(!dentro || s.pdead){ if(chip) chip.style.display = 'none'; ultTxt = ''; return; }
    if(!chip){ chip = document.createElement('div'); chip.id = 'primeChip'; document.body.appendChild(chip);
      var st = document.createElement('style'); st.textContent = '#primeChip{position:fixed;left:50%;top:74px;transform:translateX(-50%);z-index:28;pointer-events:none;white-space:nowrap;font:600 12px Tahoma,system-ui;color:#f3e6cf;text-shadow:0 1px 2px #000,0 0 5px #000;text-align:center;line-height:1.5}#primeChip b{color:#ffd98a}#primeChip .ok{color:#9dffb0}#primeChip .no{color:#ff9a8a}@media (max-height:480px){#primeChip{top:58px;font-size:11px}}'; document.head.appendChild(st); }
    var mo = chefe3d(b), perto = Math.hypot(s.px - (mo ? mo.x : b.x + DX), s.pz - (mo ? mo.z : b.z)) <= E.bau, esc = function(t){ return String(t).replace(/[&<>"]/g, ''); };
    var t = (b.p && b.p.length ? b.p.map(function(q, i){ return (i ? '' : '<b>') + esc(q[0]) + ' ' + q[1] + '%' + (i ? '' : '</b>'); }).join(' &nbsp;·&nbsp; ') : 'Ninguém feriu o chefe ainda') + '<br><span class="' + (perto ? 'ok">No alcance do Baú da Prime' : 'no">Fora do alcance do Baú da Prime') + '</span>';
    if(t !== ultTxt){ ultTxt = t; chip.innerHTML = t; } chip.style.display = 'block';
  }
  setInterval(function(){ try { if(E) pinta(); } catch(e){ console.warn('prime', e); } }, 400);
  (function anda(){ requestAnimationFrame(anda); if(anel) anel.material.uniforms.uT.value = performance.now() / 1000; })();
  function musica(n){ try { var v = parseFloat(localStorage.getItem('isblade.vol_musica')); if(isNaN(v)) v = .5; if(!(v > 0)) return; var a = new Audio('assets/musica/' + n + '.ogg?v=1'); a.volume = Math.min(1, v); var p = a.play(); if(p && p.catch) p.catch(function(){}); } catch(_){} }
  return {
    msg: function(m){ E = m; try { pinta(); } catch(_){} },
    som: function(k){ if(k === 'chegou') musica('prime_chegou'); else if(k === 'morreu') musica('prime_morreu'); },
    bau: function(m, ctx){ if(!(m.n > 0)) return; var t = m.n + (m.n > 1 ? ' Baús' : ' Baú') + ' da Prime'; try { ctx.banner('VOCÊ RECEBEU ' + t.toUpperCase(), m.topo ? 'O seu lado causou mais dano em ' + m.chefe + '.' : m.chefe + ' caiu com você no alcance.', '#ffd98a'); } catch(_){} sis('Você obteve ' + t + '.'); },
    lista: function(){ return E ? E.L.concat(E.prox ? [{ nome: E.prox.nome, x: E.prox.x, z: E.prox.z, hora: E.prox.hora }] : []) : []; }, raio: function(){ return E ? E.raio : 0; } };
})();
