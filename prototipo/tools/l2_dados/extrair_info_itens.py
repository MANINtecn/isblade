"""Janela de informacao do item como no L2 (dono, 26/12/2026: "nao viu o p-ataque dela... igual e no L2").
Junta o que o itens.json nao tem: peso, tiros por golpe, defesa/taxa do escudo (aCis) + nome da melhoria, texto, pecas e bonus de conjunto (itemname-e.dat), tudo ja lido em mapa_itens_foco.json (mapear_itens.py).
Saida: prototipo/data/l2_itens_info.json  { itens: { id: {p peso, s soulshots, e spiritshots, d def. escudo, r taxa escudo, x melhoria, t texto, c conjunto, b bonus, be bonus com escudo, bn bonus encantado} }, conj: [[nome, [pecas]]], nomes: {id: nome} }
Uso (na pasta prototipo): python tools/l2_dados/extrair_info_itens.py"""
import os, json
AQUI = os.path.dirname(os.path.abspath(__file__)); DADOS = os.path.join(AQUI, '..', '..', 'data')
M = json.load(open(os.path.join(AQUI, 'mapa_itens_foco.json'), encoding='utf8')); POR = {x['id']: x for x in M['itens']}
quer = {b['l2']['id'] for b in json.load(open(os.path.join(DADOS, 'itens.json'), encoding='utf8'))['bases'] if b.get('l2')}
quer |= {c['l2'] for c in json.load(open(os.path.join(DADOS, 'loja.json'), encoding='utf8'))['consumiveis'].values() if c.get('l2')}
PESO = json.load(open(os.path.join(DADOS, 'l2_pesos.json'), encoding='utf8'))
conj, nomes, out = [], {}, {}
for i in sorted(quer):
    x = POR.get(i)
    if not x:
        if str(i) in PESO: out[i] = {'p': PESO[str(i)]}
        continue
    a = x['atributos']; o = {'p': x['peso']}; na = x['nome_acis'] or ''; n = x['nome'] or ''
    if x['ss']: o['s'] = x['ss']
    if x['sps']: o['e'] = x['sps']
    if a.get('sDef'): o['d'] = int(a['sDef']); o['r'] = int(a.get('rShld', 0))
    if x['classe'] == 'Weapon' and na.startswith(n + ' - '): o['x'] = na[len(n) + 3:]
    t = (x.get('texto') or '').replace('\\n', '\n').strip()
    if t: o['t'] = t
    if x.get('setBonus'):
        o['b'] = x['setBonus']
        S = [s for s in M['sets'] if s['pecas'] and i in s['pecas'][:1]]
        if S:
            o['c'] = len(conj); conj.append([S[0]['nome'], S[0]['pecas'] + ([S[0]['escudo']] if S[0]['escudo'] else [])])
            for p in conj[-1][1]: nomes[p] = (POR.get(p) or {}).get('nome') or '?'
    if x.get('setBonusEscudo'): o['be'] = x['setBonusEscudo']
    if x.get('setEnc'): o['bn'] = x['setEnc']
    out[i] = o
arq = os.path.join(DADOS, 'l2_itens_info.json')
json.dump({'_nota': 'Gerado por tools/l2_dados/extrair_info_itens.py (aCis + itemname-e.dat).', 'itens': out, 'conj': conj, 'nomes': nomes}, open(arq, 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'itens de', len(quer), '| textos', sum('t' in o for o in out.values()), '| melhorias', sum('x' in o for o in out.values()), '| conjuntos', len(conj), '| KB', os.path.getsize(arq) >> 10)
