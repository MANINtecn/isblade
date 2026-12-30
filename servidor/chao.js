/* Itens no chao (29/12/2026, dono: "o item cai no chao e a gente clica para pegar"; 1a etapa da progressao por espolios).
   Regras do aCis: quem mais bateu tem preferencia por 15 s (chefe: 5 min), depois qualquer um pega; o item some em 10 min; em grupo, a adena e dividida
   por igual entre os membros perto e o item segue a regra que o lider escolheu (quem pega fica / sorteio / por vez).
   Tabela dos espolios: prototipo/data/espolios.json. O item so existe aqui ate alguem pegar: a mochila (inventario.js) so recebe em pega(). */
const fs = require('fs'), path = require('path');
let X = null, T = null, seq = 1;
const MAX = 400;                                                   /* por canal: passou disso, some o mais antigo */
function carrega(){ try { T = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'prototipo', 'data', 'espolios.json'), 'utf8')); } catch(e){ console.error('chao: sem espolios.json', e.message); } return T; }
carrega();
const faixa = (L, nv) => { let r = L[0]; for(const f of L) if(nv >= f.nv) r = f; return r; };
/* cada categoria sorteia no maximo 1 item (aCis); peso = 4o numero (sem ele, igual para todos) */
function rola(cats, mult, sai){
  for(const [ch, L] of cats){
    if(Math.random() * 100 >= ch * mult) continue;
    let r = Math.random() * L.reduce((s, d) => s + (d[3] || 1), 0), e = L[L.length - 1]; for(const d of L){ r -= d[3] || 1; if(r <= 0){ e = d; break; } }
    sai.push({ id: e[0], qtd: e[1] + Math.floor(Math.random() * (e[2] - e[1] + 1)) });
  }
}
/* o que o mob deixa: [{ id, qtd }] (adena entra por fora) */
function sorteia(tipo, nivel, cat, rate, rateChefe){
  const s = []; if(!T) return s; nivel = nivel || 1;
  if(cat === 'comum'){ rola(faixa(T.faixas, nivel).cats, rate, s); return s; }
  if(T.chefinhos && T.chefinhos[tipo]){ rola(T.chefinhos[tipo], rateChefe, s); return s; }      /* [30/12/2026] chefinho com lista propria (Kracha) */
  rola(faixa(T.chefes, nivel).cats, (cat === 'miniChefe' ? T.miniChefe : 1) * rateChefe, s);
  if(T.nativos[tipo]) rola(T.nativos[tipo], rateChefe, s);
  return s;
}
/* ---- chao ---- */
const linha = i => [i.id, i.k, i.q, i.x, i.z];
const ve = (i, J) => !i.so || (J.pers && J.pers.id === i.so);
function solta(c, L, x, z, K, o){                                  /* L = [{id, qtd}]; K = quem matou; o.chefe = protecao longa; o.so = so o dono ve (DG: cada um tem o seu) */
  o = o || {}; const t = X.agora(), M = c.chao || (c.chao = new Map()), novos = []; let a = Math.random() * 6.283;
  for(const d of L){
    if(!(d.qtd > 0)) continue; a += 2.4; const r = .55 + Math.random() * .95;
    const i = { id: seq++, k: d.id, q: d.qtd, x: Math.round((x + Math.sin(a) * r) * 100) / 100, z: Math.round((z + Math.cos(a) * r) * 100) / 100, dono: K.pers.id, prot: t + (o.chefe ? T.protecaoChefe : T.protecao), fim: t + T.some, so: o.so ? K.pers.id : '' };
    M.set(i.id, i); novos.push(i);
  }
  while(M.size > MAX) some(c, M.values().next().value);
  if(novos.length) avisa(c, novos[0], { t: 'chao', de: [Math.round(x * 100) / 100, Math.round(z * 100) / 100], l: novos.map(linha) });
  if(K.isBot || K.ia) novos.forEach((i, n) => setTimeout(() => { if(c.chao && c.chao.get(i.id) === i && c.jog.get(K.id) === K) pega(c, K, i.id, true); }, 1800 + n * 700));      /* bots recolhem o que derrubaram */
  return novos;
}
function avisa(c, i, o){ if(!i.so) return X.difunde(c, o); for(const P of c.jog.values()) if(ve(i, P)) X.envia(P, o); }
function some(c, i, v){ c.chao.delete(i.id); avisa(c, i, { t: 'chaosai', id: i.id, v: v || 0 }); }
function entra(c, J){ if(!c.chao || !c.chao.size) return; const l = [...c.chao.values()].filter(i => ve(i, J)).map(linha); if(l.length) X.envia(J, { t: 'chao', l }); }
const nome = k => k === 'adena' ? 'Adena' : ((X.Inv.loja().consumiveis[k] || {}).nome || k);
function ganha(P, k, q){                                            /* devolve quanto entrou na mochila */
  if(k === 'adena'){ X.Inv.garante(P.pers).adena += q; } else q = X.Inv.dar(P.pers, k, q);
  if(q){ X.envia(P, k === 'adena' ? { t: 'drop', adena: q, itens: [], cons: [] } : { t: 'drop', adena: 0, itens: [], cons: [{ id: k, qtd: q }] }); X.envia(P, { t: 'inv', inv: P.pers.inv }); } return q;
}
function pega(c, J, id, longe){
  const i = c.chao && c.chao.get(id | 0); if(!i || !J.pers || J.morto || !ve(i, J)) return;
  if(!longe && Math.hypot(J.x - i.x, J.z - i.z) > T.alcance) return X.envia(J, { t: 'chaonao', id: i.id, m: 'longe' });
  const g = X.grupoDe(J), t = X.agora(), donos = g ? [...g.membros.values()].filter(m => m.J && m.J.pers).map(m => m.J) : [J];
  if(t < i.prot && !donos.some(P => P.pers.id === i.dono)) return X.envia(J, { t: 'chaonao', id: i.id, m: 'dono', n: nome(i.k), q: i.q });
  const perto = donos.filter(P => c.jog.get(P.id) === P && Math.hypot(P.x - J.x, P.z - J.z) <= T.grupo);
  if(i.k === 'adena' && !i.so && perto.length > 1){ const q = Math.floor(i.q / perto.length); some(c, i, J.id); if(q > 0) for(const P of perto) ganha(P, 'adena', q); return X.grava(); }
  let Q = J;
  if(i.k !== 'adena' && !i.so && g && perto.length > 1){
    if(g.loot === 1) Q = perto[Math.floor(Math.random() * perto.length)];
    else if(g.loot === 2){ const k = perto.map(P => P.pers.id).sort(), n = k.indexOf(g.lootUlt); let prox = k.find(p => p > (g.lootUlt || '')); if(n >= 0) prox = k[(n + 1) % k.length]; Q = perto.find(P => P.pers.id === (prox || k[0])); g.lootUlt = Q.pers.id; }
  }
  const q = ganha(Q, i.k, i.q); if(!q) return X.envia(J, { t: 'chaonao', id: i.id, m: 'cheia' });
  some(c, i, J.id); if(g && !i.so) for(const P of perto) if(P !== Q) X.envia(P, { t: 'chat', n: 'Sistema', c: 's', m: Q.nome + ' obteve ' + (q > 1 ? q + ' ' : '') + nome(i.k) + '.' });
  X.grava();
}
function limpa(canais){ const t = X.agora(); for(const L of Object.values(canais)) for(const c of L) if(c.chao) for(const i of [...c.chao.values()]) if(t > i.fim) some(c, i); }
module.exports = { init: ctx => { X = ctx; }, carrega, tabela: () => T, sorteia, solta, entra, pega, limpa };
