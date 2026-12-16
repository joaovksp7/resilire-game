# AGENTS.md

## Workflow obrigatório

Para toda instrução, nesta ordem — sem exceção:

1. **Ler** — identificar e ler todos os arquivos ligados à instrução (módulos em `src/`, conteúdo em `content/`, estilos, configs, o plano do jogo).
2. **Confirmar** — responder com:
   - **Entendi:** (2–3 frases resumindo o que foi pedido)
   - **Arquivos que vou mudar:** (nome e caminho de cada um)
   - **Arquivos que vou criar:** (nome e caminho de cada um, se houver)
   - **O que muda em cada:** (descrição breve por arquivo)
3. **Esperar** — não mexer em nada antes de confirmação explícita ("ok", "pode ir", "sim" ou equivalente).
4. **Executar** — só depois da confirmação, implementar exatamente o combinado. Não expandir escopo sem avisar antes.

Se qualquer parte da instrução estiver ambígua, perguntar antes de ler os arquivos.

---

## Regras

**Fazer:**

- Seguir os padrões já estabelecidos no projeto (nomes, estrutura de pastas, tokens em CSS variables)
- Ficar no escopo estrito do que foi pedido
- Reportar problema encontrado fora do escopo antes de agir sobre ele
- Conferir imports, exports e tipos afetados pela mudança
- Avisar quando uma mudança puder quebrar outra parte do jogo
- Todo texto visível em **PT-BR** — o público é estudante de escola brasileira

**Não fazer:**

- Mudar arquivo sem apresentar o plano e esperar confirmação
- Assumir o que não foi dito
- Refatorar além do que foi pedido
- Renomear, mover ou apagar arquivo sem aprovação explícita
- Criar arquivo novo sem avisar antes
- Instalar dependência nova ou mexer no `package.json` sem informar e esperar confirmação
- Reescrever lógica que funciona ao corrigir algo simples
- Adiantar fase do plano. Uma fase por vez, e só começa a próxima quando a atual for aprovada
- Fazer `git commit`, `git push`, mudar de branch ou mexer em `.github/workflows/` sem pedido explícito
- Rodar comando destrutivo (`rm -rf`, `git reset --hard`, `git clean`) sem pedido explícito
- Editar `dist/` ou `node_modules/` à mão
- Hard-code de texto educativo (missão, diálogo, pergunta, explicação, item do kit) no TypeScript ou no HTML — conteúdo mora em `content/`
- **Inventar conteúdo de segurança.** Telefone, sigla, procedimento de emergência ou orientação que não esteja no plano é decisão humana, não palpite do modelo. Se faltar, deixar marcado com `// TODO validar` e avisar

---

## Projeto — Missão Clima: Caminhos da Prevenção

Jogo educativo para navegador sobre **enchentes e deslizamentos**, para estudantes de ensino fundamental II e médio dos Vales do Rio Pardo e Taquari. O jogador anda por uma cidade 3D low-poly, recebe missões e visita instituições que ensinam como agir antes e durante um evento climático extremo. Referência de jogabilidade: "Caminhos da Cidadania" (itch.io).

Publicado como site estático e incorporado por **iframe** em página WordPress.

Roda em **computador fraco de laboratório, Chromebook e celular do aluno** — os três são alvo primário, não adaptação um do outro.

**Conteúdo de segurança em desastre.** Uma orientação errada aqui pesa mais que num jogo qualquer. Nada de orientação de emergência sai de palpite do modelo.

### Fonte da verdade

- **`prompt-jogo-desastres-climaticos.md`** (raiz) — game design original, missões, instituições, fases 1 a 8 (concluídas) e critérios de aceite. Ler antes de começar qualquer fase nova.
- **`plano-parte-2.md`** (raiz) — continuação: até 4 jogadores em equipe, as 10 missões divididas entre os jogadores, fases 9 a 14 (concluídas) e critérios de aceite. Ler antes de começar qualquer fase nova. Onde os dois planos discordam, vale este.
- **`plano-parte-3.md`** (raiz) — continuação: uma atividade diferente em cada parada, a carta do local, o mapa e o roteiro novos (10 paradas, cada lugar uma vez só), fases 15 a 21 (concluídas) e critérios de aceite. Onde os planos discordam, vale o mais novo.
- **`Tabuleiro Digital.docx (1).md`** (raiz) — o roteiro das cenas de cada parada, base do `plano-parte-3.md`.
- **`content/*.json`** — todo o texto educativo do jogo. Revisado pela equipe antes de ir pro ar.

Os quatro eixos são chaves fixas, sempre nesta ordem: `alerta` → `preparacao` → `durante` → `depois`.

---

## Stack

- **TypeScript** + **Vite** + **Three.js**
- Interface (HUD, diálogos, menus) em HTML e CSS puros sobre o canvas. Sem React, Vue ou framework de UI
- Sem backend. Progresso salvo em `localStorage`
- **Zero requisição externa em runtime** — sem CDN, sem Google Fonts, sem API. Fonte self-hosted em `public/fontes/` ou fonte do sistema. Rede de escola cai
- **Zero asset baixado da internet.** Cidade, personagem e prédios feitos com geometria primitiva do Three.js
- `vite.config.ts` com `base: './'` — o build precisa abrir em subpasta e dentro de iframe

### Estrutura de arquivos

```
index.html
package.json
vite.config.ts
tsconfig.json
src/
  main.ts
  config.ts            # nome do jogo e constantes
  core/                # loop, input, câmera, save
  world/               # cidade, rio, clima, prédios, ruas, placas e moradores
  player/              # personagem, pathfinding A*
  missions/            # gerenciador de missões e eixos
  minigames/           # atividades das paradas: activities.ts abre pelo tipo, um arquivo por tela
  ui/                  # HUD, diálogos, menus, tela final
  audio/               # Web Audio API, sons gerados por código
content/
  missions.json
  institutions.json
  dialogues.json
  questions.json
  atividades.json      # atividade de cada missão que não tem pergunta
  kit-items.json
  creditos.json        # texto da tela de créditos (não é educativo)
  ruas.json            # nomes das ruas do mapa (não é educativo)
  banners/             # imagens dos banners das missões (campo `banner` do missions.json)
public/
  fontes/
prompt-jogo-desastres-climaticos.md
plano-parte-2.md
plano-parte-3.md
Tabuleiro Digital.docx (1).md
README.md
CLAUDE.md
AGENTS.md
```

---

## Conteúdo — `content/`

O único lugar onde mora texto educativo. **Nunca** tocar no código de renderização para mudar conteúdo.

- O formato de cada JSON fica documentado no `README.md`. Mudar formato = avisar antes, porque a equipe edita esses arquivos sem programar
- `creditos.json` não é conteúdo educativo: fica aqui só para a equipe editar sem programar (seções com `titulo` e `linhas`). O mesmo vale para `ruas.json` (`id` e `nome` de cada rua)
- Todo item tem `id` estável. Missão aponta para instituição, diálogo e pergunta (ou `atividade`) pelo `id`, nunca pelo texto
- Toda missão tem `eixo` com uma das quatro chaves fixas
- Pergunta: `correta` é o **índice** dentro de `alternativas`, não o texto. Alternativas embaralhadas na exibição
- Atividade: os campos de cada `tipo` ficam documentados no `README.md`. Desenhos (itens da mochila, mapa de risco) ficam no código, ligados ao conteúdo pelo `id`
- Banner: imagem opcional da missão em `content/banners/`, com `titulo` e `descricao` (o texto para leitor de tela) no `missions.json`, e um `texto` opcional que explica o lugar, escrito ao lado da imagem (formato no `README.md`). Aparece na visita depois da carta do local, antes do diálogo. O que está escrito na imagem também é conteúdo de segurança e passa pela mesma validação
- Os JSONs ficam formatados e legíveis, porque o conteúdo é revisado lendo esses arquivos
- JSON não aceita comentário: o `// TODO validar` vira o campo `"todoValidar": "o que falta confirmar"` no próprio item (não aparece no jogo). Toda informação de segurança que não está no plano fica genérica no texto e anotada aí
- Os JSONs entram no build (import estático): mudar texto exige `npm run build`. `src/missions/content.ts` confere formato (no build) e ligações por `id` (ao abrir o jogo)

---

## Mecânica — o que não pode quebrar

- **Loop:** missão → andar até a instituição (jogando o dado) → carta do local → banner (se a missão tiver) → diálogo → pergunta ou atividade → pin → próxima missão. Missão com `local` (o acidente dos Bombeiros) leva até esse lugar do mapa, não à instituição, e lá a atividade vem antes do diálogo. Missão com `buscarEm` (o animal perdido) leva primeiro até onde ele espera na praça; o peão pega o animal no colo e só então a missão leva até a instituição
- **Ruas e endereços:** toda rua tem nome (`content/ruas.json`, ligado aos trechos de `STREETS` em `src/world/layout.ts`), escrito no chão da própria rua. O número dos lugares é calculado pela posição na rua e nunca dá 190, 192 ou 193. O endereço que a ligação do 193 pede tem que bater com o que está escrito na cidade (o jogo confere ao abrir)
- **Equipe e vez:** de 1 a 4 jogadores no mesmo aparelho, cada um com o seu peão. Uma vez é uma jogada do dado, na ordem da tela inicial; só o peão da vez anda. Com 1 jogador, o jogo funciona como uma missão por vez, na ordem de `missions.json`
- **Missões divididas:** cada jogador cuida de uma missão, ao mesmo tempo, na ordem de `missions.json`. Quem parar na porta de qualquer missão em andamento faz a visita, e o dono recebe a próxima livre, mesmo que seja do eixo seguinte; só quando não sobra missão livre ele passa a ajudar a equipe. O eixo (clima, rio e ruas alagadas) só muda quando todas as missões dele acabam. Os pins são da equipe e guardam quem buscou. Sem ranking nem vencedor
- **Eixos em ordem fixa.** Clima, nível do rio e ruas bloqueadas mudam por eixo. Na fase `durante`, ruas baixas alagadas obrigam rota pela parte alta (inclusive a da casa do jogador, na beira-rio); na fase `depois`, a chuva para e a água baixa
- **Uma atividade por parada.** Cada missão tem `pergunta` ou `atividade` (de `atividades.json`, aberta pelo `tipo`). Toda atividade funciona por toque (sem arrastar), mouse e só teclado, a 360px. Acerto de primeira = a primeira tentativa já certa; na memória e no caça-palavras, conta sempre
- **Errar não reprova.** Explica e deixa tentar de novo. Sem cronômetro, sem penalidade
- **Movimento por dado**, como jogo de tabuleiro: o jogador joga um dado (1 a 6) e escolhe uma das casas destacadas a até N passos (o número é o máximo; pode parar antes, inclusive na porta da instituição). Uma casa por passo, em grade de tiles com 4 direções. Ruas bloqueadas (ex.: alagadas) não entram nas casas destacadas. WASD e setas movem a câmera
- **Save versão 3** (`resilire-game:progresso:v3`): equipe, vez, casa de cada peão, missão de cada um, pins com quem buscou e acertos de primeira. Mudar o formato = nova versão e chave nova, e o save antigo é ignorado sem quebrar o jogo
- **`localStorage` pode não existir.** Dentro de iframe cross-origin o Safari bloqueia e o Chrome particiona. Todo acesso em `try/catch`, degradando para estado em memória. Nunca deixar isso derrubar o jogo

---

## Performance

- Mirar 60 fps em notebook comum e no mínimo 30 fps em máquina fraca
- `InstancedMesh` para árvores, casas e objetos repetidos
- Pixel ratio do renderer limitado a 2
- Partículas de chuva com quantidade limitada e reduzida no celular
- Avisar antes de qualquer mudança que aumente muito o tamanho do build

---

## Quality floor

Vale independente do que o plano mostra:

- Contraste alto, fonte grande, alvo de toque generoso no celular
- Botões de interface são `<button>`, não `<div>` clicável
- Foco de teclado visível. Menus, diálogos, perguntas e minijogo navegáveis só pelo teclado
- `prefers-reduced-motion` respeitado (chuva e animações mais calmas)
- 360px de largura sem rolagem horizontal
- Tom de orientação e cuidado. Sem alarmismo, sem imagem que assuste
- Sem erro no console

---

## Ao terminar

- `npx tsc --noEmit` sem erro
- `npm run build` sem erro, e o `dist/` abrindo em servidor estático (`npx vite preview`)
- Conferir a parte alterada em **celular primeiro** (360px), depois desktop
- Testar com `localStorage` desabilitado — o jogo tem que continuar jogável
- Conferir que nenhum texto educativo foi parar fora de `content/`
- Ao fim de cada fase do plano, parar e mostrar resumo do que foi feito antes de seguir
- Se mudar arquitetura ou estrutura de pastas, **atualizar este `AGENTS.md` e o `CLAUDE.md`**
- Manter o `README.md` atualizado com como rodar, como gerar o build, como editar o conteúdo e como incorporar por iframe

---

## Pendências conhecidas

- Todo o conteúdo inicial das missões é rascunho e **precisa de revisão da equipe e validação com a Defesa Civil** antes de publicar
- Definir se as perguntas das instituições vão reaproveitar o banco do quiz Missão Clima ou ter banco próprio
- O conteúdo que só a equipe pode escrever (`plano-parte-3.md`, seção 4.3) e as decisões da seção 7, que seguiram as recomendações e esperam aprovação
- O conteúdo de saúde (UBS) e de primeiros socorros (Hospital) precisa também de revisão da área da saúde
- Os testes com aparelho de verdade (Chromebook, celular, leitor de tela, máquina fraca) e a partida cronometrada com 4 alunos: lista no `README.md`, em "Antes de publicar"
