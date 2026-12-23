"""Onde fica cada palco do Lobby.unr, as vagas dos personagens (system/logongrp.dat) e as cameras (SceneManager/Action*/InterpolationPoint). Usado por montar_palcos.py e gerar_palcos_json.py"""
import math, zlib, struct, re, numpy as np
from camadas_ue2 import Mem
CLI = r"C:/TECX SOFTHOUSE/L2 IKARUS INTERCROW/L2 IKARUS PVP 300x/Cliente Interlud 300x"; K = 2.0; H4 = 65536.
N413 = int(re.search(r"N = int\('([0-9a-f]+)'", open('../classes_l2/mapa_fx_cliente.py', encoding='utf8').read()).group(1), 16)
def vagas():                 # logongrp.dat: 26 x (x, y, z, giro) = 8 da selecao + 4 humanos + 4 elfos + 4 elfos negros + 4 orcs + 2 anoes
    b = open(CLI + '/system/logongrp.dat', 'rb').read()[28:]; o = bytearray()
    for i in range(0, len(b) - len(b) % 128, 128):
        m = pow(int.from_bytes(b[i:i + 128], 'big'), 0x1d, N413).to_bytes(128, 'big'); s = m[3]; p = -s & 3; o += m[128 - s - p:128 - p]
    r = zlib.decompress(bytes(o[4:])); v = [struct.unpack_from('<4f', r, i * 16) for i in range(26)]
    return {'salao': v[:8], 'human': v[8:12], 'elf': v[12:16], 'darkelf': v[16:20], 'orc': v[20:24], 'dwarf': v[24:26]}
V = vagas(); ETIQ = {'human': 'Human', 'elf': 'Elf', 'darkelf': 'DarkElf', 'orc': 'orc', 'dwarf': 'Dwarf'}
PALCOS = {n: {'centro': tuple(np.mean([a[:3] for a in q], 0)), 'origem': (-16659., 238397., -6256.) if n == 'salao' else tuple(float(round(x)) for x in np.mean([a[:3] for a in q], 0))} for n, q in V.items()}
def conv(P, o): return np.stack([P[:, 0] - o[0], P[:, 2] - o[2], P[:, 1] - o[1]], 1) / 50. * K
def frente(r): p, y = r[0] * 2 * math.pi / H4, r[1] * 2 * math.pi / H4; return np.array([math.cos(p) * math.cos(y), math.cos(p) * math.sin(y), math.sin(p)])
def cenas(pk):               # etiqueta -> [(duracao, posicao, giro)]
    out = {}
    for e in pk.exports:
        if e['classe'] != 'SceneManager' or e['tam'] <= 0: continue
        p = pk.propriedades(e); m = Mem(pk, p['Actions']); n, o = m.compacto(0); L = []
        for _ in range(n):
            a, o = m.compacto(o); q = pk.propriedades(pk.exports[a - 1]); r = pk.propriedades(pk.exports[q['IntPoint'] - 1]); L.append((q.get('Duration', 0.), r['Location'], r.get('Rotation', (0, 0, 0))))
        out[p['Tag'].lower()] = L
    return out
def poses(pk, nome):
    C = cenas(pk); s = [C['char_select_warp']] if nome == 'salao' else [v for k, v in C.items() if k.split('_')[0] == ETIQ[nome].lower()]
    return [(np.array(l), frente(r)) for x in s for _, l, r in x]
