// Rendu du joueur — Three.js uniquement dans cette couche.
// Mesh capsule colorée, position synchronisée depuis Player.worldPos (logique pure).

import * as THREE from "three";
import type { Player } from "../entities/player";

export class PlayerRenderer {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh;

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 0.35, 4, 16),
      new THREE.MeshLambertMaterial({ color: 0x4da6ff }), // bleu — le joueur
    );
    this.mesh.position.y = 0.4; // capsule verticale posée au-dessus du sol
    this.group.add(this.mesh);
  }

  sync(player: Player): void {
    // worldPos.y (lignes) → Z de Three.js ; X reste X.
    this.group.position.set(player.worldPos.x, 0, player.worldPos.y);
  }
}
