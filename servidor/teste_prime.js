/* PRIME DE DION (26/12/2026): agenda com relogio simulado e, num servidor de verdade (porta 8041), quem recebe quantos baus e o PvP da zona de guerra.
   Uso: node servidor/teste_prime.js */
'use strict';
if(process.env.PRIME_ESPIA){      /* roda DENTRO do servidor (-r): guarda os jogadores e o modulo de clas */
  const cam = require.resolve('./clas'), f = require('./clas'); let C = null; require.cache[cam].exports = o => (C = f(o));
  const M = require('./mobs_mundo'), P = M.Mundo.prototype, tk = P.tick, js = new Map(); P.tick = function(t, dt, L){ for(const J of L) if(J.ws) js.set(J.id, J); return tk.call(this, t, dt, L); };
  const Pr = require('./prime');
  process.on('message', m => { if(m.cla){ const [a, b] = m.cla.map(i => js.get(i)); a.pers.level = b.pers.level = 80; a.pers.inv.adena = 1e9; const e = C.criar(a.pers, 'Clan Teste', 'TST'), K = C.de(a.pers); if(K){ K.membros[b.pers.id] = b.nome; b.pers.cla = K.id; } process.send({ cla: e || (C.de(b.pers) ? 'ok' : 'sem b') }); }
    if(m.nv) for(const J of js.values()){ J.pers.level = 80; J._st = null; }
    if(m.cmd) process.send({ cmd: Pr.comando(...m.cmd) });
    if(m.onde){ const k = Pr._mobs.get('queen_ant'); process.send({ chefe: k && { id: k.m.id, x: k.m.x, z: k.m.z, y: k.m.y, hp: k.m.hp, max: k.m.max, g: k.guardas.filter(g => g.m).length } }); }
    if(m.tp) for(const [i, x, z, y] of m.tp){ const J = js.get(i); if(J){ J.x = x; J.z = z; J.y = y; } }
    if(m.chp){ const k = Pr._mobs.get('queen_ant'); if(k) k.m.hp = m.chp; }
    if(m.fica){ const k = Pr._mobs.get('queen_ant'); if(k){ k.m.pausaAte = 1e12; for(const g of k.guardas) if(g.m) g.m.pausaAte = 1e12; } }
    if(m.hp !== undefined){ const J = js.get(m.j); J.hp = m.hp; } if(m.baus) process.send({ baus: [...js.values()].map(J => [J.nome, (J.pers.inv.consum || {}).bau_prime | 0, J.pers.karma | 0, J.hp]) }); });
  return;
}
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws');
let falhas = 0; const ok = (c, t) => { console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; }, esp = ms => new Promise(r => setTimeout(r, ms));
/* 1) agenda */
{ const P = require('./prime'), av = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-prime-')), h = { aviso: t => av.push(t), tipo: () => ({}), status: () => ({ hpMax: 1000 }), poeStatus(){}, unidade: () => null, xf: () => ({ x: 1500, z: 0, y: 0 }), agora: () => 0 };
  P.init(dir, h); const D0 = Date.parse('2026-12-26T19:00:00-03:00'), viu = {}; for(let s = 0; s < 4 * 3600; s++){ P.tick(D0 + s * 1000); if(s === 4200) P.init(dir, h); viu[s] = P.temVivo(); }
  ok(!viu[3599] && viu[3600] && viu[4200] && viu[10799] && !viu[10801], 'nasce as 20h, continua depois de o servidor reiniciar e vai embora as 22h');
  const nasc = av.filter(t => /apareceu/.test(t)).map(t => t.split(' apareceu')[0]); ok(nasc.length === 6 && new Set(nasc).size === 6, 'seis chefes, cada um uma vez: ' + nasc.join(', '));
  ok(!!nasc[4] && (nasc[4] === 'Gordon') !== (nasc[4] === "Baium's Angel Priest"), '21h20 so um dos dois'); av.length = 0; for(let s = 0; s < 4 * 3600; s += 5) P.tick(D0 + 864e5 + s * 1000); const n2 = av.filter(t => /apareceu/.test(t)).map(t => t.split(' apareceu')[0]); ok(n2.length === 6 && n2[4] !== nasc[4], 'no dia seguinte as 21h20 e a vez do outro: ' + n2[4]); P.tick(Date.parse('2026-12-28T20:00:05-03:00')); ok(P.temVivo(), 'no outro dia nasce de novo'); P.encerra(); }
/* 2) servidor */
const PORT = '8041', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-prime-')), cr = require('crypto'), NOMES = ['ClaUm', 'ClaDois', 'SoloBate', 'SoloOlha', 'Longe', 'Morto'], TK = {}, contas = {};      /* contas so deste teste, numa pasta temporaria */
for(const n of NOMES){ TK[n] = cr.randomBytes(32).toString('hex'); contas[n.toLowerCase()] = { tokens: [{ h: cr.createHash('sha256').update(TK[n]).digest('hex'), t: Date.now() }], dados: { rev: 1, chaves: {} }, pers: [{ id: 'char_' + n.toLowerCase(), name: n, race: 'human_fighter', charType: 'human_fighter', set: 'starter', weapon: 'sword', classe: 'humanfighter', level: 80, xp: 0 }] }; }
fs.writeFileSync(path.join(DIR, 'contas.json'), JSON.stringify({ contas, meta: { resets: [require('./reset_personagens.json').id] } }));
const srv = spawn(process.execPath, ['-r', __filename, path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0', PRIME_ESPIA: '1' }), stdio: ['ignore', process.env.VER ? 'inherit' : 'ignore', 'inherit', 'ipc'] });
const caixa = []; srv.on('message', m => caixa.push(m)); const pede = async (o, k) => { caixa.length = 0; srv.send(o); for(let i = 0; i < 60; i++){ const m = caixa.find(q => k in q); if(m) return m[k]; await esp(30); } return null; };
async function entra(nome){ const ws = new WebSocket('ws://localhost:' + PORT + '/ws'), J = { nome, ev: [], f: 0, h: 9000, send: o => ws.readyState === 1 && ws.send(JSON.stringify(o)) };
  ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'erro') console.log('erro', nome, m.m); if(m.t === 'w') J.w = m; else if(!['s', 'ms', 'mor', 'pets'].includes(m.t)) J.ev.push(m); }); await new Promise((o, e) => { ws.on('open', o); ws.on('error', e); });
  J.send({ t: 'join', tk: TK[nome], cid: 'char_' + nome.toLowerCase(), nome, raca: 'human_m', arma: 'humanfighter', pmax: 9000, mapa: 'cidade' }); for(let k = 0; k < 60 && !J.w; k++) await esp(50); J.id = J.w.eu.id || J.w.id; J.x = J.w.eu.x; J.z = J.w.eu.z; J.y = 0;
  J.iv = setInterval(() => J.send({ t: 'st', x: J.x, z: J.z, f: J.f, h: J.h, pm: 9000, a: 'idle', g: 0, w: 'humanfighter', ts: 1, y: J.y }), 100); J.vai = (x, z, y) => { J.x = x; J.z = z; J.y = y; J.send({ t: 'admin_cmd', acao: 'nada' }); }; return J; }
(async () => {
  await esp(5000); const [A, B, C, D, F, G] = await Promise.all(NOMES.map(entra)), T = [A, B, C, D, F, G]; await esp(500);
  srv.send({ nv: 1 }); ok(await pede({ cla: [A.id, B.id] }, 'cla') === 'ok', 'dois jogadores no mesmo cla');
  ok(/no mapa por 1 hora/.test(await pede({ cmd: ['queen_ant'] }, 'cmd')), 'comando do GM chama a rainha'); await esp(2600); let b = await pede({ onde: 1 }, 'chefe'); ok(b && b.max > 900000 && b.g === 4, 'Queen Ant no mapa: ' + JSON.stringify(b)); if(!b) throw new Error('sem chefe');
  await pede({ cmd: ['vida', '1'] }, 'cmd'); srv.send({ fica: 1 }); await esp(200);
  ok(T.every(J => J.ev.some(e => e.t === 'prime' && e.L.length === 1)) && T.every(J => J.ev.some(e => e.t === 'anuncio' && /Queen Ant apareceu/.test(e.txt))), 'todos receberam o aviso e o estado');
  /* anda ate la aos poucos (o servidor confere a velocidade) */
  const alvo = [[4, 0], [5, 1], [0, 5], [12, 14], [45, 0], [0, 9]].map(q => [b.x + q[0], b.z + q[1]]);
  C.x0 = C.x; D.x0 = D.x; C.f = 0; const antes = D.ev.length; C.x = D.x; C.z = D.z - 1.5; srv.send({ tp: [[C.id, C.x, C.z, 0]] }); await esp(300); C.send({ t: 'atk', k: 'b', id: 'sweep', f: 0 }); await esp(700); ok(!D.ev.slice(antes).some(e => e.t === 'hit' && e.v === D.id), 'longe do chefe Dion continua em paz');
  T.forEach((J, i) => { J.x = alvo[i][0]; J.z = alvo[i][1]; J.y = b.y; }); const tp = L => srv.send({ tp: L.map(J => [J.id, J.x, J.z, J.y]) }); tp(T); await esp(600);
  /* PvP na zona: C bate em D; A nao fere B (mesmo cla) */
  C.x = D.x; C.z = D.z - 1.5; C.f = 0; tp([C]); await esp(300); for(let i = 0; i < 6; i++){ C.send({ t: 'atk', k: 'b', id: 'sweep', f: 0 }); await esp(900); }
  ok(D.ev.some(e => e.t === 'hit' && e.v === D.id && e.a === C.id), 'na zona de guerra um jogador fere o outro sem forcar'); ok(!C.ev.some(e => e.t === 'pkst' && e.st), 'sem ficar roxo nem vermelho');
  A.x = B.x; A.z = B.z - 1.5; A.f = 0; tp([A]); await esp(300); for(let i = 0; i < 3; i++){ A.send({ t: 'atk', k: 'b', id: 'sweep', f: 0 }); await esp(900); } ok(!B.ev.some(e => e.t === 'hit' && e.v === B.id), 'mesmo cla nao se fere');
  /* disputa do dano: cla > solo; G morre antes do fim */
  G.h = 0; srv.send({ j: G.id, hp: 0 }); C.x = alvo[2][0]; C.z = alvo[2][1]; tp([C]); srv.send({ chp: 9 }); await esp(300);
  const bate = async J => { J.send({ t: 'atk', k: 'b', id: 'sweep', f: 0 }); await esp(60); J.send({ t: 'mhit', id: b.id, d: 20, k: 'b' }); };
  await bate(C); await esp(1300); for(let k = 0; k < 20; k++){ await Promise.all([bate(A), bate(B)]); await esp(1150); const q = await pede({ onde: 1 }, 'chefe'); if(!q) break; if(process.env.VER) console.log('vida', q.hp); if(k === 1) ok(A.ev.some(e => e.t === 'prime' && e.L[0] && e.L[0].p.length === 2 && e.L[0].p[0][0] === 'Clan Teste'), 'placar mostra o cla na frente'); }
  await esp(500); const R = Object.fromEntries((await pede({ baus: 1 }, 'baus')).map(q => [q[0], q])); console.log(JSON.stringify(R)); const n = k => R[k][1];
  ok(n('ClaUm') === 2 && n('ClaDois') === 2, 'cla com mais dano: 2 baus para cada um'); ok(n('SoloBate') === 1, 'sozinho que bateu: 1 bau'); ok(n('SoloOlha') === 1, 'sozinho que so estava perto: 1 bau'); ok(n('Longe') === 0, 'a mais de 40 m: nada'); ok(n('Morto') === 0, 'caido na hora da morte do chefe: nada');
  ok(Object.values(R).every(q => q[2] === 0), 'ninguem ganhou karma'); ok(T.some(J => J.ev.some(e => e.t === 'anuncio' && /caiu! Clan Teste/.test(e.txt))), 'aviso com o cla vencedor');
  A.ev.length = 0; A.send({ t: 'usar', id: 'bau_prime' }); await esp(400); const R2 = Object.fromEntries((await pede({ baus: 1 }, 'baus')).map(q => [q[0], q[1]])); ok(R2.ClaUm === 2, 'tentar abrir nao gasta o bau: ' + JSON.stringify(A.ev.slice(0, 2)).slice(0, 200));
})().catch(e => { falhas++; console.log('ERRO', e); }).finally(() => { console.log(falhas ? falhas + ' FALHAS' : 'TUDO PASSOU'); srv.kill(); process.exit(falhas ? 1 : 0); });
