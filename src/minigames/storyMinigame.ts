import type { ChamadaActivity, HistoriaActivity, StoryMoment } from '../missions/content';
import { shuffled } from '../ui/dialogue';
import { textEl } from '../ui/cards';
import type { ActivityResult, ActivityTheme } from './activities';
import { button, el, openActivityPanel, PANEL_TEXT, resultList } from './activityPanel';
import { storyIconSvg } from './storyIcons';

// Textos da interface (não são conteúdo educativo: esse fica em content/atividades.json).
const TEXT = {
  moment: (n: number, total: number) => `Momento ${n} de ${total}`,
  right: 'Resposta certa!',
  wrong: 'Não foi a melhor escolha',
  next: 'Continuar',
  phoneLabel: 'Tela do celular',
  calling: 'Ligação',
  dialing: 'Escolha o número',
  pickUp: 'Pegar o celular',
  inCall: 'Em ligação',
  conversation: 'Conversa',
  you: 'Você',
  said: (who: string, texto: string) => `${who}: ${texto}`,
  answered: (titulo: string, explicacao: string) => `${titulo}${/[.!?]$/.test(titulo) ? '' : '.'} ${explicacao}`,
  storyDone: 'Você passou por todos os momentos da história.',
  callDone: 'Você terminou a ligação.',
} as const;

/** Alternativa da história: um cartão com o desenho (o `icone` do conteúdo) e o texto. */
function optionCard(texto: string, icone: string | undefined): HTMLButtonElement {
  const b = el('button', 'botao atividade__opcao');
  b.type = 'button';
  const icon = el('span', 'atividade__opcao-icone');
  icon.innerHTML = storyIconSvg(icone);
  b.append(icon, textEl('span', 'atividade__opcao-texto', texto));
  return b;
}

// Desenhos do celular da ligação (SVG 24×24, na cor do texto).
const PHONE_ICONS = {
  sinal: 'M2 17H6V21H2Z M8 13H12V21H8Z M14 8H18V21H14Z M20 3H24V21H20Z',
  bateria: 'M1 6H20V18H1Z M3 8V16H18V8Z M4.5 9.5H14V14.5H4.5Z M21 9.5H23.5V14.5H21Z',
  telefone:
    'M6.6 10.8C8 13.6 10.4 15.9 13.2 17.4L15.4 15.2C15.7 14.9 16.1 14.8 16.4 14.9C17.5 15.3 18.8 15.5 20 15.5C20.6 15.5 21 15.9 21 16.5V20C21 20.6 20.6 21 20 21C10.6 21 3 13.4 3 4C3 3.4 3.4 3 4 3H7.5C8.1 3 8.5 3.4 8.5 4C8.5 5.2 8.7 6.5 9.1 7.6C9.2 7.9 9.1 8.3 8.8 8.6Z',
} as const;

/** Peça de enfeite do celular: o leitor de tela pula. Com `icon`, leva o desenho dentro. */
function phonePart(className: string, icon?: keyof typeof PHONE_ICONS): HTMLElement {
  const part = el('div', className);
  part.setAttribute('aria-hidden', 'true');
  if (icon) {
    part.innerHTML = `<svg viewBox="0 0 24 24" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="${PHONE_ICONS[icon]}"/></svg>`;
  }
  return part;
}

/** A hora da barra de status, como num celular de verdade. */
function clockText(): string {
  const now = new Date();
  return `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/** Um passo da atividade: um momento, e se as alternativas aparecem embaralhadas. */
interface Step {
  readonly moment: StoryMoment;
  readonly shuffle: boolean;
  /** `discagem`: a escolha do número da `chamada`. */
  readonly dial: boolean;
}

/**
 * Atividades `historia` e `chamada`: momentos seguidos de "O que você faz?", com a mesma lógica da
 * pergunta (alternativas embaralhadas; errar mostra a explicação e deixa tentar de novo, com a errada
 * bloqueada). A `chamada` tem cara de celular: primeiro a escolha do número (na ordem do arquivo, como
 * num teclado), depois a conversa com o atendente, em balões. Acerto de primeira = todos os momentos
 * certos na primeira tentativa.
 */
export class StoryMinigame {
  private readonly root: HTMLElement;
  private readonly onRight: () => void;

  constructor(root: HTMLElement, onRight: () => void = () => {}) {
    this.root = root;
    this.onRight = onRight;
  }

  run(activity: HistoriaActivity | ChamadaActivity, theme: ActivityTheme): Promise<ActivityResult> {
    return new Promise((resolve) => {
      const call = activity.tipo === 'chamada' ? activity : null;
      const isCall = call !== null;
      const steps: Step[] = [
        ...(call ? [{ moment: call.discagem, shuffle: false, dial: true }] : []),
        ...activity.momentos.map((moment) => ({ moment, shuffle: true, dial: false })),
      ];
      const panel = openActivityPanel(this.root, theme, activity.titulo, activity.instrucao);
      let current = 0;
      let allFirstTry = true;
      // A janela da atividade, enquanto mostra o celular.
      let box: Element | null = null;

      // Rodapé fixo: o botão "Continuar" ou "Tentar de novo" (escondido enquanto o aluno escolhe).
      const action = button(TEXT.next, 'botao botao--primario');
      action.hidden = true;
      // Na ligação, o botão fica dentro do celular, preso embaixo da tela.
      const footer = isCall ? el('div', 'atividade__celular-pe') : panel.footer();
      footer.append(action, panel.notice);
      let onAction: () => void = () => {};
      action.addEventListener('click', () => onAction());

      // Onde aparecem as alternativas e a explicação (nas duas caras). Na história, em grade de cartões com ícone.
      const options = el('div', isCall ? 'dialogo__alternativas' : 'atividade__grade');
      const feedback = el('div', 'dialogo__retorno');
      feedback.hidden = true;

      // História: um cartão por momento. Ligação: a tela do celular, que fica a mesma do começo ao fim.
      // As alternativas e a explicação entram só na tela que a atividade usa.
      const kicker = textEl('p', 'dialogo__kicker', '');
      // Bolinhas do progresso: só visuais (o "Momento X de Y" já diz o mesmo ao leitor de tela).
      const dots = el('ol', 'atividade__bolinhas');
      dots.setAttribute('aria-hidden', 'true');
      const progress = el('div', 'atividade__progresso');
      progress.append(kicker, dots);
      const situation = textEl('p', 'atividade__situacao atividade__pergunta', '');
      const storyStage = el('section', 'atividade__secao atividade__historia');
      if (!isCall) storyStage.append(progress, situation, options, feedback);

      const phone = el('section', 'atividade__celular atividade__celular--ligacao');
      phone.setAttribute('aria-label', TEXT.phoneLabel);
      const phoneTop = el('div', 'atividade__celular-topo');
      const phoneName = textEl('p', 'atividade__celular-nome', TEXT.calling);
      const phoneState = textEl('p', 'atividade__celular-estado', TEXT.dialing);
      phoneTop.append(phonePart('atividade__celular-avatar', 'telefone'), phoneName, phoneState);
      const log = el('ol', 'atividade__conversa');
      log.setAttribute('aria-label', TEXT.conversation);
      log.hidden = true;
      const dialText = textEl('p', 'atividade__situacao atividade__celular-pergunta', '');
      // O aparelho (botões do lado, câmera, barra de status e barra de baixo) envolve a conversa toda.
      // Só a conversa rola, dentro dele; com foco, rola também pelo teclado.
      const area = el('div', 'atividade__celular-area');
      const clock = phonePart('atividade__celular-relogio');
      if (isCall) {
        const status = phonePart('atividade__celular-status');
        const icons = phonePart('atividade__celular-icones');
        icons.append(phonePart('', 'sinal'), phonePart('', 'bateria'));
        status.append(clock, phonePart('atividade__celular-camera'), icons);
        area.tabIndex = 0;
        area.setAttribute('role', 'group');
        area.setAttribute('aria-label', TEXT.calling);
        area.append(log, dialText, options, feedback);
        const screen = el('div', 'atividade__celular-tela');
        screen.append(status, phoneTop, area, footer, phonePart('atividade__celular-barra'));
        phone.append(
          phonePart('atividade__celular-botao atividade__celular-botao--mais'),
          phonePart('atividade__celular-botao atividade__celular-botao--menos'),
          phonePart('atividade__celular-botao atividade__celular-botao--ligar'),
          screen,
        );
      }

      const bubble = (who: string, texto: string, mine: boolean): HTMLElement => {
        const li = el('li', `atividade__balao ${mine ? 'atividade__balao--voce' : 'atividade__balao--atendente'}`);
        li.append(textEl('span', 'atividade__balao-quem', who), textEl('span', '', texto));
        log.append(li);
        return li;
      };

      const showStep = (): void => {
        const { moment, shuffle, dial } = steps[current];
        let attempts = 0;
        feedback.hidden = true;
        action.hidden = true;
        options.hidden = false;
        options.classList.toggle('atividade__teclas', dial);
        clock.textContent = clockText();
        let said: HTMLElement | null = null;

        if (!call) {
          kicker.textContent = TEXT.moment(current + 1, steps.length);
          dots.replaceChildren(
            ...steps.map((_, i) =>
              el('li', i < current ? 'atividade__bolinha atividade__bolinha--feita' : i === current ? 'atividade__bolinha atividade__bolinha--agora' : 'atividade__bolinha'),
            ),
          );
          situation.textContent = moment.situacao;
          // Cada momento da história começa no alto da janela.
          panel.show(panel.instruction, storyStage, footer);
          panel.say(moment.situacao);
        } else if (dial) {
          dialText.textContent = moment.situacao;
          panel.say(moment.situacao);
        } else {
          dialText.hidden = true;
          log.hidden = false;
          said = bubble(call.atendente, moment.situacao, false);
          panel.say(TEXT.said(call.atendente, moment.situacao));
        }

        const list = moment.alternativas.map((alt, index) => ({ alt, index }));
        const buttons: HTMLButtonElement[] = [];
        for (const { alt, index } of shuffle ? shuffled(list) : list) {
          const b = call ? button(alt.texto, dial ? 'botao atividade__tecla' : 'botao botao--alternativa') : optionCard(alt.texto, alt.icone);
          buttons.push(b);
          b.addEventListener('click', () => {
            attempts += 1;
            const right = index === moment.correta;
            for (const other of buttons) other.disabled = true;
            b.classList.add(right ? 'botao--certa' : 'botao--errada');
            if (!right) b.dataset.tried = '';
            const title = right ? TEXT.right : TEXT.wrong;
            feedback.className = `dialogo__retorno ${right ? 'dialogo__retorno--certo' : 'dialogo__retorno--errado'}`;
            feedback.replaceChildren(
              textEl('p', 'dialogo__retorno-titulo', title),
              textEl('p', 'dialogo__retorno-texto', alt.explicacao),
            );
            feedback.hidden = false;
            panel.say(TEXT.answered(title, alt.explicacao));

            if (right) {
              if (attempts > 1) allFirstTry = false;
              // Na ligação, a resposta certa vira o balão do aluno, e as alternativas saem da tela.
              if (call && !dial) {
                bubble(TEXT.you, alt.texto, true);
                options.hidden = true;
              }
              if (call && dial) {
                phoneName.textContent = call.atendente;
                phoneState.textContent = TEXT.inCall;
              }
            }
            action.textContent = right ? TEXT.next : PANEL_TEXT.retry;
            action.hidden = false;
            onAction = right ? nextStep : retry;
            action.focus();
            // A explicação fica à vista, acima do rodapé fixo (sem rolar a tela à mão).
            feedback.scrollIntoView({ block: 'nearest' });
          });
        }
        options.replaceChildren(...buttons);

        // Tenta de novo: a alternativa errada continua bloqueada.
        const retry = (): void => {
          feedback.hidden = true;
          action.hidden = true;
          panel.say('');
          for (const b of buttons) b.disabled = b.dataset.tried !== undefined;
          buttons.find((b) => !b.disabled)?.focus();
        };

        if (!call) {
          buttons[0]?.focus();
          return;
        }
        // Na ligação, a conversa desce até a fala nova, com a primeira resposta à vista.
        buttons[0]?.focus({ preventScroll: true });
        said?.scrollIntoView({ block: 'start' });
        if (said) buttons[0]?.scrollIntoView({ block: 'nearest' });
      };

      const nextStep = (): void => {
        current += 1;
        if (current < steps.length) {
          showStep();
          return;
        }
        this.onRight();
        const items = steps.map(({ moment }) => {
          const alt = moment.alternativas[moment.correta];
          return { title: moment.situacao, note: alt.texto, explanation: alt.explicacao, right: true };
        });
        // O resultado volta à janela comum.
        box?.classList.remove('atividade--ligacao');
        panel.showResult(true, isCall ? TEXT.callDone : TEXT.storyDone, [resultList(items, true)], () => {
          panel.close();
          resolve({ firstTry: allFirstTry });
        });
      };

      if (!isCall) {
        showStep();
        return;
      }
      // Ligação: primeiro a explicação (com o endereço), depois só o celular (o endereço não fica à vista).
      const pickUp = button(TEXT.pickUp, 'botao botao--primario');
      pickUp.addEventListener('click', () => {
        panel.show(phone);
        box = phone.closest('.atividade');
        box?.classList.add('atividade--ligacao');
        showStep();
      });
      panel.show(panel.instruction, panel.footer(pickUp));
      pickUp.focus();
    });
  }
}
