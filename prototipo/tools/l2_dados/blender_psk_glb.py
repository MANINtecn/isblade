"""Roda DENTRO do Blender (blender.exe -b --python blender_psk_glb.py -- <manifesto.json> <pasta_saida>): converte cada modelo PSK do L2 em .glb com a textura,
do mesmo jeito dos .glb de arma que o jogo ja usa (escala em unidades do L2, eixos do exportador glTF do Blender), para o encaixe na mao do personagem funcionar igual."""
import bpy, os, sys, json
man = json.load(open(sys.argv[sys.argv.index('--') + 1], encoding='utf8')); saida = sys.argv[sys.argv.index('--') + 2]
os.makedirs(saida, exist_ok=True); ok = 0
for m in man:
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.preferences.addon_enable(module='bl_ext.user_default.io_scene_psk_psa')
        bpy.ops.import_scene.psk(filepath=m['psk'])
        meshes = [o for o in bpy.data.objects if o.type == 'MESH']
        if m.get('png') and meshes:
            mat = bpy.data.materials.new(name='Mat_' + m['nome']); mat.use_nodes = True
            bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            tex = mat.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(m['png'])
            mat.node_tree.links.new(bsdf.inputs['Base Color'], tex.outputs['Color'])
            if 'Metallic' in bsdf.inputs: bsdf.inputs['Metallic'].default_value = m.get('metal', 0.75)
            if 'Roughness' in bsdf.inputs: bsdf.inputs['Roughness'].default_value = m.get('rough', 0.35)
            for o in meshes: o.data.materials.clear(); o.data.materials.append(mat)
        bpy.ops.export_scene.gltf(filepath=os.path.join(saida, m['nome'] + '.glb'), export_format='GLB'); ok += 1
    except Exception as e:
        print('ERRO', m['nome'], e)
print('GLB_FEITOS', ok, 'de', len(man))
