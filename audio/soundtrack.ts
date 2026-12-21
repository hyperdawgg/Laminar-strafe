// Procedural 10-track synth soundtrack (Web Audio) + persisted jukebox prefs.

export type LoopMode = 'playlist' | 'single';

export const JUKEBOX_GENRE_GROUPS = [
  'All',
  'Synthwave',
  'Cyberpunk',
  'Ambient',
] as const;

export type GenreGroup = (typeof JUKEBOX_GENRE_GROUPS)[number];

export interface JukeboxPrefs {
  trackIndex: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  loopMode: LoopMode;
}

export interface SoundtrackTrack {
  index: number;
  code: string;
  title: string;
  bpm: number;
  style: string;
  genreGroup: Exclude<GenreGroup, 'All'>;
  accent: string;
  root: number;
  scale: number[];
  pattern: number[];
  bassPattern: number[];
  wave: OscillatorType;
}

const SCALE_MINOR = new Array(0, 2, 3, 5, 7, 8, 10);
const SCALE_DORIAN = new Array(0, 2, 3, 5, 7, 9, 10);
const SCALE_PENTA = new Array(0, 3, 5, 7, 10);



function makeTrack(
  index: number,
  title: string,
  bpm: number,
  style: string,
  genreGroup: Exclude<GenreGroup, 'All'>,
  accent: string,
  root: number,
  scale: number[],
  wave: OscillatorType,
): SoundtrackTrack {
  const code = String(index + 1).padStart(2, '0');
  const pattern = Array.from({length: 16}, (_, i) =>
    scale[Math.floor((Math.abs(Math.sin(i * 12.9898 + root) * 43758.5453) % 1) * scale.length)] ?? 0,
  );
  const bassPattern = Array.from(
    {length: 16},
    (_, i) => (i % 4 === 0 ? 0 : i % 4 === 2 ? 3 : 7),
  );
  return {index, code, title, bpm, style, genreGroup, accent, root, scale, pattern, bassPattern, wave};
}

export const SOUNDTRACK_TRACKS: readonly SoundtrackTrack[] = [
  makeTrack(0, 'Neon Skyline', 100, 'Neon Synth', 'Synthwave', '#22d3ee', 220, SCALE_MINOR, 'triangle'),
  makeTrack(1, 'Laminar Flow', 92, 'Deep Pulse', 'Cyberpunk', '#38bdf8', 196, SCALE_DORIAN, 'sawtooth'),
  makeTrack(2, 'Chrome Sunset', 84, 'Retro Drift', 'Synthwave', '#f472b6', 174.6, SCALE_PENTA, 'square'),
  makeTrack(3, 'Gravity Well', 112, 'Dark Bass', 'Cyberpunk', '#a855f7', 233.1, SCALE_MINOR, 'triangle'),
  makeTrack(4, 'Slipstream', 124, 'High Speed', 'Cyberpunk', '#2dd4bf', 261.6, SCALE_DORIAN, 'sawtooth'),
  makeTrack(5, 'Violet Drift', 88, 'Chill Wave', 'Ambient', '#c084fc', 207.7, SCALE_MINOR, 'square'),
  makeTrack(6, 'Cloud Runner', 96, 'Sky Glide', 'Ambient', '#60a5fa', 185, SCALE_PENTA, 'triangle'),
  makeTrack(7, 'Ion Storm', 132, 'Overdrive', 'Cyberpunk', '#f43f5e', 246.9, SCALE_MINOR, 'sawtooth'),
  makeTrack(8, 'Prism Arcade', 108, 'Bit Synth', 'Synthwave', '#facc15', 220, SCALE_DORIAN, 'square'),
  makeTrack(9, 'Apex Velocity', 140, 'Hyper Rush', 'Cyberpunk', '#34d399', 277.2, SCALE_PENTA, 'sawtooth'),
];

const STORAGE_KEY = 'laminar_jukebox_prefs_v1';
const DEFAULT_PREFS: JukeboxPrefs = {
  trackIndex: 0,
  volume: 0.42,
  muted: false,
  shuffle: false,
  loopMode: 'playlist',
};

export function loadJukeboxPrefs(): JukeboxPrefs {
  if (typeof window === 'undefined') return {...DEFAULT_PREFS};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_PREFS};
    const parsed = JSON.parse(raw) as Partial<JukeboxPrefs>;
    const rawLoop = parsed.loopMode as string | undefined;
    return {
      trackIndex:
        typeof parsed.trackIndex === 'number' &&
        parsed.trackIndex >= 0 &&
        parsed.trackIndex < SOUNDTRACK_TRACKS.length
          ? parsed.trackIndex
          : DEFAULT_PREFS.trackIndex,
      volume: typeof parsed.volume === 'number' ? parsed.volume : DEFAULT_PREFS.volume,
      muted: Boolean(parsed.muted),
      shuffle: Boolean(parsed.shuffle),
      loopMode: rawLoop === 'single' || rawLoop === 'one' ? 'single' : 'playlist',
    };
  } catch {
    return {...DEFAULT_PREFS};
  }
}

export function saveJukeboxPrefs(prefs: JukeboxPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

type TrackChangeCb = (trackIndex: number) => void;

class SoundtrackEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private volume = DEFAULT_PREFS.volume;
  private muted = DEFAULT_PREFS.muted;
  private shuffle = false;
  private loopMode: LoopMode = 'playlist';
  private trackIndex = 0;
  private playing = false;
  private unlocked = false;
  private trackChangeCbs = new Set<TrackChangeCb>();

  private ensureCtx(): AudioContext | null {
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as {webkitAudioContext?: typeof AudioContext})
            .webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(this.ctx.destination);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  unlockFromGesture(): void {
    this.unlocked = true;
    const ctx = this.ensureCtx();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    this.syncScheduler();
  }

  subscribeTrackChange(cb: TrackChangeCb): () => void {
    this.trackChangeCbs.add(cb);
    return () => {
      this.trackChangeCbs.delete(cb);
    };
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
  }

  setShuffle(s: boolean): void {
    this.shuffle = s;
  }

  setLoopMode(mode: LoopMode): void {
    this.loopMode = mode;
  }

  setTrackIndex(idx: number): void {
    const clamped = Math.max(0, Math.min(SOUNDTRACK_TRACKS.length - 1, idx));
    if (clamped === this.trackIndex) return;
    this.trackIndex = clamped;
    this.step = 0;
    this.emitTrackChange();
  }

  getRandomOtherTrackIndex(): number {
    if (SOUNDTRACK_TRACKS.length <= 1) return this.trackIndex;
    let next = this.trackIndex;
    while (next === this.trackIndex) {
      next = Math.floor(Math.random() * SOUNDTRACK_TRACKS.length);
    }
    return next;
  }

  getEqLevels(scale = 0.84): number[] {
    if (!this.playing || this.muted || this.volume <= 0.001) {
      return [0.16, 0.16, 0.16, 0.16, 0.16];
    }
    const t = (this.ctx ? this.ctx.currentTime : Date.now() / 1000) * 7.5;
    return [0, 1, 2, 3, 4].map((i) => {
      const wave = Math.abs(Math.sin(t + i * 1.3 + this.step * 0.45));
      return Math.min(1, Math.max(0.2, wave * scale));
    });
  }

  setPlaying(playing: boolean): void {
    this.playing = playing;
    this.syncScheduler();
  }

  private emitTrackChange(): void {
    for (const cb of this.trackChangeCbs) cb(this.trackIndex);
  }

  private syncScheduler(): void {
    const shouldRun = this.playing && this.unlocked;
    if (shouldRun && this.schedulerId === null) {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      this.nextNoteTime = ctx.currentTime + 0.05;
      const tick = () => {
        if (!this.playing || !this.ctx) return;
        this.scheduleAhead();
        this.schedulerId = window.setTimeout(tick, 120);
      };
      tick();
    } else if (!shouldRun && this.schedulerId !== null) {
      window.clearTimeout(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private scheduleAhead(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const track = SOUNDTRACK_TRACKS[this.trackIndex];
    const stepDur = 60 / track.bpm / 4;
    while (this.nextNoteTime < ctx.currentTime + 0.3) {
      this.playStep(track, this.step, this.nextNoteTime, stepDur);
      this.step++;
      this.nextNoteTime += stepDur;
      if (this.step >= 16) {
        this.step = 0;
        // Track auto-advance
        if (this.loopMode === 'single') {
          // stay on same track
        } else if (this.shuffle) {
          this.trackIndex = this.getRandomOtherTrackIndex();
          this.emitTrackChange();
        } else {
          this.trackIndex = (this.trackIndex + 1) % SOUNDTRACK_TRACKS.length;
          this.emitTrackChange();
        }
      }
    }
  }

  private playStep(
    track: SoundtrackTrack,
    step: number,
    when: number,
    stepDur: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    try {
      const semis = track.pattern[step];
      const freq = track.root * Math.pow(2, semis / 12);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = track.wave;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.055, when + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, when + stepDur * 0.9);
      osc.connect(g).connect(this.master);
      osc.start(when);
      osc.stop(when + stepDur);

      const bassSemis = track.bassPattern[step];
      if (step % 2 === 0) {
        const bass = ctx.createOscillator();
        const bg = ctx.createGain();
        bass.type = 'sine';
        bass.frequency.value = (track.root / 2) * Math.pow(2, bassSemis / 12);
        bg.gain.setValueAtTime(0.0001, when);
        bg.gain.exponentialRampToValueAtTime(0.09, when + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.0001, when + stepDur * 1.8);
        bass.connect(bg).connect(this.master);
        bass.start(when);
        bass.stop(when + stepDur * 2);
      }
      if (step % 4 === 2) {
        const hat = ctx.createOscillator();
        const hg = ctx.createGain();
        hat.type = 'square';
        hat.frequency.value = 6800;
        hg.gain.setValueAtTime(0.012, when);
        hg.gain.exponentialRampToValueAtTime(0.0001, when + 0.04);
        hat.connect(hg).connect(this.master);
        hat.start(when);
        hat.stop(when + 0.05);
      }
    } catch {
      // ignore
    }
  }
}
export const soundtrackEngine = new SoundtrackEngine();
