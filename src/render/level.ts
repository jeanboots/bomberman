// buildLevel — génère le niveau 3D à partir des données du MapSystem.

import * as THREE from "three";
import { MapSystem } from "../systems/map";
import { createTileMesh, TILE_SIZE } from "./tiles";

export class LevelRenderer {
  readonly group = new THREE.Group();
  private readonly map: MapSystem;
  private readonly tileMeshes = new Map<string, THREE.Mesh>();

  constructor(map: MapSystem) {
    this.map = map;
    this.buildLevel();
  }

  // Crée un mesh Three.js par tuile (couleur/géométrie distincte par type).
  buildLevel(): void {
    for (const child of [...this.group.children]) this.group.remove(child);
    this.tileMeshes.clear();

    for (let y = 0; y < this.map.height; y++) {
      for (let x = 0; x < this.map.width; x++) {
        const type = this.map.tileAt(x, y);
        if (!type || type === "EMPTY") continue;
        const mesh = createTileMesh(type);
        mesh.position.copy(this.worldPos(x, y));
        this.group.add(mesh);
        this.tileMeshes.set(this.key(x, y), mesh);
      }
    }
  }

  // Position monde d'une tuile : la grille est centrée sur l'origine.
  worldPos(x: number, y: number): THREE.Vector3 {
    return new THREE.Vector3(
      -this.map.width * TILE_SIZE * 0.5 + x * TILE_SIZE + TILE_SIZE * 0.5,
      0,
      -this.map.height * TILE_SIZE * 0.5 + y * TILE_SIZE + TILE_SIZE * 0.5,
    );
  }

  // Retire le mesh d'une tuile détruite (appelé par le système d'explosions).
  removeTile(x: number, y: number): void {
    const mesh = this.tileMeshes.get(this.key(x, y));
    if (!mesh) return;
    this.group.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    this.tileMeshes.delete(this.key(x, y));
  }

  private key(x: number, y: number): string {
    return `${x},${y}`;
  }
}
