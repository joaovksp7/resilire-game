import { BoxGeometry, CircleGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { ANIMAL } from '../config';
import type { CityMap } from '../world/cityMap';
import { prefersReducedMotion } from './character';
import type { Cell } from './pathfinding';
import type { Player } from './player';

const COLORS = { eye: 0x1b1b1b, nose: 0x2a1d17 } as const;
/** Desenhado junto com os peões (depois do anel da vez). */
const RENDER_ORDER = 2;
/** No colo, do lado esquerdo do peão e olhando para a frente: aparece de qualquer lado da câmera. */
const CARRIED_YAW = 0;

/** Onde o animal está: escondido, esperando numa casa do mapa ou no colo de um peão. */
export type AnimalState = { readonly wait: Cell } | { readonly carrier: Player } | null;

/**
 * O animal perdido da missão do abrigo de animais: um cachorrinho caramelo, sem coleira (ele está
 * sem identificação). Espera na praça abanando o rabo e vai no colo do peão até o abrigo.
 * Só enfeite: não segura o toque, não barra ninguém e não entra no save.
 */
export class LostAnimal {
  /** O que vai para a cena: o cachorro enquanto ele espera no chão. */
  readonly object = new Group();
  private readonly map: CityMap;
  /** O cachorro: fica no `object` (no chão) ou no colo do peão. */
  private readonly dog = new Group();
  private readonly tail = new Group();
  private readonly head = new Group();
  private readonly shadow: Mesh;
  private carrier: Player | null = null;
  private time = 0;
  /** De 0 a 1: o "pulinho" para o colo (1 = já no colo). */
  private pop = 1;

  constructor(map: CityMap) {
    this.map = map;
    this.object.name = 'animal-perdido';
    this.dog.name = 'cachorro';
    const mat = (color: number): MeshLambertMaterial => new MeshLambertMaterial({ color });
    const fur = mat(ANIMAL.furColor);
    const dark = mat(ANIMAL.darkColor);
    const box = (w: number, h: number, d: number, material: MeshLambertMaterial, x: number, y: number, z: number): Mesh => {
      const mesh = new Mesh(new BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      return mesh;
    };

    // Corpo e patas (de frente para +z, pés em y = 0).
    const body = box(0.22, 0.2, 0.42, fur, 0, 0.3, 0);
    const legs = [
      [-0.07, 0.14],
      [0.07, 0.14],
      [-0.07, -0.14],
      [0.07, -0.14],
    ].map(([x, z]) => box(0.07, 0.2, 0.07, fur, x, 0.1, z));

    // Cabeça: focinho, nariz, olhos e orelhas caídas. Gira um pouco de um lado para o outro.
    this.head.position.set(0, 0.44, 0.22);
    this.head.add(
      box(0.2, 0.18, 0.18, fur, 0, 0, 0),
      box(0.11, 0.08, 0.1, fur, 0, -0.03, 0.13),
      box(0.05, 0.04, 0.03, mat(COLORS.nose), 0, -0.01, 0.19),
      box(0.03, 0.03, 0.02, mat(COLORS.eye), -0.05, 0.03, 0.09),
      box(0.03, 0.03, 0.02, mat(COLORS.eye), 0.05, 0.03, 0.09),
      box(0.05, 0.12, 0.08, dark, -0.12, -0.02, -0.02),
      box(0.05, 0.12, 0.08, dark, 0.12, -0.02, -0.02),
    );

    // Rabo: preso atrás do corpo, abana de um lado para o outro.
    const tailMesh = box(0.05, 0.05, 0.18, dark, 0, 0, -0.09);
    this.tail.position.set(0, 0.36, -0.21);
    this.tail.rotation.x = 0.6;
    this.tail.add(tailMesh);

    this.dog.add(body, ...legs, this.head, this.tail);

    // Sombra redonda no chão (só enquanto ele espera no chão).
    this.shadow = new Mesh(
      new CircleGeometry(0.3, 14),
      new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.03;
    this.object.add(this.shadow);

    this.dog.traverse((part) => {
      part.renderOrder = RENDER_ORDER;
    });
    this.object.visible = false;
  }

  /** Esconde, põe para esperar numa casa do mapa ou no colo de um peão. */
  setState(state: AnimalState): void {
    const next = state && 'carrier' in state ? state.carrier : null;
    if (next !== this.carrier) {
      this.carrier?.setCarrying(false);
      next?.setCarrying(true);
      // Indo para o colo de alguém: dá o pulinho (de um colo para outro, ou do chão).
      if (next) this.pop = prefersReducedMotion() ? 1 : 0;
      this.carrier = next;
    }

    if (next) {
      next.hold.add(this.dog);
      this.dog.position.set(0, 0, 0);
      this.dog.rotation.set(0, CARRIED_YAW, 0);
      this.object.visible = false;
      return;
    }

    if (state && 'wait' in state) {
      const { col, row } = state.wait;
      const x = this.map.colToX(col + 0.5);
      const z = this.map.rowToZ(row + 0.5);
      this.object.position.set(x, this.map.walkHeightAt(x, z), z);
      this.object.add(this.dog);
      this.dog.position.set(0, 0, 0);
      this.dog.rotation.set(0, ANIMAL.waitYaw, 0);
      this.dog.scale.setScalar(ANIMAL.scale);
      this.object.visible = true;
      return;
    }

    // Escondido: sai do colo (se estava) e some.
    this.object.add(this.dog);
    this.object.visible = false;
  }

  update(dt: number): void {
    if (!this.carrier && !this.object.visible) return;
    const calm = prefersReducedMotion();
    if (!calm) this.time += dt;
    // Rabo abanando e a cabeça olhando de um lado para o outro (parados com movimento reduzido).
    this.tail.rotation.y = calm ? 0 : Math.sin(this.time * ANIMAL.wagRate * Math.PI * 2) * 0.6;
    this.head.rotation.y = calm ? 0 : Math.sin(this.time * 0.7) * 0.35;

    if (this.carrier) {
      this.pop = calm ? 1 : Math.min(1, this.pop + dt / ANIMAL.pickupSeconds);
      const t = MathUtils.smoothstep(this.pop, 0, 1);
      this.dog.scale.setScalar(ANIMAL.carriedScale * MathUtils.lerp(0.6, 1, t));
      this.dog.position.y = Math.sin(Math.PI * t) * 0.15;
    }
  }
}
