"""Listas de drop do L2 (aCis) dos mobs do jogo (fase 5, dono 02/12/2026: drop igual ao L2).
  npcs/*.xml -> <drops><category id=N><drop itemid min max chance(1/1.000.000)>. Fica so o que o jogo tem: equipamentos do itens.json (l2.id) e os consumiveis do loja.json.
  Categoria 0 = adena (ja tratada em progressao.js) e -1 = spoil (sem mecanica ainda): ignoradas. Cada categoria sorteia no maximo 1 item (soma das chances x RateDropItems).
Saida: prototipo/data/l2_drops.json.  Uso: python tools/l2_dados/extrair_drops_l2.py"""
import re, os, glob, json
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
RAIZ = os.path.join(os.path.dirname(__file__), '..', '..')
D = json.load(open(os.path.join(RAIZ, 'data', 'dungeon.json'), encoding='utf8'))['mobs']
bases = json.load(open(os.path.join(RAIZ, 'data', 'itens.json'), encoding='utf8'))['bases']
loja = json.load(open(os.path.join(RAIZ, 'data', 'loja.json'), encoding='utf8'))['consumiveis']
equip = {b['l2']['id'] for b in bases if b.get('l2')}
cons = {c['l2'] for c in loja.values() if c.get('l2')}
ids = {m['l2']['id']: k for k, m in D.items() if m.get('l2')}
out = {}; tot = 0
for f in glob.glob(os.path.join(ACIS, 'npcs', '*.xml')):
    t = open(f, encoding='utf8').read()
    for m in re.finditer(r'<npc id="(\d+)" name="([^"]+)"[^>]*>(.*?)</npc>', t, re.S):
        if int(m.group(1)) not in ids: continue
        cats = []
        for c in re.finditer(r'<category id="(-?\d+)">(.*?)</category>', m.group(3), re.S):
            if int(c.group(1)) <= 0: continue
            dr = [[int(a), int(b), int(c2), int(d)] for a, b, c2, d in re.findall(r'<drop itemid="(\d+)" min="(\d+)" max="(\d+)" chance="(\d+)"', c.group(2)) if int(a) in equip or int(a) in cons]
            if dr: cats.append(dr); tot += len(dr)
        if cats: out[ids[int(m.group(1))]] = cats
open(os.path.join(RAIZ, 'data', 'l2_drops.json'), 'w', encoding='utf8', newline='\n').write(json.dumps({'_nota': 'Gerado por tools/l2_dados/extrair_drops_l2.py (aCis). mob -> categorias -> [itemid, min, max, chance em 1/1.000.000]; so equipamentos e consumiveis que o jogo tem.', 'mobs': out}, separators=(',', ':')))
print('mobs com drop', len(out), 'de', len(ids), '| entradas', tot)
