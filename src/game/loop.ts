// Game loop — requestAnimationFrame + delta time. Logique pure : le callback
// de tick reçoit seulement le delta en secondes, le rendu reste dans src/render/.

export type TickFn = (delta: number) => void;

export class GameLoop {
  private running = false;
  private lastTime = 0;
  private rafId = 0;

  constructor(private readonly tick: TickFn) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    const delta = Math.min((now - this.lastTime) / 1000, 0.1); // borne les gros sauts (onglet inactif)
    this.lastTime = now;
    this.tick(delta);
    this.rafId = requestAnimationFrame(this.frame);
  };
}
