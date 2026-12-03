import { Item } from '../entities/item';
import type { ItemType } from '../entities/item';
import { bus } from '../game/events';
import type { TileType } from './map';

/** Chance de drop d'un power-up quand un bloc DESTRUCTIBLE est détruit (25%). */
const DROP_CHANCE = 0.25;

/**
 * Power-ups qui peuvent tomber d'un bloc DESTRUCTIBLE, avec leur poids relatif
 * dans le tirage pondéré. La clé ne tombe jamais ici : elle vient du KEY_BLOCK.
 */
const POWERUP_WEIGHTS: ReadonlyArray<{ type: ItemType; weight: number }> = [
  { type: 'BOMB_PLUS', weight: 1 },
  { type: 'RANGE_PLUS', weight: 1 },
  { type: 'SPEED', weight: 1 },
];

/** Tire un type de power-up au hasard, pondéré par `POWERUP_WEIGHTS`. */
function rollPowerup(random: () => number): ItemType {
  const total = POWERUP_WEIGHTS.reduce((sum, w) => sum + w.weight, 0);
  let r = random() * total;
  for (const { type, weight } of POWERUP_WEIGHTS) {
    r -= weight;
    if (r < 0) return type;
  }
  // Garde-fou : arrondi en fin de liste si `random()` renvoie exactement 1.
  return POWERUP_WEIGHTS[POWERUP_WEIGHTS.length - 1].type;
}

/**
 * Système d'items au sol — logique pure TypeScript (testable, sans Three.js).
 *
 * Branché sur `tile:destroyed` (émis par `ExplosionSystem`, BM-05) : quand un
 * bloc est détruit, décide du drop — 25% de chance pour un power-up
 * (`BOMB_PLUS` / `RANGE_PLUS` / `SPEED`, tirage pondéré) sur un DESTRUCTIBLE,
 * et TOUJOURS la clé sur un KEY_BLOCK. Les items posés restent accessibles via
 * `itemAt` / `pickup` pour le système de ramassage (BM-07).
 */
export class ItemSystem {
  private readonly items = new Set<Item>();

  constructor(private readonly random: () => number = Math.random) {
    bus.on('tile:destroyed', ({ x, y, type }) => this.onTileDestroyed(x, y, type));
  }

  /** Items au sol (copie lecture seule, pour le rendu). */
  get activeItems(): readonly Item[] {
    return [...this.items];
  }

  /** Retire tous les items au sol (chargement d'un nouveau niveau, BM-12). */
  clear(): void {
    this.items.clear();
  }

  /** L'item posé sur la tuile (x, y), ou `null` s'il n'y en a pas. */
  itemAt(x: number, y: number): Item | null {
    for (const item of this.items) {
      if (item.x === x && item.y === y) return item;
    }
    return null;
  }

  /**
   * Ramasse l'item posé sur la tuile (x, y) — appelé par le système de
   * ramassage (BM-07). Retourne l'item retiré, ou `null` s'il n'y en a pas.
   */
  pickup(x: number, y: number): Item | null {
    const item = this.itemAt(x, y);
    if (item === null) return null;
    this.items.delete(item);
    return item;
  }

  /** Décide du drop d'une tuile détruite et pose l'item éventuel. */
  private onTileDestroyed(x: number, y: number, type: TileType): void {
    if (type === 'KEY_BLOCK') {
      // Le bloc clé drop TOUJOURS la clé.
      this.spawnItem(x, y, 'KEY');
    } else if (type === 'DESTRUCTIBLE' && this.random() < DROP_CHANCE) {
      this.spawnItem(x, y, rollPowerup(this.random));
    }
  }

  /** Pose un item sur la tuile (aucun si une autre y est déjà). */
  private spawnItem(x: number, y: number, type: ItemType): void {
    if (this.itemAt(x, y) !== null) return;
    this.items.add(new Item(x, y, type));
  }
}
