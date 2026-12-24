/* Drenos de cadaver (Corpse Life Drain, Life Scavenge) e corpo do Necromancer: node servidor/teste_corpo.js  (porta 8016, sem contas; ~40 s)
   Mata um mob de Dion a tiros e confere: sem corpo nao sai, vida fixa do nivel, entra quando chega, corpo usado some e nao serve de novo, corpo velho nao serve. */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws');
const PORTA = '8016', dir = path.join(__dirname, '..', 'prototipo', 'data', 'armas');
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: PORTA, AUTH: '0', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'isb-cor-')), IA: '0' }), stdio: ['ignore', 'ignore', 'inherit'] });
const esp = ms => new Promise(r => setTimeout(r, ms)), ag = () => performance.now() / 1000; let falhas = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + msg); if(!c) falhas++; };
const ler = a => JSON.parse(fs.readFileSync(path.join(dir, a + '.json'), 'utf8')).skills, D = {}; for(const a of ['necromancer', 'darkavenger']) D[a] = ler(a);
const entra = (nome, arma) => new Promise(res => { const ws = new WebSocket('ws://localhost:' + PORTA + '/ws'), b = { arma, ev: [], mobs: [], x: 0, z: 0, hp: 200, send: o => ws.send(JSON.stringify(o)) };
  ws.on('open', () => b.send({ t: 'join', nome, raca: 'magic_f', arma, pmax: 5000, mapa: 'cidade' }));
  ws.on('message', d => { const m = JSON.parse(d); m.T = ag(); if(m.t === 'w'){ b.w = m; b.x = m.eu.x; b.z = m.eu.z; b.iv = setInterval(() => b.send({ t: 'st', x: b.x, z: b.z, f: 0, h: b.hp, pm: 5000, a: 'idle', g: 0, w: arma, ts: 1, y: -54 }), 100); res(b); } else if(m.t === 'ms') b.mobs = m.m || []; else if(m.t !== 's') b.ev.push(m); }); });
const vai = async (b, X, Z) => { for(let k = 0; k < 900 && Math.hypot(X - b.x, Z - b.z) > .3; k++){ const d = Math.hypot(X - b.x, Z - b.z), p = Math.min(d, 1.7); b.x += (X - b.x) / d * p; b.z += (Z - b.z) / d * p; await esp(100); } };
const dist = (b, m) => Math.hypot(m[2] - b.x, m[3] - b.z), mob = (b, id) => b.mobs.find(m => m[0] === id);
const mata = async (b, id) => { for(let k = 0; k < 80; k++){ const m = mob(b, id); if(!m) return false; if(m[9]) return true; b.send({ t: 'mhit', id, d: 9999, k: 'b' }); await esp(90); } return false; };
const alvo = b => b.mobs.filter(m => !m[9]).sort((p, q) => dist(b, p) - dist(b, q))[0];
const caca = async b => { const m = alvo(b); if(!m) return 0; const d = dist(b, m); if(d > 7) await vai(b, m[2] + (b.x - m[2]) / d * 5, m[3] + (b.z - m[3]) / d * 5); return await mata(b, m[0]) ? m[0] : 0; };
const usa = async (b, nome, co) => { const i = D[b.arma].findIndex(s => s.name === nome), t0 = ag(); if(D[b.arma][i].fx === 'conjura' && b.arma === 'necromancer'){ b.send({ t: 'conj', i, f: 0, co }); await esp(1500); } b.send({ t: 'atk', k: 's', i, f: 0, p: 1, co }); await esp(1500); return { dr: b.ev.find(e => e.t === 'dreno' && e.T > t0), cu: b.ev.find(e => e.t === 'cura' && e.dr && e.T > t0), falha: b.ev.find(e => e.t === 'skfalha' && e.T > t0), inv: b.ev.find(e => e.t === 'sup' && e.k === 'invoca' && e.T > t0) }; };
(async () => {
  await esp(1500); const [A, B] = await Promise.all([entra('Ana', 'necromancer'), entra('Bia', 'darkavenger')]);
  let r = await usa(A, 'Corpse Life Drain', 0); ok(r.falha && r.falha.m === 'corpo' && !r.dr, 'sem corpo: nao sai');
  await Promise.all([vai(A, 1507.2, 65.9), vai(B, 1500, 62)]); await esp(400); ok(A.mobs.length > 0, 'chegou nos mobs (' + A.mobs.length + ')');
  const tab = (a, n) => D[a].find(s => s.name === n).l2.curaNiveis[0][1];
  let id = await caca(A); ok(id, 'matou o mob'); r = await usa(A, 'Corpse Life Drain', id); const q1 = tab('necromancer', 'Corpse Life Drain');
  ok(r.dr && r.dr.q === q1 && r.dr.c === id && r.dr.i === 1151, `Corpse Life Drain: ${r.dr && r.dr.q} de vida (L2: ${q1})`); ok(r.dr && mob(A, id) === undefined, 'o corpo usado some'); ok(r.dr && r.dr.d >= .8, 'o morcego leva ' + (r.dr && r.dr.d) + ' s para voltar');
  r = await usa(A, 'Corpse Life Drain', id); ok(!r.dr, 'o mesmo corpo nao serve de novo');
  id = await caca(B); ok(id, 'Bia matou um mob'); r = await usa(B, 'Life Scavenge', id); const q2 = tab('darkavenger', 'Life Scavenge'); ok(r.dr && r.dr.q === q2 && r.dr.i === 46, `Life Scavenge: ${r.dr && r.dr.q} de vida (L2: ${q2})`);
  A.x += .1; id = await caca(A); r = id ? await usa(A, 'Summon Reanimated Man', id) : {}; ok(r.inv && r.inv.c, 'Necromancer: o corpo usado na invocacao tambem some');
  await esp(16500); const C = await Promise.all([1]).then(() => A); id = await caca(C); await esp(3800); r = await usa(C, 'Corpse Life Drain', id); ok(id && r.falha && !r.dr, 'corpo com mais de 3,5 s: nao serve');
  console.log(falhas ? falhas + ' FALHAS' : 'tudo certo'); srv.kill(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHA', e); srv.kill(); process.exit(1); });
