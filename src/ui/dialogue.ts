import type { Question } from '../missions/content';
import { cssColor, type IconId } from '../world/icons';
import type { InstitutionId } from '../world/institutions';
import { avatarSvg } from './avatars';
import { badge, openModal, textEl, uid } from './cards';

export interface Speaker {
  /** Nome do personagem (ex.: "Marta"). */
  nome: string;
  /** Função (ex.: "agente da Defesa Civil"). */
  funcao: string;
  color: number;
  icon: IconId;
  /** De quem é o rosto desenhado (src/ui/avatars.ts): o personagem da instituição. */
  avatar: InstitutionId;
}

// Textos da interface do diálogo (não são conteúdo educativo).
const TEXT = {
  next: 'Continuar',
  answer: 'Responder',
  question: 'Pergunta',
  action: 'O que você faz agora?',
  right: 'Resposta certa!',
  wrong: 'Não foi a melhor escolha',
  retry: 'Tentar de novo',
  done: 'Continuar',
} as const;

/** Embaralha uma cópia da lista (Fisher–Yates). */
export function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function button(label: string, className: string): HTMLButtonElement {
  const b = textEl('button', className, label);
  b.type = 'button';
  return b;
}

/**
 * Caixa de diálogo no rodapé, estilo visual novel: falas do personagem,
 * depois a pergunta (se houver). Errar mostra a explicação e deixa tentar de novo.
 */
export class DialogueBox {
  private readonly root: HTMLElement;
  private readonly onRight: () => void;

  /** `onRight`: chamado quando o jogador acerta a pergunta (ex.: tocar o som de acerto). */
  constructor(root: HTMLElement, onRight: () => void = () => {}) {
    this.root = root;
    this.onRight = onRight;
  }

  /**
   * Mostra as falas e a pergunta. Resolve com `firstTry` = acertou na primeira tentativa.
   * Sem pergunta (missão com atividade), fecha depois da última fala, com `firstTry` = true.
   */
  run(speaker: Speaker, falas: readonly string[], question: Question | null): Promise<{ firstTry: boolean }> {
    return new Promise((resolve) => {
      const box = document.createElement('div');
      box.className = 'dialogo';
      box.style.setProperty('--cor-inst', cssColor(speaker.color));

      const header = document.createElement('div');
      header.className = 'dialogo__cabecalho';
      const nameId = uid('dialogo-nome');
      const names = document.createElement('div');
      const name = textEl('p', 'dialogo__nome', speaker.nome);
      name.id = nameId;
      names.append(name, textEl('p', 'dialogo__funcao', speaker.funcao));
      // O rosto de quem fala, com o selo da instituição no canto.
      const face = document.createElement('div');
      face.className = 'avatar';
      face.innerHTML = avatarSvg(speaker.avatar);
      face.append(badge(speaker.icon, speaker.color, 'selo selo--pequeno avatar__selo'));
      face.addEventListener('animationend', () => face.classList.remove('avatar--fala'));
      header.append(face, names);

      const body = document.createElement('div');
      body.className = 'dialogo__corpo';
      body.setAttribute('aria-live', 'polite');
      const actions = document.createElement('div');
      actions.className = 'dialogo__acoes';
      box.append(header, body, actions);

      const modal = openModal(this.root, box, { labelledBy: nameId, variant: 'dialogue' });

      // 1) Falas, uma por vez.
      let line = 0;
      const showLine = (): void => {
        body.replaceChildren(textEl('p', 'dialogo__texto', falas[line]));
        // A cada fala, o rosto dá um pulinho (o CSS desliga com prefers-reduced-motion).
        face.classList.remove('avatar--fala');
        void face.offsetWidth;
        face.classList.add('avatar--fala');
        const last = line === falas.length - 1;
        const next = button(last && question ? TEXT.answer : TEXT.next, 'botao botao--primario');
        next.dataset.autofocus = '';
        next.addEventListener('click', () => {
          line += 1;
          if (line < falas.length) {
            showLine();
          } else if (question) {
            showQuestion(question);
          } else {
            modal.close();
            resolve({ firstTry: true });
          }
        });
        actions.replaceChildren(next);
        modal.focusFirst();
      };

      // 2) Pergunta com alternativas embaralhadas.
      let attempts = 0;
      const showQuestion = (question: Question): void => {
        const kicker = textEl('p', 'dialogo__kicker', question.tipo === 'acao' ? TEXT.action : TEXT.question);
        const statement = textEl('p', 'dialogo__texto', question.enunciado);
        const list = document.createElement('div');
        list.className = 'dialogo__alternativas';
        const feedback = document.createElement('div');
        feedback.className = 'dialogo__retorno';
        feedback.hidden = true;
        body.replaceChildren(kicker, statement, list, feedback);
        actions.replaceChildren();

        const options = shuffled(question.alternativas.map((alt, index) => ({ alt, index })));
        const buttons: HTMLButtonElement[] = [];
        for (const { alt, index } of options) {
          const b = button(alt.texto, 'botao botao--alternativa');
          buttons.push(b);
          b.addEventListener('click', () => {
            attempts += 1;
            const right = index === question.correta;
            for (const other of buttons) other.disabled = true;
            b.classList.add(right ? 'botao--certa' : 'botao--errada');
            if (right) this.onRight();
            else b.dataset.tried = '';

            feedback.hidden = false;
            feedback.className = `dialogo__retorno ${right ? 'dialogo__retorno--certo' : 'dialogo__retorno--errado'}`;
            feedback.replaceChildren(
              textEl('p', 'dialogo__retorno-titulo', right ? TEXT.right : TEXT.wrong),
              textEl('p', 'dialogo__retorno-texto', alt.explicacao),
            );

            const after = button(right ? TEXT.done : TEXT.retry, 'botao botao--primario');
            after.dataset.autofocus = '';
            after.addEventListener('click', () => {
              if (right) {
                modal.close();
                resolve({ firstTry: attempts === 1 });
                return;
              }
              // Tenta de novo: a alternativa errada continua bloqueada.
              feedback.hidden = true;
              actions.replaceChildren();
              for (const other of buttons) other.disabled = other.dataset.tried !== undefined;
              buttons.find((o) => !o.disabled)?.focus();
            });
            actions.replaceChildren(after);
            after.focus();
          });
          list.append(b);
        }
        buttons[0]?.focus();
      };

      showLine();
    });
  }
}
