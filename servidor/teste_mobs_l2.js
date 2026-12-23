'use strict';
/* mobs do L2 [23/12/2026]: quem ajuda (so o mesmo cla), ritmo do golpe (500000 / Atk. Spd.) e dano. Uso: node teste_mobs_l2.js [outro mobs_mundo.js] */
const path = require('path'), SL2 = require('./status_l2.js'); SL2.carrega(path.join(__dirname, '..', 'prototipo'));
const MM = require(process.argv[2] ? path.resolve(process.argv[2]) : './mobs_mundo.js'), IT = require('../prototipo/data/itens.json');
const kit = IT.startL2.humanmystic.map(id => IT.bases.find(b => b.id === id)), nat = SL2.status('humanmystic', 1, kit); let falhas = 0;
function ok(n, v){ console.log((v ? 'ok    ' : 'FALHA ') + n); if(!v) falhas++; }
function luta(tipo){
  const W = new MM.Mundo('dion'), sp = W.L.find(l => l.s.tipo === tipo), P = { id: 'eu', x: sp.s.x, z: sp.s.z, y: sp.s.h, hp: 99 }, g = []; let t = 0;
  P.x += 12; W.fere = (Q, ev) => g.push({ t, de: ev.de }); for(; t < 3; t += .1) W.tick(t, .1, [P]);
  const L = [...W.mobs.values()].filter(m => m.tipo === tipo); L.forEach((m, i) => { m.x = sp.s.x + i * 2; m.z = sp.s.z; m.y = sp.s.h; m.hp = m.max = 1e6; m.agr = false; }); P.x = sp.s.x + 1; P.y = L[0].y;
  W.hit(P, L[0].id, 10, t, true); const n = [...W.mobs.values()].filter(m => m.engaj).length, t0 = t; for(; t < t0 + 20; t += .05) W.tick(t, .05, [P]);
  const G = g.filter(x => x.de === L[0].id), it = (G[G.length - 1].t - G[0].t) / (G.length - 1), d = SL2.fisico(SL2.statusMob(tipo), nat, { semVar: 1, crit: false }).dano, dez = g.filter(x => x.t < t0 + 10).length;
  console.log('  ' + tipo + ': nascem ' + L.length + ', entram na luta ' + n + ', golpe a cada ' + it.toFixed(2) + ' s, dano ' + d + ', em 10 s: ' + dez + ' golpes = ' + dez * d + ' de dano (maga Nv 1 tem ' + nat.hpMax + ')'); return { n, L: L.length, it, tipo }; }
const k = luta('l2_young_red_keltir'), w = luta('l2_gray_wolf'), o = luta('l2_goblin_raider');
ok('Keltir (sem cla) luta sozinho', k.n === 1); ok('lobo (sem cla) luta sozinho', w.n === 1); ok('goblin (com cla) chama os outros goblins', o.n === o.L);
for(const r of [k, w, o]) ok(r.tipo + ': ritmo do L2 (1,80 s)', Math.abs(r.it - 1.8) < .12);
console.log(falhas ? falhas + ' falha(s)' : 'tudo certo'); process.exit(falhas ? 1 : 0);
