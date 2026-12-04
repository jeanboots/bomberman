import { GameLoop } from './game/loop';
import { createInitialState, updateState } from './game/state';
import { KeyboardInput } from './game/input';
import { PLAYER_SPAWN_X, PLAYER_SPAWN_Y } from './game/config';
import { bus } from './game/events';
import { Player } from './entities/player';
import { GameRenderer } from './render/renderer';
import { buildLevel, removeTileMesh, tileWorldPosition } from './render/level';
import { applyPlayerCombatVisuals, createPlayerMesh, PLAYER_MESH_HEIGHT } from './render/player';
import { BombView } from './render/bomb';
import { ExplosionView } from './render/explosion';
import { ItemView } from './render/item';
import { DoorView } from './render/door';
import { MapSystem, parseLevel } from './systems/map';
import { BombSystem } from './systems/bombs';
import { ExplosionSystem } from './systems/explosion';
import { EnemySystem } from './systems/enemies';
import { CombatSystem } from './systems/combat';
import { ItemSystem } from './systems/items';
import { DoorSystem } from './systems/door';
import { PickupSystem } from './systems/pickup';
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

  // Bombes (BM-04, BM-19) : maintenir Espace pour viser, relâcher pour poser.
  // La bombe occupe son tile : elle bloque le déplacement du joueur.
  const bombs = new BombSystem(map);
  // Explosions (BM-05) : portée + réactions en chaîne, branchées sur `bomb:exploded`.
  const explosions = new ExplosionSystem(map, bombs);
  // Ennemis (BM-08) : patrouille + mort par explosion. Leur tuile ancrée est
  // déclarée à BombSystem : elle bloque le joueur et le placement de bombes.
  const enemies = new EnemySystem(levelData, map, bombs, explosions);
  // Items au sol (BM-06) : drop des blocs détruits — power-up aléatoire (25%)
  // sur un DESTRUCTIBLE, clé TOUJOURS sur un KEY_BLOCK. Branché sur `tile:destroyed`.
  const items = new ItemSystem();
  const player = new Player(PLAYER_SPAWN_X, PLAYER_SPAWN_Y, map, (x, y) => bombs.isTileOccupied(x, y));
  // Porte + clé (BM-11) : la clé du KEY_BLOCK ouvre la porte de sortie. La clé
  // est ramassée quand le joueur passe dessus ; après l'animation d'ouverture
  // (1s), la tuile DOOR devient traversable.
  const door = new DoorSystem(map, items, () => player.tilePos);
  // Ramassage des power-ups (BM-07) : le joueur entrant dans une tuile avec un
  // item voit son effet appliqué aux stats ; `item:picked` est émis sur le bus.
  const pickups = new PickupSystem(player, items, bombs, explosions);
  // Combat (BM-10) : dégâts du joueur (explosion / contact ennemi), vies,
  // mort + respawn, score des ennemis tués et fin de partie.
  const combat = new CombatSystem(state, player, enemies, explosions);
  const input = new KeyboardInput(window);
  const playerMesh = createPlayerMesh();
  const bombView = new BombView(levelData.width, levelData.height);
  const explosionView = new ExplosionView(levelData.width, levelData.height);
  const enemyView = new EnemyView(levelData.width, levelData.height);
  const itemView = new ItemView(levelData.width, levelData.height);
  const doorView = new DoorView(levelData.width, levelData.height, door.doorPos);

  // Détonation → calcul de la portée et des réactions en chaîne (BM-05).
  bus.on('bomb:exploded', ({ x, y }) => {
    explosions.explode(x, y);
  });
  // Un bloc DESTRUCTIBLE détruit par une explosion disparaît du niveau 3D.
  bus.on('tile:destroyed', ({ x, y }) => {
    removeTileMesh(levelGroup, x, y);
  });
  // Ennemi tué (BM-08) → score + `score:changed` (BM-10).
  bus.on('enemy:killed', () => {
    combat.onEnemyKilled();
  });
  // Plus aucune vie (BM-10) : le jeu se fige — BM-13 branchera son écran dessus.
  bus.on('game:over', () => {
    state.status = 'game-over';
  });

  // Rendu (Three.js) + interface (DOM)
  const renderer = new GameRenderer(container);
  renderer.addObject(levelGroup);
  renderer.addObject(playerMesh);
  renderer.addObject(bombView.group);
  renderer.addObject(explosionView.group);
  renderer.addObject(enemyView.group);
  renderer.addObject(itemView.group);
  renderer.addObject(doorView.group);
  const hud = new Hud(document.body);

  window.addEventListener('resize', () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  });

  const loop = new GameLoop({
    update: (dt) => {
      updateState(state, dt);
      // BM-10 : après `game:over` le jeu est figé — plus aucune mise à jour.
      if (state.status !== 'running') return;
      // Les appuis sont consommés chaque frame même pendant la mort : un
      // relâchement d'Espace en cours de mort ne doit pas poser de bombe au
      // respawn (BM-10).
      const spacePressed = input.consumeSpacePress();
      const bombReleased = input.consumeBombRelease();
      // BM-10 : pendant la mort / l'attente de respawn, le joueur est gelé —
      // ni déplacement, ni bombe.
      if (combat.playerPhase === 'alive') {
        // BM-19 : appui d'Espace = début de visée — le joueur se pose sur sa
        // tuile pour que la cible du placement soit non ambiguë.
        if (spacePressed) player.settle();
        // Relâchement d'Espace → pose de la bombe : case adjacente dans la
        // direction visée, ou case du joueur en fallback (géré par BombSystem).
        // Avant `player.update` : si une direction est encore maintenue, la
        // nouvelle bombe bloque le déplacement sur sa propre tuile.
        if (bombReleased) {
          bombs.placeBomb(player.tilePos.x, player.tilePos.y, input.aimDirection);
        }
        // Pendant le maintien d'Espace, le déplacement est gelé : les touches de
        // direction ne servent qu'à viser.
        if (!input.isAiming) player.update(dt, input.direction);
      }
      // Détonations → explosions.explode via le bus ; puis réactions en chaîne
      // et durée de vie des explosions actives.
      bombs.update(dt);
      explosions.update(dt);
      // Ennemis (BM-08) : mort par explosion, puis patrouille.
      enemies.update(dt);
      // Clé + porte (BM-11) : ramassage de la clé, animation d'ouverture.
      // AVANT `pickups.update` : les deux systèmes consomment les items de la
      // tuile du joueur — la clé doit partir à DoorSystem (qui ouvre la porte),
      // sinon PickupSystem la ramasserait en premier sans effet sur la porte.
      door.update(dt);
      // Ramassage (BM-07) : après les mises à jour du monde, le joueur ramasse
      // l'item éventuel de sa tuile (stats + `item:picked`). Un joueur mort ne
      // ramasse rien (BM-10).
      if (combat.playerPhase === 'alive') pickups.update(dt);
      // Combat (BM-10) : en dernier — lit les positions finales et la zone de
      // dégâts des explosions de cette frame ; gère mort/respawn, score et
      // fin de partie (`game:over` fige le jeu à la frame suivante).
      combat.update(dt);
    },
    render: () => {
      hud.update(state);
      // Position monde interpolée : la grille est centrée sur l'origine.
      const pos = tileWorldPosition(player.x, player.y, levelData.width, levelData.height);
      playerMesh.position.set(pos.x, PLAYER_MESH_HEIGHT / 2, pos.z);
      // Visuels de combat (BM-10) : rétrécissement à la mort, invisibilité
      // pendant le respawn, clignotement d'invincibilité.
      applyPlayerCombatVisuals(
        playerMesh,
        combat.playerPhase,
        combat.deathProgress,
        combat.invincibleTimeLeft,
      );
      bombView.sync(bombs.activeBombs);
      explosionView.sync(explosions.activeExplosions);
      enemyView.sync(enemies.activeEnemies);
      itemView.sync(items.activeItems);
      doorView.sync({ hasKey: door.hasKey, doorOpen: door.doorOpen, openProgress: door.openProgress });
      renderer.render();
    },
  });
  loop.start();
}

main();
