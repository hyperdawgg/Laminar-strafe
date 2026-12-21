// tslint:disable
/* eslint-disable */
import {
  Play,
  RotateCw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Info,
  Home,
  Sliders,
  Plus,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  loadJukeboxPrefs,
  saveJukeboxPrefs,
  SOUNDTRACK_TRACKS,
  soundtrackEngine,
  type JukeboxPrefs,
  type LoopMode,
} from './audio/soundtrack';
import {generateCharacterAppearance} from './components/CyberRunner';
import {JukeboxHudPill, JukeboxPanel} from './components/Jukebox';
import {KeybindsSection} from './components/KeybindsSection';
import {MapMaker} from './components/MapMaker';
import {getConfig} from './constants';
import {Game} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import {
  type BindAction,
  formatBindShort,
  type KeybindMap,
  loadKeybinds,
  saveKeybinds,
} from './keybinds';
import {
  BUILTIN_COURSES,
  createStarterCustomCourse,
  DEFAULT_HUD_LAYOUT,
  formatRunTime,
  formatTimeDelta,
  getCourseLeaderboard,
  loadCustomMaps,
  loadGhostForCourse,
  loadHudLayout,
  loadOrCreateProfileId,
  recordCourseTime,
  rerollProfileId,
  resolveCourseTheme,
  saveCustomMaps,
  saveGhostForCourse,
  saveHudLayout,
} from './levels';
import {
  createTouchState,
  HudLayoutEditor,
  SurfTouchControls,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import type {
  AppScreenMode,
  CourseDefinition,
  CourseDifficulty,
  GhostSample,
  HudLayoutConfig,
  LiveTelemetry,
  RunVerificationInfo,
} from './types';
import {gameAudio, type GameState, MenuOverlay} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

const DIFFICULTY_TABS: Array<'All' | CourseDifficulty> = [
  'All',
  'Beginner',
  'Intermediate',
  'Advanced',
  'Expert',
  'Custom',
];

const EMPTY_TELEMETRY: LiveTelemetry = {
  speedUps: 0,
  bestSpeedUps: 0,
  burstRatio: 0,
  burstConverted: false,
  bhopChain: 0,
  airStrafeSynced: false,
  timeSec: 0,
  checkpointIndex: 0,
  totalCheckpoints: 0,
  isSurfing: false,
  isGripping: false,
  gripQuality: 0,
  isGrounded: false,
  airDeltaUps: 0,
  courseId: BUILTIN_COURSES[0].id,
  courseName: BUILTIN_COURSES[0].name,
  spectatingGhost: false,
};

export default function App() {
  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const touchRef = useRef(createTouchState());
  const autoShowTouchControls = useTouchMode(touchRef);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(Math.max(1, initialLevel), BUILTIN_COURSES.length);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const [gameKey, setGameKey] = useState(0);

  // --- Player Unique Seeded Cyberpunk Character Profile ---
  const [profileId, setProfileId] = useState<string>(() => loadOrCreateProfileId());
  const playerAppearance = useMemo(
    () => generateCharacterAppearance(profileId),
    [profileId],
  );

  // --- Slipstream App State ---
  const [appMode, setAppMode] = useState<AppScreenMode>('RUN');
  const [customMaps, setCustomMaps] = useState<CourseDefinition[]>(() => loadCustomMaps());
  const allCourses = useMemo(
    () => [...BUILTIN_COURSES, ...customMaps],
    [customMaps],
  );
  const [activeCourseId, setActiveCourseId] = useState<string>(
    BUILTIN_COURSES[startLevel - 1]?.id ?? BUILTIN_COURSES[0].id,
  );
  const activeCourse = useMemo(
    () => allCourses.find((c) => c.id === activeCourseId) ?? BUILTIN_COURSES[0],
    [allCourses, activeCourseId],
  );
  const [editorCourse, setEditorCourse] = useState<CourseDefinition>(() =>
    createStarterCustomCourse(),
  );

  // Menus & overlays
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [isHudEditorOpen, setIsHudEditorOpen] = useState(false);
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | CourseDifficulty>('All');
  const [selectedLeaderboardId, setSelectedLeaderboardId] = useState<string | null>(null);
  const [keybinds, setKeybinds] = useState<KeybindMap>(() => loadKeybinds());
  const keybindsRef = useRef(keybinds);
  keybindsRef.current = keybinds;
  const [isRebindingKey, setIsRebindingKey] = useState(false);
  const isRebindingKeyRef = useRef(isRebindingKey);
  isRebindingKeyRef.current = isRebindingKey;

  // Audio & Settings (10-track procedural Web Audio soundtrack + separate SFX mute)
  const [sfxMuted, setSfxMuted] = useState(false);
  const [jukeboxPrefs, setJukeboxPrefs] = useState<JukeboxPrefs>(() => loadJukeboxPrefs());
  const [musicPaused, setMusicPaused] = useState(false);
  const [isJukeboxExpanded, setIsJukeboxExpanded] = useState(true);
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;
  const [hudLayout, setHudLayout] = useState<HudLayoutConfig>(() => loadHudLayout());
  const showTouchControls =
    hudLayout.inputModeOverride === 'touch'
      ? true
      : hudLayout.inputModeOverride === 'pc'
        ? false
        : autoShowTouchControls;
  const [spectatingGhost, setSpectatingGhost] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [respawnSignal, setRespawnSignal] = useState(0);

  // Finish result modal state
  const [finishResult, setFinishResult] = useState<{
    timeSec: number;
    bestSpeedUps: number;
    isNewPb: boolean;
    prevPb: number | null;
    deltaSec: number | null;
    rank: number;
    courseId: string;
    verificationStatus?:
      | 'verified_new'
      | 'verified_kept'
      | 'failed_respawn'
      | 'failed_checkpoints'
      | 'failed_missing_pads'
      | null;
    verificationDetail?: string;
    authorTimeSnapshot?: number;
  } | null>(null);

  // Toast banner for checkpoints
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // High-frequency live HUD DOM refs
  const speedDomRef = useRef<HTMLSpanElement>(null);
  const burstBarRef = useRef<HTMLDivElement>(null);
  const timerDomRef = useRef<HTMLSpanElement>(null);
  const cpDomRef = useRef<HTMLSpanElement>(null);
  const surfBadgeRef = useRef<HTMLSpanElement>(null);
  const fpsDomRef = useRef<HTMLSpanElement>(null);
  const startFpsDomRef = useRef<HTMLSpanElement>(null);
  const speedLinesRef = useRef<HTMLDivElement>(null);
  const [telemetry, setTelemetry] = useState<LiveTelemetry>(EMPTY_TELEMETRY);

  const handleFpsSample = useCallback((fps: number) => {
    const label = `${fps} FPS`;
    const color =
      fps >= 55 ? '#6ee7b7' : fps >= 40 ? '#fde047' : '#fda4af';
    if (fpsDomRef.current) {
      fpsDomRef.current.textContent = label;
      fpsDomRef.current.style.color = color;
    }
    if (startFpsDomRef.current) {
      startFpsDomRef.current.textContent = label;
      startFpsDomRef.current.style.color = color;
    }
  }, []);

  const ghostSamples = useMemo(
    () => loadGhostForCourse(activeCourse.id),
    [activeCourse.id, finishResult],
  );

  // Must follow gameState & isGameMenuOpen declarations
  useTouchReset(touchRef, gameState.status, showTouchControls, isGameMenuOpen);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  useEffect(() => {
    const canHandleBackKey = ['PLAYING', 'PAUSED'].includes(gameState.status);
    (window as CustomWindow).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status]);

  const updateHudLayout = useCallback((next: HudLayoutConfig) => {
    setHudLayout(next);
    saveHudLayout(next);
  }, []);

  const updateKeybinds = useCallback((next: KeybindMap) => {
    setKeybinds(next);
    saveKeybinds(next);
  }, []);

  // --- Procedural Soundtrack Controls (persisted automatically) ---
  const updateJukeboxPrefs = useCallback(
    (updater: (prev: JukeboxPrefs) => JukeboxPrefs) => {
      setJukeboxPrefs((prev) => {
        const next = updater(prev);
        saveJukeboxPrefs(next);
        return next;
      });
    },
    [],
  );

  // Sync engine track auto-advance back to React UI
  useEffect(() => {
    return soundtrackEngine.subscribeTrackChange((trackIndex) => {
      updateJukeboxPrefs((prev) =>
        prev.trackIndex === trackIndex ? prev : {...prev, trackIndex},
      );
    });
  }, [updateJukeboxPrefs]);

  // Keep engine synced with React preferences & active play state
  const isMusicActive =
    appMode !== 'MAP_MAKER' &&
    ['START', 'PLAYING', 'LEVEL_COMPLETE', 'VICTORY'].includes(gameState.status) &&
    !musicPaused;

  useEffect(() => {
    soundtrackEngine.setVolume(jukeboxPrefs.volume);
    soundtrackEngine.setMuted(jukeboxPrefs.muted);
    soundtrackEngine.setShuffle(jukeboxPrefs.shuffle);
    soundtrackEngine.setLoopMode(jukeboxPrefs.loopMode);
    soundtrackEngine.setTrackIndex(jukeboxPrefs.trackIndex);
  }, [jukeboxPrefs]);

  useEffect(() => {
    soundtrackEngine.setPlaying(isMusicActive);
  }, [isMusicActive]);

  const handleSelectTrack = useCallback(
    (idx: number) => {
      soundtrackEngine.unlockFromGesture();
      setMusicPaused(false);
      updateJukeboxPrefs((prev) => ({...prev, trackIndex: idx, muted: false}));
    },
    [updateJukeboxPrefs],
  );

  const handlePrevTrack = useCallback(() => {
    soundtrackEngine.unlockFromGesture();
    updateJukeboxPrefs((prev) => {
      const nextIdx =
        (prev.trackIndex - 1 + SOUNDTRACK_TRACKS.length) % SOUNDTRACK_TRACKS.length;
      return {...prev, trackIndex: nextIdx};
    });
  }, [updateJukeboxPrefs]);

  const handleNextTrack = useCallback(() => {
    soundtrackEngine.unlockFromGesture();
    updateJukeboxPrefs((prev) => {
      const nextIdx = prev.shuffle
        ? soundtrackEngine.getRandomOtherTrackIndex()
        : (prev.trackIndex + 1) % SOUNDTRACK_TRACKS.length;
      return {...prev, trackIndex: nextIdx};
    });
  }, [updateJukeboxPrefs]);

  const handleToggleShuffle = useCallback(() => {
    soundtrackEngine.unlockFromGesture();
    updateJukeboxPrefs((prev) => ({...prev, shuffle: !prev.shuffle}));
  }, [updateJukeboxPrefs]);

  const handleSetLoopMode = useCallback(
    (mode: LoopMode) => {
      updateJukeboxPrefs((prev) => ({...prev, loopMode: mode}));
    },
    [updateJukeboxPrefs],
  );

  const handleToggleMusicMute = useCallback(() => {
    soundtrackEngine.unlockFromGesture();
    updateJukeboxPrefs((prev) => ({...prev, muted: !prev.muted}));
  }, [updateJukeboxPrefs]);

  const handleMusicVolumeChange = useCallback(
    (vol: number) => {
      soundtrackEngine.unlockFromGesture();
      const clamped = Math.max(0, Math.min(1, vol));
      updateJukeboxPrefs((prev) => ({
        ...prev,
        volume: clamped,
        muted: clamped <= 0.001,
      }));
    },
    [updateJukeboxPrefs],
  );

  const handleToggleMusicPlayPause = useCallback(() => {
    soundtrackEngine.unlockFromGesture();
    setMusicPaused((p) => !p);
  }, []);

  const showCheckpointToast = useCallback((label: string) => {
    setToastText(label);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
      toastTimerRef.current = null;
    }, 1400);
  }, []);

  const triggerFullReset = useCallback(() => {
    setFinishResult(null);
    setSpectatingGhost(false);
    setResetSignal((s) => s + 1);
  }, []);

  const triggerRespawnAtCheckpoint = useCallback(() => {
    setFinishResult(null);
    setSpectatingGhost(false);
    setRespawnSignal((s) => s + 1);
  }, []);

  const releaseCursorAndInputs = useCallback(() => {
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {}
    }
    Object.assign(sharedInputRef.current, createInitialInputSnapshot());
    touchRef.current = createTouchState(touchRef.current.usingTouch);
  }, []);

  const openGameMenu = useCallback(() => {
    gameAudio.playCrispClick();
    releaseCursorAndInputs();
    setIsCourseModalOpen(false);
    setIsHowToPlayOpen(false);
    setIsHudEditorOpen(false);
    setIsGameMenuOpen(true);
  }, [releaseCursorAndInputs]);

  const returnToMainMenu = useCallback(() => {
    gameAudio.playCrispClick();
    releaseCursorAndInputs();
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastText(null);
    setIsGameMenuOpen(false);
    setIsCourseModalOpen(false);
    setIsHowToPlayOpen(false);
    setIsHudEditorOpen(false);
    setFinishResult(null);
    setSpectatingGhost(false);
    setAppMode('RUN');
    setTelemetry(EMPTY_TELEMETRY);
    if (speedDomRef.current) speedDomRef.current.textContent = '0';
    if (burstBarRef.current) {
      burstBarRef.current.style.width = '0%';
      if (burstBarRef.current.parentElement) {
        burstBarRef.current.parentElement.style.opacity = '0';
      }
    }
    if (speedLinesRef.current) speedLinesRef.current.style.opacity = '0';
    if (timerDomRef.current) timerDomRef.current.textContent = '00:00.00';
    if (cpDomRef.current) cpDomRef.current.textContent = 'RUN';
    setGameKey((prev) => prev + 1);
    setGameState((prev) => ({
      ...prev,
      status: 'START',
    }));
  }, [releaseCursorAndInputs]);

  const handleInstantAction = useCallback(
    (action: BindAction) => {
      if (appMode === 'MAP_MAKER' || isRebindingKeyRef.current) return;
      if (action === 'pause') {
        if (isHudEditorOpen) {
          setIsHudEditorOpen(false);
        } else if (isHowToPlayOpen) {
          setIsHowToPlayOpen(false);
        } else if (isCourseModalOpen) {
          setIsCourseModalOpen(false);
        } else if (gameStateRef.current.status === 'PLAYING') {
          setIsGameMenuOpen((open) => {
            if (!open) releaseCursorAndInputs();
            return !open;
          });
        }
        return;
      }
      if (gameStateRef.current.status !== 'PLAYING' || isGameMenuOpen || isHudEditorOpen) {
        return;
      }
      if (action === 'reset') {
        triggerFullReset();
      } else if (action === 'respawn') {
        triggerRespawnAtCheckpoint();
      } else if (action === 'toggleCamera') {
        setHudLayout((prev) => {
          const next = {...prev, thirdPerson: !prev.thirdPerson};
          saveHudLayout(next);
          return next;
        });
      }
    },
    [
      appMode,
      isHudEditorOpen,
      isHowToPlayOpen,
      isCourseModalOpen,
      isGameMenuOpen,
      releaseCursorAndInputs,
      triggerFullReset,
      triggerRespawnAtCheckpoint,
    ],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isRebindingKeyRef.current) return;
      const el = e.target as HTMLElement | null;
      if (el?.isContentEditable || el?.closest?.('input, textarea, select')) return;
      const kb = keybindsRef.current;
      const isPauseBind =
        e.code === 'Escape' ||
        e.code === 'Tab' ||
        (kb.pause !== '' && e.code === kb.pause);

      if (isPauseBind && appMode !== 'MAP_MAKER') {
        if (e.code === 'Tab') e.preventDefault();
        if (isHudEditorOpen) {
          setIsHudEditorOpen(false);
        } else if (isHowToPlayOpen) {
          setIsHowToPlayOpen(false);
        } else if (isCourseModalOpen) {
          setIsCourseModalOpen(false);
        } else if (gameStateRef.current.status === 'PLAYING') {
          setIsGameMenuOpen((open) => {
            if (!open) releaseCursorAndInputs();
            return !open;
          });
        } else if (e.code === 'Escape' && gameStateRef.current.status === 'START') {
          exitChat({}).catch(() => {});
        }
      } else if (
        kb.reset !== '' &&
        e.code === kb.reset &&
        appMode !== 'MAP_MAKER' &&
        gameStateRef.current.status === 'PLAYING' &&
        !isGameMenuOpen &&
        !isHudEditorOpen
      ) {
        triggerFullReset();
      } else if (
        kb.respawn !== '' &&
        e.code === kb.respawn &&
        appMode !== 'MAP_MAKER' &&
        gameStateRef.current.status === 'PLAYING' &&
        !isGameMenuOpen &&
        !isHudEditorOpen
      ) {
        triggerRespawnAtCheckpoint();
      } else if (
        kb.toggleCamera !== '' &&
        e.code === kb.toggleCamera &&
        appMode !== 'MAP_MAKER' &&
        gameStateRef.current.status === 'PLAYING' &&
        !isGameMenuOpen &&
        !isHudEditorOpen
      ) {
        setHudLayout((prev) => {
          const next = {...prev, thirdPerson: !prev.thirdPerson};
          saveHudLayout(next);
          return next;
        });
      } else if (e.code === 'KeyM' || e.key === 'm' || e.key === 'M') {
        handleToggleMusicMute();
      } else if (e.key === '[' || e.code === 'BracketLeft') {
        handlePrevTrack();
      } else if (e.key === ']' || e.code === 'BracketRight') {
        handleNextTrack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    appMode,
    isHudEditorOpen,
    isHowToPlayOpen,
    isCourseModalOpen,
    isGameMenuOpen,
    triggerFullReset,
    triggerRespawnAtCheckpoint,
    releaseCursorAndInputs,
    handleToggleMusicMute,
    handlePrevTrack,
    handleNextTrack,
    exitChat,
  ]);

  const startRun = useCallback(
    (level: number, score: number) => {
      levelStartScoreRef.current = score;
      prevLevelRef.current = level;
      runWonRef.current = false;
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setIsHudEditorOpen(false);
      setIsCourseModalOpen(false);
      setFinishResult(null);
      setSpectatingGhost(false);
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level,
        score,
      }));
      setGameKey((prev) => prev + 1);
      if (sdk) sdk.startGame();
    },
    [sdk],
  );

  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    startRun(1, 0);
  }, [startRun]);

  const launchCourse = useCallback(
    (course: CourseDefinition, mode: AppScreenMode = 'RUN') => {
      const idx = BUILTIN_COURSES.findIndex((c) => c.id === course.id);
      const levelNum = idx >= 0 ? idx + 1 : gameStateRef.current.level;
      setActiveCourseId(course.id);
      setAppMode(mode);
      startRun(levelNum, gameStateRef.current.score);
    },
    [startRun],
  );

  usePlaygroundGameLifecycle(gameState, sdk);

  const handleTelemetry = useCallback((t: LiveTelemetry) => {
    if (speedDomRef.current) speedDomRef.current.textContent = `${t.speedUps}`;
    if (speedLinesRef.current) {
      const intensity = Math.max(0, Math.min(1, (t.speedUps - 240) / 560));
      speedLinesRef.current.style.opacity = `${(intensity * 0.72).toFixed(3)}`;
    }
    if (burstBarRef.current) {
      const ratio = t.burstRatio ?? 0;
      burstBarRef.current.style.width = `${Math.round(ratio * 100)}%`;
      burstBarRef.current.style.backgroundColor = t.burstConverted ? '#34d399' : '#f59e0b';
      if (burstBarRef.current.parentElement) {
        burstBarRef.current.parentElement.style.opacity = ratio > 0.01 ? '1' : '0';
      }
    }
    if (timerDomRef.current) timerDomRef.current.textContent = formatRunTime(t.timeSec);
    if (cpDomRef.current) {
      if (t.totalCheckpoints > 0) {
        const visited = t.visitedCheckpointsCount ?? t.checkpointIndex;
        cpDomRef.current.textContent =
          t.validationClean === false && appMode === 'PLAYTEST'
            ? `CP ${visited}/${t.totalCheckpoints} · RST`
            : `CP ${visited}/${t.totalCheckpoints}`;
      } else {
        cpDomRef.current.textContent =
          t.validationClean === false && appMode === 'PLAYTEST' ? 'RST (R)' : 'RUN';
      }
    }
    if (surfBadgeRef.current) {
      if (t.isSurfing) {
        if (t.isClimbing) {
          surfBadgeRef.current.textContent = 'CLIMB';
          surfBadgeRef.current.className =
            'px-1.5 py-0.5 rounded-md bg-emerald-500/30 border border-emerald-300 text-[10px] font-black text-emerald-200 whitespace-nowrap max-[430px]:hidden';
        } else if (t.isGripping) {
          surfBadgeRef.current.textContent = t.isArrowBoost ? 'SURF+' : 'SURF';
          surfBadgeRef.current.className = t.isArrowBoost
            ? 'px-1.5 py-0.5 rounded-md bg-amber-500/30 border border-amber-300 text-[10px] font-black text-amber-200 whitespace-nowrap max-[430px]:hidden'
            : 'px-1.5 py-0.5 rounded-md bg-cyan-500/25 border border-cyan-300 text-[10px] font-black text-cyan-200 whitespace-nowrap max-[430px]:hidden';
        } else {
          surfBadgeRef.current.textContent = t.isArrowBoost ? 'BOOST' : 'SLIP';
          surfBadgeRef.current.className =
            'px-1.5 py-0.5 rounded-md bg-amber-500/25 border border-amber-300 text-[10px] font-black text-amber-200 whitespace-nowrap max-[430px]:hidden';
        }
        surfBadgeRef.current.style.opacity = '1';
      } else if ((t.bhopChain ?? 0) > 0) {
        surfBadgeRef.current.textContent = `BHOP x${t.bhopChain}`;
        surfBadgeRef.current.className =
          'px-1.5 py-0.5 rounded-md bg-emerald-500/30 border border-emerald-300 text-[10px] font-black text-emerald-200 whitespace-nowrap max-[430px]:hidden';
        surfBadgeRef.current.style.opacity = '1';
      } else if (t.airStrafeSynced) {
        surfBadgeRef.current.textContent = 'STRAFE';
        surfBadgeRef.current.className =
          'px-1.5 py-0.5 rounded-md bg-sky-500/25 border border-sky-300 text-[10px] font-black text-sky-200 whitespace-nowrap max-[430px]:hidden';
        surfBadgeRef.current.style.opacity = '1';
      } else if (!t.isGrounded && (t.verticalVelUps ?? 0) > 60 && t.speedUps > 170) {
        surfBadgeRef.current.textContent = 'LAUNCH';
        surfBadgeRef.current.className =
          'px-1.5 py-0.5 rounded-md bg-purple-500/30 border border-purple-300 text-[10px] font-black text-purple-200 whitespace-nowrap max-[430px]:hidden';
        surfBadgeRef.current.style.opacity = '1';
      } else {
        surfBadgeRef.current.textContent = 'AIR';
        surfBadgeRef.current.className =
          'px-1.5 py-0.5 rounded-md bg-slate-800/70 border border-slate-600/60 text-[10px] font-bold text-slate-400 whitespace-nowrap max-[430px]:hidden';
        surfBadgeRef.current.style.opacity = '0.45';
      }
    }
    setTelemetry(t);
  }, [appMode]);

  const handleSaveCustomCourse = useCallback((course: CourseDefinition) => {
    setCustomMaps((prev) => {
      const idx = prev.findIndex((c) => c.id === course.id);
      const next = idx >= 0 ? prev.map((c, i) => (i === idx ? course : c)) : [...prev, course];
      saveCustomMaps(next);
      return next;
    });
  }, []);

  const handleFinishRun = useCallback(
    (
      timeSec: number,
      samples: GhostSample[],
      bestSpeedUps: number,
      verification: RunVerificationInfo,
    ) => {
      releaseCursorAndInputs();
      const roundedTime = Math.max(0.01, Math.round(timeSec * 100) / 100);
      const {isNewPb, prevPb, deltaSec, rank} = recordCourseTime(
        activeCourse.id,
        roundedTime,
        'YOU',
      );

      let verificationStatus:
        | 'verified_new'
        | 'verified_kept'
        | 'failed_respawn'
        | 'failed_checkpoints'
        | 'failed_missing_pads'
        | null = null;
      let verificationDetail: string | undefined;
      let authorTimeSnapshot = activeCourse.authorTime;

      // Custom Map Maker clear check: full uninterrupted run Start -> all Checkpoints -> Finish
      if (appMode === 'PLAYTEST' && activeCourse.isCustom && !activeCourse.isImported) {
        const hasStart = activeCourse.blocks.some((b) => b.type === 'start');
        const hasFinish = activeCourse.blocks.some((b) => b.type === 'finish');
        if (!hasStart || !hasFinish) {
          verificationStatus = 'failed_missing_pads';
          verificationDetail = 'Both a Start Pad and Finish Zone are required.';
        } else if (verification.respawned) {
          verificationStatus = 'failed_respawn';
          verificationDetail = 'Fell off & respawned — press Full Reset (R) for an uninterrupted clear.';
        } else if (verification.visitedCount < verification.totalCheckpoints) {
          verificationStatus = 'failed_checkpoints';
          verificationDetail = `Hit ${verification.visitedCount}/${verification.totalCheckpoints} Stage Beacons — touch every checkpoint.`;
        } else {
          const prevAuthor =
            activeCourse.verified && typeof activeCourse.authorTime === 'number'
              ? activeCourse.authorTime
              : undefined;
          const nextAuthorTime =
            prevAuthor !== undefined ? Math.min(prevAuthor, roundedTime) : roundedTime;
          const updatedCourse: CourseDefinition = {
            ...activeCourse,
            verified: true,
            authorTime: nextAuthorTime,
            authorName: playerAppearance.archetypeLabel,
            verifiedAt: Date.now(),
            isImported: false,
          };
          setEditorCourse(updatedCourse);
          handleSaveCustomCourse(updatedCourse);
          authorTimeSnapshot = nextAuthorTime;
          verificationStatus =
            prevAuthor === undefined || roundedTime < prevAuthor
              ? 'verified_new'
              : 'verified_kept';
        }
      }

      if (isNewPb && samples.length > 1) {
        saveGhostForCourse(activeCourse.id, samples);
        gameAudio.playLevelUpStinger();
      } else if (verificationStatus === 'verified_new') {
        gameAudio.playLevelUpStinger();
      } else {
        gameAudio.playVictoryFanfare();
      }

      setFinishResult({
        timeSec: roundedTime,
        bestSpeedUps,
        isNewPb,
        prevPb,
        deltaSec,
        rank,
        courseId: activeCourse.id,
        verificationStatus,
        verificationDetail,
        authorTimeSnapshot,
      });

      const timeScore = Math.max(100, Math.round(10000 - roundedTime * 100));
      const builtinIdx = BUILTIN_COURSES.findIndex((c) => c.id === activeCourse.id);
      const isFinalBuiltin = builtinIdx === BUILTIN_COURSES.length - 1;
      setGameState((prev) => ({
        ...prev,
        score: Math.max(prev.score, timeScore),
        status: isFinalBuiltin && appMode === 'RUN' ? 'VICTORY' : 'LEVEL_COMPLETE',
      }));
    },
    [
      activeCourse,
      appMode,
      handleSaveCustomCourse,
      playerAppearance.archetypeLabel,
      releaseCursorAndInputs,
    ],
  );

  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  const handleDeleteCustomCourse = useCallback(
    (courseId: string) => {
      gameAudio.playCrispClick();
      setCustomMaps((prev) => {
        const next = prev.filter((c) => c.id !== courseId);
        saveCustomMaps(next);
        return next;
      });
      if (activeCourseId === courseId) {
        setActiveCourseId(BUILTIN_COURSES[0].id);
      }
    },
    [activeCourseId],
  );

  if (appMode === 'MAP_MAKER') {
    return (
      <MapMaker
        initialCourse={editorCourse}
        onSaveCourse={(c) => {
          setEditorCourse(c);
          handleSaveCustomCourse(c);
        }}
        onPlaytest={(c) => {
          setEditorCourse(c);
          handleSaveCustomCourse(c);
          launchCourse(c, 'PLAYTEST');
        }}
        onExit={returnToMainMenu}
      />
    );
  }

  const nextBuiltinCourse = (() => {
    const idx = BUILTIN_COURSES.findIndex((c) => c.id === activeCourse.id);
    if (idx >= 0 && idx < BUILTIN_COURSES.length - 1) return BUILTIN_COURSES[idx + 1];
    return null;
  })();

  const filteredCourses = allCourses.filter((c) =>
    difficultyFilter === 'All' ? true : c.difficulty === difficultyFilter,
  );

  const finishLeaderboard = finishResult ? getCourseLeaderboard(activeCourse) : [];
  const finishPbTime = finishLeaderboard.length > 0 ? finishLeaderboard[0].time : null;
  const finishAuthorTime: number | undefined = activeCourse.isCustom
    ? (finishResult?.authorTimeSnapshot ??
      (activeCourse.verified ? activeCourse.authorTime : undefined))
    : undefined;

  return (
    <div className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-slate-950 text-white font-sans select-none">
      {/* Compact Top Gameplay Header (z-40 sits strictly above touch controls so Menu & buttons ALWAYS respond!) */}
      {gameState.status === 'PLAYING' && (
        <header className="relative w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 bg-slate-950/85 border-b border-cyan-500/30 z-40 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <div className="relative px-2 py-0.5 rounded-lg bg-slate-900/90 border border-cyan-400/50 flex items-baseline gap-1 whitespace-nowrap overflow-hidden">
              <span
                ref={speedDomRef}
                className="font-mono font-black text-cyan-300 text-xs sm:text-sm">
                {telemetry.speedUps}
              </span>
              <span className="text-[10px] text-slate-400 font-bold">u/s</span>
              <div
                style={{opacity: (telemetry.burstRatio ?? 0) > 0.01 ? 1 : 0}}
                className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-800/70 transition-opacity duration-150">
                <div
                  ref={burstBarRef}
                  className="h-full bg-amber-400 transition-[width] duration-75"
                  style={{width: `${Math.round((telemetry.burstRatio ?? 0) * 100)}%`}}
                />
              </div>
            </div>

            <div className="px-2 py-0.5 rounded-lg bg-slate-900/90 border border-slate-700 font-mono font-black text-xs sm:text-sm text-white whitespace-nowrap">
              <span ref={timerDomRef}>{formatRunTime(telemetry.timeSec)}</span>
            </div>

            <span
              ref={cpDomRef}
              className="px-1.5 py-0.5 rounded-md bg-emerald-950/80 border border-emerald-500/40 text-[10px] font-bold text-emerald-300 whitespace-nowrap max-[360px]:hidden">
              {telemetry.totalCheckpoints > 0
                ? `CP ${telemetry.checkpointIndex}/${telemetry.totalCheckpoints}`
                : 'RUN'}
            </span>

            <span
              ref={surfBadgeRef}
              className="px-1.5 py-0.5 rounded-md bg-slate-800/70 border border-slate-600/60 text-[10px] font-bold text-slate-400 whitespace-nowrap max-[430px]:hidden">
              AIR
            </span>

            {hudLayout.showFps && (
              <span
                ref={fpsDomRef}
                data-testid="fps-counter"
                className="px-1.5 py-0.5 rounded-md bg-slate-900/90 border border-emerald-500/40 font-mono text-[10px] font-black text-emerald-300 whitespace-nowrap">
                -- FPS
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {appMode === 'PLAYTEST' && (
              <button
                type="button"
                onClick={() => {
                  releaseCursorAndInputs();
                  setAppMode('MAP_MAKER');
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="min-h-[34px] px-2 rounded-lg bg-purple-600/90 border border-purple-300/60 text-[10px] font-black whitespace-nowrap pointer-events-auto">
                EDIT
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                updateHudLayout({...hudLayout, thirdPerson: !hudLayout.thirdPerson})
              }
              onPointerDown={(e) => e.stopPropagation()}
              title="Toggle 1P/3P Camera (V)"
              data-testid="camera-toggle-button"
              className={`min-h-[34px] px-2 rounded-lg border text-[10px] font-black whitespace-nowrap pointer-events-auto ${
                hudLayout.thirdPerson
                  ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                  : 'bg-slate-800/90 text-cyan-200 border-slate-600'
              }`}>
              {hudLayout.thirdPerson ? '3P' : '1P'}
            </button>
            {!showTouchControls && (
              <button
                type="button"
                onClick={triggerFullReset}
                title="Full Reset (R)"
                className="min-h-[34px] px-2 rounded-lg bg-amber-500/85 text-slate-950 text-[10px] font-black whitespace-nowrap flex items-center gap-1">
                <RotateCw size={12} /> RST
              </button>
            )}
            {ghostSamples && (
              <button
                type="button"
                onClick={() => setSpectatingGhost((s) => !s)}
                className={`min-h-[34px] px-2 rounded-lg border text-[10px] font-bold whitespace-nowrap max-[460px]:hidden ${
                  spectatingGhost
                    ? 'bg-sky-400 text-slate-950 border-sky-200'
                    : 'bg-slate-800/90 text-sky-300 border-slate-600'
                }`}>
                {spectatingGhost ? 'PLAY' : 'GHOST'}
              </button>
            )}
            <button
              type="button"
              onClick={openGameMenu}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Open Game Menu"
              data-testid="menu-button"
              className="min-h-[36px] px-2.5 rounded-lg bg-slate-800/95 border border-slate-500 hover:border-cyan-400 active:bg-cyan-500/30 text-xs font-black text-white shrink-0 pointer-events-auto">
              Menu
            </button>
          </div>
        </header>
      )}

      {/* 3D Canvas Stage */}
      <div className="flex-1 w-full min-h-0 relative overflow-hidden">
        <Game
          key={`${gameKey}-${activeCourse.id}`}
          course={activeCourse}
          playerAppearance={playerAppearance}
          gameState={gameState}
          setGameState={setGameState}
          gameStateRef={gameStateRef}
          externalInputRef={sharedInputRef}
          touchRef={touchRef}
          isPaused={isGameMenuOpen || isHowToPlayOpen || isHudEditorOpen || isCourseModalOpen}
          assistOnRef={assistOnRef}
          hudLayout={hudLayout}
          keybinds={keybinds}
          ghostSamples={ghostSamples}
          resetSignal={resetSignal}
          respawnSignal={respawnSignal}
          spectatingGhost={spectatingGhost}
          onInstantAction={handleInstantAction}
          onTelemetry={handleTelemetry}
          onFinishRun={handleFinishRun}
          onCheckpointToast={showCheckpointToast}
          onFpsSample={hudLayout.showFps ? handleFpsSample : undefined}
        />

        {hudLayout.showFps && gameState.status === 'START' && (
          <span
            ref={startFpsDomRef}
            className="absolute top-2 left-2 z-50 pointer-events-none px-2 py-0.5 rounded-md bg-slate-950/80 border border-emerald-500/40 font-mono text-[10px] font-black text-emerald-300 whitespace-nowrap">
            -- FPS
          </span>
        )}

        {/* Lightweight Screen-Edge High-Speed Radial Lines Overlay (DOM-ref driven, zero React re-renders!) */}
        {gameState.status === 'PLAYING' &&
          hudLayout.speedLines &&
          !isGameMenuOpen &&
          !isHudEditorOpen && (
            <div
              ref={speedLinesRef}
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none z-10 transition-opacity duration-100"
              style={{
                opacity: 0,
                background:
                  'repeating-conic-gradient(from 0deg at 50% 50%, rgba(0,245,255,0.22) 0deg 1.1deg, transparent 1.1deg 9deg, rgba(255,30,156,0.18) 9deg 10deg, transparent 10deg 18deg)',
                WebkitMaskImage:
                  'radial-gradient(circle at 50% 50%, transparent 48%, rgba(0,0,0,0.45) 72%, black 100%)',
                maskImage:
                  'radial-gradient(circle at 50% 50%, transparent 48%, rgba(0,0,0,0.45) 72%, black 100%)',
              }}
            />
          )}

        {/* Minimal center reticle crosshair */}
        {gameState.status === 'PLAYING' &&
          !spectatingGhost &&
          !hudLayout.thirdPerson &&
          !isGameMenuOpen &&
          !isHudEditorOpen && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-300/80 ring-2 ring-slate-950/60" />
            </div>
          )}

        {/* Compact Mini-Jukebox HUD Pill (top-left, clear of touch sticks & reticle!) */}
        {gameState.status === 'PLAYING' &&
          !isGameMenuOpen &&
          !isHudEditorOpen &&
          !isHowToPlayOpen &&
          !isCourseModalOpen && (
            <JukeboxHudPill
              prefs={jukeboxPrefs}
              isPlaying={isMusicActive}
              onPrev={handlePrevTrack}
              onNext={handleNextTrack}
              onToggleShuffle={handleToggleShuffle}
              onToggleMute={handleToggleMusicMute}
            />
          )}

        {/* Checkpoint Toast */}
        {toastText && gameState.status === 'PLAYING' && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 pointer-events-none z-20 px-3 py-1 rounded-full bg-emerald-500/85 border border-emerald-200 text-slate-950 text-xs font-black tracking-wider shadow-lg">
            {toastText}
          </div>
        )}

        {/* Desktop Subtle Control Hint */}
        {gameState.status === 'PLAYING' && !showTouchControls && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none z-10 text-[11px] text-slate-300/75 bg-slate-950/55 px-2.5 py-0.5 rounded-full text-center max-w-[calc(100%-16px)]">
            Click: Lock · {formatBindShort(keybinds.forward)}
            {formatBindShort(keybinds.left)}
            {formatBindShort(keybinds.backward)}
            {formatBindShort(keybinds.right)}: Surf · {formatBindShort(keybinds.jump)}: Jump ·{' '}
            {formatBindShort(keybinds.respawn)}: CP · {formatBindShort(keybinds.toggleCamera)}: 1P/3P ·{' '}
            {formatBindShort(keybinds.reset)}: Reset · Esc/{formatBindShort(keybinds.pause)}: Menu
          </div>
        )}
      </div>

      {/* Sibling Touch Controls Overlay (stays mounted during gameplay for smooth KBM/touch fade) */}
      {gameState.status === 'PLAYING' &&
        !isGameMenuOpen &&
        !isHowToPlayOpen &&
        !isHudEditorOpen &&
        !isCourseModalOpen && (
          <SurfTouchControls
            touchRef={touchRef}
            layout={hudLayout}
            visible={showTouchControls}
            onFullReset={triggerFullReset}
          />
        )}

      {/* START SCREEN (pushed slightly lower so player's live rotating cyberpunk runner stands clear above!) */}
      {gameState.status === 'START' &&
        !autoStartPending &&
        !isGameMenuOpen &&
        !isCourseModalOpen &&
        !isHudEditorOpen &&
        !isHowToPlayOpen && (
          <MenuOverlay
            tone="neutral"
            zIndex={40}
            backdropClassName="bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-slate-950/40">
            <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-950/88 border border-cyan-400/50 rounded-2xl p-4 [@media(max-height:450px)]:p-3 gap-2.5 [@media(max-height:450px)]:gap-1.5 shadow-[0_0_50px_rgba(34,211,238,0.2)] mt-auto mb-3 sm:my-auto">
              <div className="w-full flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-white to-pink-400 leading-tight">
                    {getConfig('title') ?? 'LAMINAR'}
                  </h1>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300/85 [@media(max-height:450px)]:hidden">
                    3D First-Person Surf Parkour
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setProfileId(rerollProfileId());
                  }}
                  title={`ID ${playerAppearance.seedId} · ${playerAppearance.buildLabel} build · Capsule hitbox 0.5m×1.85m (tap to reroll)`}
                  className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-600 hover:border-cyan-400 text-[10px] font-mono font-bold text-cyan-200 flex items-center gap-1 shrink-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block"
                    style={{backgroundColor: playerAppearance.neonPrimary}}
                  />
                  {playerAppearance.archetypeLabel}
                  <RotateCw size={10} />
                </button>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 text-center line-clamp-2 [@media(max-height:450px)]:hidden">
                {BUILTIN_COURSES.length} floating 3D sky courses across 4 tiers. Dive steep ramps, bank boost bursts, and chain air-strafes.
              </p>

              <button
                type="button"
                onClick={() => launchCourse(activeCourse, 'RUN')}
                autoFocus
                data-testid="start-button"
                className="w-full min-h-[48px] bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 px-6 py-2 rounded-xl font-black text-base [@media(max-height:450px)]:text-sm hover:brightness-110 transition flex items-center justify-center gap-2 shadow-lg">
                <Play size={18} />
                PLAY {activeCourse.name.toUpperCase()}
              </button>

              <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsCourseModalOpen(true)}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-800 border border-slate-600 hover:border-cyan-400 text-xs font-bold text-cyan-200 flex items-center justify-center gap-1.5">
                  <Trophy size={15} /> Courses ({allCourses.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditorCourse(createStarterCustomCourse('My Surf Map'));
                    setAppMode('MAP_MAKER');
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-800 border border-slate-600 hover:border-purple-400 text-xs font-bold text-purple-200 flex items-center justify-center gap-1.5">
                  <Edit3 size={15} /> Map Maker
                </button>
                <button
                  type="button"
                  onClick={openGameMenu}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-800 border border-slate-600 hover:border-amber-400 text-xs font-bold text-amber-200 flex items-center justify-center gap-1.5">
                  <Sliders size={15} /> Settings
                </button>
                <button
                  type="button"
                  onClick={() => setIsHowToPlayOpen(true)}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-800 border border-slate-600 hover:border-emerald-400 text-xs font-bold text-emerald-200 flex items-center justify-center gap-1.5">
                  <Info size={15} /> How to Surf
                </button>
              </div>
            </div>
          </MenuOverlay>
        )}

      {/* COURSE SELECT & PER-LEVEL LEADERBOARDS (WITH DIFFICULTY TABS!) */}
      {isCourseModalOpen && (
        <MenuOverlay tone="neutral" zIndex={45}>
          <div className="w-full max-w-xl max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col bg-slate-950 border border-cyan-400/50 rounded-2xl p-4 gap-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-black text-cyan-300 flex items-center gap-2">
                <Trophy size={18} /> Courses &amp; Leaderboards
              </h2>
              <button
                type="button"
                onClick={() => setIsCourseModalOpen(false)}
                className="min-h-[38px] px-3 rounded-lg bg-slate-800 border border-slate-600 text-xs font-bold">
                Close
              </button>
            </div>

            {/* Difficulty Filter Strip */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 shrink-0">
              {DIFFICULTY_TABS.map((tab) => {
                const count =
                  tab === 'All'
                    ? allCourses.length
                    : allCourses.filter((c) => c.difficulty === tab).length;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDifficultyFilter(tab)}
                    className={`px-2.5 min-h-[34px] rounded-lg text-[11px] font-bold whitespace-nowrap border shrink-0 ${
                      difficultyFilter === tab
                        ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}>
                    {tab} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2">
              {filteredCourses.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-6 border border-dashed border-slate-700 rounded-xl">
                  No courses in this tier yet. Build one in Map Maker!
                </div>
              ) : (
                filteredCourses.map((course) => {
                  const lb = getCourseLeaderboard(course);
                  const pb = lb[0] ?? null;
                  const hasVerifiedAuthor =
                    Boolean(course.isCustom) &&
                    Boolean(course.verified) &&
                    typeof course.authorTime === 'number' &&
                    course.authorTime > 0;
                  const expanded = selectedLeaderboardId === course.id;
                  const cTheme = resolveCourseTheme(course);
                  return (
                    <div
                      key={course.id}
                      className={`rounded-xl border p-3 flex flex-col gap-2 ${
                        course.id === activeCourse.id
                          ? 'bg-slate-900 border-cyan-400'
                          : 'bg-slate-900/70 border-slate-700'
                      }`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              title={cTheme.name ?? 'Course Theme'}
                              className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/50 shadow-sm"
                              style={{
                                background: `linear-gradient(135deg, ${cTheme.skyGlow} 0%, ${cTheme.neonEdge} 52%, ${cTheme.fogColor} 100%)`,
                              }}
                            />
                            <span className="font-black text-sm text-white truncate">
                              {course.name}
                            </span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
                                course.difficulty === 'Beginner'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : course.difficulty === 'Intermediate'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : course.difficulty === 'Advanced'
                                      ? 'bg-orange-500/20 text-orange-300'
                                      : course.difficulty === 'Expert'
                                        ? 'bg-rose-500/25 text-rose-300'
                                        : 'bg-purple-500/20 text-purple-300'
                              }`}>
                              {course.difficulty}
                            </span>
                            {course.isCustom && (
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded font-black uppercase tracking-wider shrink-0 border ${
                                  hasVerifiedAuthor
                                    ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                                    : 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                                }`}>
                                {hasVerifiedAuthor ? 'Verified' : 'Unverified'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            #1 PB:{' '}
                            <span className="font-mono text-cyan-200 font-bold">
                              {pb ? formatRunTime(pb.time) : '--:--.--'}
                            </span>
                            {hasVerifiedAuthor && (
                              <>
                                {' · '}Author:{' '}
                                <span className="font-mono text-yellow-300 font-bold">
                                  {formatRunTime(course.authorTime!)}
                                </span>
                              </>
                            )}
                            {' · '}
                            {course.description}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedLeaderboardId(expanded ? null : course.id)
                            }
                            className="min-h-[38px] px-2.5 rounded-lg bg-slate-800 border border-slate-600 text-[10px] font-bold">
                            {expanded ? 'Hide Top 10' : 'Top 10'}
                          </button>
                          {course.isCustom && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditorCourse(course);
                                  setIsCourseModalOpen(false);
                                  setAppMode('MAP_MAKER');
                                }}
                                className="min-h-[38px] px-2 rounded-lg bg-purple-700/70 text-white text-[10px]"
                                title="Edit">
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomCourse(course.id)}
                                className="min-h-[38px] px-2 rounded-lg bg-rose-900/70 text-rose-200 text-[10px]"
                                title="Delete">
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => launchCourse(course, 'RUN')}
                            className="min-h-[38px] px-3 rounded-lg bg-cyan-400 text-slate-950 text-xs font-black">
                            PLAY
                          </button>
                        </div>
                      </div>
                      {expanded && (
                        <div className="bg-slate-950 rounded-lg p-2 border border-slate-800 flex flex-col gap-1 max-h-56 overflow-y-auto">
                          <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-wider text-slate-500 px-1 pb-0.5 border-b border-slate-800/80">
                            <span>Top 10 Personal Runs</span>
                            <span>Time / Delta</span>
                          </div>
                          {hasVerifiedAuthor && (
                            <div className="flex items-center justify-between px-1.5 py-1 rounded bg-amber-500/10 border border-amber-400/35 text-[11px] font-mono text-yellow-200 font-bold">
                              <span>
                                ★ AUTHOR{course.authorName ? ` (${course.authorName})` : ''}
                              </span>
                              <span className="flex items-center gap-2">
                                <span>{formatRunTime(course.authorTime!)}</span>
                                {pb && (
                                  <span
                                    className={`text-[10px] ${
                                      pb.time <= course.authorTime!
                                        ? 'text-emerald-300'
                                        : 'text-amber-300'
                                    }`}>
                                    ({formatTimeDelta(pb.time - course.authorTime!)})
                                  </span>
                                )}
                              </span>
                            </div>
                          )}
                          {lb.length === 0 ? (
                            <div className="text-[11px] text-slate-400 text-center py-3">
                              No personal runs yet — finish a run to set your #1 Personal Best.
                            </div>
                          ) : (
                            lb.slice(0, 10).map((entry, i) => (
                              <div
                                key={entry.id}
                                className={`flex items-center justify-between px-1.5 py-0.5 rounded text-[11px] font-mono ${
                                  i === 0
                                    ? 'bg-cyan-500/15 text-cyan-200 font-black'
                                    : 'text-slate-300'
                                }`}>
                                <span>
                                  #{i + 1} {entry.name}
                                </span>
                                <span className="flex items-center gap-2">
                                  <span>{formatRunTime(entry.time)}</span>
                                  <span
                                    className={`text-[10px] w-14 text-right ${
                                      i === 0 ? 'text-yellow-300 font-black' : 'text-slate-400'
                                    }`}>
                                    {i === 0 ? 'PB' : formatTimeDelta(entry.time - lb[0].time)}
                                  </span>
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setEditorCourse(createStarterCustomCourse('New Surf Map'));
                setIsCourseModalOpen(false);
                setAppMode('MAP_MAKER');
              }}
              className="w-full min-h-[44px] rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black flex items-center justify-center gap-1.5">
              <Plus size={16} /> CREATE CUSTOM COURSE
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* PAUSE / SETTINGS GAME MENU */}
      {isGameMenuOpen && !isHudEditorOpen && !isHowToPlayOpen && !isCourseModalOpen && (
        <MenuOverlay tone="neutral" zIndex={45}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-950 border-2 border-cyan-500/60 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black text-cyan-300 leading-tight">
              {gameState.status === 'START' ? 'Settings' : 'Game Menu'}
            </h2>

            <button
              type="button"
              autoFocus
              onClick={() => setIsGameMenuOpen(false)}
              className="w-full min-h-[48px] rounded-xl bg-cyan-400 text-slate-950 font-black text-base hover:bg-cyan-300 flex items-center justify-center gap-2">
              <Play size={18} /> {gameState.status === 'START' ? 'Done' : 'Resume'}
            </button>

            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsGameMenuOpen(false);
                  if (gameState.status === 'START') {
                    setIsCourseModalOpen(true);
                  } else {
                    startRun(gameStateRef.current.level, levelStartScoreRef.current);
                  }
                }}
                className="min-h-[48px] rounded-xl bg-slate-800 border border-slate-600 text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-1.5">
                {gameState.status === 'START' ? <Trophy size={15} /> : <RotateCw size={15} />}
                {gameState.status === 'START' ? 'Courses' : 'Try Level Again'}
              </button>
              <button
                type="button"
                onClick={() => setIsHudEditorOpen(true)}
                className="min-h-[48px] rounded-xl bg-slate-800 border border-slate-600 text-xs sm:text-sm font-bold text-amber-200 flex items-center justify-center gap-1.5">
                <Sliders size={15} /> Edit HUD
              </button>
              <button
                type="button"
                onClick={() =>
                  updateHudLayout({...hudLayout, thirdPerson: !hudLayout.thirdPerson})
                }
                className={`min-h-[48px] rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 ${
                  hudLayout.thirdPerson
                    ? 'bg-cyan-600/80 border-cyan-300 text-white'
                    : 'bg-slate-800 border-slate-600 text-cyan-200'
                }`}>
                Cam: {hudLayout.thirdPerson ? '3rd Person' : '1st Person'}
              </button>
              <button
                type="button"
                onClick={() => setAssistOn((a) => !a)}
                className={`min-h-[48px] rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center ${
                  assistOn
                    ? 'bg-emerald-600/80 border-emerald-300 text-white'
                    : 'bg-slate-800 border-slate-600 text-slate-200'
                }`}>
                Assist: {assistOn ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextMuted = gameAudio.toggleMute();
                  setSfxMuted(nextMuted);
                }}
                className="min-h-[48px] rounded-xl bg-slate-800 border border-slate-600 text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-1.5">
                {sfxMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                SFX: {sfxMuted ? 'Off' : 'On'}
              </button>
              <button
                type="button"
                onClick={() => setIsJukeboxExpanded((v) => !v)}
                className={`min-h-[48px] rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 ${
                  isJukeboxExpanded
                    ? 'bg-cyan-600/80 border-cyan-300 text-white'
                    : 'bg-slate-800 border-slate-600 text-white'
                }`}>
                {jukeboxPrefs.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                Jukebox ({SOUNDTRACK_TRACKS.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  updateHudLayout({...hudLayout, hideGhost: !hudLayout.hideGhost})
                }
                className="min-h-[48px] rounded-xl bg-slate-800 border border-slate-600 text-xs sm:text-sm font-bold text-sky-200 flex items-center justify-center gap-1.5">
                {hudLayout.hideGhost ? <EyeOff size={15} /> : <Eye size={15} />}
                Ghost: {hudLayout.hideGhost ? 'Off' : 'On'}
              </button>
              <button
                type="button"
                onClick={returnToMainMenu}
                className="min-h-[48px] rounded-xl bg-rose-900/75 border border-rose-500/50 text-xs sm:text-sm font-bold text-rose-100 flex items-center justify-center gap-1.5">
                <Home size={15} /> {gameState.status === 'START' ? 'Back' : 'Quit to Menu'}
              </button>
            </div>

            {/* Expandable 10-Track Mini-Jukebox Panel */}
            {isJukeboxExpanded && (
              <JukeboxPanel
                prefs={jukeboxPrefs}
                musicPaused={musicPaused}
                onTogglePlayPause={handleToggleMusicPlayPause}
                onSelectTrack={handleSelectTrack}
                onPrev={handlePrevTrack}
                onNext={handleNextTrack}
                onToggleShuffle={handleToggleShuffle}
                onSetLoopMode={handleSetLoopMode}
                onToggleMute={handleToggleMusicMute}
                onVolumeChange={handleMusicVolumeChange}
              />
            )}

            <div className="w-full flex flex-col gap-2 text-[10px] text-slate-300 pt-1 border-t border-slate-800">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-0.5">
                  <span className="font-bold text-cyan-200">
                    1P FOV: {hudLayout.fpFov}°
                  </span>
                  <input
                    type="range"
                    min={60}
                    max={120}
                    step={1}
                    value={hudLayout.fpFov}
                    onChange={(e) =>
                      updateHudLayout({
                        ...hudLayout,
                        fpFov: Number(e.target.value),
                      })
                    }
                    className="accent-cyan-400"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="font-bold text-purple-200">
                    3P FOV: {hudLayout.tpFov}°
                  </span>
                  <input
                    type="range"
                    min={60}
                    max={120}
                    step={1}
                    value={hudLayout.tpFov}
                    onChange={(e) =>
                      updateHudLayout({
                        ...hudLayout,
                        tpFov: Number(e.target.value),
                      })
                    }
                    className="accent-purple-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-0.5">
                  <span className="font-bold text-amber-200">
                    Mouse Sens: {hudLayout.mouseSensitivity.toFixed(2)}x
                  </span>
                  <input
                    type="range"
                    min={0.1}
                    max={3.0}
                    step={0.05}
                    value={hudLayout.mouseSensitivity}
                    data-testid="mouse-sensitivity-slider"
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      updateHudLayout({
                        ...hudLayout,
                        mouseSensitivity: v,
                        sensitivity: v,
                      });
                    }}
                    className="accent-amber-400"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="font-bold text-emerald-200">
                    Touch Sens: {hudLayout.touchSensitivity.toFixed(2)}x
                  </span>
                  <input
                    type="range"
                    min={0.1}
                    max={3.0}
                    step={0.05}
                    value={hudLayout.touchSensitivity}
                    data-testid="touch-sensitivity-slider"
                    onChange={(e) =>
                      updateHudLayout({
                        ...hudLayout,
                        touchSensitivity: Number(e.target.value),
                      })
                    }
                    className="accent-emerald-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2 [@media(max-height:450px)]:hidden">
                <label className="flex flex-col gap-0.5">
                  <span>Ghost Alpha: {Math.round(hudLayout.ghostOpacity * 100)}%</span>
                  <input
                    type="range"
                    min={0.15}
                    max={0.9}
                    step={0.05}
                    value={hudLayout.ghostOpacity}
                    onChange={(e) =>
                      updateHudLayout({
                        ...hudLayout,
                        ghostOpacity: Number(e.target.value),
                      })
                    }
                    className="accent-sky-400"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <span className="font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                  Auto-Bhop (Hold Jump)
                </span>
                <div className="flex gap-1">
                  {(
                    [
                      {value: false, label: 'Off'},
                      {value: true, label: 'On'},
                    ] as const
                  ).map(({value, label}) => (
                    <button
                      key={label}
                      type="button"
                      data-testid={`auto-bhop-${label.toLowerCase()}`}
                      onClick={() =>
                        updateHudLayout({...hudLayout, autoBhop: value})
                      }
                      className={`px-3 py-1 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                        hudLayout.autoBhop === value
                          ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <span className="font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                  Bloom / Glow
                </span>
                <div className="flex gap-1">
                  {(
                    [
                      {value: false, label: 'Off'},
                      {value: true, label: 'On'},
                    ] as const
                  ).map(({value, label}) => (
                    <button
                      key={label}
                      type="button"
                      data-testid={`bloom-toggle-${label.toLowerCase()}`}
                      onClick={() =>
                        updateHudLayout({...hudLayout, bloomEnabled: value})
                      }
                      className={`px-3 py-1 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                        hudLayout.bloomEnabled === value
                          ? 'bg-pink-500 text-white border-pink-200'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <span className="font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                  Energy Rings
                </span>
                <div className="flex gap-1">
                  {(
                    [
                      {value: false, label: 'Off'},
                      {value: true, label: 'On'},
                    ] as const
                  ).map(({value, label}) => (
                    <button
                      key={label}
                      type="button"
                      data-testid={`energy-rings-toggle-${label.toLowerCase()}`}
                      onClick={() =>
                        updateHudLayout({...hudLayout, energyRings: value})
                      }
                      className={`px-3 py-1 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                        hudLayout.energyRings === value
                          ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <span className="font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                  Speed Lines
                </span>
                <div className="flex gap-1">
                  {(
                    [
                      {value: false, label: 'Off'},
                      {value: true, label: 'On'},
                    ] as const
                  ).map(({value, label}) => (
                    <button
                      key={label}
                      type="button"
                      data-testid={`speed-lines-toggle-${label.toLowerCase()}`}
                      onClick={() =>
                        updateHudLayout({...hudLayout, speedLines: value})
                      }
                      className={`px-3 py-1 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                        hudLayout.speedLines === value
                          ? 'bg-purple-500 text-white border-purple-200'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <span className="font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                  Show FPS
                </span>
                <div className="flex gap-1">
                  {(
                    [
                      {value: false, label: 'Off'},
                      {value: true, label: 'On'},
                    ] as const
                  ).map(({value, label}) => (
                    <button
                      key={label}
                      type="button"
                      data-testid={`show-fps-${label.toLowerCase()}`}
                      onClick={() =>
                        updateHudLayout({...hudLayout, showFps: value})
                      }
                      className={`px-3 py-1 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                        hudLayout.showFps === value
                          ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <span className="font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                  FPS Limit
                </span>
                <div className="flex gap-1 flex-wrap">
                  {(
                    [
                      {value: 60, label: '60'},
                      {value: 120, label: '120'},
                      {value: 'unlimited', label: 'Unlimited'},
                    ] as const
                  ).map(({value, label}) => (
                    <button
                      key={label}
                      type="button"
                      data-testid={`fps-limit-${label.toLowerCase()}`}
                      onClick={() =>
                        updateHudLayout({...hudLayout, fpsLimit: value})
                      }
                      className={`px-2 py-1 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                        hudLayout.fpsLimit === value
                          ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <span className="font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                  Touch Controls
                </span>
                <div className="flex gap-1 flex-wrap">
                  {(
                    [
                      {mode: 'auto', label: 'Auto'},
                      {mode: 'touch', label: 'Always Show'},
                      {mode: 'pc', label: 'Always Hide'},
                    ] as const
                  ).map(({mode, label}) => (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`touch-mode-${mode}`}
                      onClick={() =>
                        updateHudLayout({...hudLayout, inputModeOverride: mode})
                      }
                      className={`px-2 py-1 rounded-md border text-[10px] font-bold whitespace-nowrap ${
                        hudLayout.inputModeOverride === mode
                          ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Collapsible PC Controls / Keybinds Customizer */}
              <div className="pt-1">
                <KeybindsSection
                  keybinds={keybinds}
                  onChange={updateKeybinds}
                  onListeningChange={setIsRebindingKey}
                />
              </div>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* HOW TO PLAY OVERLAY */}
      {isHowToPlayOpen && (
        <div
          data-playground-modal="true"
          className="fixed inset-0 z-[1001] bg-black/90 flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[calc(100dvh-24px)] overflow-y-auto bg-slate-900 border-2 border-cyan-400/70 rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="text-xl font-black text-cyan-300 flex items-center gap-2">
              <Settings size={18} /> How to Surf
            </h2>
            <ul className="text-xs sm:text-sm text-slate-200 space-y-2 leading-relaxed">
              <li>
                <strong className="text-cyan-300">Two-Tier Surf Ramps:</strong> Unmarked grid slopes build smooth baseline momentum from gravity (<strong>SURF</strong>), while glowing forward-arrow ramps accelerate faster along the chevrons (<strong>SURF+</strong>). Hold <strong>Left (A)</strong> on the right side or <strong>Right (D)</strong> on the left side, look downward for speed, or look upward to climb (<strong>CLIMB</strong>) and launch (<strong>LAUNCH</strong>).
              </li>
              <li>
                <strong className="text-amber-300">Dive Momentum &amp; Boost Bursts:</strong> Pitch <strong>downward</strong> mid-air and land on a steep downward ramp to convert fall speed into real forward speed. Boost pads grant a temporary decaying surge (amber bar under speed)—dive onto a downward slope or execute clean air-strafes (turns green) to lock that speed into permanent momentum!
              </li>
              <li>
                <strong className="text-amber-300">Synced Air-Strafing:</strong> Gain mid-air speed (<strong>STRAFE</strong>) only by pairing A/D (or stick left/right) with smooth camera rotation in the <em>same</em> direction. Rapid wiggling or circle-spinning without turning won&apos;t build speed.
              </li>
              <li>
                <strong className="text-emerald-300">Skill-Based Bhopping:</strong> Landing on flat platforms gives a <strong>250ms</strong> zero-friction grace window (with <strong>150ms</strong> jump buffering before touchdown). Jump on time to carry 100% momentum (<strong>BHOP</strong>) and gain a small boost after a clean air-strafe; staying grounded glides with very low linear drag (~17%/s). Enable <strong>Auto-Bhop (Hold Jump)</strong> in Settings for easy mobile chaining!
              </li>
              <li>
                <strong className="text-sky-300">1P / 3P Camera &amp; FOV:</strong> Tap <strong>1P/3P</strong> (or press <strong>V</strong>) to switch camera modes with independent FOV sliders (60°–120°) in Settings.
              </li>
              <li>
                <strong className="text-emerald-300">Checkpoints &amp; Boost Pads:</strong> Stage Beacons, boost pads, and boost rings are pure non-blocking pass-through triggers—crossing them preserves 100% of your momentum with zero step, lip, or drag. Finish Zones activate on physical contact with the finish platform.
              </li>
              <li>
                <strong className="text-slate-300">PC &amp; Touch:</strong> PC uses WASD/Arrows, Space (Jump), R (Reset), Esc/Tab (Menu), and Click for mouse look. Touch controls auto-hide on KBM/mouse input and return on touch—or choose <strong>Auto / Always Show / Always Hide</strong> in Settings.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setIsHowToPlayOpen(false)}
              className="w-full min-h-[48px] rounded-xl bg-cyan-400 text-slate-950 font-black text-sm">
              CLOSE
            </button>
          </div>
        </div>
      )}

      {/* CUSTOM HUD LAYOUT EDITOR */}
      {isHudEditorOpen && (
        <HudLayoutEditor
          layout={hudLayout}
          onChange={updateHudLayout}
          onResetDefault={() => updateHudLayout(DEFAULT_HUD_LAYOUT)}
          onClose={() => setIsHudEditorOpen(false)}
        />
      )}

      {/* FINISH / VICTORY OVERLAY */}
      {(gameState.status === 'LEVEL_COMPLETE' || gameState.status === 'VICTORY') &&
        finishResult && (
          <MenuOverlay tone="victory" zIndex={45}>
            <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-950 border-2 border-emerald-400/70 rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
              <div className="text-center w-full">
                <div className="text-[11px] font-black uppercase tracking-widest text-emerald-300">
                  {activeCourse.name} Complete!
                </div>
                <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-mono font-black text-white leading-tight">
                  {formatRunTime(finishResult.timeSec)}
                </h2>
                <div className="text-xs font-bold mt-1 flex flex-wrap items-center justify-center gap-2">
                  {finishResult.prevPb === null ? (
                    <span className="text-yellow-300">FIRST CLEAR — #1 PERSONAL BEST!</span>
                  ) : finishResult.isNewPb ? (
                    <span className="text-emerald-300">
                      NEW PB!{' '}
                      <span className="font-mono">
                        {formatTimeDelta(finishResult.deltaSec ?? 0)}
                      </span>
                    </span>
                  ) : (
                    <span className="text-slate-300">
                      vs PB:{' '}
                      <span className="font-mono text-amber-300">
                        {formatTimeDelta(finishResult.deltaSec ?? 0)}
                      </span>
                    </span>
                  )}
                  {typeof finishAuthorTime === 'number' && finishAuthorTime > 0 && (
                    <span className="text-yellow-200 font-mono">
                      · vs Author: {formatTimeDelta(finishResult.timeSec - finishAuthorTime)}
                    </span>
                  )}
                </div>

                {/* Custom Map Maker Verification Status Banner */}
                {finishResult.verificationStatus === 'verified_new' && (
                  <div className="mt-2 rounded-lg bg-emerald-500/20 border border-emerald-400/70 px-3 py-1.5 text-[11px] font-black text-emerald-200">
                    MAP VERIFIED! Author Time: {formatRunTime(finishAuthorTime!)} — Share / Export Unlocked
                  </div>
                )}
                {finishResult.verificationStatus === 'verified_kept' && (
                  <div className="mt-2 rounded-lg bg-emerald-500/15 border border-emerald-400/50 px-3 py-1.5 text-[11px] font-bold text-emerald-200">
                    Clean clear! Verified Author Time stays {formatRunTime(finishAuthorTime!)}
                  </div>
                )}
                {(finishResult.verificationStatus === 'failed_respawn' ||
                  finishResult.verificationStatus === 'failed_checkpoints' ||
                  finishResult.verificationStatus === 'failed_missing_pads') && (
                  <div className="mt-2 rounded-lg bg-amber-500/15 border border-amber-400/60 px-3 py-1.5 text-[11px] font-bold text-amber-200">
                    Not Verified: {finishResult.verificationDetail}
                  </div>
                )}
              </div>

              <div className="w-full bg-slate-900 rounded-xl border border-slate-700 p-2.5 flex flex-col gap-1 max-h-48 overflow-y-auto [@media(max-height:450px)]:hidden">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex justify-between px-1 pb-0.5 border-b border-slate-800">
                  <span>Top 10 Personal Times</span>
                  <span>Peak {finishResult.bestSpeedUps} u/s</span>
                </div>
                {typeof finishAuthorTime === 'number' && finishAuthorTime > 0 && (
                  <div className="flex items-center justify-between px-2 py-1 rounded bg-amber-500/10 border border-amber-400/40 text-xs font-mono text-yellow-200 font-bold">
                    <span>
                      ★ AUTHOR{activeCourse.authorName ? ` (${activeCourse.authorName})` : ''}
                    </span>
                    <span className="flex items-center gap-2">
                      <span>{formatRunTime(finishAuthorTime)}</span>
                      {finishPbTime !== null && (
                        <span
                          className={`text-[10px] ${
                            finishPbTime <= finishAuthorTime
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                          }`}>
                          {formatTimeDelta(finishPbTime - finishAuthorTime)}
                        </span>
                      )}
                    </span>
                  </div>
                )}
                {finishLeaderboard.slice(0, 10).map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between px-2 py-1 rounded text-xs font-mono ${
                      idx === 0
                        ? 'bg-cyan-500/20 text-cyan-200 font-black'
                        : 'text-slate-300'
                    }`}>
                    <span>
                      #{idx + 1} {entry.name}
                    </span>
                    <span className="flex items-center gap-2">
                      <span>{formatRunTime(entry.time)}</span>
                      <span
                        className={`text-[10px] w-14 text-right ${
                          idx === 0 ? 'text-yellow-300 font-black' : 'text-slate-400'
                        }`}>
                        {idx === 0
                          ? 'PB'
                          : formatTimeDelta(entry.time - finishLeaderboard[0].time)}
                      </span>
                    </span>
                  </div>
                ))}
              </div>

              <div className="w-full grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    gameState.status === 'VICTORY' && !nextBuiltinCourse
                      ? resetGame()
                      : launchCourse(activeCourse, appMode)
                  }
                  className="min-h-[48px] rounded-xl bg-cyan-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5">
                  <RotateCw size={16} />
                  {gameState.status === 'VICTORY' ? 'Play Again' : 'Replay'}
                </button>
                {nextBuiltinCourse && appMode === 'RUN' ? (
                  <button
                    type="button"
                    onClick={() => launchCourse(nextBuiltinCourse, 'RUN')}
                    className="min-h-[48px] rounded-xl bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5">
                    <Play size={16} /> Next Course
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (appMode === 'PLAYTEST') {
                        releaseCursorAndInputs();
                        setFinishResult(null);
                        setAppMode('MAP_MAKER');
                      } else {
                        returnToMainMenu();
                      }
                    }}
                    className="min-h-[48px] rounded-xl bg-slate-800 border border-slate-600 text-white font-bold text-xs sm:text-sm">
                    {appMode === 'PLAYTEST' ? 'Back to Editor' : 'Main Menu'}
                  </button>
                )}
              </div>
            </div>
          </MenuOverlay>
        )}
    </div>
  );
}
