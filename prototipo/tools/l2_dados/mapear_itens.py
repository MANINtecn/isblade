"""MAPA DOS ITENS DO L2 (dono 29/11/2026: levantar armas, sets e consumiveis do L2 para extrair e usar, tudo igual ao L2).
Junta, por item (nada inventado):
  - servidor aCis (data/xml/items/*.xml + armorSets.xml): tipo, grau, parte do corpo, tipo de arma/armadura/consumivel, atributos (pAtk, mAtk, pDef...),
    preco, peso, soulshots/spiritshots gastos, skill do consumivel e recarga; sets (pecas, escudo e skill do bonus);
  - cliente Interlude: nome, texto e bonus de set (itemname-e.dat); icone; modelo 3D e textura (weapongrp.dat: a arma; armorgrp.dat: a peca em cada raca/sexo).
Marca o FOCO atual (4 magos + 4 tanks ate o Nv 40 = graus sem grau, D e C) e o que ja existe no jogo (data/itens.json, pelo nome).
Saida: tools/l2_dados/mapa_itens.json (todos) e tools/l2_dados/mapa_itens_foco.json (so o foco, para a pagina de revisao).
Uso (na pasta prototipo):  python tools/l2_dados/mapear_itens.py"""
import os, re, sys, json, glob, struct
AQUI = os.path.dirname(os.path.abspath(__file__)); PROTO = os.path.dirname(os.path.dirname(AQUI))
sys.path.insert(0, os.path.join(PROTO, 'tools', 'classes_l2'))
from mapa_fx_cliente import dat413, CLI
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"

# ---- aCis: itens ----
IT = {}
for f in glob.glob(os.path.join(ACIS, 'items', '*.xml')):
    s = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<item id="(\d+)" type="(\w+)" name="([^"]*)"\s*/?>(.*?)(?=<item id=|</list>)', s, re.S):
        b = m.group(4); st = dict(re.findall(r'<set name="(\w+)" val="([^"]*)"', b))
        at = {k: float(v) for k, v in re.findall(r'<(?:set|add|baseadd) stat="(\w+)" val="([-\d.]+)"', b)}
        IT[int(m.group(1))] = {'id': int(m.group(1)), 'classe': m.group(2), 'nome_acis': m.group(3), 'icone': st.get('icon'), 'grau': st.get('crystal_type', 'NG'),
            'parte': st.get('bodypart'), 'arma': st.get('weapon_type'), 'armadura': st.get('armor_type'), 'etc': st.get('etcitem_type'),
            'preco': int(st.get('price', 0) or 0), 'peso': int(st.get('weight', 0) or 0), 'ss': int(st.get('soulshots', 0) or 0), 'sps': int(st.get('spiritshots', 0) or 0),
            'skill': st.get('item_skill'), 'recarga_s': int(st.get('reuse_delay', 0) or 0) / 1000 or None, 'empilha': st.get('is_stackable') == 'true', 'atributos': at}
SETS = []
for m in re.finditer(r'<armorset name="([^"]+)" chest="(\d+)" legs="(\d+)" head="(\d+)" gloves="(\d+)" feet="(\d+)" skillId="(\d+)" shield="(\d+)" shieldSkillId="(\d+)" enchant6Skill="(\d+)"', open(os.path.join(ACIS, 'armorSets.xml'), encoding='utf8').read()):
    n, ch, lg, hd, gl, ft, sk, sh, shs, e6 = m.groups()
    SETS.append({'nome': n, 'pecas': [int(x) for x in (ch, lg, hd, gl, ft) if x != '0'], 'escudo': int(sh) or None, 'skill': int(sk), 'skillEscudo': int(shs) or None, 'skillEnc6': int(e6) or None})
DO_SET = {}
for k, S in enumerate(SETS):
    for p in S['pecas'] + ([S['escudo']] if S['escudo'] else []): DO_SET.setdefault(p, []).append(S['nome'])

# ---- cliente: nomes e textos (itemname-e.dat; registro: id, nome, nome extra, texto, popup, ids do set, bonus, ids do escudo, bonus do escudo, 2 vazios, nivel do enc., bonus do enc.) ----
d = dat413(os.path.join(CLI, 'system', 'itemname-e.dat'))
def ascf(o):
    b = d[o]; neg = b & 0x80; v = b & 0x3f; o += 1; sh = 6
    if b & 0x40:
        while True:
            c = d[o]; o += 1; v |= (c & 0x7f) << sh; sh += 7
            if not c & 0x80: break
    if neg: s = d[o:o + v * 2].decode('utf-16le', 'replace'); o += v * 2
    else: s = d[o:o + v].decode('latin1'); o += v
    return s.rstrip('\x00'), o
def us(o):
    L = struct.unpack_from('<I', d, o)[0]; return d[o + 4:o + 4 + L].decode('utf-16le', 'replace').rstrip('\x00'), o + 4 + L
o = 4; NOME = {}
for _ in range(struct.unpack_from('<I', d, 0)[0]):
    iid = struct.unpack_from('<I', d, o)[0]; o += 4
    nm, o = us(o); ad, o = us(o); de, o = ascf(o); o += 4; ex = []
    for t in 'AAAAAAUA':
        if t == 'U': ex.append(struct.unpack_from('<I', d, o)[0]); o += 4
        else: s, o = ascf(o); ex.append(s)
    NOME[iid] = {'nome': nm, 'extra': ad, 'texto': de, 'setBonus': ex[1], 'setBonusEscudo': ex[3], 'setEnc': ex[7]}

# ---- cliente: modelo e textura (pelos textos de cada registro; o icone liga ao item do aCis) ----
def textos(arq):
    b = dat413(os.path.join(CLI, 'system', arq))
    return [m.group().decode('utf-16le') for m in re.finditer(rb'(?:[\x20-\x7e]\x00){4,}', b)]
MOD = {}
S = textos('weapongrp.dat'); ant = 0
for i, s in enumerate(S):
    if s.startswith('icon.') and i and not S[i - 1].startswith('icon.'):
        bloco = S[ant:i]; ms = [x for x in bloco if re.match(r'^[A-Za-z_0-9]+\.[A-Za-z_0-9]+$', x) and 'Tex' not in x.split('.')[0] and not x.startswith(('icon.', 'dropitems'))]
        tx = [x for x in bloco if 'Tex.' in x]
        MOD.setdefault(s.lower(), {'modelo': ms[-1] if ms else None, 'textura': tx[-1] if tx else None}); ant = i + 1
RACAS = ['MFighter', 'FFighter', 'MDarkElf', 'FDarkElf', 'MDwarf', 'FDwarf', 'MElf', 'FElf', 'MMagic', 'FMagic', 'MOrc', 'FOrc', 'MShaman', 'FShaman']
S = textos('armorgrp.dat'); i = 0
while i < len(S):
    if S[i].startswith('icon.') and (i == 0 or not S[i - 1].startswith('icon.')):
        ic = S[i].lower(); j = i + 1; R = {}
        while j < len(S) and not S[j].startswith('dropitems.') and not (S[j].startswith('icon.')):
            x = S[j]; pk = x.split('.')[0]
            rc = next((r for r in RACAS if j + 1 < len(S) and r.lower() == S[j + 1].split('.')[0].lower()), None)      # o cliente escreve alguns nomes em minusculas (mfighter.mfighter_m001_t06_u)
            if rc and pk.lower() in ('fighter', 'darkelf', 'dwarf', 'elf', 'magic', 'orc', 'shaman'):
                R[rc] = [x, S[j + 1]]; j += 2; continue
            j += 1
        MOD.setdefault(ic, {})['racas'] = R; i = j; continue
    i += 1

# ---- categoria, foco e o que ja tem no jogo ----
def categoria(it):
    n = (it['nome_acis'] or '').lower(); c, a, p = it['classe'], it['arma'], it['parte']
    if c == 'Weapon':
        at = it['atributos']; mag = at.get('pAtk', 0) > 0 and at.get('mAtk', 0) / at['pAtk'] >= (0.9 if it['grau'] == 'NG' else 0.75 if it['grau'] in ('D', 'C') else 0.6)      # arma de mago no L2: M. Atk/P. Atk >= 0,9 (sem grau) ou 0,75 (D/C); as de luta ficam em ate 0,83 (sem grau) e 0,65 (D/C)
        if a in ('SWORD', 'BLUNT') and p == 'rhand': return 'arma 1 mao (mago)' if mag else 'arma 1 mao'
        if a in ('BLUNT', 'BIGBLUNT') and p == 'lrhand' and mag: return 'cajado (mago)'
        return {'BIGSWORD': 'espada 2 maos', 'BIGBLUNT': 'maca 2 maos', 'DAGGER': 'adaga', 'DUAL': 'espadas duplas', 'BOW': 'arco', 'POLE': 'lanca', 'DUALFIST': 'luvas de luta', 'FIST': 'luvas de luta'}.get(a, 'outra arma')
    if c == 'Armor':
        if p == 'lhand': return 'escudo'
        if p in ('neck', 'rear;lear', 'rfinger;lfinger'): return 'joia'
        if p in ('hair', 'hairall', 'face', 'alldress'): return 'acessorio'
        if it['armadura'] == 'PET' or p in ('wolf', 'hatchling', 'strider', 'babypet'): return 'pet'
        if p in ('head', 'gloves', 'feet') and it['armadura'] in (None, 'NONE'): return 'elmo / luvas / botas'      # no L2 essas pecas nao tem tipo (heavy/light/robe)
        return {'HEAVY': 'armadura heavy', 'LIGHT': 'armadura light', 'MAGIC': 'robe (mago)'}.get(it['armadura'], 'roupa')
    if 'soulshot' in n: return 'soulshot'
    if 'spiritshot' in n: return 'spiritshot'
    e = it['etc']
    if e in ('SCRL_ENCHANT_WP', 'SCRL_ENCHANT_AM', 'BLESS_SCRL_ENCHANT_WP', 'BLESS_SCRL_ENCHANT_AM'): return 'encantamento'
    return {'POTION': 'pocao', 'SCROLL': 'pergaminho', 'ELIXIR': 'elixir', 'HERB': 'erva', 'ARROW': 'flecha', 'MATERIAL': 'material', 'RECIPE': 'receita', 'QUEST': 'quest'}.get(e, 'outro')
FOCO_CAT = {'elmo / luvas / botas', 'arma 1 mao', 'arma 1 mao (mago)', 'cajado (mago)', 'escudo', 'espada 2 maos', 'maca 2 maos', 'adaga', 'espadas duplas', 'arco', 'lanca', 'flecha', 'armadura heavy', 'armadura light', 'robe (mago)', 'joia', 'soulshot', 'spiritshot', 'encantamento', 'pocao', 'pergaminho', 'elixir', 'erva'}
GRAUS_FOCO = {'NG', 'D', 'C', 'B', 'A', 'S'}      # [humanos 04/12] todos os graus e as armas de cada classe humana (arco, adaga, duas espadas, lanca, 2 maos)
NO_JOGO = {}
try:
    for b in json.load(open(os.path.join(PROTO, 'data', 'itens.json'), encoding='utf8'))['bases']: NO_JOGO[re.sub(r'[^a-z]', '', b['name'].lower())] = b['id']
    for k, v in json.load(open(os.path.join(PROTO, 'data', 'loja.json'), encoding='utf8')).get('consumiveis', {}).items(): NO_JOGO[re.sub(r'[^a-z]', '', v.get('nome', '').lower())] = k
except Exception as e: print('aviso: nao li os itens do jogo', e)
SAI = []
MOD_NOME = {}      # variantes com SA (mesmo nome) herdam o modelo do item base; 'rangesample' e um modelo de teste do cliente
for iid, it in sorted(IT.items()):
    cl = NOME.get(iid, {}); m = MOD.get((it['icone'] or '').lower(), {})
    it.update({'nome': cl.get('nome') or it['nome_acis'], 'texto': cl.get('texto', ''), 'setBonus': cl.get('setBonus') or None, 'setBonusEscudo': cl.get('setBonusEscudo') or None, 'setEnc': cl.get('setEnc') or None,
               'sets': DO_SET.get(iid), 'modelo': m.get('modelo'), 'textura': m.get('textura'), 'racas': m.get('racas') or None, 'categoria': categoria(it)})
    if it['modelo'] and 'rangesample' not in it['modelo']: MOD_NOME.setdefault(it['nome'], (it['modelo'], it['textura']))
    elif it['nome'] in MOD_NOME: it['modelo'], it['textura'] = MOD_NOME[it['nome']]
    especial = it['classe'] in ('Weapon', 'Armor') and (it['preco'] == 0 or it['nome'].startswith(('Shadow Item', "Traveler's")) or it['nome'].strip() in ('', '0'))      # item com tempo, premio de quest/iniciante: fora do equipamento normal
    it['especial'] = especial or None
    if it['classe'] == 'Weapon' and not (it.get('atributos') or {}).get('pAtk'): especial = True      # [humanos 04/12] armas sem atributos no aCis (Infinity, armas de heroi): fora
    it['foco'] = it['categoria'] in FOCO_CAT and not especial and (it['grau'] in GRAUS_FOCO or it['categoria'] in ('pocao', 'pergaminho', 'erva'))
    it['no_jogo'] = NO_JOGO.get(re.sub(r'[^a-z]', '', it['nome'].lower()))
    SAI.append(it)
json.dump({'sets': SETS, 'itens': SAI}, open(os.path.join(AQUI, 'mapa_itens.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
F = [x for x in SAI if x['foco']]
json.dump({'sets': [S for S in SETS if any(p in {x['id'] for x in F} for p in S['pecas'])], 'itens': F}, open(os.path.join(AQUI, 'mapa_itens_foco.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
from collections import Counter
print('itens', len(SAI), '| foco', len(F), '| com modelo', sum(1 for x in SAI if x['modelo'] or x['racas']), '| sets', len(SETS))
print('foco por categoria e grau:', sorted(Counter((x['categoria'], x['grau']) for x in F).items()))
print('ja no jogo:', [(x['nome'], x['no_jogo']) for x in SAI if x['no_jogo']][:40])
