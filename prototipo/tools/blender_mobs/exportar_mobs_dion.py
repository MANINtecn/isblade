"""Modelos (GLB com animacoes) dos mobs REAIS de Dion e do canto de iniciantes, lidos de tools/blender_mobs/dion_l2_mobs.json
(montado com o spawnlist/npcs do servidor aCis + npcgrp do cliente: id do NPC -> malha + texturas).
Cada malha sai UMA vez em assets/mobs/modelos/l2_<malha>.glb (no L2, Monster Eye Searcher/Gazer e Watchman/Cursed Seer dividem a malha).
Uso (na pasta prototipo):  python tools/blender_mobs/exportar_mobs_dion.py [malha ...]
Mesmo caminho do exportar_mobs.py: umodel (psk + png + psa) -> Blender (montar_mob.py) -> GLB."""
import os, sys, re, json, glob, subprocess, shutil
from PIL import Image
RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
UMODEL = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe"
CLIENTE = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"
BLENDER = r"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
TMP = os.path.join(os.environ.get('TEMP', '.'), 'l2mobdion'); SAIDA = os.path.join(RAIZ, 'assets', 'mobs', 'modelos')
TAB = json.load(open(os.path.join(os.path.dirname(__file__), os.environ.get('MOBS_TAB') or 'dion_l2_mobs.json'), encoding='utf8'))      # MOBS_TAB=pets_l2.json: invocacoes (servitors) do L2
MAX_TRIS = {'chefe': 6000}

ANIM_FIXA = {'blue_eye_m00': 'Unicorn_anim'}      # [elfos 05/12] Merrow the Unicorn: a malha blue_eye usa a animacao generica do unicornio
def candidatos_anim(base):
    """o L2 nomeia a animacao pela malha (grizzly_m00 -> grizzly_anim), mas varia (_a_, sem _m00, etc.)"""
    b = base.replace('_m00', '')
    if base in ANIM_FIXA: return [ANIM_FIXA[base]]
    return [b + '_anim', b.rsplit('_', 1)[0] + '_anim' if '_' in b else b + '_anim', b + '_Anim', b.capitalize() + '_animation', b + '_animation']   # ex.: goblin_m00 -> Goblin_animation

malhas = {}
for m in TAB:
    pk, mesh = m['mesh'].split('.', 1)
    e = malhas.setdefault(mesh, {'pk': pk, 'grupos': set(), 'tex': set(), 'ordem': list(m.get('tex') or [])}); e['grupos'].add(m['grupo']); e['arma'] = m.get('arma') or e.get('arma'); e['tex'].update(m.get('tex') or [])
quais = sys.argv[1:] or sorted(malhas)
os.makedirs(SAIDA, exist_ok=True); res = {}
for mesh in quais:
    info = malhas[mesh]; pk = info['pk']; mid = 'l2_' + mesh.replace('_m00', '')
    if not sys.argv[1:] and os.path.exists(os.path.join(SAIDA, mid + '.glb')): print(mid, '| ja existe'); res[mid] = 'ok'; continue      # retoma: pula o que ja saiu
    d = os.path.join(TMP, mid)
    if os.path.isdir(d): shutil.rmtree(d)
    os.makedirs(d)
    subprocess.run([UMODEL, '-path=' + CLIENTE, '-export', '-psk', '-png', '-obj=' + mesh, pk + '.ukx', '-out=' + d], stdout=subprocess.DEVNULL)
    for t in sorted(info['tex']):                                     # texturas que o npcgrp manda usar (o umodel nem sempre as traz junto com a malha; sem elas o montador apaga as faces)
        tp, tn = t.split('.', 1); subprocess.run([UMODEL, '-path=' + CLIENTE, '-export', '-png', '-obj=' + tn, tp + '.utx', '-out=' + d], stdout=subprocess.DEVNULL)
    pngs = {os.path.splitext(os.path.basename(q))[0].lower(): q for q in glob.glob(os.path.join(d, '**', '*.png'), recursive=True)}
    # [shader-l2 28/11/2026] textura do npcgrp que e um SHADER (ex.: monster_eye_t00): a imagem e o Diffuse dele. Shader sem Opacity e sem AlphaTest usa o alfa
    # como mascara de BRILHO (_sp), nao como recorte: o alfa sai da imagem (antes o montador furava o modelo: Monster Eye com asas em pedacos).
    shaders = {}
    for pr in glob.glob(os.path.join(d, '**', '*.props.txt'), recursive=True):
        tx = open(pr, errors='replace').read(); dif = re.search(r"^Diffuse = \w+'(?:[\w]+\.)*([\w]+)'", tx, re.M)
        opaco = re.search(r'^Opacity = None', tx, re.M) and re.search(r'^AlphaTest = false', tx, re.M)
        shaders[os.path.basename(pr)[:-len('.props.txt')].lower()] = (dif.group(1).lower() if dif else None, bool(opaco))
    for nm_, (dif, opaco) in shaders.items():
        if opaco and dif and dif in pngs:
            im = Image.open(pngs[dif])
            if im.mode == 'RGBA': im.convert('RGB').save(pngs[dif])
    for k, t in enumerate(info['ordem']):                             # material com nome generico (material_0, material_1...): o npcgrp da a textura de cada slot NA ORDEM
        nm = t.split('.', 1)[1].lower(); q = pngs.get(nm) or pngs.get(nm + '_ori') or pngs.get((shaders.get(nm) or (None,))[0])      # o pacote as vezes guarda a textura como <nome>_ori; shader -> Diffuse
        if q:
            shutil.copy(q, os.path.join(d, 'material_%d.png' % k))
            if not os.path.exists(os.path.join(d, nm + '.png')): shutil.copy(q, os.path.join(d, nm + '.png'))      # [elfos 05/12] material com o nome do shader (angelic_unicorn_t00 -> textura angelic_mirage): sem isto o montador apagava as faces
            for mt_ in shaders:                                       # o material da malha tem nome de outro shader (monster_eye_t00_02): usa a textura que o npcgrp manda
                if mt_ != nm and mt_.rsplit('_', 1)[0] == nm: shutil.copy(q, os.path.join(d, mt_ + '.png'))      # o montador procura a textura pelo nome do material
    psk = os.path.join(d, pk, 'SkeletalMesh', mesh + '.psk')
    if not os.path.exists(psk): print(mid, 'SEM MALHA'); res[mid] = 'sem malha'; continue
    psa = None
    for an in candidatos_anim(mesh):
        subprocess.run([UMODEL, '-path=' + CLIENTE, '-export', '-psk', '-obj=' + an, pk + '.ukx', '-out=' + d], stdout=subprocess.DEVNULL)
        cand = glob.glob(os.path.join(d, '**', an + '.psa'), recursive=True)
        if cand: psa = cand[0]; break
    if not psa and mesh != 'core_m00': print(mid, 'SEM ANIMACAO (tentou %s)' % candidatos_anim(mesh)); res[mid] = 'sem animacao'; continue
    mt = MAX_TRIS['chefe'] if info['grupos'] & {'chefe', 'chefe_opcao'} else 4500
    out = os.path.join(SAIDA, mid + '.glb')
    env = dict(os.environ)
    if info.get('arma'):                                               # [prime 26/12/2026] arma nativa (rHand do NPC) presa no osso Sword Bone
        subprocess.run([UMODEL, '-path=' + CLIENTE, '-export', '-psk', '-png', '-obj=' + info['arma'], 'LineageWeapons.ukx', '-out=' + d + '_arma'], stdout=subprocess.DEVNULL); env['MOB_ARMA'] = d + '_arma'
        for tx_ in ('', '_ori'): subprocess.run([UMODEL, '-path=' + CLIENTE, '-export', '-png', '-obj=' + info['arma'].replace('_m00', '_t00') + tx_, 'LineageWeaponsTex.utx', '-out=' + d + '_arma'], stdout=subprocess.DEVNULL)
    r = subprocess.run([BLENDER, '-b', '--python', os.path.join(RAIZ, 'tools', 'blender_mobs', 'montar_mob.py'), '--', psk, psa or '-', d, out, '1.0', '0', str(mt)], capture_output=True, text=True, env=env)
    linha = [l for l in r.stdout.splitlines() if l.startswith(('MOB', 'EXPORTADO', 'decimate'))]
    ok = os.path.exists(out); res[mid] = 'ok' if ok else 'falhou'
    print(mid, '|', ' | '.join(linha) if linha else 'FALHOU: ' + r.stdout[-300:] + r.stderr[-200:], flush=True)
json.dump(res, open(os.path.join(TMP, 'resultado.json'), 'w'), indent=1)
print('RESUMO', sum(v == 'ok' for v in res.values()), 'de', len(res))
