# Grama original de Dion (tile 20_22 do Interlude): TerrainInfo.DecoLayers = 4 malhas (field_deco_S) espalhadas pelos mapas de densidade de L2DecoLayer.utx.
# Entrada (fora do git): raw_dion/deco/ = g0..g3.bin (x,y,z,giro,escala f4; sorteados por raw_dion/deco/grama.py a partir da densidade), capins.json (malhas), tx/ (texturas).
# Saida: assets/maps/dion/dion_grama.glb (as 4 malhas; o peso do vento sai da altura do vertice, no shader)
#        assets/maps/dion/dion_grama.bin = 'GRM1', u16 n celulas por lado, u16 lado da celula, f4 x0,z0,y0,py ; 4x f4 escala max ; 4 x (n*n+1) u32 inicio por celula ; 8 bytes por tufo: u16 x,z,y ; u8 giro, escala
# Depois: node tools/assets_web/otimizar.mjs assets/maps/dion/dion_grama.glb
import os, json, struct, numpy as np
os.chdir(os.path.dirname(os.path.abspath(__file__))); D = 'raw_dion/deco/'; S = '../../assets/maps/dion/'
CAM = [('dion_grass012', 'dion_grass015'), ('Dion_decostone01', 'Dion_decostone01'), ('Dion_flower_001', 'dion_fl_grass001'), ('dion_grass007', 'dion_grass010')]
X0, Z0, LADO, N = -660., -640., 20, 68
T = [np.fromfile(D + 'g%d.bin' % i, '<f4').reshape(-1, 5) for i in range(4)]
y0 = min(t[:, 1].min() for t in T) - .1; py = (max(t[:, 1].max() for t in T) + .1 - y0) / 65535; passo = N * LADO / 65535
cab = struct.pack('<4sHH4f', b'GRM1', N, LADO, X0, Z0, y0, py) + struct.pack('<4f', *[t[:, 4].max() for t in T]); ini = b''; dados = b''; base = 0
for t in T:
    c = ((t[:, 2] - Z0) // LADO).astype(int) * N + ((t[:, 0] - X0) // LADO).astype(int); assert c.min() >= 0 and c.max() < N * N
    o = np.argsort(c, kind='stable'); t, c = t[o], c[o]; ini += (np.searchsorted(c, np.arange(N * N + 1)) + base).astype('<u4').tobytes(); base += len(t)
    r = np.zeros(len(t), dtype=[('x', '<u2'), ('z', '<u2'), ('y', '<u2'), ('g', 'u1'), ('e', 'u1')])
    r['x'] = np.round((t[:, 0] - X0) / passo); r['z'] = np.round((t[:, 2] - Z0) / passo); r['y'] = np.round((t[:, 1] - y0) / py); r['g'] = (t[:, 3] / 6.2832 * 256).astype(int) % 256; r['e'] = np.round(t[:, 4] / t[:, 4].max() * 255); dados += r.tobytes()
open(S + 'dion_grama.bin', 'wb').write(cab + ini + dados); print('tufos', base, 'KB', (len(cab) + len(ini) + len(dados)) // 1024)
cap = json.load(open(D + 'capins.json')); blob = bytearray(); bv = []; ac = []; g = {k: [] for k in ('nodes', 'meshes', 'materials', 'textures', 'images')}
def vista(b):
    while len(blob) % 4: blob.append(0)
    bv.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b)}); blob.extend(b); return len(bv) - 1
def acc(a, tipo, comp):
    ac.append({'bufferView': vista(a.tobytes()), 'componentType': comp, 'count': len(a), 'type': tipo, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if tipo == 'VEC3' else {})}); return len(ac) - 1
for i, (nm, tx) in enumerate(CAM):
    c = cap[nm]; p = np.array(c['pos'], '<f4'); n = np.tile(np.array([0, 1, 0], '<f4'), (len(p), 1))        # normal para cima: o tufo pega a mesma luz do chao em que esta
    g['images'].append({'bufferView': vista(open(D + 'tx/' + tx + '.png', 'rb').read()), 'mimeType': 'image/png', 'name': tx}); g['textures'].append({'source': i, 'sampler': 0})
    g['materials'].append({'name': tx, 'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': .45, 'pbrMetallicRoughness': {'baseColorTexture': {'index': i}, 'metallicFactor': 0, 'roughnessFactor': 1}})
    g['meshes'].append({'name': nm, 'primitives': [{'material': i, 'attributes': {'POSITION': acc(p, 'VEC3', 5126), 'NORMAL': acc(n, 'VEC3', 5126), 'TEXCOORD_0': acc(np.array(c['uv'], '<f4'), 'VEC2', 5126)}, 'indices': acc(np.array(c['idx'], '<u2').ravel(), 'SCALAR', 5123)}]}); g['nodes'].append({'mesh': i, 'name': 'deco%d' % i})
while len(blob) % 4: blob.append(0)
j = json.dumps({'asset': {'version': '2.0', 'generator': 'montar_grama.py'}, 'scene': 0, 'scenes': [{'nodes': [0, 1, 2, 3]}], **g, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'accessors': ac, 'bufferViews': bv, 'buffers': [{'byteLength': len(blob)}]}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(S + 'dion_grama.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
