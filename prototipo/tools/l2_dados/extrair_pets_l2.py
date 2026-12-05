"""Servitors do L2 (pets 05/12/2026, dono: "matar os humanos": Summoner, Necromancer, Dark Avenger com os pets do L2).
  Le do aCis o status de cada NPC que as skills SUMMON das classes chamam (data/armas/*.json -> suporte.npcs) e do cliente (npcgrp) a malha.
Saida: prototipo/data/l2_pets.json  {npcs: {id: {nome, nivel, hp, mp, pAtk, pDef, mAtk, mDef, atkSpd, runSpd, crit, str..men, tipo}}, tipos: {tipo: {name, modelo, altura, speed, rec, size, css}}}
  tipo = 'pet_<malha>' (o jogo desenha o pet com o mesmo codigo dos mobs; modelo = assets/mobs/modelos/l2_<malha>.glb, exportado por
  tools/blender_mobs/exportar_mobs_dion.py com MOBS_TAB=pets_l2.json).
Uso (na pasta prototipo): python tools/l2_dados/extrair_pets_l2.py"""
import re, os, glob, json, sys
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml\npcs"
NPCGRP = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2"
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
M_UU = 2.25 / 44.5                                                     # metros do jogo por unidade do L2 (humano do L2 = 44,5 uu = 2,25 m)
sys.path.insert(0, NPCGRP); import npcgrp72
GRP = open(os.path.join(NPCGRP, 'npcgrp_dec.bin'), 'rb').read()
ids = set()
for f in glob.glob(os.path.join(RAIZ, 'data', 'armas', '*.json')):
    for s in json.load(open(f, encoding='utf8')).get('skills', []):
        su = s.get('suporte') or {}
        if su.get('tipo') == 'invoca': ids.update(n for _, n in su['npcs'])
XML = {}
for f in glob.glob(os.path.join(ACIS, '*.xml')):
    for m in re.finditer(r'<npc id="(\d+)" name="([^"]*)"[^>]*>(.*?)</npc>', open(f, encoding='utf8', errors='replace').read(), re.S):
        if int(m.group(1)) in ids: XML[int(m.group(1))] = (m.group(2), m.group(3))
modelos = {os.path.splitext(os.path.basename(q))[0] for q in glob.glob(os.path.join(RAIZ, 'assets', 'mobs', 'modelos', '*.glb'))}
npcs, tipos, falta = {}, {}, []
for i in sorted(ids):
    if i not in XML: falta.append(i); continue
    nome, c = XML[i]; g = lambda k, d=0: float((re.search(r'<set name="%s" val="([^"]+)"' % k, c) or [0, d])[1])
    L = npcgrp72.extrai(GRP, i); mesh = L[2].split('.', 1)[1] if L else ''; md = 'l2_' + mesh.replace('_m00', '')
    if md not in modelos: falta.append((i, md)); md = 'l2_cat_the_cat'
    tp = 'pet_' + md[3:]
    s = {k: round(g(k), 2) for k in ('hp', 'mp', 'pAtk', 'pDef', 'mAtk', 'mDef', 'atkSpd', 'runSpd', 'crit', 'str', 'con', 'dex', 'int', 'wit', 'men')}
    s.update(nome=nome, nivel=int(g('level', 1)), tipo=tp); npcs[str(i)] = s
    if tp not in tipos:
        alt = round(2 * g('height', 20) * M_UU, 2)
        tipos[tp] = {'name': nome, 'modelo': md, 'altura': alt, 'size': round(alt / 2, 2), 'speed': round(s['runSpd'] * M_UU, 2), 'rec': 1.0, 'wind': .3, 'range': 2, 'hp': 1, 'dmg': 0, 'css': '#9fe0ff', 'pet': 1}
open(os.path.join(RAIZ, 'data', 'l2_pets.json'), 'w', encoding='utf8', newline='\n').write(json.dumps({'_nota': 'Gerado por tools/l2_dados/extrair_pets_l2.py (aCis + npcgrp): NPCs invocados pelas skills SUMMON e o modelo de cada um.', 'mUU': M_UU, 'npcs': npcs, 'tipos': tipos}, separators=(',', ':'), ensure_ascii=False))
print('npcs', len(npcs), 'tipos', sorted(tipos), 'falta', falta)
