/* Vento das arvores de Dion: grava, para cada vertice do mapa ENTREGUE (assets_web/maps/dion/dion.glb), quanto ele balanca (StaticMesh.bSwayObject do cliente: ate 1 grau a partir do pe).
   Fica fora do GLB para ninguem baixar o mapa de novo. Preso ao hash da entrega: se o mapa for refeito, rode de novo (sem isso as arvores so ficam paradas).
   Entrada (fora do git): tools/dion/raw_dion/deco/balanco.bin = x,y,z, pe x,y,z, Frequency (f4), por vertice que balanca.
   Saida: assets/maps/dion/dion_vento.bin = 'VEN1', 12 bytes do hash, u32 n pecas ; por peca: u16 malha, u16 primitiva, u32 vertices ; depois 4 bytes por vertice:
          altura/0,25 ; (distancia no rumo do vento)/0,25 + 128 ; fase (sorteio por arvore) ; meia volta em decimos de segundo (0 = parado)
   Uso (na pasta prototipo): node tools/assets_web/vento_dion.mjs */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
await MeshoptDecoder.ready;
const man = JSON.parse(fs.readFileSync('js/assets_manifesto.js', 'utf8').match(/window\.ASSETS_WEB=(\{.*\})/s)[1]), hash = man.m['assets/maps/dion/dion.glb'];
const b0 = fs.readFileSync('tools/dion/raw_dion/deco/balanco.bin'), B = new Float32Array(b0.buffer.slice(b0.byteOffset, b0.byteOffset + b0.length)), n = B.length / 7, C = .1, M = new Map();
const k = (a, b, c) => a + '_' + b + '_' + c, q = v => Math.floor(v / C);
for (let i = 0; i < n; i++) { const s = k(q(B[i * 7]), q(B[i * 7 + 1]), q(B[i * 7 + 2])), L = M.get(s); L ? L.push(i) : M.set(s, [i]); }
const acha = v => { let m = -1, md = .0025; const a = q(v[0]), b = q(v[1]), c = q(v[2]); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let l = -1; l < 2; l++) for (const w of M.get(k(a + i, b + j, c + l)) || []) { const d = (B[w * 7] - v[0]) ** 2 + (B[w * 7 + 1] - v[1]) ** 2 + (B[w * 7 + 2] - v[2]) ** 2; if (d < md) { md = d; m = w; } } return m; };
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('assets_web/maps/dion/dion.glb');
for (const no of doc.getRoot().listNodes()) if (no.getTranslation().some(x => x) || no.getScale().some(x => x !== 1)) throw new Error('no com transformacao: ' + no.getName());
const pecas = [], porMat = new Map(), ac = x => { const s = Math.sin(x) * 43758.5453; return s - Math.floor(s); }, u8 = x => Math.max(0, Math.min(255, Math.round(x))); let tot = 0;
doc.getRoot().listMeshes().forEach((me, mi) => me.listPrimitives().forEach((p, pi) => {
  const P = p.getAttribute('POSITION'), o = Buffer.alloc(P.getCount() * 4); let t = 0; const v = [0, 0, 0];
  for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); const w = acha(v); if (w < 0) { o[i * 4 + 1] = 128; continue; }
    const r = [0, 1, 2].map(a => v[a] - B[w * 7 + 3 + a]); o[i * 4] = u8(r[1] / .25); o[i * 4 + 1] = u8((.8 * r[0] + .6 * r[2]) / .25 + 128); o[i * 4 + 2] = Math.floor(ac(B[w * 7 + 3] * 12.9898 + B[w * 7 + 5] * 78.233) * 256); o[i * 4 + 3] = u8(B[w * 7 + 6] / .3); t++; }
  const mt = p.getMaterial(); if (t) porMat.set(mt, 1); tot += t; pecas.push({ mi, pi, o, mt }); }));
const usa = pecas.filter(p => porMat.has(p.mt)), cab = Buffer.alloc(20); cab.write('VEN1', 0); cab.write(hash.padEnd(12, ' '), 4, 'latin1'); cab.writeUInt32LE(usa.length, 16);      // todas as pecas do material entram (zeradas quando nao balanca): assim a fusao de pecas do jogo nao se divide
const lst = Buffer.alloc(usa.length * 8); usa.forEach((p, i) => { lst.writeUInt16LE(p.mi, i * 8); lst.writeUInt16LE(p.pi, i * 8 + 2); lst.writeUInt32LE(p.o.length / 4, i * 8 + 4); });
fs.writeFileSync('assets/maps/dion/dion_vento.bin', Buffer.concat([cab, lst, ...usa.map(p => p.o)]));
console.log('hash', hash, '| vertices que balancam', tot, 'de', n, '| pecas', usa.length, '| materiais', [...porMat.keys()].map(m => m.getName()).join(' '), '| KB', fs.statSync('assets/maps/dion/dion_vento.bin').size >> 10);
