/**
 * Phases du jeu (BM-13) — flow complet : menu, partie, pause, game over, victoire.
 */
export type GamePhase = 'menu' | 'playing' | 'paused' | 'game-over' | 'victory';

/** Transitions autorisées depuis chaque phase (BM-13). */
const TRANSITIONS: Record<GamePhase, readonly GamePhase[]> = {
  menu: ['playing'], // « Appuie sur Entrée »
  playing: ['paused', 'game-over', 'victory'],
  paused: ['playing'], // touche P
  'game-over': ['playing'], // « Entrée pour rejouer » — restart complet
  victory: ['playing'], // « Entrée pour rejouer » — restart complet
};

/**
 * Machine à états du jeu (BM-13) — TS pur, sans DOM ni Three.js.
 *
 * Flow : `MENU → PLAYING ⇄ PAUSED`, et les états terminaux `GAME_OVER` /
 * `VICTORY` sont atteignables depuis `PLAYING` (événements `game:over` /
 * `game:victory`) — d'où on revient à `PLAYING` sur Entrée (restart complet,
 * géré par l'appelant).
 *
 * Source de vérité de la phase courante : l'appelant (`main.ts`) lit `current`
 * chaque frame et gèle / anime le monde en conséquence.
 */
export class GameStateMachine {
  private phase: GamePhase = 'menu';

  /** Phase courante. */
  get current(): GamePhase {
    return this.phase;
  }

  /** La machine est-elle dans la phase `phase` ? */
  is(phase: GamePhase): boolean {
    return this.phase === phase;
  }

  /**
   * Tente de passer à la phase `to`. Retourne `false` (et ne change rien) si
   * la transition n'est pas autorisée depuis la phase courante.
   */
  transition(to: GamePhase): boolean {
    if (to === this.phase) return false;
    if (!TRANSITIONS[this.phase].includes(to)) return false;
    this.phase = to;
    return true;
  }
}
