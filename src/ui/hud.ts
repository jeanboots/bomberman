import type { GameState } from '../game/state';

/**
 * HUD minimaliste en DOM (TS pur + DOM, pas de Three.js).
 */
export class Hud {
  private readonly root: HTMLElement;
  private readonly timeEl: HTMLSpanElement;
  private readonly levelEl: HTMLSpanElement;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud';

    const title = document.createElement('span');
    title.className = 'hud-title';
    title.textContent = 'BOMBERMAN';

    this.levelEl = document.createElement('span');
    this.levelEl.className = 'hud-level';
    this.levelEl.textContent = 'NIVEAU 1/1';

    this.timeEl = document.createElement('span');
    this.timeEl.className = 'hud-time';
    this.timeEl.textContent = '0.0s';

    this.root.append(title, this.levelEl, this.timeEl);
    container.appendChild(this.root);
  }

  /** Affiche le niveau courant sur `total` (BM-12). */
  setLevel(level: number, total: number): void {
    this.levelEl.textContent = `NIVEAU ${level}/${total}`;
  }

  update(state: GameState): void {
    this.timeEl.textContent = `${state.elapsedTime.toFixed(1)}s`;
  }

  dispose(): void {
    this.root.remove();
  }
}
