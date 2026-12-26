"""SA (Special Ability) das armas do L2, dono 26/12/2026: "se e o SA da arma, pode fazer".
Le do aCis o efeito de cada melhoria (item_skill / oncrit / oncast / reuse_delay / reduced_soulshot / pAtkAngle / pAtkRange) e a receita do ferreiro (multisell 1005 = C e B, 311262510 = A, 311262501 = S).
Saida: data/l2_sa.json  { armas: { idSA: { n nome, de arma sem SA, cor, nv nivel do cristal, gem [consumivel, qtd], ad adena, ops [[stat, op, valor, vida% ou 0]], crit {ch, ...}, cast {ch, ...}, miser [chance, tiros], ang, alc, sem 1 = ainda sem efeito no jogo } } }
Uso (na pasta prototipo): python tools/l2_dados/extrair_sa.py"""
import os, re, json, glob, collections
A = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
AQUI = os.path.dirname(os.path.abspath(__file__)); DADOS = os.path.join(AQUI, '..', '..', 'data')
ler = lambda f: open(f, encoding='utf8').read()
MAPA = {x['id']: x for x in json.load(open(os.path.join(AQUI, 'mapa_itens_foco.json'), encoding='utf8'))['itens']}
JOGO = {b['l2']['id'] for b in json.load(open(os.path.join(DADOS, 'itens.json'), encoding='utf8'))['bases'] if b.get('l2')}
S_NIVEL = json.load(open(os.path.join(DADOS, 'soul_crystal.json'), encoding='utf8'))['nivelArmaS']      # decisao do dono (no L2 = 13)
IT, SK = {}, {}
for f in glob.glob(os.path.join(A, 'items', '*.xml')):
    for m in re.finditer(r'<item id="(\d+)"[^>]*>(.*?)</item>', ler(f), re.S): IT[int(m[1])] = m[2]
for f in glob.glob(os.path.join(A, 'skills', '*.xml')):
    for m in re.finditer(r'<skill id="(\d+)"[^>]*>(.*?)</skill>', ler(f), re.S): SK[int(m[1])] = m[2]
campo = lambda b, n, d=None: (lambda m: m[1] if m else d)(re.search(r'<set name="' + n + r'" val="([^"]*)"', b))
def val(b, v, nv):
    if v is None: return None
    if v.startswith('#'): v = re.search(r'<table name="' + v + r'">([^<]*)<', b)[1].split()[nv - 1]
    return float(v)
def passiva(sid, nv, rcrit):
    b, L = SK.get(sid, ''), []
    corpo = b.split('<enchant1for>')[0]
    for m in re.finditer(r'<(add|sub|mul|basemul) stat="(\w+)" val="([^"]*)"\s*(?:/>|>(.*?)</\1>)', corpo, re.S):
        op, st, v, dentro = m[1], m[2], val(b, m[3], nv), m[4] or ''
        if st in ('atkCountMax', 'blowRate') or (op == 'mul' and v == 1): continue
        hp = re.search(r'player hp="(\d+)"', dentro)
        if op == 'basemul' and 'behind' in dentro: L.append(['critCostas', 'add', round(v * rcrit, 2), 0]); continue
        L.append([st, 'add' if op == 'sub' else op, -v if op == 'sub' else v, int(hp[1]) if hp else 0])
    return L
def disparo(ref, ch):
    sid, nv = map(int, ref.split('-')); b = SK[sid]; tp = campo(b, 'skillType'); o = {'ch': int(ch), 'id': sid, 'nv': nv, 't': tp}
    g = lambda n: val(b, campo(b, n), nv)
    o['pw'] = g('power') or 0; o['ml'] = g('magicLvl') or 1; o['ld'] = g('lvlDepend') or 0; o['mag'] = 1 if campo(b, 'isMagic') == 'true' else 0
    e = re.search(r'<effect ([^>]*?)/?>(.*?)(?:</effect>|</for>)', b, re.S)
    if e:
        at = dict(re.findall(r'(\w+)="([^"]*)"', e[1])); 
        if tp in ('POISON', 'BLEED'): o['total'] = round(val(b, at['val'], nv) * (int(at['count']) if sid == 1168 else 1)); o['n'] = int(at['count']); o['cada'] = int(at['time'])      # 3020/3024: o valor da tabela e o TOTAL (384 em 7, 573 em 10 = ~55 por vez, a mesma forca "Effect 5" do texto)
        elif tp in ('BUFF', 'DEBUFF'):
            st = {}
            for m in re.finditer(r'<(add|sub|mul|addMul|basemul) stat="(\w+)" val="([^"]*)"', e[2]):
                v = val(b, m[3], nv); st[m[2]] = ['mul', round(1 - v / 100, 3)] if m[1] == 'addMul' else ['bmul', v] if m[1] == 'basemul' else ['add', -v] if m[1] == 'sub' else [m[1], v]
            st['grupo'] = ['x', at['stackType']]; st['ordem'] = ['x', int(val(b, at['stackOrder'], nv))]; o['st'] = st; o['dur'] = int(val(b, at['time'], nv))
        elif tp == 'MUTE': o['st'] = {'mudo': ['x', 'mag'], 'grupo': ['x', 'silence'], 'ordem': ['x', 1]}; o['dur'] = int(at['time'])
    return o
COR = {}
for cor, ini, extra in (('red', 4629, (5577, 5580, 5908)), ('green', 4640, (5578, 5581, 5911)), ('blue', 4651, (5579, 5582, 5914))):
    for i in range(11): COR[ini + i] = (cor, i)
    for i, e in enumerate(extra): COR[e] = (cor, 11 + i)
GEM = {2131: 'gemstone_c', 2132: 'gemstone_b', 2133: 'gemstone_a', 2134: 'gemstone_s'}; REC = {}
for f in ('1005', '311262510', '311262501'):
    for it in re.findall(r'<item[^>]*>(.*?)</item>', ler(os.path.join(A, 'multisell', f + '.xml')), re.S):
        p = int(re.search(r'<production[^>]*id="(\d+)"', it)[1]); r = {}
        for a, q in re.findall(r'<ingredient[^>]*id="(\d+)"[^>]*count="(\d+)"', it):
            a, q = int(a), int(q)
            if a in COR: r['cor'], r['nv'] = COR[a]
            elif a in GEM: r['gem'] = [GEM[a], q]
            elif a == 57: r['ad'] = q
            else: r['de'] = a
        if r.get('nv') == 13: r['nv'] = S_NIVEL
        REC[p] = r
out, cont = {}, collections.Counter()
for i, x in sorted(MAPA.items()):
    na, n = x['nome_acis'] or '', x['nome'] or ''
    if x['classe'] != 'Weapon' or not na.startswith(n + ' - ') or i not in JOGO: continue
    b = IT[i]; o = {'n': na[len(n) + 3:]}; r = REC.get(i)
    if r and r['de'] in JOGO: o.update(r)
    s = campo(b, 'item_skill'); ops = []
    for q in re.findall(r'\d+-\d+', s or ''): ops += passiva(*map(int, q.split('-')), rcrit=x['atributos'].get('rCrit', 8) * 10)
    if campo(b, 'oncrit_skill'): o['crit'] = disparo(campo(b, 'oncrit_skill'), campo(b, 'oncrit_chance', '100'))
    if o.get('crit', {}).get('id') == 3025: ops += passiva(3025, o['crit']['nv'], 80); o['hpCrit'] = 12; o['crit'] = None
    if campo(b, 'oncast_skill'): o['cast'] = disparo(campo(b, 'oncast_skill'), campo(b, 'oncast_chance', '100'))
    if o['n'] == 'Quick Recovery' and r:      # recarga do arco: aCis = 500000 / vel + reuse x 345 / vel; o ciclo encurta nesta proporcao
        c = lambda q: 500000 + 345 * int(campo(IT[q], 'reuse_delay', '0'))
        ops.append(['pAtkSpd', 'mul', round(c(r['de']) / c(i), 4), 0])
    if campo(b, 'reduced_soulshot'): o['miser'] = list(map(int, campo(b, 'reduced_soulshot').split(',')))
    if 'pAtkAngle' in b: o['ang'] = 1
    if 'pAtkRange' in b: o['alc'] = 1
    if ops: o['ops'] = ops
    o = {k: v for k, v in o.items() if v is not None}
    if not any(k in o for k in ('ops', 'crit', 'cast', 'miser', 'ang', 'alc')) and o['n'] != 'Light' or o['n'] in ('Cheap Shot', 'Mortal Strike'): o['sem'] = 1
    out[i] = o; cont[o['n']] += 1
arq = os.path.join(DADOS, 'l2_sa.json')
json.dump({'_nota': 'Gerado por tools/l2_dados/extrair_sa.py (aCis). Nao editar: as regras do dono ficam em soul_crystal.json.', 'armas': out}, open(arq, 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'armas |', sum('de' in o for o in out.values()), 'com receita | sem efeito', collections.Counter(o['n'] for o in out.values() if o.get('sem')), '| niveis', collections.Counter(o.get('nv') for o in out.values()), os.path.getsize(arq) >> 10, 'KB')
print(collections.Counter(q[0] for o in out.values() for q in o.get('ops', [])))
