'use strict';
/* PRIME DE DION (26/12/2026, dono): todo dia das 20h as 22h nasce um chefe de endgame a cada 20 min em volta de Dion; as 22h quem sobrou vai embora.
   Regras do dono: premio = Bau da Prime. 2 para quem e do cla que mais causou dano, 1 para todo o resto que estiver VIVO no alcance do chefe quando ele cair
   (outro cla que bateu, cla que so chegou perto, jogador sozinho). Em volta do chefe vale PvP livre, sem flag e sem karma.
   Agenda, lugares e status em prime_dados.json. Estado do dia em <DATA_DIR>/prime.json (fora do git): a VPS reinicia o servidor a cada atualizacao e o chefe volta com a vida que tinha.
   Os chefes existem so no canal 1 da cidade (como a siege). */
const fs = require('fs'), path = require('path');
let D = null, ARQ = null, H = null, faltaAntes = null, sujo = false, ultGrava = 0;
let E = { dia: '', feitos: {}, avisados: {}, vidaPct: 100, vivos: {} };      /* vivos[id] = { hp (fracao 0..1), manual, ate, x, z, dano: { unidade: total }, nomes: { unidade: nome } } */
const mobs = new Map();                                                       /* id do chefe -> { W, m, guardas: [{ m, t }], ultHit } */

const min = h => { const [a, b] = h.split(':'); return a * 60 + +b; };
const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function relogio(ms){ const p = {}; for(const q of FMT.formatToParts(new Date(ms))) p[q.type] = q.value; return { dia: p.year + '-' + p.month + '-' + p.day, m: +p.hour * 60 + +p.minute + +p.second / 60 }; }
const vez = (c, dia) => !c.vez || Math.floor(Date.parse(dia + 'T12:00:00Z') / 864e5) % c.vez[1] === c.vez[0];      /* 21h20: um dia o Gordon, no outro o anjo do Baium */
const lac = c => !c.lacaios ? [] : (Array.isArray(c.lacaios) ? c.lacaios : [c.lacaios]).flatMap(l => Array.from({ length: l.n }, () => l));
const chefe = id => D.chefes.find(c => c.id === id);
function grava(){ if(!ARQ) return; sujo = false; ultGrava = Date.now(); try { fs.mkdirSync(path.dirname(ARQ), { recursive: true }); fs.writeFileSync(ARQ + '.tmp', JSON.stringify(E, null, 1)); fs.renameSync(ARQ + '.tmp', ARQ); } catch(e){ console.error('prime: nao salvou', e.message); } }
function init(dir, h){
  D = JSON.parse(fs.readFileSync(path.join(__dirname, 'prime_dados.json'), 'utf8')); H = h; ARQ = dir ? path.join(dir, 'prime.json') : null; mobs.clear(); faltaAntes = null;
  E = { dia: '', feitos: {}, avisados: {}, vidaPct: 100, vivos: {} }; try { Object.assign(E, JSON.parse(fs.readFileSync(ARQ, 'utf8'))); } catch(e){}
  for(const id in E.vivos) if(!chefe(id) || !chefe(id).ativo) delete E.vivos[id];
}
/* ---- agenda ---- */
function chama(id, op){
  const c = chefe(id); if(!c) return 'Chefe desconhecido: ' + id + '.'; if(!c.ativo) return c.nome + ' ainda não está pronto.'; if(E.vivos[id]) return c.nome + ' já está no mapa.';
  op = op || {}; E.vivos[id] = { hp: 1, manual: op.manual ? 1 : 0, ate: op.ate || 0, x: op.x === undefined ? c.x : op.x, z: op.z === undefined ? c.z : op.z, dano: {}, nomes: {} };
  H.aviso(c.nome + ' apareceu' + (op.x === undefined ? ' nos ' + c.local : ' em Dion') + '! A área em volta é zona de guerra. Veja no mapa (M).', 'chegou'); grava(); return '';
}
function some(id){ const k = mobs.get(id); if(k){ k.W.mobs.delete(k.m.id); for(const g of k.guardas) if(g.m) k.W.mobs.delete(g.m.id); mobs.delete(id); } }
function encerra(txt){ const L = Object.keys(E.vivos); for(const id of L){ some(id); delete E.vivos[id]; } if(L.length && txt) H.aviso(txt.replace('%', L.map(id => chefe(id).nome).join(', ')), 'fim'); grava(); return L.length; }
function tick(ms){
  ms = ms || Date.now(); const r = relogio(ms), ini = min(D.inicio), fim = min(D.fim), dentro = r.m >= ini && r.m < fim;
  if(E.dia !== r.dia){ E.dia = r.dia; E.feitos = {}; E.avisados = {}; faltaAntes = null; sujo = true; }
  const ativos = D.chefes.filter(c => c.ativo && vez(c, r.dia)); if(!ativos.length) return;
  for(const n of D.avisoMin){ const k = 'ini' + n; if(!E.avisados[k] && r.m >= ini - n && r.m < ini - n + 1){ E.avisados[k] = 1; sujo = true; H.aviso('A Prime de Dion começa em ' + n + (n === 1 ? ' minuto.' : ' minutos.') + ' Reúna o seu clã!'); } }
  for(const c of ativos){
    const h = min(c.hora), k = 'ch' + c.id;
    if(!E.avisados[k] && !E.feitos[c.id] && r.m >= h - D.avisoChefeMin && r.m < h){ E.avisados[k] = 1; sujo = true; H.aviso(c.nome + ' aparece em ' + D.avisoChefeMin + ' minutos nos ' + c.local + '.'); }
    if(dentro && r.m >= h && !E.feitos[c.id] && !E.vivos[c.id]){ E.feitos[c.id] = 'nasceu'; chama(c.id); }
  }
  for(const id of Object.keys(E.vivos)){ const v = E.vivos[id]; if(v.manual ? ms > v.ate : !dentro){ some(id); delete E.vivos[id]; sujo = true; H.aviso(chefe(id).nome + ' foi embora de Dion.' + (v.manual ? '' : ' A Prime de hoje terminou.'), 'fim'); } }
  if(sujo && ms - ultGrava > 5000) grava();
}
/* ---- chefe no mundo de Dion do canal 1 ---- */
function poe(W, tipo, x, z, dono){
  const T = H.tipo(tipo), X = W.xf || { x: 0, z: 0, y: 0 }; if(!T) return null;
  const wx = x + X.x, wz = z + X.z; let y = null; for(let h = 40; h > -115 && y === null; h -= 2.5) y = W.G.chao(wx, wz, h + X.y); if(y === null) return null;
  const m = { id: W.novoId ? W.novoId() : W.prox++, dif: W.difMapa, tipo, T, x: wx, z: wz, y, hx: wx, hz: wz, hy: y, f: Math.random() * 6.283, agr: true, visao: 14, engaj: false, volta: false, vt: 0, st: 0, stT: 0, alvo: 0, dano: new Map(), foco: null, morto: false, mT: 0, chefe: true, prime: dono };
  const st = H.status(tipo); m._st = Object.assign({}, st); m.max = m.hp = st.hpMax; W.mobs.set(m.id, m); return m;
}
function sincroniza(W, t){
  if(!W) return;
  for(const id in E.vivos){
    const v = E.vivos[id], c = chefe(id); let k = mobs.get(id);
    if(k && (k.W !== W || !W.mobs.has(k.m.id))){ mobs.delete(id); k = null; }
    if(!k){
      H.poeStatus(c.tipo, c.st); const m = poe(W, c.tipo, v.x, v.z, id); if(!m){ console.error('prime: sem chao para', id); delete E.vivos[id]; continue; }
      m.max = Math.max(1, Math.round(m._st.hpMax * E.vidaPct / 100)); m._st.hpMax = m.max; m.hp = Math.max(1, Math.round(m.max * v.hp));
      m.aoFerir = (jid, d) => { if(c.falas && H.fala){ if(!k.falou){ k.falou = 1; for(const f of c.falas.primeira || []) H.fala(c.nome, f); } else if(c.falas.golpe && Math.random() < .01) H.fala(c.nome, c.falas.golpe); } bateu(id, jid, d, m); };      /* Core.java: fala no primeiro golpe e em 1 de cada 100 */ k = { W, m, guardas: [], ultHit: t };
      for(const l of lac(c)) k.guardas.push({ m: null, t: 0, l }); mobs.set(id, k);
    }
    v.hp = k.m.hp / k.m.max;
    if(k.m.hp < k.m.max && !k.m.engaj && t - k.ultHit > 300){ k.m.hp = k.m.max; v.hp = 1; v.dano = {}; v.nomes = {}; sujo = true; }      /* 5 min sem ninguem bater: recupera e zera a disputa */
    k.guardas.forEach((g, i) => {
      if(g.m && g.m.morto && t - g.m.mT > 7){ W.mobs.delete(g.m.id); g.m = null; g.t = t + g.l.volta - 7; }
      if(!g.m && t >= g.t){ const a = i / k.guardas.length * 6.283, X = W.xf || { x: 0, z: 0 }, rr = c.anel || 6; g.m = poe(W, g.l.tipo, k.m.x - X.x + Math.sin(a) * rr, k.m.z - X.z + Math.cos(a) * rr, ''); if(g.m) g.m.lacaio = id; else g.t = t + 10; }
    });
  }
  for(const m of [...W.mobs.values()]) if(m.prime && m.morto && t - m.mT > 20) W.mobs.delete(m.id);      /* o corpo fica um pouco, como no L2 */
}
function bateu(id, jid, d, m){ const v = E.vivos[id], u = v && H.unidade(jid); if(!u || !(d > 0)) return; v.dano[u.id] = (v.dano[u.id] || 0) + d; v.nomes[u.id] = u.nome; const k = mobs.get(id); if(k) k.ultHit = H.agora(); sujo = true; }
/* o chefe caiu: devolve [{ J, n, topo }] e quem venceu a disputa */
function morreu(m, jogadores){
  const id = m.prime, v = E.vivos[id], c = chefe(id); if(!v) return null;
  const _f = c.falas && H.fala && (c.falas.morte || []).forEach(f => H.fala(c.nome, f)), L = Object.entries(v.dano).sort((a, b) => b[1] - a[1]), topo = L.length ? L[0][0] : '', tot = L.reduce((s, q) => s + q[1], 0) || 1, k = mobs.get(id);
  const quem = jogadores.filter(J => J.pers && !J.isBot && !J.morto && J.hp > 0 && Math.hypot(J.x - m.x, J.z - m.z) <= D.raioBau).map(J => { const t = H.unidade(J.id).id === topo; return { J, topo: t, n: t ? D.bausTopo : D.bausPresente }; });
  if(k) for(const g of k.guardas) if(g.m) k.W.mobs.delete(g.m.id); mobs.delete(id); delete E.vivos[id]; if(!v.manual) E.feitos[id] = 'morto'; grava();
  return { nome: c.nome, topo: v.nomes[topo] || '', pct: Math.round((L.length ? L[0][1] : 0) / tot * 100), quem, disputa: L.slice(0, 5).map(q => ({ nome: v.nomes[q[0]], pct: Math.round(q[1] / tot * 100) })) };
}
/* zona de guerra: circulo parado em volta do lugar onde o chefe nasceu (x, z do mundo) */
function guerra(x, z, xf){ const X = xf || H.xf(); for(const id in E.vivos){ const v = E.vivos[id]; if(Math.hypot(x - X.x - v.x, z - X.z - v.z) <= D.raioGuerra) return id; } return ''; }
function placar(id){ const v = E.vivos[id]; if(!v) return []; const tot = Object.values(v.dano).reduce((a, b) => a + b, 0) || 1; return Object.entries(v.dano).sort((a, b) => b[1] - a[1]).slice(0, 3).map(q => [v.nomes[q[0]], Math.round(q[1] / tot * 100), q[0]]); }
function estado(ms){
  const r = relogio(ms || Date.now()), L = Object.keys(E.vivos).map(id => { const v = E.vivos[id], c = chefe(id); return { id, nome: c.nome, x: v.x, z: v.z, hp: Math.ceil(v.hp * 100), m: mobs.has(id) ? mobs.get(id).m.id : 0, p: placar(id).map(q => [q[0], q[1]]) }; });
  const prox = D.chefes.filter(c => c.ativo && vez(c, r.dia) && !E.feitos[c.id] && min(c.hora) > r.m).sort((a, b) => min(a.hora) - min(b.hora))[0];
  return { t: 'prime', raio: D.raioGuerra, bau: D.raioBau, L, prox: prox && r.m >= min(D.inicio) - 30 ? { nome: prox.nome, hora: prox.hora, x: prox.x, z: prox.z } : null };
}
function vida(pct){ pct = Math.max(1, Math.min(1000, Math.round(+pct || 0))); E.vidaPct = pct; for(const [id, k] of mobs){ const f = k.m.hp / k.m.max; k.m.max = Math.max(1, Math.round(H.status(chefe(id).tipo).hpMax * pct / 100)); k.m._st.hpMax = k.m.max; k.m.hp = Math.max(1, Math.round(k.m.max * f)); } grava(); return pct; }
/* /prime no chat do GM */
function comando(a, b, J){
  if(!a) return 'Prime ' + D.inicio + ' às ' + D.fim + ' | no mapa: ' + (Object.keys(E.vivos).map(id => chefe(id).nome + ' ' + Math.ceil(E.vivos[id].hp * 100) + '%').join(', ') || 'ninguém') + ' | vida ' + E.vidaPct + '% | hoje: ' + (Object.keys(E.feitos).join(', ') || 'nada') + ' | use: //prime ' + D.chefes.map(c => c.id).join(' | ') + ' [aqui], //prime fim, //prime vida 50';
  if(a === 'fim') return encerra('% foi embora de Dion.') ? 'Chefes retirados.' : 'Nenhum chefe da Prime no mapa.';
  if(a === 'vida') return +b > 0 ? 'Vida dos chefes da Prime: ' + vida(b) + '%.' : 'Use: /prime vida 50 (porcentagem da vida nativa).';
  const X = H.xf(), aqui = b === 'aqui' && J ? { x: Math.round(J.x - X.x), z: Math.round(J.z - X.z) } : {};
  if(aqui.x !== undefined && (Math.abs(aqui.x) > 680 || Math.abs(aqui.z) > 690)) return 'Você precisa estar em Dion.';
  return chama(a, Object.assign({ manual: 1, ate: Date.now() + 3600e3 }, aqui)) || chefe(a).nome + ' no mapa por 1 hora.';
}
module.exports = { init, tick, sincroniza, morreu, guerra, estado, comando, chama, encerra, vida, relogio, cfg: () => D, temVivo: () => Object.keys(E.vivos).length > 0, _E: () => E, _mobs: mobs };
