"""Exporta com o UModel (glTF + PNG + .mat) todos os pacotes de malha e textura que o Lobby.unr usa -> raw/malhas e raw/tex. Uso: python exportar_pacotes.py"""
import os, subprocess
from ue2_pkg import Pacote
from camadas_ue2 import caminho
UM = r"C:/TECX SOFTHOUSE/L2 IKARUS INTERCROW/ferramentas para l2/umodel_materials.exe"
CLI = r"C:/TECX SOFTHOUSE/L2 IKARUS INTERCROW/L2 IKARUS PVP 300x/Cliente Interlud 300x"
pk = Pacote('raw/Lobby.unr'); pc = {caminho(pk, -(i + 1)).split('.')[0].lower() for i, im in enumerate(pk.imports) if im['classe'] in ('StaticMesh', 'Texture', 'Shader', 'FinalBlend', 'Combiner')}
for pasta, out, op in (('staticmeshes', 'raw/malhas', ['-gltf', '-png']), ('textures', 'raw/tex', ['-png'])):
    A = {os.path.splitext(f)[0].lower(): f for f in os.listdir(CLI + '/' + pasta)}
    for p in sorted(pc):
        if p not in A: continue
        r = subprocess.run([UM, '-path=' + CLI, '-export', *op, '-nooverwrite', '-out=' + os.path.abspath(out), CLI + '/' + pasta + '/' + A[p]], capture_output=True, text=True, errors='replace')
        print(pasta, p, r.returncode, (r.stdout or '').strip().splitlines()[-1:][:1])
