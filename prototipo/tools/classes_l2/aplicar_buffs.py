"""Leva para as classes prontas (data/armas/*.json) o que mudou nos buffs e maldicoes em 24/12/2026, sem montar tudo de novo nem mexer no resto do arquivo:
  resistencias e critico do aCis (stats_elem do montar_magos.py), elemento da magia (l2.el), efeito nativo da engine.dll (fx_motor.json), Confusion / Curse Discord e os dizeres novos.
Uso (na pasta prototipo):  python tools/classes_l2/aplicar_buffs.py"""
import os, re, sys, json, glob
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI); os.chdir(os.path.join(AQUI, '..', '..'))
src = open(os.path.join(AQUI, 'montar_magos.py'), encoding='utf8').read(); g = {'__file__': os.path.join(AQUI, 'montar_magos.py'), '__name__': 'mm'}
exec(compile(src[:src.index('def alvo1(sk)')], 'mm', 'exec'), g); g['MODO']['h'] = True
i = src.index('FXMOTOR = {'); exec(compile(src[i:src.index('def poeFx(', i)], 'mm2', 'exec'), g)
from descricoes_l2 import D
SK, K = g['SK'], g.get('K', .03)
def spans(t):      # {caminho: (ini, fim)} de cada valor do JSON
    dec = json.JSONDecoder(); S = {}; ws = re.compile(r'\s*')
    def anda(i, c):
        i = ws.match(t, i).end(); a = i
        if t[i] in '{[':
            fim = '}' if t[i] == '{' else ']'; n = 0; i = ws.match(t, i + 1).end()
            while t[i] != fim:
                if fim == '}': k, i = json.decoder.scanstring(t, i + 1); i = ws.match(t, i).end() + 1
                else: k = n; n += 1
                i = ws.match(t, anda(i, c + (k,))).end()
                if t[i] == ',': i = ws.match(t, i + 1).end()
            i += 1
        else: _, i = dec.raw_decode(t, i)
        S[c] = (a, i); return i
    anda(0, ()); return S
def escreve(v, col):
    x = json.dumps(v, indent=2, ensure_ascii=False); x = re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]', r'[\1, \2]', x); return x.replace('\n', '\n' + ' ' * col)
def patch(t, antes, depois):      # troca so os valores que mudaram e acrescenta as chaves novas no fim do objeto
    S = spans(t); E = []
    def ve(a, b, c, col):
        if a == b: return
        if isinstance(a, dict) and isinstance(b, dict) and not set(a) - set(b):
            for k in a: ve(a[k], b[k], c + (k,), col + 2)
            nov = [k for k in b if k not in a]
            if nov:
                f = S[c + (list(a)[-1],)][1]; E.append((f, f, ''.join(',\n' + ' ' * (col + 2) + json.dumps(k) + ': ' + escreve(b[k], col + 2) for k in nov)))
        elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b) and c and c[-1] == 'skills':
            for k in range(len(a)): ve(a[k], b[k], c + (k,), col + 2)
        else: E.append((*S[c], escreve(b, col)))
    ve(antes, depois, (), 0)
    for a, f, n in sorted(E, reverse=True): t = t[:a] + n + t[f:]
    return t
tot = {}
for p in sorted(glob.glob('data/armas/*.json')):
    raw = open(p, encoding='utf8', newline='').read(); J = json.loads(raw); N = json.loads(raw)
    for s in N.get('skills', []) + ([N['basico']] if N.get('basico') else []):
        l = s.get('l2') or {}; sid = l.get('id'); sk = SK.get(sid)
        if not sk: continue
        el = int(sk['set'].get('element') or 0)
        if el: l['el'] = el
        S = s.get('suporte')
        if S and S.get('st') and l.get('stNiveis'):
            for n, x in enumerate(l['stNiveis']):
                e = g['stats_elem'](sk, n + 1)
                if not e: continue
                st = {k: v for k, v in x[1].items() if k != 'marca'}; gr = {k: st.pop(k) for k in ('grupo', 'ordem') if k in st}; st.update(e); st.update(gr)
                if 'ordem' not in st:
                    m = re.search(r'<effect [^>]*?stackOrder="([^"]+)"', sk['corpo'])
                    if m: st['ordem'] = ['set', g['_valor'](sk, m.group(1), n + 1)]
                x[1] = st; S['st'] = st; tot.setdefault('status', set()).add(s['name'])
        if sid in (2, 1163):
            m = re.search(r'<effect count="(\d+)" name="\w+" time="(\d+)"', sk['corpo'])
            s.pop('pronta', None); s.pop('motivo', None); s['cores'] = 'sombra'; s['half'] = .6
            s['suporte'] = S = {'tipo': 'debuff', 'nome': s['name'], 'raio': s['range'], 'dur': int(m.group(1)) * int(m.group(2)), 'st': {'confuso': ['set', 1]}, 'um': True, **({'soMob': True} if sid == 1163 else {'cc': {'e': 'stun', 't': 2}})}
            if (s.get('fxl2') or {}).get('ta'): S['fx'] = s['fxl2']['ta'][0]      # rodar de novo nao pode apagar o efeito
            tot.setdefault('confusao', set()).add(s['name'])
        if sid == 1043 and S: S['alvo'] = 'um'      # TARGET_PARTY_MEMBER: um membro do grupo por vez
        if S and S.get('tipo') == 'corpo':      # Corpse Life Drain / Life Scavenge: vida fixa por nivel (absorbAbs) e, no guerreiro, o som do L2
            tb = [int(x) for x in sk['tab'].get('HPget') or sk['tab']['drain']]; l['curaNiveis'] = [[q[0], tb[min(n, len(tb) - 1)]] for n, q in enumerate(l['curaNiveis'])]
            tot.setdefault('corpo', set()).add(s['name'])
            if sid == 46: s['som'] = 'au_vidacad'; N['sons'].update({'au_vidacad_swing': [['life_leach_cast', .7, 1]], 'au_vidacad_hit': [['vampiric_touch_shot', .7, 1]]})
        f = g['FXMOTOR'].get(sid)
        if f and not s.get('fxl2') and g['usa_motor'](s):
            s['fxl2'] = f; tot.setdefault('efeito', set()).add(s['name'])
            if S and f.get('ta'): S['fx'] = f['ta'][0]
            if s.get('proj') and s['proj'].get('visual') == 'sono': s['proj']['visual'] = 'l2:|' + '+'.join(f['ta']) + '|'
        if s is not N.get('basico') and D.get(sid) and 'em breve' in (s.get('desc') or ''): s['desc'] = D[sid]
    if N != J:
        crlf = '\r\n' in raw; t = patch(raw.replace('\r\n', '\n'), J, N); assert json.loads(t) == N, p
        open(p, 'w', encoding='utf8', newline='').write(t.replace('\n', '\r\n') if crlf else t)
for k in tot: print(k, len(tot[k]), sorted(tot[k]))
