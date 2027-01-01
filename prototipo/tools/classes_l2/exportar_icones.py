"""Exporta do cliente (systextures/Icon.utx) os icones das skills do L2 que faltam em assets/icones/skills/ (32x32 RGB, nome skill<id>.png).
O nome do icone vem do skillgrp (ex.: icon.skill0010). Uso (na pasta prototipo):  python tools/classes_l2/exportar_icones.py"""
import os, sys, json, glob, shutil, subprocess, struct
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
from mapa_fx_cliente import dat413, CLI
from PIL import Image
UMODEL = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe"
PROTO = os.path.dirname(os.path.dirname(AQUI)); SAIDA = os.path.join(PROTO, 'assets', 'icones', 'skills')
TMP = os.path.join(os.environ.get('TEMP', '.'), 'l2icones'); os.makedirs(TMP, exist_ok=True)
g = dat413(os.path.join(CLI, 'system', 'skillgrp.dat')); n = struct.unpack_from('<I', g, 0)[0]; o = 4; ICO = {}
def us(o):
    L = struct.unpack_from('<I', g, o)[0]; return g[o + 4:o + 4 + L].decode('utf-16le', 'replace').rstrip('\x00'), o + 4 + L
for _ in range(n):
    sid = struct.unpack_from('<I', g, o)[0]; o += 32; _, o = us(o); _, o = us(o); ic, o = us(o); o += 24; ICO[sid] = ic
falta = {i for i in (4322, 4323, 4324, 4325, 4326, 4327, 4328, 4329, 4330, 4331) if not os.path.exists(os.path.join(SAIDA, 'skill%d.png' % i))}      # Newbie Guide
for f in glob.glob(os.path.join(PROTO, 'data', 'armas', '*.json')):
    J = json.load(open(f, encoding='utf8'))
    for s in J.get('skills', []) + J.get('passivas', []):      # [05/12/2026] passivas tambem (janela Skills & Magic)
        if s.get('iconPng') and not os.path.exists(os.path.join(SAIDA, s['iconPng'] + '.png')): falta.add(int(s['iconPng'][5:]))
for sid in sorted(falta):
    obj = ICO.get(sid, '').split('.')[-1]
    if not obj: print('sem icone no skillgrp:', sid); continue
    d = os.path.join(TMP, obj); shutil.rmtree(d, ignore_errors=True)
    subprocess.run([UMODEL, '-path=' + CLI, '-export', '-png', '-obj=' + obj, 'Icon.utx', '-out=' + d], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    png = glob.glob(os.path.join(d, '**', '*.png'), recursive=True)
    if not png: print('nao exportou:', sid, obj); continue
    Image.open(png[0]).convert('RGB').resize((32, 32)).save(os.path.join(SAIDA, 'skill%d.png' % sid)); print('ok', sid, obj)
