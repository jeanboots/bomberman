import { Enemy } from '../entities/enemy';
import { Chaser } from '../entities/chaser';
import type { GridPosition } from '../entities/entity';
import type { LevelData } from '../levels/level';
import { bus } from '../game/events';
import type { BombSystem } from './bombs';
import type { ExplosionSystem } from './explosion';
import type { MapSystem } from './map';

/**
 * Système d'ennemis — logique pure TypeScript (testable, sans Three.js).
 *
 * Crée les ennemis aux positions définies dans les données de niveau selon
 * leur type (BM-08 : Patrol ; BM-09 : Chaser, qui poursuit le joueur) et gère
 * leur vie : un ennemi dont la tuile est touchée par une explosion active
 * disparaît et émet `enemy:killed` (le score sera branché dessus plus tard).
 *
 * Chaque ennemi occupe sa « tuile ancrée » (sa tuile au repos, sa tuile cible
 * pendant le déplacement) : elle est déclarée à `BombSystem`, ce qui bloque à
 * la fois le déplacement du joueur et le placement de bombes sur l'ennemi —
 * comme un bloc destructible. Les ennemis ne traversent pas les bombes ni les
 * autres ennemis (vérifié par leur IA via `isBlockedForEnemy`).
 */
export class EnemySystem {
  private readonly enemies = new Set<Enemy>();
  /** Tuile ancrée déclarée à `BombSystem` pour chaque ennemi actif. */
  private readonly anchors = new Map<number, GridPosition>();

  constructor(
    levelData: LevelData,
    map: MapSystem,
    private readonly bombs: BombSystem,
    private readonly explosions: ExplosionSystem,
    /** Tuile courante du joueur — cible de poursuite des Chasers (BM-09). */
    private readonly playerTile: () => GridPosition,
  ) {
    for (const spawn of levelData.enemies ?? []) {
      // Le fournisseur de tuiles bloquées exclut l'ennemi lui-même : la
      // closure lit `enemy` à l'appel (après construction), pas à la création.
      const blocked = (x: number, y: number) => this.isBlockedForEnemy(x, y, enemy);
      const enemy: Enemy =
        spawn.type === 'CHASER'
          ? new Chaser(spawn.x, spawn.y, map, blocked, this.playerTile)
          : new Enemy(spawn.x, spawn.y, map, blocked);
      this.enemies.add(enemy);
      this.setAnchor(enemy, { x: spawn.x, y: spawn.y });
    }
  }

  /** Ennemis actifs (copie lecture seule, pour le rendu). */
  get activeEnemies(): readonly Enemy[] {
    return [...this.enemies];
  }

  /** Avance la patrouille des ennemis et gère leurs morts par explosion. */
  update(dt: number): void {
    for (const enemy of [...this.enemies]) {
      // Un ennemi dont la tuile est dans la zone de dégâts d'une explosion
      // active meurt : il disparaît et émet `enemy:killed`.
      const tile = enemy.tilePos;
      if (this.explosions.isTileDamaged(tile.x, tile.y)) {
        this.killEnemy(enemy);
        continue;
      }

      enemy.update(dt);

      // Le déplacement en cours a changé de tuile cible : on déclare la
      // nouvelle tuile ancrée à BombSystem (le joueur et les bombes s'y bloquent).
      this.setAnchor(enemy, enemy.anchorTile);
    }
  }

  /** La tuile est-elle bloquée pour l'ennemi `self` ? Bombe ou tuile ancrée d'un autre ennemi. */
  private isBlockedForEnemy(x: number, y: number, self: Enemy): boolean {
    if (this.bombs.hasBombAt(x, y)) return true;
    for (const other of this.enemies) {
      if (other.id === self.id) continue;
      const anchor = this.anchors.get(other.id);
      if (anchor !== undefined && anchor.x === x && anchor.y === y) return true;
    }
    return false;
  }

  /** Déclare la tuile ancrée de `enemy` à `BombSystem` (si elle a changé). */
  private setAnchor(enemy: Enemy, anchor: GridPosition): void {
    const previous = this.anchors.get(enemy.id);
    if (previous !== undefined && previous.x === anchor.x && previous.y === anchor.y) return;
    if (previous !== undefined) this.bombs.unregisterOccupiedTile(previous.x, previous.y);
    this.bombs.registerOccupiedTile(anchor.x, anchor.y);
    this.anchors.set(enemy.id, { x: anchor.x, y: anchor.y });
  }

  /** Retire l'ennemi du jeu et émet `enemy:killed` (tuile de sa mort). */
  private killEnemy(enemy: Enemy): void {
    const tile = enemy.tilePos;
    const anchor = this.anchors.get(enemy.id);
    if (anchor !== undefined) this.bombs.unregisterOccupiedTile(anchor.x, anchor.y);
    this.enemies.delete(enemy);
    this.anchors.delete(enemy.id);
    bus.emit('enemy:killed', { x: tile.x, y: tile.y });
  }
}
