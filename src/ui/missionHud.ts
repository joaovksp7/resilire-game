import { destinationOf, type GameContent, type Mission } from '../missions/content';
import type { MissionManager } from '../missions/missionManager';
import type { Team } from '../player/team';
import { cssColor, ICONS, type IconId } from '../world/icons';
import { INSTITUTION_STYLES } from '../world/institutions';
import { badge, medal, modals, openModal, progressBar, screenTitle, type SoundSwitch, soundButton, textEl } from './cards';
import { confettiFrom, partyLayer, sparkBurst } from './celebration';

// Textos da interface (não são conteúdo educativo).
const TEXT = {
  missionOf: (n: number, total: number, eixo: string) => `Missão ${n} de ${total} · ${eixo}`,
  destination: (name: string) => `Destino: ${name}`,
  helping: 'Ajudando a equipe',
  nearest: (name: string) => `Mais perto: ${name}`,
  allDone: 'Todas as missões concluídas!',
  pinsButton: (n: number, total: number) => `Pins: ${n} de ${total}. Abrir painel de pins`,
  stripButton: (n: number, total: number) => `Faixa de pins: ${n} de ${total} conquistados. Abrir painel de pins`,
  panelTitle: 'Seus pins',
  teamPanelTitle: 'Pins da equipe',
  progress: (n: number, total: number) => `Pins: ${n} de ${total}`,
  eixoCount: (n: number, total: number) => `${n} de ${total}`,
  firstTry: (n: number, done: number) => `Acertos de primeira: ${n} de ${done}`,
  firstTryMark: 'Acerto de primeira',
  isNew: 'Novo!',
  inProgress: 'Em andamento',
  locked: (n: number) => `Missão ${n}`,
  lockedLabel: (n: number) => `Missão ${n}: ainda não conquistado`,
  close: 'Fechar',
  foundBy: (name: string) => `Buscado por ${name}`,
  activeTitle: 'Em andamento',
  activeItem: (player: string, mission: string, place: string) => `${player}: ${mission} (${place})`,
  helpingItem: (player: string) => `${player}: ajudando a equipe`,
} as const;

/** Desenho de pin (alfinete) para o botão do painel. */
const PIN_ICON =
  '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7Z M12 6a3 3 0 1 0 0 6a3 3 0 1 0 0-6Z"/></svg>';

/** Gota do pin da faixa (24×24); o ícone da instituição fica no círculo de cima. */
const STRIP_PIN = 'M12 1.5a8.5 8.5 0 0 1 8.5 8.5c0 6.2-8.5 12.5-8.5 12.5S3.5 16.2 3.5 10A8.5 8.5 0 0 1 12 1.5Z';

/** Um pin da faixa: a gota e o ícone. As cores vêm do CSS, pelo estado do pin (falta, em andamento, ganho). */
function stripPinSvg(icon: IconId): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="faixa-pins__gota" d="${STRIP_PIN}"/><svg x="6.6" y="4.6" width="10.8" height="10.8" viewBox="0 0 24 24"><path class="faixa-pins__icone" fill-rule="evenodd" d="${ICONS[icon]}"/></svg></svg>`;
}

/**
 * Barra da missão no topo (missão, eixo, destino), com a faixa dos pins embaixo (um por missão, que
 * fica colorido quando a equipe ganha o pin), o botão/painel de pins e o botão de som.
 * A barra mostra a missão do jogador da vez ou, para quem está ajudando, "Ajudando a equipe".
 * O "Começar de novo" fica no menu de pausa e na tela inicial.
 */
export class MissionHud {
  private readonly root: HTMLElement;
  private readonly content: GameContent;
  private readonly manager: MissionManager;
  /** A equipe de agora (muda ao começar um jogo novo). */
  private readonly team: () => Team;
  private readonly top: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly pinsButton: HTMLButtonElement;
  private readonly pinsCount: HTMLSpanElement;
  /** A faixa dos pins, embaixo da barra da missão: um pin por missão, na ordem de missions.json. */
  private readonly strip: HTMLButtonElement;
  private readonly stripPins = new Map<string, HTMLElement>();
  /** Pins que já aparecem coloridos na faixa (os outros ganham o pulinho de "novo" ao colorir). */
  private readonly colored = new Set<string>();
  /** Jogador da vez (posição na ordem da equipe). */
  private player = 0;
  /** Para quem está ajudando: a missão em andamento mais perto. */
  private nearest: Mission | null = null;
  /** Pins já mostrados no botão (para saber quando chegou um novo). */
  private shownCount = 0;
  private pulsePending = false;
  /** Quantos pins chegaram desde o último pulo do botão (o "+1" que sobe). */
  private gained = 0;
  /** Pins que já apareceram no painel: os outros ganham a etiqueta "Novo!". Só em memória. */
  private readonly seen = new Set<string>();

  constructor(root: HTMLElement, content: GameContent, manager: MissionManager, team: () => Team, sound: SoundSwitch) {
    this.root = root;
    this.content = content;
    this.manager = manager;
    this.team = team;

    this.bar = document.createElement('section');
    this.bar.className = 'hud-missao';

    this.pinsButton = document.createElement('button');
    this.pinsButton.type = 'button';
    this.pinsButton.className = 'botao-pins';
    this.pinsButton.setAttribute('aria-haspopup', 'dialog');
    // O alfinete dentro de um anel que enche conforme os pins chegam (--progresso, no render).
    this.pinsButton.innerHTML = `<span class="botao-pins__anel" aria-hidden="true">${PIN_ICON}</span>`;
    this.pinsCount = document.createElement('span');
    this.pinsButton.append(this.pinsCount);
    this.pinsButton.addEventListener('click', () => this.openPanel());
    this.pinsButton.addEventListener('animationend', () => this.pinsButton.classList.remove('botao-pins--novo'));

    // A faixa dos pins: os desenhos são só enfeite (aria-hidden); o rótulo do botão diz quantos são.
    this.strip = document.createElement('button');
    this.strip.type = 'button';
    this.strip.className = 'faixa-pins';
    this.strip.setAttribute('aria-haspopup', 'dialog');
    let lastEixo = '';
    for (const mission of manager.missions) {
      const pin = document.createElement('span');
      pin.className = 'faixa-pins__pin';
      // Um espacinho a mais entre os eixos.
      if (lastEixo && mission.eixo !== lastEixo) pin.classList.add('faixa-pins__pin--eixo');
      lastEixo = mission.eixo;
      const style = INSTITUTION_STYLES[mission.instituicao];
      pin.style.setProperty('--cor-selo', cssColor(style.color));
      pin.innerHTML = stripPinSvg(style.icon);
      pin.addEventListener('animationend', () => pin.classList.remove('faixa-pins__pin--novo'));
      this.stripPins.set(mission.id, pin);
      this.strip.append(pin);
    }
    this.strip.addEventListener('click', () => this.openPanel());

    const column = document.createElement('div');
    column.className = 'hud-coluna';
    column.append(this.bar, this.strip);

    this.top = document.createElement('div');
    this.top.className = 'hud-topo';
    this.top.append(column, this.pinsButton, soundButton(sound, 'botao-som', true).button);
    root.append(this.top);

    this.shownCount = manager.completedCount;
    // Pins de uma partida salva não contam como novos.
    for (const mission of manager.missions) {
      if (!manager.isCompleted(mission.id)) continue;
      this.seen.add(mission.id);
      this.colored.add(mission.id);
    }
    manager.onChange(() => this.render());
    modals.onChange((open) => {
      if (!open) this.schedulePulse();
    });
    this.render();
  }

  /** A barra do topo inteira (usada para a seta da borda não ficar por baixo e para o botão de pausa). */
  get element(): HTMLElement {
    return this.top;
  }

  /** Esconde a barra do topo (ex.: na tela inicial). */
  setVisible(visible: boolean): void {
    this.top.hidden = !visible;
  }

  /** Diz de quem é a vez e, para quem está ajudando, qual é a missão em andamento mais perto. */
  setTurn(player: number, nearest: Mission | null): void {
    this.player = player;
    this.nearest = nearest;
    this.render();
  }

  /** Linha do destino: selo da instituição e o texto. */
  private destinationLine(mission: Mission, label: (name: string) => string): HTMLElement {
    const place = destinationOf(this.content, mission, !this.manager.needsPickup(mission));
    const style = INSTITUTION_STYLES[mission.instituicao];
    const dest = document.createElement('p');
    dest.className = 'hud-missao__destino';
    dest.append(badge(style.icon, style.color, 'selo selo--pequeno'), document.createTextNode(label(place?.nome ?? '')));
    return dest;
  }

  render(): void {
    const { manager, nearest } = this;
    const mission = manager.missionOf(this.player);
    const eixo = manager.currentEixo;
    if (!eixo) {
      this.bar.replaceChildren(textEl('p', 'hud-missao__titulo', TEXT.allDone));
    } else if (mission) {
      this.bar.replaceChildren(
        textEl('p', 'hud-missao__kicker', TEXT.missionOf(manager.positionOf(mission) + 1, manager.total, manager.eixoOf(mission).nome)),
        textEl('p', 'hud-missao__titulo', mission.titulo),
        this.destinationLine(mission, TEXT.destination),
      );
    } else {
      this.bar.replaceChildren(
        textEl('p', 'hud-missao__kicker', eixo.nome),
        textEl('p', 'hud-missao__titulo', TEXT.helping),
        ...(nearest && !manager.isCompleted(nearest.id) ? [this.destinationLine(nearest, TEXT.nearest)] : []),
      );
    }
    const count = manager.completedCount;
    if (count > this.shownCount) {
      this.gained += count - this.shownCount;
      this.pulsePending = true;
      this.schedulePulse();
    } else if (count < this.shownCount) {
      // Começou de novo: nada a comemorar, e os pins da próxima partida voltam a ser novos.
      this.pulsePending = false;
      this.gained = 0;
      this.seen.clear();
      this.colored.clear();
    }
    this.shownCount = count;
    this.renderStrip();
    this.pinsCount.textContent = `${manager.completedCount}/${manager.total}`;
    this.pinsButton.style.setProperty('--progresso', `${manager.total > 0 ? Math.round((count / manager.total) * 100) : 0}%`);
    this.pinsButton.setAttribute('aria-label', TEXT.pinsButton(manager.completedCount, manager.total));
  }

  /**
   * Estado de cada pin da faixa: cinza (falta), contorno na cor do lugar (em andamento) ou colorido
   * (ganho). Um pin ganho agora fica cinza até a comemoração (schedulePulse), quando colore com um pulo.
   */
  private renderStrip(): void {
    const { manager } = this;
    const active = new Set(manager.active.map((a) => a.mission.id));
    for (const mission of manager.missions) {
      const pin = this.stripPins.get(mission.id);
      if (!pin) continue;
      const won = manager.isCompleted(mission.id) && this.colored.has(mission.id);
      pin.classList.toggle('faixa-pins__pin--ganho', won);
      pin.classList.toggle('faixa-pins__pin--andamento', !won && active.has(mission.id));
    }
    this.strip.setAttribute('aria-label', TEXT.stripButton(manager.completedCount, manager.total));
  }

  /**
   * Pin novo: o botão de pins dá um pulinho, solta faíscas e um "+1" sobe dele, mas só com todas
   * as janelas fechadas. Depois do cartão do pin vêm outros cartões (eixo, missão), então a
   * comemoração fica para a volta à cidade.
   */
  private schedulePulse(): void {
    if (!this.pulsePending) return;
    // Espera a próxima janela abrir, se for abrir logo em seguida.
    window.setTimeout(() => {
      if (!this.pulsePending || modals.isOpen) return;
      this.pulsePending = false;
      const button = this.pinsButton;
      button.classList.remove('botao-pins--novo');
      void button.offsetWidth; // reinicia a animação
      button.classList.add('botao-pins--novo');
      if (this.gained > 0) {
        const plus = textEl('span', 'botao-pins__mais', `+${this.gained}`);
        plus.setAttribute('aria-hidden', 'true');
        plus.addEventListener('animationend', () => plus.remove());
        button.append(plus);
        // Sem animação (prefers-reduced-motion), o "+1" não teria animationend: sai sozinho.
        window.setTimeout(() => plus.remove(), 2000);
      }
      this.gained = 0;
      sparkBurst(button, { x: '1.5rem', y: '50%', size: 'pequeno' });
      // Na faixa, o pin novo ganha a cor com um pulinho.
      for (const mission of this.manager.missions) {
        if (!this.manager.isCompleted(mission.id) || this.colored.has(mission.id)) continue;
        this.colored.add(mission.id);
        this.stripPins.get(mission.id)?.classList.add('faixa-pins__pin--novo');
      }
      this.renderStrip();
    }, 0);
  }

  /** "Buscado por Ana", com 2 ou mais jogadores (null com 1 jogador ou sem pin). */
  private foundByText(missionId: string): string | null {
    const team = this.team();
    const by = this.manager.foundBy(missionId);
    const player = by === null ? undefined : team[by];
    return team.length > 1 && player ? TEXT.foundBy(player.name) : null;
  }

  /** Com 2 ou mais jogadores: cada jogador e a missão de que cuida (ou que está ajudando). */
  private activeSection(): HTMLElement | null {
    const { manager, content } = this;
    const team = this.team();
    if (team.length < 2 || manager.isFinished) return null;
    const list = document.createElement('ul');
    list.className = 'pins-andamento';
    for (const [index, player] of team.entries()) {
      const mission = manager.missionOf(index);
      const place = mission ? (destinationOf(content, mission, !manager.needsPickup(mission))?.nome ?? '') : '';
      // A bolinha na cor do peão, com o número do jogador (a cor nunca é a única pista).
      const dot = textEl('span', 'pins-andamento__peao', String(player.number));
      dot.style.setProperty('--cor-peao', cssColor(player.color));
      dot.setAttribute('aria-hidden', 'true');
      const item = document.createElement('li');
      item.append(dot, mission ? TEXT.activeItem(player.name, mission.titulo, place) : TEXT.helpingItem(player.name));
      list.append(item);
    }
    const section = document.createElement('section');
    section.className = 'painel__secao';
    section.append(textEl('h3', 'painel__subtitulo', TEXT.activeTitle), list);
    return section;
  }

  /** Um pin do álbum: conquistado (com "Novo!" e a estrela do acerto de primeira), em andamento ou ainda por conquistar. */
  private albumItem(mission: Mission, isNew: boolean): HTMLLIElement {
    const { manager } = this;
    const style = INSTITUTION_STYLES[mission.instituicao];
    const item = document.createElement('li');
    item.style.setProperty('--cor-selo', cssColor(style.color));
    const label = document.createElement('span');
    label.className = 'album__texto';

    if (manager.isCompleted(mission.id)) {
      item.className = `album__pin album__pin--ganho${isNew ? ' album__pin--novo' : ''}`;
      const art = medal(style.icon, style.color, 'medalha album__medalha');
      const firstTry = manager.wasFirstTry(mission.id);
      if (firstTry) art.append(textEl('span', 'medalha__estrela', '★'));
      label.append(textEl('span', 'album__nome', mission.titulo));
      const foundBy = this.foundByText(mission.id);
      if (foundBy) label.append(textEl('span', 'album__quem', foundBy));
      if (firstTry) label.append(textEl('span', 'so-leitor', TEXT.firstTryMark));
      if (isNew) label.append(textEl('span', 'album__etiqueta', TEXT.isNew));
      item.append(art, label);
    } else if (manager.active.some((active) => active.mission === mission)) {
      item.className = 'album__pin album__pin--andamento';
      label.append(textEl('span', 'album__nome', mission.titulo), textEl('span', 'album__quem', TEXT.inProgress));
      item.append(medal(style.icon, style.color, 'medalha medalha--andamento album__medalha'), label);
    } else {
      item.className = 'album__pin album__pin--falta';
      const art = document.createElement('span');
      art.className = 'medalha medalha--falta album__medalha';
      art.setAttribute('aria-hidden', 'true');
      art.append(textEl('span', 'medalha__disco', '?'));
      const position = manager.positionOf(mission) + 1;
      const name = textEl('span', 'album__nome', TEXT.locked(position));
      name.setAttribute('aria-hidden', 'true');
      label.append(name, textEl('span', 'so-leitor', TEXT.lockedLabel(position)));
      item.append(art, label);
    }
    return item;
  }

  /**
   * Painel de pins, como um álbum: a barra de progresso enchendo, as missões em andamento (em equipe)
   * e os pins por eixo. Os pins que chegaram desde a última vez que o painel abriu ganham "Novo!",
   * um pulo e confete.
   */
  private openPanel(): void {
    const { manager, content } = this;
    const panel = document.createElement('div');
    panel.className = 'painel painel--pins';
    // Janela longa: o foco vai para o título, para abrir no topo (com os pins novos à vista).
    const title = screenTitle('h2', 'painel__titulo', this.team().length > 1 ? TEXT.teamPanelTitle : TEXT.panelTitle);

    const done = manager.completedCount;
    const total = manager.total;
    const fresh = new Set(manager.missions.filter((m) => manager.isCompleted(m.id) && !this.seen.has(m.id)));

    // Barra de pins: enche a partir de onde estava (com pin novo) ou do zero.
    const progress = document.createElement('div');
    progress.className = 'pins-progresso';
    const head = document.createElement('p');
    head.className = 'pins-progresso__texto';
    head.append(textEl('span', 'pins-progresso__conta', TEXT.progress(done, total)));
    if (done > 0) {
      const chip = document.createElement('span');
      chip.className = 'pins-progresso__chip';
      const star = textEl('span', 'pins-progresso__estrela', '★');
      star.setAttribute('aria-hidden', 'true');
      chip.append(star, TEXT.firstTry(manager.firstTryCount, done));
      head.append(chip);
    }
    const from = fresh.size > 0 ? (done - fresh.size) / total : 0;
    progress.append(head, progressBar(from, total > 0 ? done / total : 0, 'barra barra--grande'));

    // Os pins, agrupados por eixo, na ordem fixa dos eixos.
    const album = document.createElement('div');
    album.className = 'album';
    let order = 0;
    for (const eixo of content.eixos) {
      const missions = manager.missions.filter((m) => m.eixo === eixo.id);
      if (missions.length === 0) continue;
      const got = missions.filter((m) => manager.isCompleted(m.id)).length;
      const section = document.createElement('section');
      section.className = got === missions.length ? 'album__eixo album__eixo--completo' : 'album__eixo';
      const heading = document.createElement('h3');
      heading.className = 'album__eixo-nome';
      heading.append(textEl('span', '', eixo.nome), textEl('span', 'album__eixo-conta', TEXT.eixoCount(got, missions.length)));
      const grid = document.createElement('ul');
      grid.className = 'album__grade';
      for (const mission of missions) {
        const item = this.albumItem(mission, fresh.has(mission));
        // Os pins entram um depois do outro (o CSS usa a ordem para o atraso).
        item.style.setProperty('--ordem', String(order++));
        grid.append(item);
      }
      section.append(heading, grid);
      album.append(section);
    }

    const actions = document.createElement('div');
    actions.className = 'painel__acoes';
    const close = textEl('button', 'botao botao--primario', TEXT.close);
    close.type = 'button';
    actions.append(close);
    const active = this.activeSection();
    panel.append(title, progress, ...(active ? [active] : []), album, actions);

    const modal = openModal(this.root, panel, { labelledBy: title.id, variant: 'panel', onEscape: () => modal.close() });
    close.addEventListener('click', () => modal.close());

    // Pin novo: confete saindo da medalha, um depois do outro. Da próxima vez, ele já não é novo.
    if (fresh.size > 0) {
      const layer = partyLayer(modal.element);
      album.querySelectorAll<HTMLElement>('.album__pin--novo .album__medalha').forEach((art, i) => {
        confettiFrom(layer, art, { count: 18, delay: 450 + i * 200 });
      });
    }
    for (const mission of fresh) this.seen.add(mission.id);
  }
}
