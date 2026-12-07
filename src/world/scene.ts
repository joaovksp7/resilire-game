import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  OrthographicCamera,
  Scene,
  Vector3,
} from 'three';
import { RENDER, SHADOW, WORLD } from '../config';
import { LAYOUT_TYPES } from './layout';

/** Luzes da cena. O clima de cada eixo muda a força delas (src/world/climate.ts). */
export interface SceneLights {
  readonly hemi: HemisphereLight;
  readonly sun: DirectionalLight;
}

/** De onde vem o sol (direção, não precisa ter tamanho 1) e a que distância do centro ele fica. */
const SUN_DIRECTION = { x: 20, y: 30, z: -9 } as const;
const SUN_DISTANCE = 3;

/**
 * Ajusta a sombra do sol para cobrir a cidade inteira, e só ela (quanto mais justa, mais nítida).
 * O tamanho vem do mapa (src/world/layout.ts); a altura, de SHADOW.maxHeight.
 */
function fitShadowToCity(sun: DirectionalLight): void {
  const halfX = (LAYOUT_TYPES[0].length * WORLD.tileSize) / 2;
  const halfZ = (LAYOUT_TYPES.length * WORLD.tileSize) / 2;
  // A sombra é vista do sol, olhando para o centro do mapa (onde fica o alvo da luz).
  const eye = new OrthographicCamera();
  eye.position.copy(sun.position);
  eye.lookAt(0, 0, 0);
  eye.updateMatrixWorld();
  const bounds = new Box3();
  const corner = new Vector3();
  for (const x of [-halfX, halfX]) {
    for (const y of [-WORLD.baseDepth, SHADOW.maxHeight]) {
      for (const z of [-halfZ, halfZ]) {
        bounds.expandByPoint(corner.set(x, y, z).applyMatrix4(eye.matrixWorldInverse));
      }
    }
  }
  const camera = sun.shadow.camera;
  camera.left = bounds.min.x;
  camera.right = bounds.max.x;
  camera.bottom = bounds.min.y;
  camera.top = bounds.max.y;
  // A câmera olha para -z: o ponto mais perto do sol tem o maior z.
  camera.near = Math.max(0.1, -bounds.max.z - 1);
  camera.far = -bounds.min.z + 1;
  camera.updateProjectionMatrix();
}

/** Cena base: céu e luzes. A cidade é montada em src/world/city.ts. */
export function createScene(): { scene: Scene; lights: SceneLights } {
  const scene = new Scene();
  scene.background = new Color(RENDER.skyColor);

  const hemi = new HemisphereLight(0xffffff, 0x8fae6b, 1.5);
  scene.add(hemi);

  // Luz vinda da direita da tela (do leste, um pouco de trás): a face direita (+x) dos prédios fica
  // clara, a esquerda (+z) na meia-sombra, e as sombras caem para a esquerda, à vista da câmera
  // (com o sol do lado da câmera, elas ficariam escondidas atrás dos prédios).
  // Só a direção importa; a distância deixa a cidade toda na frente do sol, para a sombra.
  const sun = new DirectionalLight(0xffffff, 1.6);
  sun.position.set(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z).multiplyScalar(SUN_DISTANCE);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW.mapSize, SHADOW.mapSize);
  sun.shadow.bias = SHADOW.bias;
  sun.shadow.normalBias = SHADOW.normalBias;
  fitShadowToCity(sun);
  scene.add(sun);

  return { scene, lights: { hemi, sun } };
}

/**
 * Liga a sombra nas peças sólidas de um grupo (prédios, casas, árvores, ponte…): fazem e recebem sombra.
 * Placas, nomes e ícones (material transparente ou sem luz) ficam de fora: não fazem sombra de retângulo.
 */
export function enableShadows(root: Object3D, options: { cast?: boolean; receive?: boolean } = {}): void {
  const { cast = true, receive = true } = options;
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const solid = materials.every((m) => m instanceof MeshLambertMaterial && !m.transparent);
    if (!solid) return;
    object.castShadow = cast;
    object.receiveShadow = receive;
  });
}
