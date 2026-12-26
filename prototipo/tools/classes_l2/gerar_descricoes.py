"""data/skills_desc.json: texto de cada skill do L2 para a janela de Habilidades (dono 26/12/2026: "nao consigo clicar nelas e abrir a descricao").
Fontes: descricoes_l2.py (com o "Aqui:") e descricoes_l2b.txt (id|texto), as duas traducoes do skillname-e.dat do cliente. Confere se alguma skill do jogo ficou sem texto.
Uso (na pasta prototipo): python tools/classes_l2/gerar_descricoes.py"""
import os, sys, json, glob
A = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(A, '..', '..', 'data'); sys.path.insert(0, A)
from descricoes_l2 import D
T = {str(k): v for k, v in D.items()}
for l in open(os.path.join(A, 'descricoes_l2b.txt'), encoding='utf8'):
    if '|' in l: i, t = l.rstrip('\n').split('|', 1); T[i] = t
import re
ACENTO = dict(p.split(':') for p in 'ageis:ágeis agua:água ate:até conjuracao:conjuração critico:crítico destruicao:destruição evasao:evasão explosao:explosão folego:fôlego ha:há instantanea:instantânea instantaneo:instantâneo invocacao:invocação ja:já lanca:lança magica:mágica magico:mágico maldicao:maldição mecanica:mecânica nao:não possivel:possível precisao:precisão pressao:pressão proprio:próprio proximos:próximos proximo:próximo recuperacao:recuperação regeneracao:regeneração remocao:remoção repoe:repõe resistencia:resistência so:só varios:vários voce:você'.split())
def acentua(t): return re.sub(r'[A-Za-z]+', lambda m: (lambda v: v[0].upper() + v[1:] if v and m.group(0)[0].isupper() else v or m.group(0))(ACENTO.get(m.group(0).lower())), t)
PRONTA = {}
usa, falta = {}, set()
for f in glob.glob(os.path.join(P, 'armas', '*.json')):
    J = json.load(open(f, encoding='utf8'))
    for s in J.get('skills', []) + (J.get('passivas') or []):
        i = (s.get('l2') or {}).get('id') or s.get('id')
        if not isinstance(i, int): continue
        PRONTA[str(i)] = PRONTA.get(str(i)) or s.get('pronta') is not False
        if s.get('desc') and s['desc'] != s.get('name') and str(i) not in T: continue
        if str(i) in T: usa[str(i)] = T[str(i)]
        else: falta.add((i, s.get('name')))
for i in usa:
    if PRONTA.get(i): usa[i] = re.sub(r' ?Aqui: em breve \([^)]*\)\.?', '', usa[i])      # a skill ja existe no jogo
    usa[i] = acentua(usa[i]).replace('golpe a frente', 'golpe à frente').replace('resistência a remoção', 'resistência à remoção')
json.dump(usa, open(os.path.join(P, 'skills_desc.json'), 'w', encoding='utf8', newline='\n'), ensure_ascii=False, indent=0, sort_keys=True)
print(len(usa), 'textos | sem texto:', sorted(falta))
