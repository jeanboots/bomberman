import { GameLoop } from './game/loop';
import { createInitialState, updateState } from './game/state';
import { KeyboardInput } from './game/input';
import { PLAYER_SPAWN_X, PLAYER_SPAWN_Y } from './game/config';
import { bus } from './game/events';
import { Player } from './entities/player';
import { GameRenderer } from './render/renderer';
import { buildLevel, rebuildLevel, removeTileMesh, tileWorldPosition } from './render/level';
import { createPlayerMesh, PLAYER_MESH_HEIGHT, PlayerBob } from './render/player';
import { BombView } from './render/bomb';
import { ExplosionView } from './render/explosion';
import { EffectsView } from './render/effects';
import { ItemView } from './render/item';
import { DoorView } from './render/door';
import { MapSystem, parseLevel } from './systems/map';
import { BombSystem } from './systems/bombs';
import { ExplosionSystem } from './systems/explosion';
import { EnemySystem } from './systems/enemies';
import { ItemSystem } from './systems/items';
import { DoorSystem } from './systems/door';
import { PickupSystem } from './systems/pickup';
import { LevelManager } from './systems/levelManager';
import { EffectsSystem, EXPLOSION_SHAKE_INTENSITY } from './systems/effects';
import { Hud } from './ui/hud';
import { EnemyView } from './render/enemy';
import { FadeOverlay } from './ui/fade';
import level1Data from './levels/level1.json';
import level2Data from './levels/level2.json';
import level3Data from './levels/level3.json';

function main(): void {
  const container = document.querySelector<HTMLDivElement>('#app');
  if (!container) throw new Error("Conteneur '#app' introuvable dans index.html");

  // Logique (TS pur)
  const state = createInitialState();

  // Progression de niveaux (BM-12) : les 3 niveaux, difficulté croissante.
  // Les spawns d'ennemis sont déclarés dans le JSON ; l'IA Patrol est implémentée
  // (BM-08), le Chaser arrive avec BM-10.
  const levels = [parseLevel(level1Data), parseLevel(level2Data), parseLevel(level3Data)];
  const levelManager = new LevelManager(levels);
  let levelData = levelManager.current;

  // Carte : données JSON → validation typée → meshes 3D dans la scène.
  const map = new MapSystem(levelData);
  const levelGroup = buildLevel(levelData);

  // Bombes (BM-04, BM-19) : maintenir Espace pour viser, relâcher pour poser.
  // La bombe occupe son tile : elle bloque le déplacement du joueur.
  const bombs = new BombSystem(map);
  // Explosions (BM-05) : portée + réactions en chaîne, branchées sur `bomb:exploded`.
  const explosions = new ExplosionSystem(map, bombs);
  // Ennemis (BM-08) : patrouille + mort par explosion. Leur tuile ancrée est
  // déclarée à BombSystem : elle bloque le joueur et le placement de bombes.
  // Réinstancié sur `level:change` (BM-12) avec les spawns du nouveau niveau.
  let enemies = new EnemySystem(levelData, map, bombs, explosions);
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
  // Effets visuels (BM-16) : pool de particules borné + screen shake. Branchés
  // sur les événements du bus ci-dessous ; `update` chaque frame comme les autres.
  const effects = new EffectsSystem();
  const input = new KeyboardInput(window);

  // Rendu (Three.js) + interface (DOM)
  const renderer = new GameRenderer(container);
  renderer.addObject(levelGroup);
  const playerMesh = createPlayerMesh();
  renderer.addObject(playerMesh);
  // Bobbing du joueur (BM-16) : flottement vertical pendant le déplacement.
  const playerBob = new PlayerBob();
  const bombView = new BombView(levelData.width, levelData.height);
  const explosionView = new ExplosionView(levelData.width, levelData.height);
  const enemyView = new EnemyView(levelData.width, levelData.height);
  const itemView = new ItemView(levelData.width, levelData.height);
  // Particules (BM-16) : un seul THREE.Points à buffers préalloués.
  const effectsView = new EffectsView();
  // La position de la porte peut changer d'un niveau à l'autre : `doorView` est
  // reconstruit sur `level:change` (BM-12).
  let doorView = new DoorView(levelData.width, levelData.height, door.doorPos);
  renderer.addObject(bombView.group);
  renderer.addObject(explosionView.group);
  renderer.addObject(enemyView.group);
  renderer.addObject(itemView.group);
  renderer.addObject(doorView.group);
  renderer.addObject(effectsView.group);
  const hud = new Hud(document.body);
  hud.setLevel(levelManager.levelNumber, levelManager.levelCount);
  // Voile de fondu noir entre les niveaux (BM-12).
  const fade = new FadeOverlay(document.body);

  // BM-12 : chargement du niveau suivant — émis par `LevelManager` quand le
  // fondu de sortie est terminé. On recharge la carte et on réinitialise tous
  // les systèmes (power-ups compris) ; le monde reste gelé pendant le fondu
  // d'entrée qui se fait dessus.
  bus.on('level:change', ({ level }) => {
    levelData = level;
    map.load(level);
    rebuildLevel(levelGroup, level);
    bombs.clear();
    explosions.clear();
    items.clear();
    door.reset();
    // Effets visuels (BM-16) : particules et screen shake de l'ancien niveau
    // ne traversent pas la transition.
    effects.clear();
    // Power-ups réinitialisés (règle originale) : stats du joueur + limites
    // des bombes/explosions synchronisées.
    pickups.reset();
    player.respawn(PLAYER_SPAWN_X, PLAYER_SPAWN_Y);
    // Ennemis (BM-08) : réinstanciés sur les spawns du nouveau niveau — les
    // ancres de l'ancienne génération ont été effacées par `bombs.clear()`.
    enemies = new EnemySystem(level, map, bombs, explosions);
    // La porte peut être ailleurs : on reconstruit sa vue sur la nouvelle tuile.
    doorView.dispose();
    renderer.scene.remove(doorView.group);
    doorView = new DoorView(level.width, level.height, door.doorPos);
    renderer.addObject(doorView.group);
    hud.setLevel(levelManager.levelNumber, levelManager.levelCount);
  });

  // Détonation → calcul de la portée et des réactions en chaîne (BM-05).
  bus.on('bomb:exploded', ({ x, y }) => {
    explosions.explode(x, y);
  });
  // Un bloc DESTRUCTIBLE détruit par une explosion disparaît du niveau 3D.
  bus.on('tile:destroyed', ({ x, y }) => {
    removeTileMesh(levelGroup, x, y);
  });

  // Effets visuels (BM-16) : chaque explosion déclenche un nuage d'étincelles
  // et un screen shake ; les blocs détruits laissent des débris (couleurs selon
  // le type de tile) et les ennemis tués une volée rouge. Les positions monde
  // viennent de `tileWorldPosition` (grille centrée sur l'origine).
  bus.on('explosion:start', ({ x, y }) => {
    const pos = tileWorldPosition(x, y, levelData.width, levelData.height);
    effects.spawnExplosionBurst(pos.x, pos.z);
    effects.addShake(EXPLOSION_SHAKE_INTENSITY);
  });
  bus.on('tile:destroyed', ({ x, y, type }) => {
    const pos = tileWorldPosition(x, y, levelData.width, levelData.height);
    effects.spawnDebrisBurst(pos.x, pos.z, type);
  });
  bus.on('enemy:killed', ({ x, y }) => {
    const pos = tileWorldPosition(x, y, levelData.width, levelData.height);
    effects.spawnDeathBurst(pos.x, pos.z);
  });

  window.addEventListener('resize', () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  });

  const loop = new GameLoop({
    update: (dt) => {
      // BM-12 : la transition (fondu + chargement) avance même quand le monde
      // est gelé ; pendant `fading-out`/`fading-in`, seuls ce système et le
      // voile de fondu sont animés.
      levelManager.update(dt);
      if (!levelManager.isPlaying) return;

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
      // l'item éventuel de sa tuile (stats + `item:picked`).
      pickups.update(dt);
      // Effets visuels (BM-16) : particules en vol + amortissement du shake.
      effects.update(dt);

      // BM-12 : le joueur posé sur la porte ouverte sort du niveau — la
      // transition (fondu 0.5 s) démarre, puis chargement du niveau suivant ou
      // `game:victory` (dernier niveau, hook BM-13).
      const doorPos = door.doorPos;
      if (door.doorOpen && doorPos !== null) {
        const tile = player.tilePos;
        if (player.isSettled && tile.x === doorPos.x && tile.y === doorPos.y) {
          levelManager.onDoorCrossed();
        }
      }
    },
    render: () => {
      hud.update(state);
      // Screen shake (BM-16) : décalage de caméra amorti sur 0.3 s par explosion.
      renderer.setCameraShake(effects.shakeOffsetX, effects.shakeOffsetZ);
      // Position monde interpolée + bobbing du joueur (BM-16). La grille est
      // centrée sur l'origine.
      const pos = tileWorldPosition(player.x, player.y, levelData.width, levelData.height);
      const bob = playerBob.update(!player.isSettled);
      playerMesh.position.set(pos.x, PLAYER_MESH_HEIGHT / 2 + bob, pos.z);
      bombView.sync(bombs.activeBombs);
      explosionView.sync(explosions.activeExplosions);
      enemyView.sync(enemies.activeEnemies);
      itemView.sync(items.activeItems);
      doorView.sync({ hasKey: door.hasKey, doorOpen: door.doorOpen, openProgress: door.openProgress });
      // Particules (BM-16) : copie des particules actives dans le buffer de points.
      effectsView.sync(effects.activeParticles);
      // Voile de fondu (BM-12) : noir pendant les transitions, invisible sinon.
      fade.setOpacity(levelManager.fadeProgress);
      renderer.render();
    },
  });
  loop.start();
}

main();
