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

## Em aberto
- Valor mínimo que o dono do castelo paga.
- Exigir nível de clã (L2: nível 4; hoje não temos nível de clã). O dono perguntou em 08/12; falta decidir se criamos níveis de clã.
- O dono falou em "moeda" ao descrever a entrega: confirmar se o item continua Insígnia do Trono.
- F10 virar o `//admin` do L2 (criar item e NPC por ID, comandos e menu de siege).
- Benefícios do dono (imposto das lojas, coroa, tiara).
- Calendário de entrega e anúncio; horário do domingo.
- Fortaleza: regra própria, discutir depois.

## Etapas propostas (V1)
1. Estado da siege no servidor (dono, agenda, fases) e comandos de iniciar/agendar/cancelar no painel. **FEITA (08/12): `servidor/siege.js`, aba Siege no painel admin do l2ikarus.com (onde o dono controla; também em `servidor.html`) e atalho no F10.**
2. Portões com vida e dano; torres de controle.
3. Guardas NPC de Dion.
4. Artefato do trono, Seal of Ruler, troca de dono e fim. **Aqui já dá para testar atacando os NPCs.**
5. Clã de 20, aliança com um clã de 15. **FEITA (08/12): `servidor/clas.js`, aba Clã do menu.**
6. Item da siege: drop, NPC de entrega, classificação dos 5. **FEITA (08/12): Insígnia do Trono, Arauto de Dion (posicionável no F10 > Mobs > objetos), prazo de entrega e relatório do líder na aba Clã.**
7. Benefícios do dono do castelo.
8. Fakes entrando em clã e atacando o castelo (hoje só fazem PvP, sem clã) e teste de carga (até 175 jogadores).

Antes da primeira siege entre jogadores: dano PvP pelos status, como no L2.
