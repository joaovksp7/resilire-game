import { openModal, screenTitle, textEl, uid, uiButton } from './cards';

// Textos da interface: como o jogo funciona e os controles.
// Não é conteúdo educativo (esse fica em content/); os nomes dos eixos vêm de content/missions.json.
const TEXT = {
  title: 'Como jogar',
  goalTitle: 'O objetivo',
  goal: 'Cumpra as missões visitando os lugares da cidade. Em cada visita, você lê uma carta sobre o que aquele lugar faz, conversa com quem trabalha lá, faz uma atividade (ou responde a uma pergunta) e ganha um pin. Junte todos os pins para completar o jogo.',
  diceTitle: 'Ande com o dado',
  dice: [
    'Jogue o dado. Ele mostra até quantos passos você pode andar.',
    'As pegadas no chão mostram até onde dá para ir. Na porta da missão, as pegadas são amarelas.',
    'Escolha uma das pegadas. Não precisa usar todos os passos.',
    'Pare na porta da instituição da missão para começar a visita.',
  ],
  cityTitle: 'A cidade muda',
  city: (eixos: string) =>
    `O jogo é dividido em eixos: ${eixos}. A cada eixo, o tempo muda: a chuva aumenta e o rio sobe, até a chuva parar e a água baixar. Ruas alagadas não ganham pegadas: o caminho é pela parte alta da cidade.`,
  groupTitle: 'Jogando em grupo',
  group: [
    'De 1 a 4 pessoas jogam no mesmo aparelho, passando a vez. Cada uma tem um peão com uma cor e um número, e o peão da vez tem um anel no chão.',
    'Uma vez é uma jogada do dado. Quando o peão chega, a vez passa para o próximo, na ordem da tela inicial.',
    'Cada jogador cuida de uma missão diferente, ao mesmo tempo. Quem termina a sua recebe a próxima livre. A barra do topo mostra a missão de quem está na vez.',
    'No fim, quando não sobra missão livre, quem fica sem missão ajuda a equipe: pode ir até a missão de um colega. Vale combinar quem vai para onde.',
    'Quem parar na porta de qualquer missão em andamento faz a visita. Todos acompanham na mesma tela e podem conversar antes de responder.',
    'Os pins são da equipe e mostram quem buscou cada um. Não tem vencedor: a equipe completa as missões junta.',
  ],
  activitiesTitle: 'As atividades',
  activities: [
    'Cada lugar tem uma atividade diferente: pôr passos em ordem, separar cartões, montar a mochila, escolher o que fazer numa história, fazer uma ligação, achar áreas de risco num mapa, conferir mensagens, ligar os pontos, jogo da memória, caça-palavras e cruzadinha.',
    'Nada precisa ser arrastado: toque no cartão e depois no lugar onde ele vai.',
    'Com o teclado: Tab para andar entre os botões e Enter para escolher. No caça-palavras, as setas andam pela grade de letras. Na cruzadinha, escreva a palavra e aperte Enter para conferir.',
    'Não tem tempo: cada um faz no seu ritmo.',
  ],
  mistakeTitle: 'Errar faz parte',
  mistake: 'Se errar numa pergunta ou atividade, você vê a explicação e tenta de novo. Não tem tempo nem penalidade.',
  computerTitle: 'No computador',
  computer: [
    'Jogar o dado: botão “Jogar dado”, Enter ou Espaço.',
    'Escolher aonde ir: clique numa das pegadas ou no prédio da missão.',
    'Mover a câmera: W, A, S, D ou as setas.',
    'Zoom: roda do mouse.',
    'Só com o teclado: depois de jogar o dado, aperte Tab até “Ir rumo ao objetivo”.',
    'Pausar: botão de pausa ou Esc.',
    'Ligar ou desligar o som: botão de som (alto-falante) ou tecla M.',
  ],
  phoneTitle: 'No celular',
  phone: [
    'Toque em “Jogar dado” e depois numa das pegadas ou no prédio da missão.',
    'Zoom: pinça com dois dedos.',
    'Pausar: botão de pausa, no alto da tela.',
    'Ligar ou desligar o som: botão de som (alto-falante), no alto da tela.',
  ],
  close: 'Fechar',
} as const;

// Textos do painel "Como jogar" da tela inicial: o mesmo da janela acima, resumido em desenhos.
type StepArt = 'dado' | 'pegadas' | 'porta' | 'visita' | 'pin';

const CARD_TEXT = {
  title: 'Como jogar',
  stepsTitle: 'Passo a passo',
  steps: [
    { art: 'dado', label: 'Jogue o dado', detail: 'Ele mostra até quantos passos você pode andar.' },
    { art: 'pegadas', label: 'Escolha uma pegada', detail: 'As pegadas no chão mostram até onde dá para ir. Não precisa usar todos os passos.' },
    { art: 'porta', label: 'Pare na porta amarela', detail: 'Na porta da missão, as pegadas são amarelas. Parando nela, começa a visita.' },
    { art: 'visita', label: 'Faça a visita', detail: 'Leia a carta do lugar, converse com quem trabalha lá e faça a atividade.' },
    { art: 'pin', label: 'Ganhe o pin', detail: 'O pin é da equipe. Depois vem a próxima missão.' },
  ] as { art: StepArt; label: string; detail: string }[],
  keysTitle: 'No computador',
  touchTitle: 'No celular e no tablet',
  or: 'ou',
  wasd: ['W', 'A', 'S', 'D'],
  arrows: ['↑', '←', '↓', '→'],
  space: 'Espaço',
  enter: 'Enter',
  tab: 'Tab',
  esc: 'Esc',
  m: 'M',
  camera: { spoken: 'W, A, S, D ou as setas:', action: 'Mover a câmera' },
  dice: { spoken: 'Espaço ou Enter:', action: 'Jogar o dado' },
  click: { spoken: 'Clique do mouse:', action: 'Escolher aonde ir' },
  wheel: { spoken: 'Roda do mouse:', action: 'Zoom' },
  tabKey: { spoken: 'Tab:', action: 'Andar pelos botões' },
  escKey: { spoken: 'Esc:', action: 'Pausar' },
  mKey: { spoken: 'M:', action: 'Som' },
  tap: { spoken: 'Um toque:', action: 'Jogar o dado e escolher aonde ir' },
  pinch: { spoken: 'Dois dedos em pinça:', action: 'Zoom' },
} as const;

// Desenhos do painel. As cores vêm das classes guia-* (style.css), com os tokens do jogo.
const svg = (viewBox: string, body: string): string =>
  `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;

/**
 * Um lugar ao alcance do dado, como no chão da cidade: o círculo claro com um par de pegadas
 * (pé esquerdo atrás, direito à frente) andando para cima e para a direita.
 */
function footStep(x: number, y: number, disc: string, feet: string): string {
  const foot = (dx: number, dy: number): string =>
    `<ellipse cx="${dx}" cy="${dy - 1.3}" rx="1.55" ry="2.25"/><ellipse cx="${dx}" cy="${dy + 2.3}" rx="1.1" ry="1.25"/>`;
  return `<circle class="${disc} guia-contorno-fino" cx="${x}" cy="${y}" r="7.6"/>
    <g class="${feet}" transform="translate(${x} ${y}) rotate(45) scale(1.4)">${foot(-1.8, 0.9)}${foot(1.8, -1.3)}</g>`;
}

const STEP_ART: Record<StepArt, string> = {
  // O dado do botão "Jogar dado", um pouco inclinado.
  dado: svg(
    '0 0 48 48',
    `<g transform="rotate(-10 24 24)">
      <rect class="guia-branco guia-contorno" x="9" y="9" width="30" height="30" rx="7"/>
      <circle class="guia-escuro" cx="17" cy="17" r="2.6"/><circle class="guia-escuro" cx="31" cy="17" r="2.6"/>
      <circle class="guia-escuro" cx="24" cy="24" r="2.6"/>
      <circle class="guia-escuro" cx="17" cy="31" r="2.6"/><circle class="guia-escuro" cx="31" cy="31" r="2.6"/>
    </g>`,
  ),
  // O peão e um rastro de pegadas no chão, como na cidade; as da porta da missão em amarelo.
  pegadas: svg(
    '0 0 48 48',
    `${footStep(19.5, 31.5, 'guia-alcance', 'guia-pegada')}${footStep(30.5, 20.5, 'guia-alcance', 'guia-pegada')}${footStep(40, 9, 'guia-destaque', 'guia-pegada-porta')}
      <circle class="guia-peao guia-contorno-fino" cx="9" cy="33.5" r="2.8"/>
      <path class="guia-peao guia-contorno-fino" d="M4.5 42 Q9 32 13.5 42 Z"/>`,
  ),
  // Prédio com a porta amarela.
  porta: svg(
    '0 0 48 48',
    `<path class="guia-telhado guia-contorno" d="M5 21 L24 7 L43 21 Z"/>
    <rect class="guia-predio guia-contorno" x="9" y="20" width="30" height="22"/>
    <rect class="guia-branco guia-contorno-fino" x="12.5" y="24" width="5" height="5"/>
    <rect class="guia-branco guia-contorno-fino" x="30.5" y="24" width="5" height="5"/>
    <rect class="guia-destaque guia-contorno" x="19" y="28" width="10" height="14" rx="1"/>
    <circle class="guia-escuro" cx="26.3" cy="35.5" r="1.1"/>
    <path class="guia-traco" d="M3 42h42"/>`,
  ),
  // Dois balões de conversa.
  visita: svg(
    '0 0 48 48',
    `<path class="guia-branco guia-contorno" d="M5 6h26a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H16l-6 6v-6H5a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z"/>
    <rect class="guia-escuro" x="7" y="12" width="21" height="2.6" rx="1.3"/>
    <rect class="guia-escuro" x="7" y="18" width="14" height="2.6" rx="1.3"/>
    <path class="guia-destaque guia-contorno" d="M21 25h22a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-3v5l-5-5H21a4 4 0 0 1-4-4v-7a4 4 0 0 1 4-4z"/>
    <circle class="guia-escuro" cx="26" cy="32.5" r="1.8"/><circle class="guia-escuro" cx="32" cy="32.5" r="1.8"/>
    <circle class="guia-escuro" cx="38" cy="32.5" r="1.8"/>`,
  ),
  // Medalha com fita, como os pins da equipe.
  pin: svg(
    '0 0 48 48',
    `<path class="guia-fita-1 guia-contorno" d="M15 3h8l3 15h-8z"/>
    <path class="guia-fita-2 guia-contorno" d="M33 3h-8l-3 15h8z"/>
    <circle class="guia-ouro guia-contorno" cx="24" cy="30" r="14"/>
    <circle class="guia-aro" cx="24" cy="30" r="10"/>
    <path class="guia-branco" d="M24 23 L25.76 27.57 L30.66 27.84 L26.85 30.93 L28.11 35.66 L24 33 L19.89 35.66 L21.15 30.93 L17.34 27.84 L22.24 27.57 Z"/>`,
  ),
};

/** Mouse com o botão esquerdo (clique) ou a roda marcados em amarelo. */
function mouseArt(part: 'clique' | 'roda'): string {
  return svg(
    '0 0 24 32',
    `<rect class="guia-branco guia-contorno" x="3" y="2" width="18" height="28" rx="9"/>
    ${part === 'clique' ? '<path class="guia-destaque guia-contorno" d="M12 2v11H3v-2a9 9 0 0 1 9-9z"/>' : ''}
    <path class="guia-traco" d="M3 13h18M12 2v11"/>
    <rect class="${part === 'roda' ? 'guia-destaque' : 'guia-branco'} guia-contorno-fino" x="10" y="5" width="4" height="7" rx="2"/>`,
  );
}

/** Celular com um toque (um dedo) ou com a pinça (dois dedos se afastando). */
function phoneArt(gesture: 'toque' | 'pinca'): string {
  const touch =
    gesture === 'toque'
      ? `<circle class="guia-anel" cx="16" cy="19" r="6.5"/>
        <circle class="guia-destaque guia-contorno-fino" cx="16" cy="19" r="3"/>`
      : `<circle class="guia-destaque guia-contorno-fino" cx="12.5" cy="22.5" r="3"/>
        <circle class="guia-destaque guia-contorno-fino" cx="19.5" cy="15.5" r="3"/>
        <path class="guia-traco" d="M10 25 L8 27 M8 24 v3 h3 M22 13 L24 11 M21 11 h3 v3"/>`;
  return svg(
    '0 0 32 40',
    `<rect class="guia-branco guia-contorno" x="4" y="2" width="24" height="36" rx="4"/>
    <rect class="guia-alcance" x="7" y="6" width="18" height="26" rx="1.5"/>
    ${touch}`,
  );
}

/** Uma tecla desenhada. */
function key(label: string, modifier?: 'larga'): HTMLElement {
  return textEl('kbd', modifier ? `guia__tecla guia__tecla--${modifier}` : 'guia__tecla', label);
}

/** Quatro teclas em "T" invertido (W/A/S/D ou as setas), como no teclado. */
function keyCross(labels: readonly string[]): HTMLElement {
  const cross = document.createElement('span');
  cross.className = 'guia__cruz';
  for (const label of labels) cross.append(key(label));
  return cross;
}

/** O desenho de um controle: teclas, "ou" entre elas, ou um desenho em SVG. */
function controlArt(...parts: (HTMLElement | string)[]): HTMLElement {
  const art = document.createElement('span');
  art.className = 'guia__teclas';
  art.setAttribute('aria-hidden', 'true');
  for (const part of parts) {
    if (typeof part !== 'string') art.append(part);
    else if (part.startsWith('<svg')) {
      const picture = document.createElement('span');
      picture.className = 'guia__figura';
      picture.innerHTML = part;
      art.append(picture);
    } else art.append(textEl('span', 'guia__ou', part));
  }
  return art;
}

/** Um controle: o desenho e, embaixo, o que ele faz. O leitor de tela ouve "Esc: Pausar". */
function control(text: { spoken: string; action: string }, art: HTMLElement): HTMLLIElement {
  const item = document.createElement('li');
  item.className = 'guia__controle';
  item.append(textEl('span', 'so-leitor', `${text.spoken} `), art, textEl('span', 'guia__acao', text.action));
  return item;
}

function controlGroup(kind: 'teclado' | 'toque', title: string, items: HTMLLIElement[]): HTMLElement {
  const group = document.createElement('div');
  group.className = `guia__controles guia__controles--${kind}`;
  const list = document.createElement('ul');
  list.className = 'guia__lista';
  list.append(...items);
  group.append(textEl('h3', 'guia__subtitulo', title), list);
  return group;
}

/**
 * Painel "Como jogar" da tela inicial, ao lado do menu: a trilha de passos e os controles desenhados.
 * No computador mostra as teclas e o mouse; no celular e no tablet, os toques (troca só pelo CSS).
 */
export function howToPlayCard(): HTMLElement {
  const t = CARD_TEXT;
  const card = document.createElement('section');
  card.className = 'guia';
  const title = textEl('h2', 'guia__titulo', t.title);
  title.id = uid('guia-titulo');
  card.setAttribute('aria-labelledby', title.id);

  const trail = document.createElement('ol');
  trail.className = 'guia__trilha';
  t.steps.forEach((step, index) => {
    const item = document.createElement('li');
    item.className = 'guia__passo';
    item.style.setProperty('--ordem', String(index));
    const art = document.createElement('span');
    art.className = 'guia__desenho';
    art.innerHTML = STEP_ART[step.art];
    const number = textEl('span', 'guia__numero', String(index + 1));
    number.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'guia__rotulo';
    label.append(textEl('span', '', step.label), textEl('span', 'so-leitor', ` ${step.detail}`));
    item.append(art, number, label);
    trail.append(item);
  });

  const keyboard = controlGroup('teclado', t.keysTitle, [
    control(t.camera, controlArt(keyCross(t.wasd), t.or, keyCross(t.arrows))),
    control(t.dice, controlArt(key(t.space, 'larga'), t.or, key(t.enter))),
    control(t.click, controlArt(mouseArt('clique'))),
    control(t.wheel, controlArt(mouseArt('roda'))),
    control(t.tabKey, controlArt(key(t.tab))),
    control(t.escKey, controlArt(key(t.esc))),
    control(t.mKey, controlArt(key(t.m))),
  ]);
  const touch = controlGroup('toque', t.touchTitle, [
    control(t.tap, controlArt(phoneArt('toque'))),
    control(t.pinch, controlArt(phoneArt('pinca'))),
  ]);

  card.append(title, textEl('h3', 'guia__subtitulo', t.stepsTitle), trail, keyboard, touch);
  return card;
}

/** "Alerta, Preparação e Durante o evento". */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

function section(title: string, ...body: HTMLElement[]): HTMLElement {
  const el = document.createElement('section');
  el.className = 'painel__secao';
  el.append(textEl('h3', 'painel__subtitulo', title), ...body);
  return el;
}

function list(tag: 'ol' | 'ul', items: readonly string[]): HTMLElement {
  const el = document.createElement(tag);
  el.className = 'painel__lista';
  for (const item of items) el.append(textEl('li', '', item));
  return el;
}

/** Abre a janela "Como jogar". Resolve quando ela é fechada (botão ou Esc). */
export function showHowToPlay(root: HTMLElement, eixoNames: readonly string[]): Promise<void> {
  return new Promise((resolve) => {
    const panel = document.createElement('div');
    panel.className = 'painel painel--largo';
    const title = screenTitle('h2', 'painel__titulo', TEXT.title);

    const close = uiButton(TEXT.close, 'botao botao--primario');
    const footer = document.createElement('div');
    footer.className = 'painel__rodape';
    footer.append(close);

    panel.append(
      title,
      section(TEXT.goalTitle, textEl('p', '', TEXT.goal)),
      section(TEXT.diceTitle, list('ol', TEXT.dice)),
      section(TEXT.cityTitle, textEl('p', '', TEXT.city(joinNames(eixoNames)))),
      section(TEXT.groupTitle, list('ul', TEXT.group)),
      section(TEXT.activitiesTitle, list('ul', TEXT.activities)),
      section(TEXT.mistakeTitle, textEl('p', '', TEXT.mistake)),
      section(TEXT.computerTitle, list('ul', TEXT.computer)),
      section(TEXT.phoneTitle, list('ul', TEXT.phone)),
      footer,
    );

    const finish = (): void => {
      modal.close();
      resolve();
    };
    const modal = openModal(root, panel, { labelledBy: title.id, variant: 'panel', onEscape: finish });
    close.addEventListener('click', finish);
  });
}
