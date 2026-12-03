import type { EnemySpawn, LevelData, TileType } from '../levels/level';

// Ré-exportés ici : `src/systems/map.ts` est le point d'entrée de l'API grille
// pour les autres systèmes (mouvement, bombes…).
export type { EnemySpawn, LevelData, TileType };

const TILE_TYPES: readonly TileType[] = ['EMPTY', 'DESTRUCTIBLE', 'INDESTRUCTIBLE', 'DOOR', 'KEY_BLOCK'];

/**
 * Valide et convertit un niveau JSON (chargé par Vite en `string[][]`)
 * en `LevelData` typée. Lève une erreur si le format est incohérent.
 */
export function parseLevel(
  raw: { width: number; height: number; tiles: string[][]; enemies?: readonly EnemySpawn[] },
): LevelData {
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

  const data: LevelData = { width: raw.width, height: raw.height, tiles };

  // Positions des ennemis : coordonnées entières dans la grille, sur une tuile
  // vide (un ennemi ne naît pas dans un mur), et sans doublon.
  if (raw.enemies !== undefined) {
    const seen = new Set<string>();
    data.enemies = raw.enemies.map((spawn, index) => {
      const { x, y } = spawn;
      if (!Number.isInteger(x) || !Number.isInteger(y)) {
        throw new Error(`Niveau invalide : ennemi ${index} a des coordonnées non entières (${x}, ${y})`);
      }
      if (x < 0 || y < 0 || x >= raw.width || y >= raw.height) {
        throw new Error(`Niveau invalide : ennemi ${index} hors limites en (${x}, ${y})`);
      }
      if (tiles[y][x] !== 'EMPTY') {
        throw new Error(`Niveau invalide : ennemi ${index} sur une tuile non vide en (${x}, ${y})`);
      }
      const key = `${x},${y}`;
      if (seen.has(key)) {
        throw new Error(`Niveau invalide : deux ennemis sur la même tuile en (${x}, ${y})`);
      }
      seen.add(key);
      return { x, y };
    });
  }

  return data;
}

/**
 * Système de carte — logique pure TypeScript (testable, sans Three.js).
 * Expose l'API grille aux autres systèmes : `tileAt` / `isBlockedAt` /
 * `isDestructibleAt`.
 */
export class MapSystem {
  readonly width: number;
  readonly height: number;
  private readonly grid: TileType[][];

  constructor(data: LevelData) {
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
