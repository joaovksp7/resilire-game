import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAMERA } from '../config';
import type { CityMap, InstitutionSite, Side } from './cityMap';
import { createIconTexture } from './icons';
import { type InstitutionId, INSTITUTION_STYLES, type InstitutionStyle } from './institutions';
import { enableShadows } from './scene';

/**
 * Junta várias peças simples (caixas, cilindros…) numa geometria só, com cor por vértice.
 * Um prédio inteiro vira um único desenho na placa de vídeo.
 */
export class PartBuilder {
  private readonly parts: BufferGeometry[] = [];
  private readonly matrix = new Matrix4();
  private readonly quat = new Quaternion();
  private readonly euler = new Euler();
  private readonly pos = new Vector3();
  private readonly scale = new Vector3(1, 1, 1);
  private readonly color = new Color();

  add(geometry: BufferGeometry, color: number, x: number, y: number, z: number, rotX = 0, rotY = 0, rotZ = 0): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute('uv');
    this.quat.setFromEuler(this.euler.set(rotX, rotY, rotZ));
    g.applyMatrix4(this.matrix.compose(this.pos.set(x, y, z), this.quat, this.scale));

    this.color.setHex(color);
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = this.color.r;
      colors[i * 3 + 1] = this.color.g;
      colors[i * 3 + 2] = this.color.b;
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  /** Caixa com a base em y (mais fácil de empilhar). */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: number, rotY = 0): this {
    return this.add(new BoxGeometry(w, h, d), color, x, y + h / 2, z, 0, rotY);
  }

  /** Cilindro em pé com a base em y. */
  cylinder(rTop: number, rBottom: number, h: number, x: number, y: number, z: number, color: number, segments = 6): this {
    return this.add(new CylinderGeometry(rTop, rBottom, h, segments), color, x, y + h / 2, z);
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
    if (!merged) throw new Error('Não foi possível montar a geometria do prédio.');
    return merged;
  }
}

function shade(color: number, factor: number): number {
  return new Color(color).multiplyScalar(factor).getHex();
}

function tint(color: number, amount: number): number {
  return new Color(color).lerp(new Color(0xffffff), amount).getHex();
}

const FLOOR_HEIGHT = 1.1;
const SINK = 0.6; // quanto o prédio entra no chão (esconde frestas em terreno irregular)
const WINDOW = 0xd8eef8;
const DOOR = 0x5a4636;
const WHITE = 0xf4f3ee;
const POLE = 0x7d8790;

const SIDE_ROTATION: Record<Side, number> = {
  south: 0,
  east: Math.PI / 2,
  north: Math.PI,
  west: -Math.PI / 2,
};

/** Janelas espalhadas numa fachada. `axis` diz se a fachada corre ao longo de x ou de z. */
function addWindows(
  b: PartBuilder,
  length: number,
  floors: number,
  faceOffset: number,
  axis: 'x' | 'z',
  skipCenter: number | null,
  firstFloor = 0,
): void {
  const count = Math.max(1, Math.floor((length - 0.6) / 1.0));
  const step = length / count;
  for (let f = firstFloor; f < floors; f++) {
    for (let i = 0; i < count; i++) {
      const along = -length / 2 + step * (i + 0.5);
      if (f === 0 && skipCenter !== null && Math.abs(along - skipCenter) < 0.8) continue;
      const y = f * FLOOR_HEIGHT + 0.45;
      if (axis === 'x') b.box(0.45, 0.45, 0.06, along, y, faceOffset, WINDOW);
      else b.box(0.06, 0.45, 0.45, faceOffset, y, along, WINDOW);
    }
  }
}

/** Corpo + janelas nas quatro faces (qualquer face pode ficar virada para a câmera). */
function addBody(b: PartBuilder, w: number, d: number, h: number, floors: number, color: number, doorX: number | null): void {
  b.box(w, h + SINK, d, 0, -SINK, 0, color);
  addWindows(b, w, floors, d / 2 + 0.02, 'x', doorX);
  addWindows(b, w, floors, -d / 2 - 0.02, 'x', null);
  addWindows(b, d, floors, w / 2 + 0.02, 'z', null);
  addWindows(b, d, floors, -w / 2 - 0.02, 'z', null);
}

/** Telhado de duas águas: um prisma deitado ao longo de x. */
function addGableRoof(b: PartBuilder, w: number, d: number, y: number, color: number, pitch = 0.55): void {
  const s = (d + 0.3) / Math.SQRT2;
  const roof = new BoxGeometry(w + 0.3, s, s);
  roof.rotateX(Math.PI / 4);
  roof.scale(1, pitch, 1);
  b.add(roof, color, 0, y, 0);
}

/** Algo em cima do telhado (caixa, antena, torre, chaminé): o nome escrito no telhado foge dele. */
interface RoofProp {
  /** Centro, em coordenadas locais do prédio. */
  readonly x: number;
  readonly z: number;
  /** Metade do lado (ou o raio). */
  readonly half: number;
}

/**
 * Formato do telhado, para escrever o nome nele.
 * - `flat`: laje reta na altura `y`.
 * - `gable`: duas águas com a cumeeira ao longo de x local; o nome vai na água virada para a câmera.
 * - `vault`: telhado curvo (meio cilindro achatado) ao longo de x local.
 */
type RoofShape =
  | { readonly kind: 'flat'; readonly y: number }
  | { readonly kind: 'gable'; readonly h: number; readonly pitch: number; readonly depth: number }
  | { readonly kind: 'vault'; readonly h: number; readonly r: number; readonly squash: number };

/** Altura do telhado (em relação à base do prédio) a `u` da linha do meio, na direção de z local. */
function roofHeight(roof: RoofShape, u: number): number {
  switch (roof.kind) {
    case 'flat':
      return roof.y;
    case 'gable':
      return roof.h + roof.pitch * Math.max(0, roof.depth / 2 - Math.abs(u));
    case 'vault':
      return roof.h + roof.squash * Math.sqrt(Math.max(0, roof.r * roof.r - u * u));
  }
}

/**
 * `far` = sinais (±1, ±1) do canto do prédio mais longe da câmera, em coordenadas locais.
 * Antena, torre, caixa d'água e chaminé vão para esse lado, para não taparem a fachada nem a placa.
 */
function buildModel(
  style: InstitutionStyle,
  w: number,
  d: number,
  doorX: number,
  far: { x: number; z: number },
): { geometry: BufferGeometry; top: number; roof: RoofShape; roofColor: number; props: RoofProp[] } {
  const b = new PartBuilder();
  const c = style.color;
  const h = style.floors * FLOOR_HEIGHT + 0.3;
  const front = d / 2 + 0.02;
  let top = h;
  let roof: RoofShape = { kind: 'flat', y: h + 0.2 };
  /** Cor de onde o nome é escrito: em telhado claro, a letra fica escura. */
  let roofColor = c;
  const props: RoofProp[] = [];

  switch (style.shape) {
    case 'office': {
      addBody(b, w, d, h, style.floors, c, doorX);
      b.box(w + 0.2, 0.2, d + 0.2, 0, h, 0, shade(c, 0.6));
      roofColor = shade(c, 0.6);
      b.box(1.8, 0.12, 0.9, doorX, 1.15, front + 0.43, WHITE);
      b.box(0.8, 0.5, 0.8, (far.x * w) / 4, h + 0.2, (far.z * d) / 4, 0xc9ced3);
      props.push({ x: (far.x * w) / 4, z: (far.z * d) / 4, half: 0.4 });
      b.box(0.75, 0.95, 0.06, doorX, 0, front, DOOR);
      top = h + 0.7;
      break;
    }
    case 'firehouse': {
      b.box(w, h + SINK, d, 0, -SINK, 0, c);
      addWindows(b, w, style.floors, front, 'x', null, 1);
      addWindows(b, w, style.floors, -front, 'x', null);
      addWindows(b, d, style.floors, w / 2 + 0.02, 'z', null);
      addWindows(b, d, style.floors, -w / 2 - 0.02, 'z', null);
      b.box(w + 0.2, 0.2, d + 0.2, 0, h, 0, WHITE);
      roofColor = WHITE;
      const gx = MathUtils.clamp(doorX, -w / 2 + 1.3, w / 2 - 1.3);
      b.box(1.0, 1.25, 0.06, gx - 0.6, 0, front, WHITE);
      b.box(1.0, 1.25, 0.06, gx + 0.6, 0, front, WHITE);
      // Torre nos fundos, do lado mais longe da câmera.
      const tx = far.x * (w / 2 - 0.45);
      const tz = -d / 2 + 0.45;
      b.box(0.9, h + 1.6 + SINK, 0.9, tx, -SINK, tz, c);
      b.box(1.1, 0.2, 1.1, tx, h + 1.6, tz, WHITE);
      props.push({ x: tx, z: tz, half: 0.55 });
      top = h + 1.8;
      break;
    }
    case 'school': {
      addBody(b, w, d, h, style.floors, c, doorX);
      addGableRoof(b, w, d, h, shade(c, 0.62));
      roofColor = shade(c, 0.62);
      b.box(0.75, 0.95, 0.06, doorX, 0, front, DOOR);
      top = h + (d + 0.3) * 0.28;
      roof = { kind: 'gable', h, pitch: 0.55, depth: d + 0.3 };
      break;
    }
    case 'clinic': {
      addBody(b, w, d, h, style.floors, WHITE, doorX);
      b.box(w + 0.04, 0.32, d + 0.04, 0, h - 0.42, 0, c);
      b.box(w + 0.2, 0.2, d + 0.2, 0, h, 0, c);
      b.box(1.0, 1.0, 0.06, doorX, 0, front, 0x9fd3cf);
      top = h + 0.2;
      break;
    }
    case 'gym': {
      b.box(w, h + SINK, d, 0, -SINK, 0, c);
      addWindows(b, w, 2, -front, 'x', null, 1);
      addWindows(b, w, 2, front, 'x', null, 1);
      const r = d / 2 + 0.15;
      const vault = new CylinderGeometry(r, r, w + 0.2, 14, 1, false, 0, Math.PI);
      vault.rotateZ(Math.PI / 2);
      vault.scale(1, 0.55, 1);
      b.add(vault, tint(c, 0.45), 0, h, 0);
      roofColor = tint(c, 0.45);
      b.box(1.8, 1.4, 0.06, doorX, 0, front, WHITE);
      top = h + r * 0.55;
      roof = { kind: 'vault', h, r, squash: 0.55 };
      break;
    }
    case 'radio': {
      addBody(b, w, d, h, style.floors, c, doorX);
      b.box(w + 0.2, 0.2, d + 0.2, 0, h, 0, shade(c, 0.6));
      roofColor = shade(c, 0.6);
      b.box(0.75, 0.95, 0.06, doorX, 0, front, DOOR);
      const ax = far.x * (w / 2 - 0.6);
      const az = far.z * (d / 2 - 0.6);
      b.cylinder(0.06, 0.12, 4.2, ax, h, az, WHITE);
      for (const y of [1.2, 2.3, 3.4]) b.cylinder(0.26, 0.26, 0.1, ax, h + y, az, c, 8);
      b.add(new SphereGeometry(0.2, 8, 6), c, ax, h + 4.3, az);
      props.push({ x: ax, z: az, half: 0.3 });
      top = h + 0.2;
      break;
    }
    case 'market': {
      addBody(b, w, d, h, style.floors, c, doorX);
      b.box(w + 0.2, 0.2, d + 0.2, 0, h, 0, WHITE);
      roofColor = WHITE;
      const awning = new BoxGeometry(w * 0.9, 0.08, 1.0);
      b.add(awning, WHITE, 0, 1.35, front + 0.42, 0.35);
      b.box(w * 0.9, 0.22, 0.05, 0, 1.0, front + 0.9, c);
      b.box(1.0, 1.0, 0.06, doorX, 0, front, 0xbfe3f0);
      top = h + 0.2;
      break;
    }
    case 'house': {
      addBody(b, w, d, h, style.floors, 0xfff4e0, doorX);
      addGableRoof(b, w, d, h, c, 0.7);
      b.box(0.3, 0.9, 0.3, (far.x * w) / 4, h, (far.z * d) / 4, shade(c, 0.55));
      props.push({ x: (far.x * w) / 4, z: (far.z * d) / 4, half: 0.15 });
      b.box(0.55, 0.85, 0.06, doorX, 0, front, shade(c, 0.6));
      top = h + (d + 0.3) * 0.35;
      roof = { kind: 'gable', h, pitch: 0.7, depth: d + 0.3 };
      break;
    }
  }

  return { geometry: b.build(), top, roof, roofColor, props };
}

/** Rotação das placas (ícone das instituições e nome das ruas): de frente para a câmera. */
export const SIGN_ROTATION = new Euler(-MathUtils.degToRad(CAMERA.pitchDeg), MathUtils.degToRad(CAMERA.yawDeg), 0, 'YXZ');

const NAME_FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
/**
 * O nome não usa a cor do lugar: letra branca com contorno cinza fino, semitransparente, como pintada
 * no telhado. Em telhado claro (branco), letra cinza-escura com contorno claro.
 */
const NAME_WEIGHT = 600;
const NAME_ON_COLOR = { fill: '#ffffff', outline: 'rgba(42, 47, 54, 0.55)', opacity: 0.6 };
const NAME_ON_LIGHT = { fill: '#3a4048', outline: 'rgba(255, 255, 255, 0.7)', opacity: 0.7 };
/** Acima disto (0 a 1), o telhado é claro. */
const LIGHT_ROOF = 0.8;
/** Tamanho da letra no canvas e folga em volta (px). */
const NAME_PX = 72;
const NAME_LINE_PX = NAME_PX * 1.12;
const NAME_STROKE_PX = 7;
const NAME_PAD_PX = 6;
/** Maior letra no telhado (unidades do mundo): nome curto não fica grande demais. */
const NAME_MAX_LETTER = 1.1;
/** Folga do nome até a borda do telhado e até o que está em cima dele (unidades do mundo). */
const NAME_MARGIN = 0.12;
const NAME_GAP = 0.15;
/** Quanto o nome fica acima do telhado (evita piscar). */
const NAME_LIFT = 0.03;
/** Duas linhas só quando a letra fica bem maior que em uma. */
const NAME_TWO_LINES_GAIN = 1.15;

/** Direita da tela no chão: o nome corre para esse lado (como o nome das ruas). */
const GROUND_RIGHT = new Vector3(1, 0, 0).applyEuler(SIGN_ROTATION).setY(0).normalize();
const UP = new Vector3(0, 1, 0);

/** Jeitos de escrever o nome: uma linha ou duas (quebrando num espaço, com as linhas mais parelhas). */
function nameLayouts(text: string): string[][] {
  const words = text.split(/\s+/).filter(Boolean);
  const layouts: string[][] = [[words.join(' ')]];
  if (words.length > 1) {
    let best: string[] | null = null;
    let bestLongest = Infinity;
    for (let i = 1; i < words.length; i++) {
      const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const longest = Math.max(...lines.map((l) => l.length));
      if (longest < bestLongest) {
        bestLongest = longest;
        best = lines;
      }
    }
    if (best) layouts.push(best);
  }
  return layouts;
}

/** Cores e opacidade do nome conforme o telhado (claro ou colorido). */
function nameStyle(roofColor: number): { fill: string; outline: string; opacity: number } {
  const r = new Color(roofColor);
  return 0.2126 * r.r + 0.7152 * r.g + 0.0722 * r.b > LIGHT_ROOF ? NAME_ON_LIGHT : NAME_ON_COLOR;
}

/** O nome pintado no telhado, com contorno arredondado e fundo transparente. */
function nameTexture(lines: readonly string[], fill: string, outline: string): CanvasTexture {
  const font = `${NAME_WEIGHT} ${NAME_PX}px ${NAME_FONT}`;
  const canvas = document.createElement('canvas');
  const { width, height } = measureName(lines);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = NAME_STROKE_PX;
    ctx.strokeStyle = outline;
    lines.forEach((line, i) => {
      const y = NAME_PAD_PX + NAME_LINE_PX * (i + 0.5) + NAME_PX * 0.04;
      ctx.strokeText(line, width / 2, y);
    });
    ctx.fillStyle = fill;
    lines.forEach((line, i) => {
      const y = NAME_PAD_PX + NAME_LINE_PX * (i + 0.5) + NAME_PX * 0.04;
      ctx.fillText(line, width / 2, y);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // O telhado é visto de lado: a filtragem anisotrópica deixa as letras nítidas.
  texture.anisotropy = 8;
  return texture;
}

let measureCtx: CanvasRenderingContext2D | null | undefined;

/** Tamanho (px) do canvas para estas linhas. */
function measureName(lines: readonly string[]): { width: number; height: number } {
  if (measureCtx === undefined) measureCtx = document.createElement('canvas').getContext('2d');
  if (measureCtx) measureCtx.font = `${NAME_WEIGHT} ${NAME_PX}px ${NAME_FONT}`;
  const widest = Math.max(...lines.map((l) => measureCtx?.measureText(l).width ?? l.length * NAME_PX * 0.55));
  return {
    width: Math.ceil(widest + NAME_STROKE_PX + NAME_PAD_PX * 2),
    height: Math.ceil(NAME_LINE_PX * lines.length + NAME_PAD_PX * 2),
  };
}

/**
 * Faixa que acompanha o telhado: `length` ao longo de `along` e `height` ao longo de `up`, com o centro
 * em (`a0`, `u0`) do centro do prédio. `heightAt(u)` dá a altura do telhado; `segments` fatias em `up`
 * deixam a faixa curvar junto com um telhado curvo.
 */
function roofStrip(
  center: Vector3,
  along: Vector3,
  up: Vector3,
  a0: number,
  u0: number,
  length: number,
  height: number,
  heightAt: (u: number) => number,
  segments: number,
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= segments; j++) {
    const u = u0 - height / 2 + (height * j) / segments;
    for (const i of [0, 1]) {
      const a = a0 + (i - 0.5) * length;
      positions.push(
        center.x + along.x * a + up.x * u,
        center.y + heightAt(u) + NAME_LIFT,
        center.z + along.z * a + up.z * u,
      );
      uvs.push(i, j / segments);
    }
    if (j > 0) {
      const p = (j - 1) * 2;
      // along × up aponta para cima: estes triângulos ficam virados para o céu.
      index.push(p, p + 1, p + 3, p, p + 3, p + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

function createSite(map: CityMap, site: InstitutionSite, material: MeshLambertMaterial, name?: string): Group {
  const style = INSTITUTION_STYLES[site.id];
  const ts = map.tileSize;
  const cols = site.maxCol - site.minCol + 1;
  const rows = site.maxRow - site.minRow + 1;
  const margin = cols * rows === 1 ? 0.4 : 0.6;
  const alongX = site.doorSide === 'south' || site.doorSide === 'north';
  const w = (alongX ? cols : rows) * ts - margin;
  const d = (alongX ? rows : cols) * ts - margin;

  const cx = map.colToX((site.minCol + site.maxCol + 1) / 2);
  const cz = map.rowToZ((site.minRow + site.maxRow + 1) / 2);
  const baseY = map.heightAt(cx, cz);
  const rotY = SIDE_ROTATION[site.doorSide];

  // Posição da porta ao longo da fachada, alinhada com o tile "*".
  const door = map.tileCenter(site.door.col, site.door.row);
  const localX = new Vector3(Math.cos(rotY), 0, -Math.sin(rotY));
  const localZ = new Vector3(Math.sin(rotY), 0, Math.cos(rotY));
  const doorX = MathUtils.clamp((door.x - cx) * localX.x + (door.z - cz) * localX.z, -w / 2 + 0.6, w / 2 - 0.6);

  // A câmera olha de sudeste, então o canto mais longe é o noroeste (−x, −z no mundo).
  const far = {
    x: Math.sign(-localX.x - localX.z) || -1,
    z: Math.sign(-localZ.x - localZ.z) || -1,
  };

  const { geometry, top, roof, roofColor, props } = buildModel(style, w, d, doorX, far);
  const building = new Mesh(geometry, material);
  building.position.set(cx, baseY, cz);
  building.rotation.y = rotY;

  const group = new Group();
  group.name = `instituicao-${site.id}`;
  // Usado pelo clique: tocar no prédio ou na placa leva o personagem até a porta.
  group.userData.institution = site.id;
  group.add(building);
  // Os nomes das ruas fogem do prédio (src/world/streetSigns.ts).
  group.userData.obstacle = new Box3().setFromObject(building);

  // Eixos do telhado no mundo: o nome corre ao longo de `along` (a cumeeira, nos telhados de duas águas
  // e curvo; o lado mais comprido, na laje), lido da esquerda para a direita na tela; `up` aponta para o
  // alto das letras (para longe da câmera).
  const ridgeX = roof.kind !== 'flat' || w >= d;
  const along = (ridgeX ? localX : localZ).clone();
  if (along.dot(GROUND_RIGHT) < 0) along.negate();
  const up = new Vector3().crossVectors(UP, along);
  // A laje passa 0,1 da parede (a borda de cima): o nome pode usar essa borda também.
  const overhang = roof.kind === 'flat' ? 0.1 : 0;
  const lenAlong = (ridgeX ? w : d) + overhang * 2;
  const lenUp = (ridgeX ? d : w) + overhang * 2;
  // `u` na direção de z local (o telhado é simétrico, então o sinal não importa).
  const heightAt = (u: number): number => roofHeight(roof, u);

  // Faixa do telhado onde o nome pode ir (em `up`) e onde fica o pé do poste do ícone.
  let bandMin: number;
  let bandMax: number;
  let poleU: number;
  switch (roof.kind) {
    case 'flat':
      bandMin = -lenUp / 2 + NAME_MARGIN;
      bandMax = lenUp / 2 - NAME_MARGIN;
      poleU = lenUp / 2 - 0.35;
      break;
    case 'gable':
      // Só a água virada para a câmera; o poste fica na cumeeira.
      bandMin = -d / 2 + NAME_MARGIN;
      bandMax = -NAME_MARGIN;
      poleU = 0;
      break;
    case 'vault':
      bandMin = -roof.r * 0.75;
      bandMax = roof.r * 0.75;
      poleU = roof.r * 0.6;
      break;
  }
  // O poste e o que está em cima do telhado tapam o que fica atrás deles na tela: o nome fica na frente.
  if (poleU > bandMin) bandMax = Math.min(bandMax, poleU - NAME_GAP);
  const halfAlong = lenAlong / 2 - NAME_MARGIN;
  for (const prop of props) {
    const offset = localX.clone().multiplyScalar(prop.x).addScaledVector(localZ, prop.z);
    const a = offset.dot(along);
    const u = offset.dot(up);
    if (a + prop.half < -halfAlong || a - prop.half > halfAlong) continue;
    if (u > (bandMin + bandMax) / 2) bandMax = Math.min(bandMax, u - prop.half - NAME_GAP);
    else bandMin = Math.max(bandMin, u + prop.half + NAME_GAP);
  }

  // Placa com o ícone, sempre virada para a câmera, num poste no fundo do telhado.
  const poleX = cx + up.x * poleU;
  const poleZ = cz + up.z * poleU;
  const poleBase = baseY + heightAt(poleU) - 0.1;
  const signSize = cols * rows === 1 ? 1.2 : 1.5;
  const signY = baseY + top + 0.5 + signSize / 2;
  const pole = new PartBuilder().cylinder(0.06, 0.06, signY - 0.3 - poleBase, poleX, poleBase, poleZ, POLE).build();
  group.add(new Mesh(pole, material));

  const sign = new Mesh(
    new PlaneGeometry(signSize, signSize),
    new MeshBasicMaterial({ map: createIconTexture(style.icon, style.color), alphaTest: 0.5 }),
  );
  sign.position.set(poleX, signY, poleZ);
  sign.rotation.copy(SIGN_ROTATION);
  group.add(sign);

  // Nome da instituição (content/institutions.json) pintado no telhado, como num tabuleiro.
  const bandH = bandMax - bandMin;
  if (name && bandH > 0 && halfAlong > 0) {
    // Uma ou duas linhas: vale a que deixa a letra maior, sem passar da borda do telhado.
    let best: { lines: string[]; scale: number; width: number; height: number } | null = null;
    for (const lines of nameLayouts(name)) {
      const { width, height } = measureName(lines);
      const scale = Math.min((halfAlong * 2) / width, bandH / height, NAME_MAX_LETTER / NAME_PX);
      const gain = best && lines.length > best.lines.length ? NAME_TWO_LINES_GAIN : 1;
      if (!best || scale > best.scale * gain) best = { lines, scale, width, height };
    }
    if (best) {
      const length = best.width * best.scale;
      const height = best.height * best.scale;
      const center = new Vector3(cx, baseY, cz);
      const strip = roofStrip(center, along, up, 0, (bandMin + bandMax) / 2, length, height, heightAt, roof.kind === 'vault' ? 10 : 1);
      const look = nameStyle(roofColor);
      const label = new Mesh(
        strip,
        new MeshBasicMaterial({
          map: nameTexture(best.lines, look.fill, look.outline),
          transparent: true,
          opacity: look.opacity,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      label.name = `nome-${site.id}`;
      group.add(label);
    }
  }

  // Ponto logo acima da placa: onde fica o marcador da missão (Fase 4).
  group.userData.markerAnchor = new Vector3(poleX, signY + signSize / 2 + 0.3, poleZ);
  return group;
}

export interface InstitutionBuildings {
  readonly group: Group;
  /** Ponto acima da placa de cada instituição, para o marcador da missão. */
  readonly markerAnchors: ReadonlyMap<InstitutionId, Vector3>;
  /** Caixa de cada prédio (sem a placa): os nomes das ruas fogem delas. */
  readonly obstacles: readonly Box3[];
}

/**
 * Prédios das instituições (e da casa do jogador), com placa de ícone no topo e o nome escrito no telhado.
 * `names`: o nome de cada instituição pelo id (content/institutions.json).
 */
export function createInstitutionBuildings(
  map: CityMap,
  names: ReadonlyMap<InstitutionId, string> = new Map(),
): InstitutionBuildings {
  const group = new Group();
  group.name = 'instituicoes';
  const material = new MeshLambertMaterial({ vertexColors: true });
  const markerAnchors = new Map<InstitutionId, Vector3>();
  const obstacles: Box3[] = [];
  for (const site of map.sites.values()) {
    const siteGroup = createSite(map, site, material, names.get(site.id));
    markerAnchors.set(site.id, siteGroup.userData.markerAnchor as Vector3);
    obstacles.push(siteGroup.userData.obstacle as Box3);
    group.add(siteGroup);
  }
  // Os prédios fazem e recebem sombra; placas, nomes e ícones ficam de fora.
  enableShadows(group);
  return { group, markerAnchors, obstacles };
}
