"""Lojas dos Traders NATIVOS de Dion iguais ao L2 (dono 03/12/2026: "Listas dos Traders").
Fonte: buyLists.xml do aCis (npcId do Trader -> produtos, na ordem do L2). Entra so o que o jogo tem (data/itens.json bases 'l2_<id>' com preco,
ou consumivel de data/loja.json pelo id do L2); o preco continua o do jogo (equipamento = preco do item x 1,15 no servidor; consumivel = preco da loja).
  Sabrin (30060) = armas (listas de lutador e de mago)   Casey (30061) = armaduras, escudos, luvas, botas, elmos
  Sonia  (30062) = joias (o livro de skill nao existe aqui: skill vem pelo nivel)   Lara (30063) = consumiveis (tinturas ainda nao existem)
Uso (na pasta prototipo): python tools/l2_dados/lojas_dion.py   -> regrava data/loja.json (chaves lojas.sabrin/casey/sonia/lara)."""
import os, re, json
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BUY = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 INTERLUDE ACIS\aCis_datapack\data\xml\buyLists.xml"
TRADERS = {30060: 'sabrin', 30061: 'casey', 30062: 'sonia', 30063: 'lara'}
IT = json.load(open(os.path.join(PROTO, 'data', 'itens.json'), encoding='utf8'))
BASES = {b['id'] for b in IT['bases'] if b.get('l2') and b.get('preco', 0) > 0}
LJP = os.path.join(PROTO, 'data', 'loja.json'); LJ = json.load(open(LJP, encoding='utf8'))
CONS = {v['l2']: k for k, v in LJ['consumiveis'].items() if v.get('l2')}
s = open(BUY, encoding='utf8').read(); novas = {k: [] for k in TRADERS.values()}; fora = {k: 0 for k in TRADERS.values()}
for m in re.finditer(r'<buyList id="\d+" npcId="(\d+)">(.*?)</buyList>', s, re.S):
    loja = TRADERS.get(int(m.group(1)))
    if not loja: continue
    for i in re.findall(r'<product id="(\d+)"', m.group(2)):
        i = int(i); k = CONS.get(i) or ('l2_%d' % i if 'l2_%d' % i in BASES else None)
        if k and k not in novas[loja]: novas[loja].append(k)
        elif not k: fora[loja] += 1
for k, v in novas.items(): LJ['lojas'][k] = v; print(k, len(v), 'itens |', fora[k], 'do L2 que o jogo ainda nao tem')
txt = open(LJP, encoding='utf8').read()      # regrava SO as linhas das 4 lojas (o resto do arquivo e formatado a mao)
for k in TRADERS.values():
    linha = '"%s": %s' % (k, json.dumps(novas[k]))
    if re.search(r'"%s": \[[^\]]*\]' % k, txt): txt = re.sub(r'"%s": \[[^\]]*\]' % k, lambda _m: linha, txt)
    else: txt = re.sub(r'("mammon": \[[^\]]*\])', lambda _m: _m.group(1) + ',\n    ' + linha, txt)
json.loads(txt); open(LJP, 'w', encoding='utf8', newline='\n').write(txt)
