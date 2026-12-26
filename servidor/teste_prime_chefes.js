/* PRIME DE DION: os chefes de verdade num servidor (porta 8042), um jogador em cada um ao mesmo tempo. Confere lacaios, skills nativas usadas, controle de 2 s, puxao da Orfen, teleporte e fuga do Zaken,
   Core parado, skills do Baium presas a vida (Baium.java) e o dano. Uso: node servidor/teste_prime_chefes.js */
'use strict';
const IDS = ['orfen', 'core', 'zaken', 'gordon', 'angel_priest', 'baium'];
if(process.env.PRIME_ESPIA){
  const M = require('./mobs_mundo'), P = M.Mundo.prototype, tk = P.tick, js = new Map(); P.tick = function(t, dt, L){ for(const J of L) if(J.ws) js.set(J.id, J); return tk.call(this, t, dt, L); }; const Pr = require('./prime');
  process.on('message', m => {
    if(m.nv) for(const J of js.values()){ J.pers.level = 80; J._st = null; }
    if(m.cmd) process.send({ cmd: Pr.comando(...m.cmd) });
    if(m.ve){ const o = {}; for(const id of IDS){ const k = Pr._mobs.get(id); if(k) o[id] = { id: k.m.id, x: k.m.x, z: k.m.z, y: k.m.y, hx: k.m.hx, hz: k.m.hz, hp: k.m.hp, max: k.m.max, buff: k.m.bL2 ? Object.keys(k.m.bL2) : [], g: k.guardas.filter(g => g.m).map(g => g.m.tipo) }; } process.send({ ve: o }); }
    if(m.semLacaio) for(const [, k] of Pr._mobs) for(const g of k.guardas) if(g.m) g.m.pausaAte = 1e12;
    if(m.vida) for(const [, k] of Pr._mobs) k.m.hp = k.m.max * m.vida;
    if(m.solta) for(const [, k] of Pr._mobs){ k.m.habT = 0; k.m.hbT = 0; if(k.m.hcd) for(const q in k.m.hcd) k.m.hcd[q] = Math.min(k.m.hcd[q], 0); k.m.mp = k.m.mpMax; }
    if(m.tp) for(const [i, x, z, y, longe] of m.tp){ const J = js.get(i); if(J){ J.x = x; J.z = z; J.y = y; J.hp = J.pmax = 900000; J.morto = false; J.ccAte = 0; J.imune = 0; } }
    if(m.onde) process.send({ onde: Object.fromEntries([...js].map(([i, J]) => [i, { x: J.x, z: J.z, mp: J.mp }])) }); });
  return;
}
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws'), cr = require('crypto');
let falhas = 0; const ok = (c, t) => { console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; }, esp = ms => new Promise(r => setTimeout(r, ms));
const S = require('../prototipo/data/skills_mobs.json').skills, PORT = '8042', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-primec-')), TK = {}, contas = {};
for(const n of IDS.map(i => 'J' + i.replace('_', ''))){ TK[n] = cr.randomBytes(32).toString('hex'); contas[n.toLowerCase()] = { tokens: [{ h: cr.createHash('sha256').update(TK[n]).digest('hex'), t: Date.now() }], dados: { rev: 1, chaves: {} }, pers: [{ id: 'char_' + n.toLowerCase(), name: n, race: 'human_fighter', charType: 'human_fighter', set: 'starter', weapon: 'sword', classe: 'humanfighter', level: 80, xp: 0 }] }; }
fs.writeFileSync(path.join(DIR, 'contas.json'), JSON.stringify({ contas, meta: { resets: [require('./reset_personagens.json').id] } }));
const srv = spawn(process.execPath, ['-r', __filename, path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0', PRIME_ESPIA: '1' }), stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
const caixa = []; srv.on('message', m => caixa.push(m)); const pede = async (o, k) => { caixa.length = 0; srv.send(o); for(let i = 0; i < 60; i++){ const m = caixa.find(q => k in q); if(m) return m[k]; await esp(30); } return null; };
async function entra(nome){ const ws = new WebSocket('ws://localhost:' + PORT + '/ws'), J = { nome, ev: [], send: o => ws.readyState === 1 && ws.send(JSON.stringify(o)) };
  ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') J.w = m; else if(!['s', 'ms', 'mor', 'pets'].includes(m.t)){ if(m.t === 'cc' && m.k === 'leva' && m.v === J.id){ J.x = m.x; J.z = m.z; J.y = m.y; } J.ev.push(m); } }); await new Promise((o, e) => { ws.on('open', o); ws.on('error', e); });
  J.send({ t: 'join', tk: TK[nome], cid: 'char_' + nome.toLowerCase(), nome, raca: 'human_m', arma: 'humanfighter', pmax: 9000, mapa: 'cidade' }); for(let k = 0; k < 80 && !J.w; k++) await esp(50); J.id = J.w.eu.id || J.w.id; J.x = J.w.eu.x; J.z = J.w.eu.z; J.y = 0;
  J.iv = setInterval(() => J.send({ t: 'st', x: J.x, z: J.z, f: 0, h: 900000, pm: 900000, a: 'idle', g: 0, w: 'humanfighter', ts: 1, y: J.y }), 100); return J; }
(async () => {
  await esp(5000); const js = await Promise.all(IDS.map(i => entra('J' + i.replace('_', '')))); await esp(400); srv.send({ nv: 1 });
  for(const i of IDS) ok(/no mapa/.test(await pede({ cmd: [i] }, 'cmd')), i + ' chamado'); await esp(2500); let b = await pede({ ve: 1 }, 've');
  const N = { orfen: 4, core: 8, zaken: 6, gordon: 0, angel_priest: 0, baium: 0 }; for(const i of IDS) ok(b[i] && b[i].g.length === N[i], i + ' no mapa com ' + N[i] + ' lacaios, vida ' + (b[i] && b[i].max));
  srv.send({ semLacaio: 1 }); const vistas = IDS.map(() => ({})), ini = IDS.map(i => [b[i].hx, b[i].hz]);
  let volta = 0; const poe = d => { srv.send({ tp: js.map((J, n) => { if(n === 2){ const nc = J.ev.filter(e => e.t === 'mhab' && e.f === 0 && /^421[67]-/.test(e.k)).length; if(nc > (J.nc || 0)) J.quieto = Date.now() + 3400; J.nc = nc; if(Date.now() < (J.quieto || 0)) return [J.id, J.x, J.z, J.y]; }      /* Zaken joga longe em 2,9 s: o alvo fica na marca */ const q = b[IDS[n]], a = n ? n + Math.random() * 6 : 1, dd = !n ? (volta++ % 14 < 7 ? 3.6 : 13) : d < 5 && n === 2 ? 2.8 : d;      /* Orfen conjura 3,6-4 s: o alvo dela fica parado */ J.x = q.x + Math.sin(a) * dd; J.z = q.z + Math.cos(a) * dd; J.y = q.y; return [J.id, J.x, J.z, J.y]; }) }); };
  const anota = f => js.forEach((J, n) => { for(const e of J.ev) if(e.t === 'mhab' && e.f === 0 && e.id === b[IDS[n]].id) (vistas[n][e.k] = vistas[n][e.k] || {})[f] = 1; });
  for(const [vida, seg] of [[1, 15], [.7, 13], [.4, 17]]){ js.forEach(J => { J.todos = (J.todos || []).concat(J.ev); J.ev = []; }); srv.send({ vida });
    for(let k = 0; k < seg; k++){ b = await pede({ ve: 1 }, 've'); poe(k % 3 === 2 ? 13 : 3.6); if(k % 4 === 0) srv.send({ solta: 1 }); await esp(1000); } anota(vida); }
  js.forEach(J => { J.todos = J.todos.concat(J.ev); }); const tem = (n, k, f) => vistas[n][k] && (f === undefined || vistas[n][k][f]), cc = (n, k) => js[n].todos.some(e => e.t === 'cc' && e.k === k && e.v === js[n].id);
  IDS.forEach((i, n) => console.log(i, Object.entries(vistas[n]).map(([k, f]) => S[k].nome + ' @' + Object.keys(f)).join(' | '), '| dano max', Math.max(0, ...js[n].todos.filter(e => e.t === 'mdmg' && e.de === b[i].id).map(e => e.dmg))));
  ok(tem(0, '4063-1') || tem(0, '4064-1'), 'Orfen usa Paralysis'); ok(cc(0, 'stun'), 'Orfen paralisa'); ok(!tem(0, '4064-1') || cc(0, 'leva'), 'Orfen puxa quem esta longe'); ok(js[0].todos.some(e => e.t === 'chat' && e.n === 'Orfen'), 'e fala'); ok(js[0].todos.filter(e => e.t === 'cc' && e.s).every(e => e.s <= 2), 'controle de no maximo 2 s');
  ok(!Object.keys(vistas[1]).length && js[1].todos.some(e => e.t === 'mtele' && e.id === b.core.id), 'Core so ataca comum'); ok(Math.hypot(b.core.x - ini[1][0], b.core.z - ini[1][1]) < .01, 'Core nao sai do lugar');
  ok(tem(2, '4220-1') || tem(2, '4221-1'), 'Zaken usa as espadas'); ok(js[2].todos.some(e => e.t === 'mhab' && e.f === 4), 'Zaken some e aparece ao perder 25%'); ok(['4216-1', '4217-1', '4218-1', '4219-1'].some(k => tem(2, k)), 'Zaken usa magia'); ok(!(tem(2, '4216-1') && tem(2, '4217-1')) || cc(2, 'leva'), 'Zaken joga longe');
  ok(tem(3, '4726-11') || tem(3, '4733-11'), 'Gordon usa Shock / Mortal Blow'); ok(b.gordon.buff.includes('pd_up') || !tem(3, '4174-11'), 'Gordon se protege'); ok(tem(4, '4132-1'), 'anjo bate a lanca no chao');
  ok(tem(5, '4128-1') || tem(5, '4129-1'), 'Baium usa vento / terremoto'); ok(!tem(5, '4131-1', 1) && !tem(5, '4130-1', 1) && !tem(5, '4130-1', .7), 'Baium: Stun so abaixo de 75%, raio so abaixo de 50%'); ok(tem(5, '4130-1', .4) || tem(5, '4131-1'), 'Baium usa as skills de vida baixa');
})().catch(e => { falhas++; console.log('ERRO', e); }).finally(() => { console.log(falhas ? falhas + ' FALHAS' : 'TUDO PASSOU'); srv.kill(); process.exit(falhas ? 1 : 0); });
