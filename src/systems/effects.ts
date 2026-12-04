import type { TileType } from '../levels/level';

/**
 * Effets visuels « juice » (BM-16) — logique pure TypeScript (testable, sans
 * Three.js). Le rendu des particules est fait par `EffectsView` (`src/render/`)
 * à partir de l'état exposé ici ; le screen shake est appliqué à la caméra par
 * `GameRenderer.setCameraShake`.
 *
 * Deux mécanismes :
 * - un **pool de particules** borné (`MAX_PARTICLES`) : explosions, débris de
 *   blocs détruits et morts d'ennemis y ajoutent des nuages ; au-delà de la
 *   borne, les nouvelles particules sont ignorées (pas de régression perf).
 * - un **screen shake** : chaque explosion déclenche un tremblement de caméra
 *   amorti sur `SHAKE_DURATION` (0.3 s).
 */

/** Nombre maximal de particules actives simultanément — borne la charge GPU (BM-16). */
export const MAX_PARTICLES = 300;

/** Durée d'amortissement du screen shake, en secondes. */
export const SHAKE_DURATION = 0.3;

/** Intensité du tremblement par explosion (unités monde ≈ fraction de tuile). */
export const EXPLOSION_SHAKE_INTENSITY = 0.14;

/** Ralenti des particules par seconde (frottement) — les nuages s'essoufflent vite. */
const PARTICLE_DRAG = 3;

/** Particule dans le plan XZ (vue de dessus) — données pures, rendues par `EffectsView`. */
export interface Particle {
  /** Position monde (unités monde, grille centrée sur l'origine). */
  x: number;
  z: number;
  /** Vitesse en unités monde/seconde. */
  vx: number;
  vz: number;
  /** Temps de vie restant (secondes). */
  life: number;
  /** Durée de vie initiale — sert au fondu dans le rendu. */
  maxLife: number;
  /** Couleur de base, composantes [0..1]. */
  r: number;
  g: number;
  b: number;
  /** Taille en pixels CSS (échelle par `devicePixelRatio` dans le rendu). */
  size: number;
}

/** Paramètres d'un nuage de particules (compteur, vitesses, durées, couleurs). */
interface BurstPreset {
  count: number;
  minSpeed: number;
  maxSpeed: number;
  minLife: number;
  maxLife: number;
  minSize: number;
  maxSize: number;
  /** Palette : chaque particule tire une couleur au hasard dans la liste. */
  colors: readonly (readonly [number, number, number])[];
}

/** Nuage de l'explosion elle-même : étincelles chaudes (blanc → jaune → orange). */
const EXPLOSION_BURST: BurstPreset = {
  count: 24,
  minSpeed: 1.2,
  maxSpeed: 3.4,
  minLife: 0.35,
  maxLife: 0.6,
  minSize: 6,
  maxSize: 13,
  colors: [
    [1.0, 0.93, 0.75], // blanc chaud
    [1.0, 0.8, 0.25], // jaune
    [1.0, 0.45, 0.1], // orange
  ],
};

/** Débris d'un bloc DESTRUCTIBLE : tons de brique (couleurs proches du tile). */
const BRICK_DEBRIS: BurstPreset = {
  count: 12,
  minSpeed: 0.7,
  maxSpeed: 2.2,
  minLife: 0.4,
  maxLife: 0.7,
  minSize: 4,
  maxSize: 9,
  colors: [
    [0.76, 0.48, 0.22],
    [0.62, 0.38, 0.18],
    [0.5, 0.3, 0.14],
  ],
};

/** Débris d'un KEY_BLOCK : tons teal (couleurs proches du tile). */
const KEY_BLOCK_DEBRIS: BurstPreset = {
  count: 12,
  minSpeed: 0.7,
  maxSpeed: 2.2,
  minLife: 0.4,
  maxLife: 0.7,
  minSize: 4,
  maxSize: 9,
  colors: [
    [0.12, 0.63, 0.52],
    [0.09, 0.5, 0.4],
    [0.07, 0.4, 0.32],
  ],
};

/** Volée de la mort d'un ennemi : rouge/orange (couleurs proches de l'ennemi). */
const DEATH_BURST: BurstPreset = {
  count: 16,
  minSpeed: 0.8,
  maxSpeed: 2.4,
  minLife: 0.35,
  maxLife: 0.6,
  minSize: 5,
  maxSize: 11,
  colors: [
    [0.95, 0.4, 0.25],
    [1.0, 0.6, 0.2],
    [0.85, 0.25, 0.2],
  ],
};

/** Tirage uniforme dans [min..max]. */
function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Système d'effets visuels : pool de particules borné + screen shake.
 * Branché par `main.ts` sur les événements du bus (`explosion:start`,
 * `tile:destroyed`, `enemy:killed`) ; `update` est appelé chaque frame comme
 * les autres systèmes.
 */
export class EffectsSystem {
  private readonly particles: Particle[] = [];

  /** Temps restant d'amortissement du tremblement (secondes). */
  private shakeRemaining = 0;
  /** Amplitude courante du tremblement (unités monde). */
  private shakeIntensity = 0;

  /** Particules actives (lecture seule, pour le rendu). */
  get activeParticles(): readonly Particle[] {
    return this.particles;
  }

  /** Décalage X de la caméra dû au screen shake (0 = pas de tremblement). */
  get shakeOffsetX(): number {
    if (this.shakeRemaining <= 0) return 0;
    const t = SHAKE_DURATION - this.shakeRemaining;
    // Enveloppe quadratique : le tremblement s'amortit sur `SHAKE_DURATION`.
    const env = this.shakeIntensity * (this.shakeRemaining / SHAKE_DURATION) ** 2;
    // Deux sinusoïdes de fréquences différentes : mouvement organique, pas circulaire.
    return env * (Math.sin(t * 47.3) * 0.6 + Math.sin(t * 23.9 + 1.7) * 0.4);
  }

  /** Décalage Z de la caméra dû au screen shake (0 = pas de tremblement). */
  get shakeOffsetZ(): number {
    if (this.shakeRemaining <= 0) return 0;
    const t = SHAKE_DURATION - this.shakeRemaining;
    const env = this.shakeIntensity * (this.shakeRemaining / SHAKE_DURATION) ** 2;
    return env * (Math.sin(t * 41.1 + 2.9) * 0.6 + Math.sin(t * 19.7 + 4.3) * 0.4);
  }

  /** Avance les particules (déplacement, frottement, durée de vie) et le shake. */
  update(dt: number): void {
    if (this.shakeRemaining > 0) {
      this.shakeRemaining -= dt;
      if (this.shakeRemaining <= 0) {
        this.shakeRemaining = 0;
        this.shakeIntensity = 0;
      }
    }

    const drag = Math.max(0, 1 - PARTICLE_DRAG * dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        // Swap-pop : retire la particule sans décaler tout le tableau.
        const last = this.particles.pop()!;
        if (i < this.particles.length) this.particles[i] = last;
        continue;
      }
      p.vx *= drag;
      p.vz *= drag;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
    }
  }

  /** Retire toutes les particules et arrête le tremblement (nouveau niveau, BM-12). */
  clear(): void {
    this.particles.length = 0;
    this.shakeRemaining = 0;
    this.shakeIntensity = 0;
  }

  /** Nuage d'étincelles à la détonation d'une bombe (position monde XZ). */
  spawnExplosionBurst(x: number, z: number): void {
    this.spawnBurst(x, z, EXPLOSION_BURST);
  }

  /** Débris d'un bloc détruit par une explosion (couleurs selon le type de tile). */
  spawnDebrisBurst(x: number, z: number, type: TileType): void {
    this.spawnBurst(x, z, type === 'KEY_BLOCK' ? KEY_BLOCK_DEBRIS : BRICK_DEBRIS);
  }

  /** Volée rouge à la mort d'un ennemi (position monde XZ de sa tuile). */
  spawnDeathBurst(x: number, z: number): void {
    this.spawnBurst(x, z, DEATH_BURST);
  }

  /** Déclenche un tremblement de caméra : l'amortissement repart sur `SHAKE_DURATION`. */
  addShake(intensity: number): void {
    // Plusieurs explosions rapprochées : on garde la plus forte, pas une somme.
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeRemaining = SHAKE_DURATION;
  }

  /** Ajoute un nuage radial de `preset.count` particules (borné par `MAX_PARTICLES`). */
  private spawnBurst(x: number, z: number, preset: BurstPreset): void {
    for (let i = 0; i < preset.count; i++) {
      if (this.particles.length >= MAX_PARTICLES) return; // borne dure (BM-16)
      const angle = Math.random() * Math.PI * 2;
      const speed = rand(preset.minSpeed, preset.maxSpeed);
      const life = rand(preset.minLife, preset.maxLife);
      const color = preset.colors[Math.floor(Math.random() * preset.colors.length)];
      this.particles.push({
        x,
        z,
        vx: Math.cos(angle) * speed,
        vz: Math.sin(angle) * speed,
        life,
        maxLife: life,
        r: color[0],
        g: color[1],
        b: color[2],
        size: rand(preset.minSize, preset.maxSize),
      });
    }
  }
}
