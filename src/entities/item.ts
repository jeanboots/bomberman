import { Entity } from './entity';

/** Types d'items au sol : power-ups tombés des blocs + la clé du KEY_BLOCK. */
export type ItemType = 'BOMB_PLUS' | 'RANGE_PLUS' | 'SPEED' | 'KEY';

/**
 * Item posé sur une tuile (coordonnées entières) : un power-up tombé d'un bloc
 * DESTRUCTIBLE détruit, ou la clé tombée du bloc KEY_BLOCK.
 *
 * Statique — il reste sur sa tuile jusqu'à être ramassé (système de ramassage,
 * BM-07). Il ne bloque pas le déplacement : seul le sol compte pour la carte.
 */
export class Item extends Entity {
  constructor(
    x: number,
    y: number,
    readonly type: ItemType,
  ) {
    super({ x, y });
  }

  /** Un item au sol ne bouge pas. */
  update(_dt: number): void {}
}
