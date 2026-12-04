import type { GamePhase } from '../game/stateMachine';

/** Écrans en overlay DOM (BM-13) : un par phase qui en possède un. */
export type ScreenId = 'menu' | 'pause' | 'game-over' | 'victory';

/** Écran associé à chaque phase du jeu (`playing` n'a pas d'écran). */
const SCREEN_BY_PHASE: Partial<Record<GamePhase, ScreenId>> = {
  menu: 'menu',
  paused: 'pause',
  'game-over': 'game-over',
  victory: 'victory',
};

/** Options de construction des écrans. */
export interface GameScreensOptions {
  /**
   * Appareil tactile (BM-20) : les sous-titres indiquent alors la commande au
   * doigt — touche l'écran pour démarrer / rejouer, bouton pause pour reprendre.
   */
  touch?: boolean;
}

/**
 * Écrans du jeu en overlay HTML/CSS (BM-13) — DOM uniquement, pas de Three.js.
 *
 * Quatre écrans : titre (« Appuie sur Entrée »), pause (touche P), game over
 * (score + « Entrée pour rejouer ») et victoire (score final). Un seul est
 * visible à la fois ; `show()` masque les autres, `setScore()` met à jour le
 * score affiché sur les écrans de fin de partie. Sur un appareil tactile
 * (BM-20), les sous-titres sont adaptés aux contrôles au doigt.
 */
export class GameScreens {
  private readonly screens = new Map<ScreenId, HTMLDivElement>();
  /** Affichages du score (écrans game over / victoire). */
  private readonly scoreEls: HTMLDivElement[] = [];

  constructor(container: HTMLElement, options?: GameScreensOptions) {
    const touch = options?.touch ?? false;
    const menu = this.createScreen('BOMBERMAN', touch ? 'Touche l’écran pour jouer' : 'Appuie sur Entrée', {
      hint: touch
        ? 'Croix directionnelle : bouger · Bouton 💣 : bombe · ⏸ : pause'
        : 'ZQSD / Flèches : bouger · Espace : bombe · P : pause · M : son',
    });
    const pause = this.createScreen('PAUSE', touch ? 'Touche le bouton ⏸ pour reprendre' : 'Appuie sur P pour reprendre');
    const gameOver = this.createScreen(
      'GAME OVER',
      touch ? 'Touche l’écran pour rejouer' : 'Appuie sur Entrée pour rejouer',
      { score: true },
    );
    const victory = this.createScreen(
      'VICTOIRE',
      touch ? 'Touche l’écran pour rejouer' : 'Appuie sur Entrée pour rejouer',
      { score: true },
    );

    this.screens.set('menu', menu);
    this.screens.set('pause', pause);
    this.screens.set('game-over', gameOver);
    this.screens.set('victory', victory);
    for (const screen of this.screens.values()) container.appendChild(screen);
  }

  /** Affiche l'écran de la phase `phase` (ou masque tout si elle n'en a pas). */
  show(phase: GamePhase): void {
    const visible = SCREEN_BY_PHASE[phase] ?? null;
    for (const [id, el] of this.screens) {
      el.classList.toggle('hidden', id !== visible);
    }
  }

  /** Met à jour le score affiché sur les écrans game over / victoire. */
  setScore(score: number): void {
    for (const el of this.scoreEls) el.textContent = `SCORE ${score}`;
  }

  dispose(): void {
    for (const screen of this.screens.values()) screen.remove();
    this.scoreEls.length = 0;
  }

  /** Construit un écran (titre + score éventuel + sous-titre) masqué par défaut. */
  private createScreen(
    title: string,
    subtitle: string,
    options?: { score?: boolean; hint?: string },
  ): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'screen hidden';

    const titleEl = document.createElement('div');
    titleEl.className = 'screen-title';
    titleEl.textContent = title;
    el.appendChild(titleEl);

    if (options?.score) {
      const scoreEl = document.createElement('div');
      scoreEl.className = 'screen-score';
      scoreEl.textContent = 'SCORE 0';
      this.scoreEls.push(scoreEl);
      el.appendChild(scoreEl);
    }

    const subtitleEl = document.createElement('div');
    subtitleEl.className = 'screen-subtitle';
    subtitleEl.textContent = subtitle;
    el.appendChild(subtitleEl);

    if (options?.hint) {
      const hintEl = document.createElement('div');
      hintEl.className = 'screen-hint';
      hintEl.textContent = options.hint;
      el.appendChild(hintEl);
    }

    return el;
  }
}
