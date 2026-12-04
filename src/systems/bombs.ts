import { Bomb } from '../entities/bomb';
import { bus } from '../game/events';
import { INITIAL_MAX_BOMBS } from '../game/config';
import type { Direction } from '../game/input';
import type { MapSystem } from './map';

function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}

/**
 * Système de bombes — logique pure TypeScript (testable, sans Three.js).
 * Gère le placement (limite de bombes actives + tuile libre), la temporisation
 * et la détonation : à l'expiration, retire la bombe et émet `bomb:exploded`
 * sur le bus, que `ExplosionSystem` (BM-05) consomme pour calculer la portée
 * et les réactions en chaîne.
 */
export class BombSystem {
  private readonly bombs = new Set<Bomb>();
  /**
   * Tuiles occupées par d'autres systèmes (ennemis, items au sol) — les bombes
   * ne peuvent pas y être posées. BM-08/BM-10 brancheront leurs entités ici.
   */
  private readonly occupiedTiles = new Set<string>();
  /** Limite de bombes actives — source de vérité : `Player.stats` (synchronisée par `PickupSystem`, BM-07). */
  private bombLimit = INITIAL_MAX_BOMBS;

  constructor(private readonly map: MapSystem) {}

  /** Bombes actives (copie lecture seule, pour le rendu). */
  get activeBombs(): readonly Bomb[] {
    return [...this.bombs];
  }

  /** Nombre de bombes actuellement posées. */
  get bombCount(): number {
    return this.bombs.size;
  }

  /** Limite de bombes actives — synchronisée par `PickupSystem` (BM-07). */
  setMaxBombs(n: number): void {
    this.bombLimit = Math.max(0, n);
  }

  /** Limite de bombes actives courante — lue par le HUD (BM-14). */
  get maxBombs(): number {
    return this.bombLimit;
  }

  /** Retire toutes les bombes et occupations (chargement d'un nouveau niveau, BM-12). */
  clear(): void {
    this.bombs.clear();
    this.occupiedTiles.clear();
  }

  /**
   * Pose une bombe au relâchement d'Espace (BM-19). Tuile cible : la case
   * adjacente dans la direction visée (`aim`) si elle est posable, sinon la
   * case du joueur (fallback). Retourne `false` si refusée : limite de bombes
   * actives atteinte (rien ne se passe alors, fallback compris), ou tuile
   * cible occupée (mur / bloc, bombe, ennemi, item). Émet `bomb:placed` sur le
   * bus quand la bombe est posée (hook HUD, BM-14).
   */
  placeBomb(playerX: number, playerY: number, aim: Direction | null): boolean {
    if (this.bombs.size >= this.maxBombs) return false;

    // Cible : case adjacente dans la direction visée si posable, sinon case du joueur.
    let x = playerX;
    let y = playerY;
    if (aim !== null) {
      const ax = playerX + aim.x;
      const ay = playerY + aim.y;
      if (this.isPlaceableAt(ax, ay)) {
        x = ax;
        y = ay;
      }
    }

    // Fallback : la case du joueur (le joueur ne peut pas être sur une tuile
    // bloquée ou occupée — ce refus est défensif).
    if (!this.isPlaceableAt(x, y)) return false;

    this.bombs.add(new Bomb(x, y));
    bus.emit('bomb:placed', { x, y });
    return true;
  }

  /** La bombe peut-elle être posée sur cette tuile : pas de mur / bloc, pas d'occupation ? */
  private isPlaceableAt(x: number, y: number): boolean {
    if (this.map.isBlockedAt(x, y)) return false; // hors limites, mur ou bloc destructible
    return !this.isTileOccupied(x, y); // bombe, ennemi ou item
  }

  /** Y a-t-il une bombe posée sur cette tuile ? */
  hasBombAt(x: number, y: number): boolean {
    for (const bomb of this.bombs) {
      if (bomb.x === x && bomb.y === y) return true;
    }
    return false;
  }

  /**
   * Retire la bombe posée sur cette tuile sans la faire détoner — ex. une bombe
   * touchée par une explosion, dont la détonation en chaîne est gérée par
   * `ExplosionSystem`. Retourne la bombe retirée, ou `null` s'il n'y en a pas.
   */
  removeBomb(x: number, y: number): Bomb | null {
    for (const bomb of this.bombs) {
      if (bomb.x === x && bomb.y === y) {
        this.deleteBomb(bomb);
        return bomb;
      }
    }
    return null;
  }

  /** Retire une bombe du jeu et émet `bomb:removed` (hook HUD, BM-14). */
  private deleteBomb(bomb: Bomb): void {
    this.bombs.delete(bomb);
    bus.emit('bomb:removed', { x: bomb.x, y: bomb.y });
  }

  /** La tuile est-elle occupée par une bombe ou un autre système (ennemi, item) ? */
  isTileOccupied(x: number, y: number): boolean {
    if (this.occupiedTiles.has(tileKey(x, y))) return true;
    for (const bomb of this.bombs) {
      if (bomb.x === x && bomb.y === y) return true;
    }
    return false;
  }

  /** Déclare une tuile occupée par un autre système — on ne peut pas y poser de bombe. */
  registerOccupiedTile(x: number, y: number): void {
    this.occupiedTiles.add(tileKey(x, y));
  }

  unregisterOccupiedTile(x: number, y: number): void {
    this.occupiedTiles.delete(tileKey(x, y));
  }

  /**
   * Avance le décompte des bombes ; celles qui arrivent à échéance sont retirées
   * (`bomb:removed`, BM-14) et émettent `bomb:exploded` (hook BM-05).
   */
  update(dt: number): void {
    for (const bomb of [...this.bombs]) {
      bomb.update(dt);
      if (bomb.isReadyToExplode) {
        this.deleteBomb(bomb);
        bus.emit('bomb:exploded', { x: bomb.x, y: bomb.y });
      }
    }
  }
}
