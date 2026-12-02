"""Calculadora da fase 5: numeros reais do L2 (aCis) para PvP e PvE. So leitura; nao mexe no jogo."""
import json, glob, re, math, statistics, os, sys
ROOT = r"C:\TECX SOFTHOUSE\IS ONLINE\prototipo"
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
bases = json.load(open(ROOT + r"\data\itens.json", encoding='utf8'))['bases']
prog = json.load(open(ROOT + r"\data\l2_progressao.json", encoding='utf8'))

STR = lambda v: 1.036 ** (v - 34.845)
INT = lambda v: 1.020 ** (v - 31.375)
CON = lambda v: 1.030 ** (v - 27.632)
MEN = lambda v: 1.010 ** (v - 44.0)
lvm = lambda l: (l + 89) / 100

# templates (humanFighter / humanMystic do aCis)
TPL = {
  'fighter': dict(str=40, con=43, int=21, men=25, pAtk=4, pDef=80, mAtk=6, mDef=41, naked=dict(chest=31, legs=18, helmet=12, gloves=8, boots=7)),
  'mystic':  dict(str=22, con=27, int=41, men=39, pAtk=4, pDef=54, mAtk=6, mDef=41, naked=dict(chest=15, legs=8, helmet=12, gloves=8, boots=7)),
}
def hp_tab(nome):
    t = open(ACIS + r"\classes\%s.xml" % nome, encoding='utf8').read()
    return [float(x) for x in re.search(r'hpTable="([^"]+)"', t).group(1).split(';')]
HPF, HPM = hp_tab('humanFighter'), hp_tab('humanMystic')

def melhor(slot, grau, tipo=None, key='pDef', filtro=None):
    c = [b for b in bases if b['slot'] == slot and b['grau'] == grau and (tipo is None or b.get('tipo') == tipo) and (not filtro or filtro(b))]
    c = [b for b in c if b.get('l2', {}).get(key)]
    return max(c, key=lambda b: b['l2'][key]) if c else None

def build(cls_tpl, grau, armor, weapon_filter, lv, wkey='pAtk'):
    t = TPL[cls_tpl]; d = t['pDef']; pieces = {}
    for s in ('chest', 'legs', 'helmet', 'gloves', 'boots'):
        # peca inteira cobre calca: ignorado aqui (usa conjunto de pecas separadas ou full do melhor)
        b = melhor(s, grau, armor if s in ('chest', 'legs') else None)
        if b: pieces[s] = b['name']; d += b['l2']['pDef'] - t['naked'][s]
    w = melhor('weapon', grau, key=wkey, filtro=weapon_filter)
    return dict(t=t, pDef=d * lvm(lv), pDefRaw=d, w=w, pieces=pieces)

def pAtk(b, lv):
    t = b['t']; return (t['pAtk'] + b['w']['l2']['pAtk']) * STR(t['str']) * lvm(lv)
def mAtk(b, lv):
    t = b['t']; return (t['mAtk'] + b['w']['l2']['mAtk']) * INT(t['int']) * lvm(lv)
def mDef(b, lv):
    t = b['t']; return t['mDef'] * MEN(t['men']) * lvm(lv)

def show(titulo, A):
    print('  %-26s arma=%-28s pecas=%s' % (titulo, A['w']['name'], ','.join(A['pieces'].values())))

out = {}
for lv, grau in ((20, 'D'), (40, 'C')):
    print('\n=== Nv %d, equipamento grau %s, sem soulshot, sem buff ===' % (lv, grau))
    pal = build('fighter', grau, 'heavy', lambda b: b['l2'].get('tipo') == 'arma 1 mao', lv)
    wiz = build('mystic', grau, 'robe', lambda b: b.get('weapon') == 'staff', lv, 'mAtk')
    for a in (pal, wiz):
        if not a['w']: print('sem arma', a['t']); sys.exit()
    show('Paladin', pal); show('Mago', wiz)
    hpP, hpW = HPF[lv - 1], HPM[lv - 1]
    pa = pAtk(pal, lv); ma = mAtk(wiz, lv)
    print('  Paladin  P.Atk %.0f  P.Def %.0f  M.Def %.0f  HP %.0f' % (pa, pal['pDef'], mDef(pal, lv), hpP))
    print('  Mago     M.Atk %.0f  P.Def %.0f  M.Def %.0f  HP %.0f  (P.Atk cajado %.0f)' % (ma, wiz['pDef'], mDef(wiz, lv), hpW, pAtk(wiz, lv)))
    hit_pal_wiz = 70 * pa / wiz['pDef']
    hit_wiz_pal_basic = 70 * pAtk(wiz, lv) / pal['pDef']
    pw = 21  # poder de uma skill magica de nivel medio (ex.: Wind Strike ~ 27 a 40; usado so como referencia)
    mag_wiz_pal = 91 * math.sqrt(ma) * pw / mDef(pal, lv)
    print('  Golpe normal Paladin->Mago  %.0f  (%.1f golpes p/ matar)' % (hit_pal_wiz, hpW / hit_pal_wiz))
    print('  Golpe normal Mago->Paladin  %.0f  (%.1f golpes)' % (hit_wiz_pal_basic, hpP / hit_wiz_pal_basic))
    print('  Wind Strike (poder %d) Mago->Paladin %.0f (%.1f magias; sem SpS)  | com SpS %.0f (%.1f)' % (pw, mag_wiz_pal, hpP / mag_wiz_pal, mag_wiz_pal * 2, hpP / mag_wiz_pal / 2))
    print('  Skill fisica poder 100 Paladin->Mago  %.0f (%.1f)' % (70 * (pa / (pa) * (pAtk(pal, lv) + 100)) / wiz['pDef'] if False else 70 * (pAtk(pal, lv) + 100 * STR(40) * lvm(lv)) / wiz['pDef'], 0))
    out[lv] = dict(pa=pa, hpP=hpP, hpW=hpW)

# mobs reais do jogo por nivel
mobs = []
for f in glob.glob(ACIS + r"\npcs\*.xml"):
    t = open(f, encoding='utf8').read()
    for m in re.finditer(r'<npc id="(\d+)" name="([^"]+)"[^>]*>(.*?)</npc>', t, re.S):
        body = m.group(3)
        if 'name="type" val="Monster"' not in body: continue
        g = lambda k: float(re.search(r'name="%s" val="([\d.]+)"' % k, body).group(1)) if re.search(r'name="%s" val="([\d.]+)"' % k, body) else None
        mobs.append(dict(name=m.group(2), lv=int(g('level')), hp=g('hp'), pAtk=g('pAtk'), pDef=g('pDef'), mDef=g('mDef'), atkSpd=g('atkSpd'), exp=g('exp')))
print('\nmobs no aCis:', len(mobs))
print('\n=== Mobs reais por nivel (mediana) ===')
for lv in (5, 10, 15, 20, 25, 30, 35, 40):
    ms = [m for m in mobs if m['lv'] == lv and m['hp']]
    if not ms: continue
    md = lambda k: statistics.median(m[k] for m in ms)
    print('  Nv %2d (%3d mobs) HP %6.0f  P.Atk %5.0f  P.Def %4.0f  M.Def %4.0f' % (lv, len(ms), md('hp'), md('pAtk'), md('pDef'), md('mDef')))
    if lv in (20, 40):
        gr = 'D' if lv == 20 else 'C'
        pal = build('fighter', gr, 'heavy', lambda b: b['l2'].get('tipo') == 'arma 1 mao', lv)
        wiz = build('mystic', gr, 'robe', lambda b: b.get('weapon') == 'staff', lv, 'mAtk')
        hit = 70 * pAtk(pal, lv) / md('pDef'); mg = 91 * math.sqrt(mAtk(wiz, lv)) * 21 / md('mDef')
        tk = 70 * md('pAtk') / pal['pDef']; tkw = 70 * md('pAtk') / wiz['pDef']
        print('     Paladin acerta %.0f -> %.1f golpes p/ matar | mob acerta o Paladin %.0f (%.0f golpes p/ morrer) e o Mago %.0f (%.0f golpes)' % (hit, md('hp') / hit, tk, HPF[lv - 1] / tk, tkw, HPM[lv - 1] / tkw))
        print('     Mago magia poder 21 acerta %.0f -> %.1f magias p/ matar' % (mg, md('hp') / mg))
