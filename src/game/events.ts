// Event bus — communication entre systèmes (convention projet).
// Logique pure : aucun import Three.js ici.

export type GameEventType =
  | "bomb:exploded"
  | "item:picked"
  | "score:changed"
  | "key:picked"
  | "enemy:killed"
  | "game:over"
  | "game:victory";

type Handler<T> = (payload: T) => void;

class EventBus {
  private handlers = new Map<string, Set<Handler<never>>>();

  on<T>(event: GameEventType, handler: Handler<T>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(event, handler);
  }

  off<T>(event: GameEventType, handler: Handler<T>): void {
    this.handlers.get(event)?.delete(handler as Handler<never>);
  }

  emit<T>(event: GameEventType, payload?: T): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of [...set]) (handler as Handler<T>)(payload as T);
  }
}

export const bus = new EventBus();
