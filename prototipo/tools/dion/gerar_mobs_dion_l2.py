"""Dion povoada com os mobs REAIS do L2 (pedido do dono 28/11/2026: sem mob reaproveitado; cada mob com o nivel e o lugar dele no L2).
Fonte: servidor aCis (spawnlist.sql + npcs/*.xml: nome, nivel, agressividade) e cliente (npcgrp: malha) -> tools/blender_mobs/dion_l2_mobs.json.
Gera (rodar na pasta prototipo):  python tools/dion/gerar_mobs_dion_l2.py
  - data/dungeon.json  mobs  l2_* (nome original do L2, modelo l2_<malha>, vida/dano pela curva oficial de tools/spots/rebalancear.js no nivel REAL)
  - data/progressao.json mobsNivel.dion  [nivel real, peso de XP]
  - data/spots.json     dion_l2: spawns reais do tile 20_22 agrupados em bolsoes (mesma posicao e quantidade) + chefe de Dion
                        dion_inicio: canto dos iniciantes (Nv 1-19, Floresta Elfica do L2) -> spots VAZIOS ate o dono escolher o lugar
Conversao L2 -> jogo (tools/dion/escala.py): x = (x_L2 - 16169) * 0,04 ; z = (y_L2 - 146880) * 0,04."""
import os, re, json, glob, math, collections
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__)); PROTO = os.path.dirname(os.path.dirname(AQUI))
SRV = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4"
TAB = json.load(open(os.path.join(PROTO, 'tools', 'blender_mobs', 'dion_l2_mobs.json'), encoding='utf8'))
hpC = lambda L: 150 + 10 * L + 0.003 * L * L
dmgC = lambda L: 5 + 0.65 * L + 0.0008 * L * L
DISTANCIA = ('Ranger', 'Shaman', 'Eye', 'Watchman', 'Seer', 'Lirein')      # no L2 atacam de longe (arco/magia)
CORES = {'dion': '#c8a070', 'inicio': '#8fd07a', 'chefe': '#ff5a3a', 'chefinho': '#ffb040'}
M_UU = 2.25 / 44.5                                                             # metros do jogo por unidade do L2: humano do L2 = 44,5 uu (MFighter, medido no psk) = humano do jogo 2,25 m
CHEFE_DION = 25170                                                             # Lizardmen Leader Hellion (Nv 38): lider dos Delu Lizardman (noroeste de Dion)

def slug(s): return 'l2_' + re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')

# ---- agressividade e raio do L2 ----
AGR = {}
for f in glob.glob(os.path.join(SRV, 'gameserver', 'data', 'xml', 'npcs', '*.xml')):
    s = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<npc id="(\d+)"[^>]*>(.*?)</npc>', s, re.S):
        a = re.search(r'aggro="(\d+)"', m.group(2)); AGR[int(m.group(1))] = int(a.group(1)) if a else 0

# ---- tipos de mob ----
D = json.load(open(os.path.join(PROTO, 'data', 'dungeon.json'), encoding='utf8'))
P = json.load(open(os.path.join(PROTO, 'data', 'progressao.json'), encoding='utf8'))
S = json.load(open(os.path.join(PROTO, 'data', 'spots.json'), encoding='utf8'))
base_golpes = D['mobs']['chefe20_formiga']['golpes']
tabela = P['mobsNivel'].setdefault('dion', {}); tabela.clear()
tipo_de_id = {}
for k_ in [k for k in D['mobs'] if k.startswith('l2_')]: del D['mobs'][k_]      # tira tipos l2_ que sairam da tabela (ex.: Uoph)
TAB = [m for m in TAB if m['grupo'] != 'descartado']
for m in TAB:
    L = m['nv']; chefe = m['grupo'] in ('chefe', 'chefinho')      # chefinhos do canto dos iniciantes (Kracha Nv 11 e Farakelsus Nv 20) tambem viram chefe
    mid = slug(m['nome']); tipo_de_id[m['id']] = mid
    longe = any(w in m['nome'] for w in DISTANCIA)
    alt = round(m['alt_l2'] * M_UU * (1.3 if chefe else 1), 2)      # altura REAL do modelo no L2 (bugbear 3,6 m, lobo 1,1 m...); chefe 30% maior
    t = {'name': m['nome'], 'hp': round(hpC(L) * (8 if chefe else 1)), 'dmg': round(dmgC(L) * (1.6 if chefe else 1)), 'speed': 3.4 if chefe else 2.6,
         'range': 12 if longe else (5.4 if chefe else 1.8), 'wind': .45 if chefe else .6, 'rec': .9 if chefe else 1.0, 'size': round(alt / 2, 2), 'altura': alt,
         'css': CORES.get(m['grupo'], '#c8a070'), 'xp': max(1, round(L * .9)), 'armor': chefe, 'modelo': 'l2_' + m['mesh'].split('.', 1)[1].replace('_m00', ''),
         'l2': {'id': m['id'], 'nivel': L, 'tipo': m['tipo'], 'aggro': AGR.get(m['id'], 0)}}
    if longe: t.update({'ranged': True, 'keep': 7, 'projSpeed': 11})
    if chefe: t.update({'agressivo': True, 'isMiniBoss': True, 'golpes': json.loads(json.dumps(base_golpes))})
    D['mobs'][mid] = t
    tabela[mid] = [L, 9.4 if chefe else 1]
P['mobsNivel']['_nota'] = P['mobsNivel'].get('_nota', '') + ' | 28/11/2026: dion = mobs REAIS do L2 (tools/dion/gerar_mobs_dion_l2.py), nivel real do L2.' if 'dion =' not in P['mobsNivel'].get('_nota', '') else P['mobsNivel']['_nota']

# ---- altura do chao (walkgrid do jogo) ----
J = json.load(open(os.path.join(PROTO, 'assets', 'maps', 'dion', 'dion_walkgrid.json'))); N = J['n']; c = J['celula']; x0 = J['x0']; y0 = J['y0']
raw = open(os.path.join(PROTO, 'assets', 'maps', 'dion', 'dion_walkgrid.bin'), 'rb').read()
offs = np.frombuffer(raw, '<u4', N * N + 1); rec = np.frombuffer(raw, dtype=[('h', '<i2'), ('l', 'u1'), ('m', 'u1')], offset=(N * N + 1) * 4)
H = (rec['h'][offs[:-1]].astype(np.float32) / 50).reshape(N, N)
def chao(x, z):
    ix = int((x - x0) / c); iz = int((-z - y0) / c)
    return float(H[min(N - 1, max(0, iz)), min(N - 1, max(0, ix))])

# ---- spawns reais do tile 20_22 -> bolsoes ----
pat = re.compile(r"\('(\d+)', '(-?\d+)', '(-?\d+)', '(-?\d+)'")
pts = collections.defaultdict(list)
for a, b, cc, _ in pat.findall(open(os.path.join(SRV, 'sql', 'spawnlist.sql'), encoding='utf8', errors='replace').read()):
    i, x, y = int(a), int(b), int(cc)
    if i in tipo_de_id and 0 <= x < 32768 and 131072 <= y < 163840: pts[i].append(((x - 16169) * .04, (y - 146880) * .04))
spots = []
for i, L in pts.items():
    resto = list(L)
    while resto:
        s0 = resto.pop(0); g = [s0]
        for q in list(resto):
            if math.hypot(q[0] - s0[0], q[1] - s0[1]) <= 14 and len(g) < 6: g.append(q); resto.remove(q)
        cx = sum(p[0] for p in g) / len(g); cz = sum(p[1] for p in g) / len(g)
        r = max(5, min(12, max(math.hypot(p[0] - cx, p[1] - cz) for p in g) + 3))
        spots.append({'tipo': tipo_de_id[i], 'n': len(g), 'raio': round(r, 1), 'agr': .7 if AGR.get(i, 0) > 0 else 0, 'x': round(cx, 1), 'z': round(cz, 1), 'h': round(chao(cx, cz), 2)})
# chefe de Dion: no meio dos Delu Lizardman Special Agent (noroeste)
ag = pts.get(21105) or pts.get(21104)
if ag:
    cx = sum(p[0] for p in ag) / len(ag); cz = sum(p[1] for p in ag) / len(ag)
    spots.append({'tipo': tipo_de_id[CHEFE_DION], 'n': 1, 'raio': 6, 'agr': 1, 'x': round(cx, 1), 'z': round(cz, 1), 'h': round(chao(cx, cz), 2), 'chefe': True, 'resp': 3600})
S['dion_l2'] = {'_nota': 'Spawns REAIS do L2 no tile 20_22 (aCis spawnlist), agrupados em bolsoes; gerado por tools/dion/gerar_mobs_dion_l2.py. O servidor junta com os spots do GM (dados/dion_spots.json).', 'spots': spots}
ini = [tipo_de_id[m['id']] for m in TAB if m['grupo'] == 'inicio']
S['dion_inicio'] = {'_nota': 'Canto dos iniciantes (Nv 1-19, mobs da Floresta Elfica do L2) + 2 chefinhos (Kracha Nv 11 = inicio, Farakelsus Nv 20 = meio termo; volta 3-5 min). FALTA O LUGAR: o dono vai escolher em Dion; depois preencher spots (x, z).',
                    'tipos': ini, 'chefinhos': [{'tipo': tipo_de_id[m['id']], 'nivel': m['nv'], 'resp': 240} for m in TAB if m['grupo'] == 'chefinho'], 'spots': []}      # resp 240 s (3-5 min com a variacao do servidor)
# ---- grava mantendo o formato de cada arquivo (CRLF; progressao e spots tem layout proprio: so os trechos novos entram como texto) ----
def grava(nome, texto): open(os.path.join(PROTO, 'data', nome), 'wb').write(texto.replace('\r\n', '\n').replace('\n', '\r\n').encode('utf8'))
grava('dungeon.json', json.dumps(D, indent=2, ensure_ascii=False) + '\n')
pt_ = open(os.path.join(PROTO, 'data', 'progressao.json'), encoding='utf8').read()
pt_ = re.sub(r'\n    "dion": \{[^\n]*\},', '', pt_)                                     # idempotente: tira a linha antiga
lin = '\n    "dion": ' + json.dumps(tabela, ensure_ascii=False) + ','
k = pt_.index('\n    "campo": {'); pt_ = pt_[:k] + lin + pt_[k:]
grava('progressao.json', pt_)
st_ = open(os.path.join(PROTO, 'data', 'spots.json'), encoding='utf8').read()
if ',\n  "dion_l2"' in st_: st_ = st_[:st_.index(',\n  "dion_l2"')] + '\n}\n'
fim = st_.rstrip().rstrip('}').rstrip()
bloco = ',\n  "dion_l2": {"_nota": ' + json.dumps(S['dion_l2']['_nota'], ensure_ascii=False) + ', "spots": [\n' + ',\n'.join('    ' + json.dumps(q, ensure_ascii=False) for q in spots) + '\n  ]},'
bloco += '\n  "dion_inicio": ' + json.dumps(S['dion_inicio'], ensure_ascii=False)
grava('spots.json', fim + bloco + '\n}\n')
cnt = collections.Counter(s['tipo'] for s in spots)
print('tipos', len(tipo_de_id), '| bolsoes', len(spots), '| mobs', sum(s['n'] for s in spots)); print(dict(cnt))
