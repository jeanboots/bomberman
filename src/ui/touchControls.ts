import type { Direction, GameInput } from '../game/input';
import type { GamePhase } from '../game/stateMachine';

/**
 * Détection de plateforme (BM-20) : l'appareil supporte-t-il le tactile ?
 * `'ontouchstart' in window` couvre les anciens webkit ; `navigator.maxTouchPoints > 0`
 * couvre les écrans tactiles modernes (smartphones, tablettes, laptops tactiles).
 */
export function isTouchDevice(): boolean {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

type DpadKey = 'up' | 'left' | 'down' | 'right';

/** Directions de la croix directionnelle → vecteurs de grille. */
const DPAD_DIRECTIONS: Record<DpadKey, Direction> = {
  up: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  down: { x: 0, y: 1 },
  right: { x: 1, y: 0 },
};

/** Glyphes affichés sur les boutons de la croix. */
const DPAD_GLYPHS: Record<DpadKey, string> = {
  up: '▲',
  left: '◀',
  down: '▼',
  right: '▶',
};

/** Libellés d'accessibilité (aria-label) des boutons de la croix. */
const DPAD_LABELS: Record<DpadKey, string> = {
  up: 'haut',
  left: 'gauche',
  down: 'bas',
  right: 'droite',
};

/**
 * Contrôles tactiles (BM-20) — croix directionnelle (bas gauche), bouton bombe
 * (bas droite) et bouton pause (haut droite) en overlay DOM sur le canvas, pour
 * jouer au doigt sur smartphone. TS pur + DOM, pas de Three.js.
 *
 * Sémantique identique au clavier (`KeyboardInput`) :
 * - maintenir un bouton de la croix déplace le joueur dans cette direction —
 *   comme au clavier, la dernière direction pressée l'emporte ;
 * - maintenir le bouton bombe entre en état de visée (équivalent d'Espace) :
 *   une direction pressée pendant le maintien définit la visée, et c'est au
 *   **relâchement** que la bombe est posée (BM-19) ; un appui bref pose la
 *   bombe sur la case du joueur (fallback de `BombSystem`) ;
 * - le bouton pause bascule la pause en réutilisant l'écran existant
 *   (équivalent de P, BM-13) ;
 * - en menu / game over / victoire, une touche n'importe où sur l'écran
 *   démarre / relance la partie (équivalent d'Entrée).
 *
 * La visibilité des contrôles suit la phase du jeu (`setPhase`) : croix +
 * bombe pendant `playing`, bouton pause pendant `playing`/`paused`, couche de
 * touche plein écran en `menu`/`game-over`/`victory`. Sur un desktop sans
 * tactile, cette classe n'est jamais instanciée (non régressif).
 */
export class TouchControls implements GameInput {
  private readonly root: HTMLDivElement;
  private readonly dpadEl: HTMLDivElement;
  private readonly bombEl: HTMLButtonElement;
  private readonly pauseEl: HTMLButtonElement;
  private readonly tapLayer: HTMLDivElement;

  /** Directions tactiles maintenues, dans l'ordre de pression (la dernière l'emporte). */
  private readonly heldDirs: Direction[] = [];
  /** Bouton bombe maintenu (état de visée, BM-19). */
  private spaceHeld = false;
  /** Visée : dernière direction pressée pendant le maintien de la bombe, ou `null`. */
  private aim: Direction | null = null;
  /** Bombe pressée depuis la dernière frame (edge-triggered). */
  private spacePressed = false;
  /** Bombe relâchée depuis la dernière frame (edge-triggered : une bombe par relâchement). */
  private bombReleased = false;
  /** Touche « entrer » survenue depuis la dernière frame (edge-triggered, BM-13). */
  private enterPressed = false;
  /** Pause pressée depuis la dernière frame (edge-triggered, BM-13). */
  private pausePressed = false;
  /** Phase courante — évite d'écrire dans le DOM à chaque frame sans changement. */
  private currentPhase: GamePhase | null = null;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls';

    // Croix directionnelle (bas gauche) : une grande zone de contact par direction.
    this.dpadEl = document.createElement('div');
    this.dpadEl.className = 'touch-dpad';
    for (const key of ['up', 'left', 'down', 'right'] as const) {
      const button = this.createButton(
        `touch-dir touch-dir-${key}`,
        DPAD_GLYPHS[key],
        `Aller ${DPAD_LABELS[key]}`,
      );
      this.dpadEl.appendChild(button);
      this.attachDirection(button, DPAD_DIRECTIONS[key]);
    }

    // Bouton bombe (bas droite) : équivalent d'Espace — maintenir pour viser,
    // relâcher pour poser (BM-19).
    this.bombEl = this.createButton('touch-bomb', '💣', 'Poser une bombe');
    this.bombEl.addEventListener(
      'touchstart',
      (event) => {
        event.preventDefault();
        if (this.spaceHeld) return; // un second doigt sur la bombe ne fait rien
        this.spaceHeld = true;
        this.aim = null; // un nouvel appui repart sur une visée vierge
        this.spacePressed = true;
      },
      { passive: false },
    );
    this.bombEl.addEventListener('touchend', () => {
      if (!this.spaceHeld) return;
      this.spaceHeld = false;
      this.bombReleased = true; // relâchement → pose de la bombe (BM-19)
    });
    this.bombEl.addEventListener('touchcancel', () => {
      // Interruption système : on relâche tout, sans poser de bombe.
      this.spaceHeld = false;
      this.aim = null;
      this.spacePressed = false;
    });

    // Bouton pause (haut droite) : bascule la pause — réutilise l'écran de
    // pause existant (BM-13), y compris pour reprendre depuis cet écran.
    this.pauseEl = this.createButton('touch-pause', '⏸', 'Pause');
    this.pauseEl.addEventListener(
      'touchstart',
      (event) => {
        event.preventDefault();
        this.pausePressed = true;
      },
      { passive: false },
    );

    // Couche de touche plein écran : démarre / relance la partie en menu, game
    // over ou victoire (équivalent d'Entrée). Masquée pendant la partie.
    this.tapLayer = document.createElement('div');
    this.tapLayer.className = 'touch-taplayer';
    this.tapLayer.addEventListener(
      'touchstart',
      (event) => {
        event.preventDefault();
        this.enterPressed = true;
      },
      { passive: false },
    );

    this.root.append(this.dpadEl, this.bombEl, this.pauseEl, this.tapLayer);
    container.appendChild(this.root);

    // Aucun scroll / zoom parasite pendant la partie : les gestes tactiles qui
    // partent des contrôles sont absorbés (en complément de `touch-action: none`
    // et du meta viewport), le long-press ne déclenche pas de menu contextuel.
    this.root.addEventListener(
      'touchmove',
      (event) => {
        event.preventDefault();
      },
      { passive: false },
    );
    this.root.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });

    // Une perte de focus peut faire rater des `touchend` : on relâche tout
    // (sans poser de bombe), comme le clavier.
    window.addEventListener('blur', this.onBlur);

    // État initial : menu — seule la couche de touche est active.
    this.setPhase('menu');
  }

  /** Direction demandée (dernière direction pressée), ou `null` si aucune. */
  get direction(): Direction | null {
    const last = this.heldDirs[this.heldDirs.length - 1];
    return last ?? null;
  }

  /** `true` pendant que le bouton bombe est maintenu (état de visée, BM-19). */
  get isAiming(): boolean {
    return this.spaceHeld;
  }

  /** Visée en cours : dernière direction pressée pendant le maintien, ou `null`. */
  get aimDirection(): Direction | null {
    return this.aim;
  }

  /** Consomme l'appui du bouton bombe (à appeler chaque frame, une seule fois). */
  consumeSpacePress(): boolean {
    const pressed = this.spacePressed;
    this.spacePressed = false;
    return pressed;
  }

  /** Consomme le relâchement du bouton bombe : c'est au relâchement que la bombe est posée (BM-19). */
  consumeBombRelease(): boolean {
    const released = this.bombReleased;
    this.bombReleased = false;
    return released;
  }

  /** Consomme la touche « entrer » (à appeler chaque frame, une seule fois) — BM-13. */
  consumeEnterPress(): boolean {
    const pressed = this.enterPressed;
    this.enterPressed = false;
    return pressed;
  }

  /** Consomme l'appui du bouton pause (à appeler chaque frame, une seule fois) — BM-13. */
  consumePausePress(): boolean {
    const pressed = this.pausePressed;
    this.pausePressed = false;
    return pressed;
  }

  /** Mute (BM-15) : pas de bouton tactile — le son se mute au clavier (M). */
  consumeMutePress(): boolean {
    return false;
  }

  /**
   * Pilote la visibilité des contrôles selon la phase du jeu (BM-20) : croix +
   * bombe en `playing`, bouton pause en `playing`/`paused`, couche de touche
   * plein écran pour démarrer / rejouer dans les autres phases.
   */
  setPhase(phase: GamePhase): void {
    if (phase === this.currentPhase) return;
    this.currentPhase = phase;
    const playing = phase === 'playing';
    const paused = phase === 'paused';
    const tapToStart = phase === 'menu' || phase === 'game-over' || phase === 'victory';
    this.dpadEl.classList.toggle('hidden', !playing);
    this.bombEl.classList.toggle('hidden', !playing);
    this.pauseEl.classList.toggle('hidden', !(playing || paused));
    this.tapLayer.classList.toggle('hidden', !tapToStart);
  }

  dispose(): void {
    window.removeEventListener('blur', this.onBlur);
    this.root.remove();
  }

  /** Branche les événements d'un bouton de la croix sur sa direction. */
  private attachDirection(el: HTMLButtonElement, dir: Direction): void {
    el.addEventListener(
      'touchstart',
      (event) => {
        event.preventDefault();
        if (this.heldDirs.includes(dir)) return;
        this.heldDirs.push(dir);
        // BM-19 : une direction pressée pendant que la bombe est maintenue définit la visée.
        if (this.spaceHeld) this.aim = dir;
      },
      { passive: false },
    );
    // `touchend`/`touchcancel` se produisent sur l'élément où le doigt a été
    // posé, même si le doigt s'est déplacé au-dessus d'un autre bouton.
    el.addEventListener('touchend', () => this.releaseDir(dir));
    el.addEventListener('touchcancel', () => this.releaseDir(dir));
  }

  /** Relâche la direction `dir` (doigt levé ou geste interrompu). */
  private releaseDir(dir: Direction): void {
    const index = this.heldDirs.indexOf(dir);
    if (index !== -1) this.heldDirs.splice(index, 1);
  }

  /** Une perte de focus peut faire rater des `touchend` : on relâche tout (sans poser de bombe). */
  private onBlur = (): void => {
    this.heldDirs.length = 0;
    this.spaceHeld = false;
    this.aim = null;
    this.spacePressed = false;
    this.bombReleased = false;
    this.enterPressed = false;
    this.pausePressed = false;
  };

  /** Crée un bouton de contrôle (style commun `touch-btn` + classe de position). */
  private createButton(className: string, label: string, ariaLabel: string): HTMLButtonElement {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `touch-btn ${className}`;
    el.textContent = label;
    el.setAttribute('aria-label', ariaLabel);
    return el;
  }
}
