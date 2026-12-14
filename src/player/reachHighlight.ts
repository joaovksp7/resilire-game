import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial } from 'three';
import type { CityMap } from '../world/cityMap';
import { prefersReducedMotion } from './character';
import type { Cell } from './pathfinding';

// Cores iguais às do desenho do "Como jogar" (--cor-casa-alcance, --cor-pegada e --cor-pegada-porta, no style.css).
/** Círculo azul bem claro: aparece tanto no cinza da rua quanto no bege da praça. */
const DISC_COLOR = 0xa8e6ff;
const FOOT_COLOR = 0x1565c0;
/** Porta da instituição da missão: círculo amarelo e pegadas marrons. */
const SPECIAL_DISC_COLOR = 0xffc23d;
const SPECIAL_FOOT_COLOR = 0x8a4b00;
/** O círculo fica mais apagado que as pegadas (a opacidade do material multiplica as duas). */
const DISC_ALPHA = 0.62;
const FOOT_ALPHA = 1;
/** Raio do círculo (fração do tile) e quantos lados ele tem. */
const DISC_RADIUS = 0.4;
const DISC_SEGMENTS = 20;
/** Altura acima do chão; as pegadas ficam um tiquinho acima do círculo. */
const LIFT = 0.05;
const FOOT_LIFT = 0.06;
/** Lados de cada parte do pé (a planta, o calcanhar e os dedos). */
const FOOT_SEGMENTS = 10;
const TOE_SEGMENTS = 6;

/** Uma parte do pé: elipse em (u, v) com raios (ru, rv), em fração do tile. u = para a frente. */
interface FootPart {
  u: number;
  v: number;
  ru: number;
  rv: number;
  segments: number;
}

/**
 * Um pé, com os dedos para +u. `inner`: o lado do dedão (+1 ou −1 em v), virado para o outro pé.
 */
function footParts(inner: number): FootPart[] {
  const toe = (u: number, v: number, r: number): FootPart => ({ u, v: v * inner, ru: r, rv: r, segments: TOE_SEGMENTS });
  return [
    { u: 0.045, v: 0, ru: 0.1, rv: 0.07, segments: FOOT_SEGMENTS }, // planta
    { u: -0.115, v: 0, ru: 0.065, rv: 0.054, segments: FOOT_SEGMENTS }, // calcanhar
    toe(0.175, 0.045, 0.034), // dedão
    toe(0.19, 0.008, 0.026),
    toe(0.183, -0.026, 0.023),
    toe(0.165, -0.055, 0.02),
  ];
}

/**
 * Os dois pés, como num passo: o esquerdo atrás, o direito à frente, um pouco abertos.
 * u = para a frente, v = para a esquerda (fração do tile).
 */
const FEET = [
  { u: -0.09, v: 0.1, angle: 0.12, parts: footParts(-1) },
  { u: 0.1, v: -0.1, angle: -0.12, parts: footParts(1) },
];

/**
 * Pegadas no chão marcando os lugares que dá para alcançar com o dado: em cada um, um círculo claro
 * com um par de pegadas virado para o lado de onde o peão chega. Uma malha só, refeita a cada
 * jogada, que acompanha a ladeira e o piso da ponte. O toque continua valendo para o tile inteiro.
 */
export class ReachHighlight {
  readonly mesh: Mesh;
  private readonly map: CityMap;
  private readonly material: MeshBasicMaterial;
  private readonly listeners: ((cells: readonly Cell[]) => void)[] = [];
  private time = 0;

  constructor(map: CityMap) {
    this.map = map;
    this.material = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      // Os leques giram para um lado ou para o outro conforme a direção: os dois lados aparecem.
      side: DoubleSide,
    });
    this.mesh = new Mesh(new BufferGeometry(), this.material);
    this.mesh.name = 'pegadas-alcancaveis';
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
  }

  /** Avisa quando os lugares destacados mudam (lista vazia: sumiram). Ex.: apagar o que os tapa. */
  onChange(listener: (cells: readonly Cell[]) => void): void {
    this.listeners.push(listener);
  }

  /**
   * Mostra as pegadas. `isSpecial` pinta alguns lugares de outra cor (a porta da missão).
   * `previous` diz de qual lugar o peão chega em cada um, para as pegadas apontarem para o caminho.
   */
  show(cells: readonly Cell[], isSpecial?: (cell: Cell) => boolean, previous?: (cell: Cell) => Cell | null): void {
    const { map } = this;
    const ts = map.tileSize;
    const positions: number[] = [];
    const colors: number[] = [];
    const color = new Color();

    for (const cell of cells) {
      const special = isSpecial?.(cell) ?? false;
      const cx = map.colToX(cell.col + 0.5);
      const cz = map.rowToZ(cell.row + 0.5);
      // Para a frente: do lugar anterior do caminho até este. Para a esquerda: a frente girada 90°.
      let fx = 0;
      let fz = 1;
      const prev = previous?.(cell);
      if (prev) {
        fx = map.colToX(cell.col) - map.colToX(prev.col);
        fz = map.rowToZ(cell.row) - map.rowToZ(prev.row);
        const len = Math.hypot(fx, fz) || 1;
        fx /= len;
        fz /= len;
      }
      const lx = fz;
      const lz = -fx;

      /** Elipse em (u, v) do lugar, girada `angle` em volta de (pu, pv), como leque de triângulos. */
      const ellipse = (part: FootPart, pu: number, pv: number, angle: number, lift: number): void => {
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const point = (u: number, v: number): [number, number, number] => {
          // Gira a parte em volta do centro do pé e leva para o mundo.
          const ru = pu + u * cos - v * sin;
          const rv = pv + u * sin + v * cos;
          const x = cx + (fx * ru + lx * rv) * ts;
          const z = cz + (fz * ru + lz * rv) * ts;
          return [x, map.walkHeightAt(x, z) + lift, z];
        };
        const center = point(part.u, part.v);
        let last = point(part.u + part.ru, part.v);
        for (let i = 1; i <= part.segments; i++) {
          const a = (i / part.segments) * Math.PI * 2;
          const next = point(part.u + Math.cos(a) * part.ru, part.v + Math.sin(a) * part.rv);
          positions.push(...center, ...last, ...next);
          last = next;
        }
      };
      const paint = (hex: number, alpha: number, from: number): void => {
        color.setHex(hex);
        for (let i = from; i < positions.length / 3; i++) colors.push(color.r, color.g, color.b, alpha);
      };

      let start = positions.length / 3;
      ellipse({ u: 0, v: 0, ru: DISC_RADIUS, rv: DISC_RADIUS, segments: DISC_SEGMENTS }, 0, 0, 0, LIFT);
      paint(special ? SPECIAL_DISC_COLOR : DISC_COLOR, DISC_ALPHA, start);
      start = positions.length / 3;
      for (const foot of FEET) for (const part of foot.parts) ellipse(part, foot.u, foot.v, foot.angle, FOOT_LIFT);
      paint(special ? SPECIAL_FOOT_COLOR : FOOT_COLOR, FOOT_ALPHA, start);
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    // Cor com transparência (4 valores por vértice): o círculo mais apagado que as pegadas.
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 4));
    geometry.computeBoundingSphere();
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.mesh.visible = cells.length > 0;
    this.time = 0;
    for (const listener of this.listeners) listener(cells);
  }

  hide(): void {
    if (!this.mesh.visible) return;
    this.mesh.visible = false;
    for (const listener of this.listeners) listener([]);
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    if (prefersReducedMotion()) {
      this.material.opacity = 0.85;
      return;
    }
    this.time += dt;
    this.material.opacity = 0.84 + Math.sin(this.time * 3) * 0.12;
  }
}
