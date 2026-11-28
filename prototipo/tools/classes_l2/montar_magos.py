"""Monta data/armas/<classe>.json dos magos do L2 (decisao do dono 28/11/2026: Spellsinger, Spellhowler e Bishop ate o Nv 40, com tudo do L2).
Os NUMEROS vem do servidor aCis (nada a mao): poder/cura por nivel (arvore da classe, ate o CAP), recarga (reuseDelay), alcance/raio x 0,03, duracao dos buffs.
Aqui so se escolhe QUAIS skills ocupam os 7 atalhos e como cada tipo de alvo do L2 vira "na mira" (ver RECEITA_CLASSE_L2.md).
Uso (na pasta prototipo):  python tools/classes_l2/montar_magos.py"""
import os, re, json, glob
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
K, CAP = 0.03, 40

SK = {}
for f in glob.glob(os.path.join(ACIS, 'skills', '*.xml')):
    s = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<skill id="(\d+)"[^>]*name="([^"]+)"[^>]*>(.*?)</skill>', s, re.S):
        b = m.group(3)
        SK[int(m.group(1))] = {'nome': m.group(2), 'tab': {k: v.split() for k, v in re.findall(r'<table name="#(\w+)">\s*([^<]+)', b)},
                               'set': dict(re.findall(r'<set name="(\w+)" val="([^"]+)"', b)), 'efeitos': re.findall(r'<effect name="(\w+)"[^>]*?time="(\d+)"', b)}
def val(sk, campo, nivel=1):
    v = sk['set'].get(campo)
    if v is None: return None
    if v.startswith('#'):
        L = sk['tab'].get(v[1:]); return float(L[min(nivel, len(L)) - 1]) if L else None
    try: return float(v)
    except ValueError: return None
def arvore(arq, classes):
    t = open(os.path.join(ACIS, 'classes', arq + '.xml'), encoding='utf8').read(); A = {}
    for nome, corpo in re.findall(r'<class><!-- (.*?) -->(.*?)</class>', t, re.S):
        if nome in classes:
            for i, l, ml in re.findall(r'skill id="(\d+)" lvl="(\d+)"[^>]*minLvl="(\d+)"', corpo):
                if int(ml) <= CAP: A.setdefault(int(i), {})[int(l)] = int(ml)
    return A

def skill(A, sid, nome_pose, kind, extra):
    sk = SK[sid]; niv = A.get(sid) or {1: 1}; top = max(niv)
    tabela = [[niv[l], round(val(sk, 'power', l) or 0)] for l in sorted(niv)]
    cr, rr, reuse = val(sk, 'castRange', top), val(sk, 'skillRadius', top), val(sk, 'reuseDelay', top)
    s = {'name': sk['nome'], 'pose': nome_pose, 'cd': round((reuse or 3000) / 1000, 2), 'dmg': 0, 'dur': 0.28, 'range': round((cr or 150) * K, 1) if cr and cr > 0 else 6,
         'half': 0.3, 'ifr': 0, 'intr': 1, 'hitk': 0.5, 'css': extra.pop('css', '#9fd0ff'), 'iconPng': 'skill%d' % sid,
         'l2': {'id': sid, 'tipo': sk['set'].get('skillType'), 'alvo': sk['set'].get('target'), 'castRange': cr, 'skillRadius': rr, 'reuse': reuse, 'minLvl': min(niv.values()), 'niveis': tabela}, 'unlock': 1}
    tipo = sk['set'].get('skillType')
    if tipo in ('MDAM', 'DRAIN') and kind in ('proj', 'area', 'cone', 'aura'): s['niveis'] = tabela; s['dmg'] = tabela[-1][1]
    if tipo == 'POISON' and 'dmg' in sk['tab'] and kind == 'area':      # veneno do L2: dano por tick (DamOverTime, 10 x a cada 3 s); aqui os ticks da area levam o valor de cada tick do L2 (o resto do veneno de 30 s fica para quando houver dano continuo)
        nt = len(extra.get('ticks') or [0]); tabela = [[niv[l], int(float(sk['tab']['dmg'][min(l, len(sk['tab']['dmg'])) - 1])) * nt] for l in sorted(niv)]; s['niveis'] = tabela; s['dmg'] = tabela[-1][1]; s['l2']['niveis'] = tabela
    if kind == 'proj': s['proj'] = {'speed': extra.pop('speed', 16), 'width': extra.pop('width', 1.1), 'pierce': False, 'visual': extra.pop('visual'), 'escala': extra.pop('escala', 1.1)}
    elif kind == 'area':
        raio = round((rr or 150) * K, 1); s.update({'half': 3.14, 'mira': True, 'mira_min': 3, 'mira_max': s['range'], 'raio': [raio], 'area': {'delay': extra.pop('delay', 0.6), 'raio': raio}})
        if 'ticks' in extra: s['area']['ticks'] = extra.pop('ticks'); s['area']['peso'] = [1] * len(s['area']['ticks'])
    elif kind == 'cone': s['half'] = 0.7
    elif kind == 'aura': s['half'] = 3.14; s['range'] = round((rr or 200) * K, 1)
    elif kind == 'cura': s['cura'] = tabela[-1][1]; s['suporte'] = {'tipo': 'cura'}; s['l2']['curaNiveis'] = tabela
    elif kind == 'curagrupo': s['cura'] = tabela[-1][1]; s['suporte'] = {'tipo': 'curagrupo', 'raio': round((rr or 1000) * K, 1)}; s['range'] = s['suporte']['raio']; s['l2']['curaNiveis'] = tabela
    alvoL2 = sk['set'].get('target', '')      # quem a skill atinge vem do L2 (regra do dono): TARGET_PARTY = grupo em volta de quem lanca; TARGET_ONE = um alvo (mira ou voce)
    if kind == 'cura' and alvoL2 == 'TARGET_PARTY': kind = 'curagrupo'; s['cura'] = tabela[-1][1]; s['suporte'] = {'tipo': 'curagrupo', 'raio': round((rr or 1000) * K, 1)}; s['range'] = s['suporte']['raio']; s['l2']['curaNiveis'] = tabela
    if kind == 'curagrupo': assert alvoL2 == 'TARGET_PARTY', (sid, alvoL2)
    if kind == 'cura': assert alvoL2 in ('TARGET_ONE', 'TARGET_SELF'), (sid, alvoL2)
    elif kind == 'buff':
        dur = next((int(tm) for nm, tm in sk['efeitos'] if nm == 'Buff'), 1200); s['l2']['durBuff'] = dur      # o aCis do 300x tem 10800 s (personalizado); o Interlude original e 1200 s (20 min)
        s['suporte'] = {'tipo': 'buffl2', 'nome': sk['nome'], 'alvo': 'grupo' if sk['set'].get('target') in ('TARGET_PARTY', 'TARGET_PARTY_MEMBER') else 'um', 'raio': round((rr or 1000) * K, 1), 'dur': min(dur, 1200), 'atk': extra.pop('atk', 0), 'def': extra.pop('def', 0)}
        if s['suporte']['alvo'] == 'um': s['range'] = round((cr or 400) * K, 1)
    elif kind == 'revive': s['suporte'] = {'tipo': 'revive', 'vida': 0.3, 'canal': 2, 'imune': 2}; s['cd'] = min(s['cd'], 120)
    if 'golpe' in extra: s['golpe'] = extra.pop('golpe')
    if 'sono' in extra: s['sono'] = extra.pop('sono'); s['golpe'] = {'e': 'stun', 't': s['sono']}; s['dmg'] = 5
    if 'roubo' in extra: s['roubo'] = extra.pop('roubo')
    s['fx'] = extra.pop('fx', 'conjura'); s['cores'] = extra.pop('cores', None) or 'aura'
    s['som'] = extra.pop('som'); s['desc'] = extra.pop('desc')
    assert not extra, (sid, extra)
    return s

def sons(lista):     # som -> { "<som>_swing": [[arquivo, ganho, taxa, atraso]], "_hit": ..., "_boom": ... }
    o = {}
    for som, sw, hit, boom in lista:
        if sw: o[som + '_swing'] = [[sw, .6, 1.1]]
        if hit: o[som + '_hit'] = [[hit, .7, 1]]
        if boom: o[som + '_boom'] = [[boom, .8, 1]]
    return o

def classe(cid, nome, arq, ramo, basico, kit, desc_classe, lista_sons):
    A = arvore(arq, ramo); b = SK[basico['id']]; niv = A.get(basico['id']) or {1: 1}
    tb = [[niv[l], round(val(b, 'power', l) or 0)] for l in sorted(niv)]
    J = {'id': cid, 'name': nome, '_nota': '%s do L2 (classe teste ate o Nv %d, dono 28/11/2026). Gerado por tools/classes_l2/montar_magos.py com os numeros do aCis (%s). %s' % (nome, CAP, ' > '.join(ramo), desc_classe),
         'mastery': {'xpHit': 1, 'xpSkill': 2, 'levels': [0, 30, 90, 180, 320, 520]}, 'variants': [],
         'basico': {'_nota': '%s do L2 vira o ataque padrao (3 golpes do combo).' % b['nome'], 'name': b['nome'], 'tipo': 'proj', 'dmg': 18, 'range': round(val(b, 'castRange') * K, 1), 'css': basico['css'], 'som': basico['som'],
                    'proj': {'speed': 18, 'width': 0.9, 'pierce': False, 'visual': basico['visual'], 'escala': 1.3}, 'l2': {'id': basico['id'], 'power': tb[-1][1], 'niveis': tb, 'reuse': val(b, 'reuseDelay')},
                    'niveis': {'sweep': {'n': 1, 'mul': 0.8}, 'thrust': {'n': 2, 'mul': 1.0}, 'spin': {'n': 3, 'mul': 1.2}}},
         'sons': sons(lista_sons), 'skills': []}
    for k, (sid, kind, extra) in enumerate(kit): J['skills'].append(skill(A, sid, 'e_s%d' % (k + 1), kind, dict(extra)))
    txt = json.dumps(J, indent=2, ensure_ascii=False); txt = re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]', r'[\1, \2]', txt)
    open(os.path.join(PROTO, 'data', 'armas', cid + '.json'), 'w', encoding='utf8', newline='\n').write(txt + '\n')
    print(nome, [(s['name'], s['cd'], s['dmg'] or s.get('cura'), s['range']) for s in J['skills']])

classe('spellsinger', 'Spellsinger', 'elvenMystic', ['Elven Mystic', 'Elven Wizard', 'Spellsinger'],
  {'id': 1274, 'visual': 'energy_bolt', 'css': '#ffe9a0', 'som': 'sg_b'},
  [(1235, 'proj', {'visual': 'hydro', 'speed': 16, 'width': 1.3, 'escala': 1.2, 'css': '#3fa0ff', 'golpe': {'e': 'leve'}, 'cores': 'agua', 'som': 'sg1', 'desc': 'Esfera de agua na mira (ate 27 m); no alvo sobe uma coluna de agua.'}),
   (1236, 'proj', {'visual': 'gelo', 'speed': 20, 'css': '#b4e6ff', 'golpe': {'e': 'leve'}, 'cores': 'gelo', 'som': 'sg2', 'desc': 'Lasca de gelo rapida na mira (ate 27 m).'}),
   (1175, 'proj', {'visual': 'aqua_swirl', 'speed': 15, 'width': 1.4, 'escala': 1.1, 'css': '#4fc3ff', 'cores': 'agua', 'som': 'sg3', 'desc': 'Redemoinho de agua girando na mira (ate 22 m).'}),
   (1231, 'cone', {'fx': 'aura_flare', 'css': '#d8ecff', 'golpe': {'e': 'leve'}, 'som': 'e_s4', 'desc': 'Rajada curta de aura a frente (4,5 m).'}),
   (1181, 'area', {'fx': 'flame_strike', 'delay': 0.6, 'css': '#ff7a2a', 'som': 'sg5', 'desc': 'Explosao de fogo no ponto da mira (ate 15 m, raio 6 m).'}),
   (1069, 'proj', {'visual': 'sono', 'speed': 14, 'escala': 1.2, 'css': '#9fb4ff', 'sono': 2, 'cores': 'aura', 'som': 'e_s6', 'desc': 'Esfera de sono na mira (ate 18 m): o alvo dorme 2 s.'}),
   (1265, 'proj', {'visual': 'sol', 'speed': 14, 'width': 1.5, 'escala': 1.2, 'css': '#ffd060', 'golpe': {'e': 'medio'}, 'cores': 'sol', 'som': 'sg7', 'desc': 'Sol em miniatura na mira (ate 27 m): dano alto, recarga longa.'})],
  'Elemento: agua.',
  [('sg_b', 'power_shot_cast', 'power_shot_shot', None), ('sg1', 'hydro_blast_cast', 'hydro_blast_shot', None), ('sg2', 'ice_dagger_cast', 'ice_dagger_explosion', None),
   ('sg3', 'aqua_swirl_cast', 'aqua_swirl_explosion', None), ('sg5', 'flame_strike_cast', None, 'flame_strike_explotion'), ('sg7', 'light_burst_cast', 'light_burst_shot', None)])

classe('spellhowler', 'Spellhowler', 'darkMystic', ['Dark Mystic', 'Dark Wizard', 'Spellhowler'],
  {'id': 1177, 'visual': 'wind', 'css': '#b8ffc8', 'som': 'sh_b'},
  [(1239, 'proj', {'visual': 'hurricane', 'speed': 16, 'width': 1.4, 'escala': 1.2, 'css': '#7dffa0', 'golpe': {'e': 'leve'}, 'cores': 'ventoverde', 'som': 'sh1', 'desc': 'Furacao girando na mira (ate 27 m).'}),
   (1234, 'proj', {'visual': 'sangue', 'speed': 17, 'css': '#ff5a6a', 'roubo': 0.4, 'cores': 'sangue', 'som': 'sh2', 'desc': 'Garra vampirica na mira (ate 27 m): rouba vida (40% do dano).'}),
   (1178, 'proj', {'visual': 'twister', 'speed': 18, 'width': 1.1, 'escala': 0.9, 'css': '#a8ffbe', 'cores': 'ventoverde', 'som': 'sh3', 'desc': 'Redemoinho de vento rapido na mira (ate 22 m).'}),
   (1172, 'cone', {'fx': 'aura_burn', 'css': '#c9a6ff', 'golpe': {'e': 'leve'}, 'som': 'e_b', 'desc': 'Queimadura de aura curta a frente (4,5 m).'}),
   (1167, 'area', {'fx': 'poison_cloud', 'delay': 0.6, 'ticks': [0, 0.8, 1.6, 2.4], 'css': '#8fe05a', 'som': 'sh5', 'desc': 'Nuvem de veneno no ponto da mira (ate 15 m, raio 6 m): dano aos poucos.'}),
   (1069, 'proj', {'visual': 'sono', 'speed': 14, 'escala': 1.2, 'css': '#9fb4ff', 'sono': 2, 'cores': 'aura', 'som': 'e_s6', 'desc': 'Esfera de sono na mira (ate 18 m): o alvo dorme 2 s.'}),
   (1267, 'proj', {'visual': 'sombra', 'speed': 14, 'width': 1.5, 'escala': 1.2, 'css': '#b46aff', 'golpe': {'e': 'medio'}, 'cores': 'sombra', 'som': 'sh7', 'desc': 'Chama sombria na mira (ate 27 m): dano alto, recarga longa.'})],
  'Elemento: vento e sombra.',
  [('sh_b', 'wind_strike_cast', 'wind_strike_explotion', None), ('sh1', 'hurricane_cast', 'hurricane_explosion', None), ('sh2', 'vampiric_touch_cast', 'vampiric_touch_shot', None),
   ('sh3', 'wind_strike_cast', 'fiend_wind_explotion', None), ('sh5', 'poison_cloud_cast', None, 'poison_cloud_shot'), ('sh7', 'decey_cast', 'decey_shot', None)])

classe('bishop', 'Bishop', 'humanMystic', ['Human Mystic', 'Cleric', 'Bishop'],
  {'id': 1177, 'visual': 'wind', 'css': '#e8ffe0', 'som': 'bp_b'},
  [(1218, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#9dff9a', 'som': 'bp1', 'desc': 'Cura rapida no aliado da mira (ate 18 m); sem aliado na mira, cura voce.'}),
   (1217, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#c8ff8a', 'som': 'bp2', 'desc': 'Cura grande no aliado da mira (ate 18 m); sem aliado na mira, cura voce.'}),
   (1219, 'curagrupo', {'fx': 'conjura', 'cores': 'cura', 'css': '#e8ff9a', 'som': 'bp2', 'desc': 'Como no L2: cura voce e o seu grupo ate 30 m de voce (sem grupo, so voce).'}),
   (1147, 'proj', {'visual': 'sangue', 'speed': 17, 'css': '#ff7a8a', 'roubo': 0.4, 'cores': 'sangue', 'som': 'sh2', 'desc': 'Toque vampirico na mira (ate 18 m): rouba vida.'}),
   (1040, 'buff', {'fx': 'conjura', 'cores': 'cura', 'def': 0.15, 'css': '#a8d8ff', 'som': 'bp5', 'desc': 'Shield: +15% de defesa no aliado da mira (ate 12 m) ou em voce, por 20 min.'}),
   (1068, 'buff', {'fx': 'conjura', 'cores': 'cura', 'atk': 0.15, 'css': '#ffb08a', 'som': 'bp6', 'desc': 'Might: +15% de ataque no aliado da mira (ate 12 m) ou em voce, por 20 min.'}),
   (1016, 'revive', {'fx': 'conjura', 'cores': 'cura', 'css': '#fff6c8', 'som': 'bp7', 'desc': 'Ressuscita o aliado caido na mira (canaliza 2 s).'})],
  'Healer: cura, buffs do L2 e ressurreicao.',
  [('bp_b', 'wind_strike_cast', 'wind_strike_explotion', None), ('bp1', 'heal_cast', 'heal_shot', None), ('bp2', 'greater_heal_cast', 'greater_heal_shot', None),
   ('bp5', 'shield_cast', 'shield_shot', None), ('bp6', 'might_cast', 'might_shot', None), ('bp7', 'resurrection_cast', 'resurrection_shot', None)])
