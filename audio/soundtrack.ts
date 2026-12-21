// Procedural 10-track synth soundtrack (Web Audio) + persisted jukebox prefs.

export type LoopMode = 'all' | 'one';

export interface JukeboxPrefs {
  trackIndex: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  loopMode: LoopMode;
}

export interface SoundtrackTrack {
  title: string;
  bpm: number;
  root: number;
  scale: number[];
  pattern: number[];
  bassPattern: number[];
  wave: OscillatorType;
}

const SCALE_MINOR = [0, 2, 3, 5, 7, 8, 10];
const SCALE_DORIAN = [0, 2, 3, 5, 7, 9, 10];
const SCALE_PENTA = [0, 3, 5, 7, 10];

function makeTrack(
  title: string,
  bpm: number,
  root: number,
  scale: number[],
  wave: OscillatorType,
): SoundtrackTrack {
  const pattern = Array.from({length: 16}, (_, i) =>
    scale[Math.floor((Math.abs(Math.sin(i * 12.9898 + root) * 43758.5453) % 1) * scale.length)] ?? 0,
  );
  const bassPattern = Array.from(
    {length: 16},
    (_, i) => (i % 4 === 0 ? 0 : i % 4 === 2 ? 3 : 7),
  );
  return {title, bpm, root, scale, pattern, bassPattern, wave};
}

export const SOUNDTRACK_TRACKS: readonly SoundtrackTrack[] = [
  makeTrack('Neon Skyline', 100, 220, SCALE_MINOR, 'triangle'),
  makeTrack('Laminar Flow', 92, 196, SCALE_DORIAN, 'sawtooth'),
  makeTrack('Chrome Sunset', 84, 174.6, SCALE_PENTA, 'square'),
  makeTrack('Gravity Well', 112, 233.1, SCALE_MINOR, 'triangle'),
  makeTrack('Slipstream', 124, 261.6, SCALE_DORIAN, 'sawtooth'),
  makeTrack('Violet Drift', 88, 207.7, SCALE_MINOR, 'square'),
  makeTrack('Cloud Runner', 96, 185, SCALE_PENTA, 'triangle'),
  makeTrack('Ion Storm', 132, 246.9, SCALE_MINOR, 'sawtooth'),
  makeTrack('Prism Arcade', 108, 220, SCALE_DORIAN, 'square'),
  makeTrack('Apex Velocity', 140, 277.2, SCALE_PENTA, 'sawtooth'),
];

const STORAGE_KEY = 'laminar_jukebox_prefs_v1';
const DEFAULT_PREFS: JukeboxPrefs = {
  trackIndex: 0,
  volume: 0.42,
  muted: false,
  shuffle: false,
  loopMode: 'all',
};

export function loadJukeboxPrefs(): JukeboxPrefs {
  if (typeof window === 'undefined') return {...DEFAULT_PREFS};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_PREFS};
    const parsed = JSON.parse(raw) as Partial<JukeboxPrefs>;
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
      loopMode: parsed.loopMode === 'one' ? 'one' : 'all',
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
  private loopMode: LoopMode = 'all';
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
        if (this.loopMode === 'one') {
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
