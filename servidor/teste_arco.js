/* [arqueiros 29/12/2026] Arco do L2 nas tres racas: ritmo com a recarga do arco (aCis: 500000 / vel + recarga x 345 / vel), uma flecha por tiro, alcance com Long Shot + Archery, precisao do arco,
   gasto de MP por flecha, e cada skill de arco aceita, com alcance e segundo efeito. node servidor/teste_arco.js (porta 8053, ~35 s) */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws'), cr = require('crypto'), PORT = '8053', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-arco-'));
const R = [['human_fighter', 'sagittarius'], ['elf_fighter', 'moonlightsentinel'], ['darkelf_fighter', 'ghostsentinel']], TK = R.map(() => cr.randomBytes(32).toString('hex')), contas = {};
const item = (u, b) => ({ uid: u, base: b, rar: 'normal', aff: [], up: 0 });
R.forEach(([raca, cl], i) => { contas['a' + i] = { user: 'a' + i, tokens: [{ h: cr.createHash('sha256').update(TK[i]).digest('hex'), t: Date.now() }], dados: { rev: 1, chaves: {} }, pers: [{ id: 'char_a' + i, name: 'arq' + i, race: raca, charType: raca, set: 'starter', weapon: cl, classe: cl, level: 80, xp: 0, inv: { items: [item('w1', 'l2_7577')], equip: { weapon: 'w1' }, consum: { flecha_s: 5000 }, adena: 0 } }] }; });
fs.writeFileSync(path.join(DIR, 'contas.json'), JSON.stringify({ contas, meta: { resets: [require('./reset_personagens.json').id] } }));
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0', MP_CONGELADO: '0' }), stdio: ['ignore', 'ignore', 'inherit'] });
const esp = ms => new Promise(r => setTimeout(r, ms)); let falhas = 0; const ok = (c, t) => { console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; };
async function um(i){
  const [raca, cl] = R[i], ws = new WebSocket('ws://localhost:' + PORT + '/ws'), send = o => ws.readyState === 1 && ws.send(JSON.stringify(o)); let w = null, nat = null, fl = 0, fal = [], mp = null, gasto = 0;
  ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') w = m; if(m.nat) nat = m.nat; if(m.p && m.p.nat) nat = m.p.nat; if(m.t === 'ss' && /flecha/.test(m.id)) fl++; if(m.t === 'mp'){ if(mp && nat && mp.v - m.v >= nat.fmp - 1) gasto++; mp = m; } if(m.t === 'skfalha') fal.push(m); });
  await new Promise(r => ws.on('open', r)); send({ t: 'join', tk: TK[i], cid: 'char_a' + i, nome: 'arq' + i, raca, arma: cl, pmax: 9000, mapa: 'cidade' }); for(let k = 0; k < 80 && !(w && nat); k++) await esp(50);
  if(!w || !nat) return ok(false, cl + ' entrou'); const x = w.eu.x, z = w.eu.z; setInterval(() => send({ t: 'st', x, z, f: 0, h: 9000, pm: 9000, a: 'idle', g: 0, w: cl, ts: 1, y: -51 }), 100); await esp(500);
  ok(nat.arc === 15, cl + ' alcance +500 (Long Shot 400 + Archery 100): +' + nat.arc + ' m'); ok(nat.frec === 1500 && nat.fmp > 0, `${cl} arco: recarga ${nat.frec} ms, ${nat.fmp} MP por flecha, precisao ${nat.acc}, Atk. Spd. ${nat.spd}`);
  const I = (500 + 1500 * .345) / nat.spd, SEG = 14; fl = gasto = 0; const t0 = Date.now(); while(Date.now() - t0 < SEG * 1000){ send({ t: 'atk', k: 'b', id: 'sweep', f: 0 }); await esp(80); }
  const esperado = Math.min(SEG / I, 1e9); ok(Math.abs(fl - esperado) <= 1.6, `${cl} em ${SEG} s: ${fl} flechas (L2: ${esperado.toFixed(1)}, uma a cada ${I.toFixed(2)} s; antes seria ${(SEG * nat.spd / 500).toFixed(1)})`); ok(Math.abs(gasto - fl) <= 1, `${cl} gastou MP em ${gasto} de ${fl} flechas`);
  const SK = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'prototipo', 'data', 'armas', cl + '.json'), 'utf8')).skills; let ruins = []; fal = [];
  for(let k = 0; k < SK.length; k++){ const s = SK[k]; if(s.pronta === false || (s.l2.armas || []).length && !s.l2.armas.includes('BOW')) continue; fal.length = 0; const m0 = mp && mp.v; send({ t: 'atk', k: 's', i: k, f: 0, x: x, z: z + 6, p: 1 }); await esp(160); if(fal.length) ruins.push(s.name + ':' + (fal[0].m || '')); }
  ok(!ruins.filter(q => !/hpcusto|alvo|grupo|mestre/.test(q)).length, `${cl} skills recusadas (sem alvo, sem grupo ou Skill Mastery = normal): ${ruins.join(', ') || 'nenhuma'}`); ws.close();
}
(async () => { await esp(2500); await Promise.all(R.map((_, i) => um(i))); })().catch(e => ok(false, e.stack)).finally(() => { srv.kill(); process.exit(falhas ? 1 : 0); });
