// Background music helpers (buffered seamless looping) — kept minimal; the
// game primarily uses the procedural soundtrack engine in audio/soundtrack.ts.

export interface AudioBoundaries {
  intro: number;
  outro: number;
  loopStart: number;
  loopEnd: number;
}

export interface SeamlessLoopResult {
  buffer: AudioBuffer | null;
  boundaries: AudioBoundaries | null;
}

export interface BackgroundMusicProps {
  url?: string;
  volume?: number;
  muted?: boolean;
  playing?: boolean;
  loop?: boolean;
}

/** Scans a decoded buffer for the quietest intro/outro points to cut a clean loop. */
export function scanAudioBoundaries(buffer: AudioBuffer): AudioBoundaries {
  const sampleRate = buffer.sampleRate;
  const channel = buffer.getChannelData(0);
  const windowSize = Math.floor(sampleRate * 0.05);
  let quietestStart = 0;
  let quietestStartEnergy = Infinity;
  let quietestEnd = channel.length - windowSize;
  let quietestEndEnergy = Infinity;
  for (let i = 0; i < channel.length - windowSize; i += windowSize) {
    let energy = 0;
    for (let j = i; j < i + windowSize; j++) energy += Math.abs(channel[j]);
    energy /= windowSize;
    if (i < channel.length / 4 && energy < quietestStartEnergy) {
      quietestStartEnergy = energy;
      quietestStart = i;
    }
    if (i > (channel.length * 3) / 4 && energy < quietestEndEnergy) {
      quietestEndEnergy = energy;
      quietestEnd = i;
    }
  }
  return {
    intro: quietestStart / sampleRate,
    outro: quietestEnd / sampleRate,
    loopStart: quietestStart / sampleRate,
    loopEnd: quietestEnd / sampleRate,
  };
}

/** Builds a gap-free loop AudioBuffer using scanned boundaries. */
export async function createSeamlessLoopBuffer(
  ctx: AudioContext,
  url: string,
): Promise<SeamlessLoopResult> {
  try {
    const res = await fetch(url);
    if (!res.ok) return {buffer: null, boundaries: null};
    const arr = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    const boundaries = scanAudioBoundaries(decoded);
    return {buffer: decoded, boundaries};
  } catch {
    return {buffer: null, boundaries: null};
  }
}

/** Simple <audio>-free background music element driven by Web Audio. */
export function BackgroundMusic(_props: BackgroundMusicProps): null {
  // Procedural soundtrack is handled by audio/soundtrack.ts engine.
  return null;
}
