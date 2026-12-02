import type { GameState } from '../game/state';

/**
 * Un système met à jour le monde du jeu chaque frame (TS pur).
 * Exemples à venir : collisions, bombes, IA des ennemis.
 */
export interface System {
  update(state: GameState, dt: number): void;
}
