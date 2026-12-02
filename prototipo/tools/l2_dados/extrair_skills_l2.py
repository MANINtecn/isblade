"""Custo de MP, tempo de conjuracao e recarga de cada nivel das skills do L2 usadas no jogo (fase 5, dono 02/12/2026).
  skills/*.xml do aCis: #mpConsume/#mpInitialConsume (tabela ou valor), hitTime, reuseDelay. MP gasto = inicial + consumo (como no L2).
  Skills do jogo = as que tem 'l2.id' em data/armas/*.json (skills e ataque padrao).
Saida: prototipo/data/l2_skills.json -> { id: { mp: [por nivel], hit: ms, reuse: ms } }.  Uso: python tools/l2_dados/extrair_skills_l2.py"""
import re, os, glob, json
ACIS = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\aCis 384 Dev V4\aCis 384 Dev V4\gameserver\data\xml"
RAIZ = os.path.join(os.path.dirname(__file__), '..', '..')
ids = set()
for f in glob.glob(os.path.join(RAIZ, 'data', 'armas', '*.json')):
    j = json.load(open(f, encoding='utf8'))
    for s in (j.get('skills') or []) + ([j['basico']] if isinstance(j.get('basico'), dict) else []):
        if isinstance(s.get('l2'), dict) and s['l2'].get('id'): ids.add(int(s['l2']['id']))
out = {}
for f in glob.glob(os.path.join(ACIS, 'skills', '*.xml')):
    t = open(f, encoding='utf8').read()
    for m in re.finditer(r'<skill id="(\d+)" levels="(\d+)"[^>]*>(.*?)</skill>', t, re.S):
        sid, n, b = int(m.group(1)), int(m.group(2)), m.group(3)
        if sid not in ids: continue
        tab = {k: v.split() for k, v in re.findall(r'<table name="#(\w+)">([^<]*)</table>', b)}
        def val(nome, i):
            r = re.search(r'<set name="%s" val="([^"]+)"' % nome, b)
            if not r: return 0
            v = r.group(1)
            if v.startswith('#'): L = tab.get(v[1:], ['0']); return float(L[min(i, len(L) - 1)])
            return float(v)
        out[sid] = { 'mp': [int(round(val('mpConsume', i) + val('mpInitialConsume', i))) for i in range(n)], 'mpc': [int(round(val('mpConsume', i))) for i in range(n)], 'hit': int(val('hitTime', 0)), 'reuse': int(val('reuseDelay', 0)) }
open(os.path.join(RAIZ, 'data', 'l2_skills.json'), 'w', encoding='utf8', newline='\n').write(json.dumps({'_nota': 'Gerado por tools/l2_dados/extrair_skills_l2.py (aCis): mp = MP gasto em cada nivel da skill (inicial + consumo); hit = tempo de conjuracao (ms); reuse = recarga base (ms).', 'skills': out}, separators=(',', ':')))
print('skills do jogo', len(ids), '| achadas no aCis', len(out), '| faltam', sorted(ids - set(out))[:20])
