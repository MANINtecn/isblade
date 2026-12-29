"""[29/12/2026] Compacta as animacoes de cada raca (saida do loco_l2_anims.py com RACA=1): giro em int16, taxa perto da original do L2, trilho parado = 1 quadro, posicao so nos ossos que saem do repouso (Bip01 guarda a altura).
Separa em dois pacotes: assets/personagens/luta_l2/<PSA>.glb (posturas e golpes por arma) e assets/personagens/social_l2/<PSA>.glb (sociais, sentar, pegar; baixa so no primeiro uso).
Uso (na pasta prototipo): python tools/blender_fx/compacta_raca_l2.py <pasta com os .glb>"""
import json, struct, sys, os, glob, numpy as np
CT = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}; NC = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def abre(f): b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; return json.loads(b[20:20 + n]), b[28 + n:]
def le(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; return np.frombuffer(B, CT[a['componentType']], a['count'] * NC[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1).astype(float)
def giro(t0, v, t):      # interpolacao normalizada (os quadros de entrada estao a 48 por segundo)
    k = np.clip(np.searchsorted(t0, t, 'right') - 1, 0, max(0, len(t0) - 2)); k2 = np.minimum(k + 1, len(t0) - 1); d = np.maximum(t0[k2] - t0[k], 1e-9); f = np.clip((t - t0[k]) / d, 0, 1)[:, None]
    a, b = v[k], v[k2]; b = np.where((a * b).sum(1, keepdims=True) < 0, -b, b); r = a * (1 - f) + b * f; return r / np.linalg.norm(r, axis=1, keepdims=True)
def escreve(j, B, clipes, out):
    bin_, views, acc, anims = bytearray(), [], [], []
    def poe(arr, ct, tipo, norm=False, mm=False):
        while len(bin_) % 4: bin_.append(0)
        views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': arr.nbytes}); bin_.extend(arr.tobytes()); a = {'bufferView': len(views) - 1, 'componentType': ct, 'count': len(arr), 'type': tipo}
        if norm: a['normalized'] = True
        if mm: a['min'] = [float(arr.min())]; a['max'] = [float(arr.max())]
        acc.append(a); return len(acc) - 1
    for a in clipes:
        nome = a['name']; T = {c['sampler']: le(j, B, a['samplers'][c['sampler']]['input']).ravel() for c in a['channels']}; fim = max(t[-1] for t in T.values()); fps = 24 if 'Atk' in nome and 'Wait' not in nome or nome.startswith('Magic') else 15 if nome.startswith('Run') else 12
        n = max(2, int(round(fim * fps)) + 1); t = np.linspace(0, fim, n); tn = poe(t.astype('<f4'), 5126, 'SCALAR', mm=True); t1 = poe(np.zeros(1, '<f4'), 5126, 'SCALAR', mm=True); S, C = [], []
        for c in a['channels']:
            p = c['target']['path']; no = j['nodes'][c['target']['node']].get('name', '')
            if p == 'scale' or no.endswith('Nub'): continue
            v = le(j, B, a['samplers'][c['sampler']]['output']); t0 = T[c['sampler']]
            if p == 'rotation':
                v = v / np.linalg.norm(v, axis=1, keepdims=True); r = giro(t0, v, t); 
                for i in range(1, n):
                    if (r[i] * r[i - 1]).sum() < 0: r[i] = -r[i]
                par = np.abs(r - r[0]).max() < .0008; o = poe(np.round((r[:1] if par else r) * 32767).astype('<i2'), 5122, 'VEC4', True)
            else:
                r = np.stack([np.interp(t, t0, v[:, k]) for k in range(3)], 1); rep = np.array(j['nodes'][c['target']['node']].get('translation', [0, 0, 0])); par = np.abs(r - r[0]).max() < .02
                if no != 'Bip01' and np.abs(r - rep).max() < .03: continue
                o = poe((r[:1] if par else r).astype('<f4'), 5126, 'VEC3')
            S.append({'input': t1 if par else tn, 'output': o, 'interpolation': 'LINEAR'}); C.append({'sampler': len(S) - 1, 'target': c['target']})
        anims.append({'name': nome, 'samplers': S, 'channels': C})
    N = [{k: v for k, v in n.items() if k in ('name', 'children', 'translation', 'rotation', 'scale')} for n in j['nodes']]
    J = json.dumps({'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': j['scenes'][0]['nodes']}], 'nodes': N, 'animations': anims, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}, separators=(',', ':')).encode()
    J += b' ' * (-len(J) % 4); bin_ += b'\0' * (-len(bin_) % 4); os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(bin_)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(bin_), b'BIN\0') + bytes(bin_)); print(out, len(anims), 'clipes', os.path.getsize(out) // 1024, 'KB')
SOC = ('Social', 'Sit', 'Stand', 'PicItem')
for f in sorted(glob.glob(sys.argv[1] + '/*.glb')):
    j, B = abre(f); k = os.path.basename(f); s = [a for a in j['animations'] if a['name'].startswith(SOC)]; l = [a for a in j['animations'] if not a['name'].startswith(SOC)]
    escreve(j, B, s, 'assets/personagens/social_l2/' + k)
    if k != 'MFighter.glb': escreve(j, B, l, 'assets/personagens/luta_l2/' + k)      # o Humano ja tem os dele no proprio corpo
