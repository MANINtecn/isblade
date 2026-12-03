/* Simulador de combate L2 (dono 03/12/2026: "lvl 1 mato mob lvl 30 com facilidade e solo boss lvl 35").
   Mede, com as MESMAS formulas do servidor (servidor/status_l2.js), quantos golpes o jogador precisa para matar e quantos aguenta,
   por classe e nivel, contra os mobs do L2 do jogo e os chefes (como estao hoje e com os status reais do aCis).
   Uso (na pasta prototipo): node tools/simular_combate_l2.js            — so mede, nao muda nada. */
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..'), SL2 = require(path.join(RAIZ, '..', 'servidor', 'status_l2.js'));
const N = SL2.carrega(RAIZ), D = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', 'dungeon.json'), 'utf8')).mobs;
const ACIS = 'C:/TECX SOFTHOUSE/L2 IKARUS INTERCROW/L2 IKARUS PVP 300x/aCis 384 Dev V4/aCis 384 Dev V4/gameserver/data/xml/npcs';      /* mesma fonte do tools/l2_dados/extrair_status_l2.py */

/* status reais do aCis para os chefes do jogo (RaidBoss) que o extrator ainda nao le */
function realAcis(id){
  for(const f of fs.readdirSync(ACIS)){
    const t = fs.readFileSync(path.join(ACIS, f), 'utf8'), i = t.indexOf('<npc id="' + id + '"'); if(i < 0) continue;
    const b = t.slice(i, t.indexOf('</npc>', i)), g = k => { const r = new RegExp('name="' + k + '" val="([\\d.]+)"').exec(b); return r ? +r[1] : 0; };
    const s = {}; for(const k of ['hp', 'mp', 'pAtk', 'pDef', 'mAtk', 'mDef', 'atkSpd', 'crit', 'str', 'con', 'dex', 'int', 'wit', 'men']) s[k] = g(k); s.nivel = g('level'); return s;
  }
}
const media = (f, n) => { let s = 0; for(let i = 0; i < n; i++) s += f(); return s / n; };
const golpe = (A, V) => media(() => SL2.fisico(A, V).dano, 400);
const magia = (A, V, p) => media(() => SL2.magico(A, V, p).dano, 400);
const pad = (x, n) => String(x).padStart(n);

const CLASSES = ['humanfighter', 'humanmystic', 'knight', 'humanwizard'];
const NIVEIS = [1, 10, 20];
const MOBS = Object.keys(D).filter(k => D[k].l2 && D[k].l2.tipo === 'Monster').sort((a, b) => D[a].l2.nivel - D[b].l2.nivel);
const ALVOS_MOB = ['l2_young_red_keltir', 'l2_goblin_raider', 'l2_spore_fungus', 'l2_hook_spider', 'l2_lirein_elder', 'l2_dion_grizzly', 'l2_watchman_of_the_plains'];

function linha(cl, lv, tipo, sM, rotulo){
  const sA = SL2.statusBot(cl, lv, 'sem'), mag = SL2.ehMago(cl);
  const dA = mag ? magia(sA, sM, 12) : golpe(sA, sM), dM = golpe(sM, sA);
  console.log(pad(cl, 13), pad('Nv' + lv, 5), pad(rotulo || tipo.replace('l2_', ''), 26), pad('Nv' + sM.lv, 5), pad(sM.hpMax, 7), pad(Math.round(dA), 7), pad(Math.ceil(sM.hpMax / Math.max(1, dA)), 7), '|', pad(sA.hpMax, 5), pad(Math.round(dM), 6), pad(Math.ceil(sA.hpMax / Math.max(1, dM)), 6));
}
const cab = () => console.log(pad('classe', 13), pad('nivel', 5), pad('alvo', 26), pad('nv', 5), pad('HP', 7), pad('dano', 7), pad('golpes', 7), '|', pad('HPjog', 5), pad('tapa', 6), pad('aguenta', 6));

console.log('=== JOGADOR (equipamento inicial, sem soulshot; mago = magia de poder 12) x MOBS DO L2 ===');
console.log('dano = media por golpe | golpes = para matar | tapa = dano do mob por golpe | aguenta = golpes do mob ate morrer\n'); cab();
for(const cl of CLASSES) for(const lv of NIVEIS) for(const t of ALVOS_MOB) linha(cl, lv, t, SL2.statusMob(t, D[t].l2.nivel));

console.log('\n=== CHEFES: como estao HOJE (o extrator so le "Monster": o RaidBoss cai na media do nivel) x STATUS REAIS do aCis ===\n'); cab();
for(const t of ['l2_zombie_lord_farakelsus', 'l2_lizardmen_leader_hellion']){
  const hoje = SL2.statusMob(t, D[t].l2.nivel); N.mobs[t] = realAcis(D[t].l2.id); const real = SL2.statusMob(t); delete N.mobs[t];
  const golpes = D[t].golpes || [];
  for(const cl of CLASSES) for(const lv of [1, 10, 20, 40]){
    linha(cl, lv, t, hoje, t.replace('l2_', '').slice(0, 18) + ' HOJE');
    linha(cl, lv, t, real, t.replace('l2_', '').slice(0, 18) + ' REAL');
  }
  console.log('  golpes marcados (multiplicador sobre o tapa):', golpes.map(g => g.nome + ' x' + (g.mul || 1)).join(', '), '\n');
}

console.log('=== SKILLS QUE NAO PASSAM PELA FORMULA DO L2 (o servidor usa o dano que o cliente manda, ate 2500) ===');
for(const f of fs.readdirSync(path.join(RAIZ, 'data', 'armas')).filter(f => f.endsWith('.json'))){
  const a = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', 'armas', f), 'utf8')), sk = a.skills || [];
  const fora = sk.filter(s => !(s.l2 && s.niveis)).map(s => s.nome || s.name || s.id);
  if(fora.length) console.log(' ', f.replace('.json', '').padEnd(15), fora.length + '/' + sk.length, ':', fora.join(', '));
}
