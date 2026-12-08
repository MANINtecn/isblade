"""Guardas NPC da siege de Dion (castelo do servidor): posicoes, tipos e status do aCis.
Uso (na pasta prototipo): python tools/siege/gerar_guardas.py  ->  data/siege_guardas.json (servidor/siege_guardas.js simula, cidade.html desenha).
So os grupos 'siege_warfare_start' (castelo sem dono de cla). Coordenadas = mundo da cidade, com o mesmo ajuste dos portoes."""
import json, os, xml.etree.ElementTree as ET
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DP = r'C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 INTERLUDE ACIS\aCis_datapack\data\xml'
ARMA = lambda g, osso, tam: {'url': 'assets/armas/l2/%s.glb?v=1' % g, 'osso': osso, 'tam': tam}
ESPADA = ARMA('long_sword_m00_wp', 'Bip01_R_Hand', 1.0)
CLASSE = {
    'cavaleiro': [ARMA('sword_of_revolution_m00_wp', 'Bip01_R_Hand', 1.05), ARMA('round_shield_m00_sh', 'Shield_Bone|Bip01_L_Forearm', 0.7)],
    'lanca': [ARMA('bech_de_corbin_m00_wp', 'Bip01_R_Hand', 1.9)],
    'espada': [ESPADA],
    'arco': [ARMA('long_bow_m00_wp', 'Bow_Bone|Bip01_L_Hand', 1.35)],
    'mago': [ARMA('cedar_staff_m00_wp', 'Bip01_R_Hand', 1.3)],
}
NPC = {35106: 'cavaleiro', 35107: 'cavaleiro', 35108: 'cavaleiro', 35121: 'cavaleiro', 35109: 'mago', 35110: 'mago', 35122: 'mago', 35123: 'mago',
       35111: 'lanca', 35124: 'lanca', 35125: 'lanca', 35113: 'espada', 35126: 'espada', 35114: 'arco', 35127: 'arco'}
dados = {}
for n in ET.parse(os.path.join(DP, 'npcs', '35000-35999.xml')).getroot():
    i = int(n.get('id'))
    if i in NPC: dados[i] = (n.get('name'), n.get('title') or '', {e.get('name'): e.get('val') for e in n.findall('set')})
tipos = {}
for i, cl in NPC.items():
    nome, titulo, s = dados[i]
    longe = cl in ('arco', 'mago')
    T = {'name': nome, 'hp': round(float(s['hp'])), 'dmg': 60, 'speed': 3.6, 'range': 16 if longe else (3.0 if cl == 'lanca' else 2.0), 'wind': 0.6,
         'rec': round(max(0.6, 500 / float(s['atkSpd']) - 0.6), 2), 'size': 1.15, 'altura': round(float(s['height']) * 0.098, 2), 'css': '#c8a060', 'xp': 0, 'armor': False,
         'modelo': 'npc_a_mageguild_teacher_MHuman' if cl == 'mago' else 'npc_guard_MHuman', 'npc': True, 'armas': CLASSE[cl], 'visao': 16 if longe else 11,
         'atk': 'Magic01_1HS' if cl == 'mago' else ('Atk01_Bow' if cl == 'arco' else ('Atk01_Pole' if cl == 'lanca' else 'Atk01_1HS')),
         'l2': {'id': i, 'nivel': int(s['level']), 'tipo': 'SiegeGuard'},
         'st': {'pAtk': round(float(s['pAtk'])), 'mAtk': round(float(s['mAtk'])), 'pDef': round(float(s['pDef'])), 'mDef': round(float(s['mDef'])), 'atkSpd': round(float(s['atkSpd']))}}
    if longe: T.update({'ranged': True, 'keep': 6, 'projSpeed': 16})
    tipos['guarda_%d' % i] = T
grupos = []
for m in ET.parse(os.path.join(DP, 'spawnlist', '20_22.xml')).getroot().iter('npcmaker'):
    if not m.get('name', '').startswith('dion_siege') or not m.get('spawnTime', '').startswith('siege_warfare_start'): continue
    L = []
    for q in m.iter('npc'):
        x, y, z, h = (int(v) for v in q.get('pos').split(';')[:4])
        L.append(['guarda_%s' % q.get('id'), round(0.0399816 * x - 646.29 + 1500, 1), round(0.0399659 * y - 5869.74, 1), round(0.0425944 * z + 83.809, 1), h])
    grupos.append({'nome': m.get('name'), 'guardas': L})
json.dump({'_nota': 'Gerado por tools/siege/gerar_guardas.py a partir do aCis.', 'tipos': tipos, 'grupos': grupos},
          open(os.path.join(PROTO, 'data', 'siege_guardas.json'), 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print(len(tipos), 'tipos,', len(grupos), 'grupos,', sum(len(g['guardas']) for g in grupos), 'guardas')
