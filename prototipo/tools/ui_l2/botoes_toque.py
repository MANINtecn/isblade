"""[30/12/2026] Botoes do celular com texturas do cliente do servidor do Icaro (janela AutoPlay / auto-farm, pacote system/L2FARIS_CH3.u, extraido com o umodel).
Uso: python botoes_toque.py <pasta L2FARIS_CH3/Texture> <pasta de saida assets/ui/mobile>
  slot.png / slot_on.png = AutoPlaySlotOff_BG(_Over): disco escuro com aro dourado; aro.png = so o aro de fora (vai por cima do icone); espada.png = FightON_Auto"""
import sys
from PIL import Image
import numpy as np
E, S = sys.argv[1], sys.argv[2]
def corta(n):
    m = Image.open(f'{E}/{n}.png').convert('RGBA'); return m.crop((3, 3, 72, 72)).resize((138, 138), Image.LANCZOS)
corta('AutoPlaySlotOff_BG').save(S + '/slot.png', optimize=True); corta('AutoPlaySlotOff_BG_Over').save(S + '/slot_on.png', optimize=True)
a = np.asarray(corta('AutoPlaySlotOff_BG')).astype(float).copy(); y, x = np.mgrid[0:138, 0:138]; r = np.hypot(x - 68.5, y - 68.5)
a[..., 3] *= np.clip((r - 60.5) / 2, 0, 1); Image.fromarray(a.astype('uint8')).save(S + '/aro.png', optimize=True)
Image.open(E + '/FightON_Auto.png').convert('RGBA').resize((128, 128), Image.LANCZOS).save(S + '/espada.png', optimize=True)
