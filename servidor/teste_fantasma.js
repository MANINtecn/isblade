/* PERSONAGEM DUPLICADO NA QUEDA DE INTERNET (30/12/2026). A conexao antiga morre sem avisar (nao responde nada) e o jogador volta: ninguem, nem ele, pode ver dois dele.
   Confere: quem volta nao se ve; quem esta perto recebe a saida do antigo e ve um so; /status conta certo; o grupo segue com ele; a conexao velha nao manda mais nada. Uso: node servidor/teste_fantasma.js */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), cr = require('crypto'), WebSocket = require('ws');
let falhas = 0; const ok = (c, t) => { console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; }, esp = ms => new Promise(r => setTimeout(r, ms));
const PORT = '8047', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-fant-')), TK = {}, contas = {};
for(const n of ['morth', 'amigo']){ TK[n] = cr.randomBytes(32).toString('hex'); contas[n] = { user: n, tokens: [{ h: cr.createHash('sha256').update(TK[n]).digest('hex'), t: Date.now() }], dados: { rev: 1, chaves: {} }, pers: [{ id: 'char_' + n, name: n, race: 'human_fighter', charType: 'human_fighter', set: 'starter', weapon: 'sword', classe: 'humanfighter', hairStyle: 'both', hairColor: '#ffffff', level: 11, location: 'Dion', xp: 0, createdAt: '30/12/2026' }] }; }
fs.writeFileSync(path.join(DIR, 'contas.json'), JSON.stringify({ contas, meta: { resets: [require('./reset_personagens.json').id] } }));
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0' }), stdio: ['ignore', process.env.VER ? 'inherit' : 'ignore', 'inherit'] });
async function entra(n){ const ws = new WebSocket('ws://localhost:' + PORT + '/ws'), J = { n, ws, ev: [], send: o => ws.send(JSON.stringify(o)) };
  ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') J.w = m; else if(m.t === 's') J.s = m; else J.ev.push(m); }); ws.on('close', () => { J.fechou = true; });
  await new Promise((o, e) => { ws.on('open', o); ws.on('error', e); }); J.send({ t: 'join', tk: TK[n], cid: 'char_' + n, nome: n, raca: 'human_fighter', arma: 'humanfighter', pmax: 100, mapa: 'cidade', x: n === 'morth' ? 0 : 3, z: 0 });
  for(let k = 0; k < 80 && !J.w; k++) await esp(25); J.id = J.w.id; return J; }
const st = async () => (await (await fetch('http://localhost:' + PORT + '/status')).json()).canais.reduce((s, c) => s + c.jogadores, 0);
(async () => {
  for(let k = 0; k < 60; k++){ try { if((await fetch('http://localhost:' + PORT + '/status')).ok) break; } catch(e){} await esp(250); }
  const am = await entra('amigo'), a = await entra('morth'); await esp(400); const n0 = await st(); a.send({ t: 'st', x: 0, z: 0, f: 0, a: 'idle' });
  a.ws._socket.pause();      /* internet caiu: a ponta antiga nao le nem responde */
  am.ev.length = 0; const b = await entra('morth'); await esp(600);
  ok(!b.w.jog.some(p => p.id === a.id || p.nome === 'morth'), 'quem volta nao recebe o proprio personagem antigo na lista');
  ok(b.s && !b.s.p.some(p => p[0] === a.id), 'nem o ve parado do lado');
  ok(am.ev.some(m => m.t === 'l' && m.id === a.id), 'o amigo recebe a saida do antigo na hora'); ok(am.ev.some(m => m.t === 'j' && m.p.id === b.id), 'e a entrada do novo');
  ok(am.s && am.s.p.filter(p => p[0] === a.id || p[0] === b.id).length === 1, 'o amigo ve um so'); ok(await st() === n0, 'online continua ' + n0 + ' (' + await st() + ')');
  am.ev.length = 0; a.send({ t: 'st', x: 5, z: 5, f: 0, a: 'idle' }); a.send({ t: 'chat', m: 'fantasma' }); await esp(400); ok(!am.ev.some(m => m.t === 'chat' && /fantasma/.test(m.m || '')), 'a conexao velha nao manda mais nada');
  b.send({ t: 'st', x: 1, z: 0, f: 0, a: 'idle' }); await esp(300); ok(!b.fechou && am.s.p.some(p => p[0] === b.id), 'a conexao nova segue viva');
  am.ev.length = 0; await esp(2500); ok(!b.fechou && !am.ev.some(m => m.t === 'l'), 'o fim da conexao velha nao derruba nem tira o novo da tela');
  /* cinco quedas seguidas */
  let u = b; const meus = [a.id, b.id]; for(let i = 0; i < 5; i++){ u.ws._socket.pause(); u = await entra('morth'); meus.push(u.id); } await esp(500); const nm = am.s.p.filter(p => meus.includes(p[0])); ok(nm.length === 1 && nm[0][0] === u.id, 'cinco quedas seguidas: segue um so (' + nm.length + ')');
  const am2 = await entra('amigo'); await esp(300); ok(am.fechou || am.ev.some(m => m.t === 'erro'), 'abrir em outro lugar continua avisando o antigo');
  console.log(falhas ? falhas + ' FALHA(S)' : 'tudo certo'); srv.kill(); setTimeout(() => { try { fs.rmSync(DIR, { recursive: true, force: true }); } catch(e){} process.exit(falhas ? 1 : 0); }, 300);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
