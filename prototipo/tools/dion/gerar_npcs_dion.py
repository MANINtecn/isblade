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
    # ---- fase 2 (03/12/2026): os 8 guardas (malha a_guard_MHuman); no jogo so conversam (a fala nativa) ----
    30071: {'papel': 'guarda', 'modelo': 'npc_guard_MHuman', 'alt': 2.3,
            'fala': 'Venha, venha, meu jovem amigo. Bem-vindo a Dion. Sou Lucas, o responsável pelos guardas daqui. É a sua primeira viagem a Dion?<br><br>Não sei o que o traz aqui, mas a nossa vila é muito quieta e pacífica. Peço que se comporte com modéstia e não cause incidentes enquanto estiver aqui.<br><br>Além disso, fora da vila é muito perigoso. Se puder, viaje em grupo. Boa sorte, então!'},
    30072: {'papel': 'guarda', 'modelo': 'npc_guard_MHuman', 'alt': 2.3,
            'fala': 'Ahh... O que foi?! Não vê que estou de serviço? Este soldado não tem tempo para jogar conversa fora com gente como você, andarilho do interior. Não me amole. Faça o favor de sumir da minha frente.<br><br>Ei, caipira! Há uma vila do seu feitio. Se seguir esta estrada à minha frente, chegará a uma vila chamada Floran. É uma vila do interior, perfeita para um matuto como você.'},
    30073: {'papel': 'guarda', 'modelo': 'npc_guard_MHuman', 'alt': 2.3,
            'fala': 'Como vai, honrado viajante? Veio à nossa vila para ver a grande Concha de Cruma? Se veio, é melhor desistir.<br><br>Muitos vieram a esta vila para ver a Concha de Cruma, mas raramente vi alguém voltar inteiro de lá. Os Pântanos onde fica a Concha de Cruma estão cheios de monstros há eras. Nem os nossos guardas gostam de chegar perto.'},
    30074: {'papel': 'guarda', 'modelo': 'npc_guard_MHuman', 'alt': 2.3,
            'fala': 'Saudações. Seja muito bem-vindo à nossa vila. Há muitas áreas perigosas por aqui, então tome cuidado redobrado ao viajar.<br><br>Cuidado especial depois do templo à minha frente, onde se veem as ruínas deixadas pelos gigantes de outrora. Nunca se sabe quando ou onde algum monstro vai atacar de surpresa.'},
    30075: {'papel': 'guarda', 'modelo': 'npc_guard_MHuman', 'alt': 2.3,
            'fala': 'Ei, forasteiro. Se for para Giran, não saia desta estrada no caminho. Se deixar o caminho por um instante, pode ter um encontro azarado com as tropas fugitivas.<br><br>São criminosos cruéis e violentos. Antes de partir, vá ao templo e reze a Einhasad para nunca encontrá-los.'},
    30076: {'papel': 'guarda', 'modelo': 'npc_guard_MHuman', 'alt': 2.3,
            'fala': 'Se seguir a estrada à minha frente para o leste, chegará fácil ao Bazar de Giran. Só lembre de ficar alerta ao passar pelo Campo de Execução, mais ou menos no meio do caminho. Aquele lugar está infestado de mortos-vivos malignos.<br><br>Que a proteção divina de Einhasad o acompanhe.'},
    30465: {'papel': 'guarda', 'modelo': 'npc_guard_MHuman', 'alt': 2.3,
            'fala': 'Você é um rosto novo. Veio de terras estrangeiras? Saiba que a especialidade de Dion é a mandrágora!<br><br>E sabe onde fica a maior Fazenda de Mandrágoras de Dion? É só seguir a estrada à minha frente e verá a fazenda de Aaron Nightshade, a maior plantação de mandrágoras de Dion.'},
    30466: {'papel': 'guarda', 'modelo': 'npc_guard_MHuman', 'alt': 2.3,
            'fala': 'Escute aqui, por acaso está indo às Fazendas de Mandrágora? Se eu fosse você, pensaria duas vezes antes de ir lá. É um lugar muito inquietante.<br><br>O dono é Aaron Nightshade. Ninguém sabe de onde ele veio nem o que fazia antes. Há muita coisa suspeita sobre ele. De todo jeito, se eu fosse você, nunca iria lá.'},
    # ---- fase 3 (03/12/2026): mestres de classe (troca de classe no Nv 20/40, como no L2) e treinadores (no jogo a skill vem pelo nivel: so conversam) ----
    30066: {'papel': 'mestre', 'classes': ['humanfighter', 'elvenfighter', 'knight', 'elfknight', 'l2fighter', 'warrior', 'rogue', 'gladiator', 'warlord', 'paladin', 'darkavenger', 'treasurehunter', 'hawkeye', 'templeknight', 'elvenscout', 'swordsinger', 'plainswalker', 'silverranger'], 'modelo': 'npc_a_fighterguild_master_Mhuman', 'alt': 2.3,
            'fala': 'Quem segue o caminho do guerreiro é bem-vindo aqui, amigo. Sou o Grand Master Pabris, líder desta Guilda dos Guerreiros.<br><br>Treinar jovens como você é ao mesmo tempo o meu maior desafio e a minha melhor recompensa.'},
    30070: {'papel': 'mestre', 'classes': ['humanmystic', 'elvenmystic', 'humanwizard', 'cleric', 'elvenwizard', 'l2mystic', 'necromancer', 'warlock', 'elemental', 'bishop', 'prophet', 'spellsinger', 'elvenoracle', 'elementalsummoner', 'elvenelder'], 'modelo': 'npc_a_sanctuary_master_MHuman', 'alt': 2.25,
            'fala': 'Bem-vindo ao caloroso regaço de Einhasad, a deusa da luz. Que acontecimento o trouxe até mim?<br><br>Pelo santo nome de Einhasad, rezo para que eu possa ajudá-lo!'},
    30462: {'papel': 'mestre', 'classes': ['darkfighter', 'darkmystic', 'palusknight', 'darkwizard', 'l2fighter', 'l2mystic', 'shillienknight', 'spellhowler', 'assassin', 'bladedancer', 'abysswalker', 'phantomranger', 'shillientemplar', 'spectraldancer', 'ghosthunter', 'ghostsentinel', 'shillienoracle', 'phantomsummoner', 'shillienelder', 'stormscreamer', 'spectralmaster', 'shilliensaint'], 'modelo': 'npc_a_guild_master_MDarkElf', 'alt': 2.3,
            'fala': 'Bem-vindo! Foi Shilen, a Deusa da Água Escura, que o guiou até aqui? Ninguém vem me ver num lugar como este sem um motivo urgente.<br><br>Diga, meu jovem amigo, do que você precisa?'},
    30508: {'papel': 'mestre', 'classes': [], 'raca': 'Orcs', 'modelo': 'npc_e_patriarch_MOrc', 'alt': 2.45,
            'fala': 'Eu, High Prefect Castor, ensino os Orcs pela autoridade de Pa\'agrio, o pai do fogo eterno. É meu dever ajudar a garantir que alcancemos outra vez a glória dos nossos ilustres ancestrais.<br><br>Você, jovem guerreiro Orc, é como uma pederneira: a faísca é pequena, mas vira um grande incêndio! Em você vejo a esperança que vai reerguer o orgulho pisoteado da nossa tribo. Em que posso servi-lo?'},
    30595: {'papel': 'mestre', 'classes': [], 'raca': 'Anões', 'modelo': 'npc_e_smith_master_MDwarf', 'alt': 1.7,
            'fala': 'Sou o Head Blacksmith Opix, da Guilda da Bigorna Negra. Com toda a sinceridade: sem a Guilda da Bigorna Negra, a civilização humana ainda seria bem primitiva.<br><br>Acha que as raças poderiam marchar para a guerra ou sitiar cidades inimigas sem nós? De jeito nenhum! Sem os nossos golens de cerco e as nossas armas, os guerreiros lutariam com paus e pedras em vez de aço. Ah, mas não queria dar sermão. Desculpe. Qual é o motivo da sua visita?'},
    30594: {'papel': 'mestre', 'classes': [], 'raca': 'Anões', 'modelo': 'npc_e_warehouse_master_MDwarf', 'alt': 1.7,
            'fala': 'Sou o Warehouse Chief Ranspo, da Guilda do Portão de Ferro aqui em Dion. O lema da nossa guilda é "vender qualquer coisa a qualquer raça, se ela precisar". Campos de neve, desertos ou vulcões não nos detêm.<br><br>Somos uma guilda magnífica, presente em todas as partes do mundo, aumentando a prosperidade da raça dos Anões. Ha ha ha, não somos magníficos? Mas você parece um rosto novo. Já nos vimos? Enfim, por que veio me ver?'},
    30065: {'papel': 'treinador', 'modelo': 'npc_a_fighterguild_teacher_FHuman', 'alt': 2.15,
            'fala': 'Você aí! Veio aprender skills? Sou a Master que dizem ser a mais temida de toda Dion. Não me subestime por eu ser mulher: vai pagar caro.<br><br>Não precisa ficar tão tenso! Relaxe, eu não mordo.'},
    30460: {'papel': 'treinador', 'modelo': 'npc_a_fighterguild_teacher_FElf', 'alt': 2.2,
            'fala': 'Há significado até nas pétalas que esvoaçam ao vento. Em tempos confusos, sinto que é meu dever separar a verdade da mentira e passar essa percepção a quem é como você.<br><br>Aceita os meus ensinamentos?'},
    30464: {'papel': 'treinador', 'modelo': 'npc_a_mageguild_teacher_MDarkElf', 'alt': 2.3,
            'fala': 'O nosso poder vem das trevas. Tristeza, raiva e maldições também alimentam o nosso poder.<br><br>Completar-se numa solidão que nenhuma outra raça jamais entenderá: esse é o destino dos Místicos das Trevas.'},
    30509: {'papel': 'treinador', 'modelo': 'npc_e_fighterguild_teacher_MOrc', 'alt': 2.45,
            'fala': 'Veio ao lugar certo. Lutadores como você devem treinar duro e estar prontos para sacrificar qualquer coisa, a qualquer hora, pelos Orcs.<br><br>Primeiro, para aprender skills, você precisa de experiência. Não posso simplesmente explicar como ser um grande Lutador: você tem que viver as situações que ensino. Quando tiver a experiência necessária e aprender com as minhas palavras, essas skills serão suas.'},
    30067: {'papel': 'treinador', 'modelo': 'npc_a_sanctuary_teacher_FHuman', 'alt': 2.15,
            'fala': 'Bem-vindo ao abraço de Einhasad. Olhe além de si mesmo, aceite a mãe Einhasad no coração e encontre a paz.<br><br>Só a fé que não vacila merece confiança neste mundo.'},
    30463: {'papel': 'treinador', 'modelo': 'npc_a_fighterguild_teacher_FDarkElf', 'alt': 2.2,
            'fala': 'Bem-vindo a este santuário, cheio da força de Shilen. Aonde quer que vamos, não somos vistos com bons olhos.<br><br>Por isso, agora é a hora de aumentar o nosso poder e trabalhar pela preservação e pelo avanço da nossa raça.'},
    30461: {'papel': 'treinador', 'modelo': 'npc_a_mageguild_teacher_FElf', 'alt': 2.2,
            'fala': 'Qual foi a sua primeira impressão de Dion? Não sei se você sentiu, mas Dion é uma terra transbordando de poder mágico.<br><br>Na minha opinião, tem a ver com as ruínas dos gigantes ao norte da vila. Os gigantes de outrora são conhecidos como a raça mais notável que existiu. O poder misterioso deles pode estar ligado à magia desta terra.'},
    30069: {'papel': 'treinador', 'modelo': 'npc_a_mageguild_teacher_MHuman', 'alt': 2.25,
            'fala': 'Não é fácil se tornar um Místico. Você conhece o chamado do poder? Sente a força da natureza? É preciso confiar o coração à energia da natureza e aceitá-la como parte de si. Se não conseguir isso, nem sequer pode começar.<br><br>Em Dion, a natureza vive. É um bom lugar para os Místicos treinarem.'},
    30068: {'papel': 'treinador', 'modelo': 'npc_a_mageguild_teacher_MElf', 'alt': 2.3,
            'fala': 'Bem-vindo ao Templo Sagrado de Einhasad. Assim como a Priestess Glyvka, nasci e cresci aqui, na cidade do Castelo de Dion. Houve um tempo em que achei que esta terra era amaldiçoada: os lugares fora do castelo e da vila são todos assustadores.<br><br>Mas me dediquei a Einhasad e, depois disso, a minha mente ficou em paz. Agora acho que tudo isso foi a vontade dos deuses.'},
    30510: {'papel': 'treinador', 'modelo': 'npc_e_clergyman_MOrc', 'alt': 2.45,
            'fala': 'Pare! Cale a boca e fique em silêncio! Não olhe para fora: encontre em si mesmo.<br><br>Tente ouvir os ancestrais que estão dentro de você.'},
    30064: {'papel': 'treinador', 'modelo': 'npc_a_fighterguild_teacher_MHuman', 'alt': 2.25,
            'fala': 'Uma pessoa sábia deve ser capaz de ser generosa com os outros. A verdadeira generosidade vem do coração, quando se alcança o controle das próprias paixões.<br><br>Busque sempre dominar o próprio espírito. A força e as skills só mostram o seu verdadeiro sentido quando vêm do coração.'},
    30459: {'papel': 'treinador', 'modelo': 'npc_a_fighterguild_teacher_MElf', 'alt': 2.3,
            'fala': 'A Guilda dos Lutadores aqui de Dion é muito rígida. Talvez por causa das regiões em volta: ao norte ficam os Pântanos de Cruma e as Montanhas Ferradura; a leste, o Campo de Execução, tingido com o sangue dos Humanos.<br><br>Se tiver confiança para aguentar o treino rígido, talvez esteja à altura do desafio. É lei da natureza: o que se conquista com dificuldade não se perde fácil.'},
    # [fase 4] lojas especiais, Sete Selos, Olimpíada, guildas e Clan Hall: o sistema ainda não existe no jogo, então só falam (papel 'fala')
    31418: {'papel': 'fala', 'modelo': 'npc_traderB_MHuman', 'alt': 2.25,
            'fala': 'Ó buscador da verdade! O caminho para a verdade está nos livros. Que tal tentar ler um livro?'},
    31427: {'papel': 'fala', 'modelo': 'npc_e_mageguild_teacher_MOrc', 'alt': 2.45,
            'fala': 'Pela gloriosa chama eterna! Eu sonhei com você... irmão!'},
    31441: {'papel': 'fala', 'modelo': 'npc_e_traderB_master_MDwarf', 'alt': 1.68,
            'fala': 'Bem-vindo à ferraria da cidade do Castelo de Dion. O que posso fazer por você?'},
    31434: {'papel': 'fala', 'modelo': 'npc_e_mine_teacher_FDwarf', 'alt': 1.6,
            'fala': 'Oi, eu sou a Shaling! Por enquanto só vendo projetos, mas logo vou ser aventureira! Primeiro vou explorar a Torre de Cruma!<br><br>Você é aventureiro? Uau! Que incrível!'},
    30828: {'papel': 'fala', 'modelo': 'npc_traderB_MHuman', 'alt': 2.25,
            'fala': 'Bem-vindo ao Canil de Dion! Temos ração especial para lobos, dentes de aço feitos pelos encrenqueiros anões e produtos para filhotes de dragão.'},
    31048: {'papel': 'fala', 'modelo': 'npc_a_traderC_Mhuman', 'alt': 2.25,
            'fala': 'Gostaria de ter um símbolo feito? Trouxe a tintura? É caro, eu sei... mas é um bom investimento.'},
    31080: {'papel': 'fala', 'modelo': 'npc_priest_of_dawn', 'alt': 2.25,
            'fala': 'Glória ao império do crepúsculo! O Selo da Morte despertou! Nós, os Senhores do Amanhecer, usaremos o nosso imenso poder para criar uma nova ordem no mundo!<br><br>O período de competição começou.'},
    31087: {'papel': 'fala', 'modelo': 'npc_priest_of_dusk', 'alt': 2.18,
            'fala': 'Até o dia da revolução! O Selo da Morte despertou! Nós, os Revolucionários do Crepúsculo, usaremos o nosso imenso poder para destruir o velho sistema e criar um mundo onde todos são iguais!<br><br>O período de competição começou.'},
    31092: {'papel': 'fala', 'modelo': 'npc_black_market_trader_MDwarf', 'alt': 1.68,
            'fala': 'Por respeito às tradições do antigo império, tanto os Senhores do Amanhecer quanto os Revolucionários do Crepúsculo usam a Adena Antiga como moeda. Tradição é importante, mas hoje em dia... com essas moedas antigas você não compra nada no mercado! Certo?<br><br>Tem Adena Antiga pesando na bolsa? Eu posso ajudar.'},
    31688: {'papel': 'fala', 'modelo': 'npc_a_fighterguild_master_Mhuman', 'alt': 2.25,
            'fala': 'Você não é um Noblesse. Mas tem o destino de trilhar o caminho dos Noblesse, e o caminho dos Heróis.<br><br>Seria bom ver com os próprios olhos o quanto é difícil o caminho para se tornar um herói.'},
    31690: {'papel': 'fala', 'modelo': 'npc_heroes_obelisk_human', 'alt': 4.5,
            'fala': 'Monumento dos Heróis.<br><br>Somente os Heróis podem usá-lo.'},
    31570: {'papel': 'fala', 'modelo': 'npc_a_fisherA_Mhuman', 'alt': 2.25,
            'fala': 'Bem-vindo à Guilda dos Pescadores! Antes de pescar, é preciso se preparar: vara, isca e paciência.'},
    30767: {'papel': 'fala', 'modelo': 'npc_a_maidB_FHuman', 'alt': 2.18,
            'fala': 'Bem-vindo ao Leilão das Clan Halls. Aqui os clãs disputam as suas sedes.'},
    35145: {'papel': 'fala', 'modelo': 'npc_a_chamberlain_MHuman', 'alt': 2.25,
            'fala': 'Sou o comerciante enviado pelo Senhor do castelo. Vendo sementes e compro as colheitas do feudo.'},
    31797: {'papel': 'fala', 'modelo': 'npc_e_common_people_MDwarf', 'alt': 1.68,
            'fala': 'Procura informações de aventura? A Guilda dos Aventureiros sabe de tudo que acontece pelo continente: onde estão os chefes e os lugares de caça.'},
    31798: {'papel': 'fala', 'modelo': 'npc_a_fighterguild_teacher_FHuman', 'alt': 2.18,
            'fala': 'Olá, aventureiro! Sou da Guilda dos Aventureiros. Se quiser saber onde caçar, é só perguntar.'},
    31799: {'papel': 'fala', 'modelo': 'npc_e_common_people_MOrc', 'alt': 2.45,
            'fala': 'Hah! Um aventureiro! A Guilda dos Aventureiros guarda o que se sabe sobre os monstros mais fortes do continente.'},
    31800: {'papel': 'fala', 'modelo': 'npc_a_common_peopleA_MHuman', 'alt': 2.25,
            'fala': 'Bem-vindo à Guilda dos Aventureiros. Informação é a melhor arma de um aventureiro.'},
    35403: {'papel': 'fala', 'modelo': 'npc_a_casino_MHuman', 'alt': 2.25,
            'fala': 'Saudações, meu senhor. Aguardando as suas ordens!'},
    35405: {'papel': 'fala', 'modelo': 'npc_a_casino_MHuman', 'alt': 2.25,
            'fala': 'Saudações, meu senhor. Aguardando as suas ordens!'},
    35407: {'papel': 'fala', 'modelo': 'npc_a_casino_MHuman', 'alt': 2.25,
            'fala': 'Saudações, meu senhor. Aguardando as suas ordens!'},
    35402: {'papel': 'fala', 'modelo': 'npc_a_casino_MHuman', 'alt': 2.25,
            'fala': 'Olá, como vai? É uma honra servir a um membro do clã dono desta Clan Hall.'},
    35404: {'papel': 'fala', 'modelo': 'npc_a_casino_MHuman', 'alt': 2.25,
            'fala': 'Olá, como vai? É uma honra servir a um membro do clã dono desta Clan Hall.'},
    35406: {'papel': 'fala', 'modelo': 'npc_a_casino_MHuman', 'alt': 2.25,
            'fala': 'Olá, como vai? É uma honra servir a um membro do clã dono desta Clan Hall.'},
}
# [03/12 armas] o que o guarda segura no L2 (rHand/lHand do aCis) -> modelo do jogo (assets/armas/l2). Arco longo (275) vai no osso do arco.
ARMA = {2: ('long_sword_m00_wp', 'Bip01_R_Hand', 1.0), 129: ('sword_of_revolution_m00_wp', 'Bip01_R_Hand', 1.05), 275: ('long_bow_m00_wp', 'Bow_Bone|Bip01_L_Hand', 1.35),
        20: ('buckler_m00_sh', 'Shield_Bone|Bip01_L_Forearm', 0.55), 102: ('round_shield_m00_sh', 'Shield_Bone|Bip01_L_Forearm', 0.7)}
LOJA = {30060: 'sabrin', 30061: 'casey', 30062: 'sonia', 30063: 'lara'}      # loja de cada Trader em data/loja.json (tools/l2_dados/lojas_dion.py: buyLists do L2)
TITULO_PT = {'Gatekeeper': 'Gatekeeper', 'Blacksmith': 'Blacksmith', 'Warehouse Keeper': 'Warehouse Keeper', 'Warehouse Freightman': 'Warehouse Freightman', 'Trader': 'Trader'}

nomes = {}; maos = {}
for f in glob.glob(os.path.join(DP, 'npcs', '*.xml')):
    s = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<npc id="(\d+)"([^>]*)>', s):
        a = m.group(2); g = lambda k: (re.search(k + r'="([^"]*)"', a) or [None, ''])[1]
        nomes[int(m.group(1))] = (g('name'), g('title'))
for f in glob.glob(os.path.join(DP, 'npcs', '*.xml')):
    s0 = open(f, encoding='utf8', errors='replace').read()
    for m in re.finditer(r'<npc id="(\d+)"(.*?)</npc>', s0, re.S):
        mao = [int(v) for k in ('rHand', 'lHand') for v in re.findall(k + r'" val="(\d+)"', m.group(2))]
        maos[int(m.group(1))] = [v for v in mao if v in ARMA]
s = open(os.path.join(DP, 'spawnlist', '20_22.xml'), encoding='utf8').read()
out = []
for mk in re.finditer(r'<npcmaker name="([^"]*)"([^>]*)>(.*?)</npcmaker>', s, re.S):
    if 'event=' in mk.group(2): continue                                       # NPC so de evento fica fora
    for n in re.finditer(r'<npc id="(\d+)" pos="(-?\d+);(-?\d+);(-?\d+);(-?\d+)"', mk.group(3)):
        i = int(n.group(1))
        if i not in FASE: continue
        x, y, z, hd = (int(n.group(k)) for k in range(2, 6)); a = hd / 65536 * 2 * math.pi; c = FASE[i]; nm, ti = nomes[i]
        out.append({'id': i, 'nome': nm, 'titulo': TITULO_PT.get(ti, ti), 'papel': c['papel'], **({'loja': LOJA[i]} if i in LOJA else {}), **({'classes': c['classes']} if 'classes' in c else {}), **({'armas': [{'url': 'assets/armas/l2/%s.glb?v=1' % ARMA[v][0], 'osso': ARMA[v][1], 'tam': ARMA[v][2]} for v in maos.get(i, [])]} if c['papel'] == 'guarda' and maos.get(i) else {}), **({'raca': c['raca']} if 'raca' in c else {}), 'modelo': c['modelo'], 'alt': c['alt'], 'fala': c['fala'],
                    'x': round((x - OX) * F, 2), 'z': round((y - OY) * F, 2), 'y': round((z - OZ - GEO_UU) * F, 2), 'rot': round(math.pi / 2 - a, 3)})
falta = set(FASE) - {o['id'] for o in out}
assert not falta, falta
json.dump({'_nota': __doc__.split('\n')[0] + ' Gerado por tools/dion/gerar_npcs_dion.py (coordenadas = Dion local; no mundo x + 1500).', 'npcs': sorted(out, key=lambda o: o['id'])},
          open(os.path.join(PROTO, 'data', 'npcs_dion.json'), 'w', encoding='utf8', newline='\n'), ensure_ascii=False, indent=1)
for o in out: print(o['id'], o['nome'], o['papel'], o['x'], o['y'], o['z'], o['rot'])
