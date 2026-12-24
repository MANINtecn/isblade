/* Teste: em Dion o servidor acompanha a vida que os mobs tiram; a cura soma so o valor dela (antes enchia tudo). node servidor/teste_cura_dion.js  (porta 8016, ~8 s) */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws');
const PORT = process.env.PORTA || '8016', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-cura-')), srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, AUTH: '0', DATA_DIR: DIR, IA: '0' }), stdio: 'ignore' });
const esp = ms => new Promise(r => setTimeout(r, ms)); let falhas = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + m); if(!c) falhas++; };
const sk = JSON.parse(fs.readFileSync(path.join(__dirname, '../prototipo/data/armas/humanmystic.json'), 'utf8')).skills, i = sk.findIndex(k => k.name === 'Self Heal');
(async () => {
  await esp(1800); const ws = new WebSocket('ws://localhost:' + PORT + '/ws'), ev = []; let w = null; const send = o => ws.send(JSON.stringify(o));
  ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') w = m; else ev.push(m); }); await new Promise(r => ws.on('open', r));
  send({ t: 'join', nome: 'Cura', raca: 'magic_f', arma: 'humanmystic', pmax: 145, mapa: 'cidade' }); for(let k = 0; k < 40 && !w; k++) await esp(50);
  const st = h => send({ t: 'st', x: w.eu.x, z: w.eu.z, f: 0, h, pm: 145, a: 'idle', g: 0, w: 'humanmystic', ts: 1 }); console.log('     nasceu em', w.eu.x, w.eu.z);
  const cura = async h => { st(h); await esp(120); ev.length = 0; send({ t: 'conj', i, f: 0 }); await esp(80); for(let k = 0; k < 21; k++){ st(h); await esp(100); } send({ t: 'atk', k: 's', i, f: 0, p: 1 }); for(let k = 0; k < 40 && !ev.some(e => e.t === 'cura'); k++) await esp(100); return ev.find(e => e.t === 'cura'); };
  const c = await cura(50); ok(c && c.q >= 40 && c.q <= 55 && c.hp === 50 + c.q, `vida 50 de 145: a cura soma ${c && c.q} e fica em ${c && c.hp}`);
  ws.close(); srv.kill(); await esp(300); try { fs.rmSync(DIR, { recursive: true }); } catch(e){} console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
