/* REGRA DO DONO (25/12/2026): TODO dano aparece na tela. Passa por todas as classes e todas as skills de ataque contra mobs do L2 e confere, na fonte, cada vida que o servidor tirou (Mundo.hit)
   contra cada numero que ele mandou (mdan). node servidor/teste_dano_numero.js [parte/total]  (porta 8023 + parte). O mob do teste nao morre e a recarga/MP do boneco e zerada so aqui. */
'use strict';
if(process.env.DANO_ESPIA){                                          /* roda DENTRO do servidor (-r): anota a vida que sai de cada mob e mantem o boneco pronto para lancar */
  const M = require('./mobs_mundo'), P = M.Mundo.prototype, orig = P.hit, js = new Map();
  P.hit = function(J, id, d, t, nat){ const m = this.mobs.get(id), a = m ? m.hp : 0; if(m && !m.morto && m.hp < m.max) m.hp = m.max; const h = m ? m.hp : 0; if(m && !m.morto){ m.hp = Math.max(m.hp, 99999); } const h2 = m ? m.hp : 0;
    const r = orig.call(this, J, id, d, t, nat), q = m ? h2 - m.hp : 0; if(m && !m.morto) m.hp = m.max; if(q > 0) process.send({ j: J.id, q }); if(J.ws) js.set(J.id, J); return r; };
  setInterval(() => { for(const J of js.values()){ J.cd = {}; J.mp = 99999; J.cargas = 7; J.hp = J.pmax; } }, 30); return;
}
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws');
const [pt, tot] = (process.argv[2] || '1/1').split('/').map(Number), PORT = String(8023 + pt), dirA = path.join(__dirname, '..', 'prototipo', 'data', 'armas'), saiu = {};
const srv = spawn(process.execPath, ['-r', __filename, path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, AUTH: '0', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'isb-num-')), IA: '0', DANO_ESPIA: '1' }), stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
srv.on('message', m => { (saiu[m.j] = saiu[m.j] || []).push(m.q); });
const esp = ms => new Promise(r => setTimeout(r, ms)); let falhas = 0, certos = 0, basicos = 0; const mudas = {};
const armas = fs.readdirSync(dirA).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter((_, i) => i % tot === pt - 1);
async function classe(id){
  const J = JSON.parse(fs.readFileSync(path.join(dirA, id + '.json'), 'utf8')), S = J.skills || [], ws = new WebSocket('ws://localhost:' + PORT + '/ws'), ev = []; let w = null, mobs = [], x, z; const send = o => ws.readyState === 1 && ws.send(JSON.stringify(o));
  ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') w = m; else if(m.t === 'ms') mobs = m.m || []; else if(m.t === 'mdan' || m.t === 'skfalha') ev.push(m); }); await new Promise((o, e) => { ws.on('open', o); ws.on('error', e); });
  send({ t: 'join', nome: id.slice(0, 12), raca: 'human_m', arma: id, pmax: 9000, mapa: 'cidade' }); for(let k = 0; k < 60 && !w; k++) await esp(50); if(!w){ console.log('FALHA ' + id + ': nao entrou'); falhas++; return ws.close(); }
  x = w.eu.x; z = w.eu.z; const eu = w.eu.id || w.id, iv = setInterval(() => send({ t: 'st', x, z, f: 0, h: 9000, pm: 9000, a: 'idle', g: 0, w: id, ts: 1, y: -51 }), 100);
  for(let k = 0; k < 400 && Math.hypot(1509 - x, 143 - z) > .3; k++){ const d = Math.hypot(1509 - x, 143 - z), p = Math.min(d, .9); x += (1509 - x) / d * p; z += (143 - z) / d * p; await esp(50); } await esp(400);
  const perto = () => { const m = mobs.filter(m => !m[9] && Math.hypot(m[2] - x, m[3] - z) < 17)[0]; return m && m[0]; };
  const mede = async (nome, manda) => { let q; for(let k = 0; k < 40 && !(q = perto()); k++) await esp(200); if(!q){ mudas['sem mob perto'] = (mudas['sem mob perto'] || 0) + 1; return; }
    for(let v = 0; v < 2; v++){ ev.length = 0; saiu[eu] = []; await manda(q); await esp(110); const vida = saiu[eu].reduce((a, b) => a + b, 0), num = ev.filter(e => e.t === 'mdan').reduce((a, e) => a + e.d, 0);
      if(vida !== num){ falhas++; console.log(`FALHA ${id}: ${nome} tirou ${vida} de vida e mostrou ${num}`); return; } if(vida){ certos++; return true; } }
    const f = ev.find(e => e.t === 'skfalha'), k = nome + (f ? ' (' + f.m + ')' : ''); mudas[k] = (mudas[k] || 0) + 1; };
  if(await mede('ataque padrao', async m => { send({ t: 'atk', k: 'b', id: 'sweep', f: 0 }); await esp(100); send({ t: 'mhit', id: m, d: 20, k: 'b' }); })) basicos++;
  await mede('golpe sem etiqueta', async m => send({ t: 'mhit', id: m, d: 20 }));
  const at = S.map((s, i) => [s, i]).filter(([s]) => !s.suporte && (s.dmg || s.niveis) && !(s.area && (s.area.solo || s.area.gruda))); const cj = async (i) => { send({ t: 'atk', k: 's', i, f: 0, p: 1, x: 1509, z: 147 }); await esp(40); };
  for(const [s, i] of at) await mede(s.name, async m => { await cj(i); send({ t: 'mhit', id: m, d: 20, k: 's', i }); });
  if(at.length > 1) await mede('duas skills no ar', async m => { await cj(at[0][1]); await cj(at[1][1]); send({ t: 'mhit', id: m, d: 20, k: 's', i: at[0][1] }); send({ t: 'mhit', id: m, d: 20, k: 's', i: at[1][1] }); });
  clearInterval(iv); ws.close();
}
(async () => { await esp(1800); await Promise.all(armas.map(a => classe(a).catch(e => { falhas++; console.log('FALHA ' + a + ' ' + e.message); })));
  console.log(`parte ${pt}: ${armas.length} classes, ${basicos} ataques padrao, ${certos} golpes: vida tirada = numero mostrado. Nao tiraram vida nem mostraram numero: ${JSON.stringify(mudas)}`); console.log(falhas ? falhas + ' FALHAS' : 'tudo certo'); srv.kill(); process.exit(falhas ? 1 : 0); })();
