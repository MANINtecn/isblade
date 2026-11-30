"""Dados de progressao do L2 tirados do servidor aCis (dono 29/11/2026: XP e rates iguais ao L2).
  - data/xml/playerLevels.xml: XP total para chegar a cada nivel e a perda de XP na morte (%).
  - data/xml/npcs/*.xml: nivel, exp, sp e adena (categoria 0, item 57: min, max, chance em 1/1.000.000) de cada mob do jogo (tipo 'l2_<nome>').
  - Para os mobs que nao sao do L2 (DG antiga): a mediana do exp/adena dos monstros do L2 daquele nivel.
O servidor multiplica pelos rates (servidor/rates.js; padrao = config/server.properties do aCis).
Saida: prototipo/data/l2_progressao.json.  Uso (na pasta prototipo):  python tools/l2_dados/extrair_progressao.py"""
import os, re, json, glob, statistics
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
t = open(os.path.join(ACIS, 'playerLevels.xml'), encoding='utf8').read()
NIV = {int(l): (int(x), float(p) if p else None) for l, x, p in re.findall(r'level="(\d+)"[^>]*?requiredExpToLevelUp="(\d+)"(?:\s+expLossAtDeath="([\d.]+)")?', t)}
top = max(NIV); xpTotal = [0] * (top + 1); perda = [0] * (top + 1)
for l, (x, p) in NIV.items(): xpTotal[l] = x; perda[l] = p or 0
NPC = {}
for f in glob.glob(os.path.join(ACIS, 'npcs', '*.xml')):
    s = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<npc id="(\d+)" name="([^"]+)"[^>]*>(.*?)</npc>', s, re.S):
        b = m.group(3); st = dict(re.findall(r'<set name="(\w+)" val="([^"]+)"', b))
        ad = re.search(r'<drop itemid="57" min="(\d+)" max="(\d+)" chance="(\d+)"', b)
        NPC.setdefault(m.group(2).lower(), []).append({'id': int(m.group(1)), 'nome': m.group(2), 'tipo': st.get('type'), 'nivel': int(st.get('level', 0)), 'exp': int(float(st.get('exp', 0))), 'sp': int(float(st.get('sp', 0))),
                                                   'adena': [int(ad.group(1)), int(ad.group(2)), int(ad.group(3))] if ad else None})
# mediana por nivel (monstros comuns do L2) para os mobs que nao vem do L2
porNivel = {}
for L in NPC.values():
    for n in L:
        if n['tipo'] == 'Monster' and n['exp'] > 0: porNivel.setdefault(n['nivel'], []).append(n)
MED = {}
for lv, L in sorted(porNivel.items()):
    ads = [n['adena'] for n in L if n['adena']]
    MED[lv] = {'exp': int(statistics.median(n['exp'] for n in L)), 'sp': int(statistics.median(n['sp'] for n in L)),
               'adena': [int(statistics.median(a[0] for a in ads)), int(statistics.median(a[1] for a in ads)), int(statistics.median(a[2] for a in ads))] if ads else None}
# mobs do jogo
P = json.load(open(os.path.join(PROTO, 'data', 'progressao.json'), encoding='utf8'))
tipos = {}
for dif, T in P['mobsNivel'].items():
    if isinstance(T, dict):
        for k, v in T.items():
            if isinstance(v, list): tipos.setdefault(k, v[0])
MOBS, sem = {}, []
for k, lv in sorted(tipos.items()):
    if not k.startswith('l2_'): continue
    L = NPC.get(k[3:].replace('_', ' ')) or []
    L = sorted(L, key=lambda n: (n['tipo'] != 'Monster', abs(n['nivel'] - lv)))
    if not L: sem.append(k); continue
    n = L[0]; MOBS[k] = {x: n[x] for x in ('id', 'nome', 'nivel', 'exp', 'sp', 'adena')}
J = {'_nota': 'Gerado por tools/l2_dados/extrair_progressao.py a partir do aCis. xpTotal[L] = XP total para chegar ao nivel L (o servidor usa a diferenca); perdaMorte[L] = % do XP do nivel perdido ao morrer; mobs = exp/sp/adena do L2 de cada mob do jogo (antes dos rates); porNivel = mediana dos monstros do L2 (mobs que nao sao do L2).',
     'nivelMaxL2': top - 1, 'xpTotal': xpTotal, 'perdaMorte': perda, 'mobs': MOBS, 'porNivel': {str(k): v for k, v in MED.items()}}
open(os.path.join(PROTO, 'data', 'l2_progressao.json'), 'w', encoding='utf8', newline='\n').write(json.dumps(J, ensure_ascii=False, separators=(',', ':')) + '\n')
print('niveis', top, '| mobs L2', len(MOBS), '| sem par no aCis', sem, '| niveis com mediana', len(MED))
