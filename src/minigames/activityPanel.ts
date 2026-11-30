import { badge, openModal, textEl, uid } from '../ui/cards';
import { cssColor } from '../world/icons';
import type { ActivityTheme } from './activities';

// O que as telas das atividades dividem: a janela com a cor e o ícone da instituição, o título,
// a instrução, o rodapé, o aviso para o leitor de tela e o resumo do resultado.
// Textos da interface (não são conteúdo educativo: esse fica em content/atividades.json).
export const PANEL_TEXT = {
  check: 'Conferir',
  rightTitle: 'Tudo certo!',
  wrongTitle: 'Quase lá!',
  retry: 'Tentar de novo',
  done: 'Continuar',
  pick: 'Escolha um item para ver a explicação:',
  prev: 'Anterior',
  next: 'Próximo',
  position: (n: number, total: number) => `${n} de ${total}`,
} as const;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

export function button(label: string, className: string): HTMLButtonElement {
  const b = textEl('button', className, label);
  b.type = 'button';
  return b;
}

export interface ActivityPanel {
  /** A instrução da atividade, para pôr no começo da tela de montagem. */
  readonly instruction: HTMLElement;
  /** Troca o que aparece embaixo do título e volta a rolagem para o topo. */
  show(...nodes: HTMLElement[]): void;
  /** Rodapé fixo com os botões (e o aviso, se houver). */
  footer(...nodes: HTMLElement[]): HTMLElement;
  /**
   * Aviso de uma linha. `visible`: aparece na tela (ex.: "escolha um cartão primeiro");
   * senão é só para o leitor de tela (a tela já mostra o que mudou).
   */
  readonly notice: HTMLElement;
  say(text: string, visible?: boolean): void;
  /**
   * Mostra o resultado: o resumo (certo ou não), o que vier em `details` e o botão
   * "Continuar" (certo) ou "Tentar de novo". O foco vai para o resumo, para ler antes do botão.
   */
  showResult(right: boolean, text: string, details: HTMLElement[], onButton: () => void): void;
  close(): void;
}

/**
 * Abre a janela de uma atividade, já no tema da instituição.
 * `wide`: janela mais larga, para atividade em duas colunas na tela larga (o caça-palavras).
 */
export function openActivityPanel(
  root: HTMLElement,
  theme: ActivityTheme,
  title: string,
  instruction: string,
  options: { wide?: boolean } = {},
): ActivityPanel {
  const box = el('div', options.wide ? 'atividade atividade--larga' : 'atividade');
  box.style.setProperty('--cor-inst', cssColor(theme.color));
  const titleId = uid('atividade-titulo');
  const header = el('div', 'atividade__cabecalho');
  const heading = textEl('h2', 'atividade__titulo', title);
  heading.id = titleId;
  header.append(badge(theme.icon, theme.color), heading);
  const body = el('div', 'atividade__corpo');
  box.append(header, body);

  const notice = el('p', 'atividade__aviso');
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');

  const modal = openModal(root, box, { labelledBy: titleId, variant: 'panel' });

  return {
    instruction: textEl('p', 'atividade__instrucao', instruction),
    notice,
    show(...nodes) {
      box.classList.remove('atividade--revisao');
      body.replaceChildren(...nodes);
      box.scrollTop = 0;
    },
    footer(...nodes) {
      const f = el('div', 'atividade__rodape');
      f.append(...nodes);
      return f;
    },
    say(text, visible = false) {
      notice.textContent = text;
      notice.classList.toggle('atividade__aviso--visivel', visible);
    },
    showResult(right, text, details, onButton) {
      const { summary, title: summaryTitle } = resultSummary(right, text);
      const after = button(right ? PANEL_TEXT.done : PANEL_TEXT.retry, 'botao botao--primario');
      after.addEventListener('click', onButton);
      const f = el('div', 'atividade__rodape');
      f.append(after);
      // Resultado em grade (tela larga): janela mais larga, para caber tudo sem rolar.
      box.classList.toggle('atividade--revisao', details.some((d) => d.classList.contains('atividade__revisao')));
      body.replaceChildren(summary, ...details, f);
      box.scrollTop = 0;
      summaryTitle.focus();
    },
    close: () => modal.close(),
  };
}

/**
 * O resumo do resultado: ✓ ou !, "Tudo certo!" ou "Quase lá!" e o texto. `title` recebe o foco
 * (tabIndex -1), para ler o resumo antes do botão.
 */
export function resultSummary(right: boolean, text: string): { summary: HTMLElement; title: HTMLElement } {
  const summary = el(
    'div',
    `dialogo__retorno atividade__resumo ${right ? 'dialogo__retorno--certo' : 'dialogo__retorno--errado'}`,
  );
  const mark = textEl('span', 'atividade__resumo-marca', right ? '✓' : '!');
  mark.setAttribute('aria-hidden', 'true');
  const title = textEl('p', 'dialogo__retorno-titulo', right ? PANEL_TEXT.rightTitle : PANEL_TEXT.wrongTitle);
  title.tabIndex = -1;
  const texts = el('div', 'atividade__resumo-texto');
  texts.append(title, textEl('p', 'dialogo__retorno-texto', text));
  summary.append(mark, texts);
  return { summary, title };
}

/** Um item do resultado: o que foi pedido, a resposta (`note`), a explicação e se ficou certo. */
export interface ResultItem {
  readonly title: string;
  readonly note: string | null;
  readonly explanation: string | null;
  readonly right: boolean;
}

/** Tela larga o bastante para o resultado em grade com a explicação ao lado (sem rolar no computador). */
const WIDE_RESULT = '(min-width: 52rem)';

/** A marca do item: o número (lista em ordem) ou ✓ / !. Só visual: o leitor de tela já tem a lista. */
function resultMark(item: ResultItem, i: number, ordered: boolean): HTMLElement {
  const mark = textEl('span', 'atividade__resultado-marca', ordered ? String(i + 1) : item.right ? '✓' : '!');
  mark.setAttribute('aria-hidden', 'true');
  return mark;
}

/**
 * O cartão completo de um item: em cima, o que foi pedido; no meio, a resposta em destaque;
 * embaixo, a explicação, na largura toda do cartão.
 */
function fillResultCard(card: HTMLElement, item: ResultItem, i: number, ordered: boolean): void {
  card.className = `atividade__resultado-cartao ${item.right ? 'atividade__resultado--certo' : 'atividade__resultado--errado'}`;
  const top = el('div', 'atividade__resultado-topo');
  top.append(resultMark(item, i, ordered), textEl('p', 'atividade__resultado-nome', item.title));
  card.replaceChildren(top);
  if (item.note) card.append(textEl('p', 'atividade__resultado-nota', item.note));
  if (item.explanation) card.append(textEl('p', 'atividade__resultado-explicacao', item.explanation));
}

/**
 * Lista do resultado: um item por passo ou cartão, marcado como certo ou fora do lugar.
 * Tela larga: grade de botões à esquerda e o item escolhido, completo, à direita (cabe sem rolar).
 * Tela estreita: os cartões completos, um embaixo do outro. O layout é escolhido ao abrir.
 */
export function resultList(items: readonly ResultItem[], ordered: boolean): HTMLElement {
  const wide = typeof matchMedia === 'function' && matchMedia(WIDE_RESULT).matches && items.length > 1;
  if (wide) return resultBrowser(items, ordered);

  const list = el(ordered ? 'ol' : 'ul', 'atividade__resultado');
  items.forEach((item, i) => {
    const li = el('li', '');
    fillResultCard(li, item, i, ordered);
    list.append(li);
  });
  return list;
}

/** Resultado em tela larga: os itens em grade de botões e, ao lado, o escolhido com a explicação. */
function resultBrowser(items: readonly ResultItem[], ordered: boolean): HTMLElement {
  // Muitos itens (ex.: o caça-palavras): três colunas mais baixas, para caber sem rolar.
  const root = el('div', items.length > 8 ? 'atividade__revisao atividade__revisao--muitos' : 'atividade__revisao');

  const side = el('div', 'atividade__revisao-itens');
  const grid = el(ordered ? 'ol' : 'ul', 'atividade__revisao-grade');
  side.append(textEl('p', 'atividade__revisao-dica', PANEL_TEXT.pick), grid);

  const detail = el('div', 'atividade__revisao-detalhe');
  const card = el('div', '');
  // O leitor de tela lê o item novo quando a escolha muda.
  card.setAttribute('aria-live', 'polite');
  // Anterior / Próximo na mesma linha da dica, em cima: não gasta altura embaixo do cartão.
  const arrow = (symbol: string, label: string): HTMLButtonElement => {
    const b = button(symbol, 'botao atividade__revisao-seta');
    b.setAttribute('aria-label', label);
    return b;
  };
  const prev = arrow('‹', PANEL_TEXT.prev);
  const next = arrow('›', PANEL_TEXT.next);
  const position = textEl('span', 'atividade__revisao-posicao', '');
  const nav = el('div', 'atividade__revisao-nav');
  nav.append(prev, position, next);
  detail.append(nav, card);
  root.append(side, detail);

  let current = 0;
  const tiles = items.map((item, i) => {
    const tile = el(
      'button',
      `botao atividade__revisao-item ${item.right ? 'atividade__resultado--certo' : 'atividade__resultado--errado'}`,
    );
    tile.type = 'button';
    tile.append(resultMark(item, i, ordered), textEl('span', 'atividade__revisao-item-texto', item.title));
    tile.addEventListener('click', () => select(i));
    const li = el('li', '');
    li.append(tile);
    grid.append(li);
    return tile;
  });

  const select = (i: number): void => {
    current = i;
    tiles.forEach((tile, j) => tile.setAttribute('aria-pressed', String(j === i)));
    fillResultCard(card, items[i], i, ordered);
    position.textContent = PANEL_TEXT.position(i + 1, items.length);
    prev.disabled = i === 0;
    next.disabled = i === items.length - 1;
  };
  // Anterior / Próximo: se o botão apertado acabou de ficar sem uso, o foco passa para o outro.
  prev.addEventListener('click', () => {
    select(current - 1);
    if (prev.disabled) next.focus();
  });
  next.addEventListener('click', () => {
    select(current + 1);
    if (next.disabled) prev.focus();
  });

  // Começa no primeiro item fora do lugar (ou no primeiro, se está tudo certo).
  const firstWrong = items.findIndex((item) => !item.right);
  select(firstWrong < 0 ? 0 : firstWrong);
  return root;
}

/** Embaralha sem deixar na ordem original (quando dá): assim a atividade nunca começa resolvida. */
export function shuffledIndexes(length: number): number[] {
  const order = Array.from({ length }, (_, i) => i);
  for (let tries = 0; tries < 10; tries++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (length < 2 || order.some((v, i) => v !== i)) break;
  }
  return order;
}
