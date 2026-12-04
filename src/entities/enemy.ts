import { Entity } from './entity';
import type { GridPosition } from './entity';
import type { MapSystem } from '../systems/map';
import type { Direction } from '../game/input';
import type { EnemyType } from '../levels/level';
import { ENEMY_SPEED } from '../game/config';

/**
 * Marge d'arrivée sur la tuile cible : une accumulation de `dt` en flottant peut
 * donner 0.9999999999 au lieu de 1 et retarder l'arrivée d'une frame entière
 * (même raison que pour le joueur).
 */
const PROGRESS_EPSILON = 1e-6;

/** Les 4 directions de déplacement (haut, bas, gauche, droite). */
const DIRECTIONS: readonly Direction[] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
];

/**
 * Fournit la liste des tuiles bloquées par des entités (bombes, autres ennemis).
 * Gardée hors de l'ennemi pour que sa logique de grille reste pure.
 */
export type EnemyBlockedProvider = (x: number, y: number) => boolean;

let nextEnemyId = 1;

/**
 * Ennemi de base — déplacement en grille avec interpolation, plus lent que le
 * joueur (`ENEMY_SPEED`), et IA de patrouille : avance tout droit dans sa
 * direction, tourne aléatoirement aux intersections (plusieurs cases libres)
 * ou quand sa direction est bloquée.
 *
 * Classe de base réutilisable par les autres types d'ennemis (BM-09 et
 * suivants) : le déplacement en grille est hérité, l'IA se surcharge via
 * `decideDirection`, la vitesse via le getter `speed`. Le rendu est fait par
 * la couche `src/render/` à partir de cet état.
 */
export class Enemy extends Entity {
  /** Identifiant unique — sert au rendu pour suivre le mesh d'une frame à l'autre. */
  readonly id: number;
  /** Type d'IA de l'ennemi (déclaré dans les données du niveau, BM-08/BM-09). */
  readonly type: EnemyType = 'PATROL';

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
  /** Direction de patrouille en cours (dernière direction choisie). */
  protected direction: Direction | null = null;

  constructor(
    spawnX: number,
    spawnY: number,
    protected readonly map: MapSystem,
    protected readonly entityBlocked: EnemyBlockedProvider | null = null,
    /** Générateur aléatoire [0..1) — injectable pour des tests déterministes. */
    private readonly random: () => number = Math.random,
  ) {
    super({ x: spawnX, y: spawnY });
    this.id = nextEnemyId++;
    this.fromX = spawnX;
    this.fromY = spawnY;
    this.toX = spawnX;
    this.toY = spawnY;
  }

  /** Tuile de la grille où se trouve l'ennemi (coordonnées entières). */
  get tilePos(): GridPosition {
    return { x: Math.round(this.position.x), y: Math.round(this.position.y) };
  }

  /** `true` quand l'ennemi est immobile sur une tuile. */
  get isSettled(): boolean {
    return !this.moving;
  }

  /**
   * Tuile « ancrée » de l'ennemi : celle qu'il occupe pour les collisions —
   * la tuile cible pendant le déplacement, sa propre tuile au repos. Les autres
   * entités (joueur, bombes, ennemis) sont bloquées dessus.
   */
  get anchorTile(): GridPosition {
    return { x: this.toX, y: this.toY };
  }

  /** Vitesse en tuiles par seconde — surchargée par les ennemis plus rapides (BM-09). */
  protected get speed(): number {
    return ENEMY_SPEED;
  }

  /** Fait avancer l'ennemi de `dt` secondes. */
  update(dt: number): void {
    // Au repos : choisir la direction du prochain déplacement (patrouille) et
    // le lancer si la case cible est libre.
    if (!this.moving) this.decideDirection();

    // Avancer le déplacement en cours. À l'arrivée, l'ennemi se pose sur la
    // tuile cible ; le pas suivant démarre dès la frame suivante (déplacement
    // continu, comme le joueur).
    if (this.moving) {
      this.progress += dt * this.speed;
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
   * IA de patrouille : continue tout droit quand la direction actuelle est
   * libre et qu'il n'y a pas d'intersection ; aux intersections (plusieurs
   * cases libres) ou quand sa direction est bloquée, choisit une direction au
   * hasard parmi les cases accessibles. Sans issue, il reste immobile.
   * À surcharger par les types d'ennemis plus intelligents (BM-09).
   */
  protected decideDirection(): void {
    const free = DIRECTIONS.filter((d) => this.canEnter(this.toX + d.x, this.toY + d.y));
    if (free.length === 0) return; // impasse : l'ennemi reste immobile

    const current = this.direction;
    const canGoStraight =
      current !== null && free.some((d) => d.x === current.x && d.y === current.y);
    if (canGoStraight && free.length === 1) {
      // Couloir : continue tout droit.
      this.startMove(current);
      return;
    }

    // Bloqué ou intersection : direction aléatoire parmi les cases libres.
    const next = free[Math.floor(this.random() * free.length)];
    this.direction = next;
    this.startMove(next);
  }

  /** La case (x, y) est-elle accessible ? (hors limites / mur / entité → non) */
  protected canEnter(x: number, y: number): boolean {
    return !this.map.isBlockedAt(x, y) && !this.entityBlocked?.(x, y);
  }

  /** Lance un déplacement vers la tuile dans `direction` (à appeler au repos). */
  protected startMove(direction: Direction): void {
    this.fromX = this.toX;
    this.fromY = this.toY;
    this.toX += direction.x;
    this.toY += direction.y;
    this.progress = 0;
    this.moving = true;
  }
}
