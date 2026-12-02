/** Types de tuiles d'un niveau (valeurs telles qu'écrites dans le JSON). */
export type TileType = 'EMPTY' | 'DESTRUCTIBLE' | 'INDESTRUCTIBLE' | 'DOOR' | 'KEY_BLOCK';

/**
 * Données d'un niveau au format JSON : `{ width, height, tiles }`.
 * Les fichiers de niveaux vivent dans ce dossier (ex. `level1.json`).
 */
export interface LevelData {
  /** Nombre de colonnes. */
  width: number;
  /** Nombre de lignes. */
  height: number;
  /** Grille de tuiles, ligne 0 en haut (row-major). */
  tiles: TileType[][];
}
