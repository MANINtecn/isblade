"""[23/12/2026] Poe os GESTOS DE PARADO do L2 (SpWait01, Social01/02) nos modelos de mob que ja existem, sem mexer em malha, textura nem nos outros clipes.
O montar_mob.py jogava fora essas animacoes. Uso (na pasta prototipo): python tools/blender_mobs/acrescentar_gestos.py [modelo ...]
umodel (psk + psa) -> Blender (gestos_blender.py) -> injetar_gestos.mjs (copia os clipes para assets/mobs/modelos/<modelo>.glb pelo nome do osso). Depois: node tools/assets_web/otimizar.mjs"""
import os, sys, re, json, glob, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.dirname(os.path.dirname(AQUI))
UMODEL = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe"
CLIENTE = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"
BLENDER = r"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
TMP = os.path.join(os.environ.get('GESTOS_TMP') or tempfile.gettempdir(), 'l2gestos'); MOD = os.path.join(RAIZ, 'assets', 'mobs', 'modelos')
def anims(mesh):
    b = mesh.replace('_m00', ''); return [b + '_anim', b.rsplit('_', 1)[0] + '_anim', b + '_Anim', b.capitalize() + '_animation', b + '_animation']
M = {}
for m in json.load(open(os.path.join(AQUI, 'dion_l2_mobs.json'), encoding='utf8')):
    pk, mesh = m['mesh'].split('.', 1); M['l2_' + mesh.replace('_m00', '')] = (pk, mesh, pk, anims(mesh))
for arq in ('extrair_mobs_novos_mapas.py', 'exportar_mobs.py'):      # tabelas dos outros mapas e da Torre: 'id': ('pacote', 'malha', 'pacote anim', 'anim', ...
    for q in re.finditer(r"^\s+'(\w+)':\s+\('(\w+)',\s*'(\w+)',\s*'(\w+)',\s*'(\w+)'", open(os.path.join(AQUI, arq), encoding='utf8').read(), re.M): M[q[1]] = (q[2], q[3], q[4], [q[5]])
def acha(d, nome): return next(iter(glob.glob(os.path.join(d, '**', nome), recursive=True)), None)
def um(mid):
    pk, mesh, pa, L = M[mid]; d = os.path.join(TMP, mid); os.makedirs(d, exist_ok=True); alvo = os.path.join(MOD, mid + '.glb')
    if not os.path.exists(alvo): return mid + ' | sem modelo no jogo'
    um_ = lambda o, p: subprocess.run([UMODEL, '-path=' + CLIENTE, '-export', '-psk', '-obj=' + o, p + '.ukx', '-out=' + d], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if not acha(d, mesh + '.psk'): um_(mesh, pk)
    for an in L:
        if acha(d, '*.psa'): break
        um_(an, pa)
    psk, psa = acha(d, mesh + '.psk'), acha(d, '*.psa')
    if not psk or not psa: return mid + ' | SEM MALHA/ANIMACAO'
    if not re.search(rb'(?i)spwait|social0', open(psa, 'rb').read()): return mid + ' | o L2 nao tem gesto para ele'
    g = os.path.join(d, 'gestos.glb'); r = subprocess.run([BLENDER, '-b', '--python', os.path.join(AQUI, 'gestos_blender.py'), '--', psk, psa, g], capture_output=True, text=True, errors='replace')
    if not os.path.exists(g): return mid + ' | BLENDER FALHOU ' + r.stdout[-300:]
    r = subprocess.run(['node', os.path.join(RAIZ, 'tools', 'assets_web', 'injetar_gestos.mjs'), g, alvo], capture_output=True, text=True, errors='replace'); return mid + ' | ' + (r.stdout.strip() or 'FALHOU ' + r.stderr[-400:])
if __name__ == '__main__':
    with ThreadPoolExecutor(4) as ex:
        for l in ex.map(um, sys.argv[1:] or sorted(M)): print(l, flush=True)
