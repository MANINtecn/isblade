"""Segundo efeito, Soulshot, critico e tempos NATIVOS das skills das classes (dono 26/12/2026: skill tem que fazer o papel dela).
Le as skills do aCis e as classes prontas (data/armas/*.json). Saida: data/efeitos_skills_l2.json
  skills[id] = { ssb: SSBoost, crit: baseCritRate, tipo, t: [hitTime ms, marcas 1 fisica + 2 staticReuse + 4 staticHitTime],
                 ef: [{ k: 'stun'|'para'|'medo'|'prende'|'st'|'dot'|'foco', ch: chance base %, eu: 1 = em quem lanca, dur, n, st | [st por nivel], dot: [valor por nivel, vezes, intervalo] }] }
  niv[id] = [nivel minimo de cada nivel da skill]
  pas[id] = o que faltava nas passivas (critico de base, dano critico somado, alcance do arco).
Uso (na pasta prototipo):  python tools/classes_l2/efeitos_skills_l2.py"""
import os, re, json, glob
AQUI = os.path.dirname(os.path.abspath(__file__)); os.chdir(os.path.join(AQUI, '..', '..'))
src = open(os.path.join(AQUI, 'montar_magos.py'), encoding='utf8').read(); g = {'__file__': os.path.join(AQUI, 'montar_magos.py'), '__name__': 'mm'}
exec(compile(src[:src.index('def alvo1(sk)')], 'mm', 'exec'), g); SK, valor = g['SK'], g['_valor']
CORPO = {'STUN', 'SLEEP', 'PARALYZE', 'ROOT', 'FEAR', 'DOT', 'POISON', 'BLEED', 'MDOT', 'BUFF', 'MUTE'}      # tipos em que o efeito JA e a skill (o jogo ja aplica)
RES = {'fireRes', 'waterRes', 'windRes', 'earthRes', 'holyRes', 'darkRes'}
SAI, NIV, USO = {}, {}, {}
for f in sorted(glob.glob('data/armas/*.json')):
    for s in json.load(open(f, encoding='utf8'))['skills']:
        l = s.get('l2') or {}
        if l.get('id'): USO.setdefault(l['id'], s)
for sid, s in sorted(USO.items()):
    sk = SK.get(sid)
    if not sk: continue
    st, corpo = sk['set'], sk['corpo']; tipo = st.get('skillType', ''); niv = [n[0] for n in (s['l2'].get('niveis') or s.get('niveis') or [])] or [s.get('unlock', 1)]
    marca = (0 if st.get('isMagic') == 'true' else 1) | (2 if st.get('staticReuse') == 'true' else 0) | (4 if st.get('staticHitTime') == 'true' else 0)
    o = {'tipo': tipo, 't': [int(float(g['val'](sk, 'hitTime') or 0)), marca]}
    if st.get('SSBoost'): o['ssb'] = float(st['SSBoost'])
    if st.get('baseCritRate'): o['crit'] = float(st['baseCritRate'])
    ef = []
    if tipo.startswith('HEAL'):      # Greater Heal, Greater Group Heal...: cura continua depois da cura
        for attrs in re.findall(r'<effect ([^>]*?name="HealOverTime"[^>]*?)/?>', corpo):
            a = dict(re.findall(r'(\w+)="([^"]*)"', attrs)); o['hot'] = {'v': [valor(sk, a['val'], i + 1) for i in range(len(niv))], 'n': int(a.get('count', 1)), 'cada': float(a.get('time', 1)), 'g': a.get('stackType') or 'cura%d' % sid}; NIV[sid] = niv; break
    for attrs, dentro in re.findall(r'<effect ([^>]*?)(?:/>|>(.*?)</effect>)', corpo, re.S):
        a = dict(re.findall(r'(\w+)="([^"]*)"', attrs)); nome = a.get('name'); ch = a.get('effectPower')
        if s.get('suporte') or (tipo in CORPO): continue
        if ch and ch.startswith('#ench'): continue      # variante de enchant da skill
        e = {'ch': float(valor(sk, ch, 1)) if ch else 100}
        if a.get('self') == '1': e['eu'] = 1
        if nome in ('Stun', 'Paralyze', 'Fear', 'Root'): e['k'] = {'Stun': 'stun', 'Paralyze': 'para', 'Fear': 'medo', 'Root': 'prende'}[nome]
        elif nome == 'TargetMe': e['k'] = 'foco'
        elif nome == 'DamOverTime': e['k'] = 'dot'; e['dot'] = [[valor(sk, a['val'], i + 1) for i in range(len(niv))], int(a.get('count', 1)), float(a.get('time', 1))]; e['g'] = {'bleeding': 'bleed', 'poison': 'poison'}.get(a.get('stackType'), 'dot%d' % sid)
        elif nome not in ('Buff', 'Debuff', 'ManaDamOverTime', 'Stun'): continue
        stl = []
        for i in range(len(niv)):
            q = {}
            for op, stt, v in re.findall(r'<(mul|add|sub|basemul|subDiv|addMul) stat="([^"]+)" val="([^"]+)"', dentro or ''):
                x = valor(sk, v, i + 1)
                if x is None: continue
                if op == 'sub': op, x = 'add', -x
                if op == 'subDiv':
                    if stt not in RES: continue
                    op, x = 'mul', round(1 / (1 - x / 100), 4)      # como nos Surrender: menos resistencia = mais dano do elemento
                if op == 'basemul': op = 'bmul'
                q[stt] = [op, x]
            if q:
                q['grupo'] = ['set', a.get('stackType') or s['name']]; od = valor(sk, a.get('stackOrder', '0'), i + 1); q['ordem'] = ['set', od or 0]
            stl.append(q)
        if any(stl):
            if e.get('k'): ef.append(dict(e)); e = {'ch': e['ch']}
            e['k'] = 'st'; e['st'] = stl[0] if all(x == stl[0] for x in stl) else stl; e['dur'] = float(a.get('time', 10)) * int(a.get('count', 1)); e['n'] = s['name']
        if e.get('k'): ef.append(e)
    if sid == 1184: ef.append({'k': 'st', 'ch': 100, 'dur': 3, 'n': 'Ice Bolt', 'folga': 15, 'st': {'runSpd': ['mul', .1], 'grupo': ['set', 'gelo_choque'], 'ordem': ['set', 1]}}); ef[0]['ch'] = 100      # dono 26/12/2026: 1o impacto = -90% de velocidade por 3 s; no mesmo alvo so de novo depois de 15 s; a lentidao de 30% do L2 pega sempre que a magia acerta
    if ef: o['ef'] = ef; NIV[sid] = niv
    SAI[sid] = o
PAS = {}      # passivas: tudo o que o montador deixou de fora (critico de base, Shield Mastery, Aegis, Skill Mastery, Wisdom, Health, resistencias, penalidade de mago sem robe...)
FORA = {'fall', 'breath'}
for f in glob.glob('data/armas/*.json'):
    for p in json.load(open(f, encoding='utf8')).get('passivas') or []:
        sk = SK.get(p['id'])
        if not sk: continue
        L = PAS.get(p['id'], {})      # cada classe aprende ate um nivel: junta todos
        for x in p['niveis']:
            if x[1] in L: continue
            ja = {(q[0], q[1]) for q in (x[2] or [])}
            for op, stt, v, resto in re.findall(r'<(add|sub|mul|set|addMul|basemul) stat="([^"]+)" val="([^"]+)"\s*(?:/>|>(.*?)</(?:add|sub|mul|set|addMul|basemul)>)', sk['corpo'].split('<enchant1for>')[0], re.S):
                y = valor(sk, v, x[1])
                if y is None or stt in FORA: continue
                if op == 'sub': op, y = 'add', -y
                if op == 'addMul': op, y = 'mul', round(1 - y / 100, 4)
                if op == 'basemul': op = 'bmul'
                if op == 'set': op, y = 'add', y - 120      # so o angulo do escudo (Aegis: 120 -> 360 graus)
                if (stt, op) in ja: continue
                k = re.search(r'<using kind="([^"]+)"', resto or ''); k = k.group(1).split(',') if k else None
                if k == ['SHIELD']: k = None      # sem escudo a chance ja e zero
                if k and '<not>' in resto: k = ['!'] + k
                h = re.search(r'<player hp="(\d+)"', resto or '')
                if '<or>' in (resto or ''): continue
                L.setdefault(x[1], []).append([stt, op, y, k, int(h.group(1)) if h else None])
        if L: PAS[p['id']] = L
# [arqueiros 29/12/2026] arcos: MP por flecha e recarga do proprio arco (ms). No Quick Recovery vale a recarga do arco sem SA: o ganho dele ja entra como velocidade (extrair_sa.py)
ARCOS = {}; NOMES = {}
for f in sorted(glob.glob(r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 INTERLUDE ACIS\aCis_datapack\data\xml\items\*.xml")):
    for m in re.finditer(r'<item id="(\d+)" type="Weapon" name="([^"]*)"(.*?)</item>', open(f, encoding='utf8').read(), re.S):
        if '<set name="weapon_type" val="BOW"' not in m[3]: continue
        q = dict(re.findall(r'<set name="(\w+)" val="([^"]*)"', m[3])); ARCOS[int(m[1])] = [int(q.get('mp_consume') or 0), int(q.get('reuse_delay') or 0)]; NOMES[m[2]] = int(m[1])
for nome, i in NOMES.items():
    if nome.endswith(' - Quick Recovery') and nome[:-17] in NOMES: ARCOS[i][1] = ARCOS[NOMES[nome[:-17]]][1]
json.dump({'_nota': 'aCis; gerado por tools/classes_l2/efeitos_skills_l2.py', 'skills': SAI, 'niv': NIV, 'pas': PAS, 'arcos': ARCOS}, open('data/efeitos_skills_l2.json', 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print('skills', len(SAI), 'com 2o efeito', len(NIV)); print([(USO[i]['name'], [(e['k'], e['ch'], e.get('eu', 0)) for e in SAI[i].get('ef', [])]) for i in NIV]); print('passivas', PAS)
