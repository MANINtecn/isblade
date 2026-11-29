"""MAPA DAS SKILLS ATE O NV 20 (dono 29/11/2026: "comecamos errado; mapear todas as skills ate o level 20 de todas as classes e racas").
Junta, por skill, tudo que vem do L2 (nada inventado):
  - servidor aCis (data/xml/classes + skills): em que classe/nivel aprende, tipo (ativa/passiva), alvo, alcance, raio, recarga, conjuracao, MP, poder por nivel, efeitos;
  - cliente Interlude (skillgrp.dat + skillname-e.dat): nome, texto, icone, magia ou fisica;
  - mapa de efeitos do cliente (fx_cliente.json, de mapa_fx_cliente.py): conjuracao (ca), o que voa (fl), no alvo (ta);
  - e a ADAPTACAO para o nosso jogo sem target (regra do dono: so tem projetil o que voa no L2; o resto acontece direto no alvo/ponto da mira).
Classes: as 9 classes base (Nv 1-19) + as 1as profissoes (skills do Nv 20).
Saida: tools/classes_l2/mapa_skills_nv20.json
Uso (na pasta prototipo):  python tools/classes_l2/mapear_nv20.py"""
import os, re, json, glob, struct, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
CLI = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"
NV, K = 20, 0.03
RACAS = {'humanFighter': ('Humano', 'Lutador', ['Warrior', 'Knight', 'Rogue']), 'humanMystic': ('Humano', 'Mistico', ['Human Wizard', 'Cleric']),
         'elvenFighter': ('Elfo', 'Lutador', ['Elf Knight', 'Elven Scout']), 'elvenMystic': ('Elfo', 'Mistico', ['Elven Wizard', 'Elven Oracle']),
         'darkFighter': ('Dark Elf', 'Lutador', ['Palus Knight', 'Assassin']), 'darkMystic': ('Dark Elf', 'Mistico', ['Dark Wizard', 'Shillien Oracle']),
         'orcFighter': ('Orc', 'Lutador', ['Orc Raider', 'Monk']), 'orcMystic': ('Orc', 'Mistico', ['Orc Shaman']),
         'dwarfFighter': ('Anao', 'Lutador', ['Scavenger', 'Artisan'])}

# ---- servidor: skills ----
SK = {}
for f in glob.glob(os.path.join(ACIS, 'skills', '*.xml')):
    s = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<skill id="(\d+)"[^>]*name="([^"]+)"[^>]*>(.*?)</skill>', s, re.S):
        b = m.group(3).split('<enchant1for>')[0]
        SK[int(m.group(1))] = {'nome': m.group(2), 'tab': {k: v.split() for k, v in re.findall(r'<table name="#(\w+)">\s*([^<]+)', b)},
                               'set': dict(re.findall(r'<set name="(\w+)" val="([^"]+)"', b)), 'corpo': b,
                               'efeitos': re.findall(r'<effect name="(\w+)"[^>]*?(?:time="(\d+)")?[^>]*?/?>', b)}
def val(sk, campo, nivel):
    v = sk['set'].get(campo)
    if v is None: return None
    if v.startswith('#'):
        L = sk['tab'].get(v[1:]); v = L[min(nivel, len(L)) - 1] if L else None
        if v is None: return None
    try: return float(v)
    except ValueError: return v

# ---- servidor: arvores (quem aprende o que e em que nivel) ----
APR = {}      # id -> [ {raca, tipo, classe, niveis:{lvl: minLvl}} ]
for arq, (raca, tipo, prof) in RACAS.items():
    t = open(os.path.join(ACIS, 'classes', arq + '.xml'), encoding='utf8').read()
    for nome, corpo in re.findall(r'<class><!-- (.*?) -->(.*?)</class>', t, re.S):
        base = nome == list(re.findall(r'<class><!-- (.*?) -->', t))[0]
        if not base and nome not in prof: continue
        for i, l, ml in re.findall(r'skill id="(\d+)" lvl="(\d+)"[^>]*minLvl="(\d+)"', corpo):
            if int(ml) > NV or (not base and int(ml) != NV): continue
            reg = next((r for r in APR.setdefault(int(i), []) if r['classe'] == nome), None)
            if not reg: reg = {'raca': raca, 'tipo': tipo, 'classe': nome, 'base': base, 'niveis': {}}; APR[int(i)].append(reg)
            reg['niveis'][int(l)] = int(ml)

# ---- cliente: skillgrp + skillname ----
from mapa_fx_cliente import dat413
g = dat413(os.path.join(CLI, 'system', 'skillgrp.dat')); n = struct.unpack_from('<I', g, 0)[0]; o = 4; GRP = {}
def us(o):
    L = struct.unpack_from('<I', g, o)[0]; return g[o + 4:o + 4 + L].decode('utf-16le', 'replace').rstrip('\x00'), o + 4 + L
for _ in range(n):
    sid, lv, op, mp, cr, cs = struct.unpack_from('<6I', g, o); ht = struct.unpack_from('<f', g, o + 24)[0]; im = struct.unpack_from('<I', g, o + 28)[0]; o += 32
    an, o = us(o); vis, o = us(o); ic, o = us(o); o += 24
    GRP[(sid, lv)] = {'op': op, 'mp': mp, 'cast_range': cr, 'cast_style': cs, 'hit_time': round(ht, 2), 'is_magic': im, 'anim': an, 'visual': vis, 'icone': ic}
d = dat413(os.path.join(CLI, 'system', 'skillname-e.dat'))
def ascf(o):
    b = d[o]; neg = b & 0x80; v = b & 0x3f; o += 1; sh = 6
    if b & 0x40:
        while True:
            c = d[o]; o += 1; v |= (c & 0x7f) << sh; sh += 7
            if not c & 0x80: break
    if neg: s = d[o:o + v * 2].decode('utf-16le', 'replace'); o += v * 2
    else: s = d[o:o + v].decode('latin1'); o += v
    return s.rstrip('\x00'), o
n = struct.unpack_from('<I', d, 0)[0]; o = 4; NOME = {}
for _ in range(n):
    sid, lv = struct.unpack_from('<2I', d, o); o += 8
    nm, o = ascf(o); de, o = ascf(o); _, o = ascf(o); _, o = ascf(o)
    NOME[(sid, lv)] = (nm, de)

FX = json.load(open(os.path.join(AQUI, 'fx_cliente.json'), encoding='utf8'))
from descricoes_l2 import D as DESC_PT
PROTO = os.path.dirname(os.path.dirname(AQUI))
NO_JOGO = {}
for f in glob.glob(os.path.join(PROTO, 'data', 'armas', '*.json')):
    try: J = json.load(open(f, encoding='utf8'))
    except Exception: continue
    for s in ([J['basico']] if J.get('basico') else []) + J.get('skills', []):
        i = (s.get('l2') or {}).get('id')
        if i: NO_JOGO.setdefault(i, []).append(os.path.basename(f)[:-5])

# efeitos do lineageeffect.u por NOME (so candidato, quando o cliente nao liga nenhum visual a skill)
_dec = os.path.join(os.environ.get('TEMP', '.'), 'l2fx_exp', 'lineageeffect_dec.u')
if not os.path.exists(_dec): os.makedirs(os.path.dirname(_dec), exist_ok=True); open(_dec, 'wb').write(bytes(x ^ 0xAC for x in open(os.path.join(CLI, 'system', 'lineageeffect.u'), 'rb').read()[28:]))
EFN = sorted(set(m.decode() for m in re.findall(rb'(?<![A-Za-z0-9_])[a-z]{2,3}_[a-z0-9_]{3,40}_(?:ca|cs|ta|fl|pr|ra|to|co)(?![A-Za-z0-9_])', open(_dec, 'rb').read())))
def por_nome(nm):
    sn = re.sub(r'[^a-z0-9]+', '_', nm.lower()).strip('_'); return [e for e in EFN if ('_' + sn + '_') in ('_' + e[e.index('_') + 1:]) ] if len(sn) > 3 else []
MAGIA = {0: 'fisica', 1: 'magica', 2: 'estatica', 3: 'danca/canto', 4: 'gatilho'}
def adapta(op, alvo, fx, sk_tipo):
    """como a skill mira no nosso jogo (sem target)"""
    if op == 'OP_PASSIVE': return 'passiva (sempre ativa, sem uso)'
    if op == 'OP_TOGGLE': return 'liga/desliga em voce'
    if alvo in ('TARGET_SELF',): return 'em voce'
    if alvo in ('TARGET_AURA', 'TARGET_FRONT_AURA', 'TARGET_BEHIND_AURA'): return 'em volta de voce (raio)'
    if alvo in ('TARGET_AREA', 'TARGET_FRONT_AREA', 'TARGET_BEHIND_AREA', 'TARGET_GROUND'): return 'area no ponto da mira'
    if alvo in ('TARGET_PARTY', 'TARGET_ALLY', 'TARGET_CLAN', 'TARGET_PARTY_MEMBER', 'TARGET_PARTY_OTHER'): return 'voce e o grupo'
    if alvo in ('TARGET_CORPSE_ALLY', 'TARGET_CORPSE_PLAYER', 'TARGET_CORPSE_MOB', 'TARGET_CORPSE', 'TARGET_AREA_CORPSE_MOB'): return 'corpo na mira'
    if alvo == 'TARGET_ONE':
        if sk_tipo in ('HEAL', 'HEAL_PERCENT', 'BUFF', 'MANAHEAL', 'MANARECHARGE', 'RECALL', 'CONT', 'NEGATE', 'CANCEL_DEBUFF', 'RESURRECT', 'COMBATPOINTHEAL', 'HOT', 'MPHOT'):
            return 'aliado da mira (ou voce)'
        return 'projetil na mira (algo voa no L2)' if fx and fx.get('fl') else 'direto no alvo da mira (nada voa no L2)'
    if alvo == 'TARGET_UNDEAD': return 'direto no alvo da mira (so morto-vivo)'
    if alvo == 'TARGET_PET': return 'no seu pet'
    if alvo == 'TARGET_UNLOCKABLE': return 'porta ou bau na mira'
    return 'a definir (' + str(alvo) + ')'

SAI = []
for sid, regs in sorted(APR.items()):
    sk = SK.get(sid); top = max(max(r['niveis']) for r in regs)
    if not sk: SAI.append({'id': sid, 'erro': 'sem xml no aCis'}); continue
    gr = GRP.get((sid, top)) or GRP.get((sid, 1)) or {}
    nm, txt = NOME.get((sid, 1), (sk['nome'], ''))
    op = sk['set'].get('operateType'); alvo = sk['set'].get('target'); tipo = sk['set'].get('skillType'); fx = FX.get(str(sid))
    rng = val(sk, 'castRange', top); rad = val(sk, 'skillRadius', top)
    SAI.append({
        'id': sid, 'nome': nm, 'texto_l2': txt, 'texto_pt': DESC_PT.get(sid), 'icone': gr.get('icone'),
        'aprende': [{'raca': r['raca'], 'tipo': r['tipo'], 'classe': r['classe'], 'base': r['base'], 'nivel_skill': sorted(r['niveis']), 'nivel_personagem': sorted(set(r['niveis'].values()))} for r in regs],
        'tipo': {'OP_ACTIVE': 'ativa', 'OP_PASSIVE': 'passiva', 'OP_TOGGLE': 'liga/desliga'}.get(op, op), 'skillType': tipo, 'magia': MAGIA.get(gr.get('is_magic'), gr.get('is_magic')),
        'alvo_l2': alvo, 'alcance_l2': rng, 'raio_l2': rad, 'alcance_m': round(rng * K, 1) if isinstance(rng, float) and rng > 0 else None, 'raio_m': round(rad * K, 1) if isinstance(rad, float) and rad > 0 else None,
        'recarga_s': (val(sk, 'reuseDelay', top) or 0) / 1000, 'conjuracao_s': (val(sk, 'hitTime', top) or 0) / 1000, 'mp': val(sk, 'mpConsume', top),
        'poder': [[r_ml, val(sk, 'power', lv)] for lv, r_ml in sorted(max((r['niveis'] for r in regs), key=len).items())] if 'power' in sk['set'] else None,
        'efeitos_l2': [{'nome': e, 'tempo_s': int(t) if t else None} for e, t in sk['efeitos']],
        'visual': fx, 'visual_por_nome': None if fx else (por_nome(nm) or None), 'animacao_corpo': {'anim': gr.get('anim'), 'cast_style': gr.get('cast_style')},
        'como_mira_aqui': adapta(op, alvo, fx, tipo), 'no_jogo_hoje': sorted(set(NO_JOGO.get(sid, [])))})
json.dump(SAI, open(os.path.join(AQUI, 'mapa_skills_nv20.json'), 'w', encoding='utf8'), indent=1, ensure_ascii=False)
from collections import Counter
print('skills:', len(SAI), '| tipos:', dict(Counter(s.get('tipo') for s in SAI)), '| mira:', dict(Counter(s.get('como_mira_aqui') for s in SAI)))
print('sem visual (ativas):', [(s['nome'], s.get('visual_por_nome')) for s in SAI if s.get('tipo') == 'ativa' and not s.get('visual')])
