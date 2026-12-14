import {
  type BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { PEDESTRIANS, UMBRELLA } from '../config';
import type { EixoId } from '../missions/content';
import { prefersReducedMotion } from '../player/character';
import { type Cell, findPath, type WalkGrid } from '../player/pathfinding';
import { PartBuilder } from './buildings';
import type { CityMap, Side } from './cityMap';
import type { InstitutionId } from './institutions';

/** O que os moradores perguntam ao clima: qual é o eixo e onde a rua alagou. */
export interface PedestrianClimate {
  readonly eixo: EixoId;
  isFlooded(col: number, row: number): boolean;
}

/** Um prédio aonde os moradores vão: a porta (tile de rua em frente) e o ponto onde somem ao entrar. */
interface Stop {
  readonly id: InstitutionId;
  readonly door: Cell;
  readonly doorPoint: Vector3;
  /** Da rua para dentro do prédio (x, z). */
  readonly inward: readonly [number, number];
}

/**
 * walking: andando de um prédio a outro. vanishing: sumindo onde está (a rua alagou e não dá para
 * sair dela). inside: dentro de um prédio, sem aparecer. standing: parado na calçada (movimento reduzido).
 */
type State = 'walking' | 'vanishing' | 'inside' | 'standing';

interface Walker {
  readonly index: number;
  state: State;
  /** Onde pisa (x, z); a altura vem do chão. */
  readonly position: Vector3;
  yaw: number;
  targetYaw: number;
  readonly waypoints: Vector3[];
  /** O prédio de onde saiu (ou onde está dentro) e para onde vai. */
  stop: Stop;
  target: Stop | null;
  /** A porta de onde acabou de sair: perto dela, ainda está aparecendo. */
  fadeIn: Vector3 | null;
  /** 0 = sumido (dentro do prédio), 1 = na rua. */
  appear: number;
  /** Quanto tempo ainda fica dentro do prédio (segundos). */
  timer: number;
  phase: number;
  swing: number;
  readonly speed: number;
  /** Foi para o abrigo no "Durante": fica lá até a chuva passar. */
  sheltered: boolean;
}

const SHELTER: InstitutionId = 'abrigo';
/** A casa do jogador não recebe visita. */
const NOT_A_STOP: InstitutionId = 'casa';

/** Roupas em tons calmos, diferentes das cores dos jogadores: os peões continuam fáceis de achar. */
const SHIRTS = [0x8e6c8a, 0x6b7f99, 0xb58b5a, 0x7a9a6b, 0xa0605a, 0x5f8f8c, 0x9a8f6a, 0x7d6a9e];
const SKINS = [0xf1c27d, 0x8d5524, 0xe0ac69, 0xc68642, 0xffdbac, 0xb07a4f];
const PANTS = [0x3b4a6b, 0x4a4a4a, 0x5a4636, 0x2f3d4f];
const UMBRELLAS = [0x4a5a78, 0x8a3b4a, 0x3f6b5a, 0x6f5a8a, 0x34363c, 0x9a7a3a, 0x5a7d9a, 0x7a4a3a];
const HAIR = 0x3a2a20;
const SHOES = 0x3a3a3a;
const SHAFT = 0x333333;

/** Onde a perna se prende (quadril) e onde a mão segura o guarda-chuva, no desenho da pessoa. */
const HIP_X = 0.09;
const HIP_Y = 0.5;
const HAND = new Vector3(0.26, 0.55, 0.1);
/** O guarda-chuva pende para a cabeça. */
const UMBRELLA_TILT = new Quaternion().setFromEuler(new Euler(-0.08, 0, 0.2));
/** Quanto tempo leva para sumir no lugar, quando a rua alaga em volta (segundos). */
const VANISH_SECONDS = 0.5;
/** Sem caminho para lugar nenhum: tenta de novo daqui a pouco (segundos). */
const RETRY_SECONDS = 2;
/** Quantos prédios tenta antes de desistir por agora. */
const ROUTE_TRIES = 6;
/** Parados na calçada: perto da fachada e um pouco ao lado da porta. */
const STAND_INWARD = 0.7;
const STAND_ASIDE = 0.65;

const UP = new Vector3(0, 1, 0);
const ZERO = new Matrix4().makeScale(0, 0, 0);
const INWARD: Record<Side, readonly [number, number]> = {
  // A porta fica do lado norte do prédio: o prédio está ao sul (+z) da rua.
  north: [0, 1],
  south: [0, -1],
  east: [-1, 0],
  west: [1, 0],
};

const coarsePointerQuery =
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function distance2D(a: Vector3, b: Vector3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Menor diferença entre dois ângulos (radianos), de −π a π. */
function angleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * As peças de todos os moradores: um desenho por parte, repetido com InstancedMesh (5 desenhos para
 * todos juntos). A pessoa fica de frente para +z, com os pés em y = 0. As partes brancas recebem a cor
 * de cada morador (camisa, pele, calça, guarda-chuva); as escuras continuam escuras.
 */
function pedestrianParts(): Record<'clothes' | 'head' | 'leg' | 'umbrella' | 'shadow', BufferGeometry> {
  const white = 0xffffff;
  const clothes = new PartBuilder()
    .box(0.4, 0.44, 0.26, 0, 0.5, 0, white)
    .box(0.11, 0.4, 0.13, -0.26, 0.52, 0, white)
    .box(0.11, 0.4, 0.13, 0.26, 0.52, 0, white)
    .build();
  const head = new PartBuilder()
    .add(new IcosahedronGeometry(0.17, 1), white, 0, 1.1, 0)
    .add(new SphereGeometry(0.185, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), HAIR, 0, 1.12, -0.02)
    .build();
  // A perna pende do quadril (y = 0 no topo), com o sapato no pé.
  const leg = new PartBuilder()
    .box(0.14, 0.46, 0.16, 0, -0.46, 0, white)
    .box(0.15, 0.07, 0.2, 0, -0.5, 0.03, SHOES)
    .build();
  // Guarda-chuva com o cabo na mão (y = 0): haste escura e copa na cor do morador.
  const umbrella = new PartBuilder()
    .cylinder(0.018, 0.018, 1, 0, 0, 0, SHAFT, 5)
    .add(new ConeGeometry(0.5, 0.2, 8), white, 0, 0.92, 0)
    .build();
  const shadow = new CircleGeometry(0.3, 12);
  shadow.rotateX(-Math.PI / 2);
  return { clothes, head, leg, umbrella, shadow };
}

/**
 * Moradores andando pela cidade, de um prédio a outro: entram pela porta e saem depois. Na chuva,
 * de guarda-chuva; no "Durante", desviam das ruas alagadas e alguns vão para o abrigo e ficam lá até a
 * chuva passar. Com prefers-reduced-motion, ficam parados nas calçadas, perto das portas.
 * São só enfeite: não seguram o toque, não barram os peões e não entram no save.
 */
export class Pedestrians {
  readonly object = new Group();
  private readonly map: CityMap;
  private readonly climate: PedestrianClimate;
  private readonly grid: WalkGrid;
  private readonly stops: readonly Stop[];
  private readonly walkers: Walker[] = [];
  private readonly clothes: InstancedMesh;
  private readonly heads: InstancedMesh;
  private readonly legs: InstancedMesh;
  private readonly umbrellas: InstancedMesh;
  private readonly shadows: InstancedMesh;
  /** O guarda-chuva de todos agora (0 = guardado, 1 = aberto) e para onde vai. */
  private open = 1;
  private openTarget = 1;
  /** O eixo e o movimento reduzido da última atualização: quando mudam, os moradores se reorganizam. */
  private lastEixo: EixoId | null = null;
  private lastCalm = false;
  private readonly root = new Matrix4();
  private readonly part = new Matrix4();
  private readonly matrix = new Matrix4();
  private readonly quat = new Quaternion();
  private readonly scale = new Vector3();
  private readonly point = new Vector3();

  constructor(map: CityMap, climate: PedestrianClimate) {
    this.map = map;
    this.climate = climate;
    this.object.name = 'moradores';
    this.grid = {
      cols: map.cols,
      rows: map.rows,
      isWalkable: (col, row) => !!map.tile(col, row)?.walkable && !climate.isFlooded(col, row),
    };
    this.stops = [...map.sites.values()]
      .filter((site) => site.id !== NOT_A_STOP)
      .map((site) => {
        const inward = INWARD[site.doorSide];
        const center = map.tileCenter(site.door.col, site.door.row);
        const reach = map.tileSize / 2 - 0.05;
        const doorPoint = new Vector3(center.x + inward[0] * reach, 0, center.z + inward[1] * reach);
        return { id: site.id, door: { col: site.door.col, row: site.door.row }, doorPoint, inward };
      });

    const count = this.stops.length === 0 ? 0 : coarsePointerQuery?.matches ? PEDESTRIANS.countMobile : PEDESTRIANS.count;
    const parts = pedestrianParts();
    const colored = new MeshLambertMaterial({ vertexColors: true });
    this.clothes = this.instanced(parts.clothes, colored, count, 'moradores-roupa');
    this.heads = this.instanced(parts.head, colored, count, 'moradores-cabeca');
    this.legs = this.instanced(parts.leg, colored, count * 2, 'moradores-pernas');
    this.umbrellas = this.instanced(parts.umbrella, colored, count, 'moradores-guarda-chuvas');
    this.shadows = this.instanced(
      parts.shadow,
      new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false }),
      count,
      'moradores-sombras',
    );

    const color = new Color();
    for (let i = 0; i < count; i++) {
      this.clothes.setColorAt(i, color.setHex(SHIRTS[i % SHIRTS.length]));
      this.heads.setColorAt(i, color.setHex(SKINS[i % SKINS.length]));
      this.legs.setColorAt(i * 2, color.setHex(PANTS[i % PANTS.length]));
      this.legs.setColorAt(i * 2 + 1, color);
      this.umbrellas.setColorAt(i, color.setHex(UMBRELLAS[(i * 3) % UMBRELLAS.length]));
      this.walkers.push({
        index: i,
        state: 'inside',
        position: new Vector3(),
        yaw: 0,
        targetYaw: 0,
        waypoints: [],
        stop: this.stops[i % this.stops.length],
        target: null,
        fadeIn: null,
        appear: 0,
        timer: 0,
        phase: Math.random() * Math.PI * 2,
        swing: 0,
        speed: PEDESTRIANS.speed * randomBetween(0.85, 1.15),
        sheltered: false,
      });
    }
    for (const mesh of [this.clothes, this.heads, this.legs, this.umbrellas]) {
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Anda com os moradores. `rain`: a chuva agora, de 0 a 1 (abre ou guarda os guarda-chuvas). */
  update(dt: number, rain: number): void {
    if (this.walkers.length === 0) return;
    const calm = prefersReducedMotion();
    const first = this.lastEixo === null;
    const eixo = this.climate.eixo;
    if (first || eixo !== this.lastEixo || calm !== this.lastCalm) {
      this.reorganize(eixo, calm, first);
      this.lastEixo = eixo;
      this.lastCalm = calm;
    }

    this.openTarget = rain >= UMBRELLA.rainThreshold ? 1 : 0;
    const step = first || calm ? 1 : dt / UMBRELLA.seconds;
    this.open += MathUtils.clamp(this.openTarget - this.open, -step, step);

    for (const walker of this.walkers) this.step(walker, dt);
    this.writeMatrices();
  }

  private instanced(geometry: BufferGeometry, material: MeshLambertMaterial | MeshBasicMaterial, count: number, name: string) {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // Os moradores andam pela cidade toda: a caixa do InstancedMesh não acompanha, então não recorta.
    mesh.frustumCulled = false;
    // Não seguram o toque: ele passa e acerta o chão atrás (src/player/clickToMove.ts).
    mesh.raycast = () => {};
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, ZERO);
    this.object.add(mesh);
    return mesh;
  }

  /** O eixo mudou (ou o movimento reduzido, ou é a primeira vez): cada morador vê o que fazer. */
  private reorganize(eixo: EixoId, calm: boolean, first: boolean): void {
    if (eixo !== 'durante') {
      // A chuva passou (ou a partida recomeçou): quem estava no abrigo sai aos poucos.
      for (const walker of this.walkers) {
        if (!walker.sheltered) continue;
        walker.sheltered = false;
        if (walker.state === 'inside') walker.timer = randomBetween(1, PEDESTRIANS.insideMax);
      }
    }
    if (calm) {
      this.standStill();
      return;
    }
    for (const walker of this.walkers) {
      if (first) this.startWalking(walker);
      else if (walker.state === 'standing' || (walker.state === 'inside' && !walker.sheltered && walker.timer === Infinity)) {
        // Saiu do movimento reduzido: entram e vão saindo das portas aos poucos.
        walker.state = 'inside';
        walker.timer = randomBetween(0.3, 4);
      } else if (walker.state === 'walking') this.reroute(walker);
    }
  }

  /** Na primeira vez: todos já pela rua, cada um num ponto do caminho, para a cidade começar viva. */
  private startWalking(walker: Walker): void {
    const from = shuffled(this.stops).find((stop) => !this.flooded(stop.door)) ?? walker.stop;
    walker.stop = from;
    const plan = this.planRoute(walker, from.door, from.id);
    if (!plan) {
      walker.state = 'inside';
      walker.timer = randomBetween(0, PEDESTRIANS.insideMax);
      return;
    }
    const points = plan.points;
    const start = Math.floor(Math.random() * Math.max(1, points.length - 2));
    walker.position.copy(points[start]);
    walker.waypoints.length = 0;
    walker.waypoints.push(...points.slice(start + 1));
    walker.target = plan.target;
    walker.fadeIn = null;
    walker.appear = 1;
    walker.state = 'walking';
    const next = walker.waypoints[0];
    if (next) walker.yaw = walker.targetYaw = Math.atan2(next.x - walker.position.x, next.z - walker.position.z);
  }

  /** O clima mudou no meio do caminho: refaz a rota pela parte seca, ou some, se a rua em volta alagou. */
  private reroute(walker: Walker): void {
    const cell = this.map.worldToTile(walker.position.x, walker.position.z);
    if (!cell) return;
    const target = walker.target;
    const path = target && !this.flooded(target.door) ? findPath(this.grid, cell, target.door) : null;
    if (path && target) {
      this.setRoute(walker, target, [...this.lanePoints(path), target.doorPoint]);
      return;
    }
    const plan = this.planRoute(walker, cell, walker.target?.id ?? walker.stop.id);
    if (plan) this.setRoute(walker, plan.target, plan.points);
    else walker.state = 'vanishing';
  }

  /** Segue um caminho novo a partir de onde está, sem voltar para trás se já passou do meio do tile. */
  private setRoute(walker: Walker, target: Stop, points: Vector3[]): void {
    if (points.length >= 2 && distance2D(walker.position, points[1]) <= distance2D(points[0], points[1])) points.shift();
    walker.target = target;
    walker.waypoints.length = 0;
    walker.waypoints.push(...points);
  }

  /** Escolhe um prédio para ir (outro, com a porta seca e com caminho) e devolve os pontos do caminho. */
  private planRoute(walker: Walker, from: Cell, exclude: InstitutionId): { target: Stop; points: Vector3[] } | null {
    const candidates = shuffled(this.stops.filter((stop) => stop.id !== exclude && !this.flooded(stop.door)));
    walker.sheltered = false;
    if (this.climate.eixo === 'durante' && exclude !== SHELTER && Math.random() < PEDESTRIANS.shelterChance) {
      const sheltered = this.walkers.filter((other) => other.sheltered).length;
      const shelter = candidates.find((stop) => stop.id === SHELTER);
      if (shelter && sheltered < Math.floor(this.walkers.length * PEDESTRIANS.shelterMaxShare)) {
        candidates.splice(candidates.indexOf(shelter), 1);
        candidates.unshift(shelter);
        walker.sheltered = true;
      }
    }
    for (const target of candidates.slice(0, ROUTE_TRIES)) {
      const path = findPath(this.grid, from, target.door);
      if (path) {
        if (target.id !== SHELTER) walker.sheltered = false;
        return { target, points: [...this.lanePoints(path), target.doorPoint] };
      }
    }
    walker.sheltered = false;
    return null;
  }

  /**
   * Os pontos do caminho na beira da rua: o centro de cada tile, deslocado para um lado de quem anda.
   * Na esquina, o deslocamento soma os dois lados (o canto da faixa).
   */
  private lanePoints(path: readonly Cell[]): Vector3[] {
    const offset = PEDESTRIANS.sideOffset;
    const centers = path.map((cell) => this.map.tileCenter(cell.col, cell.row));
    const direction = (i: number): [number, number] => {
      const dx = centers[i + 1].x - centers[i].x;
      const dz = centers[i + 1].z - centers[i].z;
      const length = Math.hypot(dx, dz) || 1;
      return [dx / length, dz / length];
    };
    return centers.map((center, i) => {
      const before = i > 0 ? direction(i - 1) : null;
      const after = i < centers.length - 1 ? direction(i) : null;
      let sx = 0;
      let sz = 0;
      if (before) {
        sx -= before[1];
        sz += before[0];
      }
      if (after && !(before && before[0] === after[0] && before[1] === after[1])) {
        sx -= after[1];
        sz += after[0];
      }
      return new Vector3(center.x + sx * offset, 0, center.z + sz * offset);
    });
  }

  /** Movimento reduzido: cada um parado na calçada, perto de uma porta seca, de frente para a rua. */
  private standStill(): void {
    const dry = this.stops.filter((stop) => !this.flooded(stop.door));
    this.walkers.forEach((walker, i) => {
      walker.waypoints.length = 0;
      walker.target = null;
      walker.fadeIn = null;
      walker.swing = 0;
      walker.sheltered = false;
      const stop = dry.length > 0 ? dry[i % dry.length] : null;
      if (!stop) {
        walker.state = 'inside';
        walker.appear = 0;
        walker.timer = Infinity;
        return;
      }
      walker.stop = stop;
      walker.state = 'standing';
      walker.appear = 1;
      // Um de cada lado da porta, se tiver mais moradores que portas secas.
      const side = Math.floor(i / dry.length) % 2 === 0 ? 1 : -1;
      const center = this.map.tileCenter(stop.door.col, stop.door.row);
      const [ix, iz] = stop.inward;
      walker.position.set(
        center.x + ix * STAND_INWARD - iz * STAND_ASIDE * side,
        0,
        center.z + iz * STAND_INWARD + ix * STAND_ASIDE * side,
      );
      walker.yaw = walker.targetYaw = Math.atan2(-ix, -iz);
    });
  }

  private step(walker: Walker, dt: number): void {
    switch (walker.state) {
      case 'standing':
        return;
      case 'inside':
        walker.appear = 0;
        walker.timer -= dt;
        if (walker.timer <= 0) this.comeOut(walker);
        return;
      case 'vanishing':
        walker.swing = 0;
        walker.appear = Math.max(0, walker.appear - dt / VANISH_SECONDS);
        if (walker.appear <= 0) {
          walker.state = 'inside';
          walker.timer = randomBetween(PEDESTRIANS.insideMin, PEDESTRIANS.insideMax);
          walker.stop = shuffled(this.stops).find((stop) => !this.flooded(stop.door)) ?? walker.stop;
        }
        return;
      case 'walking':
        this.walk(walker, dt);
    }
  }

  /** Sai do prédio onde está (ou de outro, se a porta dele alagou) rumo a outro prédio. */
  private comeOut(walker: Walker): void {
    const from = this.flooded(walker.stop.door)
      ? shuffled(this.stops).find((stop) => !this.flooded(stop.door))
      : walker.stop;
    const plan = from && this.planRoute(walker, from.door, from.id);
    if (!from || !plan) {
      walker.timer = RETRY_SECONDS;
      return;
    }
    walker.stop = from;
    walker.target = plan.target;
    walker.waypoints.length = 0;
    walker.waypoints.push(...plan.points);
    walker.position.copy(from.doorPoint);
    walker.fadeIn = from.doorPoint;
    walker.appear = 0;
    walker.yaw = walker.targetYaw = Math.atan2(-from.inward[0], -from.inward[1]);
    walker.state = 'walking';
  }

  private walk(walker: Walker, dt: number): void {
    let remaining = walker.speed * dt;
    while (remaining > 0 && walker.waypoints.length > 0) {
      const target = walker.waypoints[0];
      const dx = target.x - walker.position.x;
      const dz = target.z - walker.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4) walker.targetYaw = Math.atan2(dx, dz);
      if (dist <= remaining) {
        walker.position.x = target.x;
        walker.position.z = target.z;
        remaining -= dist;
        walker.waypoints.shift();
      } else {
        walker.position.x += (dx / dist) * remaining;
        walker.position.z += (dz / dist) * remaining;
        remaining = 0;
      }
    }
    walker.yaw += angleDelta(walker.yaw, walker.targetYaw) * (1 - Math.exp(-10 * dt));
    walker.phase += dt * PEDESTRIANS.stepRate * Math.PI * (walker.speed / PEDESTRIANS.speed);
    walker.swing = 1;

    // Some ao chegar à porta do destino e aparece ao sair da porta de onde veio.
    const fade = PEDESTRIANS.doorFade;
    let appear = 1;
    if (walker.fadeIn) {
      const fromDoor = distance2D(walker.position, walker.fadeIn);
      if (fromDoor >= fade) walker.fadeIn = null;
      else appear = fromDoor / fade;
    }
    if (walker.target) appear = Math.min(appear, distance2D(walker.position, walker.target.doorPoint) / fade);
    walker.appear = MathUtils.clamp(appear, 0, 1);

    if (walker.waypoints.length === 0) {
      // Chegou: entra no prédio. No abrigo, durante a chuva forte, fica até ela passar.
      walker.state = 'inside';
      walker.appear = 0;
      walker.stop = walker.target ?? walker.stop;
      walker.target = null;
      walker.timer =
        walker.sheltered && walker.stop.id === SHELTER && this.climate.eixo === 'durante'
          ? Infinity
          : randomBetween(PEDESTRIANS.insideMin, PEDESTRIANS.insideMax);
    }
  }

  private flooded(cell: Cell): boolean {
    return this.climate.isFlooded(cell.col, cell.row);
  }

  /** Põe cada parte de cada morador no lugar (um InstancedMesh por parte). */
  private writeMatrices(): void {
    const { map, root, part, matrix, quat, scale, point } = this;
    const umbrella = MathUtils.smoothstep(this.open, 0, 1);
    const calm = this.lastCalm;
    for (const walker of this.walkers) {
      const i = walker.index;
      const size = PEDESTRIANS.scale * walker.appear;
      if (size <= 1e-3) {
        for (const mesh of [this.clothes, this.heads, this.umbrellas, this.shadows]) mesh.setMatrixAt(i, ZERO);
        this.legs.setMatrixAt(i * 2, ZERO);
        this.legs.setMatrixAt(i * 2 + 1, ZERO);
        continue;
      }
      const { x, z } = walker.position;
      const ground = map.walkHeightAt(x, z);
      const moving = walker.state === 'walking' && !calm;
      const bob = moving ? Math.abs(Math.cos(walker.phase)) * 0.03 * size : 0;
      root.compose(point.set(x, ground + bob, z), quat.setFromAxisAngle(UP, walker.yaw), scale.setScalar(size));
      this.clothes.setMatrixAt(i, root);
      this.heads.setMatrixAt(i, root);

      const swing = moving ? Math.sin(walker.phase) * 0.55 * walker.swing : 0;
      for (const side of [0, 1]) {
        part.makeRotationX(side === 0 ? swing : -swing).setPosition(side === 0 ? -HIP_X : HIP_X, HIP_Y, 0);
        this.legs.setMatrixAt(i * 2 + side, matrix.multiplyMatrices(root, part));
      }

      if (umbrella > 1e-3) {
        part.compose(HAND, UMBRELLA_TILT, scale.setScalar(umbrella));
        this.umbrellas.setMatrixAt(i, matrix.multiplyMatrices(root, part));
      } else {
        this.umbrellas.setMatrixAt(i, ZERO);
      }

      matrix.compose(point.set(x, ground + 0.03, z), quat.identity(), scale.setScalar(size));
      this.shadows.setMatrixAt(i, matrix);
    }
    for (const mesh of [this.clothes, this.heads, this.legs, this.umbrellas, this.shadows]) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
