import { MAX_DELTA_TIME } from './config';

/** Callbacks pilotés par la boucle de jeu. */
export interface LoopCallbacks {
  /** Logique pure, appelée chaque frame avec le delta time (secondes). */
  update: (dt: number) => void;
  /** Rendu, appelé après `update`, une fois par frame d'animation. */
  render: () => void;
}

/**
 * Boucle de jeu basée sur requestAnimationFrame avec delta time.
 * TS pur : aucun import Three.js ici.
 */
export class GameLoop {
  private rafId: number | null = null;
  private lastTimestamp: number | null = null;

  constructor(private readonly callbacks: LoopCallbacks) {}

  get running(): boolean {
    return this.rafId !== null;
  }

  start(): void {
    if (this.running) return;
    this.lastTimestamp = null;
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private tick = (timestamp: number): void => {
    this.rafId = requestAnimationFrame(this.tick);

    if (this.lastTimestamp === null) {
      // Première frame : pas de delta à calculer.
      this.lastTimestamp = timestamp;
      return;
    }

    const dt = Math.min((timestamp - this.lastTimestamp) / 1000, MAX_DELTA_TIME);
    this.lastTimestamp = timestamp;

    this.callbacks.update(dt);
    this.callbacks.render();
  };
}
