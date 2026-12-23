"""palcos.json: vagas dos personagens (logongrp.dat) e cameras nativas (SceneManager) de cada palco, ja nas coordenadas do jogo.  Uso: python gerar_palcos_json.py"""
import json, math, numpy as np
from ue2_pkg import Pacote
from lib_malha import matriz_ue
from dados_palcos import PALCOS, V, K, cenas, conv, frente, ETIQ
pk = Pacote('raw/Lobby.unr'); C = cenas(pk); r3 = lambda v: [round(float(x), 4) for x in v]
def cam(l, r, o):
    f = frente(r); return {'pos': r3(conv(np.array([l]), o)[0]), 'frente': r3((f[0], f[2], f[1]))}
out = {'fonte': 'maps/Lobby.unr + system/logongrp.dat (Interlude)', 'fov_h': 60, 'escala': K, 'palcos': {}}
for n, q in PALCOS.items():
    o = q['origem']; e = {'vagas': [{'pos': r3(conv(np.array([v[:3]]), o)[0]), 'giro': round(math.atan2(math.cos(v[3] * 2 * math.pi / 65536), math.sin(v[3] * 2 * math.pi / 65536)), 4)} for v in V[n]], 'cenas': {}}
    for t, L in C.items():
        if (n == 'salao' and t == 'char_select_warp') or (n != 'salao' and t.split('_')[0] == ETIQ[n].lower()):
            e['cenas'][t.split('_', 1)[1] if '_' in t and n != 'salao' else ('geral' if n != 'salao' else 'selecao')] = [dict(cam(l, r, o), t=round(d, 2)) for d, l, r in L]
    for a in pk.exports:      # catavento: ator com PHYS_Rotating (bFixedRotationDir + RotationRate) -> eixo nas coordenadas do jogo e rad/s
        if n == 'salao' or a['classe'] != 'StaticMeshActor' or a['tam'] <= 0: continue
        p = pk.propriedades(a); w = p.get('RotationRate')
        if not w or not p.get('bFixedRotationDir') or math.dist(p['Location'], o) > 6000: continue
        R0, R1 = matriz_ue(*p['Rotation']), matriz_ue(*[x + y / 100. for x, y in zip(p['Rotation'], w)]); T = np.array([[1, 0, 0], [0, 0, 1], [0, 1, 0]], float); M = T @ (R0.T @ R1).T @ T      # giro de 10 ms: v_novo = M v (colunas)
        v = np.array([M[2, 1] - M[1, 2], M[0, 2] - M[2, 0], M[1, 0] - M[0, 1]]) / 2; s_ = np.linalg.norm(v); e['gira'] = r3(v / s_) + [round(math.asin(s_) * 100, 4)]
    out['palcos'][n] = e
json.dump(out, open('../../assets/maps/lobby/palcos.json', 'w'), separators=(',', ':')); print({k: (len(v['vagas']), sorted(v['cenas'])) for k, v in out['palcos'].items()})
