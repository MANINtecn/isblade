"""Roda DENTRO do Blender (chamado por acrescentar_gestos.py): blender -b --python gestos_blender.py -- <malha.psk> <anim.psa> <saida.glb>
Exporta so o esqueleto com os gestos de parado do L2 (SpWait01 -> gesto1, Social01 -> gesto2, Social02 -> gesto3), o golpe especial (SpAtk01 -> hab) e o wait (para conferir com o modelo do jogo)."""
import bpy, sys
PSK, PSA, OUT = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.io_scene_psk_psa')
bpy.ops.import_scene.psk(filepath=PSK)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in bpy.data.objects: o.select_set(False)
bpy.context.view_layer.objects.active = arm; arm.select_set(True)
getattr(bpy.ops.psa_import, 'import')(filepath=PSA)
NOMES = {'spwait01': 'gesto1', 'spwait': 'gesto1', 'social01': 'gesto2', 'social02': 'gesto3', 'spatk01': 'hab', 'wait': 'wait'}
for a in list(bpy.data.actions):
    k = NOMES.get(a.name.lower())
    if k: a.name = k; a.use_fake_user = True
    else: bpy.data.actions.remove(a)
if arm.animation_data is None: arm.animation_data_create()
arm.animation_data.action = bpy.data.actions.get('wait')
print('GESTOS', [a.name for a in bpy.data.actions])
for m in bpy.data.materials: m.use_nodes = False
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False, export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_materials='NONE', export_cameras=False, export_lights=False, export_yup=True)
