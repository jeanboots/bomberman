import { GRID_HEIGHT, GRID_WIDTH } from '../game/config';

/** Types de cellules d'une carte. */
export type CellType = 'empty' | 'wall' | 'brick';

/** Données d'un niveau — BM-02 chargera les vraies cartes en JSON. */
export interface LevelData {
  name: string;
  width: number;
  height: number;
  /** Grille de cellules, ligne 0 en haut (row-major). */
  cells: CellType[][];
}

/** Niveau vide par défaut (squelette — rempli par les tickets suivants). */
export function createEmptyLevel(): LevelData {
  const cells: CellType[][] = [];
  for (let y = 0; y < GRID_HEIGHT; y++) {
    cells.push(new Array<CellType>(GRID_WIDTH).fill('empty'));
  }
  return {
    name: 'level-1',
    width: GRID_WIDTH,
    height: GRID_HEIGHT,
    cells,
  };
}
