/* Teste: Spiritshot no ataque padrao do mago. O dano no mob sobe x1,41 (raiz de 2) e a conjuracao cai para x0,7. node servidor/teste_tiro_mago.js  (porta 8018, ~50 s) */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws');
const PORT = process.env.PORTA || '8018', B = 'http://localhost:' + PORT, DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-tiro-'));
const srv = spawn(process.execPath, [path.join(__dirname, process.env.SRV || 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0', NIVEL_INICIAL: '4' }), stdio: 'ignore' });
const esp = ms => new Promise(r => setTimeout(r, ms)); let falhas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + m); if(!c) falhas++; };
const post = async (u, b, t) => (await fetch(B + u, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, t ? { authorization: 'Bearer ' + t } : {}), body: JSON.stringify(b) })).json();
(async () => {
  await esp(1800); const c = await post('/api/conta/criar', { user: 'tiro' + (Date.now() % 100000), senha: '123456' }), r = await post('/api/personagens', { name: 'Tiro', race: 'magic_f', charType: 'magic_f', classe: 'humanmystic' }, c.token);
  const ws = new WebSocket('ws://localhost:' + PORT + '/ws'), ev = []; let w = null, mobs = [], x, z, tiros = 0; const send = o => ws.send(JSON.stringify(o));
  ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') w = m; else if(m.t === 'ms') mobs = m.m || []; else if(m.t !== 's'){ ev.push(m); if(m.t === 'ss') tiros++; } }); await new Promise(o => ws.on('open', o));
  send({ t: 'join', tk: c.token, cid: r.char.id, mapa: 'cidade' }); for(let k = 0; k < 60 && !w; k++) await esp(50); x = w.eu.x; z = w.eu.z;
  const st = () => send({ t: 'st', x, z, f: 0, h: 145, pm: 145, a: 'idle', g: 0, w: 'humanmystic', ts: 1, y: -54 }), iv = setInterval(st, 100);
  const vai = async (X, Z) => { for(let k = 0; k < 400 && Math.hypot(X - x, Z - z) > .3; k++){ const d = Math.hypot(X - x, Z - z), p = Math.min(d, .6); x += (X - x) / d * p; z += (Z - z) / d * p; await esp(100); } };
  await vai(1507.2, 65.9); await esp(500);
  if(!mobs.length) return ok(false, 'sem mobs por perto'), fim();
  const golpe = async () => { ev.length = 0; const l = mobs.map(m => Array.isArray(m) ? { id: m[0], n: m } : { id: m.id, n: m }); send({ t: 'conj', i: -1, f: 0 }); await esp(T * 1000 + 30); send({ t: 'atk', k: 'b', id: 'sweep', f: 0 }); await esp(150); for(const q of l){ send({ t: 'mhit', id: q.id, d: 1, k: 'b' }); } await esp(250);
    return ev.filter(e => e.t === 'mdan' && !e.c).map(e => [e.id, e.d]); };
  let T = 2; const med = async n => { const o = []; for(let k = 0; k < n; k++) o.push(...await golpe()); return o; }, m = a => a.reduce((s, q) => s + q, 0) / a.length, de = (a, id) => a.filter(q => q[0] === id).map(q => q[1]);      /* compara o mesmo mob: a M.Def muda de um para outro */
  const sem = await med(2); send({ t: 'usar', id: 'spiritshot' }); await esp(300); const lig = ev.some(e => e.t === 'inv' && (e.inv.auto || []).includes('spiritshot')); ok(lig, 'Spiritshot do pacote inicial ligado'); T = 1.4; const com = await med(3), gasto = tiros;      /* conta os disparos: o saldo sobe quando o mob morre e derruba tiro */
  const rz = [...new Set(sem.map(q => q[0]))].filter(id => de(com, id).length && de(sem, id).length).map(id => m(de(com, id)) / m(de(sem, id))), rm = rz.length ? m(rz) : 0;
  ok(Math.abs(rm - 1.414) < .2, `dano no mesmo mob com o tiro: x${rm.toFixed(2)} (${rz.length} mobs comparados)`); ok(gasto >= 3, 'com tiro a magia sai em 1,4 s em vez de 2 s; tiros gastos: ' + gasto);
  clearInterval(iv); ws.close(); fim();
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
function fim(){ srv.kill(); setTimeout(() => { try { fs.rmSync(DIR, { recursive: true }); } catch(e){} console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0); }, 300); }
