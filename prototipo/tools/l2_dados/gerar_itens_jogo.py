"""Gera prototipo/data/itens.json com os ITENS DO L2 (dono 29/11/2026: "sai a raridade, igual ao L2"). Fase 1 do plano dos itens.
  - bases = os equipamentos do foco (tools/l2_dados/mapa_itens_foco.json: armas de 1 mao, armas e cajados de mago, escudos, heavy/light/robe, joias NG/D/C),
    com id 'l2_<id do L2>', nome e texto do cliente, grau, parte do corpo, os atributos reais do L2 em 'l2' (P. Atk, M. Atk, P. Def...) e o icone.
  - raridade: so 'normal' (sem atributos sorteados).
  - stats do jogo (dano/vida/defesa/estamina): ate a fase 5 (combate pelos numeros do L2), cada item usa a escala do item antigo do mesmo grau e tipo,
    ajustada pela forca do item no L2 (P. Atk, M. Atk ou P. Def / mediana do grau e tipo). Assim o combate nao muda de equilibrio.
  - start: o kit inicial do L2 de cada classe base (aCis data/xml/classes, <items>).
  - migra: id antigo -> item do L2 (mesmo nome; senao o mais barato do mesmo tipo e grau), para os personagens que ja existem.
  - modelo: o .glb que o jogo ja tem para o mesmo item ou tipo/grau (os modelos do L2 entram na fase 3).
Uso (na pasta prototipo):  python tools/l2_dados/gerar_itens_jogo.py"""
import os, re, json, statistics
AQUI = os.path.dirname(os.path.abspath(__file__)); PROTO = os.path.dirname(os.path.dirname(AQUI))
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
F = json.load(open(os.path.join(AQUI, 'mapa_itens_foco.json'), encoding='utf8'))['itens']
VELHO = json.load(open(os.path.join(AQUI, 'itens_antigos.json'), encoding='utf8'))      # o itens.json de antes (itens nossos com raridade): base da escala e da migracao
GR = {'NG': 'sem', 'D': 'D', 'C': 'C', 'B': 'B', 'A': 'A', 'S': 'S'}      # [humanos 04/12] todos os graus
SLOT = {'rhand': 'weapon', 'lrhand': 'weapon', 'lhand': 'shield', 'head': 'helmet', 'chest': 'chest', 'fullarmor': 'chest', 'legs': 'legs', 'gloves': 'gloves', 'feet': 'boots',
        'neck': 'neck', 'rear;lear': 'rear', 'rfinger;lfinger': 'rfinger'}
ARMAS_LUTA = {'arma 1 mao', 'espada 2 maos', 'maca 2 maos', 'adaga', 'espadas duplas', 'arco', 'lanca'}      # [humanos 04/12] armas de cada classe humana
EQUIP = {'elmo / luvas / botas', 'arma 1 mao', 'arma 1 mao (mago)', 'cajado (mago)', 'escudo', 'espada 2 maos', 'maca 2 maos', 'adaga', 'espadas duplas', 'arco', 'lanca', 'armadura heavy', 'armadura light', 'robe (mago)', 'joia'}
# escala do jogo atual (itens antigos) por tipo e grau
PERFIL = {
    'arma': {'sem': {'dano': 10}, 'D': {'dano': 20}, 'C': {'dano': 28}},
    'shield': {'sem': {'dano': 3, 'defesa': 5}, 'D': {'dano': 6, 'defesa': 5}, 'C': {'dano': 8, 'defesa': 8}},
    'helmet': {'sem': {'vida': 20, 'defesa': 2}, 'D': {'vida': 35, 'defesa': 4}, 'C': {'vida': 55, 'defesa': 6}},
    'chest': {'sem': {'vida': 40, 'defesa': 4}, 'D': {'vida': 70, 'defesa': 8}, 'C': {'vida': 110, 'defesa': 12}},
    'legs': {'sem': {'vida': 25, 'defesa': 3}, 'D': {'vida': 45, 'defesa': 5}, 'C': {'vida': 65, 'defesa': 7}},
    'gloves': {'sem': {'dano': 3, 'estamina': 4}, 'D': {'dano': 5, 'estamina': 7}, 'C': {'dano': 8, 'estamina': 10}},
    'boots': {'sem': {'estamina': 8, 'vida': 10}, 'D': {'estamina': 14, 'vida': 18}, 'C': {'estamina': 20, 'vida': 28}},
    'neck': {'sem': {'defesa': 2}, 'D': {'defesa': 3}, 'C': {'defesa': 4}},
    'rear': {'sem': {'defesa': 1.5}, 'D': {'defesa': 2}, 'C': {'defesa': 3}},
    'rfinger': {'sem': {'defesa': 1}, 'D': {'defesa': 1.5}, 'C': {'defesa': 2}}}
for _p in PERFIL.values():      # [humanos 04/12] graus B/A/S: a mesma escala, subindo como no L2 (C -> B ~+30%, A ~+60%, S ~+100%)
    for _g, _k in (('B', 1.3), ('A', 1.6), ('S', 2.0)): _p[_g] = {k: round(v * _k, 1) for k, v in _p['C'].items()}
MODELOS = {'bastard sword': 'assets/armas/bastard_sword.glb', 'samurai longsword': 'assets/armas/samurai_longsword.glb', 'ghost staff': 'assets/armas/ghost_staff.glb',
           "ghoul's staff": 'assets/armas/ghouls_staff.glb', 'cedar staff': 'assets/armas/cedar_staff.glb', 'composite shield': 'assets/armas/composite_shield.glb',
           'full plate shield': 'assets/armas/full_plate_shield.glb', 'round shield': 'assets/personagens/round_shield.glb', 'gladius': 'assets/personagens/gladius.glb'}
MOD_TIPO = {('sword', 'sem'): 'assets/personagens/gladius.glb', ('sword', 'D'): 'assets/armas/bastard_sword.glb', ('sword', 'C'): 'assets/armas/samurai_longsword.glb',
            ('staff', 'sem'): 'assets/armas/cedar_staff.glb', ('staff', 'D'): 'assets/armas/ghost_staff.glb', ('staff', 'C'): 'assets/armas/ghouls_staff.glb',
            ('shield', 'sem'): 'assets/personagens/round_shield.glb', ('shield', 'D'): 'assets/armas/composite_shield.glb', ('shield', 'C'): 'assets/armas/full_plate_shield.glb'}

def forca(x):      # o numero do L2 que define o item
    a = x['atributos']
    if x['categoria'] in ('arma 1 mao (mago)', 'cajado (mago)'): return a.get('mAtk', 0)
    if x['categoria'] in ARMAS_LUTA: return a.get('pAtk', 0)
    if x['categoria'] == 'joia': return a.get('mDef', 0)
    return a.get('pDef', 0)
itens = [x for x in F if x['categoria'] in EQUIP and x['grau'] in GR and x['parte'] in SLOT]
grupo = lambda x: (x['categoria'] if x['parte'] in ('rhand', 'lrhand') else SLOT[x['parte']] + ('_full' if x['parte'] == 'fullarmor' else ''), x['grau'])
MED = {}
for x in itens: MED.setdefault(grupo(x), []).append(forca(x))
MED = {k: statistics.median([v for v in L if v > 0] or [1]) for k, L in MED.items()}

bases = []
for x in sorted(itens, key=lambda x: (['NG', 'D', 'C', 'B', 'A', 'S'].index(x['grau']), x['id'])):
    slot = SLOT[x['parte']]; g = GR[x['grau']]; cat = x['categoria']
    tipo = 'staff' if cat in ('arma 1 mao (mago)', 'cajado (mago)') else ('sword' if slot == 'weapon' else None)
    r = max(0.6, min(1.4, forca(x) / MED[grupo(x)])) if forca(x) else 1.0
    if slot == 'weapon': perf = PERFIL['arma'][g]
    elif x['parte'] == 'fullarmor': perf = {k: PERFIL['chest'][g].get(k, 0) + PERFIL['legs'][g].get(k, 0) for k in set(PERFIL['chest'][g]) | set(PERFIL['legs'][g])}
    else: perf = PERFIL[slot][g]
    stats = {k: round(v * r, 1) for k, v in perf.items()}
    nome = x['nome'] + (' ' + x['extra'] if x.get('extra') else '')
    b = {'id': 'l2_%d' % x['id'], 'name': nome, 'slot': slot, 'grau': g, 'stats': stats,
         'l2': {'id': x['id'], 'tipo': cat, **({'arma': x['arma']} if slot == 'weapon' and x.get('arma') else {}), **{k: (int(v) if float(v).is_integer() else v) for k, v in x['atributos'].items() if k in ('pAtk', 'mAtk', 'pDef', 'mDef', 'pAtkSpd', 'rCrit', 'maxMp', 'maxHp', 'rEvas', 'accCombat')}},
         'preco': x['preco'], 'icone': x['icone'], 'desc': x.get('texto') or ''}
    if tipo: b['weapon'] = tipo
    if x['parte'] == 'fullarmor': b['full'] = True      # peca inteira (tira a calca)
    tp = {'HEAVY': 'heavy', 'LIGHT': 'light', 'MAGIC': 'robe'}.get(x.get('armadura'))
    if tp and slot in ('chest', 'legs'): b['tipo'] = tp      # heavy / light / robe (elmo, luvas e botas nao tem tipo no L2: servem em todos)
    if x.get('sets'): b['setL2'] = x['sets']
    if slot in ('weapon', 'shield'):
        mod = (x.get('modelo') or '').split('.')[-1]      # fase 3: o modelo do proprio item (assets/armas/l2/<modelo>.glb, tools/l2_dados/exportar_modelos_armas.py); sem ele, o glb que o jogo ja tinha
        b['modelo'] = ('assets/armas/l2/%s.glb?v=1' % mod) if mod and os.path.exists(os.path.join(PROTO, 'assets', 'armas', 'l2', mod + '.glb')) else (MODELOS.get(x['nome'].lower()) or MOD_TIPO.get((tipo or 'shield', g)))
    bases.append(b)
porId = {b['l2']['id']: b['id'] for b in bases}
# [humanos 04/12] espadas duplas do L2 = duas espadas de 1 mao ('Saber*Bastard Sword'): modelo = a da direita, modelo2 = a da esquerda
_mod1 = {}
for b in bases:
    if b['l2'].get('tipo') == 'arma 1 mao' and str(b.get('modelo') or '').startswith('assets/armas/l2/'): _mod1.setdefault(re.sub(r'[^a-z]', '', b['name'].split(' [')[0].lower()), b['modelo'])
for b in bases:
    if b['l2'].get('tipo') != 'espadas duplas' or '*' not in b['name']: continue
    d, e = [re.sub(r'[^a-z]', '', s.split(' [')[0].lower()) for s in b['name'].split('*', 1)]
    acha = lambda k: _mod1.get(k) or next((v for n, v in sorted(_mod1.items()) if k in n), None)      # 'Damascus' = 'Sword of Damascus'
    if acha(d) and acha(e): b['modelo'], b['modelo2'] = acha(d), acha(e)
bases = [b for b in bases if not (b['l2'].get('tipo') == 'espadas duplas' and '*' not in b['name'])]      # 'duplas' sem par (armas de monstro do aCis: Doll Knife, Monster Only...): fora

# kit inicial do L2 por classe base (aCis: <items> da 1a classe de cada arquivo)
START = {}
for arq, cid in [('humanFighter', 'humanfighter'), ('humanMystic', 'humanmystic'), ('elvenFighter', 'elvenfighter'), ('elvenMystic', 'elvenmystic'), ('darkFighter', 'darkfighter'), ('darkMystic', 'darkmystic')]:
    t = open(os.path.join(ACIS, 'classes', arq + '.xml'), encoding='utf8').read(); blk = t.split('</class>')[0]
    its = re.findall(r'<item id="(\d+)"([^>]*)>', blk)      # [05/12/2026] isEquipped="false" vai para o fim: o servidor equipa o 1o item de cada slot (lutador: Squire's Sword na mao, Dagger na mochila, como no L2)
    START[cid] = [porId[int(i)] for i, a in sorted(its, key=lambda x: 'isEquipped="false"' in x[1]) if int(i) in porId]
    if cid.endswith('fighter') and 13 in porId: START[cid].append(porId[13])      # [30/12/2026 dono] Short Bow na mochila: experimentar o arqueiro antes do nivel 20

# migracao dos itens antigos
def chave(b): return (b['slot'], b.get('grau', 'sem'), 'staff' if b.get('weapon') == 'staff' else (('sword' if b['l2'].get('tipo') == 'arma 1 mao' else 'outra') if b['slot'] == 'weapon' else None))      # [humanos 04/12] item antigo sem nome igual vira arma de 1 mao (nao adaga/arco)
MIGRA = {}
porNome = {re.sub(r'[^a-z]', '', b['name'].lower()): b['id'] for b in bases if ' ' not in b['name'][len(b['name'].split(' [')[0]):]}
for b in bases: porNome.setdefault(re.sub(r'[^a-z]', '', b['name'].lower()), b['id'])
for v in VELHO['bases']:
    n = re.sub(r'[^a-z]', '', v['name'].lower())
    if n in porNome: MIGRA[v['id']] = porNome[n]; continue
    g = v.get('grau', 'sem'); g = g if g in ('sem', 'D', 'C', 'B', 'A', 'S') else 'C'
    cand = [b for b in bases if chave(b) == (v['slot'], g, 'staff' if v.get('weapon') == 'staff' else ('sword' if v['slot'] == 'weapon' else None))]
    if cand: MIGRA[v['id']] = min(cand, key=lambda b: b['preco'])['id']

# [armadura por classe] migracao por tipo: item antigo (peitoral/calca) -> o item do L2 do mesmo grau e tipo (o servidor/cliente escolhem pelo tipo que a classe usa)
MIGRA_TIPO = {}
for v in VELHO['bases']:
    if v['slot'] not in ('chest', 'legs'): continue
    g = v.get('grau', 'sem'); g = g if g in ('sem', 'D', 'C') else 'C'
    for tp in ('heavy', 'light', 'robe'):
        cand = [b for b in bases if b['slot'] == v['slot'] and b['grau'] == g and b.get('tipo') == tp and not b.get('full')]
        if cand: MIGRA_TIPO.setdefault(v['id'], {})[tp] = min(cand, key=lambda b: b['preco'] or 1e9)['id']
# tipos de armadura por classe (aCis: maestria de cada classe - Heavy Armor Mastery, Light Armor Mastery, Robe Mastery; base = Armor Mastery)
LUTA, TANK, MAGO, MAGO_BASE, CURA = ['heavy', 'light'], ['heavy'], ['robe'], ['robe', 'light'], ['robe', 'light']
ARM_CLASSE = {}
for c in ('humanfighter', 'elvenfighter', 'darkfighter', 'l2fighter', 'guerreiro', 'guardiao'): ARM_CLASSE[c] = LUTA
for c in ('knight', 'elfknight', 'palusknight', 'paladin', 'darkavenger', 'templeknight', 'shillienknight', 'phoenixknight', 'hellknight', 'evastemplar', 'shillientemplar'): ARM_CLASSE[c] = TANK
for c in ('humanmystic', 'elvenmystic', 'darkmystic', 'l2mystic'): ARM_CLASSE[c] = MAGO_BASE
for c in ('humanwizard', 'elvenwizard', 'darkwizard', 'elemental', 'spellsinger', 'spellhowler', 'mago', 'necromancer', 'warlock', 'archmage', 'soultaker', 'arcanalord', 'elementalsummoner', 'mysticmuse', 'elementalmaster', 'phantomsummoner', 'stormscreamer', 'spectralmaster'): ARM_CLASSE[c] = MAGO
for c in ('cleric', 'bishop', 'clerico', 'prophet', 'cardinal', 'hierophant', 'elvenoracle', 'elvenelder', 'evassaint', 'shillienoracle', 'shillienelder', 'shilliensaint'): ARM_CLASSE[c] = CURA
for c in ('warrior', 'gladiator', 'warlord', 'duelist', 'dreadnought', 'swordsinger', 'swordmuse', 'bladedancer', 'spectraldancer'): ARM_CLASSE[c] = LUTA      # [humanos 04/12] mestrias do aCis
for c in ('rogue', 'treasurehunter', 'hawkeye', 'adventurer', 'sagittarius', 'elvenscout', 'plainswalker', 'silverranger', 'windrider', 'moonlightsentinel', 'assassin', 'abysswalker', 'phantomranger', 'ghosthunter', 'ghostsentinel'): ARM_CLASSE[c] = ['light']
J = {'_nota': 'Itens do L2 (gerado por tools/l2_dados/gerar_itens_jogo.py a partir de tools/l2_dados/mapa_itens_foco.json; dono 29/11/2026: sem raridade, igual ao L2). '
              'stats = escala do jogo ate a fase 5 (combate pelos numeros do L2, que ja estao em l2); start = kit inicial do L2 por classe; migra = item antigo -> item do L2.',
     'rarities': {'normal': {'name': 'Normal', 'css': '#e8e2d2', 'mult': 1.0, 'affixes': 0, 'weight': 1}},
     'stats': VELHO['stats'], 'affixes': VELHO['affixes'], 'slots': VELHO['slots'], 'graus': VELHO['graus'], 'conjunto': VELHO['conjunto'],
     'bases': bases, 'start': {'equip': {}, 'bag': []}, 'startL2': START, 'migra': MIGRA, 'migraTipo': MIGRA_TIPO, 'armaduraClasse': ARM_CLASSE, 'bagMax': VELHO['bagMax']}
txt = json.dumps(J, ensure_ascii=False, indent=1)
open(os.path.join(PROTO, 'data', 'itens.json'), 'w', encoding='utf8', newline='\n').write(txt + '\n')
from collections import Counter
print('bases', len(bases), dict(Counter((b['slot'], b['grau']) for b in bases)))
print('start', START); print('migra', len(MIGRA), 'de', len(VELHO['bases']), MIGRA)
