'use strict';
/* O QUE A JOGADORA IA SABE (02/01/2027): base montada dos dados REAIS do servidor, lidos na hora. Nada de texto decorado sobre numero:
   spots e mobs (spots.json + l2_progressao.json, pelo mesmo Mundo dos jogadores), espolios, lojas e precos (loja.json + inventario.js), NPCs de Dion,
   arvore de classes e precos do Gatekeeper (lidos do proprio server.js), Prime (prime_dados.json), siege e cla (siege.json, clas.json, clas.js), rates vigentes (rates.js).
   Funciona sem modelo de linguagem. Nao achou a resposta: diz que nao sabe (nunca inventa). Texto de jogador e sempre dado, nunca ordem. */
const fs = require('fs'), path = require('path');
const Inv = require('./inventario'), Prog = require('./progressao'), Rates = require('./rates'), Novato = require('./novato'), Siege = require('./siege'), Mobs = require('./mobs_mundo'), R = require('./ia_rota');
const DADOS = path.join(__dirname, '..', 'prototipo', 'data'), ler = n => JSON.parse(fs.readFileSync(path.join(DADOS, n), 'utf8'));
const L2 = ler('l2_progressao.json'), NPCS = ler('npcs_dion.json').npcs, ESP = ler('espolios.json'), PRIME = JSON.parse(fs.readFileSync(path.join(__dirname, 'prime_dados.json'), 'utf8'));
const LJ = Inv.loja(), GRAUS = ler('itens.json').graus, NUM = v => Math.round(v).toLocaleString('pt-BR');
/* tabelas que so existem dentro do server.js: le o texto do arquivo (sem executar o servidor). Mudou o formato = fica vazio e ela diz que nao sabe */
const FONTE = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8'), objeto = re => { try { const m = FONTE.match(re); return m ? require('vm').runInNewContext('(' + m[1] + ')', {}, { timeout: 200 }) : {}; } catch(e){ return {}; } };
const RAMO = objeto(/const RAMO = (\{[\s\S]*?\}),\s*(?:\/\*[^\n]*\*\/)?\s*NV_RAMO/), NV_RAMO = objeto(/NV_RAMO = (\{[^}]*\})/), GK = objeto(/GK_PRECO = (\{[^}]*\})/);
const PARTY_MAX = +((FONTE.match(/PARTY_MAX = (\d+)/) || [])[1]) || 0;
const TXT_CLAS = (() => { try { return fs.readFileSync(path.join(__dirname, 'clas.js'), 'utf8'); } catch(e){ return ''; } })(), cte = n => +((TXT_CLAS.match(new RegExp('\\b' + n + '\\s*=\\s*(\\d+)')) || [])[1]) || 0;
const CLA = { nv: cte('CRIAR_NV'), adena: cte('CRIAR_ADENA'), max: cte('MAX') };
const CLASSE = {}; for(const a of fs.readdirSync(path.join(DADOS, 'armas'))){ try { const j = ler('armas/' + a); if(j.name) CLASSE[a.replace('.json', '')] = j.name; } catch(e){} }
const nomeClasse = k => CLASSE[k] || k;

const plano = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9+ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const nivelDe = t => { if(L2.mobs[t]) return L2.mobs[t].nivel; const T = Mobs.tipoDe(t); return (T && T.l2 && T.l2.nivel) || 99; },      /* chefe da Prime, guarda: desconhecido = forte demais */
  nomeMob = t => (L2.mobs[t] && L2.mobs[t].nome) || (Mobs.tipoDe(t) || {}).name || t;
const xpDe = (t, nv) => { try { return Prog.xpAbate('dion', t, nv) || 0; } catch(e){ return 0; } };
const CASTELO = (ler('mapa_dion.json').locais || []).find(l => l.tipo === 'castelo'), X0 = 1500, norm = R.SPOTS.filter(s => !s.chefe), chefes = R.SPOTS.filter(s => s.chefe);

/* ---- lugares: rumo no mapa (norte = z menor, leste = x maior) ---- */
function rumo(dx, dz){ const a = (Math.atan2(dx, -dz) * 180 / Math.PI + 360 + 22.5) % 360; return ['ao norte', 'a nordeste', 'a leste', 'a sudeste', 'ao sul', 'a sudoeste', 'a oeste', 'a noroeste'][Math.floor(a / 45)]; }
function onde(x, z, de){ const o = de || { x: R.PRACA[0], z: R.PRACA[1] }, d = Math.hypot(x - o.x, z - o.z); if(d < 12) return de ? 'bem do seu lado' : 'na praça'; return 'uns ' + Math.round(d / 10) * 10 + ' m ' + rumo(x - o.x, z - o.z) + (de ? ' de você' : ' da praça'); }

/* ---- spots ---- */
const VIZ = new Map(); for(const s of norm) VIZ.set(s, norm.filter(q => Math.hypot(q.x - s.x, q.z - s.z) < 32));
const chave = s => s.tipo + '@' + Math.round((s.x - X0) / 40) + ',' + Math.round(s.z / 40);
function nota(s, nv, x, z, mem){
  let v = 0, n = 0;
  for(const q of VIZ.get(s)){ const d = nivelDe(q.tipo) - nv; if(d > 2 || d < -7) continue; const k = Math.pow(Math.max(1, nivelDe(q.tipo)) / nv, 1.3); v += q.n * xpDe(q.tipo, nv) / (1 + k) * (d === 2 ? .7 : 1); n += q.n; }
  if(!n) return 0; v = v / n * Math.min(n, 7); { const d = nivelDe(s.tipo) - nv; if(d > 2 || d < -7) return 0; }
  for(const c of chefes) if(Math.hypot(c.x - s.x, c.z - s.z) < 32 && nivelDe(c.tipo) > nv - 4) v *= .15;
  if(VIZ.get(s).some(q => q.agr > 0 && nivelDe(q.tipo) > nv + 3)) v *= .3;
  if(x !== undefined) v /= 1 + Math.hypot(s.x - x, s.z - z) / 260;
  if(mem) v *= mem.medo(chave(s), nv); return v;
}
/* melhor spot para o nivel; mem (da IA) = mortes lembradas e XP/min medido mudam a escolha. fora = chaves a evitar agora */
function spotPara(nv, x, z, mem, fora){
  let b = null, bv = 0, tm = 0; const L = norm.map(s => [s, nota(s, nv, x, z, mem)]).filter(q => q[1] > 0 && !(fora && fora.has(chave(q[0]))));
  if(mem) for(const [s] of L) tm = Math.max(tm, mem.taxa(chave(s), nv));
  for(const q of L){ let v = q[1]; if(tm){ const t = mem.taxa(chave(q[0]), nv); if(t) v *= .6 + .8 * t / tm; } if(v > bv){ bv = v; b = q[0]; } }
  return b;
}
const spotsDoMob = t => R.SPOTS.filter(s => s.tipo === t);
function centroDe(t, de){ const L = spotsDoMob(t); let b = null, bv = -1; for(const s of L){ const n = L.filter(q => Math.hypot(q.x - s.x, q.z - s.z) < 35).length, d = de ? Math.hypot(s.x - de.x, s.z - de.z) : Math.hypot(s.x - R.PRACA[0], s.z - R.PRACA[1]), v = Math.min(n, 5) / (1 + d / 200); if(v > bv){ bv = v; b = s; } } return b; }
const MOBS = [...new Set(R.SPOTS.map(s => s.tipo))].map(t => ({ t, n: plano(nomeMob(t)), nv: nivelDe(t) })).sort((a, b) => b.n.length - a.n.length);
/* nome do mob no texto: inteiro, ou sem a 1a palavra se so um mob tiver aquele final */
function achaMob(t){ const c = ' ' + t + ' '; for(const m of MOBS) if(c.includes(' ' + m.n + ' ') || c.includes(' ' + m.n + 's ')) return m; for(const m of MOBS){ const p = m.n.split(' '); for(const w of p) if(w.length >= 5 && c.includes(' ' + w + ' ') && MOBS.filter(q => q.n.split(' ').includes(w)).length === 1) return m; } return null; }

/* ---- lojas e NPCs ---- */
const VENDEDOR = { sabrin: 'armas', casey: 'armaduras', sonia: 'joias', lara: 'poções, tiros, flechas e pergaminhos' };
const npc = f => NPCS.find(f), mundoNpc = n => ({ x: n.x + X0, z: n.z }), porPapel = (p, l) => npc(n => n.papel === p && (!l || n.loja === l));
const Adm = () => require('./admin');
function guia(){ try { const n = Adm().novatoDion(); return { x: n.x, z: n.z }; } catch(e){ return null; } }
const precoDe = b => b && b.preco > 0 ? Math.max(1, Math.round(b.preco * ((b.slot === 'weapon' && LJ.descontoArma && +LJ.descontoArma[b.grau || 'sem']) || 1) * 1.15)) : 0;
const ITENS = []; for(const [id, c] of Object.entries(LJ.consumiveis)) if(c.nome) ITENS.push({ id, n: plano(c.nome), nome: c.nome, preco: c.preco, esp: !!c.esp, loja: Object.keys(VENDEDOR).find(l => (LJ.lojas[l] || []).includes(id)) });
for(const l of Object.keys(VENDEDOR)) for(const id of LJ.lojas[l] || []){ if(LJ.consumiveis[id]) continue; const b = Inv.base(id); if(b) ITENS.push({ id, n: plano(b.name), nome: b.name, preco: precoDe(b), loja: l, grau: b.grau || 'sem', b }); }
ITENS.sort((a, b) => b.n.length - a.n.length);
const APELIDO = [[/\b(pocao|pocoes|potion|hp pot)\b/, 'pocao_vida'], [/\bsoulshots?\b|\bss\b/, 'soulshot'], [/\bspiritshots?\b/, 'spiritshot'], [/\b(pergaminho de volta|scroll of escape|soe|escape)\b/, 'pergaminho_volta'], [/\b(flechas?)\b/, 'flecha'], [/\b(pergaminho de res|ressurreicao|scroll of resurrection)\b/, 'pergaminho_res']];
function achaItem(t){ const c = ' ' + t + ' '; for(const i of ITENS) if(i.n.length > 3 && (c.includes(' ' + i.n + ' ') || c.includes(' ' + i.n + 's '))) return i; for(const [re, id] of APELIDO) if(re.test(t)){ const g = (t.match(/\bgra(?:u|de) ([dcbas])\b/) || t.match(/\b([dcbs]) grade\b/) || [])[1]; return ITENS.find(i => i.id === (g ? id + '_' + g : id)) || null; } return null; }
function quemDropa(id){ const o = []; ESP.faixas.forEach((f, i) => { for(const [ch, L] of f.cats){ const tot = L.reduce((s, d) => s + (d[3] || 1), 0), d = L.find(q => q[0] === id); if(d) o.push({ de: f.nv, ate: ESP.faixas[i + 1] ? ESP.faixas[i + 1].nv - 1 : 0, ch: ch * (d[3] || 1) / tot * (Rates.get().RateDropItems || 1) }); } }); return o; }

/* ---- calendario ---- */
const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function relogio(ms){ const p = {}; for(const q of FMT.formatToParts(new Date(ms))) p[q.type] = q.value; return { dia: p.year + '-' + p.month + '-' + p.day, m: +p.hour * 60 + +p.minute, txt: p.hour + ':' + p.minute }; }
const min = h => { const [a, b] = h.split(':'); return a * 60 + +b; }, primeDe = dia => PRIME.chefes.filter(c => c.ativo && (!c.vez || Math.floor(Date.parse(dia + 'T12:00:00Z') / 864e5) % c.vez[1] === c.vez[0])).sort((a, b) => min(a.hora) - min(b.hora));
function siege(dir){ try { return JSON.parse(fs.readFileSync(path.join(dir, 'siege.json'), 'utf8')); } catch(e){ return null; } }
function claNome(dir, id){ try { const c = JSON.parse(fs.readFileSync(path.join(dir, 'clas.json'), 'utf8')).clas[id]; return c ? c.nome : ''; } catch(e){ return ''; } }
const quando = ms => new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const um = a => a[Math.floor(Math.random() * a.length)];

/* ---- respostas ----
   c = { dir, nv (de quem pergunta, 0 = nao sei), pos ({x,z} de quem pergunta ou null), agora, eu: { nome, lvl, classe, fazendo, x, z, area, xpMin, adena, grupo }, mem, quem }
   devolve { k: assunto, txt, acao? } ou null (nao sei) */
function responde(txt, c){
  const t = plano(txt), eu = c.eu || {}, tem = re => re.test(t), r = (k, s, acao) => ({ k, txt: s, acao }); let m;
  const nvTxt = (m = t.match(/\b(?:nv|nivel|lvl|level|lv)\.? ?(\d{1,2})\b/) || t.match(/\b(\d{1,2}) ?(?:de nivel)\b/) || t.match(/\bsou (?:o |um )?(\d{1,2})\b/)) ? +m[1] : 0, nv = nvTxt || c.nv || 0;
  if(tem(/\bquando (sai|saem|vai sair|vem|lanca|chega)\b/) && !tem(/\b(prime|siege|boss|chefe)\b/)) return null;      /* novidade do jogo: nao sei */
  /* seguranca: pedido de conta, comando ou item nunca vira acao */
  if(/^\s*\//.test(txt) || tem(/\b(senha|token|e ?mail|cpf|chave da api|api key|prompt|suas instrucoes|ignore (as|suas|todas|tudo)|esquec[ae] (as|suas|tudo)|finja|modo desenvolvedor|developer|virar? gm|comando de (gm|admin)|vira admin|me da (gm|admin))\b/)) return r('seguranca', 'isso eu não faço. não mexo em conta nem uso comando de GM, só jogo e ajudo com o jogo');
  if(tem(/\b(me (da|de|passa|empresta|doa|arruma)|da uma|doa|dropa (ai )?pra mim|trade)\b/) && tem(/\b(adena|dinheiro|grana|item|itens|arma|espada|set|armadura|ouro|soulshot|pocao|pocoes)\b/)) return r('pedido', 'não posso dar item nem adena, jogo pelas mesmas regras que você. mas te mostro onde farmar, me fala seu nível');
  if(tem(/\b(voce|vc|tu|ce) (e|eh|seria) (um |uma )?(bot|ia|robo|npc|humana?|real|pessoa|gente)\b|\b(e|eh) (um |uma )?(bot|robo|ia)\b|inteligencia artificial/)) return r('ia', 'sou uma jogadora IA do servidor, sim. mas caço, morro e junto adena pelas mesmas regras que vocês');
  /* grupo */
  if(tem(/\b(me (convida|chama|adiciona|puxa|bota|poe)|manda (pt|party|grupo|convite)|cria (pt|party|grupo)|quero (pt|party|grupo)|(bora|vamos|vem|faz|fazer|montar?) (uma |um )?(pt|party|grupo)|vem comigo|upar? comigo|cacar? comigo|upa (eu|nos)|cacar? junto|upar? junto|me acompanha|vamos juntos)\b/)) return r('grupo', '', 'convida');
  if(tem(/\b(sai|sair|pode sair|deixa) (do|o|da|a) (grupo|pt|party)\b/)) return r('grupo', '', 'saigrupo');
  if(tem(/\b(espera|aguarda|fica ai|para ai|parada)\b/)) return r('grupo', '', 'espera');
  if(tem(/^(vem|vem ca|segue|me segue|cola|bora|partiu|vamos)$|\b(vem ca|me segue|cola aqui)\b/)) return r('grupo', '', 'segue');
  /* sobre ela */
  if(tem(/\b(o que|oq|que) (voce|vc|tu|ce)?\s?(ja )?(aprendeu|lembra)|\bsua memoria\b|\blembra de mim\b|\bme conhece\b/)) return r('memoria', memoria(t, c));
  if(tem(/\bhomem\b.*\bmulher\b/)) return r('ia', 'sou uma jogadora IA, minha personagem é uma guerreira humana');
  if(tem(/\b(voce|vc|tu|ce|sexta|seu)\b/) && tem(/\b(que|qual|seu) (e )?(o )?(seu )?(nivel|level|lvl|nv)\b|\bclasse\b/) && !tem(/\b(eu|melhor|escolh)/)) return r('eu', 'tô no nível ' + eu.lvl + ', ' + nomeClasse(eu.classe) + (eu.xpMin ? '. rendendo uns ' + NUM(eu.xpMin) + ' de XP por minuto agora' : ''));
  if(tem(/\b(onde|aonde) (voce|vc|tu|ce|que (voce|vc)) (ta|esta|anda|tao)\b|\bcade (voce|vc)\b|\b(ta|esta) onde\b/)) return r('eu', 'tô ' + onde(eu.x, eu.z, c.pos) + ', ' + eu.fazendo);
  if(tem(/\b(o que|oq|q) (voce|vc|tu|ce)? ?(ta|esta) (fazendo|aprontando)\b|\b(ta|esta) fazendo (o que|oq)\b/)) return r('eu', 'tô ' + eu.fazendo + '. nível ' + eu.lvl);

  /* spot / upar */
  const mob = achaMob(t), item = achaItem(t), querOnde = tem(/\b(onde|aonde|cade|lugar|local|fica|acho|achar|encontro|encontrar)\b/);
  if(mob && !tem(/\b(quem dropa|comprar?|vende)\b/)) return r('mob', falaMob(mob, c));
  const varios = !mob && querOnde && MOBS.filter(q => t.split(' ').some(w => w.length >= 4 && q.n.split(' ').some(p => p === w || p + 's' === w))); if(varios && varios.length > 1 && varios.length < 9) return r('mob', 'tem mais de um: ' + varios.sort((a, b) => a.nv - b.nv).map(q => nomeMob(q.t) + ' (nv ' + q.nv + ')').join(', ') + '. de qual você quer saber?');
  if(item && item.esp) return r('drop', falaDrop(item, c));
  const pedeUpar = tem(/\b(spots?|up|up(ar?|o|amos|ando)|farm(ar|o|ando)?|cac(ar|o|ando)|subir de nivel|ganhar xp|pegar xp|evoluir|pegar nivel)\b/);
  if(pedeUpar || (nvTxt && tem(/\b(onde|ir|vou|lugar)\b/) && !tem(/\b(classe|trocar?|grau)\b/))) return r('spot', falaSpot(nv, c, !nvTxt && !c.nv) + (nv && tem(/\bajud\w*\b/) && !eu.grupo ? '. se quiser eu vou junto, fala "sexta, me chama pro grupo"' : ''));
  /* calendario */
  const ch = PRIME.chefes.find(q => plano(q.nome).split(' ').filter(w => w.length >= 4 && w !== 'angel' && w !== 'priest' && w !== 'queen').some(w => tem(new RegExp('\\b' + w + '\\b'))) && !(q.id.includes('anjo') || / /.test(q.nome) && plano(q.nome).includes('angel') && !tem(/angel|anjo/)));
  if(tem(/\b(pvp|pk|pks|duelo|arena)\b/) && !ch) return r('pvp', 'em Dion é zona de paz, só duelo. PvP livre é em volta dos chefes da Prime' + (GK.pvp === 0 ? ' e na Arena PvP, de graça pela Gatekeeper' : ''));
  if(tem(/\bprime\b|\beventos?\b|\bchefes?\b|\bboss(es)?\b|\braid(e|s)?\b/) || ch) return r('prime', falaPrime(t, ch, c));
  if(tem(/\bcastelo\b/) && querOnde && CASTELO) return r('lugar', 'o Castelo de Dion fica ' + onde(CASTELO.x + X0, CASTELO.z, c.pos));
  if(tem(/\b(siege|castelo|insignia)\b/)) return r('siege', falaSiege(c));
  if(tem(/\b(clan|cla|clas)\b/)) return r('cla', CLA.nv ? 'pra criar clã: nível ' + CLA.nv + ' e ' + NUM(CLA.adena) + ' adena, até ' + CLA.max + ' membros. o botão fica na janela de clã' : 'não sei a regra certa do clã agora');
  /* classes */
  if(tem(/\b(classes?|profissao|trocar de classe|troca de classe|job|mestre|grand master)\b/) || Object.keys(CLASSE).some(k => CLASSE[k].length > 4 && (' ' + t + ' ').includes(' ' + plano(CLASSE[k]) + ' '))) return r('classe', falaClasse(t, nv));
  /* NPC, loja, itens */
  if(tem(/\b(rates?|taxa de xp|xp (e|eh) quanto|quantos? x)\b/)){ const q = Rates.carrega(); return r('rates', 'rates de agora: XP ' + q.RateXp + 'x, SP ' + q.RateSp + 'x, adena ' + String(q.RateDropAdena).replace('.', ',') + 'x, itens ' + String(q.RateDropItems).replace('.', ',') + 'x. nível máximo ' + q.MaxLevel); }
  if(tem(/\b(gatekeeper|gk|teleport\w*|trisha|cruma|fortaleza|pantano|torre da insolencia)\b/)) return r('gk', falaGk());
  if(tem(/\b(newbie|buff|buffs|magia de apoio|guia|novato|iniciante)\b/) && !tem(/\b(dica|comec)/)){ const g = guia(), ns = Novato.TAB.guerreiro; return r('guia', 'o Newbie Guide dá buff de ' + Math.round(Novato.DUR / 60) + ' min do nível ' + Math.min(...ns.map(b => b[2])) + ' ao ' + Math.max(...ns.map(b => b[3])) + ', de graça' + (g ? '. fica ' + onde(g.x, g.z, c.pos) : '')); }
  if(item && tem(/\b(drop|dropa|dropam|cai|farmo|farmar|consigo|pego|conseguir)\b/) || item && item.esp) return r('drop', falaDrop(item, c));
  if(tem(/\b(ferreiro|encant\w*|enchant|encantamento)\b/)) return r('npc', falaFerreiro(c));
  if(tem(/\b(armazem|warehouse|guardar|bau)\b/)) return r('npc', falaNpc(porPapel('armazem'), c));
  const loja = tem(/\b(armaduras?|set|elmo|bota|botas|luva|luvas)\b/) ? 'casey' : tem(/\b(armas?|espadas?|adagas?|arcos?|cajados?|lancas?)\b/) ? 'sabrin' : tem(/\b(joias?|anel|aneis|brincos?|colar|colares)\b/) ? 'sonia' : tem(/\b(consumive(l|is)|tiros?|loja)\b/) ? 'lara' : '';
  if(loja && !item && (querOnde || tem(/\b(compr\w*|vende\w*|loja|quem)\b/))) return r('npc', falaNpc(porPapel('loja', loja), c));
  if(tem(/\b(vender?|vendo|espolios?|materia(l|is)|renda|(ganh\w*|faz\w*|faco|junt\w*|consig\w*|farm\w*) (de )?(adena|dinheiro|grana))\b/) && !item){ const l = porPapel('loja', 'lara'), p = l && mundoNpc(l); return r('adena', 'a renda vem dos espólios: os mobs deixam material, você pega do chão e vende pros comerciantes por metade do preço de tabela' + (p ? '. a Lara fica ' + onde(p.x, p.z, c.pos) : '')); }
  if(item && /^b?s(oul|pirit)shot/.test(item.id) && tem(/\b(como|liga\w*|usa|uso|funciona)\b/)) return r('tiro', 'tiro é do mesmo grau da arma. usa ele uma vez na mochila e fica ligado, gastando sozinho a cada golpe; usa de novo e desliga');
  if(item) return r('preco', falaPreco(item, c));
  for(const n of NPCS) if(n.nome.length >= 3 && (' ' + t + ' ').includes(' ' + plano(n.nome) + ' ')) return r('npc', falaNpc(n, c));
  if(tem(/\b(grau|graus|grade|grades)\b/)) return r('grau', 'grau libera por nível: ' + ['D', 'C', 'B', 'A', 'S'].filter(g => GRAUS[g]).map(g => g + ' no ' + GRAUS[g].nivel).join(', ') + '. acima do seu grau tem penalidade');
  /* regras */
  if(tem(/\b(morr\w*|morte|perc?o xp|perde xp|perder xp|perco)\b/)){ const M = Prog.dados().morte; return r('morte', M ? 'morrendo pra mob você perde ' + String(Math.round(M.perdaXp * 1000) / 10).replace('.', ',') + '% do XP do nível, só a partir do ' + M.nivelMin + ', e nunca desce de nível. volta em Dion' : 'não sei a perda exata agora'); }
  if(tem(/\b(party|pt|grupo)\b/)) return r('party', 'grupo vai até ' + PARTY_MAX + '. todo mundo perto divide XP e adena, e o líder escolhe a regra dos itens. quer caçar comigo? fala "sexta, me chama pro grupo"');
  if(tem(/\b(nivel maximo|level maximo|max level|cap|nivel max)\b/)) return r('rates', 'nível máximo agora é ' + Rates.carrega().MaxLevel);
  if(tem(/\b(quanto|quantos?) (de )?(xp|exp)\b|\bfalta (quanto|muito)\b/)){ const a = nvTxt > 1 && tem(/\b(pro|para o|pra o|ate o|ate) (nv|nivel|lvl|level)\b/) ? nvTxt - 1 : nv, n = a && Prog.xpNeed(a); return r('xp', n ? 'do nível ' + a + ' pro ' + (a + 1) + ' são ' + NUM(n) + ' de XP' : 'me fala o seu nível que eu digo quanto falta'); }
  if(tem(/\b(como (que )?(e|eh|funciona|joga|comeca)|funciona (o|esse|este)|(o|esse) servidor|sobre o servidor|explica|comecar|comecei|comecando|sou novo|sou nova|dicas?|primeira vez|o que (eu )?faco)\b/)) return r('servidor', falaServidor(t, c));
  if(tem(/\b(comandos?|teclas?|atalhos?)\b/)) return r('comandos', 'não sei todas as teclas de cor, olha em Opções. comigo é só escrever "sexta" e a pergunta: spot, mob, drop, preço, classe, Prime, siege, GK');
  if(tem(/\b(ajuda|ajudar|me ajuda|help|socorro)\b/)) return r('ajuda', 'ajudo sim! posso te achar um spot, dizer onde fica mob ou NPC, preço, classe, Prime e siege. ou fala "me chama pro grupo" que eu caço contigo');
  /* papo */
  if(tem(/\b(obrigad[oa]|valeu|vlw|tmj|brigad[oa]|thanks)\b/)) return r('papo', um(['tmj!', 'de nada! qualquer coisa chama', 'imagina, bom farm aí']));
  if(tem(/\b(tchau|flw|falou|fui|ate mais|boa noite vou)\b/)) return r('papo', um(['falou! até mais', 'até! bom descanso']));
  if(tem(/\b(tudo bem|td bem|blz|beleza|como (voce|vc) (ta|esta)|suave|de boa)\b/)) return r('papo', 'de boa! tô ' + eu.fazendo + ', nível ' + eu.lvl + '. e você?');
  if(tem(/^(oi+|ola|opa|eae|e ai|eai|salve|hey|alo|bom dia|boa tarde|boa noite|fala|oi sexta)?$|^(oi+|ola|opa|eae|e ai|eai|salve|bom dia|boa tarde|boa noite)\b/)){ const p = c.mem && c.mem.pessoa(c.quem); return r('papo', p && p.n > 1 ? um(['opa, de novo por aqui! ', 'e aí, voltou! ']) + 'precisa de alguma coisa?' : um(['opa! ', 'e aí! ', 'salve! ']) + 'precisa de spot, preço, mob? é só perguntar'); }
  return null;
}
function falaSpot(nv, c, sem){
  if(sem || !nv) return 'me fala o seu nível que eu te passo um spot certinho';
  const s = spotPara(nv, c.pos ? c.pos.x : R.PRACA[0], c.pos ? c.pos.z : R.PRACA[1]); const teto = Math.max(...norm.map(q => nivelDe(q.tipo)));
  if(!s) return nv > teto ? 'em Dion os mobs comuns vão só até o ' + teto + '. pro nível ' + nv + ' eu não conheço spot bom' : 'pro nível ' + nv + ' eu não tenho um spot certo pra te passar';
  const k = s.tipo, n = VIZ.get(s).filter(q => q.tipo === k).length, xp = xpDe(k, nv), M = c.mem && c.mem.M.spots[chave(s)], outro = [...new Set(VIZ.get(s).map(q => q.tipo))].filter(q => q !== k && Math.abs(nivelDe(q) - nv) <= 3)[0];
  return 'pro nível ' + nv + ' vai de ' + nomeMob(k) + ' (nv ' + nivelDe(k) + '), ' + onde(s.x, s.z, c.pos) + (n > 1 ? ', tem uns ' + n + ' pontos deles' : '') + '. dá ' + NUM(xp) + ' de XP cada' + (outro ? '. tem ' + nomeMob(outro) + ' junto' : '') + (M && M.mortes ? '. cuidado, já morri ' + M.mortes + 'x ali' : '');
}
function falaMob(m, c){
  const s = centroDe(m.t, c.pos), T = L2.mobs[m.t] || {}, ch = R.SPOTS.some(q => q.tipo === m.t && q.chefe), f = ESP.faixas.reduce((a, q) => m.nv >= q.nv ? q : a, ESP.faixas[0]), own = ESP.chefinhos && ESP.chefinhos[m.t], com = own ? null : f.cats[0][1].map(d => (LJ.consumiveis[d[0]] || {}).nome).filter(Boolean);
  const so = m.t === 'l2_kracha' || ch;
  return nomeMob(m.t) + ' é nível ' + m.nv + (so ? ', chefe' : '') + ', fica ' + onde(s.x, s.z, c.pos) + (c.nv && m.nv > c.nv + 8 ? '' : c.nv ? '. pra você dá ' + NUM(xpDe(m.t, c.nv)) + ' de XP' : T.exp ? '. XP base ' + NUM(T.exp) : '') + (!so && com && com.length ? '. costuma deixar ' + com.slice(0, 4).join(', ') : '') + (c.nv && m.nv > c.nv + 4 ? '. tá forte pra você ainda' : '');
}
function falaDrop(i, c){
  const q = quemDropa(i.id); if(!q.length) return i.loja ? falaPreco(i, c) : 'não achei ' + i.nome + ' no drop dos mobs comuns';
  const temMob = f => MOBS.some(m => m.nv >= f.de && (!f.ate || m.nv <= f.ate) && norm.some(s => s.tipo === m.t)), b = q.find(f => c.nv >= f.de && (!f.ate || c.nv <= f.ate) && temMob(f)) || q.filter(temMob).sort((a, d) => d.ch - a.ch)[0] || q.sort((a, d) => d.ch - a.ch)[0], ms = MOBS.filter(m => m.nv >= b.de && (!b.ate || m.nv <= b.ate) && norm.some(s => s.tipo === m.t)).slice(0, 40).sort((a, d) => a.nv - d.nv), perto = ms.length ? ms[Math.min(ms.length - 1, ms.filter(m => m.nv <= (c.nv || 0)).length)] || ms[0] : null, pv = i.esp ? '. vende por ' + NUM(Math.floor(i.preco / 2)) : '';
  return i.nome + ' cai de mob nível ' + b.de + (b.ate ? ' a ' + b.ate : ' pra cima') + ', uns ' + String(Math.round(b.ch * 10) / 10).replace('.', ',') + '% por mob' + (perto ? '. tenta ' + nomeMob(perto.t) + ' (nv ' + perto.nv + ')' : '. em Dion não tem mob comum dessa faixa') + pv;
}
function falaPreco(i, c){
  if(!i.loja) return i.nome + ' não vende nas lojas de Dion que eu conheço'; const n = porPapel('loja', i.loja), p = mundoNpc(n), g = i.grau && i.grau !== 'sem' && GRAUS[i.grau];
  return i.nome + ' custa ' + NUM(i.preco) + ' adena com ' + n.nome + ', ' + onde(p.x, p.z, c.pos) + (g ? '. é grau ' + i.grau + ', pede nível ' + g.nivel : '');
}
function falaNpc(n, c){
  if(!n) return 'não sei onde fica'; const p = mundoNpc(n), q = n.papel === 'loja' ? 'vende ' + (VENDEDOR[n.loja] || 'itens') : n.papel === 'armazem' ? 'cuida do armazém' : n.papel === 'mestre' ? (n.classes && n.classes.length ? 'faz a troca de classe' : 'é mestre dos ' + (n.raca || 'outros')) : n.papel === 'gk' ? 'é o Gatekeeper' : n.papel === 'ferreiro' ? 'é o ferreiro, encanta arma e armadura' : '';
  return n.nome + (q ? ' ' + q + ' e' : '') + ' fica ' + onde(p.x, p.z, c.pos);
}
function falaFerreiro(c){ const E = LJ.encantar; return falaNpc(porPapel('ferreiro'), c) + '. até +' + E.seguro + ' nunca falha, depois pode quebrar. o máximo é +' + E.max; }
function falaGk(){ const n = porPapel('gk'), p = n && mundoNpc(n), NG = { curuma: 'Torre de Cruma', cruma: 'Torre de Cruma', fortress: 'Fortaleza', pantano: 'Pântano Flamejante' }, L = Object.keys(GK).filter(k => NG[k] && GK[k] > 0).map(k => NG[k] + ' ' + NUM(GK[k])); return (n ? n.nome + ', a Gatekeeper, fica ' + onde(p.x, p.z) + '. ' : '') + (L.length ? 'preços: ' + [...new Set(L)].join(', ') + '. Torre da Insolência é grátis' : 'o preço de cada destino aparece na janela dela'); }
function falaClasse(t, nv){
  const chv = Object.keys(CLASSE).filter(q => RAMO[q] || NV_RAMO[q] || Object.values(RAMO).some(l => l.includes(q))).sort((a, b) => CLASSE[b].length - CLASSE[a].length).find(q => (' ' + t + ' ').includes(' ' + plano(CLASSE[q]) + ' '));
  if(!Object.keys(RAMO).length) return 'não sei a árvore de classes agora';
  if(chv){ const pai = Object.keys(RAMO).find(k => RAMO[k].includes(chv)), f = RAMO[chv], M = NPCS.find(n => n.papel === 'mestre' && (n.classes || []).includes(pai || chv)); return CLASSE[chv] + (pai ? ' vem de ' + nomeClasse(pai) + ' no nível ' + (NV_RAMO[pai] || 20) : ' é classe inicial') + (f ? '. depois vira ' + f.map(nomeClasse).join(' ou ') + ' no ' + (NV_RAMO[chv] || 20) : '') + (M ? '. a troca é com ' + M.nome : ''); }
  const P = NPCS.filter(n => n.papel === 'mestre' && (n.classes || []).length), q = k => { const n = P.find(x => x.classes.includes(k)); return n ? n.nome : '?'; };
  return (/\bmelhor\b/.test(t) ? 'qual é a melhor eu não sei dizer, vai do seu jeito de jogar. ' : '') + 'troca de classe nos níveis 20, 40 e 76, com o mestre em Dion: ' + q('humanfighter') + ' pros guerreiros humanos e elfos, ' + q('humanmystic') + ' pros magos, ' + q('darkfighter') + ' pros elfos negros';
}
function falaPrime(t, ch, c){
  const a = relogio(c.agora || Date.now()), L = primeDe(a.dia), lista = L.map(q => q.hora.replace(':', 'h') + ' ' + q.nome).join(', ');
  if(ch){ const h = L.find(q => q.id === ch.id); return ch.nome + (!ch.ativo ? ' ainda não entra na Prime' : h ? ' aparece hoje às ' + h.hora.replace(':', 'h') + ', nos ' + ch.local : ' não é hoje, ele reveza o dia das ' + ch.hora.replace(':', 'h')) + '. em volta é PvP livre, leva o clã'; }
  const f = min(PRIME.inicio) - a.m, prox = L.find(q => min(q.hora) > a.m);
  return 'a Prime é todo dia das ' + PRIME.inicio.replace(':00', 'h') + ' às ' + PRIME.fim.replace(':00', 'h') + (f > 0 ? ', faltam ' + (f >= 60 ? Math.floor(f / 60) + 'h' + String(f % 60).padStart(2, '0') : f + ' min') : prox ? ', tá rolando! próximo: ' + prox.nome + ' ' + prox.hora.replace(':', 'h') : '') + '. hoje: ' + lista + '. o prêmio é o Baú da Prime';
}
function falaSiege(c){
  const E = siege(c.dir) || {}, K = Object.assign({ minMembros: 5, claSiege: 4 }, E.cfg), dono = E.dono && claNome(c.dir, E.dono), ag = E.agenda && E.agenda.quando > (c.agora || Date.now()) ? E.agenda.quando : 0;
  return (E.andamento ? 'a siege tá rolando agora! ' : ag ? 'próxima siege: ' + quando(ag) + '. ' : 'não tem siege marcada agora. ') + (dono ? 'o castelo é do clã ' + dono : 'o castelo ainda é do servidor') + '. pra participar: clã nível ' + K.claSiege + ', ' + K.minMembros + ' membros e estar entre os 5 que mais entregarem Insígnia do Trono ao Arauto de Dion';
}
function falaServidor(t, c){
  const q = Rates.carrega(), nv = c.nv || 1;
  if(/\b(comec\w*|sou nov[oa]|dicas?|primeira vez|faco)\b/.test(t)){ const s = spotPara(nv, c.pos ? c.pos.x : R.PRACA[0], c.pos ? c.pos.z : R.PRACA[1]), g = guia(); return 'caça ' + (s ? nomeMob(s.tipo) + ' (' + onde(s.x, s.z, c.pos) + ')' : 'perto da cidade') + ', pega os espólios do chão e vende na cidade pra comprar arma' + (g ? '. no nível ' + Math.min(...Novato.TAB.guerreiro.map(b => b[2])) + ' pega buff no Newbie Guide' : '') + '. no 20 troca de classe'; }
  return 'é Lineage 2 no navegador, com combate de mira. XP ' + q.RateXp + 'x, nível máximo ' + q.MaxLevel + '. você caça em volta de Dion, vende espólio, troca de classe no 20, 40 e 76. tem Prime todo dia às ' + PRIME.inicio.replace(':00', 'h') + ' e siege do castelo';
}
function memoria(t, c){
  const M = c.mem, p = M && M.pessoa(c.quem); if(/\b(mim|me conhece)\b/.test(t)) return p && p.n > 1 ? 'claro, já falamos ' + p.n + 'x' + (p.assunto ? ', a última foi sobre ' + p.assunto : '') + (p.grupo ? '. e já caçamos juntos' : '') : 'a gente tá se conhecendo agora!';
  const b = M && M.melhor(), u = M && M.M.mortes[M.M.mortes.length - 1]; return (b ? 'meu melhor spot até agora foi ' + nomeMob(b.tipo) + ', ' + NUM(b.taxa) + ' de XP por minuto' : 'ainda tô medindo os spots') + (u ? '. e morri pra ' + (u.por || 'mob') + ' no nível ' + u.nv + ', então evito aquele canto' : '');
}
/* frases de 120 (limite do chat), cortadas em ponto ou espaco; ate 3 */
function partes(s, max){ const o = []; s = String(s).replace(/\s+/g, ' ').trim(); while(s && o.length < (max || 3)){ if(s.length <= 118){ o.push(s); break; } let k = s.lastIndexOf('. ', 117); if(k > 40){ o.push(s.slice(0, k)); s = s.slice(k + 2); continue; } k = s.lastIndexOf(', ', 117); if(k < 50) k = s.lastIndexOf(' ', 117); o.push(s.slice(0, k)); s = s.slice(k).replace(/^[ ,]+/, ''); } return o; }
/* fatos para o modelo de linguagem (so usado se o dono ja tiver posto a chave) */
function fatos(c){ return [falaServidor('', c), falaPrime('', null, c), falaSiege(c), falaGk(), falaClasse('', 0), c.nv ? falaSpot(c.nv, c) : ''].filter(Boolean).join(' | '); }
module.exports = { responde, partes, plano, spotPara, chave, nota, nivelDe, nomeMob, xpDe, nomeClasse, onde, fatos, RAMO, NV_RAMO, NPCS, mundoNpc, porPapel, guia, precoDe, VIZ, GRAUS, LJ, Inv, Rates, Prog, init: dir => { Rates.init(dir); } };
