"""Poe os dizeres originais do L2 (descricoes_l2.py) nas classes do L2 que nao saem do montar_magos.py (Sorcerer = data/armas/elemental.json).
Uso (na pasta prototipo):  python tools/classes_l2/aplicar_descricoes.py elemental"""
import os, re, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from descricoes_l2 import D
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for arma in sys.argv[1:]:
    p = os.path.join(PROTO, 'data', 'armas', arma + '.json'); J = json.load(open(p, encoding='utf8'))
    for s in J['skills']:
        i = (s.get('l2') or {}).get('id')
        if i in D: s['desc'] = D[i]; print(arma, s['name'], '->', D[i][:70])
    txt = json.dumps(J, indent=2, ensure_ascii=False); txt = re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]', r'[\1, \2]', txt)
    open(p, 'w', encoding='utf8', newline='\n').write(txt + '\n')
