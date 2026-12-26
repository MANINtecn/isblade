"""Dano das skills de controle do escudo (dono 26/12/2026: "elas dao dano controlado, voce vai achar dentro do material do L2").
Interlude (aCis + cliente): Shield Stun e Shield Bash sao STUN e o "power 80" e a CHANCE de atordoar, sem dano. A base do Essence na maquina do dono traz as MESMAS skills (92 e 352, mesma divisao de niveis)
com <PhysicalDamage power>. A escala das duas bases e diferente; a regua e o Tribunal (400), skill de espada dos mesmos tanks, que existe nas duas: potencia = Essence x Tribunal Interlude / Tribunal Essence no nivel.
Abaixo do Nv 55 (sem Tribunal): razao fixa do Nv 55 (2,4) do 40 em diante e a da Power Strike (1,5) ate o 36.
As outras skills de controle (Shackle, Arrest, Sleep, Horror, Dryad Root, Shock Stomp...) nao tem dano em nenhuma das bases. Idempotente.
Uso (na pasta prototipo): python tools/classes_l2/dano_controle.py"""
import glob, json, re, xml.etree.ElementTree as ET
B = 'C:/TECX SOFTHOUSE/L2 IKARUS INTERCROW/'
def acha(pasta, i):
    for f in glob.glob(B + pasta + '/*.xml'):
        for s in ET.parse(f).getroot().iter('skill'):
            if s.get('id') == str(i): return s
def ess(i):      # {nivel da skill: (nivel magico, potencia)}
    s = acha('L2 essence Sourcer + Geodata/Server/game/data/stats/skills', i); tab = lambda e: {int(v.get('level')): float(v.text) for v in e.findall('value')}
    pw = next(e for e in s.iter('effect') if e.get('name') == 'PhysicalDamage').find('power'); ml = tab(s.find('magicLevel')); return {n: (int(ml[n]), p) for n, p in tab(pw).items() if n in ml}
def inter(i):
    s = acha('L2 IKARUS PVP 300x/SourceV4/aCis_datapack/data/xml/skills', i); T = {t.get('name'): t.text.split() for t in s.iter('table')}; g = {x.get('name'): x.get('val') for x in s.findall('set')}
    return dict(zip(map(int, T[g['magicLvl']]), map(float, T[g['power']])))
TE, TI = {m: p for m, p in ess(400).values()}, inter(400); RAZ = {m: TE[m] / TI[m] for m in TI if m in TE}
def razao(m): return 1.5 if m <= 36 else RAZ[min(RAZ, key=lambda k: (abs(k - m), k))]
E92 = ess(92); BASH = {m: p for m, p in E92.values()}
n = 0
for f in sorted(glob.glob('data/armas/*.json')):
    t = o = open(f, 'rb').read().decode('utf8')
    for s in json.loads(t).get('skills', []):
        i = (s.get('l2') or {}).get('id')
        if i not in (92, 352) or s['l2'].get('tipo') != 'STUN': continue
        L = s['l2']['niveis']
        if i == 92: v = [[c[0], round(E92[k + 1][1] / razao(E92[k + 1][0]))] for k, c in enumerate(L)]
        else: v = [[77, round(BASH[77] / razao(77))]]
        i0 = t.index('"name": "%s"' % s['name']); i1 = t.find('"name": "', i0 + 9); i1 = len(t) if i1 < 0 else i1; b = t[i0:i1]
        b = re.sub(r'"niveis": \[\[\d+, \d+\](?:, \[\d+, \d+\])*\], "_dc": 1, ', '', b)
        b = re.sub(r'("dmg": )[\d.]+', r'\g<1>%d' % v[-1][1], b, count=1); b = b.replace('"sono":', '"niveis": ' + json.dumps(v) + ', "_dc": 1, "sono":', 1); t = t[:i0] + b + t[i1:]; n += 1; ult = v
        if i == 92: v92 = v
    if t != o: json.loads(t); open(f, 'wb').write(t.encode('utf8'))
print('skills com dano:', n, '| Shield Stun', v92[::6] + v92[-1:], '| Shield Bash', round(BASH[77] / razao(77)))
