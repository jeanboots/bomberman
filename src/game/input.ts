/** Direction unitaire en coordonnées de grille (un seul axe non nul). */
export interface Direction {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

/**
 * Mapping clavier → direction. On utilise `event.code` (position physique de la
 * touche, indépendante de la disposition du clavier) : les codes KeyW/KeyA/
 * KeyS/KeyD couvrent à la fois WASD (QWERTY) et ZQSD (AZERTY), car sur AZERTY
 * la touche physique « W » est étiquetée « Z », celle de « A » est « Q », etc.
 */
const KEY_DIRECTIONS: Record<string, Direction> = {
  KeyW: { x: 0, y: -1 }, // haut
  ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 }, // bas
  ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 }, // gauche
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 }, // droite
  ArrowRight: { x: 1, y: 0 },
};

/**
 * Capture du clavier (TS pur + DOM, pas de Three.js). La dernière touche pressée
 * définit la direction active ; relâcher toutes les touches la remet à `null`.
 */
export class KeyboardInput {
  /** Codes des touches maintenues, dans l'ordre de pression. */
  private readonly heldKeys: string[] = [];
  /** Espace pressé depuis la dernière frame (edge-triggered : une bombe par appui). */
  private bombPressed = false;

  constructor(private readonly target: Window) {
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
  }

  /** Direction demandée (dernière touche pressée), ou `null` si aucune. */
  get direction(): Direction | null {
    const last = this.heldKeys[this.heldKeys.length - 1];
    return last === undefined ? null : KEY_DIRECTIONS[last];
  }

  /** Consomme le pressage d'Espace (à appeler chaque frame, une seule fois). */
  consumeBomb(): boolean {
    const pressed = this.bombPressed;
    this.bombPressed = false;
    return pressed;
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Space') {
      event.preventDefault(); // évite le défilement de page avec Espace
      if (!event.repeat) this.bombPressed = true; // un appui = une bombe, pas par frame
      return;
    }
    if (!(event.code in KEY_DIRECTIONS)) return;
    event.preventDefault(); // évite le défilement de page avec les flèches
    if (!this.heldKeys.includes(event.code)) this.heldKeys.push(event.code);
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    const index = this.heldKeys.indexOf(event.code);
    if (index !== -1) this.heldKeys.splice(index, 1);
  };

  /** Une perte de focus peut faire rater des `keyup` : on relâche tout. */
  private onBlur = (): void => {
    this.heldKeys.length = 0;
  };
}
