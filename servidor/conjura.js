/* [conjuracao-l2 23/12/2026] regras de conjuracao do aCis no servidor (dono: outros veem, dano interrompe, bots no tempo certo e recarga pelo Casting Spd.).
   TEMPO   (Creature.doCast): hitTime x 333 / Casting Spd., x0,7 com spiritshot, minimo 0,5 s. Skill fisica usa o Atk. Spd. e nao gasta spiritshot.
   RECARGA (Creature.doCast): reuse x mReuse x 333 / Casting Spd., contada do COMECO da conjuracao; staticReuse nao muda.
   DANO    (Formulas.calcCastBreak): 15 + raiz(13 x dano) - (bonus de MEN x 100 - 100) + cancel dos buffs, de 1% a 99%; so magia e nao nos ultimos 200 ms.
   Dados: prototipo/data/sons_skills_l2.json -> skills[id][6] = hitTime (ms), [9] = 1 fisica + 2 staticReuse. A mesma conta esta em prototipo/js/conjura_l2.js. */
'use strict';
const fs = require('fs'), path = require('path');
let D = {};
function carrega(raiz){ try { D = JSON.parse(fs.readFileSync(path.join(raiz, 'data', 'sons_skills_l2.json'), 'utf8')).skills || {}; } catch(e){ console.warn('sem sons_skills_l2.json:', e.message); } }
const fisica = id => !!(D[id] && (D[id][9] & 1));
const vel = (id, s) => Math.max(50, (fisica(id) ? s.atkSpd * (s.dexB || 1) : s.castSpd) || 333);
function tempo(id, s, ss){ const h = D[id] && D[id][6]; if(!h) return 0; if(D[id][9] & 4) return h / 1000; const t = h / 1000 * 333 / vel(id, s) * (ss && !fisica(id) ? .7 : 1); return h >= 500 ? Math.max(.5, t) : t; }
let E = null; try { E = require('./efeitos_l2'); } catch(e){}
function recarga(id, cd, s){ if(!D[id]){ const f = E && E.de(id); if(!f || (f.t[1] & 2)) return cd; const fis = f.t[1] & 1; return cd * ((fis ? s.pReuse : s.mReuse) || 1) * 333 / Math.max(50, (fis ? s.atkSpd * (s.dexB || 1) : s.castSpd) || 333); }      /* [26/12/2026] skills dos guerreiros: a recarga tambem cai com o Atk. Spd. (aCis Creature.doCast) */
  if(D[id][9] & 2) return cd; return cd * ((fisica(id) ? s.pReuse : s.mReuse) || 1) * 333 / vel(id, s); }
function chance(dano, bonusMen, cancel){ return Math.max(1, Math.min(99, 15 + Math.sqrt(13 * Math.max(0, dano)) - (bonusMen * 100 - 100) + (cancel || 0))); }
module.exports = { carrega, fisica, tempo, recarga, chance };
