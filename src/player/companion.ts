import { type Group, MathUtils, Vector3 } from 'three';
import { CAMERA, COMPANION, UMBRELLA } from '../config';
import type { CityMap } from '../world/cityMap';
import { Character, prefersReducedMotion } from './character';
import type { Player } from './player';

/** Direção da esquerda da tela no chão: ao aparecer, o acompanhante fica desse lado do peão. */
const SCREEN_LEFT = (() => {
  const yaw = MathUtils.degToRad(CAMERA.yawDeg);
  return new Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
})();
/** Desenhado junto com os peões (depois do anel da vez). */
const RENDER_ORDER = 2;
/** Andou menos que isso num quadro (unidades do mundo): está parado. */
const STILL = 1e-3;
/** Distância mínima entre dois pontos guardados do caminho do peão. */
const TRAIL_STEP = 0.05;

/** Menor diferença entre dois ângulos (radianos), de −π a π. */
function angleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Quem vai junto com um peão até o lugar da missão (campo "acompanhante" do missions.json), como a
 * pessoa do abrigo levada até a UBS. Anda pelo mesmo caminho do peão, um pouco atrás dele, e para
 * quando ele para. Quando o peão é posto em outro lugar de uma vez (porta da visita, saída da água,
 * outro jogador que faz a visita), aparece ao lado dele.
 * Só enfeite: não segura o toque, não barra ninguém e não entra no save.
 */
export class Companion {
  private readonly map: CityMap;
  private readonly character = new Character(COMPANION.pessoaColor);
  /** Caminho recente do peão (do mais antigo ao mais novo); o acompanhante fica no começo dele. */
  private readonly trail: Vector3[] = [];
  private readonly position = new Vector3();
  private readonly previous = new Vector3();
  private leader: Player | null = null;
  /** O peão mudou: na próxima atualização, o acompanhante aparece ao lado dele. */
  private snap = true;
  private yaw = 0;
  private targetYaw = 0;
  private raining: boolean | null = null;

  constructor(map: CityMap) {
    this.map = map;
    this.character.root.name = 'acompanhante';
    this.character.root.visible = false;
    this.character.root.traverse((part) => {
      part.renderOrder = RENDER_ORDER;
    });
  }

  /** O boneco na cena. */
  get object(): Group {
    return this.character.root;
  }

  /** Quem ele acompanha; null esconde. Trocar de peão o põe ao lado do novo. */
  setLeader(leader: Player | null): void {
    if (leader === this.leader) return;
    this.leader = leader;
    this.snap = true;
    this.character.root.visible = leader !== null;
  }

  /** Abre ou fecha o guarda-chuva conforme a chuva (de 0 a 1), como os peões. `instant` muda na hora. */
  setRain(intensity: number, instant = false): void {
    const raining = intensity >= UMBRELLA.rainThreshold;
    if (raining === this.raining && !instant) return;
    const now = instant || this.raining === null;
    this.raining = raining;
    this.character.setRain(raining, now);
  }

  update(dt: number): void {
    const leader = this.leader;
    if (!leader) return;
    const head = leader.position;
    const last = this.trail[this.trail.length - 1];
    if (this.snap || !last || last.distanceTo(head) > COMPANION.jumpDistance) {
      this.placeBeside(leader);
    } else if (last.distanceTo(head) >= TRAIL_STEP) {
      this.trail.push(head.clone());
    }

    this.previous.copy(this.position);
    this.followTrail(head);
    this.position.y = this.map.walkHeightAt(this.position.x, this.position.z);
    this.character.root.position.copy(this.position);

    const dx = this.position.x - this.previous.x;
    const dz = this.position.z - this.previous.z;
    const walking = Math.hypot(dx, dz) > STILL;
    if (walking) this.targetYaw = Math.atan2(dx, dz);
    const turn = prefersReducedMotion() ? 1 : 1 - Math.exp(-COMPANION.turnSharpness * dt);
    this.yaw += angleDelta(this.yaw, this.targetYaw) * turn;
    this.character.root.rotation.y = this.yaw;
    this.character.update(dt, walking);
  }

  /** Ao lado do peão (à esquerda na tela), virado para o mesmo lado que ele. */
  private placeBeside(leader: Player): void {
    this.snap = false;
    const side = leader.position.clone().addScaledVector(SCREEN_LEFT, COMPANION.sideDistance);
    side.y = this.map.walkHeightAt(side.x, side.z);
    this.trail.length = 0;
    this.trail.push(side, leader.position.clone());
    this.position.copy(side);
    this.yaw = this.targetYaw = leader.object.rotation.y;
  }

  /**
   * Põe o acompanhante no caminho do peão, a `followDistance` atrás dele (medido pelo caminho).
   * Se o caminho for mais curto que isso, fica no começo dele. Joga fora o que já ficou para trás.
   */
  private followTrail(head: Vector3): void {
    let remaining = COMPANION.followDistance;
    let ahead = head;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const point = this.trail[i];
      const length = Math.hypot(ahead.x - point.x, ahead.z - point.z);
      if (length >= remaining) {
        const t = length > 0 ? remaining / length : 0;
        this.position.set(MathUtils.lerp(ahead.x, point.x, t), 0, MathUtils.lerp(ahead.z, point.z, t));
        // Daqui para trás, o caminho não serve mais.
        if (i > 0) this.trail.splice(0, i);
        return;
      }
      remaining -= length;
      ahead = point;
    }
    this.position.set(this.trail[0].x, 0, this.trail[0].z);
  }
}
