import type { ClassificarActivity } from '../missions/content';
import { textEl, uid } from '../ui/cards';
import type { ActivityResult, ActivityTheme } from './activities';
import { button, el, openActivityPanel, PANEL_TEXT, resultList, shuffledIndexes } from './activityPanel';

// Textos da interface (não são conteúdo educativo: esse fica em content/atividades.json).
const TEXT = {
  table: 'Legendas',
  left: (n: number) => (n === 1 ? 'Última legenda' : `${n} legendas no monte`),
  folderLabel: (grupo: string, n: number) => `Pasta “${grupo}”, ${n === 1 ? '1 legenda' : `${n} legendas`}. Guardar a legenda escolhida aqui.`,
  emptyFolder: 'Arraste uma legenda até aqui.',
  placedLabel: (texto: string, grupo: string) => `“${texto}”, na pasta “${grupo}”. Toque para tirar da pasta.`,
  pickFirst: 'Escolha uma legenda primeiro: arraste ou toque nela.',
  picked: (texto: string) => `Legenda escolhida: “${texto}”. Agora escolha a pasta.`,
  unpicked: (texto: string) => `“${texto}” não está mais escolhida.`,
  moved: (texto: string, grupo: string) => `“${texto}” foi para a pasta “${grupo}”.`,
  takenOut: (texto: string) => `“${texto}” saiu da pasta. Escolha a pasta certa.`,
  dropOutside: 'Solte a legenda em cima de uma pasta para guardar.',
  allPlaced: 'Todas as legendas estão nas pastas. Confira! Para mudar uma de pasta, arraste ou toque nela.',
  rightText: 'Cada legenda está na pasta certa.',
  wrongText: 'Algumas legendas ficaram na pasta errada. Elas voltam para a mesa: tente de novo.',
  youPut: (grupo: string, certo: string) => `Você pôs em “${grupo}”, mas é “${certo}”.`,
  isIn: (grupo: string) => `“${grupo}”`,
} as const;

/** Quanto o dedo (ou o mouse) anda até virar arraste; menos que isso é um toque. */
const DRAG_START_PX = 8;
/** Depois de um arraste, o clique que o navegador manda em seguida não conta como toque. */
const CLICK_AFTER_DRAG_MS = 500;
/** Duração da volta da legenda para o lugar quando é solta fora de uma pasta. */
const FLY_BACK_MS = 300;

/** Um arraste em andamento: a legenda, o botão de onde saiu e onde o dedo está. */
interface Drag {
  readonly index: number;
  readonly source: HTMLButtonElement;
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  /** Onde o dedo pegou a legenda, em relação ao canto dela (a cópia fica no mesmo lugar sob o dedo). */
  readonly grabX: number;
  readonly grabY: number;
  x: number;
  y: number;
  active: boolean;
  ghost: HTMLElement | null;
  /** A pasta embaixo do dedo (null = nenhuma). */
  over: number | null;
}

function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Reinicia uma animação de CSS ligada a uma classe (tira, força o recálculo e põe de novo). */
function replay(node: HTMLElement, className: string): void {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}

/**
 * Atividade `classificar`: as legendas ficam na mesa e o aluno arrasta cada uma até a pasta certa.
 * Arrastar nunca é obrigatório: tocar na legenda e depois na pasta faz o mesmo (e pelo teclado,
 * Enter na legenda e Enter na pasta). Tela larga: todas as legendas à vista, em grade. Celular (ou
 * tela baixa): as legendas num monte, uma por cima da outra, para caber sem rolar. Tocar numa
 * legenda já guardada tira ela da pasta. Ao conferir, as legendas na pasta errada mostram a
 * explicação e voltam para a mesa; as certas ficam. Errar não reprova.
 */
export class SortMinigame {
  private readonly root: HTMLElement;
  private readonly onRight: () => void;

  constructor(root: HTMLElement, onRight: () => void = () => {}) {
    this.root = root;
    this.onRight = onRight;
  }

  run(activity: ClassificarActivity, theme: ActivityTheme): Promise<ActivityResult> {
    return new Promise((resolve) => {
      const { cartoes, grupos } = activity;
      const panel = openActivityPanel(this.root, theme, activity.titulo, activity.instrucao);
      /** Ordem em que as legendas aparecem (embaralhada uma vez; a que sai da pasta vai para o topo). */
      const order = shuffledIndexes(cartoes.length);
      /** Pasta onde está cada legenda (null = na mesa). */
      const where: (number | null)[] = cartoes.map(() => null);
      let selected: number | null = null;
      let attempts = 0;

      const board = el('div', 'classificar');

      // A mesa: na tela larga, todas as legendas em grade; no celular, um monte (só a de cima aparece).
      const table = el('section', 'classificar__mesa');
      table.setAttribute('aria-label', TEXT.table);
      const tableList = el('ul', 'classificar__legendas');
      const left = textEl('p', 'classificar__restam', '');
      table.append(tableList, left);
      const doneHint = textEl('p', 'atividade__dica classificar__fim', TEXT.allPlaced);

      // As pastas: a aba é o botão (guardar a legenda escolhida); o corpo mostra o que já está dentro.
      const folders = el('div', 'classificar__pastas');
      folders.style.setProperty('--colunas', String(grupos.length));
      const folderParts = grupos.map((grupo, g) => {
        const section = el('section', 'classificar__pasta');
        const tab = el('button', 'classificar__aba');
        tab.type = 'button';
        tab.id = uid('classificar-pasta');
        const count = textEl('span', 'classificar__contador', '0');
        count.setAttribute('aria-hidden', 'true');
        tab.append(textEl('span', 'classificar__aba-nome', grupo), count);
        tab.addEventListener('click', () => putIn(g));
        section.setAttribute('aria-labelledby', tab.id);
        const inside = el('div', 'classificar__dentro');
        const list = el('ul', 'classificar__guardadas');
        const empty = textEl('p', 'atividade__vazia', TEXT.emptyFolder);
        inside.append(list, empty);
        // Tocar no corpo da pasta (fora das legendas) também guarda a escolhida: alvo grande no celular.
        inside.addEventListener('click', (e) => {
          if (!(e.target as HTMLElement).closest('button') && selected !== null) putIn(g);
        });
        section.append(tab, inside);
        folders.append(section);
        return { section, tab, list, empty, count };
      });
      board.append(table, doneHint, folders);

      // Rodapé fixo só com "Conferir" (no fim); enquanto isso, só o aviso.
      const check = button(PANEL_TEXT.check, 'botao botao--primario');
      check.addEventListener('click', () => showResult());
      const footer = panel.footer(check, panel.notice);

      /** Até quando ignorar o clique que vem logo depois de um arraste. */
      let ignoreClickUntil = 0;
      const clickedAfterDrag = (): boolean => performance.now() < ignoreClickUntil;

      /** Os botões das legendas, criados de novo a cada mudança (a legenda troca de lugar). */
      const cardButtons = new Map<number, HTMLButtonElement>();
      const legend = (index: number, g: number | null): HTMLLIElement => {
        const inFolder = g !== null;
        const b = button(cartoes[index].texto, inFolder ? 'atividade__cartao classificar__guardada' : 'atividade__cartao classificar__legenda');
        if (inFolder) b.setAttribute('aria-label', TEXT.placedLabel(cartoes[index].texto, grupos[g]));
        else b.setAttribute('aria-pressed', String(selected === index));
        b.addEventListener('click', () => {
          if (clickedAfterDrag()) return;
          if (inFolder) takeOut(index);
          else select(index);
        });
        b.addEventListener('pointerdown', (e) => startDrag(e, index, b));
        // Segurar o dedo na legenda não abre o menu do navegador (o arraste usa esse gesto).
        b.addEventListener('contextmenu', (e) => {
          if (drag) e.preventDefault();
        });
        cardButtons.set(index, b);
        const li = document.createElement('li');
        li.append(b);
        return li;
      };

      const onTable = (): number[] => order.filter((i) => where[i] === null);

      const render = (): void => {
        cardButtons.clear();
        const rest = onTable();
        tableList.replaceChildren(...rest.map((i) => legend(i, null)));
        left.textContent = TEXT.left(rest.length);
        // No monte, as outras legendas aparecem por baixo da de cima (até 2 camadas).
        table.dataset.camadas = String(Math.min(rest.length - 1, 2));
        const done = rest.length === 0;
        table.hidden = done;
        doneHint.hidden = !done;
        check.hidden = !done;
        footer.classList.toggle('atividade__rodape--vazio', !done);
        board.classList.toggle('classificar--escolhida', selected !== null);
        folderParts.forEach(({ tab, list, empty, count }, g) => {
          const inside = order.filter((i) => where[i] === g);
          list.replaceChildren(...inside.map((i) => legend(i, g)));
          empty.hidden = inside.length > 0;
          count.textContent = String(inside.length);
          tab.setAttribute('aria-label', TEXT.folderLabel(grupos[g], inside.length));
        });
      };

      /** Foco na próxima legenda da mesa (a de cima do monte) ou, sem legendas, em "Conferir". */
      const focusNext = (): void => {
        const next = onTable()[0];
        (next !== undefined ? cardButtons.get(next) : check)?.focus();
      };

      const select = (index: number): void => {
        selected = selected === index ? null : index;
        render();
        if (selected === null) {
          panel.say(TEXT.unpicked(cartoes[index].texto));
          cardButtons.get(index)?.focus();
          return;
        }
        panel.say(TEXT.picked(cartoes[index].texto));
        // Quem usa o teclado vai direto para as pastas.
        folderParts[0]?.tab.focus();
      };

      /** Guarda a legenda na pasta `g`. `index`: a legenda (sem ele, a escolhida). */
      const putIn = (g: number, index: number | null = selected): void => {
        if (index === null) {
          panel.say(TEXT.pickFirst, true);
          return;
        }
        where[index] = g;
        selected = null;
        render();
        panel.say(TEXT.moved(cartoes[index].texto, grupos[g]));
        // A pasta dá um pulinho (o CSS desliga com prefers-reduced-motion).
        replay(folderParts[g].section, 'classificar__pasta--recebeu');
        focusNext();
      };

      /** Tira a legenda da pasta: ela volta para o topo da mesa, já escolhida. */
      const takeOut = (index: number): void => {
        where[index] = null;
        order.splice(order.indexOf(index), 1);
        order.unshift(index);
        selected = index;
        render();
        panel.say(TEXT.takenOut(cartoes[index].texto));
        folderParts[0]?.tab.focus();
      };

      // ---- Arrastar a legenda até uma pasta ----
      let drag: Drag | null = null;

      const folderAt = (x: number, y: number): number | null => {
        const g = folderParts.findIndex(({ section }) => {
          const r = section.getBoundingClientRect();
          return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        });
        return g < 0 ? null : g;
      };

      const moveGhost = (): void => {
        if (!drag?.ghost) return;
        drag.ghost.style.transform = `translate(${drag.x - drag.grabX}px, ${drag.y - drag.grabY}px)`;
        const over = folderAt(drag.x, drag.y);
        if (over !== drag.over) {
          if (drag.over !== null) folderParts[drag.over].section.classList.remove('classificar__pasta--alvo');
          if (over !== null) folderParts[over].section.classList.add('classificar__pasta--alvo');
          drag.over = over;
        }
      };

      /** O arraste começa de verdade: aparece a cópia da legenda sob o dedo. Só enfeite: aria-hidden. */
      const activate = (): void => {
        if (!drag || drag.active) return;
        drag.active = true;
        const r = drag.source.getBoundingClientRect();
        const ghost = textEl('div', 'classificar__fantasma', cartoes[drag.index].texto);
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.setProperty('--cor-inst', getComputedStyle(board).getPropertyValue('--cor-inst'));
        ghost.style.width = `${r.width}px`;
        document.body.append(ghost);
        drag.ghost = ghost;
        drag.source.classList.add('classificar__arrastada');
        board.classList.add('classificar--arrastando');
        if (selected !== null) {
          selected = null;
          board.classList.remove('classificar--escolhida');
          cardButtons.forEach((b) => b.hasAttribute('aria-pressed') && b.setAttribute('aria-pressed', 'false'));
        }
        moveGhost();
      };

      // Com o arraste ligado, o dedo não rola a tela (só leva a legenda).
      const blockScroll = (e: TouchEvent): void => {
        if (drag?.active && e.cancelable) e.preventDefault();
      };

      const onMove = (e: PointerEvent): void => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        drag.x = e.clientX;
        drag.y = e.clientY;
        if (!drag.active) {
          if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < DRAG_START_PX) return;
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
          ended.source.classList.remove('classificar__arrastada');
          if (ended.over !== null) folderParts[ended.over].section.classList.remove('classificar__pasta--alvo');
        }
        board.classList.remove('classificar--arrastando');
        drag = null;
        return ended;
      };

      /** Soltou fora de uma pasta: a cópia volta para o lugar da legenda e some. */
      const flyBack = (ended: Drag): void => {
        const ghost = ended.ghost;
        if (!ghost) return;
        if (reducedMotion() || typeof ghost.animate !== 'function') {
          ghost.remove();
          return;
        }
        const to = ended.source.getBoundingClientRect();
        const anim = ghost.animate(
          [
            { transform: `translate(${ended.x - ended.grabX}px, ${ended.y - ended.grabY}px)`, opacity: 1 },
            { transform: `translate(${to.left}px, ${to.top}px)`, opacity: 0.5 },
          ],
          { duration: FLY_BACK_MS, easing: 'ease-in-out', fill: 'forwards' },
        );
        anim.onfinish = () => ghost.remove();
        anim.oncancel = () => ghost.remove();
      };

      const onUp = (e: PointerEvent): void => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        drag.x = e.clientX;
        drag.y = e.clientY;
        const target = drag.active ? folderAt(drag.x, drag.y) : null;
        const ended = stopDrag();
        if (!ended?.active) return; // Foi um toque: o clique cuida.
        ignoreClickUntil = performance.now() + CLICK_AFTER_DRAG_MS;
        if (target === null) {
          flyBack(ended);
          panel.say(TEXT.dropOutside, true);
          return;
        }
        ended.ghost?.remove();
        putIn(target, ended.index);
      };

      const onCancel = (e: PointerEvent): void => {
        if (!drag || e.pointerId !== drag.pointerId) return;
        const ended = stopDrag();
        if (ended?.active) flyBack(ended);
      };

      const startDrag = (e: PointerEvent, index: number, source: HTMLButtonElement): void => {
        if (drag || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
        ignoreClickUntil = 0;
        const r = source.getBoundingClientRect();
        drag = {
          index,
          source,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          grabX: e.clientX - r.left,
          grabY: e.clientY - r.top,
          x: e.clientX,
          y: e.clientY,
          active: false,
          ghost: null,
          over: null,
        };
        // No toque, o navegador prende o dedo ao botão onde ele começou: solta, para as mensagens irem à janela.
        if (source.hasPointerCapture(e.pointerId)) source.releasePointerCapture(e.pointerId);
        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        if (e.pointerType === 'touch') window.addEventListener('touchmove', blockScroll, { passive: false });
      };

      const showEdit = (): void => {
        selected = null;
        panel.say('');
        render();
        panel.show(panel.instruction, board, footer);
        focusNext();
      };

      const showResult = (): void => {
        attempts += 1;
        const right = cartoes.every((card, i) => where[i] === card.grupo);
        if (right) this.onRight();
        // As legendas fora do lugar vêm primeiro, para serem vistas sem rolar.
        const byResult = [...order].sort((a, b) => Number(where[a] === cartoes[a].grupo) - Number(where[b] === cartoes[b].grupo));
        const items = byResult.map((i) => {
          const card = cartoes[i];
          const ok = where[i] === card.grupo;
          return {
            title: card.texto,
            note: ok ? TEXT.isIn(grupos[card.grupo]) : TEXT.youPut(grupos[where[i] ?? 0], grupos[card.grupo]),
            // Certo: mostra todas as explicações. Errado: só as das legendas fora do lugar.
            explanation: right || !ok ? card.explicacao : null,
            right: ok,
          };
        });
        panel.showResult(right, right ? TEXT.rightText : TEXT.wrongText, [resultList(items, false)], () => {
          if (right) {
            panel.close();
            resolve({ firstTry: attempts === 1 });
            return;
          }
          cartoes.forEach((card, i) => {
            if (where[i] !== card.grupo) where[i] = null;
          });
          showEdit();
        });
      };

      showEdit();
    });
  }
}
