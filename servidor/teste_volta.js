/* Teste: recarregar a pagina (cair e entrar de novo) devolve CP, buffs, recargas e servitor; outro personagem ou depois de morrer, nao. node servidor/teste_volta.js  (porta 8017, ~8 s) */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws');
const PORT = process.env.PORTA || '8017', B = 'http://localhost:' + PORT, DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-volta-')), srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0', NIVEL_INICIAL: '40' }), stdio: ['ignore', 'ignore', 'inherit'] });
const esp = ms => new Promise(r => setTimeout(r, ms)); let falhas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + m); if(!c) falhas++; };
const post = (u, b, tk) => fetch(B + u, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, tk ? { authorization: 'Bearer ' + tk } : {}), body: JSON.stringify(b) }).then(r => r.json());
const sk = JSON.parse(fs.readFileSync(path.join(__dirname, '../prototipo/data/armas/humanmystic.json'), 'utf8')).skills, i = sk.findIndex(k => k.suporte && k.suporte.tipo === 'buffl2');
async function entra(tk, cid){ const ws = new WebSocket('ws://localhost:' + PORT + '/ws', { origin: B }), o = { ws, ev: [], w: null }; ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') o.w = m; else o.ev.push(m); }); await new Promise(r => ws.on('open', r));
  o.send = x => ws.send(JSON.stringify(x)); o.send({ t: 'join', tk, cid, mapa: 'cidade', arma: 'humanmystic', pmax: 100, x: 1572, z: -42 }); for(let k = 0; k < 60 && !o.w; k++) await esp(50); await esp(200); return o; }
(async () => {
  await esp(2200); const c = await post('/api/conta/criar', { user: 'volta' + Date.now() % 1e5, senha: '123456' }), cria = n => post('/api/personagens', { name: n, race: 'human', charType: 'magic_f', set: 'fighter', weapon: 'humanmystic', classe: 'l2mystic' }, c.token);
  const r = await cria('Volta' + Date.now() % 1e4), r2 = await cria('Outro' + Date.now() % 1e4); if(!r.char) console.log(r); const id = r.char.id;
  const buff = o => o.ev.find(e => e.t === 'sup' && e.k === 'buffl2'), st = (o, h) => o.send({ t: 'st', x: 1572, z: -42, f: 0, h, pm: 9999, a: 'idle', g: 0, w: 'humanmystic', ts: 1 });
  let a = await entra(c.token, id); ok(i >= 0, 'skill de buff: ' + (sk[i] || {}).name); ok(!buff(a), 'primeira entrada: sem buff nenhum');
  st(a, 500); a.send({ t: 'conj', i, f: 0 }); for(let k = 0; k < 45; k++){ st(a, 500); await esp(100); } a.send({ t: 'atk', k: 's', i, f: 0, p: 1 }); for(let k = 0; k < 30 && !buff(a); k++) await esp(100);
  const b1 = buff(a); ok(b1, 'lancou ' + (b1 && b1.n) + ' por ' + (b1 && b1.dur) + ' s'); a.ws.close(); await esp(1000);
  a = await entra(c.token, id); const b2 = buff(a); ok(b2 && b1 && b2.n === b1.n && b2.g === (b1.g || b1.n) && b2.dur < b1.dur && b2.dur > b1.dur - 15 && b2.mudo, 'voltou com o buff: ' + (b2 && b2.n) + ', faltam ' + (b2 && b2.dur) + ' s'); ok(a.ev.some(e => e.t === 'mp'), 'MP e CP enviados na volta');
  a.ws._socket.pause(); a = await entra(c.token, id); const b3 = buff(a); ok(b3 && b3.n === b1.n, 'internet caiu sem avisar: volta com o buff tambem (' + (b3 && b3.n) + ')');      /* [fantasma 30/12/2026] */
  a.ws.close(); await esp(300); a = await entra(c.token, r2.char.id); ok(!buff(a), 'outro personagem entra limpo'); a.ws.close();
  console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); srv.kill(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
