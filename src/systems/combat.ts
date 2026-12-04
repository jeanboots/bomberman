import {
  DEATH_ANIMATION_DURATION,
  ENEMY_KILL_SCORE,
  INVINCIBILITY_DURATION,
  PLAYER_SPAWN_X,
  PLAYER_SPAWN_Y,
  RESPAWN_DELAY,
} from '../game/config';
import { bus } from '../game/events';
import type { GameState } from '../game/state';
import type { Player } from '../entities/player';
import type { EnemySystem } from './enemies';
import type { ExplosionSystem } from './explosion';

/**
 * Phase de vie du joueur (BM-10) :
 * - `alive`            : en jeu (éventuellement invincible après un respawn) ;
 * - `dying`            : animation de mort en cours (`DEATH_ANIMATION_DURATION`) ;
 * - `waiting-respawn`  : délai avant le respawn au point de départ (`RESPAWN_DELAY`) ;
 * - `dead`             : partie terminée (plus aucune vie) — état terminal.
 */
export type PlayerCombatPhase = 'alive' | 'dying' | 'waiting-respawn' | 'dead';

/**
 * Système de combat (BM-10) — logique pure TypeScript (testable, sans Three.js).
 *
 * Règles :
 * - Joueur touché par une explosion active ou par le contact d'un ennemi →
 *   animation de mort (`DEATH_ANIMATION_DURATION`), `lives--` (3 au départ) et
 *   événement `player:died`.
 * - Après l'animation, respawn au point de départ dans `RESPAWN_DELAY`, avec
 *   invincibilité de `INVINCIBILITY_DURATION` (le clignotement est côté rendu).
 * - Ennemi tué par une bombe → +`ENEMY_KILL_SCORE` et événement `score:changed`
 *   (`CombatSystem.onEnemyKilled`, branché sur `enemy:killed` — BM-08).
 * - Plus aucune vie → événement `game:over` (hook BM-13) : le jeu est figé.
 *
 * Les vies et le score vivent dans `GameState` (source de vérité lue par le HUD).
 */
export class CombatSystem {
  private phase: PlayerCombatPhase = 'alive';
  /** Temps restant de la phase en cours (`dying` / `waiting-respawn`). */
  private phaseTimer = 0;
  /** Temps restant d'invincibilité après un respawn (0 = aucune). */
  private invincibleRemaining = 0;

  constructor(
    private readonly state: GameState,
    private readonly player: Player,
    private enemies: EnemySystem,
    private readonly explosions: ExplosionSystem,
  ) {}

  /**
   * Remplace le système d'ennemis — à appeler quand il est réinstancié (nouveau
   * niveau BM-12, restart BM-13), sinon les contacts ennemis seraient vérifiés
   * contre la génération précédente (positions gelées).
   */
  setEnemies(enemies: EnemySystem): void {
    this.enemies = enemies;
  }

  /** Phase du joueur — le rendu en déduit mort / invisibilité / clignotement. */
  get playerPhase(): PlayerCombatPhase {
    return this.phase;
  }

  /** Avancement de l'animation de mort, de 0 à 1 (0 hors phase `dying`). */
  get deathProgress(): number {
    if (this.phase !== 'dying') return 0;
    return Math.min(1, 1 - this.phaseTimer / DEATH_ANIMATION_DURATION);
  }

  /** Le joueur est-il invincible (fenêtre post-respawn) ? */
  get isInvincible(): boolean {
    return this.phase === 'alive' && this.invincibleRemaining > 0;
  }

  /** Temps restant d'invincibilité — sert de cadence au clignotement du rendu. */
  get invincibleTimeLeft(): number {
    return this.invincibleRemaining;
  }

  /** Vies restantes (source de vérité : `GameState`). */
  get lives(): number {
    return this.state.lives;
  }

  /** Score courant (source de vérité : `GameState`). */
  get score(): number {
    return this.state.score;
  }

  /**
   * Réinitialise la séquence de combat pour une nouvelle partie (BM-13) :
   * joueur vivant, pas d'invincibilité, compteurs à zéro. Les vies et le
   * score sont gérés dans `GameState` (réinitialisés par l'appelant).
   */
  reset(): void {
    this.phase = 'alive';
    this.phaseTimer = 0;
    this.invincibleRemaining = 0;
  }

  /** Avance la séquence de mort/respawn et détecte les dégâts sur le joueur. */
  update(dt: number): void {
    switch (this.phase) {
      case 'dying':
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          if (this.state.lives > 0) {
            this.phase = 'waiting-respawn';
            this.phaseTimer = RESPAWN_DELAY;
          } else {
            // Plus aucune vie : fin de partie (hook BM-13), le jeu se fige.
            this.phase = 'dead';
            bus.emit('game:over', { score: this.state.score });
          }
        }
        break;

      case 'waiting-respawn':
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) this.respawn();
        break;

      case 'alive':
        if (this.invincibleRemaining > 0) {
          this.invincibleRemaining = Math.max(0, this.invincibleRemaining - dt);
        }
        this.checkPlayerDamage();
        break;

      case 'dead':
        // État terminal : rien à faire (le jeu est figé de toute façon).
        break;
    }
  }

  /** Ennemi tué par une bombe : +score, puis `score:changed` sur le bus. */
  onEnemyKilled(): void {
    this.state.score += ENEMY_KILL_SCORE;
    bus.emit('score:changed', { score: this.state.score });
  }

  /** Le joueur est-il touché cette frame ? Explosion active ou contact ennemi. */
  private checkPlayerDamage(): void {
    if (this.isInvincible) return;
    const tile = this.player.tilePos;
    if (this.explosions.isTileDamaged(tile.x, tile.y)) {
      this.killPlayer();
      return;
    }
    // Contact ennemi : un ennemi peut entrer sur la tuile du joueur (sa tuile
    // ancrée bloque le joueur, pas l'inverse) — toucher = mort.
    for (const enemy of this.enemies.activeEnemies) {
      const enemyTile = enemy.tilePos;
      if (enemyTile.x === tile.x && enemyTile.y === tile.y) {
        this.killPlayer();
        return;
      }
    }
  }

  /** Le joueur meurt : animation de mort, `lives--`, événement `player:died`. */
  private killPlayer(): void {
    const tile = this.player.tilePos;
    this.state.lives -= 1;
    this.phase = 'dying';
    this.phaseTimer = DEATH_ANIMATION_DURATION;
    bus.emit('player:died', { x: tile.x, y: tile.y });
  }

  /** Respawn au point de départ, avec fenêtre d'invincibilité. */
  private respawn(): void {
    this.player.respawnAt(PLAYER_SPAWN_X, PLAYER_SPAWN_Y);
    this.invincibleRemaining = INVINCIBILITY_DURATION;
    this.phase = 'alive';
  }
}
