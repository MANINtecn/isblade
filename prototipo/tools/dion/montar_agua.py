"""Agua de Dion: os WaterVolume do mapa (fosso do castelo, lagos) viram retangulos de superficie em assets/maps/dion/dion_agua.json.
Cada WaterVolume e um caixote (Brush -> Model -> Polys); a superficie e o topo do caixote. Posicoes no mesmo referencial do dion.glb (K de escala.py), sem o deslocamento do mapa (fixo.pos).
Uso (tools/dion): python montar_agua.py"""
import json, numpy as np
from ue2_pkg import Pacote
from polys_ue2 import ler_polys
from lib_malha import matriz_ue
from escala import K
OX, OY, OZ = 16169.0, 146880.0, -1966.0
saida = []
for tile in ['20_22']:                                   # so o tile da cidade (o fosso do castelo e o lago do oeste); os outros tiles ficam fora do mapa jogavel
    try: pk = Pacote('raw_dion/%s_dec.unr' % tile)
    except Exception: continue
    d = pk.d
    for e in pk.exports:
        if e['classe'] != 'WaterVolume' or e['tam'] <= 0: continue
        pr = pk.propriedades(e)
        if 'Brush' not in pr: continue
        m = pk.exports[pr['Brush'] - 1]
        if m['classe'] != 'Model' or m['tam'] < 1100: continue
        pi, _ = pk.compacto(m['off'] + m['tam'] - 194)             # o Model do caixote traz a referencia ao Polys 194 bytes antes do fim (conferido: Polys 4394 e 4876 de 20_22)
        if not 0 < pi <= len(pk.exports) or pk.exports[pi - 1]['classe'] != 'Polys': print(tile, 'sem polys', pi); continue
        ps = ler_polys(pk, pk.exports[pi - 1])
        loc = np.array(pr.get('Location', (0, 0, 0)), float); pre = np.array(pr.get('PrePivot', (0, 0, 0)), float); M = matriz_ue(*(pr.get('Rotation') or (0, 0, 0)))
        V = np.concatenate([(np.array(q['v'], float) - pre) @ M + loc for q in ps])
        topo = V[:, 2].max(); x0, x1, y0, y1 = V[:, 0].min(), V[:, 0].max(), V[:, 1].min(), V[:, 1].max()
        r = {'tile': tile, 'x0': (x0 - OX) / 50 * K, 'x1': (x1 - OX) / 50 * K, 'z0': (y0 - OY) / 50 * K, 'z1': (y1 - OY) / 50 * K, 'y': (topo - OZ) / 50 * K, 'prof': (topo - V[:, 2].min()) / 50 * K}
        saida.append({k: (round(v, 2) if isinstance(v, float) else v) for k, v in r.items()}); print(saida[-1])
json.dump({'versao': 1, 'agua': saida}, open('../../assets/maps/dion/dion_agua.json', 'w'), indent=1)
print(len(saida), 'superficies')
