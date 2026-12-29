"""Poses NATIVAS de parado/andar/correr/guarda de cada raca (do proprio PSA do L2) -> assets/personagens/loco_l2/<Nome>.glb (so esqueleto + clipes, 48 fps).
Dono 02/12/2026: o mago tem que segurar a arma como no L2 (varinha de 1 mao = *_1HS; cajado de 2 maos = *_2HS da raca mistica), nada de guarda de espada de 2 maos do lutador.
Roda dentro do Blender (sem janela):
  blender -b -P loco_l2_anims.py -- <Nome> <malha.psk> <anim.psa> <saida.glb> [PREVIA=<pasta> no ambiente para pranchas de quadros]
Clipes exportados (nome no jogo = nome do L2 sem o sufixo da raca): Wait/Walk/Run/AtkWait de 1HS e 2HS."""
import bpy, sys, os
A = sys.argv[sys.argv.index('--') + 1:]
NOME, PSK, PSA, OUT = A[0], A[1], A[2], A[3]
QUERO = ['Wait_1HS', 'Walk_1HS', 'Run_1HS', 'AtkWait_1HS', 'Wait_2HS', 'Walk_2HS', 'Run_2HS', 'AtkWait_2HS']
if os.environ.get('CONJURA'): QUERO = ['CastShort', 'CastMid', 'CastLong', 'CastEnd', 'MagicNotarget', 'MagicThrow', 'MagicShot']      # [23/12/2026] CONJURA=1: conjuracao nativa completa -> assets/personagens/conjura_l2/<Nome>.glb
if os.environ.get('RACA'):      # [29/12/2026] RACA=1: golpes e posturas de todas as armas + sociais, sentar e pegar da propria raca; depois compactar com tools/blender_fx/compacta_raca_l2.py
    import re; _g = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'js', 'guardiao.js'), encoding='utf8').read()
    QUERO = re.findall(r"'(\w+)'", _g[_g.index('var NATIVOS_1H'):].split(']')[0]) + ['Social_nod', 'Social_victory', 'Social_Atk', 'Social_yes', 'Social_no', 'Social_bow', 'Social_unaware', 'Social_waiting_a', 'Social_laugh', 'Social_clap', 'Social_dance', 'Social_sad', 'Sit', 'SitWait', 'Stand', 'PicItem']
K48 = 48.0      # o jogo usa 48 qps
def taxas_psa(caminho):
    """[05/12/2026] AnimRate de cada sequencia (bloco ANIMINFO do PSA). ANTES o script supunha 30 qps para tudo, mas cada clipe do L2 tem a sua taxa
    (FElf: Run 20, Walk 15, Wait 3 a 6): a corrida saia 1,6x e o parado ate 10x mais rapido ('parece speed de GM', dono)."""
    import struct; d = open(caminho, 'rb').read(); o = 0; r = {}
    while o + 32 <= len(d):
        cid = d[o:o + 20].split(bytes(1))[0].decode('latin1'); sz, cnt = struct.unpack('<ii', d[o + 24:o + 32]); o += 32
        if cid.startswith('ANIMINFO'):
            for i in range(cnt):
                q = d[o + i * sz:o + (i + 1) * sz]; nm = q[:64].split(bytes(1))[0].decode('latin1'); r[nm.lower()] = struct.unpack('<f', q[128 + 24:128 + 28])[0]
        o += sz * cnt
    return r
TAXA = taxas_psa(PSA); print('TAXAS', {k: v for k, v in TAXA.items() if any(w in k for w in ('run_', 'walk_', 'wait_'))})
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.io_scene_psk_psa')
bpy.ops.import_scene.psk(filepath=PSK)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in bpy.data.objects: o.select_set(False)
bpy.context.view_layer.objects.active = arm; arm.select_set(True)
getattr(bpy.ops.psa_import, 'import')(filepath=PSA)
def fcs(act):
    if hasattr(act, 'fcurves'): return list(act.fcurves)
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for bag in getattr(strip, 'channelbags', []): out.extend(list(bag.fcurves))
    return out
def base(n):
    for q in QUERO:
        if n.lower() == q.lower() or n.lower().startswith(q.lower() + '_'): return q
    return None
ad = arm.animation_data or arm.animation_data_create()
achou = {}
for a in list(bpy.data.actions):
    q = base(a.name)
    if q and q not in achou: achou[q] = a
print('ACHOU', NOME, sorted(achou))
if os.environ.get('PREVIA'):      # prancha: 1 quadro (o do meio) de cada clipe, vista 3/4, esqueleto
    pv = os.environ['PREVIA']; os.makedirs(pv, exist_ok=True); sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.render.resolution_x = sc.render.resolution_y = 300; sc.display.shading.light = 'STUDIO'
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.05, 0.06, 0.09); arm.data.display_type = 'STICK'; arm.show_in_front = True
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); cam.data.type = 'ORTHO'; sc.camera = cam
    alvo = bpy.data.objects.new('alvo', None); sc.collection.objects.link(alvo)
    tc = cam.constraints.new('TRACK_TO'); tc.target = alvo; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
    for q, a in achou.items():
        ad.action = a
        try: ad.action_slot = a.slots[0]
        except Exception: pass
        f = int((a.frame_range[0] + a.frame_range[1]) / 2); sc.frame_set(f); bpy.context.view_layer.update()
        zs = [(arm.matrix_world @ b.head).z for b in arm.pose.bones]; h = max(zs) - min(zs); cz = (max(zs) + min(zs)) / 2
        pel = arm.matrix_world @ next(b for b in arm.pose.bones if 'pelvis' in b.name.lower()).head
        cam.data.ortho_scale = h * 1.25; alvo.location = (pel.x, pel.y, cz); cam.location = (pel.x + h * 1.2, pel.y - h * 1.6, cz + h * 0.1)
        sc.render.filepath = os.path.join(pv, '%s_%s.png' % (NOME, q)); bpy.ops.render.render(write_still=True)
# ---- clipes finais: tempo pela taxa do proprio clipe (48 / AnimRate), comecando no quadro 0; um trilho NLA por clipe
ad.action = None
novos = []
for q, src in achou.items():
    n0 = src.frame_range[0]; novo = src.copy(); novo.name = q; novo.use_fake_user = True
    taxa = TAXA.get(src.name.lower()) or next((v for k, v in TAXA.items() if k.startswith(q.lower() + '_')), 30.0); K = K48 / taxa
    print('CLIPE', q, src.name, 'taxa', taxa, 'quadros', src.frame_range[1] - n0, '->', round((src.frame_range[1] - n0) / taxa, 2), 's')
    for fc in fcs(novo):
        for kp in fc.keyframe_points:
            kp.co[0] = (kp.co[0] - n0) * K; kp.handle_left[0] = (kp.handle_left[0] - n0) * K; kp.handle_right[0] = (kp.handle_right[0] - n0) * K
        fc.update()
    novos.append(novo)
for o in list(bpy.data.objects):
    if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)
for a in list(bpy.data.actions):
    if a not in novos: bpy.data.actions.remove(a)
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
for nv in novos:
    t = ad.nla_tracks.new(); t.name = nv.name; st = t.strips.new(nv.name, 0, nv)
    try: st.action_slot = nv.slots[0]
    except Exception as e: print('slot', e)
    st.name = nv.name; t.mute = False
bpy.context.scene.render.fps = 48
bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                          export_optimize_animation_size=True, export_yup=True, export_apply=False, export_skins=True, export_def_bones=False, export_anim_single_armature=True)
print('OK', NOME, OUT, os.path.getsize(OUT) // 1024, 'KB')
