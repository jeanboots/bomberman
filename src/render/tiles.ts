// Rendu des tuiles — Three.js uniquement dans cette couche.
// Meshes individuels d'abord (clarté) ; optimisation InstancedMesh plus tard.

import * as THREE from "three";
import type { TileType } from "../systems/map";

export const TILE_SIZE = 1; // 1 unité par case

const GEOMETRIES: Record<TileType, () => THREE.BufferGeometry> = {
  EMPTY: () => new THREE.PlaneGeometry(0.001, 0.001), // jamais instancié
  INDESTRUCTIBLE: () => new THREE.BoxGeometry(TILE_SIZE * 0.96, TILE_SIZE * 0.96, TILE_SIZE * 0.96),
  DESTRUCTIBLE: () => new THREE.BoxGeometry(TILE_SIZE * 0.82, TILE_SIZE * 0.82, TILE_SIZE * 0.82),
  DOOR: () => new THREE.CylinderGeometry(TILE_SIZE * 0.35, TILE_SIZE * 0.35, TILE_SIZE * 0.9, 16),
  KEY_BLOCK: () => new THREE.BoxGeometry(TILE_SIZE * 0.7, TILE_SIZE * 0.7, TILE_SIZE * 0.7),
};

const COLORS: Record<TileType, number> = {
  EMPTY: 0x000000,
  INDESTRUCTIBLE: 0x6b6b8f, // pierre grise-bleu
  DESTRUCTIBLE: 0xb5793a, // brique brune
  DOOR: 0xd4af37, // or — porte de sortie (coin haut-droit)
  KEY_BLOCK: 0x2e8b57, // vert — bloc qui cache la clé
};

export function createTileMesh(type: TileType): THREE.Mesh {
  const geometry = GEOMETRIES[type]();
  const material = new THREE.MeshLambertMaterial({ color: COLORS[type] });
  return new THREE.Mesh(geometry, material);
}
