# Receita: classe do L2 com skills nativas, sem target (na mira)

Piloto: **Mago Elemental = Sorcerer** (28/11/2026). Toda classe nova do L2 segue estes passos.

## 1. Dados do L2 (servidor aCis)
- Árvore da classe: `aCis.../gameserver/data/xml/classes/<raca><Fighter|Mystic>.xml` (ids das skills e `minLvl`).
- Números de cada skill: `.../data/xml/skills/*.xml` → `castRange`, `skillRadius`, `reuseDelay`, `power` (nível máximo), `skillType`, `target`.

## 2. Conversão para o jogo
| L2 | Jogo |
|---|---|
| castRange / skillRadius (unidades) | × 0,03 metros (900 → 27 m, 600 → 18, 400 → 12, raio 200 → 6) |
| reuseDelay | igual (em segundos) |
| power (máximo) | `dmg` (Prominence 108 ≈ Meteoro 110 do Mago) |
| hitTime (conjuração 1–7 s) | some: vira o CastShort da raça (ritmo DN) |
| SLEEP / STUN | `golpe: {e: "stun", t: 2}` (regra 1,5–2 s) + `sono: 2` para os mobs do servidor |
| minLvl | guardado em `l2.minLvl` (para a progressão por nível) |

## 3. Como cada tipo de alvo do L2 vira "na mira"
| target do L2 | No jogo | Campo |
|---|---|---|
| TARGET_ONE (dano) | projétil na direção da mira, para no 1º inimigo | `proj` |
| TARGET_ONE curto (≤ 150) | rajada em cone à frente | `range` + `half` ≈ 0,7 |
| TARGET_AREA | área no ponto da mira, com aviso | `mira`, `area` |
| TARGET_AURA | área em volta do personagem | `range` = raio, `half: 3.14` |
| Debuff/Sleep em 1 alvo | projétil + `golpe` | `proj` + `golpe` |

## 4. Arquivos
- `data/armas/<classe>.json`: fonte única (cliente e servidor leem). Máximo de **7 skills** (atalhos Q E R F T Z 1) + ataque padrão em `basico`.
- `data/progressao.json`: `classes.<classe>` (status na proporção do L2) e `skillsNivel.<classe>`.
- `data/combate.json`: `weapons` inclui a arma da classe. `data/status_l2.json`: `armaAtk.<arma>`.
- `js/<classe>_fx.js`: efeitos (base visual = textura nativa do L2, um sistema de partículas por efeito, com o clarão).
- Ícones: `Icon.utx` → `skill<id>` (zeros à esquerda até 4 dígitos) → `assets/icones/skills/`, campo `iconPng`.
- Sons: `sounds/skillsound*.uax` → `assets/audio/` + lista `L2_SOUND_FILES` e `SFX.<pose>_swing/_hit/_boom` em cidade.html e arena.html.
- Ligação: poses `<letra>_s1..7` nas tabelas CM / staffCM / POSE e no regex do CastShort; `wpnCaster`, `wpnDoItem`, `itemDaArma`; criação, seleção, ranking, `contas.js` (ARMA_CLASSE), `server.js` (CLASSE_DA_ARMA).

## 5. Teste antes de subir
Servidor local na 8144, conta admin, Playwright com GPU: cada skill num mob real de Dion (dano no servidor, efeito, controle `mfxr`), páginas de criação/seleção/arena/ranking sem erro.

## Ainda faltam mecânicas (para as skills que precisam)
Lentidão (Slow), fraqueza a elemento (Surrender to Fire), refletir dano (Blazing Skin), dano contínuo (Decay). Mais de 7 skills por classe também pede mais atalhos.
