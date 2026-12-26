"""Status nativos do L2 tirados do aCis (fase 5, dono 02/12/2026: tudo igual ao L2 nativo).
  - classes/<raca><Fighter|Mystic>.xml: STR/CON/DEX/INT/WIT/MEN, P.Atk/P.Def/M.Atk/M.Def base, tabela de HP e MP por nivel.
  - npcs/*.xml: HP, P.Atk, P.Def, M.Atk, M.Def, atributos, vel. de ataque, critico, nivel dos mobs do jogo (ids em data/dungeon.json -> l2.id) e a mediana por nivel (mobs que nao sao do L2).
Saida: prototipo/data/l2_status.json. Uso: python tools/l2_dados/extrair_status_l2.py"""
import re, os, glob, json, statistics
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
RAIZ = os.path.join(os.path.dirname(__file__), '..', '..')
cls, tabelas = {}, {}
for f in glob.glob(os.path.join(ACIS, 'classes', '*.xml')):
    t = open(f, encoding='utf8').read(); n = os.path.basename(f)[:-4]
    g = lambda k: float(re.search(r'\b%s="([\d.]+)"' % k, t).group(1))
    cls[n] = {k: g(k) for k in ('str', 'con', 'dex', 'int', 'wit', 'men', 'pAtk', 'pDef', 'mAtk', 'mDef')}
    cls[n]['hp'] = [round(float(x), 2) for x in re.search(r'hpTable="([^"]+)"', t).group(1).split(';')]
    cls[n]['mp'] = [round(float(x), 2) for x in re.search(r'mpTable="([^"]+)"', t).group(1).split(';')]
    cls[n]['cp'] = [round(float(x), 2) for x in re.search(r'cpTable="([^"]+)"', t).group(1).split(';')]
    for _c in re.finditer(r'<class><!--\s*(.*?)\s*-->(.*?)</class>', t, re.S):      # [26/12/2026] cada profissao tem a SUA tabela de vida, MP e CP (antes todas usavam a da classe inicial)
        _n = {'shillensaint': 'shilliensaint', 'elffighter': 'elvenfighter', 'sorcerer': 'elemental', 'ghostsentinel': 'ghostsentinel'}.get(re.sub(r"[^a-z]", '', _c[1].lower()), re.sub(r"[^a-z]", '', _c[1].lower()))
        tabelas[_n] = {k: [round(float(x), 2) for x in re.search(r'%sTable="([^"]+)"' % k, _c[2]).group(1).split(';')] for k in ('hp', 'mp', 'cp')}
    cls[n]['atkSpdBase'] = 300
    cls[n]['runSpd'] = g('runSpd'); cls[n]['hpReg'] = 1.5      # hpRegen nao vem no xml da classe: padrao do CreatureTemplate (1.5)
D = json.load(open(os.path.join(RAIZ, 'data', 'dungeon.json'), encoding='utf8'))['mobs']
ids = {m['l2']['id']: k for k, m in D.items() if m.get('l2')}
# [23/12/2026] passivas de forca do mob (skills 4408 HP, 4410 P.Atk, 4411 M.Atk, 4412 P.Def, 4413 M.Def, 4414 tipo de armadura): o aCis aplica no Npc; tabelas lidas do xml
PASS = {4408: ('hp', 'maxhp'), 4410: ('pAtk', 'pAtk'), 4411: ('mAtk', 'mAtk'), 4412: ('pDef', 'pDef'), 4413: ('mDef', 'mDef'), 4414: ('pDef', 'pdef')}
_sk = ''.join(open(f, encoding='utf8').read() for f in glob.glob(os.path.join(ACIS, 'skills', '*.xml')))
PTAB = {i: [float(x) for x in re.search(r'<table name="#%s">([^<]+)<' % v[1], re.search(r'<skill id="%d".*?</skill>' % i, _sk, re.S).group(0)).group(1).split()] for i, v in PASS.items()}
RACAS = ['dummy', 'undead', 'mcreatures', 'beasts', 'animals', 'plants', 'humanoid', 'spirit', 'angel', 'demon', 'dragons', 'giants', 'insects', 'fairie']      # ordem do enum NpcRace do aCis; os nomes batem com os stats pAtk-<raca>
mobs, porNivel = {}, {}
for f in glob.glob(os.path.join(ACIS, 'npcs', '*.xml')):
    t = open(f, encoding='utf8').read()
    for m in re.finditer(r'<npc id="(\d+)" name="([^"]+)"[^>]*>(.*?)</npc>', t, re.S):
        b = m.group(3)
        monstro = 'name="type" val="Monster"' in b
        if not monstro and not ('name="type" val="RaidBoss"' in b and int(m.group(1)) in ids): continue      # [03/12] chefe do jogo (RaidBoss) tambem: antes caia na media do nivel
        def g(k):
            r = re.search(r'name="%s" val="([\d.]+)"' % k, b); return float(r.group(1)) if r else None
        if g('hp') is None or g('level') is None: continue
        s = {k: round(g(k) or 0, 2) for k in ('hp', 'mp', 'pAtk', 'pDef', 'mAtk', 'mDef', 'atkSpd', 'crit', 'str', 'con', 'dex', 'int', 'wit', 'men')}; s['nivel'] = int(g('level'))
        rc = re.search(r'<skill id="4416" level="(\d+)"', b)      # [04/12/2026] raca do mob no aCis (NpcRace = nivel da skill 4416): Detect Weakness / Eye of Hunter dao +P.Atk contra a raca
        if rc and int(rc.group(1)) < len(RACAS): s['raca'] = RACAS[int(rc.group(1))]
        if int(m.group(1)) in ids:
            q = mobs[ids[int(m.group(1))]] = dict(s); q['walkSpd'] = g('walkSpd') or 0      # passeio dos mobs parados
            for i, l in re.findall(r'<skill id="(\d+)" level="(\d+)"', b):
                if int(i) in PASS: k = PASS[int(i)][0]; q[k] = round(q[k] * PTAB[int(i)][int(l) - 1], 2)
            c = re.search(r'<ai [^>]*?clan="([^"]+)"[^>]*?clanRange="(\d+)"', b)      # so quem e do mesmo cla ajuda (AttackableAI.onEvtAttacked)
            if c: q['cla'] = c.group(1).split(';'); q['claR'] = int(c.group(2))
        if monstro: porNivel.setdefault(s['nivel'], []).append(s)
med = {}
for lv, L in sorted(porNivel.items()):
    med[lv] = {k: round(statistics.median(x[k] for x in L), 2) for k in ('hp', 'mp', 'pAtk', 'pDef', 'mAtk', 'mDef', 'atkSpd', 'crit', 'str', 'con', 'dex', 'int', 'wit', 'men')}
out = {'_nota': 'Gerado por tools/l2_dados/extrair_status_l2.py a partir do aCis. classes = template por raca/base; mobs = mobs do jogo (tipo l2_*); porNivel = mediana dos monstros do L2 do nivel (mobs que nao sao do L2).', 'classes': cls, 'mobs': mobs, 'porNivel': med}
out['tabelas'] = tabelas
open(os.path.join(RAIZ, 'data', 'l2_status.json'), 'w', encoding='utf8', newline='\n').write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('classes', len(cls), 'tabelas', len(tabelas), 'mobs do jogo', len(mobs), 'niveis', len(med))
