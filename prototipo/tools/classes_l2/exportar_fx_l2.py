"""Exporta os EFEITOS NATIVOS do L2 (lineageeffect.u do cliente) para o jogo (dono 28/11/2026: visual igual ao L2).
Cada efeito do L2 (ex.: el_hydro_blast_ta) e um conjunto de emissores do Unreal (SpriteEmitter, MeshEmitter...) com textura, cores no tempo,
tamanho, velocidade, gravidade, giro, quantidade e duracao. Aqui:
  1) decifra o lineageeffect.u (Lineage2Ver111 = xor 0xAC) e le as propriedades de cada emissor (trabalho_l2fx/ferramentas/ue.py + props2.py);
  2) grava prototipo/data/fx_l2.json  { efeito: [ {classe, props...}, ... ] }  (so os efeitos pedidos);
  3) exporta com o umodel as texturas (PNG) e as malhas (pskx -> json) usadas, para prototipo/assets/fx/l2/.
O jogo toca com js/l2fx.js.  Uso (na pasta prototipo):  python tools/classes_l2/exportar_fx_l2.py el_hydro_blast el_aqua_swirl ...  (prefixos)"""
import os, sys, re, json, glob, subprocess, shutil, struct
CLI = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"
UMODEL = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe"
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FERR = os.path.join(os.path.dirname(PROTO), 'trabalho_l2fx', 'ferramentas')
TMP = os.path.join(os.environ.get('TEMP', '.'), 'l2fx_exp'); os.makedirs(TMP, exist_ok=True)
SAIDA = os.path.join(PROTO, 'assets', 'fx', 'l2'); os.makedirs(SAIDA, exist_ok=True)
ALVOS = sys.argv[1:]

dec = os.path.join(TMP, 'lineageeffect_dec.u')
if not os.path.exists(dec):
    b = open(os.path.join(CLI, 'system', 'lineageeffect.u'), 'rb').read()[28:]; open(dec, 'wb').write(bytes(x ^ 0xAC for x in b))
src = open(os.path.join(FERR, 'ue.py')).read().split('import pickle')[0]
g = {'sys': sys, '__name__': 'ue'}; exec(src.replace("d=open(sys.argv[1],'rb').read()", "d=open(%r,'rb').read()" % dec), g)
exps, ref = g['exps'], g['ref']
efeitos = {}
for i, e in enumerate(exps):
    if e['pk'] <= 0: continue
    dono = ref(e['pk']).replace('exp:', '')
    if any(dono.startswith(a) for a in ALVOS) and 'Emitter' in ref(e['cl']): efeitos.setdefault(dono, []).append(i + 1)
txt = subprocess.run([sys.executable, os.path.join(FERR, 'props2.py'), os.path.join(FERR, 'ue.py'), dec] + [str(i) for L in efeitos.values() for i in L], capture_output=True, text=True, cwd=FERR).stdout

# ---- texto do props2 -> json ----
def numero(s):
    try: return float(s)
    except ValueError: return s
def valor(v):
    v = re.sub(r'Color\(b,g,r,a\)=(\d+),(\d+),(\d+),(\d+)', lambda m: 'COR%s;%s;%s;%s' % (m.group(3), m.group(2), m.group(1), m.group(4)), v.strip())      # cor sem virgulas (senao a lista se parte errado)
    m = re.match(r'COR(\d+);(\d+);(\d+);(\d+)$', v)
    if m: return [int(m.group(i)) / 255 for i in range(1, 5)]
    if v in ('True', 'False'): return v == 'True'
    m = re.match(r'imp:([\w.]+)\((\w+)\)$', v)
    if m: return {'ref': m.group(1), 'tipo': m.group(2)}
    m = re.match(r'Vec\(([^)]*)\)$', v)
    if m: return [float(x) for x in m.group(1).split(',')]
    m = re.match(r'Color\(b,g,r,a\)=([\d,]+)$', v)
    if m: bb, gg, rr, aa = [int(x) for x in m.group(1).split(',')]; return [rr / 255, gg / 255, bb / 255, aa / 255]
    if v.startswith('[') and v.endswith(']'): return [valor(x) for x in dividir(v[1:-1], ';')]
    if v.startswith('{') and v.endswith('}'):
        o = {}
        for par in dividir(v[1:-1], ','):
            if '=' in par: k, x = par.split('=', 1); o[k.strip()] = valor(x)
        return o
    if v.startswith("'"): return v.strip("'")
    return numero(v)
def dividir(s, sep):
    out, nivel, cur = [], 0, ''
    for ch in s:
        if ch in '{[(': nivel += 1
        elif ch in '}])': nivel -= 1
        if ch == sep and nivel == 0: out.append(cur); cur = ''
        else: cur += ch
    if cur.strip(): out.append(cur)
    return out
FX, tex, malhas, vmalhas = {}, set(), set(), set()
for bloco in txt.split('##### ')[1:]:
    cab, *linhas = bloco.split('\n')
    m = re.match(r'(\S+) class imp:(\w+)\(Class\) outer exp:(\S+)', cab)
    if not m: continue
    em = {'classe': m.group(2)}
    for l in linhas:
        if not l.startswith('   ') or '=' not in l: continue
        k, v = l.strip().split('=', 1); k = re.sub(r'\[\d+\]$', '', k)
        try: em[k] = valor(v)
        except Exception: em[k] = v
    t = em.get('Texture');
    if isinstance(t, dict): tex.add(t['ref'])
    sm = em.get('StaticMesh')
    if isinstance(sm, dict): malhas.add(sm['ref'])
    vm = em.get('VertexMesh')
    if isinstance(vm, dict): vmalhas.add(vm['ref'])
    FX.setdefault(m.group(3), []).append(em)
p = os.path.join(PROTO, 'data', 'fx_l2.json')
antigo = json.load(open(p, encoding='utf8')) if os.path.exists(p) else {}
antigo.update(FX); json.dump(antigo, open(p, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('efeitos', len(FX), '| texturas', len(tex), '| malhas', len(malhas))

# ---- texturas e malhas (umodel) ----
PACS_T = ['LineageEffectsTextures.utx', 'LineageEffectsTextures2.utx', 'FX_E_T.utx', 'fx_m_t.utx', 'LineageEffectsMystic22.utx']
def exporta(obj, pacotes, extra):
    for pk in pacotes:
        d = os.path.join(TMP, 'o_' + obj); shutil.rmtree(d, ignore_errors=True)
        subprocess.run([UMODEL, '-path=' + CLI, '-export'] + extra + ['-obj=' + obj, pk, '-out=' + d], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if glob.glob(os.path.join(d, '**', '*.*'), recursive=True): return d
    return None
for t in sorted(tex):
    if os.path.exists(os.path.join(SAIDA, t + '.png')): continue
    d = exporta(t, PACS_T, ['-png'])
    f = d and (glob.glob(os.path.join(d, '**', t + '.png'), recursive=True) or glob.glob(os.path.join(d, '**', '*.png'), recursive=True))
    if f: shutil.copy(f[0], os.path.join(SAIDA, t + '.png'))
    else: print('  textura nao achada:', t)
def pskx_json(src, pasta, dst):      # malha do L2 -> json {p, uv, g: [{i, tex, op, bl}]} (faces separadas por material; textura e mistura lidas do .mat/.props do umodel)
    d = open(src, 'rb').read(); q = 0; P = []; W = []; F = []; M = []
    while q < len(d):
        nome = d[q:q + 20].split(b'\0')[0].decode(); fl, sz, cnt = struct.unpack_from('<3i', d, q + 20); q += 32
        if nome == 'PNTS0000': P = [struct.unpack_from('<3f', d, q + i * 12) for i in range(cnt)]
        elif nome == 'VTXW0000':
            for i in range(cnt):
                r = q + i * sz; pi = struct.unpack_from('<H', d, r)[0] if len(P) <= 65536 else struct.unpack_from('<i', d, r)[0]; u, v = struct.unpack_from('<2f', d, r + 4); W.append((pi, u, v))
        elif nome in ('FACE0000', 'FACE3200'):
            for i in range(cnt):
                r = q + i * sz
                if nome == 'FACE3200': a, b, c = struct.unpack_from('<3i', d, r); mi = d[r + 12]
                else: a, b, c = struct.unpack_from('<3H', d, r); mi = d[r + 6]
                F.append((a, b, c, mi))
        elif nome == 'MATT0000': M = [d[q + i * sz:q + i * sz + 64].split(b'\0')[0].decode('latin1') for i in range(cnt)]
        q += sz * cnt
    pos, uv = [], []
    for (pi, u, v) in W: x, y, z = P[pi]; pos += [round(x, 3), round(z, 3), round(y, 3)]; uv += [round(u, 4), round(1 - v, 4)]
    mats = {}
    for f in glob.glob(os.path.join(pasta, '**', '*.mat'), recursive=True):
        n = os.path.splitext(os.path.basename(f))[0]; kv = dict(l.strip().split('=', 1) for l in open(f, errors='replace') if '=' in l)
        pr = f[:-4] + '.props.txt'; bl = 0
        if os.path.exists(pr):
            m = re.search(r'OutputBlending = \w+ \((\d+)\)', open(pr, errors='replace').read()); bl = int(m.group(1)) if m else 0
        mats[n.lower()] = {'tex': kv.get('Diffuse') or kv.get('Texture'), 'op': bool(kv.get('Opacity')), 'bl': bl}
    pngs = [os.path.splitext(os.path.basename(x))[0] for x in glob.glob(os.path.join(pasta, '**', '*.png'), recursive=True)]
    grupos = {}
    for a, b, c, mi in F: grupos.setdefault(mi, []).extend([a, c, b])
    G = []
    for mi, idx in sorted(grupos.items()):
        mn = (M[mi] if mi < len(M) else '').lower(); info = mats.get(mn) or (mats[next(iter(mats))] if len(mats) == 1 else None) or {'tex': mn if mn in pngs else (pngs[0] if pngs else None), 'op': False, 'bl': 0}
        G.append(dict(info, i=idx, mat=mn))
    json.dump({'p': pos, 'uv': uv, 'g': G}, open(dst, 'w'), separators=(',', ':'))
    return [g['tex'] for g in G]
for mm in sorted(malhas):
    if os.path.exists(os.path.join(SAIDA, mm + '.json')): continue
    d = exporta(mm, ['LineageEffectsStaticmeshes.usx'], ['-png'])
    f = d and glob.glob(os.path.join(d, '**', mm + '.pskx'), recursive=True)
    if not f: print('  malha nao achada:', mm); continue
    for q in glob.glob(os.path.join(d, '**', '*.png'), recursive=True):
        n = os.path.basename(q)
        if not os.path.exists(os.path.join(SAIDA, n)): shutil.copy(q, os.path.join(SAIDA, n))
    print('  malha', mm, pskx_json(f[0], d, os.path.join(SAIDA, mm + '.json')))
# ---- malhas ANIMADAS por vertice (VertMesh, ex.: a lanca de agua do Hydro Blast): formato .3d do Unreal (_d = poligonos, _a = quadros) -> json {p: [quadros], uv, i, tex} ----
VMTEX = {'water01': 'fx_m_t0097', 'water00': 'fx_m_t0097'}      # material das malhas de agua = WaterTexture (Diffuse fx_m_t0097)
def vm_json(dpath, apath, dst, texn):
    d = open(dpath, 'rb').read(); a = open(apath, 'rb').read()
    npol, nver = struct.unpack_from('<HH', d, 0); q = 48; idx = []; uvv = {}; P = []
    for k in range(npol):
        v = struct.unpack_from('<3H', d, q); uvb = struct.unpack_from('<6B', d, q + 8); q += 16
        for j in range(3): P.append((v[j], uvb[j * 2] / 255.0, 1 - uvb[j * 2 + 1] / 255.0))
    nfr, fsz = struct.unpack_from('<HH', a, 0); quadros = []
    def s(x, b): return x - (1 << b) if x & (1 << (b - 1)) else x
    for f in range(min(nfr, 40)):
        base = 4 + f * fsz; fr = []
        for (vi, u, vv) in P:
            w = struct.unpack_from('<I', a, base + vi * 4)[0]
            x = s(w & 0x7FF, 11) / 8.0; y = s((w >> 11) & 0x7FF, 11) / 8.0; z = s((w >> 22) & 0x3FF, 10) / 4.0
            fr += [round(x, 2), round(z, 2), round(y, 2)]
        quadros.append(fr)
    uv = []; ii = []
    for k, (vi, u, vv) in enumerate(P): uv += [round(u, 4), round(vv, 4)]
    for k in range(0, len(P), 3): ii += [k, k + 2, k + 1]
    json.dump({'q': quadros, 'uv': uv, 'i': ii, 'tex': texn}, open(dst, 'w'), separators=(',', ':'))
    return nfr
for mm in sorted(vmalhas):
    if os.path.exists(os.path.join(SAIDA, 'vm_' + mm + '.json')): continue
    d = exporta(mm, ['LineageEffectMeshes.ukx'], [])
    fd = d and glob.glob(os.path.join(d, '**', mm + '_d.3d'), recursive=True); fa = d and glob.glob(os.path.join(d, '**', mm + '_a.3d'), recursive=True)
    if not (fd and fa): print('  malha animada nao achada:', mm); continue
    texn = VMTEX.get(mm.lower(), 'fx_m_t0097')
    if not os.path.exists(os.path.join(SAIDA, texn + '.png')) and not os.path.exists(os.path.join(SAIDA, texn + '.jpg')):
        dt_ = exporta(texn, PACS_T, ['-png']); ft = dt_ and glob.glob(os.path.join(dt_, '**', texn + '.png'), recursive=True)
        if ft: shutil.copy(ft[0], os.path.join(SAIDA, texn + '.png'))
    print('  malha animada', mm, vm_json(fd[0], fa[0], os.path.join(SAIDA, 'vm_' + mm + '.json'), texn), 'quadros')
# ---- texturas leves para o celular: no maximo 512 px; sem alfa -> JPG (efeito aditivo), com alfa -> PNG ----
from PIL import Image
MAN = {}
for f in glob.glob(os.path.join(SAIDA, '*.png')) + glob.glob(os.path.join(SAIDA, '*.jpg')):
    n, ext = os.path.splitext(os.path.basename(f))
    if n in MAN: continue
    if ext == '.jpg': MAN[n] = 'jpg'; continue      # ja convertida antes: nao regravar (evita mexer no arquivo a cada exportacao)
    im = Image.open(f); w, h = im.size; k = min(1, 512 / max(w, h))
    if k < 1: im = im.resize((max(1, int(w * k)), max(1, int(h * k))), Image.LANCZOS)
    alfa = im.mode in ('RGBA', 'LA') and im.getchannel('A').getextrema()[0] < 250
    if alfa: im.save(os.path.join(SAIDA, n + '.png'), optimize=True); MAN[n] = 'png'
    else:
        im.convert('RGB').save(os.path.join(SAIDA, n + '.jpg'), quality=88); MAN[n] = 'jpg'
        if ext == '.png': os.remove(f)
J = json.load(open(p, encoding='utf8')); J['_tex'] = dict(J.get('_tex', {}), **MAN); json.dump(J, open(p, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('ok:', ', '.join(sorted(FX)))
