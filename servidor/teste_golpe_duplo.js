/* [29/12/2026] Golpe duplo: o ataque padrao sai em duas metades no mesmo intervalo do L2. Confere que o dano por segundo e o mesmo do golpe inteiro, que mandar mais rapido nao rende mais e que o par gasta UM soulshot.
   node servidor/teste_golpe_duplo.js (porta 8052, ~40 s) */
'use strict';
if(process.env.GD_ESPIA){
  const P = require('./mobs_mundo').Mundo.prototype, hit = P.hit, Inv = require('./inventario'), js = new Set();
  P.hit = function(J, id, d, t, n){ const m = this.mobs.get(id); if(m && !m.morto) m.hp = m.max = 9e6; const h = m ? m.hp : 0, r = hit.call(this, J, id, d, t, n); if(m) process.send({ q: h - m.hp }); if(J.ws) js.add(J); return r; };
  Inv.tiro = function(){ process.send({ ss: 1 }); return null; };
  setInterval(() => { for(const J of js) J.hp = J.pmax; }, 50); return;
}
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws'), cr = require('crypto'), PORT = '8052', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-gd-')), TK = cr.randomBytes(32).toString('hex');
fs.writeFileSync(path.join(DIR, 'contas.json'), JSON.stringify({ contas: { a: { user: 'a', tokens: [{ h: cr.createHash('sha256').update(TK).digest('hex'), t: Date.now() }], dados: { rev: 1, chaves: {} }, pers: [{ id: 'char_a', name: 'a', race: 'human_fighter', charType: 'human_fighter', set: 'starter', weapon: 'sword', classe: 'warrior', level: 60, xp: 0 }] } }, meta: { resets: [require('./reset_personagens.json').id] } }));
const srv = spawn(process.execPath, ['-r', __filename, path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0', GD_ESPIA: '1' }), stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
const esp = ms => new Promise(r => setTimeout(r, ms)); let soma = 0, n = 0, ss = 0, falhas = 0; srv.on('message', m => { if(m.ss) ss++; else if(m.q > 0){ soma += m.q; n++; } });
const ok = (c, t) => { console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; };
(async () => {
  await esp(2500); const ws = new WebSocket('ws://localhost:' + PORT + '/ws'); let w = null, mobs = [], x, z; const send = o => ws.readyState === 1 && ws.send(JSON.stringify(o));
  ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') w = m; else if(m.t === 'ms') mobs = m.m || []; }); await new Promise(r => ws.on('open', r));
  send({ t: 'join', tk: TK, cid: 'char_a', nome: 'a', raca: 'human_fighter', arma: 'warrior', pmax: 9000, mapa: 'cidade' }); for(let k = 0; k < 60 && !w; k++) await esp(50); x = w.eu.x; z = w.eu.z;
  setInterval(() => send({ t: 'st', x, z, f: 0, h: 9000, pm: 9000, a: 'idle', g: 0, w: 'warrior', ts: 1, y: -51 }), 100);
  for(let k = 0; k < 400 && Math.hypot(1509 - x, 143 - z) > .3; k++){ const d = Math.hypot(1509 - x, 143 - z), p = Math.min(d, .9); x += (1509 - x) / d * p; z += (143 - z) / d * p; await esp(45); }
  let q; for(let k = 0; k < 100 && !(q = mobs.filter(m => !m[9] && Math.hypot(m[2] - x, m[3] - z) < 17)[0]); k++) await esp(100); if(!q) return ok(false, 'sem mob perto');
  const fase = async h => { await esp(2500); soma = n = ss = 0; const t0 = Date.now(); while(Date.now() - t0 < 16000){ send({ t: 'atk', k: 'b', id: 'sweep', f: 0, h }); send({ t: 'mhit', id: q[0], d: 20, k: 'b', h }); await esp(110); } await esp(200); return { soma, n, ss }; };
  const a = await fase(undefined), b = await fase(1); console.log('inteiro', a, 'metades', b);
  ok(b.n >= a.n * 1.7 && b.n <= a.n * 2.2, `o dobro de golpes (${a.n} -> ${b.n})`); ok(Math.abs(b.soma / a.soma - 1) < .25, `mesmo dano em 16 s (${a.soma} -> ${b.soma})`); ok(Math.abs(b.ss - a.ss) <= 2, `mesmos soulshots (${a.ss} -> ${b.ss})`);
})().catch(e => ok(false, e.stack)).finally(() => { srv.kill(); process.exit(falhas ? 1 : 0); });
