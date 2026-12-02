import { GameLoop } from './game/loop';
import { createInitialState, updateState } from './game/state';
import { GameRenderer } from './render/renderer';
import { Hud } from './ui/hud';

function main(): void {
  const container = document.querySelector<HTMLDivElement>('#app');
  if (!container) throw new Error("Conteneur '#app' introuvable dans index.html");

  // Logique (TS pur)
  const state = createInitialState();

  // Rendu (Three.js) + interface (DOM)
  const renderer = new GameRenderer(container);
  const hud = new Hud(document.body);

  window.addEventListener('resize', () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  });

  const loop = new GameLoop({
    update: (dt) => updateState(state, dt),
    render: () => {
      hud.update(state);
      renderer.render();
    },
  });
  loop.start();
}

main();
