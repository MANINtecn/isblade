"""Mapa e minimapa de Dion (cliente: js/mapa_l2.js).
Gera, a partir dos DADOS REAIS do jogo:
  assets/mapa/dion_regiao.webp  base do terreno (chao de Dion sombreado + curvas de nivel + agua, sobre o pergaminho nativo do L2)
  assets/mapa/dion_zonas.webp   faixas de nivel (cores por faixa, onde existem spawns reais), mesma grade da base
  assets/mapa/dion_vila.webp    recorte do mapa NATIVO da vila (map_dion_castle_town.png do L2Font-e) com o aro da rosa dos ventos
  assets/mapa/icones.png        icones de legenda NATIVOS recortados do mapa da vila (Gatekeeper, Templo, Ferreiro, guildas, armazem...)
  data/mapa_dion.json           grade da base, calibracao da vila, NPCs (com icone nativo), zonas (faixa, cor, mobs), spots, chefes, locais

Fontes: assets/dion/dion_chao.glb (altura), assets/maps/dion/dion_agua.json, data/spots.json (dion_l2 + dion_inicio),
data/npcs_dion.json, data/l2_progressao.json (nivel real de cada mob), texturas nativas em assets/ui/exported_l2font/L2Font-e/Texture.
Uso (tools/dion): python gerar_mapa_dion.py"""
import json, os, math
import numpy as np
import trimesh
from PIL import Image, ImageFilter, ImageDraw

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.normpath(os.path.join(AQUI, '..', '..'))
TEX = os.path.join(RAIZ, 'assets', 'ui', 'exported_l2font', 'L2Font-e', 'Texture')
SAIDA = os.path.join(RAIZ, 'assets', 'mapa')
os.makedirs(SAIDA, exist_ok=True)
N = 1024                                    # lado da imagem da regiao

def J(p): return json.load(open(os.path.join(RAIZ, p), encoding='utf-8'))

# ---------------------------------------------------------------- terreno
m = trimesh.load(os.path.join(RAIZ, 'assets', 'dion', 'dion_chao.glb'), force='mesh')
v = np.asarray(m.vertices)
xs = np.unique(np.round(v[:, 0], 2)); zs = np.unique(np.round(v[:, 2], 2))
G = len(xs)
ix = np.searchsorted(xs, np.round(v[:, 0], 2)); iz = np.searchsorted(zs, np.round(v[:, 2], 2))
H = np.zeros((G, G), np.float32); H[iz, ix] = v[:, 1]            # linha = z, coluna = x
X0, X1, Z0, Z1 = float(xs[0]), float(xs[-1]), float(zs[0]), float(zs[-1])
passo = (X1 - X0) / N
Hi = np.asarray(Image.fromarray(H).resize((N, N), Image.BICUBIC), np.float32)
from scipy import ndimage
Hi = ndimage.gaussian_filter(Hi, 1.2).astype(np.float32)

def px_de(x, z): return ((x - X0) / (X1 - X0) * N, (z - Z0) / (Z1 - Z0) * N)

# pergaminho nativo: area limpa do mapa da vila, espelhada para cobrir a imagem
vila = Image.open(os.path.join(TEX, 'map_dion_castle_town.png')).convert('RGB')
cr = vila.crop((640, 520, 1010, 1010)).resize((370, 490))
tile = Image.new('RGB', (740, 980)); tile.paste(cr, (0, 0)); tile.paste(cr.transpose(Image.FLIP_LEFT_RIGHT), (370, 0))
tile.paste(cr.transpose(Image.FLIP_TOP_BOTTOM), (0, 490)); tile.paste(cr.transpose(Image.ROTATE_180), (370, 490))
perg = Image.new('RGB', (N, N))
for yy in range(0, N, 980):
    for xx in range(0, N, 740): perg.paste(tile, (xx, yy))
perg = np.asarray(perg, np.float32) / 255.0

# sombreado (luz de noroeste) e rampa de cores por altura (verde de vale -> ocre de morro)
gz, gx = np.gradient(Hi * 3.2, passo)
nx, nz, ny = -gx, -gz, np.ones_like(gx)
L = np.array([-0.55, -0.62, 0.56])                                # x, z (norte = -z), y
L /= np.linalg.norm(L)
sh = (nx * L[0] + nz * L[1] + ny * L[2]) / np.sqrt(nx ** 2 + nz ** 2 + ny ** 2)
sh = np.clip(sh, 0, 1)
t = np.clip((Hi - (-92)) / (14 - (-92)), 0, 1)
rampa = [(0.00, (0.62, 0.70, 0.46)), (0.30, (0.70, 0.76, 0.48)), (0.55, (0.84, 0.80, 0.54)), (0.80, (0.88, 0.76, 0.52)), (1.00, (0.92, 0.82, 0.62))]
cor = np.zeros((N, N, 3), np.float32)
for c in range(3):
    cor[..., c] = np.interp(t, [r[0] for r in rampa], [r[1][c] for r in rampa])
luz = 1.0 + 0.62 * (sh - 0.62)
terr = np.clip(cor * luz[..., None], 0, 1)
# curvas de nivel (a cada 8 m, mais forte a cada 40 m)
def contorno(passo_m, esp):
    q = np.floor(Hi / passo_m)
    d = (np.abs(np.diff(q, axis=0, prepend=q[:1])) + np.abs(np.diff(q, axis=1, prepend=q[:, :1]))) > 0
    return np.asarray(Image.fromarray((d * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(esp)), np.float32) / 255
cn = np.clip(contorno(8, 1) * 0.30 + contorno(40, 3) * 0.28, 0, 0.5)
terr = terr * (1 - cn[..., None] * 0.55) + np.array([0.30, 0.20, 0.10], np.float32) * (cn[..., None] * 0.55)
# agua: abaixo da superficie dentro dos retangulos de dion_agua.json
agua = np.zeros((N, N), np.float32)
for a in J('assets/maps/dion/dion_agua.json')['agua']:
    xa, za = px_de(a['x0'], a['z0']); xb, zb = px_de(a['x1'], a['z1'])
    r = np.zeros((N, N), bool); r[max(0, int(za)):min(N, int(zb)), max(0, int(xa)):min(N, int(xb))] = True
    agua = np.maximum(agua, (r & (Hi < a['y'])).astype(np.float32))
agua = np.asarray(Image.fromarray((agua * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255
prof = np.clip((-72.88 - Hi) / 20, 0, 1)
aguac = np.array([0.36, 0.52, 0.55], np.float32) * (1 - 0.3 * prof[..., None]) * (0.8 + 0.3 * sh[..., None])
borda = np.clip(np.abs(np.gradient(agua)[0]) + np.abs(np.gradient(agua)[1]), 0, 1)[..., None] * 3
terr = terr * (1 - agua[..., None]) + aguac * agua[..., None]
terr = terr * (1 - np.clip(borda, 0, 1) * 0.35) + np.array([0.15, 0.20, 0.20], np.float32) * np.clip(borda, 0, 1) * 0.35
# mistura com o pergaminho (multiplica) e esmaece as bordas com ruido, como o mapa nativo
base = perg * (0.40 + 0.72 * terr)
rng = np.random.default_rng(22)
ruido = np.asarray(Image.fromarray(rng.random((32, 32)).astype(np.float32)).resize((N, N), Image.BICUBIC), np.float32)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
dist = np.minimum.reduce([xx, yy, N - 1 - xx, N - 1 - yy])
mascara = np.clip((dist - 14 - ruido * 26) / 46, 0, 1)
base = perg * (1 - mascara[..., None]) * 0.97 + base * mascara[..., None]
# vinheta suave nas bordas (papel envelhecido)
vig = 1 - 0.22 * np.clip((1 - dist / 70), 0, 1) ** 1.5
base = np.clip(base * vig[..., None] * 1.05, 0, 1)
img = Image.fromarray((base * 255).astype(np.uint8))
# rosa dos ventos do mapa nativo (canto superior esquerdo do mapa da vila)
ros = vila.crop((40, 70, 156, 192)); ma = Image.new('L', ros.size, 0)
ImageDraw.Draw(ma).ellipse((6, 6, ros.size[0] - 6, ros.size[1] - 6), fill=255); ma = ma.filter(ImageFilter.GaussianBlur(6))
ros2 = Image.new('RGB', ros.size, (255, 255, 255)); ros2.paste(ros, (0, 0), ma)
ros2 = ros2.resize((int(ros.size[0] * 1.0), int(ros.size[1] * 1.0)))
rr = np.asarray(ros2, np.float32) / 255
ar = np.asarray(img, np.float32) / 255
x0r, y0r = N - ros2.size[0] - 18, N - ros2.size[1] - 18
ar[y0r:y0r + rr.shape[0], x0r:x0r + rr.shape[1]] *= np.clip(rr * 1.2, 0, 1)
img = Image.fromarray((np.clip(ar, 0, 1) * 255).astype(np.uint8))
img.save(os.path.join(SAIDA, 'dion_regiao.webp'), quality=84, method=6)

# ---------------------------------------------------------------- dados reais: mobs/zonas
prog = J('data/l2_progressao.json')['mobs']
sp = J('data/spots.json')
spots = (sp['dion_l2']['spots']) + (sp['dion_inicio']['spots'])
def nome_mob(t): return prog.get(t, {}).get('nome') or t.replace('l2_', '').replace('_', ' ').title()
def nivel(t): return prog.get(t, {}).get('nivel')
pts = []
for s in spots:
    nv = nivel(s['tipo'])
    if nv is None: continue
    pts.append((s['x'], s['z'], nv, s['tipo'], s.get('chefe', False), max(s.get('raio', 5), 5), s.get('n', 1)))
FAIXAS = [(1, 5), (6, 10), (11, 15), (16, 19), (20, 24), (25, 29), (30, 34), (35, 99)]
CORES = ['#7fd35a', '#b6dd3c', '#e8d33a', '#f0a02e', '#ec6a2c', '#d83a3a', '#b04ab8', '#7a54d8']
def faixa_de(nv):
    for i, (a, b) in enumerate(FAIXAS):
        if a <= nv <= b: return i
    return len(FAIXAS) - 1
# zonas: um disco por spawn real (raio = raio do spawn * 1.7, minimo 13), pintado da faixa mais alta para a mais baixa (iniciante fica por cima)
cores_rgb = [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in CORES]
SC = 2
zl = Image.new('RGBA', (N * SC, N * SC), (0, 0, 0, 0))
pn = [p for p in pts if not p[4]]                           # chefes ficam so como marcador
for (x, z, nv, t, ch, rd, n) in sorted(pn, key=lambda p: -p[2]):
    c = cores_rgb[faixa_de(nv)]; r = max(13, rd * 1.7) / passo * SC; cx, cy = px_de(x, z); cx *= SC; cy *= SC
    d = ImageDraw.Draw(zl)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(c[0], c[1], c[2], 105), outline=(min(255, c[0] + 30), min(255, c[1] + 30), min(255, c[2] + 30), 230), width=SC)
zi = zl.resize((N, N), Image.LANCZOS)
zi.save(os.path.join(SAIDA, 'dion_zonas.webp'), quality=82, method=6, exact=True)

# rotulos: spawns da mesma faixa dentro da mesma celula de 170 unidades viram um rotulo (centro + mobs reais da celula)
zonas = []
grupos = {}
for p in pn:
    grupos.setdefault((int(p[0] // 170), int(p[1] // 170), faixa_de(p[2])), []).append(p)
for (qx, qz, i), g in grupos.items():
    nsp = len(g)
    mobs = {}
    for p in g: mobs[p[3]] = mobs.get(p[3], 0) + p[6]
    niv = [nivel(t) for t in mobs]
    zonas.append({'faixa': i, 'nome': 'Nv %d-%d' % (min(niv), max(niv)) if min(niv) != max(niv) else 'Nv %d' % min(niv), 'cor': CORES[i],
                  'x': round(float(np.mean([p[0] for p in g])), 1), 'z': round(float(np.mean([p[1] for p in g])), 1), 'spawns': nsp,
                  'mobs': [{'tipo': t, 'nome': nome_mob(t), 'nivel': nivel(t), 'n': q} for t, q in sorted(mobs.items(), key=lambda kv: nivel(kv[0]))]})
zonas.sort(key=lambda z: (z['faixa'], -z['spawns']))
# spots individuais (para o minimapa e para o zoom do mapa)
spots_out = [{'x': p[0], 'z': p[1], 'nv': p[2], 'f': faixa_de(p[2]), 'r': p[5], 'n': p[6], 'mob': nome_mob(p[3])} for p in pn]

chefes = [{'tipo': s['tipo'], 'nome': nome_mob(s['tipo']), 'nivel': nivel(s['tipo']), 'x': s['x'], 'z': s['z']} for s in spots if s.get('chefe') or s['tipo'] in ('l2_lizardmen_leader_hellion',)]

# ---------------------------------------------------------------- vila nativa: calibracao + icones
LEG = {   # icones de legenda do mapa nativo (px do mapa 1024): nome -> (cx, cy)
    'gatekeeper': (185, 222), 'templo': (227, 193), 'ferreiro': (392, 233), 'orc': (410, 256), 'armas': (318, 306),
    'guerreiro': (391, 300), 'armazem': (453, 314), 'mercearia': (374, 381), 'darkelf': (273, 413)}
os.makedirs(SAIDA, exist_ok=True)
ic = Image.new('RGBA', (18 * len(LEG), 18), (0, 0, 0, 0)); ordem = list(LEG)
for k, nm in enumerate(ordem):
    cx, cy = LEG[nm]; c = vila.crop((cx - 9, cy - 9, cx + 9, cy + 9)).convert('RGBA')
    ic.paste(c, (k * 18, 0))
ic.save(os.path.join(SAIDA, 'icones.png'))
# o texto em ingles do mapa nativo e apagado (inpaint) e refeito em portugues pelo cliente (rotulos_vila); icones e desenho ficam
import cv2
RT = [('Templo de Einhasad', (236, 184, 324, 222)), ('Gatekeeper', (150, 233, 222, 250)), ('Ferreiro', (405, 226, 476, 241)), ('Guilda dos Orcs', (419, 247, 476, 263)),
      ('Armas e Armaduras', (224, 290, 306, 320)), ('Guilda dos Guerreiros', (350, 313, 432, 330)), ('Armazém', (462, 307, 530, 322)), ('Mercearia', (334, 391, 414, 406)),
      ('Guilda dos Elfos Negros', (178, 405, 262, 424))]
cvim = cv2.cvtColor(np.asarray(vila), cv2.COLOR_RGB2BGR); gg = cv2.cvtColor(cvim, cv2.COLOR_BGR2GRAY)
mk = np.zeros(gg.shape, np.uint8)
for _, (a_, b_, c_, d_) in RT:
    sub = gg[b_:d_, a_:c_]; med = cv2.medianBlur(sub, 9).astype(np.float32); sf = sub.astype(np.float32)
    mk[b_:d_, a_:c_] = (((np.abs(sf - med) > 14) | (sf > 205) | (sf < 85)).astype(np.uint8)) * 255
mk = cv2.dilate(mk, np.ones((5, 5), np.uint8), iterations=2)
limpa = Image.fromarray(cv2.cvtColor(cv2.inpaint(cvim, mk, 5, cv2.INPAINT_TELEA), cv2.COLOR_BGR2RGB))
rotulos_vila = [{'t': t, 'x': (r[0] + r[2]) // 2, 'y': (r[1] + r[3]) // 2} for t, r in RT]
limpa.crop((0, 0, 640, 640)).save(os.path.join(SAIDA, 'dion_vila.webp'), quality=86, method=6)

npcs = J('data/npcs_dion.json')['npcs']
# calibracao da vila (px do mapa nativo = A * local + B), ajustada por minimos quadrados com NPCs reais sobre os icones do mapa
PARES = [('gatekeeper', 30059), ('ferreiro', 30458), ('armazem', 30594), ('guerreiro', 30066), ('mercearia', 30062), ('templo', 30070)]
npc_por_id = {n['id']: n for n in npcs}
Ax = np.array([[npc_por_id[i]['x'], 1] for _, i in PARES], float); Az = np.array([[npc_por_id[i]['z'], 1] for _, i in PARES], float)
px_ = np.array([LEG[k][0] for k, _ in PARES], float); py_ = np.array([LEG[k][1] for k, _ in PARES], float)
sx = np.linalg.lstsq(Ax, px_, rcond=None)[0]; sz = np.linalg.lstsq(Az, py_, rcond=None)[0]
vila_cal = {'ax': round(float(sx[0]), 4), 'bx': round(float(sx[1]), 2), 'az': round(float(sz[0]), 4), 'bz': round(float(sz[1]), 2)}
PRINC = ('gk', 'loja', 'armazem', 'ferreiro', 'treinador', 'mestre')
saida_npcs = []
for n in npcs:
    vx = vila_cal['ax'] * n['x'] + vila_cal['bx']; vz = vila_cal['az'] * n['z'] + vila_cal['bz']
    q = {'id': n['id'], 'nome': n['nome'], 'titulo': n.get('titulo', ''), 'papel': n['papel'], 'x': n['x'], 'z': n['z']}
    if n['papel'] in PRINC:
        cand = list(ordem) if n['papel'] in ('treinador', 'mestre') else {'gk': ['gatekeeper'], 'loja': ['armas', 'mercearia'], 'armazem': ['armazem'], 'ferreiro': ['ferreiro']}[n['papel']]
        if n['papel'] in ('treinador', 'mestre'): cand = [c for c in ordem if c in ('templo', 'orc', 'guerreiro', 'darkelf', 'ferreiro')]
        tt = n.get('titulo', '')
        if 'Warehouse' in tt: cand = ['armazem']
        elif 'Blacksmith' in tt: cand = ['ferreiro']
        elif 'Prefect' in tt or 'Seer' in tt: cand = ['orc']
        q['icone'] = min(cand, key=lambda c: (LEG[c][0] - vx) ** 2 + (LEG[c][1] - vz) ** 2)
    saida_npcs.append(q)
json.dump({'regiao': {'x0': X0, 'x1': X1, 'z0': Z0, 'z1': Z1, 'n': N, 'img': 'assets/mapa/dion_regiao.webp', 'zonas': 'assets/mapa/dion_zonas.webp'},
           'vila': dict(vila_cal, img='assets/mapa/dion_vila.webp', w=640, h=640),
           'faixas': [{'a': a, 'b': b, 'cor': CORES[i]} for i, (a, b) in enumerate(FAIXAS)],
           'icones': ordem, 'rotulos_vila': rotulos_vila, 'zonas': zonas, 'spots': spots_out, 'chefes': chefes, 'npcs': saida_npcs,
           'locais': [{'nome': 'Castelo de Dion', 'x': 235.0, 'z': 507.0, 'tipo': 'castelo'}, {'nome': 'Fortaleza', 'x': -430.0, 'z': 110.0, 'tipo': 'fortaleza'}]},
          open(os.path.join(RAIZ, 'data', 'mapa_dion.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('ok', len(zonas), 'zonas', len(chefes), 'chefes', G, vila_cal)
