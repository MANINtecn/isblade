/* Roubo de vida (morceguinho vai, bate e volta) em PvP: node servidor/teste_roubo.js  (porta 8014, sem contas; ~45 s) */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws');
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: '8014', AUTH: '0', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'isb-rou-')), IA: '0' }), stdio: 'ignore' });
const esp = ms => new Promise(r => setTimeout(r, ms)), ag = () => performance.now() / 1000; let falhas = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + msg); if(!c) falhas++; };
const entra = nome => new Promise(res => { const ws = new WebSocket('ws://localhost:8014/ws'), b = { ev: [], send: o => ws.send(JSON.stringify(o)) };
  ws.on('open', () => b.send({ t: 'join', nome, raca: 'magic_f', arma: 'humanmystic', pmax: 5000, mapa: 'pvp' }));
  ws.on('message', d => { const m = JSON.parse(d); m.T = ag(); if(m.t === 'w'){ b.w = m; res(b); } else if(m.t !== 's') b.ev.push(m); }); });
const pos = (b, x, z) => b.send({ t: 'st', x, z, f: b.f || 0, a: 'idle', g: 0, w: 'humanmystic', ts: 1 });
(async () => {
  const sk = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'prototipo', 'data', 'armas', 'humanmystic.json'), 'utf8')).skills, i = sk.findIndex(s => s.name === 'Vampiric Touch'), parte = sk[i].roubo;
  await esp(1500); const A = await entra('Ana'), B = await entra('Bia'); B.f = Math.PI; let ax = -28.4, bx = -28.4;
  const segue = async s => { for(let k = 0; k < s * 10; k++){ pos(A, ax, -56); pos(B, bx, -48); await esp(100); } };
  const lanca = async (X, foge) => { const c0 = ag(); X.send({ t: 'conj', i, f: X.f || 0 }); await segue(.2); const cj = A.ev.concat(B.ev).filter(e => e.t === 'conj' && e.T > c0).pop(); await segue((cj ? cj.d : 4) - .2); const t0 = ag(); X.send({ t: 'atk', k: 's', i, f: X.f || 0, p: 1 }); if(foge) for(let k = 0; k < 20; k++){ ax -= .3; await segue(.1); } else await segue(2); return t0; };
  await segue(5);
  let t0 = await lanca(B); const h1 = A.ev.filter(e => e.t === 'hit' && e.v === A.w.id && e.T > t0).pop(); ok(!!h1, 'Bia acertou a Ana (vida ' + (h1 && h1.hp) + ')');
  t0 = await lanca(A, true); const h2 = B.ev.filter(e => e.t === 'hit' && e.v === B.w.id && e.T > t0).pop(), dr = B.ev.filter(e => e.t === 'dreno' && e.T > t0).pop(), cu = B.ev.filter(e => e.t === 'cura' && e.dr && e.T > t0).pop();
  const tirou = h2 ? 5000 - h2.hp : 0, antesCp = h2 && h2.cpm ? 'o CP segurou ' + (h2.d - tirou) : 'sem CP';
  ok(!!h2 && h2.d > 0, 'Ana acertou a Bia: ' + (h2 && h2.d) + ' (' + antesCp + ')');
  if(tirou > 0){ ok(!!dr && dr.q === Math.round(Math.min(tirou, h2.d) * parte) && dr.v === A.w.id, `volta ${dr && dr.q} de vida = ${parte * 100}% do que tirou`); ok(!!cu && cu.v === A.w.id && cu.T - dr.T >= dr.d - .08, 'a vida entra so quando chega (' + (cu && dr && (cu.T - dr.T).toFixed(2)) + ' s), com a Ana correndo'); ok(!!cu && !!h1 && cu.hp >= Math.min(5000, h1.hp + dr.q), 'vida da Ana subiu para ' + (cu && cu.hp)); }
  else ok(!dr, 'o CP segurou tudo: nada volta (como no L2)');
  bx = -14; await segue(12); t0 = await lanca(A); ok(!B.ev.some(e => (e.t === 'dreno' || e.t === 'hit') && e.T > t0), 'errou: nao volta nada');
  console.log(falhas ? falhas + ' FALHAS' : 'tudo certo'); srv.kill(); process.exit(falhas ? 1 : 0);
})();
