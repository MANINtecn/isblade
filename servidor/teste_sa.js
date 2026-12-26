/* SA das armas e Soul Crystal (26/12/2026). Uso: node servidor/teste_sa.js
   Parte 1: conta pura (receita, montagem, status, cristal, chances). Parte 2: servidor de verdade na porta 8044 (montar pela loja, status que chega ao jogo, usar o cristal). */
'use strict';
const path = require('path'), os = require('os'), fs = require('fs'), cr = require('crypto'), { spawn } = require('child_process'), WebSocket = require('ws');
const SC = require('./soul_crystal'), Inv = require('./inventario'), SL2 = require('./status_l2'); SL2.carrega(path.join(__dirname, '../prototipo'));
let falhas = 0; const ok = (c, t) => { console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; }, esp = ms => new Promise(r => setTimeout(r, ms));
const env = [], fer = [], cc = []; let tempo = 100;
const mundo = { mobs: new Map(), mobDe(i){ return this.mobs.get(i); }, dorme: (J, id) => { mundo.dormiu = id; return { ok: true }; }, controla: (J, id, k) => { mundo.preso = k; return { ok: true }; }, acorda(){} };
SC.init({ SL2, Inv, agora: () => tempo, r2: v => v, envia: (J, m) => env.push(m), difunde: (c, m) => env.push(m), statusDe: J => J.s, statusMobB: m => m.s, bSt: () => ({ mul: 1, add: 0 }), poeBuff: (V, b) => { V.b = b; return true; }, ccJog: (c, A, V, k) => cc.push(k.e), continuo: (V, s, tot) => { V.dot = [s.l2tipo, tot, s.area.ticks.length]; }, fere: (c, A, V, b, t, p, o) => fer.push(o), mundoDe: () => mundo, mobsDoMundo: () => [...mundo.mobs.values()], gastaMp: () => true, enviaProg(){}, grava(){}, dotMob(){}, magiaMob: (c, A, V, pw) => { V.mag = pw; } });
const S = SC.dados(), ids = Object.keys(S), B = id => Inv.base('l2_' + id), nova = (arma, x) => { const p = Object.assign({ classe: 'humanfighter', level: 80, weapon: 'sword', inv: { items: [], equip: {}, adena: 5e7, consum: {} } }, x); Inv.garante(p); p.inv.items.push({ uid: 'w', base: 'l2_' + arma, rar: 'normal', stats: {}, en: 16 }); p.inv.equip.weapon = 'w'; return p; };
/* receitas */
const rec = ids.filter(i => S[i].de && !S[i].sem); ok(rec.length > 360, 'armas que dá para montar: ' + rec.length + ' de ' + ids.length);
ok(rec.every(i => B(i) && B(S[i].de) && B(i).grau === B(S[i].de).grau && Inv.loja().consumiveis[SC.idC(S[i].cor, S[i].nv)] && Inv.loja().consumiveis[S[i].gem[0]].grau === B(i).grau), 'arma, cristal e gemstone de cada receita existem e são do mesmo grau');
const nv = {}; for(const i of rec) (nv[B(i).grau] = nv[B(i).grau] || new Set()).add(S[i].nv); ok([...nv.S].join() === '15', 'arma S pede cristal 15 (dono)'); ok(Math.min(...nv.C) === 5 && Math.max(...nv.C) === 8 && [...nv.B].sort().join() === '10,9' && [...nv.A].sort().join() === '11,12', 'C 5-8, B 9-10, A 11-12');
ok(rec.every(i => { const e = S[i]; return e.ops || e.crit || e.cast || e.miser || e.ang || e.alc || e.n === 'Light'; }), 'nada sem efeito dá para montar');
/* montar todas */
let bom = 0; for(const i of rec){ const p = nova(S[i].de); if(SC.montar(p, 'w', i).erro === '') bom--; const e = S[i]; Inv.dar(p, SC.idC(e.cor, e.nv), 1); if(SC.montar(p, 'w', i).erro === '') bom--; Inv.dar(p, e.gem[0], e.gem[1]); const ad = p.inv.adena, r = SC.montar(p, 'w', i), w = p.inv.items.find(x => x.uid === 'w'); if(!r.erro && w.base === 'l2_' + i && w.en === 16 && !p.inv.consum[e.gem[0]] && !SC.cristais(p.inv).length && ad - p.inv.adena === (e.ad || 0)) bom++; }
ok(bom === rec.length, 'monta as ' + rec.length + ': sem material recusa, com material cobra certo e o +16 fica');
/* status */
const st = (id, hp) => { const p = nova(id), o = SC.ops(p); return o; };
ok(st(4682).some(o => o[0] === 'rCrit' && o[2] === 86.7), 'Focus soma critico'); ok(st(4701).every(o => o[3] === 60), 'Rsk. Haste so com vida ate 60%');
const A = { id: 1, x: 0, z: 0, hp: 500, pmax: 1000, pers: nova(4685), s: SL2.status('humanfighter', 80, {}) }, V = { id: 2, x: 0, z: 2, f: 0, hp: 900, pmax: 1000, s: SL2.status('humanfighter', 60, {}) };
ok(SC.costas(A, V, A.s).rCrit > A.s.rCrit && SC.costas(A, Object.assign({}, V, { f: 3.14 }), A.s).rCrit === A.s.rCrit, 'Back Blow so por tras');
const c0 = SL2.fisico(Object.assign({}, A.s, { cAtkAdd: 265 }), V.s, { crit: true, semVar: 1 }).dano - SL2.fisico(A.s, V.s, { crit: true, semVar: 1 }).dano; ok(Math.abs(c0 - 265 * 70 / V.s.pDef) <= 1, 'Critical Damage: +' + c0 + ' no critico');
/* disparos */
SC.sorteia(() => 0); const c = { mapa: 'cidade', jog: new Map([[1, A], [2, V]]) }, com = (id, f) => { A.pers = nova(id); f(); };
com(4691, () => { SC.critou(c, A, V, false, 1); ok(V.dot && V.dot[0] === 'POISON' && V.dot[1] === 573 && V.dot[2] === 10, 'Critical Poison no critico'); }); com(4835, () => { SC.critou(c, A, V, false, 1); ok(cc.pop() === 'stun', 'Critical Stun 2 s'); });
com(4694, () => { const h = A.hp; SC.critou(c, A, V, false, 1); ok(A.hp === h + 9, 'Critical Drain +9 de vida'); }); com(4681, () => { const h = A.hp; SC.critou(c, A, V, false, 1); ok(A.hp === h - 12, 'Critical Anger custa 12 de vida'); }); com(6584, () => { const h = A.hp; SC.golpeou(A, 1000); ok(A.hp === h + 30, 'HP Drain 3%'); });
com(6595, () => { SC.critou(c, A, V, false, 1); ok(V.b.st.runSpd[1] === .7 && V.b.deb, 'Crt. Slow'); }); com(5606, () => { SC.magiaMa(c, A, V, false, 10); ok(fer.length === 1 && fer[0].nat.poder === 8.39, 'Magic Damage'); SC.magiaMa(c, A, V, false, 10.2); ok(fer.length === 1, 'uma vez por lancamento'); });
com(4864, () => { V.b = null; SC.magiaMa(c, A, V, false, 30); ok(!V.b, 'bencao nao sai em magia de ataque'); SC.magiaBoa(c, A, V, 30); ok(V.b && V.b.st.regHp[1] === 1.1, 'Magic Regeneration em quem foi curado'); }); com(4866, () => { SC.magiaMa(c, A, V, false, 50); ok(cc.pop() === 'prende', 'Magic Hold prende'); });
const chf = { id: 9, chefe: true, T: {}, tipo: 'l2_zaken', s: V.s, x: 0, z: 1 }; com(4835, () => { mundo.dormiu = 0; SC.critou(c, A, chf, true, 1); ok(!mundo.dormiu, 'chefe imune ao stun'); }); com(4814, () => ok(SC.tiros('l2_4814', 12) === 7, 'Miser gasta 7'));
/* cristal */
const mob = (n, x) => Object.assign({ id: 5, tipo: 'l2_x', T: { l2: { nivel: n } }, x: 0, z: 3, hp: 40, max: 100 }, x), J = { id: 1, x: 0, z: 0, f: 0, hp: 1, pmax: 1, pers: nova(72, { level: 39 }) }, tem = () => SC.cristais(J.pers.inv).join();
ok(/40/.test(SC.pedir(J.pers, 'red')), 'cristal so do Nv 40'); J.pers.level = 80; ok(!SC.pedir(J.pers, 'red') && tem() === 'sc_red_0', 'ferreiro entrega o cristal'); ok(/ressonância/.test(SC.pedir(J.pers, 'blue')), 'so um por vez');
(async () => {
  mundo.mobs.set(5, mob(34, { hp: 60 })); ok(/metade/.test(SC.usar(c, J, 'sc_red_0', 5, 1)), 'mob com mais da metade recusa'); mundo.mobs.set(5, mob(20)); ok(/fraco/.test(SC.usar(c, J, 'sc_red_0', 5, 1)), 'mob Nv 20 recusa'); const m = mob(34); mundo.mobs.set(5, m); c.jog.set(1, J);
  ok(SC.abate(c, mob(34), J) === '', 'sem usar o cristal nao sobe'); J.pers.inv.consum = { sc_red_0: 1 }; ok(SC.usar(c, J, 'sc_red_0', 0, 1) === '', 'sem alvo pega o da mira'); await esp(1250); ok(m.absorve && SC.abate(c, m, J) === 'subiu' && tem() === 'sc_red_1', 'usou e derrubou: nivel 1');
  J.pers.inv.consum = { sc_red_5: 1 }; ok(/recusa/.test(SC.usar(c, J, 'sc_red_5', 5, 10)), 'campo para no 5'); J.pers.inv.consum = { sc_red_4: 1, sc_blue_0: 1 }; ok(SC.abate(c, m, J) === 'ressonancia', 'dois cristais: ressonancia');
  const chega = (id, n) => { J.pers.inv.consum = { ['sc_red_' + n]: 1 }; SC.chefe(id, [{ J, n: 1 }]); return tem() === 'sc_red_' + (n + 1); }; ok(chega('orfen', 9) && !chega('orfen', 10) && chega('zaken', 11) && !chega('zaken', 12) && chega('baium', 14) && !chega('baium', 15), 'chefes: Orfen ate 10, Zaken ate 12, Baium ate 15'); ok(J.pers.inv.consum.gemstone_s >= 2, 'chefe da gemstone S');
  let k = 0; SC.sorteia(); for(let i = 0; i < 20000; i++){ J.pers.inv.consum = { sc_red_2: 1 }; if(SC.abate(c, m, J) === 'subiu') k++; } ok(Math.abs(k / 20000 - .15) < .012, 'chance no campo ' + (k / 200).toFixed(1) + '%');
  /* servidor de verdade */
  const PORT = '8044', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-sa-')), TK = cr.randomBytes(32).toString('hex'), P = nova(72, { id: 'char_a', name: 'a', race: 'human_fighter', charType: 'human_fighter', classe: 'warrior', level: 60 }); P.inv.consum = { sc_green_5: 1, gemstone_c: 100 };
  fs.writeFileSync(path.join(DIR, 'contas.json'), JSON.stringify({ contas: { a: { user: 'a', tokens: [{ h: cr.createHash('sha256').update(TK).digest('hex'), t: Date.now() }], dados: { rev: 1, chaves: {} }, pers: [P] } }, meta: { resets: [require('./reset_personagens.json').id] } }));
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0' }), stdio: ['ignore', 'ignore', 'inherit'] });
  for(let q = 0; q < 60; q++){ try { if((await fetch('http://localhost:' + PORT + '/status')).ok) break; } catch(e){} await esp(250); }
  const ws = new WebSocket('ws://localhost:' + PORT + '/ws'), ev = []; ws.on('message', d => ev.push(JSON.parse(d))); await new Promise(o => ws.on('open', o)); const manda = o => ws.send(JSON.stringify(o)), ult = f => ev.filter(f).pop();
  manda({ t: 'join', tk: TK, cid: 'char_a', nome: 'a', raca: 'human_fighter', arma: 'warrior', pmax: 100, mapa: 'cidade' }); await esp(1200); const antes = ult(m => m.t === 'prog');
  manda({ t: 'loja', k: 'sa', uid: 'w', alvo: 4682 }); await esp(500); const dep = ult(m => m.t === 'prog'), iv = ult(m => m.t === 'inv'); ok(iv.inv.items.find(i => i.uid === 'w').base === 'l2_4682' && ult(m => m.t === 'saok'), 'servidor: Focus montado (' + (iv.erro || iv.aviso) + ')'); ok(dep.nat.cr > antes.nat.cr + 5, 'servidor: critico ' + antes.nat.cr + '% -> ' + dep.nat.cr + '%');
  manda({ t: 'loja', k: 'cristal', cor: 'blue' }); await esp(300); ok(ult(m => m.t === 'inv').inv.consum.sc_blue_0 === 1, 'servidor: cristal entregue'); manda({ t: 'usar', id: 'sc_blue_0', m: 0 }); await esp(300); ok(/Mire num mob/.test((ult(m => m.t === 'chat') || {}).m), 'servidor: usar sem mob avisa');
  ws.close(); srv.kill(); await esp(300); fs.rmSync(DIR, { recursive: true, force: true }); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO PASSOU'); process.exit(falhas ? 1 : 0);
})();
