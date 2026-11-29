// Système de bombes — logique pure TypeScript (testable, sans Three.js).
// Gère le placement (limite + tuile devant le joueur), la temporisation et la
// détonation : à l'expiration, émet `bomb:exploded` sur le bus (hook BM-05).

import { Bomb } from "../entities/bomb";
import { bus } from "../game/events";
import type { MapSystem } from "./map";
import type { PlayerInput } from "../entities/player";

export const INITIAL_MAX_BOMBS = 1; // maxBombs au départ (BM-04)

// Tuile devant le joueur selon la direction regardée (input actif, même
// priorité que le déplacement : dernière direction pressée d'abord).
function bombTarget(input: PlayerInput): { dx: number; dy: number } | null {
  if (input.left) return { dx: -1, dy: 0 };
  if (input.right) return { dx: 1, dy: 0 };
  if (input.up) return { dx: 0, dy: -1 };
  if (input.down) return { dx: 0, dy: 1 };
  return null; // aucune direction : bombe posée sur la tuile du joueur
}

export class BombSystem {
  private readonly map: MapSystem;
  private readonly bombs = new Set<Bomb>();
  // Tuiles occupées par d'autres systèmes (ennemis, items au sol) — les bombes
  // ne peuvent pas y être posées. BM-08/BM-10 brancheront leurs entités ici.
  private readonly occupied = new Set<string>();
  private maxBombs = INITIAL_MAX_BOMBS;

  constructor(map: MapSystem) {
    this.map = map;
  }

  // Pose une bombe sur la tuile devant le joueur. Retourne false si refusée :
  // nombre de bombes actives atteint, ou tuile cible occupée (mur, bombe,
  // ennemi, item — l'occupation est déclarée via registerOccupiedTile).
  placeBomb(px: number, py: number, input: PlayerInput): boolean {
    if (this.bombs.size >= this.maxBombs) return false;

    const dir = bombTarget(input);
    const x = px + (dir?.dx ?? 0);
    const y = py + (dir?.dy ?? 0);

    if (!this.map.inBounds(x, y)) return false;
    if (this.map.isBlockedAt(x, y)) return false; // mur / bloc destructible
    for (const bomb of this.bombs) {
      if (bomb.x === x && bomb.y === y) return false; // déjà une bombe ici
    }
    if (this.occupied.has(`${x},${y}`)) return false; // ennemi ou item au sol

    const bomb = new Bomb(x, y);
    this.bombs.add(bomb);
    return true;
  }

  // Déclare une tuile occupée par un autre système (ennemi, item…) — les
  // bombes ne peuvent pas y être posées. BM-08/BM-10 brancheront leurs entités.
  registerOccupiedTile(x: number, y: number): void {
    this.occupied.add(`${x},${y}`);
  }

  unregisterOccupiedTile(x: number, y: number): void {
    this.occupied.delete(`${x},${y}`);
  }

  // Avance le décompte des bombes ; celles qui arrivent à échéance sont retirées
  // et émettent `bomb:exploded` (le système d'explosions de BM-05 s'y branchera).
  update(delta: number): void {
    for (const bomb of [...this.bombs]) {
      if (bomb.update(delta)) {
        this.bombs.delete(bomb);
        bus.emit("bomb:exploded", { x: bomb.x, y: bomb.y });
      }
    }
  }

  // La tuile (x, y) est-elle occupée par une bombe active ? — fourni à Player
  // comme EntityBlockedProvider pour bloquer le déplacement sur les bombes.
  bombAt(x: number, y: number): boolean {
    for (const bomb of this.bombs) if (bomb.x === x && bomb.y === y) return true;
    return false;
  }

  // Bombes actives — lecture seule pour le rendu.
  get activeBombs(): readonly Bomb[] {
    return [...this.bombs];
  }

  get bombCount(): number {
    return this.bombs.size;
  }

  setMaxBombs(n: number): void {
    this.maxBombs = Math.max(0, n); // power-up « +1 bombe » (BM-07)
  }
}
