/* LOD de personagens [26/12/2026]: mob, NPC, jogador e armadura longe da camera sao desenhados com menos triangulos (metade; bem longe, um quarto).
   Nao ha segundo modelo para baixar: lib/meshopt_simplifier.js (meshoptimizer, MIT) escolhe quais triangulos ficam e o resto (vertices, textura, ossos, animacao) e o mesmo do modelo inteiro.
   Cada malha e reduzida uma vez so, no tempo livre do navegador. A troca vale SO durante o desenho (js/oclusao.js chama por() e devolve()): combate, copias de efeito e contorno veem sempre a malha inteira.
   Desligar para comparar: ?off=lod */
window.Lod = (function(){
  var L = { on: false, n: 0 }, mapa = new WeakMap(), fila = [], correndo = false, trocas = [], D = [30, 60], MIN = 200;
  L.init = function(o){ if(window.__OFF && __OFF.lod) return; if(typeof MeshoptSimplifier === 'undefined' || !MeshoptSimplifier.supported) return; if(o && o.baixa) D = [20, 40]; MeshoptSimplifier.ready.then(function(){ L.on = true; }); };

  function reduz(g, e){
    var p = g.attributes.position, n = p.count, P = new Float32Array(n * 3), i, I = new Uint32Array(g.index.count); for(i = 0; i < n; i++){ P[i * 3] = p.getX(i); P[i * 3 + 1] = p.getY(i); P[i * 3 + 2] = p.getZ(i); } for(i = 0; i < I.length; i++) I[i] = g.index.getX(i);
    var ant = I.length; e.g = [[.5, .04], [.25, .12]].map(function(q){ var R = MeshoptSimplifier.simplify(I, P, 3, Math.floor(ant / 3 * q[0]) * 3, q[1])[0]; if(!R.length || R.length > ant * .85) return null;
      var N = new THREE.BufferGeometry(); for(var a in g.attributes) N.setAttribute(a, g.attributes[a]); N.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(R) : new Uint32Array(R), 1)); if(!g.boundingSphere) g.computeBoundingSphere(); N.boundingSphere = g.boundingSphere; N.boundingBox = g.boundingBox; N.userData.lod = 1; return N; });
    if(!e.g[1]) e.g[1] = e.g[0]; L.n++;
    g.addEventListener('dispose', function f(){ g.removeEventListener('dispose', f); mapa.delete(g); e.g.forEach(function(q){ if(q) q.dispose(); }); });      /* os vertices sao os mesmos: some junto com o original */
  }
  var livre = window.requestIdleCallback ? function(f){ requestIdleCallback(f, { timeout: 1500 }); } : function(f){ setTimeout(f, 60); };
  function passo(){ var q = fila.shift(); if(!q){ correndo = false; return; } try { reduz(q[0], q[1]); } catch(e){ q[1].g = null; console.warn('[lod]', e.message); } livre(passo); }
  function pega(g, k){
    var e = mapa.get(g); if(e) return e.g && e.g[k]; e = { g: null }; mapa.set(g, e); if(!g.index || g.index.count < MIN * 3 || g.groups.length > 1 || (g.morphAttributes && g.morphAttributes.position) || !g.attributes.position || g.drawRange.count !== Infinity) return null;
    fila.push([g, e]); if(!correndo){ correndo = true; livre(passo); } return null; }

  /* malhas = lista do personagem (js/oclusao.js), d = distancia ate a camera */
  L.por = function(malhas, d){ if(!L.on || d < D[0]) return; var k = d < D[1] ? 0 : 1; for(var i = 0; i < malhas.length; i++){ var m = malhas[i], g = m.geometry; if(!g || g.userData.lod) continue; var s = pega(g, k); if(s){ trocas.push(m, g); m.geometry = s; } } };
  L.devolve = function(){ for(var i = 0; i < trocas.length; i += 2) trocas[i].geometry = trocas[i + 1]; L.trocadas = trocas.length / 2; trocas.length = 0; };
  return L;
})();
