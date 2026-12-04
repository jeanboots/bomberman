import * as THREE from 'three';
import { CELL_SIZE, MAX_DELTA_TIME } from '../game/config';
import type { Item, ItemType } from '../entities/item';
import { tileWorldPosition } from './level';

/**
 * Rendu des items au sol — Three.js uniquement dans cette couche.
 * Chaque type a une forme ET une couleur distinctes (silhouettes vues de dessus
 * différentes : cercle / carré / triangle / anneau) pour les reconnaître d'un
 * coup d'œil.
 */

/** Couleur par type d'item. */
const ITEM_COLORS: Record<ItemType, number> = {
  BOMB_PLUS: 0x2b2b2b, // noir — mini-bombe
  RANGE_PLUS: 0xff6b35, // orange — portée
  SPEED: 0x35c8ff, // cyan — vitesse
  KEY: 0xffd700, // or — clé
};

/** Géométrie par type d'item (silhouette distincte vue de dessus). */
const ITEM_GEOMETRIES: Record<ItemType, () => THREE.BufferGeometry> = {
  BOMB_PLUS: () => new THREE.SphereGeometry(CELL_SIZE * 0.22, 16, 12), // cercle
  RANGE_PLUS: () => new THREE.BoxGeometry(CELL_SIZE * 0.4, CELL_SIZE * 0.4, CELL_SIZE * 0.4), // carré
  SPEED: () => new THREE.TetrahedronGeometry(CELL_SIZE * 0.26), // triangle
  KEY: () => {
    const geometry = new THREE.TorusGeometry(CELL_SIZE * 0.18, CELL_SIZE * 0.05, 8, 20);
    // À plat sur le sol : l'anneau se lit comme un cercle vu de dessus.
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  },
};

/** Crée le mesh d'un item selon son type (couleur + forme distinctes). */
export function createItemMesh(type: ItemType): THREE.Mesh {
  const geometry = ITEM_GEOMETRIES[type]();
  const material = new THREE.MeshLambertMaterial({ color: ITEM_COLORS[type] });
  return new THREE.Mesh(geometry, material);
}

interface ItemVisual {
  mesh: THREE.Mesh;
  /** Type de l'item affiché — permet de recréer le mesh si la tuile change d'item. */
  type: ItemType;
  /** Phase du flottement (aléatoire à la création pour désynchroniser les items). */
  phase: number;
}

/** Hauteur de base au-dessus du sol + paramètres du flottement (Hz / amplitude). */
const BASE_HEIGHT = CELL_SIZE * 0.25;
const BOB_FREQUENCY = 1.2;
const BOB_AMPLITUDE = CELL_SIZE * 0.08;

/**
 * Synchronise les meshes avec la liste des items au sol (crée/retire au besoin)
 * et anime un léger flottement pour signaler un objet ramassable.
 */
export class ItemView {
  readonly group = new THREE.Group();

  private readonly views = new Map<string, ItemVisual>();
  private lastTimestamp: number | null = null;

  constructor(
    private readonly gridWidth: number,
    private readonly gridHeight: number,
  ) {}

  /** Synchronise les meshes avec les items au sol (à appeler chaque frame). */
  sync(items: readonly Item[]): void {
    // Delta interne : le flottement est un effet visuel, pas de la logique de jeu.
    const now = performance.now();
    const dt = this.lastTimestamp === null ? 0 : Math.min((now - this.lastTimestamp) / 1000, MAX_DELTA_TIME);
    this.lastTimestamp = now;

    const seen = new Set<string>();
    for (const item of items) {
      const key = `${item.x},${item.y}`;
      seen.add(key);
      let view = this.views.get(key);
      if (view === undefined || view.type !== item.type) {
        // Nouvelle tuile, ou la tuile a changé d'item : on recrée le mesh.
        if (view !== undefined) {
          this.group.remove(view.mesh);
          disposeItemMesh(view.mesh);
        }
        view = { mesh: createItemMesh(item.type), type: item.type, phase: Math.random() * Math.PI * 2 };
        this.group.add(view.mesh);
        this.views.set(key, view);
      }

      const pos = tileWorldPosition(item.x, item.y, this.gridWidth, this.gridHeight);
      view.phase += BOB_FREQUENCY * dt;
      const bob = Math.sin(view.phase) * BOB_AMPLITUDE;
      view.mesh.position.set(pos.x, BASE_HEIGHT + bob, pos.z);
    }

    // Retire les meshes des items ramassés.
    for (const [key, view] of [...this.views]) {
      if (!seen.has(key)) {
        this.group.remove(view.mesh);
        disposeItemMesh(view.mesh);
        this.views.delete(key);
      }
    }
  }

  /** Libère les meshes dynamiques encore présents. */
  dispose(): void {
    for (const view of this.views.values()) disposeItemMesh(view.mesh);
    this.views.clear();
  }
}

function disposeItemMesh(mesh: THREE.Mesh): void {
  mesh.geometry.dispose();
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of materials) material.dispose();
}
