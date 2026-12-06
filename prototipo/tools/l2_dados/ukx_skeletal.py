"""Leitor proprio de SkeletalMesh do Lineage 2 (pacote .ukx, Ver 123 / Lic 25) -> .psk, para as pecas de armadura do Dark Elf que o umodel nao le
(no DarkElf.ukx so o corpo m011 sai pelo umodel; m000-m010 davam 'bad LOD#0 mesh').
Formato decifrado em 06/12/2026 e conferido contra o umodel (posicoes, faces, uv e pesos identicos no m011): o LOD das pecas guarda os vertices de forma
compacta em 'SkinningData' (por wedge: cabecalho(s) de influencia + u,v), os pontos em 'SkinPoints' e os triangulos em 'SoftIndices'.
  cabecalho de influencia (u32): bit31 = ponto novo que sera reusado (entra na lista de compartilhados); bits28-30 = quantas influencias seguem;
  bits12-27 = peso (0..65535); bits0-11 = osso*6.  Cabecalho 0xF000xxxx (peso 0) = wedge que REUSA o ponto compartilhado de indice xxx/6.
Uso: python ukx_skeletal.py <pacote.ukx> <objeto> <saida.psk>   (ou importar: carrega(ukx).psk(objeto))"""
import struct, sys


class Pacote:
    def __init__(self, caminho):
        b = open(caminho, 'rb').read()
        d = bytes(b[:28]) + bytes(x ^ 0xAC for x in b[28:])      # 28 bytes de cabecalho 'Lineage2Ver111' (utf16); o resto e XOR 0xAC
        self.d = d[28:]
        self.nomes, self.exps = [], []
        tag, ver, lic, fl, nc, no, ec, eo, ic, io = struct.unpack_from('<IHHIIIIIII', self.d, 0)
        p = no
        for _ in range(nc):
            l, p = self.ci(p); self.nomes.append(self.d[p:p + l - 1].decode('latin1')); p += l + 4
        p = eo
        for _ in range(ec):
            cl, p = self.ci(p); su, p = self.ci(p); p += 4; n, p = self.ci(p); p += 4; sz, p = self.ci(p); of = 0
            if sz > 0: of, p = self.ci(p)
            self.exps.append((self.nomes[n], sz, of))

    def ci(self, p):
        b = self.d[p]; p += 1; neg = b & 0x80; v = b & 0x3f
        if b & 0x40:
            sh = 6
            while True:
                b = self.d[p]; p += 1; v |= (b & 0x7f) << sh; sh += 7
                if not b & 0x80: break
        return (-v if neg else v), p

    def objetos(self):
        return [n for n, sz, of in self.exps if sz > 0]

    def bytes_de(self, nome):
        for n, sz, of in self.exps:
            if n == nome and sz > 0: return self.d[of:of + sz]


class Leitor:
    def __init__(s, b, p=0): s.b = b; s.p = p
    def u8(s): v = s.b[s.p]; s.p += 1; return v
    def i32(s): v = struct.unpack_from('<i', s.b, s.p)[0]; s.p += 4; return v
    def u32(s): v = struct.unpack_from('<I', s.b, s.p)[0]; s.p += 4; return v
    def u16(s): v = struct.unpack_from('<H', s.b, s.p)[0]; s.p += 2; return v
    def f(s): v = struct.unpack_from('<f', s.b, s.p)[0]; s.p += 4; return v
    def fl(s, n): v = struct.unpack_from('<%df' % n, s.b, s.p); s.p += 4 * n; return v
    def ci(s):
        b = s.u8(); neg = b & 0x80; v = b & 0x3f
        if b & 0x40:
            sh = 6
            while True:
                b = s.u8(); v |= (b & 0x7f) << sh; sh += 7
                if not b & 0x80: break
        return -v if neg else v
    def arr(s, fn): n = s.ci(); return [fn() for _ in range(n)]
    def pula(s, n): s.p += n
    def lazy(s, fn): s.u32(); return s.arr(fn)


def _lod(r):
    L = {}
    L['skinning'] = r.arr(r.u32)
    L['skinpts'] = r.arr(lambda: (r.fl(3), r.u32()))
    L['nsoft'] = r.i32()
    sec = lambda: [r.u16() for _ in range(9)]
    L['soft'] = r.arr(sec); L['rigid'] = r.arr(sec)
    def rib():
        a = r.arr(r.u16); r.i32(); return a
    L['softidx'] = rib(); L['rigidx'] = rib()
    r.i32(); r.i32(); r.i32()
    L['vstream'] = r.arr(lambda: (r.fl(3), r.fl(3), r.fl(2)))
    L['vinf'] = r.lazy(lambda: (r.f(), r.u16(), r.u16()))
    L['wedges'] = r.lazy(lambda: (r.u16(), r.f(), r.f()))
    L['faces'] = r.lazy(lambda: ([r.u16() for _ in range(3)], r.u16()))
    L['points'] = r.lazy(lambda: r.fl(3))
    r.f(); r.f(); r.i32(); r.i32(); r.i32(); r.i32()
    return L


def le_malha(pk, nome):
    raw = pk.bytes_de(nome)
    r = Leitor(raw)
    assert r.ci() == 0                      # lista de propriedades vazia ('None')
    r.pula(41)                              # BoundingBox (25) + BoundingSphere (16)
    M = {'ver': r.i32()}; r.i32()           # Version, VertexCount
    r.arr(r.u32); r.arr(r.ci); r.pula(36)   # Verts, Textures, MeshScale/Origin/RotOrigin
    for sz in (2, 8, 2, 10, 8): r.pula(r.ci() * sz)    # FaceLevel, Faces, CollapseWedgeThus, Wedges, Materials
    r.pula(24)
    v = M['ver']
    if v >= 3: r.pula(4); r.ci(); r.pula(52)
    if v >= 4: r.pula(4)
    if v >= 5: r.pula(4)
    if v >= 6: r.pula(1)
    r.arr(lambda: r.fl(3))                  # Points2
    def osso():
        n = r.ci(); r.u32(); q = r.fl(4); p = r.fl(3); r.fl(1); r.fl(3); nc = r.i32(); par = r.i32()
        return (pk.nomes[n], q, p, nc, par)
    M['bones'] = r.arr(osso)
    r.ci(); r.i32()                         # Animation, SkeletalDepth
    r.arr(lambda: (r.arr(r.u16), r.i32())); r.arr(lambda: (r.u16(), r.u16()))
    r.arr(r.ci); r.arr(r.ci); r.arr(lambda: r.fl(12))
    M['lods'] = r.arr(lambda: _lod(r))
    return M


def decodifica(L):
    sk = L['skinning']; i = 0; W = []; pt = -1; comp = []
    fu = lambda x: struct.unpack('<f', struct.pack('<I', x))[0]
    while i < len(sk) and len(W) < L['nsoft']:
        w = sk[i]
        if (w >> 28) == 0xf and ((w >> 12) & 0xffff) == 0:     # reusa um ponto compartilhado
            p = comp[(w & 0xfff) // 6]; i += 1
            W.append((p[0], fu(sk[i]), fu(sk[i + 1]), W[p[1]][3])); i += 2
            continue
        n = (w >> 28) & 7
        infl = [((x & 0xfff) // 6, ((x >> 12) & 0xffff) / 65535.0) for x in sk[i:i + n + 1]]; i += n + 1
        pt += 1
        if w >> 31: comp.append((pt, len(W)))
        W.append((pt, fu(sk[i]), fu(sk[i + 1]), infl)); i += 2
    return W


def _ch(nome, tam, itens):
    return nome.encode().ljust(20, b'\0') + struct.pack('<iii', 0x1e83b9, tam, len(itens)) + b''.join(itens)


def psk(pk, nome, lod=0):
    M = le_malha(pk, nome); L = M['lods'][lod]; W = decodifica(L)
    P = [struct.pack('<3f', p[0][0], -p[0][1], p[0][2]) for p in L['skinpts']]       # mesmo espelhamento em Y do umodel
    V = [struct.pack('<HHffBBH', w[0], 0, w[1], w[2], 0, 0, 0) for w in W]
    si = L['softidx']
    F = [struct.pack('<3HBBI', si[i + 1], si[i], si[i + 2], 0, 0, 1) for i in range(0, len(si) - 2, 3)]
    mat = struct.pack('<64siiiiii', b'material_0', 0, 0, 0, 0, 0, 0)
    B = [struct.pack('<64sIii4f3ff3f', n.encode(), 0, nc, par, q[0], -q[1], q[2], -q[3], p[0], -p[1], p[2], 0, 0, 0, 0) for n, q, p, nc, par in M['bones']]
    Wt, vistos = [], set()
    for w in W:
        if w[0] in vistos: continue
        vistos.add(w[0])
        for osso, peso in w[3]: Wt.append(struct.pack('<fii', peso, w[0], osso))
    return (_ch('ACTRHEAD', 0, []) + _ch('PNTS0000', 12, P) + _ch('VTXW0000', 16, V) + _ch('FACE0000', 12, F) + _ch('MATT0000', 88, [mat])
            + _ch('REFSKELT', 120, B) + _ch('RAWWEIGHTS', 12, Wt))


if __name__ == '__main__':
    pk = Pacote(sys.argv[1]); open(sys.argv[3], 'wb').write(psk(pk, sys.argv[2]))
    print('ok', sys.argv[2])
