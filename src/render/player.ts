import * as THREE from 'three';
import { CELL_SIZE } from '../game/config';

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
  const material = new THREE.MeshBasicMaterial({ color: PLAYER_COLOR });
  return new THREE.Mesh(geometry, material);
}
