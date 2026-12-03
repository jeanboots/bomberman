import { GameLoop } from './game/loop';
import { createInitialState, updateState } from './game/state';
import { KeyboardInput } from './game/input';
import { PLAYER_SPAWN_X, PLAYER_SPAWN_Y } from './game/config';
import { bus } from './game/events';
import { Player } from './entities/player';
import { GameRenderer } from './render/renderer';
import { buildLevel, tileWorldPosition } from './render/level';
import { createPlayerMesh, PLAYER_MESH_HEIGHT } from './render/player';
import { BombView } from './render/bomb';
import { MapSystem, parseLevel } from './systems/map';
import { BombSystem } from './systems/bombs';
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

  // Bombes (BM-04, BM-19) : maintenir Espace pour viser, relâcher pour poser.
  // La bombe occupe son tile : elle bloque le déplacement du joueur.
  const bombs = new BombSystem(map);
  const player = new Player(PLAYER_SPAWN_X, PLAYER_SPAWN_Y, map, (x, y) => bombs.isTileOccupied(x, y));
  const input = new KeyboardInput(window);
  const playerMesh = createPlayerMesh();
  const bombView = new BombView(levelData.width, levelData.height);

  // Hook BM-05 : le système d'explosions s'y branchera pour calculer la portée.
  bus.on('bomb:exploded', ({ x, y }) => {
    console.info(`[bombs] détonation en (${x}, ${y}) — portée à implémenter (BM-05)`);
  });

  // Rendu (Three.js) + interface (DOM)
  const renderer = new GameRenderer(container);
  renderer.addObject(levelGroup);
  renderer.addObject(playerMesh);
  renderer.addObject(bombView.group);
  const hud = new Hud(document.body);

  window.addEventListener('resize', () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  });

  const loop = new GameLoop({
    update: (dt) => {
      updateState(state, dt);
      // BM-19 : appui d'Espace = début de visée — le joueur se pose sur sa
      // tuile pour que la cible du placement soit non ambiguë.
      if (input.consumeSpacePress()) player.settle();
      // Relâchement d'Espace → pose de la bombe : case adjacente dans la
      // direction visée, ou case du joueur en fallback (géré par BombSystem).
      // Avant `player.update` : si une direction est encore maintenue, la
      // nouvelle bombe bloque le déplacement sur sa propre tuile.
      if (input.consumeBombRelease()) {
        bombs.placeBomb(player.tilePos.x, player.tilePos.y, input.aimDirection);
      }
      // Pendant le maintien d'Espace, le déplacement est gelé : les touches de
      // direction ne servent qu'à viser.
      if (!input.isAiming) player.update(dt, input.direction);
      bombs.update(dt);
    },
    render: () => {
      hud.update(state);
      // Position monde interpolée : la grille est centrée sur l'origine.
      const pos = tileWorldPosition(player.x, player.y, levelData.width, levelData.height);
      playerMesh.position.set(pos.x, PLAYER_MESH_HEIGHT / 2, pos.z);
      bombView.sync(bombs.activeBombs);
      renderer.render();
    },
  });
  loop.start();
}

main();
