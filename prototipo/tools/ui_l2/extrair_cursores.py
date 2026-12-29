"""[29/12/2026] Tira os ponteiros de mouse nativos do cliente do L2 (recursos RT_CURSOR / RT_GROUP_CURSOR de system/WinDrv.dll e nwindow.dll) -> PNG com o ponto de clique no nome.
Uso: python extrair_cursores.py <pasta system do cliente> <pasta de saida>"""
import struct, sys, os
from PIL import Image
def recursos(f):
    b = open(f, 'rb').read(); pe = struct.unpack('<I', b[60:64])[0]; n, = struct.unpack('<H', b[pe + 6:pe + 8]); tam, = struct.unpack('<H', b[pe + 20:pe + 22]); op = pe + 24
    rva, = struct.unpack('<I', b[op + 112:op + 116]); S = [struct.unpack('<IIII', b[op + tam + 40 * i + 8:op + tam + 40 * i + 24]) for i in range(n)]
    des = lambda v: next(r + v - va for vs, va, rs, r in S if va <= v < va + max(vs, rs)); o = des(rva)
    def dire(p):
        c = sum(struct.unpack('<HH', b[p + 12:p + 16])); return [struct.unpack('<II', b[p + 16 + 8 * i:p + 24 + 8 * i]) for i in range(c)]
    def nome(i):
        if not i & 0x80000000: return str(i)
        q = o + (i & 0x7fffffff); l, = struct.unpack('<H', b[q:q + 2]); return b[q + 2:q + 2 + 2 * l].decode('utf-16le')
    R = {}
    for t, p in dire(o):
        if t in (1, 12):
            for i, p2 in dire(o + (p & 0x7fffffff)):
                for lg, p3 in dire(o + (p2 & 0x7fffffff))[:1]:
                    v, s = struct.unpack('<II', b[o + p3:o + p3 + 8]); R[(t, nome(i))] = b[des(v):des(v) + s]
    return R
def imagem(d):      # hotspot + DIB (mascara XOR em cima, AND embaixo)
    hx, hy = struct.unpack('<HH', d[:4]); d = d[4:]
    if d[:4] == b'\x89PNG': import io; return Image.open(io.BytesIO(d)).convert('RGBA'), hx, hy
    h, w, a2, _, bpp, cp, _, _, _, nc = struct.unpack('<IiiHHIIiiI', d[:36]); a = a2 // 2; nc = nc or (1 << bpp if bpp <= 8 else 0); pal = [d[h + 4 * i:h + 4 * i + 4] for i in range(nc)]; p = h + 4 * nc; st = (w * bpp + 31) // 32 * 4; sm = (w + 31) // 32 * 4
    im = Image.new('RGBA', (w, a)); px = im.load(); m = p + st * a
    for y in range(a):
        L = d[p + st * (a - 1 - y):]; M = d[m + sm * (a - 1 - y):]
        for x in range(w):
            t = (M[x >> 3] >> (7 - (x & 7))) & 1
            if bpp == 32: c = L[4 * x:4 * x + 4]; al = c[3]
            elif bpp == 24: c = L[3 * x:3 * x + 3]; al = 255
            else: c = pal[(L[x * bpp >> 3] >> (8 - bpp - (x * bpp & 7))) & ((1 << bpp) - 1)]; al = 255
            if bpp != 32: al = 0 if t else 255
            px[x, y] = (c[2], c[1], c[0], al)
    if bpp == 32 and not im.getchannel('A').getbbox():
        im.putalpha(Image.frombytes('L', (w, a), bytes(0 if (d[m + sm * (a - 1 - y) + (x >> 3)] >> (7 - (x & 7))) & 1 else 255 for y in range(a) for x in range(w))))
    return im, hx, hy
if __name__ == '__main__':
    os.makedirs(sys.argv[2], exist_ok=True)
    for dll in ('WinDrv', 'nwindow'):
        R = recursos(os.path.join(sys.argv[1], dll + '.dll'))
        for (t, i), d in sorted(R.items()):
            if t != 12: continue
            n, = struct.unpack('<H', d[4:6]); E = [struct.unpack('<HHHHIH', d[6 + 14 * k:20 + 14 * k]) for k in range(n)]; e = max(E, key=lambda e: (e[0], e[3]))
            im, hx, hy = imagem(R[(1, str(e[5]))]); im.save(os.path.join(sys.argv[2], f'{dll}_{i}_{hx}_{hy}.png')); print(dll, i, im.size, 'bpp', e[3], 'ponto', hx, hy)
