"""Skills de LIGAR E DESLIGAR do L2 (operateType OP_TOGGLE do aCis) em todas as classes prontas (dono 26/12/2026: "e do jeito que ta la").
Acrescenta no FIM da lista de cada data/armas/<classe>.json (os indices das barras salvas nao mudam) com o nivel minimo da arvore, os status do aCis e suporte.liga = 1:
o servidor liga ou desliga (bL2 sem prazo) e cobra a vida das skills arcanas (DamOverTime 150 a cada 3 s). MP segue a regra do jogo (congelado).
Fora: Relax (226), Chameleon Rest (296) e Fake Death (60), que precisam das poses de sentar e deitar. Idempotente.
Uso (na pasta prototipo): python tools/classes_l2/ligar_desligar.py"""
import os, re, json, glob
AQUI = os.path.dirname(os.path.abspath(__file__)); os.chdir(os.path.join(AQUI, '..', '..'))
src = open(os.path.join(AQUI, 'montar_magos.py'), encoding='utf8').read()
REG = {}
def pega(cid, nome=None, arq=None, ramo=None, *a, **k): REG[cid] = (arq, ramo, k.get('cap'))
def pega2(cid, arq, ramo, cap=None): REG[cid] = (arq, ramo, cap)
src = src.replace('\ndef classe(', '\ndef classe_x(').replace('\ndef completa_json(', '\ndef completa_json_x(')
g = {'__file__': os.path.join(AQUI, 'montar_magos.py'), '__name__': 'mm', 'classe': pega, 'completa_json': pega2}
exec(compile(src, 'mm', 'exec'), g); SK, arvore, stats_buff, MODO = g['SK'], g['arvore'], g['stats_buff'], g['MODO']; MODO['h'] = True
IDS = [196, 197, 221, 256, 288, 312, 318, 322, 334, 335, 336, 337, 338, 339, 340, 422, 424, 1262]
fxc = {int(k): v for a in ('fx_motor.json', 'fx_cliente.json') for k, v in json.load(open(os.path.join(AQUI, a), encoding='utf8')).items()}
DESC = json.load(open('data/skills_desc.json', encoding='utf8')) if os.path.exists('data/skills_desc.json') else {}
def st_de(sid, l):
    sk = dict(SK[sid]); c = sk['corpo'].split('<enchant1for>')[0]; m = re.search(r'<effect [^>]*?(?:/>|>.*?</effect>)', c, re.S); sk['corpo'] = m.group(0) if m else c
    st = stats_buff(sk, l, marca=True); st.pop('marca', None)
    if sid == 318: st['shieldDefAngle'] = ['add', 240]
    if sid == 221: st['silencio'] = ['set', 1]
    st['grupo'] = ['set', 'liga%d' % sid]; st['ordem'] = ['set', 1]
    if sid in (336, 337, 338): st['hpGasta'] = ['set', 150]
    return st
tot = 0
for f in sorted(glob.glob('data/armas/*.json')):
    b = open(f, 'rb').read().decode('utf8'); J = json.loads(b); cid = J.get('id') or os.path.basename(f)[:-5]
    if cid not in REG or 'skills' not in J: 
        if J.get('passivas'): print('sem arvore:', cid)
        continue
    arq, ramo, cap = REG[cid]; A = arvore(arq, ramo, cap); velhas = [s for s in J['skills'] if (s.get('suporte') or {}).get('liga')]
    novas = []
    for sid in IDS:
        if sid not in A or any((s.get('l2') or {}).get('id') == sid for s in J['skills'] if not (s.get('suporte') or {}).get('liga')): continue
        niv = A[sid]; ls = sorted(niv); top = ls[-1]; fx = fxc.get(sid) or {}; arma = SK[sid]['set'].get('weaponsAllowed')
        s = {'name': SK[sid]['nome'], 'pose': 'e_s6', 'cd': 0.5, 'dmg': 0, 'dur': 0.28, 'range': 6, 'half': 0.3, 'ifr': 0, 'intr': 1, 'hitk': 0.5, 'css': '#ffe08a', 'iconPng': 'skill%d' % sid,
             'l2': {'id': sid, 'tipo': 'CONT', 'alvo': 'TARGET_SELF', 'castRange': None, 'skillRadius': None, 'reuse': 0, 'minLvl': min(niv.values()), 'niveis': [[niv[l], 0] for l in ls], 'stNiveis': [[niv[l], st_de(sid, l)] for l in ls]},
             'unlock': min(niv.values()), 'suporte': {'tipo': 'buffl2', 'liga': 1, 'nome': SK[sid]['nome'], 'alvo': 'eu', 'raio': 30.0, 'dur': 86400, 'atk': 0, 'def': 0, 'st': st_de(sid, top)},
             'fx': 'conjura', 'cores': 'aura', 'som': 'tk_maj' if 'tk_maj_swing' in (J.get('sons') or {}) else 'au_mag', 'desc': g['DESC_L2'].get(sid) or SK[sid]['nome']}
        if arma: s['l2']['armas'] = arma.split(',')
        if fx.get('ta'): s['suporte']['fx'] = fx['ta'][0]
        if fx.get('ca') or fx.get('ta'): s['fxl2'] = {k: fx[k] for k in ('ca', 'ta') if fx.get(k)}
        novas.append(s)
    if not novas and not velhas: continue
    J['skills'] = [s for s in J['skills'] if not (s.get('suporte') or {}).get('liga')] + novas; tot += len(novas)
    txt = json.dumps(J, indent=2, ensure_ascii=False); txt = re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]', r'[\1, \2]', txt); nl = txt + '\n'
    if json.loads(b) == J: continue
    if nl.count('\n') and abs(b.count('\n') - nl.count('\n')) > 4000: print('FORMATO?', cid, b.count('\n'), nl.count('\n'))
    # so acrescenta: tira o que era nosso e poe antes do ] da lista, sem reescrever o resto
    if velhas: b2 = nl
    else:
        k = b.index('"skills"'); i = b.index('[', k); d = 0; j = i; asp = False
        while True:
            ch = b[j]
            if ch == '"' and b[j - 1] != '\\': asp = not asp
            elif not asp: d += (ch == '[') - (ch == ']')
            if d == 0 and not asp: break
            j += 1
        e = j
        while b[e - 1] in ' \r\n\t': e -= 1
        b2 = b[:e] + ''.join(',\n    ' + json.dumps(s, ensure_ascii=False) for s in novas) + b[e:]
    assert json.loads(b2) == J, cid
    open(f, 'wb').write(b2.encode('utf8'))
print('classes', len(REG), 'skills de ligar', tot); print({sid: st_de(sid, 1) for sid in IDS})
