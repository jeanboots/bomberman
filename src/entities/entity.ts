/** Position en coordonnées de grille (flottantes pour l'interpolation). */
export interface GridPosition {
  /** Colonne, 0 = gauche. */
  x: number;
  /** Ligne, 0 = haut. */
  y: number;
}

/**
 * Classe de base des entités du jeu (TS pur — aucun rendu ici).
 * Le rendu est fait par la couche `src/render/` à partir de cet état.
 */
export abstract class Entity {
  constructor(protected position: GridPosition) {}

  get x(): number {
    return this.position.x;
  }

  get y(): number {
    return this.position.y;
  }

  /** Met à jour l'entité sur `dt` secondes. */
  abstract update(dt: number): void;
}
