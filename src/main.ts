import { GameLoop } from './game/loop';
import { createInitialState, updateState } from './game/state';
import { GameStateMachine } from './game/stateMachine';
import { KeyboardInput, MergedInput } from './game/input';
import type { GameInput } from './game/input';
import { PLAYER_SPAWN_X, PLAYER_SPAWN_Y } from './game/config';
import { bus } from './game/events';
import { Player } from './entities/player';
import { GameRenderer } from './render/renderer';
import { buildLevel, rebuildLevel, removeTileMesh, tileWorldPosition } from './render/level';
import { applyPlayerCombatVisuals, createPlayerMesh, PLAYER_MESH_HEIGHT, PlayerBob } from './render/player';
import { BombView } from './render/bomb';
import { ExplosionView } from './render/explosion';
import { EffectsView } from './render/effects';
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
import { LevelManager } from './systems/levelManager';
import { EffectsSystem, EXPLOSION_SHAKE_INTENSITY } from './systems/effects';
import { AudioSystem } from './systems/audio';
import { Hud } from './ui/hud';
import { EnemyView } from './render/enemy';
import { FadeOverlay } from './ui/fade';
import { GameScreens } from './ui/screens';
import { TouchControls, isTouchDevice } from './ui/touchControls';
import { OrientationGuard } from './ui/orientation';
import type { LevelData } from './levels/level';
import level1Data from './levels/level1.json';
import level2Data from './levels/level2.json';
import level3Data from './levels/level3.json';

function main(): void {
  const container = document.querySelector<HTMLDivElement>('#app');
  if (!container) throw new Error("Conteneur '#app' introuvable dans index.html");

  // Logique (TS pur)
  const state = createInitialState();

  // Progression de niveaux (BM-12) : les 3 niveaux, difficulté croissante.
  // Les spawns d'ennemis sont déclarés dans le JSON ; l'IA Patrol (BM-08) et
  // le Chaser qui poursuit le joueur (BM-09) sont implémentés.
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
  // Joueur créé avant les ennemis : le Chaser (BM-09) lit sa tuile pour la poursuite.
  const player = new Player(PLAYER_SPAWN_X, PLAYER_SPAWN_Y, map, (x, y) => bombs.isTileOccupied(x, y));
  // Ennemis (BM-08/BM-09) : Patrol (patrouille) + Chaser (poursuite du joueur),
  // mort par explosion. Leur tuile ancrée est déclarée à BombSystem : elle bloque
  // le joueur et le placement de bombes. Réinstancié sur `level:change` (BM-12)
  // avec les spawns du nouveau niveau.
  let enemies = new EnemySystem(levelData, map, bombs, explosions, () => player.tilePos);
  // Items au sol (BM-06) : drop des blocs détruits — power-up aléatoire (25%)
  // sur un DESTRUCTIBLE, clé TOUJOURS sur un KEY_BLOCK. Branché sur `tile:destroyed`.
  const items = new ItemSystem();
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
  // Combat (BM-10) : dégâts du joueur (explosion / contact ennemi), vies,
  // mort + respawn, score des ennemis tués et fin de partie.
  const combat = new CombatSystem(state, player, enemies, explosions);
  const keyboard = new KeyboardInput(window);
  // BM-20 : détection de plateforme — si l'appareil supporte le tactile, on
  // ajoute les contrôles tactiles (croix + bombe + pause) ; ils coexistent
  // avec le clavier. Sur un desktop sans tactile, rien ne change.
  const touch = isTouchDevice() ? new TouchControls(document.body) : null;
  const input: GameInput = touch !== null ? new MergedInput([keyboard, touch]) : keyboard;
  // Audio (BM-15) : SFX + musique de fond synthétisés en WebAudio. L'`AudioContext`
  // n'est créée qu'à la première interaction utilisateur (politique autoplay).
  const audio = new AudioSystem();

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
  // BM-14 : état initial du HUD (score, bombes, vies) — mis à jour ensuite en
  // temps réel via les événements du bus.
  hud.setScore(state.score);
  hud.setBombs(bombs.bombCount, bombs.maxBombs);
  hud.setLives(state.lives);
  // Mute (BM-15) : persisté en localStorage, restauré au démarrage.
  hud.setMuted(audio.muted);
  // Voile de fondu noir entre les niveaux (BM-12).
  const fade = new FadeOverlay(document.body);

  // Machine à états du jeu (BM-13) : MENU → PLAYING ⇄ PAUSED → GAME_OVER / VICTORY.
  // Démarre au menu : le monde est construit mais gelé derrière l'écran titre.
  const machine = new GameStateMachine();
  // Écrans en overlay DOM (BM-13) — pas de Three.js. Sur un appareil tactile,
  // les sous-titres indiquent la commande au doigt (BM-20).
  const screens = new GameScreens(document.body, { touch: touch !== null });
  screens.show(machine.current);

  // BM-20 : le jeu se joue en mode paysage sur téléphone. En portrait, un voile
  // plein écran demande de repasser en paysage ; la partie est mise en pause
  // pendant ce temps (reprise automatique au retour en paysage). Uniquement
  // sur appareil tactile — sans tactile, rien ne change (non régressif).
  let orientationPaused = false;
  if (isTouchDevice()) {
    new OrientationGuard(document.body, {
      onPortrait: () => {
        // On gèle seulement si la partie est en cours : menu / game over /
        // victoire n'ont rien à mettre en pause (le voile suffit).
        if (machine.current === 'playing') {
          orientationPaused = true;
          machine.transition('paused');
          screens.show(machine.current);
        }
      },
      onLandscape: () => {
        // Reprendre uniquement si c'est la garde qui a mis en pause — une
        // pause manuelle (⏸ / P) doit rester en place.
        if (orientationPaused && machine.current === 'paused') {
          machine.transition('playing');
          screens.show(machine.current);
        }
        orientationPaused = false;
      },
    });
  }

  // Chargement d'un niveau (BM-12/BM-13) : on recharge la carte et on
  // réinitialise tous les systèmes (power-ups compris). Sert au passage au
  // niveau suivant (`level:change`) et au restart complet (retour niveau 1).
  function loadLevel(level: LevelData): void {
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
    // BM-14 : compteur de bombes remis à 0/limite initiale (bombes effacées,
    // BOMB_PLUS perdu).
    hud.setBombs(bombs.bombCount, bombs.maxBombs);
    player.respawnAt(PLAYER_SPAWN_X, PLAYER_SPAWN_Y);
    // Ennemis (BM-08/BM-09) : réinstanciés sur les spawns du nouveau niveau —
    // les ancres de l'ancienne génération ont été effacées par `bombs.clear()`.
    // Le Chaser (BM-09) lit la tuile du joueur pour sa poursuite.
    enemies = new EnemySystem(level, map, bombs, explosions, () => player.tilePos);
    // Le combat lit la génération courante (les contacts ennemis).
    combat.setEnemies(enemies);
    // La porte peut être ailleurs : on reconstruit sa vue sur la nouvelle tuile.
    doorView.dispose();
    renderer.scene.remove(doorView.group);
    doorView = new DoorView(level.width, level.height, door.doorPos);
    renderer.addObject(doorView.group);
    hud.setLevel(levelManager.levelNumber, levelManager.levelCount);
  }

  // BM-12 : chargement du niveau suivant — émis par `LevelManager` quand le
  // fondu de sortie est terminé. Le monde reste gelé pendant le fondu d'entrée
  // qui se fait dessus.
  bus.on('level:change', ({ level }) => loadLevel(level));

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
  // Plus aucune vie (BM-10) : le jeu se fige et l'écran game over s'affiche
  // avec le score final (BM-13).
  bus.on('game:over', ({ score }) => {
    machine.transition('game-over');
    screens.setScore(score);
    screens.show(machine.current);
  });
  // Dernier niveau terminé (BM-12) : écran de victoire avec le score final (BM-13).
  bus.on('game:victory', () => {
    machine.transition('victory');
    screens.setScore(state.score);
    screens.show(machine.current);
  });

  // Restart propre (BM-13) : tout l'état est réinitialisé — vies, score, temps,
  // retour au niveau 1.
  function restartGame(): void {
    Object.assign(state, createInitialState());
    combat.reset();
    levelManager.reset();
    loadLevel(levelManager.current);
    machine.transition('playing');
    screens.show(machine.current);
  }

  // BM-14 : le HUD se met à jour en temps réel via les événements du bus.
  bus.on('score:changed', ({ score }) => {
    hud.setScore(score);
  });
  // Vie perdue : `state.lives` a déjà été décrémenté par `CombatSystem`.
  bus.on('player:died', () => {
    hud.setLives(state.lives);
  });
  // Bombes posées / retirées (détonation ou réaction en chaîne) → compteur de
  // bombes actives. Le compte est relu depuis `BombSystem` : toujours cohérent.
  bus.on('bomb:placed', () => {
    hud.setBombs(bombs.bombCount, bombs.maxBombs);
  });
  bus.on('bomb:removed', () => {
    hud.setBombs(bombs.bombCount, bombs.maxBombs);
  });
  // BOMB_PLUS ramassé (BM-07) : la limite de bombes a déjà été appliquée à
  // `BombSystem` avant l'émission de l'événement.
  bus.on('item:picked', ({ type }) => {
    if (type === 'BOMB_PLUS') hud.setBombs(bombs.bombCount, bombs.maxBombs);
  });

  // SFX (BM-15) : chaque événement du bus déclenche un son synthétisé.
  bus.on('bomb:placed', () => audio.playSfx('bomb-placed'));
  // Une détonation par explosion, réactions en chaîne comprises (`explosion:start`).
  bus.on('explosion:start', () => audio.playSfx('explosion'));
  bus.on('item:picked', () => audio.playSfx('item-picked'));
  // Clé ramassée (BM-11) : la porte commence à s'ouvrir — carillon + clac.
  bus.on('key:picked', () => audio.playSfx('door-opened'));
  bus.on('player:died', () => audio.playSfx('player-died'));
  bus.on('level:change', () => audio.playSfx('level-transition'));
  // Jingles de fin de partie (BM-13) : la musique s'arrête, le jingle joue.
  bus.on('game:over', () => audio.playSfx('game-over'));
  bus.on('game:victory', () => audio.playSfx('victory'));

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
      // BM-20 : la visibilité des contrôles tactiles suit la phase du jeu —
      // croix + bombe en `playing`, bouton pause en `playing`/`paused`, couche
      // de touche pour démarrer / rejouer dans les autres phases.
      touch?.setPhase(machine.current);

      // Les appuis sont consommés chaque frame, dans tous les états : un appui
      // ne doit jamais « traverser » un changement d'état (mort BM-10, pause /
      // menu / restart BM-13).
      const enterPressed = input.consumeEnterPress();
      const pausePressed = input.consumePausePress();
      const spacePressed = input.consumeSpacePress();
      const bombReleased = input.consumeBombRelease();

      // Mute (BM-15) : M bascule le son dans tous les états ; l'indicateur du
      // HUD est mis à jour avec l'état résultant.
      if (input.consumeMutePress()) hud.setMuted(audio.toggleMute());
      // Audio (BM-15) : la musique ne joue qu'en phase `playing` ; le
      // séquenceur avance sur l'horloge WebAudio, pas sur `dt`.
      audio.update(machine.current);

      // États du jeu (BM-13) : le monde est gelé hors de la phase `playing`.
      switch (machine.current) {
        case 'menu':
          if (enterPressed) {
            machine.transition('playing');
            screens.show(machine.current);
          }
          return;
        case 'paused':
          if (pausePressed) {
            machine.transition('playing');
            screens.show(machine.current);
          }
          return;
        case 'game-over':
        case 'victory':
          if (enterPressed) restartGame();
          return;
        case 'playing':
          break;
      }

      // Pause (BM-13) : P fige tout, y compris les transitions de niveau.
      if (pausePressed) {
        machine.transition('paused');
        screens.show(machine.current);
        return;
      }

      // BM-12 : la transition (fondu + chargement) avance même quand le monde
      // est gelé ; pendant `fading-out`/`fading-in`, seuls ce système et le
      // voile de fondu sont animés.
      levelManager.update(dt);
      if (!levelManager.isPlaying) return;

      updateState(state, dt);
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
      // Ennemis (BM-08/BM-09) : mort par explosion, puis IA (patrouille / poursuite).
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
      // Effets visuels (BM-16) : particules en vol + amortissement du shake.
      effects.update(dt);

      // BM-12 : le joueur posé sur la porte ouverte sort du niveau — la
      // transition (fondu 0.5 s) démarre, puis chargement du niveau suivant ou
      // `game:victory` (dernier niveau, hook BM-13). Vérifié APRÈS combat : un
      // joueur mort cette frame sur la tuile de la porte respawn au lieu de
      // passer le niveau (BM-10).
      if (combat.playerPhase === 'alive') {
        const doorPos = door.doorPos;
        if (door.doorOpen && doorPos !== null) {
          const tile = player.tilePos;
          if (player.isSettled && tile.x === doorPos.x && tile.y === doorPos.y) {
            levelManager.onDoorCrossed();
          }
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
