"""Junta as varreduras de visibilidade (calcular.mjs) na tabela que o jogo baixa: assets/maps/dion/dion_visivel.bin (gzip). Leitor: js/oclusao.js.
Cada varredura traz, por ponto, 4 alturas (0,8 / 3 / 8 / 15 m acima do piso). Faixa da camera = uniao das duas alturas que a cercam; cada celula soma as 8 vizinhas.
Grade com personagens (calcular.mjs com alvos): cada ponto traz ainda 176 bytes = quais quadrados de 8 m do chao (37 x 38, a partir de 1430,-240) aparecem.
Uso: python tools/oclusao/empacotar.py PASTA cidA,cidB campo      (uma grade por argumento; partes da mesma grade separadas por virgula, de cima para baixo)"""
import sys, json, struct, gzip, os
import numpy as np
P = sys.argv[1]; SAIDA = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'maps', 'dion', 'dion_visivel.bin'); N = 2369; NB = (N + 7) >> 3
SEMPRE = [124, 125, 126, 127, 128, 129, 130, 903, 904, 905, 906, 907, 908, 909]      # transparentes (chamas, agua): sempre
cab, dados = b'', b''
for g in sys.argv[2:]:
    J = [json.load(open(os.path.join(P, n + '.json'))) for n in g.split(',')]; j = J[0]; nx = len(j['bases'][0]); nz = sum(len(q['bases']) for q in J)
    ALVO = os.path.getsize(os.path.join(P, g.split(',')[0] + '.bin')) == nx * len(J[0]['bases']) * 4 * (NB + 176); TB = NB + (176 if ALVO else 0)
    V = np.concatenate([np.fromfile(os.path.join(P, n + '.bin'), np.uint8) for n in g.split(',')]).reshape(nz, nx, 4, TB)
    B = np.array([[np.nan if v is None else v for v in l] for q in J for l in q['bases']], np.float32)
    F = np.stack([V[:, :, 0] | V[:, :, 1], V[:, :, 1] | V[:, :, 2], V[:, :, 2] | V[:, :, 3]])
    D = np.zeros_like(F)
    for dz in (-1, 0, 1):
        for dx in (-1, 0, 1):
            D[:, max(0, dz):nz + min(0, dz), max(0, dx):nx + min(0, dx)] |= F[:, max(0, -dz):nz + min(0, -dz), max(0, -dx):nx + min(0, -dx)]
    A = D[..., NB:]; D = D[..., :NB].copy()
    for s in SEMPRE: D[..., s >> 3] |= 1 << (s & 7)
    # na borda da grade faltam vizinhas: a celula da borda fica sem base e o jogo usa a grade seguinte (ou desenha tudo)
    B[0, :] = B[-1, :] = np.nan; B[:, 0] = B[:, -1] = np.nan
    R = D.reshape(-1, NB); X = R.copy(); X[1:] ^= R[:-1]
    print(g, nx, 'x', nz, 'media visivel por faixa', [round(float(np.unpackbits(D[k]).sum()) / nx / nz) for k in range(3)], 'cru MB', round(X.nbytes / 1e6, 1), 'quadrados de chao', round(float(np.unpackbits(A).sum()) / A.shape[0] / nx / nz) if ALVO else '-')
    cab += struct.pack('<fffHHfffHH', j['x0'], j['z0'], j['P'], nx, nz, *((1430, -240, 8, 37, 38) if ALVO else (0, 0, 1, 0, 0))) + B.tobytes(); dados += X.tobytes()
    if ALVO: R = A.reshape(-1, 176); X = R.copy(); X[1:] ^= R[:-1]; dados += X.tobytes()
z = gzip.compress(struct.pack('<IHH', 0x3156434f, N, len(sys.argv) - 2) + cab + dados, 9, mtime=0); open(SAIDA, 'wb').write(z); print('arquivo MB', round(len(z) / 1e6, 2))
