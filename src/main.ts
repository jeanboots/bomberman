import { GameLoop } from './game/loop';
import { createInitialState, updateState } from './game/state';
import { GameRenderer } from './render/renderer';
import { buildLevel } from './render/level';
import { parseLevel } from './systems/map';
import { Hud } from './ui/hud';
import level1Data from './levels/level1.json';

function main(): void {
  const container = document.querySelector<HTMLDivElement>('#app');
  if (!container) throw new Error("Conteneur '#app' introuvable dans index.html");

  // Logique (TS pur)
  const state = createInitialState();

  // Carte : données JSON → validation typée → meshes 3D dans la scène.
  const levelData = parseLevel(level1Data);
  const levelGroup = buildLevel(levelData);

  // Rendu (Three.js) + interface (DOM)
  const renderer = new GameRenderer(container);
  renderer.addObject(levelGroup);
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
