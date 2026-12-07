import { BoxGeometry, CanvasTexture, Color, Mesh, MeshLambertMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { TERRAIN_COLORS, WATER, WORLD } from '../config';
import { prefersReducedMotion } from '../player/character';
import { type CityMap, tileNoise } from './cityMap';

/** Lado do desenho das ondinhas (px). */
const RIPPLE_SIZE = 256;
/** Quantos riscos de onda cabem no desenho. */
const RIPPLE_COUNT = 26;
/** Força do brilho das ondinhas por cima da cor da água. */
const RIPPLE_GLOW = 0.32;

/**
 * Ondinhas desenhadas com código: riscos claros e curtos, deitados na direção do rio, num fundo preto.
 * Entram como brilho (emissiveMap): só clareiam onde há risco, sem mudar a cor da água no resto.
 */
function createRippleTexture(): CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = RIPPLE_SIZE;
  canvas.height = RIPPLE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, RIPPLE_SIZE, RIPPLE_SIZE);
  ctx.lineCap = 'round';
  for (let i = 0; i < RIPPLE_COUNT; i++) {
    const x = tileNoise(i, 1, 21) * RIPPLE_SIZE;
    const y = tileNoise(i, 2, 22) * RIPPLE_SIZE;
    const length = 18 + tileNoise(i, 3, 23) * 34;
    const bend = 3 + tileNoise(i, 4, 24) * 4;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 + tileNoise(i, 5, 25) * 0.45})`;
    ctx.lineWidth = 2.5 + tileNoise(i, 6, 26) * 2;
    // Desenha de novo deslocado pelo lado do desenho, para a emenda da repetição não aparecer.
    for (const dx of [-RIPPLE_SIZE, 0, RIPPLE_SIZE]) {
      for (const dy of [-RIPPLE_SIZE, 0, RIPPLE_SIZE]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.quadraticCurveTo(x + dx + length / 2, y + dy - bend, x + dx + length, y + dy);
        ctx.stroke();
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(WATER.rippleRepeat, WATER.rippleRepeat);
  return texture;
}

/**
 * Água do rio: um bloco que cobre o mapa inteiro e fica escondido sob o terreno
 * onde o chão é mais alto que ela. Subir o nível alaga as partes baixas sozinho.
 */
export class Water {
  readonly mesh: Mesh;
  private readonly material: MeshLambertMaterial;
  private readonly ripples: CanvasTexture | null;
  private readonly baseY = -WORLD.baseDepth + 0.01;
  private currentLevel = 0;

  constructor(map: CityMap) {
    // Um pouco menor que o mapa, para as laterais da maquete ficarem na frente.
    const geometry = new BoxGeometry(map.cols * map.tileSize - 0.04, 1, map.rows * map.tileSize - 0.04);
    geometry.translate(0, 0.5, 0);
    this.ripples = createRippleTexture();
    this.material = new MeshLambertMaterial({
      color: TERRAIN_COLORS.water,
      transparent: true,
      opacity: WATER.opacity,
      emissive: new Color(0xffffff),
      emissiveMap: this.ripples,
      emissiveIntensity: this.ripples ? RIPPLE_GLOW : 0,
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.name = 'agua';
    this.mesh.position.y = this.baseY;
    // A sombra das árvores e das casas da margem cai na água.
    this.mesh.receiveShadow = true;
    this.setLevel(WORLD.initialWaterLevel);
  }

  /** Nível atual, em níveis do terreno (0 = fundo do rio). */
  get level(): number {
    return this.currentLevel;
  }

  /** Altura da superfície da água no mundo. */
  get surfaceY(): number {
    return this.currentLevel * WORLD.levelHeight;
  }

  setLevel(level: number): void {
    this.currentLevel = level;
    this.mesh.scale.y = Math.max(0.01, this.surfaceY - this.baseY);
  }

  /** Cor da água (fica mais turva quando o rio enche). */
  setColor(color: Color): void {
    this.material.color.copy(color);
  }

  /** As ondinhas correm com o rio. Com prefers-reduced-motion, ficam paradas. */
  update(dt: number): void {
    if (!this.ripples || prefersReducedMotion()) return;
    this.ripples.offset.x = (this.ripples.offset.x + dt * WATER.flowSpeed) % 1;
  }
}
