// État du jeu — logique pure TypeScript (testable, sans Three.js).

export type GameStatus = "running" | "over" | "victory";

export interface GameState {
  status: GameStatus;
  score: number;
  elapsed: number; // secondes écoulées depuis le début de la partie
}

export function createInitialState(): GameState {
  return { status: "running", score: 0, elapsed: 0 };
}

export function changeScore(state: GameState, delta: number): void {
  state.score = Math.max(0, state.score + delta);
}
