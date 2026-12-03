import * as THREE from 'three';
import { CELL_SIZE } from '../game/config';
import type { LevelData } from '../levels/level';
import { createTileMesh } from './tiles';

/**
 * Position monde du centre d'une tuile : la grille est centrée sur l'origine,
 * comme le sol et les lignes de `GameRenderer` (ligne 0 en haut de l'écran).
 * Exposé aux autres systèmes pour placer leurs entités (joueur, bombes…).
 */
export function tileWorldPosition(x: number, y: number, width: number, height: number): THREE.Vector3 {
  return new THREE.Vector3(
    -width * CELL_SIZE / 2 + x * CELL_SIZE + CELL_SIZE / 2,
    0,
    -height * CELL_SIZE / 2 + y * CELL_SIZE + CELL_SIZE / 2,
  );
}

/**
 * Génère le niveau 3D à partir des données JSON typées : un mesh Three.js par
 * tuile (sauf EMPTY), posé sur le sol. Retourne un `Group` à ajouter à la scène.
 */
export function buildLevel(data: LevelData): THREE.Group {
  const group = new THREE.Group();
  populateLevel(group, data);
  return group;
}

/**
 * Reconstruit tout le contenu d'un groupe de niveau existant (chargement du
 * niveau suivant, BM-12) : retire les meshes précédents et libère leurs
 * ressources avant de poser ceux du nouveau niveau.
 */
export function rebuildLevel(group: THREE.Group, data: LevelData): void {
  for (const child of [...group.children]) {
    group.remove(child);
    disposeTileMesh(child as THREE.Mesh);
  }
  populateLevel(group, data);
}

/** Pose un mesh par tuile (sauf EMPTY et DOOR, rendue par `DoorView`). */
function populateLevel(group: THREE.Group, data: LevelData): void {
  for (let y = 0; y < data.height; y++) {
    for (let x = 0; x < data.width; x++) {
      const type = data.tiles[y][x];
      if (type === 'EMPTY') continue;
      // La porte est rendue par `DoorView` (BM-11) : elle s'anime à l'ouverture.
      if (type === 'DOOR') continue;

      const mesh = createTileMesh(type);
      mesh.position.copy(tileWorldPosition(x, y, data.width, data.height));
      // La géométrie est centrée : on la pose sur le sol (y = 0).
      mesh.position.y += CELL_SIZE / 2;
      // Repère de la tuile pour les systèmes qui doivent la retrouver
      // (ex. retrait du mesh quand une explosion détruit un bloc).
      mesh.userData = { tile: type, x, y };
      group.add(mesh);
    }
  }
}

/** Libère la géométrie et le(s) matériau(x) d'un mesh de tuile. */
function disposeTileMesh(mesh: THREE.Mesh): void {
  mesh.geometry.dispose();
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of materials) material.dispose();
}

/**
 * Retire le mesh d'une tuile du groupe de niveau (bloc DESTRUCTIBLE détruit par
 * une explosion) et libère sa géométrie/matériau.
 */
export function removeTileMesh(group: THREE.Group, x: number, y: number): void {
  for (const child of group.children) {
    if (child.userData.x !== x || child.userData.y !== y) continue;
    group.remove(child);
    disposeTileMesh(child as THREE.Mesh);
    return;
  }
}
