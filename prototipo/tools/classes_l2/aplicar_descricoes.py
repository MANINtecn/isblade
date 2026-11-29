"""Poe os dizeres originais do L2 (descricoes_l2.py) e os efeitos NATIVOS do mapa do cliente (fx_cliente.json) nas classes do L2 que nao saem do montar_magos.py (Sorcerer = data/armas/elemental.json).
Uso (na pasta prototipo):  python tools/classes_l2/aplicar_descricoes.py elemental"""
import os, re, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from descricoes_l2 import D
FX = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fx_cliente.json'), encoding='utf8'))
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for arma in sys.argv[1:]:
    p = os.path.join(PROTO, 'data', 'armas', arma + '.json'); J = json.load(open(p, encoding='utf8'))
    for s in ([J['basico']] if J.get('basico') else []) + J['skills']:
        i = (s.get('l2') or {}).get('id')
        if i in D and s is not J.get('basico'): s['desc'] = D[i]; print(arma, s['name'], '->', D[i][:70])
        f = FX.get(str(i))
        if f:
            s['fxl2'] = {c: f[c] for c in ('ca', 'fl', 'ta') if f[c]}
            if s.get('proj'): s['proj']['visual'] = 'l2:' + '+'.join(f['fl']) + '|' + '+'.join(f['ta']) + '|'      # so o nativo; sem 'fl' a magia acerta na hora (nada voando)
            print('   fx', s['name'], s['fxl2'])
    txt = json.dumps(J, indent=2, ensure_ascii=False); txt = re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]', r'[\1, \2]', txt)
    open(p, 'w', encoding='utf8', newline='\n').write(txt + '\n')
