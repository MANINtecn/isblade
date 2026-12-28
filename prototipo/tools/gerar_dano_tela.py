"""Monta a folha do dano na tela (assets/ui/dano/dano_l2.webp) com as texturas ORIGINAIS do 300x do Icaro
(motor do dano do Essence no cliente Interlude: Interface.Damage.*, arte aprovada em 10/09/2026).

    python tools/gerar_dano_tela.py "<...>/InterludeEssence/interface/Textures"

Os .tga estao de cabeca para baixo de proposito (o Unreal le a origem no topo): aqui voltam ao normal.
Folha 768x416, celulas de 64 de largura (o passo do original) por 104 de altura:
  linha 0: 0..9 brancos, '+' | linha 1: 0..9 dourados (critico) | linhas 2 e 3 (de 104): palavras de 256x104
"""
import os, sys
from PIL import Image

def abre(b, n): return Image.open(os.path.join(b, n)).convert('RGBA').transpose(Image.FLIP_TOP_BOTTOM)

def main():
    base = sys.argv[1]
    F = Image.new('RGBA', (768, 416), (0, 0, 0, 0))
    for l, pre in enumerate(('dmg_digit', 'dmg_cdigit')):
        for i in range(10): F.paste(abre(base, '%s%d.tga' % (pre, i)).crop((32, 12, 96, 116)), (i * 64, l * 104))
    F.paste(abre(base, 'dmg_plus.tga').crop((32, 12, 96, 116)), (640, 0))
    for i, n in enumerate(('critical', 'overhit', 'blocked', 'resisted', 'evaded')):
        F.paste(abre(base, 'dmg_%s.tga' % n).crop((0, 76, 256, 180)), (i % 3 * 256, 208 + i // 3 * 104))
    aqui = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ui', 'dano')
    os.makedirs(aqui, exist_ok=True)
    F.save(os.path.join(aqui, 'dano_l2.webp'), quality=80, alpha_quality=85, method=6)

main()
