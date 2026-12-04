/** Dimensions de la grille du Bomberman classique (colonnes x lignes). */
export const GRID_WIDTH = 12;
export const GRID_HEIGHT = 10;

/** Taille d'une cellule en unités monde (Three.js). */
export const CELL_SIZE = 1;

/** Delta time maximal par frame (secondes) — évite les sauts après un onglet inactif. */
export const MAX_DELTA_TIME = 0.1;

/** Vitesse du joueur en tuiles par seconde (~4 tiles/s, comme l'original). */
export const PLAYER_SPEED = 4;

/** Vitesse des ennemis en tuiles par seconde (~2.5 tiles/s, plus lent que le joueur). */
export const ENEMY_SPEED = 2.5;

/** Vitesse du Chaser en tuiles par seconde (BM-09) : légèrement inférieure à la vitesse de base du joueur — rattrapable mais fuyable. */
export const CHASER_SPEED = 3.5;

/** Intervalle de recalcul du pathfinding du Chaser, en secondes (BM-09). */
export const CHASER_PATH_RECALC_INTERVAL = 0.5;

/** Tuile de départ du joueur : coin bas-gauche, comme dans le Bomberman original. */
export const PLAYER_SPAWN_X = 1;
export const PLAYER_SPAWN_Y = GRID_HEIGHT - 2;

/** Délai de détonation d'une bombe (secondes). */
export const BOMB_FUSE = 2;

/** Nombre de bombes actives autorisées au départ (augmenté par BOMB_PLUS, BM-07). */
export const INITIAL_MAX_BOMBS = 1;

/** Portée d'une explosion : tuiles parcourues par direction (2 au départ, augmentée par RANGE_PLUS, BM-07). */
export const BOMB_RANGE = 2;

/** Facteur de vitesse du power-up SPEED (x1.5, comme l'original). */
export const SPEED_BOOST_FACTOR = 1.5;

/** Durée du power-up SPEED (secondes) — la vitesse revient à la normale ensuite. */
export const SPEED_BOOST_DURATION = 10;

/** Durée de vie d'une explosion active (secondes) — zone de dégâts + rendu. */
export const EXPLOSION_DURATION = 0.6;

/** Délai avant qu'une bombe touchée par une explosion ne détonne à son tour (secondes). */
export const CHAIN_EXPLOSION_DELAY = 0.3;

/** Durée de l'animation d'ouverture de la porte, en secondes (BM-11). */
export const DOOR_OPEN_DURATION = 1;

/** Vies du joueur au départ (BM-10). */
export const PLAYER_LIVES = 3;

/** Durée de l'animation de mort du joueur, en secondes (BM-10). */
export const DEATH_ANIMATION_DURATION = 0.5;

/** Délai entre la mort et le respawn au point de départ, en secondes (BM-10). */
export const RESPAWN_DELAY = 1;

/** Durée de l'invincibilité après un respawn, en secondes — clignotement (BM-10). */
export const INVINCIBILITY_DURATION = 2;

/** Points gagnés en tuant un ennemi (BM-10). */
export const ENEMY_KILL_SCORE = 100;

/**
 * Durée d'une phase de fondu de transition (sortie OU entrée), en secondes (BM-12) :
 * la transition complète entre deux niveaux dure 2 × 0.25 = 0.5 s.
 */
export const LEVEL_FADE_DURATION = 0.25;
