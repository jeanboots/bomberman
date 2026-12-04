import * as THREE from 'three';
import { CELL_SIZE } from '../game/config';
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

/** Crée le mesh d'un ennemi selon son type : une capsule posée sur le sol. */
export function createEnemyMesh(type: EnemyType): THREE.Mesh {
  const color = type === 'CHASER' ? CHASER_COLOR : PATROL_COLOR;
  const geometry = new THREE.CapsuleGeometry(RADIUS, BODY_LENGTH, 4, 16);
  const material = new THREE.MeshBasicMaterial({ color });
  return new THREE.Mesh(geometry, material);
}

/**
 * Rendu des ennemis — Three.js uniquement dans cette couche.
 * Synchronise les meshes avec la liste des ennemis actifs (clé : id de
 * l'ennemi) et suit leur position interpolée ; un ennemi tué disparaît à la
 * frame suivante.
 */
export class EnemyView {
  readonly group = new THREE.Group();

  private readonly views = new Map<number, THREE.Mesh>();

  constructor(
    private readonly gridWidth: number,
    private readonly gridHeight: number,
  ) {}

  /** Synchronise les meshes avec les ennemis actifs (à appeler chaque frame). */
  sync(enemies: readonly Enemy[]): void {
    const seen = new Set<number>();
    for (const enemy of enemies) {
      seen.add(enemy.id);
      let mesh = this.views.get(enemy.id);
      if (mesh === undefined) {
        mesh = createEnemyMesh(enemy.type);
        this.group.add(mesh);
        this.views.set(enemy.id, mesh);
      }

      // Position monde interpolée : la grille est centrée sur l'origine.
      const pos = tileWorldPosition(enemy.x, enemy.y, this.gridWidth, this.gridHeight);
      mesh.position.set(pos.x, ENEMY_MESH_HEIGHT / 2, pos.z);
    }

    // Retire les meshes des ennemis tués.
    for (const [id, mesh] of [...this.views]) {
      if (!seen.has(id)) {
        this.group.remove(mesh);
        disposeEnemyMesh(mesh);
        this.views.delete(id);
      }
    }
  }

  /** Libère les meshes dynamiques encore présents. */
  dispose(): void {
    for (const mesh of this.views.values()) disposeEnemyMesh(mesh);
    this.views.clear();
  }
}

function disposeEnemyMesh(mesh: THREE.Mesh): void {
  mesh.geometry.dispose();
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of materials) material.dispose();
}
