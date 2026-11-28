"""Detalhe repetido do chao de Dion (pedido do dono 28/11/2026: chao "esquisito"/manchado).
O chao (montar_chao.py) e UMA textura de 4096 px para o tile inteiro (~1310 m): cada pixel cobre ~0,32 m, entao a grama/terra/pedra das camadas do L2 vira mancha.
No L2 o terreno repete as texturas das camadas por cima das mascaras. Aqui fazemos o mesmo, barato para o celular (2 texturas a mais, 2 leituras por pixel):
  - assets/maps/dion/dion_chao_pesos.png    (1024 px, tile inteiro) R = grama, G = terra, B = pedra de rua; rocha = 1 - R - G - B
                                             = as MESMAS mascaras e a mesma ordem de pintura de montar_chao.py (CAMADAS)
  - assets/maps/dion/dion_chao_detalhe.jpg  (256 px, repete) R/G/B = relevo (brilho) das texturas DI_G2, DI_S4, G_floor01; a rocha usa o G em escala maior
O shader (js/chao_detalhe.js) multiplica a cor do chao pelo detalhe do grupo de cada ponto, alinhado com a pintura original.
Uso (na pasta tools/dion):  python detalhe_chao.py"""
import os, numpy as np, cv2
from PIL import Image

SAIDA = os.path.join('..', '..', 'assets', 'maps', 'dion')
N = 1024
def alfa(nome):                               # igual a montar_chao.alfa
    a = np.asarray(Image.open('raw_dion/terreno_utx/T_20_22/Texture/20_22_%s.png' % nome).convert('L'), np.float32) / 255.0
    return cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA if a.shape[0] > N else cv2.INTER_CUBIC).clip(0, 1)
GRUPO = {'DI_S4': 1, 'DI_S10': 1, 'DI_S5': 1, 'GUG03': 1, 'DI_G2': 0, 'DI_G3': 0, 'G_floor01': 2, 'DI_C5': 3}
CAMADAS = [('DI_S4', 'S1'), ('DI_S10', 'S2'), ('DI_G2', 'G'), ('DI_G2', 'G1'), ('DI_G3', 'G2'), ('DI_C5', 'C'), ('DI_S5', 'R'), ('G_floor01', 'ST01'), ('GUG03', 'S1_C')]   # = montar_chao.CAMADAS
W = np.zeros((N, N, 4), np.float32); W[..., 1] = 1                      # fundo: DI_S4 (terra)
for tn, an in CAMADAS:
    a = alfa(an)[..., None]; W *= (1 - a); W[..., GRUPO[tn]] += a[..., 0]
W /= W.sum(-1, keepdims=True)
Image.fromarray((W[..., :3] * 255 + .5).clip(0, 255).astype(np.uint8)).save(os.path.join(SAIDA, 'dion_chao_pesos.png'), optimize=True)

def relevo(nome, pasta='raw_dion/tex/t_dion/Texture'):
    L = np.asarray(Image.open(os.path.join(pasta, nome + '.png')).convert('L'), np.float32)
    h, w = L.shape; baixa = cv2.GaussianBlur(np.tile(L, (3, 3)), (0, 0), 24)[h:2 * h, w:2 * w]      # tira a cor media (essa ja esta na pintura de 4096): fica so o desenho fino (3x3 = borda que repete)
    hp = L - baixa; hp /= max(1e-3, np.percentile(np.abs(hp), 98))
    return (128 + 110 * hp.clip(-1, 1)).clip(0, 255).astype(np.uint8)
D = np.dstack([relevo('DI_G2'), relevo('DI_S4'), relevo('G_floor01')])
Image.fromarray(D).save(os.path.join(SAIDA, 'dion_chao_detalhe.jpg'), quality=92)
print('pesos medios (grama, terra, pedra, rocha):', np.round(W.reshape(-1, 4).mean(0), 3))
