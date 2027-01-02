'use strict';
/* Inventario e ADENA com autoridade do SERVIDOR (por personagem: pers.inv = { items: [{uid, base, rar, stats}], equip: {slot: uid}, adena }).
   O cliente so PEDE (equipar / tirar / descartar) e recebe o estado; nao consegue criar item nem adena (antes ficava no navegador e dava para forjar pelo F12).
   Itens com as mesmas regras do cliente (prototipo/data/itens.json): status da base x multiplicador da raridade + extras sorteados.
   [03/12] Como no L2: qualquer classe equipa qualquer arma/armadura (item do L2 nao muda pers.weapon). Drops: adena em todo abate; chance de item em mob comum; item garantido em
   mini-chefe, chefe de campo e chefe (dungeon.json -> drops); raridade melhor nas dificuldades maiores (difficulties[].rarityBoost) e nos chefes.
   Graus (itens.json -> graus): Sem grau / D / C...; grau acima do nivel equipa com penalidade de grau (status_l2.js); o grau que cai depende do mapa/dificuldade (dungeon.json -> drops.graus / grausChefe). */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DADOS = path.join(__dirname, '..', 'prototipo', 'data');
const SC = require('./soul_crystal');      /* [sa 26/12/2026] SA da arma */
let D = null, DG = null, LJ = null, TR = null;
function carrega(){
  try { D = JSON.parse(fs.readFileSync(path.join(DADOS, 'itens.json'), 'utf8')); } catch(e){ console.error('inventario: sem itens.json', e.message); }
  try { DG = JSON.parse(fs.readFileSync(path.join(DADOS, 'dungeon.json'), 'utf8')); } catch(e){ DG = null; }
  try { TR = JSON.parse(fs.readFileSync(path.join(DADOS, 'l2_tiros.json'), 'utf8')).armas; } catch(e){ TR = null; }      /* [soulshot 05/12/2026] tiros gastos por ataque de cada arma (aCis) */
  try { LJ = JSON.parse(fs.readFileSync(path.join(DADOS, 'loja.json'), 'utf8')); } catch(e){ LJ = null; console.error('inventario: sem loja.json', e.message); }
  /* [fase5 02/12/2026] loja do L2: Galladucci vende o equipamento Sem grau e Mammon o grau D, ao PRECO do L2 (preco do item x 1,15 = buyLists do aCis; a venda paga a metade) */
  if(LJ && D){ const cons = k => (LJ.lojas[k] || []).filter(id => LJ.consumiveis[id]), eq = g => D.bases.filter(b => b.l2 && b.preco > 0 && (b.grau || 'sem') === g && !/^(Shadow|Traveler)/.test(b.name)).map(b => b.id);
    LJ.lojas.galladucci = cons('galladucci').concat(eq('sem')); LJ.lojas.mammon = cons('mammon').concat(eq('D')); }
}
carrega();
const r1 = n => Math.round(n * 10) / 10;
/* [armadura por classe] 29/11/2026 (dono): mago usa Robe, tank usa Heavy (Light: Cleric/Bishop e os lutadores base), como as maestrias do aCis (itens.json -> armaduraClasse). So peitoral e calca tem tipo. */
const tiposDe = pers => { const c = pers && pers.classe, a = D && D.armaduraClasse && D.armaduraClasse[c]; return a || (armaDaClasse(pers) === 'staff' || armaDaClasse(pers) === 'book' ? ['robe', 'light'] : ['heavy', 'light']); };
const armaduraOk = (b, pers) => !b || !b.tipo || !pers || tiposDe(pers).includes(b.tipo);
/* id (do L2 ou antigo) -> item; com a classe, um id antigo (peitoral/calca de loja, kit, migracao) vira o tipo que a classe usa */
const baseDe = (id, pers) => {
  if(!D) return undefined;
  let b = D.bases.find(x => x.id === id) || (D.migra && D.migra[id] && D.bases.find(x => x.id === D.migra[id]));      /* [itens-l2] id antigo -> item do L2 (itens.json -> migra) */
  if(pers && D.migraTipo && D.migraTipo[id] && !D.bases.some(x => x.id === id) && b && !armaduraOk(b, pers)){ const alt = D.migraTipo[id][tiposDe(pers)[0]]; if(alt) b = D.bases.find(x => x.id === alt) || b; }
  return b;
};
const grauDe = b => (b && b.grau) || 'sem', ehTiro = id => !!(LJ && LJ.consumiveis[id] && LJ.consumiveis[id].ss);
const novoUid = () => 'i' + crypto.randomBytes(6).toString('hex');

function mkItem(baseId, rar){
  const b = baseDe(baseId), R = D && D.rarities[rar]; if(!b || !R) return null;
  const stats = {}; for(const k of Object.keys(b.stats)) stats[k] = r1(b.stats[k] * R.mult);
  const pool = Object.keys(D.affixes).filter(k => !(k in stats));
  for(let i = 0; i < R.affixes && pool.length; i++){ const k = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; stats[k] = r1(D.affixes[k] * R.mult * (.8 + Math.random() * .4)); }
  return { uid: novoUid(), base: b.id, rar, stats };
}
const armaDaClasse = pers => (pers && pers.weapon === 'swordshield') ? 'shield' : ((pers && pers.weapon) || 'sword');
const equipado = (inv, uid) => Object.keys(inv.equip).some(s => inv.equip[s] === uid);

/* garante um inventario valido: kit inicial da classe (arma equipada + armaduras na mochila) e limpa itens de bases que sairam do json */
function garante(pers){
  if(!D || !pers) return null;
  let inv = pers.inv;
  const classe = armaDaClasse(pers);
  if(!inv || !Array.isArray(inv.items) || !inv.equip || typeof inv.equip !== 'object'){
    inv = { items: [], equip: {}, adena: 1000 };
    const kitL2 = D.startL2 && (D.startL2[pers.classe] || (pers.classe && /^(knight|elfknight|palusknight|paladin|darkavenger|templeknight|shillienknight|humanwizard|cleric|elvenwizard|darkwizard|elemental|spellsinger|spellhowler|bishop|warrior|rogue|gladiator|warlord|treasurehunter|hawkeye|duelist|dreadnought|adventurer|sagittarius|phoenixknight|hellknight|necromancer|warlock|prophet|archmage|soultaker|arcanalord|cardinal|hierophant|elvenscout|swordsinger|plainswalker|silverranger|swordmuse|windrider|moonlightsentinel|evastemplar|elvenoracle|elementalsummoner|elvenelder|mysticmuse|elementalmaster|evassaint|assassin|bladedancer|abysswalker|phantomranger|shillientemplar|spectraldancer|ghosthunter|ghostsentinel|shillienoracle|phantomsummoner|shillienelder|stormscreamer|spectralmaster|shilliensaint)$/.test(pers.classe) ? D.startL2[(classe === 'staff' || classe === 'book') ? 'humanmystic' : 'humanfighter'] : null));
    if(kitL2){      /* [itens-l2] kit inicial do L2 da classe (aCis: <items> da classe base) */
      for(const id of kitL2){ const b = baseDe(id); if(!b) continue; const it = mkItem(b.id, 'normal'); inv.items.push(it); if(!inv.equip[b.slot]) inv.equip[b.slot] = it.uid; }
    } else if(classe === 'shield'){
      /* Guardiao: Espada de 1 Mão (Gladius) + Escudo (Round Shield) iniciais */
      const swdBase = baseDe('gladius') || baseDe('sword_long');
      if(swdBase){
        const swdItem = mkItem(swdBase.id, 'normal');
        inv.items.push(swdItem);
        inv.equip.weapon = swdItem.uid;
      }
      const shdBase = baseDe('shield_guardian');
      if(shdBase){
        const shdItem = mkItem(shdBase.id, 'normal');
        inv.items.push(shdItem);
        inv.equip.shield = shdItem.uid;
      }
    } else {
      const armaBaseId = (classe === 'staff' || classe === 'book') ? 'staff_arcane' : 'sword_long';
      const arma = baseDe(armaBaseId) || D.bases[0];
      const it = mkItem(arma.id, 'normal');
      inv.items.push(it); inv.equip.weapon = it.uid;
    }

    const armadurasNoGrade = kitL2 ? [] : ['helmet_iron', 'chest_plate', 'legs_plate', 'gloves_hide', 'boots_swift'];      /* [itens-l2] com o kit do L2, so ele (como no L2) */
    armadurasNoGrade.forEach(id => {
      const b = baseDe(id);
      if(b){
        const peca = mkItem(b.id, 'normal');
        inv.items.push(peca);
        inv.equip[b.slot] = peca.uid;
      }
    });

    inv.consum = {};
    const sId = (classe === 'staff' || classe === 'book') ? 'spiritshot' : 'soulshot';
    inv.consum[sId] = 200;      /* [soulshot 05/12/2026] pacote de iniciante (desligado: clique direito liga, como no L2) */
    inv.consum.pocao_vida = 10;
    inv.consum.pergaminho_volta = 2;
    pers.inv = inv;
  }
  for(const i of inv.items){ const b = i && baseDe(i.base, pers); if(b && (b.id !== i.base || !D.rarities[i.rar])){ i.base = b.id; i.rar = 'normal'; i.stats = Object.assign({}, b.stats); } }      /* [itens-l2] item antigo vira o item do L2 (sem raridade) */
  inv.items = inv.items.filter(i => i && baseDe(i.base, pers) && D.rarities[i.rar]);
  const mx = (LJ && LJ.encantar && LJ.encantar.max) || 16; for(const i of inv.items){ const e = Math.floor(+i.en || 0); if(e > 0) i.en = Math.min(mx, e); else delete i.en; }
  for(const s of Object.keys(inv.equip)) if(!inv.items.some(i => i.uid === inv.equip[s])) delete inv.equip[s];
  if(inv.equip.shield && inv.equip.weapon){ const w = inv.items.find(i => i.uid === inv.equip.weapon); if(w && duasMaos(baseDe(w.base))) delete inv.equip.shield; }      /* [26/12/2026] quem ja estava com os dois: o escudo volta para a mochila */
  inv.adena = Math.max(0, Math.floor(+inv.adena || 0));
  if(!inv.consum || typeof inv.consum !== 'object') inv.consum = {};
  for(const k of Object.keys(inv.consum)){ const n = Math.floor(+inv.consum[k] || 0); if(n > 0 && LJ && LJ.consumiveis[k]) inv.consum[k] = n; else delete inv.consum[k]; }
  inv.auto = (Array.isArray(inv.auto) ? inv.auto : []).filter((k, i, a) => ehTiro(k) && inv.consum[k] > 0 && a.indexOf(k) === i);      /* [soulshot 05/12/2026] tiros ligados (antes: 500 gratis de novo sempre que acabava) */
  if(!inv.arcoIni && /^(human|elven|dark)fighter$/.test(pers.classe || '')){      /* [30/12/2026 dono] lutador sem 1a classe ganha UMA vez o arco mais simples do L2 (Short Bow) e 200 flechas, para experimentar o arqueiro antes do nivel 20; vale para quem ja tinha personagem */
    const tem = inv.items.some(i => { const b = baseDe(i.base); return b && b.l2 && b.l2.arma === 'BOW'; });
    if(tem || inv.items.length < D.bagMax){ if(!tem) inv.items.push(mkItem('l2_13', 'normal')); inv.consum.flecha = Math.max(200, inv.consum.flecha | 0); inv.arcoIni = 1; }
  }
  if(classe === 'shield'){
    if(!inv.equip.weapon){
      const existingSwd = inv.items.find(i => { const b = baseDe(i.base); return b && b.slot === 'weapon'; });
      if(existingSwd){ inv.equip.weapon = existingSwd.uid; }
      else {
        const swdBase = baseDe('gladius') || baseDe('sword_long');
        if(swdBase){ const swdItem = mkItem(swdBase.id, 'normal'); inv.items.push(swdItem); inv.equip.weapon = swdItem.uid; }
      }
    }
    if(!inv.equip.shield){
      const existingShd = inv.items.find(i => { const b = baseDe(i.base); return b && b.slot === 'shield'; });
      if(existingShd){ inv.equip.shield = existingShd.uid; }
      else {
        const shdBase = baseDe('shield_guardian');
        if(shdBase){ const shdItem = mkItem(shdBase.id, 'normal'); inv.items.push(shdItem); inv.equip.shield = shdItem.uid; }
      }
    }
  }
  return inv;
}

/* ---- loja (data/loja.json): comprar consumivel, vender equipamento, usar consumivel ---- */
const MAX_PILHA = 999, pilhaDe = id => (ehTiro(id) || (LJ && LJ.consumiveis[id] && LJ.consumiveis[id].flecha) || (LJ && LJ.consumiveis[id] && (LJ.consumiveis[id].siege || LJ.consumiveis[id].bau || LJ.consumiveis[id].gema || LJ.consumiveis[id].esp)) ? 99999 : MAX_PILHA), precoBase = b => (b.preco || 0) * ((b.slot === 'weapon' && LJ && LJ.descontoArma && +LJ.descontoArma[grauDe(b)]) || 1), precoL2 = b => Math.max(1, Math.round(precoBase(b) * 1.15));      /* [30/12/2026 dono] arma Sem grau e D pela metade (loja.json -> descontoArma), na compra e na revenda */      /* [fase5] preco de compra do L2 = preco do item x 1,15 */
function comprar(pers, loja, id, qtd){
  const inv = garante(pers); if(!inv || !LJ) return 'Loja indisponivel.';
  const lista = LJ.lojas[loja]; if(!lista || lista.indexOf(id) < 0) return 'Esse comerciante nao vende isso.';
  const eb = !LJ.consumiveis[id] && baseDe(id, pers);
  if(eb){
    /* [itens 03/12] dono: "igual ao L2": a loja vende qualquer arma/armadura para qualquer classe; equipamento sai Normal, 1 por vez */
    const P = LJ.equip && LJ.equip[grauDe(eb)], preco = eb.l2 && eb.preco > 0 ? precoL2(eb) : P && (eb.slot === 'weapon' ? P.arma : P.armadura); if(!preco) return 'Esse comerciante nao vende isso.';
    if(inv.items.length >= D.bagMax) return 'Sua mochila esta cheia.'; if(inv.adena < preco) return 'Adena insuficiente (precisa de ' + preco + ').';
    inv.adena -= preco; inv.items.push(mkItem(eb.id, 'normal')); return '';
  }
  const c = LJ.consumiveis[id]; qtd = Math.floor(+qtd || 0); if(!c || qtd < 1 || qtd > (c.ss || c.flecha ? 10000 : 100)) return 'Quantidade invalida.';
  if((inv.consum[id] || 0) + qtd > pilhaDe(id)) return 'Voce ja carrega o maximo desse item.';
  const total = c.preco * qtd; if(inv.adena < total) return 'Adena insuficiente (precisa de ' + total + ').';
  inv.adena -= total; inv.consum[id] = (inv.consum[id] || 0) + qtd; return '';
}
/* [lixeira 02/01/2027] kit inicial (itens.json -> startL2): is_sellable=false no aCis; nao se vende, so se destroi */
const doKit = id => !!(D && D.startL2 && Object.values(D.startL2).some(l => Array.isArray(l) && l.includes(id)));
function vender(pers, uid){
  const inv = garante(pers); if(!inv || !LJ) return { erro: 'Loja indisponivel.' };
  if(equipado(inv, uid)) return { erro: 'Tire o item antes de vender.' };
  const it = inv.items.find(i => i.uid === uid); if(!it) return { erro: 'Item nao encontrado.' };
  if(doKit(it.base)) return { erro: 'O comerciante não compra itens do kit inicial.' };
  const G = D.graus && D.graus[grauDe(baseDe(it.base))], bv = baseDe(it.base), v = bv && bv.l2 && bv.preco > 0 ? Math.floor(precoBase(bv) / 2) : Math.round((LJ.venda[it.rar] || 1) * ((G && G.venda) || 1)); inv.items = inv.items.filter(i => i.uid !== uid); inv.adena += v; return { erro: '', valor: v, base: it.base, rar: it.rar };
}
/* [lixeira 02/01/2027] a lista inteira num pedido so: antes ia um pedido por item e a trava de 0,15 s engolia todos menos o primeiro */
function venderLista(pers, l){
  let valor = 0, n = 0, erro = ''; for(const u of [...new Set(l.slice(0, 100).map(x => String(x || '').slice(0, 64)))]){ const r = vender(pers, u); if(r.erro) erro = erro || r.erro; else { valor += r.valor; n++; } }
  return n ? { erro: '', valor, n } : { erro: erro || 'Item nao encontrado.' };
}
function comprarLista(pers, loja, l){
  let n = 0; for(const p of l.slice(0, 100)){ if(!Array.isArray(p)) continue; const e = comprar(pers, loja, String(p[0] || '').slice(0, 32), p[1]); if(e) return { erro: e, n }; n++; }
  return { erro: n ? '' : 'Lista vazia.', n };
}
/* [espolios 29/12/2026] vende material e pergaminho ao comerciante pela metade do preco de tabela (como no L2). ids = [[id, qtd]] ou 'tudo' (todos os espolios) */
function venderEsp(pers, ids){
  const inv = garante(pers); if(!inv || !LJ) return { erro: 'Loja indisponivel.' }; const C = LJ.consumiveis; let v = 0, n = 0;
  const L = ids === 'tudo' ? Object.keys(inv.consum).filter(k => C[k] && C[k].esp).map(k => [k, inv.consum[k]]) : (Array.isArray(ids) ? ids.slice(0, 80) : []);
  for(const p of L){ const k = String(p && p[0]), c = C[k], q = Math.min(Math.floor(+p[1] || 0), inv.consum[k] || 0); if(!c || !(c.esp || c.encanta || c.gema) || q < 1) continue; if(!tirar(pers, k, q)) continue; v += Math.floor(c.preco / 2) * q; n += q; }
  if(!n) return { erro: 'Voce nao tem espolios para vender.' }; inv.adena += v; return { erro: '', valor: v, n };
}
/* usar: gasta 1 e devolve o efeito ({cura} ou {volta}); a recarga fica no objeto do jogador conectado (usoT) */
function usar(pers, J, id, agora){
  const inv = garante(pers); if(!inv || !LJ) return { erro: 'Indisponivel.' };
  const c = LJ.consumiveis[id]; if(!c) return { erro: 'Item desconhecido.' };
  if(c.siege) return { erro: c.nome + ': entregue ao Arauto de Dion para inscrever o seu clã na siege.' };      /* [siege] */
  if(c.bau) return { erro: 'O ' + c.nome + ' ainda está lacrado: guarde os seus, a lista de prêmios vai ser anunciada.' };      /* [prime 26/12/2026] a lista do bau sera definida pelo dono */
  if(c.esp) return { erro: c.nome + ': venda para um comerciante de Dion.' };
  if(c.encanta) return { erro: c.nome + ': use com o ferreiro.' };      /* [espolios 29/12/2026] */
  if(c.gema) return { erro: c.nome + ': o ferreiro usa para colocar o SA nas armas grau ' + c.grau + '.' };
  if(c.flecha) return { erro: c.nome + ': vai sozinha com o arco do mesmo grau (1 por tiro).' };      /* [arco 05/12/2026] */
  if(c.ss){      /* [soulshot 05/12/2026] como no L2: usar = ligar/desligar o uso automatico */
    if(inv.auto.indexOf(id) >= 0){ inv.auto = inv.auto.filter(k => k !== id); return { erro: '', id, nome: c.nome, ssAuto: 0 }; }
    if(!(inv.consum[id] > 0)) return { erro: 'Voce nao tem ' + c.nome + '.' };
    inv.auto.push(id); const b = armaEq(pers);
    return { erro: '', id, nome: c.nome, ssAuto: 1, grau: (c.grau || 'sem') === grauDe(b) ? '' : 'nao serve na sua arma (' + (b ? 'grau ' + (grauDe(b) === 'sem' ? 'sem grau' : grauDe(b)) : 'sem arma') + ')' };
  }
  if(!(inv.consum[id] > 0)) return { erro: 'Voce nao tem ' + c.nome + '.' };
  if(c.revive && !(J.morto || J.hp <= 0)) return { erro: c.nome + ' so vale quando voce caiu.' };      /* [pergaminho-res] */
  if(!c.revive && (J.morto || J.hp <= 0)) return { erro: 'Voce caiu: so o pergaminho de ressurreicao ou um clerigo levantam voce.' };
  J.usoT = J.usoT || {}; const falta = (J.usoT[id] || 0) - agora; if(falta > 0) return { erro: c.nome + ': aguarde ' + Math.ceil(falta) + ' s.' };
  J.usoT[id] = agora + (c.recarga || 0); inv.consum[id]--; if(!inv.consum[id]) delete inv.consum[id];
  return { erro: '', id, nome: c.nome, cura: c.cura || 0, volta: !!c.volta, revive: c.revive || 0 };
}

/* [soulshot 05/12/2026] como no L2: so gasta o tiro LIGADO (inv.auto) do grau da arma equipada; cada ataque gasta o que a arma pede (aCis soulshots/spiritshots).
   Mago usa Spiritshot (Blessed na frente, se ligado). Sem o bastante: desliga e avisa. Devolve {id, n, bonus, bless, acabou} ou null. */
function armaEq(pers){ const inv = pers && pers.inv; if(!inv || !inv.equip) return null; const it = (inv.items || []).find(i => i.uid === inv.equip.weapon); return it ? baseDe(it.base) || null : null; }
function tiro(pers, espia){
  const inv = pers && pers.inv; if(!inv || !inv.consum || !LJ || !Array.isArray(inv.auto) || !inv.auto.length) return null;
  const magia = armaDaClasse(pers) === 'staff' || armaDaClasse(pers) === 'book', b = armaEq(pers), g = grauDe(b), tr = TR && b && b.l2 && TR[b.l2.id]; let n = Math.max(1, tr ? tr[magia ? 1 : 0] | 0 : 1);
  const ok = inv.auto.filter(k => { const c = LJ.consumiveis[k]; return c && (c.grau || 'sem') === g && (magia ? c.ss !== 'fighter' : c.ss === 'fighter'); }).sort((x, y) => (LJ.consumiveis[y].ss === 'blessed') - (LJ.consumiveis[x].ss === 'blessed'));
  if(!ok.length) return null;
  const id = ok[0], c = LJ.consumiveis[id]; if(!espia && !magia && b) n = SC.tiros(b.id, n); if(espia) return (inv.consum[id] || 0) >= n && c.bonus > 0;      /* so confere se o proximo ataque vai com tiro (nao gasta) */
  if((inv.consum[id] || 0) < n){ inv.auto = inv.auto.filter(k => k !== id); return { id, n: inv.consum[id] || 0, bonus: 0, acabou: 1, nome: c.nome }; }
  inv.consum[id] -= n; const r = inv.consum[id]; if(!r){ delete inv.consum[id]; inv.auto = inv.auto.filter(k => k !== id); }
  return { id, n: r, bonus: c.bonus || 0, bless: c.ss === 'blessed', nome: c.nome, acabou: r ? 0 : 1 };
}
/* [arco 05/12/2026] flecha do L2: o arco gasta 1 flecha do MESMO grau por tiro (Wooden Arrow no arco sem grau, Bone no D...); sem flecha nao atira. Devolve {id, n} ou null */
function flecha(pers){
  const inv = pers && pers.inv, b = armaEq(pers); if(!inv || !inv.consum || !LJ || !b) return null; const g = grauDe(b);
  const id = Object.keys(LJ.consumiveis).find(k => LJ.consumiveis[k].flecha && (LJ.consumiveis[k].grau || 'sem') === g && inv.consum[k] > 0); if(!id) return null;
  inv.consum[id]--; const n = inv.consum[id]; if(!n) delete inv.consum[id]; return { id, n };
}
/* drop de tiros: o aCis nao poe soulshot nem minerio nas listas de drop; dono (05/12) pediu que caia de mob -> pacote pequeno do grau do nivel do mob */
const GRAU_NV = [[76, 'S'], [61, 'A'], [52, 'B'], [40, 'C'], [20, 'D'], [0, 'sem']], SUF = { sem: '', D: '_d', C: '_c', B: '_b', A: '_a', S: '_s' };
function tiroDrop(nv){
  const Q = (DG && DG.drops && DG.drops.tiros) || { chance: .06, qtd: [15, 40], espirito: .35 }; if(Math.random() >= Q.chance) return null;
  const g = GRAU_NV.find(x => (nv || 1) >= x[0])[1];
  const id = (Math.random() < Q.espirito ? 'spiritshot' : 'soulshot') + SUF[g]; if(!LJ || !LJ.consumiveis[id]) return null;
  const qtd = Q.qtd[0] + Math.floor(Math.random() * (Q.qtd[1] - Q.qtd[0] + 1)); return { id, qtd };      /* [chao 29/12/2026] cai no chao */
}
/* ---- ferreiro Altran (data/loja.json -> encantar): +1..+max; ate 'seguro' nunca falha; depois a falha QUEBRA o item (como no L2) ---- */
function chanceEnc(E, alvo){ if(alvo <= E.seguro) return 1; for(const [ate, c] of E.chance) if(alvo <= ate) return c; return E.chance[E.chance.length - 1][1]; }
function custoEnc(E, b, alvo){ return (b.slot === 'weapon' ? E.custo.arma : E.custo.armadura) * alvo; }
function encantar(pers, uid, perg){
  const inv = garante(pers), E = LJ && LJ.encantar; if(!inv || !E) return { erro: 'O ferreiro nao esta atendendo.' };
  const it = inv.items.find(i => i.uid === uid); if(!it) return { erro: 'Item nao encontrado.' };
  const b = baseDe(it.base), atual = it.en | 0, alvo = atual + 1; if(atual >= E.max) return { erro: 'Esse item ja esta no maximo (+' + E.max + ').' };
  /* [espolios 29/12/2026] Scroll: Enchant (grau e tipo da peca): gasta o pergaminho no lugar da adena; o Blessed que falha devolve o item para +0 em vez de quebrar (aCis) */
  const pg = perg ? LJ.consumiveis[perg] : null;
  if(perg){ if(!pg || !pg.encanta || !(inv.consum[perg] > 0)) return { erro: 'Voce nao tem esse pergaminho.' }; if(pg.grau !== grauDe(b) || pg.encanta !== (b.slot === 'weapon' ? 'arma' : 'armadura')) return { erro: 'Esse pergaminho nao serve nessa peca.' }; tirar(pers, perg, 1); }
  else { const custo = custoEnc(E, b, alvo); if(inv.adena < custo) return { erro: 'Adena insuficiente (precisa de ' + custo + ').' }; inv.adena -= custo; }
  if(Math.random() < chanceEnc(E, alvo)){ it.en = alvo; return { erro: '', ok: true, nivel: alvo, nome: b.name, slot: b.slot }; }
  if(pg && pg.bless){ it.en = 0; return { erro: '', ok: false, zerou: true, nivel: atual, nome: b.name, slot: b.slot }; }
  const eq = equipado(inv, uid); inv.items = inv.items.filter(i => i.uid !== uid); for(const s of Object.keys(inv.equip)) if(inv.equip[s] === uid) delete inv.equip[s];
  garante(pers);                                                    /* arma quebrada: volta a arma basica da classe (sempre ha uma arma) */
  return { erro: '', ok: false, quebrou: true, nivel: atual, nome: b.name, slot: b.slot, equipado: eq };
}
/* encantamento da arma equipada (para o brilho que os outros jogadores veem) */
const duasMaos = b => !!(b && b.l2 && /^(BOW|DUAL|DUALFIST|POLE|BIGSWORD|BIGBLUNT)$/.test(b.l2.arma || ''));
function armaTipo(pers){ const inv = pers && pers.inv; if(!inv || !inv.equip) return ''; const it = (inv.items || []).find(i => i.uid === inv.equip.weapon), b = it && baseDe(it.base); return (b && b.l2 && b.l2.arma) || ''; }      /* [humanos 04/12] tipo da arma na mao no aCis (SWORD, DUAL, POLE...): skills do L2 pedem a arma certa */
function armaduraTipo(pers){ const inv = pers && pers.inv; if(!inv || !inv.equip) return ''; const it = (inv.items || []).find(i => i.uid === inv.equip.chest), b = it && baseDe(it.base); return b ? ({ heavy: 'HEAVY', light: 'LIGHT', robe: 'MAGIC' })[b.tipo] || '' : ''; }      /* [passivas 05/12] tipo da armadura (pela peca do peito, como no aCis): Heavy/Light/Robe Mastery */
function armaBase(pers){ const inv = pers && pers.inv; if(!inv || !inv.equip) return ''; const it = (inv.items || []).find(i => i.uid === inv.equip.weapon); return it ? it.base : ''; }      /* [graus] arma equipada (os outros veem o modelo do grau) */
function encArma(pers){ const inv = pers && pers.inv; if(!inv || !inv.equip) return 0; const it = (inv.items || []).find(i => i.uid === inv.equip.weapon); return (it && it.en) | 0; }

/* ---- armazem do Wilford (data/loja.json -> armazem): bau da CONTA {items, adena}, todos os personagens da conta usam o mesmo ----
   guardar (item da mochila, nao equipado; paga a taxa) | retirar (cabe na mochila) | guardarA / retirarA (adena) */
function garanteArm(conta){
  if(!conta) return null; let a = conta.arm; if(!a || !Array.isArray(a.items)) a = conta.arm = { items: [], adena: 0 };
  a.items = a.items.filter(i => i && baseDe(i.base) && D.rarities[i.rar]); a.adena = Math.max(0, Math.floor(+a.adena || 0)); return a;
}
function armazem(conta, pers, m){
  const inv = garante(pers), a = garanteArm(conta), C = (LJ && LJ.armazem) || { max: 60, taxa: 10 }; if(!inv || !a) return 'Armazem indisponivel.';
  const k = String(m.k || '');
  if(k === 'ver') return '';
  if(k === 'guardar'){
    const it = inv.items.find(i => i.uid === m.uid); if(!it) return 'Item nao encontrado.'; if(equipado(inv, it.uid)) return 'Tire o item antes de guardar.';
    if(a.items.length >= C.max) return 'O armazem esta cheio (' + C.max + ' itens).'; if(inv.adena < C.taxa) return 'A taxa e de ' + C.taxa + ' Adena.';
    inv.adena -= C.taxa; inv.items = inv.items.filter(i => i !== it); a.items.push(it); return '';
  }
  if(k === 'retirar'){
    const it = a.items.find(i => i.uid === m.uid); if(!it) return 'Item nao esta no armazem.'; if(inv.items.length >= D.bagMax) return 'Sua mochila esta cheia.';
    a.items = a.items.filter(i => i !== it); inv.items.push(it); return '';
  }
  const q = Math.floor(+m.qtd || 0); if(q < 1 || q > 1e9) return 'Quantidade invalida.';
  if(k === 'guardarA'){ if(inv.adena < q) return 'Voce nao tem essa adena.'; inv.adena -= q; a.adena += q; return ''; }
  if(k === 'retirarA'){ if(a.adena < q) return 'O armazem nao tem essa adena.'; a.adena -= q; inv.adena += q; return ''; }
  return 'Pedido desconhecido.';
}

/* pedido do cliente: {k:'equip', uid} | {k:'tirar', slot} | {k:'descartar', uid}. Devolve '' (ok) ou a mensagem de erro. */
function pedido(pers, m){
  const inv = garante(pers); if(!inv) return 'Inventario indisponivel.';
  if(m.k === 'equip'){
    const it = inv.items.find(i => i.uid === m.uid); if(!it) return 'Item nao encontrado.';
    const b = baseDe(it.base);
    if(!b) return 'Base de item invalida.';
    if(b.l2){      /* [itens-l2] item do L2: nao muda a classe; brinco/anel vao para o 2o lugar livre. [itens 03/12] dono: "igual ao L2": qualquer classe equipa qualquer
                      arma e armadura (aCis nao trava por classe nem por nivel; grau acima do nivel = penalidade de grau, em status_l2.js) */
      let slot = b.slot;
      if(slot === 'rear' && inv.equip.rear && !inv.equip.lear) slot = 'lear';
      if(slot === 'rfinger' && inv.equip.rfinger && !inv.equip.lfinger) slot = 'lfinger';
      if(slot === 'legs'){ const ch = inv.items.find(i => i.uid === inv.equip.chest), bc = ch && baseDe(ch.base); if(bc && bc.full) delete inv.equip.chest; }      /* L2: calca com peca inteira vestida tira a peca inteira */
      if(b.full) delete inv.equip.legs;
      if(slot === 'weapon' && duasMaos(b)) delete inv.equip.shield;                                                   /* [26/12/2026] L2: arma de duas maos (arco, lanca, duais, 2 maos) tira o escudo... */
      if(slot === 'shield'){ const w = inv.items.find(i => i.uid === inv.equip.weapon); if(w && duasMaos(baseDe(w.base))) delete inv.equip.weapon; }      /* ...e por o escudo tira a arma de duas maos */
      inv.equip[slot] = it.uid; return '';
    }
    if(b.slot === 'weapon' && b.weapon){
      pers.weapon = b.weapon;
    }
    if(b.id === 'doom_armor' || (b.set === 'doom' && b.slot === 'chest')){
      delete inv.equip.legs;
    }
    inv.equip[b.slot] = it.uid; return '';
  }
  if(m.k === 'tirar'){ const s = String(m.slot || ''); delete inv.equip[s]; return ''; }
  if(m.k === 'descartar'){      /* [lixeira 02/01/2027] destruir como no L2 (RequestDestroyItem): pilha com quantidade; item vestido sai do corpo e e destruido */
    if(m.uid === '__c_adena'){ const q = Number(m.qtd); if(!Number.isSafeInteger(q) || q < 1 || q > inv.adena) return 'Quantidade invalida.'; inv.adena -= q; return ''; }      /* [adena 02/01/2027] */
    if(String(m.uid).startsWith('__c_')){ const id = m.uid.slice(4), q = Math.floor(+m.qtd || 0), tem = Object.prototype.hasOwnProperty.call(inv.consum || {}, id) ? inv.consum[id] | 0 : 0;
      if(!tem) return 'Item nao encontrado.'; if(q < 1 || q > tem) return 'Quantidade invalida.'; return tirar(pers, id, q) ? '' : 'Item nao encontrado.'; }
    for(const s of Object.keys(inv.equip)) if(inv.equip[s] === m.uid) delete inv.equip[s];
    const n = inv.items.length; inv.items = inv.items.filter(i => i.uid !== m.uid); return inv.items.length < n ? '' : 'Item nao encontrado.'; }
  return 'Pedido desconhecido.';
}

/* categoria do mob para o drop, a siege e o cla */
function categoria(tipo){
  if(tipo === 'boss') return 'boss'; const T = DG && DG.mobs && DG.mobs[tipo];
  return T ? (T.chefeCampo ? 'chefeCampo' : (T.isMiniBoss ? 'miniChefe' : 'comum')) : 'comum';
}
function temEscudo(pers){ const inv = pers && pers.inv; return !!(inv && inv.equip && inv.equip.shield && (inv.items || []).some(i => i.uid === inv.equip.shield)); }      /* [05/12/2026] skills do aCis com weaponsAllowed SHIELD (Shield Slam, Vengeance, Physical Mirror) */
/* [siege 08/12] poe n itens empilhaveis na mochila (devolve quantos couberam) e tira (devolve false se nao tem) */
function dar(pers, id, n){ const inv = garante(pers); if(!inv || !LJ || !LJ.consumiveis[id] || !(n > 0)) return 0; const tem = inv.consum[id] || 0, cabe = Math.min(pilhaDe(id) - tem, Math.floor(n)); if(cabe > 0) inv.consum[id] = tem + cabe; return Math.max(0, cabe); }
function tirar(pers, id, n){ const inv = garante(pers); if(!inv || !(n > 0) || (inv.consum[id] || 0) < n) return false; inv.consum[id] -= n; if(!inv.consum[id]) delete inv.consum[id]; return true; }
module.exports = { base: baseDe, dar, tirar, categoria, tiroDrop, armaBase, armaTipo, armaGrau: pers => grauDe(armaEq(pers)), armaduraTipo, temEscudo, nome: id => (baseDe(id) || { name: id }).name, recarrega: carrega, garante, pedido, comprar, comprarLista, vender, venderLista, venderEsp, usar, encantar, encArma, armazem, tiro, flecha, garanteArm, loja: () => LJ };
