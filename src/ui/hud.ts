import { INITIAL_MAX_BOMBS, PLAYER_LIVES } from '../game/config';
import type { GameState } from '../game/state';

/**
 * HUD en DOM (TS pur + DOM, pas de Three.js) — informations permanentes à
 * l'écran (BM-14) : vies, score, bombes (actives/max), numéro de niveau.
 *
 * Le score, les vies et les bombes sont mis à jour en temps réel via les
 * événements du bus (`score:changed`, `player:died`, `bomb:placed`,
 * `bomb:removed`, `item:picked`, `level:change`) ; seul le temps écoulé change
 * chaque frame (`update`). L'overlay ne bloque pas la vue : `pointer-events:
 * none` dans index.html.
 */
export class Hud {
  private readonly root: HTMLElement;
  private readonly timeEl: HTMLSpanElement;
  private readonly levelEl: HTMLSpanElement;
  private readonly scoreEl: HTMLSpanElement;
  private readonly bombsEl: HTMLSpanElement;
  private readonly livesEl: HTMLSpanElement;
  private readonly muteEl: HTMLSpanElement;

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

    // Score + vies (BM-10) — mis à jour sur `score:changed` / `player:died` (BM-14).
    this.scoreEl = document.createElement('span');
    this.scoreEl.className = 'hud-score';
    this.scoreEl.textContent = 'SCORE 0';

    // Bombes actives/max (BM-14) — mis à jour sur `bomb:placed`, `bomb:removed`,
    // `item:picked` (BOMB_PLUS) et `level:change`.
    this.bombsEl = document.createElement('span');
    this.bombsEl.className = 'hud-bombs';
    this.bombsEl.textContent = `BOMBES 0/${INITIAL_MAX_BOMBS}`;

    this.livesEl = document.createElement('span');
    this.livesEl.className = 'hud-lives';
    this.livesEl.textContent = '♥'.repeat(PLAYER_LIVES);

    // Indicateur de mute (BM-15) — synchronisé au démarrage via `setMuted`
    // (état persisté en localStorage par `AudioSystem`).
    this.muteEl = document.createElement('span');
    this.muteEl.className = 'hud-mute';
    this.muteEl.textContent = 'SON ON';

    this.root.append(title, this.levelEl, this.timeEl, this.scoreEl, this.bombsEl, this.livesEl, this.muteEl);
    container.appendChild(this.root);
  }

  /** Affiche le niveau courant sur `total` (BM-12). */
  setLevel(level: number, total: number): void {
    this.levelEl.textContent = `NIVEAU ${level}/${total}`;
  }

  /** Affiche le score — mis à jour sur `score:changed` (BM-14). */
  setScore(score: number): void {
    this.scoreEl.textContent = `SCORE ${score}`;
  }

  /** Affiche les bombes actives sur la limite autorisée (BM-14). */
  setBombs(active: number, max: number): void {
    this.bombsEl.textContent = `BOMBES ${active}/${max}`;
  }

  /** Affiche les vies restantes en cœurs — mises à jour sur `player:died` (BM-14). */
  setLives(lives: number): void {
    this.livesEl.textContent = '♥'.repeat(Math.max(0, lives));
  }

  /** Indicateur de mute (BM-15) — basculé à chaque appui sur M. */
  setMuted(muted: boolean): void {
    this.muteEl.textContent = muted ? 'SON OFF' : 'SON ON';
    this.muteEl.classList.toggle('hud-mute-off', muted);
  }

  /** Mise à jour par frame : temps écoulé (seule valeur qui change chaque frame). */
  update(state: GameState): void {
    this.timeEl.textContent = `${state.elapsedTime.toFixed(1)}s`;
  }

  dispose(): void {
    this.root.remove();
  }
}
