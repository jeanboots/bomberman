import * as THREE from 'three';
import { CELL_SIZE, MAX_DELTA_TIME } from '../game/config';

/** Couleur du joueur (blanc, comme dans le Bomberman original). */
const PLAYER_COLOR = 0xfafafa;
/** Rayon de la capsule — légèrement plus petit qu'une tuile. */
const RADIUS = CELL_SIZE * 0.3;
/** Longueur du corps cylindrique de la capsule. */
const BODY_LENGTH = CELL_SIZE * 0.25;

/** Hauteur totale du mesh joueur (corps + deux calottes). */
export const PLAYER_MESH_HEIGHT = BODY_LENGTH + RADIUS * 2;

/** Crée le mesh du joueur : une capsule colorée posée sur le sol. */
export function createPlayerMesh(): THREE.Mesh {
  const geometry = new THREE.CapsuleGeometry(RADIUS, BODY_LENGTH, 4, 16);
  const material = new THREE.MeshLambertMaterial({ color: PLAYER_COLOR });
  return new THREE.Mesh(geometry, material);
}

/** Fréquence du bobbing (Hz) — cadence de la marche. */
const BOB_FREQUENCY = 3;
/** Amplitude du bobbing (unités monde) — discret, le joueur reste lisible. */
const BOB_AMPLITUDE = CELL_SIZE * 0.06;
/** Vitesse d'amortissement de l'amplitude au démarrage/arrêt du mouvement. */
const BOB_EASE = 14;

/**
 * Bobbing du joueur (BM-16) : léger flottement vertical pendant le
 * déplacement, amorti au repos (pas de « pop » quand la marche démarre ou
 * s'arrête). Le delta est interne via `performance.now()`, comme dans
 * `BombView` et `ItemView` — l'animation est un effet visuel, pas de la
 * logique de jeu.
 */
export class PlayerBob {
  /** Phase du sinus, accumulée pour rester continue quand la fréquence varie. */
  private phase = 0;
  /** Amplitude courante — converge vers `BOB_AMPLITUDE` en marche, 0 au repos. */
  private amplitude = 0;
  private lastTimestamp: number | null = null;

  /** Avance l'animation ; retourne le décalage vertical à ajouter (unités monde). */
  update(moving: boolean): number {
    const now = performance.now();
    const dt = this.lastTimestamp === null ? 0 : Math.min((now - this.lastTimestamp) / 1000, MAX_DELTA_TIME);
    this.lastTimestamp = now;

    // Amortissement exponentiel vers la cible (lissé sur ~1/BOB_EASE s).
    const target = moving ? BOB_AMPLITUDE : 0;
    this.amplitude += (target - this.amplitude) * Math.min(1, dt * BOB_EASE);
    if (!moving && this.amplitude < 0.0005) {
      this.amplitude = 0;
      return 0;
    }

    this.phase += dt * BOB_FREQUENCY * Math.PI * 2;
    return Math.sin(this.phase) * this.amplitude;
  }
}
