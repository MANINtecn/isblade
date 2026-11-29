"""Mapa skill -> efeitos NATIVOS, lido do proprio cliente Interlude (dono 29/11/2026: skill do L2 com o visual dela, nada inventado).
  1) system/skillgrp.dat (Lineage2Ver413, RSA encdec + zlib): cada skill aponta um "visual" (ex.: skill.el.1230); vazio = procura <grupo>.<id>
  2) animations/skill.usk (Lineage2Ver111, xor 0xAC): cada visual e um SkillVisualEffect com CastingActions / ShotActions / ExplosionActions,
     e cada acao (SkillAction_LocateEffect) diz o efeito (EffectClass do lineageeffect.u), se nasce no alvo (bSpawnOnTarget) e se esta preso em quem conjura (AttachOn).
Saida: tools/classes_l2/fx_cliente.json  { id: {chave, ca, fl, ta} }   (ca = em quem conjura, fl = o que voa, ta = no alvo)
Uso (na pasta prototipo):  python tools/classes_l2/mapa_fx_cliente.py"""
import os, re, json, zlib, struct
CLI = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"
AQUI = os.path.dirname(os.path.abspath(__file__))
# chave publica Lineage2Ver413 (l2encdec), a mesma da ferramenta L2ClientDat (config/cryptVersion.xml, v413_encdec)
N = int('75b4d6de5c016544068a1acf125869f43d2e09fc55b8b1e289556daf9b8757635593446288b3653da1ce91c87bb1a5c18f16323495c55d7d72c0890a83f69bfd1fd9434eb1c02f3e4679edfa43309319070129c267c85604d87bb65bae205de3707af1d2108881abb567c3b3d069ae67c3a4c6a3aa93d26413d4c66094ae2039', 16)

def dat413(p):
    d = open(p, 'rb').read()[28:]; d = d[:len(d) - len(d) % 128]; o = bytearray()
    for i in range(0, len(d), 128):
        m = pow(int.from_bytes(d[i:i + 128], 'big'), 0x1d, N).to_bytes(128, 'big'); sz = m[3]; pad = (-sz) & 3; o += m[128 - sz - pad:128 - pad]
    return zlib.decompress(bytes(o[4:]))

# ---- skillgrp: id -> chave do visual (ultimo nivel) ----
g = dat413(os.path.join(CLI, 'system', 'skillgrp.dat')); n = struct.unpack_from('<I', g, 0)[0]; o = 4; CHAVE = {}
def us(o):
    L = struct.unpack_from('<I', g, o)[0]; return g[o + 4:o + 4 + L].decode('utf-16le', 'replace').rstrip('\x00'), o + 4 + L
for _ in range(n):
    sid = struct.unpack_from('<I', g, o)[0]; o += 32
    an, o = us(o); vis, o = us(o); ic, o = us(o); o += 24
    CHAVE[sid] = vis

# ---- skill.usk: SkillVisualEffect ----
d = bytes(x ^ 0xAC for x in open(os.path.join(CLI, 'animations', 'skill.usk'), 'rb').read()[28:])
def ci(p):
    b = d[p]; p += 1; neg = b & 0x80; v = b & 0x3f
    if b & 0x40:
        sh = 6
        while True:
            b = d[p]; p += 1; v |= (b & 0x7f) << sh; sh += 7
            if not b & 0x80: break
    return (-v if neg else v), p
tag, ver, lic, fl, nc, no, ec, eo, ic, io = struct.unpack_from('<IHHIIIIIII', d, 0)
names = []; p = no
for _ in range(nc):
    l, p = ci(p)
    if l < 0: names.append(d[p:p - l * 2 - 2].decode('utf-16le', 'replace')); p += -l * 2
    else: names.append(d[p:p + l - 1].decode('latin1')); p += l
    p += 4
imps = []; p = io
for _ in range(ic):
    a, p = ci(p); b, p = ci(p); pk = struct.unpack_from('<i', d, p)[0]; p += 4; nn, p = ci(p); imps.append(names[nn])
exps = []; p = eo
for _ in range(ec):
    cl, p = ci(p); su, p = ci(p); pk = struct.unpack_from('<i', d, p)[0]; p += 4; nn, p = ci(p); p += 4; sz, p = ci(p); of = 0
    if sz > 0: of, p = ci(p)
    exps.append(dict(cl=cl, pk=pk, n=names[nn], sz=sz, of=of))
def ref(i): return 'None' if i == 0 else (imps[-i - 1] if i < 0 else exps[i - 1]['n'])
def caminho(i):
    e = exps[i]; c = [e['n']]
    while e['pk'] > 0: e = exps[e['pk'] - 1]; c.append(e['n'])
    return '.'.join(reversed(c))
SZ = {0: 1, 1: 2, 2: 4, 3: 12, 4: 16}
def tags(p, end):
    while p < end:
        ni, p = ci(p); nm = names[ni]
        if nm == 'None': return
        info = d[p]; p += 1; t = info & 0xf; sc = (info >> 4) & 7; arr = info & 0x80
        if t == 10: _, p = ci(p)
        if sc < 5: sz = SZ[sc]
        elif sc == 5: sz = d[p]; p += 1
        elif sc == 6: sz = struct.unpack_from('<H', d, p)[0]; p += 2
        else: sz = struct.unpack_from('<I', d, p)[0]; p += 4
        if arr and t != 3:
            b = d[p]; p += 1
            if b & 0x80: p += 1
        yield nm, t, p, sz, bool(arr)
        p += sz
def acao(i):
    e = exps[i]; r = {}
    for nm, t, q, sz, arr in tags(e['of'], e['of'] + e['sz']):
        if t == 5: r[nm] = ref(ci(q)[0])
        elif t == 1: r[nm] = d[q]
        elif t == 3: r[nm] = arr
    return r
def visual(i):
    e = exps[i]; r = {}
    for nm, t, q, sz, arr in tags(e['of'], e['of'] + e['sz']):
        if t == 9:
            k, q = ci(q); L = []
            for _ in range(k):
                el = {}
                for nm2, t2, q2, sz2, a2 in tags(q, q + 4096):
                    if t2 == 5: el[nm2] = ci(q2)[0]
                    q = q2 + sz2
                q += 1      # 'None' que fecha o struct
                if el.get('Action', 0) > 0: L.append(acao(el['Action'] - 1))
            r[nm] = L
        elif t == 4: r[nm] = struct.unpack_from('<f', d, q)[0]
    return r
VIS = {caminho(i): visual(i) for i, e in enumerate(exps) if ref(e['cl']) == 'SkillVisualEffect'}
PORID = {}
for k in VIS: PORID.setdefault(k.split('.')[-1], k)
MIN = {k.lower(): k for k in VIS}      # o skillgrp escreve em minusculas (skill.ph.28 -> pH.28, skill.white.1218 -> White.1218)

def efeitos(v):
    voa = bool(v.get('FlyingTime')); ca, fl, ta = [], [], []
    for a in v.get('CastingActions', []):
        if a.get('EffectClass') not in (None, 'None'): ca.append(a['EffectClass'])
    for a in v.get('ShotActions', []) + v.get('ExplosionActions', []):
        ef = a.get('EffectClass')
        if not ef or ef == 'None': continue
        if a.get('bSpawnOnTarget'): ta.append(ef)
        elif voa and not a.get('AttachOn'): fl.append(ef)
        else: ca.append(ef)
    tira = lambda L: list(dict.fromkeys(L))
    return {'ca': tira(ca), 'fl': tira(fl), 'ta': tira(ta)}

SAI = {}
for sid, ch in sorted(CHAVE.items()):
    k = MIN.get(ch[len('skill.'):].lower(), '') if ch.lower().startswith('skill.') else ''
    if not k: k = PORID.get(str(sid))
    if not k or k not in VIS: continue
    SAI[sid] = dict(chave=k, **efeitos(VIS[k]))
json.dump(SAI, open(os.path.join(AQUI, 'fx_cliente.json'), 'w', encoding='utf8'), indent=1, ensure_ascii=False)
print('skills com visual:', len(SAI), '| visuais no skill.usk:', len(VIS))
