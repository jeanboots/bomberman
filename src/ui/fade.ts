/**
 * Voile de transition plein écran (BM-12) — fondu noir entre les niveaux.
 * DOM uniquement : l'opacité est pilotée par `LevelManager.fadeProgress`.
 */
export class FadeOverlay {
  private readonly el: HTMLDivElement;

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'fade-overlay';
    container.appendChild(this.el);
  }

  /** Opacité du voile, de 0 (invisible) à 1 (écran noir). */
  setOpacity(opacity: number): void {
    this.el.style.opacity = String(Math.min(Math.max(opacity, 0), 1));
  }

  dispose(): void {
    this.el.remove();
  }
}
