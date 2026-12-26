"""[23/12/2026] Habilidades NATIVAS dos mobs do L2 (dono: 'quero os mobs normais com suas habilidades ... mostrando onde vao pegar').
aCis (npcs/*.xml + skills/*.xml): qual skill e nivel cada mob tem, poder, MP, tempo, recarga e alcance. Cliente (classes_l2/fx_cliente.json): efeito de cada uma;
as que o cliente deixa sem efeito usam o da skill de jogador do mesmo nome (IRMA). Saida: data/skills_mobs.json. Uso (na pasta prototipo): python tools/l2_dados/skills_mobs.py
Marca no chao (nosso no-target): longe = faixa; perto = leque; area = circulo. Metros = unidades x 0,03 (escala das skills)."""
import re, glob, json
D = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\SourceV4\aCis_datapack\data\xml" + '\\'
IRMA = {4155: 1178, 4160: 1172, 4254: 1230, 4038: 1206, 4076: 1206, 4018: 1206, 4019: 1206}      # Twister, Aura Burn, Prominence, Wind Shackle (as duas que abaixam velocidade)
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
# [prime 26/12/2026] habilidades que o aCis dispara pelo script do chefe (ai/individual/QueenAnt.java), com a recarga (s) que usamos no lugar do sorteio por golpe: Brandish (em volta), Strike e Sprinkle (ferem e deixam lento)
EXTRA = {'l2_queen_ant': [(4017, 1, 9), (4018, 1, 7), (4019, 1, 12)]}
# [prime 26/12/2026] demais chefes (Orfen/Zaken/Baium.java; Gordon e o anjo pela lista do NPC). Extra de cada um: corpo = raio do chefe em metros (raio do aCis x 0,05); clipe = gesto do cliente (spatk01-04);
# fx = efeito nativo do cliente (os arquivos do L2 nao ligam efeito a skill desses chefes: usa o da skill nativa de mesma natureza); vida = so abaixo dessa fracao da vida (Baium.java)
FXC = {'preso': {'ca': ['bl_berserker_spirit_ca'], 'ta': ['at_shield_stun_ta']}, 'corte': {'ca': ['at_fatal_strike_ca'], 'ta': ['at_fatal_strike_ta']}, 'chao': {'ca': ['at_shock_blast_ca'], 'ta': ['at_shock_blast_ra']}, 'tele': {'ca': ['su_empower_ca'], 'ta': ['it_scroll_of_escape_ta']}}
EXTRA['l2_orfen'] = [(4063, 1, 8, dict(corpo=1.8, clipe='hab1', fx='corte')), (4064, 1, 16, dict(clipe='hab1', fx='preso', leva='perto', min=9, fala=1))]
EXTRA['l2_zaken'] = [(4220, 1, 7, dict(corpo=.8, clipe='hab1', fx='corte')), (4221, 1, 9, dict(corpo=.8, clipe='hab4', fx='corte')), (4218, 1, 11, dict(clipe='hab2', fx={'ca': ['mu_lilim_drain_boss_ca'], 'ta': ['mu_lilim_drain_boss_ta']})),
                     (4219, 1, 14, dict(clipe='hab2')), (4216, 1, 22, dict(clipe='hab3', fx='tele', leva='longe')), (4217, 1, 30, dict(clipe='hab3', fx='tele', leva='longe')), (4222, 1, 0, dict(clipe='hab3', fx='tele', so='pisca'))]
EXTRA['l2_cruel_rider'] = [(4174, 11, 300, dict(clipe='hab1', fx={'ca': ['wh_heal_ca'], 'ta': ['wh_shield_ta']})), (4177, 11, 25, dict(corpo=2.1, clipe='hab1', fx={'ca': ['su_empower_ca'], 'ta': ['su_detection_ta']})),
                           (4726, 11, 9, dict(corpo=2.1, clipe='hab2', fx={'ca': ['at_shock_blast_ca'], 'ta': ['at_stun_attack_ta']})), (4733, 11, 6, dict(corpo=2.1, clipe='hab2', fx='corte'))]
EXTRA['l2_archangel'] = [(4132, 1, 9, dict(corpo=1.5, clipe='hab1', fx='chao'))]
EXTRA['l2_baium'] = [(4128, 1, 14, dict(corpo=3.2, clipe='hab1', fx={'ca': [], 'ta': ['el_hurricane_ta']})), (4129, 1, 10, dict(corpo=3.2, clipe='hab2', fx='chao', varios=5)),
                     (4131, 1, 16, dict(clipe='hab4', fx='preso', vida=.75)), (4130, 1, 22, dict(clipe='hab3', fx={'ca': ['su_empower_ca'], 'ta': ['pm_lightening_strike_ta']}, vida=.5, varios=6))]
EXTRA['l2_raikel'] = [(4067, 4, 6, dict(corpo=1.4, clipe='hab1', fx='corte'))]      # Orfen.java: NPC Mortal Blow
# instante do golpe em cada gesto (AnimNotify_AttackShot do cliente). No Baium o gesto certo se confirma pela conta: duracao x instante = hitTime da skill (2,4 / 1,5 / 5,8 / 3,5 s)
GOLPE = {'l2_baium': {'hab1': .6, 'hab2': .37, 'hab3': .58, 'hab4': .7}, 'l2_zaken': {'hab1': .66, 'hab2': .5, 'hab3': .66, 'hab4': .39}, 'l2_orfen': {'hab1': .53}, 'l2_raikel': {'hab1': .57}, 'l2_cruel_rider': {'hab1': .6, 'hab2': .64}, 'l2_archangel': {'hab1': .55}}
IRMA[4219] = 1201      # Hold = Dryad Root
CTRL = {'PARALYZE': 'stun', 'ROOT': 'prende'}      # 30-120 s no L2; aqui 2 s certos (regra do Dragon Nest, a mesma do PvP)
TIPO.update(PARALYZE='ctrl', ROOT='ctrl', DRAIN='dano', DUMMY='ctrl', CANCEL='ctrl', BUFF='buff', RECALL='ctrl', INSTANT_JUMP='ctrl')
S, M = {}, {}
for t, T in mobs.items():
    x = T.get('l2') and NPC.get(str(T['l2']['id']))
    if not x: continue
    meus = {q[0] for q in EXTRA.get(t, [])}
    for i, lv, rec, op in [(int(a), int(b), 0, {}) for a, b in re.findall(r'<skill id="(\d+)" level="(\d+)"', x) if int(a) not in meus] + [(q + ({},))[:4] for q in EXTRA.get(t, [])]:
        b = SK[i][0] if i in SK else ''
        if val(b, 'skillType', lv) not in TIPO or (not rec and not op and val(b, 'skillType', lv) not in ('MDAM', 'PDAM', 'BLOW', 'HEAL', 'DEBUFF')) or val(b, 'operateType', lv) == 'OP_PASSIVE': continue
        tp = val(b, 'skillType', lv); k = '%d-%d' % (i, lv); alc = val(b, 'castRange', lv); area = val(b, 'skillRadius', lv) if 'AREA' in str(val(b, 'target', lv)) else 0
        f = FX.get(str(IRMA.get(i, i))) or {}
        S[k] = {'tipo': TIPO[tp], 'id': i, 'nome': SK[i][2], 'mag': 1 if val(b, 'isMagic', lv) == 'true' or val(b, 'skillType', lv) == 'MDAM' else 0, 'poder': val(b, 'power', lv), 'mp': val(b, 'mpConsume', lv) + val(b, 'mpInitialConsume', lv), 'hit': val(b, 'hitTime', lv) / 1000,
                'cd': val(b, 'reuseDelay', lv) / 1000, 'el': int(val(b, 'element', lv)), 'alc': round(max(alc * .03, 2.4), 2), 'marca': ['circ', round(area * .03, 2), 0] if area else ['rect', round(alc * .03, 2), 1.4] if alc > 150 else ['cone', round(max(alc * .03, 3), 2), .62],
                'fx': {q: f.get(q) or [] for q in ('ca', 'fl', 'ta')}}
        if tp == 'BLOW': S[k]['blow'] = 1
        if i in PROJ: S[k]['proj'] = PROJ[i]; S[k]['fx']['ta'] = ['at_fatal_strike_ta']      # o cliente nao tem efeito: flecha/lanca voando e o impacto do golpe fisico nativo
        if tp == 'HEAL': S[k]['marca'] = None
        if val(b, 'target', lv) == 'TARGET_AURA': r_ = round(val(b, 'skillRadius', lv) * .03 + 1.5, 2); S[k].update(alc=r_, marca=['aura', r_, 0]); S[k]['fx']['ta'] = ['at_fatal_strike_ta']      # em volta do chefe (1,5 m = o corpo dele)
        if rec: S[k]['cd'] = rec
        if tp == 'DEBUFF' or (rec and not op and '<effect ' in b):
            e = re.search(r'<effect .*?</effect>', b, re.S)[0]; n = lambda a: (lambda v: float(re.search(r'<table name="%s">([^<]*)<' % re.escape(v), b)[1].split()[lv - 1]) if v.startswith('#') else float(v))(re.search(a + r'="([^"]*)"', e)[1])
            S[k].update(st={re.search(r'stat="(\w+)"', e)[1]: ['mul', n('<mul [^>]*val')], 'grupo': ['set', re.search(r'stackType="([^"]*)"', e)[1]], 'ordem': ['set', int(n('stackOrder'))]}, dur=n('time'), nivel=int(val(b, 'magicLvl', lv)), dep=int(val(b, 'lvlDepend', lv)))
        if op:      # [prime] chefes
            c, alvo, raio = op.get('corpo', 0), str(val(b, 'target', lv)), round(val(b, 'skillRadius', lv) * .03, 2); q = S[k]; f = op.get('fx')
            if f: q['fx'] = dict({'ca': [], 'fl': [], 'ta': []}, **(FXC[f] if isinstance(f, str) else f))
            if alvo == 'TARGET_AURA': q.update(alc=round(raio + c, 2), marca=['aura', round(raio + c, 2), 0])
            elif alvo == 'TARGET_FRONT_AURA': q.update(alc=round(raio * .7, 2), marca=['cone', raio, .9], todos=1)
            elif i == 4221: q.update(alc=round(raio + c + 1, 2), marca=['cone', round(raio + c + 1, 2), 1.3], todos=1)      # area de 100 em volta do alvo, sem alcance: golpe largo na frente
            elif q['marca'] and q['marca'][0] == 'cone': q.update(alc=round(alc * .03 + c + 1, 2), marca=['cone', round(alc * .03 + c + 1.5, 2), .62])
            elif q['marca'] and q['marca'][0] == 'rect' and tp in ('ROOT', 'DUMMY'): q['marca'] = ['circ', 2.2, 0]      # magia que o L2 joga direto no alvo: circulo no pe dele
            if q['marca'] and alvo == 'TARGET_ONE' and q['marca'][0] == 'circ': q['um'] = 1
            for a in ('clipe', 'vida', 'varios', 'leva', 'fala', 'so', 'min'):
                if a in op: q[a] = op[a]
            q['golpe'] = GOLPE[t][op['clipe']]
            if tp in CTRL: q['cc'] = {'e': CTRL[tp], 't': 2}
            if tp == 'PDAM' and re.search('name="(Stun|Paralyze)"', b): q['cc'] = {'e': 'stun', 't': 2}
            if tp == 'DRAIN': q.update(roubo=val(b, 'absorbPart', lv), mpx=274, mag=1)
            if tp == 'CANCEL': q['cancela'] = 5
            if tp == 'BUFF': q.update(marca=None, dur=300, st={'pDef': ['mul', 1.5], 'grupo': ['set', 'pd_up'], 'ordem': ['set', 99]})
            if op.get('so') == 'pisca': q.update(tipo='pisca', marca=None)
        M.setdefault(t, []).append(k)
for k_, c_, g_ in (('4017-1', 'hab2', .51), ('4018-1', 'hab1', .76), ('4019-1', 'hab1', .76)): S[k_].update(clipe=c_, golpe=g_)      # Queen Ant: gestos spatk02 (1,3 s ate o golpe) e spatk01
json.dump({'_nota': __doc__.split('\n')[0], 'skills': S, 'mobs': M}, open('data/skills_mobs.json', 'w', encoding='utf8', newline='\n'), ensure_ascii=False, indent=1)
for k, v in S.items(): print(k, v)
print(M)
