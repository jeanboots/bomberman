// Entité bombe — logique pure TypeScript (testable, sans Three.js).
// Une bombe est posée sur une tuile, compte un délai de détonation (2 s), et
// signale son expiration au système qui l'a créée (émetteur de `bomb:exploded`).

export const BOMB_FUSE = 2; // secondes avant détonation

export class Bomb {
  readonly x: number;
  readonly y: number;
  private elapsed = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  // Avance le décompte. Renvoie true une fois le délai écoulé (prête à exploser).
  update(delta: number): boolean {
    this.elapsed += delta;
    return this.elapsed >= BOMB_FUSE;
  }

  // Progression du décompte dans [0..1] — sert à accélérer la pulsation du rendu.
  get progress(): number {
    return Math.min(this.elapsed / BOMB_FUSE, 1);
  }
}
