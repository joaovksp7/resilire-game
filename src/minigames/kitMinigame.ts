import type { KitContent, KitItem } from '../missions/content';
import { badge, openModal, textEl, uid } from '../ui/cards';
import { shuffled } from '../ui/dialogue';
import { cssColor, type IconId } from '../world/icons';
import { PANEL_TEXT, resultList, resultSummary, type ResultItem } from './activityPanel';
import { kitIconSvg } from './kitIcons';
import { scrollParent } from './matchMinigame';

// Textos da interface do minijogo (não são conteúdo educativo: esse fica em content/kit-items.json).
const TEXT = {
  backpack: 'Sua mochila',
  shelf: 'Prateleira',
  empty: 'A mochila está vazia. Toque nos itens ou arraste até aqui.',
  space: (used: number, total: number) => `Espaço usado: ${used} de ${total}`,
  takes: (n: number) => (n === 1 ? '1 espaço' : `${n} espaços`),
  inBackpack: 'Na mochila',
  removeLabel: (nome: string) => `Tirar “${nome}” da mochila`,
  added: (nome: string, used: number, total: number) => `“${nome}” foi para a mochila. Espaço usado: ${used} de ${total}.`,
  removed: (nome: string, used: number, total: number) => `“${nome}” saiu da mochila. Espaço usado: ${used} de ${total}.`,
  full: (nome: string) => `Não cabe: a mochila está cheia. Tire alguma coisa para caber “${nome}”.`,
  close: 'Fechar a mochila',
  rightText: 'Tudo o que ajuda numa emergência está na mochila.',
  wrongText: 'Veja o que mudar e arrume a mochila de novo.',
  // Nota de cada item no resultado.
  packed: 'Foi na mochila',
  leftOut: 'Ficou na prateleira',
  missing: 'Faltou levar',
  extra: 'Não precisava levar',
} as const;

/** Quanto o mouse anda até virar arraste; menos que isso é um clique. */
const DRAG_START_PX = 8;
/**
 * No toque, o arraste começa com o dedo parado um instante sobre o item: deslizar rápido rola a
 * prateleira (no celular ela é maior que a tela), segurar e arrastar leva o item.
 */
const TOUCH_HOLD_MS = 200;
/** Perto da borda de cima ou de baixo da janela, o arraste rola a tela sozinho. */
const EDGE_PX = 56;
const EDGE_SPEED_PX = 10;
/** Depois de um arraste, o clique que o navegador manda em seguida não conta como toque. */
const CLICK_AFTER_DRAG_MS = 500;
/** Duração do voo do item até a mochila (ou de volta à prateleira). */
const FLY_MS = 420;

export interface KitTheme {
  /** Cor e ícone da instituição onde o minijogo acontece. */
  color: number;
  icon: IconId;
}

/** Um arraste em andamento: o item, onde o dedo pegou nele e onde está agora. */
interface Drag {
  readonly item: KitItem;
  readonly source: HTMLButtonElement;
  readonly pointerId: number;
  readonly touch: boolean;
  readonly startX: number;
  readonly startY: number;
  /** Onde o dedo pegou o item, em relação ao canto do item (a cópia fica no mesmo lugar sob o dedo). */
  readonly grabX: number;
  readonly grabY: number;
  x: number;
  y: number;
  /** O dedo (ou o mouse) já andou para longe do ponto inicial. */
  moved: boolean;
  active: boolean;
  holdTimer: number;
  ghost: HTMLElement | null;
  overBag: boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

function button(label: string, className: string): HTMLButtonElement {
  const b = textEl('button', className, label);
  b.type = 'button';
  return b;
}

/** Título de seção com um desenho na frente. */
function sectionTitle(text: string, iconId: string | null): HTMLHeadingElement {
  const h = el('h3', 'kit__secao-titulo');
  if (iconId) h.innerHTML = kitIconSvg(iconId);
  h.append(document.createTextNode(text));
  return h;
}

function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Ordem da prateleira: os itens que não vão na mochila ficam espalhados entre os que vão, para os
 * certos não aparecerem juntos. Cada item que não vai cai num trecho da prateleira, sorteado lá
 * dentro; o resto é dos itens que vão, também sorteados. Assim a ordem muda a cada vez, sem padrão
 * de coluna (a prateleira tem 2 colunas no celular e 5 no computador).
 */
export function spreadShelf(items: readonly KitItem[]): KitItem[] {
  const keep = shuffled(items.filter((item) => item.levar));
  const leave = shuffled(items.filter((item) => !item.levar));
  const n = items.length;
  const spots = new Set<number>();
  leave.forEach((_, k) => {
    const from = Math.floor((k * n) / leave.length);
    const to = Math.floor(((k + 1) * n) / leave.length) - 1;
    spots.add(from + Math.floor(Math.random() * (to - from + 1)));
  });
  const out: KitItem[] = [];
  let a = 0;
  let b = 0;
  for (let p = 0; p < n; p++) out.push(spots.has(p) ? leave[b++] : keep[a++]);
  return out;
}

/** Reinicia uma animação de CSS ligada a uma classe (tira, força o recálculo e põe de novo). */
function replay(node: HTMLElement, className: string): void {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}

/**
 * Minijogo da mochila de emergência: o jogador toca nos itens da prateleira (ou arrasta até a
 * mochila) para pôr, e toca na mochila para tirar. A mochila tem espaço limitado. Ao fechar, vê o que
 * faltou, o que não precisava e o que ficou bom, com a explicação de cada item. Errar não reprova: dá
 * para arrumar de novo até ficar certo. Tudo funciona por toque, mouse ou só teclado (os itens são
 * botões com aria-pressed); arrastar nunca é obrigatório.
 */
export class KitMinigame {
  private readonly root: HTMLElement;
  private readonly kit: KitContent;
  private readonly onRight: () => void;

  /** `onRight`: chamado quando a mochila fechada está certa (ex.: tocar o som de acerto). */
  constructor(root: HTMLElement, kit: KitContent, onRight: () => void = () => {}) {
    this.root = root;
    this.kit = kit;
    this.onRight = onRight;
  }

  /** Abre o minijogo. Resolve com `firstTry` = a primeira mochila fechada já estava certa. */
  run(theme: KitTheme): Promise<{ firstTry: boolean }> {
    return new Promise((resolve) => {
      const { kit } = this;
      const shelfOrder = spreadShelf(kit.itens);
      const chosen = new Set<string>();
      let attempts = 0;
      const used = (): number => kit.itens.reduce((sum, item) => sum + (chosen.has(item.id) ? item.espaco : 0), 0);
      const instColor = cssColor(theme.color);

      const box = el('div', 'kit');
      box.style.setProperty('--cor-inst', instColor);
      const titleId = uid('kit-titulo');
      const header = el('div', 'kit__cabecalho');
      const title = textEl('h2', 'kit__titulo', kit.titulo);
      title.id = titleId;
      header.append(badge(theme.icon, theme.color), title);
      const body = el('div', 'kit__corpo');
      box.append(header, body);

      // ---- Montagem da mochila ----
      const instruction = textEl('p', 'kit__instrucao', kit.instrucao);
      const table = el('div', 'kit__mesa');

      const bag = el('section', 'kit__secao kit__mochila');
      const bagTitle = sectionTitle(TEXT.backpack, 'mochila');
      bagTitle.id = uid('kit-mochila');
      bag.setAttribute('aria-labelledby', bagTitle.id);
      // O desenho da mochila, feito em CSS para esticar até caber os itens: os bolsos dos lados, a alça,
      // o zíper, a abertura onde os itens ficam (enchendo conforme ocupam espaço) e o bolso da frente.
      const pack = el('div', 'kit__bolsa');
      const sides = el('span', 'kit__bolsa-lados');
      const packBody = el('div', 'kit__bolsa-corpo');
      const zipper = el('span', 'kit__bolsa-ziper');
      const pocket = el('span', 'kit__bolsa-bolso');
      for (const part of [sides, zipper, pocket]) part.setAttribute('aria-hidden', 'true');
      const opening = el('div', 'kit__bolsa-dentro');
      const chips = el('ul', 'kit__chips');
      const chipById = new Map<string, HTMLButtonElement>();
      const empty = textEl('p', 'kit__vazia', TEXT.empty);
      opening.append(chips, empty);
      packBody.append(zipper, opening, pocket);
      pack.append(sides, packBody);
      bag.append(bagTitle, pack);

      /** Até quando ignorar o clique que vem logo depois de um arraste. */
      let ignoreClickUntil = 0;
      const clickedAfterDrag = (): boolean => performance.now() < ignoreClickUntil;

      const shelf = el('section', 'kit__secao kit__prateleira');
      const shelfTitle = sectionTitle(TEXT.shelf, null);
      shelfTitle.id = uid('kit-prateleira');
      shelf.setAttribute('aria-labelledby', shelfTitle.id);
      const shelfList = el('ul', 'kit__itens');
      const shelfButtons = new Map<string, HTMLButtonElement>();
      shelfOrder.forEach((item, index) => {
        const b = el('button', 'kit__item');
        b.type = 'button';
        b.setAttribute('aria-pressed', 'false');
        b.innerHTML = kitIconSvg(item.id);
        const texts = el('span', 'kit__item-texto');
        texts.append(textEl('span', 'kit__item-nome', item.nome), textEl('span', 'kit__item-espaco', TEXT.takes(item.espaco)));
        const mark = textEl('span', 'kit__item-marca', `✓ ${TEXT.inBackpack}`);
        mark.setAttribute('aria-hidden', 'true');
        b.append(texts, mark);
        b.addEventListener('click', () => {
          if (!clickedAfterDrag()) toggle(item, false);
        });
        b.addEventListener('pointerdown', (e) => startDrag(e, item, b));
        // Segurar o dedo no item não abre o menu do navegador (o arraste usa esse gesto).
        b.addEventListener('contextmenu', (e) => {
          if (drag) e.preventDefault();
        });
        b.addEventListener('animationend', () => b.classList.remove('kit__item--pop'));
        shelfButtons.set(item.id, b);
        const li = document.createElement('li');
        // Os itens entram na prateleira um depois do outro.
        li.style.setProperty('--i', String(index));
        li.append(b);
        shelfList.append(li);
      });
      shelf.append(shelfTitle, shelfList);
      table.append(bag, shelf);

      const footer = el('div', 'kit__rodape');
      const meter = el('div', 'kit__espaco');
      const spaceText = textEl('p', 'kit__espaco-texto', '');
      const bar = el('div', 'kit__barra');
      bar.setAttribute('aria-hidden', 'true');
      const fill = el('div', 'kit__barra-cheio');
      bar.append(fill);
      meter.append(spaceText, bar);
      const notice = el('p', 'kit__aviso');
      notice.setAttribute('role', 'status');
      notice.setAttribute('aria-live', 'polite');
      const closeButton = button(TEXT.close, 'botao botao--primario');
      closeButton.addEventListener('click', () => showResult());
      footer.append(meter, closeButton, notice);

      const say = (text: string, warning: boolean): void => {
        notice.textContent = text;
        notice.classList.toggle('kit__aviso--alerta', warning);
      };

      const render = (): void => {
        const total = used();
        for (const [id, b] of shelfButtons) b.setAttribute('aria-pressed', String(chosen.has(id)));
        const inside = [...chosen].map((id) => kit.itens.find((i) => i.id === id)).filter((i): i is KitItem => !!i);
        chipById.clear();
        chips.replaceChildren(
          ...inside.map((item) => {
            // Dentro da mochila, só o desenho colorido (o nome fica no rótulo e na dica do mouse).
            const chip = el('button', 'kit__chip');
            chip.type = 'button';
            chip.setAttribute('aria-label', TEXT.removeLabel(item.nome));
            chip.title = item.nome;
            chip.innerHTML = kitIconSvg(item.id);
            chip.addEventListener('click', () => toggle(item, true));
            chipById.set(item.id, chip);
            const li = document.createElement('li');
            li.append(chip);
            return li;
          }),
        );
        empty.hidden = inside.length > 0;
        spaceText.textContent = TEXT.space(total, kit.capacidade);
        const full = `${Math.min(100, (total / kit.capacidade) * 100)}%`;
        fill.style.width = full;
        // A abertura da mochila vai enchendo de baixo para cima.
        opening.style.setProperty('--cheio', full);
      };

      // ---- Animações: a cópia do item que voa até a mochila ----

      /** A parte da janela que aparece agora (a mochila pode estar fora da vista, rolada para cima). */
      const visibleArea = (): { top: number; bottom: number } => {
        const scroller = scrollParent(body);
        if (!scroller) return { top: 0, bottom: window.innerHeight };
        const r = scroller.getBoundingClientRect();
        return { top: Math.max(0, r.top), bottom: Math.min(window.innerHeight, r.bottom) };
      };

      /** Para onde o item voa: a abertura da mochila ou, se ela está fora da vista, a barra de espaço. */
      const bagTarget = (): DOMRect => {
        const r = opening.getBoundingClientRect();
        const area = visibleArea();
        return r.top >= area.top && r.bottom <= area.bottom ? r : bar.getBoundingClientRect();
      };

      /** Cópia do item (desenho + nome) que acompanha o dedo ou voa pela tela. Só enfeite: aria-hidden. */
      const makeGhost = (item: KitItem, width: number): HTMLElement => {
        const ghost = el('div', 'kit__fantasma');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.setProperty('--cor-inst', instColor);
        ghost.style.width = `${width}px`;
        ghost.innerHTML = kitIconSvg(item.id);
        ghost.append(textEl('span', 'kit__item-nome', item.nome));
        document.body.append(ghost);
        return ghost;
      };

      const placeGhost = (ghost: HTMLElement, x: number, y: number): void => {
        ghost.style.transform = `translate(${x}px, ${y}px)`;
      };

      /**
       * Faz a cópia voar de (x, y) até `to`. `intoBag`: entra na mochila (faz um arco e encolhe);
       * senão, volta para o lugar dela na prateleira. Some no fim e chama `done`.
       */
      const fly = (ghost: HTMLElement, x: number, y: number, to: DOMRect, intoBag: boolean, done?: () => void): void => {
        const finish = (): void => {
          ghost.remove();
          done?.();
        };
        if (reducedMotion() || typeof ghost.animate !== 'function') {
          finish();
          return;
        }
        ghost.classList.remove('kit__fantasma--arrastando');
        const w = ghost.offsetWidth;
        const h = ghost.offsetHeight;
        const from = `translate(${x}px, ${y}px) scale(1)`;
        let keyframes: Keyframe[];
        if (intoBag) {
          const tx = to.left + to.width / 2 - w / 2;
          const ty = to.top + to.height / 2 - h / 2;
          const midX = (x + tx) / 2;
          const midY = Math.min(y, ty) - 48;
          keyframes = [
            { transform: from, opacity: 1 },
            { transform: `translate(${midX}px, ${midY}px) scale(0.8)`, opacity: 1, offset: 0.5 },
            { transform: `translate(${tx}px, ${ty}px) scale(0.2)`, opacity: 0.2 },
          ];
        } else {
          keyframes = [
            { transform: from, opacity: 1 },
            { transform: `translate(${to.left}px, ${to.top}px) scale(1)`, opacity: 0.6 },
          ];
        }
        const anim = ghost.animate(keyframes, { duration: FLY_MS, easing: 'ease-in-out', fill: 'forwards' });
        anim.onfinish = finish;
        anim.oncancel = finish;
      };

      /** O item chegou: a mochila dá um pulinho e o item novo "estoura" na lista. */
      const arrived = (id: string): void => {
        replay(bag, 'kit__mochila--recebeu');
        const chip = chipById.get(id);
        if (chip) replay(chip, 'kit__chip--novo');
      };

      /** Põe o item na mochila, se couber. Se não couber, avisa e a mochila e a barra balançam. */
      const tryAdd = (item: KitItem): boolean => {
        if (used() + item.espaco > kit.capacidade) {
          say(TEXT.full(item.nome), true);
          // O CSS desliga o balanço com prefers-reduced-motion.
          replay(bar, 'kit__barra--cheia');
          replay(bag, 'kit__mochila--cheia');
          return false;
        }
        chosen.add(item.id);
        render();
        say(TEXT.added(item.nome, used(), kit.capacidade), false);
        const source = shelfButtons.get(item.id);
        if (source) replay(source, 'kit__item--pop');
        return true;
      };

      // `fromBag`: tocado na mochila. O botão some, então o foco vai para o item na prateleira.
      const toggle = (item: KitItem, fromBag: boolean): void => {
        if (chosen.has(item.id)) {
          chosen.delete(item.id);
          render();
          say(TEXT.removed(item.nome, used(), kit.capacidade), false);
        } else {
          const source = shelfButtons.get(item.id);
          const from = source?.getBoundingClientRect();
          if (!tryAdd(item)) return;
          // Tocado na prateleira (ou Enter): o item voa até a mochila.
          if (from && !reducedMotion()) {
            const ghost = makeGhost(item, from.width);
            placeGhost(ghost, from.left, from.top);
            fly(ghost, from.left, from.top, bagTarget(), true, () => arrived(item.id));
          } else {
            arrived(item.id);
          }
        }
        if (fromBag) shelfButtons.get(item.id)?.focus();
      };

      // ---- Arrastar da prateleira até a mochila ----
      let drag: Drag | null = null;
      let scroller: HTMLElement | null = null;
      let frame = 0;

      const isOverBag = (x: number, y: number): boolean => {
        const r = bag.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
        const area = visibleArea();
        return y >= area.top && y <= area.bottom;
      };

      const moveGhost = (): void => {
        if (!drag?.ghost) return;
        placeGhost(drag.ghost, drag.x - drag.grabX, drag.y - drag.grabY);
        const over = isOverBag(drag.x, drag.y);
        if (over !== drag.overBag) {
          drag.overBag = over;
          bag.classList.toggle('kit__mochila--alvo', over);
        }
      };

      // Rola a janela sozinho enquanto o dedo está perto da borda (a mochila pode estar fora da vista).
      const tick = (): void => {
        frame = 0;
        if (!drag?.active) return;
        if (scroller) {
          const area = scroller.getBoundingClientRect();
          // O rodapé fixo cobre o fim da janela: a borda de baixo é o topo dele.
          const footerTop = footer.getBoundingClientRect().top;
          const bottom = footerTop > area.top && footerTop < area.bottom ? footerTop : area.bottom;
          // Em cima da mochila (que fica presa no alto), a tela não rola: é só soltar.
          if (drag.y < area.top + EDGE_PX && !drag.overBag) scroller.scrollTop -= EDGE_SPEED_PX;
          else if (drag.y > bottom - EDGE_PX) scroller.scrollTop += EDGE_SPEED_PX;
        }
        moveGhost();
        frame = requestAnimationFrame(tick);
      };

      /** O arraste começa de verdade: aparece a cópia do item sob o dedo. */
      const activate = (): void => {
        if (!drag || drag.active) return;
        drag.active = true;
        const r = drag.source.getBoundingClientRect();
        drag.ghost = makeGhost(drag.item, r.width);
        drag.ghost.classList.add('kit__fantasma--arrastando');
        drag.source.classList.add('kit__item--arrastado');
        box.classList.add('kit--arrastando');
        scroller = scrollParent(body);
        moveGhost();
        if (!frame) frame = requestAnimationFrame(tick);
      };

      // Com o arraste ligado, o dedo não rola a tela (só leva o item).
      const blockScroll = (e: TouchEvent): void => {
        if (drag?.active && e.cancelable) e.preventDefault();
      };

      const onMove = (e: PointerEvent): void => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        drag.x = e.clientX;
        drag.y = e.clientY;
        if (!drag.moved && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) >= DRAG_START_PX) drag.moved = true;
        if (!drag.active) {
          if (!drag.moved) return;
          // No toque, andar antes de segurar é rolar a prateleira: o arraste não começa.
          if (drag.touch) {
            stopDrag();
            return;
          }
          activate();
        }
        e.preventDefault();
        moveGhost();
      };

      const stopDrag = (): Drag | null => {
        const ended = drag;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('touchmove', blockScroll);
        if (ended) {
          clearTimeout(ended.holdTimer);
          ended.source.classList.remove('kit__item--arrastado');
        }
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        bag.classList.remove('kit__mochila--alvo');
        box.classList.remove('kit--arrastando');
        drag = null;
        return ended;
      };

      /** A cópia volta voando para o lugar do item na prateleira. */
      const flyBack = (ended: Drag): void => {
        if (!ended.ghost) return;
        fly(ended.ghost, ended.x - ended.grabX, ended.y - ended.grabY, ended.source.getBoundingClientRect(), false);
      };

      const onUp = (e: PointerEvent): void => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        drag.x = e.clientX;
        drag.y = e.clientY;
        const ended = stopDrag();
        if (!ended?.active) return; // Foi um toque: o clique cuida.
        ignoreClickUntil = performance.now() + CLICK_AFTER_DRAG_MS;
        // Segurou o dedo e soltou sem arrastar: vale como toque (criança que aperta devagar).
        if (!ended.moved) {
          ended.ghost?.remove();
          toggle(ended.item, false);
          return;
        }
        if (isOverBag(ended.x, ended.y) && !chosen.has(ended.item.id) && tryAdd(ended.item)) {
          if (ended.ghost) {
            fly(ended.ghost, ended.x - ended.grabX, ended.y - ended.grabY, bagTarget(), true, () => arrived(ended.item.id));
          } else {
            arrived(ended.item.id);
          }
          return;
        }
        // Soltou fora da mochila (ou não coube): o item volta para a prateleira.
        flyBack(ended);
      };

      const onCancel = (e: PointerEvent): void => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        const ended = stopDrag();
        if (ended?.active) flyBack(ended);
      };

      const startDrag = (e: PointerEvent, item: KitItem, source: HTMLButtonElement): void => {
        // Item que já está na mochila não arrasta: tocar nele tira, como antes.
        if (drag || chosen.has(item.id) || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
        ignoreClickUntil = 0;
        const r = source.getBoundingClientRect();
        const touch = e.pointerType === 'touch';
        drag = {
          item,
          source,
          pointerId: e.pointerId,
          touch,
          startX: e.clientX,
          startY: e.clientY,
          grabX: e.clientX - r.left,
          grabY: e.clientY - r.top,
          x: e.clientX,
          y: e.clientY,
          moved: false,
          active: false,
          holdTimer: touch ? window.setTimeout(activate, TOUCH_HOLD_MS) : 0,
          ghost: null,
          overBag: false,
        };
        // No toque, o navegador prende o dedo ao item onde ele começou: solta, para as mensagens irem à janela.
        if (source.hasPointerCapture(e.pointerId)) source.releasePointerCapture(e.pointerId);
        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        if (touch) window.addEventListener('touchmove', blockScroll, { passive: false });
      };

      const showEdit = (): void => {
        box.classList.remove('kit--revisao');
        say('', false);
        render();
        body.replaceChildren(instruction, table, footer);
        box.scrollTop = 0;
        shelfButtons.get(shelfOrder[0].id)?.focus();
      };

      // ---- Resultado (o mesmo das outras atividades: resumo e um cartão por item) ----
      const showResult = (): void => {
        attempts += 1;
        /** Item no lugar certo: na mochila se era para levar, na prateleira se não era. */
        const ok = (item: KitItem): boolean => item.levar === chosen.has(item.id);
        const right = kit.itens.every(ok);
        if (right) this.onRight();

        // Os itens errados vêm primeiro, para serem vistos sem rolar (na ordem da prateleira).
        const byResult = [...shelfOrder].sort((a, b) => Number(ok(a)) - Number(ok(b)));
        const items: ResultItem[] = byResult.map((item) => {
          const inBag = chosen.has(item.id);
          const isOk = ok(item);
          return {
            title: item.nome,
            note: isOk ? (inBag ? TEXT.packed : TEXT.leftOut) : inBag ? TEXT.extra : TEXT.missing,
            // Certo: mostra todas as explicações. Errado: só as dos itens fora do lugar.
            explanation: right || !isOk ? item.explicacao : null,
            right: isOk,
          };
        });
        const details = resultList(items, false);
        const { summary, title: summaryTitle } = resultSummary(right, right ? TEXT.rightText : TEXT.wrongText);
        // Resultado em grade (tela larga): janela mais larga, para caber tudo sem rolar.
        box.classList.toggle('kit--revisao', details.classList.contains('atividade__revisao'));

        const after = button(right ? PANEL_TEXT.done : PANEL_TEXT.retry, 'botao botao--primario');
        after.addEventListener('click', () => {
          if (!right) {
            showEdit();
            return;
          }
          modal.close();
          resolve({ firstTry: attempts === 1 });
        });
        const resultFooter = el('div', 'kit__rodape');
        resultFooter.append(after);

        body.replaceChildren(summary, details, resultFooter);
        box.scrollTop = 0;
        // Foco no começo do resultado, para ler as explicações antes do botão.
        summaryTitle.focus();
      };

      render();
      body.replaceChildren(instruction, table, footer);
      const modal = openModal(this.root, box, { labelledBy: titleId, variant: 'panel' });
      showEdit();
    });
  }
}
