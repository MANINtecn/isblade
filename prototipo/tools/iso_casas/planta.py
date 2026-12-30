"""[30/12/2026] Planta das construcoes de Dion para a camera isometrica (js/iso_furo.js): cada pixel (0,5 m) diz a qual casa pertence.
   Desenha de cima as pecas de construcao do dion.glb mais altas que 2,2 m do chao; as casas coladas sao separadas pelos comodos (piso coberto da grade de andar, dion_walkgrid.bin).
   Sai assets/maps/dion/dion_casas.png:  R = numero da casa (0 = nada; repete longe)   G = altura do topo (y = v * 0,5 - 80)   B = 255 dentro do comodo.
   REFAZER se o dion.glb ou a grade mudarem.   uso (em prototipo/):  python tools/iso_casas/planta.py [previa.png]"""
import json, struct, sys, re, numpy as np
from PIL import Image
from scipy import ndimage as ND
P = .5; X0, Z0, LADO = -650., -640., 1320.; N = int(LADO / P)
b = open('assets/maps/dion/dion.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
TP = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = {'SCALAR': 1, 'VEC3': 3}
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); c = NC[a['type']]; t = np.dtype(TP[a['componentType']]); s = v.get('byteStride', 0)
    if s and s != t.itemsize * c: return np.lib.stride_tricks.as_strided(np.frombuffer(B, t, count=1, offset=o), (a['count'], c), (s, t.itemsize)).copy()
    return np.frombuffer(B, t, a['count'] * c, o).reshape(-1, c)
NAT = re.compile(r'leaf|bark|tree|flame|glow|posion|grass|bush|flower|G_chy|dgstone|rock|cliff|fern|ivy|chao|water|flag|cloth', re.I)
def pontos(T):      # amostra cada triangulo em passos menores que o pixel
    a, c, d = T[:, 0], T[:, 1], T[:, 2]; L = np.maximum(np.hypot(*(c - a)[:, [0, 2]].T), np.maximum(np.hypot(*(d - a)[:, [0, 2]].T), np.hypot(*(d - c)[:, [0, 2]].T))); k = np.clip(np.ceil(L / (P * .7)).astype(int), 1, 400)
    for q in np.unique(k):
        s = k == q; u = np.arange(q + 1) / q; U, V = np.meshgrid(u, u); m = U + V <= 1.0001; U, V = U[m], V[m]; A = a[s]
        for z in range(0, len(A), max(1, 4000000 // len(U))):
            f = slice(z, z + max(1, 4000000 // len(U))); yield (A[f, None] + (c[s][f] - A[f])[:, None] * U[None, :, None] + (d[s][f] - A[f])[:, None] * V[None, :, None]).reshape(-1, 3)
chao = np.full((N, N), -1e4); topo = np.full((N, N), -1e4)
for no in j['nodes']:
    for p in j['meshes'][no['mesh']]['primitives']:
        nome = j['materials'][p['material']]['name']; ch = no['name'] == 'DION_CHAO'
        if not ch and NAT.search(nome): continue
        V = acc(p['attributes']['POSITION']); I = acc(p['indices'])[:, 0] if 'indices' in p else np.arange(len(V))
        for Q in pontos(V[I].reshape(-1, 3, 3).astype(float)):
            x = ((Q[:, 0] - X0) / P).astype(int); z = ((Q[:, 2] - Z0) / P).astype(int); o = (x >= 0) & (z >= 0) & (x < N) & (z < N); np.maximum.at(chao if ch else topo, (z[o], x[o]), Q[o, 1])
furo = chao < -9e3; i = ND.distance_transform_edt(furo, return_distances=False, return_indices=True); chao = chao[tuple(i)]
alto = np.where(topo < -9e3, 0, topo - chao); M = ND.binary_fill_holes(ND.binary_closing(alto > 2.2, iterations=1))
# comodos: camadas cobertas da grade, ligadas entre si onde nao ha parede
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
g = json.load(open('assets/maps/dion/dion_walkgrid.json')); n, cel = g['n'], g['celula']; w = open('assets/maps/dion/dion_walkgrid.bin', 'rb').read(); off = np.frombuffer(w, '<u4', n * n + 1); K = np.frombuffer(w, 'u1', offset=4 * (n * n + 1)).reshape(-1, 4)
h = K[:, :2].copy().view('<i2')[:, 0] / g['altura_escala']; l = K[:, 2] / g['livre_escala']; m = K[:, 3]; dono = np.repeat(np.arange(n * n), np.diff(off))
gx = ((g['x0'] + (dono % n + .5) * cel - X0) / P).astype(int); gz = ((-(g['y0'] + (dono // n + .5) * cel) - Z0) / P).astype(int); ok = (gx >= 1) & (gz >= 1) & (gx < N - 2) & (gz < N - 2) & (l < 19) & (l >= 2) & (h > -109); ok[ok] = M[gz[ok], gx[ok]]
idx = np.nonzero(ok)[0]; por = {}; A = []; Bq = []
for i in idx: por.setdefault(int(dono[i]), []).append(i)
for i in idx:
    for v, bit in ((int(dono[i]) + 1, 1), (int(dono[i]) + n, 2)):
        if not m[i] & bit:
            for q in por.get(v, ()):
                if abs(h[q] - h[i]) <= 1.04 and abs(h[q] + l[q] - h[i] - l[i]) < 6: A.append(i); Bq.append(q)
nc, lab = connected_components(coo_matrix((np.ones(len(A)), (A, Bq)), shape=(len(h),) * 2), False)
comp = {}
for i in idx: comp.setdefault(int(lab[i]), []).append(i)
def mascara(I):      # celulas de 1,28 m -> pixels de 0,5 m
    o = np.zeros((N, N), bool); [o.__setitem__((slice(gz[i] - 1, gz[i] + 2), slice(gx[i] - 1, gx[i] + 2)), True) for i in I]; return o
casa = np.zeros((N, N), 'i4'); q = 0
for I in sorted(comp.values(), key=lambda I: (np.median(h[I]) // 5, -len(I))):      # de baixo para cima; varanda e beiral (faixa fina) nao viram casa
    if len(I) < 18: continue
    z0, z1, x0, x1 = gz[I].min() - 4, gz[I].max() + 5, gx[I].min() - 4, gx[I].max() + 5; o = mascara(I)[z0:z1, x0:x1]; o = ND.binary_closing(o, iterations=2); r = ND.binary_erosion(o, iterations=4)
    if r.sum() < 24: continue
    c = casa[z0:z1, x0:x1]; e = c[o]; e = e[e > 0]
    if len(e) > .4 * o.sum(): c[o & (c == 0)] = np.bincount(e).argmax(); continue      # andar de cima da mesma casa
    q += 1; c[o & (c == 0)] = q
sala = casa > 0; print('casas com comodo', q)
d, i = ND.distance_transform_edt(casa == 0, return_indices=True); R = np.where(M & (d <= 9), casa[tuple(i)], casa)      # parede, beiral e telhado: a casa mais perto (ate 4,5 m)
S, k = ND.label(M & (R == 0)); zz, xx = np.nonzero(S); b_ = np.unique(np.stack([S[zz, xx], zz // 28, xx // 28], 1), axis=0, return_inverse=True)[1].ravel(); R[zz, xx] = q + 1 + b_      # sem comodo (muralha, torre): pedacos de 14 m
nq = R.max(); ce = np.array(ND.center_of_mass(R > 0, R, np.arange(1, nq + 1))) * P; cor = np.zeros(nq + 1, int)
for a in range(nq): u = set(cor[1:][np.hypot(*(ce - ce[a]).T) < 130]); cor[a + 1] = next(v for v in range(1, 256) if v not in u)
out = np.zeros((N, N, 3), 'u1'); out[..., 0] = cor[R]; out[..., 1] = np.clip((np.where(M, topo, -80) + 80) * 2, 0, 255); out[..., 2] = sala * 255; print('total', nq, 'numeros', cor.max())
Image.fromarray(out).save('assets/maps/dion/dion_casas.png', optimize=True)
if len(sys.argv) > 1:
    rng = np.random.default_rng(1); c = rng.integers(70, 255, (256, 3)); c[0] = 0; w = lambda v, o: int((v - o) / P); im = c[out[..., 0]] * np.where(sala, 1, .6)[..., None]; Image.fromarray(im.astype('u1')[w(-240, Z0):w(60, Z0), w(-70, X0):w(230, X0)]).resize((900, 900), 0).save(sys.argv[1])
