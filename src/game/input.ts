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
 * Interface commune aux sources d'entrée (BM-20) : le clavier et les contrôles
 * tactiles. Chaque source est autonome ; `MergedInput` en agrège plusieurs pour
 * qu'elles coexistent. Les méthodes `consume*` sont edge-triggered : à appeler
 * chaque frame, une seule fois — elles renvoient l'appui survenu depuis la
 * frame précédente et le consomment.
 */
export interface GameInput {
  /** Direction demandée (dernière action pressée), ou `null` si aucune. */
  readonly direction: Direction | null;
  /** `true` pendant que la bombe est maintenue (état de visée, BM-19). */
  readonly isAiming: boolean;
  /** Visée en cours : dernière direction pressée pendant le maintien, ou `null`. */
  readonly aimDirection: Direction | null;
  /** Consomme l'appui « bombe » (à appeler chaque frame, une seule fois). */
  consumeSpacePress(): boolean;
  /** Consomme le relâchement « bombe » : c'est au relâchement que la bombe est posée (BM-19). */
  consumeBombRelease(): boolean;
  /** Consomme l'appui « entrer » — démarre / rejoue la partie (edge-triggered, BM-13). */
  consumeEnterPress(): boolean;
  /** Consomme l'appui « pause » — bascule la pause (edge-triggered, BM-13). */
  consumePausePress(): boolean;
  /** Consomme l'appui « mute » — bascule le son (edge-triggered, BM-15). */
  consumeMutePress(): boolean;
  dispose(): void;
}

/**
 * Capture du clavier (TS pur + DOM, pas de Three.js). La dernière touche pressée
 * définit la direction active ; relâcher toutes les touches la remet à `null`.
 *
 * Pose de bombe (BM-19) : maintenir Espace entre en état de visée — le joueur
 * est gelé et les touches de direction ne servent qu'à viser. C'est au
 * **relâchement** d'Espace que la bombe est posée, pas à l'appui.
 *
 * États du jeu (BM-13) : Entrée démarre / relance la partie (edge-triggered),
 * P bascule la pause (edge-triggered). Mute (BM-15) : M bascule le son
 * (edge-triggered, persisté en localStorage par `AudioSystem`).
 */
export class KeyboardInput implements GameInput {
  /** Codes des touches maintenues, dans l'ordre de pression. */
  private readonly heldKeys: string[] = [];
  /** Espace maintenu (état de visée, BM-19). */
  private spaceHeld = false;
  /** Visée : dernière direction pressée pendant le maintien d'Espace, ou `null`. */
  private aim: Direction | null = null;
  /** Espace pressé depuis la dernière frame (edge-triggered). */
  private spacePressed = false;
  /** Espace relâché depuis la dernière frame (edge-triggered : une bombe par relâchement). */
  private bombReleased = false;
  /** Entrée pressée depuis la dernière frame (edge-triggered, BM-13). */
  private enterPressed = false;
  /** P pressé depuis la dernière frame (edge-triggered, BM-13). */
  private pausePressed = false;
  /** M pressé depuis la dernière frame (edge-triggered, mute BM-15). */
  private mutePressed = false;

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

  /** `true` pendant que Espace est maintenu (état de visée, BM-19). */
  get isAiming(): boolean {
    return this.spaceHeld;
  }

  /** Visée en cours : dernière direction pressée pendant le maintien, ou `null`. */
  get aimDirection(): Direction | null {
    return this.aim;
  }

  /** Consomme l'appui d'Espace (à appeler chaque frame, une seule fois). */
  consumeSpacePress(): boolean {
    const pressed = this.spacePressed;
    this.spacePressed = false;
    return pressed;
  }

  /** Consomme le relâchement d'Espace : c'est au relâchement que la bombe est posée (BM-19). */
  consumeBombRelease(): boolean {
    const released = this.bombReleased;
    this.bombReleased = false;
    return released;
  }

  /** Consomme l'appui d'Entrée (à appeler chaque frame, une seule fois) — BM-13. */
  consumeEnterPress(): boolean {
    const pressed = this.enterPressed;
    this.enterPressed = false;
    return pressed;
  }

  /** Consomme l'appui de P (à appeler chaque frame, une seule fois) — BM-13. */
  consumePausePress(): boolean {
    const pressed = this.pausePressed;
    this.pausePressed = false;
    return pressed;
  }

  /** Consomme l'appui de M (à appeler chaque frame, une seule fois) — mute, BM-15. */
  consumeMutePress(): boolean {
    const pressed = this.mutePressed;
    this.mutePressed = false;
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
      if (!event.repeat) {
        this.spaceHeld = true;
        this.aim = null; // un nouvel appui repart sur une visée vierge
        this.spacePressed = true;
      }
      return;
    }
    // États du jeu (BM-13) : Entrée (démarre / rejoue) et P (pause), edge-triggered.
    if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (!event.repeat) this.enterPressed = true;
      return;
    }
    if (event.code === 'KeyP') {
      if (!event.repeat) this.pausePressed = true;
      return;
    }
    // Mute (BM-15) : M bascule le son, edge-triggered.
    if (event.code === 'KeyM') {
      if (!event.repeat) this.mutePressed = true;
      return;
    }
    if (!(event.code in KEY_DIRECTIONS)) return;
    event.preventDefault(); // évite le défilement de page avec les flèches
    if (!this.heldKeys.includes(event.code)) this.heldKeys.push(event.code);
    // BM-19 : une direction pressée pendant que Espace est maintenu définit la visée.
    if (this.spaceHeld && !event.repeat) this.aim = KEY_DIRECTIONS[event.code];
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === 'Space') {
      if (this.spaceHeld) {
        this.spaceHeld = false;
        this.bombReleased = true; // relâchement → pose de la bombe
      }
      return;
    }
    const index = this.heldKeys.indexOf(event.code);
    if (index !== -1) this.heldKeys.splice(index, 1);
  };

  /** Une perte de focus peut faire rater des `keyup` : on relâche tout (sans poser de bombe). */
  private onBlur = (): void => {
    this.heldKeys.length = 0;
    this.spaceHeld = false;
    this.aim = null;
    this.spacePressed = false;
    this.bombReleased = false;
    this.enterPressed = false;
    this.pausePressed = false;
    this.mutePressed = false;
  };
}

/**
 * Agrège plusieurs sources d'entrée (BM-20) : le clavier et, sur un appareil
 * tactile, les contrôles tactiles — les deux peuvent coexister. La première
 * source active dans l'ordre de la liste l'emporte pour la direction et la
 * visée ; les appuis edge-triggered sont fusionnés par OU logique.
 *
 * Chaque `consume*` interroge **toutes** les sources (pas de court-circuit) :
 * il faut consommer l'appui de chaque source, sinon il « traverserait » vers la
 * frame suivante.
 */
export class MergedInput implements GameInput {
  constructor(private readonly sources: readonly GameInput[]) {}

  get direction(): Direction | null {
    for (const source of this.sources) {
      const dir = source.direction;
      if (dir !== null) return dir;
    }
    return null;
  }

  get isAiming(): boolean {
    return this.sources.some((source) => source.isAiming);
  }

  get aimDirection(): Direction | null {
    for (const source of this.sources) {
      const aim = source.aimDirection;
      if (aim !== null) return aim;
    }
    return null;
  }

  consumeSpacePress(): boolean {
    let pressed = false;
    for (const source of this.sources) pressed ||= source.consumeSpacePress();
    return pressed;
  }

  consumeBombRelease(): boolean {
    let released = false;
    for (const source of this.sources) released ||= source.consumeBombRelease();
    return released;
  }

  consumeEnterPress(): boolean {
    let pressed = false;
    for (const source of this.sources) pressed ||= source.consumeEnterPress();
    return pressed;
  }

  consumePausePress(): boolean {
    let pressed = false;
    for (const source of this.sources) pressed ||= source.consumePausePress();
    return pressed;
  }

  consumeMutePress(): boolean {
    let pressed = false;
    for (const source of this.sources) pressed ||= source.consumeMutePress();
    return pressed;
  }

  dispose(): void {
    for (const source of this.sources) source.dispose();
  }
}
