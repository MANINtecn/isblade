"""Importa os numeros REAIS das skills do L2 (servidor aCis) para data/armas/<arma>.json (regra do dono 28/11/2026: skill do L2 vem identica, so a jogabilidade muda).
Para cada skill com "l2": {"id": ...}:
  - cd        = reuseDelay do L2 (s)            (a velocidade de conjuracao do L2 ainda nao existe aqui: com ela a recarga cai, como no L2)
  - niveis    = [[nivel do personagem, poder], ...]  nivel da skill que o personagem tem (arvore da classe: minLvl de cada nivel) e o poder dela
  - dmg       = poder no ultimo nivel (referencia; o jogo usa `niveis` pelo nivel do personagem)
  - range / raio da area = castRange / skillRadius x 0,03 (quando a skill tem esses campos no L2)
Uso (na pasta prototipo):  python tools/classes_l2/importar_skills_l2.py elemental humanMystic "Human Mystic,Wizard,Sorcerer" """
import os, re, sys, json, glob
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
K = 0.03
arma, arqClasse, classes = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# arvore: id -> [(nivel da skill, minLvl do personagem)]
t = open(os.path.join(ACIS, 'classes', arqClasse + '.xml'), encoding='utf8').read()
arvore = {}
for nome, corpo in re.findall(r'<class><!-- (.*?) -->(.*?)</class>', t, re.S):
    if nome not in classes: continue
    for i, l, ml in re.findall(r'skill id="(\d+)" lvl="(\d+)"[^>]*minLvl="(\d+)"', corpo):
        arvore.setdefault(int(i), {})[int(l)] = int(ml)
# skills: id -> tabelas e sets
SK = {}
for f in glob.glob(os.path.join(ACIS, 'skills', '*.xml')):
    s = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<skill id="(\d+)"[^>]*name="([^"]+)"[^>]*>(.*?)</skill>', s, re.S):
        b = m.group(3); tab = {k: v.split() for k, v in re.findall(r'<table name="#(\w+)">\s*([^<]+)', b)}
        SK[int(m.group(1))] = {'nome': m.group(2), 'tab': tab, 'set': dict(re.findall(r'<set name="(\w+)" val="([^"]+)"', b))}
def val(sk, campo, nivel):
    v = sk['set'].get(campo)
    if v is None: return None
    if v.startswith('#'):
        L = sk['tab'].get(v[1:]); return float(L[min(nivel, len(L)) - 1]) if L else None
    try: return float(v)
    except ValueError: return None

p = os.path.join(PROTO, 'data', 'armas', arma + '.json'); J = json.load(open(p, encoding='utf8'))
for s in J['skills'] + ([J['basico']] if J.get('basico') else []):
    l2 = s.get('l2');
    if not l2 or l2.get('id') not in SK: continue
    sk, niv = SK[l2['id']], arvore.get(l2['id'], {})
    reuse = val(sk, 'reuseDelay', 1)
    if reuse and s is not J.get('basico'): l2['reuse'] = round(reuse / 1000, 2); s['cd'] = {1216: 5.0, 56: 12.0}.get(l2['id'], l2['reuse'])      # Self Heal: 10 s no L2, 5 s aqui (dono 24/12/2026); Power Shot: 25 s no L2, 12 s aqui (dono 30/12/2026)
    if sk['set'].get('skillType') in ('MDAM', 'PDAM', 'DRAIN', 'BLOW', 'CHARGEDAM') and ('power' in sk['set'] or 'power' in sk['tab']):      # em SLEEP/DEBUFF o 'power' e a CHANCE, nao dano
        tabela = [[niv[l], round(val(sk, 'power', l))] for l in sorted(niv)] if niv else [[1, round(val(sk, 'power', 1))]]
        if s is not J.get('basico'): s['niveis'] = tabela; s['dmg'] = tabela[-1][1]
        l2['power'] = tabela[-1][1]; l2['niveis'] = tabela
    cr = val(sk, 'castRange', len(niv) or 1)
    if cr and cr > 0 and s is not J.get('basico'):
        s['range'] = round(cr * K, 1)
        if s.get('mira'): s['mira_max'] = s['range']
    rr = val(sk, 'skillRadius', 1)
    if rr and s.get('area'): s['area']['raio'] = round(rr * K, 1); s['raio'] = [s['area']['raio']]
    if niv: l2['minLvl'] = min(niv.values())
    print('%-16s cd %-5s alcance %-5s niveis %s' % (s.get('name'), s.get('cd'), s.get('range'), (l2.get('niveis') or [])[:1] + (l2.get('niveis') or [])[-1:]))
txt = json.dumps(J, indent=2, ensure_ascii=False)
txt = re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]', r'[\1, \2]', txt)      # pares [nivel, poder] numa linha
open(p, 'w', encoding='utf8', newline='\n').write(txt + '\n')
