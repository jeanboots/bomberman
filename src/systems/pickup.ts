import { bus } from '../game/events';
import type { Item } from '../entities/item';
import type { Player } from '../entities/player';
import type { BombSystem } from './bombs';
import type { ExplosionSystem } from './explosion';
import type { ItemSystem } from './items';

/**
 * Système de ramassage des power-ups (BM-07) — logique pure TypeScript
 * (testable, sans Three.js).
 *
 * Chaque frame, vérifie si le joueur est immobile sur une tuile portant un item
 * (posé par `ItemSystem`, BM-06) : l'item disparaît alors du sol (`items.pickup`),
 * son effet s'applique aux stats du joueur (`player.stats = { maxBombs, range,
 * speed }`) et `item:picked` est émis sur le bus (hook HUD / audio).
 *
 * Effets :
 * - `BOMB_PLUS` : maxBombs +1 (synchronisé avec `BombSystem`)
 * - `RANGE_PLUS` : range +1 (synchronisé avec `ExplosionSystem`)
 * - `SPEED`     : vitesse x1.5 pendant 10 s (`Player.applySpeedBoost`)
 * - `KEY`       : aucun effet sur les stats (la clé ouvre la porte, géré ailleurs)
 *
 * Les effets se réinitialisent à chaque nouveau niveau (règle originale) :
 * appeler `reset()` au chargement d'un niveau.
 */
export class PickupSystem {
  constructor(
    private readonly player: Player,
    private readonly items: ItemSystem,
    private readonly bombs: BombSystem,
    private readonly explosions: ExplosionSystem,
  ) {}

  /** Ramasse l'item posé sur la tuile du joueur (à appeler chaque frame). */
  update(_dt: number): void {
    // Le joueur ne ramasse que s'il est immobile sur sa tuile (pas en traversée).
    if (!this.player.isSettled) return;
    const item = this.items.pickup(this.player.tilePos.x, this.player.tilePos.y);
    if (item === null) return;

    this.applyEffect(item);
    bus.emit('item:picked', { x: item.x, y: item.y, type: item.type });
  }

  /** Applique l'effet de l'item ramassé aux stats du joueur. */
  private applyEffect(item: Item): void {
    switch (item.type) {
      case 'BOMB_PLUS':
        this.player.stats.maxBombs += 1;
        this.bombs.setMaxBombs(this.player.stats.maxBombs);
        break;
      case 'RANGE_PLUS':
        this.player.stats.range += 1;
        this.explosions.setRange(this.player.stats.range);
        break;
      case 'SPEED':
        this.player.applySpeedBoost();
        break;
      case 'KEY':
        // La clé ouvre la porte (géré ailleurs) : pas d'effet sur les stats.
        break;
    }
  }

  /** Restaure les stats de départ — à appeler au chargement d'un nouveau niveau. */
  reset(): void {
    this.player.resetStats();
    this.bombs.setMaxBombs(this.player.stats.maxBombs);
    this.explosions.setRange(this.player.stats.range);
  }
}
