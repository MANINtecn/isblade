"""Peso de cada item do L2 (aCis data/xml/items/*.xml: <set name="weight" .../>), para a carga do inventario (InventoryWnd/InvenWeight).
So os itens que o jogo usa: data/itens.json (bases com l2.id) e os consumiveis da loja (data/loja.json -> consumiveis -> l2).
Saida: prototipo/data/l2_pesos.json  { "<id do L2>": peso }.  Uso: python tools/l2_dados/extrair_pesos_l2.py"""
import re, os, glob, json
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
RAIZ = os.path.join(os.path.dirname(__file__), '..', '..')
quer = {b['l2']['id'] for b in json.load(open(os.path.join(RAIZ, 'data', 'itens.json'), encoding='utf8'))['bases'] if b.get('l2') and b['l2'].get('id')}
quer |= {c['l2'] for c in json.load(open(os.path.join(RAIZ, 'data', 'loja.json'), encoding='utf8')).get('consumiveis', {}).values() if c.get('l2')}
quer.add(57)                                                   # adena (peso 0)
peso = {}
for f in glob.glob(os.path.join(ACIS, 'items', '*.xml')):
    for m in re.finditer(r'<item id="(\d+)"[^>]*>(.*?)</item>', open(f, encoding='utf8').read(), re.S):
        i = int(m.group(1))
        if i in quer:
            w = re.search(r'name="weight" val="(\d+)"', m.group(2)); peso[str(i)] = int(w.group(1)) if w else 0
json.dump(dict(sorted(peso.items(), key=lambda kv: int(kv[0]))), open(os.path.join(RAIZ, 'data', 'l2_pesos.json'), 'w', encoding='utf8'), separators=(',', ':'))
print('pesos', len(peso), 'de', len(quer), '| sem peso no aCis:', sorted(quer - {int(k) for k in peso})[:20])
