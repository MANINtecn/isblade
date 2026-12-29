/* [skills-l2 26/12/2026] (dono: "a skill tem que fazer o papel dela") dados nativos do aCis por skill: reforco do Soulshot (SSBoost), critico da propria skill, tempo/recarga pelo Atk. Spd. e o SEGUNDO efeito das skills de dano
   (lentidao da Ice Bolt e da Frost Bolt, atordoar do Hammer Crush, sangramento do Sting, critico menor do Tribunal...). Dados: prototipo/data/efeitos_skills_l2.json (tools/classes_l2/efeitos_skills_l2.py).
   Regras do jogo que continuam: controle (atordoar, prender, medo, paralisar) dura no maximo 2 s e chefe e imune. */
'use strict';
const fs = require('fs'), path = require('path');
let S = {}, NIV = {}, PAS = {}, ARC = {};
function carrega(raiz){ try { const j = JSON.parse(fs.readFileSync(path.join(raiz, 'data', 'efeitos_skills_l2.json'), 'utf8')); S = j.skills || {}; NIV = j.niv || {}; PAS = j.pas || {}; ARC = j.arcos || {}; } catch(e){ console.warn('sem efeitos_skills_l2.json:', e.message); } }
const de = id => S[id] || null;
/* [arqueiros 29/12/2026] arco do aCis: MP por flecha e recarga (ms) depois do tiro (CreatureAttack.doAttackHitByBow) */
const arco = id => { const a = ARC[id]; return a ? { mp: a[0], rec: a[1] } : { mp: 0, rec: 0 }; };
const nivel = (id, lv) => { const n = NIV[id] || []; let i = 0; n.forEach((m, j) => { if(lv >= m) i = j; }); return i; };
/* passivas: soma nas da classe o que o montador deixou de fora */
function completa(P){ for(const cl in P) for(const p of P[cl]){ const x = PAS[p.id]; if(x && !p._ok){ p._ok = 1; for(const n of p.niveis) if(x[n[1]]) n[2] = (n[2] || []).concat(x[n[1]]); } } }
/* opcoes da formula fisica: SSBoost, critico da skill (sem baseCritRate a skill nao da critico no L2) e golpe de adaga */
function opc(id){ const s = S[id]; return s ? { ssb: s.ssb || 1, critSk: s.crit || 0 } : {}; }
/* chance do segundo efeito: a base da skill, resistencia do alvo (CON no atordoar, MEN no resto) e a diferenca de nivel */
function pega(e, A, V, bonus){ if(e.ch >= 100) return true; const at = V.atr || {}, r = e.k === 'stun' ? bonus('con', at.con || 43) : bonus('men', at.men || 25), dl = (A.lv || 1) - (V.lv || 1);
  return Math.random() * 100 < Math.max(1, Math.min(99, e.ch * Math.max(.3, 2 - Math.sqrt(r)) * (1 + (dl < 0 ? .02 : .005) * dl))); }
/* Battle Roar e Body of Avatar (aCis: maxHp x1,1 a x1,35, 10 e 20 min): o nivel sai da posicao na tabela de cura da propria skill */
const VM = { 121: 600, 1311: 1200 };
function vidaMax(id, tab, lv){ if(!VM[id]) return null; let i = 0; (tab || []).forEach((n, j) => { if(lv >= n[0]) i = j; }); i = Math.min(5, i); return { dur: VM[id], st: { maxHp: ['mul', [1.1, 1.15, 1.2, 1.25, 1.3, 1.35][i]], grupo: ['set', 'max_hp_up'], ordem: ['set', i + 1] } }; }
module.exports = { arco, vidaMax, carrega, de, nivel, completa, opc, pega };
