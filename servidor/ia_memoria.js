'use strict';
/* MEMORIA da jogadora IA (02/01/2027): simples e limitada, em <DATA_DIR>/ia_memoria.json (sobrevive ao reinicio).
   spots: quanto XP por minuto cada area rendeu e quantas vezes ela morreu la (muda a escolha do proximo spot);
   pessoas: com quem falou, ultimo assunto e se ja cacaram juntos. Nao guarda texto de conversa nem dado de conta. */
const fs = require('fs'), path = require('path');
const MAX_SPOTS = 60, MAX_PESSOAS = 100, MAX_MORTES = 20, DIA = 864e5;
module.exports = function(dir, quem){
  const ARQ = path.join(dir, 'ia_memoria.json'), M = { spots: {}, pessoas: {}, mortes: [] }; let T = null;
  const tudo = () => { try { return JSON.parse(fs.readFileSync(ARQ, 'utf8')) || {}; } catch(e){ return {}; } };
  { const g = tudo()[quem]; if(g && typeof g === 'object') for(const k in M) if(g[k] && typeof g[k] === 'object') M[k] = g[k]; if(!Array.isArray(M.mortes)) M.mortes = []; }
  const limpa = (o, n) => { const k = Object.keys(o); if(k.length > n) k.sort((a, b) => (o[a].ult || 0) - (o[b].ult || 0)).slice(0, k.length - n).forEach(q => delete o[q]); };
  function grava(){ clearTimeout(T); T = null; try { const A = tudo(); A[quem] = M; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(ARQ + '.tmp', JSON.stringify(A)); fs.renameSync(ARQ + '.tmp', ARQ); } catch(e){ console.error('ia: memoria nao gravou', e.message); } }
  const sujo = () => { if(!T){ T = setTimeout(grava, 4000); if(T.unref) T.unref(); } };
  const spot = (k, d) => { const s = M.spots[k] || (M.spots[k] = Object.assign({ min: 0, xp: 0, mortes: 0 }, d)); s.ult = Date.now(); return s; };
  return {
    M, grava,
    rendeu(k, d, min, xp, nv){ if(!(min > 0)) return; const s = spot(k, d); if(s.nvEla !== nv){ s.nvEla = nv; s.min *= .3; s.xp *= .3; } s.min += min; s.xp += xp; limpa(M.spots, MAX_SPOTS); sujo(); },      /* nivel novo: o que rendia antes vale menos */
    morreu(k, d, por, nv){ const s = spot(k, d); s.mortes = (s.mortes || 0) + 1; s.tMorte = Date.now(); s.nvMorte = nv; M.mortes.push({ k, por, nv, x: d.x, z: d.z, t: Date.now() }); while(M.mortes.length > MAX_MORTES) M.mortes.shift(); limpa(M.spots, MAX_SPOTS); sujo(); return s.mortes; },
    /* peso das mortes: cada uma corta pela metade; passa com o tempo (1 dia) ou quando ela sobe 3 niveis */
    medo(k, nv){ const s = M.spots[k]; if(!s || !s.mortes || Date.now() - (s.tMorte || 0) > DIA || nv >= (s.nvMorte || 0) + 3) return 1; return Math.pow(.5, Math.min(4, s.mortes)); },
    taxa(k, nv){ const s = M.spots[k]; return s && s.min >= 2 && Math.abs((s.nvEla || 0) - nv) <= 1 ? s.xp / s.min : 0; },
    melhor(){ let b = null; for(const k in M.spots){ const s = M.spots[k]; if(s.min < 2) continue; const t = s.xp / s.min; if(!b || t > b.taxa) b = Object.assign({ k, taxa: t }, s); } return b; },
    falou(n, assunto, nv){ n = String(n).slice(0, 20); const k = n.toLowerCase(), p = Object.prototype.hasOwnProperty.call(M.pessoas, k) ? M.pessoas[k] : { nome: n, n: 0, prim: Date.now() }; M.pessoas[k] = p; p.n++; p.antes = p.ult || 0; p.ult = Date.now(); if(assunto) p.assunto = String(assunto).slice(0, 24); if(nv) p.nv = nv; limpa(M.pessoas, MAX_PESSOAS); sujo(); return p; },
    pessoa(n){ const k = String(n).toLowerCase(); return Object.prototype.hasOwnProperty.call(M.pessoas, k) ? M.pessoas[k] : null; },
    cacou(n){ const p = this.pessoa(n) || this.falou(n, 'grupo'); p.grupo = (p.grupo || 0) + 1; sujo(); }
  };
};
