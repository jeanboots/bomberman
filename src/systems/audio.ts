import type { GamePhase } from '../game/stateMachine';

/**
 * Système audio (BM-15) — SFX + musique de fond, 100 % synthétisés en WebAudio.
 *
 * Aucun fichier `.wav`/`.ogg` : tous les sons sont générés par oscillateurs et
 * bruit blanc au moment du jeu (pas d'assets à charger, pas de latence de
 * décodage). Deux bus de gain sous un master : `musicGain` (BGM) et `sfxGain`
 * (effets) — le mute (touche M) coupe le master.
 *
 * Politique autoplay des navigateurs : l'`AudioContext` n'est créée qu'à la
 * première interaction utilisateur (`pointerdown` / `keydown`) ; avant cela,
 * `playSfx` et la musique sont des no-ops silencieux.
 *
 * Musique de fond : boucle chiptune originale (style Bomberman 1989) — carré
 * pour la mélodie, triangle pour la basse, kick/snare/charley synthétisés.
 * Un séquenceur à anticipation (`LOOKAHEAD`) planifie les notes sur l'horloge
 * WebAudio ; `update(phase)` (appelé chaque frame depuis `main.ts`) le fait
 * avancer et ne joue la musique qu'en phase `playing` (BM-13).
 *
 * Mute : basculé par `toggleMute()` (touche M, gérée dans `main.ts`), persisté
 * en `localStorage` (`bomberman.muted`).
 */

/** Clé localStorage du mute (BM-15). */
const MUTE_STORAGE_KEY = 'bomberman.muted';

/** Tempo de la boucle musicale (battements par minute). */
const MUSIC_TEMPO_BPM = 150;
/** Durée d'une noire, en secondes. */
const BEAT_DURATION = 60 / MUSIC_TEMPO_BPM;
/** Anticipation du séquenceur : notes planifiées jusqu'à ce délai à l'avance (secondes). */
const SCHEDULER_LOOKAHEAD = 0.25;

/** Niveaux de gain relatifs des voix musicales (mixés sous `MUSIC_GAIN`). */
const MUSIC_GAIN = 0.4;
const LEAD_GAIN = 0.5;
const BASS_GAIN = 0.5;
const KICK_GAIN = 0.7;
const SNARE_GAIN = 0.28;
const HAT_GAIN = 0.1;
/** Niveau du bus SFX (au-dessus de la musique). */
const SFX_GAIN = 0.9;

/** Fréquence d'une note MIDI (A4 = 69 = 440 Hz). */
function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Événement musical planifié par le séquenceur. */
interface MusicEvent {
  /** Instant dans la boucle, en secondes (à partir du début de l'itération). */
  t: number;
  kind: 'lead' | 'bass' | 'kick' | 'snare' | 'hat';
  /** Note MIDI — voix `lead` / `bass`. */
  midi?: number;
  /** Durée de la note, en secondes — voix `lead` / `bass`. */
  dur?: number;
  /** Accent (charley plus fort) — voix `hat`. */
  accent?: boolean;
}

/**
 * Mélodie (voix lead, carré), en tonalité de Do majeur : [noire, durée en
 * noires, note MIDI]. Huit mesures de 4 temps (32 noires) ; la dernière note
 * (Sol5 tenu) renvoie sur la première — boucle sans couture.
 */
const LEAD_NOTES: ReadonlyArray<readonly [number, number, number]> = [
  // Mesure 1 — Do
  [0, 0.5, 79], [0.5, 0.5, 76], [1, 0.5, 84], [1.5, 0.5, 83],
  [2, 0.5, 81], [2.5, 0.5, 79], [3, 0.5, 76], [3.5, 0.5, 74],
  // Mesure 2 — Fa
  [4, 0.5, 77], [4.5, 0.5, 81], [5, 0.5, 84], [5.5, 0.5, 83],
  [6, 0.5, 81], [6.5, 0.5, 79], [7, 0.5, 77], [7.5, 0.5, 76],
  // Mesure 3 — Sol
  [8, 0.5, 79], [8.5, 0.5, 83], [9, 0.5, 86], [9.5, 0.5, 84],
  [10, 0.5, 83], [10.5, 0.5, 81], [11, 0.5, 79], [11.5, 0.5, 76],
  // Mesure 4 — Do (résolution)
  [12, 1, 84], [13, 0.5, 79], [13.5, 0.5, 76], [14, 0.5, 74], [14.5, 1.5, 72],
  // Mesure 5 — Do
  [16, 0.5, 81], [16.5, 0.5, 84], [17, 0.5, 83], [17.5, 0.5, 81],
  [18, 0.5, 79], [18.5, 0.5, 76], [19, 0.5, 74], [19.5, 0.5, 76],
  // Mesure 6 — Fa
  [20, 0.5, 77], [20.5, 0.5, 81], [21, 0.5, 84], [21.5, 0.5, 81],
  [22, 0.5, 77], [22.5, 0.5, 81], [23, 1, 84],
  // Mesure 7 — Ré mineur
  [24, 0.5, 74], [24.5, 0.5, 77], [25, 0.5, 81], [25.5, 0.5, 79],
  [26, 0.5, 77], [26.5, 0.5, 76], [27, 1, 74],
  // Mesure 8 — Sol (renvoie sur la mesure 1)
  [28, 0.5, 79], [28.5, 0.5, 83], [29, 0.5, 86], [29.5, 0.5, 83],
  [30, 1.5, 79],
];

/** Fondements de la basse par mesure (note MIDI) : Do Fa Sol Do | Do Fa Ré Sol. */
const BASS_ROOTS: readonly number[] = [48, 53, 55, 48, 48, 53, 50, 55];

/** Durée totale de la boucle musicale, en secondes (8 mesures × 4 noires). */
const LOOP_DURATION = BASS_ROOTS.length * 4 * BEAT_DURATION;

/**
 * Construit la liste triée des événements d'une itération complète de la
 * boucle : mélodie + basse (fondement en croches, octave alternée) + batterie
 * (kick sur les temps 1/3, snare sur 2/4, charley en croches).
 */
function buildMusicEvents(): MusicEvent[] {
  const events: MusicEvent[] = [];

  for (const [beat, durBeats, midi] of LEAD_NOTES) {
    events.push({ t: beat * BEAT_DURATION, dur: durBeats * BEAT_DURATION, kind: 'lead', midi });
  }

  BASS_ROOTS.forEach((root, bar) => {
    for (let slot = 0; slot < 8; slot++) {
      events.push({
        t: (bar * 4 + slot * 0.5) * BEAT_DURATION,
        dur: 0.4 * BEAT_DURATION,
        kind: 'bass',
        midi: slot % 2 === 0 ? root : root + 12,
      });
    }
    for (let beat = 0; beat < 4; beat++) {
      events.push({ t: (bar * 4 + beat) * BEAT_DURATION, kind: beat % 2 === 0 ? 'kick' : 'snare' });
    }
    for (let slot = 0; slot < 8; slot++) {
      events.push({
        t: (bar * 4 + slot * 0.5) * BEAT_DURATION,
        kind: 'hat',
        accent: slot % 2 === 0,
      });
    }
  });

  events.sort((a, b) => a.t - b.t);
  return events;
}

/** Noms des effets sonores (branchés sur les événements du bus dans `main.ts`). */
export type SfxName =
  | 'bomb-placed' // pose de bombe (`bomb:placed`)
  | 'explosion' // détonation (`explosion:start`)
  | 'item-picked' // ramassage d'un power-up (`item:picked`)
  | 'door-opened' // clé ramassée, la porte s'ouvre (`key:picked`)
  | 'player-died' // mort du joueur (`player:died`, BM-10)
  | 'level-transition' // passage de niveau (`level:change`, BM-12)
  | 'game-over' // jingle game over (`game:over`, BM-10)
  | 'victory'; // jingle victoire (`game:victory`, BM-12)

export class AudioSystem {
  /** `AudioContext` — créée à la première interaction (politique autoplay). */
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  /** Buffer de bruit blanc partagé (snare, charley, explosion). */
  private noiseBuffer: AudioBuffer | null = null;

  /** Mute persisté en localStorage (exposé via le getter `muted`). */
  private mutedState: boolean;

  /** Événements d'une itération de la boucle, triés par instant. */
  private readonly events: MusicEvent[] = buildMusicEvents();
  /** Instant (horloge WebAudio) du début de l'itération de boucle en cours. */
  private loopStart = 0;
  /** Prochain événement à planifier dans `events`. */
  private nextEventIndex = 0;
  /** Musique de fond en cours (phase `playing`). */
  private musicOn = false;

  constructor() {
    let stored = false;
    try {
      stored = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      // localStorage indisponible (mode privé, fichier local…) : mute par défaut.
    }
    this.mutedState = stored;

    // Déverrouillage de l'audio à la première interaction utilisateur
    // (politique autoplay des navigateurs) — un seul geste suffit.
    window.addEventListener('pointerdown', this.unlock);
    window.addEventListener('keydown', this.unlock);
  }

  /** État du mute (`true` = son coupé). */
  get muted(): boolean {
    return this.mutedState;
  }

  /**
   * Bascule le mute et persiste le choix en localStorage. Retourne l'état
   * résultant (pour le HUD).
   */
  toggleMute(): boolean {
    this.mutedState = !this.mutedState;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, this.mutedState ? '1' : '0');
    } catch {
      // localStorage indisponible : le mute reste actif pour la session.
    }
    this.applyMute();
    return this.mutedState;
  }

  /**
   * Avance l'audio — à appeler chaque frame depuis la boucle de jeu, dans tous
   * les états (BM-13). La musique ne joue qu'en phase `playing` ; le
   * séquenceur s'appuie sur l'horloge WebAudio (`ctx.currentTime`), pas sur `dt`.
   */
  update(phase: GamePhase): void {
    const ctx = this.ctx;
    if (ctx === null) return; // pas encore déverrouillé : rien à planifier

    if (phase === 'playing' && !this.musicOn) this.startMusic();
    else if (phase !== 'playing' && this.musicOn) this.stopMusic();
    if (this.musicOn) this.scheduleMusic(ctx);
  }

  /** Joue un effet sonore — no-op silencieux avant déverrouillage ou en mute. */
  playSfx(name: SfxName): void {
    const ctx = this.ctx;
    if (ctx === null || this.muted || this.sfxGain === null) return;
    const at = ctx.currentTime + 0.01; // léger décalage : évite de couper un son en cours

    switch (name) {
      case 'bomb-placed': {
        // « Boum » sourd : descente de fréquence + petit claquement.
        this.tone(this.sfxGain, at, 0.12, 'sine', 170, 70, 0.5);
        this.noiseBurst(this.sfxGain, at, 0.04, 'highpass', 3000, 3000, 0.15);
        break;
      }
      case 'explosion': {
        // Rafale de bruit filtrée (900 → 120 Hz) + grave de choc.
        this.noiseBurst(this.sfxGain, at, 0.5, 'lowpass', 900, 120, 0.9);
        this.tone(this.sfxGain, at, 0.45, 'sine', 120, 38, 0.8);
        break;
      }
      case 'item-picked': {
        // Arpège montant Do6-Mi6-Sol6 (power-up ramassé).
        this.blip(this.sfxGain, at, 0.1, 'square', midiToFreq(84), 0.25);
        this.blip(this.sfxGain, at + 0.07, 0.1, 'square', midiToFreq(88), 0.25);
        this.blip(this.sfxGain, at + 0.14, 0.16, 'square', midiToFreq(91), 0.25);
        break;
      }
      case 'door-opened': {
        // Carillon de clé (Do7/Mi7) + clac mécanique de la porte qui s'ouvre.
        this.blip(this.sfxGain, at, 0.3, 'triangle', midiToFreq(96), 0.3);
        this.blip(this.sfxGain, at + 0.09, 0.35, 'triangle', midiToFreq(100), 0.25);
        this.tone(this.sfxGain, at, 0.18, 'square', 95, 60, 0.3);
        break;
      }
      case 'player-died': {
        // Jingle descendant Sol5-Mi5-Do5-La4.
        this.blip(this.sfxGain, at, 0.12, 'square', midiToFreq(79), 0.3);
        this.blip(this.sfxGain, at + 0.13, 0.12, 'square', midiToFreq(76), 0.3);
        this.blip(this.sfxGain, at + 0.26, 0.12, 'square', midiToFreq(72), 0.3);
        this.blip(this.sfxGain, at + 0.39, 0.32, 'square', midiToFreq(69), 0.3);
        break;
      }
      case 'level-transition': {
        // Glissando montant + arpège Do5-Mi5-Sol5-Do6 (passage de niveau).
        this.tone(this.sfxGain, at, 0.5, 'sawtooth', 180, 720, 0.18);
        const arpeggio = [72, 76, 79, 84];
        for (let i = 0; i < arpeggio.length; i++) {
          this.blip(this.sfxGain, at + i * 0.08, 0.1, 'square', midiToFreq(arpeggio[i]), 0.2);
        }
        break;
      }
      case 'game-over': {
        // Jingle funèbre descendant Do5-Sib4-Lab4-Sol4.
        this.blip(this.sfxGain, at, 0.22, 'square', midiToFreq(72), 0.3);
        this.blip(this.sfxGain, at + 0.26, 0.22, 'square', midiToFreq(70), 0.3);
        this.blip(this.sfxGain, at + 0.52, 0.22, 'square', midiToFreq(68), 0.3);
        this.blip(this.sfxGain, at + 0.78, 0.55, 'square', midiToFreq(67), 0.3);
        break;
      }
      case 'victory': {
        // Fanfare Do5-Mi5-Sol5 puis Do6 tenu + scintillement aigu.
        this.blip(this.sfxGain, at, 0.12, 'square', midiToFreq(72), 0.3);
        this.blip(this.sfxGain, at + 0.12, 0.12, 'square', midiToFreq(76), 0.3);
        this.blip(this.sfxGain, at + 0.24, 0.12, 'square', midiToFreq(79), 0.3);
        this.blip(this.sfxGain, at + 0.36, 0.5, 'square', midiToFreq(84), 0.3);
        this.blip(this.sfxGain, at + 0.36, 0.55, 'triangle', midiToFreq(96), 0.15);
        break;
      }
    }
  }

  /** Retire les listeners et ferme le contexte (pas de fuite d'audio). */
  dispose(): void {
    window.removeEventListener('pointerdown', this.unlock);
    window.removeEventListener('keydown', this.unlock);
    if (this.ctx !== null) void this.ctx.close();
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;
  }

  /** Crée le contexte et le graphe de gain à la première interaction. */
  private unlock = (): void => {
    window.removeEventListener('pointerdown', this.unlock);
    window.removeEventListener('keydown', this.unlock);
    if (this.ctx !== null) return;

    const ctx = new AudioContext();
    const masterGain = ctx.createGain();
    masterGain.gain.value = this.mutedState ? 0 : 1;
    masterGain.connect(ctx.destination);

    const musicGain = ctx.createGain();
    musicGain.gain.value = MUSIC_GAIN;
    musicGain.connect(masterGain);

    const sfxGain = ctx.createGain();
    sfxGain.gain.value = SFX_GAIN;
    sfxGain.connect(masterGain);

    // 1 s de bruit blanc, partagé par tous les sons à base de bruit.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.musicGain = musicGain;
    this.sfxGain = sfxGain;
    this.noiseBuffer = noiseBuffer;

    // Certains navigateurs démarrent en `suspended` : on relance explicitement.
    if (ctx.state === 'suspended') void ctx.resume();
  };

  /** Applique le mute au master gain (petit fondu pour éviter un clic). */
  private applyMute(): void {
    const ctx = this.ctx;
    const masterGain = this.masterGain;
    if (ctx === null || masterGain === null) return;
    const now = ctx.currentTime;
    const gain = masterGain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(this.mutedState ? 0 : 1, now + 0.02);
  }

  /** Démarre la musique au début de la boucle (prochaine frame). */
  private startMusic(): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    this.loopStart = ctx.currentTime + 0.1;
    this.nextEventIndex = 0;
    this.musicOn = true;
  }

  /** Arrête la musique : les notes déjà planifiées (≤ `LOOKAHEAD`) se terminent. */
  private stopMusic(): void {
    this.musicOn = false;
  }

  /** Planifie les notes de la boucle jusqu'à `SCHEDULER_LOOKAHEAD` à l'avance. */
  private scheduleMusic(ctx: AudioContext): void {
    // Resynchronisation après une longue pause (onglet en arrière-plan) : on ne
    // rejoue pas en rafale les notes manquées, on repart du début de la boucle.
    const next = this.events[this.nextEventIndex];
    if (next !== undefined && this.loopStart + next.t < ctx.currentTime - SCHEDULER_LOOKAHEAD) {
      this.loopStart = ctx.currentTime + 0.1;
      this.nextEventIndex = 0;
    }

    while (this.nextEventIndex < this.events.length) {
      const event = this.events[this.nextEventIndex];
      const at = this.loopStart + event.t;
      if (at > ctx.currentTime + SCHEDULER_LOOKAHEAD) break;

      this.scheduleEvent(event, Math.max(at, ctx.currentTime));
      this.nextEventIndex += 1;
      if (this.nextEventIndex >= this.events.length) {
        // Boucle : on repart du début à l'itération suivante.
        this.loopStart += LOOP_DURATION;
        this.nextEventIndex = 0;
      }
    }
  }

  /** Crée les nœuds WebAudio d'un événement musical (connectés au `musicGain`). */
  private scheduleEvent(event: MusicEvent, at: number): void {
    const musicGain = this.musicGain;
    if (musicGain === null) return;

    switch (event.kind) {
      case 'lead':
        this.blip(musicGain, at, event.dur ?? 0.2, 'square', midiToFreq(event.midi ?? 72), LEAD_GAIN);
        break;
      case 'bass':
        this.blip(musicGain, at, event.dur ?? 0.16, 'triangle', midiToFreq(event.midi ?? 48), BASS_GAIN);
        break;
      case 'kick':
        this.kick(at);
        break;
      case 'snare':
        this.noiseHit(musicGain, at, 0.12, 'bandpass', 1800, SNARE_GAIN);
        break;
      case 'hat':
        this.noiseHit(musicGain, at, 0.04, 'highpass', 6500, event.accent ? HAT_GAIN : HAT_GAIN * 0.5);
        break;
    }
  }

  /** Kick synthétisé : sine dont la fréquence s'effondre (150 → 45 Hz). */
  private kick(at: number): void {
    const ctx = this.ctx;
    const musicGain = this.musicGain;
    if (ctx === null || musicGain === null) return;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, at);
    osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(KICK_GAIN, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    osc.connect(gain).connect(musicGain);
    osc.start(at);
    osc.stop(at + 0.2);
  }

  /**
   * Note à enveloppe d'attaque/décroissance exponentielle (sans clic) — voix
   * mélodie, basse et SFX « blip ».
   */
  private blip(
    dest: AudioNode,
    at: number,
    dur: number,
    type: OscillatorType,
    freq: number,
    gain: number,
  ): void {
    const ctx = this.ctx;
    if (ctx === null) return;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(gain, at + 0.005);
    envelope.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(envelope).connect(dest);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  /**
   * Son à base de bruit blanc filtré (snare / charley / SFX) — le filtre peut
   * balayer de `fromHz` vers `toHz` sur la durée.
   */
  private noiseHit(
    dest: AudioNode,
    at: number,
    dur: number,
    filterType: BiquadFilterType,
    freq: number,
    gain: number,
  ): void {
    const ctx = this.ctx;
    if (ctx === null || this.noiseBuffer === null) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(gain, at);
    envelope.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(filter).connect(envelope).connect(dest);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  /** Oscillateur avec rampe de fréquence (SFX : poses, explosions, glissandos). */
  private tone(
    dest: AudioNode,
    at: number,
    dur: number,
    type: OscillatorType,
    fromHz: number,
    toHz: number,
    gain: number,
  ): void {
    const ctx = this.ctx;
    if (ctx === null) return;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, at);
    if (toHz !== fromHz) osc.frequency.exponentialRampToValueAtTime(toHz, at + dur);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(gain, at + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(envelope).connect(dest);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  /** Rafale de bruit filtré avec balayage de fréquence (SFX explosion…). */
  private noiseBurst(
    dest: AudioNode,
    at: number,
    dur: number,
    filterType: BiquadFilterType,
    fromHz: number,
    toHz: number,
    gain: number,
  ): void {
    const ctx = this.ctx;
    if (ctx === null || this.noiseBuffer === null) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(fromHz, at);
    if (toHz !== fromHz) filter.frequency.exponentialRampToValueAtTime(toHz, at + dur);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(gain, at);
    envelope.gain.exponentialRampToValueAtTime(0.001, at + dur);
    src.connect(filter).connect(envelope).connect(dest);
    src.start(at);
    src.stop(at + dur + 0.02);
  }
}
