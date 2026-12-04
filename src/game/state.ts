import { PLAYER_LIVES } from './config';

/**
 * État du jeu en TS pur — indépendant de toute couche de rendu,
 * donc testable unitairement sans navigateur ni Three.js.
 * La phase du jeu (menu / playing / paused / …) est gérée par la machine à
 * états `GameStateMachine` (BM-13), pas ici.
 */
export interface GameState {
  /** Temps de jeu écoulé, en secondes. */
  elapsedTime: number;
  /** Vies restantes du joueur (BM-10) — gérées par `CombatSystem`. */
  lives: number;
  /** Score courant (BM-10) — géré par `CombatSystem`. */
  score: number;
}

export function createInitialState(): GameState {
  return {
    elapsedTime: 0,
    lives: PLAYER_LIVES,
    score: 0,
  };
}

/**
 * Fait avancer l'état de `dt` secondes (mutation in place). N'est appelé que
 * pendant la phase `playing` (BM-13) : le temps de jeu est gelé au menu, en
 * pause et en fin de partie.
 */
export function updateState(state: GameState, dt: number): void {
  state.elapsedTime += dt;
}
