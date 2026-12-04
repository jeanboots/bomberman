import type { LevelData } from '../levels/level';
import { LEVEL_FADE_DURATION } from '../game/config';
import { bus } from '../game/events';

/** Phases de la progression de niveaux (BM-12). */
export type LevelPhase = 'playing' | 'fading-out' | 'fading-in' | 'victory';

/**
 * Progression de niveaux (BM-12) — machine à états, logique pure TypeScript.
 *
 * Le jeu embarque une liste ordonnée de niveaux (L1 → L3, difficulté croissante).
 * Quand le joueur traverse la porte ouverte (`onDoorCrossed`), la transition
 * démarre : fondu vers le noir (`fading-out`, `LEVEL_FADE_DURATION` s) — à son
 * terme, soit `level:change` est émis pour charger le niveau suivant puis le
 * fondu d'entrée (`fading-in`) se fait, soit `game:victory` est émis (dernier
 * niveau, hook BM-13) et le monde reste gelé sur écran noir.
 *
 * Pendant les phases de transition le monde est gelé : c'est à l'appelant
 * (`main.ts`) de n'avancer que `update(dt)` de ce système et de sauter les
 * autres systèmes tant que `isPlaying` est faux. L'opacité du voile de fondu
 * est lue via `fadeProgress`.
 */
export class LevelManager {
  private currentPhase: LevelPhase = 'playing';
  /** Temps écoulé dans la phase de fondu en cours (secondes). */
  private fadeElapsed = 0;
  private currentIndex = 0;

  constructor(private readonly levels: readonly LevelData[]) {
    if (levels.length === 0) throw new Error('LevelManager : au moins un niveau est requis');
  }

  /** Niveau courant. */
  get current(): LevelData {
    return this.levels[this.currentIndex];
  }

  /** Numéro du niveau courant, à partir de 1 (pour le HUD). */
  get levelNumber(): number {
    return this.currentIndex + 1;
  }

  /** Nombre total de niveaux. */
  get levelCount(): number {
    return this.levels.length;
  }

  /** `true` si le niveau courant est le dernier. */
  get isLastLevel(): boolean {
    return this.currentIndex === this.levels.length - 1;
  }

  /** Phase courante de la progression. */
  get phase(): LevelPhase {
    return this.currentPhase;
  }

  /** `true` quand le monde est animable (hors transitions et victoire). */
  get isPlaying(): boolean {
    return this.currentPhase === 'playing';
  }

  /** Opacité du voile de fondu : 0 = invisible, 1 = écran noir. */
  get fadeProgress(): number {
    switch (this.currentPhase) {
      case 'playing':
        return 0;
      case 'victory':
        return 1;
      case 'fading-out':
        return Math.min(this.fadeElapsed / LEVEL_FADE_DURATION, 1);
      case 'fading-in':
        return 1 - Math.min(this.fadeElapsed / LEVEL_FADE_DURATION, 1);
    }
  }

  /**
   * Avance la machine à états de `dt` secondes. À appeler chaque frame, y
   * compris quand le monde est gelé (c'est lui qui pilote les transitions).
   */
  update(dt: number): void {
    if (this.currentPhase !== 'fading-out' && this.currentPhase !== 'fading-in') return;

    this.fadeElapsed += dt;
    if (this.fadeElapsed < LEVEL_FADE_DURATION) return;

    if (this.currentPhase === 'fading-out') {
      if (this.isLastLevel) {
        // Dernier niveau terminé : victoire (hook BM-13), monde gelé sur noir.
        this.currentPhase = 'victory';
        bus.emit('game:victory', { level: this.levelNumber });
        return;
      }
      // Niveau suivant : l'appelant recharge le monde sur `level:change`
      // (synchronement), puis le fondu d'entrée se fait dessus.
      this.currentIndex += 1;
      bus.emit('level:change', { index: this.currentIndex, level: this.current });
      this.currentPhase = 'fading-in';
    } else {
      this.currentPhase = 'playing';
    }
    this.fadeElapsed = 0;
  }

  /**
   * Rejoue depuis le premier niveau (BM-13) : index remis à 0, phase
   * `playing`, compteur de fondu à zéro. L'appelant recharge le monde.
   */
  reset(): void {
    this.currentIndex = 0;
    this.currentPhase = 'playing';
    this.fadeElapsed = 0;
  }

  /**
   * Le joueur a traversé la porte ouverte : démarre le fondu de sortie.
   * Ignoré hors phase `playing` (une seule transition à la fois).
   */
  onDoorCrossed(): void {
    if (this.currentPhase !== 'playing') return;
    this.currentPhase = 'fading-out';
    this.fadeElapsed = 0;
  }
}
