import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
} from 'three';
import { PLAYER, UMBRELLA } from '../config';

const COLORS = {
  pants: 0x34508a,
  skin: 0xb07a4f,
  hair: 0x2e2019,
  shoes: 0x3a3a3a,
  umbrellaShaft: 0x2f3438,
} as const;

/**
 * Guarda-chuva (unidades do personagem, que tem cerca de 1,3 de altura). É dos que encolhem:
 * aberto, a haste é longa e a copa fica acima da cabeça; fechado, ele vira uma bengala na mão.
 */
const UMBRELLA_SHAPE = {
  canopyRadius: 0.56,
  canopyHeight: 0.24,
  shaftOpen: 1.12,
  shaftClosed: 0.42,
  /** Braço que segura o guarda-chuva aberto: para a frente e para cima (radianos). */
  holdArm: -0.6,
  /** Inclinação do guarda-chuva aberto, para a copa ficar em cima da cabeça. */
  tiltX: 0.45,
  tiltZ: 0.19,
} as const;

/** Braço esquerdo segurando alguém no colo: para a frente, na altura do peito (radianos). */
const CARRY_ARM = -1.25;

const reducedMotionQuery =
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/** true quando a pessoa pediu menos animação no sistema (prefers-reduced-motion). */
export function prefersReducedMotion(): boolean {
  return reducedMotionQuery?.matches ?? false;
}

/** Membro (perna ou braço) que gira a partir do topo: pivô no quadril/ombro. */
function limb(w: number, h: number, d: number, material: MeshLambertMaterial, x: number, pivotY: number): Group {
  const pivot = new Group();
  pivot.position.set(x, pivotY, 0);
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.y = -h / 2;
  pivot.add(mesh);
  return pivot;
}

/**
 * Personagem low-poly feito só com caixas e esferas, de frente para +z.
 * `root` fica no chão (y = 0 nos pés); quem move é o Player. A cor da jaqueta muda de jogador para jogador.
 * Na chuva, põe o capuz e abre o guarda-chuva, os dois na cor do jogador: visto de cima, o guarda-chuva
 * ajuda a achar o peão. Quando a chuva para, o capuz desce e o guarda-chuva fecha.
 */
export class Character {
  readonly root = new Group();
  /** Ponto do colo, no lado esquerdo do corpo (sobe e desce com ele): onde fica quem é carregado. */
  readonly hold = new Group();
  private readonly body = new Group();
  private readonly legs: Group[];
  private readonly arms: Group[];
  private readonly hood: Mesh;
  private readonly hoodDown: Mesh;
  private readonly umbrella = new Group();
  private readonly shaft: Mesh;
  private readonly canopy: Mesh;
  private phase = 0;
  private swing = 0;
  /** Segurando alguém no colo (o animal perdido): o braço esquerdo fica dobrado na frente do peito. */
  private carrying = false;
  /** O guarda-chuva agora (0 = fechado, 1 = aberto) e para onde vai. */
  private open = 1;
  private openTarget = 1;

  constructor(jacketColor: number) {
    this.root.name = 'personagem';
    const mat = (color: number): MeshLambertMaterial => new MeshLambertMaterial({ color });
    const jacket = mat(jacketColor);
    const pants = mat(COLORS.pants);
    const skin = mat(COLORS.skin);
    const hair = mat(COLORS.hair);

    this.legs = [limb(0.16, 0.48, 0.18, pants, -0.1, 0.5), limb(0.16, 0.48, 0.18, pants, 0.1, 0.5)];
    this.arms = [limb(0.12, 0.42, 0.14, jacket, -0.29, 0.92), limb(0.12, 0.42, 0.14, jacket, 0.29, 0.92)];

    const torso = new Mesh(new BoxGeometry(0.44, 0.46, 0.28), jacket);
    torso.position.y = 0.73;
    const head = new Mesh(new IcosahedronGeometry(0.19, 1), skin);
    head.position.y = 1.12;
    const hairCap = new Mesh(new SphereGeometry(0.205, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), hair);
    hairCap.position.set(0, 1.14, -0.02);

    // Capuz: cobre a cabeça e deixa o rosto (+z) de fora. Abaixado, vira uma dobra atrás do pescoço.
    const hoodMaterial = new MeshLambertMaterial({ color: jacketColor, side: DoubleSide });
    const faceGap = 1.5;
    this.hood = new Mesh(
      new SphereGeometry(0.235, 12, 7, Math.PI / 2 + faceGap / 2, Math.PI * 2 - faceGap, 0, Math.PI * 0.68),
      hoodMaterial,
    );
    this.hood.position.set(0, 1.13, -0.03);
    this.hoodDown = new Mesh(new BoxGeometry(0.32, 0.1, 0.12), jacket);
    this.hoodDown.position.set(0, 0.97, -0.17);

    // Guarda-chuva na mão direita: cabo e haste escuros, copa na cor do jogador.
    const shaftGeometry = new CylinderGeometry(0.022, 0.022, 1, 5);
    shaftGeometry.translate(0, 0.5, 0);
    this.shaft = new Mesh(shaftGeometry, mat(COLORS.umbrellaShaft));
    const handle = new Mesh(new BoxGeometry(0.05, 0.12, 0.05), mat(COLORS.umbrellaShaft));
    handle.position.y = -0.03;
    const canopyGeometry = new ConeGeometry(UMBRELLA_SHAPE.canopyRadius, UMBRELLA_SHAPE.canopyHeight, 8);
    canopyGeometry.translate(0, UMBRELLA_SHAPE.canopyHeight / 2, 0);
    this.canopy = new Mesh(canopyGeometry, new MeshLambertMaterial({ color: jacketColor, side: DoubleSide }));
    this.umbrella.name = 'guarda-chuva';
    this.umbrella.add(this.shaft, handle, this.canopy);
    this.umbrella.position.set(0, -0.4, 0.02);
    this.arms[1].add(this.umbrella);

    this.hold.name = 'colo';
    this.hold.position.set(-0.27, 0.46, 0.16);
    this.body.add(torso, head, hairCap, this.hood, this.hoodDown, ...this.legs, ...this.arms, this.hold);
    for (const leg of this.legs) {
      const shoe = new Mesh(new BoxGeometry(0.17, 0.08, 0.22), mat(COLORS.shoes));
      shoe.position.set(0, -0.46, 0.03);
      leg.add(shoe);
    }

    // Sombra redonda no chão: ajuda a ver onde o personagem pisa.
    const shadow = new Mesh(
      new CircleGeometry(0.38, 16),
      new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;

    this.root.add(this.body, shadow);
    this.root.scale.setScalar(PLAYER.scale);
    this.poseUmbrella(0);
  }

  /**
   * Com chuva, capuz e guarda-chuva aberto; sem chuva, capuz abaixado e guarda-chuva fechado.
   * Abre e fecha devagar; `instant` (ao abrir o jogo) ou movimento reduzido mudam na hora.
   */
  setRain(raining: boolean, instant = false): void {
    this.openTarget = raining ? 1 : 0;
    if (instant || prefersReducedMotion()) this.open = this.openTarget;
  }

  /** Liga ou desliga o braço esquerdo dobrado, segurando alguém no colo. */
  setCarrying(carrying: boolean): void {
    this.carrying = carrying;
  }

  /**
   * Anima braços e pernas. `walking` liga o balanço; ao parar, volta suave para a posição de pé.
   * `hop` levanta o corpo (pulinho de casa em casa); a sombra continua no chão.
   */
  update(dt: number, walking: boolean, hop = 0): void {
    const target = walking ? 1 : 0;
    this.swing += (target - this.swing) * (1 - Math.exp(-10 * dt));
    if (walking) this.phase += dt * PLAYER.stepRate * Math.PI;

    const s = Math.sin(this.phase) * this.swing;
    this.legs[0].rotation.x = s * 0.6;
    this.legs[1].rotation.x = -s * 0.6;
    this.arms[0].rotation.x = this.carrying ? CARRY_ARM : -s * 0.5;
    // Balanço do corpo, desligado para quem pediu menos animação.
    const calm = prefersReducedMotion();
    const bob = calm ? 0 : Math.abs(Math.cos(this.phase)) * 0.04 * this.swing;
    this.body.position.y = bob + hop;

    const step = calm ? 1 : dt / UMBRELLA.seconds;
    this.open += MathUtils.clamp(this.openTarget - this.open, -step, step);
    this.poseUmbrella(s * 0.5);
  }

  /**
   * Põe o braço direito, o guarda-chuva e o capuz na pose do momento. Fechado, o braço balança
   * (`armSwing`) e o guarda-chuva desce como bengala; aberto, o braço segura a copa sobre a cabeça.
   */
  private poseUmbrella(armSwing: number): void {
    const t = MathUtils.smoothstep(this.open, 0, 1);
    const shape = UMBRELLA_SHAPE;
    this.arms[1].rotation.x = MathUtils.lerp(armSwing, shape.holdArm, t);
    this.umbrella.rotation.set(MathUtils.lerp(Math.PI, shape.tiltX, t), 0, shape.tiltZ * t);

    const shaft = MathUtils.lerp(shape.shaftClosed, shape.shaftOpen, t);
    this.shaft.scale.y = shaft;
    // Fechada, a copa vira um rolinho fino em volta da ponta da haste.
    const spread = MathUtils.lerp(0.12, 1, t);
    const height = MathUtils.lerp(2.2, 1, t);
    this.canopy.scale.set(spread, height, spread);
    this.canopy.position.y = shaft - shape.canopyHeight * height * 0.85;

    this.hood.visible = t >= 0.5;
    this.hoodDown.visible = !this.hood.visible;
  }
}
