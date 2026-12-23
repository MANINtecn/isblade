"""Le propriedades aninhadas (arrays de structs) do UE2: camadas do terreno do Lobby.unr (TerrainInfo.Layers) e a luz gravada por vertice (StaticMeshInstance)."""
import struct, numpy as np
from ue2_pkg import Pacote
class Mem:                   # um pedaco de bytes lido como se fosse um pacote
    def __init__(self, pk, dado): self.d = dado; self.nomes = pk.nomes
    compacto = Pacote.compacto; compacto_de = Pacote.compacto_de
def lista(pk, dado, p=0):    # lista de propriedades terminada em None -> (dict, novo p)
    m = Mem(pk, dado); d = dado; out = {}
    while True:
        ni, p = m.compacto(p); nome = pk.nomes[ni]
        if nome == 'None': return out, p
        info = d[p]; p += 1; tipo = info & 15; cod = (info >> 4) & 7; arr = bool(info & 128); sn = None
        if tipo == 10: s, p = m.compacto(p); sn = pk.nomes[s]
        if cod == 5: tam = d[p]; p += 1
        elif cod == 6: tam = struct.unpack_from('<H', d, p)[0]; p += 2
        elif cod == 7: tam = struct.unpack_from('<i', d, p)[0]; p += 4
        else: tam = (1, 2, 4, 12, 16)[cod]
        idx = 0
        if arr and tipo != 3: idx = d[p]; p += 1
        if tipo == 3: v = arr
        else:
            x = d[p:p + tam]; p += tam
            if tipo == 2: v = struct.unpack('<i', x)[0]
            elif tipo == 4: v = struct.unpack('<f', x)[0]
            elif tipo == 1: v = x[0]
            elif tipo == 5: v = m.compacto_de(x)
            elif tipo == 10 and tam == 12: v = struct.unpack('<3i' if sn == 'Rotator' else '<3f', x)
            else: v = x
        if arr and tipo != 3: out.setdefault(nome, {}); out[nome] = out[nome] if isinstance(out[nome], dict) else {0: out[nome]}; out[nome][idx] = v
        elif nome in out and isinstance(out[nome], dict): out[nome][0] = v
        else: out[nome] = v
def cabeca(pk, e):            # bytes de RF_HasStack antes das propriedades de um ator
    p = e['off']
    if e['flags'] & 0x02000000:
        no, p = pk.compacto(p); _, p = pk.compacto(p); p += 12
        if no: _, p = pk.compacto(p)
    return p - e['off']
def caminho(pk, i):          # Pacote.Grupo.Nome de um import
    n = []
    while i:
        o = pk.imports[-i - 1] if i < 0 else pk.exports[i - 1]; n.append(o['nome']); i = o['grupo']
    return '.'.join(reversed(n))
def camadas(pk):
    e = [x for x in pk.exports if x['classe'] == 'TerrainInfo'][0]; L = lista(pk, pk.d[e['off']:e['off'] + e['tam']], cabeca(pk, e))[0]['Layers']
    L = L if isinstance(L, dict) else {0: L}; out = []
    for k in sorted(L):
        r, _ = lista(pk, L[k]); out.append({a: (caminho(pk, b) if a in ('Texture', 'AlphaMap') else b) for a, b in r.items()})
    return out
if __name__ == '__main__':
    pk = Pacote('raw/Lobby.unr')
    for i, c in enumerate(camadas(pk)): print(i, {k: v for k, v in c.items() if not isinstance(v, bytes)})
    e = [x for x in pk.exports if x['classe'] == 'TerrainInfo'][0]; print(caminho(pk, pk.propriedades(e)['TerrainMap']))
    print({caminho(pk, -(i + 1)).split('.')[0] for i, im in enumerate(pk.imports) if im['classe'] in ('StaticMesh', 'Texture', 'Shader', 'FinalBlend', 'Combiner')})
