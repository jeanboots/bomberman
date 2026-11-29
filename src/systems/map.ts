// Système de carte — logique pure TypeScript (testable, sans Three.js).
// Expose l'API grille aux autres systèmes : isBlockedAt / isDestructibleAt / tileAt.

export type TileType = "EMPTY" | "DESTRUCTIBLE" | "INDESTRUCTIBLE" | "DOOR" | "KEY_BLOCK";

export interface LevelData {
  width: number;
  height: number;
  tiles: TileType[][];
}

const TILE_TYPES: readonly TileType[] = ["EMPTY", "DESTRUCTIBLE", "INDESTRUCTIBLE", "DOOR", "KEY_BLOCK"];

// Valide et convertit un niveau JSON (chargé en `string[][]`) en LevelData typé.
export function parseLevel(raw: { width: number; height: number; tiles: string[][] }): LevelData {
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
  return { width: raw.width, height: raw.height, tiles };
}

export class MapSystem {
  readonly width: number;
  readonly height: number;
  private readonly grid: TileType[][];

  constructor(data: LevelData) {
    this.width = data.width;
    this.height = data.height;
    this.grid = data.tiles.map((row) => [...row]);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  tileAt(x: number, y: number): TileType | null {
    if (!this.inBounds(x, y)) return null;
    return this.grid[y][x];
  }

  // Bloqué = tout sauf EMPTY (DESTRUCTIBLE bloque tant qu'il n'est pas détruit).
  isBlockedAt(x: number, y: number): boolean {
    const tile = this.tileAt(x, y);
    return tile !== null && tile !== "EMPTY";
  }

  isDestructibleAt(x: number, y: number): boolean {
    return this.tileAt(x, y) === "DESTRUCTIBLE";
  }

  // Détruit un bloc destructible → EMPTY (appelé par le système d'explosions).
  destroyAt(x: number, y: number): boolean {
    if (!this.isDestructibleAt(x, y)) return false;
    this.grid[y][x] = "EMPTY";
    return true;
  }
}
