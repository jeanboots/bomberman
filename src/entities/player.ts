import { Entity } from './entity';
import type { GridPosition } from './entity';
import type { MapSystem } from '../systems/map';
import type { Direction } from '../game/input';
import { PLAYER_SPEED } from '../game/config';

/**
 * Marge d'arrivée sur la tuile cible : une accumulation de `dt` en flottant peut
 * donner 0.9999999999 au lieu de 1 et retarder l'arrivée d'une frame entière.
 */
const PROGRESS_EPSILON = 1e-6;

/**
 * Joueur : déplacement en grille avec interpolation entre les centres de tuiles.
 *
 * Le joueur est soit immobile sur une tuile, soit en train de traverser la case
 * suivante dans une direction ; `position` (héritée) contient à tout instant la
 * position interpolée en coordonnées de grille flottantes, que la couche de
 * rendu convertit en position monde via `tileWorldPosition`.
 */
export class Player extends Entity {
  /** Tuile de départ du déplacement en cours (coordonnées entières). */
  private fromX: number;
  private fromY: number;
  /** Tuile cible du déplacement en cours (coordonnées entières). */
  private toX: number;
  private toY: number;
  /** Avancement du déplacement en cours, de 0 à 1. */
  private progress = 0;
  /** `true` pendant la traversée d'une tuile. */
  private moving = false;

  constructor(spawnX: number, spawnY: number, private readonly map: MapSystem) {
    super({ x: spawnX, y: spawnY });
    this.fromX = spawnX;
    this.fromY = spawnY;
    this.toX = spawnX;
    this.toY = spawnY;
  }

  /** Tuile de la grille où se trouve le joueur (coordonnées entières). */
  get tilePos(): GridPosition {
    return { x: Math.round(this.position.x), y: Math.round(this.position.y) };
  }

  /** `true` quand le joueur est immobile sur une tuile. */
  get isSettled(): boolean {
    return !this.moving;
  }

  /**
   * Fait avancer le joueur de `dt` secondes. `direction` (touche maintenue)
   * lance un déplacement si la case cible est libre ; sans direction, le
   * déplacement en cours se termine simplement.
   */
  update(dt: number, direction: Direction | null = null): void {
    // Au repos : lancer un nouveau déplacement si la case visée est libre
    // (hors limites, INDESTRUCTIBLE ou DESTRUCTIBLE → bloqué).
    if (!this.moving && direction !== null) {
      const nextX = this.toX + direction.x;
      const nextY = this.toY + direction.y;
      if (!this.map.isBlockedAt(nextX, nextY)) {
        this.fromX = this.toX;
        this.fromY = this.toY;
        this.toX = nextX;
        this.toY = nextY;
        this.progress = 0;
        this.moving = true;
      }
    }

    // Avancer le déplacement en cours. À l'arrivée, le joueur se pose sur la
    // tuile cible ; le pas suivant démarre dès la frame suivante si la touche
    // est toujours maintenue (déplacement continu, sans temps mort).
    if (this.moving) {
      this.progress += dt * PLAYER_SPEED;
      if (this.progress >= 1 - PROGRESS_EPSILON) {
        this.fromX = this.toX;
        this.fromY = this.toY;
        this.progress = 0;
        this.moving = false;
      }
    }

    // Position interpolée entre les centres des deux tuiles.
    this.position.x = this.fromX + (this.toX - this.fromX) * this.progress;
    this.position.y = this.fromY + (this.toY - this.fromY) * this.progress;
  }
}
