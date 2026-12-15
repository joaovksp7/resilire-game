import type { CruzadinhaActivity } from '../missions/content';
import { textEl, uid } from '../ui/cards';
import type { ActivityResult, ActivityTheme } from './activities';
import { button, el, openActivityPanel, resultList } from './activityPanel';
import { gridWord } from './wordSearchMinigame';

// Textos da interface (não são conteúdo educativo: esse fica em content/atividades.json).
const TEXT = {
  across: 'Horizontais',
  down: 'Verticais',
  acrossOne: 'horizontal',
  downOne: 'vertical',
  letters: (n: number) => `${n} letras`,
  clueTitle: (dir: string, n: number) => `${dir} · ${n} letras`,
  spokenClue: (number: number, dir: string, n: number, dica: string) => `${number} ${dir}, ${n} letras: ${dica}`,
  answer: 'Sua resposta',
  check: 'Conferir',
  reveal: 'Mostrar uma letra',
  revealed: (position: number, letter: string) => `Letra ${position}: ${letter}.`,
  solved: 'completa',
  known: (items: string) => `Letras que já estão na grade: ${items}.`,
  knownItem: (position: number, letter: string) => `letra ${position}, ${letter}`,
  empty: 'Escreva a palavra antes de conferir.',
  lengthTitle: 'Confira o tamanho',
  lengthText: (n: number, typed: number) => `A palavra tem ${n} letras, e você escreveu ${typed}.`,
  wrongTitle: 'Ainda não é essa palavra',
  wrongText: 'Leia a dica de novo e tente outra vez. As letras que já estão na grade ajudam.',
  rightTitle: (palavra: string) => `Você acertou: ${palavra}!`,
  reviewTitle: (palavra: string) => `Você já completou: ${palavra}`,
  now: (clue: string) => `Agora: ${clue.replace(/[.!?]\s*$/, '')}.`,
  counter: (n: number, total: number) => `Palavras completas: ${n} de ${total}`,
  allDone: 'Você completou a cruzadinha.',
  next: 'Continuar',
} as const;

/** Colunas no máximo: com 10, cada quadradinho fica perto de 28px a 360px de largura. */
export const CROSSWORD_MAX_COLS = 10;
/** Limite da busca pela grade mais compacta (vale a melhor achada até ali). */
const MAX_STEPS = 20000;
/** Tela larga: a atividade abre em duas colunas, com as dicas à esquerda e a grade à direita. */
const WIDE_QUERY = '(min-width: 40rem)';
/** Toque (celular, tablet): ao abrir, o foco não vai para o campo, para o teclado da tela não cobrir a grade. */
const TOUCH_QUERY = '(pointer: coarse)';

function matches(query: string): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

/** O que o aluno escreveu, do jeito da grade: maiúscula, sem acento, sem espaço e sem hífen. */
export function typedWord(text: string): string {
  return gridWord(text).replace(/[^A-Z]/g, '');
}

export interface CrosswordPlace {
  readonly row: number;
  readonly col: number;
  readonly vertical: boolean;
  readonly length: number;
  /** O número que aparece no primeiro quadradinho e na dica. */
  readonly number: number;
}
export interface Crossword {
  readonly rows: number;
  readonly cols: number;
  /** letters[linha][coluna]: a letra, ou null onde não há quadradinho. */
  readonly letters: readonly (readonly (string | null)[])[];
  /** Onde ficou cada palavra (na mesma ordem da lista). */
  readonly places: readonly CrosswordPlace[];
}

interface Spot {
  row: number;
  col: number;
  vertical: boolean;
}
interface Cell {
  letter: string;
  across: boolean;
  down: boolean;
}
interface Best {
  area: number;
  crossings: number;
  rows: number;
  cols: number;
  minRow: number;
  minCol: number;
  spots: Spot[];
}

/**
 * Monta a cruzadinha: cada palavra cruza outra numa letra igual, uma na horizontal e a outra na vertical,
 * sem encostar de lado numa terceira (o que formaria uma palavra que não existe). Fica a grade com menos
 * quadradinhos, de até `maxCols` colunas; no empate, a com mais cruzamentos (mais letras de ajuda).
 * A busca não sorteia nada: as mesmas palavras dão sempre a mesma grade.
 * Devolve null se as palavras não se cruzam ou não cabem.
 */
export function buildCrossword(palavras: readonly string[], maxCols: number = CROSSWORD_MAX_COLS): Crossword | null {
  const words = palavras.map(gridWord);
  if (words.length === 0) return null;
  const cells = new Map<string, Cell>();
  const key = (row: number, col: number): string => `${row},${col}`;
  const spots: (Spot | null)[] = words.map(() => null);
  // As maiores primeiro: são as mais difíceis de encaixar.
  const order = words.map((_, i) => i).sort((a, b) => words[b].length - words[a].length || a - b);
  const found: { best: Best | null } = { best: null };
  let steps = 0;

  /** O retângulo em volta das palavras já postas. */
  const bounds = (): { minRow: number; minCol: number; rows: number; cols: number } => {
    let minRow = Infinity;
    let maxRow = -Infinity;
    let minCol = Infinity;
    let maxCol = -Infinity;
    spots.forEach((s, i) => {
      if (!s) return;
      const last = words[i].length - 1;
      minRow = Math.min(minRow, s.row);
      minCol = Math.min(minCol, s.col);
      maxRow = Math.max(maxRow, s.vertical ? s.row + last : s.row);
      maxCol = Math.max(maxCol, s.vertical ? s.col : s.col + last);
    });
    return { minRow, minCol, rows: maxRow - minRow + 1, cols: maxCol - minCol + 1 };
  };

  /** Quantas letras a palavra cruza nesse lugar, ou -1 se não dá para pôr ali. */
  const crossingsAt = (w: string, s: Spot): number => {
    const dr = s.vertical ? 1 : 0;
    const dc = s.vertical ? 0 : 1;
    // Antes da primeira e depois da última letra, nada: senão a palavra emendaria em outra.
    if (cells.has(key(s.row - dr, s.col - dc)) || cells.has(key(s.row + dr * w.length, s.col + dc * w.length))) return -1;
    let crossings = 0;
    for (let k = 0; k < w.length; k++) {
      const row = s.row + dr * k;
      const col = s.col + dc * k;
      const cell = cells.get(key(row, col));
      if (cell) {
        if (cell.letter !== w[k] || (s.vertical ? cell.down : cell.across)) return -1;
        crossings++;
      } else if (cells.has(key(row + dc, col + dr)) || cells.has(key(row - dc, col - dr))) {
        return -1;
      }
    }
    return crossings;
  };

  /** Põe a palavra na grade e devolve como tirar. */
  const put = (i: number, s: Spot): (() => void) => {
    const w = words[i];
    const added: string[] = [];
    const crossed: Cell[] = [];
    for (let k = 0; k < w.length; k++) {
      const at = key(s.vertical ? s.row + k : s.row, s.vertical ? s.col : s.col + k);
      let cell = cells.get(at);
      if (cell) {
        crossed.push(cell);
      } else {
        cell = { letter: w[k], across: false, down: false };
        cells.set(at, cell);
        added.push(at);
      }
      if (s.vertical) cell.down = true;
      else cell.across = true;
    }
    spots[i] = s;
    return () => {
      spots[i] = null;
      for (const cell of crossed) {
        if (s.vertical) cell.down = false;
        else cell.across = false;
      }
      for (const at of added) cells.delete(at);
    };
  };

  /** Os lugares onde a palavra cruza alguma das que já estão na grade. */
  const options = (i: number): Spot[] => {
    const w = words[i];
    const list = new Map<string, Spot>();
    spots.forEach((p, j) => {
      if (!p) return;
      const other = words[j];
      for (let m = 0; m < other.length; m++) {
        for (let k = 0; k < w.length; k++) {
          if (other[m] !== w[k]) continue;
          const row = p.vertical ? p.row + m : p.row;
          const col = p.vertical ? p.col : p.col + m;
          const s: Spot = p.vertical ? { row, col: col - k, vertical: false } : { row: row - k, col, vertical: true };
          if (crossingsAt(w, s) > 0) list.set(`${s.row},${s.col},${s.vertical}`, s);
        }
      }
    });
    return [...list.values()];
  };

  const evaluate = (box: ReturnType<typeof bounds>): void => {
    let crossings = 0;
    for (const cell of cells.values()) if (cell.across && cell.down) crossings++;
    const area = box.rows * box.cols;
    const best = found.best;
    const better =
      !best ||
      area < best.area ||
      (area === best.area && (crossings > best.crossings || (crossings === best.crossings && box.cols < best.cols)));
    if (better) found.best = { area, crossings, ...box, spots: spots.map((s) => ({ ...(s as Spot) })) };
  };

  const search = (count: number): void => {
    if (steps++ > MAX_STEPS) return;
    const box = bounds();
    if (box.cols > maxCols) return;
    // A grade só cresce daqui para frente: se já passou da melhor, não adianta seguir.
    if (found.best && box.rows * box.cols > found.best.area) return;
    if (count === words.length) {
      evaluate(box);
      return;
    }
    // A primeira palavra que falta (das maiores para as menores) e que já cruza com alguma posta.
    for (const i of order) {
      if (spots[i]) continue;
      const list = options(i);
      if (list.length === 0) continue;
      for (const s of list) {
        const undo = put(i, s);
        search(count + 1);
        undo();
      }
      return;
    }
  };

  // A primeira palavra começa em pé: no celular, a grade estreita cabe melhor.
  for (const vertical of [true, false]) {
    const undo = put(order[0], { row: 0, col: 0, vertical });
    search(1);
    undo();
  }

  const best = found.best;
  if (!best) return null;
  const final = best.spots.map((s) => ({ row: s.row - best.minRow, col: s.col - best.minCol, vertical: s.vertical }));
  const letters = Array.from({ length: best.rows }, () => Array<string | null>(best.cols).fill(null));
  final.forEach((s, i) => {
    [...words[i]].forEach((ch, k) => {
      letters[s.vertical ? s.row + k : s.row][s.vertical ? s.col : s.col + k] = ch;
    });
  });
  // Números na ordem de leitura. Uma horizontal e uma vertical que começam no mesmo quadradinho dividem o número.
  const starts = [...new Set(final.map((s) => s.row * best.cols + s.col))].sort((a, b) => a - b);
  const places = final.map((s, i) => ({
    ...s,
    length: words[i].length,
    number: starts.indexOf(s.row * best.cols + s.col) + 1,
  }));
  return { rows: best.rows, cols: best.cols, letters, places };
}

/** A palavra passa por esse quadradinho? */
function covers(p: CrosswordPlace, row: number, col: number): boolean {
  return p.vertical
    ? col === p.col && row >= p.row && row < p.row + p.length
    : row === p.row && col >= p.col && col < p.col + p.length;
}

/** Posição do quadradinho dentro da palavra (0 é a primeira letra). */
function indexIn(p: CrosswordPlace, row: number, col: number): number {
  return p.vertical ? row - p.row : col - p.col;
}

/**
 * Atividade `cruzadinha`: a grade, que o jogo monta, e as dicas numeradas (horizontais e verticais).
 * O aluno toca numa dica (ou numa palavra da grade), escreve a palavra no campo e confere; acento não
 * conta. A grade se completa enquanto ele escreve, e a palavra certa fica verde e mostra a explicação.
 * Errar não reprova: explica e deixa tentar de novo. Conta como acerto de primeira quando nenhuma
 * palavra conferida estava errada (escrever com letras a menos ou a mais só avisa o tamanho).
 * "Mostrar uma letra" dá a próxima letra que falta (até sobrar uma) e não conta como erro.
 * Teclado: Tab passa pelo campo, "Conferir", "Mostrar uma letra" e as dicas; Enter no campo confere. A grade é só para o
 * toque e o mouse: as dicas fazem o mesmo, com botão e leitor de tela.
 */
export class CrosswordMinigame {
  private readonly root: HTMLElement;
  private readonly onRight: () => void;

  constructor(root: HTMLElement, onRight: () => void = () => {}) {
    this.root = root;
    this.onRight = onRight;
  }

  run(activity: CruzadinhaActivity, theme: ActivityTheme): Promise<ActivityResult> {
    return new Promise((resolve) => {
      const { palavras } = activity;
      const words = palavras.map((p) => gridWord(p.palavra));
      // O conteúdo já foi conferido ao abrir o jogo (as palavras se cruzam e cabem), então a grade sai.
      const grid = buildCrossword(palavras.map((p) => p.palavra)) as Crossword;
      const { places } = grid;
      const wide = matches(WIDE_QUERY);
      const panel = openActivityPanel(this.root, theme, activity.titulo, activity.instrucao, { wide });

      // As dicas na tela: as horizontais e depois as verticais, cada grupo na ordem dos números.
      const byNumber = (vertical: boolean): number[] =>
        places
          .map((p, i) => ({ p, i }))
          .filter(({ p }) => p.vertical === vertical)
          .sort((a, b) => a.p.number - b.p.number)
          .map(({ i }) => i);
      const acrossList = byNumber(false);
      const downList = byNumber(true);
      // Começa na palavra 1 e segue a ordem dos números (no mesmo número, a horizontal antes).
      const clueOrder = [...acrossList, ...downList].sort((a, b) => places[a].number - places[b].number);

      const solved = new Set<number>();
      /** O que o aluno escreveu em cada palavra (volta para o campo quando ele escolhe a palavra de novo). */
      const drafts = palavras.map(() => '');
      let selected = clueOrder[0];
      /** A palavra que acabou de ficar certa (dá um pulinho na grade). */
      let fresh: number | null = null;
      let wrongOnce = false;
      let done = false;

      const dirOf = (i: number): string => (places[i].vertical ? TEXT.downOne : TEXT.acrossOne);
      const spokenClue = (i: number): string => TEXT.spokenClue(places[i].number, dirOf(i), places[i].length, palavras[i].dica);
      /** A letra desse quadradinho, se ele já está numa palavra certa. */
      const solvedLetter = (row: number, col: number): string | null =>
        [...solved].some((i) => covers(places[i], row, col)) ? grid.letters[row][col] : null;
      /** Quadradinhos ("linha,coluna") cuja letra o aluno pediu em "Mostrar uma letra" (vale para as duas palavras do cruzamento). */
      const revealed = new Set<string>();
      /** A letra que o aluno já tem de ajuda nesse quadradinho: de uma palavra certa ou de "Mostrar uma letra". */
      const hintLetter = (row: number, col: number): string | null =>
        solvedLetter(row, col) ?? (revealed.has(`${row},${col}`) ? grid.letters[row][col] : null);
      /** Posições (0 é a primeira letra) da palavra que o aluno ainda não tem de ajuda. */
      const missing = (i: number): number[] => {
        const p = places[i];
        return Array.from({ length: p.length }, (_, k) => k).filter(
          (k) => hintLetter(p.vertical ? p.row + k : p.row, p.vertical ? p.col : p.col + k) === null,
        );
      };

      const counter = textEl('p', 'atividade__dica', '');

      // A grade: só para o toque e o mouse (as dicas fazem o mesmo, com botão). Fica fora do leitor de tela.
      const gridBox = el('div', 'cruz');
      gridBox.setAttribute('aria-hidden', 'true');
      gridBox.style.setProperty('--colunas', String(grid.cols));
      gridBox.style.setProperty('--linhas', String(grid.rows));
      const cellEls = grid.letters.map((line, row) =>
        line.map((letter, col) => {
          if (letter === null) {
            gridBox.append(el('span', 'cruz__casa cruz__casa--vazia'));
            return null;
          }
          const cell = el('span', 'cruz__casa');
          cell.dataset.linha = String(row);
          cell.dataset.coluna = String(col);
          const start = places.find((p) => p.row === row && p.col === col);
          if (start) cell.append(textEl('span', 'cruz__numero', String(start.number)));
          const letterEl = textEl('span', 'cruz__letra', '');
          cell.append(letterEl);
          gridBox.append(cell);
          return { cell, letterEl };
        }),
      );
      gridBox.addEventListener('click', (event) => {
        const cell = (event.target as HTMLElement).closest<HTMLElement>('.cruz__casa[data-linha]');
        if (!cell || done) return;
        const row = Number(cell.dataset.linha);
        const col = Number(cell.dataset.coluna);
        const through = places.map((_, i) => i).filter((i) => covers(places[i], row, col));
        if (through.length === 0) return;
        let next = through[0];
        if (through.length === 2) {
          // No cruzamento: tocar de novo na palavra escolhida passa para a outra.
          const [a, b] = through;
          if (selected === a) next = b;
          else if (selected === b) next = a;
          else next = solved.has(a) && !solved.has(b) ? b : a;
        }
        select(next, true);
      });

      // A palavra escolhida: a dica, as letras (as da grade já aparecem), o campo e "Conferir".
      const answer = el('section', 'atividade__secao cruz__resposta');
      const answerHead = el('p', 'cruz__resposta-titulo');
      answerHead.id = uid('cruz-titulo');
      const answerNumber = textEl('span', 'atividade__numero', '');
      const answerKind = textEl('span', '', '');
      answerHead.append(answerNumber, answerKind);
      const answerClue = textEl('p', 'cruz__resposta-dica', '');
      answerClue.id = uid('cruz-dica');
      const known = textEl('p', 'so-leitor', '');
      known.id = uid('cruz-letras');
      const mold = el('div', 'cruz__molde');
      mold.setAttribute('aria-hidden', 'true');
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'cruz__entrada';
      input.id = uid('cruz-entrada');
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('autocapitalize', 'characters');
      input.setAttribute('autocorrect', 'off');
      input.setAttribute('enterkeyhint', 'done');
      input.setAttribute('aria-describedby', `${answerHead.id} ${answerClue.id} ${known.id}`);
      const label = textEl('label', 'so-leitor', TEXT.answer);
      label.htmlFor = input.id;
      const check = button(TEXT.check, 'botao botao--primario cruz__conferir');
      const field = el('div', 'cruz__campo');
      field.append(input, check);
      // Ajuda: mostra a próxima letra que falta (para quando falta uma só, para o aluno ainda escrever).
      const reveal = button(TEXT.reveal, 'botao cruz__mostrar');
      answer.append(answerHead, answerClue, known, mold, label, field, reveal);

      // O retorno da última conferida: fica em cima do campo, para o teclado da tela não cobrir.
      const feedback = el('div', 'dialogo__retorno cruz__retorno');
      const feedbackTitle = textEl('p', 'dialogo__retorno-titulo', '');
      const feedbackText = textEl('p', 'dialogo__retorno-texto', '');
      feedback.append(feedbackTitle, feedbackText);
      feedback.hidden = true;
      const showFeedback = (kind: 'dica' | 'certo' | 'errado', title: string, text: string): void => {
        feedback.hidden = false;
        feedback.className = `dialogo__retorno cruz__retorno${kind === 'certo' ? ' dialogo__retorno--certo' : kind === 'errado' ? ' dialogo__retorno--errado' : ''}`;
        feedbackTitle.hidden = title === '';
        feedbackTitle.textContent = title;
        feedbackText.textContent = text;
      };

      const action = button(TEXT.next, 'botao botao--primario');
      action.hidden = true;
      action.addEventListener('click', () => finish());
      // Celular: "Continuar" no rodapé fixo, embaixo à direita; vazio (sem borda) até a cruzadinha acabar.
      const footer = panel.footer(action);
      footer.classList.add('atividade__rodape--vazio');

      // As dicas, em botões: escolher uma leva para o campo.
      const clues = el('section', 'atividade__secao cruz__dicas');
      const clueEls = new Map<number, { b: HTMLButtonElement; word: HTMLElement; state: HTMLElement }>();
      const group = (title: string, list: readonly number[]): void => {
        if (list.length === 0) return;
        const heading = textEl('h3', 'atividade__secao-titulo', title);
        heading.id = uid('cruz-grupo');
        const ul = el('ul', 'cruz__lista');
        ul.setAttribute('aria-labelledby', heading.id);
        for (const i of list) {
          const b = el('button', 'cruz__dica');
          b.type = 'button';
          const body = el('span', 'cruz__dica-corpo');
          const word = textEl('span', 'cruz__dica-palavra', '');
          const state = textEl('span', 'so-leitor', '');
          body.append(
            textEl('span', 'cruz__dica-texto', palavras[i].dica),
            textEl('span', 'cruz__dica-tamanho', TEXT.letters(places[i].length)),
            word,
            state,
          );
          b.append(textEl('span', 'atividade__numero', String(places[i].number)), body);
          b.addEventListener('click', () => select(i, true));
          const li = el('li', '');
          li.append(b);
          ul.append(li);
          clueEls.set(i, { b, word, state });
        }
        clues.append(heading, ul);
      };
      group(TEXT.across, acrossList);
      group(TEXT.down, downList);

      const render = (): void => {
        counter.textContent = TEXT.counter(solved.size, palavras.length);
        const place = places[selected];
        const typed = typedWord(drafts[selected]).slice(0, place.length);

        // A grade: as palavras certas ficam verdes; a escolhida mostra o que o aluno está escrevendo.
        cellEls.forEach((line, row) =>
          line.forEach((c, col) => {
            if (!c) return;
            const letter = solvedLetter(row, col);
            const inSelected = !done && covers(place, row, col);
            const k = indexIn(place, row, col);
            c.letterEl.textContent = letter ?? (inSelected ? (typed[k] ?? '') : '');
            c.cell.classList.toggle('cruz__casa--certa', letter !== null);
            c.cell.classList.toggle('cruz__casa--escolhida', inSelected);
            c.cell.classList.toggle('cruz__casa--vez', inSelected && !solved.has(selected) && k === typed.length);
            c.cell.classList.toggle('cruz__casa--nova', fresh !== null && covers(places[fresh], row, col));
          }),
        );

        // A palavra escolhida: número, direção, tamanho, dica e as letras (escritas ou já na grade).
        answerNumber.textContent = String(place.number);
        answerKind.textContent = TEXT.clueTitle(dirOf(selected), place.length);
        answerClue.textContent = palavras[selected].dica;
        const boxes = Array.from({ length: place.length }, (_, k) => {
          const row = place.vertical ? place.row + k : place.row;
          const col = place.vertical ? place.col : place.col + k;
          return { hint: hintLetter(row, col), letter: typed[k] ?? '' };
        });
        reveal.hidden = done || solved.has(selected) || missing(selected).length <= 1;
        mold.style.setProperty('--letras', String(place.length));
        mold.replaceChildren(
          ...boxes.map((box, k) => {
            const b = textEl('span', 'cruz__molde-letra', box.letter || box.hint || '');
            b.classList.toggle('cruz__molde-letra--pista', box.letter === '' && box.hint !== null);
            b.classList.toggle('cruz__molde-letra--diferente', box.letter !== '' && box.hint !== null && box.letter !== box.hint);
            b.classList.toggle('cruz__molde-letra--vez', !solved.has(selected) && k === typed.length);
            return b;
          }),
        );
        const hints = boxes.flatMap((box, k) => (box.hint ? [TEXT.knownItem(k + 1, box.hint)] : []));
        known.textContent = hints.length > 0 && !solved.has(selected) ? TEXT.known(hints.join('; ')) : '';

        clueEls.forEach(({ b, word, state }, i) => {
          b.setAttribute('aria-pressed', String(i === selected && !done));
          b.classList.toggle('cruz__dica--certa', solved.has(i));
          word.textContent = solved.has(i) ? palavras[i].palavra : '';
          state.textContent = solved.has(i) ? `, ${TEXT.solved}` : '';
        });
      };

      /** Escolhe uma palavra: o campo mostra o que já foi escrito nela (ou a palavra, se já está certa). */
      const select = (i: number, focusInput: boolean): void => {
        selected = i;
        fresh = null;
        const isSolved = solved.has(i);
        input.value = isSolved ? palavras[i].palavra : drafts[i];
        input.readOnly = isSolved;
        check.hidden = isSolved;
        render();
        if (isSolved) showFeedback('certo', TEXT.reviewTitle(palavras[i].palavra), palavras[i].explicacao);
        else feedback.hidden = true;
        if (focusInput) input.focus();
      };

      /** A próxima palavra que falta, na ordem das dicas (volta para o começo no fim da lista). */
      const nextUnsolved = (from: number): number => {
        const start = clueOrder.indexOf(from);
        for (let step = 1; step <= clueOrder.length; step++) {
          const i = clueOrder[(start + step) % clueOrder.length];
          if (!solved.has(i)) return i;
        }
        return from;
      };

      const confer = (): void => {
        const i = selected;
        if (solved.has(i) || done) return;
        const typed = typedWord(input.value);
        const size = words[i].length;
        if (typed.length === 0) {
          showFeedback('dica', '', TEXT.empty);
          panel.say(TEXT.empty);
          return;
        }
        if (typed.length !== size) {
          // Letras a menos ou a mais: só avisa o tamanho (não conta como tentativa errada).
          showFeedback('errado', TEXT.lengthTitle, TEXT.lengthText(size, typed.length));
          panel.say(`${TEXT.lengthTitle}. ${TEXT.lengthText(size, typed.length)}`);
          return;
        }
        if (typed !== words[i]) {
          wrongOnce = true;
          showFeedback('errado', TEXT.wrongTitle, TEXT.wrongText);
          panel.say(`${TEXT.wrongTitle}. ${TEXT.wrongText}`);
          return;
        }
        solved.add(i);
        drafts[i] = palavras[i].palavra;
        const title = TEXT.rightTitle(palavras[i].palavra);
        const text = palavras[i].explicacao;
        if (solved.size === palavras.length) {
          done = true;
          answer.hidden = true;
          action.hidden = false;
          footer.classList.remove('atividade__rodape--vazio');
          fresh = i;
          render();
          showFeedback('certo', title, text);
          panel.say(`${title} ${text} ${TEXT.allDone}`);
          action.focus();
          return;
        }
        // Passa para a próxima que falta. O foco fica onde estava: no campo, dá para escrever a próxima.
        const next = nextUnsolved(i);
        select(next, document.activeElement === input);
        fresh = i;
        render();
        showFeedback('certo', title, text);
        panel.say(`${title} ${text} ${TEXT.now(spokenClue(next))}`);
      };

      input.addEventListener('input', () => {
        if (solved.has(selected)) return;
        drafts[selected] = input.value;
        render();
      });
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        confer();
      });
      check.addEventListener('click', () => confer());
      // A ajuda não conta como erro: não mexe no acerto de primeira.
      reveal.addEventListener('click', () => {
        const i = selected;
        const left = missing(i);
        if (done || solved.has(i) || left.length <= 1) return;
        const k = left[0];
        const p = places[i];
        const row = p.vertical ? p.row + k : p.row;
        const col = p.vertical ? p.col : p.col + k;
        revealed.add(`${row},${col}`);
        render();
        const said = TEXT.revealed(k + 1, grid.letters[row][col] as string);
        showFeedback('dica', '', said);
        panel.say(said);
        // Era a última letra que dava para mostrar: o botão some, e o foco vai para o campo.
        if (reveal.hidden) input.focus({ preventScroll: true });
      });

      const finish = (): void => {
        this.onRight();
        const items = clueOrder.map((i) => ({ title: palavras[i].palavra, note: null, explanation: palavras[i].explicacao, right: true }));
        panel.showResult(true, TEXT.allDone, [resultList(items, false)], () => {
          panel.close();
          resolve({ firstTry: !wrongOnce });
        });
      };

      render();
      if (wide) {
        // "Continuar" no pé da coluna, à direita, como no caça-palavras.
        const side = el('div', 'cruz__lado');
        side.append(panel.instruction, counter, feedback, answer, clues, panel.notice, action);
        const layout = el('div', 'cruz__layout');
        layout.append(side, gridBox);
        panel.show(layout);
      } else {
        panel.show(panel.instruction, counter, gridBox, feedback, answer, clues, panel.notice, footer);
      }
      // No toque, o foco vai para a primeira dica (o teclado da tela só abre quando o aluno toca no campo).
      if (matches(TOUCH_QUERY)) clueEls.get(selected)?.b.focus({ preventScroll: true });
      else input.focus({ preventScroll: true });
    });
  }
}
