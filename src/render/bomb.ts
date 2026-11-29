// Rendu des bombes — Three.js uniquement dans cette couche.
// Sphère noire + mèche, pulsation (échelle) qui s'accélère vers la détonation.

import * as THREE from "three";
import type { Bomb } from "../entities/bomb";
import type { MapSystem } from "../systems/map";
import { tileWorldPos } from "../entities/player";

interface BombView {
  mesh: THREE.Group;
  phase: number; // phase de la pulsation, accumulée entre les frames
}

export class BombRenderer {
  readonly group = new THREE.Group();
  private readonly map: MapSystem;
  private readonly views = new Map<string, BombView>();
  private lastTime = performance.now();

  constructor(map: MapSystem) {
    this.map = map;
  }

  // Synchronise les mesh avec la liste des bombes actives ; crée/retire au besoin.
  sync(bombs: readonly Bomb[]): void {
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    const seen = new Set<string>();
    for (const bomb of bombs) {
      const key = `${bomb.x},${bomb.y}`;
      seen.add(key);
      let view = this.views.get(key);
      if (!view) {
        const mesh = this.createBombMesh();
        this.group.add(mesh);
        view = { mesh, phase: 0 };
        this.views.set(key, view);
      }
      const p = tileWorldPos(bomb.x, bomb.y, this.map.width, this.map.height);
      view.mesh.position.set(p.x, 0, p.y);

      // Pulsation : la fréquence augmente avec la progression du décompte
      // (~1.5 Hz au départ → ~7.5 Hz à l'expiration) — phase accumulée.
      const freq = 1.5 + bomb.progress * 6;
      view.phase += freq * dt;
      const scale = 1 + 0.12 * Math.sin(2 * Math.PI * view.phase);
      view.mesh.scale.setScalar(scale);
    }

    for (const [key, view] of [...this.views]) {
      if (!seen.has(key)) {
        this.group.remove(view.mesh);
        disposeGroup(view.mesh);
        this.views.delete(key);
      }
    }
  }

  private createBombMesh(): THREE.Group {
    const bomb = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 20, 16),
      new THREE.MeshLambertMaterial({ color: 0x1f1f1f }), // sphère noire
    );
    body.position.y = 0.3;
    bomb.add(body);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 0.14, 12),
      new THREE.MeshLambertMaterial({ color: 0xd4af37 }), // mèche dorée
    );
    cap.position.y = 0.6;
    bomb.add(cap);
    return bomb;
  }
}

function disposeGroup(group: THREE.Group): void {
  for (const child of group.children) {
    const mesh = child as THREE.Mesh;
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
}
