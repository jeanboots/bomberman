import { GameLoop } from './game/loop';
import { createInitialState, updateState } from './game/state';
import { KeyboardInput } from './game/input';
import { PLAYER_SPAWN_X, PLAYER_SPAWN_Y } from './game/config';
import { bus } from './game/events';
import { Player } from './entities/player';
import { GameRenderer } from './render/renderer';
import { buildLevel, removeTileMesh, tileWorldPosition } from './render/level';
import { createPlayerMesh, PLAYER_MESH_HEIGHT } from './render/player';
import { BombView } from './render/bomb';
import { ExplosionView } from './render/explosion';
import { MapSystem, parseLevel } from './systems/map';
import { BombSystem } from './systems/bombs';
import { ExplosionSystem } from './systems/explosion';
import { EnemySystem } from './systems/enemies';
import { Hud } from './ui/hud';
import { EnemyView } from './render/enemy';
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

  // Bombes (BM-04) : Espace pose une bombe sur la tuile devant le joueur.
  // La bombe occupe son tile : elle bloque le déplacement du joueur.
  const bombs = new BombSystem(map);
  // Explosions (BM-05) : portée + réactions en chaîne, branchées sur `bomb:exploded`.
  const explosions = new ExplosionSystem(map, bombs);
  // Ennemis (BM-08) : patrouille + mort par explosion. Leur tuile ancrée est
  // déclarée à BombSystem : elle bloque le joueur et le placement de bombes.
  const enemies = new EnemySystem(levelData, map, bombs, explosions);
  const player = new Player(PLAYER_SPAWN_X, PLAYER_SPAWN_Y, map, (x, y) => bombs.isTileOccupied(x, y));
  const input = new KeyboardInput(window);
  const playerMesh = createPlayerMesh();
  const bombView = new BombView(levelData.width, levelData.height);
  const explosionView = new ExplosionView(levelData.width, levelData.height);
  const enemyView = new EnemyView(levelData.width, levelData.height);

  // Détonation → calcul de la portée et des réactions en chaîne (BM-05).
  bus.on('bomb:exploded', ({ x, y }) => {
    explosions.explode(x, y);
  });
  // Un bloc DESTRUCTIBLE détruit par une explosion disparaît du niveau 3D.
  bus.on('tile:destroyed', ({ x, y }) => {
    removeTileMesh(levelGroup, x, y);
  });

  // Rendu (Three.js) + interface (DOM)
  const renderer = new GameRenderer(container);
  renderer.addObject(levelGroup);
  renderer.addObject(playerMesh);
  renderer.addObject(bombView.group);
  renderer.addObject(explosionView.group);
  renderer.addObject(enemyView.group);
  const hud = new Hud(document.body);

  window.addEventListener('resize', () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  });

  const loop = new GameLoop({
    update: (dt) => {
      updateState(state, dt);
      player.update(dt, input.direction);
      // Espace : une bombe par appui, posée sur la tuile devant le joueur —
      // quand il est immobile sur sa tuile et que la direction regardée est connue.
      if (input.consumeBomb() && player.isSettled && player.facing !== null) {
        bombs.placeBomb(player.tilePos.x, player.tilePos.y, player.facing);
      }
      // Détonations → explosions.explode via le bus ; puis réactions en chaîne
      // et durée de vie des explosions actives.
      bombs.update(dt);
      explosions.update(dt);
      // Ennemis (BM-08) : mort par explosion, puis patrouille.
      enemies.update(dt);
    },
    render: () => {
      hud.update(state);
      // Position monde interpolée : la grille est centrée sur l'origine.
      const pos = tileWorldPosition(player.x, player.y, levelData.width, levelData.height);
      playerMesh.position.set(pos.x, PLAYER_MESH_HEIGHT / 2, pos.z);
      bombView.sync(bombs.activeBombs);
      explosionView.sync(explosions.activeExplosions);
      enemyView.sync(enemies.activeEnemies);
      renderer.render();
    },
  });
  loop.start();
}

main();
