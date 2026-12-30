"""Monta data/armas/<classe>.json dos magos do L2 (decisao do dono 28/11/2026: Spellsinger, Spellhowler e Bishop ate o Nv 40, com tudo do L2).
Os NUMEROS vem do servidor aCis (nada a mao): poder/cura por nivel (arvore da classe, ate o CAP), recarga (reuseDelay), alcance/raio x 0,03, duracao dos buffs.
Aqui so se escolhe QUAIS skills ocupam os 7 atalhos e como cada tipo de alvo do L2 vira "na mira" (ver RECEITA_CLASSE_L2.md).
Uso (na pasta prototipo):  python tools/classes_l2/montar_magos.py"""
import os, re, json, glob, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from descricoes_l2 import D as DESC_L2
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
K, CAP = 0.03, 40

SK = {}
for f in glob.glob(os.path.join(ACIS, 'skills', '*.xml')):
    s = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<skill id="(\d+)"[^>]*name="([^"]+)"[^>]*>(.*?)</skill>', s, re.S):
        b = m.group(3)
        SK[int(m.group(1))] = {'id': int(m.group(1)), 'nome': m.group(2), 'tab': {k: v.split() for k, v in re.findall(r'<table name="#([\w-]+)">\s*([^<]+)', b)},
                               'set': dict(re.findall(r'<set name="(\w+)" val="([^"]+)"', b)), 'corpo': b.split('<enchant1for>')[0], 'efeitos': re.findall(r'<effect name="(\w+)"[^>]*?time="(\d+)"', b)}
def val(sk, campo, nivel=1):
    v = sk['set'].get(campo)
    if v is None: return None
    if v.startswith('#'):
        L = sk['tab'].get(v[1:]); return float(L[min(nivel, len(L)) - 1]) if L else None
    try: return float(v)
    except ValueError: return None
def bonus(sk, stat, nivel):      # buff do L2: <mul stat="pDef" val="1.15"/> ou val="#rate" -> +15%
    m = re.search(r'<mul stat="%s" val="([^"]+)"' % stat, sk['corpo'])
    if not m: return 0
    v = m.group(1)
    if v.startswith('#'): L = sk['tab'].get(v[1:]); v = L[min(nivel, len(L)) - 1] if L else '1'
    return round(float(v) - 1, 3)
ST_BUFF = {'pAtkSpd', 'runSpd', 'pvpPhysDmg', 'pvpPhysSkillsDmg', 'rCrit', 'pAtk-insects', 'pAtk-plants', 'pAtk-animals', 'pAtk-monsters', 'pAtk-dragons', 'pAtk-giants', 'pAtk-beasts', 'pAtk-mcreatures',
           'pAtk', 'pDef', 'mAtk', 'mDef', 'accCombat', 'rEvas', 'cAtk', 'mAtkSpd',
           'reflectSkillPhysic', 'reflectSkillMagic', 'reflectDam', 'vengeancePdam', 'bowWpnVuln', 'atkCountMax', 'maxCp', 'gainHp', 'regHp', 'regCp'}      # [05/12/2026] Paladin/Dark Avenger: refletir, contra-ataque, defesa contra arco, alvos da lanca, Touch of Death, simbolos      # [05/12/2026] buffs com TODOS os status de combate do aCis (antes P.Atk/P.Def viravam o atalho da Prece)
def _valor(sk, v, nivel):
    if v.startswith('#'): L = sk['tab'].get(v[1:]); return float(L[min(nivel, len(L)) - 1]) if L else None
    return float(v)
MODO = {'h': False}      # [humanos 05/12/2026] dono: 'fechar os humanos' -> as regras novas valem para TODAS as skills das classes humanas (as outras racas seguem como estavam)
def novo_id(sid): return sid in NOVAS_GUERREIRO or sid in (5104, 5123, 5126, 5127) or MODO['h']
ST_ELEM = {'windRes', 'fireRes', 'waterRes', 'earthRes', 'holyRes', 'darkRes', 'poisonVuln', 'bleedVuln'}
def stats_elem(sk, nivel):      # [24/12/2026] addMul (x (1 - v/100)), subDiv (/ (1 - v/100)) e basemul do critico (soma uma parte do critico de base): Resist Fire, Surrender To Fire, Focus...
    o = {}
    for op, stt, v, resto in re.findall(r'<(addMul|subDiv|basemul) stat="([^"]+)" val="([^"]+)"\s*(?:/>|>(.*?)</(?:addMul|subDiv|basemul)>)', sk['corpo'].split('<enchant1for>')[0], re.S):
        if stt not in ST_ELEM and not (op == 'basemul' and stt == 'rCrit'): continue
        k = re.search(r'<using kind="([^"]+)"', resto or '')
        if '<' in re.sub(r'<using kind="[^"]+"\s*/>|<!--.*?-->', '', resto or '', flags=re.S): continue      # condicao de posicao (Focus Chance): fica de fora
        x = _valor(sk, v, nivel)
        if x is None: continue
        e = ['bmul', x] if op == 'basemul' else ['mul', round(1 - x / 100 if op == 'addMul' else 1 / (1 - x / 100), 4)]
        o[stt] = e + [k.group(1).split(',')] if k else e
    return o
def stats_buff(sk, nivel, debuff=False, marca=False):
    o = _stats_buff(sk, nivel, debuff, marca); e = stats_elem(sk, nivel) if marca else {}
    if e:
        o.pop('marca', None); o.update(e)
        for k, n in (('stackType', 'grupo'), ('stackOrder', 'ordem')):
            m = re.search(r'<effect [^>]*?%s="([^"]+)"' % k, sk['corpo'])
            if m and n not in o: o[n] = ['set', m.group(1) if n == 'grupo' else _valor(sk, m.group(1), nivel)]
    return o
def _stats_buff(sk, nivel, debuff=False, marca=False):      # buff do aCis -> {stat: [mul|add, valor] ou [mul|add, valor, [armas]]} + regras do efeito (grupo, ordem, parado, MP por tempo)
    o = {}
    if re.search(r'<effect name="Invincible"', sk['corpo']): o['invencivel'] = ['set', 1]
    for attrs, corpo in re.findall(r'<effect ([^>]*?)(?:/>|>(.*?)</effect>)', sk['corpo'], re.S):
        nm = (re.search(r'name="(\w+)"', attrs) or [None, ''])[1]
        if nm in ('ImobileBuff', 'ImmobileUntilAttacked'): o['parado'] = ['set', 1]
        if nm == 'ImmobileUntilAttacked': o['quebraDano'] = ['set', 1]
        if nm == 'PhoenixBless': o['fenix'] = ['set', 1]      # Soul of the Phoenix: ao morrer, levanta na hora com a vida cheia (aCis PhoenixBless)
        if nm == 'HealOverTime':
            g = dict(re.findall(r'(\w+)="([^"]+)"', attrs)); o['hpTempo'] = ['set', [_valor(sk, g.get('val', '0'), nivel), int(g.get('count', 1)), float(g.get('time', 3))]]
        if nm == 'ManaHealOverTime':
            g = dict(re.findall(r'(\w+)="([^"]+)"', attrs)); o['mpTempo'] = ['set', [_valor(sk, g.get('val', '0'), nivel), int(g.get('count', 1)), float(g.get('time', 3))]]
        cc = [_valor(sk, v, nivel) for stt, v in re.findall(r'<addMul stat="(stunVuln|rootVuln|sleepVuln|paralyzeVuln)" val="([^"]+)"', corpo or '')]
        if cc: o['resCC'] = ['add', max(cc)]      # Lionheart: resiste a stun/root/sono/paralisia (aqui o CC e deterministico: encurta a duracao nessa %)
        for op, stt, v, resto in re.findall(r'<(mul|add|sub) stat="([^"]+)" val="([^"]+)"\s*(?:/>|>(.*?)</(?:mul|add|sub)>)', corpo or '', re.S):
            if stt not in ST_BUFF and not MODO['h']: continue      # [humanos 05/12] todos os status do aCis (resistencias, MP, cura recebida...): o servidor aplica os que a formula usa, a janela mostra todos
            x = _valor(sk, v, nivel)
            if x is None: continue
            if op == 'sub': op, x = 'add', -x
            k = re.search(r'<using kind="([^"]+)"', resto or '')
            o[stt] = [op, x, k.group(1).split(',')] if k else [op, x]
    if o and not set(o) <= {'parado', 'quebraDano'}:
        novo = novo_id(sk.get('id'))      # [05/12/2026] Vengeance: <effect self="1" name=...> (atributo antes do name) tambem tem grupo
        m = re.search(r'<effect [^>]*?stackType="([^"]+)"' if novo else r'<effect name="\w+"[^>]*?stackType="([^"]+)"', sk['corpo'])
        if m: o['grupo'] = ['set', m.group(1)]
        m = re.search(r'<effect [^>]*?stackOrder="([^"]+)"' if novo else r'<effect name="\w+"[^>]*?stackOrder="([^"]+)"', sk['corpo'])
        if m: o['ordem'] = ['set', _valor(sk, m.group(1), nivel)]
    if not novo_id(sk.get('id')):      # [05/12/2026] os status novos so valem para as skills das 4 linhas de guerreiro (o resto fica como estava)
        for k_ in list(o):
            if k_ in ST_NOVOS: del o[k_]
        if not set(o) - {'grupo', 'ordem'}: o = {}
    if marca and MODO['h'] and not (set(o) - {'grupo', 'ordem', 'parado', 'quebraDano'}):      # [humanos 05/12] efeito do aCis sem status (Focus Chance, Mirage, Block Shield...): o buff/debuff existe (icone, tempo, grupo)
        o['marca'] = ['set', 1]
        m = re.search(r'<effect [^>]*?stackType="([^"]+)"', sk['corpo'])
        if m: o['grupo'] = ['set', m.group(1)]
    # so libera buff que tem GANHO que o jogo aplica: precisao/esquiva (o combate e de mira, sem erro por sorte) e velocidade de conjuracao ficam so na janela de status
    if debuff: return o if set(o) - {'grupo', 'ordem'} else {}
    if MODO['h']: return o if set(o) - {'grupo', 'ordem'} else {}
    ganho = 'resCC' in o or 'invencivel' in o or 'mpTempo' in o or 'fenix' in o or 'hpTempo' in o or any(k.endswith('Vuln') and v[0] == 'mul' and v[1] < 1 for k, v in o.items()) or any(k not in ('accCombat', 'rEvas', 'mAtkSpd', 'grupo', 'ordem', 'parado', 'quebraDano') and not k.endswith('Vuln') and isinstance(v[1], (int, float)) and ((v[0] == 'mul' and v[1] > 1) or (v[0] == 'add' and v[1] > 0)) for k, v in o.items())
    return o if ganho else {}
ST_NOVOS = {'reflectSkillPhysic', 'reflectSkillMagic', 'reflectDam', 'vengeancePdam', 'bowWpnVuln', 'atkCountMax', 'maxCp', 'gainHp', 'regHp', 'regCp', 'fenix', 'hpTempo'}
ST_PASSIVA = {'pAtk', 'pDef', 'mAtk', 'mDef', 'maxHp', 'maxMp', 'regHp', 'regMp', 'rEvas', 'accCombat', 'rCrit', 'cAtk', 'pAtkSpd', 'runSpd', 'mAtkSpd', 'atkCountMax', 'mReuse', 'pReuse'}
def stats_passiva(sk, nivel):      # [05/12/2026] passiva do aCis -> [[stat, op, valor, armas|None, hp%|None]] (Weapon Mastery tem mul E add no P.Atk); arma/armadura pelo <using kind>, vida pelo <player hp>
    o = []
    for op, stt, v, resto in re.findall(r'<(mul|add|sub) stat="([^"]+)" val="([^"]+)"\s*(?:/>|>(.*?)</(?:mul|add|sub)>)', sk['corpo'], re.S):
        if stt not in ST_PASSIVA: continue
        if re.search(r'<(not|or)>', resto or ''): continue      # condicao composta: fica de fora (nao chuta)
        try: x = _valor(sk, v, nivel)
        except (ValueError, TypeError): continue
        if x is None: continue
        if op == 'sub': op, x = 'add', -x
        k = re.findall(r'<using kind="([^"]+)"', resto or ''); h = re.search(r'<player hp="(\d+)"', resto or '')
        o.append([stt, op, x, (','.join(k)).split(',') if k else None, int(h.group(1)) if h else None])
    return o
def passivas(A):      # todas as passivas da arvore da classe (a janela de skills mostra todas; o servidor soma as que tem status)
    L = []
    for sid in sorted(A, key=lambda i: (min(A[i].values()), i)):
        sk = SK.get(sid)
        if not sk or sk['set'].get('operateType') != 'OP_PASSIVE': continue
        niv = A[sid]; L.append({'id': sid, 'name': sk['nome'], 'iconPng': 'skill%d' % sid, 'desc': DESC_L2.get(sid) or sk['nome'], 'unlock': min(niv.values()),
                                'niveis': [[niv[l], l, stats_passiva(sk, l)] for l in sorted(niv)]})
    return L
def cargas(sk, l2, niv):      # [04/12/2026] cargas da espada do aCis (CreatureCast): com maxCharges a skill SOMA numCharges ate o maximo; sem, GASTA numCharges
    st = sk['set']; nc = int(val(sk, 'numCharges') or 0)
    if st.get('maxCharges'): l2['ganha'] = nc or 1; l2['maxCargas'] = [[niv[l], int(val(sk, 'maxCharges', l))] for l in sorted(niv)]
    elif nc: l2['gasta'] = nc
    m = re.search(r'<cond[^>]*>\s*<player Charges="([^"]+)"', sk['corpo'])      # requisito (<not> = condicao de 'nao estar cheio', ja coberta pelo maximo)
    if m: v = m.group(1); l2['exige'] = nc if v.startswith('#') else int(v)      # '#numCharges' = o que gasta; Sonic Storm pede 2 e nao gasta
    if st.get('weaponsAllowed'): l2['armas'] = st['weaponsAllowed'].split(',')
def arvore(arq, classes, cap=None):      # arq pode ser varios arquivos separados por virgula (fighter base = todas as racas); cap = nivel maximo das skills (padrao CAP; humanos 04/12: 75 na 2a profissao, 80 na 3a)
    cap = cap or CAP; t = ''.join(open(os.path.join(ACIS, 'classes', q + '.xml'), encoding='utf8').read() for q in arq.split(',')); A = {}
    for nome, corpo in re.findall(r'<class><!-- (.*?) -->(.*?)</class>', t, re.S):
        if nome in classes:
            for i, l, ml in re.findall(r'skill id="(\d+)" lvl="(\d+)"[^>]*minLvl="(\d+)"', corpo):
                if int(ml) <= cap: A.setdefault(int(i), {})[int(l)] = int(ml)
    return A

def alvo1(sk): return sk['set'].get('target') in ('TARGET_ONE', 'TARGET_UNDEAD')
def skill(A, sid, nome_pose, kind, extra):
    sk = SK[sid]; niv = A.get(sid) or {1: 1}; top = max(niv)
    tabela = [[niv[l], round(val(sk, 'power', l) or 0)] for l in sorted(niv)]
    cr, rr, reuse = val(sk, 'castRange', top), val(sk, 'skillRadius', top), val(sk, 'reuseDelay', top)
    s = {'name': sk['nome'], 'pose': nome_pose, 'cd': {1216: 5.0, 56: 12.0}[sid] if sid in (1216, 56) else round((reuse or 3000) / 1000, 2), 'dmg': 0, 'dur': 0.28, 'range': round((cr or 150) * K, 1) if cr and cr > 0 else 6,
         'half': 0.3, 'ifr': 0, 'intr': 1, 'hitk': 0.5, 'css': extra.pop('css', '#9fd0ff'), 'iconPng': 'skill%d' % sid,
         'l2': {'id': sid, 'tipo': sk['set'].get('skillType'), 'alvo': sk['set'].get('target'), 'castRange': cr, 'skillRadius': rr, 'reuse': reuse, 'minLvl': min(niv.values()), 'niveis': tabela}, 'unlock': 1}
    tipo = sk['set'].get('skillType')
    cargas(sk, s['l2'], niv)
    mhp = re.search(r'<cond[^>]*>\s*<player hp="(\d+)"', sk['corpo'])
    if mhp: s['l2']['hpAte'] = int(mhp.group(1))
    if sk['set'].get('hpConsume'): s['l2']['hpCusto'] = int(val(sk, 'hpConsume', top) or 0)      # [05/12/2026] Touch of Life / Touch of Death: paga com a propria vida (hpConsume do aCis)      # [05/12/2026] Revival (5%), Angelic Icon (30%): so sai com a vida ate essa % (ConditionPlayerHp do aCis)
    if tipo in ('MDAM', 'DRAIN', 'PDAM', 'BLOW', 'CHARGEDAM', 'DEATHLINK') and kind in ('proj', 'area', 'cone', 'aura', 'melee'): s['niveis'] = tabela; s['dmg'] = tabela[-1][1]
    if tipo == 'POISON' and 'dmg' in sk['tab'] and kind == 'area':      # veneno do L2: dano por tick (DamOverTime, 10 x a cada 3 s); aqui os ticks da area levam o valor de cada tick do L2 (o resto do veneno de 30 s fica para quando houver dano continuo)
        nt = len(extra.get('ticks') or [0]); tabela = [[niv[l], int(float(sk['tab']['dmg'][min(l, len(sk['tab']['dmg'])) - 1])) * nt] for l in sorted(niv)]; s['niveis'] = tabela; s['dmg'] = tabela[-1][1]; s['l2']['niveis'] = tabela
    if tipo in ('POISON', 'BLEED', 'DOT', 'MDOT') and kind == 'area' and (MODO['h'] or 'dmg' not in sk['tab']):      # [humanos 05/12] dano continuo do aCis (DamOverTime val x count a cada time s) nos ticks da area
        m_ = re.search(r'<effect ([^>]*?name="(?:DamOverTime|ManaDamOverTime)"[^>]*?)/?>', sk['corpo'])
        if m_:
            g = dict(re.findall(r'(\w+)="([^"]+)"', m_.group(1))); nt = max(1, min(int(g.get('count', 1)), 10)); tm = int(float(g.get('time', 3)))
            extra['ticks'] = [i * tm for i in range(nt)]
            tabela = [[niv[l], int(round((_valor(sk, g.get('val', '0'), l) or 0) * nt))] for l in sorted(niv)]; s['niveis'] = tabela; s['dmg'] = tabela[-1][1]; s['l2']['niveis'] = tabela
    if kind == 'proj': s['proj'] = {'speed': extra.pop('speed', 16), 'width': extra.pop('width', 1.1), 'pierce': False, 'visual': extra.pop('visual'), 'escala': extra.pop('escala', 1.1)}
    if kind == 'proj' and extra.pop('flecha', None): s['proj']['flecha'] = True
    elif kind == 'area':
        raio = round((rr or 150) * K, 1); s.update({'half': 3.14, 'mira': True, 'mira_min': 3, 'mira_max': s['range'], 'raio': [raio], 'area': {'delay': extra.pop('delay', 0.6), 'raio': raio}})
        if 'ticks' in extra: s['area']['ticks'] = extra.pop('ticks'); s['area']['peso'] = [1] * len(s['area']['ticks'])
        if tipo in ('POISON', 'BLEED', 'DOT', 'MDOT'):      # [24/12/2026] dano continuo (DamOverTime do aCis): gruda em quem estava na marca; TARGET_ONE = um alvo so
            if tipo == 'POISON': s['area'].update({'solo': True, 'dura': 4, 'cada': 0.5})      # veneno fica no chao (ideia do Icaro); 24/12: mesmo dano total do L2 em 8 s, uma batida a cada 0,5 s
            else:
                s['area']['gruda'] = True
                if sk['set'].get('target') == 'TARGET_ONE': s['area']['um'] = True
    elif kind == 'cone':
        s['half'] = 0.7
        if (cr or 0) <= 200 and rr: s['range'] = round(rr * K, 1)      # golpe em area a frente (Sonic Buster: TARGET_AREA com castRange 40 = raio em volta do alvo colado)
    elif kind == 'carga': s['suporte'] = {'tipo': 'carga'}      # Sonic Focus: so carrega a espada (o servidor soma e manda o numero)
    elif kind == 'travada': s['pronta'] = False; s['motivo'] = extra.pop('motivo', '')      # skill do L2 cuja mecanica ainda nao existe aqui: aparece no livro, travada (dono 29/11/2026)
    elif kind == 'melee': s['range'] = extra.pop('alcance', 3.6); s['half'] = extra.pop('abertura', 0.9); s['dur'] = 0.3
    elif kind == 'aura': s['half'] = 3.14; s['range'] = round((rr or extra.pop('rr', 200)) * K, 1); extra.pop('rr', None)
    elif kind == 'confunde':      # [24/12/2026] Confusion / Curse Discord: o mob da mira bate nos outros em volta (troca de alvo a cada `time` s); Confusion tambem pega jogador (2 s sem controle, regra DN)
        cnt, tm = int((re.search(r'count="(\d+)"', sk['corpo']) or [0, 1])[1]), int(sk['efeitos'][0][1]); disc = 'ConfuseMob' in sk['corpo']
        s['suporte'] = {'tipo': 'debuff', 'nome': sk['nome'], 'raio': round((cr or 600) * K, 1), 'dur': cnt * tm, 'st': {'confuso': ['set', 1]}, 'um': True}; s['range'] = s['suporte']['raio']
        if disc: s['suporte']['soMob'] = True
        else: s['suporte']['cc'] = {'e': 'stun', 't': 2}
    elif kind == 'debuff':      # Howl: abaixa os status de quem esta em volta (jogador inimigo e mob), duracao do aCis
        dur = next((int(tm) for nm, tm in sk['efeitos']), 15); st = stats_buff(sk, top, True, True)
        if tipo == 'MUTE': st = {'mudo': ['set', 'fis'], 'grupo': ['set', 'silence_physical']} if 'PhysicalMute' in sk['corpo'] else {'mudo': ['set', 'mag'], 'grupo': ['set', 'silence']}      # Shield Slam: sem skill fisica (PhysicalMute do aCis); [humanos 05/12] Silence: sem magia
        s['suporte'] = {'tipo': 'debuff', 'nome': sk['nome'], 'raio': round((rr or 200) * K, 1), 'dur': dur, 'st': st}; s['range'] = s['suporte']['raio']; s['half'] = 3.14
        s['l2']['stNiveis'] = [[niv[l], st if tipo == 'MUTE' else stats_buff(sk, l, True, True)] for l in sorted(niv)]
        if 'tira' in extra: s['suporte']['tira'] = extra.pop('tira'); s['suporte']['so_tira'] = True      # Warrior Bane / Mage Bane: so tira os buffs de velocidade
        if tipo == 'CANCEL': s['suporte']['cancela'] = int(sk['set'].get('maxNegated') or 5)
        if sk['set'].get('target') == 'TARGET_ONE':      # [05/12/2026] Hamstring, Touch of Death, Shield Slam: so o alvo da mira (cone estreito ate o alcance)
            s['suporte']['um'] = True; s['suporte']['raio'] = round(max(cr or 40, 80) * K, 1) if (cr or 0) > 40 else 3.2; s['range'] = s['suporte']['raio']; s['half'] = 0.6
        if sk['set'].get('maxNegated'): s['suporte']['cancela'] = int(sk['set']['maxNegated'])      # Touch of Death: tira ate 5 buffs do alvo
        if 'so' in extra: s['suporte']['so'] = extra.pop('so')
    elif kind == 'cppct':      # Wrath: tira % do CP de quem esta na frente (so jogador tem CP)
        s['suporte'] = {'tipo': 'cppct', 'pct': tabela[-1][1], 'raio': round(((cr or 40) + (rr or 80)) * K, 1)}; s['range'] = s['suporte']['raio']; s['half'] = 3.14; s['l2']['pctNiveis'] = tabela
    elif kind == 'cura': s['cura'] = tabela[-1][1]; s['suporte'] = {'tipo': 'cura'}; s['l2']['curaNiveis'] = tabela
    elif kind == 'curagrupo': s['cura'] = tabela[-1][1]; s['suporte'] = {'tipo': 'curagrupo', 'raio': round((rr or 1000) * K, 1)}; s['range'] = s['suporte']['raio']; s['l2']['curaNiveis'] = tabela
    alvoL2 = sk['set'].get('target', '')      # quem a skill atinge vem do L2 (regra do dono): TARGET_PARTY = grupo em volta de quem lanca; TARGET_ONE = um alvo (mira ou voce)
    if kind == 'cura' and alvoL2 == 'TARGET_PARTY': kind = 'curagrupo'; s['cura'] = tabela[-1][1]; s['suporte'] = {'tipo': 'curagrupo', 'raio': round((rr or 1000) * K, 1)}; s['range'] = s['suporte']['raio']; s['l2']['curaNiveis'] = tabela
    if kind == 'curagrupo': assert alvoL2 == 'TARGET_PARTY', (sid, alvoL2)
    if kind == 'cura': assert alvoL2 in ('TARGET_ONE', 'TARGET_SELF'), (sid, alvoL2)
    if kind == 'cura' and alvoL2 == 'TARGET_SELF': s['suporte']['alvo'] = 'eu'      # Divine Heal, Elemental Heal: so em si
    elif kind == 'buff':
        dur = next((int(tm) for nm, tm in sk['efeitos']), 1200); s['l2']['durBuff'] = dur      # Buff, ImobileBuff...      # o aCis do 300x tem 10800 s (personalizado); o Interlude original e 1200 s (20 min)
        alvo = 'grupo' if sk['set'].get('target') in ('TARGET_PARTY', 'TARGET_PARTY_MEMBER') else ('eu' if sk['set'].get('target') == 'TARGET_SELF' else 'um')
        if 'atk' not in extra: extra['atk'] = max(bonus(sk, 'pAtk', top), bonus(sk, 'mAtk', top))
        if 'def' not in extra: extra['def'] = max(bonus(sk, 'pDef', top), bonus(sk, 'mDef', top))
        if not extra['def']:      # buff que SOMA defesa (Ultimate Defense: +1800 P.Def): proporcao sobre a defesa de um tank no Nv 40 do L2 (~450)
            m_ = re.search(r'<add stat="pDef" val="([^"]+)"', sk['corpo'])
            if m_: v_ = m_.group(1); v_ = sk['tab'][v_[1:]][min(top, len(sk['tab'][v_[1:]])) - 1] if v_.startswith('#') else v_; extra['def'] = round(float(v_) / 450, 2)
        s['suporte'] = {'tipo': 'buffl2', 'nome': sk['nome'], 'alvo': alvo, 'raio': round((rr or 1000) * K, 1), 'dur': min(dur, 1200), 'atk': extra.pop('atk', 0), 'def': extra.pop('def', 0)}
        st = stats_buff(sk, top, False, True)
        if st: s['suporte']['st'] = st; s['l2']['stNiveis'] = [[niv[l], stats_buff(sk, l, False, True)] for l in sorted(niv)]      # o servidor pega o do nivel do personagem
        if st: s['suporte']['atk'] = 0; s['suporte']['def'] = 0      # [05/12/2026] com os status do aCis o buff entra na formula do L2; o atalho da Prece (+X% de dano / /X de dano recebido) fica so nas classes antigas
        if s['suporte']['alvo'] == 'um': s['range'] = round((cr or 400) * K, 1)
    elif kind == 'provoca':      # Aggression / Aura of Hate do L2: os mobs perto passam a atacar o tank (o servidor manda: Mundo.taunt)
        raio = round(((rr or 0) or (cr or 200)) * K, 1); s['suporte'] = {'tipo': 'provoca', 'raio': max(4, raio)}; s['range'] = s['suporte']['raio']; s['half'] = 3.14
        if sk['set'].get('target') == 'TARGET_ONE': s['suporte']['um'] = True      # Aggression: so o mob da mira (TARGET_ONE do L2)
        if tipo == 'AGGDEBUFF':      # [05/12/2026] Vengeance: provoca em volta + o tank fica parado com P.Def/M.Def enormes (ImobileBuff self do aCis)
            st = stats_buff(sk, top); dur = next((int(tm) for nm, tm in sk['efeitos']), 30)
            if st: s['suporte']['eu'] = {'st': st, 'dur': dur, 'nome': sk['nome']}
    elif kind == 'curapct':
        s['suporte'] = {'tipo': 'curapct', 'pct': tabela[-1][1]}; s['l2']['pctNiveis'] = tabela      # Battle Roar: cura % da vida (HEAL_PERCENT do aCis)
        if sk['set'].get('target') in ('TARGET_PARTY', 'TARGET_PARTY_MEMBER') and MODO['h']: s['suporte']['alvo'] = 'grupo'; s['suporte']['raio'] = round((rr or 1000) * K, 1)      # [humanos 05/12] Benediction / Body of Avatar
        if sk['set'].get('target') == 'TARGET_ONE':      # [05/12/2026] Touch of Life: cura o aliado da mira (ou voce) + cura continua e +cura recebida (HealOverTime do aCis)
            s['suporte']['alvo'] = 'um'; s['range'] = 6; st = stats_buff(sk, top); dur = next((int(tm) * int((re.search(r'count="(\d+)"', sk['corpo']) or [0, 1])[1]) for nm, tm in sk['efeitos']), 120)
            if st: s['suporte']['st'] = st; s['suporte']['dur'] = dur; s['suporte']['nome'] = sk['nome']
    elif kind == 'negar':      # Remedy: tira sangramento (NEGATE do aCis); [humanos 05/12] Cure Poison / Purify / Escape Shackle
        s['suporte'] = {'tipo': 'negar', 'grupos': extra.pop('grupos')}
        if sk['set'].get('target') == 'TARGET_ONE': s['suporte']['alvo'] = 'um'
        if extra.pop('solta', False): s['suporte']['solta'] = True
    elif kind == 'corpo':      # Life Scavenge: suga vida de um mob morto perto (DRAIN em TARGET_CORPSE_MOB do aCis)
        tb = sk['tab'].get('HPget') or sk['tab'].get('drain') or ['0']; tabela = [[niv[l], int(float(tb[min(l, len(tb)) - 1]))] for l in sorted(niv)]
        s['suporte'] = {'tipo': 'corpo', 'raio': round((cr or 400) * K, 1)}; s['l2']['curaNiveis'] = tabela; s['range'] = s['suporte']['raio']
    elif kind == 'cpcura': s['suporte'] = {'tipo': 'cpcura', 'cp': int(float(sk['set'].get('power', 0)))}      # Braveheart: devolve CP (COMBATPOINTHEAL)
    elif kind == 'recarga':      # [elfos 05/12] MANARECHARGE do aCis (ManaHeal): MP = poder do nivel x RECHARGE_MP_RATE de quem recebe; Recharge = aliado da mira (nao em si), Mass Recharge = grupo no raio
        s['l2']['mpNiveis'] = tabela; grupo = sk['set'].get('target') == 'TARGET_PARTY'
        s['suporte'] = {'tipo': 'recarga', 'alvo': 'grupo' if grupo else 'um', 'raio': round(((rr if grupo else cr) or 400) * K, 1)}; s['range'] = s['suporte']['raio']
    elif kind == 'forca':      # Battle Force: o Duelist da forca a um membro do grupo (efeito 5104 do aCis: P.Atk x1,10 por 15 s, sobe ate 3)
        e = SK[int(sk['set']['triggeredId'])]; s['suporte'] = {'tipo': 'forca', 'nome': e['nome'], 'st': stats_buff(e, 1), 'dur': 15, 'max': 3, 'raio': round((cr or 400) * K, 1)}; s['range'] = s['suporte']['raio']
    elif kind == 'simbolo':      # Symbols do 3o: marca no chao por 2 min; a cada 5 s quem e do grupo dentro do raio ganha o efeito (Signet do aCis)
        e = SK[int(sk['set']['effectId'])]; m_ = re.search(r'count="(\d+)"[^>]*time="(\d+)"', sk['corpo'])
        s['suporte'] = {'tipo': 'simbolo', 'nome': e['nome'], 'st': stats_buff(e, 1), 'raio': round((rr or 180) * K, 1), 'tick': int(m_.group(2)) if m_ else 5, 'n': int(m_.group(1)) if m_ else 24}
        s['range'] = s['suporte']['raio']; s['half'] = 3.14
    elif kind == 'revive': s['suporte'] = {'tipo': 'revive', 'vida': 0.3, 'canal': 2, 'imune': 2}; s['cd'] = min(s['cd'], 120)
    # [humanos 05/12/2026] mecanicas do aCis que faltavam (servidor/server.js -> suporteSkill)
    elif kind == 'mpdano': s['suporte'] = {'tipo': 'mpdano', 'um': alvo1(sk), 'raio': round(((rr or 0) or (cr or 600)) * K, 1)}; s['range'] = s['suporte']['raio']; s['half'] = 0.6 if alvo1(sk) else 3.14
    elif kind == 'mpcura': s['suporte'] = {'tipo': 'mpcura'}
    elif kind == 'volta': s['suporte'] = {'tipo': 'volta'}
    elif kind == 'calma': s['suporte'] = {'tipo': 'calma', 'um': alvo1(sk), 'tudo': not alvo1(sk), 'raio': round(((rr or 0) or (cr or 600)) * K, 1)}; s['range'] = s['suporte']['raio']; s['half'] = 0.7 if alvo1(sk) else 3.14
    elif kind == 'limpa': s['suporte'] = {'tipo': 'limpa', 'alvo': 'grupo' if sk['set'].get('target') in ('TARGET_PARTY', 'TARGET_AURA', 'TARGET_AREA') else 'um', 'raio': round((rr or 1000) * K, 1)}
    elif kind == 'equilibra': s['suporte'] = {'tipo': 'equilibra', 'raio': round((rr or 1000) * K, 1)}
    elif kind == 'chama': s['suporte'] = {'tipo': 'chama'}; s['range'] = 40
    elif kind == 'invoca':      # [pets 05/12/2026] Summon do aCis: servitor (npcIds por nivel da skill) ou cubic (isCubic: chance/delay/power)
        st_ = sk['set']; vida = int(float(st_.get('summonTotalLifeTime') or 1200000)) // 1000
        if st_.get('isCubic') == 'true': s['suporte'] = {'tipo': 'cubo', 'cid': int(st_.get('npcId') or 1), 'chance': int(st_.get('activationchance') or 30), 'delay': int(st_.get('activationtime') or 10), 'vida': vida, 'poder': tabela, 'grupo': st_.get('target') == 'TARGET_PARTY', 'raio': round((rr or 1000) * K, 1)}
        else:
            ids = sk['tab'].get('npcIds') or [st_.get('npcId')]
            s['suporte'] = {'tipo': 'invoca', 'vida': vida, 'npcs': [[niv[l], int(ids[min(l, len(ids)) - 1])] for l in sorted(niv)], 'corpo': st_.get('target') == 'TARGET_CORPSE_MOB', 'raio': round(max(cr or 400, 400) * K, 1)}
        s['range'] = 6
    elif kind in ('petcura', 'petmp', 'petlimpa'): s['suporte'] = {'tipo': 'pet', 'k': kind[3:], 'tab': tabela}; s['range'] = round((cr or 600) * K, 1)      # Servitor Heal / Recharge / Blessing
    elif kind == 'petbuff':      # Servitor Haste, Shields, Empowerment, Warrior/Final Servitor: buff do aCis no pet
        dur = next((int(tm) for nm, tm in sk['efeitos']), 1200)
        s['suporte'] = {'tipo': 'pet', 'k': 'buff', 'nome': sk['nome'], 'dur': min(dur, 1200), 'stn': [[niv[l], stats_buff(sk, l, False, True)] for l in sorted(niv)]}; s['range'] = round((cr or 600) * K, 1)
    elif kind in ('apaga', 'trai'):      # Erase: some com o pet inimigo da mira; Betray: o pet inimigo ataca o dono (chance = power do aCis)
        s['suporte'] = {'tipo': kind, 'chance': int(float(sk['set'].get('power') or 50)), 'raio': round((cr or 600) * K, 1), 'dur': next((int(tm) for nm, tm in sk['efeitos']), 30)}; s['range'] = s['suporte']['raio']; s['half'] = 0.6
    elif kind == 'petdebuff':      # Mass Gloom / Mass Surrender to Fire: debuff nos pets inimigos em volta do ponto mirado
        dur = next((int(tm) for nm, tm in sk['efeitos']), 120)
        s['suporte'] = {'tipo': 'petdebuff', 'nome': sk['nome'], 'dur': dur, 'chance': int(float(sk['set'].get('power') or 80)), 'raio': round((rr or 200) * K, 1), 'alc': round((cr or 900) * K, 1), 'stn': [[niv[l], stats_buff(sk, l, True, True)] for l in sorted(niv)]}; s['range'] = s['suporte']['alc']
    if 'golpe' in extra: s['golpe'] = extra.pop('golpe')
    if tipo in ('PDAM', 'CHARGEDAM') and '<effect name="Stun"' in sk['corpo'] and s.get('dmg'): s['golpe'] = {'e': 'stun', 't': 2}      # Thunder Storm: dano + stun (curto e certo, regra DN: 2 s)
    if 'sono' in extra: s['sono'] = extra.pop('sono'); s['golpe'] = {'e': 'stun', 't': s['sono']}; s['dmg'] = 5
    if 'roubo' in extra: s['roubo'] = extra.pop('roubo')
    if 'cc' in extra: s['cc'] = extra.pop('cc'); s['dmg'] = s.get('dmg') or 5      # [05/12/2026] prender (Shackle) / medo (Horror): 2 s certos, regra DN
    if 'so' in extra: s['so'] = extra.pop('so')      # Holy Strike / Banish Undead: so pega morto-vivo; Banish Seraph: so anjo
    if extra.pop('unlockL2', False): s['unlock'] = min(niv.values())      # classe base: libera no nivel real do L2
    s['fx'] = extra.pop('fx', 'conjura'); s['cores'] = extra.pop('cores', None) or 'aura'
    s['som'] = extra.pop('som'); s['desc'] = extra.pop('desc'); poeFx(s, sid)
    assert not extra, (sid, extra)
    if sid in DESC_L2: s['desc'] = DESC_L2[sid]      # dizeres originais do L2 (skillname-e.dat) + como mira aqui
    return s

# efeitos NATIVOS (lineageeffect.u): ca = conjuracao no personagem, fl = o que voa, ta = no alvo. O skillgrp do cliente liga a skill ao efeito
# (ex.: Frost Bolt usa o efeito do Ice Bolt, Energy Bolt o do Aura Burn). Exportados por tools/classes_l2/exportar_fx_l2.py -> data/fx_l2.json
FXL2 = {1235: {'ca': ['el_hydro_blast_ca'], 'ta': ['el_hydro_blast_ta']}, 1236: {'ca': ['el_ice_bolt_ca'], 'ta': ['el_ice_bolt_ta']}, 1184: {'ca': ['el_ice_bolt_ca'], 'ta': ['el_ice_bolt_ta']},
        1175: {'ca': ['el_aqua_swirl_ca'], 'fl': ['el_aqua_swirl_fl', 'el_aqua_swirl_pr'], 'ta': ['el_aqua_swirl_ta']}, 1181: {'ca': ['el_flame_strike_ca'], 'ta': ['el_flame_strike_ta']},
        1231: {'ta': ['el_aura_flare_ta']}, 1172: {'ca': ['el_aura_burn_ca'], 'ta': ['el_aura_burn_ta']}, 1274: {'ca': ['el_aura_burn_ca'], 'ta': ['el_aura_burn_ta']}, 1069: {'ta': ['su_sleep_ta']},
        1239: {'fl': ['el_hurricane_fl', 'el_hurricane_pr'], 'ta': ['el_hurricane_ta']}, 1178: {'ca': ['el_twister_ca'], 'fl': ['el_twister_fl', 'el_twister_pr'], 'ta': ['el_twister_ta']},
        1177: {'ca': ['el_wind_strike_ca'], 'fl': ['el_wind_strike_fl', 'el_wind_strike_pr'], 'ta': ['el_wind_strike_ta']}, 1167: {'ta': ['bl_poison_cloud_ta']},
        1217: {'ca': ['wh_sec_heal_ca'], 'ta': ['wh_greater_heal_ta']}, 1218: {'ca': ['wh_third_heal_ca'], 'ta': ['wh_greater_heal_ta']}, 1219: {'ca': ['wh_third_heal_ca'], 'ta': ['wh_greater_heal_ta']},
        1011: {'ca': ['wh_heal_ca'], 'ta': ['wh_heal_ta']}, 1015: {'ca': ['wh_heal_ca'], 'ta': ['wh_heal_ta']}, 1027: {'ca': ['wh_heal_ca'], 'ta': ['wh_heal_ta']},
        1040: {'ta': ['wh_shield_ta']}, 92: {'ca': ['at_shield_stun_ca'], 'ta': ['at_shield_stun_ta']}, 28: {'ca': ['ph_hate_ca'], 'ta': ['ph_hate_ta']}, 18: {'ca': ['ph_hate_ca'], 'ta': ['ph_hate_ta']}, 82: {'ca': ['mo_majesty_ca'], 'ta': ['mo_majesty_ta']},
        110: {'ca': ['mo_ultimate_defence_ca'], 'ta': ['mo_ultimate_defence_ta']}, 45: {'ca': ['wh_heal_ca'], 'ta': ['wh_heal_ta']}, 58: {'ca': ['wh_sec_heal_ca'], 'ta': ['wh_greater_heal_ta']},      # Elemental Heal: o skillgrp aponta para o efeito do Greater Heal (skill.wh.1217)
        262: {'ca': ['wh_sec_heal_ca'], 'ta': ['wh_greater_heal_ta']},
        112: {'ca': ['mo_war_cry_ca'], 'ta': ['mo_war_cry_ta']}, 91: {'ca': ['mo_war_cry_ca'], 'ta': ['mo_war_cry_ta']}, 77: {'ca': ['mo_war_cry_ca'], 'ta': ['mo_war_cry_ta']}, 223: {'ca': ['at_sting_ca', 'at_sting_cs'], 'ta': ['at_sting_ta']}, 1068: {'ta': ['su_might_ta']}, 1016: {'ta': ['wh_resurrection_ta']}, 3: {'ca': ['at_power_strike_cs']}, 16: {'ca': ['at_mortal_blow_ca', 'at_mortal_blow_cs']}}
# [29/11/2026 dono] O MAPA DE VERDADE vem do cliente (skillgrp.dat + animations/skill.usk), lido por tools/classes_l2/mapa_fx_cliente.py:
# ele manda sobre a lista acima (que fica so para as skills sem visual ligado no cliente, ex.: Power Strike e Mortal Blow usam o efeito de mesmo nome).
for _k, _v in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fx_cliente.json'), encoding='utf8')).items():
    FXL2[int(_k)] = {c: _v[c] for c in ('ca', 'fl', 'ta') if _v[c]}
# [24/12/2026] sem visual no skillgrp o cliente escolhe o efeito dentro da engine.dll (mapa_fx_motor.py). Por enquanto so buffs, maldicoes, calma e medo; os golpes e invocacoes seguem como estao.
FXMOTOR = {int(k): {c: v[c] for c in ('ca', 'ta') if v[c]} for k, v in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fx_motor.json'), encoding='utf8')).items()}
def usa_motor(s): return (s.get('suporte') or {}).get('tipo') in ('buffl2', 'debuff', 'calma', 'pet', 'corpo') or bool(s.get('cc')) or (s.get('l2') or {}).get('id') == 1170
def poeFx(s, sid):
    f = FXL2.get(sid) or (FXMOTOR.get(sid) if usa_motor(s) else None)
    if not f: return
    s['fxl2'] = {k: v for k, v in f.items()}
    if s.get('proj') and s['proj'].get('flecha'): pass      # arco: a flecha voa (o L2 tambem mostra a flecha)
    elif s.get('proj') and f.get('fl'): s['proj']['visual'] = 'l2:' + '+'.join(f['fl']) + '|' + '+'.join(f.get('ta', [])) + '|' + s['proj']['visual']
    elif s.get('proj') and f.get('ta'): s['proj']['visual'] = 'l2:|' + '+'.join(f['ta']) + '|'; s['proj']['speed'] = 120      # o L2 nao tem nada voando (a magia acerta na hora): so o efeito no alvo, sem esfera inventada e sem projetil invisivel lento [02/12/2026]
    if s.get('suporte') and f.get('ta'): s['suporte']['fx'] = f['ta'][0]
def sons(lista):     # som -> { "<som>_swing": [[arquivo, ganho, taxa, atraso]], "_hit": ..., "_boom": ... }
    o = {}
    for som, sw, hit, boom in lista:
        if sw: o[som + '_swing'] = [[sw, .6, 1.1]]
        if hit: o[som + '_hit'] = [[hit, .7, 1]]
        if boom: o[som + '_boom'] = [[boom, .8, 1]]
    return o

# ---- conversao AUTOMATICA de uma skill do L2 pelo tipo e alvo do aCis (dono 29/11/2026: todas as skills, igual ao L2; o que ainda nao existe aqui fica travado) ----
SOM_AUTO = [('au_mag', 'wind_strike_cast', 'wind_strike_explotion', None), ('au_cura', 'heal_cast', 'heal_shot', None), ('au_buff', 'shield_cast', 'shield_shot', None),
            ('au_golpe', 'power_strike_cast', 'power_strike_shot', None), ('au_dreno', 'drain_energy_cast', 'drain_energy_shot', None)]
FINAIS = {'spellsinger', 'spellhowler', 'bishop', 'paladin', 'darkavenger', 'templeknight', 'shillienknight'}
FORA = {1320, 1321, 1322}      # craft (Dwarven/Common Craft): sem sentido aqui
def ativa(sid):
    sk = SK.get(sid); return bool(sk) and sid not in FORA and sk['set'].get('operateType') == 'OP_ACTIVE'
VAMPIRO = {1147, 1234}      # Vampiric Touch/Claw: morceguinhos (dono 02/12/2026: 'uns morcegos pequenos minimalescos' no lugar das chamas vermelhas)
def auto(sid):
    sk = SK[sid]; st = sk['set']; tp = st.get('skillType'); alvo = st.get('target'); cr = val(sk, 'castRange', 1) or 0; f = FXL2.get(sid) or {}
    voa = bool(f.get('fl')); desc = DESC_L2.get(sid) or sk['nome']
    def trava(m): return 'travada', {'som': 'au_mag', 'desc': desc, 'motivo': m}
    arco = 'BOW' in (st.get('weaponsAllowed') or '') and 'SWORD' not in (st.get('weaponsAllowed') or '')
    if arco and not MODO['h']: return trava('arco')
    if arco and tp in ('PDAM', 'CHARGEDAM') and alvo == 'TARGET_ONE': return 'proj', {'visual': 'flecha', 'flecha': True, 'speed': 32, 'width': 0.7, 'fx': 'golpe', 'golpe': {'e': 'leve'}, 'som': 'au_golpe', 'desc': desc}      # [humanos 05/12] arco: flecha de verdade na mira, gasta flecha (servidor)
    if arco and tp in ('PDAM', 'CHARGEDAM') and alvo in ('TARGET_AREA', 'TARGET_AURA'): return 'area', {'fx': 'golpe', 'cores': 'fogo', 'som': 'au_golpe', 'desc': desc}      # Burst Shot: chuva no ponto mirado
    if tp in ('PDAM', 'BLOW', 'CHARGEDAM', 'FATAL') and alvo == 'TARGET_ONE' and 0 < cr <= 200: return 'melee', {'fx': 'golpe', 'golpe': {'e': 'leve'}, 'som': 'au_golpe', 'desc': desc}
    if tp == 'STUN' and alvo == 'TARGET_ONE' and 0 < cr <= 200: return 'melee', {'fx': 'golpe', 'sono': 2, 'som': 'au_golpe', 'desc': desc}
    if tp in ('MDAM', 'DRAIN', 'PDAM', 'CHARGEDAM') and alvo == 'TARGET_ONE':
        ex = {'visual': ('morcegos' if sid in VAMPIRO else 'sangue') if tp == 'DRAIN' else 'energy_bolt', 'speed': 22 if sid in VAMPIRO else 16 if voa else 120, 'golpe': {'e': 'leve'}, 'som': 'au_dreno' if tp == 'DRAIN' else 'au_mag', 'desc': desc}      # sem nada voando no L2: acerto na hora (120 m/s)
        if tp == 'DRAIN': ex['roubo'] = float(st.get('absorbPart', 0.4)); ex['cores'] = 'sangue'
        return 'proj', ex
    if tp in ('PDAM', 'CHARGEDAM') and alvo in ('TARGET_AREA', 'TARGET_AURA', 'TARGET_FRONT_AREA') and cr <= 200:      # golpe em area colado: Wild Sweep gira em volta, Sonic Buster corta a frente
        return ('aura' if 'Sweep' in sk['nome'] or alvo == 'TARGET_AURA' else 'cone'), {'fx': 'golpe', 'golpe': {'e': 'leve'}, 'som': 'au_golpe', 'desc': desc}
    if tp in ('MDAM', 'PDAM', 'CHARGEDAM') and alvo == 'TARGET_AREA': return 'area', {'som': 'au_golpe' if tp != 'MDAM' else 'au_mag', 'desc': desc}
    if tp == 'MDAM' and alvo == 'TARGET_AURA': return 'aura', {'som': 'au_mag', 'desc': desc}
    if tp == 'SLEEP' and alvo == 'TARGET_ONE': return 'proj', {'visual': 'sono', 'speed': 16 if voa else 120, 'sono': 2, 'cores': 'aura', 'som': 'au_mag', 'desc': desc}
    if tp == 'HEAL' and alvo in ('TARGET_ONE', 'TARGET_SELF', 'TARGET_PARTY'): return 'cura', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc}
    if tp == 'STUN' and alvo == 'TARGET_AURA': return 'aura', {'fx': 'golpe', 'sono': 2, 'rr': 150, 'som': 'au_golpe', 'desc': desc}      # Shock Stomp: atordoa quem esta em volta
    if tp == 'DEBUFF' and alvo == 'TARGET_AURA' and stats_buff(sk, 1, True): return 'debuff', {'fx': 'conjura', 'cores': 'fogo', 'som': 'au_mag', 'desc': desc}
    if tp == 'CPDAMPERCENT': return 'cppct', {'fx': 'golpe', 'som': 'au_golpe', 'desc': desc}
    # [05/12/2026] Paladin / Dark Avenger / Duelist / Dreadnought ate o 80: controle, debuff no alvo, refletir, corpo, simbolos
    # (so as skills dessas linhas; as mesmas mecanicas liberam magos e outras classes quando o dono pedir)
    if not novo_id(sid): return auto_antigo(sid, sk, st, tp, alvo, cr, voa, desc, trava)
    if MODO['h']:
        r = auto_humanos(sid, sk, st, tp, alvo, cr, voa, desc, trava)
        if r: return r
    SO = {'TARGET_UNDEAD': 'undead', 'TARGET_AURA_UNDEAD': 'undead'}.get(alvo) or ('angel' if sid == 450 else None)
    def com_so(ex): return dict(ex, so=SO) if SO else ex
    if tp == 'CONFUSION' and alvo == 'TARGET_ONE': return 'confunde', {'fx': 'conjura', 'cores': 'sombra', 'som': 'au_mag', 'desc': desc}
    if tp in ('ROOT', 'FEAR') and alvo in ('TARGET_ONE', 'TARGET_UNDEAD') and (sid == 450 or (alvo == 'TARGET_ONE')):
        return 'proj', com_so({'visual': 'sono', 'speed': 16 if voa else 120, 'cc': {'e': 'prende' if tp == 'ROOT' else 'medo', 't': 2}, 'cores': 'aura', 'som': 'au_mag', 'desc': desc})
    if tp in ('ROOT', 'FEAR') and alvo in ('TARGET_AURA', 'TARGET_UNDEAD', 'TARGET_AURA_UNDEAD'):      # Mass Shackling / Banish Undead: em volta
        return 'aura', com_so({'fx': 'conjura', 'cc': {'e': 'prende' if tp == 'ROOT' else 'medo', 't': 2}, 'rr': 150, 'som': 'au_mag', 'desc': desc})
    if tp == 'MDAM' and alvo == 'TARGET_UNDEAD': return 'proj', {'visual': 'energy_bolt', 'speed': 16 if voa else 120, 'golpe': {'e': 'leve'}, 'so': 'undead', 'som': 'au_mag', 'desc': desc}
    if tp == 'DEBUFF' and alvo == 'TARGET_AURA_UNDEAD' and stats_buff(sk, 1, True): return 'debuff', {'fx': 'conjura', 'cores': 'cura', 'so': 'undead', 'som': 'au_mag', 'desc': desc}
    if tp in ('DEBUFF', 'MUTE') and alvo == 'TARGET_ONE' and (tp == 'MUTE' or stats_buff(sk, 1, True)): return 'debuff', {'fx': 'golpe' if (cr or 0) <= 40 else 'conjura', 'cores': 'fogo', 'som': 'au_golpe' if (cr or 0) <= 40 else 'au_mag', 'desc': desc}
    if tp == 'AGGDEBUFF': return 'provoca', {'fx': 'conjura', 'cores': 'fogo', 'som': 'au_buff', 'desc': desc}
    if tp == 'HEAL_PERCENT' and alvo == 'TARGET_ONE': return 'curapct', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc}
    if tp == 'NEGATE' and 'BLEED' in (st.get('negateStats') or ''): return 'negar', {'fx': 'conjura', 'cores': 'cura', 'grupos': ['bleed'], 'som': 'au_cura', 'desc': desc}
    if tp == 'DRAIN' and alvo == 'TARGET_CORPSE_MOB': return 'corpo', {'fx': 'conjura', 'cores': 'sangue', 'som': 'au_dreno', 'desc': desc}
    if tp == 'POISON' and alvo == 'TARGET_AREA_CORPSE_MOB': return 'area', {'ticks': [i * 3 for i in range(10)], 'cores': 'ventoverde', 'som': 'au_mag', 'desc': desc}      # Corpse Plague: nuvem de veneno 10 x a cada 3 s no ponto mirado
    if tp == 'COMBATPOINTHEAL': return 'cpcura', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if tp == 'MANARECHARGE' and alvo in ('TARGET_ONE', 'TARGET_PARTY'): return 'recarga', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_cura', 'desc': desc}      # [elfos 05/12] Recharge / Mass Recharge: devolve MP ao aliado (nunca a si, como no L2) ou ao grupo
    if tp == 'FUSION': return 'forca', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if tp == 'SIGNET': return 'simbolo', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if tp == 'BUFF' and st.get('maxCharges') and 'Buff' not in sk['corpo']: return 'carga', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if alvo in ('TARGET_PET', 'TARGET_SUMMON', 'TARGET_OWNER_PET'): return trava('pet')      # servitor/pet ainda nao existe aqui
    if tp in ('BUFF', 'REFLECT') and stats_buff(sk, 1): return 'buff', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if tp == 'HEAL_PERCENT' and alvo == 'TARGET_SELF': return 'curapct', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_buff', 'desc': desc}
    if tp == 'AGGDAMAGE': return 'provoca', {'fx': 'conjura', 'cores': 'fogo', 'som': 'au_mag', 'desc': desc}
    if tp == 'RESURRECT': return 'revive', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc}
    return trava(tp or '?')
# [humanos 05/12/2026] o resto da arvore humana (clerigos, magos, adaga): cada tipo do aCis vira uma mecanica no alvo da mira (regra de ouro: no-target, o resto 100% L2)
TRAVA_H = {1422: 'simbolo de debuff', 1424: 'simbolo de debuff', 1419: 'canal', 1423: 'canal'}
AREAS = ('TARGET_AREA', 'TARGET_AURA', 'TARGET_FRONT_AREA', 'TARGET_AREA_UNDEAD', 'TARGET_AURA_UNDEAD', 'TARGET_BEHIND_AREA')
def auto_humanos(sid, sk, st, tp, alvo, cr, voa, desc, trava):
    if sid in TRAVA_H: return trava(TRAVA_H[sid])
    # [pets 05/12/2026] servitor/cubic do L2 simulado no servidor (servidor/pets.js): invoca, cuida do pet, apaga/trai/enfraquece o pet do inimigo
    if tp == 'SUMMON': return 'invoca', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if alvo in ('TARGET_PET', 'TARGET_SUMMON', 'TARGET_OWNER_PET'):
        if tp == 'HEAL': return 'petcura', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc}
        if tp == 'MANARECHARGE': return 'petmp', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_cura', 'desc': desc}
        if tp == 'NEGATE': return 'petlimpa', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc}
        if tp == 'BUFF' and stats_buff(sk, 1): return 'petbuff', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
        return None
    if tp == 'ERASE': return 'apaga', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_mag', 'desc': desc}
    if tp == 'BETRAY': return 'trai', {'fx': 'conjura', 'cores': 'fogo', 'som': 'au_mag', 'desc': desc}
    if alvo == 'TARGET_AREA_SUMMON' and tp in ('DEBUFF', 'WEAKNESS') and stats_buff(sk, 1, True, True): return 'petdebuff', {'fx': 'conjura', 'cores': 'fogo', 'som': 'au_mag', 'desc': desc}
    SO = 'undead' if 'UNDEAD' in (alvo or '') else None
    def com_so(ex): return dict(ex, so=SO) if SO else ex
    cc = {'ROOT': 'prende', 'FEAR': 'medo'}.get(tp)
    if tp in ('ROOT', 'FEAR', 'PARALYZE', 'SLEEP') and alvo in ('TARGET_ONE', 'TARGET_UNDEAD'):
        ex = {'visual': 'sono', 'speed': 16 if voa else 120, 'cores': 'aura', 'som': 'au_mag', 'desc': desc}
        if cc: ex['cc'] = {'e': cc, 't': 2}
        else: ex['sono'] = 2      # paralisia / sono: sem agir 2 s (regra DN)
        return 'proj', com_so(ex)
    if tp in ('ROOT', 'FEAR', 'PARALYZE', 'SLEEP') and alvo in AREAS:
        ex = {'fx': 'conjura', 'rr': 200, 'som': 'au_mag', 'desc': desc}
        if cc: ex['cc'] = {'e': cc, 't': 2}
        else: ex['sono'] = 2
        return 'aura', com_so(ex)
    if tp in ('DEBUFF', 'WEAKNESS', 'MUTE') and alvo in ('TARGET_ONE', 'TARGET_UNDEAD'): return 'debuff', com_so({'fx': 'conjura', 'cores': 'sombra', 'som': 'au_mag', 'desc': desc})
    if tp in ('DEBUFF', 'WEAKNESS', 'MUTE') and alvo in AREAS: return 'debuff', com_so({'fx': 'conjura', 'cores': 'sombra', 'som': 'au_mag', 'desc': desc})
    if tp == 'CANCEL': return 'debuff', {'fx': 'conjura', 'cores': 'sombra', 'som': 'au_mag', 'desc': desc}
    if tp in ('WARRIOR_BANE', 'MAGE_BANE'): return 'debuff', {'fx': 'conjura', 'cores': 'sombra', 'som': 'au_mag', 'desc': desc, 'tira': ['speed_up', 'attack_time_down'] if tp == 'WARRIOR_BANE' else ['casting_time_down', 'mp_cost_down']}
    if tp in ('POISON', 'BLEED', 'DOT', 'MDOT'): return 'area', {'cores': 'ventoverde' if tp == 'POISON' else ('sangue' if tp == 'BLEED' else 'sombra'), 'som': 'au_mag', 'desc': desc, 'ticks': [0]}
    if tp in ('MDAM', 'DEATHLINK') and alvo in ('TARGET_ONE', 'TARGET_UNDEAD'): return 'proj', com_so({'visual': 'energy_bolt', 'speed': 16 if voa else 120, 'golpe': {'e': 'leve'}, 'som': 'au_mag', 'desc': desc})
    if tp == 'MDAM' and alvo in AREAS + ('TARGET_CORPSE_MOB', 'TARGET_AREA_CORPSE_MOB'): return 'area', com_so({'som': 'au_mag', 'desc': desc})
    if tp == 'MANADAM': return 'mpdano', {'fx': 'conjura', 'cores': 'sombra', 'som': 'au_mag', 'desc': desc}
    if tp == 'MANAHEAL' and alvo == 'TARGET_SELF': return 'mpcura', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if tp == 'RECALL': return 'volta', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if tp in ('AGGREMOVE', 'AGGREDUCE_CHAR', 'AGGREDUCE'): return 'calma', com_so({'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc})
    if tp == 'CANCEL_DEBUFF': return 'limpa', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc}
    if tp == 'NEGATE':
        ns = (st.get('negateStats') or '').upper().split()
        return 'negar', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc, 'grupos': [x.lower() for x in ns] or ['debuff'], 'solta': any(x in ns for x in ('ROOT', 'PARALYZE', 'SLEEP'))}
    if tp == 'HEAL_PERCENT' and alvo in ('TARGET_ONE', 'TARGET_PARTY', 'TARGET_PARTY_MEMBER', 'TARGET_SELF', 'TARGET_ALLY'): return 'curapct', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc}
    if tp == 'BALANCE_LIFE': return 'equilibra', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc}
    if tp == 'SUMMON_FRIEND': return 'chama', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if tp in ('BUFF', 'REFLECT') and not st.get('maxCharges'): return 'buff', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    return None
NOVAS_GUERREIRO = {56, 426, 440, 458, 457, 454, 421, 112, 44, 49, 97, 403, 404, 405, 353, 368, 341, 350, 438, 46, 86, 127, 65, 103, 450, 342, 439}
def auto_antigo(sid, sk, st, tp, alvo, cr, voa, desc, trava):      # regras de antes de 06/12 para as skills fora das 4 linhas de guerreiro
    if sid == 421: return trava('golpe basico de lanca ja acerta todos no arco')
    if tp in ('BUFF', 'REFLECT') and tp == 'REFLECT': return trava(tp)
    if tp == 'BUFF' and st.get('maxCharges') and 'Buff' not in sk['corpo']: return 'carga', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if alvo in ('TARGET_PET', 'TARGET_SUMMON', 'TARGET_OWNER_PET'): return trava('pet')      # servitor/pet ainda nao existe aqui
    if tp == 'BUFF' and stats_buff(sk, 1): return 'buff', {'fx': 'conjura', 'cores': 'aura', 'som': 'au_buff', 'desc': desc}
    if tp == 'HEAL_PERCENT' and alvo == 'TARGET_SELF': return 'curapct', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_buff', 'desc': desc}
    if tp == 'AGGDAMAGE': return 'provoca', {'fx': 'conjura', 'cores': 'fogo', 'som': 'au_mag', 'desc': desc}
    if tp == 'RESURRECT': return 'revive', {'fx': 'conjura', 'cores': 'cura', 'som': 'au_cura', 'desc': desc}
    return trava(tp or '?')

HUMANOS = {'humanfighter', 'humanmystic', 'knight', 'warrior', 'rogue', 'humanwizard', 'cleric', 'bishop', 'paladin', 'darkavenger', 'gladiator', 'warlord', 'treasurehunter', 'hawkeye',
           'necromancer', 'warlock', 'prophet', 'duelist', 'dreadnought', 'phoenixknight', 'hellknight', 'adventurer', 'sagittarius', 'archmage', 'soultaker', 'arcanalord', 'cardinal', 'hierophant', 'elemental'}
ELFOS = {'elvenfighter', 'elvenmystic', 'elfknight', 'elvenscout', 'elvenwizard', 'elvenoracle', 'templeknight', 'swordsinger', 'plainswalker', 'silverranger', 'spellsinger', 'elementalsummoner',
         'elvenelder', 'evastemplar', 'swordmuse', 'windrider', 'moonlightsentinel', 'mysticmuse', 'elementalmaster', 'evassaint'}      # [elfos 05/12/2026] dono: 'deixar os elfos 100%' -> mesmas regras dos humanos fechados
DARKS = {'darkfighter', 'darkmystic', 'palusknight', 'darkwizard', 'shillienknight', 'spellhowler', 'assassin', 'shillienoracle', 'bladedancer', 'abysswalker', 'phantomranger', 'phantomsummoner',
         'shillienelder', 'shillientemplar', 'spectraldancer', 'ghosthunter', 'ghostsentinel', 'stormscreamer', 'spectralmaster', 'shilliensaint'}      # [dark elf 06/12/2026] dono: 'Elfos Negros' -> mesmas regras dos humanos e elfos fechados
HUMANOS |= ELFOS | DARKS
def classe(cid, nome, arq, ramo, basico, kit, desc_classe, lista_sons, real=False, completar=False, cap=None):
    MODO['h'] = cid in HUMANOS
    A = arvore(arq, ramo, cap)
    completar = completar or cid in FINAIS      # classes finais: kit escolhido + o resto da arvore do L2
    if completar: lista_sons = list(lista_sons) + SOM_AUTO
    if basico: b = SK[basico['id']]; niv = A.get(basico['id']) or {1: 1}; tb = [[niv[l], round(val(b, 'power', l) or 0)] for l in sorted(niv)]
    J = {'id': cid, 'name': nome, '_nota': '%s do L2 (classe teste ate o Nv %d, dono 28/11/2026). Gerado por tools/classes_l2/montar_magos.py com os numeros do aCis (%s). %s' % (nome, cap or CAP, ' > '.join(ramo), desc_classe),
         'mastery': {'xpHit': 1, 'xpSkill': 2, 'levels': [0, 30, 90, 180, 320, 520]}, 'variants': [],
         'basico': None if not basico else {'_nota': '%s do L2 vira o ataque padrao (3 golpes do combo).' % b['nome'], 'name': b['nome'], 'tipo': 'proj', 'dmg': 18, 'range': round(val(b, 'castRange') * K, 1), 'css': basico['css'], 'som': basico['som'],
                    'proj': {'speed': 18, 'width': 0.9, 'pierce': False, 'visual': basico['visual'], 'escala': 1.3}, 'fxl2': FXL2.get(basico['id']), 'l2': {'id': basico['id'], 'power': tb[-1][1], 'niveis': tb, 'reuse': val(b, 'reuseDelay'), 'hitTime': val(b, 'hitTime')},
                    'niveis': {'sweep': {'n': 1, 'mul': 0.8}, 'thrust': {'n': 2, 'mul': 1.0}, 'spin': {'n': 3, 'mul': 1.2}}},
         'sons': sons(lista_sons), 'skills': []}
    if J['basico'] and basico['id'] in FXL2: poeFx(J['basico'], basico['id'])      # ataque padrao com o efeito nativo
    if not J['basico']: del J['basico']      # fighter: ataque padrao corpo a corpo (combo da espada)
    for k, (sid, kind, extra) in enumerate(kit): J['skills'].append(skill(A, sid, 'e_s%d' % (k + 1), kind, dict(extra, unlockL2=real)))
    if completar:      # [29/11/2026 dono] TODAS as skills ativas da arvore do L2, liberando no nivel real (livro de skills; o jogador arrasta para a barra)
        ja = {s['l2']['id'] for s in J['skills']} | ({basico['id']} if basico else set())
        for sid in sorted((i for i in A if i not in ja and ativa(i)), key=lambda i: (min(A[i].values()), i)):
            kind, extra = auto(sid); k = len(J['skills']); J['skills'].append(skill(A, sid, 'e_s%d' % (k % 7 + 1), kind, dict(extra, unlockL2=True)))
    J['passivas'] = passivas(A)
    txt = json.dumps(J, indent=2, ensure_ascii=False); txt = re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]', r'[\1, \2]', txt)
    open(os.path.join(PROTO, 'data', 'armas', cid + '.json'), 'w', encoding='utf8', newline='\n').write(txt + '\n')
    print(nome, [(s['name'], s['cd'], s['dmg'] or s.get('cura') or s.get('suporte', {}).get('atk') or s.get('suporte', {}).get('def'), s['range'], s['unlock']) for s in J['skills']])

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
   ('sg3', 'aqua_swirl_cast', 'aqua_swirl_explosion', None), ('sg5', 'flame_strike_cast', None, 'flame_strike_explotion'), ('sg7', 'light_burst_cast', 'light_burst_shot', None)], cap=75)

classe('spellhowler', 'Spellhowler', 'darkMystic', ['Dark Mystic', 'Dark Wizard', 'Spellhowler'],
  {'id': 1177, 'visual': 'wind', 'css': '#a8d4ff', 'som': 'sh_b'},
  [(1239, 'proj', {'visual': 'hurricane', 'speed': 16, 'width': 1.4, 'escala': 1.2, 'css': '#7db8ff', 'golpe': {'e': 'leve'}, 'cores': 'ventoazul', 'som': 'sh1', 'desc': 'Furacao girando na mira (ate 27 m).'}),
   (1234, 'proj', {'visual': 'morcegos', 'speed': 22, 'css': '#ff5a6a', 'roubo': 0.4, 'cores': 'sangue', 'som': 'sh2', 'desc': 'Garra vampirica na mira (ate 27 m): rouba vida (40% do dano).'}),
   (1178, 'proj', {'visual': 'twister', 'speed': 18, 'width': 1.1, 'escala': 0.9, 'css': '#a8d4ff', 'cores': 'ventoazul', 'som': 'sh3', 'desc': 'Redemoinho de vento rapido na mira (ate 22 m).'}),
   (1172, 'cone', {'fx': 'aura_burn', 'css': '#c9a6ff', 'golpe': {'e': 'leve'}, 'som': 'e_b', 'desc': 'Queimadura de aura curta a frente (4,5 m).'}),
   (1167, 'area', {'fx': 'poison_cloud', 'delay': 0.6, 'ticks': [0, 0.8, 1.6, 2.4], 'css': '#8fe05a', 'som': 'sh5', 'desc': 'Nuvem de veneno no ponto da mira (ate 15 m, raio 6 m): dano aos poucos.'}),
   (1069, 'proj', {'visual': 'sono', 'speed': 14, 'escala': 1.2, 'css': '#9fb4ff', 'sono': 2, 'cores': 'aura', 'som': 'e_s6', 'desc': 'Esfera de sono na mira (ate 18 m): o alvo dorme 2 s.'}),
   (1267, 'proj', {'visual': 'sombra', 'speed': 14, 'width': 1.5, 'escala': 1.2, 'css': '#b46aff', 'golpe': {'e': 'medio'}, 'cores': 'sombra', 'som': 'sh7', 'desc': 'Chama sombria na mira (ate 27 m): dano alto, recarga longa.'})],
  'Elemento: vento e sombra.',
  [('sh_b', 'wind_strike_cast', 'wind_strike_explotion', None), ('sh1', 'hurricane_cast', 'hurricane_explosion', None), ('sh2', 'vampiric_touch_cast', 'vampiric_touch_shot', None),
   ('sh3', 'wind_strike_cast', 'fiend_wind_explotion', None), ('sh5', 'poison_cloud_cast', None, 'poison_cloud_shot'), ('sh7', 'decey_cast', 'decey_shot', None)], cap=75)

classe('bishop', 'Bishop', 'humanMystic', ['Human Mystic', 'Cleric', 'Bishop'],
  {'id': 1177, 'visual': 'wind', 'css': '#e8ffe0', 'som': 'bp_b'},
  [(1218, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#9dff9a', 'som': 'bp1', 'desc': 'Cura rapida no aliado da mira (ate 18 m); sem aliado na mira, cura voce.'}),
   (1217, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#c8ff8a', 'som': 'bp2', 'desc': 'Cura grande no aliado da mira (ate 18 m); sem aliado na mira, cura voce.'}),
   (1219, 'curagrupo', {'fx': 'conjura', 'cores': 'cura', 'css': '#e8ff9a', 'som': 'bp2', 'desc': 'Como no L2: cura voce e o seu grupo ate 30 m de voce (sem grupo, so voce).'}),
   (1147, 'proj', {'visual': 'morcegos', 'speed': 22, 'css': '#ff7a8a', 'roubo': 0.4, 'cores': 'sangue', 'som': 'sh2', 'desc': 'Toque vampirico na mira (ate 18 m): rouba vida.'}),
   (1040, 'buff', {'fx': 'conjura', 'cores': 'cura', 'def': 0.15, 'css': '#a8d8ff', 'som': 'bp5', 'desc': 'Shield: +15% de defesa no aliado da mira (ate 12 m) ou em voce, por 20 min.'}),
   (1068, 'buff', {'fx': 'conjura', 'cores': 'cura', 'atk': 0.15, 'css': '#ffb08a', 'som': 'bp6', 'desc': 'Might: +15% de ataque no aliado da mira (ate 12 m) ou em voce, por 20 min.'}),
   (1016, 'revive', {'fx': 'conjura', 'cores': 'cura', 'css': '#fff6c8', 'som': 'bp7', 'desc': 'Ressuscita o aliado caido na mira (canaliza 2 s).'})],
  'Healer: cura, buffs do L2 e ressurreicao. No Nv 76: Cardinal.',
  [('bp_b', 'wind_strike_cast', 'wind_strike_explotion', None), ('bp1', 'heal_cast', 'heal_shot', None), ('bp2', 'greater_heal_cast', 'greater_heal_shot', None),
   ('bp5', 'shield_cast', 'shield_shot', None), ('bp6', 'might_cast', 'might_shot', None), ('bp7', 'resurrection_cast', 'resurrection_shot', None)], cap=75)

# ---- classes BASE (Nv 1-19, raca livre): o jogador escolhe Fighter ou Mystic na criacao e, no Nv 20, a classe final (dono 28/11/2026) ----
classe('l2mystic', 'Mystic', 'humanMystic', ['Human Mystic'],
  {'id': 1177, 'visual': 'wind', 'css': '#e8ffe0', 'som': 'bp_b'},
  [(1184, 'proj', {'visual': 'gelo', 'speed': 17, 'css': '#b4e6ff', 'golpe': {'e': 'leve'}, 'cores': 'gelo', 'som': 'ms1', 'desc': 'Lasca de gelo na mira (ate 18 m).'}),
   (1147, 'proj', {'visual': 'morcegos', 'speed': 22, 'css': '#ff7a8a', 'roubo': 0.4, 'cores': 'sangue', 'som': 'sh2', 'desc': 'Toque vampirico na mira (ate 18 m): rouba vida.'}),
   (1015, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#9dff9a', 'som': 'bp1', 'desc': 'Cura rapida no aliado da mira (ate 18 m); sem aliado na mira, cura voce.'}),
   (1011, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#c8ff8a', 'som': 'bp1', 'desc': 'Cura no aliado da mira (ate 18 m); sem aliado na mira, cura voce.'}),
   (1027, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#e8ff9a', 'som': 'bp1', 'desc': 'Como no L2: cura voce e o seu grupo ate 30 m de voce (sem grupo, so voce).'}),
   (1040, 'buff', {'fx': 'conjura', 'cores': 'cura', 'css': '#a8d8ff', 'som': 'bp5', 'desc': 'Shield: mais defesa no aliado da mira (ate 12 m) ou em voce, por 20 min.'}),
   (1068, 'buff', {'fx': 'conjura', 'cores': 'cura', 'css': '#ffb08a', 'som': 'bp6', 'desc': 'Might: mais ataque no aliado da mira (ate 12 m) ou em voce, por 20 min.'})],
  'Classe base de mago (Nv 1-19). No Nv 20 escolhe: Sorcerer, Spellsinger, Spellhowler ou Bishop.',
  [('bp_b', 'wind_strike_cast', 'wind_strike_explotion', None), ('ms1', 'ice_bolt_cast', 'ice_bolt_shot', None), ('sh2', 'vampiric_touch_cast', 'vampiric_touch_shot', None),
   ('bp1', 'heal_cast', 'heal_shot', None), ('bp5', 'shield_cast', 'shield_shot', None), ('bp6', 'might_cast', 'might_shot', None)], real=True)

classe('l2fighter', 'Fighter', 'humanFighter,darkFighter,orcFighter', ['Human Fighter', 'Dark Fighter', 'Orc Fighter'], None,
  [(3, 'melee', {'fx': 'golpe', 'css': '#ffd27a', 'golpe': {'e': 'leve'}, 'som': 'fg1', 'desc': 'Power Strike: golpe forte a frente.'}),
   (16, 'melee', {'fx': 'golpe', 'css': '#ff9a7a', 'golpe': {'e': 'medio'}, 'som': 'fg2', 'desc': 'Mortal Blow: golpe certeiro a frente.'}),
   (29, 'melee', {'fx': 'golpe', 'css': '#ffb05a', 'golpe': {'e': 'empurrao'}, 'som': 'fg3', 'desc': 'Iron Punch (Orc): soco que empurra o alvo.'}),
   (70, 'proj', {'visual': 'sangue', 'speed': 120, 'css': '#ff5a6a', 'roubo': 0.2, 'cores': 'sangue', 'som': 'fg4', 'desc': 'Drain Health (Dark Elf): rouba vida do alvo na mira (ate 18 m).'}),
   (91, 'buff', {'fx': 'conjura', 'cores': 'cura', 'css': '#a8d8ff', 'som': 'bp5', 'desc': 'Defense Aura (Dark Elf): mais defesa em voce.'}),
   (77, 'buff', {'fx': 'conjura', 'cores': 'fogo', 'css': '#ffb08a', 'som': 'bp6', 'desc': 'Attack Aura (Dark Elf): mais ataque em voce.'})],
  'Classe base de guerreiro (Nv 1-19). No Nv 20 escolhe o tank (Paladin, Dark Avenger, Temple Knight, Shillien Knight - em breve).',
  [('fg1', 'power_strike_cast', 'power_strike_shot', None), ('fg2', None, 'mortal_blow_shot', None), ('fg3', 'iron_punch_cast', 'iron_punch_shot', None), ('fg4', 'drain_energy_cast', 'drain_energy_shot', None),
   ('bp5', 'shield_cast', 'shield_shot', None), ('bp6', 'might_cast', 'might_shot', None)], real=True)

# ---- TANKS (dono 28/11/2026): Fighter escolhe no Nv 20; cada um com a sua identidade, skills do L2 ate o Nv 40 (Knight 20-39 + classe final 40) ----
SONS_TANK = [('tk_stun', 'shieldstun_cast', 'shieldstun_shot', None), ('tk_hate', 'hate_cast', 'hate_shot', None), ('tk_maj', 'majesty_cast', 'majesty_shot', None), ('tk_ud', 'defence_cast', 'defence_shot', None),
             ('bp1', 'heal_cast', 'heal_shot', None), ('bp2', 'greater_heal_cast', 'greater_heal_shot', None), ('fg4', 'drain_energy_cast', 'drain_energy_shot', None), ('tk_wc', 'war_cry_cast', 'war_cry_shot', None),
             ('fg1', 'power_strike_cast', 'power_strike_shot', None), ('tk_fz', 'chill_flame_cast', 'chill_flame_explosion', None), ('tk_ll', None, 'life_leech_shot', None)]
STUN = (92, 'melee', {'fx': 'golpe', 'css': '#9fd0ff', 'sono': 2, 'som': 'tk_stun', 'desc': 'Shield Stun: golpe de escudo que atordoa o alvo (2 s).'})
AGR = (28, 'provoca', {'fx': 'conjura', 'cores': 'fogo', 'css': '#ff7a5a', 'som': 'tk_hate', 'desc': 'Aggression: os inimigos perto passam a atacar voce.'})
HATE = (18, 'provoca', {'fx': 'conjura', 'cores': 'fogo', 'css': '#ff5a3a', 'som': 'tk_hate', 'desc': 'Aura of Hate: todos os inimigos em volta (6 m) passam a atacar voce.'})
MAJ = (82, 'buff', {'fx': 'conjura', 'cores': 'cura', 'css': '#ffe08a', 'som': 'tk_maj', 'desc': 'Majesty: mais defesa em voce (5 min).'})
UD = (110, 'buff', {'fx': 'conjura', 'cores': 'cura', 'css': '#d8e8ff', 'som': 'tk_ud', 'desc': 'Ultimate Defense: defesa enorme por 30 s (recarga longa, como no L2).'})
DRAIN = (70, 'proj', {'visual': 'sangue', 'speed': 120, 'css': '#ff5a6a', 'roubo': 0.2, 'cores': 'sangue', 'som': 'fg4', 'desc': 'Drain Health: rouba vida do alvo na mira (ate 18 m).'})
classe('paladin', 'Paladin', 'humanFighter', ['Human Fighter', 'Knight', 'Paladin'], None,
  [STUN, AGR, HATE, (45, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#9dff9a', 'som': 'bp1', 'desc': 'Divine Heal: cura voce.'}),
   (262, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#c8ff8a', 'som': 'bp2', 'desc': 'Holy Blessing: cura o aliado da mira (ate 18 m) ou voce.'}), MAJ, UD],
  'Tank humano da luz: atordoa, segura o aggro e cura. No Nv 76: Phoenix Knight.', SONS_TANK, cap=75)
classe('darkavenger', 'Dark Avenger', 'humanFighter', ['Human Fighter', 'Knight', 'Dark Avenger'], None,
  [STUN, AGR, HATE, DRAIN, (45, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#9dff9a', 'som': 'bp1', 'desc': 'Divine Heal: cura voce.'}), MAJ, UD],
  'Tank humano das trevas: atordoa, segura o aggro e rouba vida. No Nv 76: Hell Knight.', SONS_TANK, cap=75)
classe('templeknight', 'Temple Knight', 'elvenFighter', ['Elf Fighter', 'Elf Knight', 'Temple Knight'], None,
  [AGR, HATE, (58, 'cura', {'fx': 'conjura', 'cores': 'cura', 'css': '#9dff9a', 'som': 'bp1', 'desc': 'Elemental Heal: cura voce.'}),
   (91, 'buff', {'fx': 'conjura', 'cores': 'cura', 'css': '#a8d8ff', 'som': 'tk_wc', 'desc': 'Defense Aura: mais defesa em voce.'}), (77, 'buff', {'fx': 'conjura', 'cores': 'fogo', 'css': '#ffb08a', 'som': 'tk_wc', 'desc': 'Attack Aura: mais ataque em voce.'}),
   (123, 'buff', {'fx': 'conjura', 'cores': 'aura', 'css': '#c9a6ff', 'som': 'tk_wc', 'desc': 'Spirit Barrier: mais defesa magica em voce.'}), UD],
  "Tank elfo: segura o aggro, se cura e se protege. No Nv 76: Eva's Templar.", SONS_TANK, cap=75)
classe('shillienknight', 'Shillien Knight', 'darkFighter', ['Dark Fighter', 'Palus Knight', 'Shillien Knight'], None,
  [(223, 'melee', {'fx': 'golpe', 'css': '#d08aff', 'golpe': {'e': 'leve'}, 'som': 'fg1', 'desc': 'Sting: golpe certeiro a frente.'}),
   (105, 'proj', {'visual': 'gelo', 'speed': 17, 'css': '#b4e6ff', 'golpe': {'e': 'leve'}, 'cores': 'gelo', 'som': 'tk_fz', 'desc': 'Freezing Strike: golpe de gelo na mira (ate 18 m).'}),
   (289, 'proj', {'visual': 'sangue', 'speed': 120, 'css': '#ff5a8a', 'roubo': 0.8, 'cores': 'sangue', 'som': 'tk_ll', 'desc': 'Life Leech: rouba vida do alvo na mira (ate 18 m).'}),
   DRAIN, AGR, HATE, UD],
  "Tank dark elf: rouba vida, gela e segura o aggro. No Nv 76: Shillien Templar.", SONS_TANK, cap=75)

# ---- PROGRESSAO DO L2 (dono 29/11/2026): classe base da RACA (Nv 1-19) -> 1a profissao no Nv 20 (ate o 39) -> classe final no Nv 40 ----
# Todas as skills ativas da arvore, liberando no nivel real; o jogador as arrasta do livro (K) para a barra.
WS = {'id': 1177, 'visual': 'wind', 'css': '#e8ffe0', 'som': 'bp_b'}; SOM_WS = [('bp_b', 'wind_strike_cast', 'wind_strike_explotion', None)]
for cid, nome, arq, ramo, mago, desc_c in [
    ('humanfighter', 'Human Fighter', 'humanFighter', ['Human Fighter'], False, 'Classe base humana de luta (Nv 1-19). No Nv 20: Warrior, Knight ou Rogue.'),
    ('elvenfighter', 'Elven Fighter', 'elvenFighter', ['Elf Fighter'], False, 'Classe base elfa de luta (Nv 1-19). No Nv 20: Elven Knight ou Elven Scout.'),
    ('darkfighter', 'Dark Fighter', 'darkFighter', ['Dark Fighter'], False, 'Classe base dark elf de luta (Nv 1-19). No Nv 20: Palus Knight ou Assassin.'),
    ('humanmystic', 'Human Mystic', 'humanMystic', ['Human Mystic'], True, 'Classe base humana de magia (Nv 1-19). No Nv 20: Human Wizard ou Cleric.'),
    ('elvenmystic', 'Elven Mystic', 'elvenMystic', ['Elven Mystic'], True, 'Classe base elfa de magia (Nv 1-19). No Nv 20: Elven Wizard ou Elven Oracle.'),
    ('darkmystic', 'Dark Mystic', 'darkMystic', ['Dark Mystic'], True, 'Classe base dark elf de magia (Nv 1-19). No Nv 20: Dark Wizard ou Shillien Oracle.'),
    ('knight', 'Knight', 'humanFighter', ['Human Fighter', 'Knight'], False, '1a profissao (Nv 20-39). No Nv 40: Paladin ou Dark Avenger.'),
    ('elfknight', 'Elven Knight', 'elvenFighter', ['Elf Fighter', 'Elf Knight'], False, '1a profissao (Nv 20-39). No Nv 40: Temple Knight ou Swordsinger.'),
    ('palusknight', 'Palus Knight', 'darkFighter', ['Dark Fighter', 'Palus Knight'], False, '1a profissao (Nv 20-39). No Nv 40: Shillien Knight ou Bladedancer.'),
    ('humanwizard', 'Human Wizard', 'humanMystic', ['Human Mystic', 'Human Wizard'], True, '1a profissao (Nv 20-39). No Nv 40: Sorcerer, Necromancer ou Warlock.'),
    ('cleric', 'Cleric', 'humanMystic', ['Human Mystic', 'Cleric'], True, '1a profissao (Nv 20-39). No Nv 40: Bishop ou Prophet.'),
    ('elvenwizard', 'Elven Wizard', 'elvenMystic', ['Elven Mystic', 'Elven Wizard'], True, '1a profissao (Nv 20-39). No Nv 40: Spellsinger ou Elemental Summoner.'),
    ('darkwizard', 'Dark Wizard', 'darkMystic', ['Dark Mystic', 'Dark Wizard'], True, '1a profissao (Nv 20-39). No Nv 40: Spellhowler ou Phantom Summoner.')]:
    classe(cid, nome, arq, ramo, WS if mago else None, [], desc_c, SOM_WS if mago else [], real=True, completar=True)

# ---- Sorcerer (data/armas/elemental.json, feito a mao): acrescenta o resto da arvore do L2 (Human Mystic > Human Wizard > Sorcerer) ----
def completa_json(cid, arq, ramo, cap=None):
    MODO['h'] = cid in HUMANOS
    p = os.path.join(PROTO, 'data', 'armas', cid + '.json'); J = json.load(open(p, encoding='utf8')); A = arvore(arq, ramo, cap)
    ja = {s['l2']['id'] for s in J['skills'] if s.get('l2')} | ({J['basico']['l2']['id']} if J.get('basico') and J['basico'].get('l2') else set())
    J['skills'] = [s for s in J['skills'] if not s.get('auto')]      # refaz so as automaticas
    ja = {s['l2']['id'] for s in J['skills'] if s.get('l2')} | ({J['basico']['l2']['id']} if J.get('basico') and J['basico'].get('l2') else set())
    for sid in sorted((i for i in A if i not in ja and ativa(i)), key=lambda i: (min(A[i].values()), i)):
        kind, extra = auto(sid); k = len(J['skills']); s = skill(A, sid, 'e_s%d' % (k % 7 + 1), kind, dict(extra, unlockL2=True)); s['auto'] = True; J['skills'].append(s)
    J.setdefault('sons', {}).update(sons(SOM_AUTO)); J['passivas'] = passivas(A)
    txt = json.dumps(J, indent=2, ensure_ascii=False); txt = re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]', r'[\1, \2]', txt)
    open(p, 'w', encoding='utf8', newline='\n').write(txt + '\n'); print(cid, '+', sum(1 for s in J['skills'] if s.get('auto')), 'skills do L2')
completa_json('elemental', 'humanMystic', ['Human Mystic', 'Human Wizard', 'Sorcerer'], 75)

# ---- HUMANOS COMPLETOS (dono 04/12/2026: 'pode fazer a classe do humano inteira'): toda a arvore do L2 Interlude, 1a profissao no Nv 20, 2a no Nv 40, 3a no Nv 76 ----
# Todas no modo automatico (tipo + alvo do aCis -> mira); o que a mecanica ainda nao existe aqui (arco, invocacao, cubico...) fica travado no livro.
H_LUTA, H_MAGO = 'humanFighter', 'humanMystic'
for cid, nome, arq, ramo, mago, cap, desc_c in [
    ('warrior', 'Warrior', H_LUTA, ['Human Fighter', 'Warrior'], False, 40, '1a profissao (Nv 20-39). No Nv 40: Gladiator ou Warlord.'),
    ('rogue', 'Rogue', H_LUTA, ['Human Fighter', 'Rogue'], False, 40, '1a profissao (Nv 20-39). No Nv 40: Treasure Hunter ou Hawkeye.'),
    ('gladiator', 'Gladiator', H_LUTA, ['Human Fighter', 'Warrior', 'Gladiator'], False, 75, 'Lutador de duas espadas (Nv 40-75). No Nv 76: Duelist.'),
    ('warlord', 'Warlord', H_LUTA, ['Human Fighter', 'Warrior', 'Warlord'], False, 75, 'Lutador de lanca, golpes em area (Nv 40-75). No Nv 76: Dreadnought.'),
    ('treasurehunter', 'Treasure Hunter', H_LUTA, ['Human Fighter', 'Rogue', 'Treasure Hunter'], False, 75, 'Adaga, golpes pelas costas (Nv 40-75). No Nv 76: Adventurer.'),
    ('hawkeye', 'Hawkeye', H_LUTA, ['Human Fighter', 'Rogue', 'Hawkeye'], False, 75, 'Arqueiro (Nv 40-75). No Nv 76: Sagittarius.'),
    ('necromancer', 'Necromancer', H_MAGO, ['Human Mystic', 'Human Wizard', 'Necromancer'], True, 75, 'Mago das trevas: maldicoes e mortos-vivos (Nv 40-75). No Nv 76: Soultaker.'),
    ('warlock', 'Warlock', H_MAGO, ['Human Mystic', 'Human Wizard', 'Warlock'], True, 75, 'Summoner humano: invoca criaturas (Nv 40-75). No Nv 76: Arcana Lord.'),
    ('prophet', 'Prophet', H_MAGO, ['Human Mystic', 'Cleric', 'Prophet'], True, 75, 'Buffer humano (Nv 40-75). No Nv 76: Hierophant.'),
    ('duelist', 'Duelist', H_LUTA, ['Human Fighter', 'Warrior', 'Gladiator', 'Duelist'], False, 80, '3a profissao (Nv 76+).'),
    ('dreadnought', 'Dreadnought', H_LUTA, ['Human Fighter', 'Warrior', 'Warlord', 'Dreadnought'], False, 80, '3a profissao (Nv 76+).'),
    ('phoenixknight', 'Phoenix Knight', H_LUTA, ['Human Fighter', 'Knight', 'Paladin', 'Phoenix Knight'], False, 80, '3a profissao (Nv 76+). Tank.'),
    ('hellknight', 'Hell Knight', H_LUTA, ['Human Fighter', 'Knight', 'Dark Avenger', 'Hell Knight'], False, 80, '3a profissao (Nv 76+). Tank.'),
    ('adventurer', 'Adventurer', H_LUTA, ['Human Fighter', 'Rogue', 'Treasure Hunter', 'Adventurer'], False, 80, '3a profissao (Nv 76+).'),
    ('sagittarius', 'Sagittarius', H_LUTA, ['Human Fighter', 'Rogue', 'Hawkeye', 'Sagittarius'], False, 80, '3a profissao (Nv 76+). Arqueiro.'),
    ('archmage', 'Archmage', H_MAGO, ['Human Mystic', 'Human Wizard', 'Sorcerer', 'Archmage'], True, 80, '3a profissao (Nv 76+).'),
    ('soultaker', 'Soultaker', H_MAGO, ['Human Mystic', 'Human Wizard', 'Necromancer', 'Soultaker'], True, 80, '3a profissao (Nv 76+).'),
    ('arcanalord', 'Arcana Lord', H_MAGO, ['Human Mystic', 'Human Wizard', 'Warlock', 'Arcana Lord'], True, 80, '3a profissao (Nv 76+). Summoner.'),
    ('cardinal', 'Cardinal', H_MAGO, ['Human Mystic', 'Cleric', 'Bishop', 'Cardinal'], True, 80, '3a profissao (Nv 76+). Healer.'),
    ('hierophant', 'Hierophant', H_MAGO, ['Human Mystic', 'Cleric', 'Prophet', 'Hierophant'], True, 80, '3a profissao (Nv 76+). Buffer.')]:
    classe(cid, nome, arq, ramo, WS if mago else None, [], desc_c, SOM_WS if mago else [], real=True, completar=True, cap=cap)

# ---- ELFOS COMPLETOS (dono 05/12/2026: 'vamos trabalhar nos elfos, deixar eles 100%'): a arvore inteira do L2 Interlude, igual aos humanos ----
E_LUTA, E_MAGO = 'elvenFighter', 'elvenMystic'
for cid, nome, arq, ramo, mago, cap, desc_c in [
    ('elvenscout', 'Elven Scout', E_LUTA, ['Elf Fighter', 'Elven Scout'], False, 40, '1a profissao (Nv 20-39). No Nv 40: Plains Walker ou Silver Ranger.'),
    ('elvenoracle', 'Elven Oracle', E_MAGO, ['Elven Mystic', 'Elven Oracle'], True, 40, '1a profissao (Nv 20-39). No Nv 40: Elven Elder.'),
    ('swordsinger', 'Swordsinger', E_LUTA, ['Elf Fighter', 'Elf Knight', 'Sword Singer'], False, 75, 'Espada e cancoes que fortalecem o grupo (Nv 40-75). No Nv 76: Sword Muse.'),
    ('plainswalker', 'Plains Walker', E_LUTA, ['Elf Fighter', 'Elven Scout', 'Plains Walker'], False, 75, 'Adaga, golpes pelas costas (Nv 40-75). No Nv 76: Wind Rider.'),
    ('silverranger', 'Silver Ranger', E_LUTA, ['Elf Fighter', 'Elven Scout', 'Silver Ranger'], False, 75, 'Arqueiro elfo (Nv 40-75). No Nv 76: Moonlight Sentinel.'),
    ('elementalsummoner', 'Elemental Summoner', E_MAGO, ['Elven Mystic', 'Elven Wizard', 'Elemental Summoner'], True, 75, 'Summoner elfo: invoca unicornios (Nv 40-75). No Nv 76: Elemental Master.'),
    ('elvenelder', 'Elven Elder', E_MAGO, ['Elven Mystic', 'Elven Oracle', 'Elven Elder'], True, 75, "Healer elfo: cura e recupera MP (Nv 40-75). No Nv 76: Eva's Saint."),
    ('evastemplar', "Eva's Templar", E_LUTA, ['Elf Fighter', 'Elf Knight', 'Temple Knight', "Eva's Templar"], False, 80, '3a profissao (Nv 76+). Tank.'),
    ('swordmuse', 'Sword Muse', E_LUTA, ['Elf Fighter', 'Elf Knight', 'Sword Singer', 'Sword Muse'], False, 80, '3a profissao (Nv 76+).'),
    ('windrider', 'Wind Rider', E_LUTA, ['Elf Fighter', 'Elven Scout', 'Plains Walker', 'Wind Rider'], False, 80, '3a profissao (Nv 76+).'),
    ('moonlightsentinel', 'Moonlight Sentinel', E_LUTA, ['Elf Fighter', 'Elven Scout', 'Silver Ranger', 'Moonlight Sentinel'], False, 80, '3a profissao (Nv 76+). Arqueiro.'),
    ('mysticmuse', 'Mystic Muse', E_MAGO, ['Elven Mystic', 'Elven Wizard', 'Spellsinger', 'Mystic Muse'], True, 80, '3a profissao (Nv 76+).'),
    ('elementalmaster', 'Elemental Master', E_MAGO, ['Elven Mystic', 'Elven Wizard', 'Elemental Summoner', 'Elemental Master'], True, 80, '3a profissao (Nv 76+). Summoner.'),
    ('evassaint', "Eva's Saint", E_MAGO, ['Elven Mystic', 'Elven Oracle', 'Elven Elder', "Eva's Saint"], True, 80, '3a profissao (Nv 76+). Healer.')]:
    classe(cid, nome, arq, ramo, WS if mago else None, [], desc_c, SOM_WS if mago else [], real=True, completar=True, cap=cap)

# ---- ELFOS NEGROS COMPLETOS (dono 06/12/2026: 'Sim, Elfos Negros'): a arvore inteira do L2 Interlude, igual aos humanos e elfos ----
D_LUTA, D_MAGO = 'darkFighter', 'darkMystic'
for cid, nome, arq, ramo, mago, cap, desc_c in [
    ('assassin', 'Assassin', D_LUTA, ['Dark Fighter', 'Assassin'], False, 40, '1a profissao (Nv 20-39). No Nv 40: Abyss Walker ou Phantom Ranger.'),
    ('shillienoracle', 'Shillien Oracle', D_MAGO, ['Dark Mystic', 'Shillien Oracle'], True, 40, '1a profissao (Nv 20-39). No Nv 40: Shillien Elder.'),
    ('bladedancer', 'Bladedancer', D_LUTA, ['Dark Fighter', 'Palus Knight', 'Bladedancer'], False, 75, 'Espada dupla e dancas que fortalecem o grupo (Nv 40-75). No Nv 76: Spectral Dancer.'),
    ('abysswalker', 'Abyss Walker', D_LUTA, ['Dark Fighter', 'Assassin', 'Abyss Walker'], False, 75, 'Adaga, golpes pelas costas e furtividade (Nv 40-75). No Nv 76: Ghost Hunter.'),
    ('phantomranger', 'Phantom Ranger', D_LUTA, ['Dark Fighter', 'Assassin', 'Phantom Ranger'], False, 75, 'Arqueiro dark elf (Nv 40-75). No Nv 76: Ghost Sentinel.'),
    ('phantomsummoner', 'Phantom Summoner', D_MAGO, ['Dark Mystic', 'Dark Wizard', 'Phantom Summoner'], True, 75, 'Summoner dark elf: invoca servitores das sombras (Nv 40-75). No Nv 76: Spectral Master.'),
    ('shillienelder', 'Shillien Elder', D_MAGO, ['Dark Mystic', 'Shillien Oracle', 'Shillien Elder'], True, 75, 'Healer dark elf: cura e recupera MP (Nv 40-75). No Nv 76: Shillien Saint.'),
    ('shillientemplar', 'Shillien Templar', D_LUTA, ['Dark Fighter', 'Palus Knight', 'Shillien Knight', 'Shillien Templar'], False, 80, '3a profissao (Nv 76+). Tank.'),
    ('spectraldancer', 'Spectral Dancer', D_LUTA, ['Dark Fighter', 'Palus Knight', 'Bladedancer', 'Spectral Dancer'], False, 80, '3a profissao (Nv 76+).'),
    ('ghosthunter', 'Ghost Hunter', D_LUTA, ['Dark Fighter', 'Assassin', 'Abyss Walker', 'Ghost Hunter'], False, 80, '3a profissao (Nv 76+).'),
    ('ghostsentinel', 'Ghost Sentinel', D_LUTA, ['Dark Fighter', 'Assassin', 'Phantom Ranger', 'Ghost Sentinel'], False, 80, '3a profissao (Nv 76+). Arqueiro.'),
    ('stormscreamer', 'Storm Screamer', D_MAGO, ['Dark Mystic', 'Dark Wizard', 'Spellhowler', 'Storm Screamer'], True, 80, '3a profissao (Nv 76+).'),
    ('spectralmaster', 'Spectral Master', D_MAGO, ['Dark Mystic', 'Dark Wizard', 'Phantom Summoner', 'Spectral Master'], True, 80, '3a profissao (Nv 76+). Summoner.'),
    ('shilliensaint', 'Shillien Saint', D_MAGO, ['Dark Mystic', 'Shillien Oracle', 'Shillien Elder', 'Shillen Saint'], True, 80, '3a profissao (Nv 76+). Healer.')]:
    classe(cid, nome, arq, ramo, WS if mago else None, [], desc_c, SOM_WS if mago else [], real=True, completar=True, cap=cap)
