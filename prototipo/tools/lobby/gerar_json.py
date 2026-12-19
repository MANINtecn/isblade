"""Atores uteis do Lobby.unr para o lobby do jogo: camera de selecao, luzes, tochas, neblina, sons. Mesma origem/escala do montar_lobby.py. Saida: ../../assets/maps/lobby/lobby.json"""
import json, math, colorsys
A = json.load(open('raw/atores_Lobby.json'))
K = 2.0; CAM = (-16659.0, 238397.0, -6196.0); OX, OY, OZ = CAM[0], CAM[1], -6256.0
def g(x, y, z): return [round((x - OX) / 50.0 * K, 3), round((z - OZ) / 50.0 * K, 3), round((y - OY) / 50.0 * K, 3)]     # (x, y cima, z)
def rgb(h, s, b):      # UE2: LightHue 0-255, LightSaturation 255 = branco, brilho 0-255
    r, gg, bb = colorsys.hsv_to_rgb((h or 0) / 255.0, max(0.0, min(1.0, (255 - (s if s is not None else 255)) / 255.0)), 1.0); return [round(r, 3), round(gg, 3), round(bb, 3)]
ip = [a for a in A['InterpolationPoint'] if a['n'] == 'InterpolationPoint0'][0]
yaw = (ip['rot'][1] * 360.0 / 65536.0) % 360.0; pitch = ip['rot'][0] * 360.0 / 65536.0
if pitch > 180: pitch -= 360
if pitch < -180: pitch += 360
fw_ue = (math.cos(math.radians(yaw)) * math.cos(math.radians(pitch)), math.sin(math.radians(yaw)) * math.cos(math.radians(pitch)), math.sin(math.radians(pitch)))
out = {'origem_uu': [OX, OY, OZ], 'escala': K, 'unidade': '1 unidade = 50 uu / K metros do jogo; game=(ux-OX)/50*K, (uz-OZ)/50*K, (uy-OY)/50*K',
       'camera_selecao': {'fonte': 'InterpolationPoint0 (SceneManager Char_Select_Warp)', 'pos': g(ip['x'], ip['y'], ip['z']), 'yaw_ue_graus': round(yaw, 2), 'pitch_ue_graus': round(pitch, 2), 'frente': [round(fw_ue[0], 4), round(fw_ue[2], 4), round(fw_ue[1], 4)]},
       'camera_criacao': None, 'luzes': [], 'tochas': [], 'sons': [], 'neblina': None, 'ambiente': None}
for a in A['InterpolationPoint']:
    if a['n'] == 'InterpolationPoint5':
        y = (a['rot'][1] * 360.0 / 65536.0) % 360.0; out['camera_criacao'] = {'fonte': 'InterpolationPoint5 (Char_Create_Warp / Logon_Warp)', 'pos': g(a['x'], a['y'], a['z']), 'yaw_ue_graus': round(y, 2)}
for a in A['Light']:
    if 'Gludio_Castle' not in str(a.get('grupo')): continue
    if a.get('LightBrightness') is None: continue            # coronas (LightType 6) sao so o brilho do sprite
    out['luzes'].append({'n': a['n'], 'pos': g(a['x'], a['y'], a['z']), 'cor': rgb(a['LightHue'], a['LightSaturation'], a['LightBrightness']), 'brilho': a['LightBrightness'], 'raio': a.get('LightRadius'), 'periodo': a.get('LightPeriod')})
for a in A['StaticMeshActor']:
    if a.get('malha') == 'Default_Flame01' and 'Gludio_Castle' in str(a.get('grupo')): out['tochas'].append(g(a['x'], a['y'], a['z']))
for a in A['AmbientSoundObject']:
    if 'select' in str(a.get('grupo')): out['sons'].append({'som': a['som'], 'pos': g(a['x'], a['y'], a['z']), 'raio': a['raio'], 'vol': a['vol'], 'grupo': a['grupo']})
z2 = [z for z in A['ZoneInfo'] if z['n'] == 'ZoneInfo2'][0]
out['neblina'] = {'cor_rgb': z2['cor_neblina'][:3], 'inicio': round(z2['neblina'][0] / 50 * K, 2), 'fim': round(z2['neblina'][1] / 50 * K, 2)}
out['ambiente'] = {'zona': z2['ambiente'], 'brilho': z2['brilho']}
# tapete (Brush26) = palco do personagem
out['tapete_centro'] = g(-16704.0 + 7.15, 238592.0 + 6.0, -6256.0)
json.dump(out, open('../../assets/maps/lobby/lobby.json', 'w'), indent=1)
print(json.dumps({k: out[k] for k in ('camera_selecao', 'camera_criacao', 'tapete_centro', 'neblina')}, indent=1), len(out['luzes']), 'luzes', len(out['tochas']), 'tochas', len(out['sons']), 'sons')
