"""NPCs NATIVOS da cidade de Dion (dono 03/12/2026: "vamos portar os npcs nativos de dion"; fase 1 = os que tem funcao).
Fonte: servidor aCis (spawnlist/20_22.xml: posicao e direcao reais; npcs/*.xml: nome e titulo) e cliente (npcgrp: malha -> GLB em assets/personagens).
Gera (rodar na pasta prototipo):  python tools/dion/gerar_npcs_dion.py   ->  data/npcs_dion.json  (js/dion_npcs.js desenha)
Conversao L2 -> Dion local (tools/dion/escala.py, K = 2): x = (x_L2 - 16169) * 0,04 ; z = (y_L2 - 146880) * 0,04 ; y = (z_L2 + 1966 - GEO_UU) * 0,04
(no jogo Dion fica em x + 1500 no mundo da cidade). Direcao: heading do L2 (0..65535, a partir de +X para +Y) -> rotY = pi/2 - a.
Fala: a primeira pagina do HTML nativo do NPC (data/html do aCis), traduzida."""
import os, re, json, glob, math

AQUI = os.path.dirname(os.path.abspath(__file__)); PROTO = os.path.dirname(os.path.dirname(AQUI))
DP = r"C:\TECX SOFTHOUSE\L2 IKARUS INTERCROW\L2 INTERLUDE ACIS\aCis_datapack\data\xml"
OX, OY, OZ, F, GEO_UU = 16169.0, 146880.0, -1966.0, 0.04, 22.0

# papel = funcao no jogo (gk = teleporte, ferreiro = forja, armazem, loja); modelo = GLB (malha do npcgrp); alt = altura no jogo (humano do L2 = 2,25 m)
FASE = {
    30059: {'papel': 'gk', 'modelo': 'npc_clarissa', 'alt': 2.18,                 # a_teleporter_FHuman
            'fala': 'Não é má ideia ir com calma e descansar pelo caminho quando se viaja a pé para outra vila. Mas, se você não tem tempo, nós, os Gatekeepers, podemos ajudar abrindo a porta do espaco e do tempo.<br><br>Então, para onde deseja ir?'},
    30458: {'papel': 'ferreiro', 'modelo': 'npc_altran', 'alt': 1.68,             # a_smith_MDwarf
            'fala': 'Bem-vindo, viajante! Sou o ferreiro Poitan, ao seu dispor.<br><br>Por sorte, acabei de dar os últimos retoques na minha oficina e ela já está aberta. Você é o meu primeiro cliente! O que posso fazer por você neste belo dia?'},
    30058: {'papel': 'armazem', 'modelo': 'npc_wilford', 'alt': 1.68,             # a_warehouse_keeper_MDwarf
            'fala': 'Este armazém é uma bela obra, feita pelas mãos da nossa raça. Nunca tivemos um acidente, nunca. Que tal essa segurança?'},
    30057: {'papel': 'armazem', 'modelo': 'npc_wilford', 'alt': 1.68,             # a_warehouse_keeper_MDwarf
            'fala': 'Você está viajando, não está? Pretende mesmo carregar toda essa bagagem por aí? Numa viagem, leve só o necessário.<br><br>Pode confiar seus valores a nós, a Guilda do Portão de Ferro! Guardaremos tudo em segurança para você.'},
    30061: {'papel': 'loja', 'modelo': 'npc_traderB_MHuman', 'alt': 2.25,         # a_traderB_MHuman
            'fala': 'O tio Sabrin diz que a melhor vida é prosperar nos negócios, mas eu não acho. Um homem deve deixar sua marca no mundo. Estou preso aqui vendendo mercadorias, mas logo vou embora.<br><br>Vou para a capital de Aden, onde há grandes castelos e construções impressionantes, atrás dos meus sonhos.'},
    30060: {'papel': 'loja', 'modelo': 'npc_galladucci', 'alt': 2.25,             # a_traderA_MHuman
            'fala': 'O povo de Dion já não é tão generoso, por causa da revolta dos camponeses de alguns anos atrás. Em tempos difíceis como estes, você é responsável pela própria defesa!<br><br>Nossas mercadorias são bem diferentes daquelas coisas grosseiras vendidas no interior de Talking Island. Não precisa comprar, só dê uma olhada.'},
    30063: {'papel': 'loja', 'modelo': 'npc_traderB_FHuman', 'alt': 2.15,         # a_traderB_FHuman
            'fala': 'Bem-vindo. Este lugar pode parecer diferente para você, pois reformamos a loja há pouco tempo. Vendemos várias poções de vida e de magia, o essencial para os aventureiros.<br><br>Não é verdade que a grande diferença entre um aventureiro novato e um experiente é o quanto ele está bem equipado? Você está com sorte: temos ótimos itens na loja.'},
    30062: {'papel': 'loja', 'modelo': 'npc_traderA_FHuman', 'alt': 2.15,         # a_traderA_FHuman
            'fala': 'Hum... com licença. Precisa de alguma coisa? Aqui, deixe-me mostrar algumas coisas que oferecemos. Ou, se veio vender, deixe-me ver o que você tem.<br><br>Pense o que quiser de mim, mas sou uma avaliadora de primeira quando se trata de itens usados.'},
}
LOJA = {30060: 'sabrin', 30061: 'casey', 30062: 'sonia', 30063: 'lara'}      # loja de cada Trader em data/loja.json (tools/l2_dados/lojas_dion.py: buyLists do L2)
TITULO_PT = {'Gatekeeper': 'Gatekeeper', 'Blacksmith': 'Blacksmith', 'Warehouse Keeper': 'Warehouse Keeper', 'Warehouse Freightman': 'Warehouse Freightman', 'Trader': 'Trader'}

nomes = {}
for f in glob.glob(os.path.join(DP, 'npcs', '*.xml')):
    s = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<npc id="(\d+)"([^>]*)>', s):
        a = m.group(2); g = lambda k: (re.search(k + r'="([^"]*)"', a) or [None, ''])[1]
        nomes[int(m.group(1))] = (g('name'), g('title'))
s = open(os.path.join(DP, 'spawnlist', '20_22.xml'), encoding='utf8').read()
out = []
for mk in re.finditer(r'<npcmaker name="([^"]*)"([^>]*)>(.*?)</npcmaker>', s, re.S):
    if 'event=' in mk.group(2): continue                                       # NPC so de evento fica fora
    for n in re.finditer(r'<npc id="(\d+)" pos="(-?\d+);(-?\d+);(-?\d+);(-?\d+)"', mk.group(3)):
        i = int(n.group(1))
        if i not in FASE: continue
        x, y, z, hd = (int(n.group(k)) for k in range(2, 6)); a = hd / 65536 * 2 * math.pi; c = FASE[i]; nm, ti = nomes[i]
        out.append({'id': i, 'nome': nm, 'titulo': TITULO_PT.get(ti, ti), 'papel': c['papel'], **({'loja': LOJA[i]} if i in LOJA else {}), 'modelo': c['modelo'], 'alt': c['alt'], 'fala': c['fala'],
                    'x': round((x - OX) * F, 2), 'z': round((y - OY) * F, 2), 'y': round((z - OZ - GEO_UU) * F, 2), 'rot': round(math.pi / 2 - a, 3)})
falta = set(FASE) - {o['id'] for o in out}
assert not falta, falta
json.dump({'_nota': __doc__.split('\n')[0] + ' Gerado por tools/dion/gerar_npcs_dion.py (coordenadas = Dion local; no mundo x + 1500).', 'npcs': sorted(out, key=lambda o: o['id'])},
          open(os.path.join(PROTO, 'data', 'npcs_dion.json'), 'w', encoding='utf8', newline='\n'), ensure_ascii=False, indent=1)
for o in out: print(o['id'], o['nome'], o['papel'], o['x'], o['y'], o['z'], o['rot'])
