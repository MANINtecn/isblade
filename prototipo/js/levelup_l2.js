/* [levelup-l2] Luz de subir de nivel NATIVA do L2 [dono 24/12/2026: "deve ser igual"]: efeito LineageEffect.e_u004_a do cliente (malha etc_levelup00: aura, penas, raios e aneis),
   o mesmo que o cliente liga ao som skillsound.levelup. NAO usar e_u540_levelup (arma amaldicoada) nem e_u544_levelup_ca (salao do cla).
   Dados em data/fx_l2.json, tocado pelo js/l2fx.js. Uso: LevelUpL2.toca(cena, objeto3D_do_personagem) */
(function(){
  var FX = 'e_u004_a';
  window.LevelUpL2 = {
    toca: function(scene, alvo){
      if(!alvo || !window.L2FX || !L2FX.tem(FX)) return null;
      return L2FX.toca(FX, { segue: alvo });      /* origem no pe: a coluna sai do chao e as penas (70 uu) e aneis (100 uu) ficam acima da cabeca */
    },
    prepara: function(){ return !!(window.L2FX && L2FX.carregado && L2FX.carregado(FX)); }      /* baixa malhas e texturas antes, para nao aparecer vazio na 1a vez */
  };
  var n = 0, iv = setInterval(function(){ try { if(window.LevelUpL2.prepara() || ++n > 60) clearInterval(iv); } catch(e){ clearInterval(iv); } }, 3000);
})();
