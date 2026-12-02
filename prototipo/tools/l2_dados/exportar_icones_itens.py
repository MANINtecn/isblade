"""Fase 2 dos itens do L2: icones. Exporta o pacote de icones do cliente (systextures/Icon.utx, ~4000 icones, alguns segundos com o umodel)
e grava assets/icones/<id do item>.png (32x32) para cada item de data/itens.json e para os consumiveis da loja (data/loja.json -> consumiveis -> l2).
Uso (na pasta prototipo):  python tools/l2_dados/exportar_icones_itens.py"""
import os, json, glob, subprocess
from PIL import Image
AQUI = os.path.dirname(os.path.abspath(__file__)); PROTO = os.path.dirname(os.path.dirname(AQUI))
CLI = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"
UMODEL = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe"
TMP = os.path.join(os.environ.get('TEMP', '.'), 'l2icones_todos')
if not glob.glob(os.path.join(TMP, '**', '*.png'), recursive=True):
    os.makedirs(TMP, exist_ok=True); subprocess.run([UMODEL, '-path=' + CLI, '-export', '-png', 'Icon.utx', '-out=' + TMP], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
PNG = {os.path.splitext(os.path.basename(f))[0].lower(): f for f in glob.glob(os.path.join(TMP, '**', '*.png'), recursive=True)}
MAPA = {x['id']: x for x in json.load(open(os.path.join(AQUI, 'mapa_itens.json'), encoding='utf8'))['itens']}
alvos = {b['id']: b.get('icone') for b in json.load(open(os.path.join(PROTO, 'data', 'itens.json'), encoding='utf8'))['bases']}
for k, c in json.load(open(os.path.join(PROTO, 'data', 'loja.json'), encoding='utf8')).get('consumiveis', {}).items():
    if c.get('l2') in MAPA: alvos[k] = MAPA[c['l2']]['icone']
ok, falta = 0, []
for nome, ic in alvos.items():
    f = PNG.get((ic or '').split('.')[-1].lower())
    if not f: falta.append((nome, ic)); continue
    Image.open(f).convert('RGB').resize((32, 32)).save(os.path.join(PROTO, 'assets', 'icones', nome + '.png')); ok += 1
print('icones gravados', ok, '| sem icone no cliente', falta)
