import type { MapaCasaActivity, RiskArea } from '../missions/content';
import { textEl, uid } from '../ui/cards';
import type { ActivityResult, ActivityTheme } from './activities';
import { button, el, openActivityPanel, resultList } from './activityPanel';
import { type HomeChoice, homeMap, homeMapSvg } from './homeMapScene';

// Textos da interface (não são conteúdo educativo: esse fica em content/atividades.json).
const TEXT = {
  pick: 'Toque no número da sua casa.',
  areasLegend: 'Áreas de risco',
  housesLegend: 'Casas do mapa',
  houseName: (street: string) => `Casa perto da ${street}`,
  notTried: 'Ainda não escolhida',
  notHome: 'Não é a sua casa',
  home: 'Sua casa',
  outside: 'Fora das áreas de risco',
  stateWithArea: (state: string, area: string) => `${state} · ${area}`,
  notHomeTitle: 'Essa não é a sua casa.',
  homeTitle: 'Esta é a sua casa!',
  houseLabel: (n: number, name: string, state: string) => `${n}. ${name} (${state})`,
  said: (title: string, name: string, text: string) => `${name}: ${title} ${text}`,
  next: 'Continuar',
} as const;

/** Tela larga: o mapa à esquerda e a legenda ao lado, como no caça-palavras. */
const WIDE_QUERY = '(min-width: 40rem)';

function isWideScreen(): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia(WIDE_QUERY).matches;
  } catch {
    return false;
  }
}

/**
 * Atividade `mapa-casa`: o mapa da cidade do jogo com as áreas de risco marcadas e algumas casas
 * numeradas (cada casa é um botão, então funciona só com teclado). O aluno toca na casa dele. Casa
 * errada mostra que não é a dele e se ela fica numa área de risco, e deixa tentar de novo (conta como
 * erro para o acerto de primeira). Achando a casa, aparece em que área ela fica e, depois, a conclusão.
 */
export class HomeMapMinigame {
  private readonly root: HTMLElement;
  private readonly streets: ReadonlyMap<string, string>;
  private readonly onRight: () => void;

  /** `streets`: o nome de cada rua do mapa, pelo id (content/ruas.json). */
  constructor(root: HTMLElement, streets: ReadonlyMap<string, string>, onRight: () => void = () => {}) {
    this.root = root;
    this.streets = streets;
    this.onRight = onRight;
  }

  run(activity: MapaCasaActivity, theme: ActivityTheme): Promise<ActivityResult> {
    return new Promise((resolve) => {
      const { choices } = homeMap();
      const areaText = new Map<string, RiskArea>(activity.areas.map((a) => [a.id, a]));
      const wide = isWideScreen();
      const panel = openActivityPanel(this.root, theme, activity.titulo, activity.instrucao, { wide });
      /** Casas já tocadas (índices em `choices`). */
      const tried = new Set<number>();
      let found = false;
      let missed = false;

      const streetOf = (c: HomeChoice): string => this.streets.get(c.street) ?? c.street;
      const nameOf = (c: HomeChoice): string => TEXT.houseName(streetOf(c));
      const areaName = (c: HomeChoice): string => (c.area ? (areaText.get(c.area)?.nome ?? '') : TEXT.outside);
      const areaExplanation = (c: HomeChoice): string =>
        c.area ? (areaText.get(c.area)?.explicacao ?? '') : activity.foraDeRisco;

      // O mapa, com as casas (botões) por cima.
      const map = el('div', 'mapa mapa--cidade');
      map.innerHTML = homeMapSvg('mapa__desenho', uid('mapa-casa'));
      const houseButtons = choices.map((choice, i) => {
        const b = button(String(i + 1), 'mapa__ponto');
        b.style.left = `${choice.x}%`;
        b.style.top = `${choice.y}%`;
        b.addEventListener('click', () => tap(i));
        map.append(b);
        return b;
      });

      // Legenda das áreas: a amostra listrada (igual à do mapa) e o nome de cada área.
      const areasSection = el('section', 'atividade__secao mapa__secao-areas');
      const areasTitle = textEl('h3', 'atividade__secao-titulo', TEXT.areasLegend);
      areasTitle.id = uid('mapa-areas');
      areasSection.setAttribute('aria-labelledby', areasTitle.id);
      const areasList = el('ul', 'mapa__areas');
      for (const area of activity.areas) {
        const li = document.createElement('li');
        const swatch = el('span', `mapa__amostra mapa__amostra--${area.id}`);
        swatch.setAttribute('aria-hidden', 'true');
        li.append(swatch, textEl('span', 'mapa__legenda-nome', area.nome));
        areasList.append(li);
      }
      areasSection.append(areasTitle, areasList);

      // Legenda das casas (não é clicável): número, rua e o que já se sabe de cada uma. Texto curto, para
      // caber sem rolar (o título já diz que são casas); o botão no mapa leva o texto completo.
      const housesSection = el('section', 'atividade__secao');
      const housesTitle = textEl('h3', 'atividade__secao-titulo', TEXT.housesLegend);
      housesTitle.id = uid('mapa-casas');
      housesSection.setAttribute('aria-labelledby', housesTitle.id);
      const housesList = el('ol', 'mapa__legenda');
      const legendStates = choices.map((choice, i) => {
        const li = document.createElement('li');
        const state = textEl('span', 'mapa__legenda-estado', TEXT.notTried);
        const texts = el('span', 'mapa__legenda-texto');
        texts.append(textEl('span', 'mapa__legenda-nome', streetOf(choice)), state);
        li.append(textEl('span', 'mapa__legenda-numero', String(i + 1)), texts);
        housesList.append(li);
        return { li, state };
      });
      housesSection.append(housesTitle, housesList);

      // Rodapé fixo: a explicação da última casa tocada e, no fim, "Continuar".
      const feedback = el('div', 'dialogo__retorno mapa__retorno');
      const feedbackTitle = textEl('p', 'dialogo__retorno-titulo', '');
      const feedbackText = textEl('p', 'dialogo__retorno-texto', TEXT.pick);
      feedback.append(feedbackTitle, feedbackText);
      feedbackTitle.hidden = true;
      const action = button(TEXT.next, 'botao botao--primario');
      action.hidden = true;
      action.addEventListener('click', () => finish());
      /** Na tela larga, troca a instrução pelo retorno no primeiro toque (no celular, o retorno já está no rodapé). */
      let showFeedback = (): void => {};

      const stateOf = (i: number): string => {
        if (!tried.has(i)) return TEXT.notTried;
        return TEXT.stateWithArea(choices[i].isHome ? TEXT.home : TEXT.notHome, areaName(choices[i]));
      };
      /** Na legenda, a casa que não é a do jogador mostra só a área (o número já fica apagado). */
      const legendStateOf = (i: number): string =>
        tried.has(i) && !choices[i].isHome ? areaName(choices[i]) : stateOf(i);

      const render = (): void => {
        choices.forEach((choice, i) => {
          const known = tried.has(i);
          const b = houseButtons[i];
          b.classList.toggle('mapa__ponto--casa', known && choice.isHome);
          b.classList.toggle('mapa__ponto--visto', known && !choice.isHome);
          b.setAttribute('aria-label', TEXT.houseLabel(i + 1, nameOf(choice), stateOf(i)));
          const { li, state } = legendStates[i];
          state.textContent = legendStateOf(i);
          li.className = !known ? '' : choice.isHome ? 'mapa__legenda--casa' : 'mapa__legenda--visto';
        });
        action.hidden = !found;
      };

      const tap = (i: number): void => {
        const choice = choices[i];
        const wasFound = found;
        tried.add(i);
        if (choice.isHome) found = true;
        else if (!found) missed = true;
        const title = choice.isHome ? TEXT.homeTitle : TEXT.notHomeTitle;
        const text = areaExplanation(choice);
        feedback.className = `dialogo__retorno mapa__retorno ${choice.isHome ? 'dialogo__retorno--certo' : 'dialogo__retorno--errado'}`;
        feedbackTitle.hidden = false;
        feedbackTitle.textContent = `${title} ${areaName(choice)}.`;
        feedbackText.textContent = text;
        showFeedback();
        render();
        panel.say(TEXT.said(`${title} ${areaName(choice)}.`, nameOf(choice), text));
        // Achou a casa: o foco vai para "Continuar" (a explicação continua à vista).
        if (found && !wasFound) action.focus();
      };

      const finish = (): void => {
        this.onRight();
        // No resumo, cada área de risco do mapa, com "!".
        const items = activity.areas.map((area) => ({ title: area.nome, note: null, explanation: area.explicacao, right: false }));
        panel.showResult(true, activity.conclusao, [resultList(items, false)], () => {
          panel.close();
          resolve({ firstTry: !missed });
        });
      };

      render();
      if (wide) {
        // Sem rodapé fixo: a legenda, o retorno e "Continuar" ficam na coluna ao lado do mapa, sem rolar.
        // O retorno toma o lugar da instrução no primeiro toque; "Continuar" fica no pé da coluna.
        const side = el('div', 'mapa__lado');
        feedback.hidden = true;
        showFeedback = () => {
          panel.instruction.hidden = true;
          feedback.hidden = false;
        };
        side.append(panel.instruction, feedback, areasSection, housesSection, panel.notice, action);
        const layout = el('div', 'mapa__layout');
        layout.append(map, side);
        panel.show(layout);
      } else {
        panel.show(panel.instruction, map, areasSection, housesSection, panel.footer(feedback, action, panel.notice));
      }
      houseButtons[0]?.focus();
    });
  }
}
