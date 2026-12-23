"""BSP COMPILADO do mapa (maior Model do Lobby.unr): poligonos finais ja recortados (paredes, piso, tapete), com material, base e vetores de textura. Formato L2 Interlude (123/28)."""
import struct, numpy as np
from ue2_pkg import Pacote
from camadas_ue2 import Mem
def poligonos(pk):
    e = max((x for x in pk.exports if x['classe'] == 'Model'), key=lambda x: x['tam']); raw = pk.d[e['off']:e['off'] + e['tam']]; m = Mem(pk, raw); c = m.compacto; p = 42
    def vetores(p): n, p = c(p); return np.frombuffer(raw, '<f4', 3 * n, p).reshape(n, 3).astype(float), p + 12 * n
    VE, p = vetores(p); PT, p = vetores(p); n, p = c(p); N = []; S = []; T = []
    for _ in range(n):       # no: plano 16, zonas 8, flags 1, vertPool surf frente tras plano colisao render, esferas 32, zonas 2, nverts 1, folhas 8, 12
        p += 24; fl = raw[p]; p += 1; v = []
        for _k in range(7): x, p = c(p); v.append(x)
        p += 32; N.append((v[0], v[1], raw[p + 2])); p += 23
    n, p = c(p)
    for _ in range(n):       # superficie: material, flags, base, normal, U, V, face, pincel, plano 16, escala do lightmap, -1
        mt, p = c(p); fl = struct.unpack_from('<I', raw, p)[0]; p += 4; v = []
        for _k in range(6): x, p = c(p); v.append(x)
        S.append((mt, fl, v)); p += 24
    n, p = c(p)
    for _ in range(n): a, p = c(p); _x, p = c(p); T.append(a)
    for vp, s, nv in N:
        mt, fl, v = S[s]
        if nv >= 3: yield {'v': PT[T[vp:vp + nv]], 'base': PT[v[0]], 'n': VE[v[1]], 'tu': VE[v[2]], 'tv': VE[v[3]], 'mat': pk.nome_ref(mt), 'flags': fl}
if __name__ == '__main__':
    L = list(poligonos(Pacote('raw/Lobby.unr'))); print(len(L), 'poligonos'); err = max(abs((q['v'] - q['base']) @ q['n']).max() for q in L); print('maior desvio do plano: %.3f uu' % err)
    import collections; print(collections.Counter((q['mat'], hex(q['flags'])) for q in L))
