"""Lua de sangue com olho (referencia: a lua vermelha de Shilen do Lineage 2, Goddess of Destruction). Textura propria gerada aqui.
Disco vermelho-sangue com crateras e escurecimento na borda; no meio um olho amendoado brilhando (laranja-dourado), iris com fibras,
pupila em fenda vertical (olho de serpente = Shilen) e veias escuras saindo do olho.
Uso: python prototipo/tools/ceu/lua_sangue.py  ->  prototipo/assets/fx/lua_sangue.png (512 x 512, RGBA)"""
import os, numpy as np
from PIL import Image, ImageFilter

N = 512
SAIDA = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'fx', 'lua_sangue.png')
rng = np.random.default_rng(13)
y, x = np.mgrid[0:N, 0:N].astype(np.float32); u = (x + .5) / N * 2 - 1; v = (y + .5) / N * 2 - 1
r = np.hypot(u, v); R = .94

def ruido(esc, oit=5):
    s = np.zeros((N, N), np.float32); a = 1.0; tot = 0
    for k in range(oit):
        n = int(max(2, esc * 2 ** k)); g = rng.random((n, n)).astype(np.float32)
        s += a * np.array(Image.fromarray((g * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC), np.float32) / 255; tot += a; a *= .5
    return s / tot
def liso(a, s): return 1 - np.clip((a - (1 - s)) / s, 0, 1)
def ss(e0, e1, a): t = np.clip((a - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

# ---- disco da lua ----
n1, n2 = ruido(4), ruido(12, 4)
cr = ss(.55, .7, ruido(7, 3))                                   # manchas escuras (mares)
mu = np.sqrt(np.clip(1 - (r / R) ** 2, 0, 1))                   # escurecimento na borda
base = np.stack([.62 + .2 * n1, .05 + .05 * n1, .04 + .03 * n2], -1)
base *= (.35 + .65 * mu)[..., None]; base *= (1 - .35 * cr)[..., None]; base *= (.85 + .3 * n2)[..., None]
# crateras pequenas
for _ in range(22):
    cx, cy, rr = rng.uniform(-.8, .8), rng.uniform(-.8, .8), rng.uniform(.02, .09)
    d = np.hypot(u - cx, v - cy) / rr; aro = np.exp(-((d - 1) ** 2) * 10) * .06; fundo = ss(1, .2, d) * .3
    base *= (1 - fundo)[..., None]; base += (aro[..., None] * np.array([.35, .05, .03]))

# ---- olho ----
ex, ey = u / .5, v / .22                                       # amendoa: |x|<1, |y| < (1 - x^2)
amend = np.clip(1 - ex ** 2, 0, None); dentro = ss(-.06, .06, amend - np.abs(ey) * 1.0) * (np.abs(ex) < 1)
borda = np.exp(-((np.abs(ey) - amend) ** 2) * 220) * (np.abs(ex) < 1.05)           # contorno da palpebra
cen = np.clip(1 - np.hypot(ex, ey * 1.6), 0, 1)
esc = np.stack([.55 + .45 * cen, .06 + .42 * cen ** 1.5, .02 + .1 * cen ** 2], -1)   # esclera: vermelho escuro nas pontas -> laranja-dourado no meio
ri = np.hypot(u, v) / .17                                       # iris
ang = np.arctan2(v, u); fib = .75 + .25 * np.sin(ang * 46 + ruido(20, 2) * 6)
iris = np.stack([1.0 * np.ones_like(u), (.88 - .45 * ri) * fib, (.32 - .25 * ri) * fib], -1) * (1 - .35 * ss(.55, 1, ri))[..., None]
mi = ss(1.02, .96, ri)
fen = np.abs(u) / np.clip(np.sqrt(np.clip(1 - (v / .18) ** 2, 0, 1)), .03, None)
pup = ss(.05, .03, fen) * (np.abs(v) < .18)   # fenda vertical (serpente)
aroP = ss(.075, .05, fen) * (1 - pup) * (np.abs(v) < .18)
sombra = (.6 + .4 * ss(-.3, .5, ey * -1 + .2))[..., None]          # sombra da palpebra de cima
olhoC = esc * (1 - mi[..., None]) + iris * mi[..., None]
olhoC *= (1 - pup)[..., None]; olhoC = olhoC * (1 - aroP[..., None]) + aroP[..., None] * np.array([.55, .03, .02])
OLHOS = {'completo': olhoC * sombra, 'base': esc * sombra}        # base = sem iris/pupila: o ceu (js/ceu_l2.js) desenha a iris VIVA por cima
# veias escuras saindo do olho
vei = np.zeros((N, N), np.float32)
for k in range(14):
    a0 = rng.uniform(0, 6.283); comp = rng.uniform(.25, .55); px, py = np.cos(a0) * .55, np.sin(a0) * .22
    for t in np.linspace(0, 1, 60):
        a0 += rng.uniform(-.25, .25) * .3; px += np.cos(a0) * comp / 60; py += np.sin(a0) * comp / 60
        d = np.hypot(u - px, v - py); vei = np.maximum(vei, np.exp(-(d / (.003 + .004 * (1 - t))) ** 2) * (1 - t))
vei *= (1 - dentro)
glow = np.exp(-(np.hypot(u / .55, v / .3)) ** 2 * 3) * .22
alfa = ss(R, R - .012, r)
for nome, olho in OLHOS.items():
    cor = base * (1 - dentro[..., None]) + olho * dentro[..., None]
    cor = cor * (1 - borda[..., None] * .8)                         # palpebra escura
    cor *= (1 - .7 * vei[..., None]); cor += (vei[..., None] * np.array([.25, 0, 0]) * .4)
    if nome == 'completo': cor += glow[..., None] * np.array([1, .35, .08])     # na base o brilho e do shader (pulsa)
    img = np.dstack([np.clip(cor, 0, 1), alfa])
    arq = SAIDA if nome == 'completo' else SAIDA.replace('lua_sangue.png', 'lua_sangue_base.png')
    Image.fromarray((img * 255).astype(np.uint8)).filter(ImageFilter.SMOOTH).save(arq)
    print('ok', os.path.abspath(arq))
