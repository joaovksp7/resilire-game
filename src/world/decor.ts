import {
  Box3,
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
  Vector3,
} from 'three';
import { PartBuilder } from './buildings';
import { type CityMap, type PlaceSite, tileNoise } from './cityMap';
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

/**
 * Onde ficam o carro e o poste do acidente, num lugar com a porta para a rua. O carro fica de lado
 * para a rua; o poste, em pé na beira da rua, um pouco para o lado do carro, com a luminária para a rua.
 */
function accidentSpot(map: CityMap, site: PlaceSite) {
  const cx = map.colToX((site.minCol + site.maxCol + 1) / 2);
  const cz = map.rowToZ((site.minRow + site.maxRow + 1) / 2);
  const toStreet = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[site.doorSide];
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

/**
 * O desenho de um lugar (src/world/layout.ts, PLACE_IDS) e o ponto onde fica o marcador da missão.
 * O lugar tem duas versões: a do dia a dia e a da missão (o acidente), trocadas por `setActive`.
 */
export interface PlaceScene {
  readonly group: Group;
  readonly anchor: Vector3;
  /** true: a cena da missão (enquanto ela está em andamento); false: o lugar como é no dia a dia. */
  setActive(active: boolean): void;
}

/**
 * Os lugares que não são instituição. O do acidente, no dia a dia: um poste de rua igual aos outros,
 * em pé na beira da praça. Na missão: o mesmo poste caído em cima de um carro, com a luminária
 * apagada, e a placa com o número do lugar (o aluno lê para dizer o endereço na ligação). Sem fogo,
 * sem fio e sem pessoa à vista: a cena fica calma. Quem troca uma pela outra é o loop das missões.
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
    accident.add(fallen);

    // Carro de lado para a rua, um pouco mais perto dela.
    const b = new PartBuilder();
    b.box(1.6, 0.42, 0.82, 0, 0.16, 0, 0xc62f2f); // carro vermelho, como no banner
    b.box(0.85, 0.34, 0.74, -0.08, 0.58, 0, 0x9cc7ea);
    for (const [wx, wz] of [
      [-0.5, 0.42],
      [0.5, 0.42],
      [-0.5, -0.42],
      [0.5, -0.42],
    ]) {
      b.add(new CylinderGeometry(0.17, 0.17, 0.12, 10), 0x2b2b2b, wx, 0.17, wz, Math.PI / 2);
    }
    const car = new Mesh(b.build(), material);
    car.position.set(carSpot.x, y, carSpot.z);
    car.rotation.y = carSpot.yaw;
    accident.add(car);

    // Placa com o número do lugar, na beira da rua.
    const address = map.addressOf(site);
    if (address) {
      const side = along ? [-0.8, 0] : [0, 0.8];
      const px = cx + side[0] + toStreet[0] * 0.8;
      const pz = cz + side[1] + toStreet[1] * 0.8;
      accident.add(createNumberPlate(address.number, px, map.heightAt(px, pz), pz));
    }

    scenes.set(site.id, {
      group,
      anchor: new Vector3(cx, y + 3.2, cz),
      setActive: (active) => {
        accident.visible = active;
        everyday.visible = !active;
      },
    });
  }
  return scenes;
}
