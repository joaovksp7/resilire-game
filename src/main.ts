import './style.css';
import { GameSound } from './audio/sound';
import { GAME_NAME } from './config';
import { IsoCamera } from './core/camera';
import { Input } from './core/input';
import { GameLoop } from './core/loop';
import { GameRenderer, isWebGLAvailable } from './core/renderer';
import { loadLastTeam, saveLastTeam, SaveStore } from './core/save';
import { ContentError, type GameContent, loadContent } from './missions/content';
import { MissionFlow } from './missions/missionFlow';
import { Activities } from './minigames/activities';
import { MissionManager } from './missions/missionManager';
import { prefersReducedMotion } from './player/character';
import { TapPicker } from './player/clickToMove';
import { LostAnimal } from './player/animal';
import { Companion } from './player/companion';
import { Dice3D } from './player/dice';
import { DiceTurn } from './player/diceTurn';
import { Pawns } from './player/pawns';
import { ReachHighlight } from './player/reachHighlight';
import { createTeam } from './player/team';
import { modals } from './ui/cards';
import { DiceHud } from './ui/diceHud';
import { DialogueBox } from './ui/dialogue';
import { EdgeArrow } from './ui/edgeArrow';
import { EndScreen } from './ui/endScreen';
import { MissionHud } from './ui/missionHud';
import { PauseMenu } from './ui/pauseMenu';
import { TitleScreen, type TitleMode } from './ui/titleScreen';
import { createCity } from './world/city';
import { Climate, floodedDoorProblem } from './world/climate';
import { MissionMarkers } from './world/markers';
import { Pedestrians } from './world/pedestrians';
import { Rain } from './world/rain';
import { missionAddressProblem } from './world/streetSigns';
import { createScene } from './world/scene';

function showWebGLError(): void {
  document.getElementById('webgl-error')?.removeAttribute('hidden');
}

/** Aviso para a equipe quando o conteúdo (content/*.json) tem erro. */
function showContentError(message: string): void {
  const box = document.createElement('div');
  box.className = 'aviso';
  box.setAttribute('role', 'alert');
  const title = document.createElement('p');
  title.textContent = 'O conteúdo do jogo tem um erro e precisa ser corrigido:';
  const detail = document.createElement('p');
  detail.className = 'aviso__detalhe';
  detail.textContent = message;
  const hint = document.createElement('p');
  hint.textContent = 'Corrija o arquivo indicado e gere o build de novo.';
  box.append(title, detail, hint);
  document.getElementById('app')?.append(box);
}

function start(container: HTMLElement, hudRoot: HTMLElement, content: GameContent): void {
  const { scene, lights } = createScene();
  const city = createCity(
    scene,
    content.streets,
    new Map([...content.institutions].map(([id, inst]) => [id, inst.nome])),
  );

  // Missão do eixo "Durante o evento" numa porta alagada deixaria o jogador sem caminho; e a ligação
  // do acidente precisa pedir o endereço que está nas placas da cidade.
  const mapProblem = floodedDoorProblem(city.map, content) ?? missionAddressProblem(city.map, content);
  if (mapProblem) {
    console.error(new ContentError(mapProblem));
    showContentError(mapProblem);
    return;
  }

  const gameRenderer = new GameRenderer(container);

  // Progresso salvo (ou só em memória, se o navegador bloquear o armazenamento).
  const save = new SaveStore();
  const saved = save.load();
  // A equipe: a da partida salva; sem partida, a última guardada, ou um jogador só.
  const lastTeam = createTeam(saved ? saved.players.map((player) => player.name) : (loadLastTeam() ?? []));
  const manager = new MissionManager(content, saved, lastTeam.length);
  // Há partida para continuar? (Deixa de haver depois de "Novo jogo".)
  let hasSavedGame = saved !== null;

  // Clima por eixo: céu, luzes, rio, chuva e ruas alagadas. Já começa no eixo salvo
  // (MissionFlow.start() confirma).
  const rain = new Rain();
  scene.add(rain.mesh);
  const initialEixo = manager.currentEixo?.id ?? content.eixos[content.eixos.length - 1].id;
  const climate = new Climate({ scene, lights, water: city.water, rain, map: city.map }, initialEixo);
  // Moradores andando de um prédio a outro (só enfeite: não seguram o toque nem entram no save).
  const pedestrians = new Pedestrians(city.map, climate);
  scene.add(pedestrians.object);

  // Som: chuva e efeitos. Só começa no primeiro clique, toque ou tecla (regra dos navegadores).
  const sound = new GameSound();
  // Tecla M liga e desliga o som em qualquer tela (menos enquanto se digita um nome).
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'KeyM' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof HTMLInputElement) return;
    sound.toggle();
  });

  const iso = new IsoCamera(city.map.halfSize);
  const input = new Input(gameRenderer.canvas);

  // Peões da equipe, na porta de casa e virados para a câmera. Com partida salva, cada um volta
  // para a casa onde estava, e a vez volta para quem estava jogando.
  const pawns = new Pawns(city.map, lastTeam);
  scene.add(pawns.object);
  if (saved) {
    pawns.all.forEach((pawn, index) => {
      const cell = saved.players[index]?.cell;
      if (cell && city.map.tile(cell.col, cell.row)?.walkable) pawn.placeAt(cell.col, cell.row, Math.PI / 4);
    });
    pawns.setTurn(saved.turn);
  }
  iso.centerOn(pawns.active.position.x, pawns.active.position.z, pawns.active.position.y);
  iso.follow(pawns.active);
  // A câmera vai até o peão da vez. Com prefers-reduced-motion, chega direto, sem deslizar.
  // Quem vai junto com o peão nas missões com "acompanhante" (a pessoa levada até a UBS). Só enfeite.
  const companion = new Companion(city.map);
  scene.add(companion.object);
  // O animal perdido: espera na praça e vai no colo do peão até o abrigo de animais. Só enfeite.
  const animal = new LostAnimal(city.map);
  scene.add(animal.object);
  pawns.onTurnChange((pawn) => {
    if (prefersReducedMotion()) iso.centerOn(pawn.position.x, pawn.position.z, pawn.position.y);
    iso.follow(pawn);
  });

  // Movimento por dado: jogar → escolher casa destacada → andar.
  const dice = new Dice3D();
  const highlight = new ReachHighlight(city.map);
  const markers = new MissionMarkers();
  scene.add(dice.mesh, highlight.mesh, markers.object);
  // Prédio, casa ou árvore na frente de uma casa destacada fica transparente enquanto ela aparece.
  highlight.onChange((cells) => city.fadeOverCells(cells));
  const turn = new DiceTurn({
    map: city.map,
    pawns,
    dice,
    highlight,
    picker: new TapPicker({ map: city.map, camera: iso.camera, canvas: gameRenderer.canvas, pickRoot: city.root }),
    // Ruas alagadas não entram nas casas destacadas: o caminho tem que ser pela parte alta.
    isBlocked: (col, row) => climate.isFlooded(col, row),
    // As paradas das missões em andamento (a porta ou, antes, onde alguém espera ser buscado)
    // aparecem em amarelo entre as casas destacadas. Só é chamado durante o jogo, depois do `flow` existir.
    isSpecial: (cell) => flow.isStop(cell),
  });
  // A cada jogada a câmera volta a seguir o peão da vez (WASD solta a câmera).
  turn.onChange((e) => {
    if (e.state === 'rolling' || e.state === 'walking') iso.follow(pawns.active);
  });
  // Som do dado: batidinhas ao jogar e uma batida quando ele para no chão.
  let lastTurnState = turn.state;
  turn.onChange((e) => {
    if (e.state === 'rolling' && lastTurnState !== 'rolling') sound.diceShake();
    else if (lastTurnState === 'rolling' && (e.state === 'choosing' || e.hint === 'nothing-in-reach')) sound.diceLand();
    lastTurnState = e.state;
  });
  input.onTap((x, y) => turn.handleTap(x, y));

  // Interface.
  const diceHud = new DiceHud(hudRoot, turn, pawns);
  const missionHud = new MissionHud(hudRoot, content, manager, () => pawns.team, sound);
  const edgeArrow = new EdgeArrow(hudRoot, iso.camera, { top: missionHud.element, bottom: diceHud.element });
  const dialogue = new DialogueBox(hudRoot, () => sound.right());
  // A tela final toca a fanfarra, uma nota por pin no caminho e o som do pin na chegada.
  const endScreen = new EndScreen(hudRoot, content, manager, () => pawns.team, sound);
  const eixoNames = content.eixos.map((e) => e.nome);

  // Com diálogo, cartão ou painel aberto, o jogo fica parado.
  modals.onChange((open) => {
    input.enabled = !open;
    turn.setPaused(open);
    diceHud.setVisible(!open);
    edgeArrow.setEnabled(!open);
  });

  /** Tela final. "Jogar de novo" apaga o progresso e volta à tela inicial, já com o seletor. */
  const showEnd = async (): Promise<void> => {
    if ((await endScreen.open()) === 'jogar-de-novo') newGame();
  };

  const flow = new MissionFlow({
    content,
    manager,
    save,
    map: city.map,
    pawns,
    companion,
    animal,
    turn,
    markers,
    markerAnchors: city.markerAnchors,
    placeAnchors: city.placeAnchors,
    placeScenes: city.placeScenes,
    climate,
    camera: iso,
    dialogue,
    activities: new Activities(hudRoot, content, () => sound.right()),
    diceHud,
    missionHud,
    edgeArrow,
    sound,
    uiRoot: hudRoot,
    showEnd,
  });

  // Tela inicial e pausa. Enquanto estão abertas, o personagem e o dado ficam parados.
  const title = new TitleScreen(hudRoot, {
    credits: content.credits,
    eixoNames,
    persistent: save.persistent,
    sound,
    startTeam: (team) => {
      pawns.setTeam(team);
      manager.setTeamSize(team.length);
      saveLastTeam(team.map((player) => player.typedName));
      void flow.start();
    },
    resume: () => void flow.start(),
    // "Novo jogo": apaga o progresso e volta à tela inicial, já com o seletor.
    restart: () => newGame(),
    showResult: () => {
      void flow.start();
      void showEnd();
    },
    onToggle: (open) => missionHud.setVisible(!open),
  });
  /** Apaga o progresso e abre a tela inicial, já com o seletor (Novo jogo, Jogar de novo, Começar de novo). */
  const newGame = (): void => {
    flow.reset();
    hasSavedGame = false;
    openTitle();
  };
  const openTitle = (): void => {
    const mode: TitleMode = manager.isFinished ? 'fim' : flow.started || hasSavedGame ? 'continuar' : 'novo';
    title.open({ mode, pins: manager.completedCount, total: manager.total, team: pawns.team });
  };
  const pause = new PauseMenu(hudRoot, missionHud.element, {
    eixoNames,
    sound,
    isFinished: () => manager.isFinished,
    showResult: () => void showEnd(),
    restart: () => newGame(),
    goToTitle: openTitle,
  });

  gameRenderer.onResize((width, height) => iso.resize(width, height));

  const loop = new GameLoop((dt) => {
    const pan = input.panAxis();
    iso.pan(pan.x, pan.y, dt);
    iso.zoomBy(input.consumeZoom());
    // Guarda-chuvas abertos com chuva e fechados no "Depois" (na tela inicial, sem animar).
    pawns.setRain(rain.intensity, title.isOpen);
    companion.setRain(rain.intensity, title.isOpen);
    // Na tela inicial e na pausa, o jogo para; na pausa, a chuva e o rio continuam.
    if (!title.isOpen && !pause.isOpen) {
      pawns.update(dt);
      companion.update(dt);
      animal.update(dt);
      dice.update(dt);
    }
    // A cidade continua viva atrás das falas e dos cartões (a tela inicial cobre tudo).
    if (!title.isOpen) {
      pedestrians.update(dt, rain.intensity);
      city.update(dt);
    }
    highlight.update(dt);
    markers.update(dt);
    climate.update(dt);
    iso.update(dt);
    sound.setRain(rain.intensity);
    edgeArrow.update();
    // A tela inicial cobre a cidade inteira: não precisa desenhar, o que alivia a máquina fraca.
    if (title.isOpen) return;
    rain.update(dt, iso.focus, iso.camera);
    gameRenderer.renderer.render(scene, iso.camera);
  });
  loop.start();

  // Modo de teste (só no `npm run dev`, com ?teste na URL): pula a tela inicial e abre a lista de missões.
  // No build, import.meta.env.DEV vira false e o devTools.ts nem entra no pacote.
  if (import.meta.env.DEV) {
    void import('./core/devTools').then(({ wantsTestMode, installTestMenu }) => {
      if (!wantsTestMode()) {
        openTitle();
        return;
      }
      const openTestMenu = installTestMenu(hudRoot, { content, run: (mission) => void flow.testVisit(mission) });
      openTestMenu();
    });
  } else {
    openTitle();
  }
}

document.title = GAME_NAME;

const container = document.getElementById('game');
const hudRoot = document.getElementById('hud');
let content: GameContent | null = null;
try {
  content = loadContent();
} catch (error) {
  console.error(error);
  showContentError(error instanceof ContentError ? error.message : String(error));
}

if (content && container && hudRoot) {
  if (!isWebGLAvailable()) {
    showWebGLError();
  } else {
    try {
      start(container, hudRoot, content);
    } catch (error) {
      console.error(error);
      showWebGLError();
    }
  }
}
