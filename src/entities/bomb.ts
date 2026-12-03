import { Entity } from './entity';
import { BOMB_FUSE } from '../game/config';

/**
 * Bombe posée sur une tuile (coordonnées entières) : compte un délai de
 * détonation (`BOMB_FUSE`), puis signale qu'elle est prête à exploser au
 * système qui la gère (`BombSystem` émet `bomb:exploded`, hook BM-05).
 */
export class Bomb extends Entity {
  private elapsed = 0;

  constructor(x: number, y: number) {
    super({ x, y });
  }

  /** Temps écoulé depuis le placement, en secondes. */
  get fuseElapsed(): number {
    return this.elapsed;
  }

  /** Progression du décompte dans [0..1] — sert à accélérer la pulsation du rendu. */
  get progress(): number {
    return Math.min(this.elapsed / BOMB_FUSE, 1);
  }

  /** `true` une fois le délai de détonation écoulé. */
  get isReadyToExplode(): boolean {
    return this.elapsed >= BOMB_FUSE;
  }

  update(dt: number): void {
    this.elapsed += dt;
  }
}
