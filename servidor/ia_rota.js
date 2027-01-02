'use strict';
/* ROTA da jogadora IA (02/01/2027): caminhos a pe em Dion, pelo MESMO chao dos jogadores e dos mobs (mobs_mundo.js -> G.chao).
   So leitura: le o mapa e os spots, nunca simula mob. Roda no processo da IA, fora do laco do servidor.
   Ao ligar, enche a regiao a partir da praca em celulas de 2 m (uma vez, menos de 1 s); cada rota e um A* em vetores (poucos ms). */
const Mobs = require('./mobs_mundo');
const P = 2, DEGRAU = 1.04, PRACA = [1572, -42, -45.4];
const X0 = 840, Z0 = -650, NX = 680, NZ = 680, N = NX * NZ;              /* mundo: Dion = local + 1500 no x */
const VX = [1, 0, -1, 0], VZ = [0, 1, 0, -1];
const W = new Mobs.Mundo('dion', Mobs.xfDe('dion')), G = W.G;
const H = new Float32Array(N).fill(NaN), L = new Uint8Array(N);          /* altura da celula; bits 1,2,4,8 = da para ir a leste, sul, oeste, norte */
const cel = (x, z) => { const i = Math.round((x - X0) / P), j = Math.round((z - Z0) / P); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
const cx = c => X0 + (c % NX) * P, cz = c => Z0 + Math.floor(c / NX) * P;
function passo(h, x, z, x2, z2){ const m = G.chao((x + x2) / 2, (z + z2) / 2, h); if(m === null || Math.abs(m - h) > DEGRAU) return null; const n = G.chao(x2, z2, m); return n === null || Math.abs(n - m) > DEGRAU ? null : n; }
(function enche(){
  const a = cel(PRACA[0], PRACA[1]), h0 = G.chao(cx(a), cz(a), PRACA[2]); if(h0 === null) return; H[a] = h0; const q = [a];
  for(let n = 0; n < q.length; n++){
    const c = q[n], x = cx(c), z = cz(c);
    for(let k = 0; k < 4; k++){
      const c2 = cel(x + VX[k] * P, z + VZ[k] * P); if(c2 < 0) continue; const h = passo(H[c], x, z, x + VX[k] * P, z + VZ[k] * P); if(h === null) continue;
      if(H[c2] !== H[c2]){ H[c2] = h; q.push(c2); } else if(Math.abs(H[c2] - h) > DEGRAU) continue;      /* outro andar por cima: nao liga */
      L[c] |= 1 << k;
    }
  }
})();
/* celula alcancavel a pe mais perto do ponto (ate r metros) */
function perto(x, z, y, r){
  let m = -1, md = 1e9; const R = Math.ceil((r || 8) / P);
  for(let a = -R; a <= R; a++) for(let b = -R; b <= R; b++){ const c = cel(x + a * P, z + b * P); if(c < 0 || H[c] !== H[c]) continue; if(typeof y === 'number' && Math.abs(H[c] - y) > 3) continue; const d = Math.hypot(cx(c) - x, cz(c) - z); if(d < md){ md = d; m = c; } }
  return md <= (r || 8) ? m : -1;
}
/* anda em linha reta com passos de 0,5 m: devolve a altura no fim ou null se bater em algo */
function reta(x, z, y, x2, z2){ const d = Math.hypot(x2 - x, z2 - z), n = Math.max(1, Math.ceil(d / .5)); let h = y; for(let i = 1; i <= n; i++){ const q = G.chao(x + (x2 - x) * i / n, z + (z2 - z) * i / n, h); if(q === null || Math.abs(q - h) > DEGRAU) return null; h = q; } return h; }

/* ---- spots: so os que da para chegar andando ---- */
const SPOTS = W.L.map(q => q.s).map(s => { const c = perto(s.x, s.z, s.h, 8); return c < 0 ? null : { tipo: s.tipo, x: s.x, z: s.z, h: s.h, n: s.n || 1, raio: s.raio || 4, chefe: !!s.chefe, agr: +s.agr || 0, cel: c }; }).filter(Boolean);

/* ---- perigo: custo extra perto de quem e forte demais para o nivel dela ---- */
const PER = new Uint8Array(N); let perNv = -1;
function perigo(nv, nivelDe, extra){
  const k = nv + '|' + (extra || []).length; if(k === perNv) return; perNv = k; PER.fill(0);
  const marca = (x, z, r, v) => { for(let a = -r; a <= r; a += P) for(let b = -r; b <= r; b += P){ if(a * a + b * b > r * r) continue; const c = cel(x + a, z + b); if(c >= 0) PER[c] = Math.max(PER[c], v); } };
  for(const s of SPOTS){ const d = nivelDe(s.tipo) - nv; if(s.chefe && d > -6) marca(s.x, s.z, 24, 20); else if(d > 4) marca(s.x, s.z, 14, 3 + Math.min(5, d - 4)); }
  for(const e of extra || []) marca(e.x, e.z, 22, 12);
}
/* ---- A* ---- */
const g = new Float32Array(N), de = new Int32Array(N), vez = new Uint32Array(N), fim = new Uint32Array(N); let rodada = 0;
const hp = [], hk = [];
function poe(c, f){ let i = hp.length; hp.push(c); hk.push(f); while(i){ const p = (i - 1) >> 1; if(hk[p] <= f) break; hp[i] = hp[p]; hk[i] = hk[p]; i = p; } hp[i] = c; hk[i] = f; }
function tira(){ const r = hp[0], c = hp.pop(), f = hk.pop(), n = hp.length; if(n){ let i = 0; for(;;){ let k = 2 * i + 1; if(k >= n) break; if(k + 1 < n && hk[k + 1] < hk[k]) k++; if(hk[k] >= f) break; hp[i] = hp[k]; hk[i] = hk[k]; i = k; } hp[i] = c; hk[i] = f; } return r; }
/* devolve [[x, z], ...] (pontos de virada) ou null */
function rota(x, z, y, x2, z2, r){
  const a = perto(x, z, y, 8), b = perto(x2, z2, null, r || 8); if(a < 0 || b < 0) return null; if(a === b) return [[x2, z2]];
  rodada++; hp.length = hk.length = 0; const bx = b % NX, bz = Math.floor(b / NX), est = c => { const i = Math.abs(c % NX - bx), j = Math.abs(Math.floor(c / NX) - bz); return Math.max(i, j) + .414 * Math.min(i, j); };
  g[a] = 0; de[a] = -1; vez[a] = rodada; poe(a, est(a)); let achou = false;
  while(hp.length){
    const c = tira(); if(c === b){ achou = true; break; } if(fim[c] === rodada) continue; fim[c] = rodada; const lig = L[c];
    for(let k = 0; k < 8; k++){
      let c2, v = 1;
      if(k < 4){ if(!(lig & (1 << k))) continue; c2 = c + VX[k] + VZ[k] * NX; }
      else { const p = k - 4, q = (p + 1) & 3; if(!(lig & (1 << p)) || !(lig & (1 << q))) continue; const c1 = c + VX[p] + VZ[p] * NX, c3 = c + VX[q] + VZ[q] * NX; if(!(L[c1] & (1 << q)) || !(L[c3] & (1 << p))) continue; c2 = c1 + VX[q] + VZ[q] * NX; v = 1.414; }
      if(fim[c2] === rodada) continue; const n = g[c] + v * (1 + PER[c2] + (L[c2] === 15 ? 0 : .8)); if(vez[c2] === rodada && g[c2] <= n) continue;      /* .8: nao raspa em parede */
      g[c2] = n; de[c2] = c; vez[c2] = rodada; poe(c2, n + est(c2));
    }
  }
  if(!achou) return null;
  const cs = []; for(let c = b; c >= 0; c = de[c]) cs.push(c); cs.reverse();
  /* estica: pula pontos enquanto der para ir reto sem entrar em perigo maior */
  const o = []; let i = 0;
  while(i < cs.length - 1){ let j = i + 1; for(let k = Math.min(cs.length - 1, i + 14); k > i + 1; k -= 2){ let p = 0; for(let n = i; n <= k; n++) p = Math.max(p, PER[cs[n]]); if(!p && reta(cx(cs[i]), cz(cs[i]), H[cs[i]], cx(cs[k]), cz(cs[k])) !== null){ j = k; break; } } i = j; o.push([cx(cs[i]), cz(cs[i])]); }
  return o;
}
module.exports = { PRACA, W, G, SPOTS, perto, reta, rota, perigo, altura: c => H[c], cx, cz, chao: (x, z, y) => G.chao(x, z, y), alcancaveis: () => { let n = 0; for(let i = 0; i < N; i++) if(H[i] === H[i]) n++; return n; }, zPerigo: () => { perNv = -1; } };
