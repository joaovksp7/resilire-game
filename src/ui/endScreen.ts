import { FEEDBACK_FORM_URL } from '../config';
import type { GameContent, Mission } from '../missions/content';
import type { MissionManager } from '../missions/missionManager';
import { prefersReducedMotion } from '../player/character';
import { type Team, teamLabel } from '../player/team';
import { cssColor } from '../world/icons';
import { INSTITUTION_STYLES } from '../world/institutions';
import { confirmRestart, medal, openModal, screenTitle, textEl, uiButton } from './cards';
import { confettiFrom, confettiRain, countUp, partyLayer, rays, revealOnScroll, sparkBurst, sparkles } from './celebration';
import { PAWN } from './titleScene';

// Textos da interface (não são conteúdo educativo: o resumo vem do "aprendizado" de cada missão).
const TEXT = {
  kicker: 'Caminho da Prevenção completo!',
  title: 'Você completou todas as missões!',
  teamTitle: 'A equipe completou todas as missões!',
  moreConfetti: 'Soltar mais confete',
  of: (total: number) => `de ${total}`,
  pinsLabel: 'pins conquistados',
  firstTryLabel: 'acertos de primeira',
  teamFirstTryLabel: 'acertos de primeira da equipe',
  pins: (n: number, total: number) => `Pins conquistados: ${n} de ${total}`,
  firstTry: (n: number, total: number) => `Acertos de primeira: ${n} de ${total}`,
  teamFirstTry: (n: number, total: number) => `Acertos de primeira da equipe: ${n} de ${total}`,
  pinsTitle: 'Seus pins',
  teamPinsTitle: 'Pins da equipe',
  start: 'Partida',
  finish: 'Chegada!',
  firstTryMark: 'Acerto de primeira',
  foundBy: (name: string) => `Buscado por ${name}`,
  placeActivity: (lugar: string, atividade: string) => `${lugar} · ${atividade}`,
  question: 'Pergunta',
  learnedTitle: 'O que você aprendeu',
  teamLearnedTitle: 'O que a equipe aprendeu',
  rate: 'Avaliar o jogo',
  rateHint: '(abre em nova aba)',
  playAgain: 'Jogar de novo',
  close: 'Fechar',
} as const;

/** Tempo entre uma parada e outra do caminho (ms): a rua se desenha e os pins são carimbados nesse ritmo. */
const STEP_MS = 220;
/** Espera antes da primeira parada do caminho (ms). */
const PATH_START_MS = 250;

/** Pontas da estrela da medalha (5 pontas, centro em cx, cy). */
function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return points.join(' ');
}

/** Medalha desenhada com SVG: fita azul e vermelha, disco dourado e estrela. Só enfeite (sem texto). */
const MEDAL = `<svg viewBox="0 0 120 140" aria-hidden="true" focusable="false">
  <polygon points="26,0 52,0 72,62 46,62" fill="#34508a"/>
  <polygon points="68,0 94,0 74,62 48,62" fill="#c8553d"/>
  <polygon points="52,0 68,0 60,26" fill="#1b2a35" opacity="0.25"/>
  <circle cx="60" cy="94" r="42" fill="#c98a00"/>
  <circle cx="60" cy="94" r="37" fill="#ffc23d"/>
  <circle cx="60" cy="94" r="29" fill="#ffd766" stroke="#e0a300" stroke-width="3"/>
  <polygon points="${starPoints(60, 95, 19, 8)}" fill="#fff6d6" stroke="#c98a00" stroke-width="2" stroke-linejoin="round"/>
  <path d="M33 74 A37 37 0 0 1 52 60" fill="none" stroke="#fff6d6" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
</svg>`;

/** Anel do placar de pins: enche até onde --fim manda (o CSS anima). */
const RING_LENGTH = 113.1; // 2π × 18
const RING = `<svg class="fim__anel" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
  <circle cx="22" cy="22" r="18" class="fim__anel-fundo"/>
  <circle cx="22" cy="22" r="18" class="fim__anel-cheio" stroke-dasharray="${RING_LENGTH}"/>
  <path class="fim__anel-pin" fill-rule="evenodd" d="M22 11a7 7 0 0 1 7 7c0 5-7 13-7 13s-7-8-7-13a7 7 0 0 1 7-7Z M22 15a3 3 0 1 0 0 6a3 3 0 1 0 0-6Z"/>
</svg>`;

/** Estrela do placar de acertos de primeira. */
const STAR = `<svg class="fim__estrela" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
  <polygon points="${starPoints(24, 25, 21, 10)}" fill="#ffc23d" stroke="#1b2a35" stroke-width="3" stroke-linejoin="round"/>
</svg>`;

/** Bandeira quadriculada da chegada, no fim do caminho. */
const FLAG = `<svg class="fim__bandeira" viewBox="0 0 40 48" aria-hidden="true" focusable="false">
  <rect x="6" y="4" width="4" height="42" rx="2" fill="#1b2a35"/>
  <g class="fim__bandeira-pano">
    <path d="M10 6h24l-5 8 5 8H10Z" fill="#ffffff" stroke="#1b2a35" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M10 6h6v5h-6Z M22 6h6v5h-6Z M16 11h6v5h-6Z M10 16h6v6h-6Z M22 16h6v6h-6Z" fill="#1b2a35"/>
  </g>
</svg>`;

/** Sons da tela final (src/audio/sound.ts). */
export interface EndScreenSounds {
  /** Fanfarra ao abrir a tela. */
  finale(): void;
  /** Um pin carimbado no caminho (0 = primeiro): cada um, uma nota mais aguda. */
  chime(step: number): void;
  /** A chegada do caminho e o "mais confete". */
  pin(): void;
}

/** O que o jogador escolheu na tela final. */
export type EndChoice = 'fechar' | 'jogar-de-novo';

/** Escreve o título palavra por palavra, para cada uma entrar com um pulo (o CSS usa --ordem). */
function popWords(el: HTMLElement, text: string): void {
  el.replaceChildren();
  text.split(' ').forEach((word, i) => {
    if (i > 0) el.append(' ');
    const span = textEl('span', 'fim__palavra', word);
    span.style.setProperty('--ordem', String(i));
    el.append(span);
  });
}

/**
 * Tela final: a comemoração (medalha, raios, confete, fogos e fanfarra), a equipe pulando, o placar
 * de pins e de acertos de primeira contando, o Caminho da Prevenção com os pins carimbados um a um
 * e o resumo em tópicos do que foi aprendido em cada eixo. Em equipe, mostra os nomes e quem buscou
 * cada pin, sem ranking nem vencedor. "Jogar de novo" pede confirmação antes de apagar o progresso.
 * Com prefers-reduced-motion, tudo aparece parado e sem confete.
 */
export class EndScreen {
  private readonly root: HTMLElement;
  private readonly content: GameContent;
  private readonly manager: MissionManager;
  /** A equipe de agora. */
  private readonly team: () => Team;
  private readonly sounds: EndScreenSounds;

  constructor(root: HTMLElement, content: GameContent, manager: MissionManager, team: () => Team, sounds: EndScreenSounds) {
    this.root = root;
    this.content = content;
    this.manager = manager;
    this.team = team;
    this.sounds = sounds;
  }

  /** "Defesa Civil · Mapa de risco": o lugar da missão e a atividade (ou "Pergunta"), com os nomes de content/. */
  private placeActivity(mission: Mission): string {
    const lugar = this.content.institutions.get(mission.instituicao)?.nome ?? '';
    const activity = mission.atividade !== undefined ? this.content.activities.get(mission.atividade) : undefined;
    const atividade =
      activity === undefined ? TEXT.question : activity.tipo === 'mochila' ? this.content.kit.titulo : activity.titulo;
    return TEXT.placeActivity(lugar, atividade);
  }

  /** Os peões da equipe pulando, cada um com a sua cor (e o nome, em equipe). */
  private crew(team: Team, inTeam: boolean): HTMLElement[] {
    const row = document.createElement('div');
    row.className = 'fim__equipe';
    row.setAttribute('aria-hidden', 'true');
    for (const player of team) {
      const item = document.createElement('div');
      item.className = 'fim__jogador';
      item.style.setProperty('--cor-peao', cssColor(player.color));
      item.style.setProperty('--ordem', String(player.number - 1));
      const art = document.createElement('span');
      art.className = 'fim__peao';
      art.innerHTML = PAWN;
      item.append(art);
      if (inTeam) item.append(textEl('span', 'fim__nome', player.name));
      row.append(item);
    }
    // Para o leitor de tela, os nomes numa frase só ("Ana, Bia e Caio").
    return inTeam ? [row, textEl('p', 'so-leitor', teamLabel(team))] : [row];
  }

  /** Um número do placar: o desenho, o número contando e o rótulo. O leitor de tela lê a frase inteira. */
  private stat(art: string, value: number, total: number, label: string, spoken: string, kind: string): HTMLElement {
    const box = document.createElement('div');
    box.className = `fim__numero fim__numero--${kind}`;
    const visual = document.createElement('div');
    visual.className = 'fim__numero-visual';
    visual.setAttribute('aria-hidden', 'true');
    visual.innerHTML = art;
    const valueEl = textEl('span', 'fim__numero-valor', String(value));
    const line = document.createElement('span');
    line.className = 'fim__numero-linha';
    line.append(valueEl, textEl('span', 'fim__numero-de', TEXT.of(total)));
    const words = document.createElement('span');
    words.className = 'fim__numero-texto';
    words.append(line, textEl('span', 'fim__numero-rotulo', label));
    visual.append(words);
    box.append(visual, textEl('p', 'so-leitor', spoken));
    countUp(valueEl, value, 1200, 700);
    return box;
  }

  /** Abre a tela. Resolve com a escolha: fechar (voltar à cidade) ou jogar de novo (já confirmado). */
  open(): Promise<EndChoice> {
    return new Promise((resolve) => {
      const { manager, content, sounds } = this;
      const team = this.team();
      const inTeam = team.length > 1;
      const calm = prefersReducedMotion();
      const timers: number[] = [];
      const later = (ms: number, fn: () => void): void => {
        timers.push(window.setTimeout(fn, ms));
      };

      const panel = document.createElement('div');
      panel.className = 'painel painel--largo fim';

      // Topo de comemoração: raios girando atrás da medalha (um botão que solta mais confete),
      // o selo do caminho, o título entrando palavra por palavra e a equipe pulando.
      const hero = document.createElement('header');
      hero.className = 'fim__topo';
      const trophy = calm ? document.createElement('span') : uiButton('', 'fim__medalha');
      if (calm) trophy.className = 'fim__medalha';
      else trophy.setAttribute('aria-label', TEXT.moreConfetti);
      trophy.innerHTML = MEDAL;
      trophy.append(sparkles('fim__brilhos'));
      const titleText = inTeam ? TEXT.teamTitle : TEXT.title;
      const title = screenTitle('h2', 'painel__titulo fim__titulo', titleText);
      popWords(title, titleText);
      hero.append(rays('fim__raios'), trophy, textEl('p', 'fim__kicker', TEXT.kicker), title, ...this.crew(team, inTeam));

      // Placar: pins e acertos de primeira, contando a partir do zero.
      const done = manager.completedCount;
      const total = manager.total;
      const firstTry = manager.firstTryCount;
      const stats = document.createElement('div');
      stats.className = 'fim__numeros';
      const pinsStat = this.stat(RING, done, total, TEXT.pinsLabel, TEXT.pins(done, total), 'pins');
      pinsStat.style.setProperty('--fim', `${(RING_LENGTH * (1 - (total > 0 ? done / total : 0))).toFixed(1)}px`);
      stats.append(
        pinsStat,
        this.stat(
          STAR,
          firstTry,
          total,
          inTeam ? TEXT.teamFirstTryLabel : TEXT.firstTryLabel,
          (inTeam ? TEXT.teamFirstTry : TEXT.firstTry)(firstTry, total),
          'acertos',
        ),
      );

      // O Caminho da Prevenção: uma rua que se desenha, com uma placa por eixo e os pins carimbados
      // em ordem, da partida à chegada. Cada passo tem o seu atraso (--atraso).
      const road = document.createElement('div');
      road.className = 'fim__caminho';
      let step = 0;
      const nextDelay = (): number => PATH_START_MS + step++ * STEP_MS;
      const startSign = textEl('p', 'fim__marco fim__marco--partida', TEXT.start);
      startSign.style.setProperty('--atraso', `${nextDelay()}ms`);
      road.append(startSign);
      const stopDelays: number[] = [];
      for (const eixo of content.eixos) {
        const missions = manager.missions.filter((m) => m.eixo === eixo.id && manager.isCompleted(m.id));
        if (missions.length === 0) continue;
        const stretch = document.createElement('section');
        stretch.className = 'fim__trecho';
        const sign = textEl('h4', 'fim__placa', eixo.nome);
        sign.style.setProperty('--atraso', `${nextDelay()}ms`);
        const list = document.createElement('ol');
        list.className = 'fim__paradas';
        for (const mission of missions) {
          const style = INSTITUTION_STYLES[mission.instituicao];
          const delay = nextDelay();
          const item = document.createElement('li');
          item.className = 'fim__parada';
          item.style.setProperty('--atraso', `${delay}ms`);
          item.style.setProperty('--cor-selo', cssColor(style.color));
          const text = document.createElement('div');
          text.className = 'fim__parada-texto';
          text.append(textEl('span', 'fim__parada-nome', mission.titulo), textEl('span', 'fim__parada-info', this.placeActivity(mission)));
          const by = manager.foundBy(mission.id);
          const finder = inTeam && by !== null ? team[by] : undefined;
          if (finder) text.append(textEl('span', 'fim__parada-info', TEXT.foundBy(finder.name)));
          if (manager.wasFirstTry(mission.id)) {
            const mark = document.createElement('span');
            mark.className = 'fim__acerto';
            const star = textEl('span', 'fim__acerto-estrela', '★');
            star.setAttribute('aria-hidden', 'true');
            mark.append(star, TEXT.firstTryMark);
            text.append(mark);
          }
          item.append(medal(style.icon, style.color, 'medalha fim__parada-medalha'), text);
          list.append(item);
          stopDelays.push(delay);
        }
        stretch.append(sign, list);
        road.append(stretch);
      }
      const finishDelay = nextDelay();
      const finishSign = document.createElement('p');
      finishSign.className = 'fim__marco fim__marco--chegada';
      finishSign.style.setProperty('--atraso', `${finishDelay}ms`);
      finishSign.innerHTML = FLAG;
      finishSign.append(TEXT.finish);
      road.append(finishSign);
      // A rua leva o caminho todo para se desenhar.
      road.style.setProperty('--duracao', `${finishDelay}ms`);

      // Resumo por eixo, na ordem fixa dos eixos.
      const learned = document.createElement('div');
      learned.className = 'fim__resumo';
      const learnedBlocks: HTMLElement[] = [];
      for (const eixo of content.eixos) {
        const topics = manager.missions.filter((m) => m.eixo === eixo.id && manager.isCompleted(m.id));
        if (topics.length === 0) continue;
        const block = document.createElement('section');
        block.className = 'fim__eixo';
        const items = document.createElement('ul');
        items.className = 'fim__topicos';
        topics.forEach((mission, i) => {
          const li = textEl('li', '', mission.aprendizado);
          li.style.setProperty('--ordem', String(i));
          items.append(li);
        });
        block.append(textEl('h4', 'fim__eixo-nome', eixo.nome), items);
        learned.append(block);
        learnedBlocks.push(block);
      }

      // Avaliação: um link (leva a outra página), com cara de botão, aberto em nova aba para o jogo seguir aberto.
      const rate = document.createElement('a');
      rate.className = 'botao botao--secundario';
      rate.href = FEEDBACK_FORM_URL;
      rate.target = '_blank';
      rate.rel = 'noopener noreferrer';
      rate.append(TEXT.rate, textEl('span', 'so-leitor', ` ${TEXT.rateHint}`));
      const again = uiButton(TEXT.playAgain, 'botao botao--secundario');
      const close = uiButton(TEXT.close, 'botao botao--primario');
      const footer = document.createElement('div');
      footer.className = 'painel__rodape';
      footer.append(rate, again, close);

      panel.append(
        hero,
        stats,
        textEl('h3', 'painel__subtitulo', inTeam ? TEXT.teamPinsTitle : TEXT.pinsTitle),
        road,
        textEl('h3', 'painel__subtitulo', inTeam ? TEXT.teamLearnedTitle : TEXT.learnedTitle),
        learned,
        footer,
      );

      const finish = (choice: EndChoice): void => {
        for (const id of timers) window.clearTimeout(id);
        modal.close();
        resolve(choice);
      };
      const modal = openModal(this.root, panel, { labelledBy: title.id, variant: 'tela', onEscape: () => finish('fechar') });
      close.addEventListener('click', () => finish('fechar'));
      again.addEventListener('click', () => {
        void confirmRestart(this.root).then((yes) => {
          if (yes) finish('jogar-de-novo');
        });
      });

      // A festa: fanfarra, chuva de confete em duas ondas e três fogos de artifício.
      const layer = partyLayer(modal.element);
      sounds.finale();
      confettiRain(layer, { count: 70 });
      sparkBurst(layer, { x: '18%', y: '24%', delay: 500 });
      sparkBurst(layer, { x: '82%', y: '18%', delay: 1100 });
      sparkBurst(layer, { x: '50%', y: '10%', delay: 1700 });
      confettiRain(layer, { count: 40, delay: 2400 });
      if (!calm) {
        trophy.addEventListener('click', () => {
          confettiFrom(layer, trophy, { count: 36 });
          sparkBurst(layer, { x: `${Math.round(15 + Math.random() * 70)}%`, y: `${Math.round(10 + Math.random() * 25)}%` });
          sounds.pin();
        });
      }

      // O caminho só começa quando aparece na tela (no celular, depois de rolar): cada pin
      // carimbado toca uma nota, e a chegada solta confete.
      revealOnScroll(road, () => {
        if (calm) return;
        stopDelays.forEach((delay, i) => later(delay + 120, () => sounds.chime(i)));
        later(finishDelay + 250, () => {
          const flag = finishSign.querySelector<HTMLElement>('.fim__bandeira');
          if (flag) confettiFrom(layer, flag, { count: 30 });
          sounds.pin();
        });
      });
      for (const block of learnedBlocks) revealOnScroll(block);
    });
  }
}
