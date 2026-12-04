import * as THREE from 'three';
import { CELL_SIZE, MAX_DELTA_TIME } from '../game/config';
import type { Bomb } from '../entities/bomb';
import { tileWorldPosition } from './level';

/** Couleur du corps de la bombe (noir, comme l'original). */
const BOMB_COLOR = 0x2b2b2b;
/** Couleur de la mèche (doré). */
const FUSE_COLOR = 0xd4af37;
/** Rayon du corps — légèrement plus petit qu'une tuile. */
const BODY_RADIUS = CELL_SIZE * 0.3;

/** Fréquence de pulsation au placement (Hz) et à l'expiration : elle accélère vers la détonation. */
const PULSE_FREQ_START = 1.5;
const PULSE_FREQ_END = 7.5;
/** Amplitude de la pulsation (échelle du mesh). */
const PULSE_AMPLITUDE = 0.12;

interface BombVisual {
  mesh: THREE.Group;
  /** Phase accumulée de la pulsation — continue quand la fréquence change. */
  phase: number;
}

/** Crée le mesh d'une bombe : sphère noire + mèche dorée, posée sur le sol (y = 0). */
export function createBombMesh(): THREE.Group {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(BODY_RADIUS, 20, 16),
    new THREE.MeshLambertMaterial({ color: BOMB_COLOR }),
  );
  body.position.y = BODY_RADIUS; // la géométrie est centrée : on la pose sur le sol

  const fuse = new THREE.Mesh(
    new THREE.CylinderGeometry(CELL_SIZE * 0.08, CELL_SIZE * 0.12, CELL_SIZE * 0.14, 12),
    new THREE.MeshLambertMaterial({ color: FUSE_COLOR }),
  );
  fuse.position.y = BODY_RADIUS * 2 + CELL_SIZE * 0.03;

  group.add(body, fuse);
  return group;
}

/**
 * Rendu des bombes — Three.js uniquement dans cette couche.
 * Synchronise les meshes avec la liste des bombes actives (crée/retire au
 * besoin) et anime la pulsation dont la fréquence accélère vers la détonation.
 */
export class BombView {
  readonly group = new THREE.Group();

  private readonly views = new Map<string, BombVisual>();
  private lastTimestamp: number | null = null;

  constructor(
    private readonly gridWidth: number,
    private readonly gridHeight: number,
  ) {}

  /** Synchronise les meshes avec les bombes actives (à appeler chaque frame). */
  sync(bombs: readonly Bomb[]): void {
    // Delta interne : la pulsation est un effet visuel, pas de la logique de jeu.
    const now = performance.now();
    const dt = this.lastTimestamp === null ? 0 : Math.min((now - this.lastTimestamp) / 1000, MAX_DELTA_TIME);
    this.lastTimestamp = now;

    const seen = new Set<string>();
    for (const bomb of bombs) {
      const key = `${bomb.x},${bomb.y}`;
      seen.add(key);
      let view = this.views.get(key);
      if (view === undefined) {
        view = { mesh: createBombMesh(), phase: 0 };
        this.group.add(view.mesh);
        this.views.set(key, view);
      }

      const pos = tileWorldPosition(bomb.x, bomb.y, this.gridWidth, this.gridHeight);
      view.mesh.position.set(pos.x, 0, pos.z);

      // Pulsation : la fréquence augmente avec le décompte (1.5 → 7.5 Hz).
      const freq = PULSE_FREQ_START + (PULSE_FREQ_END - PULSE_FREQ_START) * bomb.progress;
      view.phase += freq * dt;
      const scale = 1 + PULSE_AMPLITUDE * Math.sin(2 * Math.PI * view.phase);
      view.mesh.scale.setScalar(scale);
    }

    // Retire les meshes des bombes détonées (ou retirées).
    for (const [key, view] of [...this.views]) {
      if (!seen.has(key)) {
        this.group.remove(view.mesh);
        disposeBombMesh(view.mesh);
        this.views.delete(key);
      }
    }
  }

  /** Libère les meshes dynamiques encore présents. */
  dispose(): void {
    for (const view of this.views.values()) disposeBombMesh(view.mesh);
    this.views.clear();
  }
}

function disposeBombMesh(mesh: THREE.Group): void {
  mesh.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) material.dispose();
    }
  });
}
