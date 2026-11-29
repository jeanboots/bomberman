// Point d'entrée unique — câble la logique pure (src/game) au rendu (src/render).

import { GameLoop } from "./game/loop";
import { bus } from "./game/events";
import { createInitialState, changeScore } from "./game/state";
import { Renderer } from "./render/renderer";
import { Hud } from "./ui/hud";

function main(): void {
  const container = document.getElementById("game-container");
  if (!container) throw new Error("Conteneur #game-container introuvable");

  const state = createInitialState();
  const renderer = new Renderer(container);
  const hud = new Hud(document.getElementById("hud-score"));

  // Écoute des événements du bus (la logique émet, l'UI et le rendu réagissent).
  bus.on<{ score: number }>("score:changed", ({ score }) => hud.setScore(score));

  window.addEventListener("resize", () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  });

  const loop = new GameLoop((delta) => {
    state.elapsed += delta;
    if (state.status === "running") {
      changeScore(state, 0); // no-op : montre le pattern logique → event bus → UI
      bus.emit("score:changed", { score: state.score });
    }
    renderer.render();
  });
  loop.start();
}

main();
