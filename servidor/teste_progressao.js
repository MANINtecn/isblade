/* Teste automatico da progressao: node servidor/teste_progressao.js
   Sobe o servidor (porta 8012, dados em pasta temporaria), cria conta + personagem Mago, mata mobs, sobe de nivel, distribui/reseta pontos. */
'use strict';
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
let WebSocket; try { WebSocket = require('ws'); } catch (e) { WebSocket = require(path.join(__dirname, '..', 'prototipo', 'node_modules', 'ws')); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'isb_prog_'));
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: '8012', DATA_DIR: dir, NIVEL_INICIAL: '1' }), stdio: 'ignore' });
const esp = ms => new Promise(r => setTimeout(r, ms)); let falhas = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + msg); if(!c) falhas++; };
const B = 'http://localhost:8012';
const post = async (u, b, t) => (await fetch(B + u, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, t ? { authorization: 'Bearer ' + t } : {}), body: JSON.stringify(b) })).json();
const Prog = require('./progressao');
(async () => {
  await esp(900);
  const c = await post('/api/conta/criar', { user: 'teste' + (Date.now() % 100000), senha: '123456' }), tk = c.token;
  const r = await post('/api/personagens', { name: 'Mago1', race: 'magic_f', charType: 'magic_f', classe: 'mago' }, tk);
  ok(r.char && r.char.classe === 'mago' && r.char.weapon === 'staff', 'personagem Mago criado com cajado');
  const ws = new WebSocket('ws://localhost:8012/ws'); let ultProg = null, w = null;
  ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') w = m; if(m.t === 'prog') ultProg = m; });
  await new Promise(res => ws.on('open', () => { ws.send(JSON.stringify({ t: 'join', tk, cid: r.char.id, mapa: 'masmorra' })); res(); })); await esp(400);
  ok(w && w.prog && w.prog.lvl === 1 && w.prog.pontos === 0 && w.prog.classe === 'mago' && w.prog.st.int === 20, 'ao entrar: nv 1, 0 pontos, classe mago, INT 20');
  /* [19/12/2026] pontos por nivel SAIRAM (02/12: atributos so do L2) e o xp passou a seguir a tabela do L2: so ficam as regras que ainda valem */
  ok(Prog.NIVEL_MAX() === 80, 'nivel maximo 80 (Interlude)');
  ok(Prog.xpAbate('campo', 'sapo_curuma', 20) < Prog.xpAbate('campo', 'sapo_curuma', 2) * 0.5, 'mob fraco demais da bem menos xp (penalidade por nivel)');
  ws.send(JSON.stringify({ t: 'attr', v: { int: 5 } })); await esp(250);
  ok(!ultProg || (ultProg.pontos | 0) === 0 && !((ultProg.attr || {}).int), 'sem pontos livres: gastar atributo e recusado');
  ws.send(JSON.stringify({ t: 'attr', v: { int: -3, vit: 5 } })); await esp(250);
  ok(!ultProg || !((ultProg.attr || {}).vit), 'valor negativo e recusado');
  ws.close(); await esp(200); srv.kill(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  console.log(falhas ? falhas + ' FALHA(S)' : 'tudo certo'); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
