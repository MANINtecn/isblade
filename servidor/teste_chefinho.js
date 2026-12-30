/* KRACHA, chefinho de caca ate o Nv 20 (30/12/2026, dono): num servidor de verdade (porta 8043), vida, XP, o que cai no chao, bau de teste e o tempo de volta.
   Uso: node servidor/teste_chefinho.js  (~2,5 min: espera o Kracha voltar) */
'use strict';
if(process.env.CHEFINHO_ESPIA){      /* roda DENTRO do servidor (-r) */
  const M = require('./mobs_mundo'), P = M.Mundo.prototype, tk = P.tick, js = new Map(); let W = null; P.tick = function(t, dt, L){ for(const J of L) if(J.ws){ js.set(J.id, J); W = this; } return tk.call(this, t, dt, L); };
  const K = () => W && [...W.mobs.values()].find(m => m.tipo === 'l2_kracha' && !m.morto);
  process.on('message', m => { const J = js.get(m.j); if(m.k){ const q = K(); process.send({ k: q ? { id: q.id, x: q.x, z: q.z, y: q.y, hp: q.hp, max: q.max } : 0 }); } if(m.tp){ J.x = m.tp[0]; J.z = m.tp[1]; J.y = m.tp[2]; } if(m.cura) J.hp = J.pmax; if(m.hp){ const q = K(); if(q) q.hp = m.hp; }
    if(m.novos){ const v = [...W.mobs.values()].map(q => q.tipo); process.send({ novos: [...new Set(v)] }); } if(m.p) process.send({ p: { nv: J.pers.level, xp: J.pers.xp } }); });
  return;
}
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws'), cr = require('crypto');
let falhas = 0; const ok = (c, t) => { console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; }, esp = ms => new Promise(r => setTimeout(r, ms));
const PORT = '8043', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-chefinho-')), TK = cr.randomBytes(32).toString('hex');
fs.writeFileSync(path.join(DIR, 'contas.json'), JSON.stringify({ meta: { resets: [require('./reset_personagens.json').id] }, contas: { novato: { tokens: [{ h: cr.createHash('sha256').update(TK).digest('hex'), t: Date.now() }], dados: { rev: 1, chaves: {} }, pers: [{ id: 'char_novato', name: 'Novato', race: 'human_fighter', charType: 'human_fighter', set: 'starter', weapon: 'sword', classe: 'humanfighter', level: 10, xp: 0 }] } } }));
const srv = spawn(process.execPath, ['-r', __filename, path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0', CHEFINHO_ESPIA: '1' }), stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
const caixa = []; srv.on('message', m => caixa.push(m)); const pede = async (o, k) => { caixa.length = 0; srv.send(o); for(let i = 0; i < 60; i++){ const m = caixa.find(q => k in q); if(m) return m[k]; await esp(30); } return null; };
(async () => {
  await esp(3500); const ws = new WebSocket('ws://localhost:' + PORT + '/ws'), ev = []; let w = null; ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') w = m; else if(!['s', 'ms'].includes(m.t)) ev.push(m); }); await new Promise((o, e) => { ws.on('open', o); ws.on('error', e); });
  const send = o => ws.send(JSON.stringify(o)); send({ t: 'join', tk: TK, cid: 'char_novato', nome: 'Novato', raca: 'human_m', arma: 'humanfighter', pmax: 300, mapa: 'cidade' }); for(let k = 0; k < 60 && !w; k++) await esp(50);
  const j = w.eu.id || w.id, P = { x: 1500 - 45.3, z: 125, y: -56.6 }; let cura = 0; const iv = setInterval(() => { send({ t: 'st', x: P.x, z: P.z, f: 0, h: 300, pm: 300, a: 'idle', g: 0, w: 'humanfighter', ts: 1, y: P.y }); srv.send({ j, tp: [P.x, P.z, P.y], cura: 1 }); }, 80);
  const espera = async s => { for(let i = 0; i < s * 5; i++){ const k = await pede({ k: 1 }, 'k'); if(k) return k; await esp(170); } return null; };
  let k = await espera(6); ok(k && k.max === 1200, 'Kracha no lugar com 1200 de vida: ' + JSON.stringify(k)); if(!k) throw new Error('sem Kracha');
  const t0 = Date.now(), h0 = k.hp; while(Date.now() - t0 < 9000){ const q = await pede({ k: 1 }, 'k'); if(q){ k = q; P.x = q.x; P.z = q.z - 1.6; P.y = q.y; } send({ t: 'mhit', id: k.id, d: 1, k: 'b' }); await esp(150); }
  const dps = (h0 - k.hp) / 9; ok(dps > 0, 'Nv 10 com a arma inicial, so no golpe comum: ' + dps.toFixed(1) + ' de dano/s = ' + Math.round(1200 / dps) + ' s para derrubar'); console.log('       levou ' + ev.filter(m => /dano|hurt|mbate|ferido/.test(m.t)).length + ' avisos de dano');
  const mata = async () => { const q = await pede({ k: 1 }, 'k'); P.x = q.x; P.z = q.z - 1.6; P.y = q.y; await esp(300); ev.length = 0; const a = await pede({ j, p: 1 }, 'p'); srv.send({ hp: 1 }); for(let i = 0; i < 40 && !ev.some(m => m.t === 'chao'); i++){ send({ t: 'mhit', id: q.id, d: 1, k: 'b' }); await esp(150); srv.send({ hp: 1 }); }
    const c = ev.find(m => m.t === 'chao'), g = ev.find(m => m.t === 'prog' && m.ganhou); return { itens: c ? c.l.map(i => i[1] + ' x' + i[2]) : [], xp: g && g.ganhou, a }; };
  const m1 = await mata(), T1 = Date.now(); ok(m1.itens.length >= 6 && m1.itens.some(i => /bau_prime/.test(i)), '1o abate, no chao: ' + m1.itens.join(', ')); ok(m1.xp > 8000, 'XP do abate no Nv 10: ' + m1.xp);
  P.x += 14; await esp(90000); k = await espera(60); const v = (Date.now() - T1) / 1000; ok(k && v > 95 && v < 145, 'voltou em ' + v.toFixed(0) + ' s'); if(k){ const m2 = await mata(); ok(m2.itens.some(i => /bau_prime/.test(i)), '2o abate, no chao: ' + m2.itens.join(', ')); }
  P.x = 1650; P.z = 140; P.y = -51.5; await esp(1500); const n = await pede({ novos: 1 }, 'novos'), q = ['kaboo_orc_fighter', 'kaboo_orc_fighter_lieutenant', 'dryad', 'crimson_spider', 'pincer_spider', 'lirein'].filter(t => n.includes('l2_' + t)); ok(q.length === 6, 'mobs novos no campo: ' + q.join(', '));
  clearInterval(iv); ws.close(); srv.kill(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO PASSOU'); fs.rmSync(DIR, { recursive: true, force: true }); process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('ERRO', e.message); srv.kill(); process.exit(1); });
