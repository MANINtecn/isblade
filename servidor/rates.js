/* Rates do servidor (dono 29/11/2026: tudo igual ao L2, configuravel por painel).
   Padrao: servidor/rates_padrao.json (mesmos nomes do server.properties do aCis). O que o admin muda no painel fica em <DATA_DIR>/rates.json
   (fora do git: o git pull da VPS nao briga com ele) e vale na hora, sem reiniciar. Cada mudanca vai para <DATA_DIR>/rates_historico.log. */
const fs = require('fs'), path = require('path');
const PADRAO = path.join(__dirname, 'rates_padrao.json');
let DIR = path.join(__dirname, 'dados'), R = null, base = {};
const LIMITES = { MaxLevel: [1, 99], AlcanceArco: [30, 150], AlcanceMagia: [30, 150], ReNoS: [0, 1] }, OUVE = [];                     /* o resto: numero de 0 a 10000 */
function carrega(){
  try { base = JSON.parse(fs.readFileSync(PADRAO, 'utf8')); } catch(e){ console.error('rates: sem', PADRAO, e.message); base = { RateXp: 1, MaxLevel: 80 }; }
  let ov = {}; try { ov = JSON.parse(fs.readFileSync(path.join(DIR, 'rates.json'), 'utf8')); } catch(e){}
  if((ov._economia | 0) !== (base._economia | 0)) delete ov.RateDropAdena;      /* [espolios 29/12/2026] valor da economia antiga (75) nao vale mais */
  R = {}; for(const k in base) if(k[0] !== '_') R[k] = (typeof ov[k] === 'number') ? ov[k] : base[k];
  return R;
}
function init(dir){ if(dir) DIR = dir; carrega(); return R; }
const get = () => R || carrega();
const padrao = () => { const o = {}; for(const k in base) if(k[0] !== '_') o[k] = base[k]; return o; };
/* muda varios de uma vez; devolve { ok, erro, rates } */
function muda(novos, quem){
  if(!novos || typeof novos !== 'object') return { erro: 'nada para mudar' };
  const atual = get(), mud = {};
  for(const k in novos){
    if(!(k in atual)) return { erro: 'rate desconhecido: ' + k };
    const v = Number(novos[k]), lim = LIMITES[k] || [0, 10000];
    if(!isFinite(v) || v < lim[0] || v > lim[1]) return { erro: k + ' tem que ser um numero de ' + lim[0] + ' a ' + lim[1] };
    if((k === 'MaxLevel' || k === 'ReNoS') && !Number.isInteger(v)) return { erro: k + ' tem que ser inteiro' };
    if(v !== atual[k]) mud[k] = [atual[k], v];
  }
  if(!Object.keys(mud).length) return { ok: true, rates: atual };
  let ov = {}; try { ov = JSON.parse(fs.readFileSync(path.join(DIR, 'rates.json'), 'utf8')); } catch(e){}
  if((ov._economia | 0) !== (base._economia | 0)){ delete ov.RateDropAdena; ov._economia = base._economia | 0; }
  for(const k in mud) ov[k] = mud[k][1];
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, 'rates.json'), JSON.stringify(ov, null, 2));
  const linha = new Date().toISOString() + ' ' + (quem || '?') + ' ' + Object.keys(mud).map(k => k + ': ' + mud[k][0] + ' -> ' + mud[k][1]).join(', ') + '\n';
  try { fs.appendFileSync(path.join(DIR, 'rates_historico.log'), linha); } catch(e){}
  console.log('[rates] ' + linha.trim());
  carrega(); OUVE.forEach(f => { try { f(mud); } catch(e){ console.error('rates:', e.message); } }); return { ok: true, rates: R, mudou: mud };
}
function historico(n){ try { return fs.readFileSync(path.join(DIR, 'rates_historico.log'), 'utf8').trim().split('\n').filter(Boolean).slice(-(n || 30)).reverse(); } catch(e){ return []; } }
module.exports = { aoMudar: f => OUVE.push(f), init, get, padrao, muda, historico, carrega };
