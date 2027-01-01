import os, subprocess, sys, glob

UMODEL = r'C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\ferramentas para l2\umodel_materials.exe'
CLIENTE = r'C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x'
BLENDER = r'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe'
RAIZ = os.path.abspath(r'C:\TECX SOFTHOUSE\IS ONLINE\prototipo')
SCRIPT_MONTAR = os.path.join(RAIZ, 'tools', 'montar_npc.py')
OUT_DIR = os.path.join(RAIZ, 'assets', 'personagens')
TEMP_DIR = os.path.join(RAIZ, 'assets', 'temp_npc_exports')

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEMP_DIR, exist_ok=True)

NPCS = [
    {
        'id': 'clarissa',
        'mesh': 'a_teleporter_FHuman_m00',
        'anim': 'a_teleporter_FHuman_anim',
        'altura': 1.75,
        'giro': 0.0,
        'out': 'npc_clarissa.glb'
    },
    {
        'id': 'altran',
        'mesh': 'a_smith_MDwarf_m00',
        'anim': 'a_smith_MDwarf_anim',
        'altura': 1.35,
        'giro': 0.0,
        'out': 'npc_altran.glb'
    },
    {
        'id': 'galladucci',
        'mesh': 'a_traderA_Mhuman_m00',
        'anim': 'a_traderA_Mhuman_anim',
        'altura': 1.80,
        'giro': 0.0,
        'out': 'npc_galladucci.glb'
    },
    {
        'id': 'wilford',
        'mesh': 'a_warehouse_keeper_MDwarf_m00',
        'anim': 'a_warehouse_keeper_MDwarf_anim',
        'altura': 1.35,
        'giro': 0.0,
        'out': 'npc_wilford.glb'
    },
    {
        'id': 'mammon',
        'mesh': 'Black_Market_Trader_MDwarf_set_m00',
        'anim': 'Black_Market_trader_set_anim',
        'altura': 1.40,
        'giro': 0.0,
        'out': 'npc_mammon.glb'
    },
    # [dion 03/12/2026] NPCs nativos de Dion (fase 1): os modelos que ainda nao tinham GLB
    {'id': 'casey', 'mesh': 'a_traderB_MHuman_m00', 'anim': 'a_traderB_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_traderB_MHuman.glb'},
    {'id': 'sonia', 'mesh': 'a_traderA_FHuman_m00', 'anim': 'a_traderA_FHuman_anim', 'altura': 1.75, 'giro': 0.0, 'out': 'npc_traderA_FHuman.glb'},
    {'id': 'lara', 'mesh': 'a_traderB_FHuman_m00', 'anim': 'a_traderB_FHuman_anim', 'altura': 1.75, 'giro': 0.0, 'out': 'npc_traderB_FHuman.glb'},
    # [dion 03/12/2026] fase 2: os 8 guardas de Dion usam a mesma malha
    {'id': 'guarda', 'mesh': 'a_guard_MHuman_m00', 'anim': 'a_guard_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_guard_MHuman.glb'},
    # [dion 03/12/2026] fase 3: mestres de classe e treinadores de Dion (id = malha)
    {'id': 'a_fighterguild_master_Mhuman', 'mesh': 'a_fighterguild_master_Mhuman_m00', 'anim': 'a_fighterguild_master_Mhuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_fighterguild_master_Mhuman.glb'},
    {'id': 'a_sanctuary_master_MHuman', 'mesh': 'a_sanctuary_master_MHuman_m00', 'anim': 'a_sanctuary_master_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_sanctuary_master_MHuman.glb'},
    {'id': 'a_guild_master_MDarkElf', 'mesh': 'a_guild_master_MDarkElf_m00', 'anim': 'a_guild_master_MDarkElf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_guild_master_MDarkElf.glb'},
    {'id': 'e_patriarch_MOrc', 'mesh': 'e_patriarch_MOrc_m00', 'anim': 'e_patriarch_MOrc_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_patriarch_MOrc.glb'},
    {'id': 'e_smith_master_MDwarf', 'mesh': 'e_smith_master_MDwarf_m00', 'anim': 'e_smith_master_MDwarf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_smith_master_MDwarf.glb'},
    {'id': 'e_warehouse_master_MDwarf', 'mesh': 'e_warehouse_master_MDwarf_m00', 'anim': 'e_warehouse_master_MDwarf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_warehouse_master_MDwarf.glb'},
    {'id': 'a_fighterguild_teacher_FHuman', 'mesh': 'a_fighterguild_teacher_FHuman_m00', 'anim': 'a_fighterguild_teacher_FHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_fighterguild_teacher_FHuman.glb'},
    {'id': 'a_fighterguild_teacher_FElf', 'mesh': 'a_fighterguild_teacher_FElf_m00', 'anim': 'a_fighterguild_teacher_FElf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_fighterguild_teacher_FElf.glb'},
    {'id': 'a_mageguild_teacher_MDarkElf', 'mesh': 'a_mageguild_teacher_MDarkElf_m00', 'anim': 'a_mageguild_teacher_MDarkElf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_mageguild_teacher_MDarkElf.glb'},
    {'id': 'e_fighterguild_teacher_MOrc', 'mesh': 'e_fighterguild_teacher_MOrc_m00', 'anim': 'e_fighterguild_teacher_MOrc_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_fighterguild_teacher_MOrc.glb'},
    {'id': 'a_sanctuary_teacher_FHuman', 'mesh': 'a_sanctuary_teacher_FHuman_m00', 'anim': 'a_sanctuary_teacher_FHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_sanctuary_teacher_FHuman.glb'},
    {'id': 'a_fighterguild_teacher_FDarkElf', 'mesh': 'a_fighterguild_teacher_FDarkElf_m00', 'anim': 'a_fighterguild_teacher_FDarkElf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_fighterguild_teacher_FDarkElf.glb'},
    {'id': 'a_mageguild_teacher_FElf', 'mesh': 'a_mageguild_teacher_FElf_m00', 'anim': 'a_mageguild_teacher_FElf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_mageguild_teacher_FElf.glb'},
    {'id': 'a_mageguild_teacher_MHuman', 'mesh': 'a_mageguild_teacher_MHuman_m00', 'anim': 'a_mageguild_teacher_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_mageguild_teacher_MHuman.glb'},
    {'id': 'a_mageguild_teacher_MElf', 'mesh': 'a_mageguild_teacher_MElf_m00', 'anim': 'a_mageguild_teacher_MElf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_mageguild_teacher_MElf.glb'},
    {'id': 'e_clergyman_MOrc', 'mesh': 'e_clergyman_MOrc_m00', 'anim': 'e_clergyman_MOrc_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_clergyman_MOrc.glb'},
    {'id': 'a_fighterguild_teacher_MHuman', 'mesh': 'a_fighterguild_teacher_MHuman_m00', 'anim': 'a_fighterguild_teacher_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_fighterguild_teacher_MHuman.glb'},
    {'id': 'a_fighterguild_teacher_MElf', 'mesh': 'a_fighterguild_teacher_MElf_m00', 'anim': 'a_fighterguild_teacher_MElf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_fighterguild_teacher_MElf.glb'},
    # [dion 03/12/2026] fase 4: lojas especiais, Sete Selos, Olimpiada, guildas e Clan Hall (id = malha)
    {'id': 'e_mageguild_teacher_MOrc', 'mesh': 'e_mageguild_teacher_MOrc_m00', 'anim': 'e_mageguild_teacher_MOrc_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_mageguild_teacher_MOrc.glb'},
    {'id': 'e_traderB_master_MDwarf', 'mesh': 'e_traderB_master_MDwarf_m00', 'anim': 'e_traderB_master_MDwarf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_traderB_master_MDwarf.glb'},
    {'id': 'e_mine_teacher_FDwarf', 'mesh': 'e_mine_teacher_FDwarf_m00', 'anim': 'e_mine_teacher_FDwarf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_mine_teacher_FDwarf.glb'},
    {'id': 'a_traderC_Mhuman', 'mesh': 'a_traderC_Mhuman_m00', 'anim': 'a_traderA_Mhuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_traderC_Mhuman.glb'},
    {'id': 'priest_of_dawn', 'mesh': 'priest_of_dawn_m00', 'anim': 'priest_of_dawn_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_priest_of_dawn.glb'},
    {'id': 'priest_of_dusk', 'mesh': 'priest_of_dusk_m00', 'anim': 'priest_of_dusk_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_priest_of_dusk.glb'},
    {'id': 'black_market_trader_MDwarf', 'mesh': 'black_market_trader_MDwarf_m00', 'anim': 'Black_Market_trader_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_black_market_trader_MDwarf.glb'},
    {'id': 'heroes_obelisk_human', 'mesh': 'heroes_obelisk_human_m00', 'anim': 'heroes_obelisk_human_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_heroes_obelisk_human.glb'},
    {'id': 'a_fisherA_Mhuman', 'mesh': 'a_fisherA_Mhuman_m00', 'anim': 'a_wharfinger_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_fisherA_Mhuman.glb'},
    {'id': 'a_maidB_FHuman', 'mesh': 'a_maidB_FHuman_m00', 'anim': 'a_maidB_FHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_maidB_FHuman.glb'},
    {'id': 'a_chamberlain_MHuman', 'mesh': 'a_chamberlain_MHuman_m00', 'anim': 'a_chamberlain_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_chamberlain_MHuman.glb'},
    {'id': 'e_common_people_MDwarf', 'mesh': 'e_common_people_MDwarf_m00', 'anim': 'e_common_people_MDwarf_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_common_people_MDwarf.glb'},
    {'id': 'e_common_people_MOrc', 'mesh': 'e_common_people_MOrc_m00', 'anim': 'e_common_people_MOrc_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_e_common_people_MOrc.glb'},
    {'id': 'a_common_peopleA_MHuman', 'mesh': 'a_common_peopleA_MHuman_m00', 'anim': 'a_common_peopleA_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_common_peopleA_MHuman.glb'},
    # [01/01/2027] Newbie Guide (30598, Talking Island)
    {'id': 'a_sanctuary_teacher_MHuman', 'mesh': 'a_sanctuary_teacher_MHuman_m00', 'anim': 'a_sanctuary_teacher_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_sanctuary_teacher_MHuman.glb', 'tex': ['b00', 'b01', 'f', 'h']},
    {'id': 'a_casino_MHuman', 'mesh': 'a_casino_MHuman_m00', 'anim': 'a_casino_MHuman_anim', 'altura': 1.80, 'giro': 0.0, 'out': 'npc_a_casino_MHuman.glb'},
]
if sys.argv[1:]: NPCS = [n for n in NPCS if n['id'] in sys.argv[1:]]      # so os pedidos (ex.: python exportar_todos_npcs.py casey sonia lara)

for npc in NPCS:
    print(f"=== Processando {npc['id']} ({npc['mesh']}) ===")
    d = os.path.join(TEMP_DIR, npc['id'])
    os.makedirs(d, exist_ok=True)

    # 1. Exportar Mesh (.psk) e Texturas (.png)
    cmd_mesh = [UMODEL, f'-path={CLIENTE}', '-export', '-psk', '-png', f"-obj={npc['mesh']}", 'LineageNpcs.ukx', f'-out={d}']
    subprocess.run(cmd_mesh, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # 2. Exportar Anim (.psa)
    cmd_anim = [UMODEL, f'-path={CLIENTE}', '-export', '-psk', f"-obj={npc['anim']}", 'LineageNpcs.ukx', f'-out={d}']
    subprocess.run(cmd_anim, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # 2b. malha sem nome de material (material_0, material_1...): a textura de cada slot vem do npcgrp, na ordem
    for k, sf in enumerate(npc.get('tex', [])):
        t = npc['mesh'] + '_t00_' + sf
        subprocess.run([UMODEL, f'-path={CLIENTE}', '-export', '-png', f'-obj={t}', 'LineageNPCsTex.utx', f'-out={d}'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for a in glob.glob(os.path.join(d, '**', t + '.png'), recursive=True): os.replace(a, os.path.join(os.path.dirname(a), f'material_{k}.png'))

    # 3. Localizar arquivos exportados
    psk_list = glob.glob(os.path.join(d, '**', f"{npc['mesh']}.psk"), recursive=True)
    psa_list = glob.glob(os.path.join(d, '**', f"{npc['anim']}.psa"), recursive=True)
    tex_dir = os.path.join(d, 'LineageNpcsTex', 'Texture')
    if not os.path.exists(tex_dir):
        tex_dir = d

    if not psk_list:
        print(f"  [ERRO] PSK nao encontrado para {npc['id']}")
        continue

    psk = psk_list[0]
    psa = psa_list[0] if psa_list else 'none'
    out_glb = os.path.join(OUT_DIR, npc['out'])

    print(f"  PSK: {os.path.basename(psk)}")
    print(f"  PSA: {os.path.basename(psa) if psa != 'none' else 'Nenhum'}")
    print(f"  Montando GLB: {npc['out']}...")

    cmd_blender = [
        BLENDER, '-b', '--python', SCRIPT_MONTAR, '--',
        psk, psa, tex_dir, out_glb, str(npc['altura']), str(npc['giro'])
    ]
    res = subprocess.run(cmd_blender, capture_output=True, text=True)
    if os.path.exists(out_glb):
        print(f"  [OK] Sucesso! Tamanho: {round(os.path.getsize(out_glb)/1024)} KB\n")
    else:
        print(f"  [FALHA] Blender erro:\n{res.stdout}\n{res.stderr}\n")

print("Todos os NPCs foram processados!")
