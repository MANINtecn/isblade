"""Ajustes que voltam aos numeros do aCis (26/12/2026, auditoria das skills). Idempotente; mexe so no trecho da skill, sem reescrever o arquivo.
Snipe (313) e Rapid Fire (413): 120 s (estava 20 min). Freezing Shackle (1183) e Decay (1233): 15 ticks de 1 s (estava 10 de 3 s). Restore Life (1258) e Mass Resurrection (1254): alcance 600 = 18 m. Focus Chance (356): critico pelo lado do golpe.
Uso (na pasta prototipo): python tools/classes_l2/ajustes_nativos.py"""
import glob, json, re
DOT = {77: 1155, 94: 1410, 108: 1620, 118: 1770}
n = 0
for f in sorted(glob.glob('data/armas/*.json')):
    t = o = open(f, 'rb').read().decode('utf8'); J = json.loads(t)
    ini = [m.start() for m in re.finditer(r'\n    \{', t)]; blocos = [(a, b) for a, b in zip(ini, ini[1:] + [len(t)])]
    for a, b in reversed(blocos):
        s = t[a:b]; m = re.search(r'"id": (\d+)', s); nome = (re.search(r'"name": "([^"]+)"', s) or [0, ''])[1]; novo = s
        if nome in ('Snipe', 'Rapid Fire'): novo = re.sub(r'"dur": 1200\b', '"dur": 120', s)
        elif nome in ('Freezing Shackle', 'Decay'):
            novo = re.sub(r'"ticks": \[[^\]]*\]', '"ticks": [' + ', '.join(map(str, range(15))) + ']', s); novo = re.sub(r'"peso": \[[^\]]*\]', '"peso": [' + ', '.join(['1'] * 15) + ']', novo)
            for k, v in DOT.items(): novo = re.sub(r'(\[\s*\d+,\s*)%d(\s*\])' % (k * 10), r'\g<1>%d\2' % v, novo)
        elif nome in ('Restore Life', 'Mass Resurrection'): novo = re.sub(r'"range": 6(\.0)?\b', '"range": 18.0', s)
        elif nome == 'Focus Chance': novo = re.sub(r'"marca": (\[\s*)"set"', r'"focoLado": \1"add"', s)      # critico +60% por tras, +30% de lado, -30% de frente
        if novo != s: t = t[:a] + novo + t[b:]; n += 1; print(f[11:], nome)
    if t != o: json.loads(t); open(f, 'wb').write(t.encode('utf8'))
print('skills ajustadas:', n)
