/* acoes_l2.js — [acoes 29/12/2026] acoes nativas do L2 que mexem no corpo: sociais, sentar/levantar e agachar para pegar item. As animacoes sao as da propria raca
   (assets/personagens/social_l2/<PSA>.glb, baixa so no primeiro uso; Guardiao.social). O nome do clipe vai no pacote de posicao, entao os outros jogadores veem.
   Como no L2: social so parado e fora de golpe; sentado recupera mais rapido (x1,5; em pe x1,1). Diferenca do nosso combate: andar, atacar ou esquivar levanta na hora.
   AcoesL2.init({ getS(), rig(), playClip, social(rig), msg(t) }); .faz(cmd) = true se tratou; .loco() no comeco da pose de parado/andando = true se a acao manda no corpo. */
(function(){
  'use strict';
  var A = window.AcoesL2 = {}, op = null, at = null, SOC = { socialhello: 'Social_nod', socialvictory: 'Social_victory', socialcharge: 'Social_Atk', socialyes: 'Social_yes', socialno: 'Social_no', socialbow: 'Social_bow',
    socialunaware: 'Social_unaware', socialwaitinga: 'Social_waiting_a', sociallaugh: 'Social_laugh', socialapplause: 'Social_clap', socialdance: 'Social_dance', socialsad: 'Social_sad' };
  A.init = function(o){ op = o; };
  function livre(){ var S = op.getS(); return !(S.pdead || S.anim || S.guard || S.walking || S.rollT >= 0 || S.stun > 0 || S.jy > 0); }
  function toca(c, tipo, uma, sp){ var r = op.rig(), k = r && r.clips && r.clips[c]; if(!k) return false; op.playClip(r, c, { once: uma, fade: tipo === 'pega' ? .07 : .2, speed: sp || 1 }); at = { c: c, tipo: tipo, fim: uma ? performance.now() + k.duration / (sp || 1) * 1000 : Infinity }; return true; }
  function com(f){ var r = op.rig(); if(!r) return; op.social(r).then(function(){ if(op.rig() === r && livre()) f(); }); }
  A.sentado = function(){ return !!at && at.tipo === 'senta'; };
  A.faz = function(cmd){
    if(!op) return false;
    if(SOC[cmd]){ if(!livre() || A.sentado()) return true; com(function(){ toca(SOC[cmd], 'social', true); }); return true; }
    if(cmd === 'sitstand'){ if(!livre()) return true; if(A.sentado()){ if(at.c === 'SitWait') toca('Stand', 'levanta', true); } else if(!at || at.tipo !== 'levanta') com(function(){ if(!at) toca('Sit', 'senta', true); }); return true; }
    return false;
  };
  /* chegou correndo: espera parar (ate 0,4 s). O gesto do L2 abaixa e levanta em 0,33 a 0,5 s; aqui dura 0,7 s para dar para ver */
  A.pega = function(){ if(!op || A.sentado()) return; var t0 = performance.now(), r = op.rig(); if(!r) return; op.social(r).then(function vai(){ if(op.rig() !== r) return; if(livre()){ var k = r.clips.PicItem; if(k) toca('PicItem', 'pega', true, k.duration / .7); } else if(performance.now() - t0 < 400) setTimeout(vai, 40); }); };
  A.loco = function(){
    if(!at) return false; var S = op.getS(), r = op.rig(), d = r && r.drv;
    if(!d || S.walking || S.guard || S.jy > 0 || d.curName !== at.c){ at = null; return false; }      /* andou, defendeu, golpeou ou trocou de corpo */
    if(performance.now() >= at.fim - 60){ if(at.tipo === 'senta'){ toca('SitWait', 'senta', false); return true; } at = null; return false; }
    return true;
  };
})();
