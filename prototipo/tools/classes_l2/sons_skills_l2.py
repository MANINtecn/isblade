"""Sons NATIVOS das skills dos magos (dono 23/12/2026: 'os magos no L2 tem seus sons de conjuracao').
Le system/skillsoundgrp.dat do cliente: cada skill tem 3 sons (cast = ao comecar a conjurar, shot = ao soltar, explosion = no alvo)
e 2 vozes por raca/sexo (a que conjura e a que solta). Saida:
  data/sons_skills_l2.json   { skills: { id: [cast, shot, exp, voz_conjura, voz_solta, letra, hitTime, [efeitos ao conjurar], [efeitos ao soltar], marcas?] } }   (voz = indice da lista `vozes`, 14 nomes por raca)
  letra = anim_char do skillgrp.dat (engine.dll APawn::SetSkillAnim): A/B/C = CastShort, D/E/F = CastMid, G/H/I = CastLong, J/K/L = so CastEnd; 1a de cada trio solta com MagicNotarget, 2a MagicShot, 3a MagicThrow
  marcas (so quando ha) = 1 fisica no aCis (sem isMagic: tempo e recarga pelo Atk. Spd., nao e interrompida por dano) + 2 staticReuse (recarga fixa)
  hitTime = aCis (ms, base); efeitos = CastingActions e ShotActions presos em quem conjura (skill.usk)
  assets/audio/<som>.wav      (os que faltavam, de SkillSound*.uax)
  assets/vozes/conjura/<voz>.ogg  (chrsound.uax)
Uso (na pasta prototipo):  python tools/classes_l2/sons_skills_l2.py"""
import os, re, json, glob, struct, subprocess, tempfile, imageio_ffmpeg
AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.dirname(os.path.dirname(AQUI))
fonte = open(os.path.join(AQUI, 'mapa_fx_cliente.py'), encoding='utf8').read().split('SAI = {}')[0]; exec(fonte)
LETRA = {}; o = 4      # g, n e us() = skillgrp.dat, lidos pelo mapa_fx_cliente
for _ in range(n):
    sid = struct.unpack_from('<I', g, o)[0]; o += 32; an, o = us(o); vis, o = us(o); ic, o = us(o); o += 24; LETRA[sid] = an.upper()
HIT = {i: v.get('hit') or 0 for i, v in json.load(open(os.path.join(RAIZ, 'data', 'l2_skills.json'), encoding='utf8'))['skills'].items()}
FXDB = json.load(open(os.path.join(RAIZ, 'data', 'fx_l2.json'), encoding='utf8'))
MARCA = {}
for _f in glob.glob(r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\SourceV4\aCis_datapack\data\xml\skills\*.xml"):
    for _m in re.finditer(r'<skill id="(\d+)".*?</skill>', open(_f, encoding='utf8', errors='replace').read(), re.S):
        MARCA[int(_m[1])] = (0 if '<set name="isMagic" val="true"' in _m[0] else 1) | (2 if '<set name="staticReuse" val="true"' in _m[0] else 0)
def fxde(sid):
    ch = CHAVE.get(sid, ''); k = (MIN.get(ch[len('skill.'):].lower(), '') if ch.lower().startswith('skill.') else '') or PORID.get(str(sid)); v = VIS.get(k) or {}
    ok = lambda L: [e for e in dict.fromkeys(L) if e in FXDB]
    return ok(a.get('EffectClass') for a in v.get('CastingActions', [])), ok(a.get('EffectClass') for a in v.get('ShotActions', []) if a.get('AttachOn') and not a.get('bSpawnOnTarget'))
UMODEL = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe"
g = dat413(os.path.join(CLI, 'system', 'skillsoundgrp.dat')); n = struct.unpack_from('<I', g)[0]; o = 4; T = {}
def s(o):
    L = struct.unpack_from('<I', g, o)[0]; return g[o + 4:o + 4 + L].decode('utf-16le').rstrip('\0'), o + 4 + L
for _ in range(n):
    sid, nv = struct.unpack_from('<II', g, o); o += 8; som = []
    for _b in range(3):
        a = []
        for _k in range(3): x, o = s(o); a.append(x)
        o += 24; som.append(a)
    v = []
    for _k in range(30): x, o = s(o); v.append(x)
    o += 8
    if sid not in T or nv == 1: T[sid] = (som[0], v[:14], v[15:29])
assert len(g) - o < 40, 'estrutura do skillsoundgrp nao bateu'
AJUSTE = {1177: 2000, 1216: 2000}      # dono 23/12/2026: ataque padrao (Wind Strike, 4 s no L2) e Self Heal (5 s) lentos demais no no-target; 2 s = Energy Bolt e Battle Heal
ids = {2013, 46}      # 2013 = Scroll of Escape (pergaminho; hitTime fixo de 20 s no aCis)
HIT['2013'] = 20000; MARCA[2013] = 1 | 4      # 4 = staticHitTime: nao muda com o Casting Spd.
MAGOS = []
for f in glob.glob(os.path.join(RAIZ, 'data', 'armas', '*.json')):
    j = json.load(open(f, encoding='utf8')); b = (j.get('basico') or {}).get('l2') or {}
    if not b.get('id'): continue
    MAGOS.append(j.get('id')); ids.add(b['id'])
    for k in j.get('skills', []):
        if (k.get('l2') or {}).get('id'): ids.add(k['l2']['id'])
ARCO = {}      # [arqueiros 29/12/2026] skills de arco e das classes de arqueiro: som ao puxar, ao soltar e no alvo (skillsoundgrp). Ficam a parte: nao ganham barra nem tempo de conjuracao
for c in ('sagittarius', 'moonlightsentinel', 'ghostsentinel'):
    for k in json.load(open(os.path.join(RAIZ, 'data', 'armas', c + '.json'), encoding='utf8'))['skills']:
        if k.get('pronta') is not False: ARCO[k['l2']['id']] = 1
VOZ = []; S = {}; GOLPES = {}; WAV = {}; OGG = {}
def voz(l):
    l = [x.split('.')[-1].lower() for x in l]
    if not any(l): return -1
    if l not in VOZ: VOZ.append(l)
    for x in l:
        if x: OGG[x] = 1
    return VOZ.index(l)
for i in sorted(ids):
    if i not in T: print('sem som no cliente:', i); continue
    a, c, h = T[i]; q = []
    for x in a:
        m = x.split('.')[-1].lower(); q.append(m)
        if m: WAV[m] = x.split('.')[0]
    S[str(i)] = q + [voz(c), voz(h), LETRA.get(i, ''), AJUSTE.get(i) or HIT.get(str(i)) or 0] + list(fxde(i)) + ([MARCA[i]] if MARCA.get(i) else [])
for i in sorted(ARCO):
    if str(i) in S or i not in T: continue
    a, c, h = T[i]; q = [x.split('.')[-1].lower() for x in a]
    for x, m in zip(a, q):
        if m: WAV[m] = x.split('.')[0]
    if any(q): GOLPES[str(i)] = q + [voz(c), voz(h)]
for f in glob.glob(os.path.join(RAIZ, 'data', 'armas', '*.json')):      # [24/12/2026] buffs e maldicoes sem efeito no cliente: o da engine.dll (fx_motor.json), ja ligado na skill
    for k in json.load(open(f, encoding='utf8')).get('skills', []):
        q = S.get(str((k.get('l2') or {}).get('id'))); ca = (k.get('fxl2') or {}).get('ca') or []
        if q and not q[7] and ca and ca[0][:3] in ('m_u', 's_u'): q[7] = ca
S['2013'][8] = ['it_scroll_of_escape_ta']      # efeito de sair (bSpawnOnTarget, no proprio corpo)
json.dump({'_nota': 'skillsoundgrp.dat do cliente; gerado por tools/classes_l2/sons_skills_l2.py', 'vozes': VOZ, 'skills': S, 'golpes': GOLPES}, open(os.path.join(RAIZ, 'data', 'sons_skills_l2.json'), 'w', encoding='utf8', newline='\n'), separators=(',', ':'))
TMP = os.path.join(tempfile.gettempdir(), 'l2sons'); os.makedirs(TMP, exist_ok=True); FF = imageio_ffmpeg.get_ffmpeg_exe()
def pacote(p):
    if not glob.glob(os.path.join(TMP, '**', p.lower(), '**', '*.wav'), recursive=True) and not glob.glob(os.path.join(TMP, p, '**', '*.wav'), recursive=True):
        arq = [x for x in os.listdir(os.path.join(CLI, 'sounds')) if x.lower() == p.lower() + '.uax'][0]
        subprocess.run([UMODEL, '-path=' + os.path.join(CLI, 'sounds'), '-export', '-sounds', arq, '-out=' + TMP], check=True, stdout=subprocess.DEVNULL)
tem = {x.lower() for x in os.listdir(os.path.join(RAIZ, 'assets', 'audio'))}
falta = {m: p for m, p in WAV.items() if m + '.wav' not in tem}
for p in sorted({x.lower() for x in falta.values()} | {'chrsound'}): pacote(p)
ARQ = {os.path.basename(f).lower()[:-4]: f for f in glob.glob(os.path.join(TMP, '**', '*.wav'), recursive=True)}
def conv(a, b, extra): subprocess.run([FF, '-y', '-loglevel', 'error', '-i', a, '-ac', '1'] + extra + [b], check=True)
for m in sorted(falta):
    if m in ARQ: conv(ARQ[m], os.path.join(RAIZ, 'assets', 'audio', m + '.wav'), ['-ar', '22050', '-c:a', 'pcm_s16le'])
    else: print('som nao achado:', m, falta[m])
d = os.path.join(RAIZ, 'assets', 'vozes', 'conjura'); os.makedirs(d, exist_ok=True)
for m in sorted(OGG):
    if os.path.exists(os.path.join(d, m + '.ogg')): continue      # o ogg muda a cada geracao (numero de serie): so cria o que falta
    if m in ARQ: conv(ARQ[m], os.path.join(d, m + '.ogg'), ['-ar', '24000', '-c:a', 'libvorbis', '-q:a', '3'])
    else: print('voz nao achada:', m)
print('magos', len(MAGOS), 'skills', len(S), 'listas de voz', len(VOZ), 'sons novos', len(falta), 'vozes', len(OGG), round(sum(os.path.getsize(os.path.join(d, x)) for x in os.listdir(d)) / 1e6, 2), 'MB')
