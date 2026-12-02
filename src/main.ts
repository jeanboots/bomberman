import { GameLoop } from './game/loop';
import { createInitialState, updateState } from './game/state';
import { KeyboardInput } from './game/input';
import { PLAYER_SPAWN_X, PLAYER_SPAWN_Y } from './game/config';
import { Player } from './entities/player';
import { GameRenderer } from './render/renderer';
import { buildLevel, tileWorldPosition } from './render/level';
import { createPlayerMesh, PLAYER_MESH_HEIGHT } from './render/player';
import { MapSystem, parseLevel } from './systems/map';
import { Hud } from './ui/hud';
import level1Data from './levels/level1.json';

function main(): void {
  const container = document.querySelector<HTMLDivElement>('#app');
  if (!container) throw new Error("Conteneur '#app' introuvable dans index.html");

  // Logique (TS pur)
  const state = createInitialState();

  // Carte : données JSON → validation typée → meshes 3D dans la scène.
  const levelData = parseLevel(level1Data);
  const map = new MapSystem(levelData);
  const levelGroup = buildLevel(levelData);

  // Joueur : entité (grille + interpolation) et son mesh de rendu.
  const player = new Player(PLAYER_SPAWN_X, PLAYER_SPAWN_Y, map);
  const input = new KeyboardInput(window);
  const playerMesh = createPlayerMesh();

  // Rendu (Three.js) + interface (DOM)
  const renderer = new GameRenderer(container);
  renderer.addObject(levelGroup);
  renderer.addObject(playerMesh);
  const hud = new Hud(document.body);

  window.addEventListener('resize', () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  });

  const loop = new GameLoop({
    update: (dt) => {
      updateState(state, dt);
      player.update(dt, input.direction);
    },
    render: () => {
      hud.update(state);
      // Position monde interpolée : la grille est centrée sur l'origine.
      const pos = tileWorldPosition(player.x, player.y, levelData.width, levelData.height);
      playerMesh.position.set(pos.x, PLAYER_MESH_HEIGHT / 2, pos.z);
      renderer.render();
    },
  });
  loop.start();
}

main();
