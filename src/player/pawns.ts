import {
  BackSide,
  Color,
  ConeGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RingGeometry,
  Vector3,
} from 'three';
import { CAMERA, TEAM, UMBRELLA } from '../config';
import type { CityMap } from '../world/cityMap';
import { Character, prefersReducedMotion } from './character';
import { type ArriveListener, Player } from './player';
import type { Team, TeamPlayer } from './team';

export type TurnChangeListener = (pawn: Player) => void;

/** Direção em que os peões ficam ao sair de casa: de frente para a câmera. */
const HOME_YAW = Math.PI / 4;
/** Quanto o anel fica acima do chão. */
const RING_LIFT = 0.05;
/** Distância usada para medir a inclinação do chão embaixo do anel. */
const SLOPE_SAMPLE = 0.25;
const UP = new Vector3(0, 1, 0);
const ARROW_GLOW = new Color();
// O anel é desenhado depois da cidade, para um prédio na frente não esconder de quem é a vez,
// e antes dos peões, para não passar por cima das pernas.
const RING_RENDER_ORDER = 1;
const PAWN_RENDER_ORDER = 2;
// A seta fica por cima de tudo (até dos prédios), para achar o peão da vez em qualquer lugar.
const ARROW_RENDER_ORDER = 10;
/** Seta: raio, altura e a espessura do contorno escuro. Gira devagar (voltas por segundo). */
const ARROW_RADIUS = 0.36;
const ARROW_LENGTH = 0.62;
const ARROW_OUTLINE = 0.07;
const ARROW_SPIN = 0.35;
const ARROW_OUTLINE_COLOR = 0x1b2a35;

/** Direção da direita da tela no chão: peões da mesma casa ficam em fila nela e um não esconde o outro. */
const SCREEN_RIGHT = (() => {
  const yaw = MathUtils.degToRad(CAMERA.yawDeg);
  return new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
})();

/**
 * Os peões da equipe, um por jogador, cada um com a sua cor. Cuida de quem está na partida, de quem
 * é a vez, do anel no peão da vez e de deixar lado a lado quem divide a mesma casa.
 * Os peões existem desde o começo; quem não está na equipe fica escondido.
 */
export class Pawns {
  /** O que vai para a cena: os peões e o anel. */
  readonly object = new Group();
  private readonly map: CityMap;
  private readonly pool: readonly Player[];
  /** O boneco de cada peão (mesma ordem do `pool`): capuz e guarda-chuva. */
  private readonly characters: readonly Character[];
  /** Se os guarda-chuvas estão (ou estão indo para) abertos; null antes da primeira chuva informada. */
  private raining: boolean | null = null;
  private readonly ring: Mesh;
  private readonly ringMaterial = new MeshBasicMaterial({ depthTest: false, depthWrite: false });
  private readonly arrow = new Group();
  private readonly arrowMaterial = new MeshLambertMaterial({ depthTest: false, depthWrite: false });
  private arrowTime = 0;
  private readonly slopeNormal = new Vector3();
  private readonly arriveListeners: ArriveListener[] = [];
  private readonly turnListeners: TurnChangeListener[] = [];
  private currentTeam: Team = [];
  private members: readonly Player[] = [];
  private turn = 0;

  constructor(map: CityMap, team: Team) {
    this.map = map;
    this.object.name = 'peoes';
    this.characters = TEAM.colors.map((color) => new Character(color));
    this.pool = this.characters.map((character) => new Player(map, character));
    for (const pawn of this.pool) {
      this.object.add(pawn.object);
      pawn.object.traverse((part) => {
        part.renderOrder = PAWN_RENDER_ORDER;
      });
      pawn.onArrive((cell) => {
        for (const listener of this.arriveListeners) listener(cell);
      });
    }

    const geometry = new RingGeometry(TEAM.ringInner, TEAM.ringOuter, 32);
    geometry.rotateX(-Math.PI / 2);
    this.ring = new Mesh(geometry, this.ringMaterial);
    this.ring.name = 'anel-da-vez';
    this.ring.renderOrder = RING_RENDER_ORDER;
    this.object.add(this.ring);

    // Seta de ponta para baixo na cor do jogador da vez, com contorno escuro (um cone maior por trás).
    const cone = new ConeGeometry(ARROW_RADIUS, ARROW_LENGTH, 4);
    cone.rotateX(Math.PI);
    cone.translate(0, ARROW_LENGTH / 2, 0);
    const fill = new Mesh(cone, this.arrowMaterial);
    fill.renderOrder = ARROW_RENDER_ORDER + 1;
    const outlineGeometry = new ConeGeometry(ARROW_RADIUS + ARROW_OUTLINE, ARROW_LENGTH + ARROW_OUTLINE * 2.2, 4);
    outlineGeometry.rotateX(Math.PI);
    outlineGeometry.translate(0, ARROW_LENGTH / 2, 0);
    const outline = new Mesh(
      outlineGeometry,
      new MeshBasicMaterial({ color: ARROW_OUTLINE_COLOR, side: BackSide, depthTest: false, depthWrite: false }),
    );
    outline.renderOrder = ARROW_RENDER_ORDER;
    this.arrow.name = 'seta-da-vez';
    this.arrow.add(outline, fill);
    this.object.add(this.arrow);

    this.setTeam(team);
  }

  get team(): Team {
    return this.currentTeam;
  }

  /** Os peões de quem está na partida, na ordem da vez. */
  get all(): readonly Player[] {
    return this.members;
  }

  /** Peão do Jogador 1. */
  get first(): Player {
    return this.members[0];
  }

  /** Posição de quem está na vez, na ordem da equipe (0 = Jogador 1). */
  get activeIndex(): number {
    return this.turn;
  }

  /** Posição de quem joga em seguida. Com 1 jogador, não muda. */
  get nextIndex(): number {
    return (this.turn + 1) % this.members.length;
  }

  /** Peão de quem está na vez. */
  get active(): Player {
    return this.members[this.turn];
  }

  /** Jogador que está na vez. */
  get activeMember(): TeamPlayer {
    return this.currentTeam[this.turn];
  }

  /** Chamado quando qualquer peão chega ao fim de um caminho. */
  onArrive(listener: ArriveListener): void {
    this.arriveListeners.push(listener);
  }

  /** Chamado quando a vez muda de mãos, ou quando volta para o Jogador 1 ao recomeçar. */
  onTurnChange(listener: TurnChangeListener): void {
    this.turnListeners.push(listener);
  }

  /** Troca a equipe: mostra um peão por jogador e leva todos para a porta de casa. */
  setTeam(team: Team): void {
    this.currentTeam = team;
    this.members = this.pool.slice(0, team.length);
    this.pool.forEach((pawn, index) => {
      pawn.object.visible = index < team.length;
    });
    // Com 1 jogador não há vez para mostrar.
    this.ring.visible = team.length > 1;
    this.goHome();
  }

  /** Todos na porta de casa, e a vez volta para o Jogador 1. */
  goHome(): void {
    const home = this.map.sites.get('casa');
    if (home) for (const pawn of this.members) pawn.placeAt(home.door.col, home.door.row, HOME_YAW);
    this.turn = 0;
    this.emitTurn();
  }

  /** Põe a vez num jogador (posição na ordem da equipe), sem mexer nos peões. Usado ao continuar uma partida salva. */
  setTurn(index: number): void {
    if (index < 0 || index >= this.members.length) return;
    this.turn = index;
    this.emitTurn();
  }

  /** Passa a vez para o próximo da ordem. Com 1 jogador, não muda nada. */
  nextTurn(): void {
    if (this.members.length < 2) return;
    this.turn = this.nextIndex;
    this.emitTurn();
  }

  /**
   * Abre ou fecha os guarda-chuvas conforme a chuva agora (de 0 a 1, como `Rain.intensity`): fecham
   * quando ela para, no "Depois". Na primeira vez e com `instant` (tela inicial aberta), muda na hora.
   */
  setRain(intensity: number, instant = false): void {
    const raining = intensity >= UMBRELLA.rainThreshold;
    if (raining === this.raining && !instant) return;
    const now = instant || this.raining === null;
    this.raining = raining;
    for (const character of this.characters) character.setRain(raining, now);
  }

  update(dt: number): void {
    this.spreadOut();
    for (const pawn of this.members) pawn.update(dt);
    this.placeRing();
    this.placeArrow(dt);
  }

  private emitTurn(): void {
    this.ringMaterial.color.setHex(this.activeMember.color);
    // A cor do jogador, com um pouco de brilho próprio: a seta não escurece na sombra nem na chuva.
    this.arrowMaterial.color.setHex(this.activeMember.color);
    this.arrowMaterial.emissive.copy(ARROW_GLOW.setHex(this.activeMember.color)).multiplyScalar(0.45);
    for (const listener of this.turnListeners) listener(this.active);
  }

  /** Quem divide uma casa fica em fila na tela, sem se sobrepor. Quem está andando vai pelo meio da rua. */
  private spreadOut(): void {
    const resting = this.members.filter((pawn) => !pawn.isMoving);
    for (const pawn of this.members) {
      const cell = pawn.cell;
      const mates = resting.filter((other) => {
        const at = other.cell;
        return at?.col === cell?.col && at?.row === cell?.row;
      });
      const slot = pawn.isMoving ? 0 : mates.indexOf(pawn) - (mates.length - 1) / 2;
      const distance = slot * TEAM.pawnSpacing;
      pawn.setSpread(SCREEN_RIGHT.x * distance, SCREEN_RIGHT.z * distance);
    }
  }

  /** A seta flutua em cima do peão da vez, subindo, descendo e girando devagar (parada com movimento reduzido). */
  private placeArrow(dt: number): void {
    const { x, y, z } = this.active.object.position;
    const calm = prefersReducedMotion();
    if (!calm) this.arrowTime += dt;
    const bob = calm ? 0 : (Math.sin(this.arrowTime * TEAM.arrowRate * Math.PI * 2) * 0.5 + 0.5) * TEAM.arrowBob;
    this.arrow.position.set(x, y + TEAM.arrowHeight + bob, z);
    this.arrow.rotation.y = calm ? Math.PI / 4 : this.arrowTime * ARROW_SPIN * Math.PI * 2;
  }

  /** O anel fica embaixo do peão da vez e acompanha a inclinação da ladeira, para não entrar no chão. */
  private placeRing(): void {
    if (!this.ring.visible) return;
    const { x, y, z } = this.active.object.position;
    const { map } = this;
    this.slopeNormal
      .set(
        map.walkHeightAt(x - SLOPE_SAMPLE, z) - map.walkHeightAt(x + SLOPE_SAMPLE, z),
        SLOPE_SAMPLE * 2,
        map.walkHeightAt(x, z - SLOPE_SAMPLE) - map.walkHeightAt(x, z + SLOPE_SAMPLE),
      )
      .normalize();
    this.ring.quaternion.setFromUnitVectors(UP, this.slopeNormal);
    this.ring.position.set(x, y + RING_LIFT, z);
  }
}
