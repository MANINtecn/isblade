/* Buffs e maldicoes do L2 [24/12/2026]: elementos, critico, Wind Shackle, Silence, Confusion no mob e efeito nativo em todas.  Uso: node servidor/teste_buffs.js  (porta 8015, sem contas; ~45 s) */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), WebSocket = require('ws'), RAIZ = path.join(__dirname, '..', 'prototipo');
let falhas = 0; const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + msg); if(!c) falhas++; };
/* ---- 1) dados: todo buff/maldicao tem status de verdade e efeito que existe ---- */
const DB = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', 'fx_l2.json'), 'utf8')), SK = {};
for(const f of fs.readdirSync(path.join(RAIZ, 'data', 'armas'))){ const j = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', 'armas', f), 'utf8')); SK[j.id] = j.skills || []; }
const nomes = ['Focus', 'Resist Fire', 'Resist Aqua', 'Resist Wind', 'Resist Poison', 'Surrender To Fire', 'Surrender To Water', 'Surrender To Wind', 'Surrender To Earth', 'Surrender To Poison', 'Song of Hunter'], ruim = new Set(), semFx = new Set();
for(const c in SK) for(const s of SK[c]){ if(nomes.includes(s.name) && (s.suporte.st.marca || s.l2.stNiveis.some(n => n[1].marca))) ruim.add(s.name); if(s.fxl2) for(const k in s.fxl2) for(const e of s.fxl2[k]) if(/^(m_u|s_u0)/.test(e) && !DB[e]) semFx.add(e); }
ok(!ruim.size, 'nenhum buff de elemento ou critico so de enfeite ' + [...ruim]); ok(!semFx.size, 'todo efeito ligado existe ' + [...semFx]);
/* ---- 2) mobs: mundo simulado ---- */
const SL2 = require('./status_l2.js'); SL2.carrega(RAIZ); const MM = require('./mobs_mundo.js'), H = require(path.join(RAIZ, 'data', 'skills_mobs.json'));
function mundo(tipo, n){ const W = new MM.Mundo('dion'), sp = W.L.find(l => l.s.tipo === tipo); W.L = [sp]; const J = { id: 'j', x: sp.s.x + 30, z: sp.s.z, y: sp.s.h, hp: 9 }; let t = 0; for(; t < 1; t += .05) W.tick(t, .05, [J]);
  const L = [...W.mobs.values()]; for(const o of L.slice(n || 1)) W.mobs.delete(o.id); W.L = []; const m = L[0]; m.hp = m.max = 1e6; W.g = 0; W.h = []; W.fere = () => W.g++; W.tele = e => W.h.push(e); return { W, m, L: L.slice(0, n || 1), J, t }; }
const roda = (o, s) => { for(const f = o.t + s; o.t < f; o.t += .05) o.W.tick(o.t, .05, [o.J]); };
const tipoMelee = Object.keys(SL2.dados().mobs).find(k => { try { const T = new MM.Mundo('dion').L.find(l => l.s.tipo === k); return T && !H.mobs[k]; } catch(e){ return false; } });
{ const golpes = k => { const o = mundo(tipoMelee); o.J.x = o.m.x + 1.5; o.J.z = o.m.z; o.J.y = o.m.y; o.W.hit(o.J, o.m.id, 1, o.t, true); if(k) o.m.bL2 = { a: { st: { pAtkSpd: ['mul', k] }, ate: 1e9 } }; roda(o, 40); return o.W.g; }, a = golpes(0), b = golpes(.5); ok(b < a * .7 && b > a * .35, `Wind Shackle: mob bate mais devagar (${a} golpes em 40 s, ${b} com a velocidade pela metade)`); }
{ const tp = 'l2_enku_orc_shaman', mag = mu => { const o = mundo(tp); o.J.x = o.m.x + 9; o.J.z = o.m.z; o.J.y = o.m.y; o.W.hit(o.J, o.m.id, 1, o.t, true); if(mu) o.m.bL2 = { silence: { st: { mudo: ['set', 'mag'] }, ate: 1e9 } }; roda(o, 25); return o.W.h.filter(e => e.t === 'mhab' && e.f === 0 && H.skills[e.k].mag).length; }, a = mag(0), b = mag(1); ok(a > 0 && b === 0, `Silence: xama nao conjura (${a} magias sem, ${b} com)`);
  const o = mundo(tp); o.J.x = o.m.x + 9; o.J.z = o.m.z; o.J.y = o.m.y; o.W.hit(o.J, o.m.id, 1, o.t, true); while(!o.m.hb && o.t < 60) roda(o, .1); const tinha = !!o.m.hb; o.m.bL2 = { silence: { st: { mudo: ['set', 'mag'] }, ate: 1e9 } }; roda(o, .15); ok(tinha && !o.m.hb, 'Silence corta a magia que ja tinha comecado'); }
{ const o = mundo(tipoMelee, 3); ok(o.L.length >= 2, 'ha outros mobs em volta (' + o.L.length + ')'); o.L.forEach((x, i) => { x.hp = x.max = 1e6; x.x = o.m.x + i * 2; x.z = o.m.z; x.y = o.m.y; x.agr = false; }); o.J.x = o.m.x + 12; o.J.z = o.m.z; o.J.y = o.m.y; o.W.acorda(o.J, o.m.id); o.m.bL2 = { Confusion: { st: { confuso: ['set', 1] }, ate: o.t + 20 } }; const pior = o.L.map(() => 1e6); for(let k = 0; k < 190; k++){ roda(o, .1); o.L.forEach((x, i) => { pior[i] = Math.min(pior[i], x.hp); }); }      /* mede durante a briga: quem volta para casa recupera a vida */
  const perdeu = pior.slice(1).reduce((s, x) => s + 1e6 - x, 0); ok(perdeu > 0 && o.W.g === 0, `Confusion: bateu nos outros (${Math.round(perdeu)} de dano) e nao no jogador (${o.W.g})`); ok(pior[0] < 1e6, 'quem apanhou revidou'); roda(o, 40); ok(o.L.slice(1).every(x => !x.engaj || x.volta), 'acabou: os outros voltam para casa sem atacar o jogador'); }
/* ---- 3) PvP no servidor de verdade ---- */
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT: '8015', AUTH: '0', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'isb-buf-')), IA: '0' }), stdio: ['ignore', 'ignore', 'inherit'] });
const esp = ms => new Promise(r => setTimeout(r, ms)), ag = () => performance.now() / 1000;
const entra = (nome, arma) => new Promise(res => { const ws = new WebSocket('ws://localhost:8015/ws'), b = { arma, ev: [], send: o => ws.send(JSON.stringify(o)) }; ws.on('open', () => b.send({ t: 'join', nome, raca: 'magic_f', arma, pmax: 50000, mapa: 'pvp' }));
  ws.on('message', d => { const m = JSON.parse(d); m.T = ag(); if(m.t === 'w'){ b.w = m; res(b); } else if(m.t !== 's') b.ev.push(m); }); });
(async () => {
  await esp(1500); const A = await entra('Ana', 'warlock'), B = await entra('Bia', 'warlock'); A.f = 0; B.f = Math.PI;
  const segue = async s => { for(let k = 0; k < s * 10; k++){ for(const [b, z] of [[A, -56], [B, -48]]) b.send({ t: 'st', x: -28.4, z, f: b.f, a: 'idle', g: 0, w: b.arma, ts: 1 }); await esp(100); } };
  const usa = async (X, nome) => { const i = SK[X.arma].findIndex(s => s.name === nome), t0 = ag(); if(i < 0) throw Error(nome); X.send({ t: 'conj', i, f: X.f }); await segue(.2); const cj = X.ev.concat(X === A ? B.ev : A.ev).filter(e => e.t === 'conj' && e.T > t0).pop(); await segue((cj ? cj.d : 4) - .15); const t1 = ag(); X.send({ t: 'atk', k: 's', i, f: X.f, p: 1 }); await segue(1); return t1; };
  const dano = async nome => { const t = await usa(A, nome), h = B.ev.filter(e => e.t === 'hit' && e.v === B.w.id && e.T > t).pop(); return h ? h.d / (h.c || h.crit ? 4 : 1) : 0; };
  await segue(5); const d0 = await dano('Blaze'); let t = await usa(A, 'Surrender To Fire'); const sup = B.ev.filter(e => e.t === 'sup' && e.k === 'buffl2' && e.T > t).pop(); ok(sup && sup.l.includes(B.w.id) && sup.fx === 'm_u018_b' && sup.st.fireRes[1] === 1.4286, 'Surrender To Fire pegou na mira, com o efeito do L2');
  const d1 = await dano('Blaze'); ok(d0 > 0 && d1 / d0 > 1.25 && d1 / d0 < 1.62, `fogo fere mais com Surrender To Fire: ${d0} -> ${d1} (x${(d1 / d0).toFixed(2)}, no L2 x1,43)`);
  console.log(falhas ? falhas + ' FALHAS' : 'tudo certo'); srv.kill(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('FALHA', e); srv.kill(); process.exit(1); });
