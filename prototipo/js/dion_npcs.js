/* NPCs NATIVOS da cidade de Dion (dono 03/12/2026: "vamos portar os npcs nativos de dion").
   Dados: data/npcs_dion.json (tools/dion/gerar_npcs_dion.py: posicao/direcao reais do aCis, nome, titulo e fala do L2). Coordenadas = Dion local; no mundo da cidade x + 1500.
   Cada um nasce pelo L2Npcs.criarNativo (js/l2_npcs.js) quando Dion terminou de carregar. Os NPCs de Talking Island que o GM tinha posto em Dion
   (Clarissa, Altran, Wilford, Galladucci) saem: os nativos fazem o mesmo servico (js/dion_objetos.js pula esses tipos). Mammon e os feixes continuam. */
window.DionNpcs = (function(){
  var D = { ativo: false, lista: [] }, DX = 1500, dados = null, timer = null;
  if(/[?&]talking=1/.test(location.search)) return D;                    /* vila antiga: sem os nativos de Dion */
  D.ativo = true;
  D.substitui = { clarissa: 1, altran: 1, wilford: 1, galladucci: 1 };
  function pronto(){ return !!(dados && window.THREE && window.L2Npcs && L2Npcs.criarNativo && window.__DION_PRONTO); }
  function chaoPerto(x, z, yL2){                                            /* chao andavel do jogo no ponto; se nao bater com a altura do L2, fica a do L2 */
    try { var h = window.fxChao ? fxChao(x, z) : null; if(typeof h === 'number' && isFinite(h) && Math.abs(h - yL2) < 3) return h; } catch(e){}
    return yL2;
  }
  function nasce(){
    if(!pronto()) return; clearInterval(timer); timer = null;
    dados.npcs.forEach(function(n){
      var x = n.x + DX, c = Object.assign({}, n, { x: x, y: chaoPerto(x, n.z, n.y) });
      var o = L2Npcs.criarNativo(c); if(o) D.lista.push(o);
    });
  }
  fetch('data/npcs_dion.json?v=1').then(function(r){ return r.json(); }).then(function(j){ dados = j; if(pronto()) nasce(); else timer = setInterval(nasce, 500); })
    .catch(function(e){ console.warn('DionNpcs: sem data/npcs_dion.json', e); });
  return D;
})();
