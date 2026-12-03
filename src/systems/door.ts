import type { GridPosition } from '../entities/entity';
import { DOOR_OPEN_DURATION } from '../game/config';
import { bus } from '../game/events';
import type { ItemSystem } from './items';
import type { MapSystem } from './map';

/**
 * Système clé + porte de sortie — logique pure TypeScript (testable, sans Three.js).
 *
 * Règle du Bomberman classique : la clé (dropée par le KEY_BLOCK, BM-06) ouvre
 * la porte de sortie du niveau. Tant que la clé n'est pas ramassée, la tuile
 * DOOR bloque le déplacement comme tout bloc (via `MapSystem.isBlockedAt`) ;
 * au ramassage on émet `key:picked` et la porte s'ouvre sur
 * `DOOR_OPEN_DURATION` secondes — à la fin de l'animation, la tuile devient
 * traversable (`MapSystem.openDoorAt`) et le joueur peut sortir.
 *
 * Le ramassage des power-ups (BOMB_PLUS, RANGE_PLUS, SPEED) reste à BM-07 :
 * ce système ne gère que l'item KEY.
 */
export class DoorSystem {
  /** La clé du niveau a été ramassée. */
  hasKey = false;
  /** Porte entièrement ouverte : la tuile DOOR est traversable. */
  doorOpen = false;

  private openElapsed = 0;
  /** Tuile de la porte (statique dans le niveau), ou `null` s'il n'y en a pas. */
  doorPos: GridPosition | null;

  constructor(
    private readonly map: MapSystem,
    private readonly items: ItemSystem,
    /**
     * Tuile courante du joueur (coordonnées arrondies). Fournie par `main.ts`
     * pour garder ce système découplé de l'entité (comme `EntityBlockedProvider`).
     */
    private readonly playerTilePos: () => GridPosition,
  ) {
    this.doorPos = findDoorTile(map);
  }

  /**
   * Réinitialise clé + porte pour un nouveau niveau (BM-12) : la tuile DOOR du
   * niveau courant est reperée via `MapSystem` (déjà rechargé).
   */
  reset(): void {
    this.hasKey = false;
    this.doorOpen = false;
    this.openElapsed = 0;
    this.doorPos = findDoorTile(this.map);
  }

  /** Avancement de l'animation d'ouverture, de 0 à 1 (pour le rendu). */
  get openProgress(): number {
    if (!this.hasKey) return 0;
    if (this.doorOpen) return 1;
    return Math.min(this.openElapsed / DOOR_OPEN_DURATION, 1);
  }

  update(dt: number): void {
    // Ramassage de la clé : le joueur est sur une tuile portant un item KEY.
    if (!this.hasKey) {
      const { x, y } = this.playerTilePos();
      const item = this.items.itemAt(x, y);
      if (item !== null && item.type === 'KEY') {
        this.items.pickup(x, y);
        this.hasKey = true;
        bus.emit('key:picked', { x, y });
      }
    }

    // Ouverture : après `DOOR_OPEN_DURATION` secondes, la porte est ouverte et
    // sa tuile devient traversable.
    if (this.hasKey && !this.doorOpen) {
      this.openElapsed += dt;
      if (this.openElapsed >= DOOR_OPEN_DURATION) {
        this.doorOpen = true;
        if (this.doorPos !== null) this.map.openDoorAt(this.doorPos.x, this.doorPos.y);
      }
    }
  }
}

/** Position de la tuile DOOR d'une carte, ou `null` s'il n'y en a pas. */
function findDoorTile(map: MapSystem): GridPosition | null {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (map.tileAt(x, y) === 'DOOR') return { x, y };
    }
  }
  return null;
}
