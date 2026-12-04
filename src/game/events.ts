import type { LevelData, TileType } from '../levels/level';
import type { ItemType } from '../entities/item';

/**
 * Bus d'événements du jeu (TS pur, sans Three.js) — découple la logique des
 * réactions (UI, rendu, autres systèmes). Les payloads sont typés par
 * `GameEventMap` : ajouter un événement = l'ajouter ici.
 */
export interface GameEventMap {
  /** Une bombe a atteint la fin de son délai — `ExplosionSystem` (BM-05) calcule alors la portée. */
  'bomb:exploded': { x: number; y: number };
  /** Une bombe est posée sur la tuile (x, y) — hook HUD pour le compteur de bombes actives (BM-14). */
  'bomb:placed': { x: number; y: number };
  /** Une bombe est retirée du jeu (fin de délai ou réaction en chaîne) — hook HUD pour le compteur de bombes actives (BM-14). */
  'bomb:removed': { x: number; y: number };
  /** Une explosion démarre en (x, y) ; sa zone de dégâts est dans `ExplosionSystem.activeExplosions`. */
  'explosion:start': { x: number; y: number };
  /** Un bloc vient d'être détruit par une explosion (`type` = DESTRUCTIBLE ou KEY_BLOCK). */
  'tile:destroyed': { x: number; y: number; type: TileType };
  /** La clé du niveau est ramassée : la porte de sortie s'ouvre (`DoorSystem`, BM-11). */
  'key:picked': { x: number; y: number };
  /** Le joueur a ramassé un item au sol (BM-07) — hook pour le HUD / l'audio. */
  'item:picked': { x: number; y: number; type: ItemType };
  /**
   * Un nouveau niveau doit être chargé (`LevelManager`, BM-12) : émis quand le
   * fondu de sortie est terminé, avant le fondu d'entrée. Le monde est gelé
   * pendant toute la transition.
   */
  'level:change': { index: number; level: LevelData };
  /**
   * Le joueur a traversé la porte du dernier niveau (BM-12) — hook BM-13 pour
   * l'écran de victoire. Émis quand le fondu de sortie est terminé ; le monde
   * reste gelé sur écran noir.
   */
  'game:victory': { level: number };
  /** Un ennemi a été tué par une explosion (`x, y` = tuile de sa mort) — consommé par `CombatSystem` (BM-10). */
  'enemy:killed': { x: number; y: number };
  /** Le joueur est touché (explosion ou contact ennemi) : animation de mort puis respawn (BM-10). */
  'player:died': { x: number; y: number };
  /** Le score a changé — payload = nouveau score total (BM-10, hook HUD / audio). */
  'score:changed': { score: number };
  /** Plus aucune vie : le jeu est figé (hook BM-13) (BM-10). */
  'game:over': { score: number };
}

type Listener<T> = (payload: T) => void;

export class EventBus {
  private readonly listeners = new Map<string, Set<Listener<unknown>>>();

  /** S'abonne à un événement ; retourne une fonction pour se désabonner. */
  on<K extends keyof GameEventMap>(event: K, listener: Listener<GameEventMap[K]>): () => void {
    const set = this.listeners.get(event) ?? new Set<Listener<unknown>>();
    this.listeners.set(event, set);
    set.add(listener as Listener<unknown>);
    return () => {
      set.delete(listener as Listener<unknown>);
    };
  }

  /** Émet un événement vers tous les abonnés (aucun si personne n'écoute). */
  emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (set === undefined) return;
    // Copie : un abonné peut se désabonner (ou s'abonner) pendant l'émission.
    for (const listener of [...set]) listener(payload);
  }
}

/** Bus partagé par toute l'application (un seul jeu à la fois). */
export const bus = new EventBus();
