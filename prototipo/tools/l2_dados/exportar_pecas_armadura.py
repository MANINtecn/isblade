"""Fase 4 dos itens do L2: pecas de armadura (peitoral, calca, luvas, botas) por raca e sexo.
Cada peca do L2 e uma malha no MESMO esqueleto do corpo da raca (partes _u/_l/_g/_b). Aqui: exporta as malhas do cliente (Fighter/Elf/DarkElf/Magic.ukx) e as texturas
(MFighter.utx...) com o umodel, acha a textura de cada peca (o 'shader' do item aponta para ela) e converte cada combinacao raca+malha+textura em um .glb pequeno
(so a parte, no esqueleto da raca) pelo Blender (blender_psk_glb.py) em assets/armaduras/l2/<raca>__<malha>__<textura>.glb. O jogo carrega a peca e troca so aquela parte do corpo.
Escreve 'vest' em cada item de data/itens.json (raca -> glb). Racas do jogo: human_fighter(+_female), magic_m/f, elf_m/f, darkelf_m/f.
Uso (na pasta prototipo):  python tools/l2_dados/exportar_pecas_armadura.py"""
import os, re, sys, json, glob, subprocess
AQUI = os.path.dirname(os.path.abspath(__file__)); PROTO = os.path.dirname(os.path.dirname(AQUI))
CLI = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"
UMODEL = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe"
BLENDER = r"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
TMP = os.path.join(os.environ.get('TEMP', '.'), 'l2_arm_tex'); MESH = os.path.join(os.environ.get('TEMP', '.'), 'l2_arm_mesh'); SAIDA = os.path.join(PROTO, 'assets', 'armaduras', 'l2')
RACA = {'MFighter': 'human_fighter', 'FFighter': 'human_fighter_female', 'MMagic': 'magic_m', 'FMagic': 'magic_f', 'MElf': 'elf_m', 'FElf': 'elf_f', 'MDarkElf': 'darkelf_m', 'FDarkElf': 'darkelf_f'}      # Dark Elf: o umodel so le o corpo (m011); as pecas m000-m010 saem do leitor proprio ukx_skeletal.py (06/12)
SLOTS = ('chest', 'legs', 'gloves', 'boots')
for r in RACA:
    if not glob.glob(os.path.join(TMP, r.lower(), 'Shader', '*.props.txt')) and not glob.glob(os.path.join(TMP, r, 'Shader', '*.props.txt')):
        os.makedirs(TMP, exist_ok=True); subprocess.run([UMODEL, '-path=' + CLI, '-export', '-png', r + '.utx', '-out=' + TMP], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def pasta(pkg):      # o umodel grava a pasta com o nome do pacote (maiuscula/minuscula varia)
    for d in os.listdir(TMP):
        if d.lower() == pkg.lower(): return os.path.join(TMP, d)
def textura(pkg, shader):
    d = pasta(pkg)
    if not d: return None
    pr = os.path.join(d, 'Shader', shader + '.props.txt')
    if os.path.exists(pr):
        m = re.search(r"Diffuse = \w+'[\w]+\.(\w+)'", open(pr, encoding='utf8', errors='replace').read())
        if m and os.path.exists(os.path.join(d, 'Texture', m.group(1) + '.png')): return os.path.join(d, 'Texture', m.group(1) + '.png')
    for nome in (shader, shader + '_sp'):
        f = os.path.join(d, 'Texture', nome + '.png')
        if os.path.exists(f): return f
def malha(pkg, nome):
    if pkg == 'DarkElf': return malha_darkelf(nome)
    f = glob.glob(os.path.join(MESH, '**', nome + '.psk'), recursive=True)
    if not f:
        subprocess.run([UMODEL, '-path=' + CLI, '-export', '-psk', '-obj=' + nome, pkg + '.ukx', '-out=' + MESH], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        f = glob.glob(os.path.join(MESH, '**', nome + '.psk'), recursive=True)
    return f[0] if f else None
_DE = None
def malha_darkelf(nome):      # DarkElf.ukx: decifra a malha com o leitor proprio e grava o .psk (o umodel da 'bad LOD#0 mesh')
    global _DE
    f = os.path.join(MESH, 'DarkElf', nome + '.psk')
    if os.path.exists(f): return f
    sys.path.insert(0, AQUI); import ukx_skeletal as U
    if _DE is None: _DE = U.Pacote(os.path.join(CLI, 'animations', 'DarkElf.ukx'))
    if not _DE.bytes_de(nome): return None
    os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(U.psk(_DE, nome)); return f
M = {x['id']: x for x in json.load(open(os.path.join(AQUI, 'mapa_itens_foco.json'), encoding='utf8'))['itens']}
J = json.load(open(os.path.join(PROTO, 'data', 'itens.json'), encoding='utf8'))
man, ja, falta = [], {}, []
for b in J['bases']:
    b.pop('vest', None)
    if b['slot'] not in SLOTS: continue
    x = M.get(b['l2']['id']); R = (x or {}).get('racas') or {}
    mp = {'HEAVY': (0.75, 0.35), 'LIGHT': (0.3, 0.6), 'MAGIC': (0.0, 0.9)}.get((x or {}).get('armadura'), (0.3, 0.6))
    for rk, rn in RACA.items():
        if rk not in R: continue
        (pm, nm), (ps, ns) = (R[rk][0].split('.'), R[rk][1].split('.'))
        nome = '%s__%s__%s' % (rn, nm, ns)
        if nome not in ja and os.path.exists(os.path.join(SAIDA, nome + '.glb')): ja[nome] = True      # [humanos 04/12] ja convertida: nao refaz (so as pecas novas vao ao Blender)
        if nome not in ja:
            psk = malha(pm, nm); png = textura(ps, ns)
            if not psk or not png: falta.append((nome, bool(psk), bool(png))); ja[nome] = None; continue
            ja[nome] = True; man.append({'nome': nome, 'psk': psk, 'png': png, 'metal': mp[0], 'rough': mp[1]})
        if ja[nome]: b.setdefault('vest', {})[rn] = 'assets/armaduras/l2/%s.glb?v=1' % nome
print('pecas a converter', len(man), '| sem malha ou textura', len(falta), falta[:5])
mf = os.path.join(MESH, 'manifesto.json'); os.makedirs(MESH, exist_ok=True); json.dump(man, open(mf, 'w', encoding='utf8'))
r = subprocess.run([BLENDER, '-b', '--python', os.path.join(AQUI, 'blender_psk_glb.py'), '--', mf, SAIDA], capture_output=True, text=True)
print([l for l in r.stdout.splitlines() if 'GLB_FEITOS' in l or 'ERRO' in l][:6])
txt = json.dumps(J, ensure_ascii=False, indent=1); open(os.path.join(PROTO, 'data', 'itens.json'), 'w', encoding='utf8', newline='\n').write(txt + '\n')
print('itens com peca vestida:', sum(1 for b in J['bases'] if b.get('vest')))
