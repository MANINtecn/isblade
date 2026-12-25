/* Veneno e marca fixa no servidor (PvP): node servidor/teste_veneno.js  (porta 8013, sem contas; ~20 s) */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws');
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: '8013', AUTH: '0', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'isb-ven-')), IA: '0' }), stdio: 'ignore' });
const esp = ms => new Promise(r => setTimeout(r, ms)), ag = () => performance.now() / 1000; let falhas = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + msg); if(!c) falhas++; };
const entra = nome => new Promise(res => { const ws = new WebSocket('ws://localhost:8013/ws'), b = { ev: [], send: o => ws.send(JSON.stringify(o)) };
  ws.on('open', () => b.send({ t: 'join', nome, raca: 'magic_f', arma: 'humanmystic', pmax: 5000, mapa: 'pvp' }));
  ws.on('message', d => { const m = JSON.parse(d); m.T = ag(); if(m.t === 'w'){ b.w = m; res(b); } else if(m.t !== 's') b.ev.push(m); }); });
const pos = (b, x, z) => b.send({ t: 'st', x, z, f: 0, a: 'idle', g: 0, w: 'humanmystic', ts: 1 });
(async () => {
  const S = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'prototipo', 'data', 'armas', 'humanmystic.json'), 'utf8')).skills, i = S.findIndex(s => s.name === 'Curse: Poison'), AR = S[i].area, tick = Math.round(S[i].niveis[0][1] * AR.cada / AR.dura);
  await esp(1500); const A = await entra('Ana'), B = await entra('Bia'), C = await entra('Caio');
  for(let k = 0; k < 22; k++){ pos(A, -28.4, -56); pos(B, -28.4, -48); pos(C, -28.4, -46.9); await esp(110); } await esp(3000);
  A.send({ t: 'conj', i, f: 0 }); await esp(150); const cj = B.ev.filter(e => e.t === 'conj').pop(); ok(!!cj, 'conjuracao aceita (' + (cj && cj.d) + ' s)');
  const T = cj ? cj.d : 4; for(let k = 0; k < T * 10 - 1; k++){ pos(A, -28.4 + k * .05, -56); await esp(100); }      /* anda enquanto conjura */
  A.send({ t: 'atk', k: 's', i, f: 0, p: 1, x: -28.4, z: -48 }); const t0 = ag(); await esp(700);
  for(let k = 0; k < 15; k++){ pos(B, -28.4, -48); pos(C, -28.4, -46.9); await esp(100); }
  const pc = B.ev.filter(e => e.t === 'poca').pop(); ok(!!pc && pc.r === 4.5 && Math.abs(pc.d - AR.dura) < .3, 'area no chao avisada a todos (raio ' + (pc && pc.r) + ', ' + (pc && pc.d) + ' s)');
  const D = await entra('Dora'); await esp(300); const pd = D.ev.find(e => e.t === 'poca'); ok(!!pd && pd.d < pc.d, 'quem chega depois tambem ve a area (faltam ' + (pd && pd.d) + ' s)');
  for(let k = 0; k < 25; k++){ pos(B, -28.4 + k * .45, -48); pos(C, -28.4, -46.9); await esp(100); } const tSai = ag(); await esp(300);      /* Bia sai andando; Caio fica */
  for(let k = 0; k < 30; k++){ pos(B, -17.6, -48); pos(C, -28.4, -46.9); await esp(100); }
  const h = A.ev.filter(e => e.t === 'hit' && e.T > t0), hb = h.filter(e => e.v === B.w.id), hc = h.filter(e => e.v === C.w.id);
  ok(hb.length >= 4 && hb.length < hc.length, `quem sai para de perder: Bia ${hb.length} batidas, Caio (ficou) ${hc.length}`); ok(!hb.some(e => e.T > tSai + .3), 'nada depois que ela saiu');
  ok(h.length && h.every(e => e.d === tick && e.dot === 1), `${tick} a cada ${AR.cada} s e marcado como dano continuo`); ok(hc.length === AR.dura / AR.cada, `quem fica ate o fim leva ${hc.length} batidas = ${hc.length * tick} (total do L2: ${S[i].niveis[0][1]})`);
  console.log(falhas ? falhas + ' FALHAS' : 'tudo certo'); srv.kill(); process.exit(falhas ? 1 : 0);
})();
