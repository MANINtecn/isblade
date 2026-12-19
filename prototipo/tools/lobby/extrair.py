"""Lobby nativo do L2 Interlude (maps/Lobby.unr, Ver111 -> decifrado em raw/Lobby.unr): tira todos os atores uteis para raw/atores_Lobby.json (mesmo formato do dion/extrair_atores.py)."""
import json, collections
from ue2_pkg import Pacote
pk = Pacote('raw/Lobby.unr'); out = collections.defaultdict(list)
def ref(v): return pk.nome_ref(v) if isinstance(v, int) else v
CL = ('StaticMeshActor', 'MovableStaticMeshActor', 'AmbientSoundObject', 'Light', 'Emitter', 'ZoneInfo', 'SkyZoneInfo', 'InterpolationPoint', 'PlayerStart', 'NMovableSunLight', 'NSun', 'NMoon', 'TerrainInfo', 'LevelInfo', 'Projector')
for e in pk.exports:
    c = e['classe']
    if c not in CL or e['tam'] <= 0: continue
    try: pr = pk.propriedades(e)
    except Exception: continue
    loc = pr.get('Location') if isinstance(pr.get('Location'), tuple) else (0, 0, 0)
    o = {'n': e['nome'], 'x': loc[0], 'y': loc[1], 'z': loc[2], 'rot': pr.get('Rotation', (0, 0, 0)), 'esc': pr.get('DrawScale', 1.0), 'esc3': pr.get('DrawScale3D'), 'pre': pr.get('PrePivot'),
         'grupo': pr.get('Group'), 'apagado': bool(pr.get('bDeleteMe') or pr.get('bPendingDelete')), 'oculto': bool(pr.get('bHidden'))}
    if 'StaticMesh' in pr: o['malha'] = ref(pr['StaticMesh'])
    if c in ('Light', 'NMovableSunLight'):
        for k in ('LightBrightness', 'LightHue', 'LightSaturation', 'LightRadius', 'LightType', 'LightEffect', 'LightPeriod', 'LightPhase', 'bCorona', 'LightCone'): o[k] = pr.get(k)
    if c == 'AmbientSoundObject': o['som'] = ref(pr.get('AmbientSound', 0)); o['raio'] = pr.get('SoundRadius'); o['vol'] = pr.get('SoundVolume')
    if c == 'ZoneInfo': o['neblina'] = [pr.get('DistanceFogStart'), pr.get('DistanceFogEnd')]; o['cor_neblina'] = list(pr['DistanceFogColor']) if isinstance(pr.get('DistanceFogColor'), bytes) else None; o['ambiente'] = pr.get('AmbientVector'); o['brilho'] = pr.get('AmbientBrightness')
    if c == 'LevelInfo': o['ambiente'] = pr.get('AmbientVector'); o['brilho'] = pr.get('AmbientBrightness')
    out[c].append(o)
json.dump(out, open('raw/atores_Lobby.json', 'w'), indent=0, default=str)
print({k: len(v) for k, v in out.items()})
