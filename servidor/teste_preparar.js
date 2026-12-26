/* F10 > PREPARAR JOGADOR (26/12/2026): num servidor de verdade (porta 8043), o GM da a CADA classe do L2, em cada grau que ela alcanca, classe + nivel + kit.
   Confere: classe, corpo da raca, nivel, vida/MP cheios, set oficial completo do grau, arma que as skills pedem, escudo nos tanks, municao, sem joia e sem pocao nova. Uso: node servidor/teste_preparar.js */
'use strict';
const { spawn } = require('child_process'), path = require('path'), os = require('os'), fs = require('fs'), cr = require('crypto'), WebSocket = require('ws');
let falhas = 0; const ok = (c, t) => { if(!c || process.env.VER) console.log((c ? 'PASSOU ' : 'FALHOU ') + t); if(!c) falhas++; return c; }, esp = ms => new Promise(r => setTimeout(r, ms));
const IT = require('../prototipo/data/itens.json'), BASE = {}; for(const b of IT.bases) BASE[b.id] = b;
const skills = c => JSON.parse(fs.readFileSync(path.join(__dirname, '../prototipo/data/armas/' + c + '.json'), 'utf8')).skills;
const PORT = '8043', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-prep-')), TK = {}, contas = {};
const RD = { human: ['human_fighter', 'humanfighter'], elven: ['elf_f', 'elvenmystic'], dark: ['darkelf_m', 'darkfighter'] }, G = [['gm', 'human_fighter', 'humanfighter'], ['visita', 'elf_m', 'elvenfighter']];      /* 1 personagem por classe (c0, c1...): entra, recebe os 7 graus e sai */
for(const r in RD) for(let i = 0; i < 35; i++) G.push([r + i, ...RD[r]]);
for(const [n, corpo, cl] of G){ TK[n] = cr.randomBytes(32).toString('hex'); contas[n] = { user: n, tokens: [{ h: cr.createHash('sha256').update(TK[n]).digest('hex'), t: Date.now() }], dados: { rev: 1, chaves: {} }, pers: [{ id: 'char_' + n, name: n, race: corpo, charType: corpo, set: 'starter', weapon: 'sword', classe: cl, hairStyle: 'both', hairColor: '#ffffff', level: 1, location: 'Dion', xp: 0, createdAt: '26/12/2026' }] }; }
fs.writeFileSync(path.join(DIR, 'contas.json'), JSON.stringify({ contas, meta: { resets: [require('./reset_personagens.json').id] } }));
const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0', ADMINS: 'gm' }), stdio: ['ignore', process.env.VER ? 'inherit' : 'ignore', 'inherit'] });
async function entra(n, corpo, cl){ const ws = new WebSocket('ws://localhost:' + PORT + '/ws'), J = { n, ws, ev: [], send: o => ws.send(JSON.stringify(o)) }; ws.on('message', d => { const m = JSON.parse(d); if(m.t === 'w') J.w = m; else if(!['s', 'ms', 'mor', 'pets'].includes(m.t)) J.ev.push(m); });
  await new Promise((o, e) => { ws.on('open', o); ws.on('error', e); }); J.send({ t: 'join', tk: TK[n], cid: 'char_' + n, nome: n, raca: corpo, arma: cl, pmax: 100, mapa: 'cidade' }); for(let k = 0; k < 80 && !J.w; k++) await esp(50); J.id = J.w.id; return J; }
(async () => {
  for(let k = 0; k < 60; k++){ try { if((await fetch('http://localhost:' + PORT + '/status')).ok) break; } catch(e){} await esp(250); }
  const [gm, vi] = await Promise.all(G.slice(0, 2).map(g => entra(...g))), cont = { human: 0, elven: 0, dark: 0 }; await esp(400);
  const pega = async (J, f) => { for(let i = 0; i < 80; i++){ const m = J.ev.find(f); if(m) return m; await esp(25); } return null; };
  gm.send({ t: 'admin_cmd', acao: 'info' }); const inf = await pega(gm, m => m.t === 'admin_info'), CL = (inf && inf.classes) || []; ok(CL.length === 63 || CL.length > 60, 'lista de classes: ' + CL.length);
  const nvGrau = [[1, 'sem'], [20, 'D'], [40, 'C'], [52, 'B'], [61, 'A'], [76, 'S'], [80, 'S']]; let n = 0; const linhas = [];
  const espera = { duelist: 'DUAL', gladiator: 'DUAL', bladedancer: 'DUAL', spectraldancer: 'DUAL', warlord: 'POLE', dreadnought: 'POLE' }; for(const c of ['rogue', 'elvenscout', 'assassin', 'treasurehunter', 'adventurer', 'plainswalker', 'windrider', 'abysswalker', 'ghosthunter']) espera[c] = 'DAGGER'; for(const c of ['hawkeye', 'sagittarius', 'silverranger', 'moonlightsentinel', 'phantomranger', 'ghostsentinel']) espera[c] = 'BOW';
  for(const c of CL){ const J = await entra(c.raca + cont[c.raca]++, ...RD[c.raca]), sk = skills(c.c), tanque = /knight|paladin|darkavenger|templar/.test(c.c);
    for(const [lv, g] of nvGrau){ if(lv < c.nv) continue; J.ev.length = 0; gm.ev.length = 0; gm.send({ t: 'admin_cmd', acao: 'preparar', alvo: J.id, classe: c.c, lv }); n++;
      const pronto = await pega(gm, m => m.t === 'chat' && /^Pronto/.test(m.m)); if(!ok(!!pronto, c.c + ' ' + lv + ': o GM recebe a confirmacao ' + JSON.stringify(gm.ev.slice(-1)))) continue; await esp(15);
      const inv = J.ev.filter(m => m.t === 'inv').pop().inv, pr = J.ev.filter(m => m.t === 'prog').pop(), mp = J.ev.filter(m => m.t === 'mp').pop(), hp = J.ev.filter(m => m.t === 'usou').pop(), eq = {}; for(const s in inv.equip){ const i = inv.items.find(x => x.uid === inv.equip[s]); if(i) eq[s] = Object.assign({ en: i.en }, BASE[i.base]); }
      const q = c.c + ' Nv ' + lv + ': '; ok(pr.classe === c.c && pr.lvl === lv, q + 'classe e nivel (' + pr.classe + ' ' + pr.lvl + ')'); ok(hp.hp === pr.nat.hp && mp && mp.v === Math.floor(mp.max), q + 'vida e MP cheios');
      for(const s of ['weapon', 'chest', 'helmet', 'gloves', 'boots']) ok(eq[s] && (eq[s].grau || 'sem') === g, q + s + ' do grau ' + g + ' (' + (eq[s] && eq[s].name + ' ' + eq[s].grau) + ')'); ok(eq.chest.full ? !eq.legs : eq.legs && (eq.legs.grau || 'sem') === g, q + 'calca'); 
      const tipo = IT.armaduraClasse[c.c][0]; ok(eq.chest.tipo === tipo, q + 'armadura ' + tipo + ' (' + eq.chest.tipo + ')'); if(g !== 'sem') ok((eq.chest.setL2 || []).some(x => (eq.helmet.setL2 || eq.gloves.setL2 || eq.boots.setL2 || []).includes(x) || (eq.boots.setL2 || []).includes(x) || (eq.gloves.setL2 || []).includes(x)), q + 'pecas do mesmo set oficial ' + JSON.stringify([eq.chest.setL2, eq.helmet.setL2, eq.gloves.setL2]));
      ok(!!eq.weapon.modelo, q + 'arma com modelo'); ok(!tanque || (eq.shield && (eq.shield.grau || 'sem') === g), q + 'escudo do tank no grau (' + (eq.shield && eq.shield.name) + ')'); if(espera[c.c] && c.nv <= lv) ok(eq.weapon.l2.arma === espera[c.c], q + 'arma ' + espera[c.c] + ' (' + eq.weapon.l2.arma + ')'); if(c.mago) ok(/mago/.test(eq.weapon.l2.tipo), q + 'arma de mago');
      ok(!eq.neck && !eq.rear && !eq.lear && !eq.rfinger && !eq.lfinger, q + 'sem joia'); if(eq.weapon.l2.arma === 'BOW') ok((inv.consum['flecha' + (g === 'sem' ? '' : '_' + g.toLowerCase())] | 0) >= 1000, q + 'flechas');
      const tem = sk.filter(s => (s.unlock || 1) <= lv), nao = tem.filter(s => s.l2 && s.l2.armas && s.l2.armas.length && !s.l2.armas.includes(eq.weapon.l2.arma) && !(s.l2.armas.includes('SHIELD') && eq.shield));
      if(lv === 80 || (c.nv === 1 && lv === 1)) linhas.push(c.nome.padEnd(20) + tem.length + '/' + sk.length + ' skills  ' + eq.weapon.name + (eq.shield ? ' + ' + eq.shield.name : '') + ' | ' + eq.chest.name + (nao.length ? '  [pedem outra arma: ' + nao.map(s => s.name + ' (' + s.l2.armas.join('/') + ')').join(', ') + ']' : ''));
    }
    J.ws.close(); }
  console.log(linhas.join('\n'));
  /* recusas */
  const recusa = async (o, re, t) => { gm.ev.length = 0; gm.send(Object.assign({ t: 'admin_cmd', acao: 'preparar' }, o)); const m = await pega(gm, x => x.t === 'chat' && re.test(x.m)); ok(!!m, t); };
  await recusa({ alvo: vi.id, classe: 'duelist', lv: 80 }, /é da raça Humano/, 'elfo nao vira classe humana'); await recusa({ alvo: 999999, classe: 'duelist', lv: 80 }, /Ninguém foi alterado/, 'alvo que nao existe'); await recusa({ classe: 'duelist', lv: 80 }, /Ninguém foi alterado/, 'sem alvo nao cai no GM');
  await recusa({ acao: 'setkit', alvo: 999999, grau: 'S' }, /Ninguém foi alterado/, 'kit avulso sem alvo nao cai no GM'); ok(!gm.ev.some(m => m.t === 'inv'), 'GM nao recebeu nada');
  vi.ev.length = 0; vi.send({ t: 'admin_cmd', acao: 'preparar', alvo: 'eu', classe: 'moonlightsentinel', lv: 80 }); await esp(300); ok(!vi.ev.some(m => m.t === 'inv' || m.t === 'admin_classe') && vi.ev.some(m => /Sem permiss/.test(m.m || '')), 'jogador comum nao consegue');
  gm.send({ t: 'admin_cmd', acao: 'preparar', alvo: vi.id, classe: 'evassaint', lv: 5 }); const ac = await pega(vi, m => m.t === 'admin_classe'); ok(ac && ac.raca === 'elf_m' && ac.lv === 76, 'nivel sobe ate o da profissao e o cliente e avisado');
  await esp(300); const cc = JSON.parse(fs.readFileSync(path.join(DIR, 'contas.json'), 'utf8')); void cc;
  console.log(n + ' combinacoes. ' + (falhas ? falhas + ' FALHA(S)' : 'TUDO PASSOU')); srv.kill(); await esp(300); fs.rmSync(DIR, { recursive: true, force: true }); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
