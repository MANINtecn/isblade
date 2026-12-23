'use strict';
/* passeio dos mobs parados [23/12/2026]: andam, ficam perto de casa, nao atravessam parede, brigam e voltam; e quanto pesa. Uso: node teste_passeio.js */
const path = require('path'), SL2 = require('./status_l2.js'); SL2.carrega(path.join(__dirname, '..', 'prototipo'));
const MM = require('./mobs_mundo.js'); let falhas = 0; const ok = (n, v) => { console.log((v ? 'ok    ' : 'FALHA ') + n); if(!v) falhas++; };
for(const mapa of Object.keys(MM.CFG)){
  const W = new MM.Mundo(mapa); if(!W.ok() || !W.L.length) continue; W.M = Object.assign({}, W.M, { ativa: 1e9, solta: 1e9 }); W.fere = () => {};
  const P = [{ id: 'eu', x: 1e6, z: 1e6, y: 0, hp: 9 }]; let t = 0; for(; t < 2; t += .1) W.tick(t, .1, P); W.M.ativa = 0;
  const L = [...W.mobs.values()], ini = new Map(L.map(m => [m.id, [m.x, m.z]])), andou = new Set(); let longe = 0, soma = 0, n = 0, chao = 0, chefe = 0; const t0 = process.hrtime.bigint();
  for(let i = 0; i < 6000; i++){ t += .05; W.tick(t, .05, P); if(i % 20) continue; for(const m of L){ if(m.dest){ andou.add(m.id); soma++; if(m.chefe) chefe++; } n++; longe = Math.max(longe, Math.hypot(m.x - m.hx, m.z - m.hz)); if(W.G.chao(m.x, m.z, m.y) === null) chao++; } }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 6000;
  console.log(mapa + ': ' + L.length + ' mobs, passearam em 5 min ' + andou.size + ', andando ao mesmo tempo ' + (soma / n * 100).toFixed(0) + '%, mais longe de casa ' + longe.toFixed(1) + ' m, ' + ms.toFixed(3) + ' ms por passo');
  const com = L.filter(m => !m.chefe && !m.T.isMiniBoss && m.T.modelo !== 'magmagoil').length;
  ok(mapa + ': quase todos passeiam', andou.size >= com * .9); ok(mapa + ': ninguem passa de 14,2 m de casa', longe < 14.3); ok(mapa + ': ninguem fora do chao', !chao); ok(mapa + ': chefe fica no lugar', !chefe);
  const m = L.find(q => q.dest && !q.T.golpes) || L[0], J = { id: 'j', x: m.x + 1, z: m.z, y: m.y, hp: 9 }; W.hit(J, m.id, 1, t, true); ok(mapa + ': apanhou, larga o passeio e briga', m.engaj && !m.dest);
  for(let i = 0; i < 400; i++){ t += .05; W.tick(t, .05, P); } ok(mapa + ': sem alvo, volta para casa', !m.engaj);
}
console.log(falhas ? falhas + ' falha(s)' : 'tudo certo'); process.exit(falhas ? 1 : 0);
