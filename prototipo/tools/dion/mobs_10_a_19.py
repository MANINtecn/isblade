"""[30/12/2026] Mais lugares de caca do Nv 10 ao 19 em Dion (dono: 'a gente tem pouca referencia' entre o canto dos iniciantes e os Nv 20-24).
Mobs REAIS da mesma floresta dos elfos dos que ja estavam la (aCis spawnlist 20_19 e 21_19), todos com malha e textura que o jogo ja tem (npcgrp conferido).
Rodar uma vez na pasta prototipo: python tools/dion/mobs_10_a_19.py ; depois extrair_status_l2.py, extrair_progressao.py, skills_mobs.py e gerar_mapa_dion.py."""
import json, re
NOVOS = [('Kaboo Orc Fighter', 20471, 10, 500, 'l2_kaboo_orc_fighter_leader'), ('Kaboo Orc Fighter Lieutenant', 20473, 11, 0, 'l2_kaboo_orc_fighter_leader'), ('Dryad', 20013, 13, 0, 'l2_dryad_elder'),
         ('Crimson Spider', 20460, 15, 500, 'l2_hook_spider'), ('Pincer Spider', 20466, 17, 500, 'l2_hook_spider'), ('Lirein', 20036, 18, 500, 'l2_lirein_elder')]
slug = lambda s: 'l2_' + re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')
hpC = lambda L: 150 + 10 * L + 0.003 * L * L
dmgC = lambda L: 5 + 0.65 * L + 0.0008 * L * L
def troca(f, a, n):
    b = open(f, 'rb').read(); nl = b'\r\n' if b.count(b'\r\n') > b.count(b'\n') / 2 else b'\n'; a = a.encode().replace(b'\n', nl); n = n.encode().replace(b'\n', nl)
    assert b.count(a) == 1, (f, b.count(a), a[:60]); open(f, 'wb').write(b.replace(a, n))
D = json.load(open('data/dungeon.json', encoding='utf8'))['mobs']; txt = ''
for nome, i, nv, ag, irmao in NOVOS:
    m = json.loads(json.dumps(D[irmao])); m.update(name=nome, hp=round(hpC(nv)), dmg=round(dmgC(nv)), xp=max(1, round(nv * .9))); m['l2'].update(id=i, nivel=nv, aggro=ag)
    txt += '    "%s": %s,\n' % (slug(nome), '\n    '.join(json.dumps(m, indent=2, ensure_ascii=False).split('\n')))
troca('data/dungeon.json', '    "l2_kracha": {\n', txt + '    "l2_kracha": {\n')
troca('data/progressao.json', '"l2_kaboo_orc_fighter_leader": [12, 1],', ''.join('"%s": [%d, 1], ' % (slug(n), nv) for n, _, nv, _, _ in NOVOS) + '"l2_kaboo_orc_fighter_leader": [12, 1],')
s = json.load(open('data/sons_mobs_l2.json', encoding='utf8')); s = s if NOVOS[0][4] in s else s.get('morte', {})
b = open('data/sons_mobs_l2.json', encoding='utf8', newline='').read()
for nome, _, _, _, irmao in NOVOS: b = re.sub(r'"%s": ("[^"]+")' % irmao, lambda m: m.group(0) + ', "%s": %s' % (slug(nome), m.group(1)), b, count=1)
open('data/sons_mobs_l2.json', 'w', encoding='utf8', newline='').write(b); json.loads(b)
# lugares: do canto dos iniciantes (oeste) para os Nv 20-24 (leste), nivel subindo; chao plano, alcancado a pe e a 34 m ou mais de qualquer outro grupo
L = [('Kaboo Orc Fighter', 66, 155, -53.4), ('Kaboo Orc Fighter', 90, 158, -50.56), ('Kaboo Orc Fighter Lieutenant', 102, 119, -50.6), ('Kaboo Orc Fighter Lieutenant', 111, 170, -50.24), ('l2_kaboo_orc_fighter_leader', 108, 143, -50.56),
     ('Dryad', 129, 155, -51.08), ('Dryad', 126, 122, -50.4), ('l2_dryad_elder', 144, 137, -51.72), ('Crimson Spider', 147, 170, -51.04), ('Crimson Spider', 156, 116, -50.28), ('l2_hook_spider', 162, 152, -52.2), ('l2_hook_spider', 168, 182, -50.08),
     ('Pincer Spider', 174, 131, -51.52), ('Pincer Spider', 183, 164, -50.64), ('Lirein', 189, 113, -51.4), ('Lirein', 195, 143, -51.12), ('l2_lirein_elder', 210, 125, -53.04), ('l2_lirein_elder', 198, 182, -48.56)]
AG = {slug(n): ag for n, _, _, ag, _ in NOVOS}; AG.update(l2_kaboo_orc_fighter_leader=500, l2_lirein_elder=500, l2_dryad_elder=0, l2_hook_spider=0)
sp = ''
for n, x, z, h in L:
    t = n if n.startswith('l2_') else slug(n); sp += '    {"tipo": "%s", "n": 3, "raio": 6, "agr": %d, "x": %s, "z": %s, "h": %s, "so": 1},\n' % (t, 1 if AG[t] else 0, x, z, h)
b = open('data/spots.json', 'rb').read(); k = b.index(b'    {"tipo": "l2_kracha"'); nl = b'\r\n' if b[k - 2:k] == b'\r\n' else b'\n'
open('data/spots.json', 'wb').write(b[:k] + sp.encode().replace(b'\n', nl) + b[k:].replace(b'"chefe": true, "resp": 240', b'"chefe": true, "resp": 120', 1))
print('ok', len(NOVOS), 'mobs', len(L), 'lugares')
