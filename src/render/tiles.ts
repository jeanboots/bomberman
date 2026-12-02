import * as THREE from 'three';
import { CELL_SIZE } from '../game/config';
import type { TileType } from '../levels/level';

/**
 * Rendu des tuiles — Three.js uniquement dans cette couche.
 * Meshes individuels d'abord (clarté) ; optimisation InstancedMesh plus tard.
 */

type RenderableTile = Exclude<TileType, 'EMPTY'>;

/** Géométrie par type : forme et taille distinctes pour chaque tuile. */
const GEOMETRIES: Record<RenderableTile, () => THREE.BufferGeometry> = {
  // Pierre grise-bleu — bloc plein de la bordure et des piliers.
  INDESTRUCTIBLE: () => new THREE.BoxGeometry(CELL_SIZE * 0.96, CELL_SIZE, CELL_SIZE * 0.96),
  // Brique brune — légèrement en retrait (le sol reste visible entre les blocs).
  DESTRUCTIBLE: () => new THREE.BoxGeometry(CELL_SIZE * 0.85, CELL_SIZE, CELL_SIZE * 0.85),
  // Porte dorée — cylindre, coin haut-droit de la grille.
  DOOR: () => new THREE.CylinderGeometry(CELL_SIZE * 0.35, CELL_SIZE * 0.35, CELL_SIZE, 16),
  // Bloc vert qui cache la clé.
  KEY_BLOCK: () => new THREE.BoxGeometry(CELL_SIZE * 0.7, CELL_SIZE, CELL_SIZE * 0.7),
};

/** Couleur par type (matériaux non éclairés, comme le sol). */
const COLORS: Record<RenderableTile, number> = {
  INDESTRUCTIBLE: 0x6b6b8f,
  DESTRUCTIBLE: 0xb5793a,
  DOOR: 0xd4af37,
  KEY_BLOCK: 0x2e8b57,
};

/** Crée le mesh d'une tuile (sauf EMPTY) : géométrie + couleur propres au type. */
export function createTileMesh(type: RenderableTile): THREE.Mesh {
  const geometry = GEOMETRIES[type]();
  const material = new THREE.MeshBasicMaterial({ color: COLORS[type] });
  return new THREE.Mesh(geometry, material);
}
