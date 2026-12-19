"""Monta o lobby NATIVO do L2 Interlude (maps/Lobby.unr, sala do castelo de Gludio = tela de selecao de personagem) num GLB:
StaticMeshActor (castelo, tochas, escadas, trono...) + pinceis aditivos (BSP: piso, paredes, tapete) nas posicoes/giros/escalas do mapa.
Mesma conversao do tools/dion/montar_cidade.py + montar_brushes.py: glTF do UModel (gx,gy,gz) -> UE (gx,gz,gy)*100 -> gira (matriz UE) e escala -> + Location;
jogo: X=(ux-OX)/50*K, Y=(uz-OZ)/50*K, Z=(uy-OY)/50*K.   Origem do jogo = posicao da camera de selecao (InterpolationPoint0 = Char_Select_Warp), chao = OZ.
Entrada: raw/Lobby.unr, raw/atores_Lobby.json, raw/malhas (UModel).  Saida: ../../assets/maps/lobby/lobby.glb + lobby.json (camera, luzes, neblina, sons).
Uso (tools/lobby): python montar_lobby.py"""
import json, glob, os, io, re, struct, sys, math, collections
import numpy as np
from PIL import Image
from ue2_pkg import Pacote
from polys_ue2 import ler_polys
from lib_malha import ler_gltf, matriz_ue

K = 2.0
CAM = (-16659.0, 238397.0, -6196.0)             # InterpolationPoint0 (Char_Select_Warp)
OX, OY, OZ = CAM[0], CAM[1], -6256.0
RAIO = 3000.0
TEXMAX = 512
IGNORA = ('dummy', 'zoneportal', 'antiportal', 'theme_transparency', 'invisible', 'collision', 'light_glow', 'flare')
IGN_BRUSH = ('none', 'antiportal', 'zoneportal', 'base', 'haze', 'skyback', 'cloud', 'water', 'ssq_', 'invisible', 'collision')
SAIDA = os.environ.get('SAIDA') or '../../assets/maps/lobby/lobby.glb'
os.makedirs(os.path.dirname(SAIDA), exist_ok=True)

A = json.load(open('raw/atores_Lobby.json'))
arq = {}
for g in glob.glob('raw/malhas/**/StaticMesh/*.gltf', recursive=True): arq.setdefault(os.path.basename(g)[:-5].lower(), g)
png = {}
for f in glob.glob('raw/malhas/**/Texture/*.png', recursive=True) + glob.glob('raw/tex/**/Texture/*.png', recursive=True): png.setdefault(os.path.splitext(os.path.basename(f))[0].lower(), f)
mats = {}
for f in glob.glob('raw/**/Shader/*.mat', recursive=True) + glob.glob('raw/**/Material/*.mat', recursive=True):
    d = {}
    for l in open(f, encoding='utf-8', errors='replace'):
        if '=' in l: k, v = l.strip().split('=', 1); d[k] = v
    mats.setdefault(os.path.splitext(os.path.basename(f))[0].lower(), d)
def textura_de(mat):
    m = mats.get(mat.lower()); cand = []
    if m: cand += [m.get('Diffuse'), m.get('Texture'), m.get('Opacity')]
    cand += [mat, re.sub(r'_\d+$', '', mat), re.sub(r'(_a)?\d*$', '', mat)]
    for c in cand:
        if c and c.lower() in png: return png[c.lower()], bool(m and ('Opacity' in m))
    return None, False

por_mat = {}
def acrescenta(nome, game, nr, uv, idx):
    d = por_mat.setdefault(nome, {'pos': [], 'nor': [], 'uv': [], 'idx': [], 'n': 0})
    d['pos'].append(game.astype(np.float32)); d['nor'].append(nr.astype(np.float32)); d['uv'].append(uv.astype(np.float32)); d['idx'].append(idx.astype(np.uint32) + d['n']); d['n'] += len(game)

def conv(ue):      # UE (uu) -> jogo (m * K)
    return (np.stack([(ue[:, 0] - OX) / 50.0, (ue[:, 2] - OZ) / 50.0, (ue[:, 1] - OY) / 50.0], 1) * K)

# --- StaticMeshActor
cache = {}; n_inst = 0; faltam = collections.Counter(); usados = collections.Counter()
for a in A['StaticMeshActor'] + A['MovableStaticMeshActor']:
    if a['apagado'] or 'malha' not in a: continue
    castelo = 'Gludio_Castle' in str(a.get('grupo'))
    if not castelo and math.dist((a['x'], a['y'], a['z']), CAM) > RAIO: continue
    nm = a['malha'].lower()
    if nm not in arq: faltam[a['malha']] += 1; continue
    if nm not in cache: cache[nm] = ler_gltf(arq[nm])
    esc = float(a['esc']) if a.get('esc') else 1.0
    e3 = np.array(a['esc3'] if a.get('esc3') else (1.0, 1.0, 1.0), np.float64)
    rot = list(a.get('rot') or [0, 0, 0]); loc = np.array([a['x'], a['y'], a['z']], np.float64); M = matriz_ue(*rot)
    usados[a['malha']] += 1
    for p in cache[nm]:
        if p['mat'].lower().startswith(IGNORA): continue
        pos = p['pos'].astype(np.float64) * 100.0
        ue = np.stack([pos[:, 0], pos[:, 2], pos[:, 1]], 1)
        ue = (ue * esc * e3) @ M + loc
        game = conv(ue)
        if p['nor'] is not None:
            nr = (np.stack([p['nor'][:, 0], p['nor'][:, 2], p['nor'][:, 1]], 1).astype(np.float64) / e3) @ M
            nr = np.stack([nr[:, 0], nr[:, 2], nr[:, 1]], 1)
        else: nr = np.zeros_like(game); nr[:, 1] = 1
        uv = p['uv'] if p['uv'] is not None else np.zeros((len(game), 2), np.float32)
        acrescenta(p['mat'], game, nr, uv, p['idx'])
    n_inst += 1
print('instancias', n_inst, 'malhas', dict(usados)); print('sem arquivo:', dict(faltam))

# --- BSP aditivo (Brush)
pk = Pacote('raw/Lobby.unr'); d = pk.d
def enc(v):
    b = v & 0x3F; v >>= 6; out = [b | (0x40 if v else 0)]
    while v: c = v & 0x7F; v >>= 7; out.append(c | (0x80 if v else 0))
    return bytes(out)
pidx = {i + 1: e for i, e in enumerate(pk.exports) if e['classe'] == 'Polys' and e['tam'] > 0}; emap = {i: enc(i) for i in pidx}
def polys_do_modelo(mi):
    e = pk.exports[mi - 1]; raw = d[e['off']:e['off'] + min(e['tam'], 400)]
    hits = [(raw.find(b), i) for i, b in emap.items() if raw.find(b) >= 0]; p55 = [i for k, i in hits if k == 55]
    return (p55 or [i for _, i in hits] or [None])[0]
n_brush = n_poly = 0; sem_tex = collections.Counter()
for e in pk.exports:
    if e['classe'] != 'Brush' or e['tam'] <= 0: continue
    pr = pk.propriedades(e)
    if pr.get('CsgOper') != 1 or 'Brush' not in pr: continue
    loc = np.array(pr.get('Location', (0, 0, 0)), np.float64)
    if 'Gludio_Castle' not in str(pr.get('Group')) and math.dist(tuple(loc), CAM) > RAIO: continue
    pi = polys_do_modelo(pr['Brush'])
    if not pi: continue
    try: polys = ler_polys(pk, pidx[pi])
    except Exception: continue
    pre = np.array(pr.get('PrePivot', (0, 0, 0)), np.float64); M = matriz_ue(*(pr.get('Rotation') or (0, 0, 0))); n_brush += 1
    for q in polys:
        nm = pk.nome_ref(q['mat'])
        if nm.lower().startswith(IGN_BRUSH) or (q['flags'] & 1): continue
        v = (np.array(q['v'], np.float64) - pre) @ M + loc; base = (np.array(q['base'], np.float64) - pre) @ M + loc
        tu = np.array(q['tu']) @ M; tv = np.array(q['tv']) @ M
        cam, _ = textura_de(nm)
        if cam is None: sem_tex[nm] += 1; continue
        w, h = Image.open(cam).size
        uv = np.stack([((v - base) @ tu) / w, ((v - base) @ tv) / h], 1)
        game = conv(v); a_, b_, c_ = game[0], game[1], game[2]; nr = np.cross(b_ - a_, c_ - a_); nl = np.linalg.norm(nr)
        nr = (nr / nl) if nl > 0 else np.array([0, 1, 0])
        k = len(game); tri = np.array([[0, i, i + 1] for i in range(1, k - 1)], np.uint32).reshape(-1)
        acrescenta('bsp_' + nm, game, np.tile(nr, (k, 1)), uv, tri); n_poly += 1
print('brushes', n_brush, 'poligonos', n_poly, 'sem textura', dict(sem_tex))

# --- GLB
blob = bytearray(); vistas = []; acessores = []; imagens = []; texturas = []; materiais = []; primitivas = []
def add_view(b, alvo=None):
    while len(blob) % 4: blob.append(0)
    vistas.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), **({'target': alvo} if alvo else {})}); blob.extend(b); return len(vistas) - 1
def add_acc(vi, comp, cnt, tipo, mn=None, mx=None):
    a = {'bufferView': vi, 'componentType': comp, 'count': cnt, 'type': tipo}
    if mn is not None: a['min'] = mn; a['max'] = mx
    acessores.append(a); return len(acessores) - 1
usadas = {}; tris = verts = 0; sem = []
for nome, dd in sorted(por_mat.items()):
    if not dd["pos"]: continue
    pos = np.concatenate(dd['pos']); nor = np.concatenate(dd['nor']); uv = np.concatenate(dd['uv']); idx = np.concatenate(dd['idx'])
    if len(pos) == 0 or len(idx) == 0: continue
    tris += len(idx) // 3; verts += len(pos)
    mnome = nome[4:] if nome.startswith('bsp_') else nome
    caminho, opaco = textura_de(mnome); mat = {'name': nome, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}, 'doubleSided': True}
    if caminho:
        sol = (not opaco) and bool(re.search(r'wall|floor|roof|intop|kent_in|capet|in_', mnome, re.I)) or nome.startswith('bsp_')
        if (caminho, sol) not in usadas:
            im = Image.open(caminho); tem_alfa = (not sol) and im.mode in ('RGBA', 'LA', 'P') and ('A' in im.getbands() or 'transparency' in im.info)
            im = im.convert('RGBA' if tem_alfa else 'RGB')
            if tem_alfa and np.asarray(im.getchannel('A')).min() > 250: im = im.convert('RGB'); tem_alfa = False
            if max(im.size) > TEXMAX: im.thumbnail((TEXMAX, TEXMAX), Image.LANCZOS)
            b = io.BytesIO(); (im.save(b, 'PNG') if tem_alfa else im.save(b, 'JPEG', quality=88)); vi = add_view(b.getvalue())
            imagens.append({'bufferView': vi, 'mimeType': 'image/png' if tem_alfa else 'image/jpeg'}); texturas.append({'source': len(imagens) - 1, 'sampler': 0}); usadas[(caminho, sol)] = (len(texturas) - 1, tem_alfa)
        ti, alfa = usadas[(caminho, sol)]; mat['pbrMetallicRoughness']['baseColorTexture'] = {'index': ti}
        if alfa or (opaco and not sol): mat['alphaMode'] = 'MASK'; mat['alphaCutoff'] = 0.5
    else: sem.append(nome); mat['pbrMetallicRoughness']['baseColorFactor'] = [0.6, 0.6, 0.6, 1]
    materiais.append(mat)
    ap = add_acc(add_view(pos.tobytes(), 34962), 5126, len(pos), 'VEC3', pos.min(0).tolist(), pos.max(0).tolist())
    an = add_acc(add_view(nor.tobytes(), 34962), 5126, len(nor), 'VEC3'); au = add_acc(add_view(uv.tobytes(), 34962), 5126, len(uv), 'VEC2')
    ai = add_acc(add_view(idx.astype(np.uint32).tobytes(), 34963), 5125, len(idx), 'SCALAR')
    primitivas.append({'attributes': {'POSITION': ap, 'NORMAL': an, 'TEXCOORD_0': au}, 'indices': ai, 'material': len(materiais) - 1})
gltf = {'asset': {'version': '2.0', 'generator': 'montar_lobby.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'LOBBY_L2'}], 'meshes': [{'primitives': primitivas}],
        'materials': materiais, 'textures': texturas, 'images': imagens, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
        'accessors': acessores, 'bufferViews': vistas, 'buffers': [{'byteLength': len(blob)}]}
js = json.dumps(gltf, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
while len(blob) % 4: blob.append(0)
glb = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob)
open(SAIDA, 'wb').write(glb)
print('GLB %.2f MB | %d materiais (sem textura: %s) | %d texturas | %d vertices, %d triangulos' % (len(glb) / 1048576, len(materiais), sem, len(imagens), verts, tris))
