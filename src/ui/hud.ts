// HUD — UI en DOM / HTML-CSS (convention : pas de Three.js dans la couche UI).

export class Hud {
  constructor(private readonly scoreEl: HTMLElement | null) {}

  setScore(score: number): void {
    if (this.scoreEl) this.scoreEl.textContent = String(score);
  }
}
