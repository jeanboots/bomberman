/** Types de tuiles d'un niveau (valeurs telles qu'écrites dans le JSON). */
export type TileType = 'EMPTY' | 'DESTRUCTIBLE' | 'INDESTRUCTIBLE' | 'DOOR' | 'KEY_BLOCK';

/**
 * Types d'ennemis déclarés dans les données de niveau (BM-08 : Patrol ;
 * BM-10 : Chaser).
 */
export type EnemyType = 'PATROL' | 'CHASER';

/** Spawn d'ennemi déclaré dans le JSON du niveau. */
export interface EnemySpawn {
  /** Type d'ennemi (détermine l'IA, BM-08/BM-10). */
  type: EnemyType;
  /** Colonne de spawn (doit être une tuile EMPTY). */
  x: number;
  /** Ligne de spawn (doit être une tuile EMPTY). */
  y: number;
}

/**
 * Données d'un niveau au format JSON : `{ width, height, tiles, enemies? }`.
 * Les fichiers de niveaux vivent dans ce dossier (ex. `level1.json`).
 */
export interface LevelData {
  /** Nombre de colonnes. */
  width: number;
  /** Nombre de lignes. */
  height: number;
  /** Grille de tuiles, ligne 0 en haut (row-major). */
  tiles: TileType[][];
  /** Spawns d'ennemis du niveau (absent = niveau sans ennemi). */
  enemies?: EnemySpawn[];
}
