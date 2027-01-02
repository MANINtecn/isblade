/* Servidor do jogo (prototipo de PvP): serve os arquivos de prototipo/ e a conexao em tempo real (WebSocket em /ws) no MESMO endereco.
   - MAPAS: 'cidade' (zona segura: so se bate em DUELO combinado) e 'pvp' (mapa de guerra: dois TIMES, sem fogo amigo). Cada mapa tem varios CANAIS (copias, ate CAP jogadores cada).
   - O servidor DECIDE o dano (o ataque chega como intencao; alcance, cone, recarga, guarda e esquiva sao checados aqui) e guarda a vida de cada jogador.
   - A posicao ainda e do cliente (o servidor so limita a velocidade). Anti-trapaca de verdade e a proxima etapa.
   Uso:  node servidor/server.js   (PORT=8000, CAP=50, PVP_MULT=.5, AOI=90)   ->  http://localhost:8000/selecao.html */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
/* [protecao 28/11/2026] um erro nao tratado (numa mensagem de jogador, num timer, num bot) derrubava o processo inteiro: todo mundo caia e os bots sumiam ate o .bat religar.
   Agora o erro vai para o console e para <DATA_DIR>/erros.log (com data e pilha) e o servidor CONTINUA. Limite de 20 registros por minuto para o arquivo nao crescer sem fim. */
{ const arqErro = path.join(process.env.DATA_DIR || path.join(__dirname, 'dados'), 'erros.log'); let janela = 0, nJan = 0;
  const registra = (tipo, e) => { const agoraMs = Date.now(); if(agoraMs - janela > 60000){ janela = agoraMs; nJan = 0; } if(++nJan > 20) return;
    const txt = '[' + new Date().toISOString() + '] ' + tipo + ': ' + ((e && e.stack) || String(e)) + String.fromCharCode(10); console.error(txt); try { fs.appendFileSync(arqErro, txt); } catch(_){} };
  process.on('uncaughtException', e => registra('uncaughtException', e));
  process.on('unhandledRejection', e => registra('unhandledRejection', e)); }
let WebSocketServer;
try { WebSocketServer = require('ws').WebSocketServer; } catch (e) { WebSocketServer = require(path.join(__dirname, '..', 'prototipo', 'node_modules', 'ws')).WebSocketServer; }

const PORT = +process.env.PORT || 8000, CAP = +process.env.CAP || 50, PVP_MULT = +process.env.PVP_MULT || .5, AOI = +process.env.AOI || 90;
/* Em VPS: o jogo (arquivos) fica na Vercel e este processo cuida so da conexao em tempo real. STATIC=0 desliga a entrega de arquivos; ORIGINS limita quais sites podem conectar
   (ex.: ORIGINS=https://jogar.l2ikarus.com,https://*.vercel.app). Sem ORIGINS qualquer site conecta (bom para teste local). */
const SERVE_STATIC = process.env.STATIC !== '0', ORIGINS = (process.env.ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
if(ORIGINS.length) for(const o of ['https://jogar.l2ikarus.com']) if(!ORIGINS.includes(o)) ORIGINS.push(o);      /* [dominio] 17/11/2026: endereco novo do jogo sempre liberado (a lista do .bat da VPS nao precisa mudar) */
const casa = (p, o) => { if(!p.includes('*')) return p === o; const [a, b] = p.split('*'); return !!o && o.startsWith(a) && o.endsWith(b) && o.length > a.length + b.length && !o.slice(a.length, o.length - b.length).includes('.'); };   /* um '*' vale um trecho sem ponto (um nivel de subdominio) */
const origemOk = o => !ORIGINS.length || ORIGINS.some(p => casa(p, o));
require('./rates').init(process.env.DATA_DIR || path.join(__dirname, 'dados'));      /* [rates] rates do L2 (padrao em rates_padrao.json, painel grava em DATA_DIR/rates.json) */
const Contas = require('./contas')({ dir: process.env.DATA_DIR || path.join(__dirname, 'dados'), origemOk, ehAdminConta: c => Admins.ehAdmin(Admins.chaveDaConta(c)) });      /* [elemental] ehAdminConta: classe em teste so para admin */      /* cadastro rapido + salvamento na nuvem (contas.js) */
const SiteDB = require('./site_db')({ dir: process.env.DATA_DIR || path.join(__dirname, 'dados'), jogadores: () => { try { return todosCanais().reduce((a, c) => a + c.jog.size, 0); } catch(e){ return 0; } } });      /* [site-db] substitui a API da VPS antiga do L2 */
const AUTH = process.env.AUTH !== '0';                              /* MMO: so entra no mundo quem tem conta e personagem dela (AUTH=0 so para teste local sem conta) */
const RAIZ = path.join(__dirname, '..', 'prototipo'), TICK = 1000 / 12, RESP_S = 4;
const VMAX = 21;                                                   /* m/s: base 6.2 m/s, corrida 13 m/s, arrancada do dash ate 17,7 m/s (28/11/2026), esquiva 4.6 m em 0.4 s; folga de latencia */
const MAPAS = { cidade: { spawn: { x: 1572, z: -42, r: 4 } }, pvp: { spawn: { x: 0, z: 0, r: 3 } }, masmorra: { spawn: { x: 0, z: 6, r: 4 } }, curuma: { aberto: 1 }, fortress: { aberto: 1 }, pantano: { aberto: 1 }, dion: { aberto: 1 } };
/* [mapas-multi] 08/11/2026 (dono: todos os mapas multijogador): Cruma, Fortaleza e Pantano tem canais como a cidade (50 por canal); o jogador entra onde o
   jogo o coloca (posicao inicial vem do cliente) e manda a altura (y) para os outros o desenharem no relevo. Ninguem fere ninguem la (PvP com flag vem depois);
   mobs continuam de cada jogador ate a Fase 6. */     /* masmorra = instancia SOLO (dungeon, duelo com o Baium): um canal por jogador */
const ARENA_PVP = { x: -28.4, z: -53.85, r: +process.env.PVP_R || 19.5 };               /* PvP livre: piso plano seguro do salão do Baium (raio 19.5m) */
const SPAWN_TIME = null;    /* mapa de PvP = circulo gigante do Baium (3o andar da Torre, centro -28,4/-53,85, raio 62): cada time nasce num lado, 72 m de distancia */
const CAP_PVP = +process.env.CAP_PVP || 500;                        /* arena livre: entra quem quiser (limite so de seguranca) */
const PARTY_MAX = 6, PARTY_GRACA = 90;                              /* grupo: ate 6; quem cai ou troca de pagina tem 90 s para voltar */
const DUELO_CONTAGEM = 3, DUELO_FUGA = 45, DUELO_PEDIDO_S = 15;

/* ---- dados de combate (os mesmos do jogo) ---- */
const Alc = require('../prototipo/js/alcance_l2.js');      /* [alcance-l2 01/01/2027] alcance nativo (0,05 m por unidade do L2) com a regulagem do painel */
const SKILLS = {};                                                 /* arma -> [{cd, dmg (por golpe), range, half}] */
const PASSIVAS = {};                                                 /* [passivas 05/12/2026] classe -> passivas do aCis [{name, niveis: [[nivel do personagem, nivel da skill, [[stat, op, valor, armas, hp%]]]]}] */
try { fs.readdirSync(path.join(RAIZ, 'data', 'armas')).filter(f => f.endsWith('.json')).forEach(f => { const j = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', 'armas', f), 'utf8')); if(j.id && Array.isArray(j.passivas)) PASSIVAS[j.id] = j.passivas; if(j.id && j.skills) SKILLS[j.id] = j.skills.map(s => ({ nome: s.name, cd: s.cd, dmg: s.dmg, range: s.range, half: s.half, proj: s.proj || null, area: s.area || null, zona: s.zona || null, cura: s.cura || 0, suporte: s.suporte || null, dur: s.dur || 0, carga: Array.isArray(s.carga) ? s.carga : null, caminho: !!s.caminho, linha: s.linha || null, lg: s.lg || 0, nh: Array.isArray(s.hits) ? s.hits.length : 1, niveis: Array.isArray(s.niveis) && s.niveis.length ? s.niveis : null, l2niv: (s.l2 && Array.isArray(s.l2.niveis) && s.l2.niveis.length) ? s.l2.niveis : null, l2: !!s.l2, l2tipo: (s.l2 && s.l2.tipo) || null, l2id: (s.l2 && s.l2.id) || 0, el: (s.l2 && s.l2.el) || 0, stNiv: (s.l2 && Array.isArray(s.l2.stNiveis)) ? s.l2.stNiveis : null, armas: (s.l2 && Array.isArray(s.l2.armas) && s.l2.armas.length) ? s.l2.armas : null, hpAte: (s.l2 && s.l2.hpAte) || 0, hpCusto: (s.l2 && s.l2.hpCusto) || 0, cc: s.cc || null, sono: +s.sono || 0, so: s.so || null, roubo: +s.roubo || 0, atord: s.l2 && s.golpe && s.golpe.e === 'stun' ? (+s.golpe.t || 0) : 0, curaNiv: (s.l2 && Array.isArray(s.l2.curaNiveis)) ? s.l2.curaNiveis : null, pctNiv: (s.l2 && Array.isArray(s.l2.pctNiveis)) ? s.l2.pctNiveis : null, cg: (s.l2 && (s.l2.ganha || s.l2.gasta || s.l2.exige)) ? { ganha: s.l2.ganha || 0, max: s.l2.maxCargas || null, gasta: s.l2.gasta || 0, exige: s.l2.exige || 0 } : null })); if(j.id && j.skills) SKILLS[j.id].forEach((o, i) => Alc.registra(o, j.skills[i])); }); } catch (e) { console.warn('sem data/armas:', e.message); }
const BASICO = {};                                              /* arma -> ataque padrao em ponto mirado (data/armas/<arma>.json -> basico), ex.: cajado/mago */
try { fs.readdirSync(path.join(RAIZ, 'data', 'armas')).filter(f => f.endsWith('.json')).forEach(f => { const j = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', 'armas', f), 'utf8')); if(j.id && j.basico && j.basico.niveis) { BASICO[j.id] = j.basico; Alc.registra(j.basico, j.basico, 1); } }); } catch(e){ console.log('basico:', e.message); }
const BASIC = { sweep: { dmg: 18, range: 3.6, half: 1.6 }, thrust: { dmg: 27, range: 4.2, half: .5 }, spin: { dmg: 33, range: 3.6, half: Math.PI }, up: { dmg: 21, range: 3.4, half: 1 }, down: { dmg: 24, range: 3.4, half: 1 }, wedge: { dmg: 30, range: 3.6, half: 1 } };

/* ---- progresso (nivel/xp/pontos): quem decide e o SERVIDOR; o jogo so avisa "matei X" e recebe o resultado (servidor/progressao.js + prototipo/data/progressao.json) ---- */
const Prog = require('./progressao');
const Inv = require('./inventario');
const Mobs = require('./mobs_mundo');
const { Baium, baiumOk } = require('./baium');      /* [baium-servidor] a luta do Baium roda aqui */
const Moradores = require('./moradores').cria({ dir: process.env.DATA_DIR || path.join(__dirname, 'dados') });      /* [moradores] NPCs com rotina e conversa na cidade */
const Clas = require('./clas')({ dir: process.env.DATA_DIR || path.join(__dirname, 'dados') });      /* [cla] clas simples (sigla sobre o nome, chat @) */
const ClaNv = require('./cla_nivel');      /* [cla-nivel] niveis, tarefas, reputacao e skills de cla */
const Trono = require('./siege_trono');       /* [siege etapa 4] Selo do Soberano no trono */
const Guardas = require('./siege_guardas');   /* [siege etapa 3] guardas do castelo */
const Obras = require('./siege_obras');      /* [siege etapa 2] portoes com vida e torres de controle */
const Prime = require('./prime');      /* [prime 26/12/2026] chefes de endgame em Dion, 20h as 22h */
const Siege = require('./siege');      /* [siege 08/12] castelo de Dion: agenda e fases (SIEGE.md) */
const Chao = require('./chao');      /* [chao 29/12/2026] itens no chao e espolios */
const Fakes = require('./fakes');                                                                     /* [fakes] bots de PvP (comandos /bot e painel) */
const Admins = require('./admins')({ dir: process.env.DATA_DIR || path.join(__dirname, 'dados'), liberaTodos: process.env.AUTH === '0' });      /* [trava-admin] quem pode usar os poderes de GM */
const Admin = require('./admin');                                                                     /* [admin] poderes de GM (setlevel, ress, heal, god, speed, adena) */                       /* [mobs-servidor] mobs dos mapas abertos no servidor (todos veem os mesmos) */                         /* inventario e adena com autoridade do servidor */
const XP_SALAS = { shade: 1, caster: 1, brute: 1, mini_boss: 1, boss: 1 };      /* [auditoria 13/11] tipos da DG antiga por salas: os unicos aceitos na mensagem xp */
function ganhaXp(J, v){
  if(!J || J.isBot || !J.pers || !(v > 0)) return; const subiu = Prog.ganha(J.pers, v);
  J.lv = J.pers.level; Contas.grava(); envia(J, Object.assign({ t: 'prog', subiu: subiu ? 1 : 0, ganhou: v }, Prog.info(J.pers)));
  if(subiu) setTimeout(() => { if(J.canalRef && J.canalRef.jog.get(J.id) === J) difunde(J.canalRef, { t: 'ent_update', id: J.id, lv: J.lv, pmax: J.pmax }, J); }, 1200);      /* [sexta 02/01/2027] quem esta perto ve o nivel e a vida maxima novos na placa (antes so ao reentrar); 1,2 s = a vida maxima nova chega no 'st' dele */
}
const catAbate = tipo => { const f = Prog.chefinho(tipo); return f && Math.random() >= f.conta ? 'comum' : Inv.categoria(tipo); };      /* [30/12/2026] chefinho que volta rapido: so parte dos abates conta como mini-chefe para cla e siege. Mini-chefe do mundo aberto larga a lista cheia do chefe (os 35% sao so da DG) */
function premia(J, tipo, dif, xp, onde){                                   /* adena (e itens do chefe) no abate: o servidor sorteia, guarda e avisa */
  if(tipo === 'boss' || /^chefe_/.test(tipo)) J.pers.chefes = (J.pers.chefes | 0) + 1;      /* [ranking] chefes derrotados (Baium, chefes de DG e de campo) */
  /* [chao 29/12/2026] o mob deixa um pouco de adena e espolios (chao.js); com `onde` ({c, x, z, so}) cai no chao, sem ele (Baium, DG antiga) vai direto. A Insignia do Trono (siege) vai sempre para a mochila */
  const RT = Prog.Rates.get(), nv = Prog.nivelMob(dif, tipo) || J.pers.level, cat = catAbate(tipo), ad = Prog.adenaAbate(dif, tipo), L = Chao.sorteia(tipo, nv, onde && !onde.so && Inv.categoria(tipo) === 'miniChefe' ? 'chefeCampo' : Inv.categoria(tipo), +RT.RateDropItems || 0, +RT.RateRaidDropItems || 0), td = Inv.tiroDrop(nv); if(td) L.push(td);
  if(ad > 0) L.unshift({ id: 'adena', qtd: ad });
  const cons = []; let adena = 0; const insig = Siege.drop(cat); if(insig && Inv.dar(J.pers, Siege.ITEM, insig)) cons.push({ id: Siege.ITEM, qtd: insig });      /* [siege] Insignia do Trono: qualquer mob */
  if(onde) Chao.solta(onde.c, L, onde.x, onde.z, J, { chefe: Inv.categoria(tipo) !== 'comum', so: onde.so });
  else for(const d of L){ if(d.id === 'adena'){ Inv.garante(J.pers).adena += d.qtd; adena += d.qtd; } else { const q = Inv.dar(J.pers, d.id, d.qtd); if(q) cons.push({ id: d.id, qtd: q }); } }
  if(adena || cons.length){ Contas.grava(); envia(J, { t: 'drop', adena, itens: [], cons }); envia(J, { t: 'inv', inv: J.pers.inv }); }
}
function avisaEnc(c, J){ const e = Inv.encArma(J.pers); if(e !== (J.enV | 0)){ J.enV = e; difunde(c, { t: 'en', v: J.id, en: e }, J); }
  const wb = Inv.armaBase(J.pers); if(wb !== (J.wbV || '')){ J.wbV = wb; difunde(c, { t: 'wb', v: J.id, b: wb }, J); } }       /* [graus] modelo da arma pelo grau: os outros veem */       /* brilho da arma: os outros veem */
function enviaProg(J){ if(J.pers) envia(J, Object.assign({ t: 'prog' }, Prog.info(J.pers))); }
const pmaxMax = p => Prog.pmaxMax(p || { level: 1 });                 /* vida maxima aceita: base + equipamento + nivel + vitalidade (o cliente nao pode declarar mais que isso) */

/* ---- estado ---- */
let proxId = 1; const canais = { cidade: [], pvp: [], masmorra: [], curuma: [], fortress: [], pantano: [], dion: [] };           /* canal: { mapa, n, jog: Map(id -> J) } */
function canalLivre(mapa, pedido){
  const L = canais[mapa];
  const cap = mapa === 'pvp' ? CAP_PVP : (mapa === 'masmorra' ? 1 : CAP);
  if(mapa !== 'masmorra' && pedido > 0 && pedido <= 10) while(L.length < pedido) L.push({ mapa, n: L.length + 1, jog: new Map() });      /* canal escolhido pelo jogador (ate 10): cria se ainda nao existe */
  if(pedido && L[pedido - 1] && L[pedido - 1].jog.size < cap) return L[pedido - 1];
  for(const c of L) if(c.jog.size < cap) return c;
  const c = { mapa, n: L.length + 1, jog: new Map() }; L.push(c); return c;
}
/* masmorra: solo = 1 jogador por canal; em GRUPO = um canal para o grupo inteiro (mesmo mundo, mesmos monstros) */
function canalMasmorra(gid){
  const L = canais.masmorra;
  if(gid){ for(const c of L) if(c.gid === gid && c.jog.size < PARTY_MAX) return c; }
  for(const c of L) if(c.jog.size === 0){ c.gid = gid || 0; c.dg = null; c.dgsW = null; c.baium = null; return c; }
  const c = { mapa: 'masmorra', n: L.length + 1, jog: new Map(), gid: gid || 0 }; L.push(c); return c;
}
const todosCanais = () => [].concat(canais.cidade, canais.pvp, canais.masmorra, canais.curuma, canais.fortress, canais.pantano, canais.dion);
const r2 = v => Math.round(v * 100) / 100, agora = () => Date.now() / 1000;
const angDif = (a, b) => { let d = a - b; while(d > Math.PI) d -= 2 * Math.PI; while(d < -Math.PI) d += 2 * Math.PI; return d; };
function posSpawn(c, J){
  if(c.mapa === 'pvp'){
    const emBaium = (c && c.jog) ? [...c.jog.values()].some(j => !j.isBot && Fakes.noSalaoBaium(j.x, j.z)) : false;
    if(emBaium){          /* salao do Baium: nunca no altar/pilares do meio. Com time: na ponta do time (Azul oeste, Vermelho leste); sem time: num anel longe do centro */
      const C = Fakes.BAIUM_C, time = J && (J.team === 'A' || J.team === 'B') ? J.team : '';
      if(time){ const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 5; return { x: r2(C.x + (time === 'A' ? -1 : 1) * Fakes.BAIUM_LADO + Math.sin(a) * r), z: r2(C.z + Math.cos(a) * r) }; }
      const a = Math.random() * 6.283, r = Fakes.BAIUM_ANEL[0] + Math.random() * (Fakes.BAIUM_ANEL[1] - Fakes.BAIUM_ANEL[0]);
      return { x: r2(C.x + Math.sin(a) * r), z: r2(C.z + Math.cos(a) * r) };
    }
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 9.5;
    return { x: r2(Math.sin(a) * r), z: r2(Math.cos(a) * r) };
  }
  const s = (MAPAS[c.mapa] && MAPAS[c.mapa].spawn) || MAPAS.cidade.spawn, a = Math.random() * 6.283, r = Math.random() * s.r; return { x: s.x + Math.sin(a) * r, z: s.z + Math.cos(a) * r };      /* [18/12] masmorra nascia na praca de Dion (spawn da cidade): mobs/Baium nao viam o jogador */
}
/* [anuncio] aviso do servidor (manutencao, eventos): o dono edita <DATA_DIR>/anuncio.txt na VPS (uma linha; vazio = sem aviso).
   Ao mudar, todos os conectados recebem na hora; quem entra depois recebe ao conectar. Confere o arquivo a cada 10 s. */
const ANUNCIO_ARQ = path.join(process.env.DATA_DIR || path.join(__dirname, 'dados'), 'anuncio.txt');
let ANUNCIO = '';
function leAnuncio(){ let s = ''; try { s = fs.readFileSync(ANUNCIO_ARQ, 'utf8').replace(/\s+/g, ' ').trim().slice(0, 240); } catch(e){} return s; }
ANUNCIO = leAnuncio();
setInterval(() => { const s = leAnuncio(); if(s === ANUNCIO) return; ANUNCIO = s; if(!s) return; const o = JSON.stringify({ t: 'anuncio', txt: s, novo: 1 }); for(const c of todosCanais()) for(const J of c.jog.values()) if(J.ws.readyState === 1) J.ws.send(o); }, 10e3);
function envia(J, o){ if(J.ws.readyState === 1) J.ws.send(JSON.stringify(o)); }
Siege.init(process.env.DATA_DIR || path.join(__dirname, 'dados'), {
  aviso: txt => { try { const o = JSON.stringify({ t: 'anuncio', txt, novo: 1 }); for(const c of todosCanais()) for(const J of c.jog.values()) if(J.ws.readyState === 1) J.ws.send(o); } catch(e){ console.error('siege aviso:', e.message); } },
  portoes: estado => { try { Admin.defPortoes('castelo', estado); } catch(e){ console.error('siege portoes:', e.message); } },
  cla: id => { const C = Clas.porId(id); return C && !Clas.principalDe(C) ? { nome: C.nome, sigla: C.sigla, membros: Clas.totalAlianca(C), nivel: ClaNv.nivel(C) } : null; },      /* inscrito = cla principal (ou sem alianca) */
  clas: () => Clas.todos().map(C => { const o = Clas.aliadoDe(C) || Clas.principalDe(C); return { id: C.id, nome: C.nome, sigla: C.sigla, lider: C.membros[C.lider] || '', membros: Object.keys(C.membros).length, nivel: ClaNv.nivel(C), rep: C.rep | 0, alianca: o ? o.sigla : '' }; }),      /* [cla-nivel] lista do painel */
  nivelCla: (id, n) => { const C = Clas.porId(id), erro = ClaNv.definir(C, n); if(!erro){ Clas.grava(); for(const o of membrosOnline(C)){ envia(o, { t: 'chat', n: 'Sistema', m: 'O clã agora é nível ' + C.nivel + '.', c: 's' }); atualizaClaStatus(o); enviaCla(o); } } return erro; }
});
/* [siege etapa 2] golpe em portao/torre: so em siege, so atacante; dano pela formula do L2 contra a P.Def/M.Def da obra */
function bateObra(c, J, id, m, t){
  if(c.n !== 1) return;
  const vivas = Siege.obras(), mo = Obras.alvo(id); if(!vivas || !mo || c.mapa !== 'cidade' || !J.pers || !Obras.perto(J, id) || (m.k !== 's' && m.k !== 'b')) return;
  const meu = Clas.de(J.pers), P = meu && (Clas.principalDe(meu) || meu);
  if(!Siege.podeAtacar(P ? P.id : '')){ if(t - (J.obraT || 0) > 4){ J.obraT = t; envia(J, { t: 'chat', n: 'Sistema', m: 'Só os clãs inscritos na siege podem atacar o castelo.', c: 's' }); } return; }
  const n = NATIVO ? danoMob(J, mo, m, t) : null, dn = n ? n.dano : Math.max(0, Math.min(2500, +m.d || 0)), r = Obras.bate(vivas, Siege.cfg(), id, dn); if(!r) return;
  envia(J, { t: 'mdan', id, d: r.dano, c: n && n.crit ? 1 : 0 });
  if(r.caiu){ if(r.caiu.porta) Admin.defPortao(r.caiu.porta, 'destruido'); Siege.avisa(r.aviso); }
  Siege.salvaObras(!!r.caiu);
}
/* [siege etapa 3] guardas no mundo de Dion de cada canal da cidade enquanto a siege durar (castelo do servidor) */
setInterval(() => { try {
  const a = Siege.andamento(), cfg = Siege.cfg(), St = { id: a ? a.inicio + (a.trocas | 0) : 0, poupa: defensor,      /* troca de dono: guardas renascem */ pct: cfg.guardaPct === undefined ? 25 : cfg.guardaPct, vivas: Siege.obras() || {}, cfg };
  for(const c of canais.cidade){ const W = c.mundo && c.mundo.sub && c.mundo.sub('dion'); if(W) Guardas.sincroniza(W, St, agora()); }
} catch(e){ console.error('siege guardas:', e.message); } }, 1000).unref();
/* [siege etapa 4] lado do jogador: id do cla principal; defensor = do cla dono do castelo (ou aliado) */
function claDe(J){ const m = J && J.pers && Clas.de(J.pers), P = m && (Clas.principalDe(m) || m); return P ? P.id : ''; }
function defensor(J){ const d = Siege.dono(); return !!d && claDe(J) === d; }
const CASTELO = { x0: 1660, x1: 1820, z0: 370, z1: 660 };      /* area do castelo: durante a siege todo mundo que esta nela fica no canal 1 */
const RESP_ATACANTE = 10;
const GK_PRECO = { cruma: 2300, fortress: 1700, pantano: 6800, dungeon: 0, duel: 0, pvp: 0 };      /* Cruma Tower 2300 e Fortress of Resistance 1700 (teleports.xml, Gatekeeper de Dion); Blazing Swamp 6800 (idem, Goddard); modos da Torre gratis */      /* AttackerRespawn do aCis (10000 ms) */
const DONO_SPAWN = [[1673.9, 539.5, -2.2], [1686.5, 539.8, -2.2], [1678.1, 544.3, -2.2], [1676.5, 535.4, -2.2]];      /* castles.xml, spawn OWNER do castelo de Dion (20514;160368;-1993 e mais 3) no nosso mapa */
const noSiege = (c, J) => c.mapa === 'cidade' && c.n === 1 && !!Siege.andamento() && noCastelo(J.x, J.z);
function ladoSiege(J){ if(!J.pers) return ''; if(defensor(J)) return 'd'; return Siege.podeAtacar(claDe(J)) ? 'a' : ''; }      /* d = clã dono e aliado; a = clãs atacantes (como no L2, os atacantes ficam do mesmo lado contra os defensores) */
const noCastelo = (x, z) => x > CASTELO.x0 && x < CASTELO.x1 && z > CASTELO.z0 && z < CASTELO.z1;
const sisSiege = (J, m) => envia(J, { t: 'chat', n: 'Sistema', m, c: 's' });
function seloCaiu(J, cla, motivo){
  if(J.ws.readyState === 1){ envia(J, { t: 'selo', st: 'parou' }); sisSiege(J, 'O Selo foi interrompido: ' + motivo + '.'); }
  const C = Clas.porId(cla); for(const c of canais.cidade) if(c.n === 1) for(const o of c.jog.values()) if(o !== J) sisSiege(o, 'O Selo do clã ' + (C ? C.nome : '?') + ' foi interrompido.');
}
function pedeSelo(c, J, m){
  if(m.op === 'parar'){ const k = Trono.para(J); if(k) seloCaiu(J, k, 'você parou'); return; }
  if(c.mapa !== 'cidade' || c.n !== 1 || !J.pers) return;
  const meu = Clas.de(J.pers), cla = claDe(J), C = cla && Clas.porId(cla), seg = Siege.cfg().seloSeg || 180;
  const erro = Trono.comeca(J, { siege: !!Siege.andamento(), cla, lider: !!meu && meu.id === cla && meu.lider === J.pers.id, pode: Siege.podeAtacar(cla), seg, agora: agora() });
  if(erro){ sisSiege(J, erro); return; }
  envia(J, { t: 'selo', st: 'conjurando', seg });
  Siege.avisa('O clã ' + C.nome + ' começou a gravar o Selo no trono de Dion! (' + seg + ' s)');
}
setInterval(() => { try {
  const r = Trono.tick(agora(), !!Siege.andamento(), J => J.ws.readyState === 1);
  for(const q of r.cancelados) seloCaiu(q.J, q.cla, q.motivo);
  if(r.vencedor){ const ok = Siege.tomar(r.vencedor.cla, Obras.meia); envia(r.vencedor.J, { t: 'selo', st: ok ? 'feito' : 'parou' }); }
} catch(e){ console.error('siege trono:', e.message); } }, 250).unref();
/* estado do trono para quem esta na cidade; e quem esta no castelo em outro canal vai para o 1 */
setInterval(() => { try {
  const on = !!Siege.andamento(), d = Siege.dono(), D = d && Clas.porId(d), t = agora(), A = Trono.ART;
  const s = JSON.stringify({ t: 'trono', on: on ? 1 : 0, x: A.x, y: A.y, z: A.z, raio: A.raio, area: [CASTELO.x0, CASTELO.x1, CASTELO.z0, CASTELO.z1], dono: D ? D.nome : '' });
  for(const c of canais.cidade) for(const J of c.jog.values()){
    if(J.ws.readyState !== 1) continue;
    if(J.tronoUlt !== s && (on || J.tronoUlt !== undefined)){ J.tronoUlt = s; J.ws.send(s); }
    if(on && c.n !== 1 && noCastelo(J.x, J.z) && t - (J.irT || 0) > 8){ J.irT = t; sisSiege(J, 'A siege acontece no canal 1: levando você para lá...'); envia(J, { t: 'canalsiege' }); }
  }
} catch(e){ console.error('siege canal:', e.message); } }, 700).unref();
/* manda a lista de obras de pe para quem esta na cidade quando muda (inclui quem acabou de entrar e o fim da siege) */
setInterval(() => { try {
  const vivas = Siege.obras(), l = vivas ? Obras.lista(vivas, Siege.cfg()) : [], s = JSON.stringify({ t: 'obras', l });
  for(const c of canais.cidade) for(const J of c.jog.values()) if(J.ws.readyState === 1 && J.obrasUlt !== s && (l.length || J.obrasUlt !== undefined)){ J.obrasUlt = s; J.ws.send(s); }
} catch(e){ console.error('siege obras:', e.message); } }, 400).unref();
function difunde(c, o, exceto){ const s = JSON.stringify(o); for(const J of c.jog.values()) if(J !== exceto && J.ws.readyState === 1) J.ws.send(s); }
const info = J => ({ id: J.id, sid: J.sid, lv: J.lv || 1, nome: J.nome, raca: J.raca, cls: J.cls, arma: J.arma, en: J.en !== undefined ? (J.en | 0) : Inv.encArma(J.pers), x: r2(J.x), z: r2(J.z), f: r2(J.f), hp: J.hp, pmax: J.pmax, team: J.team || '', cla: Clas.sigla(J.pers), wb: J.wb || Inv.armaBase(J.pers) });

/* ---- grupo (party): ligado a SESSAO do jogador (sid, guardado no navegador), nao a conexao: sobrevive a troca de pagina (cidade <-> arena) ---- */
const grupos = new Map(); let proxGrupo = 1;                       /* gid -> { id, lider (sid), membros: Map(sid -> { nome, J, ausente }) } */
const grupoDe = J => (J.party ? grupos.get(J.party) : null);
let dgSeq = 0;
function estadoGrupo(g){ return { t: 'party', id: g.id, lider: g.lider, loot: g.loot | 0, dg: g.dg || null, m: [...g.membros].map(([sid, m]) => ({ sid, nome: m.nome, id: m.J ? m.J.id : 0, hp: m.J ? m.J.hp : 0, pmax: m.J ? m.J.pmax : 0, on: !!m.J, mapa: m.J ? m.J.mapa : '', canal: m.J ? m.J.canal : 0 })) }; }
function juntaNaMasmorra(g){ for(const m of g.membros.values()) if(m.J && m.J.canalRef && m.J.mapa === 'masmorra' && m.J.canalRef.gid !== g.id) envia(m.J, { t: 'recanal' }); }
function envieGrupo(g){ const o = estadoGrupo(g); for(const m of g.membros.values()) if(m.J) envia(m.J, o); }
function tiraDoGrupo(sid, J, motivo){
  const g = J && J.party ? grupos.get(J.party) : [...grupos.values()].find(x => x.membros.has(sid)); if(!g) return; if(J) J.party = 0;
  g.membros.delete(sid); if(J) envia(J, { t: 'partyfim', m: motivo || 'saiu' });
  if(g.membros.size <= 1){ for(const m of g.membros.values()) if(m.J){ m.J.party = 0; envia(m.J, { t: 'partyfim', m: 'dissolvido' }); } grupos.delete(g.id); return; }
  if(g.lider === sid) g.lider = g.membros.keys().next().value; envieGrupo(g);
}
function colega(mapa, sid){                                         /* algum membro do grupo desta sessao ja esta no mapa? (para cair no mesmo canal e no mesmo time) */
  const g = [...grupos.values()].find(x => x.membros.has(sid)); if(!g) return null;
  for(const [s2, m] of g.membros) if(s2 !== sid && m.J && m.J.mapa === mapa) return m.J; return null;
}

/* ---- quem pode ferir quem ---- */
/* [pk] 08/11/2026 PvP estilo L2 nos mapas abertos (regras do dono): atacar inocente so FORCANDO (Ctrl no PC / botao PK no celular) e deixa o atacante
   com flag (nome roxo) por FLAG_S; atacar quem tem flag ou karma nao precisa forcar. Matar quem tem flag ou karma = vitoria PvP, sem karma. Matar inocente
   (sem flag: nao reagiu) = PK: karma (nome vermelho). Quem tem karma e morre pode perder 1 item; karma cai matando monstros. Mesmo grupo nao se fere. */
const FLAG_S = 30, KARMA_PK = 720, KARMA_DROP = .25;
const temKarma = J => ((J.pers && J.pers.karma) | 0) > 0, temFlag = (J, t) => (J.flagAte || 0) > t;
const estadoPk = (J, t) => temKarma(J) ? 2 : (temFlag(J, t) ? 1 : 0);
/* [pagina-unica] o canal da cidade tem o mundo aberto inteiro: dentro da muralha (raio 96 m) e zona segura (so duelo); fora vale a regra dos mapas abertos */
const FORA_MURALHA = 96;
const abertoAqui = (c, J) => (!!MAPAS[c.mapa].aberto && c.mapa !== 'dion') || (c.mapa === 'cidade' && Math.hypot(J.x, J.z) > FORA_MURALHA && !(J.x > 800 && J.x < 2250));      /* [dion] 21/11: Dion (x ~1500 no mundo da cidade) e zona de paz: so duelo */
const emDuelo = (A, V, t) => { const d = A.duelo; return !!(d && d.com === V.id && V.duelo && V.duelo.com === A.id && t >= d.inicio && !d.fim); };
/* [clerigo] quem pode receber cura/buff (como no L2: qualquer jogador; na arena PvP so o proprio grupo; nunca o adversario do duelo). Ajudar quem esta em PvP flaga (ajudaFlag). */
const aliadoDe = (c, A, V, t) => V === A || (A.team && V.team ? A.team === V.team : (c.mapa === 'pvp' ? !!(A.party && A.party === V.party) : !emDuelo(A, V, t)));
function podeFerir(c, A, V, t){
  if(A.team && V.team){
    if(A.team === V.team) return false;      /* mesmo time: sem fogo amigo */
    return true;                             /* times opostos (Azul vs Vermelho): combate liberado */
  }
  if(c.mapa === 'pvp') return !(A.party && A.party === V.party);          /* PvP livre: todos contra todos; so o mesmo grupo nao se fere */
  if((A.isBot || V.isBot) && (A.modoPvp || V.modoPvp || c.mapa === 'pvp' || abertoAqui(c, A) || abertoAqui(c, V))){
    if(A.party && A.party === V.party) return false;
    return true; /* [fakes] bots em modo pvp podem sempre lutar */
  }
  if(guerraAqui(c, A) && guerraAqui(c, V) && !emDuelo(A, V, t)){ if(A.party && A.party === V.party) return false; const ca = claDe(A); return !(ca && ca === claDe(V)); }      /* [prime] zona de guerra em volta do chefe: PvP livre; so o proprio grupo, cla e alianca nao se ferem */
  if(noSiege(c, A) && noSiege(c, V)){ const la = ladoSiege(A), lv = ladoSiege(V); if(la && lv) return la !== lv; }      /* [siege etapa 4b] castelo em siege: defensores x atacantes se ferem sem flag nem karma; mesmo lado, nunca; quem nao participa nao entra na briga */
  if(abertoAqui(c, A) && abertoAqui(c, V) && !emDuelo(A, V, t)){ if(A.party && A.party === V.party) return false; return temKarma(V) || temFlag(V, t) || !!A.pk; }      /* [pk] */
  const d = A.duelo; return !!(d && d.com === V.id && V.duelo && V.duelo.com === A.id && t >= d.inicio && !d.fim);   /* cidade: so no duelo ja comecado */
}
function fimPk(c, A, V, inocente){
  if(inocente && A.pers){ A.pers.karma = (A.pers.karma | 0) + KARMA_PK; A.pers.pk = (A.pers.pk | 0) + 1; envia(A, { t: 'pkmsg', m: 'Você matou um jogador que não reagiu: agora é PK (karma ' + A.pers.karma + '). Mate monstros para limpar o karma.' }); }
  else if(A.pers) A.pers.pvp = (A.pers.pvp | 0) + 1;
  if(temKarma(V) && V.pers && Math.random() < KARMA_DROP){                /* PK morreu: pode perder 1 item da mochila (nao o equipado) */
    const inv = Inv.garante(V.pers), eq = new Set(Object.values(inv.equip)), sol = inv.items.filter(i => !eq.has(i.uid));
    if(sol.length){ const it = sol[Math.floor(Math.random() * sol.length)]; inv.items = inv.items.filter(i => i !== it); envia(V, { t: 'inv', inv: inv, aviso: 'Você era PK e perdeu ' + Inv.nome(it.base) + '.' }); }
  }
  Contas.grava();
}
/* [mobs-servidor] mundo de mobs do canal (mapas abertos) */
function mundoDe(c){
  if(c.mapa === 'dion') return null;                                  /* [dion] 20/11: Dion ainda sem monstros (cidade); os do lado de fora entram depois */
  if(c.mapa === 'masmorra') return c.dgsW || null;                    /* [dg-servidor] ondas da DG da Torre simuladas aqui */
  if(!MAPAS[c.mapa].aberto && c.mapa !== 'cidade') return null;      /* [campo] a cidade tem o Campo de Talking Island (mobs do mundo aberto) */
  if(!c.mundo){
    const W = c.mundo = c.mapa === 'cidade' ? Mobs.mundoAberto() : new Mobs.Mundo(c.mapa);      /* [pagina-unica] cidade = Campo + Cruma + Fortaleza + Pantano no mundo */
    W.fere = (Q, ev) => { if(Q.dono) return ev.sk && ev.sk.deb ? 0 : Pets.apanha(W, Q, ev, agora()); if(c.jog.get(Q.id) === Q && !Q.morto && !Q.godMode) fereMob(c, W, Q, ev); };      /* Q.dono = o golpe foi no servitor. Era Q.pet, que o JOGADOR com servitor tambem tem: a conta quebrava e o mob nunca feria um invocador */
    W.tiro = (m, Q, s) => difunde(c, { t: 'mtiro', id: m.id, a: Q.id, s: Math.round(s * 100) / 100 });
    W.aviso = txt => difunde(c, { t: 'pkmsg', m: txt });
    W.tele = o => difunde(c, o);                                        /* [chefes-marcados] marcas no chao dos golpes do chefe */
  }
  return c.mundo;
}
/* ---- [prime 26/12/2026] PRIME DE DION (servidor/prime.js): agenda, chefe no canal 1, zona de guerra e Bau da Prime ---- */
const XF_DION = Mobs.xfDe('dion'), canal1 = () => canais.cidade.find(c => c.n === 1);
const guerraAqui = (c, J) => c.mapa === 'cidade' && c.n === 1 && Prime.temVivo() && !!Prime.guerra(J.x, J.z, XF_DION);
function unidadePrime(jid){      /* quem disputa: a alianca/cla; sem cla, o grupo; sozinho, ele mesmo */
  const c = canal1(), J = c && c.jog.get(jid); if(!J || !J.pers || J.isBot) return null; const id = claDe(J), C = id && Clas.porId(id);
  return C ? { id: 'c' + id, nome: C.nome } : J.party ? { id: 'g' + J.party, nome: 'Grupo de ' + J.nome } : { id: 's' + J.pers.id, nome: J.nome };
}
function primeAviso(txt, som){ const o = JSON.stringify({ t: 'anuncio', txt, novo: 1, som, prime: 1 }); for(const c of todosCanais()) for(const J of c.jog.values()) if(J.ws.readyState === 1) J.ws.send(o); }
function primeCaiu(c, m){
  const r = Prime.morreu(m, [...c.jog.values()]); if(!r) return; const item = Prime.cfg().item;
  for(const q of r.quem){ const n = Inv.dar(q.J.pers, item, q.n); if(q.topo) q.J.pers.chefes = (q.J.pers.chefes | 0) + 1; envia(q.J, { t: 'primebau', n, topo: q.topo ? 1 : 0, chefe: r.nome }); envia(q.J, { t: 'inv', inv: q.J.pers.inv }); }
  SC.chefe(m.prime, r.quem); Contas.grava(); const topo = r.quem.filter(q => q.topo).length;
  primeAviso(r.nome + ' caiu! ' + (r.topo ? r.topo + ' causou ' + r.pct + '% do dano' + (topo ? ' e leva 2 baús por pessoa.' : ', mas ninguém ficou vivo por perto para levar os baús.') : ''), 'morreu');
  console.log('[prime] ' + r.nome + ' caiu: ' + JSON.stringify(r.disputa) + ' | baus: ' + r.quem.map(q => q.J.nome + ' x' + q.n).join(', '));
}
const falaChefe = (n, m) => { const c = canal1(); if(c) difunde(c, { t: 'chat', n, m }); };      /* falas nativas dos chefes (broadcastNpcSay do aCis) */
Prime.init(process.env.DATA_DIR || path.join(__dirname, 'dados'), { fala: falaChefe, aviso: primeAviso, tipo: Mobs.tipoDe, status: tp => SL2.statusMob(tp, 76), poeStatus: (tp, st) => { SL2.dados().mobs[tp] = st; }, unidade: unidadePrime, xf: () => XF_DION, agora: () => agora() });
setInterval(() => { try {
  Prime.tick(); const c1 = canal1(); if(Prime.temVivo() && c1){ const W = mundoDe(c1), S = W && W.sub && W.sub('dion'); if(S) Prime.sincroniza(S, agora()); }
  const e = Prime.estado(), vazio = !e.L.length && !e.prox, s = JSON.stringify(e), t = agora();
  for(const c of canais.cidade) for(const J of c.jog.values()){
    if(J.ws.readyState !== 1) continue; if(J.primeUlt !== s && !(vazio && J.primeUlt === undefined)){ J.primeUlt = s; J.ws.send(s); }
    if(c.n !== 1 && !J.isBot && Prime.temVivo() && Prime.guerra(J.x, J.z, XF_DION) && t - (J.irT || 0) > 30){ J.irT = t; sisSiege(J, 'A Prime acontece no canal 1: levando você para lá...'); envia(J, { t: 'canalsiege' }); }
  }
} catch(e){ console.error('prime:', e.message); } }, 1000).unref();
/* [siege] relatorio de entregas da semana, para o lider (do principal ou do aliado): quanto cada um depositou, separado em lider, membros e alianca */
function relatorioSiege(J, C){
  if(C.lider !== J.pers.id) return null;
  const P = Clas.principalDe(C) || C, I = Siege.inscricaoDe(P.id), r = { total: I ? I.total : 0, lider: 0, membros: 0, alianca: 0, quem: [] };
  const quem = I ? Object.assign({}, I.quem) : {};
  const A = Clas.aliadoDe(P);
  for(const X of [P, A]) if(X) for(const pid in X.membros) if(!quem[pid]) quem[pid] = { nome: X.membros[pid], n: 0, cla: X.id };      /* quem nao depositou nada tambem aparece */
  for(const pid in quem){
    const q = quem[pid], aliado = q.cla !== P.id, lider = pid === P.lider;
    r[lider ? 'lider' : aliado ? 'alianca' : 'membros'] += q.n; r.quem.push({ nome: q.nome, n: q.n, aliado, lider });
  }
  r.quem.sort((a, b) => (b.n - a.n) || a.nome.localeCompare(b.nome));
  return r;
}
/* [cla] estado do cla para o jogador; sigla nova para quem esta no mesmo canal */
const jogadoresOnline = () => { const l = []; for(const c of todosCanais()) for(const J of c.jog.values()) if(J.pers) l.push(J); return l; };
function enviaCla(J){
  if(!J || !J.pers) return; const C = Clas.de(J.pers), on = new Set(jogadoresOnline().map(o => o.pers.id));
  const A = C && (Clas.aliadoDe(C) || Clas.principalDe(C));
  envia(J, { t: 'cla', nv: Clas.CRIAR_NV, adena: Clas.CRIAR_ADENA, max: C ? Clas.teto(C) : Clas.MAX, cla: C ? { nome: C.nome, sigla: C.sigla, souLider: C.lider === J.pers.id,
    alianca: A ? { nome: A.nome, sigla: A.sigla, membros: Object.keys(A.membros).length, souPrincipal: !!Clas.aliadoDe(C) } : null,
    membros: Object.keys(C.membros).map(pid => ({ pid, nome: C.membros[pid], lider: pid === C.lider, on: on.has(pid) })), siege: relatorioSiege(J, C), progresso: ClaNv.resumo(C, Siege.cfg()) } : null });
}
function membrosOnline(C){ return C ? jogadoresOnline().filter(o => o.pers.cla === C.id && C.membros[o.pers.id] !== undefined) : []; }
function avisaTag(J){ if(J.canalRef) difunde(J.canalRef, { t: 'clatag', id: J.id, cla: Clas.sigla(J.pers) }); }
/* [cla-nivel] skills de cla mudam os status: recalcula vida maxima e manda de novo (entrar, sair, comprar skill) */
function atualizaClaStatus(J){
  if(!J || !J.pers) return; J._st = null;
  if(NATIVO){ const pm = pmaxMax(J.pers); if(pm !== J.pmax){ const cheio = J.hp >= J.pmax; J.pmax = pm; J.hp = cheio && !J.morto ? pm : Math.min(J.hp, pm); } }
  enviaProg(J);
}
/* [cla-nivel] abate de mob conta para o cla de quem matou: tarefas (com membros juntos), Blood Mark e reputacao de chefe */
function claAbate(c, K, tipo, x, z){
  const C = K && K.pers && !K.isBot ? Clas.de(K.pers) : null; if(!C) return;
  const juntos = [...c.jog.values()].filter(P => P.pers && !P.isBot && !P.morto && P.pers.cla === C.id && (x === null || Math.hypot(P.x - x, P.z - z) <= ClaNv.RAIO_JUNTOS)).length;
  const r = ClaNv.abate(C, tipo, catAbate(tipo), juntos, Siege.cfg()); if(!r.mudou) return;
  Clas.grava(); for(const o of membrosOnline(C)){ for(const txt of r.avisos) envia(o, { t: 'chat', n: 'Sistema', m: txt, c: 's' }); enviaCla(o); }
}
/* chefe de grupo (DG, Baium): conta uma vez por cla presente */
function claChefe(c, tipo){ const feitos = new Set(); for(const P of c.jog.values()){ const C = P.pers && !P.isBot ? Clas.de(P.pers) : null; if(C && !feitos.has(C.id)){ feitos.add(C.id); claAbate(c, P, tipo, null, null); } } }
function karmaMob(o, v){ if(o.pers && o.pers.karma > 0){ o.pers.karma = Math.max(0, o.pers.karma - Math.ceil(v / 3)); if(!o.pers.karma) envia(o, { t: 'pkmsg', m: 'Seu karma foi limpo: nome normal de novo.' }); } }
/* abate de mob do servidor: XP para a party de quem mais bateu (membros a ate 40 m, total com bonus do L2 dividido por igual), drop para quem mais bateu */
function abateMundo(c, W, m){
  if(!W.dg) SC.abate(c, m, c.jog.get(W.dono(m)));      /* [soul-crystal 26/12/2026] cristal e Gemstone */
  if(m.lacaio) return; if(m.prime){ primeCaiu(c, m); return; }          /* [prime] premio = Bau da Prime (sem XP nem drop solto) */
  if(m.guarda) return;                                                /* [siege etapa 3] guarda nao da XP, drop, insignia nem tarefa */
  if(W.dg){ claChefe(c, m.tipo);                                      /* [dg-servidor] DG: regra antiga: todo mundo do grupo/canal ganha o XP cheio e os drops dele (sem divisao nem bonus de party) */
    for(const P of c.jog.values()){ if(!P.pers) continue; const v = Math.max(1, Prog.xpAbate(m.dif, m.tipo, P.pers.level)); ganhaXp(P, v); premia(P, m.tipo, m.dif, v, { c, x: m.x, z: m.z, so: 1 }); karmaMob(P, v); } return;
  }
  const K = c.jog.get(W.dono(m)); if(!K || !K.pers) return;
  const quem = [...c.jog.values()].filter(P => P.pers && !P.morto && (P === K || (K.party && P.party === K.party)) && Math.hypot(P.x - m.x, P.z - m.z) <= 40);
  const n = Math.max(1, quem.length), classes = new Set(quem.map(P => Prog.classeDe(P.pers))).size, bc = 1 + .1 * Math.max(0, classes - 1);      /* [party] +10% por classe diferente (Guardiao + Mago + Guerreiro = +20%) */
  const f = (n > 1 ? (Mobs.BONUS_PT[Math.min(n, Mobs.BONUS_PT.length - 1)] / n) * Prog.Rates.get().RatePartyXp : 1) * bc, dif = m.dif || Mobs.dif(W.mapa);      /* [campo] pelo mapa do mundo de mobs (no canal da cidade e o 'campo') */
  for(const P of quem){ const v = Math.max(1, Math.round(Prog.xpAbate(dif, m.tipo, P.pers.level) * f)); ganhaXp(P, v); karmaMob(P, v); }
  premia(K, m.tipo, dif, Prog.xpAbate(dif, m.tipo, K.pers.level), { c, x: m.x, z: m.z });
  claAbate(c, K, m.tipo, m.x, m.z);
}
function fimDuelo(c, perdedor, vencedor, motivo){
  const t = agora(); [perdedor, vencedor].forEach(J => { if(J && J.duelo) { J.duelo.fim = t; J.duelo.reset = t + 3; } });
  difunde(c, { t: 'duelend', v: vencedor ? vencedor.id : 0, l: perdedor.id, nv: vencedor && vencedor.nome, nl: perdedor.nome, m: motivo || 'ko' });
}

/* ---- dano de um golpe/projetil numa vitima (guarda de frente reduz; duelo nao mata) ---- */
/* [dano-l2] 17/11/2026 (dono aprovou): dano entre jogadores pelos status, estilo L2 (servidor/combate_l2.js + prototipo/data/status_l2.json).
   A ficha (ataque da arma, defesa da armadura, nivel, atributos) vem do equipamento salvo; bots usam nivel/grau/encantamento deles.
   DANO_L2=0 volta a formula antiga (dano fixo do JSON x PVP_MULT). */
const Combate = require('./combate_l2.js'); Combate.carrega(RAIZ);
const DANO_L2 = process.env.DANO_L2 !== '0';
/* [fase5 02/12/2026] dano e status NATIVOS do L2 (servidor/status_l2.js: formulas do aCis). DANO_L2N=0 volta a escala antiga. */
const EF2 = require('./efeitos_l2'); EF2.carrega(RAIZ); EF2.completa(PASSIVAS); for(const L of Object.values(SKILLS)) for(const s of L){ const e = s.atord && !/^(STUN|ROOT|SLEEP|PARALYZE|FEAR)$/.test(s.l2tipo || '') && EF2.de(s.l2id); if(e && (e.ef || []).some(x => x.k === 'stun')) s.atord = 0; }      /* [26/12/2026] skill de dano que atordoa (Stun Attack, Shock Blast...): a chance e a do L2 em efeitos2, tambem no PvP; antes o stun entrava 100% por fora do sorteio */      /* [skills-l2 26/12/2026] segundo efeito, SSBoost, critico e tempo das skills */
const SC = require('./soul_crystal');      /* [sa 26/12/2026] SA das armas e Soul Crystal */
const SL2 = require('./status_l2.js'); SL2.carrega(RAIZ); const Conj = require('./conjura'); Conj.carrega(RAIZ); const Pets = require('./pets'); Pets.carrega(RAIZ);      /* [pets 05/12/2026] servitors e cubics do L2 */ const NATIVO = process.env.DANO_L2N !== '0';
/* [fase5] MP do L2: custo de cada nivel das skills (data/l2_skills.json, tools/l2_dados/extrair_skills_l2.py), regenera a cada 3 s pela formula do aCis */
let SKL2 = {}; try { SKL2 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', 'l2_skills.json'), 'utf8')).skills || {}; } catch(e){ console.warn('sem l2_skills.json:', e.message); }
function nivelSkill(s, A){ if(!s || !s.niveis) return 0; const L = (A.pers && A.pers.level) || A.lv || 1; let k = 0; s.niveis.forEach((n, i) => { if(L >= n[0]) k = i; }); return k; }
function mpSkill(s, A, id){ const d = SKL2[id]; if(!d || !d.mp || !d.mp.length) return 0; return Math.round((d.mp[Math.min(nivelSkill(s, A), d.mp.length - 1)] | 0) * (A && A.pers ? SC.mul(A, 'MagicalMpConsumeRate') : 1)); }      /* SA Magic Power: magia 15% mais cara */
function mpIni(J){ const L = (J.pers && J.pers.level) || J.lv || 1; if(J._mpLv !== L) J._st = null; const s = statusDe(J, agora()); J.mpMax = s.mpMax; if(J.mp === undefined || (J._mpLv !== undefined && L > J._mpLv)) J.mp = s.mpMax; J._mpLv = L;      /* subiu de nivel: MP cheio (como no L2) */
  if(J.mp > J.mpMax) J.mp = J.mpMax; return s; }
function cpIni(J){ const L = (J.pers && J.pers.level) || J.lv || 1, s = statusDe(J, agora()); J.cpMax = s.cpMax || 0; if(J.cp === undefined || J.cp > J.cpMax || (J._cpLv !== undefined && L > J._cpLv)) J.cp = J.cpMax; J._cpLv = L; return s; }      /* subiu de nivel: CP cheio (como no L2) */      /* [fase5] CP do L2: so jogador/bot (Playable) gasta CP; mob bate direto no HP */
function cpCheio(J){ if(!NATIVO) return; cpIni(J); J.cp = J.cpMax; if(J.pers && !J.isBot) envia(J, { t: 'mp', v: Math.floor(J.mp || 0), max: J.mpMax || 0, cp: Math.floor(J.cp), cpm: J.cpMax }); }
const MP_CONGELADO = process.env.MP_CONGELADO !== '0';      /* [02/12/2026 dono] MP congelado (sempre cheio, skill nao gasta) ate a loja vender pocao de MP; MP_CONGELADO=0 volta ao gasto do L2 */
function gastaMp(J, custo){ if(!NATIVO || !J.pers || J.isBot || !(custo > 0)) return true; mpIni(J);
  if(MP_CONGELADO){ if(J.mp < J.mpMax){ J.mp = J.mpMax; envia(J, { t: 'mp', v: Math.floor(J.mp), max: J.mpMax, cp: Math.floor(J.cp || 0), cpm: J.cpMax || 0 }); } return true; }
  if(J.mp < custo){ envia(J, { t: 'mp', v: Math.floor(J.mp), max: J.mpMax, falta: custo }); return false; }
  J.mp -= custo; envia(J, { t: 'mp', v: Math.floor(J.mp), max: J.mpMax, cp: Math.floor(J.cp || 0), cpm: J.cpMax || 0 }); return true; }
if(NATIVO) setInterval(() => { const t = agora(); for(const k in canais) for(const c of canais[k]) for(const J of c.jog.values()){      /* regenera o MP a cada 3 s */
  if(J.morto) continue; const anda = /run|walk|corr/i.test(J.a || ''), rit = anda ? .7 : /^Sit/.test(J.a || '') ? 1.5 : 1.1;      /* [acoes] sentado x1,5 (aCis) */
  if(J.isBot || !J.pers){ const s = cpIni(J); J.cp = Math.min(J.cpMax, J.cp + s.cpReg * rit); continue; }      /* bot tambem tem CP (e Playable no L2) */
  const s = mpIni(J); cpIni(J); const antes = Math.floor(J.mp), cpA = Math.floor(J.cp);
  let mpB = 0, hpB = 0; if(J.bL2) for(const k in J.bL2){ const b = J.bL2[k]; if(b.ate > t && b.st.mpTempo) mpB += +b.st.mpTempo[1][0] || 0; if(b.ate > t && b.st.hpTempo) hpB += +b.st.hpTempo[1][0] || 0; if(b.ate > t && b.st.hpGasta){ const q = b.st.hpGasta[1]; if(J.hp <= q){ delete J.bL2[k]; envia(J, { t: 'bfim', gs: [k] }); } else { J.hp -= q; difunde(c, { t: 'hpc', v: J.id, d: q, hp: J.hp }); } } }      /* Arcane Power, Agility e Wisdom: 150 de vida a cada 3 s; sem vida, desliga */
  if(hpB > 0 && J.hp < J.pmax) curaJog(c, J, J, hpB, t);      /* [05/12/2026] Touch of Life: cura a cada 3 s (HealOverTime do aCis) */      /* Invocation: MP a cada 3 s (ManaHealOverTime do aCis) */
  J.mp = Math.min(J.mpMax, J.mp + s.mpReg * rit + mpB); J.cp = Math.min(J.cpMax, J.cp + s.cpReg * rit);
  if(Math.floor(J.mp) !== antes || Math.floor(J.cp) !== cpA) envia(J, { t: 'mp', v: Math.floor(J.mp), max: J.mpMax, cp: Math.floor(J.cp), cpm: J.cpMax }); } }, 3000);      /* regenera MP e CP a cada 3 s */
if(NATIVO) Prog.setNat(p => { const opsCla = ClaNv.ops(Clas.de(p)), s = aplicaOps(comPassivas(SL2.statusPers(Object.assign({}, p, { classe: p.classe || 'humanfighter' })), p.classe, p, p.level || 1), opsCla), A = { pers: p }, mb = BASICO[p.classe], sa = SC.saDe(A); { const W = JOG_DE.get(p), t = agora(); s.hpMax = Math.round(s.hpMax * (W ? bSt(W, 'maxHp', t).mul : 1)); s.mpMax = Math.round(s.mpMax * (W ? bSt(W, 'maxMp', t).mul : 1)); }
  const mpc = (SKILLS[p.classe] || []).map(sk => sk.l2 ? mpSkill(sk, A, sk.l2id) : 0), mpb = mb && mb.l2 && mb.l2.niveis ? mpSkill(mb.l2, A, mb.l2.id) : 0;      /* custo de MP de cada skill da barra (o cliente avisa antes de lancar) */
  return { ang: sa && sa.ang ? 1 : undefined, alc: sa && sa.alc ? 1 : undefined, rha: s.hpRegA ? r2(s.hpRegA) : undefined, rh: opsCla.reduce((v, o) => o[0] === 'regHp' ? v * o[2] : v, 1), mpc, mpb, hp: s.hpMax, mp: s.mpMax, pa: Math.round(s.pAtk), pd: Math.round(s.pDef), ma: Math.round(s.mAtk), md: Math.round(s.mDef), spd: Math.round(s.atkSpd * s.dexB), arc: s.alcArco ? r2(Alc.arco(s.alcArco) - Alc.arco(0)) : undefined, fmp: arcoDe(p).mp || undefined, frec: arcoDe(p).rec || undefined, cr: Math.round(s.rCrit * s.dexB * 10) / 10, cp: s.cpMax, crj: Math.round(s.rCrit * s.dexB * 10), acc: s.acc, eva: s.eva, cast: s.castSpd, mre: s.mReuse, pre: s.pReuse, run: s.runSpd, carga: s.carga, atr: s.atr, pen: s.pen, ac: s.atkCount || 0 }; });      /* ac = alvos extras da lanca (Polearm Mastery; o Fell Swoop soma no cliente) */      /* o cliente mostra e usa a vida maxima do L2 */
const CLASSE_DA_ARMA = { humanfighter: 'humanfighter', elvenfighter: 'elvenfighter', darkfighter: 'darkfighter', humanmystic: 'humanmystic', elvenmystic: 'elvenmystic', darkmystic: 'darkmystic', knight: 'knight', elfknight: 'elfknight', palusknight: 'palusknight', humanwizard: 'humanwizard', cleric: 'cleric', elvenwizard: 'elvenwizard', darkwizard: 'darkwizard', sword: 'guerreiro', shield: 'guardiao', staff: 'mago', book: 'clerico', elemental: 'elemental', spellsinger: 'spellsinger', spellhowler: 'spellhowler', bishop: 'bishop', l2mystic: 'l2mystic', l2fighter: 'l2fighter', paladin: 'paladin', darkavenger: 'darkavenger', templeknight: 'templeknight', shillienknight: 'shillienknight', warrior: 'warrior', rogue: 'rogue', gladiator: 'gladiator', warlord: 'warlord', treasurehunter: 'treasurehunter', hawkeye: 'hawkeye', duelist: 'duelist', dreadnought: 'dreadnought', adventurer: 'adventurer', sagittarius: 'sagittarius', phoenixknight: 'phoenixknight', hellknight: 'hellknight', necromancer: 'necromancer', warlock: 'warlock', prophet: 'prophet', archmage: 'archmage', soultaker: 'soultaker', arcanalord: 'arcanalord', cardinal: 'cardinal', hierophant: 'hierophant', elvenscout: 'elvenscout', swordsinger: 'swordsinger', plainswalker: 'plainswalker', silverranger: 'silverranger', swordmuse: 'swordmuse', windrider: 'windrider', moonlightsentinel: 'moonlightsentinel', evastemplar: 'evastemplar', elvenoracle: 'elvenoracle', elementalsummoner: 'elementalsummoner', elvenelder: 'elvenelder', mysticmuse: 'mysticmuse', elementalmaster: 'elementalmaster', evassaint: 'evassaint', assassin: 'assassin', bladedancer: 'bladedancer', abysswalker: 'abysswalker', phantomranger: 'phantomranger', shillientemplar: 'shillientemplar', spectraldancer: 'spectraldancer', ghosthunter: 'ghosthunter', ghostsentinel: 'ghostsentinel', shillienoracle: 'shillienoracle', phantomsummoner: 'phantomsummoner', shillienelder: 'shillienelder', stormscreamer: 'stormscreamer', spectralmaster: 'spectralmaster', shilliensaint: 'shilliensaint' };      /* [humanos 04/12] arvore humana inteira */      /* [elemental] Mago Elemental: skills nativas do Sorcerer (data/armas/elemental.json) */
/* status nativos de um jogador/bot: P.Atk, M.Atk, P.Def, M.Def, HP/MP max (L2). Guardado 4 s. */
function statusDe(J, t){ return comBuffs(J, statusBase(J, t), t); }
function statusBase(J, t){
  if(J._st && t - J._stT < 4) return J._st; let s;
  try { if(J.pers && !J.isBot) s = SL2.statusPers(Object.assign({}, J.pers, { classe: J.pers.classe || CLASSE_DA_ARMA[J.arma] || 'humanfighter' })); } catch(e){ s = null; }
  if(!s) s = SL2.statusBot(CLASSE_DA_ARMA[J.arma] || 'humanfighter', J.lv || (J.pers && J.pers.level) || 1, J.grau);
  s = comPassivas(s, (J.pers && J.pers.classe) || J.arma, J.isBot ? null : J.pers, (J.pers && J.pers.level) || J.lv || 1);      /* [passivas 05/12] */
  if(J.pers && !J.isBot) s = aplicaOps(s, ClaNv.ops(Clas.de(J.pers)));      /* [cla-nivel] */
  J._st = s; J._stT = t; return s;
}
/* [fase5] golpe de mob do L2 em jogador: formula nativa (P.Atk do mob / P.Def do jogador); marcas de chefe/skills do mob mantem o multiplicador do JSON */
function statusMob(mo){ if(!mo._st) mo._st = SL2.statusMob(mo.tipo, mo.T.l2 && mo.T.l2.nivel); return mo._st; }
/* [skills-mob 23/12/2026] golpe do mob no jogador; debuff (Decrease Speed / Atk.Spd.) entra pela chance do aCis (calcSkillSuccess: 80 x MEN x M.Atk/M.Def x nivel) */
/* [prime 26/12/2026] efeitos das skills dos chefes, conferidos pela posicao na marca: atordoar/prender 2 s (regra do Dragon Nest), Orfen puxa e Zaken joga longe, Cancel tira ate 5 buffs, Absorb HP MP */
function efeitoMob(c, W, Q, ev){
  const s = Mobs.habDe(ev.sk.fx), mo = W.mobDe(ev.de), z = ev.z, t = agora(); if(!s || !mo || mo.morto || Q.morto || Q.godMode || t < (Q.imune || 0) || !W.dentroMarca({ k: z[0], x: z[1], z: z[2], ang: z[3], a: z[4], b: z[5] }, Q.x, Q.z, .35)) return;
  if(s.fala && t - (mo.falaT || 0) > 3){ mo.falaT = t; const F = ["$s1. Stop kidding yourself about your own powerlessness!", "$s1. I'll make you feel what true fear is!", "You're really stupid to have challenged me. $s1! Get ready!", "$s1. Do you think that's going to work?!"]; falaChefe(mo.T.name, F[Math.random() * F.length | 0].replace('$s1', Q.nome)); }      /* Orfen.java */
  if(s.roubo){ const e = mdmgNativo(W, Q, Object.assign({}, ev)); mo.hp = Math.min(mo.max, mo.hp + Math.round(e.dmg * s.roubo)); }
  if(s.mpx && Q.pers && !Q.isBot && NATIVO){ mpIni(Q); Q.mp = Math.max(0, Q.mp - s.mpx); envia(Q, { t: 'mp', v: Math.floor(Q.mp), max: Q.mpMax, cp: Math.floor(Q.cp || 0), cpm: Q.cpMax || 0 }); }
  if(s.cancela && Q.bL2){ const gs = []; for(const k in Q.bL2){ if(gs.length >= s.cancela) break; if(!Q.bL2[k].deb){ delete Q.bL2[k]; gs.push(k); } } if(gs.length) envia(Q, { t: 'bfim', gs }); }
  if(s.leva && !Q.isBot){ const G = (W.subDe ? W.subDe(mo.id) : W).G, L = s.leva === 'perto'; for(let i = 0; i < 12; i++){ const a = Math.random() * 6.283, r = L ? 3.2 : 16 + Math.random() * 8, bx = L ? mo.x : mo.hx, bz = L ? mo.z : mo.hz, x = bx + Math.sin(a) * r, zz = bz + Math.cos(a) * r, y = G.chao(x, zz, mo.y); if(y === null || Math.abs(y - mo.hy) > 3) continue; Q.x = x; Q.z = zz; Q.y = y; difunde(c, { t: 'cc', k: 'leva', v: Q.id, x: r2(x), z: r2(zz), y: r2(y) }); break; } }
  if(s.cc) ccJog(c, mo, Q, s.cc, t);
}
function fereMob(c, W, Q, ev){
  if(ev.sk && ev.sk.fx){ efeitoMob(c, W, Q, ev); if(ev.sk.so) return; }
  let k = ev.sk && ev.sk.deb; if(!k){ const e = mdmgNativo(W, Q, ev), mg = ev.sk && ev.sk.m; if(Q.bL2 && !mg) (Q.mdU = Q.mdU || {})[ev.de] = { d: e.dmg, t: agora() }; envia(Q, e); k = ev.sk && ev.sk.tb; if(!k) return; }      /* [prime] tb: golpe que fere e tambem debilita (Queen Ant: Decrease Speed) */
  const mo = W.mobDe(ev.de), s = Mobs.habDe(k), t = agora(), z = ev.z; if(!mo || !s || !W.dentroMarca({ k: z[0], x: z[1], z: z[2], ang: z[3], a: z[4], b: z[5] }, Q.x, Q.z, .35)) return;
  const A = comBuffs(mo, statusMob(mo), t), V = statusDe(Q, t), dl = s.nivel + s.dep - (V.lv || 1), men = (V.atr && V.atr.men) || 25;
  const ch = Math.max(1, Math.min(99, s.poder * (2 - Math.sqrt(SL2.bonus('men', men))) * Math.sqrt(A.mAtk) / Math.max(1, V.mDef) * 11 * (1 + (dl < 0 ? .01 : .005) * dl))); if(Math.random() * 100 >= ch) return;
  if(!poeBuff(Q, { st: s.st, ate: t + s.dur, n: s.nome, id: s.id, deb: 1 }, t)) return;
  difunde(c, { t: 'sup', k: 'buffl2', de: mo.id, x: r2(mo.x), z: r2(mo.z), l: [Q.id], dur: s.dur, atk: 0, def: 0, n: s.nome, fx: s.fx.ta[0], st: s.st, id: s.id, g: s.st.grupo[1], deb: 1 });
}
function mdmgNativo(W, Q, ev){
  if(!NATIVO || !W.mobDe) return ev; const mo = W.mobDe(ev.de); if(!mo || !mo.T || !mo.T.l2) return ev;
  const base = mo.T.dmg || 1, mul = Math.max(.2, Math.min(4, (ev.dmg || base) / base)), sA = comBuffs(mo, statusMob(mo), agora()), sV = statusDe(Q, agora()), k = ev.sk, esc = escudoDe(mo, Q, sV, !k && mo.T.ranged, true), r = k && k.m ? SL2.magico(sA, sV, k.p, { esc }) : SL2.fisico(k && k.b ? Object.assign({}, sA, { pAtk: 0 }) : sA, sV, k ? { poder: k.p, crit: k.b ? false : undefined, esc } : { esc }); if(k && k.m) r.dano *= elemMag(mo, Q, k.el, agora()); else if(mo.T.ranged) r.dano *= bSt(Q, 'bowWpnVuln', agora()).mul;      /* [24/12] Resist Fire/Aqua/Wind na magia do mob; Deflect Arrow na flecha */
  quebraBuffs(Q); if(k){ ev = Object.assign({}, ev); delete ev.sk; }      /* [skills-mob] poder da habilidade */      /* Howl no mob: P.Atk x0,77 */
  return Object.assign({}, ev, { dmg: Pets.divide(Q, Math.max(1, Math.round(r.dano * mul)), bSt(Q, 'transDam', agora()).add, agora()), crit: r.crit ? 1 : 0 });
}
/* dano do jogador J no mob mo, a partir de qual golpe o cliente diz que acertou: { k:'s', i } skill da classe, { k:'b' } ataque padrao */
/* [dano-tela 25/12/2026] cada skill lembra quando o SERVIDOR a aceitou: antes so valia a ultima, entao lancar outra enquanto a primeira ainda voava (ou queimava no chao) jogava fora o dano e o numero dela */
const skJanela = s => { const a = s.area || {}, tk = a.ticks || [0], z = s.zona ? (s.zona.dur || 0) + ((s.proj && s.proj.paralisa) || 0) : 0; return Math.max(4, (s.dur || 0) + 3, (a.delay || 0) + (a.solo || a.gruda ? 0 : tk[tk.length - 1]) + 2, z + 4); };
function skAceita(J, i, s, t){ const k = J.arma + i, q = J.skOk && J.skOk[k]; return (q !== undefined && t - q <= skJanela(s)) || (J.ultSk === k && t - (J.ultSkT || 0) <= skJanela(s)); }
/* [26/12/2026] controle no mob so vale para skill que o servidor aceitou, uma vez por lancamento em cada mob (antes a Shield Stun atordoava de novo mesmo na recarga) */
function ctrlAceito(J, id, k, t){ const L = SKILLS[J.arma] || []; if(!L.some(s => s && s.l2id)) return {}; for(let i = 0; i < L.length; i++){ const s = L[i]; if(!s || !(k === 'dorme' ? s.sono : s.cc && s.cc.e === k) || !skAceita(J, i, s, t)) continue; const v = (J.skOk || {})[J.arma + i] || J.ultSkT, u = J.ctU = J.ctU || {}, q = i + ':' + id; if(u[q] === v) continue; if(Object.keys(u).length > 400) J.ctU = {}; J.ctU[q] = v; return s; } return false; }
const SEM_DANO = /^(STUN|ROOT|SLEEP|PARALYZE|FEAR)$/, semDano = s => SEM_DANO.test(s.l2tipo || '') && !s.niveis;      /* Shield Stun e Shield Bash tem potencia propria (tools/classes_l2/dano_controle.py) e tiram vida como golpe fisico */
/* golpe letal do Interlude (aCis Formulas.calcLethal, lethal2) das skills que espantam morto-vivo e anjo: o mob fica com 1 de vida; chefe e imune */
const LETAL2 = { 405: 20, 450: 25, 1400: 25, 321: 2, 343: 2, 344: 2, 409: 2 }, LETAL1 = { 30: 7, 263: 5, 321: 4, 343: 5, 344: 5, 409: 5 };      /* [26/12/2026] adagas e arco: Backstab, Deadly Blow, Blinding Blow, Lethal Shot, Lethal Blow, Critical Blow */
function letal(J, s, mo, T){ const b = (T || LETAL2)[s.l2id]; if(!b || !mo) return false; const lv = (J.pers && J.pers.level) || J.lv || 1, lm = (mo.T && mo.T.l2 && mo.T.l2.nivel) || (mo.pers && mo.pers.level) || mo.lv || lv; let ml = lv; for(const n of s.l2niv || []) if(lv >= n[0]) ml = n[0];
  const d = Math.trunc((ml + lv) / 2) - 1 - lm, ch = d >= -3 ? b * lv / lm : d >= -9 ? -3 * Math.trunc(b / d) : Math.trunc(b / 15); return Math.random() * 100 < ch; }
/* [26/12/2026] golpes por lancamento em cada mob: uma skill nao rende mais acertos do que tem (antes o cliente adulterado repetia o aviso por 4 s) */
function cabeGolpe(J, i, s, id){
  const v = (J.skOk || {})[J.arma + i] || J.ultSkT, q = i + ':' + id, max = s.zona ? 40 : Math.max(s.nh || 1, ((s.area && s.area.ticks) || [0]).length, ((s.proj && s.proj.salva) || [0]).length);
  if(!J.hitU || J.hitU.size > 600) J.hitU = new Map(); const u = J.hitU.get(q); if(!u || u.v !== v){ J.hitU.set(q, { v, n: 1 }); return true; } return ++u.n <= max;
}
/* depois do golpe (aCis calcLethalHit): lethal2 = mob com 1 de vida / jogador com 1 de vida e 1 de CP; lethal1 = metade da vida do mob / CP do jogador em 1. Uma vez por lancamento e alvo */
function golpeLetal(J, s, V, cast){
  if(!s || !(LETAL1[s.l2id] || LETAL2[s.l2id]) || SEM_DANO.test(s.l2tipo || '') || V.godMode) return 0; const q = s.l2id + '@' + cast; if((V._let || {})[J.id] === q) return 0; (V._let = V._let || {})[J.id] = q;
  return letal(J, s, V) ? 2 : letal(J, s, V, LETAL1) ? 1 : 0; }
/* ESCUDO (aCis calcShldUse): so de frente (120 graus; Aegis e Aegis Stance = todos os lados), chance do escudo x bonus DEX, x1,3 contra arco; 4% das vezes o bloqueio e perfeito */
function escudoDe(A, V, sV, arco, avisa){
  if(!V || !(sV.shR > 0)) return 0; if((sV.shA || 120) < 360 && Math.abs(angDif(Math.atan2(A.x - V.x, A.z - V.z), V.f || 0)) > 1.0472) return 0;
  const ch = sV.shR * (sV.dexB || 1) * (arco ? 1.3 : 1), r = Math.floor(Math.random() * 100) > 95 ? 2 : ch > Math.floor(Math.random() * 100) ? 1 : 0;
  if(r && avisa && V.pers && !V.isBot) envia(V, { t: 'chat', n: 'Sistema', m: r === 2 ? 'Your excellent shield defense was a success!' : 'Your shield defense has succeeded.', c: 's' }); return r; }
function danoMob(J, mo, m, t){
  const sA = SC.costas(J, mo, statusDe(J, t)), sM = comBuffs(mo, statusMob(mo), t), ss = (J.ssUlt || 0) > 0 && t - (J.ssT || 0) < 4;
  if(m.k === 's'){
    const s = (SKILLS[J.arma] || [])[m.i | 0]; if(s && s.l2 && semDano(s)) return { dano: 0, crit: false };      /* [26/12/2026] no L2 elas controlam e nao tiram vida (Shield Stun, Shackle, Sleep, Fear...): o '5' que aparecia era inventado */
    if(!s || !s.niveis || !s.l2) return null;
    if(s.so && ((SL2.dados().mobs[mo.tipo] || {}).raca || '') !== s.so) return { dano: 0, crit: false };      /* [05/12/2026] Holy Strike: so fere morto-vivo */
    if(!skAceita(J, m.i | 0, s, t) || !cabeGolpe(J, m.i | 0, s, mo.id)) return { dano: 0, crit: false };      /* so acerta skill que o servidor aceitou (recarga e MP) */
    let poder = poderL2(s, J) * (J.ultSkMod || 1); if(s.carga && typeof m.mc === 'number' && isFinite(m.mc)) poder *= Math.max(s.carga[0], Math.min(s.carga[1], m.mc));
    const mag = s.l2tipo ? /MDAM|DRAIN|DEATHLINK/.test(s.l2tipo) : SL2.ehMago(CLASSE_DA_ARMA[J.arma] || ''), r = mag ? SL2.magico(sA, sM, poder, { ss: ss && ssNat(J, J.ssUlt) }) : SL2.fisico(comLado(J, mo, sA, t, s.l2tipo === 'BLOW'), sM, Object.assign({ poder, ss, blow: s.l2tipo === 'BLOW' }, EF2.opc(s.l2id))); if(mag) r.dano *= elemMag(J, mo, s.el, t); else r.dano += elemFis(J, mo, t);
    return { dano: Math.max(1, Math.round(r.dano * buffMob(J, mo, t) / Math.max(1, s.nh || 1))), crit: r.crit };      /* o dano da skill e repartido entre os golpes dela */
  }
  const mb = basicoDe(J);
  if(mb && mb.l2 && mb.l2.niveis){ const r = SL2.magico(sA, sM, poderL2(mb.l2, J), { ss: ss && ssNat(J, J.ssUlt) }); return { dano: Math.max(1, Math.round(r.dano * elemMag(J, mo, mb.l2.el, t))), crit: r.crit }; }      /* ataque padrao de mago do L2 = magia */
  if(mb) return null;                                                                                                             /* mago antigo: segue o dano do cliente */
  const r = SL2.fisico(comLado(J, mo, sA, t), sM, { ss }); return { dano: Math.max(1, Math.round((r.dano + elemFis(J, mo, t)) * buffMob(J, mo, t) * (m.h ? .5 : 1))), crit: r.crit };
}
function buffMob(J, mo, t){ return ((J.preceAte || 0) > t ? 1 + (J.preceAtk || 0) : 1) * racaMul(J, mo, t); }      /* [humanos 04/12] War Cry/Might e Detect Weakness tambem valem no mob (antes so no PvP) */
function fichaDe(J, t){
  if(J._ficha && t - J._fichaT < 4) return J._ficha;
  let f; try {
    if(J.isBot && J.espelho) f = Object.assign({}, J.espelho, { classe: CLASSE_DA_ARMA[J.arma] || J.espelho.classe, tipo: J.arma || 'sword' });      /* [paridade] bot com o poder de quem o invocou */
    else if(J.isBot) f = Combate.fichaBot(J.lv || 1, CLASSE_DA_ARMA[J.arma] || 'guerreiro', J.arma || 'sword', J.grau, J.en);
    else if(J.pers) f = Combate.fichaDePers(Object.assign({ classe: J.pers.classe || CLASSE_DA_ARMA[J.arma] }, J.pers), J.arma || 'sword', Prog.statsDe(J.pers));
  } catch(e){ f = null; }
  if(!f) f = Combate.fichaBot(J.lv || 1, CLASSE_DA_ARMA[J.arma] || 'guerreiro', J.arma || 'sword');
  J._ficha = f; J._fichaT = t; return f;
}
/* tipo: { b: multiplicador } = ataque padrao (golpe x soulshot); sem tipo = skill (base = poder do JSON, ja com soulshot) */
function fere(c, A, V, base, t, pid, tipo){
  if(A && V && A !== V && A.pers && V.pers) Pets.marcaJog(A, V, t);      /* [pets] o pet ataca o jogador que o dono feriu */
  if(V.godMode) return;                                                                           /* [admin] God Mode: imortal a qualquer dano */
  if(tipo && tipo.nat && !tipo.nat.mag && tipo.nat.poder > 0 && V.bL2 && Math.random() * 100 < bSt(V, 'pSkillEvas', t).add){ difunde(c, { t: 'hit', v: V.id, a: A.id, d: 0, hp: V.hp, b: 0, p: pid || 0, c: 0, esq: 1 }); return; }      /* [26/12/2026] Dodge: esquiva das skills fisicas */
  let dano, bloqueio = false;
  let critico = false;
  if(DANO_L2 && NATIVO && tipo && tipo.nat){ const nt = tipo.nat, sA = SC.costas(A, V, statusDe(A, t)), sV = statusDe(V, t), esc = escudoDe(A, V, sV, A.pers && !A.isBot && Inv.armaTipo(A.pers) === 'BOW', true), r = nt.mag ? SL2.magico(sA, sV, nt.poder, { ss: nt.ss, esc }) : SL2.fisico(comLado(A, V, sA, t, nt.blow), sV, Object.assign({ poder: nt.poder, ss: nt.ss, blow: nt.blow, esc }, nt.l2id ? EF2.opc(nt.l2id) : null)); if(nt.mag) r.dano *= elemMag(A, V, nt.el, t); else r.dano += elemFis(A, V, t); dano = Math.max(1, Math.round(r.dano * (tipo.frac || 1))); critico = r.crit; }
  else if(DANO_L2){ const fA = fichaDe(A, t), fV = fichaDe(V, t); dano = Math.max(1, tipo && tipo.b ? Math.round(Combate.danoBasico(fA, fV, 'sweep') * tipo.b) : Combate.danoSkill(fA, fV, base)); }
  else dano = Math.max(1, Math.round(base * (.92 + Math.random() * .16) * PVP_MULT));
  if(DANO_L2 && tipo && !(tipo.nat && tipo.nat.mag)){ const pv = bSt(A, (tipo.b || (tipo.nat && !tipo.nat.poder)) ? 'pvpPhysDmg' : 'pvpPhysSkillsDmg', t).mul; if(pv !== 1) dano = Math.max(1, Math.round(dano * pv)); }      /* [humanos 04/12] Duelist Spirit: +dano fisico em PvP */
  if(DANO_L2 && tipo && !tipo.fixo){ const pv = SC.mul(A, tipo.nat && tipo.nat.mag ? 'pvpMagicalDmg' : (tipo.b || (tipo.nat && !tipo.nat.poder)) ? 'pvpPhysDmg' : 'pvpPhysSkillsDmg'); if(pv !== 1) dano = Math.max(1, Math.round(dano * pv)); }      /* [sa] armas A e S com SA: +5% no PvP */
  if(tipo && tipo.sem) dano = 0;      /* skill de controle do L2: nao tira vida, mas chama briga (flag, revide) */
  else if(tipo && tipo.fixo) dano = tipo.fixo;      /* [05/12/2026] dano devolvido (Reflect Damage, Physical Mirror, Shield of Revenge): valor certo, sem refletir de novo */
  else if(V.bL2 && dano > 0){
    if(A.pers && !A.isBot && Inv.armaTipo(A.pers) === 'DAGGER') dano = Math.max(1, Math.round(dano * bSt(V, 'daggerWpnVuln', t).mul));      /* set Chain Mail */
    if(A.pers && !A.isBot && Inv.armaTipo(A.pers) === 'BOW'){ const bv = bSt(V, 'bowWpnVuln', t).mul; if(bv !== 1) dano = Math.max(1, Math.round(dano * bv)); }      /* Deflect Arrow */
    const sk = tipo && tipo.nat && tipo.nat.poder > 0, mag = sk && tipo.nat.mag;
    if(sk){ const ch = bSt(V, mag ? 'reflectSkillMagic' : 'reflectSkillPhysic', t).add + (!mag && Math.hypot(A.x - V.x, A.z - V.z) < 4 ? bSt(V, 'vengeancePdam', t).add : 0);      /* Physical Mirror / Shield of Revenge: a skill volta inteira para quem lancou */
      if(ch > 0 && Math.random() * 100 < ch){ difunde(c, { t: 'refl', v: V.id, a: A.id }); fere(c, V, A, 0, t, 0, { fixo: dano }); return; } }
    const rd = reflete(V, t, !sk && Math.hypot(A.x - V.x, A.z - V.z) < 4 && !(A.pers && !A.isBot && Inv.armaTipo(A.pers) === 'BOW')); if(rd > 0){ const q = Math.max(1, Math.round(dano * rd / 100)); setImmediate(() => { if(!A.morto && !V.morto) fere(c, V, A, 0, agora(), 0, { fixo: q }); }); }      /* Reflect Damage (Ikarus: 200% por 10 s, tudo) */
  }
  quebraBuffs(V);
  if(V.guarda && !(tipo && tipo.dot) && Math.abs(angDif(Math.atan2(A.x - V.x, A.z - V.z), V.f)) < 1.1){ dano = Math.max(1, Math.round(dano * .2)); bloqueio = true; }   /* guarda de frente */
  if((A.preceAte || 0) > t && !(tipo && tipo.dot)) dano = Math.round(dano * (1 + (A.preceAtk || 0)));                  /* [clerigo] Prece: +ataque */
  if((V.preceAte || 0) > t) dano = Math.max(1, Math.round(dano / (1 + (V.preceDef || 0))));      /* [clerigo] Prece: +defesa */
  if(V.escudo && V.escudo.ate > t && V.escudo.hp > 0){ const ab = Math.min(V.escudo.hp, dano); V.escudo.hp -= ab; dano -= ab; difunde(c, { t: 'sup', k: 'escudo', v: V.id, hp: V.escudo.hp, max: V.escudo.max }); if(V.escudo.hp <= 0) V.escudo = null; }      /* [clerigo] Escudo Astral absorve */
  if(tipo && tipo.sem) dano = 0;      /* guarda e Prece poem no minimo 1: controle nao tira vida */
  let cpAbs = 0; if(NATIVO && dano > 0){ cpIni(V); if(V.cp > 0){ cpAbs = Math.min(V.cp, dano); V.cp -= cpAbs; dano -= cpAbs; } }      /* [fase5] L2: golpe de jogador (Playable) tira o CP primeiro, o resto vai no HP (aCis PlayerStatus.reduceHp) */
  if(V.conj && !(tipo && tipo.fixo)) quebraConj(c, V, dano + cpAbs, t);      /* [conjuracao-l2] o golpe pode interromper a magia */
  const duelo = (c.mapa === 'cidade' || c.mapa === 'dion') && emDuelo(A, V, t), aberto = !duelo && abertoAqui(c, A) && abertoAqui(c, V), inocente = aberto && !temKarma(V) && !temFlag(V, t);
  if(aberto && !temKarma(V)) A.flagAte = t + FLAG_S;                 /* [pk] bateu em quem nao e PK: fica roxo */
  if(tipo && tipo.roubo) drena(c, A, V.x, V.z, Math.min(dano, V.hp) * tipo.roubo, tipo.l2id);      /* so conta a vida tirada; o que o CP segurou nao (aCis L2SkillDrain) */
  if(dano > 0) dano = Pets.divide(V, dano, bSt(V, 'transDam', t).add, t);      /* Transfer Pain: parte do dano vai para o servitor */
  V.hp = Math.max(duelo ? 1 : 0, V.hp - dano); V.pvpHitT = t;                    /* duelo nao mata: o ultimo golpe so decide o vencedor */
  if(V.hp <= 0 && !duelo && usaFenix(V, t)){ V.hp = V.pmax; cpIni(V); V.cp = V.cpMax; difunde(c, { t: 'sup', k: 'fenix', v: V.id, hp: V.hp }); }      /* [05/12/2026] Soul of the Phoenix: levanta na hora com a vida cheia */
  if(tipo && tipo.nat && !tipo.sa && V.hp > 0 && dano + cpAbs > 0){ const nt = tipo.nat; if(nt.mag) SC.magiaMa(c, A, V, false, t); else if(!nt.poder){ SC.golpeou(A, dano + cpAbs); if(critico && tipo.meia !== 2) SC.critou(c, A, V, false, t); } }      /* [sa] */
  if(tipo && tipo.nat && tipo.nat.l2id && V.hp > 0 && !duelo){ const lt = golpeLetal(A, { l2id: tipo.nat.l2id, l2tipo: '', l2niv: tipo.nat.l2niv }, V, tipo.nat.cast); if(lt){ cpIni(V); V.cp = Math.min(V.cp, 1); if(lt === 2) V.hp = 1; envia(V, { t: 'chat', n: 'Sistema', m: 'Lethal Strike!', c: 's' }); envia(A, { t: 'mfxr', k: 'letal', id: 0, v: V.id, ok: 1 }); } }
  if(tipo && tipo.nat && tipo.nat.l2id && V.hp > 0) efeitos2(c, A, V, tipo.nat.l2id, tipo.nat.cast, t);
  if(tipo && tipo.sem){ if(V.isBot) V.atacante = A.id; return; }
  if(V.isBot) V.atacante = A.id;                                                  /* [fakes] bot revida quem o atacou */
  if(tipo && tipo.nat && !tipo.nat.mag && !tipo.nat.poder && tipo.nat.ss && !tipo.sa && tipo.meia !== 2 && dano + cpAbs > 0){ const q = { k: 'a', vj: V.id, g: A.pers ? Inv.armaGrau(A.pers) : A.grau || 'sem', c: critico ? 1 : undefined }; ssVe(A, q); if(!A.isBot) envia(A, Object.assign({ t: 'ssfx', a: A.id }, q)); }      /* [soulshot-grau] no PvP o proprio atacante tambem ve: o acerto quem decide e o servidor */
  difunde(c, { t: 'hit', v: V.id, a: A.id, d: dano + cpAbs, hp: V.hp, b: bloqueio ? 1 : 0, p: pid || 0, c: critico ? 1 : 0, dot: tipo && tipo.dot ? 1 : undefined, fx: (tipo && tipo.fx) || undefined, cp: NATIVO ? Math.floor(V.cp || 0) : undefined, cpm: NATIVO ? (V.cpMax || 0) : undefined });
  if(duelo && V.hp <= 1){ fimDuelo(c, V, A); }
  else if(V.hp <= 0){ V.morto = true; V.conj = null; V.tMorte = t; V.prGuerra = guerraAqui(c, V); A.abates = (A.abates || 0) + 1; V.mortes = (V.mortes || 0) + 1; V.mortoPorJog = t;
    if(aberto && !A.isBot && !V.isBot) fimPk(c, A, V, inocente);                                 /* [pk] karma / vitoria / item do PK */
    else if(A.pers && !A.isBot){
      A.pers.pvp = (A.pers.pvp | 0) + 1;
      if(!guerraAqui(c, V)) ganhaXp(A, Math.round(Prog.xpMob(V.lv || 1) * 3));
    }
    difunde(c, { t: 'die', v: V.id, a: A.id, nv: V.nome, na: A.nome, tv: V.team, ta: A.team }); }
}

/* [skills-l2 26/12/2026] segundo efeito da skill no alvo V (jogador, ou mob quando W = mundo): uma vez por lancamento e por alvo */
function efeitos2(c, A, V, l2id, cast, t, W, jaStun){
  const E = EF2.de(l2id); if(!E || !E.ef) return; const ch = l2id + '@' + cast, F = V._ef2 = V._ef2 || {}; for(const k in F) if(t - F[k] > 12) delete F[k]; if(F[ch]) return; F[ch] = t;
  const nv = EF2.nivel(l2id, (A.pers && A.pers.level) || A.lv || 1), sA = statusDe(A, t), sV = W ? comBuffs(V, statusMob(V), t) : statusDe(V, t);
  for(const e of E.ef){
    const st = Array.isArray(e.st) ? e.st[Math.min(nv, e.st.length - 1)] : e.st;
    if(e.eu){ if(A._ef2eu === ch) continue; A._ef2eu = ch; if(st && poeBuff(A, { st, ate: t + e.dur, n: e.n, id: l2id }, t)) difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(A.x), z: r2(A.z), l: [A.id], dur: e.dur, atk: 0, def: 0, n: e.n, st, id: l2id, g: st.grupo[1] }); continue; }
    if(e.folga){ const fk = 'f' + l2id; if((V._ef2f || {})[fk] > t) continue; (V._ef2f = V._ef2f || {})[fk] = t + e.folga; }      /* Ice Bolt: o congelamento de 90% nao se repete no mesmo alvo antes de 15 s */
    if(!EF2.pega(e, sA, sV, SL2.bonus)) continue;
    if(e.k === 'stun' || e.k === 'para' || e.k === 'medo' || e.k === 'prende'){ if(e.k === 'stun' && jaStun) continue;
      if(!W){ ccJog(c, A, V, { e: e.k, t: 2 }, t); continue; }
      const r = e.k === 'medo' || e.k === 'prende' ? W.controla(A, V.id, e.k, 2, t, '') : W.dorme(A, V.id, 2, t); if(r && r.ok) envia(A, { t: 'mfxr', k: e.k, id: V.id, ok: 1 }); }
    else if(e.k === 'foco'){ if(W && !V.T.golpes){ V.foco = { id: A.id, ate: t + 6 }; V.alvo = A.id; } }
    else if(e.k === 'dot'){ const n = e.dot[1], per = e.dot[2], val = e.dot[0][Math.min(nv, e.dot[0].length - 1)], sg = { area: { ticks: Array.from({ length: n }, (_, i) => i * per) }, l2tipo: e.g === 'poison' ? 'POISON' : e.g === 'bleed' ? 'BLEED' : 'DOT', l2id };
      if(W) continuo(V, sg, val * n, () => !V.morto && W.mobDe(V.id) === V && c.jog.get(A.id) === A, q => { const h0 = V.hp; W.hit({ id: A.id, x: V.x, z: V.z }, V.id, q, agora(), true); envia(A, { t: 'mdan', id: V.id, d: Math.max(1, Math.ceil(h0 - V.hp)), c: 0, dot: 1, fx: fxDot(sg) }); });
      else continuo(V, sg, val * n, () => !V.morto && c.jog.get(V.id) === V && c.jog.get(A.id) === A, q => fere(c, A, V, 0, agora(), 0, { fixo: q, dot: 1, fx: fxDot(sg) })); }
    else if(st && poeBuff(V, { st, ate: t + e.dur, n: e.n, id: l2id, deb: 1 }, t)) difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(V.x), z: r2(V.z), l: W ? [] : [V.id], mb: W ? [V.id] : undefined, dur: e.dur, atk: 0, def: 0, n: e.folga ? 'Congelado' : e.n, st, id: l2id, g: st.grupo[1], deb: 1 });
  }
}
/* [corpo 24/12/2026] Corpse Life Drain e Life Scavenge (DRAIN em TARGET_CORPSE_MOB do aCis): o corpo so vale na primeira metade dos 7 s (isCorpseActionAllowed), e escolhido ao COMECAR a conjurar, serve uma vez e some ao ser usado (endDecayTask).
   `co` = corpo que o jogo mirou; se nao valer, o mais perto */
const CORPO_DRENO = 3.5;
function acheCorpo(c, A, raio, co, t){
  const W = mundoDe(c); let mo = null, bd = 1e9; if(!W) return null;
  for(const q of mobsDoMundo(W)){ if(!q.morto || q.sugado || t - q.mT > CORPO_DRENO) continue; const d = Math.hypot(q.x - A.x, q.z - A.z); if(d > (raio || 12) + 1) continue; if(q.id === co) return q; if(d < bd){ bd = d; mo = q; } }
  return mo;
}
/* [lei das skills 24/12/2026] ROUBO DE VIDA (Vampiric Touch/Claw, Drain Health, Life Leech, Dark Vortex): a vida sai do alvo e volta ate quem lancou; entra quando chega, mesmo que a pessoa corra ou desvie. Morreu no caminho = perde */
function drena(c, A, x, z, q, l2id, corpo){
  q = Math.round(q); if(!(q > 0) || A.morto) return; const ida = corpo && l2id === 1151 ? r2(Math.max(.35, Math.min(.7, Math.hypot(A.x - x, A.z - z) / 16))) : 0, d = ida + Math.max(corpo ? .8 : .45, Math.min(1.3, Math.hypot(A.x - x, A.z - z) / (corpo ? 10 : 15)));      /* ida = Corpse Life Drain: o morcego vai ate o corpo e volta (dono 24/12) */
  difunde(c, { t: 'dreno', v: A.id, x: r2(x), z: r2(z), q, d: r2(d), i: l2id || 0, c: corpo || undefined, g: ida || undefined });
  setTimeout(() => { if(A.morto || c.jog.get(A.id) !== A) return; A.hp = Math.min(A.pmax, A.hp + q); difunde(c, { t: 'cura', v: A.id, hp: A.hp, dr: 1 }, A); }, d * 1000);      /* o proprio jogador soma no jogo dele quando o morcego chega */
}
/* ---- projeteis: o servidor faz o projetil VOAR na velocidade da skill e so acerta quem estiver no caminho; esquiva (imune) e guarda valem ---- */
let proxProj = 1;
function criaProj(c, A, d, idx){
  const p = d.proj, dx = Math.sin(A.f), dz = Math.cos(A.f);
  const pr = { basico: idx < 0 && !d.magia, id: proxProj++, A, x: A.x + dx * 1.2, z: A.z + dz * 1.2, dx, dz, v: Math.max(4, Math.min(70, +p.speed || 12)), w: Math.max(.3, Math.min(4, +p.width || 1)), range: Math.max(2, Math.min(80, d.range || 12)), d: 0, dmg: d.dmg, pierce: !!p.pierce, hit: new Set(), tl: agora(), par: +p.paralisa || 0, zona: d.zona || null, nat: d.nat || null, natFrac: d.natFrac || 1, cura: +d.cura || 0, passaAliado: !!p.passaAliado, cc: d.cc || (d.atord ? { e: 'stun', t: d.atord } : null), so: d.so || null, roubo: d.roubo || 0, l2id: d.l2id || 0, sem: d.sem };
  (c.proj = c.proj || []).push(pr); if(c.proj.length > 200) c.proj.shift();
  difunde(c, { t: 'proj', pid: pr.id, a: A.id, ar: A.arma, i: idx, x: r2(pr.x), z: r2(pr.z), dx: r2(dx), dz: r2(dz), v: pr.v, r: pr.range, fl: p.flecha ? 1 : undefined }, A);
}
function passaProj(c, t){
  const L = c.proj; if(!L || !L.length) return;
  for(let i = L.length - 1; i >= 0; i--){
    const p = L[i], dt = Math.min(.25, t - p.tl), passo = p.v * dt, nx = p.x + p.dx * passo, nz = p.z + p.dz * passo; p.tl = t;
    for(const V of c.jog.values()){
      if(V === p.A || V.morto || p.hit.has(V.id)) continue;
      const aliado = p.cura > 0 && aliadoDe(c, p.A, V, t) && !(p.A.pk && podeFerir(c, p.A, V, t));      /* [clerigo] projetil de cura: aliado e curado; so fere jogador com ataque forcado (Ctrl / PK) */
      if(!aliado && (t < V.imune || !podeFerir(c, p.A, V, t) || p.so)) continue;      /* inimigo: so quem pode ferir (e sem esquiva); Holy Strike/Banish Seraph: so mob da raca */
      const sx = nx - p.x, sz = nz - p.z, l2 = sx * sx + sz * sz || 1e-6, u = Math.max(0, Math.min(1, ((V.x - p.x) * sx + (V.z - p.z) * sz) / l2)), qx = p.x + sx * u, qz = p.z + sz * u;      /* trecho percorrido neste quadro: nao atravessa ninguem em alta velocidade */
      if(aliado && Math.hypot(V.x - qx, V.z - qz) <= p.w * .5 + .55){ p.hit.add(V.id); curaJog(c, p.A, V, p.cura, t); if(!p.passaAliado){ p.d = p.range + 1; break; } continue; }
      if(Math.hypot(V.x - qx, V.z - qz) <= p.w * .5 + .55){ p.hit.add(V.id); fere(c, p.A, V, p.dmg, t, p.id, p.nat ? { nat: p.nat, frac: p.natFrac, roubo: p.roubo, l2id: p.l2id } : p.basico ? { b: p.dmg / 18 } : p.sem ? { sem: 1 } : null); if(p.par) paralisa(c, p.A, V, p.par, p.zona); if(p.cc) ccJog(c, p.A, V, p.cc, t); if(!p.pierce){ p.d = p.range + 1; break; } }
    }
    p.x = nx; p.z = nz; p.d += passo; if(p.d >= p.range) L.splice(i, 1);
  }
}

/* [05/12/2026] controle do L2 em jogador: stun / prender (Shackle) / medo (Horror), 2 s certos (regra DN); o cliente da vitima aplica (Lionheart encurta) */
function ccJog(c, A, V, cc, t){ if(!V || V.morto || (V.ccAte || 0) > t || V.godMode) return; { const k = Trono.controle(V); if(k) seloCaiu(V, k, 'o líder foi controlado'); } const s = Math.max(.5, Math.min(2, +cc.t || 2) * bSt(V, cc.e === 'prende' ? 'rootVuln' : cc.e === 'dorme' ? 'sleepVuln' : cc.e === 'para' ? 'paralyzeVuln' : 'stunVuln', t).mul); difunde(c, { t: 'cc', k: cc.e === 'prende' || cc.e === 'medo' ? cc.e : 'stun', v: V.id, de: A.id, x: r2(A.x), z: r2(A.z), s }); }
/* [26/12/2026] Skill Mastery (aCis calcSkillMastery): 2% x bonus STR (mago: INT) de a skill voltar na hora; Focus Skill Mastery x1,4 */
function mestre(A, t){ const q = bSt(A, 'skillMastery', t), s = A._st; if(!(q.add > 0) || !s) return false; return Math.random() * 100 < q.add * q.mul * (s.mago ? SL2.bonus('int', s.atr.int) : SL2.bonus('str', s.atr.str)); }
function mudoFis(A, s, t){ if(!A.bL2 || !s.l2tipo) return false; const fis = /PDAM|BLOW|CHARGEDAM|FATAL|STUN|CPDAM/.test(s.l2tipo); for(const k in A.bL2){ const b = A.bL2[k]; if(b.ate > t && b.st.mudo && (b.st.mudo[1] === 'mag' ? !fis : fis)) return true; } return false; }      /* Shield Slam: sem skill fisica; [humanos 05/12] Silence / Curse of Doom: sem magia */      /* Shield Slam: sem skill fisica */
/* ---- mago: paralisia (espinho paralisante) e zona de espinhos no chao; data/armas/staff.json -> proj.paralisa / zona ---- */
function paralisa(c, A, V, seg, zona){
  if((V.ccAte || 0) > agora()) return;                                     /* [clerigo] Purificacao: imune a controle */
  { const k = Trono.controle(V); if(k) seloCaiu(V, k, 'o líder foi paralisado'); }
  const x0 = V.x, z0 = V.z; difunde(c, { t: 'cc', k: 'par', v: V.id, x: r2(x0), z: r2(z0), s: seg });      /* o cliente da vitima fica sem agir; todos veem os espinhos */
  if(!zona) return;
  setTimeout(() => {
    difunde(c, { t: 'cc', k: 'zona', x: r2(x0), z: r2(z0), r: zona.raio, d: zona.dur, tk: zona.tick });
    let n = 0; const total = Math.max(1, Math.round(zona.dur / zona.tick)), iv = setInterval(() => {
      if(++n > total){ clearInterval(iv); return; } const t2 = agora();
      for(const W of c.jog.values()){ if(W === A || W.morto || t2 < W.imune || !podeFerir(c, A, W, t2)) continue; if(Math.hypot(W.x - x0, W.z - z0) <= zona.raio + .45) fere(c, A, W, zona.dmg, t2, 0); }
    }, zona.tick * 1000);
  }, seg * 1000);
}
/* ---- [veneno 24/12/2026] dano continuo do L2 (Poison, Bleed, Decay...; aCis EffectDamOverTime): valor FIXO por vez (sem formula de defesa nem critico), a 1a so depois do intervalo, gruda no alvo mesmo que ele ande,
   um por grupo (o novo troca o velho) e nunca mata: deixa com 1 de vida. area.ticks da a quantidade e o intervalo; o poder do nivel e a soma de todas ---- */
const fxDot = s => s.l2tipo === 'BLEED' || s.l2id === 1183 ? 'a_u001_a' : s.l2id === 1233 ? 'a_u008_a' : '';      /* efeito do estado no engine.dll: sangramento e agua = a_u001_a, terra = a_u008_a */
const venK = (X, tp) => tp === 'POISON' || tp === 'BLEED' ? bSt(X, tp === 'POISON' ? 'poisonVuln' : 'bleedVuln', agora()).mul : 1;      /* [24/12] Resist Poison, Surrender To Poison: no L2 muda a chance de pegar; aqui o veneno pega pela mira, entao muda a forca dele */
function continuo(X, s, total, vivo, bate){
  const tk = (s.area && s.area.ticks) || [0], n = tk.length, per = n > 1 ? tk[1] - tk[0] : 3, tp = s.l2tipo, v = Math.max(1, Math.round(total / n * venK(X, tp))), g = tp === 'POISON' ? 'poison' : tp === 'BLEED' ? 'bleed' : 'dot' + (s.l2id || 0);
  X.dots = X.dots || {}; if(X.dots[g]) clearInterval(X.dots[g]); let k = 0;
  const h = X.dots[g] = setInterval(() => { if(X.dots[g] !== h || !vivo()){ clearInterval(h); if(X.dots[g] === h) delete X.dots[g]; return; } if(X.hp >= 2) bate(Math.min(v, Math.floor(X.hp - 1))); if(++k >= n){ clearInterval(h); delete X.dots[g]; } }, per * 1000);
}
/* ---- [area-veneno 24/12/2026] (ideia do Icaro) o veneno fica no CHAO: area.solo = quem estiver dentro perde vida; saiu, para. [24/12, dono: 'fica muito tempo e o dano e devagar demais'] MESMO dano total do L2 em menos tempo: area.dura s, uma batida a cada area.cada s (Curse: Poison Nv 7 = 240: 16 batidas de 15 em 8 s, em vez de 30 s),
   mata mob, deixa jogador em 1 de vida, nao passa pela defesa. Uma area por jogador e skill (a nova troca a velha); duas areas no mesmo lugar nao somam ---- */
let proxPoca = 1;
const pocaMsg = (p, t) => ({ t: 'poca', id: p.id, a: p.a, x: r2(p.x), z: r2(p.z), r: p.r, d: r2(p.ate - t), v: p.v, c: p.cada });
function pocaVeneno(c, A, d, x, z){
  const s = d.sk, tk = s.area.ticks || [0], cada = s.area.cada || 1, dur = s.area.dura || tk.length * (tk.length > 1 ? tk[1] - tk[0] : 3), v = Math.max(1, Math.round((d.nat ? d.nat.poder : d.dmg) * cada / dur)), t0 = agora();
  c.pocas = (c.pocas || []).filter(p => { if(p.a !== A.id || p.sk !== s.l2id) return true; clearInterval(p.h); difunde(c, { t: 'pocaf', id: p.id }); return false; });
  const p = { id: proxPoca++, a: A.id, sk: s.l2id, x, z, r: s.area.raio || 2, v, cada, ate: t0 + dur, livres: new Set() }; c.pocas.push(p); difunde(c, pocaMsg(p, t0));
  const fim = () => { clearInterval(p.h); c.pocas = c.pocas.filter(q => q !== p); };
  const bate = () => {
    const t = agora(); if(t >= p.ate - .05) return fim(); if(c.jog.get(A.id) !== A){ difunde(c, { t: 'pocaf', id: p.id }); return fim(); }
    const livre = X => { if(t - (X.venT || 0) < cada * .9) return false; X.venT = t; return true; };
    for(const V of c.jog.values()){
      if(V === A || V.morto || p.livres.has(V.id) || t < V.imune || Math.hypot(V.x - x, V.z - z) > p.r + .45 || !podeFerir(c, A, V, t)) continue;
      const q = Math.min(Math.max(1, Math.round(v * venK(V, 'POISON'))), Math.max(0, Math.floor(V.hp - 1)) + Math.floor(V.cp || 0)); if(q > 0 && livre(V)) fere(c, A, V, 0, t, 0, { fixo: q, dot: 1, fx: 'corpo_veneno' });
    }
    const W = mundoDe(c); if(!W || !W.noRaio) return;
    for(const m of W.noRaio(x, z, p.r + .45)){
      if(m.guarda && Siege.andamento() && defensor(A)) continue; if(!livre(m)) continue;
      const h0 = m.hp, morto = W.hit({ id: A.id, x: m.x, z: m.z }, m.id, Math.max(1, Math.round(v * venK(m, 'POISON'))), t, true), q = Math.ceil(h0 - m.hp); if(q > 0) envia(A, { t: 'mdan', id: m.id, d: q, c: 0, dot: 1 });      /* o numero de cada batida para quem lancou = a vida que saiu */
      if(morto){ abateMundo(c, W, morto); if(W.aoMatar) W.aoMatar(morto); }      /* [25/12/2026, decisao do Icaro] em MOB o veneno mata (no L2 para em 1 de vida); em jogador continua parando em 1 */
    }
  };
  p.h = setInterval(bate, cada * 1000); bate();
}
/* ---- skill de area em ponto mirado (meteoro, coluna): aviso de `area.delay` s; quem ainda estiver no raio leva o dano ---- */
function areaSkill(c, A, d, m){
  let x = +m.x, z = +m.z; if(!isFinite(x) || !isFinite(z)){ x = A.x + Math.sin(A.f) * 6; z = A.z + Math.cos(A.f) * 6; }
  const dx = x - A.x, dz = z - A.z, dd = Math.hypot(dx, dz) || 1, dist = Math.max(d.conj ? 0 : 2, Math.min((d.range || 10) * (d.conj ? 1.85 : 1), dd)); x = A.x + dx / dd * dist; z = A.z + dz / dd * dist;      /* [marca-fixa 24/12] conjurada: o ponto foi escolhido no comeco e quem conjura pode ter andado (effectRange do aCis = 1100 para castRange 600) */
  const dl = Math.max(.3, Math.min(1.5, d.area.delay || .8));
  difunde(c, { t: 'atk', id: A.id, k: 's', v: m.i | 0, f: r2(A.f), x: r2(x), z: r2(z), d: r2(dl) });
  if(d.area.cura){                                                           /* [clerigo] glifo de cura: pulsos em quem esta dentro (o proprio clerigo e os aliados); nao fere */
    const n = Math.max(1, Math.min(8, d.area.pulsos | 0 || 4)), iv = Math.max(.3, Math.min(3, +d.area.iv || 1)), R = (d.area.raio || 3) + .45;
    for(let k = 0; k < n; k++) setTimeout(() => { const t2 = agora(); for(const V of c.jog.values()){ if(V.morto || Math.hypot(V.x - x, V.z - z) > R) continue; if(aliadoDe(c, A, V, t2)) curaJog(c, A, V, d.area.cura, t2); } }, (dl + k * iv) * 1000);
    return;
  }
  if(d.area.solo){ setTimeout(() => { if(!A.morto) pocaVeneno(c, A, d, x, z); }, dl * 1000); return; }
  if(d.area.gruda){      /* [veneno] pega quem esta na marca quando ela cai (um = so o mais perto do centro) */
    setTimeout(() => { if(A.morto) return; const t2 = agora(), L = [...c.jog.values()].filter(V => V !== A && !V.morto && t2 >= V.imune && Math.hypot(V.x - x, V.z - z) <= (d.area.raio || 2) + .45 && podeFerir(c, A, V, t2)).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z));
      for(const V of d.area.um ? L.slice(0, 1) : L) continuo(V, d.sk, d.nat ? d.nat.poder : d.dmg, () => !V.morto && c.jog.get(V.id) === V, q => fere(c, A, V, 0, agora(), 0, { fixo: q, dot: 1, fx: fxDot(d.sk) }));
    }, dl * 1000); return;
  }
  /* [hits-cabal 23/11/2026] area.ticks = instantes (s depois do aviso) de cada golpe e area.peso = peso de cada um (o dano total d.dmg e repartido); sem ticks: 1 golpe, como sempre */
  const tk = Array.isArray(d.area.ticks) && d.area.ticks.length ? d.area.ticks.slice(0, 8) : [0], ps = Array.isArray(d.area.peso) ? d.area.peso : [], soma = tk.reduce((s, _, i) => s + (+ps[i] > 0 ? +ps[i] : 1), 0) || 1;
  tk.forEach((off, i) => setTimeout(() => {
    if(A.morto) return; const t2 = agora(), dm = Math.max(1, Math.round(d.dmg * ((+ps[i] > 0 ? +ps[i] : 1) / soma)));
    for(const V of c.jog.values()){ if(V === A || V.morto || t2 < V.imune || !podeFerir(c, A, V, t2)) continue; if(Math.hypot(V.x - x, V.z - z) <= (d.area.raio || 2) + .45) fere(c, A, V, dm, t2, 0, d.nat ? { nat: d.nat, frac: (+ps[i] > 0 ? +ps[i] : 1) / soma } : undefined); }
  }, (dl + Math.max(0, Math.min(2, +off || 0))) * 1000));
}
/* [clerigo] cura de jogador (curar quem esta em PvP - flag/karma - deixa o curador com flag, como no L2). Modo nativo: o valor ja vem pronto (curaL2); antigo: +1% por ponto de INT acima de 18 */
function curaJog(c, A, V, base, t, fx){
  if(!V || V.morto || !(base > 0)) return; const it = !NATIVO && A.pers ? (Prog.statsDe(A.pers).int | 0) : 18, q = Math.max(1, Math.round(base * (1 + Math.max(0, it - 18) / 100) * bSt(V, 'gainHp', t).mul));      /* [05/12/2026] Touch of Life +30% / Touch of Death -30% de cura recebida */
  const antes = V.hp; V.hp = Math.min(V.pmax, V.hp + q);
  if(V !== A && abertoAqui(c, V) && (temFlag(V, t) || temKarma(V)) && !temKarma(A)) A.flagAte = Math.max(A.flagAte || 0, t + FLAG_S);
  difunde(c, { t: 'cura', v: V.id, hp: V.hp, q: V.hp - antes, de: A.id, fx: fx || (A.arma === 'bishop' ? 'l2' : undefined) });      /* [classes-l2] visual da cura do L2 */
}
/* [clerigo] fase 2: skills de suporte. Alvo = aliado que o jogo mirou (m.al), se estiver perto; senao o proprio Clerigo. Ajudar quem esta em PvP flaga o Clerigo. */
const fatorInt = A => NATIVO ? 1 : 1 + Math.max(0, (A.pers ? (Prog.statsDe(A.pers).int | 0) : 18) - 18) / 100;      /* [L2] buff/escudo nao cresce com INT antigo */
/* [L2] cura igual ao aCis (handler Heal, tipo HEAL): poder da skill no nivel + raiz(mAtkMul x M.Atk); mAtkMul = 2 (4 com Blessed Spiritshot);
   mago com Spiritshot ganha + o MP de consumo da skill (mpConsume, sem o inicial). Skill antiga (sem L2) segue o campo cura do JSON. */
function curaL2(A, d, t){
  const nv = d.niveis || d.l2niv; if(!NATIVO || !d.l2 || !nv) return d.cura || 0;
  const L = (A.pers && A.pers.level) || A.lv || 1; let i = 0; nv.forEach((n, j) => { if(L >= n[0]) i = j; });      /* nivel da skill = o maior que o personagem ja alcancou (niveis = [nivel minimo, poder]) */
  const s = statusDe(A, t), ss = (A.ssUlt || 0) > 0, k = SKL2[d.l2id], mpc = k && k.mpc && k.mpc.length ? k.mpc[Math.min(i, k.mpc.length - 1)] | 0 : 0;
  return Math.round(nv[i][1] + (ss && s.mago ? mpc : 0) + Math.sqrt((ss && A.bss ? 4 : 2) * s.mAtk));      /* [soulshot 05/12] mAtkMul 4 com Blessed Spiritshot */
}
function ajudaFlag(c, A, V, t){ if(V !== A && abertoAqui(c, V) && (temFlag(V, t) || temKarma(V)) && !temKarma(A)) A.flagAte = Math.max(A.flagAte || 0, t + FLAG_S); }
const PET_SUP = new Set(['invoca', 'cubo', 'pet', 'apaga', 'trai', 'petdebuff']);
function suporteSkill(c, A, d, m, t){
  const S = d.suporte, aliado = V => V && !V.morto && aliadoDe(c, A, V, t);
  if(PET_SUP.has(S.tipo)){ const fz = Pets.suporte(c, A, d, m, t); if(fz){ A.cd[A.arma + (m.i | 0)] = 0; envia(A, { t: 'skfalha', i: m.i | 0, m: fz }); } return; }      /* [pets] invocar, cubic, cuidar do pet, Erase/Betray/Mass Gloom */
  if(S.tipo === 'revive'){                                                   /* [clerigo] fase 3: Ressurreicao (aliado caido na mira, canaliza `canal` s) */
    const V = c.jog.get(m.al | 0), caido = V && V !== A && (V.morto || V.hp <= 0);
    if(!caido || !aliadoDe(c, A, V, t) || Math.hypot(V.x - A.x, V.z - A.z) > (d.range || 10) + 1.5){ A.cd[A.arma + (m.i | 0)] = 0; envia(A, { t: 'sup', k: 'revfalha' }); return; }
    const x0 = A.x, z0 = A.z, canal = Math.max(.5, Math.min(4, +S.canal || 2));
    difunde(c, { t: 'atk', id: A.id, k: 's', v: m.i | 0, f: r2(A.f) }); difunde(c, { t: 'sup', k: 'revini', v: V.id, de: A.id, dur: canal });
    setTimeout(() => {
      const t2 = agora();
      if(A.morto || c.jog.get(A.id) !== A || Math.hypot(A.x - x0, A.z - z0) > 3){ difunde(c, { t: 'sup', k: 'revcancel', v: V.id, de: A.id }); return; }
      if(c.jog.get(V.id) !== V || !(V.morto || V.hp <= 0)) return;
      const levanta = () => { const t3 = agora(); V.resPed = null; if(c.jog.get(V.id) !== V || !(V.morto || V.hp <= 0)) return;
      V.morto = false; V.cargas = 0; limpaBuffs(V); V.hp = Math.max(1, Math.round(V.pmax * (S.vida || .3))); V.imune = t3 + (S.imune || 2); if(c.jog.get(A.id) === A) ajudaFlag(c, A, V, t3);
      difunde(c, { t: 'resp', id: V.id, x: r2(V.x), z: r2(V.z), hp: V.hp, pm: V.pmax, keep: 1 }); difunde(c, { t: 'sup', k: 'revive', v: V.id, de: A.id, hp: V.hp }); };
      if(V.isBot || !V.ws) return levanta();
      if(V.resPed && V.resPed.ate > t2){ envia(A, { t: 'chat', n: 'Sistema', m: 'Resurrection has already been proposed.', c: 's' }); return; }      /* RES_HAS_ALREADY_BEEN_PROPOSED */
      V.resPed = { ate: t2 + 300, levanta }; envia(V, { t: 'resreq', n: A.nome });      /* [morte-l2 25/12] como no L2 (Player.reviveRequest): quem caiu decide na janela */
    }, canal * 1000);
    return;
  }
  let V = c.jog.get(m.al | 0); if(!aliado(V) || Math.hypot(V.x - A.x, V.z - A.z) > (d.range || 12) + 1.5) V = A;
  difunde(c, { t: 'atk', id: A.id, k: 's', v: m.i | 0, f: r2(A.f) });
  if(S.tipo === 'escudo'){
    const max = Math.round(V.pmax * (S.parte || .25) * fatorInt(A)); V.escudo = { hp: max, max, ate: t + (S.dur || 10) }; ajudaFlag(c, A, V, t);
    difunde(c, { t: 'sup', k: 'escudo', v: V.id, de: A.id, hp: max, max, dur: S.dur || 10, n: S.placas || 8 });
  } else if(S.tipo === 'provoca'){                                              /* [classes-l2] Aggression / Aura of Hate do L2: os mobs passam a atacar o tank */
    const W = mundoDe(c); if(W){ if(S.um && typeof W.tauntUm === 'function') W.tauntUm(A, A.f, (S.raio || 18) + .5, t); else if(typeof W.taunt === 'function') W.taunt(A, (S.raio || 6) + .5, t); }
    difunde(c, { t: 'sup', k: 'provoca', de: A.id, x: r2(A.x), z: r2(A.z), fx: S.fx || undefined });
    if(S.eu && S.eu.st && poeBuff(A, { st: S.eu.st, ate: t + (S.eu.dur || 30), n: S.eu.nome || 'buff', id: d.l2id || 0 }, t)){ difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(A.x), z: r2(A.z), l: [A.id], dur: S.eu.dur || 30, atk: 0, def: 0, n: S.eu.nome || '', st: S.eu.st, id: d.l2id || undefined, g: S.eu.st.grupo ? S.eu.st.grupo[1] : undefined }); }      /* [05/12/2026] Vengeance: parado com P.Def/M.Def enormes */
  } else if(S.liga){                                                          /* [ligar 26/12/2026] skill de ligar e desligar (OP_TOGGLE do aCis): fica ate usar de novo, morrer ou sair */
    const st = nivelTab(d.stNiv, A) || S.st, g = st.grupo[1], ja = A.bL2 && A.bL2[g] && A.bL2[g].ate > t;
    if(ja){ delete A.bL2[g]; envia(A, { t: 'bfim', gs: [g] }); return; }
    if(st.hpGasta && A.hp <= st.hpGasta[1]){ envia(A, { t: 'skfalha', i: m.i | 0, m: 'hpcusto' }); return; }
    poeBuff(A, { st, ate: t + 86400, n: S.nome, id: d.l2id || 0, liga: 1 }, t); difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(A.x), z: r2(A.z), l: [A.id], dur: 86400, atk: 0, def: 0, n: S.nome, fx: S.fx || undefined, st, id: d.l2id || undefined, g });
  } else if(S.tipo === 'buffl2'){                                              /* [classes-l2] buff do L2 (Shield, Might...): soma com os outros buffs ativos; quem recebe segue o alvo da skill no L2 */
    const R = (S.raio || 12) + .45, L = [];
    const st = nivelTab(d.stNiv, A) || S.st || null; for(const W of c.jog.values()){ if(S.alvo === 'grupo' ? (!aliado(W) || (W !== A && !(A.party && W.party === A.party)) || Math.hypot(W.x - A.x, W.z - A.z) > R) : (S.alvo === 'eu' ? W !== A : W !== V)) continue; const on = (W.preceAte || 0) > t;
      if(st){ if(!poeBuff(W, { st, ate: t + (S.dur || 1200), n: S.nome || 'buff', id: d.l2id || 0 }, t)){ if(W === A) envia(A, { t: 'skfalha', i: m.i | 0, m: 'buffforte' }); continue; } if(st.invencivel) W.imune = Math.max(W.imune || 0, t + (S.dur || 10)); }      /* [humanos 04/12] stats do aCis; Sonic Barrier / Celestial Shield = invencivel */
      if(!(+S.atk || +S.def)){ ajudaFlag(c, A, W, t); L.push(W.id); continue; }      /* buff sem P.Atk/P.Def nao mexe na prece (antes um Detect Weakness de 10 min esticava o War Cry) */
           /* alvo 'um' (TARGET_ONE do L2) = o aliado da mira ou o proprio; 'grupo' (TARGET_PARTY) = grupo perto */ W.preceAtk = Math.max(on ? W.preceAtk || 0 : 0, +S.atk || 0); W.preceDef = Math.max(on ? W.preceDef || 0 : 0, +S.def || 0); W.preceAte = Math.max(on ? W.preceAte : 0, t + (S.dur || 1200)); ajudaFlag(c, A, W, t); L.push(W.id); }
    difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(A.x), z: r2(A.z), l: L, dur: S.dur || 1200, atk: +S.atk || 0, def: +S.def || 0, n: S.nome || '', fx: S.fx || undefined, st: st || undefined, id: d.l2id || undefined, g: st && st.grupo ? st.grupo[1] : undefined });
  } else if(S.tipo === 'debuff'){                                             /* [warlord 05/12] Howl: abaixa os status de jogador inimigo e mob em volta (debuff do aCis) */
    const R = (S.raio || 6) + .45, st = nivelTab(d.stNiv, A) || S.st, L = [], Lm = [];
    if(st){ const alvos = [], naMira = (x, z) => { const dist = Math.hypot(x - A.x, z - A.z); return !S.um || dist < 1.2 || Math.abs(angDif(Math.atan2(x - A.x, z - A.z), A.f)) <= .6 + Math.atan2(.45, Math.max(dist, .5)); };      /* [05/12/2026] TARGET_ONE (Hamstring, Touch of Death, Shield Slam): so o mais perto na mira */
      if(!S.so && !S.soMob) for(const W of c.jog.values()){ if(W === A || W.morto || !podeFerir(c, A, W, t) || Math.hypot(W.x - A.x, W.z - A.z) > R || !naMira(W.x, W.z)) continue; alvos.push([W, Math.hypot(W.x - A.x, W.z - A.z), 1]); }
      const Wm = mundoDe(c); if(Wm) for(const mo of mobsDoMundo(Wm)){ if(mo.morto || Math.hypot(mo.x - A.x, mo.z - A.z) > R + (mo.r || .5) || !naMira(mo.x, mo.z)) continue; if(S.so && ((SL2.dados().mobs[mo.tipo] || {}).raca || '') !== S.so) continue; alvos.push([mo, Math.hypot(mo.x - A.x, mo.z - A.z), 0]); }      /* Sanctuary: so morto-vivo */
      if(S.um) alvos.sort((a, b) => a[1] - b[1]).splice(1);
      for(const [W, , jog] of alvos){ if(!S.so_tira) poeBuff(W, { st, ate: t + (S.dur || 15), n: S.nome || 'debuff', id: d.l2id || 0, deb: 1 }, t); if(!jog){ if(st.confuso && (W.T.golpes || W.T.isMiniBoss || W.chefe)) delete W.bL2[S.nome]; Lm.push(W.id); if(Wm.acorda) Wm.acorda(A, W.id); continue; }      /* [24/12] maldicao chama o mob (aggro do aCis) e mostra o efeito nele; chefe nao fica confuso */
        L.push(W.id); W.pvpHitT = t; if(S.cc) ccJog(c, A, W, S.cc, t);      /* [24/12] Confusion em jogador: 2 s sem controle (regra DN) */
        if(S.tira && W.bL2){ const gs = []; for(const k in W.bL2){ const g = String(W.bL2[k].g || (W.bL2[k].st.grupo || [])[1] || k).toLowerCase(); if(!W.bL2[k].deb && S.tira.some(x => g.includes(x))){ delete W.bL2[k]; gs.push(k); } } if(gs.length) envia(W, { t: 'bfim', gs }); }      /* [humanos 05/12] Warrior Bane / Mage Bane: tira os buffs de velocidade */
        if(S.cancela && W.bL2){ const gs = []; for(const k in W.bL2){ if(gs.length >= S.cancela) break; if(!W.bL2[k].deb){ delete W.bL2[k]; gs.push(k); } } if(gs.length) envia(W, { t: 'bfim', gs }); } }      /* Touch of Death: tira ate 5 buffs (Cancel do aCis) */
      if(S.um && !alvos.length){ A.cd[A.arma + (m.i | 0)] = 0; envia(A, { t: 'skfalha', i: m.i | 0, m: 'alvo' }); return; } }
    difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(A.x), z: r2(A.z), l: L, dur: S.dur || 15, atk: 0, def: 0, n: S.nome || '', fx: S.fx || undefined, st: st || undefined, id: d.l2id || undefined, g: st && st.grupo ? st.grupo[1] : undefined, deb: 1, mb: Lm.length ? Lm.slice(0, 20) : undefined });
  } else if(S.tipo === 'cppct'){                                               /* [warlord 05/12] Wrath (CPDAMPERCENT do aCis): tira % do CP atual de quem esta perto (mob nao tem CP) */
    const R = (S.raio || 3.6) + .45, pct = nivelTab(d.pctNiv, A) || S.pct || 0;
    for(const W of c.jog.values()){ if(W === A || W.morto || !podeFerir(c, A, W, t) || Math.hypot(W.x - A.x, W.z - A.z) > R) continue; cpIni(W); const q = Math.floor((W.cp || 0) * pct / 100); if(q <= 0) continue; W.cp -= q; W.pvpHitT = t;
      envia(W, { t: 'mp', v: Math.floor(W.mp || 0), max: W.mpMax, cp: Math.floor(W.cp), cpm: W.cpMax }); difunde(c, { t: 'cpdan', v: W.id, d: q }); }
    difunde(c, { t: 'sup', k: 'provoca', de: A.id, x: r2(A.x), z: r2(A.z), fx: S.fx || undefined });
  } else if(S.tipo === 'curapct'){                                             /* [humanos 04/12] Battle Roar (HEAL_PERCENT do aCis): cura % da vida maxima de quem lanca */
    const vm = EF2.vidaMax(d.l2id, d.l2niv, (A.pers && A.pers.level) || A.lv || 1); if(vm){ const Lv = []; for(const W of c.jog.values()){ if(W !== A && (S.alvo !== 'grupo' || !aliado(W) || !(A.party && W.party === A.party) || Math.hypot(W.x - A.x, W.z - A.z) > (S.raio || 30) + .45)) continue; if(poeBuff(W, { st: vm.st, ate: t + vm.dur, n: d.name || 'buff', id: d.l2id }, t)) Lv.push(W.id); }
      if(Lv.length) difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(A.x), z: r2(A.z), l: Lv, dur: vm.dur, atk: 0, def: 0, n: d.name || '', st: vm.st, id: d.l2id, g: 'max_hp_up' }); }      /* [26/12/2026] Battle Roar e Body of Avatar tambem aumentam a vida maxima, como no aCis */
    if(S.alvo === 'grupo'){ const R = (S.raio || 30) + .45; for(const W of c.jog.values()){ if(!aliado(W) || (W !== A && !(A.party && W.party === A.party)) || Math.hypot(W.x - A.x, W.z - A.z) > R) continue; curaJog(c, A, W, Math.round(W.pmax * (nivelTab(d.l2niv, A) || S.pct || 0) / 100), t, S.fx); if(S.st) poeBuff(W, { st: S.st, ate: t + (S.dur || 120), n: S.nome || 'buff', id: d.l2id || 0 }, t); } return; }      /* [humanos 05/12] Benediction / Body of Avatar: o grupo em volta */
    const Vc = S.alvo === 'um' ? V : A; curaJog(c, A, Vc, Math.round(Vc.pmax * (nivelTab(d.l2niv, A) || S.pct || 0) / 100), t, S.fx);
    if(S.st){ poeBuff(Vc, { st: S.st, ate: t + (S.dur || 120), n: S.nome || 'buff', id: d.l2id || 0 }, t); difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(A.x), z: r2(A.z), l: [Vc.id], dur: S.dur || 120, atk: 0, def: 0, n: S.nome || '', st: S.st, id: d.l2id || undefined, g: S.st.grupo ? S.st.grupo[1] : undefined }); }      /* [05/12/2026] Touch of Life: cura continua + cura recebida */
  } else if(S.tipo === 'negar'){                                               /* [05/12/2026] Remedy: tira sangramento (NEGATE BLEED do aCis); [humanos 05/12] Cure Poison / Purify no aliado da mira */
    const Wn = S.alvo === 'um' ? V : A, gs = []; if((S.grupos || []).includes('poison')) for(const p of c.pocas || []) p.livres.add(Wn.id);      /* [area-veneno] curado: as areas que ja estao no chao nao pegam mais nele */
    if(Wn.dots) for(const g of S.grupos || []) if(Wn.dots[g]){ clearInterval(Wn.dots[g]); delete Wn.dots[g]; } if(Wn.bL2) for(const k in Wn.bL2) if((S.grupos || []).some(g => String(Wn.bL2[k].g || (Wn.bL2[k].st.grupo || [])[1] || k).toLowerCase().includes(g))){ delete Wn.bL2[k]; gs.push(k); } if(gs.length) envia(Wn, { t: 'bfim', gs });
    if(S.solta) difunde(c, { t: 'cc', k: 'solta', v: Wn.id });      /* Escape Shackle / Purify: sai do prender/paralisia na hora */
    difunde(c, { t: 'sup', k: 'carga', de: A.id, x: r2(A.x), z: r2(A.z), fx: S.fx || undefined });
  } else if(S.tipo === 'corpo'){                                               /* [05/12/2026] Life Scavenge: suga vida de um mob morto perto (TARGET_CORPSE_MOB); cada corpo serve uma vez */
    const mo = A.corpoAlvo; A.corpoAlvo = null; if(!mo) return;
    mo.sugado = true; mo.mT = t - 99; drena(c, A, mo.x, mo.z, nivelTab(d.curaNiv, A), d.l2id, mo.id);      /* vida fixa do nivel (absorbAbs); o corpo some na hora */
  } else if(S.tipo === 'cpcura'){                                              /* [05/12/2026] Braveheart: devolve CP (COMBATPOINTHEAL) */
    cpIni(A); A.cp = Math.min(A.cpMax || 0, (A.cp || 0) + (S.cp || 0)); envia(A, { t: 'mp', v: Math.floor(A.mp || 0), max: A.mpMax, cp: Math.floor(A.cp), cpm: A.cpMax });
    difunde(c, { t: 'sup', k: 'carga', de: A.id, x: r2(A.x), z: r2(A.z), fx: S.fx || undefined });
  } else if(S.tipo === 'recarga'){                                             /* [elfos 05/12/2026] Recharge / Mass Recharge (MANARECHARGE do aCis): devolve MP; Recharge so no aliado da mira (nunca em si, como no L2) */
    const q = Math.max(0, Math.round(nivelTab(d.l2niv, A) || 0)), dar = W => { if(!W.mpMax) return; W.mp = Math.min(W.mpMax, (W.mp || 0) + q + bSt(W, 'gainMp', t).add); envia(W, { t: 'mp', v: Math.floor(W.mp), max: W.mpMax }); ajudaFlag(c, A, W, t); };
    if(S.alvo === 'grupo'){ const R = (S.raio || 27) + .45; for(const W of c.jog.values()){ if(!aliado(W) || (W !== A && !(A.party && W.party === A.party)) || Math.hypot(W.x - A.x, W.z - A.z) > R) continue; dar(W); } }
    else { if(V === A){ A.cd[A.arma + (m.i | 0)] = 0; envia(A, { t: 'skfalha', i: m.i | 0, m: 'alvo' }); return; } dar(V); }
    difunde(c, { t: 'sup', k: 'carga', de: A.id, x: r2(A.x), z: r2(A.z), fx: S.fx || undefined });
  } else if(S.tipo === 'forca'){                                               /* [05/12/2026] Battle Force: forca para um membro do grupo (TARGET_PARTY_OTHER): P.Atk x1,10 por 15 s, ate 3 */
    if(V === A || !A.party || V.party !== A.party){ A.cd[A.arma + (m.i | 0)] = 0; envia(A, { t: 'skfalha', i: m.i | 0, m: 'grupo' }); return; }
    V.forcaN = (V.forcaAte || 0) > t ? Math.min(S.max || 3, (V.forcaN || 0) + 1) : 1; V.forcaAte = t + (S.dur || 15);
    if(S.st) poeBuff(V, { st: S.st, ate: t + (S.dur || 15), n: S.nome || 'Battle Force', id: d.l2id || 0 }, t); ajudaFlag(c, A, V, t);
    difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(A.x), z: r2(A.z), l: [V.id], dur: S.dur || 15, atk: 0, def: 0, n: (S.nome || 'Battle Force') + ' ' + V.forcaN, st: S.st || undefined, id: d.l2id || undefined, g: S.st && S.st.grupo ? S.st.grupo[1] : undefined });
  } else if(S.tipo === 'simbolo'){                                             /* [05/12/2026] Symbol of Energy/Honor/Defense: marca no chao; a cada 5 s o grupo dentro do raio ganha o efeito (Signet do aCis) */
    const x0 = A.x, z0 = A.z, R = (S.raio || 5.4) + .45, tk = Math.max(1, S.tick || 5), N = Math.max(1, Math.min(60, S.n || 24));
    difunde(c, { t: 'sup', k: 'simbolo', de: A.id, x: r2(x0), z: r2(z0), r: R, dur: tk * N, fx: S.fx || undefined });
    let n = 0; const vez = () => { const t2 = agora(), L2 = []; if(c.jog.get(A.id) !== A) { clearInterval(iv); return; }
      for(const W of c.jog.values()){ if(W.morto || !aliado(W) || (W !== A && !(A.party && W.party === A.party)) || Math.hypot(W.x - x0, W.z - z0) > R) continue; if(S.st) poeBuff(W, { st: S.st, ate: t2 + tk + 1, n: S.nome || 'simbolo', id: d.l2id || 0 }, t2); L2.push(W.id); }
      if(L2.length) difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(x0), z: r2(z0), l: L2, dur: tk + 1, atk: 0, def: 0, n: S.nome || '', st: S.st || undefined, id: d.l2id || undefined, g: S.st && S.st.grupo ? S.st.grupo[1] : undefined, mudo: 1 });
      if(++n >= N) clearInterval(iv); };
    const iv = setInterval(vez, tk * 1000); vez();
  } else if(S.tipo === 'carga'){ difunde(c, { t: 'sup', k: 'carga', de: A.id, x: r2(A.x), z: r2(A.z), fx: S.fx || undefined });      /* Sonic Focus: a carga ja foi somada em usaCarga */
  } else if(S.tipo === 'cura' || S.tipo === 'curagrupo'){      /* [26/12/2026] Greater Heal e outras: depois da cura, mais um pouco por segundo durante 15 s (HealOverTime do aCis) */
    const hot = (EF2.de(d.l2id) || {}).hot, dar = W => { curaJog(c, A, W, curaL2(A, d, t), t, S.fx); if(!hot) return; const v = hot.v[Math.min(EF2.nivel(d.l2id, (A.pers && A.pers.level) || A.lv || 1), hot.v.length - 1)], st = { hpTempo: ['set', [v * 3 / hot.cada, 0, 3]], grupo: ['set', hot.g], ordem: ['set', v] }; if(poeBuff(W, { st, ate: t + hot.n * hot.cada + .2, n: d.name || S.nome || '', id: d.l2id }, t)) difunde(c, { t: 'sup', k: 'buffl2', de: A.id, x: r2(W.x), z: r2(W.z), l: [W.id], dur: hot.n * hot.cada, atk: 0, def: 0, n: S.nome || '', st, id: d.l2id, g: hot.g, mudo: 1 }); };
    if(S.tipo === 'cura') return dar(S.alvo === 'eu' ? A : V); const R = (S.raio || 30) + .45; for(const W of c.jog.values()){ if(!aliado(W) || (W !== A && !(A.party && W.party === A.party)) || Math.hypot(W.x - A.x, W.z - A.z) > R) continue; dar(W); }
  } else if(S.tipo === 'cura'){                                                /* [classes-l2] Heal do L2: cura o aliado da mira (ou o proprio) */
    curaJog(c, A, S.alvo === 'eu' ? A : V, curaL2(A, d, t), t, S.fx);
  } else if(S.tipo === 'curagrupo'){                                           /* [classes-l2] TARGET_PARTY do L2 (Group Heal): cura quem lanca + os membros do GRUPO ate o raio (skillRadius) em volta dele; sem grupo, so ele */
    const R = (S.raio || 30) + .45; for(const W of c.jog.values()){ if(!aliado(W) || (W !== A && !(A.party && W.party === A.party)) || Math.hypot(W.x - A.x, W.z - A.z) > R) continue; curaJog(c, A, W, curaL2(A, d, t), t, S.fx); }
  } else if(S.tipo === 'purifica'){
    V.ccAte = t + (S.imune || 2); ajudaFlag(c, A, V, t);
    difunde(c, { t: 'sup', k: 'purifica', v: V.id, de: A.id, dur: S.imune || 2 });
  } else if(S.tipo === 'prece' || S.tipo === 'grito' || S.tipo === 'modo'){                                    /* [guerreiro] Grito de Guerra: mesmo buff em area da Prece, com o proprio visual (k: 'grito') */
    const R = (S.raio || 5) + .45, L = [];
    for(const W of c.jog.values()){ if(!aliado(W) || Math.hypot(W.x - A.x, W.z - A.z) > R || (S.tipo === 'modo' && W !== A)) continue; W.preceAte = t + (S.dur || 20); W.preceAtk = (S.atk || .15) * fatorInt(A); W.preceDef = (S.def || .15) * fatorInt(A); ajudaFlag(c, A, W, t); L.push(W.id); }
    difunde(c, { t: 'sup', k: S.tipo === 'prece' ? 'prece' : S.tipo, de: A.id, x: r2(A.x), z: r2(A.z), l: L, dur: S.dur || 20, atk: S.atk || .15, def: S.def || .15 });
  }
  /* ---- [humanos 05/12/2026] mecanicas do aCis que faltavam para fechar os humanos ---- */
  else if(S.tipo === 'limpa'){                                                 /* Cleanse / Purification Field (CANCEL_DEBUFF): tira os debuffs do aliado da mira (ou do grupo em volta) */
    const R = (S.raio || 12) + .45, alvos = S.alvo === 'grupo' ? [...c.jog.values()].filter(W => aliado(W) && (W === A || (A.party && W.party === A.party)) && Math.hypot(W.x - A.x, W.z - A.z) <= R) : [V];
    for(const W of alvos){ const gs = []; if(W.bL2) for(const k in W.bL2) if(W.bL2[k].deb){ delete W.bL2[k]; gs.push(k); } if(gs.length) envia(W, { t: 'bfim', gs }); W.ccAte = Math.max(W.ccAte || 0, t + .3); ajudaFlag(c, A, W, t); }
    difunde(c, { t: 'sup', k: 'carga', de: A.id, x: r2(V.x), z: r2(V.z), fx: S.fx || undefined });
  } else if(S.tipo === 'mpdano'){                                              /* Mana Burn / Mana Storm (MANADAM): queima MP do jogador inimigo na mira (ou em volta) */
    const R = (S.raio || 12) + .45, poder = nivelTab(d.l2niv, A) || S.poder || 0, L = [];
    for(const W of c.jog.values()){ if(W === A || W.morto || !podeFerir(c, A, W, t) || Math.hypot(W.x - A.x, W.z - A.z) > R) continue; if(S.um && Math.abs(angDif(Math.atan2(W.x - A.x, W.z - A.z), A.f)) > .6) continue; L.push([W, Math.hypot(W.x - A.x, W.z - A.z)]); }
    if(S.um) L.sort((a, b) => a[1] - b[1]).splice(1);
    for(const [W] of L){ W.mp = Math.max(0, (W.mp || 0) - poder); W.pvpHitT = t; envia(W, { t: 'mp', v: Math.floor(W.mp), max: W.mpMax }); }
    difunde(c, { t: 'sup', k: 'provoca', de: A.id, x: r2(A.x), z: r2(A.z), fx: S.fx || undefined });
  } else if(S.tipo === 'mpcura'){                                              /* Body to Mind (MANAHEAL): troca vida por MP (o hpConsume ja foi pago) */
    A.mp = Math.min(A.mpMax || 0, (A.mp || 0) + (nivelTab(d.l2niv, A) || S.poder || 0)); envia(A, { t: 'mp', v: Math.floor(A.mp), max: A.mpMax });
    difunde(c, { t: 'sup', k: 'carga', de: A.id, x: r2(A.x), z: r2(A.z), fx: S.fx || undefined });
  } else if(S.tipo === 'volta'){                                               /* Return (RECALL): volta para a cidade, como o Scroll of Escape */
    voltaDion(c, A);
  } else if(S.tipo === 'calma'){                                               /* Peace / Veil / Trick / Bluff / Forget / Requiem (AGGREMOVE / AGGREDUCE_CHAR): os mobs esquecem voce */
    const W = mundoDe(c), Lm = [], n = W && typeof W.calma === 'function' ? W.calma(A, (S.raio || 6) + .5, t, S.um ? A.f : null, S.tudo, Lm) : 0;
    if(S.um && !n){ A.cd[A.arma + (m.i | 0)] = 0; envia(A, { t: 'skfalha', i: m.i | 0, m: 'alvo' }); return; }
    difunde(c, { t: 'sup', k: 'carga', de: A.id, x: r2(A.x), z: r2(A.z), fx: S.fx || undefined, mb: Lm.slice(0, 12) });      /* [24/12] mb = mobs que esqueceram: o efeito nativo sai neles */
  } else if(S.tipo === 'equilibra'){                                           /* Balance Life (BALANCE_LIFE): a vida do grupo em volta vira a media de todos */
    const R = (S.raio || 30) + .45, L = [...c.jog.values()].filter(W => aliado(W) && (W === A || (A.party && W.party === A.party)) && Math.hypot(W.x - A.x, W.z - A.z) <= R);
    const pc = L.reduce((s, W) => s + W.hp / Math.max(1, W.pmax), 0) / Math.max(1, L.length);
    for(const W of L){ W.hp = Math.max(1, Math.round(W.pmax * pc)); difunde(c, { t: 'cura', v: W.id, hp: W.hp }); }
  } else if(S.tipo === 'chama'){                                               /* Summon Friend (SUMMON_FRIEND): traz o membro do grupo da mira para perto */
    if(V === A || !A.party || V.party !== A.party){ A.cd[A.arma + (m.i | 0)] = 0; envia(A, { t: 'skfalha', i: m.i | 0, m: 'grupo' }); return; }
    V.x = A.x + Math.sin(A.f) * 1.5; V.z = A.z + Math.cos(A.f) * 1.5; difunde(c, { t: 'resp', id: V.id, x: r2(V.x), z: r2(V.z), hp: V.hp, pm: V.pmax, keep: 1 });
  }
}
/* [skills-l2] 28/11/2026 (dono): skill do L2 com o poder do nivel que o personagem tem (niveis = [[nivel do personagem, poder]] do aCis) */
/* [humanos 04/12/2026] CARGAS da espada, como no aCis (Player._charges): Sonic Focus/Sonic Rage somam ate o maximo do nivel da skill, as Sonic gastam,
   o dano das CHARGEDAM sai x (0,8 + 0,2 x cargas que havia antes do golpe). Zeram ao morrer e 10 min depois da ultima mudanca (restartChargeTask). */
function cargasDe(A, t){ if((A.cargas || 0) > 0 && t - (A.cargasT || 0) > 600){ A.cargas = 0; envia(A, { t: 'cargas', n: 0 }); } return A.cargas || 0; }
function maxCargas(cg, A){ if(!cg.max) return 0; const L = (A.pers && A.pers.level) || A.lv || 1; let m = cg.max[0][1]; for(const n of cg.max) if(L >= n[0]) m = n[1]; return m; }
function cargaFalha(A, cg, t){ const n = cargasDe(A, t); if(cg.ganha) return n >= maxCargas(cg, A) ? 'cheia' : ''; return n < Math.max(cg.exige, cg.gasta) ? 'cargas' : ''; }
function usaCarga(A, s, t){ const cg = s.cg, n = cargasDe(A, t); A.cargas = cg.ganha ? Math.min(maxCargas(cg, A), n + cg.ganha) : Math.max(0, n - cg.gasta); A.cargasT = t; envia(A, { t: 'cargas', n: A.cargas, max: cg.ganha ? maxCargas(cg, A) : undefined }); return s.l2tipo === 'CHARGEDAM' ? .8 + .2 * n : 1; }
/* [humanos 04/12/2026] BUFFS do L2 com os stats do aCis (Haste, Sonic Move, Duelist Spirit, Detect Weakness...): W.bL2[nome] = { st: {stat: [mul|add, valor]}, ate } */
/* [buffs 05/12/2026] os buffs entram nos STATUS (como no aCis: mul primeiro, depois add) e a formula do L2 faz o resto: PvP, PvE e o golpe do mob em voce.
   Grupo do aCis (stackType): no mesmo grupo fica so o de ordem maior (Might de Bishop x Greater Might); grupos diferentes somam (War Cry + Might). */
const ST_DE = { rShld: 'shR', sDef: 'shD', shieldDefAngle: 'shA', cAtkAdd: 'cAtkAdd', mCritRate: 'mCrit', maxHp: 'hpMax', maxMp: 'mpMax', pAtkRange: 'alcArco', pAtk: 'pAtk', pDef: 'pDef', mAtk: 'mAtk', mDef: 'mDef', accCombat: 'acc', rEvas: 'eva', pAtkSpd: 'atkSpd', runSpd: 'runSpd', mAtkSpd: 'castSpd', cAtk: 'cAtk', maxCp: 'cpMax', regCp: 'cpReg', regMp: 'mpReg', mReuse: 'mReuse', pReuse: 'pReuse' };
function comBuffs(J, s, t){
  if(J.pers || J.arma){ const lv = (J.pers && J.pers.level) || J.lv || 1, pv = J.pmax ? 100 * (J.hp || 0) / J.pmax : 100, cond = opsPassivas((J.pers && J.pers.classe) || J.arma, J.isBot ? null : J.pers, lv).filter(o => o[3] && pv <= o[3]); if(cond.length) s = aplicaOps(s, cond); }      /* Final Frenzy / Final Fortress: so com a vida baixa */
  if(!J.bL2) return s; let o = null, arma; const ops = [];
  for(const k in J.bL2){ const b = J.bL2[k]; if(b.ate <= t){ delete J.bL2[k]; continue; } for(const st in b.st){ const v = b.st[st]; if(!(st in ST_DE) && st !== 'rCrit') continue;
    if(v[2]){ if(arma === undefined) arma = J.pers && !J.isBot ? Inv.armaTipo(J.pers) : null; if(!arma || !v[2].includes(arma)) continue; }      /* <using kind> do aCis: Rapid Shot so com arco, Angelic Icon critico so com espada/lanca */
    ops.push([st, v[0], v[1]]); } }
  if(!ops.length) return s; o = Object.assign({}, s); o.cAtk = s.cAtk || 1; o.mCrit = s.mCrit || 1;      /* Wild Magic e Siren's Dance: critico magico */
  let kc = 1; for(const [st, op, v] of ops) if(op === 'bmul' && st === 'rCrit') kc += v; if(kc !== 1) o.rCrit = (o.rCrit || 0) * kc;      /* [buffs 24/12] Focus, Song of Hunter: basemul do aCis (soma uma parte do critico de base) */
  for(const [st, op, v] of ops) if(op === 'mul'){ const c = ST_DE[st]; if(c) o[c] = (o[c] || 0) * v; }
  for(const [st, op, v] of ops) if(op === 'add'){ if(st === 'rCrit') o.rCrit = (o.rCrit || 0) + v / 10; else { const c = ST_DE[st]; if(c) o[c] = (o[c] || 0) + v; } }      /* rCrit do aCis e x10 do da arma */
  return o;
}
function mobsDoMundo(W){ return W.subs ? W.subs.flatMap(s => [...s.mobs.values()]) : (W.mobs ? [...W.mobs.values()] : []); }
/* [passivas 05/12/2026] passivas do L2 (Weapon/Armor/Polearm Mastery, Boost HP...): somadas nos status de base (mul e depois add), com a arma e a armadura que cada uma pede.
   As que dependem da vida (Final Frenzy: vida ate 30%) entram na hora, em comBuffs. */
const ST_PAS = { rShld: 'shR', sDef: 'shD', shieldDefAngle: 'shA', maxLoad: 'carga', maxCp: 'cpMax', regCp: 'cpReg', cAtkAdd: 'cAtkAdd', pAtkRange: 'alcArco', regHp: 'hpRegA', pAtk: 'pAtk', pDef: 'pDef', mAtk: 'mAtk', mDef: 'mDef', maxHp: 'hpMax', maxMp: 'mpMax', regMp: 'mpReg', rEvas: 'eva', accCombat: 'acc', rCrit: 'rCrit', cAtk: 'cAtk', pAtkSpd: 'atkSpd', runSpd: 'runSpd', mAtkSpd: 'castSpd', atkCountMax: 'atkCount', mReuse: 'mReuse', pReuse: 'pReuse' };
function opsPassivas(classe, pers, lv, soltos){      /* soltos = os que nao sao da ficha (resistencias, Skill Mastery, gainMp...): bSt os le */
  const P = PASSIVAS[classe] || [], arma = pers ? Inv.armaTipo(pers) : '', arm = pers ? Inv.armaduraTipo(pers) : '', ops = [];
  for(const p of P){ let n = null; for(const x of p.niveis) if(lv >= x[0]) n = x; if(!n) continue;
    for(const [st, op, v, k, hp] of n[2]){ if((st in ST_PAS) === !!soltos) continue; if(k && k[0] === '!'){ if(!pers || k.includes(arm)) continue; } else if(k && !k.includes(arma) && !k.includes(arm)) continue;      /* '!' = <not>: mago sem robe perde velocidade */ ops.push([st, op, v, hp || 0]); } }
  if(pers && !soltos) for(const o of SC.ops(pers)) if(o[0] in ST_PAS) ops.push(o);      /* [sa 26/12/2026] passiva do SA da arma na mao */
  return ops;
}
function aplicaOps(s, ops){
  if(!ops.length) return s; const o = Object.assign({}, s); o.cAtk = s.cAtk || 1;
  { let kc = 1; for(const [st, op, v] of ops) if(op === 'bmul' && st === 'rCrit') kc += v; if(kc !== 1) o.rCrit = (o.rCrit || 0) * kc; }      /* Critical Chance: basemul do aCis */
  for(const [st, op, v] of ops) if(op === 'mul'){ const c = ST_PAS[st]; if(c) o[c] = (o[c] || 0) * v; }
  for(const [st, op, v] of ops) if(op === 'add'){ const c = ST_PAS[st]; if(!c) continue; o[c] = (o[c] || 0) + (st === 'rCrit' ? v / 10 : v); }      /* rCrit do aCis e x10 do da arma */
  if(o.hpMax) o.hpMax = Math.round(o.hpMax); if(o.cpMax) o.cpMax = Math.round(o.cpMax); if(o.carga) o.carga = Math.floor(o.carga); if(o.mpMax) o.mpMax = Math.round(o.mpMax); return o;
}
function comPassivas(s, classe, pers, lv){ const cj = s._ops || [], o = aplicaOps(s, opsPassivas(classe, pers, lv).filter(o => !o[3]).concat(cj.filter(q => q[0] in ST_PAS))), r = o === s ? Object.assign({}, s) : o; r._soltos = cj.filter(q => !(q[0] in ST_PAS)).concat(opsPassivas(classe, pers, lv, 1)); return r; }      /* [26/12/2026] _ops = bonus do set completo */
function reflete(V, t, perto){ let r = 0; if(perto && V._st && V._st._soltos) for(const o of V._st._soltos) if(o[0] === 'reflectDam') r += o[2]; if(V.bL2) for(const k in V.bL2){ const b = V.bL2[k]; if(b.ate > t && b.st.reflectDam && (perto || b.id === 86)) r += b.st.reflectDam[1]; } return r; }      /* [24/12] Blazing/Freezing Skin (aCis): so o golpe comum de perto volta; o Reflect Damage do Ikarus (86) devolve tudo */
function usaFenix(W, t){ if(!W.bL2) return false; for(const k in W.bL2){ const b = W.bL2[k]; if(b.ate > t && b.st.fenix){ delete W.bL2[k]; if(W.pers && !W.isBot) envia(W, { t: 'bfim', gs: [k] }); return true; } } return false; }
function quebraBuffs(W){ if(!W.bL2) return; let m = false; for(const k in W.bL2) if(W.bL2[k].st.quebraDano){ delete W.bL2[k]; m = true; } if(m) envia(W, { t: 'bfim', q: 1 }); }      /* Invocation: sai ao levar dano (removedOnDamage) */
function poeBuff(W, b, t){      /* guarda o buff no grupo do aCis; devolve false se ja ha um mais forte no grupo */
  const g = b.st.grupo ? b.st.grupo[1] : b.n, o = (b.st.ordem && b.st.ordem[1]) || 0; W.bL2 = W.bL2 || {}; const ja = W.bL2[g];
  if(ja && ja.ate > t && (ja.ord || 0) > o) return false; W.bL2[g] = Object.assign(b, { ord: o, g }); if((b.st.maxHp || b.st.maxMp) && W.pers && !W.isBot) vidaBuff(W, b.ate - t); return true; }
/* [26/12/2026] vida/MP maximos de bencao (Blessed Body, Song of Vitality, Battle Roar, Body of Avatar...): o jogo recebe na hora que entra e quando acaba */
const JOG_DE = new WeakMap(); function limpaBuffs(W){ const tem = Object.values(W.bL2 || {}).some(b => b.st && (b.st.maxHp || b.st.maxMp)); W.bL2 = null; if(tem && W.pers && !W.isBot) vidaBuff(W, 1e9); } function vidaBuff(W, s){ JOG_DE.set(W.pers, W); const f = () => { if(W.pers && JOG_DE.get(W.pers) === W){ W._st = null; enviaProg(W); mpIni(W); envia(W, { t: 'mp', v: Math.floor(W.mp || 0), max: W.mpMax, cp: Math.floor(W.cp || 0), cpm: W.cpMax }); } }; setImmediate(f); if(s < 86400) setTimeout(f, s * 1000 + 150); }
/* [26/12/2026] lado do golpe no alvo (aCis isBehind / isInFrontOf, 60 graus): Focus Power, Focus Death e Focus Chance valem mais por tras e menos de frente */
function ladoDe(A, V){ const d = Math.abs(angDif(Math.atan2(A.x - V.x, A.z - V.z), V.f || 0)); return d <= 1.0472 ? 'f' : d >= 2.0944 ? 't' : 'l'; }
function comLado(A, V, s, t, blow){ if(!A.bL2) return s; const p = bSt(A, 'cAtkPos', t).mul, fc = bSt(A, 'focoLado', t).add; if(p === 1 && !fc) return s; const l = ladoDe(A, V), o = Object.assign({}, s);
  if(p !== 1){ const q = l === 't' ? p : l === 'f' ? .7 : p < 1.7 ? 1.3 : 1; o.cAtk = (o.cAtk || 1) * (blow ? (q - 1) / 2 + 1 : q); } if(fc) o.rCrit += (o.critB || o.rCrit) * (l === 't' ? .6 : l === 'f' ? -.3 : .3); return o; }
function bSt(W, stat, t){ let mul = 1, add = 0; if(!W) return { mul, add }; if(W._st && W._st._soltos) for(const o of W._st._soltos) if(o[0] === stat){ if(o[1] === 'mul') mul *= o[2]; else add += o[2]; } if(!W.bL2) return { mul, add }; for(const k in W.bL2){ const b = W.bL2[k]; if(b.ate <= t){ delete W.bL2[k]; continue; } const v = b.st[stat]; if(!v) continue; if(v[0] === 'mul') mul *= v[1]; else add += v[1]; } return { mul, add }; }
/* [elementos 24/12/2026] Formulas.calcElemental do aCis. MAGIA com elemento: 1 + poder do elemento / 1000 - (1 - resistencia); golpe FISICO: soma o poder do elemento (Holy Weapon = +20).
   Resistencia: addMul (Resist Fire 15 -> x0,85) e subDiv (Surrender To Fire 30 -> / 0,7), ja prontos em st.<elemento>Res como 'mul'. 1 vento, 2 fogo, 3 agua, 4 terra, 5 sagrado, 6 trevas */
const ELEM = ['', 'wind', 'fire', 'water', 'earth', 'holy', 'dark'];
function elemMag(A, V, el, t){ if(!ELEM[el]) return 1; return Math.max(0, bSt(A, ELEM[el] + 'Power', t).add / 1000 + bSt(V, ELEM[el] + 'Res', t).mul); }
function elemFis(A, V, t){ if(!A || !A.bL2) return 0; let d = 0; for(let i = 1; i < 7; i++){ const p = bSt(A, ELEM[i] + 'Power', t).add; if(p > 0) d += Math.max(0, p - p * bSt(V, ELEM[i] + 'Res', t).mul / 100); } return d; }
function nivelTab(tab, A){ if(!tab) return null; const L = (A.pers && A.pers.level) || A.lv || 1; let r = tab[0][1]; for(const n of tab) if(L >= n[0]) r = n[1]; return r; }
const RACA_L2 = { beasts: 'monsters', mcreatures: 'magicCreature' };      /* nome da raca no mob -> nome no bonus da skill (Detect Monster Weakness, Eye of Slayer) */
function racaMul(J, mo, t){ const r = (SL2.dados().mobs[mo.tipo] || {}).raca; return r ? 1 + bSt(J, 'pAtk-' + (RACA_L2[r] || r), t).add / 100 : 1; }      /* aCis Formulas: raceMul = 1 + (pAtk-<raca> - resist) / 100 */
function armaFalha(A, s){ if(!s.armas || A.isBot || !A.pers) return ''; if(s.armas.every(a => a === 'SHIELD')) return Inv.temEscudo(A.pers) ? '' : 'escudo'; const tp = Inv.armaTipo(A.pers); return tp && s.armas.includes(tp) ? '' : 'arma'; }      /* sem arma do tipo que a skill pede no aCis (weaponsAllowed): nao sai */
function poderL2(s, A){ if(!s.niveis) return s.dmg; const L = (A.pers && A.pers.level) || A.lv || 1; let p = s.niveis[0][1]; for(const n of s.niveis) if(L >= n[0]) p = n[1]; const hp = 1.7165 - Math.min(1, (A.hp || 0) / Math.max(1, A.pmax || A.hp || 1)); if(s.l2tipo === 'FATAL') p += p * Math.pow(hp, 3.5) * .577; else if(s.l2tipo === 'DEATHLINK') p *= hp * hp * .577; return p; }      /* Fatal Counter e Curse Death Link: quanto menos vida, mais forte (L2Skill.getPower do aCis) */
/* [soulshot-grau 30/12/2026] quem esta perto ve o tiro dos outros, como no L2: k 'm' = brilho na mao de quem atira, 'a' = efeito no alvo (so ataque padrao com Soulshot; magia e skill nao tem). So visual */
function ssVe(J, o){ const c = J.canalRef; if(!c || !c.jog) return; const s = JSON.stringify(Object.assign({ t: 'ssfx', a: J.id }, o)); for(const V of c.jog.values()) if(V !== J && !V.isBot && V.ws && V.ws.readyState === 1 && Math.abs(V.x - J.x) < 34 && Math.abs(V.z - J.z) < 34) V.ws.send(s); }
function tiro(J){ if(!J) return 0; if(J.isBot) return (J.en || 0) >= 4 ? 0.35 : 0; const r = J.pers && Inv.tiro(J.pers); J.bss = !!(r && r.bless && r.bonus); if(!r) return 0; envia(J, { t: 'ss', id: r.id, n: r.n, fim: r.acabou ? 1 : 0 }); if(r.acabou) envia(J, { t: 'inv', inv: J.pers.inv }); if(r.bonus) ssVe(J, { k: 'm', g: Inv.armaGrau(J.pers), w: Inv.armaTipo(J.pers), mg: SL2.ehMago(CLASSE_DA_ARMA[J.arma] || '') ? 1 : undefined }); return r.bonus; }      /* [soulshot 05/12/2026] so o tiro ligado e do grau da arma; acabou = desliga (inv.auto) */
const ssNat = (A, sb) => sb > 0 ? (A.bss ? 2 : 1) : 0;      /* nat.ss: 1 = Soulshot/Spiritshot (x2), 2 = Blessed Spiritshot (M.Atk x4 no aCis) */
/* ---- ataque padrao em ponto mirado (mago): o cristal brota onde ele mira (ate `alcance`) apos o aviso; quem ainda estiver no raio leva o dano (da para sair) ---- */
function ataqueMira(c, A, m, t){
  const mb = BASICO[A.arma], nv = mb.niveis[m.id]; if(!nv || t - A.ultB < .5) return; A.ultB = t; const dmgM = Math.round(nv.dmg * (1 + tiro(A)));      /* [mago 23/11/2026] intervalo minimo entre ataques padrao do cajado: .22 -> .5 s (o cliente ja conjura mais devagar) */
  if(typeof m.f === 'number') A.f = m.f;
  let x = +m.x, z = +m.z; if(!isFinite(x) || !isFinite(z)){ x = A.x + Math.sin(A.f) * 6; z = A.z + Math.cos(A.f) * 6; }
  const dx = x - A.x, dz = z - A.z, dd = Math.hypot(dx, dz) || 1, dist = Math.max(mb.minimo || 2, Math.min(mb.alcance || 10, dd)); x = A.x + dx / dd * dist; z = A.z + dz / dd * dist;
  const d = Math.max(mb.delay_min || .08, Math.min(mb.delay_max || .7, +m.d || .2));
  difunde(c, { t: 'atk', id: A.id, k: 'b', v: m.id, f: r2(A.f), x: r2(x), z: r2(z), d: r2(d) });
  setTimeout(() => {
    if(A.morto) return; const t2 = agora();
    for(const V of c.jog.values()){
      if(V === A || V.morto || t2 < V.imune || !podeFerir(c, A, V, t2)) continue;
      if(Math.hypot(V.x - x, V.z - z) <= nv.raio + .45) fere(c, A, V, dmgM, t2, 0, { b: dmgM / 18 });      /* [dano-l2] ataque padrao: 18 = golpe basico de referencia */
    }
  }, d * 1000);
}

/* ---- ataque: o servidor resolve ---- */
/* ---- [conjuracao-l2 23/12/2026] o mago avisa quando COMECA a conjurar: os outros veem, a recarga conta daqui e o dano pode interromper (contas em servidor/conjura.js) ---- */
const temTiro = J => J.isBot ? (J.en || 0) >= 4 : !!(J.pers && Inv.tiro(J.pers, true));
/* ---- [pergaminho 24/12/2026] Scroll of Escape como no aCis (skill 2013): gasta ao usar, conjura 20 s fixos (staticHitTime) parado, dano nao interrompe (nao e magia); esquiva, stun ou morte cancelam e o pergaminho se perde ---- */
const DION_PRACA = [1572, -42, -45.4], PERG_VOLTA = 2013;
function voltaDion(c, J){
  if(c.mapa !== 'cidade'){ envia(J, { t: 'usou', id: 'volta', nome: '', volta: 1 }); return; }      /* outro mapa: a pagina abre Dion */
  J.x = DION_PRACA[0]; J.z = DION_PRACA[1]; J.y = DION_PRACA[2]; J.ultSt = agora(); difunde(c, { t: 'resp', id: J.id, x: J.x, z: J.z, y: J.y, hp: J.hp, pm: J.pmax, tp: 1 });
}
function pergVolta(c, J){
  const T = Conj.tempo(PERG_VOLTA, {}, false) || 20, V = J.volta = {}; J.conj = null;
  difunde(c, { t: 'conj', id: J.id, ar: 'item', i: PERG_VOLTA, d: T, f: r2(J.f) }, J);
  setTimeout(() => { if(J.volta !== V) return; J.volta = null; if(!J.morto && c.jog.get(J.id) === J) voltaDion(c, J); }, T * 1000); return T;
}
function conjura(c, A, m){
  if(!NATIVO || A.morto || A.volta || !SL2.ehMago(CLASSE_DA_ARMA[A.arma] || '')) return false;
  const t = agora(), i = m.i | 0, b = i < 0, sk = b ? BASICO[A.arma] : (SKILLS[A.arma] || [])[i], id = sk ? (b ? sk.l2 && sk.l2.id : sk.l2id) : 0; if(!id) return false;
  if(!A.isBot){ if(t - (A.conjT || 0) < .15) return false; A.conjT = t; }
  const s = statusDe(A, t), T = Conj.tempo(id, s, temTiro(A)), k = A.arma + i; if(!T) return false;
  let corpo = null; if(!b && sk.suporte && sk.suporte.tipo === 'corpo'){ corpo = acheCorpo(c, A, sk.suporte.raio, m.co | 0, t); if(!corpo){ envia(A, { t: 'skfalha', i, m: 'corpo' }); return false; } }
  if(!A.cd) A.cd = {}; if(!b){ if((A.cd[k] || 0) > t + .9) return false; A.cd[k] = t + Conj.recarga(id, sk.cd, s); }
  if(typeof m.f === 'number') A.f = m.f;
  A.conj = { arma: A.arma, i, ini: t, T, fim: t + T, mag: !Conj.fisica(id), corpo };
  difunde(c, { t: 'conj', id: A.id, ar: A.arma, i, d: r2(T), f: r2(A.f) }, A); return true;
}
function fimConj(c, A){ if(A.volta){ A.volta = null; difunde(c, { t: 'conjfim', id: A.id }, A); return; } if(!A.conj || A.conj.quebra) return; A.conj = null; difunde(c, { t: 'conjfim', id: A.id }, A); }      /* esquiva, stun ou golpe de mob: o proprio jogador cancelou */
function quebraConj(c, V, dano, t){
  const j = V.conj; if(!j || j.quebra || !j.mag || !(dano > 0) || t >= j.fim - .2) return;
  const s = statusDe(V, t); if(Math.random() * 100 >= Conj.chance(dano, SL2.bonus('men', (s.atr && s.atr.men) || 25), bSt(V, 'cancel', t).add)) return;
  j.quebra = true; difunde(c, { t: 'conjfim', id: V.id, q: 1 });
}
/* [ritmo-l2 26/12/2026] ataque padrao no ritmo do L2 (500 / vel. de ataque, com buffs): o servidor recusa quem bate mais rapido. Guarda a hora em que o proximo golpe pode sair e tolera 0,5 s de rede embolada, sem deixar a media passar do limite */
/* [26/12/2026] ataque padrao de magia da classe; com ARCO na mao, qualquer classe atira flecha (como no L2) */
function basicoDe(A){ return A.pers && !A.isBot && Inv.armaTipo(A.pers) === 'BOW' ? null : BASICO[A.arma]; }
/* [golpe-duplo 29/12/2026] h = metade do golpe: dois acertos de metade do dano no mesmo intervalo (espada dupla do aCis). Conta metade do ritmo; quem mandar golpe inteiro segue como antes */
/* [arqueiros 29/12/2026] arco na mao: MP por flecha e recarga do arco, somada ao intervalo (aCis doAttackHitByBow: 500000 / vel + recarga x 345 / vel) */
function arcoDe(p){ const b = p && Inv.armaTipo(p) === 'BOW' && Inv.base(Inv.armaBase(p)); return b && b.l2 ? EF2.arco(b.l2.id) : { mp: 0, rec: 0 }; }
function ritmoGolpe(A, k, t, meia){
  if(!NATIVO || !A.pers || A.isBot || basicoDe(A)) return true;
  const s = statusDe(A, t), I = (500 + arcoDe(A.pers).rec * .345) / Math.max(50, s.atkSpd * (s.dexB || 1)); if((A[k] || 0) > t + .5) return false;
  A[k] = Math.max(t, A[k] || 0) + (meia ? I / 2 : I); return true;
}
function ataque(c, A, m){
  if(A.morto || A.volta) return; const t = agora(); let d, parte2 = false, sk = null, conjOk = false, corpoCj = null;
  if(!A.cd) A.cd = {};
  if(A.conj && !((m.p | 0) > 1)){ const j = A.conj; if(j.arma === A.arma && j.i === (m.k === 'b' ? -1 : m.i | 0) && t < j.fim + 3){
      if(j.quebra || t < j.ini + j.T * .8 - .3){ if(j.quebra) A.conj = null; return; }      /* interrompida, ou soltou antes da hora (folga para a rede) */
      conjOk = true; corpoCj = j.corpo; } A.conj = null; }
  if(m.k === 'b' && basicoDe(A) && BASICO[A.arma].proj){                  /* [clerigo] ataque basico de projetil (Lamina de Luz): voa de verdade, cura aliado e fere inimigo */
    const mb = BASICO[A.arma]; if(!mb.niveis[m.id] || t - A.ultB < .22) return; A.ultB = t; if(typeof m.f === 'number') A.f = m.f;
    if(mb.l2 && mb.l2.niveis){ if(NATIVO && !gastaMp(A, mpSkill(mb.l2, A, mb.l2.id))) return; const sb = A.ssUlt = tiro(A); A.ssT = t;      /* [23/12/2026] anota o tiro: sem isto o dano no mob (danoMob) saia sem o bonus */
      criaProj(c, A, { dmg: Math.round(poderL2(mb.l2, A) * (1 + sb)), range: mb.range, proj: mb.proj, magia: true, nat: NATIVO ? { mag: true, ss: ssNat(A, sb), poder: poderL2(mb.l2, A), el: mb.l2.el } : null }, -1); return; }      /* [classes-l2] ataque padrao = magia do L2 (Wind Strike, Aura Bolt...): dano pela formula da skill com o poder do nivel, nao pelo golpe da arma */
    criaProj(c, A, { dmg: Math.round(mb.dmg * (1 + tiro(A))), range: mb.range, proj: mb.proj, cura: mb.cura }, -1); return;
  }
  if(m.k === 'b' && basicoDe(A)){ ataqueMira(c, A, m, t); return; }
  if(m.k === 'b' && !A.isBot && A.pers && Inv.armaTipo(A.pers) === 'BOW'){      /* [arco 05/12/2026] arco do L2: o golpe basico e uma flecha que voa (gasta 1 flecha do grau do arco; sem flecha nao sai) */
    if(t - A.ultB < .22) return; const mpF = NATIVO ? arcoDe(A.pers).mp : 0; if(mpF && !MP_CONGELADO && mpIni(A) && A.mp < mpF){ gastaMp(A, mpF); return; }      /* sem MP o arco nao atira (gastaMp avisa) */
    if(!ritmoGolpe(A, 'rtAtk', t)) return; const fl = Inv.flecha(A.pers); if(!fl){ envia(A, { t: 'skfalha', i: -1, m: 'flecha' }); return; }
    gastaMp(A, mpF); A.ultB = t; if(typeof m.f === 'number') A.f = m.f; envia(A, { t: 'ss', id: fl.id, n: fl.n });
    const sb = A.ssUlt = tiro(A); A.ssT = t; criaProj(c, A, { dmg: Math.round(18 * (1 + sb)), range: Alc.arco(statusDe(A, t).alcArco), proj: { speed: Alc.flecha(), width: .7, flecha: 1 }, nat: NATIVO ? { mag: false, ss: ssNat(A, sb), poder: 0 } : null }, -1); return;
  }
  let meia = 0;      /* [golpe-duplo] 1 = primeira metade, 2 = segunda (usa o mesmo soulshot) */
  if(m.k === 'b'){ d = BASIC[m.id]; if(!d || t - A.ultB < (m.h ? .1 : .22) || !ritmoGolpe(A, 'rtAtk', t, m.h)) return; A.ultB = t; meia = A.meiaN = !m.h ? 0 : A.meiaN === 1 && t - (A.ssT || 0) < 2 ? 2 : 1; d = Object.assign({ golpe: m.id }, d); if(meia) d.dmg /= 2; const sa = SC.saDe(A); if(sa && sa.alc) d.range *= 80 / 66; if(sa && sa.ang) d.half = Math.min(Math.PI, d.half * 1.5); }      /* [sa] lanca: Towering Blow (alcance 80 no lugar de 66) e Wide Blow (180 graus no lugar de 120) */
  else if(m.k === 's'){
    const i = m.i | 0, lista = SKILLS[A.arma], s = lista && lista[i]; if(!s) return; sk = s;
    if((m.p | 0) > 1){ if(A.ultSk !== A.arma + i || t - A.ultSkT > Math.max(3, (s.dur || 0) + 1)) return; if((A.skPartes = (A.skPartes || 0) + 1) >= (s.nh || 1)) return; parte2 = true; }      /* [hits-cabal] no maximo nh-1 golpes extras por lancamento (antes: ilimitado dentro da janela) */   /* [guerreiro] janela = duracao da skill (Tufao ~4,2 s) */            /* 2o golpe da mesma skill: sem nova recarga */
    else { if(!conjOk && (A.cd[A.arma + i] || 0) > t + .9) return; const fz = armaFalha(A, s) || (s.hpAte && A.hp > A.pmax * s.hpAte / 100 ? 'hp' : '') || (s.hpCusto && !A.isBot && A.hp <= s.hpCusto ? 'hpcusto' : '') || (mudoFis(A, s, t) ? 'mudo' : '') || (s.suporte && s.suporte.tipo === 'corpo' && !(A.corpoAlvo = corpoCj ? (!corpoCj.sugado && Math.hypot(corpoCj.x - A.x, corpoCj.z - A.z) < 28 ? corpoCj : null) : acheCorpo(c, A, s.suporte.raio, m.co | 0, t)) ? 'corpo' : '') || (s.cg && !A.isBot ? cargaFalha(A, s.cg, t) : ''); if(fz){ envia(A, { t: 'skfalha', i, m: fz, w: s.armas || undefined, hp: fz === 'hp' ? s.hpAte : undefined }); if(conjOk) A.cd[A.arma + i] = 0; return; } if(s.armas && s.armas.includes('BOW') && (s.proj || s.area) && !A.isBot && A.pers){ const fl = Inv.flecha(A.pers); if(!fl){ envia(A, { t: 'skfalha', i, m: 'flecha' }); return; } envia(A, { t: 'ss', id: fl.id, n: fl.n }); }      /* [humanos 05/12] skill de ataque com arco gasta 1 flecha do grau do arco, como no L2 (Snipe e buffs nao gastam) */      /* [humanos 04/12] arma certa e cargas, como no L2 */
      if(NATIVO && s.l2 && !gastaMp(A, mpSkill(s, A, s.l2id))){ if(conjOk) A.cd[A.arma + i] = 0; return; } if(!conjOk) A.cd[A.arma + i] = t + (NATIVO && s.l2id ? Conj.recarga(s.l2id, s.cd, statusDe(A, t)) : s.cd); A.ultSk = A.arma + i; A.ultSkT = t; (A.skOk = A.skOk || {})[A.ultSk] = t; A.skPartes = 0; if(!A.isBot && s.l2id && !(s.suporte && s.suporte.liga) && mestre(A, t)){ A.cd[A.arma + i] = 0; envia(A, { t: 'skfalha', i, m: 'mestre' }); } if(s.hpCusto && !A.isBot){ A.hp = Math.max(1, A.hp - s.hpCusto); difunde(c, { t: 'hpc', v: A.id, d: s.hpCusto, hp: A.hp }); }      /* [05/12/2026] hpConsume do aCis (Touch of Life/Death, Sacrifice...) */ A.ultSkMod = s.cg && !A.isBot ? usaCarga(A, s, t) : 1; }
    d = { stNiv: s.stNiv, dmg: Math.round(poderL2(s, A) * (A.ultSkMod || 1)), cargaMc: A.ultSkMod && A.ultSkMod !== 1 ? A.ultSkMod : undefined, range: s.range, half: s.half, linha: s.linha, proj: s.proj, area: s.area, zona: s.zona, cura: s.cura, suporte: s.suporte, l2: s.l2, l2id: s.l2id, roubo: s.roubo, cc: s.cc, sem: semDano(s) ? 1 : undefined, so: s.so, atord: s.atord, curaNiv: s.curaNiv, niveis: s.niveis, l2niv: s.l2niv, pctNiv: s.pctNiv };      /* [L2] a cura do L2 (curaL2) precisa do id e dos niveis da skill */
    if(s.caminho && isFinite(m.x0) && isFinite(m.z0) && Math.hypot(m.x0 - A.x, m.z0 - A.z) <= (s.lg || 8) + 2) d.p0 = { x: +m.x0, z: +m.z0 };   /* [caminho] Investida: corredor do ponto de partida ate onde o golpe sai (limitado ao avanco da skill) */
    if(s.carga){ const mc = typeof m.mc === 'number' && isFinite(m.mc) ? Math.max(s.carga[0], Math.min(s.carga[1], m.mc)) : s.carga[0]; d.dmg = Math.round(d.dmg * mc); d.cargaMc = mc; }   /* [feixe-escudo] skill carregada: o cliente manda o multiplicador da carga, o servidor limita (sem carga informada = o minimo) */
  } else return;
  A.f = typeof m.f === 'number' ? m.f : A.f;
  const ss = parte2 || meia === 2 ? (A.ssUlt || 0) : (A.ssUlt = tiro(A)); if(!parte2 && meia !== 2) A.ssT = t; if(ss) d = Object.assign({}, d, { dmg: Math.round(d.dmg * (1 + ss)) });
  if(NATIVO && sk && sk.niveis && sk.l2){ const tp = sk.l2tipo; d = Object.assign({}, d, { nat: { mag: tp ? /MDAM|DRAIN|DEATHLINK/.test(tp) : SL2.ehMago(CLASSE_DA_ARMA[A.arma] || ''), ss: ssNat(A, ss), poder: poderL2(sk, A) * (d.cargaMc || 1), el: sk.el, blow: tp === 'BLOW', l2id: sk.l2id, cast: A.ultSkT, l2niv: sk.l2niv } }); }      /* [fase5] skill do L2: poder do nivel + formula nativa */
  else if(NATIVO && m.k === 'b' && !basicoDe(A)) d = Object.assign({}, d, { nat: { mag: false, ss: ss > 0, poder: 0 } });      /* soulshot: o 2o golpe da skill usa o mesmo tiro */
  if(d.suporte){ if(!parte2){ suporteSkill(c, A, d, m, t); if(/^(cura|buffl2|escudo|limpa|purifica)/.test(d.suporte.tipo) && SL2.ehMago(CLASSE_DA_ARMA[A.arma] || '')){ const V0 = c.jog.get(m.al | 0); SC.magiaBoa(c, A, d.suporte.alvo !== 'eu' && V0 && !V0.morto && aliadoDe(c, A, V0, t) && Math.hypot(V0.x - A.x, V0.z - A.z) <= (d.range || 12) + 1.5 ? V0 : A, t); } } return; }                                          /* [clerigo] escudo / purificacao / prece */
  if(d.area){ if(!parte2) areaSkill(c, A, Object.assign({}, d, { conj: conjOk, sk }), m); return; }                                                    /* [mago] skill de area: aviso e dano no ponto mirado */
  if(!parte2) difunde(c, { t: 'atk', id: A.id, k: m.k, v: m.k === 'b' ? m.id : (m.i | 0), f: r2(A.f) });       /* so para o visual dos outros */
  if(d.proj){ if(!parte2){      /* [hits-cabal 23/11/2026] proj.salva = instantes (s) de cada projetil da salva (ex.: Shuriken de Vento = 3); o dano da skill e repartido entre eles */
      const sv = Array.isArray(d.proj.salva) && d.proj.salva.length ? d.proj.salva.slice(0, 6) : [0];
      sv.forEach((off, i) => setTimeout(() => { if(A.morto) return; criaProj(c, A, Object.assign({}, d, { dmg: Math.max(1, Math.round(d.dmg / sv.length)), natFrac: 1 / sv.length }), m.i | 0); }, Math.max(0, Math.min(1, +off || 0)) * 1000));
    } return; }
  const tipoB = sk && semDano(sk) ? { sem: 1 } : d.nat ? { nat: d.nat, frac: meia ? .5 : 1, meia } : d.golpe ? { b: ((Combate.dados().golpeBasico || {})[d.golpe] || 1) * (1 + (ss || 0)) * (meia ? .5 : 1) } : null;      /* [dano-l2] ataque padrao: golpe do combo x soulshot */                                                /* skill de projetil: voa de verdade (da para ver e desviar) */
  /* [reacao] golpe corpo a corpo de BOT: o dano cai no quadro do golpe (m.atraso s depois do aviso), reconferindo posicao/esquiva/guarda NESSE instante.
     Antes o dano era instantaneo no aviso: nao dava para esquivar nem bloquear. Humanos nao mudam (m.atraso so vem do fakes.js). */
  const aplica = (t) => {
  const umSo = m.k === 'b' && A.pers && Inv.armaTipo(A.pers) !== 'POLE', LV = umSo ? [...c.jog.values()].sort((a, b) => Math.hypot(a.x - A.x, a.z - A.z) - Math.hypot(b.x - A.x, b.z - A.z)) : c.jog.values();      /* [um-alvo] */
  for(const V of LV){
    if(V === A || V.morto || t < V.imune || !podeFerir(c, A, V, t)) continue;
    if(d.p0){ const vx = A.x - d.p0.x, vz = A.z - d.p0.z, L = vx * vx + vz * vz, k = L ? Math.max(0, Math.min(1, ((V.x - d.p0.x) * vx + (V.z - d.p0.z) * vz) / L)) : 0;
      if(Math.hypot(V.x - d.p0.x - vx * k, V.z - d.p0.z - vz * k) <= (d.half || 1.3) + .45 + .6) fere(c, A, V, d.dmg, t, 0, tipoB); continue; }   /* [caminho] quem estava no caminho do avanco (+0,6 m de latencia) */
    if(d.linha){ const sf = Math.sin(A.f), cf = Math.cos(A.f), ax = A.x + sf * (d.linha.ini || .8), az = A.z + cf * (d.linha.ini || .8), k = Math.max(0, Math.min(d.linha.comp, (V.x - ax) * sf + (V.z - az) * cf));      /* [fenda-luz 25/11/2026] linha: quem esta em cima da fenda inteira (mesma faixa do cliente) */
      if(Math.hypot(V.x - ax - sf * k, V.z - az - cf * k) <= d.linha.larg + .45 + .6){ const at = d.linha.vel && k > .3 ? k / d.linha.vel : 0;      /* o dano chega com a frente da rachadura */
        if(at > 0) setTimeout(() => { if(!V.morto && c.jog.get(V.id) === V) fere(c, A, V, d.dmg, agora(), 0, tipoB); }, at * 1000); else fere(c, A, V, d.dmg, t, 0, tipoB); } continue; }
    const dx = V.x - A.x, dz = V.z - A.z, dist = Math.hypot(dx, dz); if(dist > d.range + .6) continue;                  /* +0,6 m: latencia */
    if(d.half < 3.1 && Math.abs(angDif(Math.atan2(dx, dz), A.f)) > d.half + Math.atan2(.45, Math.max(dist, .5)) + .12) continue;
    if(d.so) continue;                                                                                                   /* [05/12/2026] Banish Undead: so pega morto-vivo (jogador nao e) */
    fere(c, A, V, d.dmg, t, 0, tipoB); if(umSo) break; if(d.cc) ccJog(c, A, V, d.cc, t); else if(d.atord) ccJog(c, A, V, { e: 'stun', t: d.atord }, t);      /* [05/12/2026] prender / medo / stun do L2 tambem no PvP */
  }
  };
  if(m.atraso > 0 && !parte2) setTimeout(() => { if(!A.morto && c.jog.has(A.id)) aplica(agora()); }, Math.min(.8, m.atraso) * 1000); else aplica(t);
}
Chao.init({ Inv, agora, envia, difunde, grupoDe, grava: () => Contas.grava() }); setInterval(() => Chao.limpa(canais), 5000);
SC.init({ Chao, SL2, Inv, agora, r2, envia, difunde, statusDe, statusMobB: (mo, t) => comBuffs(mo, statusMob(mo), t), bSt, poeBuff, ccJog, continuo, fere, mundoDe, mobsDoMundo, gastaMp, enviaProg, grava: () => Contas.grava(),
  dotMob: (c, W, A, mo, q, tp) => { const h0 = mo.hp, morto = W.hit({ id: A.id, x: mo.x, z: mo.z }, mo.id, q, agora(), true); envia(A, { t: 'mdan', id: mo.id, d: Math.max(1, Math.ceil(h0 - mo.hp)), c: 0, dot: 1, fx: tp === 'BLEED' ? 'a_u001_a' : 'corpo_veneno' }); if(morto){ abateMundo(c, W, morto); if(W.aoMatar) W.aoMatar(morto); } },
  magiaMob: (c, A, mo, pw, t) => { const W = mundoDe(c); if(!W || mo.morto) return; const r = SL2.magico(statusDe(A, t), comBuffs(mo, statusMob(mo), t), pw, {}); envia(A, { t: 'mdan', id: mo.id, d: r.dano, c: r.crit ? 1 : 0 }); const mt = W.hit(A, mo.id, r.dano, t, true); if(mt){ abateMundo(c, W, mt); if(W.aoMatar) W.aoMatar(mt); } } });      /* [sa 26/12/2026] */
Fakes.init({ canais, ARENA_PVP, agora, r2, envia, difunde, info, ataque, conjura, fere, podeFerir, aliadoDe, curaJog, ficha: fichaDe });
/* arvore de classes do L2 (classe -> proximas) e o nivel da troca; usada pela troca no mestre e pelo F10 (Admin.preparar) */
const RAMO = {      /* [racas 04/12] sem o Fighter/Mystic generico (qualquer raca -> qualquer classe): contas.js acertaPers converte para a classe base da raca */
        humanfighter: ['warrior', 'knight', 'rogue'], elvenfighter: ['elfknight', 'elvenscout'], darkfighter: ['palusknight', 'assassin'], humanmystic: ['humanwizard', 'cleric'], elvenmystic: ['elvenwizard', 'elvenoracle'], darkmystic: ['darkwizard', 'shillienoracle'],      /* [classes-l2] 29/11/2026 igual ao L2: 1a profissao no Nv 20 */
        knight: ['paladin', 'darkavenger'], elfknight: ['templeknight', 'swordsinger'], elvenscout: ['plainswalker', 'silverranger'], palusknight: ['shillienknight', 'bladedancer'], assassin: ['abysswalker', 'phantomranger'], humanwizard: ['elemental', 'necromancer', 'warlock'], cleric: ['bishop', 'prophet'], warrior: ['gladiator', 'warlord'], rogue: ['treasurehunter', 'hawkeye'], elvenwizard: ['spellsinger', 'elementalsummoner'], elvenoracle: ['elvenelder'], darkwizard: ['spellhowler', 'phantomsummoner'], shillienoracle: ['shillienelder'],      /* classe final no Nv 40 */
        gladiator: ['duelist'], warlord: ['dreadnought'], paladin: ['phoenixknight'], darkavenger: ['hellknight'], treasurehunter: ['adventurer'], hawkeye: ['sagittarius'], elemental: ['archmage'], necromancer: ['soultaker'], warlock: ['arcanalord'], bishop: ['cardinal'], prophet: ['hierophant'], templeknight: ['evastemplar'], swordsinger: ['swordmuse'], plainswalker: ['windrider'], silverranger: ['moonlightsentinel'], spellsinger: ['mysticmuse'], elementalsummoner: ['elementalmaster'], elvenelder: ['evassaint'], shillienknight: ['shillientemplar'], bladedancer: ['spectraldancer'], abysswalker: ['ghosthunter'], phantomranger: ['ghostsentinel'], spellhowler: ['stormscreamer'], phantomsummoner: ['spectralmaster'], shillienelder: ['shilliensaint'] },      /* [humanos 04/12] 3a profissao no Nv 76 */
        NV_RAMO = { assassin: 40, shillienoracle: 40, shillienknight: 76, bladedancer: 76, abysswalker: 76, phantomranger: 76, spellhowler: 76, phantomsummoner: 76, shillienelder: 76, elvenscout: 40, elvenoracle: 40, templeknight: 76, swordsinger: 76, plainswalker: 76, silverranger: 76, spellsinger: 76, elementalsummoner: 76, elvenelder: 76, warrior: 40, rogue: 40, gladiator: 76, warlord: 76, paladin: 76, darkavenger: 76, treasurehunter: 76, hawkeye: 76, elemental: 76, necromancer: 76, warlock: 76, bishop: 76, prophet: 76, knight: 40, elfknight: 40, palusknight: 40, humanwizard: 40, cleric: 40, elvenwizard: 40, darkwizard: 40 };
Admin.init({ canais, ARENA_PVP, agora, r2, envia, difunde, info, Contas, Prog, Inv, Fakes, pmaxMax, RAMO, NV_RAMO, soltaPet: J => Pets.solta(J), enche: J => { if(!NATIVO) return; J._st = null; J.mp = J.cp = undefined; mpIni(J); cpCheio(J); } });

/* ---- HTTP estatico ---- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.vrm': 'model/gltf-binary', '.fbx': 'application/octet-stream', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const srv = http.createServer((req, res) => {
  let url; try { url = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); return res.end(); }
  if(url === '/status'){ res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return res.end(JSON.stringify({ cap: CAP, canais: todosCanais().map(c => ({ mapa: c.mapa, n: c.n, jogadores: c.jog.size })) })); }
  if(url.startsWith('/sitedb/')) return SiteDB.http(req, res, url);      /* [site-db] API do site l2ikarus.com (banco MariaDB local da VPS) */
  if(url.startsWith('/api/')) return Contas.http(req, res, url);
  if(!SERVE_STATIC){ res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('servidor de jogo (sem arquivos). WebSocket em /ws, estado em /status'); }
  if(url === '/') url = '/index.html';              /* entrada do jogo (botao Start -> selecao.html) */
  const f = path.normalize(path.join(RAIZ, url)); if(!f.startsWith(RAIZ)) { res.writeHead(403); return res.end(); }
  fs.stat(f, (e, st) => {
    if(e || !st.isFile()){ res.writeHead(404); return res.end('nao encontrado'); }
    const h = { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': /sw\.js$|manifest\.json$|\.(html|js|css|json)$/.test(f) ? 'no-cache' : 'public, max-age=3600' };
    const rg = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    if(rg){ const a = rg[1] ? +rg[1] : 0, b = rg[2] ? Math.min(+rg[2], st.size - 1) : st.size - 1; res.writeHead(206, Object.assign(h, { 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1 })); return fs.createReadStream(f, { start: a, end: b }).pipe(res); }
    h['content-length'] = st.size; res.writeHead(200, h); fs.createReadStream(f).pipe(res);
  });
});

/* [volta 26/12/2026] quem recarrega a pagina (troca de qualidade, F5, queda) volta como estava: MP, CP, buffs e debuffs, recargas, cargas, servitor e cubics ficam guardados por VOLTA_S.
   So no mundo (cidade), so com o personagem vivo. Vida, camera e direcao voltam pelo navegador (cidade.html, [volta]). Antes recarregar enchia tudo e apagava os buffs. */
const VOLTA_S = 180, VOLTAS = new Map();
/* [posicao-conta 02/01/2027] dono: saiu do PC e entrou no celular, tem que estar no mesmo lugar. A posicao (e a vida) mora no personagem, no servidor; morto = praca de Dion, como ja era. Vai para o disco a cada 30 s e na saida */
let posSuja = false;
function guardaPos(J){
  if(!J.pers || J.isBot || (Math.abs(J.x) < 400 && Math.abs(J.z) < 400)) return;      /* perto do zero = mundo de Dion ainda nao carregou */
  J.pers.pos = J.morto || J.hp <= 0 ? { m: 1, t: Date.now() } : { x: r2(J.x), z: r2(J.z), y: r2(J.y || 0), f: r2(J.f || 0), hp: Math.round(J.hp), pm: J.pmax, t: Date.now() }; posSuja = true;
}
setInterval(() => { if(posSuja){ posSuja = false; Contas.grava(); } }, 30000).unref();
function guardaVolta(c, J){
  if(!J.pers || J.isBot || c.mapa !== 'cidade'){ return; } if(J.morto){ VOLTAS.delete(J.cid); return; }
  const t = agora(); for(const [k, v] of VOLTAS) if(t - v.t > VOLTA_S) VOLTAS.delete(k);
  VOLTAS.set(J.cid, { t, lv: J.pers.level, classe: J.pers.classe, mp: J.mp, cp: J.cp, bL2: J.bL2, cd: J.cd, cargas: J.cargas, cargasT: J.cargasT, flagAte: J.flagAte, pet: J.pet, cubos: J.cubos });
}
function devolveVolta(c, J){
  if(!J.pers || c.mapa !== 'cidade') return; const v = VOLTAS.get(J.cid), t = agora(); if(!v) return; VOLTAS.delete(J.cid);
  if(t - v.t > VOLTA_S || v.classe !== J.pers.classe) return;
  J.cd = v.cd || {}; if(v.flagAte > t) J.flagAte = v.flagAte;      /* recarregar nao limpa o roxo de PvP */
  if(v.bL2){ J.bL2 = {}; for(const g in v.bL2) if(v.bL2[g].ate > t && !(v.bL2[g].liga && t - v.t > 60)) J.bL2[g] = v.bL2[g]; }      /* [ligar] recarregou a pagina, a postura continua; saiu do jogo (mais de 1 min fora), desliga como no L2 */
  for(const g in J.bL2 || {}){ const b = J.bL2[g]; envia(J, { t: 'sup', k: 'buffl2', de: J.id, x: r2(J.x), z: r2(J.z), l: [J.id], dur: r2(b.ate - t), atk: 0, def: 0, n: b.n, st: b.st, id: b.id || undefined, g, deb: b.deb ? 1 : undefined, mudo: 1 }); }
  if(v.cargas){ J.cargas = v.cargas; J.cargasT = v.cargasT; envia(J, { t: 'cargas', n: J.cargas }); }
  if(v.cubos) J.cubos = v.cubos.filter(k => k.ate > t);
  const P = v.pet; if(P && !P.morto && P.ate > t){ P.dono = J; P.c = c; P.id = Pets.PID + J.id; P.x = J.x - Math.sin(J.f || 0) * 1.6; P.z = J.z - Math.cos(J.f || 0) * 1.6; P.y = J.y; P.traiAte = 0; P.traiDe = null; J.pet = P; }
  if(NATIVO && v.lv === J.pers.level){ J.mp = v.mp; J.cp = v.cp; J._st = null; mpIni(J); cpIni(J); envia(J, { t: 'mp', v: Math.floor(J.mp || 0), max: J.mpMax || 0, cp: Math.floor(J.cp || 0), cpm: J.cpMax || 0 }); }
}

/* ---- WebSocket ---- */
/* [ia] jogador IA (servidor/ia_jogador.js): o servidor o liga se servidor/ia_config.json disser "ligada": true. Ele conecta pela propria maquina com um
   segredo gerado a cada partida (nao precisa de Origin). Se o processo da IA cair, liga de novo em 30 s; ele se desliga sozinho se este servidor parar. */
const IA_SEGREDO = require('crypto').randomBytes(16).toString('hex');
const daIA = info => !!info.req && info.req.headers['x-ia'] === IA_SEGREDO && /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(info.req.socket.remoteAddress || '');
const wss = new WebSocketServer({ server: srv, path: '/ws', maxPayload: 16384, verifyClient: info => origemOk(info.origin) || daIA(info) });
wss.on('connection', (ws, req) => {
  let J = null, c = null, msgs = 0;
  const raIp = String((req && req.socket && req.socket.remoteAddress) || ''), ehLocal = /^(::1|127\.|::ffff:127\.)/.test(raIp), ipCli = String((ehLocal && req.headers['x-forwarded-for']) || raIp).split(',')[0].trim();      /* [19/12] IP real (so confia no proxy local) */
  const lim = setInterval(() => { msgs = 0; }, 1000);
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', buf => {
    ws.isAlive = true;
    try { tratar(buf); } catch (e) { console.error('ERRO em mensagem:', e && e.stack || e); }
  });
  const tratar = buf => {
    if(++msgs > 80) return; let m; try { m = JSON.parse(buf); } catch (e) { return; } if(!m || typeof m !== 'object') return;
    if(m.t === 'join' && !J){
      let pers = null, conta = null;
      if(AUTH){
        conta = Contas.validaToken(m.tk); pers = conta && Array.isArray(conta.pers) ? conta.pers.find(p => p.id === String(m.cid || '')) : null;
        if(!pers){ try { ws.send(JSON.stringify({ t: 'erro', m: conta ? 'Personagem invalido.' : 'Entre na conta.' })); } catch (e) {} return ws.close(); }
        const chv = Admins.chaveDaConta(conta);      /* [um-login 02/01/2027] como no L2: uma conexao por CONTA; quem entra por ultimo fica, o outro recebe k 'outro' e nao reconecta (antes os dois aparelhos ficavam se derrubando) */
        for(const cc of todosCanais()) for(const o of [...cc.jog.values()]) if(!o.isBot && (o.cid === pers.id || (chv && o.contaChave === chv))){ try { o.ws.send(JSON.stringify({ t: 'erro', k: 'outro', m: 'Este personagem entrou em outro lugar.' })); } catch (e) {} if(o.sai) o.sai(); o.ws.close(); const vw = o.ws; setTimeout(() => { try { vw.terminate(); } catch (e) {} }, 3000); }      /* um personagem, uma conexao. [fantasma 30/12/2026] dono: 'deu lag e apareci eu mesmo na minha tela': sai do mundo NA HORA; antes esperava a conexao caida responder (ate 30 s com dois) */
        m.nome = pers.name; m.raca = pers.charType; m.cls = /magic/.test(pers.charType) ? 'magic' : 'fighter';
      }
      const mapa = MAPAS[m.mapa] ? m.mapa : 'cidade', sid = pers ? pers.id : String(m.sid || ('s' + proxId)).slice(0, 24), mate = colega(mapa, sid); const gJoin = [...grupos.values()].find(x => x.membros.has(sid));
      c = mapa === 'masmorra' ? canalMasmorra(gJoin ? gJoin.id : 0) : (mate && mate.canalRef && mate.canalRef.jog.size < (mapa === 'pvp' ? CAP_PVP : CAP)) ? mate.canalRef : canalLivre(mapa, m.canal | 0);
      if(mapa === 'cidade' && Siege.andamento() && noCastelo(+m.x, +m.z)){ canalLivre(mapa, 1); c = canais.cidade[0]; }      /* [siege etapa 4] castelo em siege = canal 1 */
      J = { contaChave: Admins.chaveDaConta(conta), ipCli, id: proxId++, ws, nome: String(m.nome || 'Heroi').slice(0, 16), raca: String(m.raca || 'fighter').slice(0, 20), cls: String(m.cls || 'fighter').slice(0, 12), arma: SKILLS[m.arma] ? m.arma : 'sword',
            sid, pers, lv: pers ? pers.level : 1, cid: pers ? pers.id : '', party: 0, canalRef: null, mapa, x: 0, z: 0, f: Math.PI, a: 'idle', ts: 1, guarda: false, pmax: pers && NATIVO ? pmaxMax(pers) : Math.max(50, Math.min(pers ? pmaxMax(pers) : 5000, m.pmax | 0 || 100)), hp: 0, morto: false, tMorte: 0, imune: 0, ultB: 0, cd: {}, abates: 0, mortes: 0, ultSt: agora(), ultChat: 0, team: '', duelo: null, pedidoDe: 0, pedidoT: 0 };
      const sp = posSpawn(c, J); J.x = sp.x; J.z = sp.z; J.f = Math.PI;
      if((mapa === 'cidade' || MAPAS[mapa].aberto) && typeof m.x === 'number' && typeof m.z === 'number' && Math.abs(m.x) < 3000 && Math.abs(m.z) < 3000){ J.x = m.x; J.z = m.z; }      /* na cidade o jogador ja esta no mundo: a posicao inicial e a dele */
      J.sai = sai; J.hp = J.pmax; J.canalRef = c; J.canal = c.n; c.jog.set(J.id, J); J.enV = Inv.encArma(pers);
      for(const g of grupos.values()) if(g.membros.has(sid)){ const mm = g.membros.get(sid); mm.J = J; mm.ausente = 0; mm.nome = J.nome; J.party = g.id; envieGrupo(g); }      /* voltou (outra pagina/queda): reata o grupo */
      envia(J, { t: 'w', alc: Alc.cfg(), re: Prog.Rates.get().ReNoS ? 1 : 0, adm: Admins.ehAdmin(J.contaChave) ? 1 : 0, id: J.id, sid: J.sid, grp: (() => { const g = [...grupos.values()].find(x => x.membros.has(J.sid)); return g ? estadoGrupo(g) : null; })(), prog: pers ? Prog.info(pers) : null, mapa, canal: c.n, cap: CAP, jog: [...c.jog.values()].filter(o => o !== J).map(info), eu: info(J) });
      if(c.mapa === 'masmorra' && c.dg && c.gid){ const gg = grupos.get(c.gid); if(gg && gg.lider !== J.sid){ envia(J, { t: 'dg', k: 'start', key: c.dg.key, de: 0 }); if(c.dg.boss) envia(J, { t: 'dg', k: 'boss', de: 0 }); if(c.dg.clear) envia(J, { t: 'dg', k: 'clear', de: 0 }); } }
      if(mapa === 'cidade'){ try { envia(J, { t: 'dion_obj', lista: Admin.objetosDion() }); envia(J, { t: 'dion_portoes', estados: Admin.portoesDion() }); } catch(e){} }      /* [portoes-dion] estado dos portoes do castelo/fortaleza */      /* [dion] NPCs e feixes colocados pelo GM */
      if(pers && Inv.garante(pers)){ Contas.grava(); envia(J, { t: 'inv', inv: pers.inv }); if(NATIVO){ J._st = null; enviaProg(J); } }      /* kit novo: o status do L2 ja conta a arma e as pecas recebidas */
      if(J.pers) JOG_DE.set(J.pers, J); devolveVolta(c, J); { const b = Object.values(J.bL2 || {}).filter(b => b.st && (b.st.maxHp || b.st.maxMp)); if(b.length && J.pers) vidaBuff(J, Math.max(...b.map(x => x.ate)) - agora()); }      /* quem recarrega a pagina leva a vida da bencao junto e recebe o aviso do fim */
      Chao.entra(c, J);      /* [chao] quem chega ve os itens ja caidos */
      for(const p of c.pocas || []) envia(J, pocaMsg(p, agora()));      /* [area-veneno] quem chega ve as areas ja lancadas */
      if(ANUNCIO) envia(J, { t: 'anuncio', txt: ANUNCIO });                 /* [anuncio] */
      if(Siege.emAndamento()) envia(J, { t: 'anuncio', txt: Siege.avisoEntrada() });      /* [siege] quem entra no meio fica sabendo */
      enviaCla(J);                                                   /* [cla] */
      if(mapa === 'cidade') envia(J, { t: 'morinfo', l: Moradores.info() });      /* [moradores] quem sao (modelo, nome, profissao) */      /* inventario do servidor */
      difunde(c, { t: 'j', p: info(J) }, J); console.log(`+ ${J.nome} (${J.raca}) ${mapa} canal ${c.n} [${c.jog.size}/${CAP}]`); return;
    }
    if(!J || fora) return;
    if(m.t === 'st'){                                               /* posicao, direcao, animacao (nome do clipe), velocidade do clipe, arma, guarda */
      const t = agora(), dt = Math.min(.5, Math.max(.03, t - J.ultSt)); J.ultSt = t;      /* intervalo limitado: ficar quieto nao da credito para teleportar depois */
      if(typeof m.x === 'number' && typeof m.z === 'number' && !J.morto){
        const dx = m.x - J.x, dz = m.z - J.z, d = Math.hypot(dx, dz), mult = J.adminSpeed || 1, max = VMAX * mult * dt + .5;
        if(d > max){ J.x += dx / d * max; J.z += dz / d * max; } else { J.x = m.x; J.z = m.z; }          /* limita a velocidade; se andou demais, so chega mais devagar */
      }
      if(typeof m.pm === 'number' && isFinite(m.pm)){ const pm = J.pers && NATIVO ? pmaxMax(J.pers) : Math.max(50, Math.min(J.pers ? pmaxMax(J.pers) : 5000, m.pm | 0)); if(pm !== J.pmax){ const cheio = J.hp >= J.pmax; J.pmax = pm; J.hp = cheio && !J.morto ? pm : Math.min(J.hp, pm); } }      /* vida maxima atual do jogo (nivel/equipamento carregam depois de entrar); limitada pelo que o personagem pode ter */
      if(typeof m.y === 'number' && isFinite(m.y)) J.y = Math.max(-5000, Math.min(5000, m.y));      /* [mapas-multi] altura no relevo (so para desenhar) */
      /* [siege etapa 4] Dion e zona de paz, mas no castelo em siege a vida vem do jogo (senao quem os guardas derrubam segue "vivo" e ate grava o Selo) */
      const naSiege = c.mapa === 'cidade' && !!Siege.andamento() && noCastelo(J.x, J.z);
      if(naSiege) J.hpSiege = true; else if(J.hpSiege && typeof m.h === 'number' && m.h > 0 && !J.morto){ J.hpSiege = false; J.hp = J.pmax; }      /* saiu do castelo de pe: volta a regra da cidade */
      if((c.mapa === 'masmorra' || abertoAqui(c, J) || J.hpSiege || ((c.mapa === 'cidade' || c.mapa === 'dion') && !J.duelo)) && typeof m.h === 'number' && !J.morto){ const h = Math.max(0, Math.min(J.pmax, m.h | 0)); if(h <= J.hp || !(t - (J.pvpHitT || 0) < 3)) J.hp = h; if(J.hpSiege && J.hp <= 0 && !J.morto){ J.morto = true; J.tMorte = t; J.mortes = (J.mortes | 0) + 1; difunde(c, { t: 'die', v: J.id, a: 0, nv: J.nome, na: 'guarda' }); } }      /* [siege] caiu nos guardas do castelo: a vida vem do jogo, entao o servidor passa a saber que morreu e controla o reaparecimento */      /* [pk] logo depois de golpe de jogador so aceita vida menor (pacote atrasado nao desfaz o dano) */      /* so para a barra do grupo: na masmorra o combate e do jogo */      /* [23/12/2026] Dion tambem (fora de duelo): o servidor nao sabia do dano dos mobs e qualquer cura ou pocao enchia a vida toda */
      if(c.mapa === 'cidade') guardaPos(J);
      if(typeof m.f === 'number') J.f = m.f; J.a = String(m.a || 'idle').slice(0, 24); { const ts = +m.ts || 1; J.ts = (ts < 0 ? -1 : 1) * Math.max(.2, Math.min(5, Math.abs(ts))); }      /* negativo = andando de re */
       J.guarda = !!m.g;
      if(SKILLS[m.w] && m.w !== J.arma && !J.morto){ J.arma = m.w; }
    } else if(m.t === 'atk'){ J.pk = m.pk ? 1 : 0; ataque(c, J, m); }      /* [pk] pk = ataque forcado (Ctrl / botao PK) */
    else if(m.t === 'conj') conjura(c, J, m); else if(m.t === 'conjfim') fimConj(c, J);      /* [conjuracao-l2] */
    else if(m.t === 'inv'){                                          /* equipar / tirar / descartar: o servidor valida e devolve o estado */
      const t = agora(); if(t - (J.invT || 0) < .08 || !J.pers) return; J.invT = t;
      const erro = Inv.pedido(J.pers, { k: String(m.k || ''), uid: String(m.uid || '').slice(0, 64), slot: String(m.slot || '').slice(0, 16), qtd: m.qtd });
      if(!erro) Contas.grava(); envia(J, { t: 'inv', inv: J.pers.inv, erro: erro || undefined }); avisaEnc(c, J);
      if(!erro && NATIVO){ J._st = null; mpIni(J); cpIni(J); enviaProg(J); envia(J, { t: 'mp', v: Math.floor(J.mp || 0), max: J.mpMax || 0, cp: Math.floor(J.cp || 0), cpm: J.cpMax || 0 }); }      /* [02/12/2026 dono] equipou/tirou: status do L2 recalculado na hora (P.Atk, P.Def, M.Def, velocidade...) e enviado; MP/CP max seguem */
    }
    else if(m.t === 'arm'){                                          /* armazem do Wilford (bau da conta) */
      const t = agora(); if(t - (J.armT || 0) < .12 || !J.pers) return; J.armT = t;
      const conta = Contas.contaDoPers(J.pers.id), erro = Inv.armazem(conta, J.pers, { k: String(m.k || '').slice(0, 10), uid: String(m.uid || '').slice(0, 64), qtd: m.qtd });
      if(!erro && m.k !== 'ver') Contas.grava();
      envia(J, { t: 'inv', inv: J.pers.inv, erro: erro || undefined }); envia(J, { t: 'arm', arm: Inv.garanteArm(conta) });
    }
    else if(m.t === 'loja'){                                         /* comprar consumivel / vender equipamento (data/loja.json) */
      const t = agora(); if(t - (J.lojaT || 0) < .15 || !J.pers) return; J.lojaT = t; let erro = '', aviso = '', gkOk = '';
      if(m.k === 'comprar' && Array.isArray(m.l)){ const r = Inv.comprarLista(J.pers, String(m.loja || '').slice(0, 32), m.l); erro = r.erro; if(r.n){ Contas.grava(); aviso = 'Você comprou ' + r.n + (r.n > 1 ? ' itens da lista.' : ' item da lista.'); } }      /* [lixeira 02/01/2027] */
      else if(m.k === 'vender' && Array.isArray(m.l)){ const r = Inv.venderLista(J.pers, m.l); erro = r.erro; if(!erro) aviso = (r.n > 1 ? r.n + ' itens vendidos' : 'Item vendido') + ' por ' + r.valor.toLocaleString('pt-BR') + ' Adena.'; }
      else if(m.k === 'comprar'){ const id = String(m.id || '').slice(0, 32), q = m.qtd | 0; erro = Inv.comprar(J.pers, String(m.loja || '').slice(0, 32), id, q); if(!erro) aviso = Inv.loja().consumiveis[id] ? 'Você comprou ' + q + 'x ' + Inv.loja().consumiveis[id].nome + '.' : 'Você comprou ' + Inv.nome(id) + '.'; }
      else if(m.k === 'encantar'){                                   /* ferreiro Altran */
        const r = Inv.encantar(J.pers, String(m.uid || '').slice(0, 64), m.perg ? String(m.perg).slice(0, 16) : ''); erro = r.erro;
        if(!erro){ aviso = r.ok ? 'Encantamento bem-sucedido: ' + r.nome + ' +' + r.nivel + '.' : r.zerou ? 'O encantamento falhou: ' + r.nome + ' voltou para +0.' : 'O encantamento falhou e ' + r.nome + ' +' + r.nivel + ' se quebrou.'; Contas.grava(); envia(J, { t: 'enc', ok: r.ok ? 1 : 0, zerou: r.zerou ? 1 : 0, nivel: r.nivel, nome: r.nome, slot: r.slot }); avisaEnc(c, J); }
      }
      else if(m.k === 'cristal'){ erro = SC.pedir(J.pers, String(m.cor || '')); if(!erro) aviso = 'Você recebeu um Soul Crystal. Use num mob com menos da metade da vida e derrube-o.'; }      /* [sa 26/12/2026] */
      else if(m.k === 'sa'){ const r = SC.montar(J.pers, String(m.uid || '').slice(0, 64), m.alvo | 0); erro = r.erro;
        if(!erro){ aviso = r.nome + ': efeito ' + r.efeito + ' colocado.'; J._st = null; mpIni(J); cpIni(J); enviaProg(J); envia(J, { t: 'saok', nome: r.nome, efeito: r.efeito }); avisaEnc(c, J); } }
      else if(m.k === 'vender'){ const r = Inv.vender(J.pers, String(m.uid || '').slice(0, 64)); erro = r.erro; if(!erro) aviso = 'Item vendido por ' + r.valor + ' Adena.'; }
      else if(m.k === 'venderesp'){ const r = Inv.venderEsp(J.pers, m.tudo ? 'tudo' : m.l); erro = r.erro; if(!erro) aviso = 'Você vendeu ' + r.n.toLocaleString('pt-BR') + (r.n > 1 ? ' itens' : ' item') + ' por ' + r.valor.toLocaleString('pt-BR') + ' Adena.'; }      /* [espolios] */
      else if(m.k === 'gk'){                                         /* Gatekeeper: cobra a taxa em Adena (precos do teleports.xml do aCis; os modos da Torre sao gratis) */
        const dst = String(m.dest || '').slice(0, 16), preco = GK_PRECO[dst];
        if(preco === undefined) erro = 'Destino desconhecido.';
        else if(J.pers.inv.adena < preco) erro = 'Adena insuficiente (precisa de ' + preco + ').';
        else { J.pers.inv.adena -= preco; gkOk = dst; if(J.volta) fimConj(c, J); if(preco) aviso = 'Você pagou ' + preco + ' Adena ao Gatekeeper.'; }
      }
      else erro = 'Pedido desconhecido.';
      if(!erro) Contas.grava(); envia(J, { t: 'inv', inv: J.pers.inv, erro: erro || undefined, aviso: aviso || undefined }); if(gkOk) envia(J, { t: 'gkok', dest: gkOk });
    }
    else if(m.t === 'resresp'){ const q = J.resPed; J.resPed = null; if(q && m.ok && q.ate > agora()) q.levanta(); }
    else if(m.t === 'usar'){                                         /* consumivel: o servidor gasta, confere a recarga e devolve o efeito */
      if(!J.pers || (m.id === 'pergaminho_volta' && (J.volta || (J.conj && !J.conj.quebra && agora() < J.conj.fim)))) return; if(SC.leC(m.id)){ const e = SC.usar(c, J, m.id, m.m | 0, agora()); if(e) envia(J, { t: 'chat', n: 'Sistema', m: e, c: 's' }); return; } const r = Inv.usar(J.pers, J, String(m.id || '').slice(0, 24), agora());
      if(r.erro){ envia(J, { t: 'inv', inv: J.pers.inv, erro: r.erro }); return; }
      if(r.ssAuto !== undefined){ Contas.grava(); envia(J, { t: 'chat', n: 'Sistema', m: (r.ssAuto ? 'Uso automatico de ' + r.nome + ' ligado.' + (r.grau ? ' Atencao: ' + r.grau + '.' : '') : 'Uso automatico de ' + r.nome + ' desligado.'), c: 's' }); envia(J, { t: 'inv', inv: J.pers.inv }); return; }      /* [soulshot 05/12/2026] liga/desliga como no L2 */
      Contas.grava(); let hp;
      if(r.cura && c.mapa !== 'masmorra' && !J.morto){ J.hp = Math.min(J.pmax, J.hp + Math.round(J.pmax * r.cura)); hp = J.hp; difunde(c, { t: 'cura', v: J.id, hp: J.hp }); }      /* PvP e cidade: a vida e do servidor */
      if(r.cura && !J.morto) difunde(c, { t: 'usafx', id: J.id, fx: 'it_healing_potion_ta' });      /* [pocao 01/01/2027] efeito nativo da Healing Potion (skill 2032) em quem bebe, visto por todos */
      if(r.revive){ const t2 = agora(); J.morto = false; J.cargas = 0; limpaBuffs(J); J.hp = Math.max(1, Math.round(J.pmax * r.revive)); J.imune = t2 + 2; hp = J.hp; difunde(c, { t: 'resp', id: J.id, x: r2(J.x), z: r2(J.z), hp: J.hp, pm: J.pmax, keep: 1 }); }      /* [pergaminho-res] levanta onde caiu */
      envia(J, { t: 'usou', id: r.id, nome: r.nome, cura: r.cura, conj: r.volta ? pergVolta(c, J) : undefined, revive: r.revive ? 1 : 0, hp }); envia(J, { t: 'inv', inv: J.pers.inv });
    }
    else if(m.t === 'attr'){                                         /* distribuir pontos de atributo: o servidor valida e devolve o estado (prog) */
      const t = agora(); if(t - (J.attrT || 0) < .1) return; J.attrT = t; if(J.pers && Prog.distribui(J.pers, m.v)) Contas.grava(); enviaProg(J);
    }
    else if(m.t === 'classe'){                                       /* [classes-l2] 28/11/2026: no Nv 20 a classe base do L2 (Fighter/Mystic) escolhe a classe final; definitivo */
      const P = J.pers, op = P && RAMO[P.classe];
      if(!op || !op.includes(String(m.c)) || (P.level | 0) < (NV_RAMO[P.classe] || 20)) return;
      P.classe = String(m.c); J.arma = P.classe; if(P.classe in { paladin: 1, darkavenger: 1, templeknight: 1, shillienknight: 1, knight: 1, elfknight: 1, palusknight: 1, phoenixknight: 1, hellknight: 1, evastemplar: 1, shillientemplar: 1 }) P.weapon = 'shield'; else if(P.weapon === 'shield') P.weapon = 'sword'; Contas.grava();      /* [elfos 05/12] Elf Knight -> Swordsinger larga o escudo */      /* [classes-l2] tank: espada e escudo */ J._st = null; J.cd = {}; J.conj = null; console.log('[classe] ' + J.nome + ' virou ' + P.classe); enviaProg(J); difunde(c, { t: 'classe_fx', id: J.id });
    }
    else if(m.t === 'attrreset'){                                    /* reset de pontos: sempre gratis */
      if(J.pers){ Prog.reseta(J.pers); Contas.grava(); } enviaProg(J);
    }
    else if(m.t === 'morte'){                                       /* morte estilo L2 num mapa aberto: perde um pouco de XP (nao na DG nem no PvP) */
      const t = agora(); if(!J.pers || c.mapa === 'pvp' || c.dg || t - (J.morteT || 0) < 8) return; J.morteT = t;
      if(J.mortoPorJog && t - J.mortoPorJog < 20 && !temKarma(J)){ envia(J, Object.assign({ t: 'prog', perdeu: 0, pvp: 1 }, Prog.info(J.pers))); return; }      /* [pk] morto por jogador: sem perda de XP (PK perde) */
      const v = Prog.perde(J.pers); Contas.grava(); envia(J, Object.assign({ t: 'prog', perdeu: v }, Prog.info(J.pers)));
    }
    else if(m.t === 'mhit'){                                        /* [mobs-servidor] dano do jogador num mob do servidor */
      const W = mundoDe(c); if(!W || J.morto) return; const t = agora(); J.mhT = (J.mhT || []).filter(x => t - x[0] < 1); const mid = m.id | 0; if(J.mhT.length >= 150 || J.mhT.filter(x => x[1] === mid).length >= 15) return; J.mhT.push([t, mid]); Pets.marcaMob(J, mid, t);      /* [tufao 25/11/2026] skill de area com varios hits (Tufao: 3 por giro): ate 15 hits/s em CADA mob e 150/s no total (antes 30/s no total cortava dano com 4+ mobs em volta) */
      if(mid >= Obras.BASE){ bateObra(c, J, mid, m, t); return; }      /* [siege etapa 2] portao ou torre */
      if(Siege.andamento() && defensor(J)){ const g = W.mobDe && W.mobDe(mid); if(g && g.guarda) return; }      /* [siege etapa 4] defensor nao bate nos proprios guardas */
      if(m.k === 'b' && !basicoDe(J) && t - (J.rtMobT || 0) > (m.h ? .1 : .2)){ if(!ritmoGolpe(J, 'rtMob', t, m.h)) return; J.rtMobT = t; J.rtMobI = mid; J.rtMobL = [mid]; } else if(m.k === 'b' && !basicoDe(J) && (mid === J.rtMobI || (J.rtMobL || []).includes(mid) || Inv.armaTipo(J.pers) !== 'POLE')) return; else if(m.k === 'b' && !basicoDe(J)) (J.rtMobL = J.rtMobL || []).push(mid);      /* [um-alvo 26/12/2026] dono: o ataque padrao pega um alvo so, como no L2; varios so com lanca */      /* [ritmo-l2] um golpe pega varios mobs no mesmo instante: conta uma vez so */
      let dn = +m.d || 0, nat = false, crN = false; const mo0 = NATIVO && W.mobDe ? W.mobDe(m.id | 0) : null;
      { const sg = m.k === 's' && mo0 && (SKILLS[J.arma] || [])[m.i | 0]; if(sg && sg.area && sg.area.gruda){      /* [veneno] o cliente diz quem estava na marca; daqui em diante o dano e do servidor */
          if(mo0.morto || J.ultSk !== J.arma + (m.i | 0) || t - (J.ultSkT || 0) > 4 || (sg.area.um && J.dotT === J.ultSkT) || Math.hypot(J.x - mo0.x, J.z - mo0.z) > (sg.range || 18) * 1.85 + 3) return; J.dotT = J.ultSkT; if(W.acorda) W.acorda(J, mid);
          continuo(mo0, sg, poderL2(sg, J), () => !mo0.morto && W.mobDe(mid) === mo0 && c.jog.get(J.id) === J, q => { const h0 = mo0.hp; W.hit({ id: J.id, x: mo0.x, z: mo0.z }, mid, q, agora(), true); envia(J, { t: 'mdan', id: mid, d: Math.max(1, Math.ceil(h0 - mo0.hp)), c: 0, dot: 1, fx: fxDot(sg) }); }); return; } }
      if(mo0 && mo0.T && mo0.T.l2 && !mo0.morto && (m.k === 's' || m.k === 'b')){ const r = danoMob(J, mo0, m, t); if(r){ dn = r.dano; nat = true; crN = r.crit; } }      /* [fase5] mob do L2: dano pela formula nativa (o cliente so informa qual golpe/skill acertou) */
      if(m.k === 'b' && nat && dn > 0 && J.ssUlt > 0 && !basicoDe(J) && !(m.h && J.meiaN === 2)) ssVe(J, { k: 'a', vm: mid, g: Inv.armaGrau(J.pers), c: crN ? 1 : undefined });
      const sr = m.k === 's' && mo0 && !mo0.morto && (SKILLS[J.arma] || [])[m.i | 0], hp0 = sr && sr.roubo && sr.proj ? mo0.hp : 0;
      if(mo0 && mo0.T && mo0.T.l2 && !mo0.morto && Math.hypot(J.x - mo0.x, J.z - mo0.z) <= Mobs.alcance()){ const q = Math.max(0, Math.min(nat ? 90000 : 2500, dn | 0)); if(q > 0) envia(J, { t: 'mdan', id: mid, d: mo0.T.armor ? Math.max(1, Math.round(q * .85)) : q, c: crN ? 1 : 0 }); }      /* [dano-tela 25/12] REGRA: tirou vida, manda numero; venha de onde vier (golpe, skill, zona, projetil) e com o valor que saiu de verdade */
      const mo = W.hit(J, m.id | 0, dn, t, nat); if(nat && dn > 0 && mo0){ if(m.k === 'b' && !basicoDe(J)){ SC.golpeou(J, dn); if(crN && !mo && !(m.h && J.meiaN === 2)) SC.critou(c, J, mo0, true, t); } else if(!mo && (m.k === 'b' || (sr && /MDAM|DRAIN/.test(sr.l2tipo || '')))) SC.magiaMa(c, J, mo0, true, t); }      /* [sa] */ if(hp0 > 0) drena(c, J, mo0.x, mo0.z, Math.max(0, hp0 - Math.max(0, mo0.hp)) * sr.roubo, sr.l2id); if(mo){ abateMundo(c, W, mo); if(W.aoMatar) W.aoMatar(mo); }
      else if(m.k === 's' && mo0 && !mo0.morto && NATIVO){ const s2 = (SKILLS[J.arma] || [])[m.i | 0]; if(s2 && s2.l2id && skAceita(J, m.i | 0, s2, t) && Math.hypot(J.x - mo0.x, J.z - mo0.z) <= Mobs.alcance()){ if(semDano(s2)){ if(W.acorda) W.acorda(J, mid); } else { const lt = nat && dn > 0 && !SC.imune(mo0) && !(mo0.guarda) && mo0.T && mo0.T.l2 && golpeLetal(J, s2, mo0, (J.skOk || {})[J.arma + (m.i | 0)] || 0), al = lt === 2 ? mo0.hp - 1 : lt === 1 ? mo0.hp / 2 : 0; if(al >= 1){ const q = Math.floor(al / (mo0.T.armor ? .85 : 1)); W.hit(J, mid, q, t, true); envia(J, { t: 'mdan', id: mid, d: Math.floor(al), c: 1 }); envia(J, { t: 'mfxr', k: 'letal', id: mid, ok: 1 }); } efeitos2(c, J, mo0, s2.l2id, (J.skOk || {})[J.arma + (m.i | 0)] || t, t, W); } } }
    }
    else if(m.t === 'mrefl'){                                       /* [24/12/2026] Reflect Damage / Blazing Skin contra mob: o jogador avisa que o golpe entrou; o valor e o que o SERVIDOR mandou */
      const W = mundoDe(c), t = agora(), u = J.mdU && J.mdU[m.de | 0], mo = W && W.mobDe && W.mobDe(m.de | 0); if(!u || J.morto || t - u.t > 3 || !mo || mo.morto) return; delete J.mdU[m.de | 0];
      const rd = reflete(J, t, !mo.T.ranged && Math.hypot(mo.x - J.x, mo.z - J.z) < 5); if(!(rd > 0)) return; const q = Math.max(1, Math.round(u.d * rd / 100)), mt = W.hit(J, mo.id, q, t, true); envia(J, { t: 'mdan', id: mo.id, d: q, c: 0 }); if(mt){ abateMundo(c, W, mt); if(W.aoMatar) W.aoMatar(mt); }
    }
    else if(m.t === 'fenix'){ if(J && !J.morto) usaFenix(J, agora()); }      /* [05/12/2026] Soul of the Phoenix gasto na morte por mob (o cliente levantou) */
    else if(m.t === 'mfx'){                                         /* [puxao] efeito de skill num mob do servidor (hoje: k 'puxa' = Corrente de Puxao do Guardiao) */
      const W = mundoDe(c); if(!W || J.morto || (m.k !== 'puxa' && m.k !== 'dorme' && m.k !== 'prende' && m.k !== 'medo') || typeof W.puxa !== 'function') return; const t = agora(); const sCt = m.k !== 'puxa' && ctrlAceito(J, m.id | 0, m.k, t); if(m.k !== 'puxa' && !sCt) return; if(sCt && sCt.l2id && !sCt.area){ const q = W.mobDe && W.mobDe(m.id | 0); if(q && Math.hypot(q.x - J.x, q.z - J.z) > (sCt.range || 4) + (sCt.proj ? 8 : 4)) return; }      /* o alcance e a raca sao os da skill no servidor, nao os que o cliente diz */ J.mfT = (J.mfT || []).filter(x => t - x < 1); if(J.mfT.length >= 12) return; J.mfT.push(t);
      if(m.k === 'dorme'){ const r = W.dorme(J, m.id | 0, Math.max(.5, Math.min(2, +m.s || 2)), t); if(r) envia(J, { t: 'mfxr', k: m.a ? 'stun' : 'dorme', id: m.id | 0, ok: r.ok ? 1 : 0, mt: r.motivo || '' }); return; }      /* [elemental] Sleep / Sleeping Cloud: o mob dorme (para de agir) ate 2 s */
      if(m.k === 'prende' || m.k === 'medo'){ if(typeof W.controla !== 'function') return; const mL = sCt && sCt.l2id && W.mobDe && W.mobDe(m.id | 0), r = W.controla(J, m.id | 0, m.k, Math.max(.5, Math.min(2, +m.s || 2)), t, (sCt && sCt.l2id ? sCt.so : typeof m.so === 'string' && m.so) || ''); if(r && r.ok && mL && mL.hp > 1 && letal(J, sCt, mL)){ const q = Math.floor((mL.hp - 1) / (mL.T.armor ? .85 : 1)); W.hit(J, mL.id, q, t, true); envia(J, { t: 'mdan', id: mL.id, d: q, c: 1 }); envia(J, { t: 'mfxr', k: 'letal', id: mL.id, ok: 1, mt: '' }); return; } if(r) envia(J, { t: 'mfxr', k: m.k, id: m.id | 0, ok: r.ok ? 1 : 0, mt: r.motivo || '' }); return; }      /* [05/12/2026] Shackle / Horror */
      const r = W.puxa(J, m.id | 0, +m.x || 0, +m.z || 0, t); if(r) envia(J, { t: 'mfxr', k: 'puxa', id: m.id | 0, ok: r.ok ? 1 : 0, mt: r.motivo || '' });
    }
    else if(m.t === 'novato'){ const r = Novato.pede(c, J, agora()); if(r !== null) envia(J, { t: 'novato', m: r }); }      /* [01/01/2027] Newbie Guide: magia de apoio */
    else if(m.t === 'siege'){                                       /* [siege] Arauto de Dion: ver a inscricao e entregar a Insignia do Trono */
      const t = agora(), k = m.k === 'entregar' ? 'entregar' : 'ver', marca = 'sgT_' + k; if(!J.pers || t - (J[marca] || 0) < .3) return; J[marca] = t;      /* freio por tipo: entregar logo apos abrir nao pode ser ignorado */
      const meu = Clas.de(J.pers), P = meu && (Clas.principalDe(meu) || meu);      /* quem e aliado soma para o principal */
      let erro = '', ok = '';
      if(k === 'entregar'){
        const N = Admin.arautoDion(), tem = (J.pers.inv && J.pers.inv.consum && J.pers.inv.consum[Siege.ITEM]) | 0, n = Math.min(tem, Math.max(0, Math.floor(+m.n || 0) || tem));
        if(J.mapa !== 'cidade' || !N || Math.hypot(J.x - N.x, J.z - N.z) > 9) erro = 'Fale com o Arauto de Dion para entregar.';
        else if(!P) erro = 'Você precisa estar em um clã para entregar.'; else if(!n) erro = 'Você não tem nenhuma Insígnia do Trono.';
        else { erro = Siege.entregar(P.id, J.pers.id, J.nome, n, meu.id); if(!erro){ Inv.tirar(J.pers, Siege.ITEM, n); Contas.grava(); envia(J, { t: 'inv', inv: J.pers.inv }); ok = n + ' Insígnia(s) do Trono entregue(s) para o clã ' + P.nome + '.'; } }
      }
      const E = Siege.estado(), I = P && Siege.inscricaoDe(P.id);
      envia(J, { t: 'siege', erro, ok, fechaEm: E.fechaEm, fechado: E.fechado, agenda: E.agenda, andamento: E.andamento, vagas: E.vagas, min: E.cfg.minMembros, nvMin: E.cfg.claSiege, tem: (J.pers.inv && J.pers.inv.consum && J.pers.inv.consum[Siege.ITEM]) | 0,
        cla: P ? { nome: P.nome, sigla: P.sigla, nivel: ClaNv.nivel(P), membros: Clas.totalAlianca(P), sou: P === meu ? 'principal' : 'aliado', total: I ? I.total : 0, meu: I && I.quem[J.pers.id] ? I.quem[J.pers.id].n : 0 } : null,
        ranking: E.classificacao.slice(0, 10).map(c => ({ sigla: c.sigla, nome: c.nome, total: c.total, membros: c.membros, nivel: c.nivel, apto: c.apto, dentro: c.dentro })) });
    }
    else if(m.t === 'cla'){                                         /* [cla] criar / convidar / aceitar / recusar / sair / expulsar / ver */
      const t = agora(), k = String(m.k || ''), marca = k === 'ver' ? 'claVerT' : 'claT'; if(!J.pers || t - (J[marca] || 0) < .3) return; J[marca] = t; let erro = '';      /* freio separado: abrir a janela e clicar logo em seguida nao pode ser ignorado */
      const sis = (Q, txt) => envia(Q, { t: 'chat', n: 'Sistema', m: txt, c: 's' });
      if(k === 'ver'){ enviaCla(J); return; }
      if(k === 'criar' || k === 'subir' || k === 'tarefa' || k === 'aprender'){      /* [cla-npc] como no L2: o cla e criado e evoluido falando com o NPC */
        const N = Admin.claDion();
        if(J.mapa !== 'cidade' || !N || Math.hypot(J.x - N.x, J.z - N.z) > 9){ erro = 'Fale com o Mestre de Clãs, no centro de Dion.'; sis(J, erro); envia(J, { t: 'claerro', m: erro }); return; } }
      if(k === 'criar'){ erro = Clas.criar(J.pers, String(m.nome || '').slice(0, 20), String(m.sigla || '').slice(0, 6));
        if(!erro){ Contas.grava(); envia(J, { t: 'inv', inv: J.pers.inv }); avisaTag(J); sis(J, 'Clã ' + Clas.de(J.pers).nome + ' [' + Clas.de(J.pers).sigla + '] criado.'); } }
      else if(k === 'convidar'){ const C = Clas.de(J.pers), V = c.jog.get(m.to | 0);
        if(!C) erro = 'Você não está em um clã.'; else if(C.lider !== J.pers.id) erro = 'Só o líder convida.'; else if(!V || !V.pers) erro = 'Jogador não encontrado.'; else if(Clas.de(V.pers)) erro = V.nome + ' já está em um clã.';
        else { V.claInv = { id: C.id, ate: t + 20 }; envia(V, { t: 'clareq', de: J.id, nome: J.nome, cla: C.nome + ' [' + C.sigla + ']' }); sis(J, 'Convite de clã enviado para ' + V.nome + '.'); } }
      else if(k === 'aceitar'){ const I = J.claInv; J.claInv = null; if(!I || t > I.ate) erro = 'O convite expirou.'; else { const C = Clas.porId(I.id); erro = Clas.entrar(C, J.pers);
        if(!erro){ Contas.grava(); avisaTag(J); atualizaClaStatus(J); for(const o of membrosOnline(C)){ enviaCla(o); sis(o, J.nome + ' entrou no clã.'); } } } }
      else if(k === 'recusar'){ J.claInv = null; J.aliInv = null; return; }
      else if(k === 'subir' || k === 'tarefa' || k === 'aprender'){      /* [cla-nivel] so o lider; quem valida e cla_nivel.js */
        const C = Clas.de(J.pers), id = m.id | 0;
        erro = k === 'subir' ? ClaNv.subir(C, J.pers, Siege.cfg()) : k === 'tarefa' ? ClaNv.iniciarTarefa(C, J.pers) : ClaNv.aprender(C, J.pers, id);
        if(!erro){ Clas.grava(); Contas.grava();
          const txt = k === 'subir' ? 'O clã subiu para o nível ' + ClaNv.nivel(C) + '!' : k === 'tarefa' ? 'Tarefa do clã iniciada: ' + ClaNv.tarefaDe(C).nome + '.' : 'O clã aprendeu ' + ClaNv.SKILLS[id].nome + '.';
          if(k === 'subir') envia(J, { t: 'inv', inv: J.pers.inv });
          for(const o of membrosOnline(C)){ sis(o, txt); if(k === 'aprender') atualizaClaStatus(o); enviaCla(o); } } }
      else if(k === 'aliar'){ const C = Clas.de(J.pers), V = c.jog.get(m.to | 0), D2 = V && V.pers ? Clas.de(V.pers) : null;      /* [siege] convite de alianca: lider -> lider, os dois no mesmo canal (como no L2) */
        if(!C || C.lider !== J.pers.id) erro = 'Só o líder convida para a aliança.'; else if(!D2 || D2.lider !== V.pers.id) erro = 'Escolha o líder de outro clã.';
        else { erro = Clas.podeAliar(C, D2); if(!erro){ V.aliInv = { id: C.id, ate: t + 20 }; envia(V, { t: 'clareq', de: J.id, nome: J.nome, cla: C.nome + ' [' + C.sigla + ']', alianca: 1 }); sis(J, 'Convite de aliança enviado para ' + V.nome + '.'); } } }
      else if(k === 'aceitar_alianca'){ const I = J.aliInv; J.aliInv = null; const meu = Clas.de(J.pers);
        if(!I || t > I.ate) erro = 'O convite expirou.'; else if(!meu || meu.lider !== J.pers.id) erro = 'Só o líder aceita a aliança.';
        else { const P2 = Clas.porId(I.id); erro = Clas.aliar(P2, meu); if(!erro) for(const o of membrosOnline(P2).concat(membrosOnline(meu))){ enviaCla(o); sis(o, 'Aliança formada: ' + P2.nome + ' e ' + meu.nome + '.'); } } }
      else if(k === 'romper'){ const meu = Clas.de(J.pers), outro = meu && (Clas.aliadoDe(meu) || Clas.principalDe(meu)); erro = Clas.romper(J.pers);
        if(!erro) for(const o of membrosOnline(meu).concat(membrosOnline(outro))){ enviaCla(o); sis(o, 'A aliança foi desfeita.'); } }
      else if(k === 'sair'){ const C = Clas.de(J.pers); erro = Clas.sair(J.pers); if(!erro){ Contas.grava(); avisaTag(J); atualizaClaStatus(J); enviaCla(J); sis(J, 'Você saiu do clã.'); for(const o of membrosOnline(C)){ enviaCla(o); sis(o, J.nome + ' saiu do clã.'); } } }
      else if(k === 'expulsar'){ const C = Clas.de(J.pers), pid = String(m.pid || '').slice(0, 40), alvoJ = jogadoresOnline().find(o => o.pers.id === pid);
        erro = Clas.expulsar(J.pers, pid, id => alvoJ ? alvoJ.pers : Contas.persPorId(id));
        if(!erro){ Contas.grava(); if(alvoJ){ avisaTag(alvoJ); atualizaClaStatus(alvoJ); enviaCla(alvoJ); sis(alvoJ, 'Você foi expulso do clã.'); } for(const o of membrosOnline(C)) enviaCla(o); } }
      else erro = 'Pedido desconhecido.';
      if(erro){ sis(J, erro); envia(J, { t: 'claerro', m: erro }); } else enviaCla(J);
    }
    else if(m.t === 'mconv'){                                       /* [moradores] jogador conversa com um morador (Claude ou frases prontas) */
      const t = agora(); if(c.mapa !== 'cidade' || t - (J.convT || 0) < 2.5) return; J.convT = t;
      Moradores.conversa(J, m.n | 0, String(m.m || '').slice(0, 160), t).then(r => {
        if(!r) return; if(r.erro){ envia(J, { t: 'chat', n: 'Sistema', m: r.erro, c: 's' }); return; }
        envia(J, { t: 'mresp', n: r.m.n, m: r.r }); difunde(c, { t: 'mfala', n: r.m.n, m: r.r }, J);
      }).catch(e => console.error('moradores: conversa', e.message));
    }
    else if(m.t === 'mtaunt'){ const W = mundoDe(c); if(W && !J.morto) W.taunt(J, Math.min(12, +m.r || 10), agora()); }
    else if(m.t === 'xp'){
      if(c.mapa !== 'masmorra') return;                             /* [auditoria 13/11] so a DG antiga por salas (mobs no navegador) usa o 'matei X'; cidade, pvp e mapas abertos nao */
      if(c.dgsW || !XP_SALAS[String(m.tipo || '')] || (m.tipo === 'boss' && c.baium)) return;      /* ondas da Torre e Baium ja sao do servidor (abateMundo / bhit) */
      if(MAPAS[c.mapa].aberto) return;                               /* [mobs-servidor] mapa aberto: o XP sai do servidor (abateMundo), nao do "matei X" do cliente */                                          /* "matei X": o ganho vem da tabela do servidor, nao do cliente; limite de ritmo contra spam */
      const t = agora(); J.xpT = (J.xpT || []).filter(x => t - x < 60); if(J.xpT.length >= 30 || (J.xpT.length && t - J.xpT[J.xpT.length - 1] < .15)) return; J.xpT.push(t);
      const tipo = String(m.tipo || '').slice(0, 24), dif = String((c.dg && c.dg.key) || m.dif || 'normal').slice(0, 12); if(!/^[a-z0-9_]{1,24}$/.test(tipo)) return;
      const quem = (c.mapa === 'masmorra' && c.gid) ? [...c.jog.values()].filter(o => o.pers) : (J.pers ? [J] : []);
      for(const o of quem){ const v = Prog.xpAbate(dif, tipo, o.pers.level); if(tipo !== 'boss') ganhaXp(o, v); premia(o, tipo, dif, v); karmaMob(o, v); }      /* [baium] o Baium nao da XP, so a recompensa (item garantido + adena); v so entra na conta da adena */      /* grupo: todo mundo ganha, cada um pela sua diferenca de nivel */
    }
    else if(m.t === 'dgs' && c.mapa === 'masmorra'){                      /* [dg-servidor] o cliente pede os mobs da DG da Torre ao servidor (ini), reinicia sozinho (reset) ou sai (fim) */
      const k = String(m.k || '').slice(0, 8);
      if(k === 'ini'){
        const key = String(m.key || '').slice(0, 8);
        if(!Mobs.dgTorreOk(key)){ envia(J, { t: 'dgs', k: 'nao' }); return; }
        if(!c.dgsW || c.dgsW.chave !== key){
          const W = c.dgsW = Mobs.criaDg(key);
          if(W){ W.evento = o => difunde(c, o); W.fere = (Q, ev) => { if(Q.dono) return ev.sk && ev.sk.deb ? 0 : Pets.apanha(W, Q, ev, agora()); if(c.jog.get(Q.id) === Q && !Q.morto && !Q.godMode) fereMob(c, W, Q, ev); }; W.tele = o => difunde(c, o); W.tiro = (mo, Q, s) => difunde(c, { t: 'mtiro', id: mo.id, a: Q.id, s: Math.round(s * 100) / 100 }); }      /* dano e projetil dos mobs da DG */
        }
        if(!c.dgsW){ envia(J, { t: 'dgs', k: 'nao' }); return; }
        envia(J, c.dgsW.estado('ok'));
      }
      else if(k === 'reset'){ if(c.dgsW && c.jog.size === 1) c.dgsW.reiniciar(); }        /* so quando esta sozinho: em grupo o mundo continua e quem caiu volta no inicio */
      else if(k === 'fim'){ c.dgsW = null; c.baium = null; }
      else if(k === 'baium'){                                                          /* [baium-servidor] o cliente acordou o Baium e pede a luta ao servidor */
        const chave = String(m.dif || 'duelo').slice(0, 8); if(!baiumOk(chave)){ envia(J, { t: 'dgs', k: 'bnao' }); return; }
        if(!c.baium || c.baium.chave !== chave || (m.novo && c.baium.dead)){            /* luta nova: primeira vez, outra dificuldade, ou recomeco depois de morrer/ganhar */
          const B = c.baium = new Baium(chave, +m.x, +m.z, J);
          B.dano = (P, ev) => { if(c.jog.get(P.id) === P && !P.morto) envia(P, ev); };
          B.raio = (x, z, ms) => difunde(c, { t: 'dg', k: 'bolt', x, z, ms });      /* [baium-fx] 'ms' = atraso (o campo t e o tipo: com t o raio nunca chegava ao cliente) */
          B.snapFn = o => difunde(c, o);
        }
        envia(J, { t: 'dgs', k: 'bok', hp: Math.round(c.baium.hp), mx: c.baium.max, dead: c.baium.dead ? 1 : 0 });
      }
      else if(k === 'bhit'){                                                           /* golpe no Baium: d = dano, gd = dano na guarda dele, l = lanca */
        const B = c.baium; if(!B || J.morto) return; const t = agora(); J.bhT = (J.bhT || []).filter(x => t - x < 1); if(J.bhT.length >= 30) return; J.bhT.push(t);
        if(B.hit(+m.d || 0, +m.gd || 6, !!m.l) && B.chave !== 'duelo'){                                    /* morreu: recompensa (item garantido + adena) para quem esta na luta; o Baium nao da XP */
          for(const P of c.jog.values()){ if(!P.pers) continue; const v = Math.max(1, Prog.xpAbate(B.dif, 'boss', P.pers.level)); premia(P, 'boss', B.dif, v); }
          claChefe(c, 'boss');
        }
      }
      else if(k === 'parry'){ if(c.baium) c.baium.parry(J.id); }
      else if(k === 'taunt'){ if(c.baium && !J.morto) c.baium.provoca(J, Math.min(12, +m.r || 10), agora()); }
    }
    else if(m.t === 'dg' && c.mapa === 'masmorra' && c.gid){            /* sincronia da dungeon em grupo: o LIDER manda o estado, os outros mandam o que fizeram */
      const g = grupos.get(c.gid); if(!g) return; const k = String(m.k || '').slice(0, 12), souLider = g.lider === J.sid, o = Object.assign({}, m, { t: 'dg', k, de: J.id });
      if(souLider){
        if(!/^(start|snap|clear|end|boss|mdmg|proj|bsnap|room|bolt)$/.test(k)) return;
        if(k === 'start'){ c.dg = { key: String(m.key || '').slice(0, 12), id: ++dgSeq }; g.dg = { key: c.dg.key, id: c.dg.id, canal: c.n }; for(const mm of g.membros.values()) if(mm.J && mm.J !== J && mm.J.canalRef !== c) envia(mm.J, { t: 'dgconvite', key: c.dg.key, id: c.dg.id, nome: J.nome }); envieGrupo(g); }      /* puxa os membros AGORA; o estado do grupo repete (reforco) */
        else if(k === 'boss' && c.dg) c.dg.boss = 1; else if(k === 'clear' && c.dg) c.dg.clear = 1; else if(k === 'end'){ c.dg = null; c.dgsW = null; c.baium = null; g.dg = null; envieGrupo(g); }
        if(k === 'mdmg'){ o.dmg = Math.max(0, Math.min(800, +m.dmg || 0)); const V = c.jog.get(m.to | 0); if(V) envia(V, o); return; }
        difunde(c, o, J);
      } else {
        if(!/^(hit|bhit)$/.test(k)) return; o.d = Math.max(0, Math.min(5000, +m.d || 0));
        const L = [...c.jog.values()].find(x => x.sid === g.lider); if(L) envia(L, o);
      }
    }
    else if(m.t === 'roll'){ J.imune = agora() + .34; }
    else if((m.t === 'bot_cmd' || m.t === 'admin_cmd' || m.t === 'set_team') && !Admins.ehAdmin(J.contaChave)){         /* [trava-admin] so super admin */
      const t = agora(); if(t - (J.ultNegaAdm || 0) > 3){ J.ultNegaAdm = t; envia(J, { t: 'chat', n: 'Sistema', m: 'Sem permissão de administrador.' + (J.contaChave ? ' (conta: ' + J.contaChave + ')' : ''), c: 's' }); }
      console.log(`[admin] NEGADO ${m.t} de ${J.nome} (${J.contaChave || 'sem conta'})`);
    }
    else if(m.t === 'set_team'){                                    /* [times] definir Time Azul ('A'), Vermelho ('B') ou Neutro ('') */
      const team = (m.team === 'A' || m.team === 'B') ? m.team : '';
      J.team = team;
      difunde(c, { t: 'team_st', id: J.id, team: J.team });
      const nomeTime = team === 'A' ? 'Time Azul' : (team === 'B' ? 'Time Vermelho' : 'Neutro (Sem Time)');
      envia(J, { t: 'chat', n: 'Sistema', m: `Você agora faz parte do ${nomeTime}.`, c: 's' });
    }
    else if(m.t === 'bot_cmd'){ Fakes.executa(c, J, m); }
    else if(m.t === 'admin_cmd'){ Admin.executa(c, J, m); }
    else if(m.t === 'selo'){ const t = agora(); if(t - (J.seloT || 0) > .5){ J.seloT = t; pedeSelo(c, J, m); } }      /* [siege etapa 4] */
    else if(m.t === 'chat'){ const t = agora(); if(t - J.ultChat > .3){ J.ultChat = t; const txt = String(m.m || '').slice(0, 120).trim();      /* chat: geral = canal; c:'g' = grupo (em qualquer mapa) */
      if(txt && (txt.startsWith('/time') || txt.startsWith('/team'))){
        const partes = txt.split(/\s+/), arg = (partes[1] || '').toLowerCase();
        let team = '';
        if(arg === 'azul' || arg === 'blue' || arg === 'a' || arg === '1') team = 'A';
        else if(arg === 'vermelho' || arg === 'red' || arg === 'b' || arg === '2') team = 'B';
        else if(arg === 'neutro' || arg === 'nenhum' || arg === 'none' || arg === '0' || arg === 'sair') team = '';
        else { envia(J, { t: 'chat', n: 'Sistema', m: 'Use: /time azul | /time vermelho | /time neutro', c: 's' }); return; }
        J.team = team; difunde(c, { t: 'team_st', id: J.id, team: J.team });
        const nomeTime = team === 'A' ? 'Time Azul' : (team === 'B' ? 'Time Vermelho' : 'Neutro (Sem Time)');
        envia(J, { t: 'chat', n: 'Sistema', m: `Você agora faz parte do ${nomeTime}.`, c: 's' }); return;
      }
      if(txt && Admin.ehComando(txt)){
        if(!Admins.ehAdmin(J.contaChave)){ envia(J, { t: 'chat', n: 'Sistema', m: 'Sem permissão de administrador.' + (J.contaChave ? ' (conta: ' + J.contaChave + ')' : ''), c: 's' }); console.log(`[admin] NEGADO comando de ${J.nome} (${J.contaChave || 'sem conta'}): ${txt.slice(0, 40)}`); return; }
        Admin.comando(c, J, txt); return; }
      if(txt && (txt.startsWith('/bot') || txt.startsWith('/fake') || txt === '/painel' || txt.startsWith('/1v1') || txt.startsWith('/duelo'))){ Fakes.comando(c, J, txt); return; }
      if(txt && m.c === 'g'){ const g = grupoDe(J); if(!g) envia(J, { t: 'chat', n: 'Sistema', m: 'Voce nao esta em um grupo.', c: 's' }); else for(const mm of g.membros.values()) if(mm.J) envia(mm.J, { t: 'chat', n: J.nome, m: txt, c: 'g' }); }
      else if(txt && m.c === 'c'){ const C = Clas.de(J.pers); if(!C) envia(J, { t: 'chat', n: 'Sistema', m: 'Você não está em um clã.', c: 's' }); else for(const o of membrosOnline(C)) envia(o, { t: 'chat', n: J.nome, m: txt, c: 'c' }); }      /* [cla] chat do cla (@) */
      else if(txt) difunde(c, { t: 'chat', n: J.nome, m: txt, team: J.team }); } }
    else if(m.t === 'ping') envia(J, { t: 'pong', c: m.c });
    else if(m.t === 'duel' && (c.mapa === 'cidade' || c.mapa === 'dion') && !J.duelo){                          /* desafia outro jogador (precisa estar perto) */
      const V = c.jog.get(m.to | 0); if(!V || V === J || V.duelo || Math.hypot(V.x - J.x, V.z - J.z) > 20) return;
      V.pedidoDe = J.id; V.pedidoT = agora() + DUELO_PEDIDO_S; envia(V, { t: 'duelreq', de: J.id, nome: J.nome }); envia(J, { t: 'duelsent', para: V.id, nome: V.nome });
    } else if(m.t === 'duelok' && (c.mapa === 'cidade' || c.mapa === 'dion') && !J.duelo){
      const A = c.jog.get(J.pedidoDe | 0); J.pedidoDe = 0; if(!A || A.duelo || agora() > J.pedidoT) return; const ini = agora() + DUELO_CONTAGEM;
      A.duelo = { com: J.id, inicio: ini, fim: 0, reset: 0 }; J.duelo = { com: A.id, inicio: ini, fim: 0, reset: 0 }; A.hp = A.pmax; J.hp = J.pmax; cpCheio(A); cpCheio(J);
      difunde(c, { t: 'duelstart', a: A.id, b: J.id, na: A.nome, nb: J.nome, seg: DUELO_CONTAGEM });
    } else if(m.t === 'duelno'){ const A = c.jog.get(J.pedidoDe | 0); J.pedidoDe = 0; if(A) envia(A, { t: 'duelrecusou', nome: J.nome }); }
    else if(m.t === 'pinvite'){                                       /* convida alguem do mesmo canal para o grupo */
      const V = c.jog.get(m.to | 0); if(!V || V === J || V.party || Math.hypot(V.x - J.x, V.z - J.z) > 60) return;
      const g = grupoDe(J); if(g && (g.membros.size >= PARTY_MAX || g.lider !== J.sid)) return;                       /* so o lider convida; grupo cheio */
      V.pInv = { de: J.id, ate: agora() + 20 }; envia(V, { t: 'preq', de: J.id, nome: J.nome }); envia(J, { t: 'psent', para: V.id, nome: V.nome });
    } else if(m.t === 'pok'){
      const A = J.pInv && agora() < J.pInv.ate ? c.jog.get(J.pInv.de) : null; J.pInv = null; if(!A || J.party) return;
      let g = grupoDe(A); if(!g){ g = { id: proxGrupo++, lider: A.sid, membros: new Map([[A.sid, { nome: A.nome, J: A, ausente: 0 }]]) }; grupos.set(g.id, g); A.party = g.id; }
      if(g.membros.size >= PARTY_MAX) return; g.membros.set(J.sid, { nome: J.nome, J, ausente: 0 }); J.party = g.id; envieGrupo(g); juntaNaMasmorra(g);
    } else if(m.t === 'pno'){ const A = J.pInv ? c.jog.get(J.pInv.de) : null; J.pInv = null; if(A) envia(A, { t: 'prec', nome: J.nome }); }
    else if(m.t === 'ploot'){ const g = grupoDe(J), r = m.r | 0; if(g && g.lider === J.sid && r >= 0 && r <= 2 && r !== (g.loot | 0)){ g.loot = r; envieGrupo(g); for(const mm of g.membros.values()) if(mm.J) envia(mm.J, { t: 'chat', n: 'Sistema', c: 's', m: 'Divisão dos itens do grupo: ' + ['quem pega fica', 'sorteio', 'por vez'][r] + '.' }); } }      /* [chao] regra do lider (LootRule do aCis) */
    else if(m.t === 'jogar'){ const t = agora(); if(t - (J.jogT || 0) < .5) return; J.jogT = t; const e = Chao.joga(c, J, m.q, m.x, m.z); if(e && J.pers) envia(J, { t: 'inv', inv: J.pers.inv, erro: e }); }      /* [adena 02/01/2027] */
    else if(m.t === 'pegar'){ const t = agora(); if(t - (J.pegT || 0) < .12) return; J.pegT = t; Chao.pega(c, J, m.id | 0); }
    else if(m.t === 'pleave'){ tiraDoGrupo(J.sid, J, 'saiu'); }
    else if(m.t === 'pkick'){ const g = grupoDe(J); if(g && g.lider === J.sid){ const alvo = [...g.membros].find(([sid, mm]) => mm.J && mm.J.id === (m.to | 0)); if(alvo && alvo[0] !== J.sid) tiraDoGrupo(alvo[0], alvo[1].J, 'expulso'); } }
    else if(m.t === 'dueldesiste' && J.duelo && !J.duelo.fim){ const V = c.jog.get(J.duelo.com); fimDuelo(c, J, V, 'desistiu'); }
  };
  ws.on('close', () => { clearInterval(lim); sai(); });
  let fora = false;
  function sai(){      /* tira o personagem do mundo uma vez so: conexao fechou ou ele entrou de novo por outra */
    if(J && c && !fora){ fora = true;
      if(J.duelo && !J.duelo.fim){ const V = c.jog.get(J.duelo.com); fimDuelo(c, J, V, 'saiu'); if(V) V.duelo = null; }
      const gg = grupoDe(J); if(gg){ const mm = gg.membros.get(J.sid); if(mm && mm.J === J){ mm.J = null; mm.ausente = agora(); envieGrupo(gg); } }          /* grupo guarda o lugar por 90 s */
      if(c.mapa === 'masmorra' && c.dg){ const gg = c.gid && grupos.get(c.gid); if(!gg || gg.lider === J.sid){ difunde(c, { t: 'dg', k: 'end', de: J.id }, J); c.dg = null; if(gg){ gg.dg = null; envieGrupo(gg); } } }      /* o lider saiu: a dungeon acaba para todos */
      guardaVolta(c, J); if(posSuja){ posSuja = false; Contas.grava(); }
      c.jog.delete(J.id); difunde(c, { t: 'l', id: J.id }); console.log(`- ${J.nome} ${c.mapa} canal ${c.n} [${c.jog.size}/${CAP}]`);
    }
  }
  ws.on('error', () => {});
});
setInterval(() => {
  wss.clients.forEach(ws => {
    if(!ws.isAlive) return ws.terminate();
    ws.isAlive = false;
    try { ws.ping(); } catch(_) {}
  });
}, 30000);

/* ---- laco do servidor: reaparecimento, duelos e fotos do mundo (so quem esta perto, ate AOI m) ---- */
let tick = 0;
const MET = process.env.METRICAS === '1' ? { n: 0, soma: 0, max: 0, t: agora() } : null;      /* METRICAS=1: tempo do laco no log a cada 30 s */
const Novato = require('./novato.js'); Novato.liga({ SL2, Pets, lugar: () => Admin.novatoDion(), agora: () => agora(), poeBuff: (...a) => poeBuff(...a), difunde: (...a) => difunde(...a), ajudaFlag: (...a) => ajudaFlag(...a) });
/* [alcance-l2 01/01/2027] regulagem do painel: aplica ao ligar e na hora em que muda, avisando quem esta jogando */
function aplicaAlcance(){ const R = Prog.Rates.get(); Alc.cfg([R.AlcanceArco, R.AlcanceMagia]); Mobs.alcance(Alc.max() + 6); }
Prog.Rates.aoMudar(mud => { if(mud.ReNoS) for(const L of Object.values(canais)) for(const c of L) difunde(c, { t: 're', re: mud.ReNoS[1] }); });      /* [re-no-s 01/01/2027] chave do painel: vale na hora */
aplicaAlcance(); Prog.Rates.aoMudar(mud => { if(!mud.AlcanceArco && !mud.AlcanceMagia) return; aplicaAlcance(); for(const L of Object.values(canais)) for(const c of L) for(const J of c.jog.values()) if(!J.isBot){ envia(J, { t: 'alc', alc: Alc.cfg() }); enviaProg(J); } });
Pets.liga({ SL2, curaJog: (...a) => curaJog(...a), envia: (...a) => envia(...a), difunde: (...a) => difunde(...a), comBuffs: (...a) => comBuffs(...a), bSt: (...a) => bSt(...a), poeBuff: (...a) => poeBuff(...a), statusMob: (...a) => statusMob(...a), statusDe: (...a) => statusDe(...a), aliadoDe: (...a) => aliadoDe(...a), mundoDe: (...a) => mundoDe(...a), mobsDoMundo: (...a) => mobsDoMundo(...a), abateMundo: (...a) => abateMundo(...a), fere: (...a) => fere(...a), ccJog: (...a) => ccJog(...a) });      /* [pets] */
setInterval(() => {
  const t0m = MET ? process.hrtime.bigint() : 0n;
  tick++; const t = agora(); for(const cp of todosCanais()) passaProj(cp, t);
  const jogsCid = []; for(const cc of canais.cidade) for(const Jc of cc.jog.values()) if(!Jc.morto) jogsCid.push({ id: Jc.id, nome: Jc.nome, x: Jc.x, z: Jc.z, pk: temKarma(Jc) });
  Moradores.tick(t, TICK / 1000, (M, txt) => { for(const cc of canais.cidade) if(cc.jog.size) difunde(cc, { t: 'mfala', n: M.n, m: txt }); }, jogsCid);      /* [moradores] reagem a quem chega e fogem de PK */
  Fakes.tick(t, TICK / 1000);                                                                                                                      /* [fakes] laco de combate dos bots de PvP */
  const MOR = tick % 3 === 0 ? JSON.stringify({ t: 'mor', m: Moradores.snap() }) : null;
  for(const c of todosCanais()){
    for(const J of c.jog.values()){
      const eP = estadoPk(J, t), kP = J.pers ? J.pers.karma | 0 : 0; if(eP !== J.stPk || kP !== J.kPk){ J.stPk = eP; J.kPk = kP; envia(J, { t: 'pkst', st: eP, karma: kP }); }      /* [pk] meu estado */
      const lSg = J.morto && c.mapa === 'cidade' && noSiege(c, J) ? (ladoSiege(J) || 'n') : J.morto && J.prGuerra ? 'a' : '';      /* [siege etapa 4c] morreu no castelo durante a siege: atacante volta em 10 s na cidade; defensor volta em 4 s no patio do castelo (restart points do aCis) */
      if(lSg === 'a' && !J.resAviso){ J.resAviso = true; sisSiege(J, 'Você reaparecerá na cidade em ' + RESP_ATACANTE + ' s.'); }
      if(J.morto && !MAPAS[c.mapa].aberto && t - J.tMorte >= (lSg === 'a' ? RESP_ATACANTE : RESP_S)){ J.resAviso = false; let sp = posSpawn(c, J), yR; if(lSg === 'd'){ const q = DONO_SPAWN[Math.floor(Math.random() * DONO_SPAWN.length)]; sp = { x: q[0], z: q[1] }; yR = q[2]; } J.x = sp.x; J.z = sp.z; J.hp = J.pmax; J.morto = false; J.prGuerra = false; J.cargas = 0; limpaBuffs(J); J.imune = t + 2; cpCheio(J); difunde(c, { t: 'resp', id: J.id, x: r2(J.x), z: r2(J.z), y: yR, hp: J.hp }); }
      const d = J.duelo;
      if(d){
        const V = c.jog.get(d.com);
        if(!d.fim && V && t >= d.inicio && Math.hypot(V.x - J.x, V.z - J.z) > DUELO_FUGA && !(V.duelo && V.duelo.fim)) fimDuelo(c, J, V, 'fugiu');
        if(d.fim && t >= d.reset){ J.hp = J.pmax; J.duelo = null; cpCheio(J); difunde(c, { t: 'resp', id: J.id, x: r2(J.x), z: r2(J.z), hp: J.hp, keep: 1 }); }       /* depois do duelo: vida cheia, sem teleporte */
        else if(!V) J.duelo = null;
      }
    }
    const lista = [...c.jog.values()];
    Pets.tick(c, t, TICK / 1000);
    const W = lista.length ? mundoDe(c) : null; if(W) W.tick(t, TICK / 1000, Pets.comPets(lista));      /* [pets] o mob tambem mira o pet */      /* [mobs-servidor] */
    if(c.baium && lista.length) c.baium.tick(t, TICK / 1000, lista);                       /* [baium-servidor] */
    for(const A of lista){
      const p = []; for(const B of lista){ if(B === A) continue; if(Math.abs(B.x - A.x) > AOI || Math.abs(B.z - A.z) > AOI) continue; p.push([B.id, r2(B.x), r2(B.z), r2(B.f), (B.aPoseAte > t ? B.aPose : B.a), B.hp, B.guarda ? 1 : 0, B.morto ? 1 : 0, B.ts, typeof B.y === 'number' ? r2(B.y) : null, estadoPk(B, t)]); }
      envia(A, { t: 's', n: tick, p }); if(MOR && c.mapa === 'cidade' && A.ws.readyState === 1) A.ws.send(MOR); if(W && tick % 2 === 0) envia(A, { t: 'ms', m: W.snap(A, AOI) });
      if(tick % 2 === 0){ const ps = Pets.snap(c, A, AOI); if(ps.p.length || ps.q.length || A._pv){ envia(A, { t: 'pets', p: ps.p, q: ps.q }); A._pv = ps.p.length + ps.q.length > 0; } }      /* [pets] servitors e cubics em volta */      /* mobs a 6/s (o jogo suaviza) */
    }
  }
  if(MET){ const ms = Number(process.hrtime.bigint() - t0m) / 1e6; MET.n++; MET.soma += ms; if(ms > MET.max) MET.max = ms;
    if(t - MET.t >= 30){ const nj = todosCanais().reduce((s, c) => s + c.jog.size, 0); console.log('[metricas] laco medio ' + (MET.soma / MET.n).toFixed(2) + ' ms, max ' + MET.max.toFixed(1) + ' ms (limite ' + TICK.toFixed(0) + ') | jogadores ' + nj + ' | memoria ' + (process.memoryUsage().rss / 1048576).toFixed(0) + ' MB'); MET.n = 0; MET.soma = 0; MET.max = 0; MET.t = t; } }
}, TICK);

setInterval(() => {
  const t = agora();
  for(const g of [...grupos.values()]){
    for(const [sid, m] of [...g.membros]) if(!m.J && m.ausente && t - m.ausente > PARTY_GRACA) tiraDoGrupo(sid, null, 'ausente');
    if(grupos.has(g.id)) envieGrupo(g);
  }
}, 1000);

srv.listen(PORT, () => { ligaIA(); console.log(`${SERVE_STATIC ? '' : '[so jogo, sem arquivos] '}${ORIGINS.length ? '[origens: ' + ORIGINS.join(', ') + '] ' : ''}Servidor em http://localhost:${PORT}/selecao.html  |  canal: ${CAP} jogadores  |  mapas: cidade (duelo) e pvp (times)  |  dano x${PVP_MULT}  |  AOI ${AOI} m`); });
function ligaIA(){
  let C = null; try { C = JSON.parse(fs.readFileSync(path.join(__dirname, 'ia_config.json'), 'utf8')); } catch(e){ return; }
  if(!C || !C.ligada) return;
  const env = Object.assign({}, process.env, { IA_SERVIDOR: 'http://127.0.0.1:' + PORT, IA_SEGREDO, IA_PAI: String(process.pid), IA_QTD: String(C.qtd || 1),
    IA_MODELO: C.modelo || 'claude-opus-5-5', IA_FALAS_HORA: String(C.falasHora || 40), DATA_DIR: process.env.DATA_DIR || path.join(__dirname, 'dados') });
  const sobe = () => { const p = require('child_process').spawn(process.execPath, [path.join(__dirname, 'ia_jogador.js')], { env, stdio: 'inherit' });
    p.on('exit', cod => { console.log('[ia] jogador IA parou (codigo ' + cod + '); liga de novo em 30 s'); setTimeout(sobe, 30e3); }); };
  setTimeout(sobe, 3000);
}
