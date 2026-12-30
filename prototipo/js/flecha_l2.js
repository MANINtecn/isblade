/* [flecha-l2 30/12/2026] Flechas do cliente do L2 (LineageWeapons: Arrow_ com wooden_arrow_t00_et e shining_arrow_m00_et).
   Ataque padrao = NArrow: flecha de madeira, sem efeito nenhum. Skill de arco (Power Shot, Double Shot, Stunning Shot...) = s_u003_d: a flecha
   brilhante (LineageWeaponsTex.Shining_arrow_t00_et), que e o que diferencia a skill do ataque padrao no L2; aqui ganha o acabamento leve (luz e rastro, VfxL2.flecha).
   Uso: FlechaL2.cria(brilhante) -> Group com a ponta para +z, ou null se os arquivos ainda nao baixaram */
(function(){
  var F = window.FlechaL2 = {}, T, G = null, M = {}, B = 'assets/fx/flecha/', pediu = false;
  F.carregar = function(){
    if(pediu || !(T = window.THREE)) return; pediu = true;
    var L = new T.TextureLoader(), tx = function(n){ var t = L.load(B + n + '.png?v=1'); if(T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace; return t; };
    M.madeira = new T.MeshBasicMaterial({ map: tx('madeira'), side: T.DoubleSide });
    M.brilhante = new T.MeshBasicMaterial({ map: tx('brilhante'), alphaTest: .4, side: T.DoubleSide, toneMapped: false });
    fetch(B + 'flecha.json?v=1').then(function(r){ return r.json(); }).then(function(J){
      var q = {}; Object.keys(J).forEach(function(k){ var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(J[k].p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(J[k].uv, 2)); g.setIndex(J[k].i); g.computeBoundingSphere(); q[k] = g; }); G = q;
    }).catch(function(e){ console.warn('[flecha]', e && e.message); });
  };
  /* geometria e material sao os mesmos para todas: quem descarta o projetil nao pode apaga-los (userData.fixo) */
  F.cria = function(brilhante){ if(!G){ F.carregar(); return null; } var k = brilhante ? 'brilhante' : 'madeira', g = new T.Group(), m = new T.Mesh(G[k], M[k]); m.userData.fixo = true; g.add(m); g.userData.flecha = true; return g; };
  (function pre(n){ if(window.THREE) F.carregar(); else if(n < 60) setTimeout(function(){ pre(n + 1); }, 500); })(0);
})();
