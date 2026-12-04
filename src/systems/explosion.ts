import { BOMB_RANGE, CHAIN_EXPLOSION_DELAY, EXPLOSION_DURATION } from '../game/config';
import { bus } from '../game/events';
import type { Direction } from '../game/input';
import type { BombSystem } from './bombs';
import type { MapSystem } from './map';

/** Les 4 directions de propagation (haut, bas, gauche, droite). */
const DIRECTIONS: readonly Direction[] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
];

/** Tuile de la zone de dégâts d'une explosion. */
export interface ExplosionTile {
  x: number;
  y: number;
  /** Distance en tuiles depuis le centre (0 = origine) — sert à l'animation d'extension du rendu. */
  distance: number;
}

/**
 * Une explosion active : sa zone de dégâts et son temps écoulé.
 * La zone reste active (les entités qui s'y trouvent y prennent des dégâts)
 * pendant toute la durée de vie ; le rendu s'appuie sur `elapsed` pour animer
 * l'extension directionnelle puis la disparition.
 */
export class Explosion {
  elapsed = 0;

  constructor(
    readonly x: number,
    readonly y: number,
    readonly tiles: readonly ExplosionTile[],
  ) {}

  /** `true` une fois la durée de vie écoulée — le système retire alors l'explosion. */
  get isExpired(): boolean {
    return this.elapsed >= EXPLOSION_DURATION;
  }

  update(dt: number): void {
    this.elapsed += dt;
  }
}

/** Réaction en chaîne en attente : bombe touchée qui détonera dans `timer` secondes. */
interface PendingChainExplosion {
  x: number;
  y: number;
  timer: number;
}

/**
 * Système d'explosions — logique pure TypeScript (testable, sans Three.js).
 *
 * Branché sur `bomb:exploded` (émis par `BombSystem`, BM-04) : à la détonation,
 * calcule la zone de dégâts (`BOMB_RANGE` tuiles par direction), détruit les
 * blocs DESTRUCTIBLE touchés et déclenche les réactions en chaîne — une bombe
 * touchée est retirée de `BombSystem` et détone à son tour après
 * `CHAIN_EXPLOSION_DELAY`.
 *
 * La zone de dégâts de chaque explosion active est enregistrée : les entités
 * (joueur, ennemis) qui s'y trouvent y prennent des dégâts via `isTileDamaged`
 * (leurs systèmes de vie arrivent avec BM-08 et suivants).
 */
export class ExplosionSystem {
  private readonly explosions = new Set<Explosion>();
  private readonly pendingChains: PendingChainExplosion[] = [];
  /** Portée courante (tuiles par direction) — augmentée par RANGE_PLUS (BM-07). */
  private range = BOMB_RANGE;

  constructor(
    private readonly map: MapSystem,
    private readonly bombs: BombSystem,
  ) {}

  /** Portée des explosions (tuiles par direction) — synchronisée par `PickupSystem` (BM-07). */
  setRange(n: number): void {
    this.range = Math.max(1, n);
  }

  /** Retire les explosions actives et réactions en chaîne (nouveau niveau, BM-12). */
  clear(): void {
    this.explosions.clear();
    this.pendingChains.length = 0;
  }

  /** Explosions actives (copie lecture seule, pour le rendu). */
  get activeExplosions(): readonly Explosion[] {
    return [...this.explosions];
  }

  /**
   * La tuile est-elle dans la zone de dégâts d'une explosion active ?
   * À appeler chaque frame par les entités (joueur/ennemis) pour y prendre des dégâts.
   */
  isTileDamaged(x: number, y: number): boolean {
    for (const explosion of this.explosions) {
      for (const tile of explosion.tiles) {
        if (tile.x === x && tile.y === y) return true;
      }
    }
    return false;
  }

  /**
   * Détonne une explosion en (x, y). La flamme se propage dans les 4 directions
   * jusqu'à `BOMB_RANGE` tuiles : elle s'arrête sur un INDESTRUCTIBLE (et sur
   * DOOR), détruit un DESTRUCTIBLE ou un KEY_BLOCK puis s'arrête, et déclenche
   * la réaction en chaîne d'une bombe touchée. Émet `explosion:start`.
   */
  explode(x: number, y: number): void {
    const tiles: ExplosionTile[] = [{ x, y, distance: 0 }];

    for (const direction of DIRECTIONS) {
      for (let distance = 1; distance <= this.range; distance++) {
        const tx = x + direction.x * distance;
        const ty = y + direction.y * distance;
        if (!this.map.inBounds(tx, ty)) break; // bord de la grille

        const tile = this.map.tileAt(tx, ty);
        if (tile === 'DESTRUCTIBLE' || tile === 'KEY_BLOCK') {
          // Détruit le bloc puis s'arrête. Le type est transmis : `ItemSystem`
          // (BM-06) en déduit le drop (power-up aléatoire ou clé).
          this.map.destroyAt(tx, ty);
          bus.emit('tile:destroyed', { x: tx, y: ty, type: tile });
          tiles.push({ x: tx, y: ty, distance });
          break;
        }
        if (tile !== 'EMPTY') break; // INDESTRUCTIBLE / DOOR : s'arrête

        // Tuile libre : une bombe posée dessus détone en réaction en chaîne,
        // et la flamme s'arrête sur elle.
        if (this.bombs.hasBombAt(tx, ty)) {
          this.scheduleChainExplosion(tx, ty);
          tiles.push({ x: tx, y: ty, distance });
          break;
        }
        tiles.push({ x: tx, y: ty, distance });
      }
    }

    this.explosions.add(new Explosion(x, y, tiles));
    bus.emit('explosion:start', { x, y });
  }

  /** Avance les réactions en chaîne et retire les explosions expirées. */
  update(dt: number): void {
    for (const chain of [...this.pendingChains]) {
      chain.timer -= dt;
      if (chain.timer <= 0) {
        this.pendingChains.splice(this.pendingChains.indexOf(chain), 1);
        this.explode(chain.x, chain.y);
      }
    }

    for (const explosion of [...this.explosions]) {
      explosion.update(dt);
      if (explosion.isExpired) this.explosions.delete(explosion);
    }
  }

  /** Retire la bombe touchée et programme sa détonation dans `CHAIN_EXPLOSION_DELAY`. */
  private scheduleChainExplosion(x: number, y: number): void {
    this.bombs.removeBomb(x, y);
    this.pendingChains.push({ x, y, timer: CHAIN_EXPLOSION_DELAY });
  }
}
