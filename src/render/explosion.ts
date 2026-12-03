import * as THREE from 'three';
import { CELL_SIZE, EXPLOSION_DURATION } from '../game/config';
import type { Explosion } from '../systems/explosion';
import { tileWorldPosition } from './level';

/** Couleur de la flamme (extérieur). */
const FLAME_OUTER_COLOR = 0xff7b1c;
/** Couleur du cœur de la flamme. */
const FLAME_INNER_COLOR = 0xffd23e;

/** Décalage d'apparition par tuile dans l'extension directionnelle (secondes/tuile). */
const TILE_STAGGER = 0.05;
/** Durée de l'apparition « pop » d'une tuile de flamme (secondes). */
const TILE_POP_TIME = 0.08;
/** Durée du fondu final avant disparition (secondes). */
const FADE_OUT_TIME = 0.15;

interface TileVisual {
  group: THREE.Group;
  /** Temps écoulé de l'explosion auquel la tuile apparaît (extension directionnelle). */
  appearAt: number;
}

interface ExplosionVisual {
  group: THREE.Group;
  outerGeometry: THREE.BoxGeometry;
  innerGeometry: THREE.BoxGeometry;
  outerMaterial: THREE.MeshBasicMaterial;
  innerMaterial: THREE.MeshBasicMaterial;
  tiles: Map<string, TileVisual>;
}

/** Crée les deux boîtes d'une tuile de flamme (extérieur orange + cœur jaune). */
function createFlameTile(
  outerGeometry: THREE.BoxGeometry,
  innerGeometry: THREE.BoxGeometry,
  outerMaterial: THREE.MeshBasicMaterial,
  innerMaterial: THREE.MeshBasicMaterial,
): THREE.Group {
  const group = new THREE.Group();

  const outer = new THREE.Mesh(outerGeometry, outerMaterial);
  outer.position.y = CELL_SIZE * 0.1;

  const inner = new THREE.Mesh(innerGeometry, innerMaterial);
  inner.position.y = CELL_SIZE * 0.2;

  group.add(outer, inner);
  return group;
}

function createExplosionVisual(explosion: Explosion, gridWidth: number, gridHeight: number): ExplosionVisual {
  const outerGeometry = new THREE.BoxGeometry(CELL_SIZE * 0.96, CELL_SIZE * 0.12, CELL_SIZE * 0.96);
  const innerGeometry = new THREE.BoxGeometry(CELL_SIZE * 0.5, CELL_SIZE * 0.12, CELL_SIZE * 0.5);
  const outerMaterial = new THREE.MeshBasicMaterial({ color: FLAME_OUTER_COLOR, transparent: true });
  const innerMaterial = new THREE.MeshBasicMaterial({ color: FLAME_INNER_COLOR, transparent: true });

  const group = new THREE.Group();
  const tiles = new Map<string, TileVisual>();
  for (const tile of explosion.tiles) {
    const key = `${tile.x},${tile.y}`;
    const tileGroup = createFlameTile(outerGeometry, innerGeometry, outerMaterial, innerMaterial);
    const pos = tileWorldPosition(tile.x, tile.y, gridWidth, gridHeight);
    // Léger décalage : au-dessus du sol et des lignes de grille (pas de z-fighting).
    tileGroup.position.set(pos.x, 0.02, pos.z);
    group.add(tileGroup);
    tiles.set(key, { group: tileGroup, appearAt: tile.distance * TILE_STAGGER });
  }

  return { group, outerGeometry, innerGeometry, outerMaterial, innerMaterial, tiles };
}

/**
 * Rendu des explosions — Three.js uniquement dans cette couche.
 * Boîtes qui s'étendent dans chaque direction (décalage par distance au centre)
 * puis disparaissent ensemble à la fin de la durée de vie de l'explosion.
 */
export class ExplosionView {
  readonly group = new THREE.Group();

  private readonly views = new Map<Explosion, ExplosionVisual>();

  constructor(
    private readonly gridWidth: number,
    private readonly gridHeight: number,
  ) {}

  /** Synchronise les visuals avec les explosions actives (à appeler chaque frame). */
  sync(explosions: readonly Explosion[]): void {
    const seen = new Set<Explosion>();
    for (const explosion of explosions) {
      seen.add(explosion);
      let visual = this.views.get(explosion);
      if (visual === undefined) {
        visual = createExplosionVisual(explosion, this.gridWidth, this.gridHeight);
        this.group.add(visual.group);
        this.views.set(explosion, visual);
      }

      // Fondu final : toute l'explosion disparaît ensemble.
      const fadeStart = EXPLOSION_DURATION - FADE_OUT_TIME;
      const opacity =
        explosion.elapsed < fadeStart
          ? 1
          : Math.max(0, 1 - (explosion.elapsed - fadeStart) / FADE_OUT_TIME);
      visual.outerMaterial.opacity = opacity;
      visual.innerMaterial.opacity = opacity;

      // Extension directionnelle : chaque tuile apparaît selon sa distance au centre.
      for (const tile of visual.tiles.values()) {
        if (explosion.elapsed < tile.appearAt) {
          tile.group.visible = false;
          continue;
        }
        tile.group.visible = true;
        const t = Math.min(1, (explosion.elapsed - tile.appearAt) / TILE_POP_TIME);
        // Pop : apparition douce de 0.4 → 1 (smoothstep).
        const scale = 0.4 + 0.6 * (t * t * (3 - 2 * t));
        tile.group.scale.setScalar(scale);
      }
    }

    // Retire les visuals des explosions expirées.
    for (const [explosion, visual] of [...this.views]) {
      if (!seen.has(explosion)) {
        this.group.remove(visual.group);
        disposeExplosionVisual(visual);
        this.views.delete(explosion);
      }
    }
  }

  /** Libère les visuals dynamiques encore présents. */
  dispose(): void {
    for (const visual of this.views.values()) disposeExplosionVisual(visual);
    this.views.clear();
  }
}

function disposeExplosionVisual(visual: ExplosionVisual): void {
  visual.outerGeometry.dispose();
  visual.innerGeometry.dispose();
  visual.outerMaterial.dispose();
  visual.innerMaterial.dispose();
}
