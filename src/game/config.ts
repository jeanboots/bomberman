/** Dimensions de la grille du Bomberman classique (colonnes x lignes). */
export const GRID_WIDTH = 12;
export const GRID_HEIGHT = 10;

/** Taille d'une cellule en unités monde (Three.js). */
export const CELL_SIZE = 1;

/** Delta time maximal par frame (secondes) — évite les sauts après un onglet inactif. */
export const MAX_DELTA_TIME = 0.1;

/** Vitesse du joueur en tuiles par seconde (~4 tiles/s, comme l'original). */
export const PLAYER_SPEED = 4;

/** Tuile de départ du joueur : coin bas-gauche, comme dans le Bomberman original. */
export const PLAYER_SPAWN_X = 1;
export const PLAYER_SPAWN_Y = GRID_HEIGHT - 2;
