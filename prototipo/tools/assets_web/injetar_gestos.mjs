/* copia os clipes gesto1..3 e hab de um GLB para outro do mesmo esqueleto, pelo nome do osso (tools/blender_mobs/acrescentar_gestos.py).
   Antes confere se o `wait` dos dois e igual: esqueleto diferente nao recebe nada. Uso: node injetar_gestos.mjs <gestos.glb> <modelo.glb> */
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , DE, PARA] = process.argv, io = new NodeIO().registerExtensions(ALL_EXTENSIONS), a = await io.read(DE), b = await io.read(PARA), R = b.getRoot();
const nos = new Map(R.listNodes().map(n => [n.getName(), n])), clipe = (d, n) => d.getRoot().listAnimations().find(x => x.getName() === n);
const canais = an => new Map(an.listChannels().map(c => [c.getTargetNode().getName() + '|' + c.getTargetPath(), c]));
const wa = canais(clipe(a, 'wait')), wb = canais(clipe(b, 'wait')); let dif = 0, n = 0;
for(const [k, c] of wb){ const o = wa.get(k); if(!o) continue; const p = c.getSampler().getOutput().getElement(0, []), q = o.getSampler().getOutput().getElement(0, []); n++; let e = 0, s = 0; for(let i = 0; i < p.length; i++){ e = Math.max(e, Math.abs(p[i] - q[i])); s = Math.max(s, Math.abs(p[i] + q[i])); } if(k.endsWith('rotation')) e = Math.min(e, s); if(!/Armature|^root/i.test(k)) dif = Math.max(dif, k.endsWith('translation') ? e / 100 : e); }
if(n < 5 || dif > .02){ console.log('ESQUELETO DIFERENTE (' + n + ' canais, diferenca ' + dif.toFixed(3) + '): nada mudou'); process.exit(0); }
const buf = R.listBuffers()[0], fora = new Set(), feitos = [];
for(const x of a.getRoot().listAnimations()){ const nome = x.getName(); if(!/^(gesto\d|hab)$/.test(nome)) continue; const v = clipe(b, nome); if(v) v.dispose(); const an = b.createAnimation(nome); let c2 = 0;
  for(const c of x.listChannels()){ const no = nos.get(c.getTargetNode().getName()); if(!no){ fora.add(c.getTargetNode().getName()); continue; } if(!wb.has(no.getName() + '|' + c.getTargetPath())) continue;
    const s = c.getSampler(), cp = q => b.createAccessor().setType(q.getType()).setArray(q.getArray().slice()).setNormalized(q.getNormalized()).setBuffer(buf), s2 = b.createAnimationSampler().setInput(cp(s.getInput())).setOutput(cp(s.getOutput())).setInterpolation(s.getInterpolation());
    an.addSampler(s2).addChannel(b.createAnimationChannel().setTargetNode(no).setTargetPath(c.getTargetPath()).setSampler(s2)); c2++; } feitos.push(nome + ':' + c2); }
await io.write(PARA, b); console.log('ok', feitos.join(' '), 'dif', dif.toFixed(4), fora.size ? 'ossos fora: ' + [...fora].join(',') : '');
