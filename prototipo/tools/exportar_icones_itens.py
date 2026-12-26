"""[26/12/2026] Exporta do cliente (systextures/Icon.utx) o icone NATIVO de todo item do L2 que nao tinha imagem em assets/icones/l2_<id>.png (sem ela a mochila mostrava a espada generica).
Um so arquivo por icone nativo (assets/icones/n/<nome>.png, 32x32); grava em itens.json bases[].ico = 'n/<nome>'. Uso (na pasta prototipo): python tools/exportar_icones_itens.py"""
import os, json, glob, subprocess, shutil, tempfile
from PIL import Image
AQUI = os.path.dirname(os.path.abspath(__file__)); PROTO = os.path.dirname(AQUI); SAIDA = os.path.join(PROTO, 'assets', 'icones', 'n')
CLI = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"; UMODEL = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe"
I = json.load(open(os.path.join(PROTO, 'data', 'itens.json'), encoding='utf8')); os.makedirs(SAIDA, exist_ok=True)
falta = {b['icone'].split('.')[-1].lower() for b in I['bases'] if b.get('icone') and not os.path.exists(os.path.join(PROTO, 'assets', 'icones', b['id'] + '.png'))}
tmp = tempfile.mkdtemp(prefix='isb-icones-')
subprocess.run([UMODEL, '-path=' + CLI, '-export', '-png', 'Icon.utx', '-out=' + tmp], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)      # o pacote inteiro de uma vez
png = {os.path.splitext(os.path.basename(f))[0].lower(): f for f in glob.glob(os.path.join(tmp, '**', '*.*'), recursive=True) if f.lower().endswith(('.png', '.tga'))}
ok = 0; nao = []
for n in sorted(falta):
    if n not in png: nao.append(n); continue
    im = Image.open(png[n]).convert('RGB'); im = im if im.size == (32, 32) else im.resize((32, 32), Image.LANCZOS); im.save(os.path.join(SAIDA, n + '.png'), optimize=True); ok += 1
shutil.rmtree(tmp, ignore_errors=True); print('no pacote', len(png), '| exportados', ok, '| sem imagem no cliente', len(nao), nao[:40])
for b in I['bases']:
    k = (b.get('icone') or '').split('.')[-1].lower()
    if k and not os.path.exists(os.path.join(PROTO, 'assets', 'icones', b['id'] + '.png')) and os.path.exists(os.path.join(SAIDA, k + '.png')): b['ico'] = 'n/' + k
