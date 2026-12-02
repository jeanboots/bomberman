export type GameStatus = 'running' | 'paused';

/**
 * État du jeu en TS pur — indépendant de toute couche de rendu,
 * donc testable unitairement sans navigateur ni Three.js.
 */
export interface GameState {
  status: GameStatus;
  /** Temps de jeu écoulé, en secondes. */
  elapsedTime: number;
}

export function createInitialState(): GameState {
  return {
    status: 'running',
    elapsedTime: 0,
  };
}

/** Fait avancer l'état de `dt` secondes (mutation in place). */
export function updateState(state: GameState, dt: number): void {
  if (state.status !== 'running') return;
  state.elapsedTime += dt;
}
