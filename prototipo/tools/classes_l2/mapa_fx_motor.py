"""Mapa skill -> efeito NATIVO escolhido DENTRO da engine.dll (24/12/2026). As skills sem visual no skillgrp.dat (Wind Walk, Slow, Curse: Weakness, Surrender To Fire...)
nao estao em fx_cliente.json: o cliente escolhe o efeito num switch pelo id (funcao 0x104f2ed0 = quem conjura; 0x104fe660 = no alvo). Aqui o switch e seguido para cada id.
Conferencia: Wind Shackle (1206) da m_u009_a / m_u009_c, igual ao fx_cliente.json.
Saida: tools/classes_l2/fx_motor.json  { id: {ca, ta} }   (o montar_magos.py e o aplicar_buffs.py usam quando a skill nao tem visual em fx_cliente.json)
Uso (na pasta prototipo, precisa do capstone):  python tools/classes_l2/mapa_fx_motor.py"""
import os, re, sys, json, glob, struct
from capstone import *
CLI = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x"
AQUI = os.path.dirname(os.path.abspath(__file__))
E = open(os.path.join(CLI, 'system', 'engine.dll'), 'rb').read()
B = struct.unpack_from('<I', E, struct.unpack_from('<I', E, 60)[0] + 52)[0]; T0 = B + 0x1000
f = lambda v: v - T0 + 0x400
md = Cs(CS_ARCH_X86, CS_MODE_32)
def st(v):
    o = f(v)
    if not 0 <= o < len(E) - 200: return ''
    m = re.match(rb'(?:[\x20-\x7e]\x00){4,90}\x00\x00', E[o:o + 200])
    return m[0][:-2].decode('utf-16le') if m else ''
I={}
def dec(v):
    if v not in I:
        L=list(md.disasm(E[f(v):f(v)+15],v,1)); I[v]=L[0] if L else None
    return I[v]
def rd(v,n): return int.from_bytes(E[f(v):f(v)+n],'little')
R32={'eax','ecx','edx','ebx'}
def caso(v,sid,fim):      # segue o switch
    reg={'eax':sid,'ecx':sid,'edx':sid}; a=b=0
    for _ in range(200):
        i=dec(v); m,o=i.mnemonic,i.op_str; n=v+i.size
        if v==fim: return None
        g=re.fullmatch(r'(e[abcd]x), (0x[0-9a-f]+|\d+)',o)
        if m=='cmp' and g and g[1] in reg: a,b=reg[g[1]],int(g[2],0)
        elif m in('sub','add') and g and g[1] in reg: k=int(g[2],0); a=reg[g[1]]; b=k; reg[g[1]]=(a-k if m=='sub' else a+k); a,b=reg[g[1]],0
        elif m=='add' and re.fullmatch(r'(e[abcd]x), -(\d+|0x[0-9a-f]+)',o): r,k=o.split(', -'); reg[r]-=int(k,0); a,b=reg[r],0
        elif m=='dec' and o in reg: reg[o]-=1; a,b=reg[o],0
        elif m=='movzx' and (g:=re.fullmatch(r'(e[abcd]x), byte ptr \[(e[abcd]x) \+ (0x[0-9a-f]+)\]',o)): reg[g[1]]=rd(reg[g[2]]+int(g[3],0),1)
        elif m=='mov' and (g:=re.fullmatch(r'(e[abcd]x), (e[abcd]x)',o)) and g[2] in reg: reg[g[1]]=reg[g[2]]
        elif m=='jmp' and (g:=re.fullmatch(r'dword ptr \[(e[abcd]x)\*4 \+ (0x[0-9a-f]+)\]',o)): v=rd(reg[g[1]]*4+int(g[2],0),4); continue
        elif m=='jmp' and o.startswith('0x'): v=int(o,0); continue
        elif m[0]=='j' and o.startswith('0x'):
            ua,ub=a&0xffffffff,b&0xffffffff
            c={'je':a==b,'jne':a!=b,'jg':a>b,'jge':a>=b,'jl':a<b,'jle':a<=b,'ja':ua>ub,'jae':ua>=ub,'jb':ua<ub,'jbe':ua<=ub}.get(m)
            if c is None: return v
            v=int(o,0) if c else n; continue
        else: return v
        v=n
def corpo(v,fim,lim=1500):
    vis=set(); fila=[v]; S={}
    while fila and len(vis)<lim:
        v=fila.pop(0)
        while v not in vis and v!=fim and len(vis)<lim:
            vis.add(v); i=dec(v)
            if not i or i.mnemonic in('ret','int3'): break
            if i.mnemonic in('push','mov'):
                g=re.search(r'(0x10[89a-f][0-9a-f]{5})$',i.op_str)
                if g:
                    s=st(int(g[1],16))
                    if s: S.setdefault(s,v)
            if i.mnemonic=='jmp':
                if i.op_str.startswith('0x'): v=int(i.op_str,0); continue
                break
            if i.mnemonic[0]=='j' and i.op_str.startswith('0x'): fila.append(int(i.op_str,0))
            v+=i.size
    return S,len(vis)
def efe(sid):
    r={}
    for nm,ini_,fim in(('ca',0x104f2f46,0x104fa6b2),('ta',0x104fe6d5,0x1050ceb7)):
        c=caso(ini_,sid,fim)
        if c is None: r[nm]=None; continue
        S,n=corpo(c,fim); r[nm]=(hex(c),n,[s for s in S if '.' in s])
    return r

def main():
    ids = {}
    for p in sorted(glob.glob(os.path.join(AQUI, '..', '..', 'data', 'armas', '*.json'))):
        for s in json.load(open(p, encoding='utf8')).get('skills', []):
            i = (s.get('l2') or {}).get('id')
            if i: ids[i] = s['name']
    fx = json.load(open(os.path.join(AQUI, 'fx_cliente.json'), encoding='utf8')); SAI = {}
    for i in sorted(ids):
        if str(i) in fx: continue
        g = {k: list(dict.fromkeys(s.split('.')[-1] for s in x[2])) if x else [] for k, x in efe(i).items()}
        if g['ca'] or g['ta']: SAI[i] = dict(nome=ids[i], **g)
    with open(os.path.join(AQUI, 'fx_motor.json'), 'w', encoding='utf8', newline='\n') as o: json.dump(SAI, o, indent=1, ensure_ascii=False); o.write('\n')
    print('skills com efeito na engine.dll:', len(SAI))
if __name__ == '__main__': main()
