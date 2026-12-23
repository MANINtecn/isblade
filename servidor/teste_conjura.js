/* Teste da conjuracao do L2 no servidor: node servidor/teste_conjura.js  (sobe o servidor na porta 8012, sem contas; ~40 s) */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'); const WebSocket = require('ws');
const RAIZ = path.join(__dirname, '..', 'prototipo'), Conj = require('./conjura'), SL2 = require('./status_l2'); Conj.carrega(RAIZ); SL2.carrega(RAIZ);
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-conj-'));
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: '8012', AUTH: '0', DATA_DIR: DIR, IA: '0' }), stdio: 'ignore' });
const esp = ms => new Promise(r => setTimeout(r, ms)), ag = () => performance.now() / 1000; let falhas = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + msg); if(!c) falhas++; };
const entra = (nome, arma, mapa) => new Promise(res => { const ws = new WebSocket('ws://localhost:8012/ws'), b = { ws, ev: [], snap: null, arma, send: o => ws.send(JSON.stringify(o)) };
  ws.on('open', () => b.send({ t: 'join', nome, raca: 'magic_f', arma, pmax: 5000, mapa }));
  ws.on('message', d => { const m = JSON.parse(d); m.T = ag(); if(m.t === 'w'){ b.w = m; res(b); } else if(m.t === 's') b.snap = m; else b.ev.push(m); }); });
const pos = (b, x, z, f) => b.send({ t: 'st', x, z, f, a: 'idle', g: 0, w: b.arma, ts: 1 }), ult = (b, t, f) => b.ev.filter(e => e.t === t && (!f || f(e))).pop();
(async () => {
  /* ---- contas ---- */
  const s = { castSpd: 666, atkSpd: 400, dexB: 1, mReuse: .9, pReuse: 1 };
  ok(Math.abs(Conj.tempo(1177, s, false) - 2) < .01 && Math.abs(Conj.tempo(1177, s, true) - 1.4) < .01 && Conj.tempo(1177, { castSpd: 5000 }) === .5, 'tempo: 4 s a 666 = 2 s; com spiritshot 1,4 s; minimo 0,5 s');
  ok(Math.abs(Conj.recarga(1177, 6, s) - 2.7) < .01 && Conj.recarga(1410, 3600, s) === 3600 && Math.abs(Conj.recarga(1353, 10, s) - 8.325) < .01, 'recarga: 6 s a 666 com Quick Recovery = 2,7 s; staticReuse nao muda; fisica segue o Atk. Spd.');
  const c1 = Conj.chance(100, 1.48, 0), c2 = Conj.chance(1000, 1.48, 0), c3 = Conj.chance(1000, 1.48, -53);
  ok(Math.abs(c1 - 3.06) < .1 && Math.abs(c2 - 81.0) < .1 && Math.abs(c3 - 28.0) < .1, `chance com MEN 39: 100 de dano ${c1.toFixed(1)}%, 1000 ${c2.toFixed(1)}%, 1000 com Concentration ${c3.toFixed(1)}%`);
  const q = SL2.statusBot('humanwizard', 40).mReuse; ok(q === 1, 'status de base com mReuse 1');
  await esp(1500);
  /* ---- dois magos ---- */
  const A = await entra('Ana', 'humanmystic', 'pvp'), B = await entra('Bia', 'humanmystic', 'pvp'), P = [A.w.eu.x, A.w.eu.z];
  for(let i = 0; i < 22; i++){ pos(A, -28.4, -56, 0); pos(B, -28.4, -52, Math.PI); await esp(110); } await esp(3000);
  A.send({ t: 'conj', i: -1, f: 0 }); await esp(150); let cj = ult(B, 'conj');
  ok(!!cj && cj.id === A.w.id && cj.i === -1 && cj.d > 1.5, `Bia ve a Ana conjurar o ataque padrao (${cj && cj.d} s)`); ok(!ult(A, 'conj'), 'quem conjura nao recebe o proprio aviso');
  A.send({ t: 'atk', k: 'b', id: 'sweep', f: 0 }); await esp(200); ok(!ult(B, 'proj'), 'soltar antes da hora e recusado');
  await esp(300); A.send({ t: 'conj', i: -1, f: 0 }); await esp(cj.d * 1000 + 20); A.send({ t: 'atk', k: 'b', id: 'sweep', f: 0 }); await esp(600);
  ok(!!ult(B, 'proj') && !!ult(B, 'hit', e => e.v === B.w.id), 'no fim do tempo a magia sai e acerta');
  A.send({ t: 'conj', i: -1, f: 0 }); await esp(300); A.send({ t: 'conjfim' }); await esp(150); ok(!!ult(B, 'conjfim', e => e.id === A.w.id && !e.q), 'esquiva: os outros veem a conjuracao parar');
  /* ---- recarga conta do comeco ---- */
  const sk = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/armas/humanmystic.json'), 'utf8')).skills, i = sk.findIndex(k => k.name === 'Self Heal');
  B.ev.length = 0; const t0 = ag(); A.send({ t: 'conj', i, f: 0 }); await esp(150); cj = ult(B, 'conj'); await esp(cj.d * 1000 - 130); A.send({ t: 'atk', k: 's', i, f: 0, p: 1 }); await esp(200); ok(!!ult(B, 'sup') || !!ult(B, 'cura') || !!ult(B, 'atk'), 'Self Heal sai no fim da conjuracao'); if(!ult(B, 'sup')) console.log('     eventos:', B.ev.map(e => e.t).join(' '));
  const cast = cj.d ? 333 * (JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/sons_skills_l2.json'))).skills['1216'][6] / 1000) / cj.d : 333, rec = Conj.recarga(1216, sk[i].cd, { castSpd: cast, mReuse: 1 });
  B.ev.length = 0; await esp(Math.max(0, (rec - 1.6 - (ag() - t0)) * 1000)); A.send({ t: 'conj', i, f: 0 }); await esp(200); ok(!ult(B, 'conj'), `recusada 1,6 s antes de acabar a recarga (${rec.toFixed(1)} s a ${Math.round(cast)} de Casting Spd.)`);
  await esp(Math.max(0, (rec - .5 - (ag() - t0)) * 1000)); A.send({ t: 'conj', i, f: 0 }); await esp(200); ok(!!ult(B, 'conj'), 'aceita quando a recarga, contada do comeco, acaba'); A.send({ t: 'conjfim' });
  A.ws.close(); B.ws.close(); await esp(300);
  /* ---- bot mago: conjura no tempo e solta no fim; o golpe dele interrompe a nossa magia (nivel 1 contra 60: chance no maximo) ---- */
  const V = await entra('Vera', 'humanmystic', 'pvp'); for(let k = 0; k < 14; k++){ pos(V, -28.4, -53, 0); await esp(110); }
  V.send({ t: 'chat', m: '/1v1 60 archmage' }); const fimT = ag() + 34; let n = 0, tortos = 0, solto = 0, queb = 0, golpes = 0, minha = 0, pend = 0, ab = null;
  while(ag() < fimT && !(solto >= 3 && queb >= 1)){ await esp(50); pos(V, -28.4, -53, 0); if(ag() > minha){ minha = ag() + 3.4; V.send({ t: 'conj', i: -1, f: 0 }); }
    for(const e of V.ev.splice(0)){ if(e.t === 'conj'){ n++; if(ab && e.T < ab.fim - .1) tortos++; ab = { id: e.id, d: e.d, fim: e.T + e.d }; }
      else if(e.t === 'conjfim' && e.q && e.id === V.w.id){ queb++; minha = ag() + .3; }
      else if(e.t === 'hit' && e.v === V.w.id) golpes++;
      else if((e.t === 'proj' && ab && e.a === ab.id) || (e.t === 'atk' && ab && e.id === ab.id)){ solto++; if(Math.abs(e.T - ab.fim) > .25) tortos++; ab = null; } } }
  ok(n >= 3 && solto >= 3 && !tortos, `bot arquimago: ${n} conjuracoes, ${solto} soltas no fim do tempo, ${tortos} fora de hora`);
  ok(queb >= 1, `o golpe do bot interrompe a nossa magia (${queb} de ${golpes} golpes)`);
  V.ws.close(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); srv.kill(); await esp(300); try { fs.rmSync(DIR, { recursive: true }); } catch(e){} process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
