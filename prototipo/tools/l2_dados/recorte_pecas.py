"""[29/12/2026] Pecas de armadura cuja textura tem RECORTE (alfa 255/0: tiras, correntes, abas) saiam opacas: apareciam placas pretas (ex.: ombro da Elfa Negra).
Olha o alfa so onde a peca desenha; se a maior parte e 255 e ha buraco (0), marca o material como MASK. Alfa de brilho (quase tudo 0) fica como esta.
Rodar depois de exportar_pecas_armadura.py (na pasta prototipo):  python tools/l2_dados/recorte_pecas.py   e depois node tools/assets_web/otimizar.mjs"""
import io, glob, json, os, struct, numpy as np
from PIL import Image
CT = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def ac(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; return np.frombuffer(B, CT[a['componentType']], a['count'] * NC[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1)
n = 0
for f in sorted(glob.glob('assets/armaduras/l2/*.glb')) + ['assets/personagens/darkelf_f.glb', 'assets/personagens/darkelf_m.glb']:
    b = open(f, 'rb').read(); q = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + q]); B = b[28 + q:]; muda = []
    for k, m in enumerate(j.get('materials', [])):
        t = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
        if not t or m.get('alphaMode', 'OPAQUE') != 'OPAQUE': continue
        v = j['bufferViews'][j['images'][j['textures'][t['index']]['source']]['bufferView']]; s = v.get('byteOffset', 0); im = Image.open(io.BytesIO(B[s:s + v['byteLength']]))
        if 'A' not in im.getbands(): continue
        a = np.array(im.getchannel('A')); us = []
        for me in j['meshes']:
            for p in me['primitives']:
                if p.get('material') != k: continue
                U = ac(j, B, p['attributes']['TEXCOORD_0']).astype(float); I = ac(j, B, p['indices']).ravel().reshape(-1, 3)
                for w in ((1/3, 1/3, 1/3), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6), (.5, .5, 0), (0, .5, .5), (.5, 0, .5)): us.append(U[I[:, 0]] * w[0] + U[I[:, 1]] * w[1] + U[I[:, 2]] * w[2])
        if not us: continue
        U = np.concatenate(us) % 1; A = a[(U[:, 1] * (a.shape[0] - 1)).astype(int), (U[:, 0] * (a.shape[1] - 1)).astype(int)]
        if (A >= 250).mean() > .5 and (A < 10).mean() > .005: m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .5; muda.append(m['name'])
    if muda:
        J = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode('utf8'); J += b' ' * (-len(J) % 4); R = b[20 + q:]
        open(f, 'wb').write(struct.pack('<4sII', b'glTF', 2, 20 + len(J) + len(R)) + struct.pack('<I4s', len(J), b'JSON') + J + R); n += 1; print(os.path.basename(f), muda)
print(n, 'arquivos')
