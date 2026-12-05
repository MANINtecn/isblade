"""Gera os fundos da HUD nativa do L2 Interlude no tema CARMESIM (assets/ui/l2c/).
Posicoes e tamanhos = interface.xdat retail (xml ct0): StatusWnd, TargetStatusWnd, ShortcutWndHorizontal, MenuWnd, ChatWnd, RadarContainerWnd.
Texturas: assets/ui/exported/L2UI_CH3 (retail), assets/ui/l2ui/Texture (borda vertical TargetFrame*), assets/ui/ikarustm (tema carmesim do 300x).
Carmesim (regra do diario 12/10/2026 do 300x): miolo preto, partes claras -> (170,30,40); saturacao > .55 fica como esta.
Uso: python tools/ui_l2/gerar_hud_carmesim.py   (rodar na pasta prototipo)"""
import os, glob, colorsys
from PIL import Image
BASE = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'ui')
OUT = os.path.join(BASE, 'l2c'); os.makedirs(OUT, exist_ok=True)
IDX = {}
for d in ('ikarustm', 'l2ui/Texture', 'exported/L2UI_CH3/Texture'):
    for f in glob.glob(os.path.join(BASE, d, '*.png')): IDX.setdefault(os.path.basename(f)[:-4].lower(), f)
def T(n): return Image.open(IDX[n.lower()]).convert('RGBA')
def carm(im):
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a: continue
            h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            if s > .55 and .15 < l < .85: continue
            t = max(0, min(1, (l - .28) / .45))
            px[x, y] = (int(170 * t + 10 * (1 - t)), int(30 * t + 8 * (1 - t)), int(40 * t + 10 * (1 - t)), a)
    return im
def area(im): return im.crop(im.split()[-1].getbbox())
def put(img, t, x, y, w=None, h=None, uv=None, tile=False):
    if uv: t = t.crop(uv)
    w = w or t.width; h = h or t.height
    if tile:
        k = Image.new('RGBA', (w, h))
        for yy in range(0, h, t.height):
            for xx in range(0, w, t.width): k.paste(t, (xx, yy))
        t = k
    elif t.size != (w, h): t = t.resize((w, h), Image.BILINEAR)
    img.alpha_composite(t, (x, y))
def alca(img, h):
    # borda vertical de 12 px a esquerda (l2ui.TargetFrameTop/Center/Bottom) com a textura ORIGINAL do L2:
    # o dono (05/12) viu que a versao recolorida 'parece gerada'; no tema carmesim do 300x so a barra de titulo e os botoes mudam de cor
    a, b, c = [area(T(n)) for n in ('TargetFrameTop', 'TargetFrameCenter', 'TargetFrameBottom')]
    put(img, a, 0, 0, 12, a.height); put(img, c, 0, h - c.height, 12, c.height); put(img, b, 0, a.height, 12, h - a.height - c.height)
def salva(img, n): img.save(os.path.join(OUT, n)); print(n, img.size)

# StatusWnd 176x84
im = Image.new('RGBA', (176, 84))
put(im, T('smallwindow2_back1'), 12, 0, 16, 84, uv=(0, 0, 16, 76))
put(im, T('smallwindow2_back2'), 28, 0, 144, 84, uv=(0, 0, 16, 76))
put(im, T('ps_sizecontrol1'), 168, 0, 4, 84, uv=(0, 0, 4, 76))
put(im, area(T('ps_levelback')), 15, 6, 22, 20)
alca(im, 84); salva(im, 'status_bg.png')

# TargetStatusWnd 176x46
im = Image.new('RGBA', (176, 46))
put(im, T('SmallWindow_Back1'), 12, 0, 16, 46, uv=(0, 0, 16, 46), tile=True)
put(im, T('SmallWindow_Back2'), 28, 0, 128, 46, uv=(0, 0, 16, 46), tile=True)
put(im, T('SmallWindow_Back3_ex'), 156, 0, 19, 46, uv=(0, 0, 19, 46), tile=True)
alca(im, 46); salva(im, 'target_bg.png')

# ShortcutWndHorizontal 504x46 (sem setas/paginas: a barra do jogo e fixa em 12 slots Q E R F T G 1-6)
im = Image.new('RGBA', (504, 46))
put(im, T('shortcut_back'), 12, 0, uv=(0, 0, 492, 46))  # o fundo comeca depois da borda (casas em 33, 70...)
alca(im, 46); salva(im, 'shortcut_bg.png')

# MenuWnd: original 173x46 com 4 botoes; aqui 210x46 com 5 (o 5o e o livro de skills do jogo)
im = Image.new('RGBA', (210, 46))
put(im, T('Smallwindow_back1'), 12, 0, 16, 46, uv=(0, 0, 16, 46))
put(im, T('Smallwindow_back2'), 28, 0, 166, 46, uv=(0, 0, 16, 46))
put(im, T('Smallwindow_back3'), 194, 0, 16, 46, uv=(0, 0, 16, 46))
alca(im, 46); salva(im, 'menu_bg.png')

# ChatWnd 348x187 (abas e campo ficam no DOM)
im = Image.new('RGBA', (348, 187))
put(im, T('Chatting_Back2'), 0, 0, uv=(0, 0, 348, 18))
put(im, T('Chatting_Back3'), 0, 18, 348, 105, uv=(0, 0, 348, 15), tile=True)
put(im, T('Chatting_Back4'), 0, 123, uv=(0, 0, 348, 18))
put(im, T('Chatting_Back1'), 0, 141, uv=(0, 0, 348, 46))
salva(im, 'chat_bg.png')
for n, o in (('Chatting_Tab1', 'chat_aba_on.png'), ('Chatting_Tab2', 'chat_aba.png')): salva(T(n).crop((0, 0, 64, 23)), o)

# Radar: aro redondo (radar_back) e marcador do norte
salva(area(T('radar_back')), 'radar_aro.png'); salva(T('radar_n'), 'radar_n.png')

# Molduras das janelas (barra de titulo carmesim do IkarusTM) e botoes
for n in ('FrameBackLeft', 'FrameBackMid', 'FrameBackRight', 'FrameCloseBtn', 'FrameCloseOnBtn', 'frameclosebtn_over', 'FrameMiniBtn', 'FrameMiniOnBtn', 'frameminibtn_over'):
    salva(T(n), n.lower() + '.png')
for n in ('menubutton1', 'menubutton2', 'menubutton3', 'menubutton4', 'menubutton1_over', 'menubutton2_over', 'menubutton3_over', 'menubutton4_over', 'menubutton1_down', 'menubutton2_down', 'menubutton3_down', 'menubutton4_down', 'FrameCloseBtn'):
    if n.lower() in IDX: salva(area(T(n)) if n.startswith('menu') else T(n), n.lower() + '.png')

# Corpo das janelas de NPC/loja (L2UI_CH3.NpcWnd.npc1_back, area visivel) e botao padrao Btn1 do tema (IkarusTM)
salva(area(T('npc1_back')), 'npc_corpo.png')
for n, o in (('Btn1_normal', 'btn1.png'), ('btn1_normal_over', 'btn1_over.png'), ('Btn1_normalOn', 'btn1_on.png'), ('Btn1_normalDisable', 'btn1_off.png')):
    salva(area(T(n)), o)

# SystemMenuWnd (menu do botao de sistema): o fundo do L2 tem 7 faixas de 37 px; o jogo usa 3 itens (Opcoes, Reiniciar, Sair)
b = area(T('systemmenu_back'))
im = Image.new('RGBA', (b.width, 8 + 3 * 37 + 8))
im.alpha_composite(b.crop((0, 0, b.width, 8 + 3 * 37)), (0, 0)); im.alpha_composite(b.crop((0, b.height - 8, b.width, b.height)), (0, 8 + 3 * 37))
salva(im, 'sysmenu_bg.png')
for i in (5, 6, 7):
    for suf in ('', '_over', '_down'): salva(area(T('systemicon%d%s' % (i, suf))), 'systemicon%d%s.png' % (i, suf))
# OptionWnd: fundo das abas (ssq_back) e das 3 paginas (option1/2/3_back, 256x432)
salva(area(T('ssq_back')), 'opt_abas.png')
for i in (1, 2, 3): salva(T('option%d_back' % i).crop((0, 0, 256, 432)), 'opt%d.png' % i)
# Janela de tutorial (TutorialViewerWnd): topo, meio (repete) e base
for i in (1, 2, 3): salva(area(T('tutorial_back%d' % i)), 'tutorial%d.png' % i)
# controles nativos (l2ui): checkbox, combobox, slider
for n in ('CheckBox', 'CheckBox_checked', 'ComboBox1', 'ComboBox3', 'slider_back', 'slider_cursor', 'slider_cursor_over'): salva(area(T(n)), n.lower() + '.png')
