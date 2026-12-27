/* Calcula o que se enxerga de cada ponto de Dion (js/oclusao.js usa no jogo). REFAZER sempre que assets/maps/dion/dion.glb mudar de pecas: a tabela casa pelo numero da peca.
   1. Servidor local do jogo ligado; Chrome aberto com --remote-debugging-port=PORTA, logado, em  cidade.html?dev=1&off=fusao  (sem fusao = uma malha por peca do GLB)
   2. node tools/oclusao/calcular.mjs PORTA PASTA/NOME x0 x1 z0 z1 passo [alvos]      (grava NOME.bin e NOME.json; ~28 ms por ponto e altura)
        cidade, 5 min cada metade:  ... PASTA/alvA 1430 1722 -240 -92 4 alvos     ... PASTA/alvB 1430 1722 -88 60 4 alvos
        campo, 13 min:              ... PASTA/campo 856 2168 -632 680 16
   3. python tools/oclusao/empacotar.py PASTA alvA,alvB campo      e subir o ?v= de dion_visivel.bin no cidade.html
   Em cada ponto desenha as 6 faces (512 px) com cada peca numa cor-numero; peca com pelo menos 1 pixel = visivel (visibilidade.js). Portoes nao tapam nada: podem abrir. */
import fs from 'fs'; import { createRequire } from 'module'; import { fileURLToPath } from 'url'; import path from 'path';
const AQUI = path.dirname(fileURLToPath(import.meta.url)), WebSocket = createRequire(path.join(AQUI, '../../../servidor/server.js'))('ws');
const [porta, saida, ...r] = process.argv.slice(2), [x0, x1, z0, z1, P] = r.slice(0, 5).map(Number), ALVO = r[5] === 'alvos' ? 1 : 0, esp = ms => new Promise(q => setTimeout(q, ms));
if(!P){ console.log('uso: node calcular.mjs PORTA SAIDA x0 x1 z0 z1 passo [alvos]'); process.exit(1); }
const pg = (await (await fetch('http://127.0.0.1:' + porta + '/json')).json()).find(q => q.type === 'page' && /cidade/.test(q.url)); if(!pg) throw new Error('abra cidade.html?dev=1&off=fusao no Chrome dessa porta');
const ws = new WebSocket(pg.webSocketDebuggerUrl, { maxPayload: 3e8 }), espera = {}; let n = 0; await new Promise(q => ws.on('open', q)); ws.on('message', d => { const m = JSON.parse(d); if(espera[m.id]) espera[m.id](m); });
const js = e => new Promise((ok, ruim) => { const id = ++n; espera[id] = m => { delete espera[id]; const q = m.result || {}; if(q.exceptionDetails) ruim(new Error(((q.exceptionDetails.exception || {}).description || 'erro').slice(0, 400))); else ok(q.result && q.result.value); }; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, returnByValue: true, awaitPromise: true } })); });
for(let i = 0; i < 120 && !(await js(`!!(window.__dbg&&window.MapaVivo&&MapaVivo.info().dion.estado===2)`)); i++) await esp(500);
console.log(await js(fs.readFileSync(path.join(AQUI, 'visibilidade.js'), 'utf8'))); if(ALVO) console.log('pontos de corpo', await js('__ocAlvos(1430,-240,37,38,8)'));
await js(`window.requestAnimationFrame=()=>0;window.__base=(x,z)=>{for(let r=0;r<=${Math.max(12, P)};r+=2)for(let k=0;k<(r?8:1);k++){const a=k*Math.PI/4,q=MapaVivo.pisos('dion',x+Math.sin(a)*r,z+Math.cos(a)*r);if(q.length)return Math.min(...q);}return null;};1`);
const bin = fs.openSync(saida + '.bin', 'w'), bases = [], t0 = Date.now();
for(let z = z0; z <= z1; z += P){
  const q = JSON.parse(await js(`(()=>{const B=[],L=[],nb=((__ocInfo.n+7)>>3),na=${ALVO ? 176 : 0};for(let x=${x0};x<=${x1};x+=${P}){const b=__base(x,${z});B.push(b);for(const h of [.8,3,8,15]){const s=new Uint8Array(nb+na);if(b!==null){s.set(__oc(x,b+h,${z}));if(na)s.set(__ocVe(x,b+h,${z}),nb);}L.push(s);}}
    const T=new Uint8Array(L.length*(nb+na));L.forEach((a,i)=>T.set(a,i*(nb+na)));let s='';for(let i=0;i<T.length;i+=8192)s+=String.fromCharCode.apply(null,T.subarray(i,i+8192));return JSON.stringify({B,d:btoa(s)});})()`));
  fs.writeSync(bin, Buffer.from(q.d, 'base64')); bases.push(q.B); if(bases.length % 10 === 0) console.log('linha', bases.length, Math.round((Date.now() - t0) / 1000) + ' s'); }
fs.writeFileSync(saida + '.json', JSON.stringify({ x0, x1, z0, z1, P, nz: bases.length, bases })); console.log('pronto', saida, bases.length, 'linhas'); ws.close();
