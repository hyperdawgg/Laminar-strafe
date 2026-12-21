// tslint:disable
/* eslint-disable */
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Play, Pause, Volume2, VolumeX} from 'lucide-react';
import {
  JUKEBOX_GENRE_GROUPS,
  SOUNDTRACK_TRACKS,
  soundtrackEngine,
  type GenreGroup,
  type JukeboxPrefs,
  type LoopMode,
} from '../audio/soundtrack';

// Crisp minimal inline SVG glyphs (guaranteed to render with zero external icon risk)
const IconPrev = () => (
  <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M3 2.5h2v11H3v-11zm3.2 5.5L13.5 3v10L6.2 8z" />
  </svg>
);

const IconNext = () => (
  <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M11 2.5h2v11h-2v-11zM2.5 3l7.3 5-7.3 5V3z" />
  </svg>
);

const IconShuffle = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="16 3 21 3 21 8" />
    <line x1="4" y1="20" x2="21" y2="3" />
    <polyline points="21 16 21 21 16 21" />
    <line x1="15" y1="15" x2="21" y2="21" />
    <line x1="4" y1="4" x2="9" y2="9" />
  </svg>
);

const IconLoop = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="17 1 21 5 17 9" />
    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
    <polyline points="7 23 3 19 7 15" />
    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
  </svg>
);

/** Subtle animated equalizer driven directly by DOM refs (zero React re-renders per frame). */
function EqualizerBars({active, color}: {active: boolean; color: string}) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([null, null, null, null, null]);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const levels = soundtrackEngine.getEqLevels(0.84);
      for (let i = 0; i < 5; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const pct = active ? Math.max(18, Math.min(100, Math.round(levels[i] * 100))) : 16;
        el.style.height = `${pct}%`;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active]);

  return (
    <div className="flex items-end gap-[2px] h-3.5 w-4 shrink-0" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          ref={(el) => {
            barRefs.current[i] = el;
          }}
          className="w-[2px] rounded-full transition-[height] duration-75"
          style={{
            height: '20%',
            backgroundColor: active ? color : '#64748b',
          }}
        />
      ))}
    </div>
  );
}

/** Compact unobtrusive corner HUD pill during gameplay. */
export function JukeboxHudPill({
  prefs,
  isPlaying,
  onPrev,
  onNext,
  onToggleShuffle,
  onToggleMute,
}: {
  prefs: JukeboxPrefs;
  isPlaying: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onToggleMute: () => void;
}) {
  const track = SOUNDTRACK_TRACKS[prefs.trackIndex] ?? SOUNDTRACK_TRACKS[0];
  const active = isPlaying && !prefs.muted && prefs.volume > 0.001;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute top-2 left-2 z-30 pointer-events-auto flex items-center gap-1.5 bg-slate-950/72 backdrop-blur-sm border border-cyan-500/35 rounded-full pl-2 pr-1.5 py-1 max-w-[calc(100%-16px)] shadow-lg select-none">
      <button
        type="button"
        onClick={onToggleMute}
        title="Mute/Unmute Music (M)"
        className="flex items-center gap-1.5 min-w-0 hover:opacity-90">
        <EqualizerBars active={active} color={track.accent} />
        <span className="font-mono text-[10px] font-black tracking-tight text-white truncate max-w-[140px] sm:max-w-[205px]">
          {track.code} / {SOUNDTRACK_TRACKS.length} — {track.title}
        </span>
      </button>

      <div className="flex items-center gap-0.5 shrink-0 pl-0.5 border-l border-slate-700/70">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous track"
          title="Previous Track ([)"
          className="w-6 h-6 rounded-full flex items-center justify-center text-slate-200 hover:bg-slate-800 active:bg-cyan-500/30">
          <IconPrev />
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next track"
          title="Next Track (])"
          className="w-6 h-6 rounded-full flex items-center justify-center text-slate-200 hover:bg-slate-800 active:bg-cyan-500/30">
          <IconNext />
        </button>
        <button
          type="button"
          onClick={onToggleShuffle}
          aria-label="Toggle shuffle"
          title="Shuffle Playlist"
          className={`w-6 h-6 rounded-full flex items-center justify-center transition ${
            prefs.shuffle
              ? 'bg-cyan-400/90 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800'
          }`}>
          <IconShuffle />
        </button>
      </div>
    </div>
  );
}

/** Expandable full Mini-Jukebox panel inside Pause / Main Menu Settings. */
export function JukeboxPanel({
  prefs,
  musicPaused,
  onTogglePlayPause,
  onSelectTrack,
  onPrev,
  onNext,
  onToggleShuffle,
  onSetLoopMode,
  onToggleMute,
  onVolumeChange,
}: {
  prefs: JukeboxPrefs;
  musicPaused: boolean;
  onTogglePlayPause: () => void;
  onSelectTrack: (idx: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onSetLoopMode: (mode: LoopMode) => void;
  onToggleMute: () => void;
  onVolumeChange: (vol: number) => void;
}) {
  const [selectedGenre, setSelectedGenre] = useState<GenreGroup>('All');
  const filteredTracks = useMemo(
    () =>
      selectedGenre === 'All'
        ? SOUNDTRACK_TRACKS
        : SOUNDTRACK_TRACKS.filter((t) => t.genreGroup === selectedGenre),
    [selectedGenre],
  );
  const track = SOUNDTRACK_TRACKS[prefs.trackIndex] ?? SOUNDTRACK_TRACKS[0];
  const isAudible = !musicPaused && !prefs.muted && prefs.volume > 0.001;

  return (
    <div className="w-full bg-slate-900/90 border border-cyan-500/35 rounded-xl p-2.5 flex flex-col gap-2">
      {/* Now Playing Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <EqualizerBars active={isAudible} color={track.accent} />
          <div className="min-w-0">
            <div className="text-[11px] font-black text-white truncate">
              {track.code} / {SOUNDTRACK_TRACKS.length} — {track.title}
            </div>
            <div className="text-[9px] font-mono text-slate-400">
              {track.bpm} BPM · {track.style} · Web Audio Synth
            </div>
          </div>
        </div>
        <span className="text-[9px] font-mono text-slate-400 shrink-0 hidden sm:inline">
          M / [ ]
        </span>
      </div>

      {/* Transport Controls */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous track"
          className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 hover:border-cyan-400 flex items-center justify-center">
          <IconPrev />
        </button>
        <button
          type="button"
          onClick={onTogglePlayPause}
          aria-label={musicPaused ? 'Play music' : 'Pause music'}
          className="min-h-[34px] flex-1 rounded-lg bg-cyan-400 text-slate-950 font-black text-[11px] flex items-center justify-center gap-1 hover:bg-cyan-300">
          {musicPaused ? <Play size={13} /> : <Pause size={13} />}
          {musicPaused ? 'PLAY' : 'PAUSE'}
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next track"
          className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 hover:border-cyan-400 flex items-center justify-center">
          <IconNext />
        </button>
        <button
          type="button"
          onClick={onToggleShuffle}
          title="Shuffle Playlist"
          className={`min-h-[34px] px-2.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 ${
            prefs.shuffle
              ? 'bg-cyan-500/85 border-cyan-200 text-slate-950'
              : 'bg-slate-800 border-slate-600 text-slate-300'
          }`}>
          <IconShuffle />
        </button>
        <button
          type="button"
          onClick={() =>
            onSetLoopMode(prefs.loopMode === 'playlist' ? 'single' : 'playlist')
          }
          title="Toggle Loop Playlist vs Single Track"
          className={`min-h-[34px] px-2 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap ${
            prefs.loopMode === 'single'
              ? 'bg-purple-500/85 border-purple-200 text-white'
              : 'bg-slate-800 border-slate-600 text-slate-300'
          }`}>
          <IconLoop />
          <span>{prefs.loopMode === 'single' ? '1' : 'ALL'}</span>
        </button>
      </div>

      {/* Music Volume Slider (separate from SFX) */}
      <div className="flex items-center gap-2 text-[10px] text-slate-300">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label="Mute or unmute music"
          className="p-1 rounded bg-slate-800 border border-slate-600 text-cyan-200 shrink-0">
          {prefs.muted || prefs.volume <= 0.001 ? (
            <VolumeX size={13} />
          ) : (
            <Volume2 size={13} />
          )}
        </button>
        <span className="font-bold w-11 shrink-0">Music</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={prefs.muted ? 0 : prefs.volume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          aria-label="Music Volume"
          className="flex-1 accent-cyan-400"
        />
        <span className="font-mono w-8 text-right shrink-0">
          {prefs.muted ? 'OFF' : `${Math.round(prefs.volume * 100)}%`}
        </span>
      </div>

      {/* Genre Filter Pills */}
      <div className="flex gap-1 overflow-x-auto pb-0.5 border-t border-slate-800 pt-1.5">
        {JUKEBOX_GENRE_GROUPS.map((genre) => {
          const active = selectedGenre === genre;
          return (
            <button
              key={genre}
              type="button"
              onClick={() => setSelectedGenre(genre)}
              className={`px-2 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap border shrink-0 transition ${
                active
                  ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                  : 'bg-slate-950/80 text-slate-300 border-slate-700 hover:border-slate-500'
              }`}>
              {genre}
            </button>
          );
        })}
      </div>

      {/* Scrollable 45-Track Selector */}
      <div className="max-h-40 overflow-y-auto pr-1 flex flex-col gap-1">
        {filteredTracks.map((item) => {
          const selected = item.index === prefs.trackIndex;
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => onSelectTrack(item.index)}
              className={`w-full px-2 py-1 rounded-lg border text-left flex items-center justify-between gap-2 transition ${
                selected
                  ? 'bg-cyan-500/20 border-cyan-300 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
              }`}>
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{backgroundColor: item.accent}}
                />
                <span className="font-mono text-[10px] font-bold text-slate-400 shrink-0">
                  {item.code}
                </span>
                <span className="text-[11px] font-bold truncate">{item.title}</span>
              </div>
              <span className="text-[9px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                {item.bpm} · {item.style}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
