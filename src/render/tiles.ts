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

/**
 * Couleur par type (BM-16) : teintes plus saturées et éloignées entre elles —
 * pierre froide, brique chaude, teal pour le bloc-clé (le vert d'origine se
 * fondait dans le sol). La porte reste dorée.
 */
const COLORS: Record<RenderableTile, number> = {
  INDESTRUCTIBLE: 0x7683a8, // pierre ardoise bleutée
  DESTRUCTIBLE: 0xc0742f, // brique orange-brun
  DOOR: 0xd4af37, // or
  KEY_BLOCK: 0x18a085, // teal — bien distinct du sol vert
};

/** Crée le mesh d'une tuile (sauf EMPTY) : géométrie + couleur propres au type. */
export function createTileMesh(type: RenderableTile): THREE.Mesh {
  const geometry = GEOMETRIES[type]();
  const material = new THREE.MeshLambertMaterial({ color: COLORS[type] });
  return new THREE.Mesh(geometry, material);
}
