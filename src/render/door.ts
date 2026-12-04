import * as THREE from 'three';
import { CELL_SIZE } from '../game/config';
import type { GridPosition } from '../entities/entity';
import { tileWorldPosition } from './level';

/** État de la porte tel que vu par le rendu (miroir de `DoorSystem`, BM-11). */
export interface DoorRenderState {
  /** Clé ramassée : l'animation d'ouverture a démarré. */
  hasKey: boolean;
  /** Porte entièrement ouverte : le mesh disparaît, la sortie est libre. */
  doorOpen: boolean;
  /** Avancement de l'animation d'ouverture, de 0 à 1. */
  openProgress: number;
}

/** Couleur de la porte (dorée, comme la tuile DOOR de `tiles.ts`). */
const DOOR_COLOR = 0xd4af37;

/**
 * Rendu de la porte de sortie — Three.js uniquement dans cette couche.
 * Un cylindre doré posé sur la tuile DOOR ; quand la clé est ramassée, il se
 * rétracte sur toute la durée de l'ouverture (1s) puis disparaît.
 */
export class DoorView {
  readonly group = new THREE.Group();

  private mesh: THREE.Mesh | null = null;

  constructor(
    gridWidth: number,
    gridHeight: number,
    doorPos: GridPosition | null,
  ) {
    if (doorPos === null) return; // niveau sans porte : rien à rendre
    const geometry = new THREE.CylinderGeometry(CELL_SIZE * 0.35, CELL_SIZE * 0.35, CELL_SIZE, 16);
    const material = new THREE.MeshLambertMaterial({ color: DOOR_COLOR });
    this.mesh = new THREE.Mesh(geometry, material);
    const pos = tileWorldPosition(doorPos.x, doorPos.y, gridWidth, gridHeight);
    // La géométrie est centrée : on la pose sur le sol (y = 0), comme `buildLevel`.
    this.mesh.position.set(pos.x, CELL_SIZE / 2, pos.z);
    this.group.add(this.mesh);
  }

  /** Synchronise la porte avec l'état logique (à appeler chaque frame). */
  sync(state: DoorRenderState): void {
    if (this.mesh === null) return;

    if (state.doorOpen) {
      // Porte ouverte : la sortie est libre, on retire le mesh.
      this.removeMesh();
      return;
    }

    // Ouverture en cours : rétraction 1 → 0 (smoothstep) ; sinon porte pleine.
    const p = state.hasKey ? Math.min(Math.max(state.openProgress, 0), 1) : 0;
    const eased = p * p * (3 - 2 * p);
    this.mesh.scale.setScalar(1 - eased);
  }

  /** Libère le mesh de la porte s'il est encore présent. */
  dispose(): void {
    if (this.mesh !== null) this.removeMesh();
  }

  private removeMesh(): void {
    if (this.mesh === null) return;
    this.group.remove(this.mesh);
    this.mesh.geometry.dispose();
    const materials = Array.isArray(this.mesh.material) ? this.mesh.material : [this.mesh.material];
    for (const material of materials) material.dispose();
    this.mesh = null;
  }
}
