// Système d'input clavier — logique pure (aucun Three.js).
// ZQSD / WASD + flèches. Une seule direction à la fois : la dernière touche
// pressée a la priorité, les directions maintenues restent actives en secours.

import type { PlayerInput } from "../entities/player";

const LEFT = new Set(["KeyA", "ArrowLeft"]);
const RIGHT = new Set(["KeyD", "ArrowRight"]);
const UP = new Set(["KeyW", "KeyZ", "ArrowUp"]);
const DOWN = new Set(["KeyS", "ArrowDown"]);

export class KeyboardInput {
  private held = new Set<string>(); // code des touches actuellement maintenues
  private lastDir: keyof PlayerInput | null = null; // dernière direction pressée
  private bombPressed = false; // Espace : edge-triggered, consommé une fois par frame

  constructor(target: Window = window) {
    target.addEventListener("keydown", this.onKeyDown);
    target.addEventListener("keyup", this.onKeyUp);
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
  }

  read(): PlayerInput {
    const input: PlayerInput = { left: false, right: false, up: false, down: false };
    if (this.lastDir) {
      input[this.lastDir] = true; // priorité à la dernière direction pressée
    } else {
      for (const code of this.held) {
        if (LEFT.has(code)) input.left = true;
        else if (RIGHT.has(code)) input.right = true;
        else if (UP.has(code)) input.up = true;
        else if (DOWN.has(code)) input.down = true;
      }
    }
    return input;
  }

  private directionOf(code: string): keyof PlayerInput | null {
    if (LEFT.has(code)) return "left";
    if (RIGHT.has(code)) return "right";
    if (UP.has(code)) return "up";
    if (DOWN.has(code)) return "down";
    return null;
  }

  // Consomme le pressage d'Espace (une bombe par appui, pas par frame).
  consumeBomb(): boolean {
    const pressed = this.bombPressed;
    this.bombPressed = false;
    return pressed;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === "Space") {
      e.preventDefault(); // pas de scroll de page avec Espace
      this.bombPressed = true;
      return;
    }
    const dir = this.directionOf(e.code);
    if (!dir) return;
    e.preventDefault(); // pas de scroll de page avec les flèches
    this.held.add(e.code);
    this.lastDir = dir;
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (!this.directionOf(e.code)) return;
    this.held.delete(e.code);
    if (this.lastDir && !this.isHeld(this.lastDir)) this.lastDir = null;
  };

  // La direction « en priorité » a-t-elle encore au moins une touche maintenue ?
  private isHeld(dir: keyof PlayerInput): boolean {
    const sets: Record<keyof PlayerInput, Set<string>> = {
      left: LEFT,
      right: RIGHT,
      up: UP,
      down: DOWN,
    };
    for (const code of this.held) if (sets[dir].has(code)) return true;
    return false;
  }
}
