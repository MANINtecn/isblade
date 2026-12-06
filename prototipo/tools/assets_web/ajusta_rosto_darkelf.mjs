/* [rosto-darkelf 05/12/2026] dono: "o rosto da Dark Elf, com o cabelo, subiu; tem um corte, ta mal encaixado".
   O rosto da Dark Elf e uma peca feita a mao (o FDarkElf_m000_f do DarkElf.ukx deste cliente vem danificado: umodel "bad LOD#0 mesh").
   Ajuste: desce rosto + cabelos e o topo do pescoco (vertices 100% na Bip01_head) em DY unidades do L2, rigido (mesmo osso), sem mexer em animacao.
   Uso (nesta pasta): [DZ=-1] node ajusta_rosto_darkelf.mjs <DY> arq1.glb [arq2.glb ...]   (DZ = deslocamento para tras (negativo) / frente, 06/12: dono pediu o rosto um pouco para tras)   -> depois rodar otimizar.mjs e verificar.mjs */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [dyS, ...arqs] = process.argv.slice(2); const DY = parseFloat(dyS), DZ = parseFloat(process.env.DZ || '0');
for (const f of arqs) {
  const doc = await io.read(f); let n = 0;
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(), skin = node.getSkin(); if (!mesh || !skin) continue;
    const nm = (node.getName() + ' ' + mesh.getName()).toLowerCase(), cabeca = /face|hair|_ah|_bh/.test(nm), peito = /chest|_u\b|m0\d\d_u/.test(nm);
    if (!cabeca && !peito) continue;
    const hi = skin.listJoints().findIndex(j => j.getName() === 'Bip01_head');
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), a = P.getArray().slice();
      for (let i = 0; i < P.getCount(); i++) {
        if (!cabeca) { const j = J.getElement(i, []), w = W.getElement(i, []); let s = 0; for (let k = 0; k < 4; k++) if (j[k] === hi) s += w[k]; if (s < .99) continue; }
        a[i * 3 + 1] += DY; a[i * 3 + 2] += DZ; n++;
      }
      P.setArray(a);
    }
  }
  await io.write(f, doc); console.log(f, 'vertices movidos:', n);
}
