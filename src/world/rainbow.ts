import { DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial, RingGeometry, type Vector3 } from 'three';
import { CAMERA } from '../config';
import { prefersReducedMotion } from '../player/character';

/** Cores das faixas, de fora para dentro: tons suaves, para o arco-íris ficar leve sobre a cidade. */
const BANDS = [0xe8645a, 0xf2a65a, 0xf5d76e, 0x7cc47f, 0x5aa9e6, 0x9b7fd1] as const;
/** Raio de fora do arco e largura de cada faixa (unidades do mundo; um tile tem 2). */
const OUTER_RADIUS = 6.2;
const BAND_WIDTH = 0.3;
/** Quanto o arco fica atrás do ponto da beira-rio, visto da câmera: aparece por cima do rio, do outro lado. */
const BEHIND = 3;
/** Opacidade com o arco-íris inteiro (amount = 1): dá para ver a cidade através dele. */
const MAX_OPACITY = 0.55;
/** Segmentos de cada faixa: suficiente para a curva ficar redonda, sem pesar. */
const SEGMENTS = 40;

/**
 * Arco-íris por cima do rio, no "Depois", quando a chuva passa. É um arco de pé, virado para a câmera
 * (que não gira), com as pontas descendo atrás das margens. A força vem do clima (src/world/climate.ts).
 * Com prefers-reduced-motion, não aparece. Não faz sombra e não pega toque.
 */
export class Rainbow {
  readonly object = new Group();
  private readonly materials: MeshBasicMaterial[] = [];

  /** `at`: o ponto da beira-rio (riversidePoint); sem ele, o arco-íris não aparece. */
  constructor(at: Vector3 | null) {
    this.object.visible = false;
    this.object.name = 'arco-iris';
    if (!at) return;
    const yaw = MathUtils.degToRad(CAMERA.yawDeg);
    // Da beira-rio para longe da câmera, no chão.
    this.object.position.set(at.x - Math.sin(yaw) * BEHIND, 0, at.z - Math.cos(yaw) * BEHIND);
    // A faixa nasce no plano XY, virada para +z; girada como a câmera, fica de frente para ela.
    this.object.rotation.y = yaw;
    BANDS.forEach((color, index) => {
      const outer = OUTER_RADIUS - index * BAND_WIDTH;
      const geometry = new RingGeometry(outer - BAND_WIDTH, outer, SEGMENTS, 1, 0, Math.PI);
      const material = new MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: DoubleSide,
      });
      const mesh = new Mesh(geometry, material);
      mesh.raycast = () => {};
      // Depois da água (também transparente), para o arco ficar por cima do rio.
      mesh.renderOrder = 2;
      this.materials.push(material);
      this.object.add(mesh);
    });
  }

  /** De 0 (sem arco-íris) a 1 (inteiro). */
  setAmount(amount: number): void {
    const a = prefersReducedMotion() ? 0 : MathUtils.clamp(amount, 0, 1);
    this.object.visible = a > 0.001 && this.materials.length > 0;
    for (const material of this.materials) material.opacity = a * MAX_OPACITY;
  }
}
