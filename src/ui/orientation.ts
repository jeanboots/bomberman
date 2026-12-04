/**
 * Garde d'orientation (BM-20) — le jeu se joue en mode paysage sur téléphone.
 *
 * Si la fenêtre passe en portrait (hauteur > largeur) sur un écran de taille
 * téléphone, on affiche un voile plein écran demandant de repasser en paysage ;
 * il se masque au retour en paysage. Les callbacks `onPortrait` /
 * `onLandscape` permettent à l'appelant (`main.ts`) de mettre la partie en pause
 * pendant que le voile est affiché et de la reprendre au retour en paysage.
 *
 * L'API Screen Orientation (`screen.orientation.lock('landscape')`) ne fonctionne
 * qu'en fullscreen et n'est pas supportée par iOS Safari : le voile est la
 * solution portable, celle utilisée par la plupart des jeux web.
 *
 * À n'instancier que sur appareil tactile (comme `TouchControls`) : sans
 * tactile, rien ne change (non régressif).
 */

/**
 * Côté court maximal (px) pour être considéré comme un téléphone — même seuil
 * que la media query « paysage étroit » de index.html (560 px). Un laptop
 * tactile en portrait (côté court ≥ ~700 px) n'affiche jamais le voile.
 */
const PHONE_MAX_SHORT_SIDE = 560;

/** Callbacks d'orientation pour l'appelant (pause / reprise de la partie). */
export interface OrientationCallbacks {
  /** Portrait détecté sur téléphone : le voile s'affiche. */
  onPortrait(): void;
  /** Retour en paysage (ou plus de portrait) : le voile se masque. */
  onLandscape(): void;
}

export class OrientationGuard {
  private readonly overlay: HTMLDivElement;
  private readonly callbacks: OrientationCallbacks;
  /** Voile affiché (portrait sur téléphone) — évite d'écrire dans le DOM à chaque `resize`. */
  private portraitShown = false;

  constructor(container: HTMLElement, callbacks: OrientationCallbacks) {
    this.callbacks = callbacks;

    // Voile plein écran : opaque (la partie est en pause derrière), au-dessus
    // des contrôles tactiles (z-30) — le style vit dans index.html.
    this.overlay = document.createElement('div');
    this.overlay.className = 'orientation-guard hidden';
    const icon = document.createElement('div');
    icon.className = 'orientation-icon';
    icon.textContent = '🔄';
    const text = document.createElement('div');
    text.className = 'orientation-text';
    text.textContent = 'Passe ton téléphone en mode paysage';
    this.overlay.append(icon, text);
    container.appendChild(this.overlay);

    // `resize` couvre la rotation sur tous les navigateurs ; `orientationchange`
    // en plus sur certains mobiles. Le couple est idempotent (état booléen).
    window.addEventListener('resize', this.check);
    window.addEventListener('orientationchange', this.check);
    // L'appareil peut ouvrir directement en portrait : on vérifie à l'init.
    this.check();
  }

  dispose(): void {
    window.removeEventListener('resize', this.check);
    window.removeEventListener('orientationchange', this.check);
    this.overlay.remove();
  }

  /** Portrait sur un écran de taille téléphone ? (voile affiché sinon) */
  private check = (): void => {
    const portrait =
      window.innerHeight > window.innerWidth &&
      Math.min(window.innerWidth, window.innerHeight) <= PHONE_MAX_SHORT_SIDE;
    if (portrait === this.portraitShown) return;
    this.portraitShown = portrait;
    this.overlay.classList.toggle('hidden', !portrait);
    if (portrait) this.callbacks.onPortrait();
    else this.callbacks.onLandscape();
  };
}
