import type { GridPosition } from '../entities/entity';
import type { MapSystem } from './map';

/** Les 4 déplacements possibles (haut, bas, gauche, droite). */
const DIRECTIONS = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
] as const;

/**
 * Pathfinding BFS sur la grille (BM-09) — logique pure TypeScript.
 *
 * Calcule le chemin le plus court (en nombre de tuiles) entre `from` et `to`,
 * en évitant les tuiles bloquées par la carte (`MapSystem`) et, optionnellement,
 * par des entités dynamiques (bombes, autres ennemis) via `isExtraBlocked`. La
 * tuile cible est toujours considérée accessible : le Chaser veut viser le
 * joueur même si une autre entité s'y trouve — le passage réel sera vérifié au
 * déplacement par l'IA.
 *
 * Retourne la liste des tuiles à parcourir, de la première case après `from`
 * jusqu'à `to` incluse — ou `null` si `to` est injoignable. Si `from` est déjà
 * sur `to`, retourne un tableau vide.
 */
export function findPath(
  map: MapSystem,
  from: GridPosition,
  to: GridPosition,
  isExtraBlocked?: (x: number, y: number) => boolean,
): GridPosition[] | null {
  if (from.x === to.x && from.y === to.y) return [];

  const key = (x: number, y: number) => y * map.width + x;
  const startKey = key(from.x, from.y);
  const targetKey = key(to.x, to.y);

  // BFS : file d'attente de tuiles (clés numériques), tuiles visitées et
  // prédécesseur de chaque tuile pour reconstituer le chemin à la fin.
  const visited = new Set<number>([startKey]);
  const predecessor = new Map<number, number>();
  const queue: number[] = [startKey];
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++];
    const cx = current % map.width;
    const cy = Math.floor(current / map.width);
    for (const d of DIRECTIONS) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (!map.inBounds(nx, ny)) continue;
      const nkey = key(nx, ny);
      if (visited.has(nkey)) continue;
      // La tuile cible passe toujours ; les autres doivent être libres sur la
      // carte et non bloquées par une entité.
      if (nkey !== targetKey && (map.isBlockedAt(nx, ny) || isExtraBlocked?.(nx, ny))) continue;
      visited.add(nkey);
      predecessor.set(nkey, current);
      if (nkey === targetKey) {
        // Chemin reconstitué de `to` vers `from`, puis inversé.
        const path: GridPosition[] = [];
        let node = nkey;
        while (node !== startKey) {
          path.push({ x: node % map.width, y: Math.floor(node / map.width) });
          const prev = predecessor.get(node);
          if (prev === undefined) break; // défensif : chaque tuile visitée a un prédécesseur
          node = prev;
        }
        return path.reverse();
      }
      queue.push(nkey);
    }
  }

  return null;
}
