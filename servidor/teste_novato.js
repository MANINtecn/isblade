/* [01/01/2027] Newbie Guide: recusa por nivel, buffs do aCis para guerreiro e mago, Life Cubic curando; e a regulagem do alcance pelo painel (rates). node servidor/teste_novato.js (porta 8071, ~25 s) */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws'), cr = require('crypto'), PORT = '8071', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-nov-'));
let falhas = 0; const ok = (c, t) => { console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; }, esp = ms => new Promise(r => setTimeout(r, ms));
/* 1) tabela do aCis */
const N = require('./novato.js'), ids = (m, l) => N.tabela(m, l).map(b => b[0]).join();
ok(ids(0, 7) === '' && ids(0, 8) === '4322' && ids(0, 16) === '4322,4323,4324,4325,4326,4327,4338' && ids(0, 24) === '4322', 'guerreiro: niveis 7, 8, 16 e 24');
ok(ids(1, 16) === '4322,4323,4328,4329,4330,4331,4338' && ids(1, 20) === '4322,4323,4328,4329,4330', 'mago: niveis 16 e 20');
/* 2) alcance */
const Alc = require('../prototipo/js/alcance_l2.js'), perto = (a, b) => Math.abs(a - b) < .01;
const ler = id => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'prototipo', 'data', 'armas', id + '.json'), 'utf8')), nome = (j, n) => j.skills.find(s => s.name === n);
const hm = ler('humanmystic'), sg = ler('sagittarius'), am = ler('archmage'); [hm, sg, am].forEach(Alc.classe);
ok(perto(Alc.arco(), 25) && perto(hm.basico.range, 30) && perto(hm.basico.proj.speed, 30), 'arco 25 m; Wind Strike 30 m no mesmo tempo de voo');
ok(sg.skills.filter(s => s.l2 && /BOW/.test(String(s.l2.armas || ''))).every(s => !s.l2.castRange || perto(s.range, s.l2.castRange * .05)), 'skills de arco no castRange do L2');
ok(am.skills.filter(s => s.l2 && s.l2.castRange >= 150 && Alc.grupo({ l2: s.l2, range: s.l2.castRange * .03 }) && s.proj).every(s => perto(s.range, s.l2.castRange * .05)), 'projeteis do Archmage no castRange do L2');
Alc.cfg([50, 80]); ok(perto(Alc.arco(), 12.5) && perto(hm.basico.range, 24), 'regulagem 50% / 80%'); Alc.cfg([100, 100]); ok(perto(hm.basico.range, 30), 'volta ao original');
/* 3) no servidor */
const R = [['l2fighter', 5], ['l2fighter', 16], ['l2mystic', 16], ['humanwizard', 30]], TK = R.map(() => cr.randomBytes(32).toString('hex')), contas = {};
R.forEach(([cl, lv], i) => { contas['n' + i] = { user: 'n' + i, tokens: [{ h: cr.createHash('sha256').update(TK[i]).digest('hex'), t: Date.now() }], dados: { rev: 1, chaves: {} }, pers: [{ id: 'charn' + i, name: 'Novato' + i, race: 'human', charType: 'human_m_fighter', classe: cl, level: lv, criado: 1 }] }; });
fs.writeFileSync(path.join(DIR, 'contas.json'), JSON.stringify({ contas, meta: { resets: [require('./reset_personagens.json').id] } }));
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0' }), stdio: ['ignore', 'ignore', 'inherit'] });
const L = require('./admin.js').novatoDion();
async function um(i){
  const [cl, lv] = R[i], ws = new WebSocket('ws://localhost:' + PORT + '/ws'), send = o => ws.send(JSON.stringify(o)), B = []; let w = null, resp = null, cubo = null, prog = null;
  ws.on('message', s => { const m = JSON.parse(s); if(m.t === 'w') w = m; else if(m.t === 'novato') resp = m.m; else if(m.t === 'sup' && m.k === 'buffl2' && w && (m.l || []).includes(w.id)) B.push(m); else if(m.t === 'pet' && m.k === 'cubo') cubo = m; else if(m.t === 'prog') prog = m; });
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  send({ t: 'join', mapa: 'cidade', nome: 'Novato' + i, tk: TK[i], cid: 'charn' + i, raca: 'human_fighter', arma: cl, pmax: 100, x: L.x + 2, z: L.z + 2, y: L.y }); await esp(1500);
  if(!w) return ok(false, cl + ' entrou'); ok(w.alc && w.alc[0] === 100 && w.alc[1] === 100, cl + ' recebeu o alcance na entrada');
  send({ t: 'novato' }); await esp(3500); const n = B.map(b => b.id).join();
  if(lv < 8) ok(/nível 8/.test(resp) && !B.length, 'Nv 5: volte no nivel 8'); else if(lv > 24) ok(/nível 24/.test(resp) && !B.length, 'Nv 30: so novato');
  else ok(resp === '' && n === ids(cl === 'l2mystic', lv).replace(',4338', '') && B.every(b => b.dur === 3600) && cubo && cubo.cid === 3, `${cl} Nv ${lv}: ${n} + ${cubo && cubo.n}`);
  ws.close();
}
(async () => {
  for(let k = 0; k < 40; k++){ await esp(400); const u = await fetch('http://localhost:' + PORT + '/status').then(r => r.ok, () => false); if(u) break; }
  try { await Promise.all(R.map((_, i) => um(i))); } catch(e){ ok(false, e.message); }
  srv.kill(); await esp(300); try { fs.rmSync(DIR, { recursive: true, force: true }); } catch(e){} console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO'); process.exit(falhas ? 1 : 0);
})();
