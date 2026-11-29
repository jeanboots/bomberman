// Entité joueur — logique pure TypeScript (testable, sans Three.js).
// Déplacement en grille avec interpolation entre les tiles (~4 tiles/s),
// collisions via MapSystem (INDESTRUCTIBLE / DESTRUCTIBLE bloquent la voie).

import type { MapSystem } from "../systems/map";

export const PLAYER_SPEED = 4; // tiles par seconde

// Tolérance d'arrivée : évite qu'un t accumulé par additions flottantes
// (ex. 0.9999999999999999) ne bloque le passage à la tuile suivante.
const ARRIVAL_EPS = 1e-9;

export interface PlayerInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export const NO_INPUT: PlayerInput = { left: false, right: false, up: false, down: false };

// Position monde du centre d'une tuile — grille centrée sur l'origine,
// même convention que LevelRenderer.worldPos. worldPos.y = direction des
// lignes (mappée sur Z de Three.js dans la couche render).
export function tileWorldPos(x: number, y: number, width: number, height: number): { x: number; y: number } {
  return { x: -width * 0.5 + x + 0.5, y: -height * 0.5 + y + 0.5 };
}

// Fournit la liste des tuiles bloquées par des entités (bombes, ennemis, items).
// Gardée hors de MapSystem pour que la carte reste pure : les entités s'ajoutent
// sans toucher à la logique de grille.
export type EntityBlockedProvider = (x: number, y: number) => boolean;

export class Player {
  // Coordonnées grille — la tuile occupée (ou vers laquelle on se déplace).
  readonly tilePos: { x: number; y: number };
  // Position monde pour le rendu — interpolée entre les tiles.
  readonly worldPos: { x: number; y: number };

  private readonly map: MapSystem;
  private readonly entityBlocked: EntityBlockedProvider | null;
  private input: PlayerInput = NO_INPUT;
  // Tuile vers laquelle on se déplace (null quand on est posé sur tilePos).
  private from: { x: number; y: number } | null = null;
  private to: { x: number; y: number } | null = null;
  private t = 0; // progression du déplacement from → to, dans [0..1]

  constructor(map: MapSystem, startX: number, startY: number, entityBlocked?: EntityBlockedProvider) {
    this.map = map;
    this.entityBlocked = entityBlocked ?? null;
    if (!map.inBounds(startX, startY) || map.isBlockedAt(startX, startY)) {
      throw new Error(`Spawn du joueur invalide en (${startX}, ${startY})`);
    }
    this.tilePos = { x: startX, y: startY };
    const start = tileWorldPos(startX, startY, map.width, map.height);
    this.worldPos = { ...start };
  }

  setInput(input: PlayerInput): void {
    this.input = input;
  }

  update(delta: number): void {
    let remaining = delta * PLAYER_SPEED; // distance à parcourir cette frame (en tiles)

    while (remaining > ARRIVAL_EPS) {
      if (!this.to) {
        const dir = this.direction();
        if (!dir) break;
        const nx = this.tilePos.x + dir.dx;
        const ny = this.tilePos.y + dir.dy;
        if (this.isBlockedAt(nx, ny)) break; // mur, bord de carte ou entité : bloqué
        this.from = { ...this.tilePos };
        this.to = { x: nx, y: ny };
        this.t = 0;
      }
      // Distance restante pour finir le segment courant (robuste au drift flottant).
      const distToFinish = 1 - this.t;
      if (remaining >= distToFinish) {
        // Tuile cible atteinte : si la touche est encore maintenue, on enchaîne
        // immédiatement sur la tuile suivante libre (déplacement continu).
        remaining -= distToFinish;
        this.tilePos.x = this.to.x;
        this.tilePos.y = this.to.y;
        this.from = null;
        this.to = null;
        this.t = 0;
      } else {
        this.t += remaining; // mi-parcours : on s'arrête à l'intérieur du segment
        remaining = 0;
      }
    }

    if (this.to && this.from) {
      const a = tileWorldPos(this.from.x, this.from.y, this.map.width, this.map.height);
      const b = tileWorldPos(this.to.x, this.to.y, this.map.width, this.map.height);
      this.worldPos.x = a.x + (b.x - a.x) * this.t;
      this.worldPos.y = a.y + (b.y - a.y) * this.t;
    } else {
      const p = tileWorldPos(this.tilePos.x, this.tilePos.y, this.map.width, this.map.height);
      this.worldPos.x = p.x;
      this.worldPos.y = p.y;
    }
  }

  // Tuile bloquée = mur/bord de carte (MapSystem) OU entité posée dessus (bombe, ennemi…).
  private isBlockedAt(x: number, y: number): boolean {
    if (this.map.isBlockedAt(x, y)) return true;
    return this.entityBlocked?.(x, y) ?? false;
  }

  // Direction depuis l'input (une seule direction active à la fois — cf. KeyboardInput).
  private direction(): { dx: number; dy: number } | null {
    if (this.input.left) return { dx: -1, dy: 0 };
    if (this.input.right) return { dx: 1, dy: 0 };
    if (this.input.up) return { dx: 0, dy: -1 };
    if (this.input.down) return { dx: 0, dy: 1 };
    return null;
  }
}
