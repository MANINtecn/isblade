'use strict';
/* node servidor/teste_reset.js : zerar o servidor (reset_personagens.json) apaga personagens, armazem, clas e dono do castelo, guarda copias, mantem contas e a agenda, e nao repete ao reiniciar. */
const fs = require('fs'), os = require('os'), path = require('path'), cr = require('crypto'), { spawn } = require('child_process');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'isb-reset-')), PORT = '8031', B = 'http://localhost:' + PORT, ID = require('./reset_personagens.json').id, TK = 'ab'.repeat(32);
const arq = n => path.join(DIR, n), le = n => JSON.parse(fs.readFileSync(arq(n), 'utf8')), esp = ms => new Promise(r => setTimeout(r, ms)); let falhas = 0;
const ok = (c, t) => { console.log((c ? 'ok      ' : 'FALHOU  ') + t); if(!c) falhas++; };
const P = { id: 'char_velho', name: 'Velho', race: 'human_fighter', charType: 'human_fighter', set: 'starter', weapon: 'sword', classe: 'humanfighter', level: 60, xp: 0, cla: 'c1', inv: { items: [], equip: {}, adena: 9e6, consum: {} } };
fs.writeFileSync(arq('contas.json'), JSON.stringify({ contas: { a: { user: 'a', tokens: [{ h: cr.createHash('sha256').update(TK).digest('hex'), t: Date.now() }], arm: { items: [], adena: 5e6 }, dados: { rev: 3, chaves: { 'isblade_characters': JSON.stringify([P]), 'isblade.skillSel.char_velho': '1', 'isblade.volume': '7' } }, pers: [P] } }, meta: { resets: ['2026-11-02-classes'] } }));
fs.writeFileSync(arq('clas.json'), JSON.stringify({ clas: { c1: { id: 'c1', nome: 'Antigo', sigla: 'ANT', lider: 'char_velho', membros: { char_velho: 'Velho' }, criado: 1 } } }));
const quando = Date.now() + 864e5; fs.writeFileSync(arq('siege.json'), JSON.stringify({ dono: 'c1', cfg: { minMembros: 7 }, insc: { c1: { total: 9, quem: {} } }, agenda: { quando, semanal: true }, andamento: null, historico: ['x'] }));
const api = async (m, u, b) => (await fetch(B + u, { method: m, headers: { authorization: 'Bearer ' + TK, 'content-type': 'application/json' }, body: b && JSON.stringify(b) })).json();
async function sobe(){ const s = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: Object.assign({}, process.env, { PORT, DATA_DIR: DIR, IA: '0' }), stdio: 'ignore' }); for(let i = 0; i < 60; i++){ await esp(250); try { await fetch(B + '/status'); return s; } catch(e){} } s.kill(); throw new Error('servidor nao subiu'); }
(async () => {
  let s = await sobe(); try {
    ok(((await api('GET', '/api/personagens')).pers || []).length === 0, 'conta continua entrando e sem personagens');
    const n = await api('POST', '/api/personagens', { name: 'Velho', race: 'human_fighter', charType: 'human_fighter', classe: 'humanfighter' });
    ok(n.char && n.char.level === 1, 'o nome antigo fica livre e o novo nasce no nivel 1'); await esp(900);
    const D = le('contas.json'); ok(!D.contas.a.arm && D.contas.a.dados.chaves['isblade.volume'] === '7' && !D.contas.a.dados.chaves['isblade.skillSel.char_velho'], 'armazem e progresso apagados, ajustes da conta ficam');
    ok(!Object.keys(le('clas.json').clas).length, 'clas apagados'); const S = le('siege.json'); ok(!S.dono && !Object.keys(S.insc).length && S.agenda.quando === quando && S.cfg.minMembros === 7, 'castelo do servidor, agenda e regras ficam');
    ok(le('contas.antes_reset_' + ID + '.json').contas.a.arm.adena === 5e6 && le('clas.antes_reset_' + ID + '.json').clas.c1 && le('siege.antes_reset_' + ID + '.json').dono === 'c1', 'copias guardadas');
    s.kill(); await esp(600); s = await sobe(); ok(((await api('GET', '/api/personagens')).pers || []).length === 1, 'reiniciar nao zera de novo');
  } finally { s.kill(); } console.log(falhas ? falhas + ' falha(s)' : 'tudo certo'); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
