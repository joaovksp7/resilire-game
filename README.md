# Resilire — Cidade Resiliente

Jogo educativo para navegador sobre **enchentes e deslizamentos**, para estudantes do ensino fundamental II e médio dos Vales do Rio Pardo e Taquari (RS). O jogador anda por uma cidade 3D, recebe missões e visita instituições que ensinam como agir antes e durante um evento climático extremo.

- Game design completo: [`prompt-jogo-desastres-climaticos.md`](prompt-jogo-desastres-climaticos.md) (o plano original), [`plano-parte-2.md`](plano-parte-2.md) (até 4 jogadores, em equipe) e [`plano-parte-3.md`](plano-parte-3.md) (uma atividade diferente em cada parada), com o roteiro das cenas em [`Tabuleiro Digital.docx (1).md`](<Tabuleiro Digital.docx (1).md>)
- Regras para quem desenvolve: [`CLAUDE.md`](CLAUDE.md) / [`AGENTS.md`](AGENTS.md)

> **Status:** Parte 3 concluída (Fases 15 a 21). De 1 a 4 jogadores no mesmo aparelho, em equipe, cada um com o seu peão e a sua missão, passando a vez a cada jogada do dado. São 10 paradas, cada lugar uma vez só, em quatro eixos (Alerta, Preparação, Durante o evento e Depois do evento), com o clima mudando a cada eixo. Cada visita abre com uma carta sobre o que o lugar faz, segue com a conversa e termina numa atividade diferente em cada parada (mochila, história, classificar, ligação, ligar os pontos, jogo da memória, caça-palavras e cruzadinha; a Defesa Civil fica com uma pergunta). Os pins são da equipe e mostram quem buscou cada um; o progresso fica salvo. O jogo tem tela inicial, Como jogar, pausa, tela final, créditos e som gerado por código.
>
> **Antes de publicar:** todo o texto educativo é rascunho e precisa ser validado com a Defesa Civil, e o de saúde e primeiros socorros também com a área da saúde (veja os campos `todoValidar` em `content/`). Os créditos ainda estão "A definir" (veja `content/creditos.json`). Faltam os testes com aparelho de verdade (veja [Antes de publicar](#antes-de-publicar-testes-com-aparelho-de-verdade)).

---

## Como rodar

Precisa do [Node.js](https://nodejs.org/) **20.19 ou mais novo** (recomendado: 22 LTS).

```bash
npm install     # só na primeira vez
npm run dev     # abre o servidor de desenvolvimento
```

Depois, abra o endereço que aparecer no terminal (normalmente `http://localhost:5173`).

### Modo de teste (só no `npm run dev`)

Para testar uma missão sem jogar as anteriores, abra `http://localhost:5173/?teste`. A tela inicial é pulada e abre a lista das missões. Ao escolher uma:

- as missões anteriores contam como feitas (buscadas pelo Jogador 1);
- o clima, o rio e as ruas alagadas ficam como no eixo da missão;
- o peão vai direto para a porta e a visita começa: carta do local, diálogo e pergunta ou atividade.

Depois do pin, o jogo segue normal a partir dali. O botão **T**, na borda esquerda, abre a lista de novo. A equipe é a última usada (ou 1 jogador). O modo de teste **apaga o progresso salvo** ao escolher uma missão.

O modo de teste não entra no `npm run build`: no build publicado, o `?teste` não faz nada.

### Telas

- **Tela inicial:** o nome do jogo sobre uma cena animada desenhada em código (nuvens, sol, garoa leve, rio e os peões pulando, um para cada jogador escolhido). Com `prefers-reduced-motion`, a cena fica parada. Na primeira vez, mostra **Quantos vão jogar?** (de 1 a 4, começando no número da última partida) e **Jogar**. Com 1, vai direto para a cidade. Com 2 ou mais, abre **Quem vai jogar?**, com um campo de nome por jogador (opcional, até 12 letras; vazio vira "Jogador 1", "Jogador 2"…) e a cor do peão. Se já houver progresso, mostra quem está jogando, os pins, **Continuar** e **Novo jogo**; depois de completar tudo, **Ver resultado** e **Jogar de novo**. Novo jogo e Jogar de novo apagam o progresso depois de confirmar e voltam ao seletor. Sempre tem **Como jogar**, **Créditos** e **Som** (liga e desliga). Se o navegador não deixar salvar o progresso, uma linha avisa.
- **Pausa:** botão ⏸ no alto da tela (ou `Esc`). Tem **Continuar**, **Como jogar**, **Ver resultado** (só depois de completar tudo), **Começar de novo**, **Som** e **Tela inicial**. **Começar de novo** apaga o progresso e volta à tela inicial, já com o seletor. Na pausa e na tela inicial, o personagem e o dado ficam parados.
- **Pin conquistado:** um cartão de comemoração. A medalha do lugar (com fitinha e aro dourado) entra pulando, com raios girando atrás, estrelinhas e confete, e embaixo vêm a faixa "Pin conquistado!", o acerto de primeira num carimbo com estrela e a barra "Pins: 4 de 10" enchendo. De volta à cidade, o botão de pins pula, solta faíscas e um "+1" desce dele, e o pin do lugar fica colorido, com um pulinho, na **faixa de pins**. O anel dourado em volta do alfinete enche conforme os pins chegam.
- **Faixa de pins:** embaixo da barra da missão, um pin por missão, na ordem do jogo, com o ícone do lugar e um espacinho entre os eixos. Cinza: ainda falta. Contorno pontilhado na cor do lugar: missão em andamento. Colorido: a equipe já ganhou. Tocar na faixa abre o painel de pins.
- **Painel de pins:** um álbum com a barra de pins e os pins agrupados por eixo (com "2 de 3" em cada eixo e um ✓ quando o eixo fica completo). Cada pin aparece como conquistado (medalha colorida, com ★ se foi acerto de primeira e, em equipe, quem buscou), em andamento (contorno tracejado na cor do lugar) ou ainda por conquistar ("?"). Os pins que chegaram desde a última vez que o painel abriu ganham a etiqueta **Novo!**, um pulo e confete (só nesta sessão; não fica no progresso salvo). Com 2 ou mais jogadores, mostra também as missões em andamento e quem cuida de cada uma.
- **Tela final ("Caminho da Prevenção completo!"):** aparece depois da última missão, com fanfarra, chuva de confete e fogos de artifício. No topo, a medalha dourada balança com raios girando atrás (tocar nela solta mais confete), o título entra palavra por palavra e os peões da equipe pulam. Depois vêm o placar (pins e acertos de primeira, contando a partir do zero) e o **caminho**: uma rua que se desenha da Partida à Chegada, com uma placa por eixo e os pins carimbados um a um, cada um com uma notinha musical. Cada parada mostra a missão, o lugar e a atividade feita lá (como "Defesa Civil · Mapa de risco") e ★ se foi acerto de primeira. Por fim, o resumo do que foi aprendido em cada eixo (o campo `aprendizado` de cada missão), com um ✓ em cada tópico. O caminho e o resumo só se animam quando aparecem na tela. Com 2 ou mais jogadores, diz "A equipe completou todas as missões!", mostra os nomes da equipe e quem buscou cada pin, sem ranking nem vencedor. Dá para **Jogar de novo** (volta à tela inicial, já com o seletor) ou **Fechar** e continuar andando pela cidade.
- **Como jogar:** o objetivo (carta do local, conversa, atividade e pin), o dado, os eixos, **Jogando em grupo**, **As atividades** (tudo por toque, sem arrastar, e pelo teclado) e os controles.

"Novo jogo", "Começar de novo" e "Jogar de novo" sempre pedem confirmação antes de apagar o progresso.

### Controles

O personagem anda **por dado**, como num jogo de tabuleiro:

1. Jogue o dado (de 1 a 6). Ele cai rolando ao lado do personagem.
2. As casas que dá para alcançar com até aquele número de passos ficam destacadas em azul no chão.
3. Escolha uma delas e o personagem anda casa por casa até lá. Não precisa usar todos os passos.

Com 2 ou mais jogadores, cada um tem o seu peão e todos começam na porta de casa. Uma vez é uma jogada do dado: ao chegar, a vez passa para o próximo, na ordem da tela inicial. Só o peão da vez anda, e ele tem um anel no chão; a câmera vai até ele e o rodapé mostra de quem é a vez, com o número e a cor do jogador. Peões não bloqueiam o caminho uns dos outros e, na mesma casa, ficam lado a lado.

Cada jogador cuida de uma missão diferente, ao mesmo tempo, na ordem de `missions.json`. No começo, as missões são distribuídas na ordem da vez, a partir do Jogador 1. **Quem parar na porta de qualquer missão em andamento faz a visita**, seja a sua ou a de um colega. Depois da visita, o dono da missão recebe a próxima livre, mesmo que seja do eixo seguinte, e quem fez a visita continua com a sua. Só quando não sobra missão livre (no fim do jogo) ele passa a ajudar a equipe. O eixo (clima, rio e ruas alagadas) só muda quando todas as missões dele acabam, então uma missão adiantada do eixo seguinte é feita ainda com o clima do eixo atual. O cartão da missão aparece no começo da vez de quem a recebeu, e quem já está na porta de uma missão em andamento faz a visita sem jogar o dado. Para quem ajuda, a barra do topo mostra "Ajudando a equipe", e "Ir rumo ao objetivo" e a seta da borda levam à missão mais perto.

| Ação | Computador | Celular |
|---|---|---|
| Jogar o dado | Botão "Jogar dado", `Enter` ou `Espaço` | Tocar em "Jogar dado" |
| Escolher a casa | Clicar numa casa destacada | Tocar numa casa destacada |
| Ir até uma instituição | Clicar no prédio (se a porta estiver destacada) | Tocar no prédio |
| Ir rumo ao objetivo (só teclado) | Depois de jogar o dado, `Tab` até "Ir rumo ao objetivo" e `Enter` | — |
| Ver os pins | Faixa de pins (embaixo da barra da missão) ou botão de pins no canto de cima | Tocar na faixa ou no botão de pins |
| Pausar | Botão de pausa (⏸) ou `Esc` | Tocar no botão de pausa |
| Ligar ou desligar o som | Botão de som (alto-falante) ou `M` | Tocar no botão de som |
| Começar de novo | Menu de pausa, ou "Novo jogo" na tela inicial | Menu de pausa, ou "Novo jogo" na tela inicial |
| Mover a câmera | `W` `A` `S` `D` ou setas | — |
| Zoom | Roda do mouse | Pinça com dois dedos |

A cada jogada, a câmera volta a seguir o personagem. Toda instituição com missão em andamento tem uma seta flutuando em cima, e a porta dela aparece em amarelo entre as casas destacadas. Quando o destino do jogador da vez está fora da tela, uma seta na borda aponta para onde ir.

Telas, menus, diálogos, perguntas, as atividades, cartões e o painel de pins funcionam só com teclado (`Tab`, `Enter`, `Espaço`; `Esc` fecha o painel de pins, a pausa, Como jogar, os créditos e a tela final). No caça-palavras, a grade é uma parada só do `Tab`, e as setas andam pelas letras. Na cruzadinha, o `Tab` passa pelo campo, por "Conferir", por "Mostrar uma letra" e pelas dicas; `Enter` numa dica leva ao campo, e `Enter` no campo confere. Nenhuma atividade precisa de arrastar: toca-se no cartão e depois no lugar.

### As missões

São 10 missões, uma em cada instituição, entregues nesta ordem:

| Ordem | Missão | Eixo | Instituição |
|---|---|---|---|
| 1 | Estou preparado? | Alerta | Casa (atividade "O alerta e o plano da família": perguntas sobre o plano de emergência) |
| 2 | Compras conscientes | Preparação | Loja (atividade da mochila) |
| 3 | Informação salva vidas | Durante o evento | Rádio (atividade "Relacione o chamado certo": ligar os pontos, cada acontecimento numerado com o canal de socorro ou de informação, numa letra sorteada) |
| 4 | Segurança em primeiro lugar | Durante o evento | Bombeiros, no local do acidente (atividade "Chame o socorro": escolher o número, responder ao atendente: endereço, o que aconteceu, vítimas, nome e telefone, e o que fazer enquanto a equipe não chega) |
| 5 | Informação e prevenção | Durante o evento | Defesa Civil (atividade "Onde fica a sua casa?": achar a casa no mapa da cidade, com as áreas de risco marcadas) |
| 6 | Um lugar seguro | Durante o evento | Abrigo (atividade "Verdadeiro ou falso?": frases sobre o abrigo comunitário) |
| 7 | Cuidar também é prevenir | Depois do evento | UBS (atividade "Jogo da memória": formar pares de situação e cuidado) |
| 8 | Animal perdido | Depois do evento | Abrigo de animais, depois de buscar o animal na praça e levar no colo (atividade "Caça-palavras": achar as palavras dos cuidados com os animais) |
| 9 | Primeiros socorros | Depois do evento | Hospital (atividade "Cruzadinha": escrever as palavras dos primeiros socorros a partir das dicas) |
| 10 | Conhecimento que protege | Depois do evento | Escola (atividade "Seguro ou perigoso?": separar atitudes em colunas) |

A ordem é a do roteiro do `Tabuleiro Digital.docx`: uma cena puxa a outra (saindo da rádio, o poste caído; a Defesa Civil manda procurar o abrigo; no abrigo, uma pessoa precisa ir à UBS; saindo da UBS, o animal perdido; a Escola fecha o jogo, depois da enchente). Os `id` das missões não mudaram com a ordem (por isso `m03-abrigo` é a 6ª).

Todos os peões começam na porta de casa, então o Jogador 1 faz a visita da Casa logo na primeira vez, sem jogar o dado. Cada visita segue esta ordem: a carta do local (o que aquele lugar faz pela cidade, com o endereço), o banner da missão (hoje, todas as 10 têm; em algumas, com o texto que explica o lugar ao lado da imagem), a conversa com o personagem (com o rosto dele desenhado ao lado da fala, que dá um pulinho a cada fala), a pergunta ou a atividade e o pin.

**A missão dos Bombeiros não é no quartel.** Ela leva ao **local do acidente**, na Avenida dos Ipês, na esquina da praça, ao lado da árvore, perto da Rádio Comunitária, onde um poste caiu em cima de um carro vermelho que saía da rádio (o carro e o poste caído só aparecem enquanto a missão está em andamento; fora dela, o mesmo poste fica em pé na beira da praça, igual aos postes das outras ruas). O carro tem a cabine de vidro, com uma pessoa calma no banco do motorista que acena, o pisca-alerta ligado e os fios do poste caídos no chão (combina com o "fico longe dos fios" da ligação). Sem fogo e sem machucado. Lá a atividade vem **antes** da conversa: primeiro o aluno liga para o 193 e diz o endereço, que aparece na explicação antes do celular e também no nome escrito no chão da rua e na placa com o número do lugar; depois um caminhão dos bombeiros chega pela avenida e estaciona ao lado, o bombeiro Paulo desce, e aí vem a conversa ("Chegamos!"). Com movimento reduzido, o caminhão já aparece parado.

**A cidade tem moradores.** Na chuva, eles andam de guarda-chuva pelas ruas, de um prédio a outro, entram pela porta e saem depois. No "Durante o evento", desviam das ruas alagadas, e alguns vão para o Abrigo e ficam lá até a chuva passar. São 8 no computador e 4 no celular (`PEDESTRIANS`, em [`src/config.ts`](src/config.ts)). Não seguram o toque, não bloqueiam os peões e não entram no save. Com movimento reduzido, ficam parados nas calçadas. O peão de cada jogador também usa capuz e guarda-chuva na cor dele, e os dois fecham quando a chuva para, no "Depois".

### Ruas e endereços

Toda rua da cidade tem nome, de bicho ou planta do Rio Grande do Sul (`content/ruas.json`), escrito no asfalto ao longo da própria rua, como num mapa (nas ruas compridas, o nome se repete). Cada lugar tem número, calculado pela posição na rua: começa em 101 (lado esquerdo, ímpar) e 102 (lado direito, par) numa ponta e sobe de 20 em 20. Assim nenhum endereço tem 190, 192 ou 193, os telefones de emergência. A carta de cada instituição mostra o endereço dela (ex.: "Endereço: Avenida dos Ipês, 461").

### Clima em cada eixo

| Eixo | Na cidade |
|---|---|
| Alerta | Céu nublado, chuva fraca |
| Preparação | Chuva moderada, o rio sobe um pouco |
| Durante o evento | Chuva forte, o rio transborda (a água fica barrenta) e alaga a parte baixa da cidade (a beira-rio, onde fica a casa do jogador, a baixada no meio da rua principal, a ponte e o outro lado do rio) |
| Depois do evento | A chuva para, o céu clareia e a água baixa: as ruas da parte baixa voltam a ficar secas |

Ao passar para um novo eixo, o clima muda aos poucos atrás do cartão do eixo. Na chegada do "Depois do evento", a chuva passa à vista, antes do cartão: o dado some, a câmera desliza até a ponte, a chuva para, o céu clareia e o sol volta, e a água baixa (a ponte e as ruas da beira-rio aparecem). Leva uns 10 segundos, com a frase "A chuva está passando…" e um botão **Pular** no pé da tela; o tempo de cada parte fica em `CLIMATE.clearing`. Em "Durante o evento", as ruas alagadas não aparecem entre as casas destacadas pelo dado: o caminho tem que ser pela parte alta. Tocar numa rua alagada mostra um aviso. Quem estiver numa rua que alagou vai para a rua seca mais perto.

O céu atrás da cidade é um degradê feito com a cor do céu de cada eixo. O sol faz sombra de prédios, casas e árvores; como a cidade não se mexe e o sol não anda, a sombra é desenhada uma vez só e não pesa na máquina fraca (os peões e o dado têm uma sombra redonda própria). A água do rio tem ondinhas que correm devagar, e uma seta na cor do jogador flutua em cima do peão da vez.

Para quem pediu menos animação no sistema (`prefers-reduced-motion`), a chuva é mais calma, o clima muda na hora (sem a cena da chuva passando), as ondinhas do rio e a seta do peão ficam paradas, o guarda-chuva abre e fecha na hora, os moradores ficam parados nas calçadas, o pisca-alerta e as luzes do caminhão ficam acesos sem piscar, a pessoa no carro fica com a mão levantada, o caminhão dos bombeiros já aparece parado, os pins aparecem sem animação, o cartão do pin, o painel de pins e a tela final não têm confete, fogos nem movimento (o placar já mostra o número final e o caminho aparece inteiro) e a cena da tela inicial fica parada. No celular, o confete cai pela metade. No celular, a chuva tem menos gotas, para não pesar. As cores, a luz, o nível e a cor da água e a quantidade de chuva de cada eixo ficam em [`src/config.ts`](src/config.ts) (`CLIMATE` e `RAIN`); o degradê do céu em `RENDER`, a sombra em `SHADOW` e as ondinhas em `WATER`.

### Som

Todo o som é gerado por código (Web Audio API), sem nenhum arquivo de áudio:

- **Música de fundo:** uma melodia alegre e calma em loop (16 compassos, em dó maior), com baixo e acordes curtos, tocando baixinho o jogo todo. Na fanfarra da tela final, ela abaixa por alguns segundos.
- **Chuva:** uma chuvinha baixa e abafada ao fundo enquanto chove, no mesmo volume em qualquer eixo; some quando a chuva para.
- **Pin conquistado:** quatro notas subindo.
- **Tela final:** uma fanfarra ao abrir, uma nota mais aguda a cada pin carimbado no caminho e o som do pin na chegada (e ao tocar na medalha).
- **Dado:** batidinhas ao jogar e quando ele para no chão.
- **Acerto:** duas notas curtas quando a pergunta ou a atividade fica certa. Errar não tem som, para não soar como castigo.

O som começa **ligado**, mas só toca depois do primeiro clique, toque ou tecla (regra dos navegadores). Para ligar ou desligar: o botão de som no alto da tela (ao lado dos pins e da pausa), a tecla `M`, ou o botão **Som** na tela inicial e no menu de pausa. A escolha fica guardada no navegador, à parte do progresso: "Começar de novo" não muda o som. Com a aba escondida, o som para.

No iPhone, a chave de silencioso do aparelho também corta o som do jogo. Os volumes (geral, chuva, efeitos e música) e o andamento da música ficam em [`src/config.ts`](src/config.ts) (`AUDIO`). As notas da música ficam em [`src/audio/sound.ts`](src/audio/sound.ts).

### Progresso salvo

O jogo salva sozinho, a cada vez: quem está jogando, de quem é a vez, onde está cada peão, a missão de cada jogador, os pins com quem buscou e os acertos de primeira. Ao recarregar a página, **Continuar** volta exatamente de onde parou (cada jogador vê de novo o cartão da sua missão, como lembrete). O formato é a versão 3 (chave `resilire-game:progresso:v3`), que chegou com o roteiro novo das missões; a partida salva por uma versão antiga do jogo (`v1`, de um jogador só, ou `v2`, com as missões de antes) é ignorada e começa do zero, e a escolha do som continua. Se o navegador bloquear o armazenamento (acontece dentro de iframe em alguns navegadores), o jogo funciona normalmente, mas o progresso some ao recarregar (a tela inicial avisa). Para recomeçar, use "Começar de novo" no menu de pausa ou "Novo jogo" na tela inicial.

Os nomes da última equipe ficam guardados à parte, só neste navegador, e voltam preenchidos na partida seguinte. Nada sai do aparelho.

## Como gerar o build

```bash
npm run build     # confere os tipos e gera a pasta dist/
npm run preview   # serve o dist/ localmente para testar
```

A pasta `dist/` é um site estático completo. Ela usa caminhos relativos, então funciona em qualquer subpasta da hospedagem.

> O `dist/index.html` **não abre com dois cliques** no arquivo. O navegador bloqueia scripts carregados direto do disco. Use `npm run preview` ou envie para um servidor.

Outros comandos:

```bash
npm run typecheck   # só confere os tipos do TypeScript
```

## Como incorporar em uma página (iframe)

1. Rode `npm run build`.
2. Envie **todo o conteúdo** da pasta `dist/` para uma pasta da hospedagem, por exemplo `https://seusite.com.br/jogos/resilire/` (por FTP ou pelo gerenciador de arquivos da hospedagem — não pela biblioteca de mídia do WordPress).
3. No WordPress, adicione um bloco **HTML personalizado** com:

```html
<iframe
  src="https://seusite.com.br/jogos/resilire/"
  title="Resilire — Cidade Resiliente"
  style="width: 100%; aspect-ratio: 16 / 9; min-height: 420px; border: 0;"
  allow="fullscreen"
  loading="lazy"
></iframe>
```

O jogo se ajusta sozinho ao tamanho do iframe. A roda do mouse não rola a página do site: sobre a cidade ela dá zoom; sobre os menus e as janelas, rola só o texto da janela, quando ele é comprido.

## Antes de publicar: testes com aparelho de verdade

Os testes automáticos já passaram, no Chrome e no Firefox, num computador:
- as 10 paradas do começo ao fim, com 1, 2, 3 e 4 jogadores, jogando o dado;
- todas as atividades só com toque (sem arrastar) e só com teclado, a 360px;
- o jogo dentro de um iframe de outro site;
- o jogo sem `localStorage`;
- nenhum erro no console.

O que só dá para conferir com aparelho e pessoas de verdade:

| O quê | Como conferir | O que esperar |
|---|---|---|
| Celular (Android e iPhone) | Abrir o jogo no navegador do celular, na vertical, e fazer algumas visitas | Tudo cabe na tela sem rolar para o lado. Cada atividade se faz só tocando. As letras do caça-palavras (cerca de 35px a 360px de largura) dão para tocar sem errar. Na cruzadinha, com o teclado da tela aberto, a dica e o campo de escrever continuam à vista |
| Chromebook da escola | Jogar no Chrome do Chromebook, com e sem a tela de toque | A cidade não trava, nem com a chuva forte de "Durante o evento" (meta: no mínimo 30 fps) |
| Computador fraco do laboratório | O mesmo do Chromebook | O mesmo do Chromebook |
| Leitor de tela | NVDA (Windows), TalkBack (Android) ou ChromeVox (Chromebook): fazer uma visita inteira | Lê a carta, as falas, cada botão e o resultado de cada atividade |
| Dentro do WordPress | Incorporar como em [Como incorporar](#como-incorporar-em-uma-página-iframe), na página real | O jogo abre e salva o progresso (ou avisa que não salva). A roda do mouse sobre a cidade dá zoom, e a página do site não rola nem sobre a cidade nem sobre os menus |
| Partida com 4 alunos | Cronometrar uma partida de 4 alunos, do começo à tela final | Meta do plano: de 15 a 25 minutos |

**Estimativa do tempo da partida:**
- Na partida automática com 4 jogadores, foram 69 jogadas de dado e 10 visitas.
- Contando uns 7 segundos por jogada (jogar, escolher a casa e andar) e de 1,5 a 2,5 minutos por visita (carta, conversa e atividade), a partida fica entre **23 e 33 minutos**.
- Isso pode passar da meta. A medição com alunos decide se é preciso encurtar alguma coisa.

## Como editar o conteúdo

Todo o texto educativo fica em arquivos JSON na pasta [`content/`](content/), junto com o texto dos créditos. Dá para editar sem programar, com qualquer editor de texto.

**Depois de editar, rode `npm run build`** (o conteúdo vai junto no build). Se algo estiver errado, o build ou o jogo avisa em português qual arquivo e qual item corrigir.

### Regras gerais

- **JSON é exigente:** textos entre aspas duplas `"…"`, vírgula entre os itens e **sem vírgula depois do último**. Para usar aspas dentro de um texto, prefira as aspas curvas “assim”.
- Cada item tem um **`id`** (ex.: `"m02-mochila"`). Os arquivos se ligam pelo `id`, nunca pelo texto. Pode mudar os textos à vontade; mudar um `id` exige mudar também onde ele é usado.
- **`todoValidar`** (opcional, em qualquer item): anota o que ainda precisa ser confirmado com a Defesa Civil. Não aparece no jogo. Apague o campo quando a informação for validada.
- JSON não aceita comentários (`//`); por isso as pendências ficam no `todoValidar`.

### `institutions.json` — instituições e personagens

Uma lista com as 10 instituições do mapa (os `id` são fixos: `defesa-civil`, `bombeiros`, `escola`, `ubs`, `abrigo`, `radio`, `mercado`, `hospital`, `abrigo-animais`, `casa`). O CRAS saiu do jogo na Parte 3.

| Campo | O que é |
|---|---|
| `id` | Id fixo da instituição (não mudar) |
| `nome` | Nome que aparece no jogo (ex.: `"Defesa Civil"`) |
| `nomeComPreposicao` | O nome com "na/no/em", para frases como "Você está **na Defesa Civil**" |
| `personagem.nome` | Nome de quem conversa com o jogador. O rosto dele é desenhado no código ([`src/ui/avatars.ts`](src/ui/avatars.ts)), ligado pelo `id` da instituição: trocar o nome não muda o desenho |
| `personagem.funcao` | Função, que aparece embaixo do nome (ex.: `"agente da Defesa Civil"`) |
| `carta` | Texto curto sobre o que o lugar faz. Aparece numa carta, com o ícone e a cor da instituição, no começo de cada visita, antes da conversa |

A cor, o ícone e o formato do prédio ficam no código ([`src/world/institutions.ts`](src/world/institutions.ts)).

### `missions.json` — eixos e missões

Tem duas listas:

- **`eixos`**: os quatro eixos, **sempre nesta ordem e com estes `id`**: `alerta`, `preparacao`, `durante`, `depois`. Cada um tem `nome` e `descricao` (o texto do cartão que aparece quando o jogo passa para aquele eixo).
- **`missoes`**: as missões, **na ordem em que são entregues aos jogadores**. As missões de um eixo vêm todas antes das do próximo. Com 1 jogador, é a ordem em que elas são feitas; com 2 ou mais, dentro de um eixo elas podem terminar em qualquer ordem.

| Campo da missão | O que é |
|---|---|
| `id` | Id da missão |
| `eixo` | `alerta`, `preparacao`, `durante` ou `depois` |
| `titulo` | Título da missão |
| `descricao` | O que o jogador precisa fazer (aparece no cartão da missão) |
| `instituicao` | `id` da instituição de destino (de `institutions.json`) |
| `dialogo` | `id` do diálogo (de `dialogues.json`) |
| `pergunta` | `id` da pergunta (de `questions.json`) |
| `atividade` | No lugar da `pergunta`: `id` da atividade (de `atividades.json`), por exemplo `"a02-mochila"`. Cada missão tem **ou** `pergunta` **ou** `atividade`, nunca as duas. (Este campo se chamava `minijogo`, com o valor `"kit"`.) |
| `aprendizado` | Um tópico curto com o que foi aprendido, para o resumo da tela final |
| `banner` | Opcional. Uma imagem que aparece na visita logo depois da carta do local, antes da conversa. Veja "Banners" logo abaixo |
| `local` | Opcional. Faz a missão acontecer num lugar do mapa que não é a instituição (hoje, só o `acidente`). Tem `id` (o lugar no mapa), `nome` (aparece em "Destino:") e `nomeComPreposicao` (ex.: `"no local do acidente"`). A carta, o personagem e o pin continuam sendo da `instituicao`. Com `local` e `atividade`, a atividade vem antes da conversa |
| `acompanhante` | Opcional. Alguém que vai junto com o peão até o lugar da missão: `"pessoa"` ou `"animal"`. **`"pessoa"`** (usado na UBS, `m08`: a pessoa do abrigo que não está bem) aparece ao lado do peão de quem recebe a missão, anda pelo mesmo caminho, um pouco atrás, fica ao lado de quem faz a visita (em equipe, pode ser outro jogador) e some quando sai o pin. **`"animal"`** (usado no abrigo de animais, `m09`: um cachorrinho sem coleira, porque está sem identificação) espera no lugar do `buscarEm`, que é obrigatório com ele. Não fala nada |
| `buscarEm` | Só com `"acompanhante": "animal"`. Onde o animal espera antes de a missão levar até a instituição. Tem `id` (a casa no mapa: hoje só `praca`, a letra `a` do mapa), `nome` (aparece em "Destino:" até ele ser buscado), `nomeComPreposicao` (ex.: `"na praça"`) e `aviso` (aparece no rodapé quando o peão para na casa e pega o animal no colo). Até ele ser buscado, a seta, a casa amarela e o "Ir rumo ao objetivo" apontam para essa casa, e a porta da instituição não abre a visita. Em equipe, qualquer peão pode buscar; na porta, o animal fica no colo de quem faz a visita. Isso não entra no save: se a página for recarregada, o animal volta a esperar no lugar |

**Atenção no eixo `durante`:** a parte baixa da cidade fica alagada, então as missões desse eixo precisam ir para instituições da parte alta. Hoje, a Casa e a Loja ficam na parte alagada. Se uma missão de `durante` apontar para uma delas, o jogo avisa qual missão corrigir. No eixo `depois` a água baixa, e a cidade toda volta a ficar seca.

#### Banners

Uma missão pode ter um **banner**: uma imagem (cartaz, infográfico, quadrinho) que aparece numa tela própria logo depois da carta do local (ao tocar em **Continuar**), antes da conversa. A tela mostra a imagem inteira, sobre o jogo escurecido, e o botão **Continuar** embaixo (o `titulo` não aparece escrito: é o nome da tela para leitor de tela). Hoje todas as 10 missões têm banner.

O banner pode ter também um **texto** que explica o lugar (campo `texto`, opcional). Ele aparece escrito numa caixa ao lado da imagem (no celular, embaixo dela), com rolagem se for comprido. Hoje têm texto a Rádio (`m07`), a Defesa Civil (`m05`), o Abrigo (`m03`), a UBS (`m08`), o Abrigo de animais (`m09`) e o Hospital (`m10`).

```json
"banner": {
  "arquivo": "m07-radio.jpg",
  "titulo": "Rádio comunitária no ar",
  "descricao": "O que a imagem mostra e tudo o que está escrito nela.",
  "texto": {
    "paragrafos": ["Primeiro parágrafo.", "Segundo parágrafo."],
    "listaTitulo": "Qual é a função da estação durante a emergência?",
    "lista": [
      { "rotulo": "Boletins oficiais", "texto": "Os radialistas transmitem alertas..." }
    ],
    "fecho": "“Uma frase para fechar.”"
  }
}
```

| Campo do banner | O que é |
|---|---|
| `arquivo` | Nome do arquivo da imagem, que fica na pasta [`content/banners/`](content/banners/) (`.jpg`, `.jpeg`, `.png` ou `.webp`). Se o arquivo não estiver lá, o jogo avisa ao abrir |
| `titulo` | O nome da tela, lido pelo leitor de tela (não aparece escrito: o título já está na imagem) |
| `descricao` | O texto lido pelo leitor de tela no lugar da imagem: o que ela mostra e tudo o que está escrito nela. Também aparece no lugar da imagem se ela não carregar |
| `texto` | Opcional. O texto que explica o lugar, escrito ao lado da imagem, nesta ordem: `paragrafos` (obrigatório, um ou mais), `listaTitulo` (opcional, só com `lista`), `lista` (opcional: cada item tem `rotulo`, que aparece em negrito seguido de dois-pontos, e `texto`) e `fecho` (opcional, uma frase final em itálico) |

- **Para trocar um banner**, ponha a imagem nova em `content/banners/`, ajuste `arquivo`, `titulo` e `descricao`, e rode `npm run build`.
- **Prefira JPEG**, com até uns 500 KB e cerca de 1500 pixels de largura: a imagem só carrega quando a visita abre, mas pesa no celular e na rede da escola. Os banners de hoje foram convertidos dos PNGs originais (que ficam na raiz do projeto) para JPEG com qualidade 82.
- **O que está escrito na imagem e no `texto` também é conteúdo de segurança** e precisa da mesma validação da Defesa Civil que o resto do texto. Anote no `todoValidar` da missão o que falta confirmar.

### `dialogues.json` — falas dos personagens

Uma lista de diálogos, cada um com `id` e `falas`: uma lista de frases, mostradas uma de cada vez, na ordem. Quem fala é o personagem da instituição da missão.

### `questions.json` — perguntas

| Campo | O que é |
|---|---|
| `id` | Id da pergunta |
| `tipo` | `multipla-escolha` (aparece como "Pergunta") ou `acao` (aparece como "O que você faz agora?") |
| `enunciado` | A pergunta ou a situação |
| `alternativas` | De 2 a 4 alternativas, cada uma com `texto` e `explicacao` |
| `correta` | **O número da alternativa certa, contando a partir de 0** (a primeira é `0`, a segunda é `1`…) |

A `explicacao` da alternativa certa aparece quando o jogador acerta; a das erradas explica por que aquela não era a melhor escolha, e o jogador tenta de novo. **As alternativas aparecem embaralhadas no jogo**, então a ordem no arquivo não importa para o jogador.

### `atividades.json` — atividades das missões

Uma lista de atividades. Uma missão com `atividade` no lugar da `pergunta` abre uma delas depois do diálogo.

| Campo | O que é |
|---|---|
| `id` | Id da atividade (ex.: `"a02-mochila"`) |
| `tipo` | Qual atividade é: `mochila`, `ordenar`, `classificar`, `historia`, `chamada`, `cena`, `mensagens`, `memoria`, `caca-palavras`, `cruzadinha`, `ligar` ou `mapa-casa` |
| `titulo`, `instrucao` | O título e a instrução que aparecem no alto da tela (menos na `mochila`) |

Os outros campos dependem do tipo. Em todos, errar não reprova: o jogo mostra a explicação e deixa tentar de novo, e conta como acerto de primeira quando a primeira conferida já está certa.

**`mochila`** — só tem `id` e `tipo`. O título, a instrução e os itens ficam em `kit-items.json` (veja abaixo), para o mesmo texto não ficar em dois lugares.

```json
{
  "id": "a02-mochila",
  "tipo": "mochila"
}
```

**`ordenar`** — pôr passos em ordem. Os passos aparecem embaralhados e o aluno toca neles na ordem certa. Ao conferir, cada passo fora do lugar mostra a sua `explicacao` (se estiver tudo certo, aparecem todas).

| Campo | O que é |
|---|---|
| `passos` | De 3 a 8 passos, cada um com `texto` e `explicacao`. **A ordem no arquivo é a ordem certa**: o jogo embaralha na hora de mostrar |

```json
{
  "id": "a01-plano-familia",
  "tipo": "ordenar",
  "titulo": "Plano da família",
  "instrucao": "Toque nos passos na ordem certa.",
  "passos": [
    { "texto": "Primeiro passo", "explicacao": "Por que ele vem primeiro." },
    { "texto": "Segundo passo", "explicacao": "Por que ele vem depois." },
    { "texto": "Terceiro passo", "explicacao": "Por que ele vem por último." }
  ]
}
```

**`classificar`** — separar cartões em pastas (uma por item de `grupos`). Os cartões ficam numa mesa (no celular, num monte com só o de cima à vista) e o aluno arrasta cada um até a pasta certa. Arrastar não é obrigatório: tocar no cartão e depois na pasta faz o mesmo, e pelo teclado também. Tocar num cartão já guardado tira ele da pasta. Ao conferir, cada cartão na coluna errada mostra a sua `explicacao` e volta para a pilha.

| Campo | O que é |
|---|---|
| `grupos` | Os nomes das colunas: 2 ou 3 (ex.: `["Seguro", "Perigoso"]`) |
| `cartoes` | De 3 a 8 cartões, cada um com `texto`, `grupo` e `explicacao`. **`grupo` é o número da coluna certa, contando a partir de 0** (no exemplo, `0` = Seguro e `1` = Perigoso). Toda coluna precisa de pelo menos um cartão |

```json
{
  "id": "a04-seguro-ou-perigoso",
  "tipo": "classificar",
  "titulo": "Seguro ou perigoso?",
  "instrucao": "Toque num cartão e depois na coluna.",
  "grupos": ["Seguro", "Perigoso"],
  "cartoes": [
    {
      "texto": "Atravessar a rua alagada a pé",
      "grupo": 1,
      "explicacao": "Rua alagada não se atravessa, nem a pé, nem de carro."
    }
  ]
}
```

**`historia`** — uma história curta, com momentos de "O que você faz?" um depois do outro. Cada momento funciona como uma pergunta: as alternativas aparecem embaralhadas, e a errada mostra a sua `explicacao` e deixa tentar de novo. No fim, aparece o resumo com a resposta certa de cada momento. Conta como acerto de primeira quando todos os momentos foram acertados na primeira tentativa.

| Campo | O que é |
|---|---|
| `momentos` | De 2 a 6 momentos, na ordem da história. Cada um tem `situacao` (o que está acontecendo), `alternativas` (de 2 a 4, cada uma com `texto` e `explicacao`) e `correta` |
| `correta` | **O número da alternativa certa, contando a partir de 0**, como nas perguntas |
| `icone` | Opcional, em cada alternativa: o nome do desenho que aparece no cartão da alternativa. Sem `icone`, ou com um nome que não existe, aparece um círculo. Os desenhos ficam no código (`src/minigames/storyIcons.ts`) |

As alternativas aparecem em cartões, em duas colunas. Os nomes de `icone` que existem: `ampulheta`, `prancheta`, `vizinhos`, `movel`, `caixa`, `ficha`, `higiene`, `lupa`, `caixa-transporte`, `caminho`, `tigela`, `coleira`, `coracao`, `verdadeiro` (joinha), `falso` (polegar para baixo) e `pata`, além do `id` de qualquer item da mochila que tenha desenho (`documentos`, `comida`, `remedios`, `roupa-extra`, `agua`, `lanterna`, `radio`…). Use o mesmo estilo de desenho em todas as alternativas de um momento, para o ícone não entregar qual é a certa.

```json
{
  "id": "a03-chegada-abrigo",
  "tipo": "historia",
  "titulo": "Chegada ao abrigo",
  "instrucao": "Leia cada momento e escolha o que você faz.",
  "momentos": [
    {
      "situacao": "O que está acontecendo neste momento.",
      "alternativas": [
        { "texto": "A atitude certa", "icone": "prancheta", "explicacao": "Por que ela é a certa." },
        { "texto": "Outra atitude", "icone": "ampulheta", "explicacao": "Por que não é a melhor escolha." }
      ],
      "correta": 0
    }
  ]
}
```

**`chamada`** — uma ligação, com cara de tela de celular. Antes do celular, uma tela mostra a `instrucao` (com o endereço) e o botão "Pegar o celular". A `instrucao` aparece só nessa tela: durante a ligação, ela não fica à vista. Depois o aluno escolhe o número (`discagem`) e o atendente fala, um momento por vez, e o aluno escolhe a resposta. As falas do atendente e as respostas certas aparecem em balões, como numa conversa, que rola dentro do celular. Erro e acerto de primeira funcionam como na `historia`.

| Campo | O que é |
|---|---|
| `atendente` | Quem atende a ligação. Aparece no alto da tela e em cada fala (ex.: `"Atendente do 193"`) |
| `discagem` | A escolha do número. Tem o mesmo formato de um momento: `situacao` (a pergunta), `alternativas` (os números, cada um com `explicacao`) e `correta`. **Os números aparecem na ordem do arquivo**, como num teclado, sem embaralhar |
| `momentos` | De 2 a 6 momentos, como na `historia`. Aqui a `situacao` é o que o atendente fala, e cada alternativa é uma resposta |

```json
{
  "id": "a06-ligacao-193",
  "tipo": "chamada",
  "titulo": "Chame o socorro",
  "instrucao": "O que aconteceu e o endereço. Ligue para pedir ajuda e responda ao atendente.",
  "atendente": "Atendente do 193",
  "discagem": {
    "situacao": "Para qual número você liga?",
    "alternativas": [
      { "texto": "190", "explicacao": "De quem é este número." },
      { "texto": "193", "explicacao": "Por que este é o número certo." }
    ],
    "correta": 1
  },
  "momentos": [
    {
      "situacao": "O que o atendente fala.",
      "alternativas": [
        { "texto": "A resposta certa", "explicacao": "Por que ela ajuda." },
        { "texto": "Outra resposta", "explicacao": "Por que não ajuda." }
      ],
      "correta": 0
    }
  ]
}
```

**`cena`** — o mapa de risco. Um mapa da cidade desenhado no código, com pontos numerados para tocar (cada ponto é um botão, e uma legenda embaixo diz o nome de cada número). O aluno precisa achar todas as áreas de risco. Tocar num ponto mostra a sua `explicacao`; tocar num ponto que não é de risco mostra por que não é e faz a atividade não contar como acerto de primeira. Quando todas as áreas de risco foram achadas, aparece a `conclusao`. Hoje nenhuma missão usa este tipo: a Defesa Civil usa o `mapa-casa`, com o mapa de verdade da cidade.

| Campo | O que é |
|---|---|
| `pontos` | De 3 a 8 pontos, cada um com `id`, `nome`, `risco` e `explicacao`. **`id` diz onde o ponto fica no desenho** e precisa ser um destes: `beira-rio`, `encosta`, `baixada`, `casa`, `parte-alta`, `abrigo`. `risco` é `true` (é área de risco: precisa ser achado) ou `false` (não é). Pelo menos um ponto precisa ter `risco: true` |
| `conclusao` | O texto do fim, quando todas as áreas de risco foram achadas |

O desenho do mapa e a posição dos pontos ficam no código (`src/minigames/spotScenes.ts`). Para mudar o nome ou o texto de um ponto, ou dizer se ele é de risco, basta mudar este arquivo; para pôr um ponto num lugar novo do mapa, é preciso mexer no código.

```json
{
  "id": "a05-mapa-risco",
  "tipo": "cena",
  "titulo": "Mapa de risco",
  "instrucao": "Toque nos pontos do mapa e ache todas as áreas de risco.",
  "pontos": [
    { "id": "beira-rio", "nome": "Beira do rio", "risco": true, "explicacao": "Por que é área de risco." },
    { "id": "parte-alta", "nome": "Parte alta", "risco": false, "explicacao": "Por que não é área de risco." }
  ],
  "conclusao": "O que o aluno descobriu e o que fazer agora."
}
```

**`mensagens`** — confiável ou boato. As mensagens chegam uma por vez, num celular, com quem mandou. Para cada uma, o aluno escolhe um dos dois botões. Errar mostra a `explicacao` e deixa tentar de novo; acertar também mostra a `explicacao` e marca a resposta certa embaixo da mensagem. Conta como acerto de primeira quando todas foram acertadas na primeira tentativa.

| Campo | O que é |
|---|---|
| `respostas` | O texto dos dois botões: `confiar` (ex.: `"Pode confiar"`) e `conferir` (ex.: `"Conferir antes de repassar"`) |
| `mensagens` | De 3 a 8 mensagens, na ordem em que chegam. Cada uma tem `de` (quem mandou), `texto`, `confiavel` e `explicacao`. `confiavel` é `true` (a resposta certa é `confiar`) ou `false` (a resposta certa é `conferir`) |

```json
{
  "id": "a07-confiavel-ou-boato",
  "tipo": "mensagens",
  "titulo": "Confiável ou boato?",
  "instrucao": "Para cada mensagem, escolha: dá para confiar ou é melhor conferir antes de repassar?",
  "respostas": {
    "confiar": "Pode confiar",
    "conferir": "Conferir antes de repassar"
  },
  "mensagens": [
    {
      "de": "Quem mandou",
      "texto": "O que a mensagem diz.",
      "confiavel": false,
      "explicacao": "Por que é melhor conferir antes."
    }
  ]
}
```

**`memoria`** — jogo da memória. As cartas aparecem embaralhadas e viradas para cima por 1 segundo, para dar uma olhada, e depois viram para baixo. A grade sempre fecha sem sobrar carta sozinha na última linha. Virada para cima, cada carta mostra o desenho do par (`icone`) grande, no centro, e as duas cartas do par têm a mesma cor, diferente da dos outros pares; cada par tem uma carta de situação e uma de cuidado. Duas cartas que formam par ficam viradas e mostram a `explicacao`. Duas que não formam par ficam viradas até o próximo toque (nada vira sozinho depois de um tempo). Sem cronômetro, e conta sempre como acerto de primeira: virar a carta errada faz parte do jogo.

| Campo | O que é |
|---|---|
| `pares` | De 4 a 6 pares, cada um com `situacao` (o texto de uma carta), `cuidado` (o texto da outra carta) e `explicacao` (aparece quando o par é achado). Textos curtos cabem melhor nas cartas |
| `icone` | Opcional, em cada par: o nome do desenho que aparece nas duas cartas do par quando estão viradas para cima, para ajudar a achar quem combina. Use um desenho diferente em cada par. Os nomes são os mesmos do `icone` da `historia` (`src/minigames/storyIcons.ts`). Sem `icone`, a carta fica sem desenho |

```json
{
  "id": "a08-memoria-saude",
  "tipo": "memoria",
  "titulo": "Jogo da memória",
  "instrucao": "Vire as cartas e forme os pares: cada situação tem um cuidado.",
  "pares": [
    {
      "situacao": "Uma situação",
      "cuidado": "O cuidado certo para ela",
      "icone": "higiene",
      "explicacao": "Por que esse é o cuidado certo."
    }
  ]
}
```

**`caca-palavras`** — caça-palavras. O jogo monta a grade sozinho, com as palavras só na horizontal e na vertical, na ordem de leitura (sem diagonal e sem escrita de trás para frente), e preenche o resto com letras sorteadas. O aluno toca na primeira e na última letra de cada palavra. A lista fica à vista e vai sendo riscada, e cada palavra achada mostra a sua `explicacao`. Conta sempre como acerto de primeira: tocar na letra errada faz parte do jogo.

| Campo | O que é |
|---|---|
| `palavras` | De 3 a 10 palavras, cada uma com `palavra` e `explicacao`. **Escreva a palavra certo, com acento e hífen**: a lista mostra assim, e a grade usa a mesma palavra sem acento e sem hífen (Ç vira C, Ã vira A, BEM-ESTAR vira BEMESTAR). Cada palavra tem de 3 a 12 letras, só letras e hífen (sem espaço ou número), e não pode estar dentro de outra da lista |

O formato da grade depende da tela, na hora em que a atividade abre:

- **Celular (até 640px de largura):** 8 colunas (para cada letra ter uns 35px a 360px) e pelo menos 8 linhas; uma palavra com mais de 8 letras fica na vertical, e a grade cresce até 12 linhas. A lista fica em cima da grade, e a tela rola.
- **Tela larga (computador, Chromebook, tablet deitado):** a grade é quadrada, com o lado do tamanho da maior palavra (no mínimo 8, até 12). A lista fica à esquerda e a grade à direita, e a grade encolhe com a altura da tela para tudo caber sem rolar.

Se as palavras não couberem num dos dois formatos, o jogo avisa ao abrir.

```json
{
  "id": "a10-caca-palavras",
  "tipo": "caca-palavras",
  "titulo": "Caça-palavras",
  "instrucao": "Toque na primeira e na última letra de cada palavra.",
  "palavras": [
    { "palavra": "SOCORRO", "explicacao": "O que esta palavra quer dizer aqui." },
    { "palavra": "PROTEÇÃO", "explicacao": "O que esta palavra quer dizer aqui." }
  ]
}
```

**`cruzadinha`** — cruzadinha. O jogo monta a grade sozinho: cada palavra cruza outra numa letra igual, uma na horizontal e a outra na vertical, e as palavras não encostam de lado. Fica a grade mais compacta, com no máximo 10 colunas, para caber no celular. A grade sai sempre igual para as mesmas palavras. Os números da grade vão na ordem de leitura, e as dicas aparecem em dois grupos, "Horizontais" e "Verticais".

O aluno toca numa dica ou numa palavra da grade, escreve a palavra num campo e toca em "Conferir" (ou aperta `Enter`). A grade se completa enquanto ele escreve, e acento, cedilha, hífen e maiúscula não contam: "imobilizacao" vale IMOBILIZAÇÃO. Em cima do campo, quadradinhos mostram as letras da palavra, e as que já estão na grade aparecem em verde, como ajuda. A palavra certa fica verde e mostra a sua `explicacao`. A palavra errada mostra uma dica para tentar de novo. Com letras a menos ou a mais, o jogo só avisa o tamanho, e isso não conta como tentativa. Embaixo do campo, o botão "Mostrar uma letra" põe nos quadradinhos, em verde, a próxima letra que falta na palavra escolhida; ele some quando falta só uma letra, para o aluno ainda escrever a palavra. Usar essa ajuda não conta como erro. Conta como acerto de primeira quando nenhuma palavra conferida estava errada.

| Campo | O que é |
|---|---|
| `palavras` | De 3 a 8 palavras, cada uma com `palavra`, `dica` (o texto da dica, que aparece na lista e em cima do campo) e `explicacao` (aparece quando o aluno acerta). **Escreva a palavra certo, com acento e hífen**: a lista mostra assim, e a grade usa a mesma palavra sem acento e sem hífen. Cada palavra tem de 3 a 12 letras, só letras e hífen (sem espaço ou número), e não pode aparecer duas vezes. **Cada palavra precisa ter uma letra igual a alguma outra da lista**, para as duas se cruzarem |

Se as palavras não se cruzarem, ou não couberem em 10 colunas, o jogo avisa ao abrir.

```json
{
  "id": "a10-cruzadinha",
  "tipo": "cruzadinha",
  "titulo": "Cruzadinha: primeiros socorros",
  "instrucao": "Toque numa palavra da grade ou numa dica, escreva a palavra e confira.",
  "palavras": [
    {
      "palavra": "SOCORRO",
      "dica": "A dica que leva à palavra.",
      "explicacao": "O que esta palavra quer dizer aqui."
    }
  ]
}
```

**`ligar`** — ligar os pontos. À esquerda ficam as situações, numeradas na ordem do arquivo (1, 2, 3...); à direita, as respostas, com letras (A, B, C...). **A ordem das letras é sorteada cada vez que a atividade abre**, então o 1 não liga sempre no A. O aluno arrasta de um card até o do outro lado (com o dedo ou o mouse; uma linha tracejada segue o arraste e o card de destino fica destacado), ou toca num número e depois na letra (ou o contrário). Arrastar nunca é obrigatório: o toque e o teclado fazem tudo. No celular, o dedo em cima de um card arrasta e não rola a tela; para rolar, desliza-se fora dos cards, e durante o arraste a tela rola sozinha perto da borda de cima ou de baixo. Ligados, uma linha liga os dois, e o número também mostra a letra escrita ("→ B"). Cada letra liga com um número só, e tocar de novo num ponto já ligado troca a ligação. Ao conferir, cada ligação errada mostra a `explicacao` do seu número e é desfeita; as certas ficam.

| Campo | O que é |
|---|---|
| `pares` | De 3 a 6 pares, cada um com `situacao` (o número), `resposta` (a letra) e `explicacao`. **Cada par já vem ligado certo no arquivo**: o jogo sorteia as letras na hora de mostrar. Duas respostas não podem ser iguais |

```json
{
  "id": "a07-confiavel-ou-boato",
  "tipo": "ligar",
  "titulo": "Relacione o chamado certo",
  "instrucao": "Ligue cada acontecimento ao canal certo.",
  "pares": [
    {
      "situacao": "Alguém está machucado ou com urgência de saúde.",
      "resposta": "192 – SAMU",
      "explicacao": "O SAMU, no 192, atende quem está machucado ou com urgência de saúde."
    }
  ]
}
```

**`mapa-casa`** — onde fica a sua casa? O mapa da cidade do jogo visto de cima (o mesmo por onde os peões andam), com as áreas de risco listradas e seis casas numeradas, uma em cada parte da cidade. Cada casa é um botão, e uma legenda embaixo diz o nome de cada número (a rua mais perto). O aluno toca na casa dele. Casa errada mostra que não é a dele e em que área ela fica (ou o `foraDeRisco`), e deixa tentar de novo; conta como acerto de primeira quando a primeira casa tocada já é a certa. Achando a casa, aparece a área onde ela fica e, depois, a `conclusao`, com a explicação de cada área.

| Campo | O que é |
|---|---|
| `areas` | As áreas de risco do mapa, cada uma com `id`, `nome` e `explicacao`. **Precisa ter as duas, uma vez cada:** `alagamento` (a parte baixa da cidade, a que a água cobre no eixo "Durante") e `deslizamento` (o morro). O `nome` aparece na legenda do mapa; a `explicacao`, quando o aluno toca numa casa dessa área |
| `foraDeRisco` | A explicação de uma casa que fica fora das áreas de risco |
| `conclusao` | O texto do fim, quando a casa foi achada |

O desenho sai do mapa da cidade ([`src/world/layout.ts`](src/world/layout.ts)): mudar o mapa muda o desenho sozinho. Que parte do mapa cada área marca, e quais casas aparecem para escolher, fica no código ([`src/minigames/homeMapScene.ts`](src/minigames/homeMapScene.ts)); a casa certa é sempre a casa do jogador. Para mudar o nome ou o texto de uma área, basta mudar este arquivo.

```json
{
  "id": "a05-casa-no-mapa",
  "tipo": "mapa-casa",
  "titulo": "Onde fica a sua casa?",
  "instrucao": "Ache a sua casa no mapa e toque no número dela.",
  "areas": [
    { "id": "alagamento", "nome": "Área de alagamento", "explicacao": "Por que é área de risco." },
    { "id": "deslizamento", "nome": "Área de deslizamento", "explicacao": "Por que é área de risco." }
  ],
  "foraDeRisco": "O que dizer de uma casa fora das áreas de risco.",
  "conclusao": "Onde a casa fica e o que fazer agora."
}
```

### `kit-items.json` — atividade da mochila de emergência (tipo `mochila`)

O jogador toca nos itens da prateleira (ou arrasta até a mochila desenhada, que fica presa no alto da janela enquanto a prateleira rola) para colocar ou tirar da mochila. A mochila tem espaço exato para **todos os itens com `"levar": true`, e só eles**: cada item que não é prioridade ocupa o lugar de um útil. Ao fechar a mochila, o jogo mostra o que faltou, o que não precisava levar e o que ficou bom, com a `explicacao` de cada item. Se não estiver tudo certo, o jogador arruma de novo; conta como acerto de primeira quando a primeira mochila fechada já está certa.

Tem duas partes:

- **`mochila`**: o `titulo` e a `instrucao` que aparecem no alto da tela da atividade.
- **`itens`**: a lista de itens. Aparecem embaralhados na prateleira, com os itens que não são prioridade espalhados entre os úteis (nunca os úteis todos juntos). Quanto mais itens com `"levar": false`, mais difícil a atividade.

| Campo do item | O que é |
|---|---|
| `id` | Id do item. Também escolhe o desenho (veja abaixo) |
| `nome` | Nome que aparece no jogo |
| `espaco` | Quanto ocupa na mochila: um número inteiro, de `1` para cima |
| `levar` | `true` = é útil e precisa ir na mochila; `false` = não é prioridade ou atrapalha |
| `explicacao` | Uma frase curta sobre o item, mostrada no resultado |

Para mudar o tamanho da mochila, mude o `espaco` dos itens úteis: o espaço total é a soma deles. Os desenhos coloridos dos itens ficam em [`src/minigames/kitIcons.ts`](src/minigames/kitIcons.ts) (`KIT_ART`), pelo `id`. Um item novo, sem desenho próprio, aparece com o desenho de uma caixa: peça a quem programa para desenhar o item lá.

### `ruas.json` — nomes das ruas

Não é conteúdo educativo, mas fica aqui para a equipe trocar os nomes sem programar. É uma lista com o `id` e o `nome` de cada rua:

```json
{ "id": "araucarias", "nome": "Rua das Araucárias" }
```

- O `id` liga o nome ao trecho de rua no mapa (`STREETS`, em [`src/world/layout.ts`](src/world/layout.ts)). Não mude o `id`, só o `nome`. Se faltar o nome de uma rua do mapa, ou sobrar um nome que não está no mapa, o jogo avisa ao abrir.
- **Atenção:** a ligação para o 193 (`a06-ligacao-193`, em `atividades.json`) pede o endereço do acidente, "Avenida dos Ipês, 502". Se mudar o nome dessa rua, mude também a instrução e a resposta certa da atividade. O jogo confere e avisa ao abrir se o endereço da resposta certa não for o que está escrito na cidade.

### `creditos.json` — tela de créditos

Não é conteúdo educativo, mas fica aqui para a equipe editar sem programar. É uma lista de seções, mostradas na ordem do arquivo, embaixo do nome do jogo:

| Campo da seção | O que é |
|---|---|
| `titulo` | Título da seção (ex.: `"Realização"`) |
| `linhas` | Uma ou mais linhas de texto, cada uma num parágrafo (ex.: nomes de pessoas ou instituições) |

Exemplo de seção:

```json
{
  "titulo": "Realização",
  "linhas": ["Nome da equipe", "Nome da escola"]
}
```

As seções que estão com "A definir" têm um `todoValidar` dizendo o que falta preencher.

O nome do jogo fica em [`src/config.ts`](src/config.ts) (`GAME_NAME`). Ele aparece na aba do navegador, na tela inicial e nos créditos.

O link do formulário de avaliação também fica em [`src/config.ts`](src/config.ts) (`FEEDBACK_FORM_URL`). Ele abre em nova aba pelo botão "Avaliar o jogo" da tela final.

## Como mexer no mapa da cidade

A cidade é fixa (não muda a cada partida), para o professor saber onde fica cada coisa. O mapa é um desenho em texto no arquivo [`src/world/layout.ts`](src/world/layout.ts), com duas grades do mesmo tamanho (30 × 30):

- **`LAYOUT_TYPES`**: o que tem em cada quadradinho. Cada letra ou símbolo tem um significado, listado no começo do arquivo: rua, casa, árvore, rio e assim por diante. Cada instituição é um retângulo de letras iguais, por exemplo `A` para o Abrigo, e precisa de exatamente um `*` encostado nele. O `*` marca a rua em frente à porta. O `X` é o local do acidente (missão dos Bombeiros), com o seu `*` também. O `a` é a casa da praça onde o animal perdido espera (campo `buscarEm`): é chão de praça como o `+`, sem porta, e aparece uma vez só.
- **`STREETS`**: os trechos retos de rua, cada um com o `id` do nome (de `content/ruas.json`), a linha ou coluna, de onde até onde, e onde o nome aparece escrito no chão (`signs`: o ponto preferido; o nome anda até 4 casas para cada lado, para onde prédios e casas menos o tapam na tela). Toda rua e ponte do mapa precisa estar em algum trecho. O número de cada lugar sai da posição na rua (regra no próprio arquivo).
- **`LAYOUT_LEVELS`**: a altura do terreno em cada quadradinho, de `0` (fundo do rio) a `9` (topo do morro). O nível `1` é a parte baixa (onde ficam a casa do jogador e a Loja), que alaga na fase "Durante o evento". A ponte fica na altura das ruas das pontas, então também alaga. Rua de nível `2` ou mais fica seca.

Regras:
- Todas as linhas precisam ter o mesmo número de caracteres.
- Só a rua (`#` e `*`), a praça (`+`) e a ponte (`=`) são caminháveis.
- Se algo estiver errado, como uma letra desconhecida ou uma instituição sem porta, o jogo mostra no console do navegador qual linha e qual coluna corrigir.

A aparência de cada instituição (cor, ícone e formato do prédio) fica em [`src/world/institutions.ts`](src/world/institutions.ts). Os nomes e personagens ficam em [`content/institutions.json`](content/institutions.json).

## Estrutura

```
index.html            página principal
content/              texto educativo e créditos (ver "Como editar o conteúdo")
  banners/           imagens dos banners das missões
  ruas.json          nomes das ruas (não é conteúdo educativo)
src/
  main.ts             liga tudo: conteúdo, cidade, câmera, personagem, missões e interface
  config.ts           nome do jogo e constantes (câmera, render, sombra, mundo, água, personagem, cores, clima e chuva)
  style.css           cores e fontes (variáveis CSS) e estilos da interface
  core/               loop, entrada (teclado/mouse/toque), câmera, renderer, save (progresso da equipe, escolha do som e última equipe)
  audio/
    sound.ts          som gerado por código: música de fundo, chuva, pin, dado, acerto, a fanfarra e as notas da tela final e o liga/desliga
  missions/
    content.ts        lê content/*.json (e os créditos) e confere as ligações por id
    missionManager.ts missões em andamento e de quem é cada uma, pins e acertos de primeira
    missionFlow.ts    o loop: missão → porta (da instituição ou do local) → carta do local → banner (se tiver) → diálogo → pergunta (ou atividade) → pin → próxima
  minigames/
    activities.ts     abre a atividade da missão (de content/atividades.json) pelo tipo
    activityPanel.ts  o que as telas das atividades dividem (janela, rodapé, aviso e resultado)
    kitMinigame.ts    atividade da mochila de emergência (prateleira, mochila, resultado)
    orderMinigame.ts  atividade "ordenar" (pôr passos em ordem)
    sortMinigame.ts   atividade "classificar" (separar cartões em colunas)
    storyMinigame.ts  atividades "historia" e "chamada" (momentos de "O que você faz?"; a ligação tem cara de celular)
    spotMinigame.ts   atividade "cena" (mapa de risco: tocar nos pontos do mapa)
    spotScenes.ts     desenho do mapa de risco e a posição de cada ponto (pelo id)
    homeMapMinigame.ts atividade "mapa-casa" (achar a sua casa no mapa da cidade, com as áreas de risco)
    homeMapScene.ts   desenho do mapa da cidade (feito de world/layout.ts), as áreas de risco e as casas para escolher
    messagesMinigame.ts atividade "mensagens" (confiável ou boato, num celular)
    memoryMinigame.ts atividade "memoria" (jogo da memória, pares de situação e cuidado)
    wordSearchMinigame.ts atividade "caca-palavras" (monta a grade e confere as palavras achadas)
    crosswordMinigame.ts atividade "cruzadinha" (monta a grade cruzando as palavras e confere o que o aluno escreve)
    matchMinigame.ts  atividade "ligar" (ligar os pontos: números e letras sorteadas, com linhas)
    kitIcons.ts       desenhos dos itens da mochila (coloridos na atividade; de uma cor só nas cenas)
    storyIcons.ts     desenhos das alternativas da "historia" (campo "icone")
  player/
    character.ts      personagem low-poly e animação de andar
    player.ts         movimento casa por casa (com pulinho), altura do chão e da ponte
    team.ts           a equipe: nomes, números e cores dos jogadores
    pawns.ts          os peões da equipe: de quem é a vez, o anel e quem fica lado a lado na mesma casa
    companion.ts      quem vai junto com o peão nas missões com "acompanhante" (a pessoa levada até a UBS)
    animal.ts         o animal perdido: espera na praça (o "buscarEm") e vai no colo do peão até o abrigo de animais
    pathfinding.ts    casas alcançáveis com o dado e caminho na grade de ruas (4 direções)
    dice.ts           dado 3D (pintas desenhadas em código) e a animação de rolar
    diceTurn.ts       a jogada do peão da vez: jogar o dado → escolher casa → andar
    reachHighlight.ts destaques azuis das casas alcançáveis
    clickToMove.ts    descobre o que foi tocado na tela (chão ou prédio)
  ui/
    diceHud.ts        botão "Jogar dado", "Ir rumo ao objetivo", avisos e de quem é a vez
    missionHud.ts     barra da missão no topo, faixa dos pins (um por missão, colorido quando ganho), botão de pins (anel e "+1"), painel de pins (álbum por eixo, com quem buscou e "Novo!") e botão de som
    dialogue.ts       caixa de diálogo e pergunta, com o rosto de quem fala
    avatars.ts        rostos dos personagens (um por instituição), desenhados em SVG
    cards.ts          cartões (missão, pin, eixo), medalha do pin, barra de progresso, banner da missão, confirmação, botão de som e janelas com foco preso
    celebration.ts    efeitos de comemoração: confete, fogos, raios, estrelinhas, número que conta e animar ao rolar
    edgeArrow.ts      seta na borda da tela apontando o destino
    titleScreen.ts    tela inicial (com o seletor de jogadores) e créditos
    titleScene.ts     cena animada ao fundo da tela inicial
    teamSetup.ts      janela "Quem vai jogar?"
    pauseMenu.ts      botão e menu de pausa
    endScreen.ts      tela final (comemoração, placar, o caminho com os pins e quem buscou, e o resumo por eixo)
    howToPlay.ts      janela "Como jogar"
  world/
    layout.ts         mapa da cidade em texto (tipos e alturas), lugares (o acidente) e trechos de rua
    cityMap.ts        lê o mapa: tiles, alturas, instituições, lugares, portas e endereços
    city.ts           monta a cidade inteira
    terrain.ts        terreno e laterais da maquete
    water.ts          água do rio (nível e cor)
    climate.ts        clima de cada eixo (céu, luzes, rio, chuva), a chuva passando e ruas alagadas
    rain.ts           chuva (riscos que acompanham a câmera)
    buildings.ts      prédios das instituições e placas com ícone
    institutions.ts   cor, ícone e formato de cada instituição
    icons.ts          desenhos dos ícones (placas 3D e interface)
    markers.ts        seta flutuante e anel na porta de cada missão em andamento
    decor.ts          casas, prédios, árvores, ponte, postes das ruas e o desenho dos lugares (o acidente, com o carro, os fios e o caminhão dos bombeiros)
    pedestrians.ts    moradores andando de um prédio a outro (só enfeite: não entram no save)
    streetSigns.ts    nome das ruas escrito no chão, placa de número e o endereço em texto
    scene.ts          céu e luzes
```
