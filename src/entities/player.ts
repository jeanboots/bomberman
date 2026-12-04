import { Entity } from './entity';
import type { GridPosition } from './entity';
import type { MapSystem } from '../systems/map';
import type { Direction } from '../game/input';
import { BOMB_RANGE, INITIAL_MAX_BOMBS, PLAYER_SPEED, SPEED_BOOST_DURATION, SPEED_BOOST_FACTOR } from '../game/config';

/** Statistiques du joueur modifiées par les power-ups (BM-07). */
export interface PlayerStats {
  /** Nombre de bombes actives autorisées. */
  maxBombs: number;
  /** Portée d'une explosion : tuiles parcourues par direction. */
  range: number;
  /** Vitesse actuelle en tuiles/seconde (boostée temporairement par SPEED). */
  speed: number;
}

/** Statistiques de départ — restaurées à chaque nouveau niveau (règle originale). */
export function createInitialStats(): PlayerStats {
  return { maxBombs: INITIAL_MAX_BOMBS, range: BOMB_RANGE, speed: PLAYER_SPEED };
}

/**
 * Marge d'arrivée sur la tuile cible : une accumulation de `dt` en flottant peut
 * donner 0.9999999999 au lieu de 1 et retarder l'arrivée d'une frame entière.
 */
const PROGRESS_EPSILON = 1e-6;

/**
 * Fournit la liste des tuiles bloquées par des entités (bombes, ennemis — les
 * items au sol ne bloquent PAS le déplacement, BM-06).
 * Gardée hors de MapSystem pour que la carte reste pure : les entités s'ajoutent
 * sans toucher à la logique de grille.
 */
export type EntityBlockedProvider = (x: number, y: number) => boolean;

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
  /** Dernière direction regardée (dernière touche pressée). */
  private currentFacing: Direction | null = null;
  /** Statistiques modifiables par les power-ups (BM-07) : source de vérité des effets. */
  stats: PlayerStats;
  /** Temps restant du boost SPEED en secondes (`0` = pas de boost actif). */
  private speedBoostRemaining = 0;

  constructor(
    spawnX: number,
    spawnY: number,
    private readonly map: MapSystem,
    private readonly entityBlocked: EntityBlockedProvider | null = null,
  ) {
    super({ x: spawnX, y: spawnY });
    this.fromX = spawnX;
    this.fromY = spawnY;
    this.toX = spawnX;
    this.toY = spawnY;
    this.stats = createInitialStats();
  }

  /**
   * Applique le power-up SPEED : vitesse x`SPEED_BOOST_FACTOR` pendant
   * `SPEED_BOOST_DURATION` secondes (un second ramassage renouvelle la durée).
   */
  applySpeedBoost(): void {
    this.stats.speed = PLAYER_SPEED * SPEED_BOOST_FACTOR;
    this.speedBoostRemaining = SPEED_BOOST_DURATION;
  }

  /** Restaure les stats de départ — à appeler au chargement d'un nouveau niveau. */
  resetStats(): void {
    this.stats = createInitialStats();
    this.speedBoostRemaining = 0;
  }

  /** Dernière direction regardée, ou `null` si le joueur n'a jamais bougé. */
  get facing(): Direction | null {
    return this.currentFacing;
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
    // Le boost SPEED expire après `SPEED_BOOST_DURATION` : la vitesse revient
    // alors à la valeur de base (BM-07).
    if (this.speedBoostRemaining > 0) {
      this.speedBoostRemaining -= dt;
      if (this.speedBoostRemaining <= 0) {
        this.speedBoostRemaining = 0;
        this.stats.speed = PLAYER_SPEED;
      }
    }

    // La direction regardée est mise à jour même si le déplacement est bloqué :
    // le joueur « regarde » la dernière touche pressée (sert au placement de bombe).
    if (direction !== null) this.currentFacing = direction;

    // Au repos : lancer un nouveau déplacement si la case visée est libre
    // (hors limites, INDESTRUCTIBLE ou DESTRUCTIBLE → bloqué par la carte ;
    // bombe ou autre entité posée dessus → bloqué par `entityBlocked`).
    if (!this.moving && direction !== null) {
      const nextX = this.toX + direction.x;
      const nextY = this.toY + direction.y;
      if (!this.map.isBlockedAt(nextX, nextY) && !this.entityBlocked?.(nextX, nextY)) {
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
      this.progress += dt * this.stats.speed;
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

  /**
   * Téléporte le joueur sur la tuile (x, y) et l'y pose immobile — respawn
   * après mort (BM-10) et chargement d'un nouveau niveau (BM-12). Les stats ne
   * sont pas touchées (gérées séparément par `PickupSystem.reset`).
   */
  respawnAt(x: number, y: number): void {
    this.fromX = x;
    this.fromY = y;
    this.toX = x;
    this.toY = y;
    this.progress = 0;
    this.moving = false;
    this.position.x = x;
    this.position.y = y;
  }

  /**
   * Interrompt le déplacement en cours et pose le joueur sur sa tuile cible.
   * Sert au démarrage de la visée de bombe (BM-19) : pendant le maintien
   * d'Espace le joueur est gelé, il doit donc être sur une tuile stable pour
   * que le placement soit non ambigu.
   */
  settle(): void {
    if (!this.moving) return;
    this.fromX = this.toX;
    this.fromY = this.toY;
    this.progress = 0;
    this.moving = false;
    // `position` est normalement recalculée dans `update`, qui est sauté pendant la visée.
    this.position.x = this.toX;
    this.position.y = this.toY;
  }
}
