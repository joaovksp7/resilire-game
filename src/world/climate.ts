import { CanvasTexture, Color, MathUtils, type Scene, SRGBColorSpace, Vector3 } from 'three';
import { CLIMATE, RENDER, WORLD } from '../config';
import { destinationOf, type EixoId, type GameContent } from '../missions/content';
import { prefersReducedMotion } from '../player/character';
import type { CityMap } from './cityMap';
import type { Rain } from './rain';
import type { Rainbow } from './rainbow';
import type { SceneLights } from './scene';
import type { Water } from './water';

type ClimatePreset = (typeof CLIMATE.eixos)[EixoId];

/** Valores do clima que mudam aos poucos na troca de eixo. */
interface ClimateState {
  readonly sky: Color;
  ambient: number;
  sun: number;
  waterLevel: number;
  readonly waterColor: Color;
  rain: number;
  rainbow: number;
}

function newState(): ClimateState {
  return { sky: new Color(), ambient: 0, sun: 0, waterLevel: 0, waterColor: new Color(), rain: 0, rainbow: 0 };
}

function setFromPreset(out: ClimateState, preset: ClimatePreset): void {
  out.sky.setHex(preset.sky);
  out.ambient = preset.ambient;
  out.sun = preset.sun;
  out.waterLevel = preset.waterLevel;
  out.waterColor.setHex(preset.waterColor);
  out.rain = preset.rain;
  out.rainbow = preset.rainbow;
}

function copyState(out: ClimateState, from: ClimateState): void {
  out.sky.copy(from.sky);
  out.ambient = from.ambient;
  out.sun = from.sun;
  out.waterLevel = from.waterLevel;
  out.waterColor.copy(from.waterColor);
  out.rain = from.rain;
  out.rainbow = from.rainbow;
}

/** Partes do clima que podem mudar cada uma no seu tempo: chuva, céu (com luz e sol), água e arco-íris. */
const CHANNELS = ['rain', 'sky', 'water', 'rainbow'] as const;
type Channel = (typeof CHANNELS)[number];
/** Quando cada parte começa a mudar e quanto dura (segundos). */
type Timing = Readonly<Record<Channel, { readonly delay: number; readonly seconds: number }>>;

/** A troca de eixo de sempre: tudo muda junto, em CLIMATE.transitionSeconds. */
const TOGETHER: Timing = {
  rain: { delay: 0, seconds: CLIMATE.transitionSeconds },
  sky: { delay: 0, seconds: CLIMATE.transitionSeconds },
  water: { delay: 0, seconds: CLIMATE.transitionSeconds },
  rainbow: { delay: 0, seconds: CLIMATE.transitionSeconds },
};

/** Quanto tempo a mudança leva inteira: até a última parte acabar. */
function durationOf(timing: Timing): number {
  return Math.max(...CHANNELS.map((channel) => timing[channel].delay + timing[channel].seconds));
}

/**
 * Ponto da beira-rio para mostrar a água baixando: o meio da ponte (que fica embaixo d'água no
 * "Durante" e aparece de novo no "Depois"), com o rio e as ruas das duas margens em volta. Sem ponte,
 * o meio do rio. Null se o mapa não tiver rio.
 */
export function riversidePoint(map: CityMap): Vector3 | null {
  const bridge = map.bridges[0];
  if (bridge) {
    const x = map.colToX((bridge.minCol + bridge.maxCol) / 2 + 0.5);
    const z = map.rowToZ((bridge.minRow + bridge.maxRow) / 2 + 0.5);
    return new Vector3(x, map.walkHeightAt(x, z), z);
  }
  const river = map.tiles.filter((tile) => tile.kind === 'river');
  if (river.length === 0) return null;
  const col = river.reduce((sum, tile) => sum + tile.col, 0) / river.length;
  const row = river.reduce((sum, tile) => sum + tile.row, 0) / river.length;
  return new Vector3(map.colToX(col + 0.5), 0, map.rowToZ(row + 0.5));
}

/**
 * Casas caminháveis (rua, praça, ponte) com o chão abaixo da água no clima do eixo: 1 = alagada.
 * Índice = row * cols + col.
 */
export function floodedTiles(map: CityMap, eixo: EixoId): Uint8Array {
  const surface = CLIMATE.eixos[eixo].waterLevel * WORLD.levelHeight;
  const out = new Uint8Array(map.cols * map.rows);
  for (const tile of map.tiles) {
    if (!tile.walkable) continue;
    const x = map.colToX(tile.col + 0.5);
    const z = map.rowToZ(tile.row + 0.5);
    if (map.walkHeightAt(x, z) < surface) out[tile.row * map.cols + tile.col] = 1;
  }
  return out;
}

/**
 * Confere se alguma missão manda o jogador para uma porta que fica embaixo d'água no clima
 * do próprio eixo (ele não conseguiria chegar). Devolve a mensagem para a equipe de conteúdo, ou null.
 */
export function floodedDoorProblem(map: CityMap, content: GameContent): string | null {
  const byEixo = new Map<EixoId, Uint8Array>();
  for (const mission of content.missions) {
    const door = map.siteFor(mission)?.door;
    if (!door) continue;
    let flooded = byEixo.get(mission.eixo);
    if (!flooded) {
      flooded = floodedTiles(map, mission.eixo);
      byEixo.set(mission.eixo, flooded);
    }
    if (flooded[door.row * map.cols + door.col] !== 1) continue;
    const place = destinationOf(content, mission)?.nome ?? mission.instituicao;
    const eixo = content.eixos.find((e) => e.id === mission.eixo)?.nome ?? mission.eixo;
    return (
      `content/missions.json: missão "${mission.id}": no eixo "${eixo}" a porta de "${place}" ` +
      'fica embaixo d’água e o jogador não consegue chegar. Escolha um lugar da parte alta da cidade.'
    );
  }
  return null;
}

/** Altura do desenho do degradê do céu (px). Uma coluna basta: a tela estica. */
const SKY_HEIGHT = 128;

/**
 * Céu em degradê atrás da cidade: mais escuro no topo e claro no pé da tela, a partir da cor do eixo.
 * Redesenhado só quando o céu muda (na troca de eixo).
 */
class SkyGradient {
  readonly texture: CanvasTexture | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly top = new Color();
  private readonly bottom = new Color();
  private readonly white = new Color(0xffffff);

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = SKY_HEIGHT;
    this.ctx = canvas.getContext('2d');
    this.texture = this.ctx ? new CanvasTexture(canvas) : null;
    if (this.texture) this.texture.colorSpace = SRGBColorSpace;
  }

  draw(sky: Color): void {
    const { ctx, texture } = this;
    if (!ctx || !texture) return;
    this.top.copy(sky).multiplyScalar(RENDER.skyTopShade);
    this.bottom.copy(sky).lerp(this.white, RENDER.skyBottomTint);
    const gradient = ctx.createLinearGradient(0, 0, 0, SKY_HEIGHT);
    gradient.addColorStop(0, this.top.getStyle());
    gradient.addColorStop(0.55, sky.getStyle());
    gradient.addColorStop(1, this.bottom.getStyle());
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1, SKY_HEIGHT);
    texture.needsUpdate = true;
  }
}

export interface ClimateDeps {
  scene: Scene;
  lights: SceneLights;
  water: Water;
  rain: Rain;
  rainbow: Rainbow;
  map: CityMap;
}

/**
 * Clima da cidade por eixo (valores em CLIMATE, no config.ts): cor do céu, luzes, nível e cor
 * do rio, quantidade de chuva e o arco-íris. Também diz quais ruas estão alagadas.
 */
export class Climate {
  private readonly d: ClimateDeps;
  private readonly from = newState();
  private readonly to = newState();
  private readonly now = newState();
  /** Segundos desde o começo da mudança de eixo. */
  private elapsed = 0;
  /** Quanto a mudança dura inteira (segundos); 0 = parado no clima do eixo. */
  private duration = 0;
  private timing: Timing = TOGETHER;
  /** Quem espera a mudança lenta acabar (clearUp). */
  private settle: (() => void) | null = null;
  private currentEixo: EixoId;
  private flooded: Uint8Array;
  private readonly skyGradient = new SkyGradient();

  constructor(deps: ClimateDeps, eixo: EixoId) {
    this.d = deps;
    // O céu da cena é o degradê (ou, sem ele, a mesma cor que a transição vai mudando).
    deps.scene.background = this.skyGradient.texture ?? this.now.sky;
    this.currentEixo = eixo;
    this.flooded = floodedTiles(deps.map, eixo);
    setFromPreset(this.to, CLIMATE.eixos[eixo]);
    this.applyProgress();
  }

  get eixo(): EixoId {
    return this.currentEixo;
  }

  /**
   * Passa para o clima do eixo. `animate`: muda aos poucos (CLIMATE.transitionSeconds);
   * senão, ou com prefers-reduced-motion, muda na hora. As ruas alagam já no começo da mudança.
   */
  set(eixo: EixoId, animate: boolean): void {
    this.begin(eixo, animate && !prefersReducedMotion() ? TOGETHER : null);
  }

  /**
   * A chuva passando: muda para o clima do eixo devagar, cada parte no seu tempo (CLIMATE.clearing):
   * a chuva para, o céu clareia e o sol volta, a água baixa e o arco-íris aparece. Resolve quando
   * acaba (ou com finish()). Com prefers-reduced-motion, muda na hora.
   */
  clearUp(eixo: EixoId): Promise<void> {
    this.begin(eixo, prefersReducedMotion() ? null : CLIMATE.clearing);
    if (this.duration === 0) return Promise.resolve();
    return new Promise((resolve) => {
      this.settle = resolve;
    });
  }

  /** Termina na hora a mudança em andamento (o "Pular" da chuva passando). */
  finish(): void {
    if (this.duration === 0) return;
    this.elapsed = this.duration;
    this.applyProgress();
  }

  /** Começa a mudança para o clima do eixo; `timing` null = na hora. */
  private begin(eixo: EixoId, timing: Timing | null): void {
    // Uma mudança lenta ainda em andamento termina aqui: quem esperava por ela não fica preso.
    this.resolveSettle();
    this.currentEixo = eixo;
    this.flooded = floodedTiles(this.d.map, eixo);
    copyState(this.from, this.now);
    setFromPreset(this.to, CLIMATE.eixos[eixo]);
    this.timing = timing ?? TOGETHER;
    this.duration = timing ? durationOf(timing) : 0;
    this.elapsed = 0;
    this.applyProgress();
  }

  private resolveSettle(): void {
    const settle = this.settle;
    this.settle = null;
    settle?.();
  }

  /** true se a casa está alagada no eixo atual: o dado não destaca e não dá para passar. */
  isFlooded(col: number, row: number): boolean {
    const { cols, rows } = this.d.map;
    if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
    return this.flooded[row * cols + col] === 1;
  }

  update(dt: number): void {
    this.d.water.update(dt);
    if (this.duration === 0) return;
    this.elapsed = Math.min(this.duration, this.elapsed + dt);
    this.applyProgress();
  }

  /** De 0 a 1: quanto uma parte do clima já mudou, suavizado no começo e no fim. */
  private partProgress(channel: Channel): number {
    const { delay, seconds } = this.timing[channel];
    if (seconds <= 0) return this.elapsed >= delay ? 1 : 0;
    return MathUtils.smoothstep((this.elapsed - delay) / seconds, 0, 1);
  }

  private applyProgress(): void {
    const { from, to, now } = this;
    const { lights, water, rain, rainbow } = this.d;
    const done = this.elapsed >= this.duration;
    if (done) {
      copyState(now, to);
      this.duration = 0;
    } else {
      const sky = this.partProgress('sky');
      const wet = this.partProgress('water');
      now.sky.lerpColors(from.sky, to.sky, sky);
      now.ambient = MathUtils.lerp(from.ambient, to.ambient, sky);
      now.sun = MathUtils.lerp(from.sun, to.sun, sky);
      now.waterLevel = MathUtils.lerp(from.waterLevel, to.waterLevel, wet);
      now.waterColor.lerpColors(from.waterColor, to.waterColor, wet);
      now.rain = MathUtils.lerp(from.rain, to.rain, this.partProgress('rain'));
      now.rainbow = MathUtils.lerp(from.rainbow, to.rainbow, this.partProgress('rainbow'));
    }
    this.skyGradient.draw(now.sky);
    lights.hemi.intensity = now.ambient;
    lights.sun.intensity = now.sun;
    water.setLevel(now.waterLevel);
    water.setColor(now.waterColor);
    rain.setAmount(now.rain);
    rainbow.setAmount(now.rainbow);
    if (done) this.resolveSettle();
  }
}
