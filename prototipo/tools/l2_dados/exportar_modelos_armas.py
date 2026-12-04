"""Fase 3 dos itens do L2: modelos 3D das armas e escudos. Exporta o pacote de armas do cliente (LineageWeapons.ukx + LineageWeaponsTex.utx) com o umodel,
acha a textura de cada modelo (o 'shader' do item aponta para a textura) e converte tudo em .glb pelo Blender (blender_psk_glb.py) em assets/armas/l2/<modelo>.glb.
Uso (na pasta prototipo):  python tools/l2_dados/exportar_modelos_armas.py"""
import os, re, sys, json, glob, subprocess
AQUI = os.path.dirname(os.path.abspath(__file__)); PROTO = os.path.dirname(os.path.dirname(AQUI))
CLI = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"
UMODEL = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe"
BLENDER = r"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
TMP = os.path.join(os.environ.get('TEMP', '.'), 'l2_armas_todas'); SAIDA = os.path.join(PROTO, 'assets', 'armas', 'l2')
os.makedirs(TMP, exist_ok=True)
if not glob.glob(os.path.join(TMP, 'LineageWeapons', 'SkeletalMesh', '*.psk')):
    for pk in ('LineageWeapons.ukx', 'LineageWeaponsTex.utx'): subprocess.run([UMODEL, '-path=' + CLI, '-export', '-psk', '-png', pk, '-out=' + TMP], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
PSK = {os.path.splitext(os.path.basename(f))[0].lower(): f for f in glob.glob(os.path.join(TMP, '**', '*.psk'), recursive=True)}
PNG = {os.path.splitext(os.path.basename(f))[0].lower(): f for f in glob.glob(os.path.join(TMP, 'LineageWeaponsTex', 'Texture', '*.png'))}
def textura(shader, modelo):
    """shader 'LineageWeaponsTex.xxx_t00_wp' -> props do umodel (Diffuse = Texture'pkg.nome') -> png; senao um png de nome parecido"""
    nome = (shader or '').split('.')[-1].lower()
    for pasta in ('Shader', 'FinalBlend'):
        p = os.path.join(TMP, 'LineageWeaponsTex', pasta, nome + '.props.txt')
        if os.path.exists(p):
            m = re.search(r"Diffuse = \w+'[\w]+\.(\w+)'", open(p, encoding='utf8', errors='replace').read())
            if m and m.group(1).lower() in PNG: return PNG[m.group(1).lower()]
    if nome in PNG: return PNG[nome]
    base = re.sub(r'_m\d+_(wp|sh)$', '', modelo.lower())
    c = [k for k in PNG if k.startswith(base + '_t')]
    return PNG[sorted(c)[0]] if c else None
M = {x['id']: x for x in json.load(open(os.path.join(AQUI, 'mapa_itens_foco.json'), encoding='utf8'))['itens']}
itens = json.load(open(os.path.join(PROTO, 'data', 'itens.json'), encoding='utf8'))['bases']
man, vistos, sem = [], set(), []
for b in itens:
    if b['slot'] not in ('weapon', 'shield'): continue
    x = M.get(b['l2']['id']); mod = (x or {}).get('modelo')
    if not mod: sem.append(b['name']); continue
    nome = mod.split('.')[-1]
    if nome.lower() in vistos: continue
    vistos.add(nome.lower())
    if nome.lower() not in PSK: sem.append(nome); continue
    if os.path.exists(os.path.join(SAIDA, nome + '.glb')): continue      # [humanos 04/12] ja convertido
    man.append({'nome': nome, 'psk': PSK[nome.lower()], 'png': textura(x.get('textura'), nome)})
print('modelos a converter', len(man), '| sem textura', [m['nome'] for m in man if not m['png']], '| itens sem modelo', len(sem))
mf = os.path.join(TMP, 'manifesto.json'); json.dump(man, open(mf, 'w', encoding='utf8'))
r = subprocess.run([BLENDER, '-b', '--python', os.path.join(AQUI, 'blender_psk_glb.py'), '--', mf, SAIDA], capture_output=True, text=True)
print([l for l in r.stdout.splitlines() if 'GLB_FEITOS' in l or 'ERRO' in l])
