import React from 'react';

// Minimal Web Audio SFX + procedural music engine (silent until first user gesture).
function getAudioCtx(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    return Ctor ? new Ctor() : null;
  } catch {
    return null;
  }
}

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let sfxMuted = false;

function ensureAudio(): {ctx: AudioContext; out: GainNode} | null {
  try {
    if (typeof window === 'undefined') return null;
    if (!ctx) ctx = getAudioCtx();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
      return null;
    }
    if (!masterGain) {
      masterGain = ctx.createGain();
      masterGain.gain.value = sfxMuted ? 0 : 1;
      masterGain.connect(ctx.destination);
    }
    return {ctx, out: masterGain};
  } catch {
    return null;
  }
}

/** Short percussive tone helper (attack/decay envelope, optional pitch slide). */
function tone(opts: {
  freq: number;
  endFreq?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
}): void {
  const io = ensureAudio();
  if (!io) return;
  try {
    const t0 = io.ctx.currentTime + (opts.delay ?? 0);
    const osc = io.ctx.createOscillator();
    const g = io.ctx.createGain();
    osc.type = opts.type ?? 'square';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.endFreq), t0 + opts.dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.12, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(g).connect(io.out);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.02);
  } catch {
    // ignore
  }
}

/** Playful retro UI + gameplay sound effects. */
export const gameAudio = {
  playCrispClick(): void {
    tone({freq: 950, endFreq: 620, dur: 0.06, type: 'triangle', gain: 0.1});
  },
  playRetroJump(): void {
    tone({freq: 320, endFreq: 760, dur: 0.14, type: 'square', gain: 0.08});
  },
  playHoverMicroTone(): void {
    tone({freq: 1150, endFreq: 1450, dur: 0.07, type: 'sine', gain: 0.06});
  },
  playJumpLandingThud(): void {
    tone({freq: 150, endFreq: 60, dur: 0.12, type: 'sine', gain: 0.16});
  },
  playPowerupChime(): void {
    tone({freq: 620, dur: 0.1, type: 'triangle', gain: 0.1});
    tone({freq: 930, dur: 0.12, type: 'triangle', gain: 0.1, delay: 0.09});
  },
  playArcadeLaser(): void {
    tone({freq: 1400, endFreq: 240, dur: 0.2, type: 'sawtooth', gain: 0.08});
  },
  playConfirmSelect(): void {
    tone({freq: 720, dur: 0.08, type: 'triangle', gain: 0.1});
    tone({freq: 1080, dur: 0.1, type: 'triangle', gain: 0.1, delay: 0.07});
  },
  playErrorBuzz(): void {
    tone({freq: 130, dur: 0.22, type: 'sawtooth', gain: 0.12});
  },
  playVictoryFanfare(): void {
    const notes = new Array(523, 659, 784, 1047);
    notes.forEach((f, i) =>
      tone({freq: f, dur: 0.18, type: 'triangle', gain: 0.11, delay: i * 0.11}),
    );
  },
  playLevelUpStinger(): void {
    tone({freq: 880, endFreq: 1760, dur: 0.28, type: 'triangle', gain: 0.12});
  },
  toggleMute(): boolean {
    sfxMuted = !sfxMuted;
    if (masterGain) masterGain.gain.value = sfxMuted ? 0 : 1;
    return sfxMuted;
  },
};

/** game phase machine used by App + Game */
export type GamePhase = 'START' | 'PLAYING' | 'PAUSED' | 'LEVEL_COMPLETE' | 'VICTORY';

export interface GameState {
  status: GamePhase;
  score: number;
  level: number;
}

export interface MusicTrack {
  id: number;
  title: string;
  bpm: number;
  artist?: string;
}

export function usePageVisibility(): boolean {
  const stateTuple = React.useState(
    typeof document !== 'undefined' ? !document.hidden : true,
  );
  const visible = stateTuple.at(0) ?? true;
  const setVisible = stateTuple.at(1)!;

  React.useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  return visible;
}

export * from './components/MenuOverlay';
