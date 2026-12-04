import * as THREE from 'three';
import { CELL_SIZE } from '../game/config';
import type { PlayerCombatPhase } from '../systems/combat';

/** Couleur du joueur (blanc, comme dans le Bomberman original). */
const PLAYER_COLOR = 0xfafafa;
/** Rayon de la capsule — légèrement plus petit qu'une tuile. */
const RADIUS = CELL_SIZE * 0.3;
/** Longueur du corps cylindrique de la capsule. */
const BODY_LENGTH = CELL_SIZE * 0.25;

/** Cadence du clignotement d'invincibilité : alternance toutes les 0.1s (BM-10). */
const BLINK_PERIOD = 0.1;

/** Hauteur totale du mesh joueur (corps + deux calottes). */
export const PLAYER_MESH_HEIGHT = BODY_LENGTH + RADIUS * 2;

/** Crée le mesh du joueur : une capsule colorée posée sur le sol. */
export function createPlayerMesh(): THREE.Mesh {
  const geometry = new THREE.CapsuleGeometry(RADIUS, BODY_LENGTH, 4, 16);
  const material = new THREE.MeshBasicMaterial({ color: PLAYER_COLOR });
  return new THREE.Mesh(geometry, material);
}

/**
 * Applique les visuels de combat du joueur (BM-10) : rétrécissement pendant
 * l'animation de mort, invisibilité pendant l'attente de respawn et la fin de
 * partie, clignotement pendant l'invincibilité post-respawn.
 */
export function applyPlayerCombatVisuals(
  mesh: THREE.Mesh,
  phase: PlayerCombatPhase,
  deathProgress: number,
  invincibleTimeLeft: number,
): void {
  switch (phase) {
    case 'dying':
      // Le mesh se rétrécit sur toute la durée de l'animation.
      mesh.visible = true;
      mesh.scale.setScalar(Math.max(0, 1 - deathProgress));
      break;

    case 'waiting-respawn':
    case 'dead':
      mesh.visible = false;
      break;

    case 'alive':
      mesh.scale.setScalar(1);
      // Clignotement : cadencé par le temps d'invincibilité restant.
      mesh.visible =
        invincibleTimeLeft <= 0 || Math.floor(invincibleTimeLeft / BLINK_PERIOD) % 2 === 0;
      break;
  }
}
