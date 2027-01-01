# Mapas de luz das placas das lojas de Dion (js/placas_dion.js), feitos da propria textura do L2 em assets/dion/dion_cidade_20_22.glb.
#   python tools/dion/placas_luz.py [pasta_de_conferencia]   -> assets/fx/placas/{fsign,sign}0N.webp
# R = emblema (metal claro; a madeira fica fora), G = plaqueta do nome, B = a peca que se MEXE (martelo, argola, liquido, espada, asas), desenhada na pose de repouso.
# Tudo e medido em pixels da fachada (256 x 256); a pendurada usa o mesmo desenho em outra escala (AJ = escala e deslocamento, achados por comparacao).
import io, json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
PROTO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SAI = os.path.join(PROTO, 'assets', 'fx', 'placas'); K = 2   # 2 = 512 px de altura
F = {1: ((75, 48, 180, 158), (66, 188, 192, 218)), 2: ((98, 28, 162, 163), (62, 188, 193, 218)), 3: ((88, 38, 174, 163), (62, 188, 190, 218)),
     4: ((70, 42, 188, 170), (53, 188, 206, 218)), 5: ((78, 42, 178, 178), (58, 188, 202, 218)), 6: ((80, 42, 172, 192), (56, 188, 202, 218))}
H = {1: ((26, 83, 104, 160), (23, 63, 106, 83)), 2: ((28, 93, 102, 224), (16, 69, 110, 92)), 3: ((23, 76, 104, 196), (27, 56, 102, 77)),
     4: ((16, 80, 112, 176), (13, 59, 114, 81)), 5: ((10, 80, 110, 203), (11, 55, 115, 79)), 6: ((22, 72, 102, 194), (14, 195, 114, 221))}
def texturas():
    f = open(os.path.join(PROTO, 'assets', 'dion', 'dion_cidade_20_22.glb'), 'rb').read(); n = struct.unpack('<I', f[12:16])[0]; j = json.loads(f[20:20 + n]); B = 28 + n; o = {}
    for m in j['materials']:
        if not m.get('name', '').startswith(('interior_B_sign0', 'interior_B_fsign0')): continue
        im = j['images'][j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]; v = j['bufferViews'][im['bufferView']]; p = B + v.get('byteOffset', 0)
        o[m['name'][11:]] = Image.open(io.BytesIO(f[p:p + v['byteLength']])).convert('RGBA')
    return o
def caixa(w, h, b, s):
    yy, xx = np.mgrid[0:h, 0:w] / K; x0, y0, x1, y1 = b
    return np.clip((xx - x0) / s, 0, 1) * np.clip((x1 - xx) / s, 0, 1) * np.clip((yy - y0) / s, 0, 1) * np.clip((y1 - yy) / s, 0, 1)
def borra(a, r): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255
def luz(im, n, em, pl):
    w, h = im.width * K, im.height * K; al = np.asarray(im.split()[3].resize((w, h), Image.LANCZOS)) / 255.
    a = np.asarray(im.convert('RGB').resize((w, h), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.5, 90, 2))) / 255.; lum = a @ np.array([.3, .59, .11])
    m = np.clip((lum + (a[..., 2] - a[..., 0]) * 1.3 - .27) / .3, 0, 1)                      # metal claro/frio sim, madeira marrom nao
    if n == 3: m = np.maximum(m, np.clip((a.max(2) - a.min(2) - .25) / .2, 0, 1) * .9)       # estrelas, lua e o liquido azul
    R = m * caixa(w, h, em, 5) * al; R *= np.clip((borra(R, 3 * K) - .12) / .16, 0, 1)
    return R, caixa(w, h, pl, 3) * np.clip((lum - .36) / .22, 0, 1) * al
def poli(pts, r=1.0):                                                                       # poligono liso em pixels da fachada
    q = 4; im = Image.new('L', (256 * q, 256 * q)); ImageDraw.Draw(im).polygon([(x * q, y * q) for x, y in pts], fill=255)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r * q)).resize((256 * K, 256 * K), Image.LANCZOS)) / 255.
def peca(n, R):
    I = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
    if n == 1:      # martelo: a cabeca do desenho, girada para a pose da batida (cabo para a direita, face na bigorna) + cabo de luz
        cb = poli([(149, 54), (174, 77), (162, 91), (138, 69)], .6); cab = np.maximum(R * cb, cb * .5); c = (157 * K, 73 * K); g = 128      # o cabo original desce para a esquerda; aqui vai para a direita
        t = I(cab).rotate(g, Image.BICUBIC, center=c, translate=((116 - 157) * K, (81 - 73) * K)); t = np.asarray(t) / 255.
        return np.maximum(borra(t, .6) * 1.15, poli([(124, 79.5), (171, 82), (171, 87.5), (124, 84.5)], .7) * .8)
    if n == 2: return R * np.maximum(poli([(98, 116), (112, 108), (146, 108), (160, 116), (160, 162), (98, 162)], 1.5) - poli([(119, 104), (137, 104), (134, 128), (127, 136), (121, 128)], 1), 0)      # argola
    if n == 3: return poli([(119, 91), (134, 91), (142, 104), (158, 126), (150, 152), (108, 152), (97, 126), (111, 103)], .9)      # miolo do frasco
    if n == 4:      # espada do canto de cima a esquerda: pomo, cabo e guarda do desenho + a lamina inteira no MESMO eixo, do pomo (73, 47) a ponta entalhada (165, 163.5)
        return np.maximum(R * poli([(68, 42), (78, 42), (96, 62), (106, 54), (109, 60), (102, 75), (84, 84), (76, 82), (86, 70), (68, 52)], 1), np.maximum(lamina((73, 47), (165, 163.5), 33, 9, 5.4, 17), np.maximum(lamina((73, 47), (95.9, 76), 2, 1.7, 1.7, 1), poli([(71, 46), (73.5, 44.5), (76, 46), (76, 49), (73.5, 50.5), (71, 49)], .6))))
    if n == 5:      # cabo e guarda do desenho + UMA lamina so, do pomo (167, 50) a ponta entalhada (87, 170): emendar os pedacos do desenho deixava um degrau na lua
        return np.maximum(np.maximum(R * poli([(172, 42), (176, 58), (160, 80), (156, 106), (146, 98), (144, 88), (136, 86), (122, 90), (116, 86), (120, 74), (142, 72), (156, 48)], 1), lamina((167, 50), (87, 170), 43, 4, 4.7, 36, -1)), lamina((164, 54.5), (140, 90.5), 0, 1.9, 1.9, 1) * .7)
    return R * np.maximum(poli([(98, 108), (119, 82), (122, 84), (122, 120), (100, 118)], .6), poli([(158, 108), (137, 82), (134, 84), (134, 120), (156, 118)], .6))      # asas
def lamina(a, p, ini, larg, fim, bico, lado=1):                                                          # lamina reta de luz no eixo a -> p: comeca em ini, meia largura de larg (na guarda) ate fim, ponta nos ultimos bico pixels; um lado claro e outro na sombra, como no desenho
    a, p = np.array(a, float), np.array(p, float); L = np.hypot(*(p - a)); u = (p - a) / L; yy, xx = np.mgrid[0:256 * K, 0:256 * K] / K; dx, dy = xx - a[0], yy - a[1]
    s = dx * u[0] + dy * u[1]; t = dx * -u[1] + dy * u[0]; w = (larg + (fim - larg) * np.clip((s - ini) / (L - bico - ini), 0, 1)) * np.clip((L - s) / bico, 0, 1); liso = np.clip((w - np.abs(t)) / .8 + .2, 0, 1) * np.clip((s - ini) / 1.5, 0, 1) * (s < L)
    return liso * (np.where(t * lado < 0, .92, .58) + .25 * np.exp(-(t / .8) ** 2))
def ajuste(a, b):                                                                           # escala e deslocamento do emblema da fachada (a) na pendurada (b)
    q = K * 2; A = Image.fromarray((a * 255).astype('uint8')).resize((128, 128), Image.BOX); B = borra(b, K * 1.5)[::q, ::q]; B = B - B.mean(); melhor = (-9,)
    for s in np.arange(.6, 1.06, .02):
        for e in np.arange(.9, 1.13, .04):
            w, h = int(128 * s), int(128 * s * e); t = np.asarray(A.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(.75))) / 255.; P = np.zeros((B.shape[0] + h * 2, B.shape[1] + w * 2)); P[h:h + B.shape[0], w:w + B.shape[1]] = B
            cc = np.fft.irfft2(np.fft.rfft2(P) * np.conj(np.fft.rfft2(t, P.shape)), P.shape); y, x = np.unravel_index(cc.argmax(), cc.shape); v = cc[y, x] / (np.sqrt((t * t).sum()) + 1e-6)
            if v > melhor[0]: melhor = (v, w / 128, h / 128, (x - w) * 2, (y - h) * 2)
    return [float(round(v, 4)) for v in melhor[1:]]
if __name__ == '__main__':
    os.makedirs(SAI, exist_ok=True); T = texturas(); conf = Image.new('RGB', (6 * 260, 540)); AJ = {}
    for n in range(1, 7):
        R, G = luz(T['fsign0%d' % n], n, *F[n]); P = peca(n, R); S = {'fsign0%d' % n: (R, G, P)}
        r, g = luz(T['sign0%d' % n], n, *H[n]); AJ[n] = s = ajuste(R, r)
        p = np.asarray(Image.fromarray((np.clip(P, 0, 1) * 255).astype('uint8')).transform((r.shape[1], r.shape[0]), Image.AFFINE, (1 / s[0], 0, -s[2] * K / s[0], 0, 1 / s[1], -s[3] * K / s[1]), Image.BICUBIC)) / 255.
        S['sign0%d' % n] = (r, g, p)
        for nome, c in S.items():
            im = Image.fromarray(((np.clip(np.dstack(c), 0, 1) * 255).astype('uint8') >> 3) * 8);      # sem perda: o WebP comum mistura a cor das letras na peca que gira
            im.save(os.path.join(SAI, nome + '.webp'), lossless=True, quality=100, method=6); conf.paste(im.resize((im.width // K, im.height // K)), ((n - 1) * 260, 0 if nome[0] == 'f' else 270))
    print('AJ =', json.dumps(AJ))
    if len(sys.argv) > 1: conf.save(os.path.join(sys.argv[1], 'folha3.png'))
