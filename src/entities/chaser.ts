import { Enemy } from './enemy';
import type { EnemyBlockedProvider } from './enemy';
import type { GridPosition } from './entity';
import type { Direction } from '../game/input';
import type { MapSystem } from '../systems/map';
import type { EnemyType } from '../levels/level';
import { CHASER_PATH_RECALC_INTERVAL, CHASER_SPEED } from '../game/config';
import { findPath } from '../systems/pathfinding';

/**
 * Ennemi Chaser (BM-09) — poursuit le joueur avec un pathfinding BFS sur la
 * grille (`src/systems/pathfinding.ts`).
 *
 * Le chemin est recalculé toutes les `CHASER_PATH_RECALC_INTERVAL` secondes,
 * ou immédiatement quand il devient invalide : case suivante bloquée (bombe,
 * autre ennemi) ou chemin épuisé (arrivée sur la tuile du joueur). Entre deux
 * recalculs, le chaser suit pas à pas le chemin mémorisé. Sa vitesse
 * (`CHASER_SPEED`) est légèrement inférieure à la vitesse de base du joueur :
 * rattrapable mais fuyable. Bombes, explosions et obstacles suivent les mêmes
 * règles que le Patrol — héritées de `Enemy` et gérées par `EnemySystem`.
 */
export class Chaser extends Enemy {
  override readonly type: EnemyType = 'CHASER';

  /** Étapes restantes du chemin vers le joueur (prochaine case en tête). */
  private path: GridPosition[] = [];
  /** Temps écoulé depuis le dernier recalcul du chemin, en secondes. */
  private sinceRecalc = 0;

  constructor(
    spawnX: number,
    spawnY: number,
    map: MapSystem,
    entityBlocked: EnemyBlockedProvider | null,
    /** Tuile courante du joueur — lue à chaque recalcul du chemin. */
    private readonly playerTile: () => GridPosition,
  ) {
    super(spawnX, spawnY, map, entityBlocked);
  }

  /** Plus rapide que le Patrol, mais reste sous la vitesse de base du joueur. */
  protected override get speed(): number {
    return CHASER_SPEED;
  }

  /** Fait avancer le chaser de `dt` secondes (et son timer de recalcul). */
  override update(dt: number): void {
    this.sinceRecalc += dt;
    super.update(dt);
  }

  /**
   * IA de poursuite : suit pas à pas le chemin BFS vers le joueur. Recalcul
   * quand l'intervalle est écoulé, quand le chemin est épuisé (arrivée sur le
   * joueur) ou quand la case suivante vient d'être bloquée. Sans chemin, le
   * chaser reste immobile jusqu'au recalcul suivant.
   */
  protected override decideDirection(): void {
    const here = this.tilePos;

    // La case en tête du chemin est celle qu'on vient de rejoindre : on la
    // consomme pour poursuivre le chemin mémorisé entre deux recalculs.
    if (this.path.length > 0 && this.path[0].x === here.x && this.path[0].y === here.y) {
      this.path.shift();
    }

    const next = this.path[0];
    const blocked = next !== undefined && !this.canEnter(next.x, next.y);
    if (this.sinceRecalc >= CHASER_PATH_RECALC_INTERVAL || this.path.length === 0 || blocked) {
      this.recalcPath();
    }

    const step = this.path[0];
    if (step === undefined) return; // joueur injoignable (ou sur lui) : immobile
    if (!this.canEnter(step.x, step.y)) return; // encore bloqué après recalcul : on réessaiera au pas suivant

    // Le chemin est une suite de cases adjacentes : la direction est donc un
    // déplacement unitaire. Garde-fou au cas où l'invariant casserait.
    const dx = step.x - here.x;
    const dy = step.y - here.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1) {
      this.path = []; // chemin incohérent : recalcul au pas suivant
      return;
    }

    // À ce point, un seul de dx/dy vaut ±1 et l'autre vaut 0.
    const direction: Direction = { x: dx as -1 | 0 | 1, y: dy as -1 | 0 | 1 };
    this.direction = direction;
    this.startMove(direction);
  }

  /** Recalcule le chemin BFS vers la tuile courante du joueur. */
  private recalcPath(): void {
    const target = this.playerTile();
    this.path = findPath(this.map, this.tilePos, target, (x, y) => this.entityBlocked?.(x, y) ?? false) ?? [];
    this.sinceRecalc = 0;
  }
}
