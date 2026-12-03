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
    /* [03/12 altura] o fxChao procura o piso a partir da altura do JOGADOR (S.py): com ele em outro nivel da cidade a busca falhava e o NPC ficava
       na altura crua do L2 (uns 0,3-0,6 m acima do chao = flutuando). Agora a busca parte da altura do proprio NPC. */
    try {
      var h = window.chaoNoNivel ? chaoNoNivel(x, z, yL2 + 1) : (window.fxChao ? fxChao(x, z) : null);
      if(typeof h === 'number' && isFinite(h) && Math.abs(h - yL2) < 3) return h;
    } catch(e){}
    return yL2;
  }
  function reassenta(){                                                     /* o relevo fino (MapaVivo) termina de carregar depois: confere de novo */
    D.lista.forEach(function(o){ if(!o || !o.group || o._yL2 === undefined) return; o.group.position.y = chaoPerto(o.group.position.x, o.group.position.z, o._yL2); });
  }
  function nasce(){
    if(!pronto()) return; clearInterval(timer); timer = null;
    dados.npcs.forEach(function(n){
      var x = n.x + DX, c = Object.assign({}, n, { x: x, y: chaoPerto(x, n.z, n.y) });
      var o = L2Npcs.criarNativo(c); if(o){ o._yL2 = n.y; D.lista.push(o); }
    });
    [1500, 5000, 12000].forEach(function(t){ setTimeout(reassenta, t); });
  }
  fetch('data/npcs_dion.json?v=5').then(function(r){ return r.json(); }).then(function(j){ dados = j; if(pronto()) nasce(); else timer = setInterval(nasce, 500); })
    .catch(function(e){ console.warn('DionNpcs: sem data/npcs_dion.json', e); });
  return D;
})();
