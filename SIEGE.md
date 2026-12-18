# SIEGE do castelo de Dion — regras e plano

Definido com o dono em 08/12/2026. Situação de cada etapa no fim do arquivo.
Referência das regras nativas: aCis local (`L2 IKARUS INTERCROW\L2 INTERLUDE ACIS`: `Siege.java`, `siege.properties`, `castles.xml`).

## V1 — Siege nativa do L2 (fazer primeiro)

| Regra | Definição |
|---|---|
| Dono inicial | O servidor (guardas NPC), até um clã tomar o castelo |
| Dia | Domingo; o dono do jogo agenda, inicia ou cancela pelo painel |
| Duração | 2 horas |
| Inscrição | Entregar a **Insígnia do Trono** no NPC de Siege (cai de qualquer mob, 2%, ajustável no painel). Entram os que mais entregarem; quem fica de fora **perde** o que entregou. Entrega durante a semana, somando; fecha 42 h antes (sexta à meia-noite para domingo 18h, ajustável) ou quando a siege começar |
| Vagas | 5 clãs/alianças. Com castelo tomado: o dono ocupa 1 (também paga) e sobram 4 |
| Trono | Líder do clã conjura Seal of Ruler no artefato: 180 s |
| Interrupção | Como no aCis: dano comum NÃO interrompe (a skill não é mágica); morte e controle (atordoar etc.) param |
| Troca de dono no meio | Como no L2: lados invertem, guardas renascem, portões voltam com 50% da vida |
| Vitória | Quem for o dono quando o tempo acabar; sem inscritos, a siege é cancelada |
| Caminho e defesa | Portões e muralhas, torres de vida e de armadilha, guardas e mercenários, bandeira (base) dos atacantes, renascimento dos atacantes em 10 s |
| Guardas com castelo tomado | Continuam, como no L2: quem ataca um castelo com dono também enfrenta guardas (grupo próprio no aCis, `pc_siege_warfare_start`), mais os mercenários que o dono contratar |

### Clã e aliança (nosso servidor)
- Clã: no máximo **20** membros (hoje o código permite 30).
- Aliança: clã principal + **um** clã aliado com no máximo **15**. Total de 35 por vaga.
- O aliado soma o item para o clã principal. Mais alianças só quando houver outros castelos.
- **Mínimo para participar: 5 membros**, somando clã e aliado (ex.: 3 + 2). Contam os membros do clã, não quem está online.
- O mínimo é **configurável no painel** (dá para pôr 1 e testar com um clã de uma pessoa só).

## V2 — Siege por pontos (mod para depois, ligado pelo painel)
- Tomar o trono continua igual (conjuração de 180 s).
- Quem tem o trono ganha 1 ponto por minuto; nos últimos 30 minutos vale o dobro.
- Vence quem somar mais pontos. Precisa de placar na tela.
- Não pontuar abate nem tentativa de conjuração.
- No painel: escolher Siege V1 ou V2. Só começar depois da V1 pronta.

## Requisitos para participar (08/12)
- **Clã nível 4**, mínimo de membros e **Insígnias do Trono** entregues. Só o clã principal precisa do nível; o aliado não.
- Clã abaixo do nível pode entregar, mas se não chegar ao 4 até a siege fica de fora e perde o que entregou.

## Níveis de clã (implementado em 08/12: `servidor/cla_nivel.js`)
- Fundar, subir o nível, começar tarefa e comprar skill: **só no NPC Mestre de Clãs** (centro de Dion, ao lado do Arauto; reposicionável pelo F10). A aba Clã fica com membros, convites, aliança e relatório. Sem subclass por enquanto.
Nativo (aCis): 0→1 30k SP + 650k adena; 1→2 150k SP + 2,5M; 2→3 500k SP + Blood Mark; 3→4 1,4M SP + Alliance Manifesto (quest 501); 4→5 3,5M SP + Seal of Aspiration (quest 503). Aqui não há SP e vai só até o 5.
- 1 e 2: adena do líder (padrão 20.000 e 100.000). 3: 250.000 + Blood Mark (alguém do clã derrota um chefe no nível 2).
- 4: Proof of Clan Alliance curta: 10 Cursed Seer, 15 Enku Orc Shaman, 15 Delu Lizardman Supplier.
- 5: Pursuit of Clan Ambition curta: 30 Roughly Hewn Rock Golem + 30 Tumran Bugbear, depois o Lizardmen Leader Hellion.
- Cada abate das tarefas exige 3 membros do clã a até 40 m. As provas (Blood Mark etc.) ficam no clã, não na mochila.
- Reputação (só no 5): mini-chefe 50, chefe de campo 100, boss 500. Skills a 500 por nível: Clan Vitality, Clan Lifeblood, Clan Magic Protection (valores do aCis). Clan Imperium ficou de fora (só abre canal de comando).
- No painel: nível exigido na siege, membros juntos e adena dos níveis 1 a 3.
- No painel: lista dos clãs criados, com o nível de cada um editável (para testes).

## Em aberto
- Valor mínimo que o dono do castelo paga.
- F10 virar o `//admin` do L2 (criar item e NPC por ID, comandos e menu de siege).
- Benefícios do dono (imposto das lojas, coroa, tiara).
- Calendário de entrega e anúncio; horário do domingo.
- Fortaleza: regra própria, discutir depois.

## Etapas propostas (V1)
1. Estado da siege no servidor (dono, agenda, fases) e comandos de iniciar/agendar/cancelar no painel. **FEITA (08/12): `servidor/siege.js`, aba Siege no painel admin do l2ikarus.com (onde o dono controla; também em `servidor.html`) e atalho no F10.**
2. Portões com vida e dano; torres de controle. **FEITA (08/12): `servidor/siege_obras.js`. Vida e defesa do aCis (externos 253.200, demais 126.600, torres 10.000; ajustável em % no painel). Muralhas só com golem (não temos). Só clãs inscritos atacam (siege manual sem inscritos: qualquer um, para teste). As torres ainda não têm efeito: o renascimento dos defensores entra na etapa 4. Torres usam um cristal provisório (sem o modelo do L2).**
3. Guardas NPC de Dion. **FEITA (08/12): `servidor/siege_guardas.js`, dados em `prototipo/data/siege_guardas.json` (`tools/siege/gerar_guardas.py`, aCis). 360 posições nativas; o painel escolhe quantos % nascem (padrão 25 = 92). Sem XP nem drop, não renascem, só com castelo do servidor. Pendente: guardas com castelo de clã (grupo próprio + mercenários) entra com a etapa 4; cada canal da cidade tem os seus guardas, e a siege precisa de um canal só (decidir na etapa 4).**
4. Artefato do trono, Seal of Ruler, troca de dono e fim. **Aqui já dá para testar atacando os NPCs.** **FEITA (08/12): `servidor/siege_trono.js` + `prototipo/js/trono_ui.js`. Regras do aCis (líder, 8 m, 180 s ajustável); andar, morrer, sair ou controle interrompem; dano não. Troca de dono: portões 50%, torres de armadilha saem, de vida voltam, guardas renascem e poupam o clã dono. Quem está no castelo durante a siege vai para o canal 1. Painel: tempo do Selo e "devolver o castelo ao servidor". **PvP da siege FEITO (09/12): no castelo, durante a siege, defensores (clã dono e aliado) e atacantes se ferem sem flag nem karma; mesmo lado não se fere; jogador sem clã fica fora da briga; fora da siege volta a zona de paz.** **Renascimento FEITO (09/12, aCis): atacante volta em 10 s na cidade; defensor volta em 4 s no pátio do castelo (restart points OWNER do castles.xml). Correção: no aCis a torre de vida NÃO é ponto de renascimento; ela só mexe no atraso do Gatekeeper em massa do castelo (30 s, ou 8 min com todas as torres de vida destruídas), e esse NPC ainda não existe.** **NATIVO CONFERIDO NO aCis (09/12): atacante morto volta para a CIDADE de Dion (restart point "dion_castle_town", ~15.000 unidades = ~600 m do castelo) depois de 10 s; o que o põe perto do castelo é a BANDEIRA: o líder atacante usa a skill 247 Build Headquarters (300 de item 2131, 30 MP, recarga 30 min, 4 s de conjuração), 1 bandeira por clã, só dentro da zona HQ ao redor do castelo e a mais de 400 de outra bandeira; a bandeira tem 50.000 de vida (pDef/mDef 500) e quem morre pode escolher renascer nela. Ou seja, "um ponto por clã" já é a bandeira nativa. Os 10 s na cidade feitos hoje estão CERTOS como nativo; falta a bandeira e a zona segura dela (zona segura é ideia do dono, não existe no L2).** Faltam: bandeira dos atacantes (acima), Gatekeeper do castelo com o atraso das torres, dono abrir os portões, mercenários. Trono com visual provisório.**
5. Clã de 20, aliança com um clã de 15. **FEITA (08/12): `servidor/clas.js`, aba Clã do menu.**
6. Item da siege: drop, NPC de entrega, classificação dos 5. **FEITA (08/12): Insígnia do Trono, Arauto de Dion (posicionável no F10 > Mobs > objetos), prazo de entrega e relatório do líder na aba Clã.**
7. Benefícios do dono do castelo.
8. Fakes entrando em clã e atacando o castelo (hoje só fazem PvP, sem clã) e teste de carga (até 175 jogadores).

Antes da primeira siege entre jogadores: dano PvP pelos status, como no L2.
