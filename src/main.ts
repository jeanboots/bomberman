// Point d'entrée unique — câble la logique pure (src/game) au rendu (src/render).

import { GameLoop } from "./game/loop";
import { bus } from "./game/events";
import { createInitialState, changeScore } from "./game/state";
import { Renderer } from "./render/renderer";
import { LevelRenderer } from "./render/level";
import { PlayerRenderer } from "./render/player";
import { BombRenderer } from "./render/bomb";
import { MapSystem, parseLevel } from "./systems/map";
import { KeyboardInput } from "./systems/input";
import { BombSystem } from "./systems/bombs";
import { Player } from "./entities/player";
import { Hud } from "./ui/hud";
import level1Data from "./levels/level1.json";

// Spawn du joueur — tuile libre dans le coin bas-gauche (comme l'original 1989).
const PLAYER_SPAWN = { x: 5, y: 7 };

function main(): void {
  const container = document.getElementById("game-container");
  if (!container) throw new Error("Conteneur #game-container introuvable");

  const state = createInitialState();
  const renderer = new Renderer(container);
  const hud = new Hud(document.getElementById("hud-score"));

  // Carte : données JSON → MapSystem (logique pure) → LevelRenderer (meshes 3D).
  const map = new MapSystem(parseLevel(level1Data));
  const level = new LevelRenderer(map);
  renderer.scene.add(level.group);

  // Bombes : Espace pose une bombe sur la tuile devant le joueur (BM-04).
  const bombs = new BombSystem(map);
  const bombView = new BombRenderer(map);
  renderer.scene.add(bombView.group);

  // Joueur : input clavier (ZQSD/WASD/flèches) → Player (logique pure) → PlayerRenderer.
  // Les bombes bloquent le déplacement via l'EntityBlockedProvider.
  const input = new KeyboardInput();
  const player = new Player(map, PLAYER_SPAWN.x, PLAYER_SPAWN.y, (x, y) => bombs.bombAt(x, y));
  const playerView = new PlayerRenderer();
  renderer.scene.add(playerView.group);

  // Écoute des événements du bus (la logique émet, l'UI et le rendu réagissent).
  bus.on<{ score: number }>("score:changed", ({ score }) => hud.setScore(score));
  // Hook BM-05 : le système d'explosions s'y branchera pour calculer la portée.
  bus.on<{ x: number; y: number }>("bomb:exploded", ({ x, y }) => {
    console.info(`[bombs] détonation en (${x}, ${y}) — BM-05 à venir`);
  });

  window.addEventListener("resize", () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  });

  const loop = new GameLoop((delta) => {
    state.elapsed += delta;
    if (state.status === "running") {
      const bombPressed = input.consumeBomb(); // Espace : poser une bombe
      player.setInput(input.read());
      if (bombPressed) bombs.placeBomb(player.tilePos.x, player.tilePos.y, input.read());
      player.update(delta);
      bombs.update(delta);
      playerView.sync(player);
      bombView.sync(bombs.activeBombs);
      changeScore(state, 0); // no-op : montre le pattern logique → event bus → UI
      bus.emit("score:changed", { score: state.score });
    }
    renderer.render();
  });
  loop.start();
}

main();
