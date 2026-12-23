"""Monta os palcos NATIVOS da tela de selecao (salao do castelo) e da criacao de personagem (1 cenario por raca) do L2 Interlude, a partir do maps/Lobby.unr.
Tudo vem do cliente: posicao dos objetos, terreno (Lobby_terrain_t.Height + 22 camadas), luz GRAVADA por vertice (StaticMeshInstance: visibilidade do sol em 8 horarios + luzes fixas),
cores do meio-dia (system/timeenv0.int, StartTime=12 do Env.int). A luz sai em COLOR_0 (valor/2) e o material e sem luz: no jogo a cor final = textura x COLOR_0 x 2 (contas em gama, como no cliente).
Rodar antes: extrair.py, exportar_pacotes.py.  Uso (tools/lobby): python montar_palcos.py [salao human elf darkelf orc dwarf]"""
import json, glob, os, io, re, struct, sys, math, collections, colorsys
import numpy as np, cv2
from PIL import Image
from ue2_pkg import Pacote
from bsp_ue2 import poligonos
from lib_malha import ler_gltf, matriz_ue
from camadas_ue2 import Mem, lista, cabeca, caminho, camadas
from dados_palcos import PALCOS, CLI, H4, conv, poses

pk = Pacote('raw/Lobby.unr'); d = pk.d
OUT = '../../assets/maps/lobby/'; TEXMAX = 512
AMB, SOL = 120 / 255., 190 / 255.          # timeenv0.int T=12: StaticMeshAmbient, HSVStaticMeshLight
AMB_T, SOL_T = 120 / 255., 200 / 255.      # TerrainAmbient, HSVTerrainLight
ZONA = 0.277                                # ZoneInfo2 AmbientVector (salao)
HORA = 4                                    # mapa das 13h30 (o mais perto de StartTime=12)
IGNORA = ('dummy', 'zoneportal', 'antiportal', 'theme_transparency', 'invisible', 'collision', 'light_glow', 'flare')
IGN_BRUSH = ('none', 'antiportal', 'zoneportal', 'base', 'haze', 'skyback', 'cloud', 'ssq_', 'invisible', 'collision')

# ---------- texturas e materiais do UModel ----------
arq, png, mats = {}, {}, {}
for g in glob.glob('raw/malhas/**/StaticMesh/*.gltf', recursive=True): arq.setdefault(os.path.basename(g)[:-5].lower(), g)
for f in glob.glob('raw/malhas/**/*.png', recursive=True) + glob.glob('raw/tex/**/*.png', recursive=True): png.setdefault(os.path.splitext(os.path.basename(f))[0].lower(), f)
for f in glob.glob('raw/**/*.mat', recursive=True):
    m = {}
    for l in open(f, encoding='utf-8', errors='replace'):
        if '=' in l: k, v = l.strip().split('=', 1); m[k] = v
    pr = f[:-4] + '.props.txt'; m['_props'] = open(pr, encoding='utf-8', errors='replace').read() if os.path.exists(pr) else ''
    mats.setdefault(os.path.splitext(os.path.basename(f))[0].lower(), m)
_flag = {}
def flags_textura(cam):      # bMasked / bAlphaTexture direto do .utx: textura crua com alfa so recorta se o cliente mandar
    pac = re.split(r'[\\/]', cam)[2]; arqs = {f.lower(): f for f in os.listdir(CLI + '/textures')}
    if pac not in _flag:
        _flag[pac] = {}; f = arqs.get(pac.lower() + '.utx')
        if f:
            b = open(CLI + '/textures/' + f, 'rb').read(); b = b[28:] if b[:2] == b'L\0' else b; k = b[0] ^ 0xC1; t = 'raw/_t%d.utx' % os.getpid(); open(t, 'wb').write(bytes(x ^ k for x in b) if k else b)
            try:
                q = Pacote(t)
                for e in q.exports:
                    if e['classe'] == 'Texture' and e['tam'] > 0:
                        try: p = q.propriedades(e); _flag[pac][e['nome'].lower()] = bool(p.get('bMasked') or p.get('bAlphaTexture'))
                        except Exception: pass
            except Exception as ex: print('sem flags', pac, ex)
    return _flag[pac].get(os.path.splitext(os.path.basename(cam))[0].lower())
def balanco():               # StaticMesh.bSwayObject / Frequency dos .usx: o que o vento balanca (engine.dll: ate MaxSwayAngle = 1 grau, meia volta a cada Frequency / 0,05 quadros)
    c = 'raw/balanco.json'
    if os.path.exists(c): return json.load(open(c))
    out = {}; arqs = {f.lower(): f for f in os.listdir(CLI + '/StaticMeshes')}; usa = {caminho(pk, pk.propriedades(e).get('StaticMesh', 0)).split('.')[0].lower() for e in pk.exports if e['classe'] == 'StaticMeshActor' and e['tam'] > 0}
    for pac in usa:
        f = arqs.get(pac + '.usx')
        if not f: continue
        b = open(CLI + '/StaticMeshes/' + f, 'rb').read(); b = b[28:] if b[:2] == b'L\0' else b; k = b[0] ^ 0xC1; t = 'raw/_b%d.usx' % os.getpid(); open(t, 'wb').write(bytes(x ^ k for x in b) if k else b); q = Pacote(t); os.remove(t)
        for e in q.exports:
            if e['classe'] == 'StaticMesh' and e['tam'] > 0:
                p = q.propriedades(e)
                if p.get('bSwayObject'): out[e['nome'].lower()] = p.get('Frequency', 1.)
    json.dump(out, open(c, 'w')); return out
def material(nome):          # -> (png, modo) ; modo: 'opaco' | 'recorte' | 'soma' | 'transp'
    m = mats.get(nome.lower()); cand = [m.get('Diffuse'), m.get('Texture'), m.get('Opacity'), m.get('Emissive')] if m else []
    cand += [nome, re.sub(r'_\d+$', '', nome), re.sub(r'(_a)?\d*$', '', nome)]
    c = next((png[c.lower()] for c in cand if c and c.lower() in png), None)
    if c is None: return None, 'opaco'
    if m:
        p = m['_props']; mb = re.search(r'OutputBlending = (\w+)', p) or re.search(r'FrameBufferBlending = (\w+)', p); b = mb.group(1) if mb else ''
        if re.search('Translucent|Brighten|Add', b): return c, 'soma'
        if 'Masked' in b: return c, 'recorte'
        if re.search('AlphaBlend|Modulate_|AlphaModulate', b) or 'Opacity' in m: return c, 'recorte'
        return c, 'opaco'
    return c, 'recorte' if flags_textura(c) else 'opaco'

# ---------- luzes ----------
def hsv(h, s): r = colorsys.hsv_to_rgb((h or 0) / 255., max(0., min(1., (255 - (s if s is not None else 255)) / 255.)), 1.); return np.array(r)
LUZ = {}; SOLID = None
for i, e in enumerate(pk.exports):
    if e['classe'] == 'NMovableSunLight': SOLID = i + 1
    if e['classe'] == 'Light':
        p = pk.propriedades(e)
        if p.get('LightType') == 6: continue
        LUZ[i + 1] = (np.array(p['Location']), hsv(p.get('LightHue'), p.get('LightSaturation')) * p.get('LightBrightness', 64.) / 255., 25. * (p.get('LightRadius', 64.) + 1))
def visibilidade(si, n):     # StaticMeshInstance -> (sol[8] ou None, {luz: bits})
    s = pk.exports[si - 1]; raw = d[s['off']:s['off'] + s['tam']]; m = Mem(pk, raw); c, p = m.compacto(1)
    if c != n: return None, {}
    p += 4 * c + 4; sol, L = [], {}
    for lst in (0, 1):       # 1a lista = luzes fixas do mapa; 2a = o sol em 8 horarios
        if p >= len(raw): break
        k, p = m.compacto(p)
        for _ in range(k):
            r, p = m.compacto(p); q, p = m.compacto(p); b = np.unpackbits(np.frombuffer(raw[p:p + q], np.uint8), bitorder='little'); p += q + 4
            b = np.pad(b, (0, max(0, n - len(b))))[:n].astype(np.float64)
            if lst: sol.append(b)
            else: L[r] = b
    return (sol if len(sol) == 8 else None), L
def luz_fixa(L, P, N):       # soma das luzes fixas com a visibilidade gravada
    t = np.zeros((len(P), 3))
    for r, b in L.items():
        if r not in LUZ: continue
        pos, cor, raio = LUZ[r]; v = pos - P; dist = np.linalg.norm(v, axis=1) + 1e-6
        t += (b * np.clip((v * N).sum(1) / dist, 0, 1) * np.sqrt(np.clip(1.02 - (dist / raio) ** 2, 0, 1)))[:, None] * cor
    return t

# ---------- atores ----------
ATORES = []
for e in pk.exports:
    if e['classe'] not in ('StaticMeshActor', 'MovableStaticMeshActor') or e['tam'] <= 0: continue
    p = pk.propriedades(e)
    if p.get('bDeleteMe') or p.get('bPendingDelete') or p.get('bHidden') or 'StaticMesh' not in p or 'Location' not in p: continue
    ATORES.append((pk.nome_ref(p['StaticMesh']).lower(), p))
BAL = balanco(); cache = {}
def malha(nm):
    if nm not in cache:
        pr = ler_gltf(arq[nm]); U = []
        for q in pr:
            v = q['pos'].astype(np.float64) * 100; n = q['nor'] if q['nor'] is not None else np.tile([0, 1, 0], (len(v), 1))
            U.append((v[:, [0, 2, 1]], np.asarray(n, np.float64)[:, [0, 2, 1]], q['uv'] if q['uv'] is not None else np.zeros((len(v), 2), np.float32), q['idx'], q['mat']))
        r = max([np.linalg.norm(u[0], axis=1).max() for u in U if len(u[0])] or [0]); cache[nm] = (U, r)
    return cache[nm]
_s = [pk.propriedades(e) for e in pk.exports if e['classe'] == 'NMovableSunLight'][0]['Rotation']; _p, _y = [x * 2 * math.pi / 65536 for x in _s[:2]]
DSOL = -np.array([math.cos(_p) * math.cos(_y), math.cos(_p) * math.sin(_y), math.sin(_p)])      # direcao do sol do proprio mapa (os bits gravados so dizem sombra ou nao)

# ---------- terreno ----------
H = np.load('raw/altura.npy').astype(np.float64); TZ = 160.65 + (H - 32768) * .5; TX0, TY0 = -16384 - 128 * 64, 245760 - 128 * 64
_e = [x for x in pk.exports if x['classe'] == 'TerrainInfo'][0]; TP = lista(pk, d[_e['off']:_e['off'] + _e['tam']], cabeca(pk, _e))[0]
def mapa_luz():
    b = TP['TIntMap']; b = b[0] if isinstance(b, dict) else b; m = Mem(pk, b); n, p = m.compacto(0); out = []
    for _ in range(n):
        r, p = lista(pk, b, p); v = next(x for x in r.values() if isinstance(x, bytes)); q, o = Mem(pk, v).compacto(0); out.append(np.frombuffer(v[o:o + q], np.uint8))
    return out[HORA]
TL = mapa_luz(); TLs = int(math.sqrt(len(TL))); TL = TL[:TLs * TLs].reshape(TLs, TLs).astype(np.float32) / 255.
CAM = [c for c in camadas(pk) if c['Texture'] and c['AlphaMap']]
def _im(n, modo): return np.asarray(Image.open(png[n.split('.')[-1].lower()]).convert(modo), np.float32)
def alfa(n):
    if n.startswith('T_texture'): return np.ones((4, 4), np.float32)
    im = Image.open(png[n.split('.')[-1].lower()]); a = np.asarray(im.getchannel('A') if 'A' in im.getbands() and np.asarray(im.getchannel('A')).min() < 250 else im.convert('L'), np.float32) / 255.; return a
AL = [alfa(c['AlphaMap']) for c in CAM]; TT = [_im(c['Texture'], 'RGB') for c in CAM]
VIS = np.unpackbits(np.frombuffer(TP['QuadVisibilityBitmap'][-8192:], np.uint8), bitorder='little').reshape(256, 256)
def pinta(x0, y0, lado, N):  # textura do chao de um quadrado do mapa (uu): camadas + luz gravada
    g = (np.arange(N) + .5) / N * lado; X, Y = np.meshgrid(x0 + g, y0 + g); X = X.astype(np.float32); Y = Y.astype(np.float32); cor = np.zeros((N, N, 3), np.float32)
    fx, fy = (X - TX0) / 16384., (Y - TY0) / 16384.
    for c, a, t in zip(CAM, AL, TT):
        aa = cv2.remap(a, fx * a.shape[1] - .5, fy * a.shape[0] - .5, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        if aa.max() < .004: continue
        us, vs = 256. * c['UScale'], 256. * c['VScale']; T = cv2.remap(t, (X / us % 1 * t.shape[1]).astype(np.float32), (Y / vs % 1 * t.shape[0]).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        cor = cor * (1 - aa[..., None]) + T * aa[..., None]
    L = cv2.remap(TL, fx * TLs - .5, fy * TLs - .5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return Image.fromarray(np.clip(cor * (AMB_T + SOL_T * np.clip(L, 0, 1))[..., None], 0, 255).astype(np.uint8))
def malha_chao(x0, y0, x1, y1, dentro=None):
    i0, i1 = max(0, int((x0 - TX0) // 64)), min(255, int(math.ceil((x1 - TX0) / 64))); j0, j1 = max(0, int((y0 - TY0) // 64)), min(255, int(math.ceil((y1 - TY0) / 64)))
    I, J = np.meshgrid(np.arange(i0, i1 + 1), np.arange(j0, j1 + 1)); P = np.stack([TX0 + I * 64., TY0 + J * 64., TZ[J, I]], -1).reshape(-1, 3); w = i1 - i0 + 1; idx = []
    for j in range(j1 - j0):
        for i in range(i1 - i0):
            if not VIS[j0 + j, i0 + i]: continue
            cx, cy = TX0 + (i0 + i + .5) * 64, TY0 + (j0 + j + .5) * 64
            if dentro and not dentro(cx, cy): continue
            a = j * w + i; idx += [a, a + 1, a + w, a + 1, a + w + 1, a + w]
    return P, np.array(idx, np.uint32)

# ---------- montagem ----------
class Glb:
    def __init__(s): s.blob = bytearray(); s.v = []; s.a = []; s.im = []; s.tx = []; s.mt = []; s.pr = []; s.us = {}; s.tri = 0
    def view(s, b, alvo=None):
        while len(s.blob) % 4: s.blob.append(0)
        s.v.append({'buffer': 0, 'byteOffset': len(s.blob), 'byteLength': len(b), **({'target': alvo} if alvo else {})}); s.blob.extend(b); return len(s.v) - 1
    def acc(s, arr, comp, tipo, alvo, norm=False, mm=False):
        a = {'bufferView': s.view(arr.tobytes(), alvo), 'componentType': comp, 'count': len(arr) if tipo != 'SCALAR' else arr.size, 'type': tipo}
        if norm: a['normalized'] = True
        if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        s.a.append(a); return len(s.a) - 1
    def imagem(s, im, alfa_, q=88, chave=None, grampo=False):
        if chave in s.us: return s.us[chave]
        b = io.BytesIO(); im.save(b, 'PNG') if alfa_ else im.save(b, 'JPEG', quality=q)
        s.im.append({'bufferView': s.view(b.getvalue()), 'mimeType': 'image/png' if alfa_ else 'image/jpeg'}); s.tx.append({'source': len(s.im) - 1, 'sampler': 1 if grampo else 0}); s.us[chave] = len(s.tx) - 1; return s.us[chave]
    def prim(s, nome, pos, uv, cor, idx, ti, modo, bal=None):
        m = {'name': nome + '|' + modo, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}, 'doubleSided': True, 'extensions': {'KHR_materials_unlit': {}}}
        if ti is not None: m['pbrMetallicRoughness']['baseColorTexture'] = {'index': ti}
        if modo == 'recorte': m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .5
        s.mt.append(m); s.tri += len(idx) // 3; at = {'POSITION': s.acc(pos.astype(np.float32), 5126, 'VEC3', 34962, mm=True), 'TEXCOORD_0': s.acc(uv.astype(np.float32), 5126, 'VEC2', 34962)}
        if cor is not None: c = np.full((len(cor), 4), 255, np.uint8); c[:, :3] = np.clip(cor * 127.5, 0, 255); at['COLOR_0'] = s.acc(c, 5121, 'VEC4', 34962, norm=True)
        if bal is not None and bal[:, 3].any(): at['_BAL'] = s.acc(bal.astype(np.float32), 5126, 'VEC4', 34962)      # pe do objeto (x, y, z) e meia volta do balanco em segundos; -1 = gira (palcos.json: gira)
        s.pr.append({'attributes': at, 'indices': s.acc(idx.astype(np.uint32).reshape(-1), 5125, 'SCALAR', 34963), 'material': len(s.mt) - 1})
    def salva(s, cam):
        g = {'asset': {'version': '2.0', 'generator': 'montar_palcos.py'}, 'extensionsUsed': ['KHR_materials_unlit'], 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'PALCO'}], 'meshes': [{'primitives': s.pr}], 'materials': s.mt,
             'textures': s.tx, 'images': s.im, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}, {'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'accessors': s.a, 'bufferViews': s.v, 'buffers': [{'byteLength': len(s.blob)}]}
        j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); b = bytes(s.blob) + b'\0' * (-len(s.blob) % 4)
        open(cam, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(b), b'BIN\0') + b)
        print('%-22s %.2f MB  %d materiais  %d triangulos' % (os.path.basename(cam), os.path.getsize(cam) / 1048576, len(s.mt), s.tri))

BSP = list(poligonos(pk))
def monta(nome):
    S = PALCOS[nome]; o = S['origem']; cams = poses(pk, nome); salao = nome == 'salao'; T = {}; LONGE = {}; falta = collections.Counter(); ninst = 0
    def ve(P, r):            # alguma camera nativa do palco enxerga esta esfera?
        for c, f in cams:
            v = np.asarray(P, float) - c; dist = np.linalg.norm(v)
            if dist < r + 250: return True
            if dist - r > 10000 or r / dist < .012: continue
            if math.acos(max(-1, min(1, v @ f / dist))) - math.asin(min(1, r / dist)) < math.radians(48): return True
        return False
    def poe(mat, P, uv, cor, idx, dist=0, bal=(0, 0, 0, 0)):
        LONGE[mat] = min(LONGE.get(mat, 1e9), dist)      # objeto mais perto das cameras: decide o tamanho da textura
        t = T.setdefault(mat, [[], [], [], [], 0, []]); t[5].append(np.tile(np.array(bal, float), (len(P), 1))); t[0].append(P); t[1].append(uv); t[2].append(cor); t[3].append(idx.astype(np.uint32) + t[4]); t[4] += len(P)
    for nm, p in ATORES:
        dentro = 'Gludio_Castle' in str(p.get('Group')) or math.dist(p['Location'], o) < 3000
        if salao and not dentro: continue
        if not salao and 'Gludio_Castle' in str(p.get('Group')): continue
        if nm not in arq: falta[nm] += 1; continue
        U, r = malha(nm); e = np.array(p.get('DrawScale3D') or (1, 1, 1), float) * p.get('DrawScale', 1.); loc = np.array(p['Location'])
        if not ve(loc, r * abs(e).max()): continue
        M = matriz_ue(*(p.get('Rotation') or (0, 0, 0))); pre = np.array(p.get('PrePivot') or (0, 0, 0)); n = sum(len(u[0]) for u in U)
        sol, L = visibilidade(p['StaticMeshInstance'], n) if 'StaticMeshInstance' in p else (None, {}); k = 0; ninst += 1; bal = (*conv(loc[None], o)[0], -1 if p.get('bFixedRotationDir') and p.get('RotationRate') else BAL.get(nm, 0) / .05 / 60); brilha = p.get('bUnlit')
        for v, nn, uv, idx, mat in U:
            m = len(v); k += m
            if not m or not len(idx) or mat.lower().startswith(IGNORA): continue
            P = ((v - pre) * e) @ M + loc; N = (nn / e) @ M; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
            if brilha: cor = np.ones((m, 3))
            else:
                cor = np.full((m, 3), ZONA if salao else AMB) + luz_fixa({a: b[k - m:k] for a, b in L.items()}, P, N) * (S.get('luz', 1.))
                if not salao: cor += (SOL * np.clip(N @ DSOL, 0, 1) * (sol[HORA][k - m:k] if sol else 1.))[:, None]
            poe(mat, conv(P, o), uv, cor, idx, 0 if salao else max(0, min(np.linalg.norm(loc - c) for c, _ in cams) - r * abs(e).max()), bal)
    for q in BSP:            # paredes e pisos finais do mapa (BSP compilado)
        mt = q['mat']; V, B = q['v'], q['base']; meio = V.mean(0); perto_ = math.dist(meio, o) < 3000
        if mt.lower().startswith(IGN_BRUSH) or q['flags'] & 1 or salao != (perto_ and salao) or math.dist(meio, o) > 12000: continue
        if True:
            if not salao and not ve(meio, np.linalg.norm(V - meio, axis=1).max()): continue
            c, _ = material(mt)
            if not c: falta['bsp ' + mt] += 1; continue
            w, h = Image.open(c).size; tu, tv, n = q['tu'], q['tv'], q['n']
            if salao:        # reparte o poligono para a luz das tochas aparecer no chao (o cliente usa lightmap)
                tr = [(V[0], V[i], V[i + 1]) for i in range(1, len(V) - 1)]
                while tr and max(np.linalg.norm(a - b) for t in tr for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))) > 130 and len(tr) < 3000:
                    nt = []
                    for a, b, c_ in tr: ab, bc, ca = (a + b) / 2, (b + c_) / 2, (c_ + a) / 2; nt += [(a, ab, ca), (ab, b, bc), (ca, bc, c_), (ab, bc, ca)]
                    tr = nt
                P = np.array(tr).reshape(-1, 3); idx = np.arange(len(P)); nn = np.tile(n, (len(P), 1)); 
                cor = ZONA + luz_fixa({r: np.ones(len(P)) for r in LUZ}, P, nn) * S.get('luz', 1.)
            else: P = V; idx = np.array([[0, i, i + 1] for i in range(1, len(V) - 1)]).reshape(-1); cor = np.full((len(P), 3), 120 / 255. + 140 / 255. * max(n @ DSOL, 0))
            poe('bsp_' + mt, conv(P, o), np.stack([((P - B) @ tu) / w, ((P - B) @ tv) / h], 1), cor, idx)
    G = Glb(); sem = []
    for mat, (P, uv, cor, idx, _, bal) in sorted(T.items()):
        bsp = mat.startswith('bsp_'); c, modo = material(mat[4:] if bsp else mat); ti = None
        if re.search('water', mat, re.I): modo = 'transp'
        if c:
            im = Image.open(c); tem = modo in ('recorte', 'transp') and 'A' in im.getbands() and np.asarray(im.getchannel('A')).min() < 250
            if modo == 'recorte' and not tem: modo = 'opaco'
            im = im.convert('RGBA' if tem else 'RGB'); lado = TEXMAX if LONGE[mat] < 500 else 256 if LONGE[mat] < 2200 else 128; im.thumbnail((lado, lado), Image.LANCZOS); ti = G.imagem(im, tem, chave=(c, tem, lado))
        else: sem.append(mat)
        G.prim(mat, np.concatenate(P), np.concatenate(uv), np.concatenate(cor), np.concatenate(idx), ti, modo, np.concatenate(bal))
    if not salao:            # chao: quadrado fino perto do palco + grande para o fundo
        cx, cy = S['centro'][:2]; perto, longe = 640., 9000.; pq = lambda x, y: abs(x - cx0) < perto and abs(y - cy0) < perto
        cx0 = TX0 + round((cx - TX0) / 64) * 64; cy0 = TY0 + round((cy - TY0) / 64) * 64
        fund = lambda x, y: (not pq(x, y)) and ve((x, y, TZ[min(255, int((y - TY0) / 64)), min(255, int((x - TX0) / 64))]), 60)
        for nome_, x0, y0, l, N, fn in (('chao_perto', cx0 - perto, cy0 - perto, 2 * perto, 2048, pq), ('chao_longe', TX0, TY0, 16384., 2048, fund)):
            P, idx = malha_chao(x0, y0, x0 + l, y0 + l, fn); us = np.unique(idx); mp = np.zeros(len(P), np.uint32); mp[us] = np.arange(len(us)); P = P[us]; idx = mp[idx]
            G.prim(nome_, conv(P, o), np.stack([(P[:, 0] - x0) / l, (P[:, 1] - y0) / l], 1), None, idx, G.imagem(pinta(x0, y0, l, N), False, 86, nome_, True), 'chao')
    G.salva(OUT + nome + '.glb'); print('   instancias', ninst, '| sem textura', sem, '| sem malha', dict(falta))
if __name__ == '__main__':
    for n in (sys.argv[1:] or list(PALCOS)): monta(n)
