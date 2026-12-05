"""Soulshot / Spiritshot do L2 (05/12/2026, dono: "nao deixar automatico; vender, dropar e brilho so ligado").
  Le do aCis quantos tiros cada arma gasta por ataque (items/*.xml -> <set name="soulshots"> e "spiritshots") para as armas do itens.json.
Saida: prototipo/data/l2_tiros.json  {armas: {id do L2: [soulshots, spiritshots]}}.  Uso (na pasta prototipo): python tools/l2_dados/extrair_tiros_l2.py"""
import re, os, glob, json
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml\items"
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
armas = {b['l2']['id'] for b in json.load(open(os.path.join(RAIZ, 'data', 'itens.json'), encoding='utf8'))['bases'] if b.get('slot') == 'weapon' and b.get('l2')}
out = {}
for f in glob.glob(os.path.join(ACIS, '*.xml')):
    for m in re.finditer(r'<item id="(\d+)" type="Weapon"[^>]*>(.*?)</item>', open(f, encoding='utf8').read(), re.S):
        i = int(m.group(1))
        if i not in armas: continue
        g = lambda k: int((re.search(r'<set name="%s" val="(\d+)"' % k, m.group(2)) or [0, 1])[1])
        out[str(i)] = [g('soulshots'), g('spiritshots')]
open(os.path.join(RAIZ, 'data', 'l2_tiros.json'), 'w', encoding='utf8', newline='\n').write(json.dumps({'_nota': 'Gerado por tools/l2_dados/extrair_tiros_l2.py (aCis): arma do L2 -> [soulshots, spiritshots] gastos por ataque.', 'armas': out}, separators=(',', ':')))
print('armas', len(out), 'de', len(armas))
