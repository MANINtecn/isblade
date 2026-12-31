/* Contas do IS BLADE: cadastro rapido (usuario + senha, sem e-mail) e salvamento dos personagens no servidor.
   Rotas (JSON):  POST /api/conta/criar | /api/conta/entrar  {user, senha} -> {token, user, rev, chaves}
                  GET  /api/dados  (Authorization: Bearer <token>)         -> {rev, chaves}
                  PUT  /api/dados  {chaves}                                -> {rev}
                  POST /api/conta/sair                                      -> {ok}
                  GET  /api/personagens                                     -> {pers}
                  POST /api/personagens {name,race,charType,set,classe,hairStyle,hairColor} (classe define a arma) -> {pers, char}   (cria; nome unico no servidor; ate PERS_MAX por conta)
                  POST /api/personagens/renomear {id,name} | /api/personagens/apagar {id}  -> {pers}
   O SERVIDOR e o dono dos personagens: a lista vem sempre de c.pers; o cliente nao consegue criar, apagar nem inventar personagem pelo /api/dados (so atualiza nivel/local
   dos que ja sao da conta, e guarda o progresso (inv, skills...) de ids que a conta possui).
   'chaves' = copia das chaves 'isblade*' do localStorage (personagens, inventario, skills, barra...). Senha com scrypt + sal; o token e guardado so como hash.
   Arquivo: <DATA_DIR>/contas.json (padrao servidor/dados/, fora do git). Sem recuperacao de senha por enquanto (nao pedimos e-mail). */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

module.exports = function(opts){
  const DIR = opts.dir, FILE = path.join(DIR, 'contas.json'), origemOk = opts.origemOk;
  const MAX_CORPO = 300 * 1024, MAX_VALOR = 120 * 1024, MAX_CHAVES = 400, MAX_TOKENS = 6, PERS_MAX = 5, NOME_RE = /^[A-Za-z\u00C0-\u00FF0-9][A-Za-z\u00C0-\u00FF0-9 _-]{1,15}$/;
  let DB = { contas: {} };
  try { fs.mkdirSync(DIR, { recursive: true }); DB = JSON.parse(fs.readFileSync(FILE, 'utf8')); if(!DB.contas) DB.contas = {}; } catch(e){ DB = { contas: {} }; }
  let gravando = null;
  function grava(){
    if(gravando) return;
    gravando = setTimeout(() => {
      gravando = null; const tmp = FILE + '.tmp';
      try { fs.writeFileSync(tmp, JSON.stringify(DB)); fs.renameSync(tmp, FILE); } catch(e){ console.error('contas: falha ao gravar', e.message); }
    }, 400);
  }
  process.on('exit', () => { try { if(gravando) fs.writeFileSync(FILE, JSON.stringify(DB)); } catch(e){} });

  const sha = s => crypto.createHash('sha256').update(s).digest('hex');
  const hashSenha = (senha, sal) => crypto.scryptSync(senha, sal, 32, { N: 16384 }).toString('hex');
  const iguais = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

  /* limite por IP: 30 pedidos/min em geral e 10 contas novas/hora */
  const lim = new Map();
  function limite(ip, chave, max, janelaMs){
    if(process.env.SEM_LIMITE === '1') return true;      /* so o servidor de teste local (tools/teste_matriz.py); nunca na VPS */
    const k = chave + '|' + ip, t = Date.now(), a = (lim.get(k) || []).filter(x => t - x < janelaMs);
    if(a.length >= max){ lim.set(k, a); return false; }
    a.push(t); lim.set(k, a); return true;
  }
  setInterval(() => { const t = Date.now(); for(const [k, a] of lim) if(!a.some(x => t - x < 3600e3)) lim.delete(k); }, 600e3).unref();

  function cors(req, res){
    const o = req.headers.origin;
    if(o && origemOk(o)){ res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin'); }
    res.setHeader('access-control-allow-headers', 'authorization, content-type'); res.setHeader('access-control-allow-methods', 'GET, PUT, POST, OPTIONS'); res.setHeader('access-control-max-age', '600');
  }
  function resp(res, cod, obj){ res.writeHead(cod, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); }
  function corpo(req){
    return new Promise((ok, falha) => {
      let n = 0; const p = [];
      req.on('data', c => { n += c.length; if(n > MAX_CORPO){ falha(new Error('grande')); req.destroy(); } else p.push(c); });
      req.on('end', () => { try { ok(JSON.parse(Buffer.concat(p).toString('utf8') || '{}')); } catch(e){ falha(new Error('json')); } });
      req.on('error', falha);
    });
  }
  function quem(req){
    const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || ''); if(!m) return null;
    const h = sha(m[1]);
    for(const u in DB.contas){ const c = DB.contas[u]; if(c.tokens.some(t => t.h === h)) return c; }
    return null;
  }
  function novoToken(c){
    const tk = crypto.randomBytes(32).toString('hex'); c.tokens.push({ h: sha(tk), t: Date.now() }); if(c.tokens.length > MAX_TOKENS) c.tokens.shift(); return tk;
  }
  function limpaChaves(ch){
    if(!ch || typeof ch !== 'object' || Array.isArray(ch)) return null;
    const ks = Object.keys(ch); if(ks.length > MAX_CHAVES) return null; const o = {};
    for(const k of ks){ const v = ch[k]; if(!/^isblade[._a-zA-Z0-9-]{0,90}$/.test(k) || typeof v !== 'string' || v.length > MAX_VALOR) return null; o[k] = v; }
    return o;
  }

  /* ---- personagens (dono: o servidor) ---- */
  const PROG = ['isblade.inv.', 'isblade.skillSel.', 'isblade.mastery.', 'isblade.dgbest.', 'isblade.custom_slots_v5.', 'isblade.hotbar_keys.', 'isblade.hotbar_init.'];
  /* ZERAR PERSONAGENS (uma vez por id): se existir servidor/reset_personagens.json {"id":"..."} e esse id ainda nao foi aplicado, apaga os personagens de TODAS as contas
     (mantem usuario/senha) e o progresso deles (inventario, skills, hotbar...). Antes grava a copia contas.antes_reset_<id>.json. Registrado em DB.meta.resets, entao nao repete. */
  (function aplicaReset(){
    let id = ''; try { id = String(JSON.parse(fs.readFileSync(path.join(__dirname, 'reset_personagens.json'), 'utf8')).id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); } catch(e){ return; }
    if(!id) return; DB.meta = DB.meta || {}; DB.meta.resets = DB.meta.resets || []; if(DB.meta.resets.includes(id)) return;
    try { fs.writeFileSync(path.join(DIR, 'contas.antes_reset_' + id + '.json'), JSON.stringify(DB)); } catch(e){ console.error('contas: reset cancelado (sem backup)', e.message); return; }
    /* [29/12/2026] zerar o servidor todo: clas acabam (os personagens deles nao existem mais) e o castelo volta ao servidor, sem inscritos; a agenda e as regras da siege ficam. Roda antes de clas.js e siege.js lerem os arquivos. */
    for(const nome of ['clas', 'siege']){ const arq = path.join(DIR, nome + '.json'); let o = null; try { o = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch(e){ if(e.code !== 'ENOENT') console.error('contas: reset nao leu ' + nome + '.json', e.message); continue; }
      try { fs.copyFileSync(arq, path.join(DIR, nome + '.antes_reset_' + id + '.json')); if(nome === 'clas') o.clas = {}; else { o.dono = null; o.insc = {}; o.andamento = null; o.historico = []; } fs.writeFileSync(arq, JSON.stringify(o)); } catch(e){ console.error('contas: reset nao zerou ' + nome + '.json', e.message); } }
    let nc = 0, np = 0;
    for(const u in DB.contas){
      const c = DB.contas[u]; nc++; np += (c.pers || []).length; c.pers = []; delete c.arm;      /* o armazem e da conta: sai junto */
      const ch = (c.dados && c.dados.chaves) || {}; for(const k in ch){ if(k === 'isblade_characters' || PROG.some(pf => k.startsWith(pf))) delete ch[k]; }
      c.dados = { rev: ((c.dados && c.dados.rev) | 0) + 1, chaves: ch };
    }
    DB.meta.resets.push(id); grava(); console.log('contas: reset "' + id + '" aplicado: ' + np + ' personagens apagados em ' + nc + ' contas (copia em contas.antes_reset_' + id + '.json)');
  })();
  const chaveNome = n => String(n).trim().toLowerCase();
  function nomeLivre(n, exceto){ const k = chaveNome(n); for(const u in DB.contas) for(const p of (DB.contas[u].pers || [])) if(p.id !== exceto && chaveNome(p.name) === k) return false; return true; }
  function migra(c){                                                /* contas antigas: os personagens que estavam no blob viram personagens do servidor (sem o "Icaro" de brinde) */
    if(c.pers){ acertaRacas(c); return; } c.pers = [];
    try {
      const a = JSON.parse((c.dados.chaves || {}).isblade_characters || '[]');
      for(const x of a){
        if(!x || !/^char_[A-Za-z0-9_]{1,40}$/.test(x.id) || c.pers.length >= PERS_MAX) continue;
        if(x.id === 'char_default_1' && x.createdAt === 'Oficial' && (x.level | 0) <= 1) continue;
        let nome = String(x.name || 'Heroi').trim().slice(0, 16); if(!NOME_RE.test(nome)) nome = 'Heroi'; let k = nome, i = 2; while(!nomeLivre(k)){ k = nome.slice(0, 13) + ' ' + i++; }
        c.pers.push(limpaPers(Object.assign({}, x, { name: k })));
      }
    } catch(e){}
  }
  const NIVEL_MAX = 99, ARMA_CLASSE = { humanfighter: 'sword', elvenfighter: 'sword', darkfighter: 'sword', humanmystic: 'staff', elvenmystic: 'staff', darkmystic: 'staff', knight: 'shield', elfknight: 'shield', palusknight: 'shield', humanwizard: 'staff', cleric: 'staff', elvenwizard: 'staff', darkwizard: 'staff', guardiao: 'shield', mago: 'staff', guerreiro: 'sword', clerico: 'staff', elemental: 'staff', spellsinger: 'staff', spellhowler: 'staff', bishop: 'staff', l2mystic: 'staff', l2fighter: 'sword', paladin: 'shield', darkavenger: 'shield', templeknight: 'shield', shillienknight: 'shield', warrior: 'sword', rogue: 'sword', gladiator: 'sword', warlord: 'sword', treasurehunter: 'sword', hawkeye: 'sword', duelist: 'sword', dreadnought: 'sword', adventurer: 'sword', sagittarius: 'sword', phoenixknight: 'shield', hellknight: 'shield', necromancer: 'staff', warlock: 'staff', prophet: 'staff', archmage: 'staff', soultaker: 'staff', arcanalord: 'staff', cardinal: 'staff', hierophant: 'staff', elvenscout: 'sword', swordsinger: 'sword', plainswalker: 'sword', silverranger: 'sword', swordmuse: 'sword', windrider: 'sword', moonlightsentinel: 'sword', evastemplar: 'shield', elvenoracle: 'staff', elementalsummoner: 'staff', elvenelder: 'staff', mysticmuse: 'staff', elementalmaster: 'staff', evassaint: 'staff', assassin: 'sword', bladedancer: 'sword', abysswalker: 'sword', phantomranger: 'sword', shillientemplar: 'shield', spectraldancer: 'sword', ghosthunter: 'sword', ghostsentinel: 'sword', shillienoracle: 'staff', phantomsummoner: 'staff', shillienelder: 'staff', stormscreamer: 'staff', spectralmaster: 'staff', shilliensaint: 'staff' };   /* classe define a arma (data/progressao.json); [clerigo] cajado nativo L2 */
const nivelInicial = () => Math.max(1, Math.min(NIVEL_MAX, ((process.env.NIVEL_INICIAL || require('./progressao').dados().nivelInicial) | 0) || 1));   /* personagem novo nasce no nivel do tutorial (data/progressao.json -> nivelInicial) */
  const RACA_L2 = { human_fighter: 'human', human_fighter_female: 'human', magic_m: 'human', magic_f: 'human', elf_m: 'elven', elf_f: 'elven', darkelf_m: 'dark', darkelf_f: 'dark' };      /* [classes-l2] raca do modelo -> classe base do L2 */
  /* [racas 04/12/2026] dono: "a pessoa escolhe a raca para poder ter a classe", igual ao L2. Cada classe do L2 e de UMA raca; Human Mystic usa o corpo de mistico (magic_*).
     acertaPers: personagem antigo com raca que nao combina (ex.: Elfo Paladin) ou com o Fighter/Mystic generico vira a raca/classe certa (sexo, nivel e itens ficam). */
  const RACA_DA_CLASSE = { humanfighter: 'human', humanmystic: 'human', knight: 'human', humanwizard: 'human', cleric: 'human', paladin: 'human', darkavenger: 'human', elemental: 'human', bishop: 'human', warrior: 'human', rogue: 'human', gladiator: 'human', warlord: 'human', treasurehunter: 'human', hawkeye: 'human', duelist: 'human', dreadnought: 'human', adventurer: 'human', sagittarius: 'human', phoenixknight: 'human', hellknight: 'human', necromancer: 'human', warlock: 'human', prophet: 'human', archmage: 'human', soultaker: 'human', arcanalord: 'human', cardinal: 'human', hierophant: 'human',
    elvenfighter: 'elven', elvenmystic: 'elven', elfknight: 'elven', elvenwizard: 'elven', templeknight: 'elven', spellsinger: 'elven',
    darkfighter: 'dark', darkmystic: 'dark', palusknight: 'dark', darkwizard: 'dark', shillienknight: 'dark', spellhowler: 'dark', elvenscout: 'elven', swordsinger: 'elven', plainswalker: 'elven', silverranger: 'elven', swordmuse: 'elven', windrider: 'elven', moonlightsentinel: 'elven', evastemplar: 'elven', elvenoracle: 'elven', elementalsummoner: 'elven', elvenelder: 'elven', mysticmuse: 'elven', elementalmaster: 'elven', evassaint: 'elven', assassin: 'dark', bladedancer: 'dark', abysswalker: 'dark', phantomranger: 'dark', shillientemplar: 'dark', spectraldancer: 'dark', ghosthunter: 'dark', ghostsentinel: 'dark', shillienoracle: 'dark', phantomsummoner: 'dark', shillienelder: 'dark', stormscreamer: 'dark', spectralmaster: 'dark', shilliensaint: 'dark' };
  const NOME_RACA = { human: 'Humano', elven: 'Elfo', dark: 'Elfo Negro' };
  const MISTICO = new Set(['humanmystic', 'humanwizard', 'cleric', 'elemental', 'bishop', 'elvenmystic', 'elvenwizard', 'spellsinger', 'darkmystic', 'darkwizard', 'spellhowler', 'necromancer', 'warlock', 'prophet', 'archmage', 'soultaker', 'arcanalord', 'cardinal', 'hierophant', 'elvenoracle', 'elementalsummoner', 'elvenelder', 'mysticmuse', 'elementalmaster', 'evassaint', 'shillienoracle', 'phantomsummoner', 'shillienelder', 'stormscreamer', 'spectralmaster', 'shilliensaint']);
  const corpoDe = (raca, mistico, fem) => raca === 'human' ? (mistico ? (fem ? 'magic_f' : 'magic_m') : (fem ? 'human_fighter_female' : 'human_fighter')) : raca === 'elven' ? (fem ? 'elf_f' : 'elf_m') : (fem ? 'darkelf_f' : 'darkelf_m');
  function acertaPers(p){
    let mudou = false; const tipo = String(p.charType || p.race || '');
    if(p.classe === 'l2fighter' || p.classe === 'l2mystic'){ p.classe = (RACA_L2[tipo] || 'human') + (p.classe === 'l2fighter' ? 'fighter' : 'mystic'); p.weapon = ARMA_CLASSE[p.classe]; mudou = true; }
    const r = RACA_DA_CLASSE[p.classe]; if(!r) return mudou;                                   /* classes antigas (Guerreiro, Mago...) ficam como estao */
    const corpo = corpoDe(r, MISTICO.has(p.classe), /(_f|_female)$/.test(tipo));
    if(p.charType !== corpo || p.race !== corpo){ p.charType = corpo; p.race = corpo; mudou = true; }
    return mudou;
  }
  function acertaRacas(c){ let n = 0; for(const p of c.pers || []) if(acertaPers(p)){ n++; console.log('[racas] ' + p.name + ' -> ' + p.classe + ' / ' + p.charType); } if(n){ c.dados.rev = (c.dados.rev | 0) + 1; grava(); } }
  function classeDe(x){ if(ARMA_CLASSE[x.classe]) return x.classe; return x.weapon === 'shield' || x.weapon === 'swordshield' ? 'guardiao' : x.weapon === 'staff' ? 'mago' : x.weapon === 'book' ? 'clerico' : ARMA_CLASSE[x.weapon] ? x.weapon : 'guerreiro'; }   /* personagens antigos: classe pela arma */
  function limpaPers(x){
    const id = /^char_[A-Za-z0-9_]{1,40}$/.test(x.id) ? x.id : 'char_' + crypto.randomBytes(6).toString('hex'), tok = (v, d) => (/^[a-z0-9_]{1,30}$/.test(String(v || '')) ? String(v) : d);
    return { id, name: String(x.name).trim().slice(0, 16), race: tok(x.race, 'human_fighter'), charType: tok(x.charType, tok(x.race, 'human_fighter')), set: tok(x.set, 'starter'), weapon: ARMA_CLASSE[classeDe(x)], classe: classeDe(x),
      hairStyle: tok(x.hairStyle, 'both'), hairColor: /^#[0-9a-fA-F]{6}$/.test(x.hairColor || '') ? x.hairColor : '#ffffff', level: Math.max(1, Math.min(NIVEL_MAX, x.level | 0 || 1)), location: String(x.location || 'Talking Island').slice(0, 30), xp: Math.max(0, x.xp | 0), createdAt: String(x.createdAt || new Date().toLocaleDateString('pt-BR')).slice(0, 20) };
  }
  function chavesDaConta(c){                                        /* o que o cliente recebe: lista de personagens do servidor + progresso so dos ids que a conta possui */
    migra(c); const ids = new Set(c.pers.map(p => p.id)), out = {}, ch = c.dados.chaves || {};
    for(const k in ch){ if(k === 'isblade_characters' || k.startsWith('isblade.inv.')) continue; const dono = PROG.find(pf => k.startsWith(pf)); if(dono){ if(ids.has(k.slice(dono.length))) out[k] = ch[k]; } else out[k] = ch[k]; }
    out.isblade_characters = JSON.stringify(c.pers); return out;
  }
  function guardaChaves(c, ch){                                      /* PUT: personagem so muda nivel/local; criar/apagar so pelas rotas */
    migra(c); let inc = []; try { inc = JSON.parse(ch.isblade_characters || '[]'); } catch(e){}
    for(const x of inc){ const p = c.pers.find(q => q.id === (x && x.id)); if(p){ if(typeof x.location === 'string') p.location = x.location.slice(0, 30); }                /* nivel e xp: so o servidor decide */ }
    const ids = new Set(c.pers.map(p => p.id)), out = {};
    for(const k in ch){ if(k === 'isblade_characters' || k.startsWith('isblade.inv.')) continue; const dono = PROG.find(pf => k.startsWith(pf)); if(dono && !ids.has(k.slice(dono.length))) continue; out[k] = ch[k]; }      /* inventario: so pelo servidor do jogo (inventario.js), nunca pelo navegador */
    return out;
  }
  function validaToken(tk){ if(!/^[a-f0-9]{64}$/.test(String(tk || ''))) return null; const h = sha(tk); for(const u in DB.contas){ const c = DB.contas[u]; if(c.tokens.some(t => t.h === h)){ migra(c); return c; } } return null; }

  /* ---- [sso] entrada pelo site (l2ikarus.com): o site da' um passe assinado (HMAC-SHA256 com SSO_SECRET, igual nos dois lados),
     valido por 2 minutos e de uso unico. A conta do jogo fica em DB.contas['site:<login>'] (separada das contas antigas do jogo; comeca do zero). */
  /* a chave vem da variavel SSO_SECRET ou do arquivo <DATA_DIR>/sso_secret.txt (fora do git; na VPS: C:\IS-sync\servidor\dados\sso_secret.txt) */
  const SSO_SECRET = process.env.SSO_SECRET || (function(){ try { return fs.readFileSync(path.join(DIR, 'sso_secret.txt'), 'utf8').trim(); } catch(e){ return ''; } })(), passesUsados = new Map();
  setInterval(() => { const t = Date.now(); for(const [n, ate] of passesUsados) if(ate < t) passesUsados.delete(n); }, 60e3).unref();
  function confereTicket(tk, escopo){
    if(!SSO_SECRET || typeof tk !== 'string' || tk.length > 600) return null;
    const i = tk.lastIndexOf('.'); if(i < 1) return null;
    const p = tk.slice(0, i), sig = tk.slice(i + 1), esp = crypto.createHmac('sha256', SSO_SECRET).update(p).digest('base64url');
    if(!iguais(sig, esp)) return null;
    let d; try { d = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); } catch(e){ return null; }
    const login = String(d.sub || '').toLowerCase(), agora = Date.now();
    if(!/^[a-z0-9_]{4,16}$/.test(login) || !(d.exp * 1000 > agora) || d.exp * 1000 - agora > 300e3 || !/^[a-f0-9]{16,64}$/.test(String(d.n || ''))) return null;
    if((d.esc || 'jogar') !== (escopo || 'jogar')) return null;      /* passe de 'pers' (site lendo a lista) nao serve para entrar no jogo, e vice-versa */
    if(passesUsados.has(d.n)) return null; passesUsados.set(d.n, d.exp * 1000 + 60e3);
    return { login };
  }
  const RK = { t: 0, v: null };
  async function http(req, res, url){
    cors(req, res);
    if(req.method === 'OPTIONS'){ res.writeHead(204); return res.end(); }
    const ra = (req.socket.remoteAddress || '').toString(), proxyLocal = /^(::1|127\.|::ffff:127\.)/.test(ra);      /* [19/12] so confia no x-forwarded-for quando vem do proxy da propria maquina (Caddy); direto da internet o cabecalho e ignorado */
    const ip = ((proxyLocal && req.headers['x-forwarded-for']) || ra).toString().split(',')[0].trim();
    if(!limite(ip, 'g', 60, 60e3)) return resp(res, 429, { erro: 'Muitos pedidos. Espere um minuto.' });
    try {
      if(url === '/api/conta/criar' && req.method === 'POST'){
        const b = await corpo(req), user = String(b.user || '').trim().toLowerCase(), senha = String(b.senha || '');
        if(!/^[a-z0-9_]{3,16}$/.test(user)) return resp(res, 400, { erro: 'Usuario: 3 a 16 letras minusculas, numeros ou _' });
        if(senha.length < 6 || senha.length > 64) return resp(res, 400, { erro: 'Senha: 6 a 64 caracteres' });
        if(!limite(ip, 'c', 10, 3600e3)) return resp(res, 429, { erro: 'Muitas contas criadas deste lugar. Tente mais tarde.' });
        if(DB.contas[user]) return resp(res, 409, { erro: 'Esse usuario ja existe. Escolha outro ou entre.' });
        const sal = crypto.randomBytes(16).toString('hex'), c = DB.contas[user] = { user, sal, hash: hashSenha(senha, sal), tokens: [], criada: Date.now(), dados: { rev: 0, chaves: {} } };
        c.pers = []; const token = novoToken(c); grava(); return resp(res, 200, { token, user, rev: 0, chaves: chavesDaConta(c) });
      }
      if(url === '/api/conta/entrar' && req.method === 'POST'){
        if(!limite(ip, 'e', 20, 600e3)) return resp(res, 429, { erro: 'Muitas tentativas. Espere uns minutos.' });
        const b = await corpo(req), user = String(b.user || '').trim().toLowerCase(), senha = String(b.senha || ''), c = (DB.contas[user] && !DB.contas[user].site) ? DB.contas[user] : null;      /* [sso] conta do site so' entra pelo passe */
        const ok = c ? iguais(hashSenha(senha, c.sal), c.hash) : (hashSenha(senha, '0'.repeat(32)), false);      /* gasta o mesmo tempo com usuario inexistente */
        if(!ok) return resp(res, 401, { erro: 'Usuario ou senha incorretos.' });
        const token = novoToken(c); c.ult = Date.now(); const ch = chavesDaConta(c); grava(); return resp(res, 200, { token, user: c.user, rev: c.dados.rev, chaves: ch });
      }
      if(url === '/api/conta/sso' && req.method === 'POST'){
        if(!limite(ip, 's', 30, 600e3)) return resp(res, 429, { erro: 'Muitas tentativas. Espere uns minutos.' });
        const b = await corpo(req), d = confereTicket(b.ticket, 'jogar');
        if(!d) return resp(res, 401, { erro: 'Passe invalido ou vencido. Entre de novo pelo site.' });
        const k = 'site:' + d.login; let c = DB.contas[k];
        if(!c){ c = DB.contas[k] = { user: d.login, site: true, tokens: [], criada: Date.now(), dados: { rev: 0, chaves: {} } }; c.pers = []; }
        const token = novoToken(c); c.ult = Date.now(); const ch = chavesDaConta(c); grava(); return resp(res, 200, { token, user: c.user, rev: c.dados.rev, chaves: ch });
      }
      if(url === '/api/conta/sso-pers' && req.method === 'POST'){      /* [sso] o SITE (servidor a servidor) le os personagens da conta para o painel; nao cria conta */
        const b = await corpo(req), d = confereTicket(b.ticket, 'pers');
        if(!d) return resp(res, 401, { erro: 'Passe invalido.' });
        const c = DB.contas['site:' + d.login]; if(c) migra(c);
        return resp(res, 200, { pers: c ? c.pers.map(p => ({ name: p.name, classe: p.classe, level: p.level | 0, race: p.race, location: p.location })) : [] });
      }
      if(url === '/api/conta/sair' && req.method === 'POST'){
        const c = quem(req); if(c){ const h = sha(req.headers.authorization.slice(7)); c.tokens = c.tokens.filter(t => t.h !== h); grava(); } return resp(res, 200, { ok: true });
      }
      if(url === '/api/relato' && req.method === 'POST'){      /* "Reportar problema" (Config do jogo): uma linha JSON por relato em <DIR>/relatos.jsonl, para o dono ler */
        const c = quem(req); if(!c) return resp(res, 401, { erro: 'Entre na conta.' });
        if(!limite(ip, 'r', 6, 3600e3)) return resp(res, 429, { erro: 'Muitos relatos seguidos. Tente mais tarde.' });
        const b = await corpo(req), linha = { quando: new Date().toISOString(), user: c.user, texto: String(b.texto || '').slice(0, 2000), pagina: String(b.pagina || '').slice(0, 160), log: String(b.log || '').slice(0, 60000) };
        if(!linha.texto.trim()) return resp(res, 400, { erro: 'Escreva o que aconteceu.' });
        fs.appendFile(path.join(DIR, 'relatos.jsonl'), JSON.stringify(linha) + '\n', e => { if(e) console.error('relato: falha ao gravar', e.message); });
        return resp(res, 200, { ok: true });
      }
      if(url === '/api/ranking' && req.method === 'GET'){      /* [ranking] publico: top 50 por nivel, PvP e chefes (cache de 30 s) */
        const agora = Date.now();
        if(!RK.v || agora - RK.t > 30e3){
          const todos = [];
          for(const u in DB.contas) for(const p of (DB.contas[u].pers || [])) todos.push({ nome: p.name, classe: p.classe || '', nivel: p.level | 0 || 1, pvp: p.pvp | 0, chefes: p.chefes | 0 });
          const top = k => todos.slice().sort((a, b) => (b[k] - a[k]) || (b.nivel - a.nivel)).filter(x => k === 'nivel' || x[k] > 0).slice(0, 50);
          RK.v = { nivel: top('nivel'), pvp: top('pvp'), chefes: top('chefes'), total: todos.length, quando: agora }; RK.t = agora;
        }
        return resp(res, 200, RK.v);
      }
      if(url === '/api/admin/rates'){      /* [rates] 29/11/2026: painel do servidor (prototipo/servidor.html), so conta admin; grava fora do git (servidor/rates.js) e vale na hora */
        const c = quem(req); if(!c) return resp(res, 401, { erro: 'Entre na conta.' });
        if(!(opts.ehAdminConta && opts.ehAdminConta(c))) return resp(res, 403, { erro: 'So conta admin.' });
        const Rates = require('./rates');
        if(req.method === 'GET') return resp(res, 200, { rates: Rates.get(), padrao: Rates.padrao(), historico: Rates.historico(30) });
        if(req.method === 'POST'){ const b = await corpo(req), r = Rates.muda(b && b.rates, c.user); return resp(res, r.erro ? 400 : 200, Object.assign({}, r, { historico: Rates.historico(30) })); }
      }
      if(url === '/api/admin/siege'){      /* [siege 08/12] painel do servidor: agendar, iniciar, encerrar, cancelar e configurar a siege; so conta admin */
        const c = quem(req); if(!c) return resp(res, 401, { erro: 'Entre na conta.' });
        if(!(opts.ehAdminConta && opts.ehAdminConta(c))) return resp(res, 403, { erro: 'So conta admin.' });
        const Siege = require('./siege');
        if(req.method === 'GET') return resp(res, 200, Siege.estado());
        if(req.method === 'POST'){ const b = await corpo(req), r = Siege.comando(String(b && b.acao || ''), b, c.user); return resp(res, r.erro ? 400 : 200, r); }
      }
      if(url === '/api/admin/siege-site' && req.method === 'POST'){      /* [siege 08/12] painel admin do l2ikarus.com (servidor a servidor): passe de escopo 'siege', que so o site assina depois de conferir o admin dele */
        const b = await corpo(req); if(!confereTicket(b.ticket, 'siege')) return resp(res, 401, { erro: 'Passe invalido.' });
        const Siege = require('./siege');
        if(!b.acao) return resp(res, 200, { estado: Siege.estado() });
        const r = Siege.comando(String(b.acao), b, 'painel-do-site'); return resp(res, r.erro ? 400 : 200, r);
      }
      if(url === '/api/admin/rates-site' && req.method === 'POST'){      /* [rates 31/12] aba RATES do painel admin do l2ikarus.com: mesmo caminho da siege, passe de escopo 'rates' */
        const b = await corpo(req); if(!confereTicket(b.ticket, 'rates')) return resp(res, 401, { erro: 'Passe invalido.' });
        const Rates = require('./rates'), r = b.rates ? Rates.muda(b.rates, 'painel-do-site') : {};
        return resp(res, r.erro ? 400 : 200, { erro: r.erro, rates: Rates.get(), padrao: Rates.padrao(), historico: Rates.historico(30) });
      }
      if(url === '/api/dados'){
        const c = quem(req); if(!c) return resp(res, 401, { erro: 'Entre na conta.' });
        if(req.method === 'GET') return resp(res, 200, { rev: c.dados.rev, chaves: chavesDaConta(c), user: c.user });
        if(req.method === 'PUT'){
          const b = await corpo(req), ch = limpaChaves(b.chaves); if(!ch) return resp(res, 400, { erro: 'Dados invalidos.' });
          c.dados = { rev: c.dados.rev + 1, chaves: guardaChaves(c, ch) }; grava(); return resp(res, 200, { rev: c.dados.rev });
        }
      }
      if(url === '/api/personagens' || url === '/api/personagens/renomear' || url === '/api/personagens/apagar'){
        const c = quem(req); if(!c) return resp(res, 401, { erro: 'Entre na conta.' }); migra(c);
        const mexeu = () => { c.dados.rev++; grava(); };
        if(url === '/api/personagens' && req.method === 'GET') return resp(res, 200, { pers: c.pers });
        if(req.method !== 'POST') return resp(res, 405, { erro: 'metodo' });
        const b = await corpo(req);
        if(url === '/api/personagens'){
          const nome = String(b.name || '').trim();
          if(!NOME_RE.test(nome)) return resp(res, 400, { erro: 'Nome: 2 a 16 letras, numeros, espaco, _ ou -.' });
          if(c.pers.length >= PERS_MAX) return resp(res, 400, { erro: 'Limite de ' + PERS_MAX + ' personagens por conta.' });
          if(!nomeLivre(nome)) return resp(res, 409, { erro: 'Esse nome ja esta em uso. Escolha outro.' });
          if(b.classe === 'l2fighter' || b.classe === 'l2mystic'){ const rc = RACA_L2[String(b.charType || b.race || '')]; if(rc) b.classe = rc + (b.classe === 'l2fighter' ? 'fighter' : 'mystic'); }
          { const rq = RACA_DA_CLASSE[classeDe(b)], rt = RACA_L2[String(b.charType || b.race || '')]; if(rq && rt && rq !== rt) return resp(res, 400, { erro: 'Essa classe e da raca ' + NOME_RACA[rq] + '.' }); }      /* [racas 04/12] classe presa a raca, como no L2 */      /* [classes-l2] 29/11/2026 (dono): Fighter/Mystic vira a classe base da RACA, igual ao L2 (Human/Elven/Dark) */
          if(/^(elemental|spellsinger|spellhowler|bishop|paladin|darkavenger|templeknight|shillienknight|warrior|rogue|gladiator|warlord|treasurehunter|hawkeye|duelist|dreadnought|adventurer|sagittarius|phoenixknight|hellknight|necromancer|warlock|prophet|archmage|soultaker|arcanalord|cardinal|hierophant|elvenscout|swordsinger|plainswalker|silverranger|swordmuse|windrider|moonlightsentinel|evastemplar|elvenoracle|elementalsummoner|elvenelder|mysticmuse|elementalmaster|evassaint|assassin|bladedancer|abysswalker|phantomranger|shillientemplar|spectraldancer|ghosthunter|ghostsentinel|shillienoracle|phantomsummoner|shillienelder|stormscreamer|spectralmaster|shilliensaint)$/.test(classeDe(b)) && !(opts.ehAdminConta && opts.ehAdminConta(c))) return resp(res, 403, { erro: 'As classes do L2 estao em teste: por enquanto so contas admin.' });      /* [elemental] 28/11/2026 classe teste */
          const novo = limpaPers(Object.assign({}, b, { id: '', name: nome, level: nivelInicial(), location: 'Dion', createdAt: new Date().toLocaleDateString('pt-BR') })); acertaPers(novo);      /* [racas] Human Mystic nasce com o corpo de mistico */ c.pers.push(novo); mexeu();
          return resp(res, 200, { pers: c.pers, char: novo, rev: c.dados.rev });
        }
        const p = c.pers.find(q => q.id === String(b.id || '')); if(!p) return resp(res, 404, { erro: 'Personagem nao encontrado.' });
        if(url === '/api/personagens/renomear'){
          const nome = String(b.name || '').trim(); if(!NOME_RE.test(nome)) return resp(res, 400, { erro: 'Nome: 2 a 16 letras, numeros, espaco, _ ou -.' });
          if(!nomeLivre(nome, p.id)) return resp(res, 409, { erro: 'Esse nome ja esta em uso. Escolha outro.' });
          p.name = nome; mexeu(); return resp(res, 200, { pers: c.pers, rev: c.dados.rev });
        }
        c.pers = c.pers.filter(q => q.id !== p.id); const ch = c.dados.chaves || {}; for(const k of Object.keys(ch)) if(PROG.some(pf => k === pf + p.id)) delete ch[k];
        mexeu(); return resp(res, 200, { pers: c.pers, rev: c.dados.rev });
      }
    } catch(e){ return resp(res, e.message === 'grande' ? 413 : 400, { erro: 'Pedido invalido.' }); }
    return resp(res, 404, { erro: 'nao encontrado' });
  }
  const persPorId = id => { for(const u in DB.contas){ const p = (DB.contas[u].pers || []).find(q => q.id === id); if(p) return p; } return null; };
  const contaDoPers = id => { for(const u in DB.contas){ const c = DB.contas[u]; if((c.pers || []).some(q => q.id === id)) return c; } return null; };      /* armazem: o bau e da CONTA (c.arm) */
  return { RACAS: { RACA_DA_CLASSE, RACA_L2, ARMA_CLASSE, MISTICO, corpoDe, NOME_RACA }, http, validaToken, persPorId, contaDoPers, grava, total: () => Object.keys(DB.contas).length };
};
