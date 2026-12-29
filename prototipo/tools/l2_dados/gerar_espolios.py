"""ESPOLIOS (29/12/2026, 1a etapa da progressao aprovada pelo dono): materiais nativos do L2 que os mobs deixam e o comerciante compra pela metade do preco de tabela.
Gera:
  data/loja.json            linhas "mat_<id>" (materiais) e "enc_<id>" (Scroll: Enchant), nome/preco do aCis; lojas sabrin/casey/sonia ganham o grau C
                            (so pecas C que existem de verdade no L2: as que algum mob do aCis deixa; sem duais, Shadow nem versoes de evento)
  data/itens_chao.json      item -> [modelo no chao, som ao cair] (etcitemgrp do cliente)
  assets/icones/<chave>.png icone nativo (Icon.utx)
  assets/itens_chao/itens_chao.glb  modelos nativos do item caido (DropItems.ukx + DropItemsTex.utx)
  assets/l2_sounds/ui/itemdrop_*.wav
As faixas de drop por nivel ficam em data/espolios.json (editado a mao). Uso (na pasta prototipo): python tools/l2_dados/gerar_espolios.py"""
import os, re, sys, json, glob, struct, subprocess, tempfile, io
from PIL import Image
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAIZ = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW"; CLI = RAIZ + r"\L2 IKARUS PVP 300x\Cliente Interlud 300x"; UM = RAIZ + r"\ferramentas para l2\umodel_materials.exe"
XML = RAIZ + r"\L2 INTERLUDE ACIS\aCis_datapack\data\xml"; GRP = RAIZ + r"\L2 INTERLUDE ACIS\icones\etcitemsgrp.txt"
TMP = os.path.join(tempfile.gettempdir(), 'l2_espolios'); os.makedirs(TMP, exist_ok=True)
MAT = [1864, 1865, 1866, 1867, 1868, 1869, 1870, 1871, 1872, 1873, 1874, 1875, 1876, 1877, 1878, 1879, 1880, 1881, 1882, 1884, 1885, 1887, 1888, 1889, 1894, 1895, 4039, 4040, 4041, 4042, 4043, 4044, 5220, 5549, 5550]
ENC = [951, 955, 956, 6575, 6576]
P = lambda *a: os.path.join(PROTO, *a)
def um(pk, sub, *op):
    d = os.path.join(TMP, sub)
    if not os.path.isdir(d): subprocess.run([UM, '-path=' + CLI, '-game=l2', '-export', *op, pk, '-out=' + d], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return d
def acha(d, nome):
    r = [f for f in glob.glob(os.path.join(d, '**', '*'), recursive=True) if os.path.basename(f).lower() == nome.lower()]; return r[0] if r else None
# ---- aCis e etcitemgrp
INFO = {}
for f in glob.glob(XML + r'\items\*.xml'):
    for m in re.finditer(r'<item id="(\d+)" type="EtcItem" name="([^"]*)"(.*?)</item>', open(f, encoding='utf8').read(), re.S):
        INFO[int(m[1])] = (m[2].replace('&apos;', "'"), int((re.search(r'name="price" val="(\d+)"', m[3]) or [0, 0])[1]))
G = {}
for l in open(GRP, encoding='utf8', errors='replace').read().splitlines()[1:]:
    p = l.split('\t'); w = [x for x in p if re.search(r'[A-Za-z]{3}', x)]
    mesh = next((x.split('.')[-1].lower() for x in w if x.lower().startswith('dropitems.')), ''); tex = [x.split('.')[-1].lower() for x in w if x.lower().startswith('dropitemstex.')]
    ic = next((x.split('.')[-1] for x in w if x.lower().startswith('icon.')), ''); som = next((x.split('.')[-1] for x in w if 'itemdrop' in x.lower()), ''); G[int(p[1])] = (mesh, tex, ic, som)
# ---- loja.json (edita so as linhas dos espolios; o resto e formatado a mao)
LJP = P('data', 'loja.json'); txt = open(LJP, encoding='utf8', newline='').read(); LJ = json.loads(txt)
linhas = []
for i in MAT: n, pr = INFO[i]; linhas.append('    "mat_%d": { "l2": %d, "nome": %s, "preco": %d, "esp": 1, "desc": "Espólio de monstro. Todo comerciante de Dion compra por %s Adena." },' % (i, i, json.dumps(n), pr, format(pr // 2, ',').replace(',', '.')))
for i in ENC:
    n, pr = INFO[i]; g = re.search(r'Grade (\w)', n)[1]; arma = 'Weapon' in n; bl = n.startswith('Blessed')
    d = 'Encanta uma %s grau %s sem gastar Adena. %s Use com o ferreiro.' % ('arma' if arma else 'armadura ou joia', g, 'Se falhar, o item volta para +0 em vez de quebrar.' if bl else 'Se falhar, o item quebra.')
    linhas.append('    "enc_%d": { "l2": %d, "nome": %s, "preco": %d, "encanta": "%s", "grau": "%s", "bless": %d, "desc": %s },' % (i, i, json.dumps(n), pr, 'arma' if arma else 'armadura', g, bl, json.dumps(d, ensure_ascii=False)))
nl = '\r\n' if '\r\n' in txt else '\n'
txt = re.sub(r'    "(?:mat|enc)_\d+": \{[^\n]*\n', '', txt); txt = re.sub(r'(    "gemstone_c": )', lambda m: nl.join(linhas) + nl + m[1], txt, count=1)
# ---- grau C nas lojas
DROP = set()
for f in glob.glob(XML + r'\npcs\*.xml'): DROP |= {int(x) for x in re.findall(r'<drop itemid="(\d+)"', open(f, encoding='utf8').read())}
B = [b for b in json.load(open(P('data', 'itens.json'), encoding='utf8'))['bases'] if b.get('l2') and b.get('grau') == 'C' and b.get('preco', 0) > 0 and b['l2']['id'] in DROP]
SL = {'sabrin': ['weapon'], 'casey': ['chest', 'legs', 'helmet', 'gloves', 'boots', 'shield'], 'sonia': ['neck', 'rear', 'rfinger']}
IDC = {b['id'] for b in B}
for loja, sl in SL.items():
    novos = [b['id'] for b in sorted((b for b in B if b['slot'] in sl), key=lambda b: (sl.index(b['slot']), b['preco'], b['l2']['id']))]
    lst = [x for x in LJ['lojas'][loja] if x not in IDC] + novos; print(loja, len(novos), 'pecas C, total', len(lst))
    txt = re.sub(r'"%s": \[[^\]]*\]' % loja, lambda _m: '"%s": %s' % (loja, json.dumps(lst)), txt)
LJ = json.loads(txt); open(LJP, 'w', encoding='utf8', newline='').write(txt)
# ---- item -> modelo e som
C = LJ['consumiveis']; CH = {'adena': 57}
for k, v in C.items():
    if v.get('l2'): CH[k] = v['l2']
CH['insignia_trono'] = 6500      # nao existe no L2: caixa de joias
combos = {}; MAPA = {}; sons = set()
for k, i in CH.items():
    if i not in G or not G[i][0] or re.match(r'sc_', k): continue
    mesh, tex, ic, som = G[i]
    if mesh == 'dropitems': continue
    nome = mesh + '|' + (tex[0] if tex else ''); combos[nome] = (mesh, tex); som = som.lower().replace('itemdrop_etc_money_2', 'itemdrop_money'); sons.add(som); MAPA[k] = [nome, som]
    if k.startswith(('mat_', 'enc_')):
        d = um('Icon.utx', 'icon', '-png'); f = acha(d, ic + '.png')
        if f: Image.open(f).convert('RGBA').resize((32, 32)).save(P('assets', 'icones', k + '.png'))
        else: print('sem icone', k, ic)
# ---- sons
dS = os.path.join(TMP, 'sons')
if not os.path.isdir(dS):
    for pk in ('ItemSound', 'ItemSound2'): subprocess.run([UM, '-path=' + CLI + r'\sounds', '-export', '-sounds', pk + '.uax', '-out=' + dS], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for s in sorted(x for x in sons if x):
    dest = P('assets', 'l2_sounds', 'ui', s + '.wav'); f = acha(dS, s + '.wav')
    if os.path.exists(dest): continue
    if f: open(dest, 'wb').write(open(f, 'rb').read())
    else: print('sem som', s); [v.__setitem__(1, 'itemdrop_sack') for v in MAPA.values() if v[1] == s]
# ---- GLB unico: um no por combinacao modelo|textura
dM = um('DropItems.ukx', 'mesh', '-gltf', '-png'); dT = um('DropItemsTex.utx', 'tex', '-png')
bin_ = b''; views = []; acc = []; meshes = []; nodes = []; mats = []; imgs = []; texs = {}
def view(b, alvo=None):
    global bin_
    while len(bin_) % 4: bin_ += b'\0'
    v = {'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(b)}
    if alvo: v['target'] = alvo
    bin_ += b; views.append(v); return len(views) - 1
def material(t):
    if t in texs: return texs[t]
    f = acha(dT, t + '.png'); vistos = 0
    while not f and vistos < 4:
        m = acha(dT, t + '.mat'); vistos += 1
        if not m: break
        d = re.search(r'Diffuse=(\S+)', open(m, errors='replace').read()); t2 = d[1] if d else ''; f = acha(dT, t2 + '.png')
        if not t2: break
        t = t2
    if not f: print('sem textura', t); mats.append({'name': t, 'pbrMetallicRoughness': {'baseColorFactor': [.6, .5, .4, 1], 'metallicFactor': 0}})
    else:
        im = Image.open(f).convert('RGBA'); im.thumbnail((128, 128)); b = io.BytesIO(); al = im.getchannel('A').getextrema()[0] < 40; (im if al else im.convert('RGB')).save(b, 'PNG')
        imgs.append({'bufferView': view(b.getvalue()), 'mimeType': 'image/png', 'name': t}); m = {'name': t, 'pbrMetallicRoughness': {'baseColorTexture': {'index': len(imgs) - 1}, 'metallicFactor': 0, 'roughnessFactor': .8}, 'doubleSided': True}
        if al: m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .4
        mats.append(m)
    texs[t] = len(mats) - 1; return texs[t]
CT = {5121: ('B', 1), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
for nome, (mesh, tex) in combos.items():
    f = acha(dM, mesh + '.gltf')
    if not f: print('sem modelo', mesh); continue
    g = json.load(open(f)); buf = open(os.path.join(os.path.dirname(f), g['buffers'][0]['uri']), 'rb').read(); pr = []
    def le(ix, alvo):
        a = g['accessors'][ix]; bv = g['bufferViews'][a['bufferView']]; c, tm = CT[a['componentType']]; n = NC[a['type']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', tm * n)
        dado = b''.join(buf[o + st * i:o + st * i + tm * n] for i in range(a['count'])); r = {'bufferView': view(dado, alvo), 'componentType': a['componentType'], 'count': a['count'], 'type': a['type']}
        if 'min' in a: r['min'] = a['min']; r['max'] = a['max']
        acc.append(r); return len(acc) - 1
    for i, q in enumerate(g['meshes'][0]['primitives']):
        at = {k: le(q['attributes'][k], 34962) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0') if k in q['attributes']}
        pr.append({'attributes': at, 'indices': le(q['indices'], 34963), 'material': material((tex[min(i, len(tex) - 1)] if tex else 'drop_sack_t00'))})
    meshes.append({'name': nome, 'primitives': pr}); nodes.append({'name': nome, 'mesh': len(meshes) - 1})
J = {'asset': {'version': '2.0', 'generator': 'gerar_espolios.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'textures': [{'source': i} for i in range(len(imgs))], 'images': imgs, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); bin_ += b'\0' * (-len(bin_) % 4)
os.makedirs(P('assets', 'itens_chao'), exist_ok=True); open(P('assets', 'itens_chao', 'itens_chao.glb'), 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bin_)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x4E4942) + bin_)
json.dump({'_nota': 'Gerado por tools/l2_dados/gerar_espolios.py: item -> [modelo|textura no itens_chao.glb, som ao cair] (etcitemgrp do cliente).', 'itens': MAPA}, open(P('data', 'itens_chao.json'), 'w', encoding='utf8', newline='\n'), separators=(',', ':'))
print(len(MAPA), 'itens;', len(nodes), 'modelos;', len(bin_) // 1024, 'KB')
