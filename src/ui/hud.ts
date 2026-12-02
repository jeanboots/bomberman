import type { GameState } from '../game/state';

/**
 * HUD minimaliste en DOM (TS pur + DOM, pas de Three.js).
 */
export class Hud {
  private readonly root: HTMLElement;
  private readonly timeEl: HTMLSpanElement;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud';

    const title = document.createElement('span');
    title.className = 'hud-title';
    title.textContent = 'BOMBERMAN';

    this.timeEl = document.createElement('span');
    this.timeEl.className = 'hud-time';
    this.timeEl.textContent = '0.0s';

    this.root.append(title, this.timeEl);
    container.appendChild(this.root);
  }

  update(state: GameState): void {
    this.timeEl.textContent = `${state.elapsedTime.toFixed(1)}s`;
  }

  dispose(): void {
    this.root.remove();
  }
}
