import type { EnemySpawn, EnemyType, LevelData, TileType } from '../levels/level';

// Ré-exportés ici : `src/systems/map.ts` est le point d'entrée de l'API grille
// pour les autres systèmes (mouvement, bombes…).
export type { EnemySpawn, EnemyType, LevelData, TileType };

const TILE_TYPES: readonly TileType[] = ['EMPTY', 'DESTRUCTIBLE', 'INDESTRUCTIBLE', 'DOOR', 'KEY_BLOCK'];
const ENEMY_TYPES: readonly EnemyType[] = ['PATROL', 'CHASER'];

/** Format brut d'un spawn d'ennemi tel que chargé depuis le JSON. */
interface RawEnemySpawn {
  type: string;
  x: number;
  y: number;
}

/**
 * Valide et convertit un niveau JSON (chargé par Vite en `string[][]`)
 * en `LevelData` typée. Lève une erreur si le format est incohérent :
 * dimensions de la grille, types de tuiles, spawns d'ennemis (type connu,
 * position sur une tuile EMPTY et unique).
 */
export function parseLevel(raw: {
  width: number;
  height: number;
  tiles: string[][];
  enemies?: readonly RawEnemySpawn[];
}): LevelData {
  if (!Array.isArray(raw.tiles) || raw.tiles.length !== raw.height) {
    throw new Error(`Niveau invalide : ${raw.tiles?.length ?? 0} lignes pour une hauteur de ${raw.height}`);
  }
  const tiles = raw.tiles.map((row, y) => {
    if (row.length !== raw.width) {
      throw new Error(`Niveau invalide : ligne ${y} a ${row.length} tuiles pour une largeur de ${raw.width}`);
    }
    return row.map((tile, x) => {
      if (!TILE_TYPES.includes(tile as TileType)) {
        throw new Error(`Niveau invalide : tuile inconnue « ${tile} » en (${x}, ${y})`);
      }
      return tile as TileType;
    });
  });

  // Spawns d'ennemis (BM-12) : le JSON peut omettre `enemies` (niveau sans ennemi).
  const enemies = (raw.enemies ?? []).map((spawn, i) => {
    if (!ENEMY_TYPES.includes(spawn.type as EnemyType)) {
      throw new Error(`Niveau invalide : type d'ennemi inconnu « ${spawn.type} » (spawn ${i})`);
    }
    const { x, y } = spawn;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= raw.width || y >= raw.height) {
      throw new Error(`Niveau invalide : position hors limites (${x}, ${y}) pour l'ennemi ${i}`);
    }
    if (tiles[y][x] !== 'EMPTY') {
      throw new Error(`Niveau invalide : l'ennemi ${i} spawn sur une tuile non libre en (${x}, ${y})`);
    }
    return { type: spawn.type as EnemyType, x, y };
  });
  const occupied = new Set(enemies.map((e) => `${e.x},${e.y}`));
  if (occupied.size !== enemies.length) {
    throw new Error('Niveau invalide : deux ennemis spawnent sur la même tuile');
  }

  return { width: raw.width, height: raw.height, tiles, enemies };
}

/**
 * Système de carte — logique pure TypeScript (testable, sans Three.js).
 * Expose l'API grille aux autres systèmes : `tileAt` / `isBlockedAt` /
 * `isDestructibleAt`.
 */
export class MapSystem {
  // `!` : initialisés par `load()` appelé depuis le constructeur (et à chaque
  // changement de niveau, BM-12).
  width!: number;
  height!: number;
  private grid!: TileType[][];

  constructor(data: LevelData) {
    this.load(data);
  }

  /** Charge un nouveau niveau : remplace la grille et les dimensions (BM-12). */
  load(data: LevelData): void {
    this.width = data.width;
    this.height = data.height;
    // Copie défensive : le système ne doit pas muter les données du niveau.
    this.grid = data.tiles.map((row) => [...row]);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** Tuile en (x, y), ou `null` hors limites. */
  tileAt(x: number, y: number): TileType | null {
    if (!this.inBounds(x, y)) return null;
    return this.grid[y][x];
  }

  /** Bloqué = hors limites, ou tout sauf EMPTY (un DESTRUCTIBLE bloque tant qu'il n'est pas détruit). */
  isBlockedAt(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return true;
    return this.grid[y][x] !== 'EMPTY';
  }

  /** Bloc destructible par une explosion : brique DESTRUCTIBLE ou bloc KEY_BLOCK. */
  isDestructibleAt(x: number, y: number): boolean {
    const tile = this.tileAt(x, y);
    return tile === 'DESTRUCTIBLE' || tile === 'KEY_BLOCK';
  }

  /** Détruit un bloc destructible (DESTRUCTIBLE ou KEY_BLOCK) → EMPTY. */
  destroyAt(x: number, y: number): boolean {
    if (!this.isDestructibleAt(x, y)) return false;
    this.grid[y][x] = 'EMPTY';
    return true;
  }

  /** Ouvre la porte de sortie : la tuile DOOR devient traversable (EMPTY). */
  openDoorAt(x: number, y: number): boolean {
    if (this.tileAt(x, y) !== 'DOOR') return false;
    this.grid[y][x] = 'EMPTY';
    return true;
  }
}
