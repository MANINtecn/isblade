/* [alcance-l2 01/01/2027] ALCANCE NATIVO de arqueiros e magos (usado pelo jogo e pelo servidor).
   O mundo do jogo vale 0,05 m por unidade do L2 (personagem de 44,5 = 2,25 m; corrida e mobs ja usam essa escala), mas o alcance das skills foi
   convertido a 0,03 nos dados (data/armas): so 60% do original. Aqui ele volta ao do L2: arco 500 = 25 m, Wind Strike 600 = 30 m, 900 = 45 m.
   Mexe so em skill do L2 lancada de longe (castRange >= 150); corpo a corpo e raio das areas ficam como estao.
   A velocidade do projetil sobe junto: o tempo de voo no alcance maximo nao muda.
   Regulagem: AlcanceArco e AlcanceMagia (% do original) no painel do l2ikarus.com. */
(function(raiz, faz){ if(typeof module === 'object' && module.exports) module.exports = faz(); else raiz.AlcanceL2 = faz(); })(typeof self !== 'undefined' ? self : this, function(){
  var K = 5 / 3, UU = .05, cfg = { arco: 100, magia: 100 }, LISTA = [], M = {};
  function grupo(s, bas){      /* s = skill (ou ataque padrao) do json da classe; '' = nao mexe */
    var l = s && s.l2, cr; if(!l || !(s.range > 0)) return ''; cr = l.castRange || (bas && s.proj ? s.range / .03 : 0);      /* bas = ataque padrao (Wind Strike, Aura Burn): nao traz castRange */
    if(!(cr >= 150) || Math.abs(s.range - cr * .03) > .1) return '';      /* quem guarda o raio da area em range fica fora */
    return /BOW/.test(String(l.armas || '')) ? 'arco' : 'magia';
  }
  function f(g){ return K * cfg[g] / 100; }
  function poe(r){
    var k = f(r.g), o = r.o, a = r.a; o.range = a.range * k; if(a.mm) o.mira_max = a.mm * k; if(a.v) o.proj.speed = a.v * k; if(a.sr) o.suporte.raio = a.sr * k;      /* maldicao, Recharge, Charm...: o alcance mora em suporte.raio */
    if(a.desc) o.desc = a.desc.replace(/\(ate [\d.,]+ m\)/, '(ate ' + Math.round(o.range) + ' m)');
  }
  /* o = objeto que o jogo usa (range, proj, mira_max); s = skill original do json (pode ser o mesmo) */
  M.registra = function(o, s, bas){ var g = grupo(s, bas); if(!g) return false; var sr = o.suporte && o.suporte.raio; if(!(Math.abs(sr - (s.l2.castRange || 0) * .03) < .1)) sr = 0; var r = { o: o, g: g, a: { range: o.range, mm: o.mira_max || 0, v: o.proj && o.proj.speed || 0, desc: o.desc || '', sr: sr } }; LISTA.push(r); poe(r); return true; };
  M.classe = function(j){ (j.skills || []).concat(j.variants || []).forEach(function(s){ M.registra(s, s); }); if(j.basico) M.registra(j.basico, j.basico, 1); };
  M.cfg = function(c){ if(c){ cfg.arco = +c[0] || 100; cfg.magia = +c[1] || 100; LISTA.forEach(poe); } return [cfg.arco, cfg.magia]; };
  M.arco = function(extra){ return (500 + (extra || 0)) * UU * cfg.arco / 100; };      /* m; extra = unidades do L2 (Long Shot +, SA) */
  M.flecha = function(){ return 32 * f('arco'); };                                     /* velocidade da flecha do ataque padrao */
  M.max = function(){ return Math.max(M.arco(500), 900 * UU * cfg.magia / 100); };       /* o golpe mais longo do jogo */
  M.grupo = grupo; return M;
});
