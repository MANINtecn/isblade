/* [26/12/2026] regras do L2 que faltavam: set completo, escudo, encantamento, golpe letal, ligar e desligar, Skill Mastery. As partes ao vivo estao em teste_controle_l2.js. node teste_nativo_l2.js */
'use strict';
const path = require('path');
const SL = require('./status_l2'), raiz = path.join(__dirname, '..', 'prototipo'), fs = require('fs'); SL.carrega(raiz);
const B = {}; JSON.parse(fs.readFileSync(path.join(raiz, 'data', 'itens.json'), 'utf8')).bases.forEach(b => { B[b.l2.id] = b; });
let falhas = 0; const ok = (c, t) => { console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; };
const w = (o, en) => { const r = {}; for(const k in o) r[k] = Object.assign({}, B[o[k]], { _en: en | 0 }); return r; };
const doom = { weapon: 79, chest: 2381, helmet: 2417, gloves: 5722, boots: 5738, shield: 110 }, s = SL.status('paladin', 60, w(doom)), sem = SL.status('paladin', 60, w(Object.assign({}, doom, { gloves: 5723 })));
ok(s.conjunto === 'Doom Heavy Set' && !sem.conjunto, 'set Doom completo reconhecido; com outra luva nao'); ok(s.atr.con === sem.atr.con + 3 && s.atr.str === sem.atr.str - 3, 'Doom: CON +3 e STR -3');
ok(s._ops.some(o => o[0] === 'maxHp' && o[2] === 320) && s._ops.some(o => o[0] === 'rShld' && o[2] === 1.24), 'Doom: vida +320 e, com o escudo do set, bloqueio x1,24'); ok(s.shR === 20 && s.shD > 100, 'Doom Shield: 20% e defesa ' + s.shD);
ok(SL.encPAtk('S', 'BOW', 16) === 290 && SL.encPAtk('S', 'SWORD', 16) === 145 && SL.encPAtk('B', 'DUAL', 5) === 28 && SL.encMAtk('A', 4) === 15 && SL.encDef(6) === 12, 'encantamento: arco S +16 = 290, espada S +16 = 145, dual B +5 = 28, M.Atk A +4 = 15, peca +6 = 12');
const A = { pAtk: 1000, rCrit: 0, mAtk: 1000 }, V = { pDef: 500, mDef: 500, shD: 500 }, f = o => SL.fisico(A, V, Object.assign({ semVar: 1, crit: false }, o)).dano; ok(f({}) === 140 && f({ esc: 1 }) === 70 && f({ esc: 2 }) === 1, 'bloqueio soma a defesa do escudo (140 -> 70) e o perfeito deixa 1');
console.log(falhas ? falhas + ' FALHAS' : 'tudo certo'); process.exit(falhas ? 1 : 0);
