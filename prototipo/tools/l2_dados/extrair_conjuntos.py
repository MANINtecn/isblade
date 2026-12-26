"""Bonus de set completo e defesa dos escudos do L2 (aCis: armorSets.xml, skills 3500-3625, items: rShld / sDef). Saida: data/l2_conjuntos.json
  sets: [{ n, p: {slot: id}, ops: [[stat, op, valor]], atr: {str: +n}, escudo: id, eops, e6: ops com todas as pecas +6 }]
  escudos: { id: [chance de bloqueio, defesa] }
Uso (na pasta prototipo): python tools/l2_dados/extrair_conjuntos.py"""
import glob, json, xml.etree.ElementTree as ET
D = 'C:/TECX SOFTHOUSE/L2 IKARUS INTERCROW/L2 IKARUS PVP 300x/SourceV4/aCis_datapack/data/xml'
S = {}
for f in glob.glob(D + '/skills/3[56]*.xml') or glob.glob(D + '/skills/*.xml'):
    for s in ET.parse(f).getroot().iter('skill'): S[s.get('id')] = s
ATR = {'STR', 'DEX', 'CON', 'INT', 'WIT', 'MEN'}
def ops(i):
    o, a = [], {}
    if i in (None, '0') or i not in S: return o, a
    for x in S[i].findall('for'):
        for c in x:
            st, v, op = c.get('stat'), float(c.get('val')), c.tag
            if st in ('breath', 'fall'): continue
            if op == 'sub': op, v = 'add', -v
            if op == 'addMul': op, v = 'mul', round(1 - v / 100, 4)
            if op == 'basemul': op = 'bmul'
            if st in ATR: a[st.lower()] = a.get(st.lower(), 0) + int(v)
            else: o.append([st, op, v])
    return o, a
sets = []
for a in ET.parse(D + '/armorSets.xml').getroot():
    p = {k: int(a.get(q)) for k, q in (('chest', 'chest'), ('legs', 'legs'), ('helmet', 'head'), ('gloves', 'gloves'), ('boots', 'feet')) if a.get(q) not in (None, '0')}
    o, at = ops(a.get('skillId')); eo, _ = ops(a.get('shieldSkillId')); e6, _ = ops(a.get('enchant6Skill')); s = {'n': a.get('name'), 'p': p, 'ops': o}
    if at: s['atr'] = at
    if a.get('shield') not in (None, '0'): s['escudo'] = int(a.get('shield')); s['eops'] = eo
    if e6: s['e6'] = e6
    sets.append(s)
E = {}
for f in glob.glob(D + '/items/*.xml'):
    for i in ET.parse(f).getroot().iter('item'):
        q = {c.get('stat'): float(c.get('val')) for x in i.findall('for') for c in x if c.tag == 'set' and c.get('stat') in ('rShld', 'sDef')}
        if q.get('rShld'): E[i.get('id')] = [q['rShld'], q.get('sDef', 0)]
json.dump({'_nota': 'aCis; gerado por tools/l2_dados/extrair_conjuntos.py', 'sets': sets, 'escudos': E}, open('data/l2_conjuntos.json', 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
B = {b['l2']['id'] for b in json.load(open('data/itens.json', encoding='utf8'))['bases']}
print(len(sets), 'sets,', len(E), 'escudos; sets com peca que o jogo nao tem:', [s['n'] for s in sets if not set(s['p'].values()) <= B]); print(sets[10], sorted({o[0] for s in sets for k in ('ops', 'eops', 'e6') for o in s.get(k, [])}))
