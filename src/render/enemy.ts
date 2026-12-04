import * as THREE from 'three';
import { CELL_SIZE, MAX_DELTA_TIME } from '../game/config';
import type { Enemy } from '../entities/enemy';
import type { EnemyType } from '../levels/level';
import { tileWorldPosition } from './level';

/** Couleur du Patrol : rouge brique (comme le Pinko de l'original). */
const PATROL_COLOR = 0xc0392b;
/** Couleur du Chaser : violet — le distingue du Patrol à l'écran (BM-09). */
const CHASER_COLOR = 0x8e44ad;
/** Rayon de la capsule — légèrement plus petit qu'une tuile. */
const RADIUS = CELL_SIZE * 0.28;
/** Longueur du corps cylindrique de la capsule. */
const BODY_LENGTH = CELL_SIZE * 0.25;

/** Hauteur totale du mesh ennemi (corps + deux calottes). */
export const ENEMY_MESH_HEIGHT = BODY_LENGTH + RADIUS * 2;

/** Fréquence de pulsation des ennemis (Hz) — respiration menaçante (BM-16). */
const PULSE_FREQUENCY = 1.6;
/** Amplitude de la pulsation (échelle du mesh, ±7 %). */
const PULSE_AMPLITUDE = 0.07;

/** Crée le mesh d'un ennemi selon son type : une capsule posée sur le sol. */
export function createEnemyMesh(type: EnemyType): THREE.Mesh {
  const color = type === 'CHASER' ? CHASER_COLOR : PATROL_COLOR;
  const geometry = new THREE.CapsuleGeometry(RADIUS, BODY_LENGTH, 4, 16);
  const material = new THREE.MeshBasicMaterial({ color });
  return new THREE.Mesh(geometry, material);
}

interface EnemyVisual {
  mesh: THREE.Mesh;
  /** Phase de la pulsation — aléatoire à la création pour désynchroniser les ennemis. */
  phase: number;
}

/**
 * Rendu des ennemis — Three.js uniquement dans cette couche.
 * Synchronise les meshes avec la liste des ennemis actifs (clé : id de
 * l'ennemi) et suit leur position interpolée ; un ennemi tué disparaît à la
 * frame suivante. Chaque ennemi pulse doucement (BM-16) pour signaler qu'il
 * est vivant ; le delta de la pulsation est interne, comme dans `BombView`.
 */
export class EnemyView {
  readonly group = new THREE.Group();

  private readonly views = new Map<number, EnemyVisual>();
  private lastTimestamp: number | null = null;

  constructor(
    private readonly gridWidth: number,
    private readonly gridHeight: number,
  ) {}

  /** Synchronise les meshes avec les ennemis actifs (à appeler chaque frame). */
  sync(enemies: readonly Enemy[]): void {
    // Delta interne : la pulsation est un effet visuel, pas de la logique de jeu.
    const now = performance.now();
    const dt = this.lastTimestamp === null ? 0 : Math.min((now - this.lastTimestamp) / 1000, MAX_DELTA_TIME);
    this.lastTimestamp = now;

    const seen = new Set<number>();
    for (const enemy of enemies) {
      seen.add(enemy.id);
      let view = this.views.get(enemy.id);
      if (view === undefined) {
        view = { mesh: createEnemyMesh(enemy.type), phase: Math.random() * Math.PI * 2 };
        this.group.add(view.mesh);
        this.views.set(enemy.id, view);
      }

      // Position monde interpolée : la grille est centrée sur l'origine.
      const pos = tileWorldPosition(enemy.x, enemy.y, this.gridWidth, this.gridHeight);
      view.mesh.position.set(pos.x, ENEMY_MESH_HEIGHT / 2, pos.z);

      // Pulsation douce (échelle 1 ± PULSE_AMPLITUDE).
      view.phase += dt * PULSE_FREQUENCY * Math.PI * 2;
      view.mesh.scale.setScalar(1 + PULSE_AMPLITUDE * Math.sin(view.phase));
    }

    // Retire les meshes des ennemis tués.
    for (const [id, view] of [...this.views]) {
      if (!seen.has(id)) {
        this.group.remove(view.mesh);
        disposeEnemyMesh(view.mesh);
        this.views.delete(id);
      }
    }
  }

  /** Libère les meshes dynamiques encore présents. */
  dispose(): void {
    for (const view of this.views.values()) disposeEnemyMesh(view.mesh);
    this.views.clear();
  }
}

function disposeEnemyMesh(mesh: THREE.Mesh): void {
  mesh.geometry.dispose();
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of materials) material.dispose();
}
