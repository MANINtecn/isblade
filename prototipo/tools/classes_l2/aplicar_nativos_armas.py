"""Liga o efeito nativo que faltava em data/armas/*.json (skills mudas). Fonte: nativos.json (skillgrp.dat + skill.usk + engine.dll do cliente).
Uso, na pasta prototipo:  python aplicar_nativos_armas.py <nativos.json> [pasta de saida]     (sem saida = grava no proprio data/armas)
So mexe em fxl2, suporte.fx e proj.visual (visual, sem numero nenhum). Dreno, invocacao, cubo e volta ficam como estao, menos o fxl2.ca."""
import re,json,glob,os,sys
nat=json.load(open(sys.argv[1],encoding='utf8')); sai=sys.argv[2] if len(sys.argv)>2 else None; n=0
for p in sorted(glob.glob('data/armas/*.json')):
    b=open(p,'rb').read(); J=json.loads(b.decode('utf8')); mud=0
    for s in J.get('skills',[]):
        r=nat.get(str((s.get('l2') or {}).get('id')))
        if not r or not r['nativo']: continue
        tipo=(s.get('l2') or {}).get('tipo'); sup=s.get('suporte') or {}
        if tipo=='DRAIN' or (s.get('area') or {}).get('solo') or (s.get('area') and s.get('fx')!='golpe') or s.get('pose','')[:1]!='e': continue
        f=dict(r['nativo'])
        s['fxl2']=f; mud+=1
        if sup and f.get('ta') and not sup.get('fx'): sup['fx']=f['ta'][0]
        v=(s.get('proj') or {})
        if v and not v.get('flecha') and f.get('ta') and not str(v.get('visual','')).startswith('l2:'): v['visual']='l2:|'+'+'.join(f['ta'])+'|'
    if mud or sai:
        crlf=b'\r\n' in b; ind=2 if b[:4].replace(b'\r',b'')[:4].startswith(b'{\n  ') else 1 if b[:3].replace(b'\r',b'').startswith(b'{\n') else None
        t=json.dumps(J,ensure_ascii=False,indent=ind,separators=None if ind else (',',':'))
        t=re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]',r'[\1, \2]',t) if re.search(rb'\[\d+, \d+\]',b) else t
        if b.endswith(b'\n'): t+='\n'
        if crlf: t=t.replace('\n','\r\n')
        d=os.path.join(sai,os.path.basename(p)) if sai else p; open(d,'wb').write(t.encode('utf8')); n+=mud
print('skills ligadas:',n)
