# ROADMAP IS BLADE — rumo ao BETA DEMO (versão 2)

Escrito por Claude em 08/11/2026, depois de verificar o jogo (código, dados, servidor, assets) e ler o diário inteiro de 26/10 a 08/11.
Substitui a versão de 22/10 (que era do tempo do jogo solo e só PC; continua no git, commit `cb5c680`).

**Objetivo:** abrir um **Beta Demo** que pareça Lineage 2 por dentro (imersão) e jogue como Dragon Nest (ação), no PC e no celular pelo navegador, com conteúdo para segurar o jogador e para render vídeo no TikTok.

**Como usar:** seguir as fases NA ORDEM (cada uma deixa o jogo melhor para mostrar). Quem fizer marca `[x]` e registra no `DIARIO_IS_BLADE.md`. Skill/sistema só está "pronto" quando funciona no jogo inteiro (arena e cidade), no PC e no celular (regra `skill-pronta`).
Legenda: `[ ]` a fazer · `[~]` em andamento · `[x]` feito · **P** pequeno (horas) · **M** médio (1 a 3 dias) · **G** grande (semana) · quem: (Claude) (Gemini) (Dono).

---

## 1. Onde estamos (verificado em 08/11)

**Já funciona:**
- Jogo no ar (Vercel) + servidor Node na VPS com HTTPS (`play.isblade.tecx.pro`), religando sozinho se cair (vigia no IS_Sync, tarefas sem limite de 72 h — 08/11).
- Contas e personagens no servidor; criação de personagem (6 raças × M/F) e lobby limpos no PC e no celular.
- Classes obrigatórias: Guardião (escudo), Mago (cajado), Guerreiro (espada 2 mãos); Clérigo previsto. Nível até 400 no servidor, XP por abate, 2 pontos/nível em FOR/INT/AGI/VIT, tela de Status (U), skills por nível (1/5/10/20/25/30).
- Multiplayer: canais, PvP livre na casa do Baium, party com vida no canto, DG em grupo (líder puxa), duelo, efeitos dos outros jogadores em todo lugar.
- Mapas: cidade (Talking Island) com 4 portais e o horizonte dos mapas; Torre do Baium (DG normal/médio/hard + Baium + PvP); Fortaleza, Pântano Flamejante e Curuma jogáveis (só o terreno).
- Combate: CC estilo Dragon Nest (`cc.js`), guarda, esquiva, pulo, corrida; Guardião com 6 skills prontas; Mago com Shuriken de Vento + ataque padrão de cristais; 12 tipos de mob com modelo e som do L2.
- Celular: botões em leque com editor de layout, giro forçado, qualidade gráfica automática, log de desempenho (Config > LOG DE DESEMPENHO).

**O que a verificação mostrou que falta (com a prova):**
- **Silêncio:** não existe música nenhuma no jogo (busca por música/BGM nos HTML e JS = 0). Só efeitos sonoros.
- **Chat:** o servidor já aceita e repassa chat (`server.js`, mensagem `chat`), mas não há campo para digitar no jogo.
- **Cidade sem função:** os 3 NPCs (Gatekeeper, Ferreiro, Mammon em `js/l2_npcs.js`) são de enfeite: o encantamento +1/+16 fica só no navegador (`localStorage isblade_weapon_enchant`) e não muda o dano; não há loja, poção nem soulshot.
- **Sem dinheiro:** não existe adena no jogo (só aparece em texto dos NPCs). Itens: 7 bases e 4 raridades (`data/itens.json`), guardados no navegador e sincronizados sem conferência (dá para forjar pelo F12 — auditoria do Gemini 01/11).
- **Mapas vazios:** Fortaleza, Pântano e Curuma não têm mobs, DG nem baú; as DGs da Torre vão só até mobs de nível ~40.
- **Classes incompletas:** Mago com 1 de 6 skills (as outras 5 marcadas `pronta:false`); Guerreiro com as 6 skills antigas (clipes genéricos, sem ícone próprio, sem clipe por raça); Clérigo não existe.
- **Entrada fraca:** o tutorial/expedição até o nível 20 foi decidido em 02/11 mas não existe; personagem novo nasce no nível 1 sem guia.
- **Gráfico no celular:** sem medida real ainda (o log foi colocado hoje); `assets/maps` tem 572 MB de origem.
- **Pendências antigas do diário:** colisões da cidade não seguem as casas movidas; soft-lock do celular (Gemini) está na cópia de trabalho sem commit, esperando decisão.

## 2. Recursos que temos e ainda não usamos

- **Cliente Interlude** (`L2 IKARUS INTERCROW\L2 IKARUS PVP 300x\Cliente Interlud 300x`): **250 músicas `.ogg` prontas** (`music\`), pacotes de som (`sounds\`), interface e ícones (`systextures\Icon.utx`), modelos de NPC/mob e animações (`animations\`), malhas de efeito (`staticmeshes\`).
- **aCis** (`aCis 384 Dev V4\gameserver\data\xml\skills`): a ficha de TODAS as skills do L2 (nome, nível, alcance, recarga, efeito). Serve de base para desenhar as nossas com nomes e sensação familiares.
- **CABAL** e **MU_ONLINE** na mesma pasta: referência de ícone (Cabal) e sons/HUD (MU).
- **Sobre as skills do L2 no Blender:** o que não abre é o **emissor de partículas** (a lógica do efeito). As **malhas e texturas** dos efeitos abrem — foi assim que a Shuriken de Vento usou `windblowin03` e `fx_m_t0001`. Receita para todas as classes: **clipe nativo da raça + malhas/texturas do efeito do L2 + som do L2 + comportamento refeito no three.js** (formas angulares, sem esfera/anel/disco).

## 3. Pilares da imersão L2 (o que faz o jogador sentir "isso é L2")

1. **Som:** música por lugar (cidade, campo, dungeon, chefe), sons de interface do L2, passos e ambiente.
2. **Cidade viva:** NPCs com função de verdade (teleporte com custo, loja, ferreiro, armazém), mensagens de sistema no estilo L2 ("Você ganhou 120 de XP", "Adquiriu 35 Adena"), janela do alvo com vida.
3. **Campo com spots:** cada mapa com faixas de nível, mobs em grupos que reaparecem, outros jogadores farmando ao lado, chefes de campo.
4. **Ciclo de equipamento:** adena, drops, graus (Sem grau → D → C → B), soulshot e poção, encantamento com risco de quebrar.
5. **Morte com peso:** perde um pouco de XP e volta para a cidade.
6. **Social:** chat, party (feito), clã com sigla sobre o nome, PvP com nome roxo/vermelho (flag/karma).
7. **Ação Dragon Nest em cima disso:** combate rápido e na mira, CC de 1,5 a 2 s, skills com identidade Cabal.

---

## 4. Fases, em ordem

### FASE 0 — Base firme para mostrar (agora, ~1 semana)
- [x] VPS religa sozinha se cair (vigia + sem limite de 72 h) (Claude, 08/11)
- [x] Log de desempenho no jogo (Claude, 08/11)
- [ ] **Medir no celular e fazer a 1ª rodada de gráfico/desempenho** com o log que o dono trouxer (comprimir texturas e modelos dos mapas, ajustar níveis de qualidade, corte por distância). **M** (Dono testa, Claude ajusta)
- [x] **Chat** estilo L2 (`js/chat.js`): Enter abre/manda, Esc fecha; geral = canal; `#` no começo = grupo (verde, em qualquer mapa); mensagens do sistema em amarelo; botão CHAT no celular; teclas não vazam para o jogo; limite de 1 mensagem a cada 0,8 s no servidor. (Claude, 08/11)
- [x] **"Reportar problema"** nas Config: o jogador escreve o que aconteceu e envia; vai junto o resumo do desempenho; o servidor grava em `servidor/dados/relatos.jsonl` (uma linha por relato, com conta e página; 6 por hora por IP). Na VPS: `Get-Content C:\IS-sync\servidor\dados\relatos.jsonl -Tail 5`. (Claude, 08/11)
- [x] **Inventário e adena com autoridade no servidor** (`servidor/inventario.js`): o servidor cria o kit da classe, sorteia adena em todo abate e os itens do chefe, guarda no personagem e valida equipar/tirar/descartar (só a arma da própria classe); o navegador não envia mais inventário. Adena aparece no inventário (I) e no chat ("Você obteve N Adena"). (Claude, 08/11) — falta balancear quanto de adena cai.
- [x] **Mira assistida no celular** (soft-lock): dono deixou a decisão comigo; ficou, reescrita em `js/mira_toque.js` — trava em chefe, mobs e jogadores hostis; com o analógico empurrado só ajuda perto da direção dele; skills de ponto mirado caem em cima do alvo. (Claude, 08/11)
- [ ] Trocar a senha da VPS (apareceu em imagem) e deixar o repositório privado. **P** (Dono)

### FASE 1 — Imersão na cidade (Talking Island vira o coração do jogo, ~2 semanas)
- [x] **Música e ambiente:** FEITO (08/11): faixas do cliente Interlude por lugar (`js/musica.js` + `data/musica.json`): lobby `intro`, criação `ct_<raça>`, cidade `nt_speaking`, Torre `s_tower`, chefe `bs01_a`, PvP `b01_f`, Curuma/Fortaleza/Pântano `d01/d02/d03_f`; troca suave, controle "Música" nas Config, respeita o Mudo. O dono confere ouvindo e troca no json. FALTA: sons de interface do L2 (abrir janela, clique, item) e ambiente (vento, água, pássaros). **M** (Claude) · Sons de interface e ambiente do L2 FEITO (08/11, `js/sons_l2.js`): inventário/status, janelas, clique, equipar, lixo, adena, poção, pergaminho, troca, impossível/adena insuficiente, encantamento sucesso/falha; cidade com vento + ondas + gaivotas; controle "Ambiente" nas Config. Ambiente dos campos/mapas/DG FEITO (10/11): zonas campo dia/noite, lago, Cruma, Fortaleza, Pântano e Torre, com troca suave (sons do L2). O dono confere ouvindo e ajusta volumes.
- [x] **Mensagens de sistema estilo L2** no chat (XP, adena, item, nível, "Você entrou em: ..." e todos os avisos do sistema) e **janela do alvo** para mob e chefe (`js/alvo_l2.js`): nome colorido pela diferença de nível como no L2, nível e vida. (Claude, 08/11)
- [ ] **NPCs com função real** (os 3 do Gemini viram de verdade + 1 novo). Em 08/11 o dono pediu ao Gemini para corrigir o tamanho (estavam gigantes); a função vem depois:
  - Gatekeeper Clarissa: fica na cidade, **decorativa** (decisão do dono, 09/11: só conversa; os portais levam aos mapas).
  - [x] Comerciante: **Galladucci e Mammon** abrem a loja (`js/loja.js` + `data/loja.json`, tudo validado no servidor): Poção de Vida (40 A, cura 30%, recarga 10 s, tecla H / botão POÇÃO no celular) e Pergaminho de Volta (150 A); compram equipamento por raridade (25/90/350/1500 A). (Claude, 08/11) FALTA: soulshot (quando o bônus de dano existir).
  - ✅ Ferreiro Altran: encantamento no servidor (+1..+16, seguro até +3, risco de quebra depois), com brilho na arma a partir de +4. **M** — feito 08/11 (arma e armadura; adena por tentativa; brilho visto pelos outros; falta som L2 de sucesso/falha)
  - ✅ Armazém (Wilford): guardar itens da conta. **M** — feito 08/11 (baú da conta, 60 itens + adena, taxa 10 A por item guardado)
  (Gemini: modelos/cenário dos NPCs · Claude: regras no servidor)
- [x] **Cidade menor com 4 portões** (ideia do dono de 02/11, "COBRAR O DONO"): remontar no Blender, colisões refeitas. **G** (Dono + Gemini) — FEITO 08/11: dono limpou o meio no Blender; Claude levou o layout para o jogo, 4 portais retangulares nos arcos (o dono ajusta no Blender), colisões pela malha do muro/casas, cidade fechada (só sai pelos portais), luz do chão refeita.
- [x] **Céu, luz e água no padrão L2:** céu com nuvens e ciclo dia/noite em todos os mapas (hoje só na cidade), luz pré-calculada na cidade (Blender), névoa por zona. **M** (Claude) — 08/11 FEITO: céu (`js/ceu_l2.js`: degradê, cirros finos, estrelas; sem disco nem nuvem redonda) e ciclo dia/noite na cidade e nos 3 mapas abertos, mesma hora para todos. Luz pré-calculada do chão da cidade FEITA (08/11, Blender: oclusão do céu, `assets/talking_island/luz/chao_ao.jpg`). Água (08/11, `js/agua_l2.js`: mar em −4,6 m com litoral logo depois das muralhas, ondas na placa de vídeo, reflexo do céu, espuma na beira) e névoa por mapa (Pântano fechado, Curuma mais limpa) FEITAS. Opcional: luz pré-calculada nas paredes dos prédios.

### FASE 2 — O ciclo de jogo (o que segura o jogador, ~3 semanas)
- [x] **Ordem dos mapas por nível** (dono aprovou em 08/11): Curuma 1–15 · Fortaleza 15–30 · Pântano Flamejante 30–45 · Torre do Baium DGs 20–45 e Baium 45+.
- [x] **Agressão dos mobs no estilo L2** (FEITO 08/11 nas DGs da Torre: `mobAgro` em arena.html + `agressao` no dungeon.json; os spots novos usam a mesma regra) (pedido do dono, 08/11: hoje nas DGs todos são agressivos com agro natural; chegar perto junta a sala inteira e quase nenhum personagem sobrevive): a maioria **passiva** (só ataca se apanhar); alguns **agressivos** com visão curta (~6–8 m) e marcados no nome; **ajuda social** só do mesmo grupinho e em raio pequeno; mob volta ao lugar se for puxado longe. Vale para os spots novos e para **revisar as DGs** da Torre. **M** (Claude)
- [x] **Spots de mobs nos 3 mapas novos:** grupos por faixa de nível, reaparecimento, um chefe de campo por mapa; reaproveitar os 15+ mobs que já têm modelo; seguir a regra de agressão acima. **G** (Claude; Gemini nos modelos novos) — FEITO 08/11: `data/spots.json` (gerador `tools/spots/`), Curuma 20 grupos + Rainha Stakato, Fortaleza 12 + Comandante Ol Mahum, Pântano 11 + Senhor dos Dracos; reaparece 30 s (chefe 5 min); só existe perto do jogador; XP pelo servidor. Mobs ainda são de cada jogador (servidor de mobs = Fase 6).
- [x] **Adena e drops:** mob dá adena e chance de item; chefe dá item garantido; tudo pelo servidor. **M** (Claude) — FEITO 08/11 (`dungeon.json -> drops`: comum 5%, mini-chefe 1+, chefe de campo 2+ com raridade melhor).
- [x] **Graus de equipamento:** Sem grau, D e C (armas e armaduras das 3 classes, sets com bônus), vendidos no Mercador ou caídos; modelos do L2 na mão/corpo. **G** (Claude + Gemini nos modelos) — feito 08/11: status, nível mínimo, set, drop por mapa, Galladucci (Sem grau) e Mammon (D), arma muda na mão. Outros jogadores veem a arma do grau (09/11). Falta: armadura no corpo (Gemini: peças por raça).
- [x] **Consumíveis:** poção (cura com tempo de recarga), soulshot (o som e o brilho já existem: passa a dar dano), pergaminho de volta. **M** (Claude) — feito 08/11: Soulshot/Spiritshot automáticos (3 A, 1 por ataque, +25% de dano; estalo só com tiro)
- [x] **Morte estilo L2:** perde um pouco de XP fora de DG e volta para a cidade (ou ressuscita onde caiu com pergaminho). **P** (Claude) — feito 08/11 nos mapas abertos: perde 4% do XP do nível a partir do Nv 10, sem descer de nível (`progressao.json -> morte`), e volta para Talking Island; DG e PvP como antes. Pergaminho de ressurreição FEITO (10/11): 300 A, só vale caído, levanta no lugar com 30% da vida; botão no painel de morte do mundo aberto.
- [x] **Expedição de entrada (tutorial rápido até o nível 20)**, decidida em 02/11: guia pelos botões, primeiro mob, primeira skill, primeiro drop, primeiro portal; pode pular; uma vez por personagem. **M** (Claude) — feito 08/11: `js/expedicao.js`, 11 passos (andar, inventário, comerciante, portal da Cruma, 3 abates, skill, drop, Nv 5, Nv 15, Fortaleza, Nv 20), painel à direita, pular com confirmação, salvo por personagem no navegador; personagem Nv 20+ não vê. Sem prêmio por enquanto.
- [x] Rebalancear XP e dano com o simulador (`tools/simular_progressao.js`) depois dos spots. **P** (Claude) — feito 08/11 (dono: "vai com força"): XP mais lento (abatesBase 40→70: Nv 20 ~1 h, Nv 30 ~3 h, Nv 45 ~9–10 h a 240 abates/h; Nv 400 ~214 dias) e +5 de vida por nível para todas as classes (a sobrevivência caía de ~34 golpes na Cruma para ~11 no Pântano; agora fica em ~20–50). Dano dos mobs e do jogador sem mudança. Reavaliar com jogadores de verdade.

### FASE 3 — Classes completas (paralelo às fases 1 e 2; o dono desenha, Claude liga)
**Meta para o beta: Guardião, Mago e Guerreiro com 6 skills prontas cada + ataque padrão próprio.**

Guia de desenho de skills (para ficar familiar e divertido):
- **Molde de 6 skills por classe:** 1 de uso rápido (recarga curta) · 1 de mobilidade · 1 de controle (atordoa/derruba 1,5–2 s) · 1 em área · 1 defensiva ou buff · 1 "ultimate".
- **Familiar:** partir de uma skill conhecida do L2 da mesma linha (ficha no aCis) e manter o nome e a sensação; o comportamento é de ação (mira, esquiva, combo).
  - Mago (linha Mago/Feiticeiro): Wind Strike, Hurricane, Blaze/Prominence, Ice Bolt/Frost Wall, Aura Flare, Surrender to Wind.
  - Guerreiro (linha Gladiador/Senhor da Guerra): Power Strike, Triple Slash, Whirlwind, War Cry, Thunder Storm, Stun Attack.
  - Guardião (linha Cavaleiro/Paladino): Aggression, Shield Stun, Ultimate Defense, Holy Strike, Shield Fortress (o kit atual já cobre boa parte).
- **Cada skill pronta tem:** efeito (Blender → jogo), clipe nativo de cada raça, ícone Cabal, som do L2, dados e teste por raça (rotina `skill-pronta`).

- [~] **Mago:** skills 2–6 (dono está desenhando no Blender). **G** (Dono + Claude)
- [ ] **Guerreiro:** refazer as 6 skills no molde acima, com clipes do L2 por raça, ícones e efeitos próprios; ataque padrão próprio (hoje é o genérico da espada). **G** (Dono + Claude)
- [x] **Guardião:** ameaça de verdade (Rugido/Aggression faz mobs e chefe focarem nele) — dá função de tanque na party. **M** (Claude) — feito 08/11: Rugido fixa o foco dos mobs e do chefe em 10 m por 6 s (também puxa os passivos); no grupo o líder aplica o rugido do Guardião convidado. Testado sozinho; grupo ainda não testado.
- [x] Ícones Cabal para todas as skills do Guerreiro e as que faltam. **P** (Claude) — feito (Guerreiro já tinha os 5; 10/11: ícone do Avanço/Passo Arcano).
- [ ] **Status igual ao L2** (pedido do dono, 14/11): reformular os status para ter controle de crítico, evasão etc. Atributos base STR/DEX/CON/INT/WIT/MEN (hoje são só FOR/INT/AGI/VIT) gerando os status derivados do L2: P.Atk, M.Atk, P.Def, M.Def, Precisão (Accuracy), Evasão, Taxa de Crítico (+ crítico mágico), Vel. de Ataque, Vel. de Conjuração, Velocidade, HP/MP/CP máximos e regeneração. Fórmulas inspiradas no L2 (aCis como referência), com números nossos. No combate: acerto x evasão ('Errou'), crítico vindo do status (hoje 10% fixo em combate.json), dano físico x defesa; itens e encantamento passam a somar esses status (hoje só 'dano'). Janela de Character Status mostrando tudo como no L2. Decidir com o dono: manter os 2 pontos por nível para distribuir ou base fixa por raça/classe como no L2. O servidor confere (PvP). Liga com o item do CP (Fase 4). **G** (Claude)

### FASE 4 — Social e PvP (~2 semanas)
- [x] **Mapas abertos multijogador** (decisão do dono, 08/11: todos os mapas são multijogador): Cruma, Fortaleza e Pântano com canais como a cidade, jogadores se veem; base para o PvP com flag. Mobs continuam de cada jogador até a Fase 6. **M** (Claude) — 1ª parte feita 08/11: canais curuma/fortress/pantano no servidor, jogadores se veem no relevo (altura vai junto da posição). PvP/PK feito 08/11. Mobs no SERVIDOR feito 08/11: todos no canal veem e lutam com os mesmos mobs; XP do abate vai para a party de quem mais bateu (membros a até 40 m, bônus do L2 dividido por igual), drop para quem mais bateu.
- [x] **PvP com flag e karma nos mapas abertos:** atacar outro jogador deixa o nome roxo; matar inocente dá karma (nome vermelho), quem tem karma pode perder item ao morrer. A casa do Baium segue PvP livre. **M** (Claude) — feito 08/11 (regras do dono): forçar com Ctrl no PC ou botão PK (liga/desliga, celular e PC); flag roxa 30 s; matar quem não reagiu = PK (karma 720, nome vermelho); PK morto perde 1 item da mochila em 25%; karma cai matando monstros (XP/3); morto por jogador não perde XP (PK perde); mesma party não se fere.
- [x] **Clã simples:** criar com nome e sigla sobre o nome, chat do clã, lista de membros. **M** (Claude) — feito 09/11: Nv 10 + 2.000 adena, nome/sigla únicos, até 30 membros, [SIGLA] sobre o nome, chat com @, aba Clã no menu P (criar, membros online, convidar quem está perto, expulsar, sair).
- [x] **Ranking** (nível, PvP, abates do Baium) no jogo e numa página pública — bom para vídeo. **P** (Claude) — feito 08/11: `/api/ranking` (top 50, cache 30 s), `ranking.html` pública e aba Ranking no menu (P). Conta vitórias no PvP e chefes derrotados a partir de agora (antes não eram guardados).
- [x] Party com papéis: XP dividido por perto, bônus por classe diferente no grupo. **P** (Claude) — feito 09/11 nos mapas abertos: XP do abate para a party a até 40 m (bônus do L2 dividido) + 10% por classe diferente (3 classes = +20%).
- [ ] **CP (Combat Points) como no L2** (pedido do dono, 14/11): barra de CP propria do personagem que absorve o dano de OUTRO JOGADOR antes da vida (mob bate direto na vida, como no L2); CP maximo por classe/nivel, regenera fora de combate; o servidor decide (PvP/flag/karma). Hoje a barra de CP do HUD L2 fica cheia e parada (ate 14/11 ela mostrava por engano a guarda do inimigo). **M** (Claude)

- [~] **Jogador IA e NPCs com vida** (ideia do dono, 08/11): `servidor/ia_jogador.js` joga sozinho como humano (caça, sobe, party, PK, chat pelo Claude). SextaFeira ligada na VPS (09/11). Moradores com vida FEITOS (09/11): 6 moradores na cidade com rotina pelo relógio do jogo, andam desviando das casas, falam em balão e conversam (Claude com chave; frases prontas sem). Reações FEITAS (10/11): cumprimentam quem chega a 4,5 m e fogem de PK (o guarda Tomas avisa e não foge). Próximo: mais moradores e moradores nos mapas. **G** (Claude)

---

### PILAR DE TRANSFORMAÇÃO VISUAL & LAYOUT L2 (Benchmark L2 Royale - 13/11/2026)
**Diretriz Master do Dono**: Manter 100% da jogabilidade de ação rápida (Dragon Nest) e as nossas habilidades, mas elevar o padrão visual, layout e acabamento para a estética autêntica de Lineage 2.

- [x] **Interface Completa com DNA de Lineage 2**:
  - [x] **Target Window Autêntica** (13/11): Moldura ornamentada em ferro e bronze chanfrado, brasão circular da classe/mob, nível com paleta oficial de perigo do L2, nome em destaque e barras de HP/MP/CP 3D com relevo (`js/alvo_l2.js` v2 e `js/net.js` v49).
  - [x] **Janela de Status / Character (U / C)** (13/11): Layout clássico do L2 com atributos primários (FOR, INT, AGI, VIT), barra de EXP 3D, distribuição de pontos e grade de estatísticas de combate (P.Atk, Max HP, P.Def, Estamina) em `js/status.js` v2.
  - [x] **Inventário Clássico com Paperdoll (I)** (13/11): Moldura metálica clássica chanfrada com cantoneiras de bronze, grade de slots escuros com iluminação de borda e contador de adena estilizado (`js/inventario_ui.js` v3).
  - [x] **Ícones Originais de Itens e Skills** (13/11): 26 ícones autênticos extraídos diretamente do `Icon.utx` original do cliente do L2 para `prototipo/assets/icones/` e conectados dinamicamente no inventário.

- [~] **As 4 Recomendações Técnicas de Pipeline e Renderização**:
  - [x] **1. Iluminação e Pós-Processamento de Cinema** (13/11):
    - Ativado `renderer.toneMapping = THREE.ACESFilmicToneMapping` e `exposure = 1.05` na arena e na cidade.
    - Ativado `renderer.outputColorSpace = THREE.SRGBColorSpace` e `PCFSoftShadowMap`.
    - Adicionado Environment Map IBL (`gerarAmbienteL2`) via `PMREMGenerator` com gradiente de céu de fantasia, dando reflexo metálico vivo para armas, escudos e armaduras.
  - [x] **2. Design System Dark Fantasy da UI** (13/11):
    - Padronização em CSS/HTML com bordas chanfradas metálicas, cantoneiras decorativas em bronze/ouro (`#a4823e` / `#5a4828`), fundos em degradê de ardósia/aço e tipografia clássica serifada (`Cinzel` / `Georgia`).
  - [ ] **3. Padronização de Modelos PBR**:
    - Malhas com materiais PBR completos (Albedo, Normal Map, Roughness, Metalness) e proporções anatômicas nobres de alta fantasia.
    - Cumprimento rigoroso da regra de ouro: zero geometrias maciças/secas.
  - [ ] **4. VFX Refinados Universais**:
    - Expandir a nova linguagem visual refinada do Clérigo (véus de energia 360°, optical flares e partículas com ruído curl) para o Mago, Guerreiro, Guardião e chefes de raide.

### FASE 5 — Lançar o Beta Demo e divulgar
**Critérios para abrir o beta** (todos marcados):
- [ ] Fases 0, 1 e 2 completas; Guardião, Mago e Guerreiro com 6 skills prontas.
- [x] Teste de carga com bots (`servidor/teste_bots.js`): 50 jogadores por canal sem travar. — 08/11 local (`servidor/teste_carga.js 50 65 curuma`): 50 bots caçando os mobs do servidor no mesmo canal: laço 3,8 ms médio / 8 ms máx (limite 83), 5% CPU, 46 MB, 31 KB/s por jogador. Repetir na VPS (`METRICAS=1` mostra o laço no log).
- [ ] Rodando bem em 2 celulares de referência (um médio e um fraco), medido pelo log.
- [ ] Recuperação de conta (o admin redefine a senha) — **deixar para o final** (dono, 08/11) e aviso "beta: o progresso pode ser zerado no lançamento".

Divulgação:
- [ ] **Página do beta** no site L2 IKARUS: botão Jogar, vídeo curto, Discord, requisitos. **M** (Claude)
- [x] **Modo câmera para gravar** (esconde a HUD, câmera livre, câmera lenta). **P** (Claude) — feito 08/11 (PC): F9 esconde/mostra a HUD, F10 câmera lenta (1/2, 1/4); câmera livre solta do personagem ainda não.
- [x] **Anúncio do servidor** dentro do jogo (manutenção, eventos). **P** (Claude) — feito 08/11: escrever uma linha em `<DATA_DIR>/anuncio.txt` na VPS (apagar = sem aviso); em até 10 s todos os conectados veem o banner e a linha no chat; quem entra depois recebe no chat. **Agenda (dono, 08/11):** substituir o arquivo por um painel no site (admin escreve o aviso lá).
- [ ] **Roteiro de vídeos** (pode começar JÁ como diário de desenvolvimento): skill do Blender ao jogo · luta do Baium · PvP na casa do Baium · DG em party · "MMO do L2 no navegador, abre no celular". (Dono)
- [ ] Evento de abertura do beta (ex.: primeiro a matar o Baium ganha título). (Dono)

### FASE 6 — Depois do beta
- [~] **Mundo aberto estilo Priston Tale** (dono, 09/11; substitui "trocar de mapa sem recarregar"): cidade no centro, mapas ligados a cada saída, carregados por proximidade (no máximo cidade + 1 mapa na memória), sem tela de carregamento ao atravessar.
  - [x] Mapa-múndi no Blender (`tools/blender_mundo/mapa_mundi.py` -> `mapa_mundi.blend`, local): mapas posicionados por fora do anel na direção de cada portão, estradas guia, `data/mundo.json` (exporta). Dono ajusta terreno/posições.
  - [x] Mundo no jogo, etapa 1 (09/11): `tools/blender_mundo/exporta_mundo.py` -> `assets/mundo/` (grade de 3 m com altura, bioma, região e andável + texturas); `js/mundo_campo.js` monta o terreno fora da muralha na cidade com a textura fundida; `getGroundHeight` usa o terreno real.
  - [ ] **Campo de Talking Island** (a emenda): anel em volta da muralha com mobs Nv 1–20 (spots por faixa já marcados), terreno esculpido pelo dono. — 09/11 etapa 2a FEITA: portões abertos (sai-se a pé), terreno bloqueia encosta íngreme/cordilheira, o mapa carrega ao entrar andando na região dele, planalto da Torre abre o menu. Etapa 2b FEITA (09/11): mobs do servidor nos 32 spots do campo (Nv 1-5 sapos, 5-10 aranhas, 10-15 stakatos/espreitadores, 15-20 formigas/olhos), modelos 3D na cidade, XP pela tabela 'campo'.
  - [x] **Página única (09-10/11)**: Cruma, Fortaleza e Pântano dentro do mundo aberto da cidade, sem trocar de página nem de conexão (`js/mapa_vivo.js`: encaixa cada mapa no lugar do mapa-múndi, chão em camadas e paredes do walkgrid). DGs, Torre do Baium e PvP continuam como instância (`arena.html`), como no L2. `arena.html?mapa=...` redireciona para `cidade.html?local=...`.
  - [x] Carregar o mapa perto e soltar longe: só depois de sair da muralha, a 230 m da entrada (170 m no celular básico), um mapa por vez. O servidor não troca de canal: o canal da cidade tem o mundo inteiro (Campo + Cruma + Fortaleza + Pântano, mobs e PK estilo L2 fora da muralha). SextaFeira (IA) caça nesse canal.
  - [x] Efeitos de skill na altura do chão do relevo (shuriken não afunda nem flutua); sem queda funda na emenda mapa/terreno; mar da ilha antiga escondido (não alaga mais o Pântano).
  - [x] **Malha e carregamento (10/11)**: verificação offline (`tools/verifica_malha.py`, `verifica_emenda.py`); emenda mapa/terreno (não anda mais enterrado), altura de pisar = malha desenhada, texturas repetidas juntadas (Fortaleza 1551 → ~290), carregamento em etapas (baixa de longe, sobe aos poucos, entorno primeiro), vista `/malha` e detector de trava (`/travas`, vai no Reportar problema). Testado: 2 jogadores no mesmo mapa e planalto da Torre.
  - [x] Junção de peças dos mapas por material e quadra (Fortaleza 1578 → 600 peças; chamadas de desenho 430 → 320 em qualidade baixa) e correção do terreno liso/pálido no modo baixa (celular).
  - [ ] **Falta no mundo aberto:** medir no celular de verdade e em placa real (o dono trará o log; as medições foram em placa por software); vão visual na emenda (se existir, fecha no Blender: dono manda print do ponto, `/malha` e `/travas` ajudam).
  - [x] **Lagos de verdade (10/11)**: 8 bacias fechadas do terreno com água própria (`js/lagos.js`, `tools/lagos_mundo.py`), águas fundas não se atravessam a pé, Pantano sem água; o mar antigo segue escondido. Falta (se o dono quiser): nadar/lentidão na água rasa, peixes/som de água, mais lagos esculpidos no Blender.
- [x] **Vida como no L2 (10/11)**: entra com a vida cheia (antes 100/338), servidor acompanha a vida máxima; regeneração natural ~1%/s andando e ~3%/s parado, nada por 6 s depois de golpe. Escala de vida mantida (Nv 20 ~340). Morte no mundo aberto: fica no chão esperando Ressurreição, botão "Voltar para a cidade" (sozinho em 3 min).
- [x] **GK Clarissa (10/11)**: leva às DGs com escolha de dificuldade, ao Duelo do Baium, ao PvP e às 3 áreas novas; botão LOCAIS sem os pontos vazios (sobram Portal DG, Lojas e as áreas).
- [~] Mobs e DGs simulados no servidor (hoje o líder do grupo comanda os mobs). — **mapas abertos FEITO 08/11** (`servidor/mobs_mundo.js`); **ondas da DG da Torre FEITAS 10/11** (`MundoDg`: mobs, respawn, meta, limpeza e tempo no servidor; volta ao modo antigo se o servidor não responder; teste de grupo `servidor/teste_dg_grupo.js`). **luta do Baium FEITA 10/11** (`servidor/baium.js`, port fiel, mesmos números; teste `servidor/teste_baium.js`; cliente cai no modo local sem resposta). Falta: as DGs antigas por salas (`dgStart`).
- [x] **Clérigo (10/11)**: classe jogável com as 7 skills (Lâmina de Luz, Cura Mirada Nv 1, Glifo de Cura Nv 5, Escudo Astral Nv 10, Purificação Nv 20, Prece Nv 25, Ressurreição Nv 30); cura/buff em qualquer jogador (como no L2), servidor decide, ajudar quem está em PvP flaga; usa os cajados do mago + Livro Astral na mão esquerda; ícones, sons do L2 e conjuração por raça. Falta: testar no celular, com outras raças e com a flag em PvP; Ressurreição na DG; decidir se a Ressurreição devolve XP (no L2 devolve parte); ajuste fino da posição/tamanho do livro; o Escudo absorvendo golpe de verdade (só conferi a criação).
- [ ] **Conferir a pose com cajado em TODAS as raças/gêneros** (mago e clérigo): ex. a Dark Elf segura o cajado como se fosse espada de 2 mãos (dono, 10/11). Usar a pose/idle de cajado do L2 de cada raça.
- [ ] Troca entre jogadores, loja pessoal (private store do L2) e mercado.
- [ ] Mais DGs e chefes de raide; grau B; encantamento de armadura.
- [ ] Cerco/castelo (o grande evento de clã do L2).
- [ ] Troca do nome para **L2 IKARUS ACTION** (decisão do dono) em todo o jogo, site e PWA.

---

## 5. Ordem de execução sugerida (o que fazer primeiro, semana a semana)
1. **Semana 1:** log no celular → 1ª rodada de gráfico · chat · reportar problema · decidir soft-lock · (dono: skills 2–6 do mago no Blender).
2. **Semana 2:** música e sons de interface · mensagens de sistema e janela do alvo · inventário/adena no servidor.
3. **Semanas 3–4:** NPCs com função (Gatekeeper, Mercador, Ferreiro) · consumíveis · ordem dos mapas · spots de mobs em Curuma.
4. **Semanas 5–6:** spots na Fortaleza e no Pântano · graus D/C · morte estilo L2 · expedição de entrada · skills do mago ligadas.
5. **Semanas 7–8:** Guerreiro refeito · ameaça do Guardião · PvP flag/karma · ranking · modo câmera.
6. **Semana 9:** teste de carga, critérios do beta, página do beta → **abrir o Beta Demo**.

Vídeos de bastidores podem sair desde a semana 1; o convite para jogar fica para a semana 9.
- [ ] **Shuriken do mago saindo como quadrado preto (dono, 10/11)**: corrigi NaN nos shaders (pow de base negativa, normalize de vetor zero) mas não confirmei na máquina do dono. Se continuar: pedir qualidade gráfica e placa de vídeo e desligar o efeito parte por parte.


---

## 6. Atualização de Interface Lineage 2 Interlude (13/11/2026)
- [x] **Eliminação de Alvo Duplo e Correção do Baium no Espantalho**:
  - Removida injeção de target legado do `mu_hud.js` e ocultados elementos do `#top`.
  - O alvo na cidade é categoricamente o Espantalho de Treino (Nv 1 · Imortal · 🎯).
- [x] **Target Window Oficial Lineage 2 (230px)**:
  - Fundo oficial `TargetBack.png`, barra de vida `hpbar.png` e botão `TargetCloseButton.png`.
- [x] **Inventário Vertical Autêntico 1:1 (300px)**:
  - Substituição do modal largo de 820px pela janela vertical de 300px estilo Interlude.
  - Paperdoll anatômico no topo, grade 5x8 (40 slots com moldura oficial `inventory_outline.png`), abas Inventory/Quest e rodapé com Adena e botões de ação.
- [x] **Extração de 37 Texturas Oficiais do L2 Interlude**:
  - Extraídas diretamente do cliente oficial (`l2ui.utx` e `L2UI_CH3.utx`).

## 7. Classes do L2 com as skills nativas (decisão do dono, 28/11/2026)
Regra: a skill do L2 vem idêntica (números do aCis por script, visual com a arte nativa, ícone e som do cliente); o diferencial é só a jogabilidade (na mira, sem target). Receita: `prototipo/tools/classes_l2/RECEITA_CLASSE_L2.md`.
Sistema **em paralelo**: Guardião, Guerreiro, Mago e Clérigo atuais ficam como estão. Raça = só o visual. Cap inicial no **Nv 40** (skills e itens até o 40); a expansão até o 76 vem depois.
- [x] **Sorcerer** (fogo) — 7 skills + Aura Bolt, números do L2, poder pelo nível.
- [x] **Spellsinger** (água), **Spellhowler** (vento/sombra), **Bishop** (cura, Shield, Might, Resurrection) até o Nv 40 — `tools/classes_l2/montar_magos.py`. Teste: só conta admin.
- [ ] **Fighter e Mystic** na criação (classe base Nv 1–19, skills do L2) e **escolha da classe no Nv 20** (status = molde do L2 daquele caminho, qualquer raça).
- [ ] **4 tanks**, cada um com a sua identidade: Paladin, Dark Avenger, Temple Knight, Shillien Knight (até o Nv 40).
- [ ] **Status do L2** (STR, DEX, CON, INT, WIT, MEN), velocidade de conjuração/ataque e crítico pelos status — mexe em todas as classes: plano e medição antes.
- [ ] Mecânicas que faltam para skills do L2: lentidão (Slow), fraqueza a elemento (Surrender), refletir (Blazing/Freezing Skin), dano contínuo (veneno de 30 s), sono que quebra com dano, raiz (Dryad Root).
- [ ] Depois: arqueiro, dagger, Orc Destroyer; expansão até o Nv 76.
