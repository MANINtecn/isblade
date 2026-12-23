"""[23/12/2026] Habilidades NATIVAS dos mobs do L2 (dono: 'quero os mobs normais com suas habilidades ... mostrando onde vao pegar').
aCis (npcs/*.xml + skills/*.xml): qual skill e nivel cada mob tem, poder, MP, tempo, recarga e alcance. Cliente (classes_l2/fx_cliente.json): efeito de cada uma;
as que o cliente deixa sem efeito usam o da skill de jogador do mesmo nome (IRMA). Saida: data/skills_mobs.json. Uso (na pasta prototipo): python tools/l2_dados/skills_mobs.py
Marca no chao (nosso no-target): longe = faixa; perto = leque; area = circulo. Metros = unidades x 0,03 (escala das skills)."""
import re, glob, json
D = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\SourceV4\aCis_datapack\data\xml" + '\\'
IRMA = {4155: 1178, 4160: 1172, 4254: 1230, 4038: 1206, 4076: 1206}      # Twister, Aura Burn, Prominence, Wind Shackle (as duas que abaixam velocidade)
PROJ = {4040: 'flecha', 4124: 'lanca'}; TIPO = {'MDAM': 'dano', 'PDAM': 'dano', 'BLOW': 'dano', 'HEAL': 'cura', 'DEBUFF': 'deb'}
sk = ''.join(open(f, encoding='utf8').read() for f in glob.glob(D + 'skills/*.xml')); SK = {int(m[1]): m for m in re.finditer(r'<skill id="(\d+)" levels="\d+" name="([^"]*)".*?</skill>', sk, re.S)}
npc = ''.join(open(f, encoding='utf8').read() for f in glob.glob(D + 'npcs/*.xml')); NPC = {m[1]: m[0] for m in re.finditer(r'<npc id="(\d+)".*?</npc>', npc, re.S)}
FX = json.load(open('tools/classes_l2/fx_cliente.json', encoding='utf8')); mobs = json.load(open('data/dungeon.json', encoding='utf8'))['mobs']
def val(b, k, lv, pad=0):
    m = re.search(r'<set name="%s" val="([^"]*)"' % k, b)
    if not m: return pad
    v = m[1]
    if v.startswith('#'): v = re.search(r'<table name="%s">([^<]*)<' % re.escape(v), b)[1].split()[lv - 1]
    try: return float(v)
    except ValueError: return v
S, M = {}, {}
for t, T in mobs.items():
    x = T.get('l2') and NPC.get(str(T['l2']['id']))
    if not x: continue
    for i, lv in re.findall(r'<skill id="(\d+)" level="(\d+)"', x):
        i, lv = int(i), int(lv); b = SK[i][0] if i in SK else ''
        if val(b, 'skillType', lv) not in TIPO: continue
        tp = val(b, 'skillType', lv); k = '%d-%d' % (i, lv); alc = val(b, 'castRange', lv); area = val(b, 'skillRadius', lv) if 'AREA' in str(val(b, 'target', lv)) else 0
        f = FX.get(str(IRMA.get(i, i))) or {}
        S[k] = {'tipo': TIPO[tp], 'id': i, 'nome': SK[i][2], 'mag': 1 if val(b, 'isMagic', lv) == 'true' or val(b, 'skillType', lv) == 'MDAM' else 0, 'poder': val(b, 'power', lv), 'mp': val(b, 'mpConsume', lv) + val(b, 'mpInitialConsume', lv), 'hit': val(b, 'hitTime', lv) / 1000,
                'cd': val(b, 'reuseDelay', lv) / 1000, 'el': int(val(b, 'element', lv)), 'alc': round(max(alc * .03, 2.4), 2), 'marca': ['circ', round(area * .03, 2), 0] if area else ['rect', round(alc * .03, 2), 1.4] if alc > 150 else ['cone', round(max(alc * .03, 3), 2), .62],
                'fx': {q: f.get(q) or [] for q in ('ca', 'fl', 'ta')}}
        if tp == 'BLOW': S[k]['blow'] = 1
        if i in PROJ: S[k]['proj'] = PROJ[i]; S[k]['fx']['ta'] = ['at_fatal_strike_ta']      # o cliente nao tem efeito: flecha/lanca voando e o impacto do golpe fisico nativo
        if tp == 'HEAL': S[k]['marca'] = None
        if tp == 'DEBUFF':
            e = re.search(r'<effect .*?</effect>', b, re.S)[0]; n = lambda a: (lambda v: float(re.search(r'<table name="%s">([^<]*)<' % re.escape(v), b)[1].split()[lv - 1]) if v.startswith('#') else float(v))(re.search(a + r'="([^"]*)"', e)[1])
            S[k].update(st={re.search(r'stat="(\w+)"', e)[1]: ['mul', n('<mul [^>]*val')], 'grupo': ['set', re.search(r'stackType="([^"]*)"', e)[1]], 'ordem': ['set', int(n('stackOrder'))]}, dur=n('time'), nivel=int(val(b, 'magicLvl', lv)), dep=int(val(b, 'lvlDepend', lv)))
        M.setdefault(t, []).append(k)
json.dump({'_nota': __doc__.split('\n')[0], 'skills': S, 'mobs': M}, open('data/skills_mobs.json', 'w', encoding='utf8', newline='\n'), ensure_ascii=False, indent=1)
for k, v in S.items(): print(k, v)
print(M)
