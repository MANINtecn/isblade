'use strict';
/* [26/12/2026] Silent Move (aCis): mob agressivo nao percebe quem anda em silencio */
const silencioso = (Q, t) => { if(Q.bL2) for(const k in Q.bL2) if(Q.bL2[k].ate > t && Q.bL2[k].st.silencio) return true; return false; };
/* Mobs dos mapas abertos simulados no SERVIDOR (como no L2: todo mundo no canal ve e luta com os mesmos monstros). 08/11/2026, pedido do dono.
   Dados: prototipo/data/spots.json (spots por mapa), dungeon.json (mobs, agressao), progressao.json (XP), walkgrid do mapa (relevo/colisao).
   Um Mundo por canal de mapa aberto. O jogo (cliente) desenha os mobs pelo snapshot `ms` e manda o dano que causou (`mhit`);
   o golpe do mob vai para a vitima como `mdmg` (esquiva/guarda continuam no cliente).
   Regras (iguais as do cliente antigo, arena.html -> mobAgro/spotTick): maioria passiva; agressivo ataca quem chega a `visao` m; ao apanhar, vizinhos
   parados a `ajuda` m entram junto; puxado alem de `volta` m de casa: desiste, volta e recupera a vida. Spot so existe com jogador a `ativa` m;
   some (se nao estiver lutando) sem ninguem a `solta` m. Nasce longe (>= 9 m) dos jogadores. */
const fs = require('fs'), path = require('path');
const SL2 = require('./status_l2.js'), NATIVO = process.env.DANO_L2N !== '0';      /* [fase5] vida do mob do L2 = aCis (HP x bonus CON) */
const CORPO_S = 7;      /* [pets 05/12/2026] o corpo fica 7 s como no L2 (corpseTime do aCis): Necromancer invoca nele; o respawn continua contando dos 2 s */
function racaMob(m){ try { return ((SL2.dados() || {}).mobs || {})[m.tipo].raca || ''; } catch(e){ return ''; } }      /* raca do aCis (undead, angel...) */
function hpNativo(T, tipo, k){ if(T && T.vida) return Math.max(1, Math.round(T.vida * (k || 1))); if(!NATIVO || !T || !T.l2) return T.hp; try { return Math.max(1, Math.round(SL2.statusMob(tipo, T.l2.nivel).hpMax * (k || 1))); } catch(e){ return T.hp; } }
function stMob(m){ return m._st || (m._st = SL2.statusMob(m.tipo, m.T.l2 && m.T.l2.nivel)); }      /* o mesmo cache do server.js (statusMob) */
const SEM_ANDAR = { magmagoil: 1 };      /* o modelo nao tem animacao de andar */
const HAB_MARCA = 1.2, HAB_VOO = 18;      /* segundos de aviso no chao; velocidade do projetil (m/s, a mesma do nosso Wind Strike) */
let HAB = { skills: {}, mobs: {} }; const _tp = {};
function tipoMob(tp){ const T = DG.mobs[tp]; if(!T || !NATIVO || !T.ranged || !HAB.mobs[tp] || HAB.mobs[tp].some(k => HAB.skills[k].proj)) return T; return _tp[tp] || (_tp[tp] = Object.assign({}, T, { ranged: false, keep: 0, range: 2 })); }      /* mago do L2: magia de longe; sem MP, bate de perto (nada de tiro generico) */
const RAIZ = path.join(__dirname, '..', 'prototipo');
const J = f => JSON.parse(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
const CFG = {                                                   /* mapa do servidor -> spots.json e walkgrid (mesmo do cliente: arena.html MAPAS_ABERTOS) */
  curuma:   { spots: 'curuma',        pasta: 'curuma',        grid: 'curuma_walkgrid',        chaoMin: -222.9 },
  fortress: { spots: 'fortress',      pasta: 'fortress',      grid: 'fortress_walkgrid',      chaoMin: -36.4 },
  pantano:  { spots: 'blazing_swamp', pasta: 'blazing_swamp', grid: 'blazing_swamp_walkgrid', chaoMin: -30.8 },
  dion:     { spots: 'dion',          pasta: 'dion',          grid: 'dion_walkgrid',          chaoMin: -110 },                      /* [dion] 22/11/2026: cidade-base; spots colocados pelo GM no F10 (dados/dion_spots.json) */
  torre:    { pasta: 'baium_house', grid: 'mini_toi_walkgrid', chaoMin: -1e9 }                       /* [dg-servidor] andares da Torre do Baium (DGs) */
};
const ALT = 2.0, PASSO = 1.04, FOCO_S = 6, BONUS_PT = [1, 1, 1.3, 1.39, 1.5, 1.54, 1.58];      /* XP total da party pelo numero de membros perto (estilo L2) */
let SP = null, DG = null; const GRADES = {};
const ARQ_DION = path.join(process.env.DATA_DIR || path.join(__dirname, 'dados'), 'dion_spots.json');
function spotsDion(){ try { const a = JSON.parse(fs.readFileSync(ARQ_DION, 'utf8')); return Array.isArray(a) ? a : []; } catch(e){ return []; } }
/* [01/01/2027] dono: "sapos em cima do Warrior Guild". Mob comum do F10 gravado DENTRO da vila (a menos de 35 m de um NPC da cidade) nao nasce: Dion e zona de paz. Chefe continua valendo; o arquivo nao e apagado. */
let VILA = null; function naVila(q){ if(q.chefe) return false; if(!VILA) try { VILA = J('data/npcs_dion.json').npcs; } catch(e){ VILA = []; } return VILA.some(n => Math.hypot(n.x - q.x, n.z - q.z) < 35); }
function salvaSpotsDion(lista){ try { fs.mkdirSync(path.dirname(ARQ_DION), { recursive: true }); fs.writeFileSync(ARQ_DION, JSON.stringify(lista, null, 1)); return { ok: 1, arq: ARQ_DION, n: lista.length }; } catch(e){ console.error('mobs_mundo: nao salvou dion_spots', e.message); return { erro: e.message, arq: ARQ_DION }; } }
/* [gm 03/12] /delmob: mob de spot fixo do jogo (dion_l2 / dion_inicio) apagado pelo GM fica em <DATA_DIR>/dion_spots_removidos.json ({tipo, x, z} local de Dion);
   cada registro tira 1 mob do spot igual (spot com n=1 some). Fica fora do git: o pull da VPS nao desfaz. */
const ARQ_REM = path.join(process.env.DATA_DIR || path.join(__dirname, 'dados'), 'dion_spots_removidos.json');
function removidos(){ try { const a = JSON.parse(fs.readFileSync(ARQ_REM, 'utf8')); return Array.isArray(a) ? a : []; } catch(e){ return []; } }
function salvaRemovidos(a){ try { fs.mkdirSync(path.dirname(ARQ_REM), { recursive: true }); fs.writeFileSync(ARQ_REM, JSON.stringify(a, null, 1)); return ''; } catch(e){ console.error('mobs_mundo: nao salvou removidos', e.message); return e.message; } }
const mesmoSpot = (q, r) => q.tipo === r.tipo && Math.abs(q.x - r.x) < .3 && Math.abs(q.z - r.z) < .3;
/* [spots 26/12/2026] dono: "duplicar ou triplicar os mobs, ter mais mobs juntos; com bastante gente o pessoal nao pode ficar esperando nascer". No L2 os mobs de Dion ficam quase um a um:
   aqui cada ponto real vira um grupo do MESMO mob (x3; x2 onde ja ha muitos mobs por perto, para o celular aguentar; no canto dos iniciantes nasce um 2o grupo ao lado, senao o cla inteiro cai em cima do novato). Mesmo lugar, nivel, vida, drop e respawn; chefe nao muda. */
const GRUPO = 3, GRUPO_RAIO = 10, CHEIO = 20;      /* CHEIO = mobs originais em 80 m a partir de que o grupo e x2 */
function adensa(base){
  const ini = new Set((SP.dion_inicio && SP.dion_inicio.spots) || []), perto = s => base.reduce((a, o) => a + (!o.chefe && Math.hypot(o.x - s.x, o.z - s.z) < 80 ? (o.n | 0 || 1) : 0), 0), k = new Map(base.map(s => [s, s.chefe || ini.has(s) ? 1 : perto(s) >= CHEIO ? 2 : GRUPO])), G = grade('dion'), irmaos = [];
  for(const s of ini) if(!s.chefe && !s.so && G){ let m = null, md = 14; for(const R of [22, 26, 30]) for(let a = 0; a < 6.28; a += .52){ const x = Math.round((s.x + Math.cos(a) * R) * 10) / 10, z = Math.round((s.z + Math.sin(a) * R) * 10) / 10, h = G.chao(x, z, s.h + 1); if(h === null || Math.abs(h - s.h) > 2.5) continue; if([0, 1, 2, 3].some(q => G.chao(x + [5, -5, 0, 0][q], z + [0, 0, 5, -5][q], h + 1) === null)) continue; const d = base.concat(irmaos).reduce((k, o) => Math.min(k, Math.hypot(o.x - x, o.z - z)), 99); if(d > md){ md = d; m = { x, z, h: Math.round(h * 100) / 100 }; } } if(m) irmaos.push(Object.assign({}, s, m)); }
  const mult = L => L.map(s => { const f = k.get(base.find(b => b.tipo === s.tipo && b.x === s.x && b.z === s.z)) || 1; return f < 2 ? s : Object.assign({}, s, { n: (s.n | 0 || 1) * f, raio: Math.max(s.raio || 0, GRUPO_RAIO) }); });
  return semRemovidos(mult(semRemovidos(base, r => !r.grupo)).concat(irmaos), r => !!r.grupo);      /* /delmob antigo apagava o ponto inteiro (1 mob); o novo tira 1 mob do grupo */
}
function semRemovidos(lista, vale){
  const out = lista.map(s => Object.assign({}, s));
  for(const r of removidos()){ if(vale && !vale(r)) continue; const s = out.find(q => (q.n | 0 || 1) > 0 && mesmoSpot(q, r)); if(s) s.n = (s.n | 0 || 1) - 1; }
  return out.filter(s => s.n === undefined || s.n > 0);
}
function carrega(){ try { HAB = J('data/skills_mobs.json'); } catch(e){ console.warn('sem skills_mobs.json:', e.message); } try { SP = J('data/spots.json'); DG = J('data/dungeon.json'); SP.dion = { dif: 'dion', respawn: 30, ativa: 80, solta: 110, spots: adensa(((SP.dion_l2 && SP.dion_l2.spots) || []).concat((SP.dion_inicio && SP.dion_inicio.spots) || [])).concat(spotsDion().filter(q => !naVila(q)).map(q => Object.assign({}, q, { adm: 1 }))) };      /* [dion-l2 28/11/2026] spawns REAIS do L2 (data/spots.json dion_l2) + canto dos iniciantes (dion_inicio) + os do GM (F10); respawn ~ L2 (24-30 s) */ } catch(e){ console.error('mobs_mundo: dados', e.message); } }
carrega();

/* [campo] 09/11/2026: Campo de Talking Island (mundo aberto): relevo e spots vem do mapa-mundi (prototipo/assets/mundo/mundo_grade.*, tools/blender_mundo/exporta_mundo.py).
   Mob nao entra na cidade (100 m do centro) nem em celula nao andavel; spots por faixa de nivel. */
const CAMPO_TIPOS = { '1-5': ['sapo_curuma'], '5-10': ['aranha_curuma'], '10-15': ['stakato_curuma', 'stalker_curuma'], '15-20': ['formiga_fort'] };      /* [auditoria 13/11] o Olho subiu para a Cruma (Nv 21) */
const CAMPO_AGR = { '1-5': 0, '5-10': .15, '10-15': .25, '15-20': .3 };
let CAMPO = null;
function campo(){
  if(CAMPO !== null) return CAMPO;
  try {
    const dir = path.join(RAIZ, 'assets', 'mundo'), J = JSON.parse(fs.readFileSync(path.join(dir, 'mundo_grade.json'), 'utf8')), bin = fs.readFileSync(path.join(dir, 'mundo_grade.bin'));
    const n = J.nx * J.nz, B = J.bytes_celula || 9, H = new Float32Array(n), A = new Uint8Array(n), RG = new Uint8Array(n);
    for(let k = 0; k < n; k++){ H[k] = bin.readInt16LE(k * B) / 100; A[k] = bin.readUInt8(k * B + 8); RG[k] = bin.readUInt8(k * B + 7); }
    const chao = (x, z) => {
      if(Math.hypot(x, z) < 100) return null; const fx = (x - J.x0) / J.passo, fz = (z - J.z0) / J.passo, i = Math.floor(fx), j = Math.floor(fz);
      if(i < 0 || j < 0 || i >= J.nx - 1 || j >= J.nz - 1 || !A[Math.round(fz) * J.nx + Math.round(fx)]) return null;
      const ax = fx - i, az = fz - j, k = j * J.nx + i, a = H[k] + (H[k + 1] - H[k]) * ax, b = H[k + J.nx] + (H[k + J.nx + 1] - H[k + J.nx]) * ax; return a + (b - a) * az;
    };
    /* [lagos] ponto de monstro que caiu em agua funda (celula nao andavel) vai para a margem mais proxima */
    const noCampo = (x, z) => { if(chao(x, z) === null) return false; const i = Math.round((x - J.x0) / J.passo), j = Math.round((z - J.z0) / J.passo); return RG[j * J.nx + i] === 0; };      /* [auditoria 13/11] ponto do campo dentro da regiao de outro mapa tambem vai para fora (la vale o chao do mapa) */
    const margem = s => { if(noCampo(s.x, s.z)) return [s.x, s.z]; for(let r = 4; r <= 60; r += 4) for(let a = 0; a < 360; a += 15){ const x = s.x + Math.cos(a * Math.PI / 180) * r, z = s.z + Math.sin(a * Math.PI / 180) * r; if(noCampo(x, z) && chao(x + 5, z) !== null && chao(x - 5, z) !== null && chao(x, z + 5) !== null && chao(x, z - 5) !== null) return [x, z]; } return [s.x, s.z]; };
    const spots = (J.spots || []).map((s, i) => { const L = CAMPO_TIPOS[s.faixa] || CAMPO_TIPOS['1-5'], m = margem(s), h = chao(m[0], m[1]); return { tipo: L[i % L.length], n: 4, raio: 7, agr: CAMPO_AGR[s.faixa] || 0, x: m[0], z: m[1], h: h === null ? s.y : h }; });
    /* [auditoria 13/11] spots em volta dos mapas (data/spots.json -> mundo, coordenadas do MUNDO; gerados por tools/spots/rebalancear.js): tipo, dif (tabela de XP/drop), chefe */
    for(const s of ((SP && SP.mundo && SP.mundo.spots) || [])){ const h = chao(s.x, s.z); if(h !== null) spots.push(Object.assign({ n: 4, raio: 7, agr: 0 }, s, { h })); }
    CAMPO = { G: { chao: (x, z) => chao(x, z) }, M: { dif: 'campo', respawn: 30, ativa: 90, solta: 120, spots } };
  } catch(e){ console.error('mobs_mundo: sem o campo do mundo aberto', e.message); CAMPO = false; }
  return CAMPO;
}
function grade(mapa){
  if(GRADES[mapa] !== undefined) return GRADES[mapa];
  const C = CFG[mapa]; if(!C) return (GRADES[mapa] = null);
  try {
    const dir = path.join(RAIZ, 'assets', 'maps', C.pasta), j = JSON.parse(fs.readFileSync(path.join(dir, C.grid + '.json'), 'utf8'));
    const bin = fs.readFileSync(path.join(dir, C.grid + '.bin')), ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length);
    const n = j.n, offs = new Uint32Array(ab, 0, n * n + 1), dv = new DataView(ab), base = 4 * (n * n + 1), st = j.bytes_por_camada || 3;
    const cam = (ix, iz) => { if(ix < 0 || iz < 0 || ix >= n || iz >= n) return null; const i = iz * n + ix, o = []; for(let k = offs[i]; k < offs[i + 1]; k++){ const p = base + st * k; o.push({ h: dv.getInt16(p, true) / j.altura_escala, l: dv.getUint8(p + 2) / j.livre_escala }); } return o; };
    /* altura do chao andavel perto da altura y (null = sem chao / parede) */
    const chao = (x, z, y) => { const L = cam(Math.floor((x - j.x0) / j.celula), Math.floor((-z - j.y0) / j.celula)); if(!L) return null; let b = null; for(const q of L){ if(q.h < C.chaoMin + .3 || q.l < ALT) continue; if(q.h <= y + PASSO && q.h >= y - 3 && (b === null || q.h > b)) b = q.h; } return b; };
    return (GRADES[mapa] = { chao });
  } catch(e){ console.error('mobs_mundo: sem walkgrid de', mapa, e.message); return (GRADES[mapa] = null); }
}

/* [pagina-unica] 09/11/2026: posicao de cada mapa no mapa-mundi (mundo_grade.json -> mapas: pos + rotY, a mesma rotacao Y do jogo).
   mundo = R(rotY) * local + pos. Com xf o Mundo trabalha em coordenadas do MUNDO (spots e chao convertidos): o canal da cidade tem o mundo inteiro. */
let POSMAPAS = null;
function posMapas(){
  if(POSMAPAS) return POSMAPAS;
  try { POSMAPAS = JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets', 'mundo', 'mundo_grade.json'), 'utf8')).mapas || {}; } catch(e){ POSMAPAS = {}; }
  return POSMAPAS;
}
function xfDe(mapa){ const P = posMapas()[mapa] || (mapa === 'dion' ? { pos: [1500, 0, 0], rotY: 0 } : null); if(!P) return null; return { x: P.pos[0], y: P.pos[1], z: P.pos[2], c: Math.cos(P.rotY), s: Math.sin(P.rotY) }; }
const praMundo = (X, x, z) => [x * X.c + z * X.s + X.x, -x * X.s + z * X.c + X.z];
const praLocal = (X, x, z) => { const dx = x - X.x, dz = z - X.z; return [dx * X.c - dz * X.s, dx * X.s + dz * X.c]; };
/* [alcance-l2 01/01/2027] ate onde um golpe pode acertar o mob (arco e magia no alcance do L2, com folga de rede). No aCis o mob so desiste do alvo a mais de 2000 unidades (100 m) */
let ALC_MAX = 26; const DESISTE = 100;
const alcance = v => v ? (ALC_MAX = Math.max(26, v)) : ALC_MAX;
class Mundo {
  constructor(mapa, xf){
    this.mapa = mapa; const C = mapa === 'campo' ? campo() : null;
    this.G = C ? C.G : grade(mapa); this.M = C ? C.M : (SP && SP[CFG[mapa].spots]); this.prox = 1; this.mobs = new Map(); this.t = 0; this.tSpot = 0;
    if(xf && this.G && this.M){                                       /* [pagina-unica] mapa encaixado no mundo */
      const G0 = this.G, X = xf; this.xf = X;
      this.G = { chao: (x, z, y) => { const l = praLocal(X, x, z), h = G0.chao(l[0], l[1], y - X.y); return h === null ? null : h + X.y; } };
      this.M = Object.assign({}, this.M, { spots: this.M.spots.map(s => { const p = praMundo(X, s.x, s.z); return Object.assign({}, s, { x: p[0], z: p[1], h: s.h + X.y }); }) });
    }
    this.difMapa = mapa === 'campo' ? 'campo' : ((SP && SP[CFG[mapa].spots] && SP[CFG[mapa].spots].dif) || mapa);
    const A = (DG && DG.agressao) || {}; this.A = { visao: A.visao || 7, ajuda: A.ajuda || 4.5, volta: A.volta || 26 };
    this.L = (this.M ? this.M.spots : []).map(s => ({ s, v: Array.from({ length: s.chefe ? 1 : Math.max(1, (s.n | 0) || 2) }, () => ({ m: null, t: 0 }))      /* [dion-l2] respeita n (no L2 os mobs de Dion ficam um a um) */ }));
  }
  ok(){ return !!(this.M && this.G); }
  /* [gm] F10 > Mobs: cria um spot de mob/boss onde o GM esta (coordenadas do MUNDO). fixo = grava em dados/dion_spots.json (volta a nascer apos reiniciar). */
  adminNasce(tipo, x, z, y, qtd, raio, agr, fixo){
    const T = DG && DG.mobs && DG.mobs[tipo]; if(!T) return { erro: 'mob desconhecido: ' + tipo };
    const h = this.G.chao(x, z, y); if(h === null) return { erro: 'sem chao andavel aqui' };
    const chefe = /^chefe|mini_boss/.test(tipo), n = chefe ? 1 : Math.max(1, Math.min(12, qtd | 0 || 1));
    const s = { tipo, n, raio: Math.max(n > 1 ? 2 : .5, Math.min(30, +raio || 4)), agr: Math.max(0, Math.min(1, +agr || 0)), x, z, h, dif: this.difMapa, adm: 1 };
    if(chefe){ s.chefe = 1; s.resp = 300; }
    const sp = { s, v: Array.from({ length: n }, () => ({ m: null, t: 0 })) }; this.L.push(sp);
    for(const vg of sp.v) this.nasce(sp, vg, []);
    if(fixo){ const X = this.xf, l = X ? praLocal(X, x, z) : [x, z]; const a = spotsDion(); this.ultSalvo = null; a.push({ tipo, n, raio: s.raio, agr: s.agr, x: Math.round(l[0] * 10) / 10, z: Math.round(l[1] * 10) / 10, h: Math.round((h - (X ? X.y : 0)) * 100) / 100, dif: s.dif, chefe: chefe ? 1 : undefined, resp: chefe ? 300 : undefined }); this.ultSalvo = salvaSpotsDion(a); }
    return { ok: 1, n, tipo, nome: T.name, fixo: !!fixo, chefe, salvo: this.ultSalvo };
  }
  /* tira os spots do GM num raio (e os mobs vivos deles) */
  adminRemove(x, z, raio){
    let n = 0; const X = this.xf;
    this.L = this.L.filter(sp => {
      if(!sp.s.adm || Math.hypot(sp.s.x - x, sp.s.z - z) > raio) return true;
      for(const vg of sp.v) if(vg.m){ this.mobs.delete(vg.m.id); vg.m = null; } n++; return false;
    });
    const a = spotsDion().filter(q => { const w = X ? praMundo(X, q.x, q.z) : [q.x, q.z]; return Math.hypot(w[0] - x, w[1] - z) > raio; });
    salvaSpotsDion(a); return n;
  }
  /* [gm 03/12] /delmob: apaga o mob (id do servidor) e o lugar dele no spot, para sempre; desfazer devolve o ultimo (enquanto o servidor nao reinicia) */
  adminApaga(id){
    const m = this.mobs.get(id); if(!m) return { erro: 'esse mob nao existe mais (morreu ou sumiu)' };
    const sp = this.L.find(q => q.v.some(vg => vg.m === m)); if(!sp) return { erro: 'esse mob nao tem spot (nao da para apagar)' };
    const X = this.xf, l = X ? praLocal(X, sp.s.x, sp.s.z) : [sp.s.x, sp.s.z], reg = { tipo: sp.s.tipo, x: Math.round(l[0] * 10) / 10, z: Math.round(l[1] * 10) / 10 };
    sp.v.splice(sp.v.findIndex(vg => vg.m === m), 1); this.mobs.delete(m.id); if(!sp.v.length) this.L.splice(this.L.indexOf(sp), 1);
    let erro = '';
    if(sp.s.adm){ const a = spotsDion(), i = a.findIndex(q => mesmoSpot(q, reg)); if(i >= 0){ if((a[i].n | 0) > 1) a[i].n--; else a.splice(i, 1); const r = salvaSpotsDion(a); erro = r.erro || ''; } }
    else { const a = removidos(); a.push(Object.assign({ quando: new Date().toISOString(), grupo: 1 }, reg)); erro = salvaRemovidos(a); }
    (this.apagados = this.apagados || []).push({ sp, reg, adm: !!sp.s.adm });
    return { ok: 1, nome: m.T.name, tipo: reg.tipo, x: reg.x, z: reg.z, resta: sp.v.length, gm: !!sp.s.adm, erro };
  }
  adminDesfaz(){
    let u = (this.apagados || []).pop();
    if(!u){                                                            /* servidor reiniciou: devolve o ultimo registro do arquivo (spot fixo do jogo) */
      const a = removidos(), r = a[a.length - 1]; if(!r) return { erro: 'nada para desfazer' };
      const base = ((SP.dion_l2 && SP.dion_l2.spots) || []).concat((SP.dion_inicio && SP.dion_inicio.spots) || []).find(q => mesmoSpot(q, r)); if(!base) return { erro: 'nao achei o spot de ' + r.tipo + ' em (' + r.x + ', ' + r.z + ')' };
      const X = this.xf, w = X ? praMundo(X, base.x, base.z) : [base.x, base.z], s = Object.assign({}, base, { x: w[0], z: w[1], h: base.h + (X ? X.y : 0) });
      u = { sp: this.L.find(q => !q.s.adm && mesmoSpot(q.s, { tipo: s.tipo, x: s.x, z: s.z })) || { s, v: [] }, reg: { tipo: r.tipo, x: r.x, z: r.z }, adm: false };
    }
    if(this.L.indexOf(u.sp) < 0) this.L.push(u.sp); const vg = { m: null, t: 0 }; u.sp.v.push(vg); this.nasce(u.sp, vg, []);
    if(u.adm){ const a = spotsDion(), i = a.findIndex(q => mesmoSpot(q, u.reg)); if(i >= 0) a[i].n = (a[i].n | 0 || 1) + 1; else { const s = u.sp.s; a.push({ tipo: s.tipo, n: 1, raio: s.raio, agr: s.agr, x: u.reg.x, z: u.reg.z, h: Math.round((s.h - (this.xf ? this.xf.y : 0)) * 100) / 100, dif: s.dif, chefe: s.chefe ? 1 : undefined, resp: s.resp }); } salvaSpotsDion(a); }
    else { const a = removidos(); for(let i = a.length - 1; i >= 0; i--) if(mesmoSpot(a[i], u.reg)){ a.splice(i, 1); break; } salvaRemovidos(a); }
    return { ok: 1, nome: (DG.mobs[u.reg.tipo] || {}).name || u.reg.tipo, x: u.reg.x, z: u.reg.z };
  }
  adminArq(){ return { arq: ARQ_DION, existe: fs.existsSync(ARQ_DION), salvos: spotsDion().length }; }
  adminLista(){ return this.L.filter(sp => sp.s.adm).map(sp => ({ tipo: sp.s.tipo, n: sp.s.n, x: Math.round(sp.s.x * 10) / 10, z: Math.round(sp.s.z * 10) / 10, chefe: !!sp.s.chefe })); }
  /* ponto livre no chao do spot */
  ponto(s){ for(let k = 0; k < 30; k++){ const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * s.raio, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, h = this.G.chao(x, z, s.h); if(h !== null && Math.abs(h - s.h) < 1.5) return [x, z, h]; } return null; }
  nasce(sp, vg, jog){
    const s = sp.s, T = tipoMob(s.tipo); if(!T) return; let p = null, md = -1;
    for(let i = 0; i < 8 && md < 9; i++){ const q = this.ponto(s); if(!q) break; const d = jog.reduce((a, P) => Math.min(a, Math.hypot(P.x - q[0], P.z - q[1])), 99); if(d > md){ md = d; p = q; } }      /* [spots 26/12] com gente parada no meio do spot o mob nao voltava: tenta 8 pontos e fica no mais longe */
    if(!p || md < (s.adm ? 2.5 : 4)) return;           /* nao nasce colado em ninguem (spots do GM: so 2,5 m, para voltarem a nascer perto de quem acabou de entrar) */
    const m = { id: this.novoId ? this.novoId() : this.prox++, dif: s.dif || this.difMapa, tipo: s.tipo, T, x: p[0], z: p[1], y: p[2], hx: p[0], hz: p[1], hy: p[2], f: Math.random() * 6.283, hp: hpNativo(T, s.tipo), max: hpNativo(T, s.tipo),
      agr: !!(s.chefe || T.agressivo || Math.random() < (s.agr || 0)), engaj: false, volta: false, vt: 0, st: 0, stT: 0, alvo: 0, dano: new Map(), foco: null, morto: false, mT: 0, chefe: !!s.chefe };
    this.mobs.set(m.id, m); vg.m = m;
    if(s.chefe && this.aviso && (s.resp || 300) >= 200) this.aviso(T.name + ' apareceu em ' + (s.local || ({ curuma: 'Cruma', fortress: 'Fortaleza', pantano: 'Pantano Flamejante', dion: 'Dion' })[this.mapa] || 'Talking Island') + '!');
  }
  /* jogadores vivos do canal (lista de J do server.js) */
  tick(t, dt, jog){
    if(!this.ok()) return;
    const vivos = jog.filter(P => !P.morto && !(P.hp <= 0));      /* caido no mundo aberto (vida 0) nao e alvo */
    this.tSpot -= dt;
    if(this.tSpot <= 0){ this.tSpot = .5;
      for(const sp of this.L){
        const s = sp.s; let d = 1e9; for(const P of vivos) d = Math.min(d, Math.hypot(P.x - s.x, P.z - s.z));
        for(const vg of sp.v){
          if(vg.m && vg.m.morto && t - vg.m.mT > CORPO_S){ const mo = vg.m; this.mobs.delete(mo.id); vg.m = null; vg.t = t - (CORPO_S - 2) + (s.chefe ? (s.resp || 300) : (this.M.respawn || 30)) * (.85 + Math.random() * .3); if(s.chefe && this.aviso && (s.resp || 300) >= 200) this.aviso(mo.T.name + ' foi derrotado! Volta em cerca de ' + Math.round((vg.t - t) / 60) + ' min.'); }
          if(!vg.m){ if(d < (this.M.ativa || 80) && t >= vg.t) this.nasce(sp, vg, vivos); }
          else if(!vg.m.morto && d > (this.M.solta || 110) && !vg.m.engaj){ this.mobs.delete(vg.m.id); vg.m = null; }
        }
      }
    }
    for(const m of this.mobs.values()) if(!m.morto) this.ia(m, t, dt, vivos);
  }
  porId(jog, id){ return jog.find(P => P.id === id) || null; }
  /* [mobs-l2 23/12/2026] aCis (AttackableAI.onEvtAttacked): mob do L2 que APANHA chama so os parados do MESMO cla a clanRange; quem nao tem cla (Keltir, lobo, urso) luta sozinho */
  chama(m){
    const s = stMob(m); if(!s.cla) return;
    for(const o of this.mobs.values()) if(o !== m && !o.morto && !o.engaj && !o.volta && Math.hypot(o.x - m.x, o.z - m.z) <= s.claR && Math.abs(o.y - m.y) < 4){ const c = o.T.l2 && stMob(o).cla; if(c && c.some(x => s.cla.includes(x))){ o.alvo = m.alvo; this.engaja(o, false); } }
  }
  engaja(m, ajuda){
    if(m.morto || (m.engaj && !m.volta)) return; m.engaj = true; m.volta = false; m.st = 0; m.dest = null;
    if(ajuda === false || (NATIVO && m.T.l2)) return;      /* mob do L2: ajuda so pelo cla, em `chama` */
    for(const o of this.mobs.values()) if(o !== m && !o.morto && !o.engaj && !o.volta && Math.hypot(o.x - m.x, o.z - m.z) <= this.A.ajuda) this.engaja(o, false);
  }
  anda(m, dx, dz, k){
    if(m.T.fixo) return false;      /* [prime] Core: canMove=false no aCis */
    const d = Math.hypot(dx, dz) || 1, nx = m.x + dx / d * k, nz = m.z + dz / d * k, h = this.G.chao(nx, nz, m.y);
    if(m.barra && m.barra(nx, nz)) return false;      /* [siege] portao fechado barra o guarda */
    if(h !== null && Math.abs(h - m.y) <= PASSO){ m.x = nx; m.z = nz; m.y = h; return true; }
    const hx = this.G.chao(nx, m.z, m.y); if(hx !== null && Math.abs(hx - m.y) <= PASSO){ m.x = nx; m.y = hx; return true; }      /* desliza na parede */
    const hz = this.G.chao(m.x, nz, m.y); if(hz !== null && Math.abs(hz - m.y) <= PASSO){ m.z = nz; m.y = hz; return true; }
    return false;
  }
  alvoDe(m, t, vivos){
    if(m.foco && t < m.foco.ate){ const P = this.porId(vivos, m.foco.id); if(P) return P; }
    if(m.alvo){ const P = this.porId(vivos, m.alvo); if(P) return P; }
    let b = null, bd = 1e9; for(const P of vivos){ if(silencioso(P, t) && !m.dano.has(P.id)) continue; const d = Math.hypot(P.x - m.x, P.z - m.z); if(d < bd){ bd = d; b = P; } } return b;
  }
  /* [passeio 23/12/2026] (Icaro: 'os mobs ficam parados, nao tem vida') aCis, AttackableAI.thinkActive: a cada segundo, 1 chance em 30 (RandomWalkRate) de ANDAR ate um ponto a ate
     200 unidades (MaxDriftRange = 10 m) de onde nasceu, na walkSpd do mob (escala 0,05 = a do personagem). Chefe e guarda nao passeiam (setNoRndWalk). O snap manda estado 3 = passeando. */
  passeia(m, dt, vk){
    if(!m.dest){
      if(m.chefe || m.barra || m.T.golpes || m.T.isMiniBoss || SEM_ANDAR[m.T.modelo] || Math.random() * 30 >= dt) return;
      m.dest = [m.hx + (Math.random() * 2 - 1) * 10, m.hz + (Math.random() * 2 - 1) * 10];      /* Location.setUsingRandomOffset */
    }
    const v = Math.min(m.T.speed || 2.6, NATIVO && m.T.l2 ? stMob(m).andar : (m.T.speed || 2.6) * .5) * vk, dx = m.dest[0] - m.x, dz = m.dest[1] - m.z, d = Math.hypot(dx, dz), x0 = m.x, z0 = m.z; if(!(v > 0) || d < .15){ m.dest = null; return; }
    if(!this.anda(m, dx, dz, Math.min(d, v * dt)) || Math.hypot(m.x - x0, m.z - z0) < Math.min(d, v * dt) * .3){ m.dest = null; return; }      /* parede ou degrau: para ali */
    m.f = Math.atan2(dx, dz);
  }
  /* [skills-mob 23/12/2026] habilidade nativa do mob (data/skills_mobs.json). aCis, AttackableAI.thinkAttack: a ate 150 unidades sorteia uma de perto, mais longe uma de longe; gasta MP e tem recarga.
     No nosso no-target: o mob conjura virado para o alvo; `HAB_MARCA` s antes do fim a direcao TRAVA e a marca aparece no chao; no fim a magia sai e so pega quem esta na marca. */
  habLimpa(m){ if(!m.hb) return; m.hb = null; m.st = 0; if(this.tele) this.tele({ t: 'mhab', id: m.id, f: 2 }); }
  habIa(m, P, vivos, t, dx, dz, d){
    const L = NATIVO && m.T.l2 && HAB.mobs[m.tipo]; if(!L) return false;
    if(m.hb && m.hb.s.mag && this.temSt(m, 'mudo', t)) this.habLimpa(m);      /* Silence: corta a magia no meio e nao deixa comecar outra */
    const h = m.hb, r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
    if(h){
      if(h.s.tipo === 'cura'){ if(t < h.t) return true; const V = this.mobs.get(h.v), A = stMob(m); if(V && !V.morto){ V.hp = Math.min(V.max, V.hp + Math.round(h.s.poder + Math.sqrt(2 * A.mAtk))); if(this.tele) this.tele({ t: 'mhab', id: m.id, f: 3, k: h.k, a: V.id }); } m.hb = null; m.st = 2; m.stT = t + .5; return true; }
      if(h.s.tipo === 'buff'){ if(t < h.t) return true; (m.bL2 = m.bL2 || {})[h.s.st.grupo[1]] = { st: h.s.st, ate: t + h.s.dur, ord: h.s.st.ordem[1], g: h.s.st.grupo[1], n: h.s.nome, id: h.s.id }; if(this.tele) this.tele({ t: 'mhab', id: m.id, f: 3, k: h.k, a: m.id }); m.hb = null; m.st = 2; m.stT = t + .5; return true; }      /* [prime] BOSS Shield: P.Def. x1,5 nele mesmo */
      /* aCis, Heal: poder + raiz(2 x M.Atk) */
      if(!h.q){ m.f = Math.atan2(dx, dz); if(t >= h.t - h.w){ const [k, a, b] = h.s.marca, c = k === 'circ'; h.q = { k: c || k === 'aura' ? 'hex' : k, x: c ? P.x : m.x, z: c ? P.z : m.z, y: c && P.y !== undefined ? P.y : m.y, ang: m.f, a, b };
        if(this.tele) this.tele({ t: 'mhab', id: m.id, f: 1, k: h.k, w: r2(h.t - t), q: [h.q.k, r1(h.q.x), r1(h.q.z), r1(h.q.y), r2(m.f), a, b] }); } }
      if(t >= h.t){ this.habSolta(m, h, vivos); m.hb = null; m.st = 2; m.stT = t + 1; }
      return true;
    }
    if(m.st) return false;
    if(m.mp === undefined){ m.mpMax = stMob(m).mpMax; m.mp = m.mpMax; m.mpT = t; m.hcd = {}; } else { m.mp = Math.min(m.mpMax, m.mp + (t - m.mpT) * .4); m.mpT = t; }
    const mudo = this.temSt(m, 'mudo', t), pode = ([k, s]) => !(s.vida && m.hp > m.max * s.vida) && !(mudo && s.mag) && m.mp >= s.mp && t >= (m.hcd[k] || 0), T = L.map(k => [k, HAB.skills[k]]).filter(pode), cura = T.find(x => x[1].tipo === 'cura'), deb = T.find(x => x[1].tipo === 'deb'); let v = 0;
    if(cura) v = this.habFerido(m, cura[1].alc);      /* cura: ele mesmo ou alguem do cla com menos de 75% da vida */
    let usa = v ? cura : null;
    if(!usa && deb && t >= (m.hdT || 0)){ m.hdT = t + 1; const g = deb[1].st.grupo[1], ja = P.bL2 && P.bL2[g]; if(Math.random() < .1 && d <= deb[1].alc && !(ja && ja.ate > t)) usa = deb; }      /* aCis: 10% por segundo, se o alvo ainda nao tem */
    if(!usa && m.prime){ const e = T.find(x => x[1].tipo === 'buff'); if(e && t >= (m.hbT || 0)){ m.hbT = t + 1; const b = m.bL2 && m.bL2[e[1].st.grupo[1]]; if(!(b && b.ate > t) && Math.random() < .1) usa = e; } }
    if(!usa && m.prime && t < (m.habT || 0)) return false;      /* [prime] respiro entre skills: o ataque comum aparece no meio (nos scripts do aCis a skill e sorteada a cada golpe) */
    const S = usa ? [usa] : T.filter(([k, s]) => (s.tipo === 'dano' || s.tipo === 'ctrl') && (m.prime || s.marca[0] === 'aura' || (s.alc > 4.5) === (d > 4.5)) && d <= s.alc && d >= (s.min || 0)); if(!S.length) return false;
    const [k, s] = S[Math.random() * S.length | 0]; m.mp -= s.mp; m.hcd[k] = t + Math.max(s.hit, s.cd); if(m.prime) m.habT = t + s.hit + 3; m.f = Math.atan2(dx, dz); m.st = 1; m.hb = { k, s, t: t + s.hit, w: Math.min(m.prime && s.marca ? Math.max(HAB_MARCA, Math.min(2.2, s.marca[1] * .22)) : HAB_MARCA, s.hit), q: null, v };      /* [prime] area grande avisa por mais tempo: da para sair andando */
    if(this.tele) this.tele({ t: 'mhab', id: m.id, f: 0, k, T: s.hit }); return true;
  }
  /* [prime] Zaken.java: a cada 25% de vida perdida ele some e aparece em outro ponto (Instant Move); aqui, dentro da propria area da luta */
  pisca(m, t){
    const k = (HAB.mobs[m.tipo] || []).find(x => HAB.skills[x].tipo === 'pisca'); if(!k) return; const q = Math.ceil(m.hp / m.max * 4); if(m.quarto === undefined || q > m.quarto) m.quarto = q; if(q >= m.quarto || m.hp <= 0) return; m.quarto = q;
    for(let i = 0; i < 12; i++){ const a = Math.random() * 6.283, r = 8 + Math.random() * 8, x = m.hx + Math.sin(a) * r, z = m.hz + Math.cos(a) * r, y = this.G.chao(x, z, m.y); if(y === null || Math.abs(y - m.hy) > 2 || Math.hypot(x - m.x, z - m.z) < 6) continue; this.habLimpa(m); if(this.tele){ this.tele({ t: 'mhab', id: m.id, f: 3, k, a: m.id }); this.tele({ t: 'mhab', id: m.id, f: 4, k, p: [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(z * 10) / 10] }); } m.x = x; m.z = z; m.y = y; m.st = 2; m.stT = t + .8; m.trocaT = 0; break; } }
  habFerido(m, alc){ const cla = stMob(m).cla, fer = x => !x.morto && x.hp < x.max * .75; if(fer(m)) return m.id; if(cla) for(const x of this.mobs.values()) if(x !== m && x.T.l2 && fer(x) && Math.hypot(x.x - m.x, x.z - m.z) <= alc && stMob(x).cla === cla) return x.id; return 0; }
  habSolta(m, h, vivos){
    if(!this.fere) return; const q = h.q, D = Q => Math.hypot(Q.x - m.x, Q.z - m.z), L = vivos.filter(Q => Math.abs((Q.y === undefined ? m.y : Q.y) - q.y) <= 5 && this.dentroMarca(q, Q.x, Q.z, .8)).sort((a, b) => D(a) - D(b));
    for(const Q of (q.k === 'hex' || h.s.todos) && !h.s.um ? L : L.slice(0, 1)){      /* TARGET_ONE: so o primeiro da marca; area: todos */
      const ev = { t: 'mdmg', de: m.id, dmg: m.T.dmg, cost: 42, parry: !h.s.mag, aoe: !!h.s.mag, interrupt: false, stun: 0, sk: { p: h.s.poder, el: h.s.el, m: h.s.mag, b: h.s.blow, deb: h.s.tipo === 'deb' ? h.k : undefined, tb: h.s.tipo === 'dano' && h.s.st ? h.k : undefined, fx: h.s.cc || h.s.leva || h.s.roubo || h.s.cancela ? h.k : undefined, so: h.s.tipo === 'ctrl' ? 1 : undefined }, z: [q.k, Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10, Math.round(q.ang * 100) / 100, q.a, q.b] };
      const voo = q.k === 'rect' ? D(Q) / HAB_VOO : 0; if(voo > .05) setTimeout(() => this.fere(Q, ev), voo * 1000); else this.fere(Q, ev); }
  }
  ia(m, t, dt, vivos){
    const T = m.T; if(m.hb && (!m.engaj || m.volta || t < (m.pausaAte || 0) || t < (m.medoAte || 0))) this.habLimpa(m);
    if(m.pausaAte && t < m.pausaAte) return;                                                     /* [puxao] 23/11/2026: acabou de ser puxado: perde o fio por um instante */
    if(m.medoAte && t < m.medoAte){ const fx = m.x - m.medoX, fz = m.z - m.medoZ; m.st = 0; m.f = Math.atan2(fx, fz); this.anda(m, fx, fz, T.speed * 1.1 * dt); return; }      /* [05/12/2026] Horror / Banish Undead: foge de quem lancou (2 s) */
    if(m.prime) this.pisca(m, t);
    const vk = this.velK(m, t);                                                                   /* [05/12/2026] Shackle prende (0); Hamstring deixa lento (runSpd do debuff) */
    if(m.volta){
      const vx = m.hx - m.x, vz = m.hz - m.z, vd = Math.hypot(vx, vz); m.vt += dt; if(!m.prime) m.hp = Math.min(m.max, m.hp + m.max * dt * .25);      /* [prime] chefe da Prime volta para o lugar sem se curar: senao bastava puxar para zerar a disputa */
      if(vd < .8 || m.vt > 25){ m.x = m.hx; m.z = m.hz; m.y = m.hy; m.volta = false; m.vt = 0; if(!m.prime) m.hp = m.max; m.dano.clear(); m.alvo = 0; return; }
      m.f = Math.atan2(vx, vz); if(!this.anda(m, vx, vz, Math.min(vd, T.speed * 1.4 * dt))){ m.x = m.hx; m.z = m.hz; m.y = m.hy; }
      return;
    }
    let P = null;
    if(!m.engaj){
      if(m.agr){ for(const Q of vivos) if(!silencioso(Q, t) && !(m.paz && m.paz[Q.id] > t) && !(m.poupa && m.poupa(Q)) && Math.hypot(Q.x - m.x, Q.z - m.z) <= (m.visao || this.A.visao) && Math.abs((Q.y || m.y) - m.y) < 4){ m.alvo = Q.id; this.engaja(m); break; } }
      if(!m.engaj){ this.passeia(m, dt, vk); return; }
    }
    m.dest = null;
    const R = T.golpes ? null : this.rivalDe(m, t); if(!R && !m.dano.size && !m.alvo && m.rival){ m.rival = null; m.engaj = false; m.volta = true; m.vt = 0; m.st = 0; return; }      /* a briga entre mobs acabou: volta para casa */
    P = R || this.alvoDe(m, t, m.poupa ? vivos.filter(q => !m.poupa(q)) : vivos);      /* [siege] guarda nao mira o cla dono do castelo */
    if(m.prime && !R && !(m.foco && t < m.foco.ate) && (!P || t >= (m.trocaT || 0) || Math.hypot(P.x - m.x, P.z - m.z) > 30)){ m.trocaT = t + 6 + Math.random() * 4; const L = vivos.filter(q => Math.hypot(q.x - m.hx, q.z - m.hz) <= 32 && Math.hypot(q.x - m.x, q.z - m.z) <= 30 && Math.abs((q.y === undefined ? m.y : q.y) - m.y) < 6); if(L.length) P = L[Math.random() * L.length | 0]; }      /* [prime] como na QueenAnt.java: a rainha troca de alvo entre quem esta na luta; quem corre para longe nao leva a luta embora */
    if(!P || Math.hypot(m.x - m.hx, m.z - m.hz) > this.A.volta || Math.hypot(P.x - m.x, P.z - m.z) > DESISTE){      /* longe de casa ou alvo fugiu: desiste */ m.engaj = false; m.volta = true; m.vt = 0; m.st = 0; return; }
    if(!R) m.alvo = P.id;
    const dx = P.x - m.x, dz = P.z - m.z, d = Math.hypot(dx, dz), alc = (T.range || 2) + .4;
    if(R){ if(m.hb) this.habLimpa(m); } else if(this.habIa(m, P, vivos, t, dx, dz, d)) return;
    if(T.golpes){ this.iaChefe(m, P, vivos, t, dt, dx, dz, d); return; }                              /* [chefes-marcados] chefe com golpes marcados no chao */
    if(m.st === 1){ if(t >= m.stT){ this.golpe(m, P, vivos, t); m.st = 2; m.stT = t + (NATIVO && T.l2 ? Math.max(.3, SL2.intervaloGolpe(stMob(m)) / this.stK(m, 'pAtkSpd', t) - (T.wind || .8)) : T.rec || 1.2); } return; }      /* mob do L2: um golpe a cada 500000 / Atk. Spd. (aCis) */
    if(m.st === 2){ if(t >= m.stT) m.st = 0; return; }
    m.f = Math.atan2(dx, dz);
    if(T.ranged && T.keep && d < T.keep - 1){ this.anda(m, -dx, -dz, T.speed * .7 * vk * dt); return; }        /* mago/olho: mantem distancia */
    if(d > alc){ this.anda(m, dx, dz, Math.min(d - alc * .8, T.speed * vk * dt)); return; }
    m.st = 1; m.stT = t + (T.wind || .8);                                                            /* prepara o golpe (o jogo mostra e da para esquivar) */
  }
  /* [chefes-marcados] 14/11/2026 (dono): chefe de campo com luta corrida e TODO golpe marcado no chao (como o Baium). Dados: dungeon.json -> mobs.<tipo>.golpes
     (k = cone | rect | hex; ver tools/spots/rebalancear.js -> VAR). O servidor escolhe o golpe, manda as marcas (`mtele`: o jogo desenha e enche ate o dano) e, quando o tempo
     de cada marca acaba, fere quem esta dentro (`mdmg` com a marca em `z`: o jogo confere a propria posicao, entao esquivar/sair da marca funciona sem atraso de rede).
     Abaixo de 35% de vida: furia (marcas 25% mais rapidas). Marca = { k, x, z, ang, a, b, t0, t }: cone a = raio, b = meio-angulo; rect a = comprimento, b = largura; hex a = raio. */
  iaChefe(m, P, vivos, t, dt, dx, dz, d){
    const T = m.T;
    if(m.st === 1){
      for(const q of m.marcas){
        if(q.segue && !q.env && t >= q.t0){ q.env = true; const Q = this.porId(vivos, q.segue); if(Q){ q.x = Q.x; q.z = Q.z; } if(this.tele) this.tele(this.msgTele(m, [q], t)); }      /* marca que persegue: sai onde o alvo esta agora */
        if(!q.ok && t >= q.t){ q.ok = true; this.fereMarca(m, q, vivos); if(q.avanca) this.avanca(m, q.avanca); }
      }
      if(t >= m.stT){ m.st = 2; m.stT = t + (m.gp.rec || .8) * m.furia; }
      return;
    }
    if(m.st === 2){ if(t >= m.stT) m.st = 0; return; }
    if(!T.fixo) m.f = Math.atan2(dx, dz);
    const alc = (T.range || 2) + .4, perto = d <= alc, cabe = T.golpes.filter(g => d <= g.dist && d >= (g.min || 0));
    if(!perto && !(cabe.length && t >= (m.longeT || 0))){ this.anda(m, dx, dz, Math.min(d - alc * .8, T.speed * dt)); return; }      /* longe: so usa golpe de alcance de vez em quando; no resto corre atras */
    let L = cabe.length ? cabe : [T.golpes.reduce((a, b) => (b.min || 0) < (a.min || 0) ? b : a)];
    if(L.length > 1) L = L.filter(g => g !== m.gp);                                                    /* nao repete o mesmo golpe em seguida */
    let tot = 0; for(const g of L) tot += g.peso || 1; let r = Math.random() * tot, g = L[0]; for(const x of L){ r -= x.peso || 1; if(r <= 0){ g = x; break; } }
    m.furia = m.hp < m.max * .35 ? .75 : 1; m.longeT = t + 2 + Math.random() * 2;
    const wind = (g.wind || .8) * m.furia, n = Math.max(1, g.n | 0), M = [];
    for(let i = 0; i < n; i++){
      const t0 = t + i * (g.intervalo || 0) * m.furia, q = { k: g.k, x: m.x, z: m.z, y: m.y, ang: m.f, t0, t: t0 + wind, ok: false, g };
      if(g.k === 'hex'){ q.a = g.rad; q.b = 0;
        if(g.mira){ const e = i ? (g.espalha || 0) : 0, a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * e; q.x = P.x + Math.cos(a) * rr; q.z = P.z + Math.sin(a) * rr; q.y = P.y === undefined ? m.y : P.y; q.segue = !e && i > 0 ? P.id : 0; } }      /* espalha 0: cada marca cai onde o alvo ESTIVER quando ela comeca (persegue) */
      else { q.ang = m.f + (n > 1 ? (i - (n - 1) / 2) * (g.abre || 0) : 0); if(g.k === 'cone'){ q.a = g.rad; q.b = g.half; } else { q.a = g.len; q.b = g.w; if(g.avanca && i === n - 1) q.avanca = g.avanca; } }
      M.push(q);
    }
    m.gp = g; m.marcas = M; m.st = 1; m.stT = M[M.length - 1].t;
    if(this.tele) this.tele(this.msgTele(m, M.filter(q => !q.segue), t));
  }
  msgTele(m, M, t){ const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
    return { t: 'mtele', id: m.id, n: m.gp.nome || '', c: m.T.css || '', L: M.map(q => [q.k, r1(q.x), r1(q.z), r1(q.y), r2(q.ang), q.a, q.b, r2(Math.max(0, q.t0 - t)), r2(q.t - Math.max(t, q.t0))]) }; }
  dentroMarca(q, px, pz, mg){
    const dx = px - q.x, dz = pz - q.z, d = Math.hypot(dx, dz);
    if(q.k === 'hex') return d <= q.a * .92 + mg;
    if(q.k === 'cone'){ if(d > q.a + mg) return false; if(d < 1) return true; let df = Math.atan2(dx, dz) - q.ang; while(df > Math.PI) df -= 6.2832; while(df < -Math.PI) df += 6.2832; return Math.abs(df) <= q.b + mg / d; }
    const s = Math.sin(q.ang), c = Math.cos(q.ang), fr = dx * s + dz * c, la = dx * c - dz * s; return fr >= -.6 - mg && fr <= q.a + mg && Math.abs(la) <= q.b / 2 + mg;
  }
  fereMarca(m, q, vivos){
    if(m.morto || !this.fere) return; const g = q.g, dmg = Math.max(1, Math.round(m.T.dmg * (g.mul || 1)));
    for(const Q of vivos){
      if(Math.abs((Q.y === undefined ? m.y : Q.y) - q.y) > 5 || !this.dentroMarca(q, Q.x, Q.z, 1.5)) continue;       /* folga de 1,5 m: quem decide de verdade e o jogo de quem apanha (posicao exata) */
      this.fere(Q, { t: 'mdmg', de: m.id, dmg, cost: 42, parry: !!g.parry, aoe: !g.parry, interrupt: !!g.interrompe, stun: g.stun || 0, z: [q.k, Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10, Math.round(q.ang * 100) / 100, q.a, q.b] });
    }
  }
  avanca(m, dist){                                                     /* o chefe corre pela marca (sem passar do limite de volta para casa) */
    const sx = Math.sin(m.f), sz = Math.cos(m.f);
    for(let p = 0; p < dist; p += .5){ const x0 = m.x, z0 = m.z, y0 = m.y; if(!this.anda(m, sx, sz, .5)) break; if(Math.hypot(m.x - m.hx, m.z - m.hz) > this.A.volta - 3){ m.x = x0; m.z = z0; m.y = y0; break; } }
  }
  golpe(m, P, vivos, t){
    const T = m.T, alvos = P.T ? [P] : T.aoe ? vivos.filter(Q => Math.hypot(Q.x - m.x, Q.z - m.z) <= (T.range || 2) + 1.2) : [P];
    for(const Q of alvos){
      const d = Math.hypot(Q.x - m.x, Q.z - m.z); if(!T.aoe && d > (T.range || 2) + 2.2) continue;     /* saiu do alcance durante a preparacao */
      if(Q.T){ this.fereRival(m, Q, t); continue; }
      const ev = { t: 'mdmg', de: m.id, dmg: T.dmg, cost: T.armor ? 42 : 24, parry: !T.aoe, aoe: !!T.aoe, interrupt: !!T.interrupt, stun: T.stun || 0 };
      if(T.ranged){ const atraso = Math.min(1.5, d / (T.projSpeed || 10)); if(this.tiro) this.tiro(m, Q, atraso); if(this.fere) setTimeout(() => this.fere(Q, ev), atraso * 1000); }
      else if(this.fere) this.fere(Q, ev);
    }
  }
  /* dano do jogador J no mob id: devolve o mob se morreu */
  mobDe(id){ return this.mobs.get(id) || null; }
  noRaio(x, z, r){ const L = []; for(const m of this.mobs.values()) if(!m.morto && Math.hypot(m.x - x, m.z - z) <= r) L.push(m); return L; }      /* [veneno] mobs dentro da area */
  acorda(Jg, id){ const m = this.mobs.get(id); if(m && !m.morto && (!m.engaj || m.volta)){ m.volta = false; m.alvo = Jg.id; this.engaja(m); } }      /* [veneno 24/12] maldicao sem dano na hora tambem chama o mob */
  hit(Jg, id, d, t, nat){
    const m = this.mobs.get(id); if(!m || m.morto) return null;
    if(Math.hypot(Jg.x - m.x, Jg.z - m.z) > ALC_MAX) return null;                                          /* longe demais para ter acertado */
    d = Math.max(0, Math.min(nat ? 90000 : 2500, d | 0)); if(!d) return null;
    if(m.T.armor) d = Math.max(1, Math.round(d * .85));
    if(m.aoFerir) m.aoFerir(Jg.id, Math.min(d, m.hp));      /* [prime] dano por cla */
    m.hp = Math.max(0, m.hp - d); m.dano.set(Jg.id, (m.dano.get(Jg.id) || 0) + d);
    if(!m.engaj || m.volta){ m.volta = false; m.alvo = Jg.id; this.engaja(m); }
    if(NATIVO && m.T.l2) this.chama(m);
    if(m.hp <= 0){ m.morto = true; m.mT = t; m.st = 0; return m; }
    return null;
  }
  /* [puxao] 23/11/2026 (dono): Corrente de Puxao do Guardiao puxa o mob ate a frente dele, mas NAO sempre (probabilidade como nos jogos): mob comum 80%, bruto (armor) 35%, chefe/mini-chefe nunca.
     O jogador manda o ponto (x, z) a ~2,6 m dele; o servidor confere distancia e chao, move o mob e o deixa 0,7 s sem agir. Devolve { ok, motivo } (ok = puxou; motivo = 'imune' | 'resistiu' | 'terreno'). */
  puxa(Jg, id, x, z, t){
    const m = this.mobs.get(id); if(!m || m.morto) return null;
    if(Math.hypot(Jg.x - m.x, Jg.z - m.z) > 22) return null;                                    /* longe demais para ter acertado */
    if(/^chefe|^mini_boss/.test(m.tipo) || m.T.isMiniBoss || m.T.golpes) return { ok: false, motivo: 'imune' };
    if(Math.random() > (m.T.armor ? .35 : .8)) return { ok: false, motivo: 'resistiu' };
    let dx = x - Jg.x, dz = z - Jg.z; const dd = Math.hypot(dx, dz) || 1; if(dd > 4){ dx = dx / dd * 4; dz = dz / dd * 4; }
    const nx = Jg.x + dx, nz = Jg.z + dz, h = this.G.chao(nx, nz, m.y);
    if(h === null || Math.abs(h - m.y) > 2.5) return { ok: false, motivo: 'terreno' };
    m.x = nx; m.z = nz; m.y = h; m.st = 0; m.pausaAte = t + .7; m.f = Math.atan2(Jg.x - nx, Jg.z - nz);
    if(!m.engaj || m.volta){ m.volta = false; m.alvo = Jg.id; this.engaja(m); }
    return { ok: true };
  }
  /* [elemental] 28/11/2026: Sleep / Sleeping Cloud do Mago Elemental: o mob dorme (fica parado, sem golpe) por `s` s (regra de controle 1,5-2 s); chefe/mini-chefe imune. */
  /* [classes-l2] Aggression do L2 (TARGET_ONE): provoca so o mob mais perto da direcao da mira (cone de 35 graus) ate `alc` m */
  tauntUm(Jg, f, alc, t){ let b = null, bs = 1e9; for(const m of this.mobs.values()){ if(m.morto) continue; const dx = m.x - Jg.x, dz = m.z - Jg.z, d = Math.hypot(dx, dz); if(d > alc) continue; let da = Math.abs(Math.atan2(dx, dz) - f); if(da > Math.PI) da = 2 * Math.PI - da; if(da > .61 && d > 2.5) continue; const sc = d + da * 6; if(sc < bs){ bs = sc; b = m; } }
    if(!b) return null; b.foco = { id: Jg.id, ate: t + FOCO_S }; b.alvo = Jg.id; if(!b.engaj) this.engaja(b, false); return { d: bs }; }
  dorme(Jg, id, s, t){
    const m = this.mobs.get(id); if(!m || m.morto) return null;
    if(Math.hypot(Jg.x - m.x, Jg.z - m.z) > ALC_MAX) return null;
    if(/^chefe|^mini_boss/.test(m.tipo) || m.T.isMiniBoss || m.T.golpes) return { ok: false, motivo: 'imune' };
    m.st = 0; m.pausaAte = Math.max(m.pausaAte || 0, t + s); return { ok: true };
  }
  /* [05/12/2026] prender (Shackle, Mass Shackling) e medo (Horror, Banish Undead/Seraph) do L2: 2 s certos (regra DN); chefe imune; `so` = so pega essa raca do aCis */
  controla(Jg, id, k, s, t, so){
    const m = this.mobs.get(id); if(!m || m.morto) return null;
    if(Math.hypot(Jg.x - m.x, Jg.z - m.z) > ALC_MAX) return null;
    if(/^chefe|^mini_boss/.test(m.tipo) || m.T.isMiniBoss || m.T.golpes) return { ok: false, motivo: 'imune' };
    if(so && racaMob(m) !== so) return { ok: false, motivo: 'imune' };
    if(k === 'prende') m.presoAte = Math.max(m.presoAte || 0, t + s); else { m.medoAte = t + s; m.medoX = Jg.x; m.medoZ = Jg.z; m.st = 0; }
    return { ok: true };
  }
  /* [humanos 05/12/2026] Peace / Veil / Trick / Bluff / Forget (aggro do aCis): o mob que mira voce esquece e volta (15 s sem te pegar de novo); f = so o da direcao da mira; tudo = qualquer mob em volta */
  calma(Jg, r, t, f, tudo, lst){ let n = 0; for(const m of this.mobs.values()){ if(m.morto || Math.hypot(m.x - Jg.x, m.z - Jg.z) > r) continue; if(!tudo && m.alvo !== Jg.id && !(m.foco && m.foco.id === Jg.id)) continue;
      if(f !== null && f !== undefined){ let da = Math.abs(Math.atan2(m.x - Jg.x, m.z - Jg.z) - f); if(da > Math.PI) da = 2 * Math.PI - da; if(da > .7 && Math.hypot(m.x - Jg.x, m.z - Jg.z) > 2.5) continue; }
      if(/^chefe|^mini_boss/.test(m.tipo) || m.T.isMiniBoss) continue; m.paz = m.paz || {}; m.paz[Jg.id] = t + 15; m.foco = null; m.alvo = 0; m.engaj = false; m.volta = true; m.vt = 0; m.st = 0; if(m.dano) m.dano.delete(Jg.id); n++; if(lst) lst.push(m.id); if(f !== null && f !== undefined) break; }
    return n; }
  /* [24/12/2026] maldicoes no mob: Wind Shackle atrasa o golpe, Silence corta a magia, Confusion / Curse Discord fazem ele bater nos outros */
  stK(m, st, t){ let k = 1; if(m.bL2) for(const g in m.bL2){ const b = m.bL2[g]; if(b.ate > t && b.st[st] && b.st[st][0] === 'mul') k *= b.st[st][1]; } return k; }
  temSt(m, st, t){ if(m.bL2) for(const g in m.bL2){ const b = m.bL2[g]; if(b.ate > t && b.st[st]) return b.st[st][1]; } return 0; }
  rivalDe(m, t){      /* aCis EffectConfusion.onActionTime: a cada 6 s sorteia um alvo em volta; quem apanha revida */
    if(this.temSt(m, 'confuso', t)){ if(!m.rival || !m.rival.conf || t >= m.rival.ate){ const L = [...this.mobs.values()].filter(x => x !== m && !x.morto && !x.volta && Math.hypot(x.x - m.x, x.z - m.z) <= 15 && Math.abs(x.y - m.y) < 4); m.rival = L.length ? { id: L[Math.random() * L.length | 0].id, ate: t + 6, conf: 1 } : null; } }
    else if(m.rival && m.rival.conf) m.rival = null;
    const R = m.rival && t < m.rival.ate && this.mobs.get(m.rival.id); return R && !R.morto ? R : null; }
  fereRival(m, V, t){ if(!(NATIVO && m.T.l2 && V.T.l2)) return; const A = Object.assign({}, stMob(m)), D = Object.assign({}, stMob(V)); A.pAtk *= this.stK(m, 'pAtk', t); D.pDef *= this.stK(V, 'pDef', t); V.hp = Math.max(1, V.hp - SL2.fisico(A, D).dano);      /* nao mata: o abate continua sendo de jogador */
    if(!V.engaj && !V.T.golpes && this.temSt(m, 'confuso', t)){ V.volta = false; V.engaj = true; } if(this.temSt(m, 'confuso', t) && !V.T.golpes && !this.temSt(V, 'confuso', t)) V.rival = { id: m.id, ate: t + 6 }; }
  velK(m, t){ if(m.presoAte && t < m.presoAte) return 0; let k = 1; if(m.bL2) for(const g in m.bL2){ const b = m.bL2[g]; if(b.ate > t && b.st.runSpd && b.st.runSpd[0] === 'mul') k *= b.st.runSpd[1]; } return k; }
  taunt(Jg, r, t){ let n = 0; for(const m of this.mobs.values()){ if(m.morto || Math.hypot(m.x - Jg.x, m.z - Jg.z) > r) continue; m.foco = { id: Jg.id, ate: t + FOCO_S }; m.alvo = Jg.id; if(!m.engaj) this.engaja(m, false); n++; } return n; }
  /* quem mais bateu leva o abate */
  dono(m){ let b = 0, bd = -1; for(const [id, v] of m.dano) if(v > bd){ bd = v; b = id; } return b; }
  snap(P, aoi){
    const o = [];
    for(const m of this.mobs.values()){
      if(Math.abs(m.x - P.x) > aoi || Math.abs(m.z - P.z) > aoi) continue;
      o.push([m.id, m.tipo, Math.round(m.x * 10) / 10, Math.round(m.z * 10) / 10, Math.round(m.y * 10) / 10, Math.round(m.f * 10) / 10, Math.round(m.hp), m.max, m.dest && !m.engaj && !m.volta ? 3 : m.st, m.morto ? 1 : 0, m.agr ? 1 : 0, m.alvo || 0]);
    }
    return o;
  }
}
/* [dg-servidor] 10/11/2026 (roadmap Fase 6: "Mobs e DGs simulados no servidor"): as ondas da DG da Torre (normal / medio / hard) rodam AQUI, nao mais no lider do grupo.
   Mesma IA dos mapas abertos (Mundo: agressao, ajuda, volta, golpe, projetil, taunt), com a regra de ondas que ficava em arena.html (torreDgLoad / torreTick / torreCheck):
   mobs iniciais em anel de 16-46 m em volta do ponto de entrada do andar; reaparece um a cada `respawn` s ate `meta` abates; matar a meta E todos os mini-chefes limpa o andar;
   `tempo` acabou = fim. Dificuldade: vida e velocidade escalam aqui; o dano escala no cliente (hurtPlayer), como sempre. O chefe Baium continua no cliente do lider. */
const TORRE_Y = [-62.0, -33.8, -3.8];
class MundoDg extends Mundo {
  constructor(chave){
    super('torre'); const cfg = DG && DG.torre && DG.torre[chave], D = DG && DG.difficulties && DG.difficulties[chave]; this.chave = chave; this.cfg = cfg; this.D = D; this.dg = true;
    this.M = { dif: chave, respawn: 0, spots: [] }; this.evento = null; this.fim = false; this.limpo = false;
    this.TT = {}; for(const [k, T] of Object.entries(DG.mobs || {})) this.TT[k] = Object.assign({}, T, { hp: Math.round(T.hp * D.hp), speed: T.speed * D.speed });
    this.y = TORRE_Y[(cfg.andar || 1) - 1]; this.sp = this.achaSpawn(); this.iniciar();
  }
  ok(){ return !!(this.G && this.cfg && this.D); }
  livre(x, z, y){ for(const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]){ const h = this.G.chao(x + dx, z + dz, y); if(h === null || Math.abs(h - y) > .7) return false; } return true; }
  achaSpawn(){                                                       /* o ponto livre mais perto do centro da torre, com 2 m de folga em volta (igual a torre.js achaSpawn) */
    const cx = -27.05, cz = -50.71;
    for(let r = 0; r < 70; r++){ const n = r ? Math.ceil(r * 6.3) : 1; for(let a = 0; a < n; a++){ const ang = r ? a / n * 6.283 : 0, x = cx + Math.cos(ang) * r, z = cz + Math.sin(ang) * r; let ok = true;
      for(let k = 0; k < 9 && ok; k++){ const h = this.G.chao(x + (k % 3 - 1) * 2, z + (Math.floor(k / 3) - 1) * 2, this.y + .6); if(h === null || Math.abs(h - this.y) > .7) ok = false; } if(ok) return [x, z]; } }
    return [cx, cz];
  }
  pontoAnel(rmin, rmax, longeDe){
    for(let t = 0; t < 200; t++){ const a = Math.random() * 6.283, r = rmin + Math.random() * (rmax - rmin), x = this.sp[0] + Math.cos(a) * r, z = this.sp[1] + Math.sin(a) * r;
      if(!this.livre(x, z, this.y)) continue; if(longeDe && longeDe.some(P => Math.hypot(P.x - x, P.z - z) < 12) && t < 190) continue; return [x, z, this.G.chao(x, z, this.y)]; }
    return null;
  }
  agrDe(T){ return !!(T.isMiniBoss || T.agressivo || Math.random() < (this.D.agressivos || 0)); }
  cria(tipo, p){
    const T = this.TT[tipo]; if(!T || !p) return null;
    const m = { id: this.prox++, dif: this.chave, tipo, T, x: p[0], z: p[1], y: p[2], hx: p[0], hz: p[1], hy: p[2], f: Math.random() * 6.283, hp: hpNativo(T, tipo, T.hp / ((DG.mobs[tipo] || T).hp || T.hp)), max: hpNativo(T, tipo, T.hp / ((DG.mobs[tipo] || T).hp || T.hp)), agr: this.agrDe(T), engaj: false, volta: false, vt: 0, st: 0, stT: 0, alvo: 0, dano: new Map(), foco: null, morto: false, mT: 0, chefe: !!T.isMiniBoss };
    this.mobs.set(m.id, m); return m;
  }
  iniciar(){                                                          /* (re)comeca o andar */
    this.mobs.clear(); this.kr = 0; this.total = 0; this.nReg = 0; this.tLeft = this.cfg.tempo || 0; this.rsp = 0; this.fim = false; this.limpo = false; this.tEst = 0;
    for(const [tipo, n] of this.cfg.mobs){ const cnt = Math.max(1, Math.round(n * (this.D.count || 1))); this.total += cnt; if(!(DG.mobs[tipo] && DG.mobs[tipo].isMiniBoss)) this.nReg += cnt;
      for(let i = 0; i < cnt; i++) this.cria(tipo, this.pontoAnel(16, 46)); }
  }
  reiniciar(){ this.iniciar(); if(this.evento) this.evento(this.estado('reiniciou')); }
  estado(k){ return { t: 'dgs', k: k || 'estado', limpo: this.limpo ? 1 : 0, kr: this.kr, tot: this.total, nr: this.nReg, tl: Math.round(this.tLeft), meta: this.cfg.meta || 0 }; }
  tick(t, dt, jog){
    if(!this.ok() || this.fim || this.limpo) return;
    const vivos = jog.filter(P => !P.morto && !(P.hp <= 0));
    if(this.cfg.tempo && vivos.length){ this.tLeft -= dt; if(this.tLeft <= 0){ this.fim = true; if(this.evento) this.evento({ t: 'dgs', k: 'fim' }); return; } }
    let vv = 0; for(const m of this.mobs.values()) if(!m.morto && !m.chefe) vv++;
    this.rsp -= dt;
    if(this.rsp <= 0 && this.cfg.meta && this.kr + vv < this.cfg.meta && vv < this.nReg){
      this.rsp = this.cfg.respawn || 3;
      const tipos = this.cfg.mobs.filter(mb => !(DG.mobs[mb[0]] && DG.mobs[mb[0]].isMiniBoss)); let tot = 0; for(const mb of tipos) tot += mb[1];
      let r = Math.random() * tot, tp = tipos[0][0]; for(const mb of tipos){ r -= mb[1]; if(r <= 0){ tp = mb[0]; break; } }
      const p = this.pontoAnel(16, 46, vivos); if(p && this.cria(tp, p)) this.total++;
    }
    for(const m of [...this.mobs.values()]){ if(m.morto){ if(t - m.mT > CORPO_S) this.mobs.delete(m.id); }      /* [corpo 24/12/2026] 7 s como em Dion: os drenos e o Necromancer usam o corpo */ else this.ia(m, t, dt, vivos); }
    this.tEst -= dt; if(this.tEst <= 0){ this.tEst = .5; if(this.evento) this.evento(this.estado()); }
  }
  /* chamado pelo servidor depois de um abate: conta e confere se o andar limpou */
  aoMatar(m){
    if(this.limpo || this.fim) return; if(!m.chefe) this.kr++;
    let chefe = false; for(const o of this.mobs.values()) if(!o.morto && o.chefe) chefe = true;
    if(this.kr >= (this.cfg.meta || 0) && !chefe){ this.limpo = true; for(const o of [...this.mobs.values()]) if(!o.morto) this.mobs.delete(o.id); if(this.evento) this.evento(Object.assign(this.estado('clear'), { kr: this.kr })); }
    else if(this.evento) this.evento(this.estado());
  }
}
const dgTorreOk = chave => !!(DG && DG.torre && DG.torre[chave] && DG.difficulties && DG.difficulties[chave]);
const criaDg = chave => { const W = new MundoDg(chave); return W.ok() ? W : null; };
/* [pagina-unica] o mundo aberto inteiro num canal (o da cidade): Campo + Cruma + Fortaleza + Pantano, cada um com seus spots e seu chao,
   tudo em coordenadas do mundo. Mesma interface do Mundo (server.js nao muda). Ids unicos entre os mapas. */
class Mundos {
  constructor(lista){
    this.mapa = 'campo'; this.prox = 1; const novoId = () => this.prox++;
    this.subs = lista.map(([mapa, xf]) => new Mundo(mapa, xf)).filter(W => W.ok());
    this.subs.forEach(W => { W.novoId = novoId; });
  }
  ok(){ return this.subs.length > 0; }
  set fere(f){ this.subs.forEach(W => { W.fere = f; }); }
  set tiro(f){ this.subs.forEach(W => { W.tiro = f; }); }
  set aviso(f){ this.subs.forEach(W => { W.aviso = f; }); }
  set tele(f){ this.subs.forEach(W => { W.tele = f; }); }                      /* [chefes-marcados] */
  tick(t, dt, jog){ for(const W of this.subs) W.tick(t, dt, jog); }
  dentroMarca(q, px, pz, mg){ return Mundo.prototype.dentroMarca.call(null, q, px, pz, mg); }      /* [26/12/2026] faltava aqui: nos mapas abertos o debuff de mob dava erro no servidor e nunca pegava */
  subDe(id){ return this.subs.find(W => W.mobs.has(id)) || null; }
  noRaio(x, z, r){ let L = []; for(const W of this.subs) L = L.concat(W.noRaio(x, z, r)); return L; }
  acorda(Jg, id){ for(const W of this.subs) if(W.mobs.has(id)) return W.acorda(Jg, id); }
  mobDe(id){ for(const W of this.subs) if(W.mobs.has(id)) return W.mobs.get(id); return null; }
  hit(Jg, id, d, t, nat){ for(const W of this.subs) if(W.mobs.has(id)) return W.hit(Jg, id, d, t, nat); return null; }
  puxa(Jg, id, x, z, t){ for(const W of this.subs) if(W.mobs.has(id)) return W.puxa(Jg, id, x, z, t); return null; }
  tauntUm(Jg, f, alc, t){ let r = null; for(const W of this.subs){ const q = W.tauntUm(Jg, f, alc, t); if(q && (!r || q.d < r.d)) r = q; } return r; }      /* [classes-l2] */
  dorme(Jg, id, s, t){ for(const W of this.subs) if(W.mobs.has(id)) return W.dorme(Jg, id, s, t); return null; }      /* [elemental] */
  controla(Jg, id, k, s, t, so){ for(const W of this.subs) if(W.mobs.has(id)) return W.controla(Jg, id, k, s, t, so); return null; }      /* [05/12/2026] */
  taunt(Jg, r, t){ let n = 0; for(const W of this.subs) n += W.taunt(Jg, r, t); return n; }
  calma(Jg, r, t, f, tudo, lst){ let n = 0; for(const W of this.subs) n += W.calma(Jg, r, t, f, tudo, lst); return n; }      /* [humanos 05/12/2026] */
  dono(m){ return this.subs[0].dono(m); }
  sub(mapa){ return this.subs.find(W => W.mapa === mapa) || null; }
  snap(P, aoi){ let o = []; for(const W of this.subs) o = o.concat(W.snap(P, aoi)); return o; }
}
const mundoAberto = () => new Mundos([['campo', null]].concat(Object.keys(CFG).map(k => [k, xfDe(k)]).filter(q => q[1])));
module.exports = { alcance, tipoDe: tipoMob, habDe: k => HAB.skills[k], grade, Mundo, Mundos, mundoAberto, MundoDg, criaDg, dgTorreOk, xfDe, praMundo, praLocal, CFG, BONUS_PT, recarrega: carrega, dif: mapa => mapa === 'campo' ? 'campo' : ((SP && SP[CFG[mapa].spots] && SP[CFG[mapa].spots].dif) || mapa) };
