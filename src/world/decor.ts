import {
  Box3,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  type BufferGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { ACCIDENT, PLAYER } from '../config';
import { prefersReducedMotion } from '../player/character';
import { PartBuilder } from './buildings';
import { type CityMap, type PlaceSite, type Side, tileNoise } from './cityMap';
import { FadeableInstances, type Fader, TALL_CELL_COVER_POINTS } from './fade';
import { type PlaceId, STREETS } from './layout';
import { enableShadows } from './scene';
import { createNumberPlate } from './streetSigns';

const HOUSE_WALLS = [0xf5e6c8, 0xe8d5b7, 0xf2c6a0, 0xdce8f0, 0xf7f3e8, 0xe9c9c9, 0xcfe3c6];
const HOUSE_ROOFS = [0xb5533c, 0x8d4e3a, 0xc9763c, 0x7a6a5a, 0xa4473a];
const BUILDING_WALLS = [0xe9dfcf, 0xd3dfe8, 0xecd5b4, 0xd6e2d0, 0xead6d8, 0xdcd6ea];
const BUILDING_TOP = 0x8e959b;
const TREE_CROWNS = [0x5e9e3c, 0x6daa45, 0x4f8f3a, 0x7cb653];
const TREE_TRUNK = 0x7a5236;

/**
 * Cores da parede, dos vidros e da porta dentro do desenho de uma casa ou prédio. A placa de vídeo
 * multiplica pela cor de cada um (a parede fica com a cor dele; vidro e porta, um pouco tingidos).
 */
const WALL_TINT = 0xffffff;
const GLASS_TINT = 0x6d9ccc;
const DOOR_TINT = 0x76503a;
/** Topo dos prédios: laje, caixa d'água azul e casinha das máquinas (a cor já vem no desenho). */
const ROOF_SLAB = BUILDING_TOP;
const WATER_TANK = 0x3f88c5;
const WATER_TANK_LID = 0x2f6fa8;
const MACHINE_ROOM = 0xc9c4ba;

/** Prédios comuns: de 3 a 5 andares, cada um com a sua fileira de janelas. */
const BUILDING_FLOORS_MIN = 3;
const BUILDING_FLOOR_VARIANTS = 3;
const BUILDING_FLOOR_HEIGHT = 0.75;
/** Quanto o prédio entra no chão (esconde frestas no terreno irregular) e a mureta acima do último andar. */
const BUILDING_SINK = 0.3;
const BUILDING_PARAPET = 0.25;
/** Altura da laje do topo; o desenho do topo tem 1 de altura e é esticado para isso. */
const ROOF_SLAB_HEIGHT = 0.18;

/**
 * Corpo de casa de 1 de lado, base em y = 0: parede, porta e janela na frente (+z) e duas janelas
 * no lado (+x) — as faces que a câmera vê. A escala de cada casa estica o desenho todo junto.
 */
function houseBodyGeometry(): BufferGeometry {
  const b = new PartBuilder();
  b.box(1, 1, 1, 0, 0, 0, WALL_TINT);
  b.box(0.2, 0.5, 0.03, -0.2, 0.2, 0.5, DOOR_TINT);
  b.box(0.24, 0.24, 0.03, 0.2, 0.5, 0.5, GLASS_TINT);
  for (const along of [-0.2, 0.2]) b.box(0.03, 0.24, 0.24, 0.5, 0.5, along, GLASS_TINT);
  return b.build();
}

/**
 * Corpo de prédio de 1 de lado com `floors` andares: duas janelas por andar na frente e no lado,
 * e a porta no térreo. As medidas valem para o prédio em chão plano (a escala em y é a altura toda).
 */
function buildingBodyGeometry(floors: number): BufferGeometry {
  const height = BUILDING_SINK + floors * BUILDING_FLOOR_HEIGHT + BUILDING_PARAPET;
  const frac = (y: number): number => y / height;
  const b = new PartBuilder();
  b.box(1, 1, 1, 0, 0, 0, WALL_TINT);
  const windowH = frac(0.36);
  for (let floor = 0; floor < floors; floor++) {
    const y = frac(BUILDING_SINK + floor * BUILDING_FLOOR_HEIGHT + 0.2);
    for (const along of [-0.22, 0.22]) {
      if (floor === 0 && along < 0) {
        b.box(0.22, frac(0.6), 0.03, along, frac(BUILDING_SINK - 0.05), 0.5, DOOR_TINT);
      } else {
        b.box(0.26, windowH, 0.03, along, y, 0.5, GLASS_TINT);
      }
      b.box(0.03, windowH, 0.26, 0.5, y, along, GLASS_TINT);
    }
  }
  return b.build();
}

/** Topo do prédio: laje, caixa d'água e casinha das máquinas. Em y, 1 = a altura da laje. */
function buildingTopGeometry(): BufferGeometry {
  const up = (y: number): number => y / ROOF_SLAB_HEIGHT;
  const b = new PartBuilder();
  b.box(1, 1, 1, 0, 0, 0, ROOF_SLAB);
  b.cylinder(0.11, 0.11, up(0.36), -0.22, 1, -0.2, WATER_TANK, 10);
  b.cylinder(0.125, 0.125, up(0.06), -0.22, 1 + up(0.36), -0.2, WATER_TANK_LID, 10);
  b.box(0.26, up(0.3), 0.22, 0.2, 1, -0.22, MACHINE_ROOM);
  return b.build();
}

interface Placement {
  position: Vector3;
  scale: Vector3;
  rotationY: number;
  color: number;
}

/** Os objetos repetidos de um tipo, com o par normal/apagado (um desenho só para cada lista). */
function instanced(geometry: BufferGeometry, items: Placement[], name: string): FadeableInstances {
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  return new FadeableInstances(
    geometry,
    items.map((it) => ({
      matrix: new Matrix4().compose(it.position, q.setFromAxisAngle(up, it.rotationY), it.scale),
      color: it.color,
    })),
    name,
  );
}

/**
 * Duas peças do mesmo objeto (corpo e telhado, tronco e copa) apagam juntas.
 * As duas listas têm o mesmo tamanho: o item i de uma é a outra metade do item i da outra.
 * `cellCoverPoints`: quantos pontos de uma casa destacada o objeto precisa tapar para apagar (ver fade.ts).
 */
function addPairs(fader: Fader, a: FadeableInstances, b: FadeableInstances, cellCoverPoints?: number): Box3[] {
  const boxes: Box3[] = [];
  for (let i = 0; i < a.count; i++) {
    const box = a.boxOf(i).union(b.boxOf(i, new Box3()));
    boxes.push(box);
    fader.add({
      box,
      cellCoverPoints,
      setFaded: (faded) => {
        a.setFaded(i, faded);
        b.setFaded(i, faded);
      },
    });
  }
  fader.onCommit(() => {
    a.commit();
    b.commit();
  });
  return boxes;
}

function pick<T>(list: readonly T[], r: number): T {
  return list[Math.min(list.length - 1, Math.floor(r * list.length))];
}

/** Menor e maior altura do terreno sob um quadrado centrado em (x, z). */
function groundRange(map: CityMap, x: number, z: number, half: number): [number, number] {
  const hs = [
    map.heightAt(x, z),
    map.heightAt(x - half, z - half),
    map.heightAt(x + half, z - half),
    map.heightAt(x - half, z + half),
    map.heightAt(x + half, z + half),
  ];
  return [Math.min(...hs), Math.max(...hs)];
}

export interface Decor {
  readonly group: Group;
  /** Caixa de cada casa e prédio comum (sem as árvores): os nomes das ruas fogem delas. */
  readonly obstacles: readonly Box3[];
}

/** Casas, prédios comuns, árvores e ponte. O que tapa a vista é registrado no `fader`. */
export function createDecor(map: CityMap, fader: Fader): Decor {
  const group = new Group();
  group.name = 'decoracao';

  const houseBodies: Placement[] = [];
  const houseRoofs: Placement[] = [];
  /** Prédios comuns por número de andares (cada número tem o seu desenho de janelas). */
  const blocks = new Map<number, { bodies: Placement[]; tops: Placement[] }>();
  const trunks: Placement[] = [];
  const crowns: Placement[] = [];

  const addTree = (x: number, z: number, n: number): void => {
    const trunkH = 0.45 + n * 0.35;
    const crownR = 0.55 + n * 0.35;
    const y = map.heightAt(x, z);
    trunks.push({ position: new Vector3(x, y - 0.2, z), scale: new Vector3(1, trunkH + 0.2, 1), rotationY: 0, color: TREE_TRUNK });
    crowns.push({
      position: new Vector3(x, y + trunkH + crownR * 0.6, z),
      scale: new Vector3(crownR, crownR * 1.1, crownR),
      rotationY: n * Math.PI * 2,
      color: pick(TREE_CROWNS, tileNoise(Math.round(x * 10), Math.round(z * 10), 7)),
    });
  };

  const center = new Vector3();
  for (const tile of map.tiles) {
    const { col, row } = tile;
    const r1 = tileNoise(col, row, 2);
    const r2 = tileNoise(col, row, 3);
    const r3 = tileNoise(col, row, 4);
    map.tileCenter(col, row, center);
    const jx = (r1 - 0.5) * 0.4;
    const jz = (r2 - 0.5) * 0.4;

    if (tile.kind === 'house') {
      const w = 1.1 + r1 * 0.35;
      const d = 1.1 + r2 * 0.35;
      const x = center.x + jx;
      const z = center.z + jz;
      const [low, high] = groundRange(map, x, z, Math.max(w, d) / 2);
      const bottom = low - 0.3;
      const top = high + 0.85 + r3 * 0.4;
      // No morro as casas ficam levemente tortas, como em ocupação de encosta.
      const yaw = tile.level >= 4 ? (r3 - 0.5) * 0.6 : 0;
      houseBodies.push({ position: new Vector3(x, bottom, z), scale: new Vector3(w, top - bottom, d), rotationY: yaw, color: pick(HOUSE_WALLS, r3) });
      houseRoofs.push({ position: new Vector3(x, top, z), scale: new Vector3(w + 0.2, 0.55 + r1 * 0.25, d + 0.2), rotationY: yaw, color: pick(HOUSE_ROOFS, r2) });
    } else if (tile.kind === 'building') {
      const w = 1.4 + r1 * 0.2;
      const x = center.x + jx * 0.5;
      const z = center.z + jz * 0.5;
      const [low, high] = groundRange(map, x, z, w / 2);
      const floors = BUILDING_FLOORS_MIN + Math.min(BUILDING_FLOOR_VARIANTS - 1, Math.floor(r3 * BUILDING_FLOOR_VARIANTS));
      const bottom = low - BUILDING_SINK;
      const top = high + floors * BUILDING_FLOOR_HEIGHT + BUILDING_PARAPET;
      let list = blocks.get(floors);
      if (!list) {
        list = { bodies: [], tops: [] };
        blocks.set(floors, list);
      }
      list.bodies.push({ position: new Vector3(x, bottom, z), scale: new Vector3(w, top - bottom, w), rotationY: 0, color: pick(BUILDING_WALLS, r2) });
      // O topo já tem as cores no desenho: a cor da instância é branca (não muda nada).
      list.tops.push({ position: new Vector3(x, top, z), scale: new Vector3(w + 0.15, ROOF_SLAB_HEIGHT, w + 0.15), rotationY: 0, color: 0xffffff });
    } else if (tile.kind === 'tree') {
      addTree(center.x + jx, center.z + jz, r3);
      if (r1 < 0.35) addTree(center.x - jx * 1.6 + 0.3, center.z - jz * 1.6 - 0.3, r2);
    }
  }

  addPlazaTrees(map, addTree);

  // Geometrias com a base em y = 0, para a escala em y virar a altura (casas e prédios: lá em cima).
  const roof = new ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  const trunk = new CylinderGeometry(0.1, 0.14, 1, 5).translate(0, 0.5, 0);
  const crown = new IcosahedronGeometry(1, 0);

  // [corpo, topo, é obstáculo para os nomes das ruas, pontos tapados de uma casa destacada para apagar]
  const pairs: [FadeableInstances, FadeableInstances, boolean, number?][] = [
    [instanced(houseBodyGeometry(), houseBodies, 'casas'), instanced(roof, houseRoofs, 'telhados'), true],
  ];
  const buildingTop = buildingTopGeometry();
  for (const [floors, list] of blocks) {
    pairs.push([
      instanced(buildingBodyGeometry(floors), list.bodies, `predios-${floors}-andares`),
      instanced(buildingTop, list.tops, `predios-${floors}-andares-topo`),
      true,
      TALL_CELL_COVER_POINTS,
    ]);
  }
  pairs.push([instanced(trunk, trunks, 'troncos'), instanced(crown, crowns, 'copas'), false]);
  const obstacles: Box3[] = [];
  for (const [a, b, isObstacle, cellCoverPoints] of pairs) {
    const boxes = addPairs(fader, a, b, cellCoverPoints);
    if (isObstacle) obstacles.push(...boxes);
    // Normais e apagados fazem sombra: a sombra é desenhada uma vez só (src/world/scene.ts) e
    // tem que ter todo mundo, em qualquer lista que esteja naquela hora.
    for (const mesh of [a.solid, a.faded, b.solid, b.faded]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    group.add(a.solid, a.faded, b.solid, b.faded);
  }

  const extras = new Group();
  for (const bridge of createBridges(map)) extras.add(bridge);
  const fountains = createFountains(map);
  if (fountains) extras.add(fountains);
  const furniture = createPlazaFurniture(map);
  if (furniture) extras.add(furniture);
  extras.add(createStreetPoles(map));
  enableShadows(extras);
  group.add(extras);
  return { group, obstacles };
}

const BENCH_WOOD = 0x9a6a3a;
const IRON = 0x34473c;
const LAMP_GLOBE = 0xfff3d1;
const BED_STONE = 0xbdb3a0;
const BED_GRASS = 0x5e9e3c;
const BUSH = 0x4f8f3a;
const FLOWERS = [0xe2559a, 0xf2c14e, 0xffffff, 0xd94f3a, 0xb07ad6];

/**
 * Bancos, postes de jardim e canteiros da praça. Tudo fica nas quinas entre os tiles e na borda,
 * longe do centro dos tiles (onde o peão para e por onde passa): a praça continua toda caminhável.
 * Postes nas quinas da fonte; canteiros redondos nas outras quinas de dentro; na borda, banco e
 * canteiro se alternam. Nada encosta no lugar do acidente (o carro aparece ali na missão).
 */
function createPlazaFurniture(map: CityMap): Mesh | null {
  const plaza = map.tiles.filter((t) => t.kind === 'plaza');
  if (plaza.length === 0) return null;
  const minCol = Math.min(...plaza.map((t) => t.col));
  const maxCol = Math.max(...plaza.map((t) => t.col));
  const minRow = Math.min(...plaza.map((t) => t.row));
  const maxRow = Math.max(...plaza.map((t) => t.row));
  const kindAt = (col: number, row: number) => map.tile(col, row)?.kind;
  const open = (col: number, row: number): boolean => kindAt(col, row) === 'plaza' || kindAt(col, row) === 'fountain';

  const b = new PartBuilder();
  const flower = (x: number, y: number, z: number, n: number): void => {
    b.box(0.09, 0.09, 0.09, x, y, z, FLOWERS[Math.floor(n * FLOWERS.length) % FLOWERS.length]);
  };

  const lamp = (x: number, z: number): void => {
    const y = map.heightAt(x, z);
    b.cylinder(0.09, 0.11, 0.12, x, y, z, IRON, 8);
    b.cylinder(0.035, 0.045, 1.5, x, y + 0.1, z, IRON, 6);
    b.cylinder(0.06, 0.1, 0.06, x, y + 1.58, z, IRON, 8);
    b.add(new IcosahedronGeometry(0.14, 1), LAMP_GLOBE, x, y + 1.76, z);
  };

  const roundBed = (x: number, z: number, n: number): void => {
    const y = map.heightAt(x, z);
    b.cylinder(0.34, 0.36, 0.16, x, y, z, BED_STONE, 12);
    b.cylinder(0.3, 0.3, 0.03, x, y + 0.16, z, BED_GRASS, 12);
    b.add(new IcosahedronGeometry(0.2, 0), BUSH, x, y + 0.34, z);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + n * Math.PI;
      flower(x + Math.cos(a) * 0.24, y + 0.17, z + Math.sin(a) * 0.24, tileNoise(i, Math.round(n * 100), 9));
    }
  };

  // Na borda: `nx`/`nz` apontam para dentro da praça; o comprimento corre ao longo da borda.
  const bench = (x: number, z: number, nx: number, nz: number): void => {
    const y = map.heightAt(x, z);
    const alongX = nz !== 0;
    const size = (len: number, dep: number): [number, number] => (alongX ? [len, dep] : [dep, len]);
    for (const s of [-0.36, 0.36]) {
      const [w, d] = size(0.06, 0.28);
      b.box(w, 0.26, d, x + (alongX ? s : 0), y, z + (alongX ? 0 : s), IRON);
    }
    const [sw, sd] = size(0.9, 0.32);
    b.box(sw, 0.06, sd, x, y + 0.26, z, BENCH_WOOD);
    const [bw, bd] = size(0.9, 0.05);
    b.box(bw, 0.24, bd, x - nx * 0.15, y + 0.34, z - nz * 0.15, BENCH_WOOD);
  };

  const rectBed = (x: number, z: number, alongX: boolean, n: number): void => {
    const y = map.heightAt(x, z);
    const [w, d] = alongX ? [0.8, 0.34] : [0.34, 0.8];
    b.box(w, 0.16, d, x, y, z, BED_STONE);
    b.box(w - 0.08, 0.03, d - 0.08, x, y + 0.16, z, BED_GRASS);
    for (let i = 0; i < 5; i++) {
      const t = -0.3 + i * 0.15;
      const across = (tileNoise(i, Math.round(n * 100), 10) - 0.5) * 0.12;
      flower(x + (alongX ? t : across), y + 0.18, z + (alongX ? across : t), tileNoise(i, Math.round(n * 100), 11));
    }
  };

  // Quinas de dentro da praça.
  for (let gr = minRow + 1; gr <= maxRow; gr++) {
    for (let gc = minCol + 1; gc <= maxCol; gc++) {
      const around = [kindAt(gc - 1, gr - 1), kindAt(gc, gr - 1), kindAt(gc - 1, gr), kindAt(gc, gr)];
      const x = map.colToX(gc);
      const z = map.rowToZ(gr);
      if (around.includes('fountain')) lamp(x, z);
      else if (around.every((k) => k === 'plaza' || k === 'place')) roundBed(x, z, tileNoise(gc, gr, 12));
    }
  }

  // Quinas da borda: banco e canteiro se alternando, um pouco para dentro da praça.
  const inset = 0.32;
  const border = (gc: number, gr: number, inside: [number, number][], nx: number, nz: number): void => {
    if (!inside.every(([c, r]) => open(c, r))) return;
    const x = map.colToX(gc) + nx * inset;
    const z = map.rowToZ(gr) + nz * inset;
    if ((gc + gr) % 2 === 0) bench(x, z, nx, nz);
    else rectBed(x, z, nz !== 0, tileNoise(gc, gr, 13));
  };
  for (let gc = minCol + 1; gc <= maxCol; gc++) {
    border(gc, minRow, [[gc - 1, minRow], [gc, minRow]], 0, 1);
    border(gc, maxRow + 1, [[gc - 1, maxRow], [gc, maxRow]], 0, -1);
  }
  for (let gr = minRow + 1; gr <= maxRow; gr++) {
    border(minCol, gr, [[minCol, gr - 1], [minCol, gr]], 1, 0);
    border(maxCol + 1, gr, [[maxCol, gr - 1], [maxCol, gr]], -1, 0);
  }

  const mesh = new Mesh(b.build(), new MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'praca-mobiliario';
  return mesh;
}

const FOUNTAIN_STONE = 0xc9c2b4;
const FOUNTAIN_STONE_DARK = 0xa9a294;
const FOUNTAIN_WATER = 0x7cc4e8;

/** Fonte da praça (tile "F"): bacia redonda com água, coluna, bacia menor em cima e esguicho. Parada. */
function createFountains(map: CityMap): Mesh | null {
  const b = new PartBuilder();
  let count = 0;
  const center = new Vector3();
  for (const tile of map.tiles) {
    if (tile.kind !== 'fountain') continue;
    map.tileCenter(tile.col, tile.row, center);
    const { x, z } = center;
    const y = map.heightAt(x, z);
    b.cylinder(0.92, 0.96, 0.12, x, y - 0.02, z, FOUNTAIN_STONE_DARK, 18); // degrau
    b.cylinder(0.85, 0.88, 0.34, x, y, z, FOUNTAIN_STONE, 18); // bacia
    b.cylinder(0.74, 0.74, 0.04, x, y + 0.3, z, FOUNTAIN_WATER, 18); // água
    b.cylinder(0.12, 0.16, 0.62, x, y + 0.3, z, FOUNTAIN_STONE, 8); // coluna
    b.cylinder(0.36, 0.18, 0.14, x, y + 0.9, z, FOUNTAIN_STONE, 14); // bacia de cima
    b.cylinder(0.3, 0.3, 0.03, x, y + 1.02, z, FOUNTAIN_WATER, 14); // água de cima
    b.cylinder(0.04, 0.07, 0.3, x, y + 1.04, z, FOUNTAIN_WATER, 6); // esguicho
    count++;
  }
  if (count === 0) return null;
  const mesh = new Mesh(b.build(), new MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'fontes';
  return mesh;
}

/** Árvores nos quatro cantos de fora da praça. */
function addPlazaTrees(map: CityMap, addTree: (x: number, z: number, n: number) => void): void {
  const plaza = map.tiles.filter((t) => t.kind === 'plaza');
  if (plaza.length === 0) return;
  const minCol = Math.min(...plaza.map((t) => t.col));
  const maxCol = Math.max(...plaza.map((t) => t.col));
  const minRow = Math.min(...plaza.map((t) => t.row));
  const maxRow = Math.max(...plaza.map((t) => t.row));
  const inset = 0.45;
  const x0 = map.colToX(minCol) + inset;
  const x1 = map.colToX(maxCol + 1) - inset;
  const z0 = map.rowToZ(minRow) + inset;
  const z1 = map.rowToZ(maxRow + 1) - inset;
  addTree(x0, z0, 0.6);
  addTree(x1, z0, 0.4);
  addTree(x0, z1, 0.5);
  addTree(x1, z1, 0.7);
}

/** Pontes: tabuleiro, guarda-corpo e pilares, na altura calculada pelo CityMap. */
function createBridges(map: CityMap): Mesh[] {
  const meshes: Mesh[] = [];
  const material = new MeshLambertMaterial({ vertexColors: true });
  const ts = map.tileSize;

  for (const bridge of map.bridges) {
    const { minCol, maxCol, minRow, maxRow, northSouth } = bridge;
    const deckTop = bridge.deckY;
    const cx = map.colToX((minCol + maxCol + 1) / 2);
    const cz = map.rowToZ((minRow + maxRow + 1) / 2);
    const length = ((northSouth ? maxRow - minRow : maxCol - minCol) + 1) * ts;
    const width = 1.7;
    const b = new PartBuilder();
    const along = (l: number, w: number): [number, number] => (northSouth ? [w, l] : [l, w]);

    const [dw, dd] = along(length, width);
    b.box(dw, 0.3, dd, 0, deckTop - 0.3, 0, 0xa8a39a);
    for (const side of [-1, 1]) {
      const [rw, rd] = along(length, 0.12);
      const [ox, oz] = northSouth ? [side * (width / 2 - 0.06), 0] : [0, side * (width / 2 - 0.06)];
      b.box(rw, 0.35, rd, ox, deckTop, oz, 0xe6e1d6);
    }
    for (const t of bridge.tiles) {
      const p = map.tileCenter(t.col, t.row);
      if (p.y > deckTop - 0.6) continue; // só põe pilar onde há vão embaixo
      b.cylinder(0.22, 0.28, deckTop - 0.3 - (p.y - 0.4), p.x - cx, p.y - 0.4, p.z - cz, 0x9a958c, 8);
    }

    const mesh = new Mesh(b.build(), material);
    mesh.position.set(cx, 0, cz);
    mesh.name = 'ponte';
    meshes.push(mesh);
  }
  return meshes;
}

const POLE_CONCRETE = 0xb8b4ac;
const POLE_ARM = 0x8d8a83;
const POLE_INSULATOR = 0xe8e4dc;
const LAMP_HOUSING = 0x5f666d;
/** A lente da luminária acesa (sem luz da cena: parece acesa até no tempo fechado) e apagada. */
const LAMP_ON = 0xfff1b8;
const LAMP_OFF = 0x9a9890;
/** Altura do poste acima do chão; ele entra um pouco no chão, para não sobrar fresta no terreno. */
const STREET_POLE_HEIGHT = 3;
const STREET_POLE_SINK = 0.2;
/** Braço da luminária: altura onde sai do poste, comprimento e quanto sobe (radianos). */
const LAMP_ARM_Y = 2.35;
const LAMP_ARM_LENGTH = 0.75;
const LAMP_ARM_TILT = 0.22;
/** Ponta do braço, no desenho do poste (o braço aponta para +z). */
const LAMP_END_Y = LAMP_ARM_Y + Math.sin(LAMP_ARM_TILT) * LAMP_ARM_LENGTH;
const LAMP_END_Z = Math.cos(LAMP_ARM_TILT) * LAMP_ARM_LENGTH;
/** De quantos em quantos tiles de rua vem um poste. */
const STREET_POLE_SPACING = 3;
/** Distância do poste até a borda do tile da rua (fica no meio-fio, longe dos peões no meio da rua). */
const STREET_POLE_CURB = 0.13;
/** Um poste de rua não fica tão perto do poste de um lugar (o do acidente, do outro lado da rua). */
const STREET_POLE_PLACE_GAP = 2.5;

/** Poste e lente da luminária: um desenho só, para todos os postes da cidade (e o do acidente). */
let poleParts: { body: BufferGeometry; lens: BufferGeometry } | null = null;

/**
 * Poste de concreto com a base em y = 0: cruzeta lá em cima, ao longo da rua, com dois isoladores,
 * e o braço da luminária apontando para o meio da rua (+z). A lente fica num desenho à parte (acesa).
 */
function streetPoleParts(): { body: BufferGeometry; lens: BufferGeometry } {
  if (poleParts) return poleParts;
  const h = STREET_POLE_HEIGHT;
  const b = new PartBuilder();
  b.cylinder(0.055, 0.085, h + STREET_POLE_SINK, 0, -STREET_POLE_SINK, 0, POLE_CONCRETE, 8);
  b.box(0.8, 0.07, 0.08, 0, h - 0.28, 0, POLE_ARM);
  for (const x of [-0.32, 0.32]) b.cylinder(0.025, 0.03, 0.09, x, h - 0.21, 0, POLE_INSULATOR, 6);
  // O cilindro nasce em pé: girar em x por (90° − inclinação) deita ele para +z, subindo um pouco.
  b.add(
    new CylinderGeometry(0.025, 0.03, LAMP_ARM_LENGTH, 6),
    POLE_ARM,
    0,
    LAMP_ARM_Y + (Math.sin(LAMP_ARM_TILT) * LAMP_ARM_LENGTH) / 2,
    LAMP_END_Z / 2,
    Math.PI / 2 - LAMP_ARM_TILT,
  );
  b.box(0.17, 0.07, 0.34, 0, LAMP_END_Y - 0.05, LAMP_END_Z + 0.08, LAMP_HOUSING);
  const body = b.build();
  const lens = new PartBuilder().box(0.13, 0.02, 0.28, 0, LAMP_END_Y - 0.07, LAMP_END_Z + 0.08, LAMP_ON).build();
  poleParts = { body, lens };
  return poleParts;
}

/** O poste não segura o toque: ele passa e acerta o chão atrás (src/player/clickToMove.ts). */
function ignoreTaps(mesh: Mesh): void {
  mesh.raycast = () => {};
}

/** Um poste solto (o do acidente): poste e lente, com a luminária acesa ou apagada. */
function createPole(lit: boolean): Group {
  const { body, lens } = streetPoleParts();
  const pole = new Group();
  const bodyMesh = new Mesh(body, new MeshLambertMaterial({ vertexColors: true }));
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  const lensMesh = new Mesh(lens, lit ? new MeshBasicMaterial({ color: LAMP_ON }) : new MeshLambertMaterial({ color: LAMP_OFF }));
  for (const mesh of [bodyMesh, lensMesh]) ignoreTaps(mesh);
  pole.add(bodyMesh, lensMesh);
  return pole;
}

/** Do lugar para a rua (x, z), pelo lado da porta. */
const TO_STREET: Record<Side, readonly [number, number]> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
};

/**
 * Onde ficam o carro e o poste do acidente, num lugar com a porta para a rua. O carro fica de lado
 * para a rua; o poste, em pé na beira da rua, um pouco para o lado do carro, com a luminária para a rua.
 */
function accidentSpot(map: CityMap, site: PlaceSite) {
  const cx = map.colToX((site.minCol + site.maxCol + 1) / 2);
  const cz = map.rowToZ((site.minRow + site.maxRow + 1) / 2);
  const toStreet = TO_STREET[site.doorSide];
  const carYaw = toStreet[0] === 0 ? 0 : Math.PI / 2; // de lado para a rua
  // A frente do carro (+x no desenho dele), no mundo.
  const ahead = [Math.cos(carYaw), -Math.sin(carYaw)];
  const out = map.tileSize / 2 - 0.15;
  return {
    cx,
    cz,
    car: { x: cx + toStreet[0] * 0.25, z: cz + toStreet[1] * 0.25, yaw: carYaw },
    pole: {
      x: cx + ahead[0] * 1.7 + toStreet[0] * out,
      z: cz + ahead[1] * 1.7 + toStreet[1] * out,
      // O braço (+z no desenho do poste) aponta para a rua.
      yaw: Math.atan2(toStreet[0], toStreet[1]),
    },
    // O meio da cabine do carro, onde o poste caído se apoia.
    cabin: { x: cx + toStreet[0] * 0.25 - ahead[0] * 0.08, z: cz + toStreet[1] * 0.25 - ahead[1] * 0.08 },
    toStreet,
    along: toStreet[0] === 0, // a rua corre ao longo de x
  };
}

/**
 * Onde ficam os postes das ruas: em cada trecho de STREETS, um a cada STREET_POLE_SPACING tiles, no
 * meio-fio do lado mais longe da câmera (norte numa rua de linha, oeste numa de coluna): o poste nunca
 * fica entre a câmera e a rua. Fora de cruzamento, de porta e da ponte; do lado de fora da rua tem que
 * ter chão (não rio nem o lugar do acidente) e longe do poste do acidente, que já tem o dele.
 */
function streetPolePlacements(map: CityMap): { position: Vector3; rotationY: number }[] {
  const doors = new Set([...map.sites.values(), ...map.places.values()].map((s) => `${s.door.col},${s.door.row}`));
  const placePoles = [...map.places.values()].map((site) => accidentSpot(map, site).pole);
  const kindAt = (col: number, row: number) => map.tile(col, row)?.kind;
  const road = (col: number, row: number): boolean => kindAt(col, row) === 'street' || kindAt(col, row) === 'bridge';
  const inset = map.tileSize / 2 - STREET_POLE_CURB;
  const center = new Vector3();
  const out: { position: Vector3; rotationY: number }[] = [];

  for (const segment of STREETS) {
    const isRow = segment.row !== undefined;
    const line = (isRow ? segment.row : segment.col) as number;
    let since = STREET_POLE_SPACING - 1;
    for (let i = segment.from; i <= segment.to; i++) {
      since++;
      const [col, row] = isRow ? [i, line] : [line, i];
      if (since < STREET_POLE_SPACING || kindAt(col, row) !== 'street' || doors.has(`${col},${row}`)) continue;
      // Os vizinhos dos dois lados da rua: o primeiro é o lado do poste (norte ou oeste).
      const [oc, or, ic, ir] = isRow ? [col, row - 1, col, row + 1] : [col - 1, row, col + 1, row];
      if (road(oc, or) || road(ic, ir)) continue; // cruzamento
      const outside = kindAt(oc, or);
      if (outside === undefined || outside === 'river' || outside === 'place') continue;
      map.tileCenter(col, row, center);
      const x = isRow ? center.x : center.x - inset;
      const z = isRow ? center.z - inset : center.z;
      if (placePoles.some((p) => Math.hypot(p.x - x, p.z - z) < STREET_POLE_PLACE_GAP)) continue;
      // O braço (+z no desenho) aponta para o meio da rua: para o sul ou para o leste.
      out.push({ position: new Vector3(x, map.heightAt(x, z), z), rotationY: isRow ? 0 : Math.PI / 2 });
      since = 0;
    }
  }
  return out;
}

/** Os postes de todas as ruas, todos iguais: dois InstancedMesh (poste e lente acesa). */
function createStreetPoles(map: CityMap): Group {
  const group = new Group();
  group.name = 'postes';
  const placements = streetPolePlacements(map);
  if (placements.length === 0) return group;
  const { body, lens } = streetPoleParts();
  const bodies = new InstancedMesh(body, new MeshLambertMaterial({ vertexColors: true }), placements.length);
  bodies.name = 'postes-concreto';
  const lenses = new InstancedMesh(lens, new MeshBasicMaterial({ color: LAMP_ON }), placements.length);
  lenses.name = 'postes-luminarias';
  const matrix = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const one = new Vector3(1, 1, 1);
  placements.forEach(({ position, rotationY }, i) => {
    matrix.compose(position, q.setFromAxisAngle(up, rotationY), one);
    bodies.setMatrixAt(i, matrix);
    lenses.setMatrixAt(i, matrix);
  });
  for (const mesh of [bodies, lenses]) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    ignoreTaps(mesh);
  }
  group.add(bodies, lenses);
  return group;
}

/** O ângulo do poste caído com o chão: a ponta passa por cima do capô e se apoia no teto do carro. */
const FALLEN_POLE_TILT = (35 * Math.PI) / 180;

/** Carro do acidente: vermelho, como no banner. A cabine é de vidro, para ver quem está lá dentro. */
const CAR = {
  red: 0xc62f2f,
  glass: 0x9cc7ea,
  tire: 0x2b2b2b,
  /** Cabine: largura (em x), fundo (em z), meio (em x) e alturas da base e do teto. */
  cabinW: 0.85,
  cabinD: 0.74,
  cabinX: -0.08,
  cabinBase: 0.58,
  cabinTop: 0.92,
} as const;
const HAZARD_ON = 0xffb21f;
const HAZARD_OFF = 0x6b4a14;
const WIRE = 0x1f2326;
/** Quem dirige: calma, sentada no banco do motorista (na frente, do lado esquerdo do carro). */
const DRIVER = { skin: 0xc68642, hair: 0x2e2019, shirt: 0x3f7fbf, x: 0.1, z: -0.17 } as const;
/** O braço que acena: inclinação de descanso e quanto vai de um lado a outro (radianos). */
const WAVE_REST = 0.35;
const WAVE_SWING = 0.4;
/** As cores do Paulo, as mesmas do busto dele na conversa (src/ui/avatars.ts). */
const FIREFIGHTER = { skin: 0xd9a06b, uniform: 0x34414f, stripe: 0xe3ef4c, helmet: 0xd64541, boots: 0x22272d } as const;
const TRUCK = {
  red: 0xc8282a,
  door: 0xa51f22,
  stripe: 0xf2f2f2,
  chassis: 0x34383c,
  glass: 0x9cc7ea,
  ladder: 0xc9ced3,
  bumper: 0x9aa0a6,
  headlight: 0xfff3c4,
  lampOn: 0xff3b30,
  lampOff: 0x6e1d1a,
  /** Distância entre os eixos das rodas (para inclinar na ladeira). */
  wheelBase: 1.7,
} as const;
/** Onde o caminhão para: tantas unidades da porta, pela rua, e um pouco para o lado de lá dela. */
const TRUCK_PARK = 3.3;
const TRUCK_OUT = 0.2;
/** Tiles de rua reta que o caminhão precisa ao lado da porta para estacionar. */
const TRUCK_MIN_RUN = 3;
/** O Paulo fica ao lado da cabine do caminhão, do lado do acidente. */
const FIREFIGHTER_AHEAD = 1.05;
const FIREFIGHTER_SIDE = 0.55;
/** Tempo para o Paulo descer do caminhão (segundos). */
const FIREFIGHTER_SECONDS = 0.35;

/** Lataria, colunas e moldura do teto (a cabine é de vidro), vidro e as 4 luzes do pisca-alerta. */
function carParts(): { body: BufferGeometry; glass: BufferGeometry; hazards: BufferGeometry } {
  const { cabinW: w, cabinD: d, cabinX: cx, cabinBase: base, cabinTop: top } = CAR;
  const b = new PartBuilder();
  b.box(1.6, 0.42, 0.82, 0, 0.16, 0, CAR.red);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    b.box(0.05, top - base, 0.05, cx + sx * (w / 2 - 0.025), base, sz * (d / 2 - 0.025), CAR.red);
  }
  for (const sz of [-1, 1]) b.box(w, 0.035, 0.05, cx, top - 0.035, sz * (d / 2 - 0.025), CAR.red);
  for (const sx of [-1, 1]) b.box(0.05, 0.035, d, cx + sx * (w / 2 - 0.025), top - 0.035, 0, CAR.red);
  for (const [wx, wz] of [
    [-0.5, 0.42],
    [0.5, 0.42],
    [-0.5, -0.42],
    [0.5, -0.42],
  ]) {
    b.add(new CylinderGeometry(0.17, 0.17, 0.12, 10), CAR.tire, wx, 0.17, wz, Math.PI / 2);
  }
  const glass = new PartBuilder().box(w - 0.03, top - base - 0.02, d - 0.03, cx, base, 0, CAR.glass).build();
  // Nos quatro cantos, saindo um pouco da frente (ou de trás) e da lateral: dá para ver de qualquer lado.
  const lights = new PartBuilder();
  for (const x of [-0.76, 0.76]) for (const z of [-0.37, 0.37]) lights.box(0.12, 0.09, 0.12, x, 0.4, z, 0xffffff);
  return { body: b.build(), glass, hazards: lights.build() };
}

/** Quem dirige (tronco e cabeça) e o braço que acena, com o ombro em y = 0. */
function driverParts(): { body: BufferGeometry; arm: BufferGeometry } {
  const { x, z } = DRIVER;
  const body = new PartBuilder()
    .box(0.17, 0.23, 0.22, x, 0.5, z, DRIVER.shirt)
    .add(new IcosahedronGeometry(0.07, 1), DRIVER.skin, x, 0.8, z)
    .add(new SphereGeometry(0.075, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), DRIVER.hair, x - 0.01, 0.81, z)
    .build();
  const arm = new PartBuilder()
    .box(0.05, 0.11, 0.05, 0, 0, 0, DRIVER.shirt)
    .add(new IcosahedronGeometry(0.042, 0), DRIVER.skin, 0, 0.15, 0)
    .build();
  return { body, arm };
}

/** Caminhão dos bombeiros, de frente para +x: cabine, baú com portas, faixa branca, escada e as duas luzes do teto. */
function fireTruckParts(): { body: BufferGeometry; lamps: [BufferGeometry, BufferGeometry] } {
  const b = new PartBuilder();
  b.box(2.5, 0.16, 0.8, 0, 0.2, 0, TRUCK.chassis);
  b.box(1.75, 0.84, 0.96, -0.38, 0.36, 0, TRUCK.red);
  b.box(0.78, 0.94, 0.96, 0.9, 0.36, 0, TRUCK.red);
  for (const x of [-0.95, -0.4]) b.box(0.44, 0.4, 0.98, x, 0.72, 0, TRUCK.door);
  b.box(2.56, 0.07, 0.98, 0.02, 0.6, 0, TRUCK.stripe);
  b.box(0.03, 0.3, 0.8, 1.3, 0.88, 0, TRUCK.glass);
  b.box(0.42, 0.28, 0.98, 0.98, 0.9, 0, TRUCK.glass);
  for (const z of [-0.24, 0.24]) b.box(1.9, 0.05, 0.05, -0.35, 1.2, z, TRUCK.ladder);
  for (let x = -1.2; x <= 0.5; x += 0.28) b.box(0.05, 0.04, 0.48, x, 1.21, 0, TRUCK.ladder);
  b.box(0.06, 0.12, 0.96, 1.31, 0.24, 0, TRUCK.bumper);
  for (const z of [-0.33, 0.33]) b.box(0.03, 0.08, 0.14, 1.3, 0.42, z, TRUCK.headlight);
  for (const x of [-0.85, 0.85]) {
    for (const z of [-0.46, 0.46]) b.add(new CylinderGeometry(0.2, 0.2, 0.14, 10), CAR.tire, x, 0.2, z, Math.PI / 2);
  }
  const lamp = (z: number): BufferGeometry => new PartBuilder().box(0.16, 0.09, 0.2, 0.9, 1.3, z, 0xffffff).build();
  return { body: b.build(), lamps: [lamp(-0.24), lamp(0.24)] };
}

/** O Paulo, bombeiro, de frente para +z e com os pés em y = 0: farda com faixas refletivas e capacete. */
function firefighterParts(): BufferGeometry {
  const f = FIREFIGHTER;
  const b = new PartBuilder();
  for (const x of [-0.1, 0.1]) {
    b.box(0.16, 0.44, 0.18, x, 0.06, 0, f.uniform);
    b.box(0.17, 0.1, 0.22, x, 0, 0.02, f.boots);
  }
  b.box(0.46, 0.48, 0.3, 0, 0.5, 0, f.uniform);
  for (const y of [0.6, 0.78]) b.box(0.47, 0.05, 0.31, 0, y, 0, f.stripe);
  for (const x of [-0.29, 0.29]) {
    b.box(0.12, 0.44, 0.14, x, 0.52, 0, f.uniform);
    b.box(0.13, 0.05, 0.15, x, 0.62, 0, f.stripe);
    b.box(0.1, 0.08, 0.1, x, 0.45, 0, f.skin);
  }
  b.add(new IcosahedronGeometry(0.19, 1), f.skin, 0, 1.12, 0);
  b.add(new SphereGeometry(0.215, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), f.helmet, 0, 1.15, -0.01);
  b.add(new CylinderGeometry(0.27, 0.27, 0.035, 12), f.helmet, 0, 1.15, -0.03);
  return b.build();
}

/**
 * Os fios do poste caído: saem dos isoladores da cruzeta, descem um para cada lado do poste e ficam
 * no chão, voltando para a base. Sem faísca: a cena é calma, e o aluno já ouviu "fico longe dos fios".
 */
function fallenWires(map: CityMap, fallen: Group, base: { x: number; z: number }, cabin: { x: number; z: number }): Mesh[] {
  fallen.updateMatrix();
  const dx = cabin.x - base.x;
  const dz = cabin.z - base.z;
  const length = Math.hypot(dx, dz) || 1;
  const ahead = [dx / length, dz / length];
  const side = [-ahead[1], ahead[0]];
  const material = new MeshLambertMaterial({ color: WIRE });
  const ground = (x: number, z: number): Vector3 => new Vector3(x, map.heightAt(x, z) + 0.03, z);
  return [-1, 1].map((sign, i) => {
    const top = new Vector3((i === 0 ? -1 : 1) * 0.32, STREET_POLE_HEIGHT - 0.12, 0).applyMatrix4(fallen.matrix);
    const out = (k: number) => [side[0] * sign * k, side[1] * sign * k];
    const [m0, m1] = out(0.38);
    const middle = new Vector3(top.x + m0, map.heightAt(top.x, top.z) + (top.y - map.heightAt(top.x, top.z)) * 0.4, top.z + m1);
    const [g0, g1] = out(0.6);
    const touch = ground(top.x + g0, top.z + g1);
    const [h0, h1] = out(0.18);
    const lying = ground(touch.x + h0 - ahead[0] * 0.5, touch.z + h1 - ahead[1] * 0.5);
    const end = ground(lying.x - ahead[0] * 0.45 - h0 * 0.4, lying.z - ahead[1] * 0.45 - h1 * 0.4);
    const curve = new CatmullRomCurve3([top, middle, touch, lying, end], false, 'centripetal');
    const mesh = new Mesh(new TubeGeometry(curve, 28, 0.022, 4), material);
    ignoreTaps(mesh);
    return mesh;
  });
}

/**
 * Onde o caminhão dos bombeiros para e de onde ele vem: pela rua da porta, do lado com mais rua reta,
 * parando ao lado do lugar (sem passar pela porta, onde fica o peão). Null se não tiver rua para isso.
 */
function rescueRoute(map: CityMap, site: PlaceSite) {
  const { door } = site;
  const center = map.tileCenter(door.col, door.row);
  const toStreet = TO_STREET[site.doorSide];
  const directions: [number, number][] = toStreet[0] === 0 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
  let best: { dir: [number, number]; run: number } | null = null;
  for (const dir of directions) {
    let run = 0;
    while (map.tile(door.col + dir[0] * (run + 1), door.row + dir[1] * (run + 1))?.kind === 'street') run++;
    if (!best || run > best.run) best = { dir, run };
  }
  if (!best || best.run < TRUCK_MIN_RUN) return null;
  const { dir, run } = best;
  const at = (along: number, out: number): Vector3 =>
    new Vector3(center.x + dir[0] * along + toStreet[0] * out, 0, center.z + dir[1] * along + toStreet[1] * out);
  const tiles = Math.min(ACCIDENT.truckApproachTiles, run - TRUCK_MIN_RUN);
  const park = at(TRUCK_PARK, TRUCK_OUT);
  const firefighter = at(TRUCK_PARK - FIREFIGHTER_AHEAD, -FIREFIGHTER_SIDE);
  return {
    dir,
    park,
    start: at(TRUCK_PARK + tiles * map.tileSize, TRUCK_OUT),
    // A frente do caminhão (+x no desenho) aponta para o lugar.
    yaw: Math.atan2(dir[1], -dir[0]),
    firefighter,
    // O Paulo olha para a porta, onde está o peão.
    firefighterYaw: Math.atan2(center.x - firefighter.x, center.z - firefighter.z),
  };
}

/**
 * O desenho de um lugar (src/world/layout.ts, PLACE_IDS) e o ponto onde fica o marcador da missão.
 * O lugar tem duas versões: a do dia a dia e a da missão (o acidente), trocadas por `setActive`.
 */
export interface PlaceScene {
  readonly group: Group;
  readonly anchor: Vector3;
  /** true: a cena da missão (enquanto ela está em andamento); false: o lugar como é no dia a dia. */
  setActive(active: boolean): void;
  /**
   * Depois da ligação: o caminhão dos bombeiros chega pela rua, estaciona ao lado e o bombeiro desce.
   * Resolve quando ele já desceu (na hora, com prefers-reduced-motion).
   */
  arriveRescue(): Promise<void>;
  /** Pisca-alerta, aceno e o caminhão chegando. Chamado a cada quadro. */
  update(dt: number): void;
}

/**
 * Os lugares que não são instituição. O do acidente, no dia a dia: um poste de rua igual aos outros,
 * em pé na beira da praça. Na missão: o mesmo poste caído em cima de um carro, com a luminária
 * apagada, os fios no chão, o pisca-alerta do carro ligado e a placa com o número do lugar (o aluno lê
 * para dizer o endereço na ligação). Lá dentro, uma pessoa calma, no banco do motorista, acena. Sem
 * fogo e sem machucado. Depois da ligação, o caminhão dos bombeiros chega e o Paulo desce.
 * Quem troca uma cena pela outra é o loop das missões.
 */
export function createPlaceScenes(map: CityMap): Map<PlaceId, PlaceScene> {
  const scenes = new Map<PlaceId, PlaceScene>();
  const material = new MeshLambertMaterial({ vertexColors: true });

  for (const site of map.places.values()) {
    const { cx, cz, car: carSpot, pole: poleSpot, cabin, toStreet, along } = accidentSpot(map, site);
    const y = map.heightAt(cx, cz);
    const group = new Group();
    group.name = `lugar-${site.id}`;
    const everyday = new Group();
    everyday.name = `lugar-${site.id}-dia-a-dia`;
    const accident = new Group();
    accident.name = `lugar-${site.id}-missao`;
    accident.visible = false;
    group.add(everyday, accident);

    // No dia a dia: o poste em pé, aceso, com o braço para a rua.
    const poleY = map.heightAt(poleSpot.x, poleSpot.z);
    const standing = createPole(true);
    standing.position.set(poleSpot.x, poleY, poleSpot.z);
    standing.rotation.y = poleSpot.yaw;
    everyday.add(standing);

    // Na missão: o mesmo poste caído, da base no mesmo lugar até o teto do carro. Primeiro deita
    // (gira em z: o alto do poste vai para −x), depois vira (em y) para a cabine do carro.
    const fallen = createPole(false);
    fallen.position.set(poleSpot.x, poleY, poleSpot.z);
    fallen.rotation.set(0, Math.atan2(cabin.z - poleSpot.z, poleSpot.x - cabin.x), Math.PI / 2 - FALLEN_POLE_TILT);
    accident.add(fallen, ...fallenWires(map, fallen, poleSpot, cabin));

    // Carro de lado para a rua, um pouco mais perto dela, com o pisca-alerta ligado.
    const parts = carParts();
    const car = new Mesh(parts.body, material);
    car.position.set(carSpot.x, y, carSpot.z);
    car.rotation.y = carSpot.yaw;
    const hazardMaterial = new MeshBasicMaterial({ color: HAZARD_ON });
    const hazards = new Mesh(parts.hazards, hazardMaterial);
    // Quem dirige fica atrás do vidro (o vidro é desenhado depois, por ser transparente).
    const driverGeometry = driverParts();
    const driver = new Mesh(driverGeometry.body, material);
    const wave = new Group();
    wave.position.set(DRIVER.x, 0.71, DRIVER.z + 0.1);
    wave.add(new Mesh(driverGeometry.arm, material));
    const glass = new Mesh(
      parts.glass,
      new MeshLambertMaterial({ color: CAR.glass, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    for (const mesh of [hazards, driver, glass]) ignoreTaps(mesh);
    wave.traverse((part) => {
      if (part instanceof Mesh) ignoreTaps(part);
    });
    car.add(hazards, driver, wave, glass);
    accident.add(car);

    // Placa com o número do lugar, na beira da rua.
    const address = map.addressOf(site);
    if (address) {
      const side = along ? [-0.8, 0] : [0, 0.8];
      const px = cx + side[0] + toStreet[0] * 0.8;
      const pz = cz + side[1] + toStreet[1] * 0.8;
      accident.add(createNumberPlate(address.number, px, map.heightAt(px, pz), pz));
    }

    // O resgate: o caminhão dos bombeiros e o Paulo, escondidos até a ligação para o 193.
    const route = rescueRoute(map, site);
    const truckParts = fireTruckParts();
    const truck = new Group();
    truck.name = `lugar-${site.id}-bombeiros`;
    const lampMaterials = [new MeshBasicMaterial({ color: TRUCK.lampOn }), new MeshBasicMaterial({ color: TRUCK.lampOn })];
    const truckMeshes = [
      new Mesh(truckParts.body, material),
      new Mesh(truckParts.lamps[0], lampMaterials[0]),
      new Mesh(truckParts.lamps[1], lampMaterials[1]),
    ];
    for (const mesh of truckMeshes) ignoreTaps(mesh);
    truck.add(...truckMeshes);
    truck.visible = false;
    const firefighter = new Mesh(firefighterParts(), material);
    firefighter.name = 'bombeiro-paulo';
    ignoreTaps(firefighter);
    firefighter.visible = false;
    if (route) {
      firefighter.position.set(route.firefighter.x, map.walkHeightAt(route.firefighter.x, route.firefighter.z), route.firefighter.z);
      firefighter.rotation.y = route.firefighterYaw;
    }
    accident.add(truck, firefighter);

    const where = new Vector3();
    /** Põe o caminhão no caminho (0 = começo, 1 = parado), freando no fim e inclinado na ladeira. */
    const placeTruck = (progress: number): void => {
      if (!route) return;
      const eased = 1 - (1 - progress) ** 3;
      where.lerpVectors(route.start, route.park, eased);
      const half = TRUCK.wheelBase / 2;
      const front = map.walkHeightAt(where.x - route.dir[0] * half, where.z - route.dir[1] * half);
      const back = map.walkHeightAt(where.x + route.dir[0] * half, where.z + route.dir[1] * half);
      truck.position.set(where.x, (front + back) / 2, where.z);
      truck.rotation.set(0, route.yaw, Math.atan2(front - back, TRUCK.wheelBase));
    };

    let active = false;
    let time = 0;
    /** none: sem caminhão; driving: chegando; stepping: o Paulo descendo; arrived: os dois lá. */
    let rescue: 'none' | 'driving' | 'stepping' | 'arrived' = 'none';
    let progress = 0;
    let stepping = 0;
    let arrived: (() => void) | null = null;
    const routeLength = route ? route.start.distanceTo(route.park) : 0;

    const finishRescue = (): void => {
      rescue = 'arrived';
      placeTruck(1);
      firefighter.visible = true;
      firefighter.scale.setScalar(PLAYER.scale);
      const done = arrived;
      arrived = null;
      done?.();
    };
    const resetRescue = (): void => {
      rescue = 'none';
      truck.visible = false;
      firefighter.visible = false;
      const done = arrived;
      arrived = null;
      done?.();
    };

    scenes.set(site.id, {
      group,
      anchor: new Vector3(cx, y + 3.2, cz),
      setActive: (next) => {
        if (next === active) return;
        active = next;
        accident.visible = next;
        everyday.visible = !next;
        resetRescue();
      },
      arriveRescue: () => {
        if (!route || !active) return Promise.resolve();
        if (rescue === 'arrived') return Promise.resolve();
        truck.visible = true;
        if (prefersReducedMotion() || routeLength < 1e-3) {
          finishRescue();
          return Promise.resolve();
        }
        rescue = 'driving';
        progress = 0;
        placeTruck(0);
        firefighter.visible = false;
        return new Promise((resolve) => {
          arrived = resolve;
        });
      },
      update: (dt) => {
        if (!active) return;
        const calm = prefersReducedMotion();
        time += dt;
        // Pisca-alerta e as luzes do caminhão (uma de cada vez); acesos e parados com movimento reduzido.
        const blink = Math.floor(time * ACCIDENT.blinkRate * 2) % 2 === 0;
        hazardMaterial.color.setHex(calm || blink ? HAZARD_ON : HAZARD_OFF);
        lampMaterials[0].color.setHex(calm || blink ? TRUCK.lampOn : TRUCK.lampOff);
        lampMaterials[1].color.setHex(calm || !blink ? TRUCK.lampOn : TRUCK.lampOff);
        // A pessoa no carro acena (com movimento reduzido, fica com a mão levantada).
        wave.rotation.x = WAVE_REST + (calm ? 0 : Math.sin(time * ACCIDENT.waveRate * Math.PI * 2) * WAVE_SWING);

        if (rescue === 'driving') {
          progress = calm ? 1 : Math.min(1, progress + (dt * ACCIDENT.truckSpeed) / routeLength);
          placeTruck(progress);
          if (progress >= 1) {
            rescue = 'stepping';
            stepping = 0;
            firefighter.visible = true;
          }
        }
        if (rescue === 'stepping') {
          stepping += dt;
          const grown = calm ? 1 : Math.min(1, stepping / FIREFIGHTER_SECONDS);
          firefighter.scale.setScalar(PLAYER.scale * Math.max(0.001, grown));
          if (calm || stepping >= FIREFIGHTER_SECONDS + ACCIDENT.truckPause) finishRescue();
        }
      },
    });
  }
  return scenes;
}
