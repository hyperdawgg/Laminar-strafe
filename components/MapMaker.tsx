// tslint:disable
/* eslint-disable */
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Play, RotateCw, Trash2, Home, Copy, Check} from 'lucide-react';
import * as THREE from 'three';
import {CourseBlockMesh, SkyEnvironment} from './CourseVisuals';
import {
  getCappedPixelRatio,
  MAX_PIXEL_RATIO,
  WebGLContextRecovery,
} from './WebGLContextGuard';
import {
  exportCourseToCode,
  formatRunTime,
  importCourseFromCode,
  resolveCourseTheme,
  THEME_PRESETS,
} from '../levels';
import {shiftHex} from '../surfGeometry';
import type {
  BlockType,
  CourseBlock,
  CourseColorTheme,
  CourseDefinition,
} from '../types';
import {gameAudio} from '../utils/helper';

const BLOCK_PALETTE: Array<{
  key: string;
  type: BlockType;
  label: string;
  defaultScale: [number, number, number];
  defaultRotX?: number;
  curveAngle?: number;
  boostPower?: number;
  arrowStyle?: 'none' | 'forward';
  color: string;
}> = [
  // Forward-arrow momentum surf pieces (enhanced directional acceleration)
  {key: 'wedge_double_fwd', type: 'wedge_double', label: 'Arrow Wedge+', defaultScale: [10, 7, 46], defaultRotX: -10, arrowStyle: 'forward', color: 'border-amber-400 text-amber-200'},
  {key: 'curved_fwd', type: 'curved_ramp', label: 'Arrow Curve+', defaultScale: [9, 6.5, 40], defaultRotX: -8, curveAngle: 38, arrowStyle: 'forward', color: 'border-amber-400 text-amber-200'},
  // Unmarked surf pieces (standard baseline slope gravity gain)
  {key: 'wedge_double', type: 'wedge_double', label: 'Double Wedge', defaultScale: [10, 7, 42], defaultRotX: -8, arrowStyle: 'none', color: 'border-cyan-400 text-cyan-300'},
  {key: 'wedge_left', type: 'wedge_left', label: 'Left Wedge', defaultScale: [8, 7, 42], defaultRotX: -8, arrowStyle: 'none', color: 'border-cyan-400 text-cyan-300'},
  {key: 'wedge_right', type: 'wedge_right', label: 'Right Wedge', defaultScale: [8, 7, 42], defaultRotX: -8, arrowStyle: 'none', color: 'border-cyan-400 text-cyan-300'},
  {key: 'curved_ramp', type: 'curved_ramp', label: 'Curved Ramp', defaultScale: [9, 6.5, 36], defaultRotX: -6, curveAngle: 38, arrowStyle: 'none', color: 'border-sky-400 text-sky-300'},
  {key: 'flat_platform', type: 'flat_platform', label: 'Platform', defaultScale: [12, 1, 12], color: 'border-slate-400 text-slate-200'},
  {key: 'boost_ring', type: 'boost_ring', label: 'Boost Ring', defaultScale: [7.5, 7.5, 2], boostPower: 24, color: 'border-amber-400 text-amber-300'},
  {key: 'boost_pad', type: 'boost_pad', label: 'Boost Pad', defaultScale: [6, 0.5, 4], boostPower: 18, color: 'border-amber-400 text-amber-300'},
  {key: 'teleporter', type: 'teleporter', label: 'Teleporter', defaultScale: [8, 1, 8], color: 'border-purple-400 text-purple-300'},
  {key: 'checkpoint', type: 'checkpoint', label: 'Checkpoint', defaultScale: [12, 1, 12], color: 'border-emerald-400 text-emerald-300'},
  {key: 'start', type: 'start', label: 'Start Pad', defaultScale: [12, 1, 12], color: 'border-sky-300 text-sky-200'},
  {key: 'finish', type: 'finish', label: 'Finish Zone', defaultScale: [14, 1, 14], color: 'border-yellow-300 text-yellow-200'},
];

const PIECE_ACCENT_SWATCHES = [
  '#22d3ee',
  '#f43f5e',
  '#f59e0b',
  '#a3ff12',
  '#e849ff',
  '#fde047',
  '#ffffff',
];

const VALID_HEX = /^#[0-9a-fA-F]{6}$/;

/** Small color swatch + hex input row for both touch and desktop editing. */
function ColorControlRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] font-bold text-slate-300 truncate">{label}</span>
      <div className="flex items-center gap-1 shrink-0">
        <input
          type="color"
          value={VALID_HEX.test(value) ? value : '#22d3ee'}
          onChange={(e) => {
            setDraft(e.target.value);
            onChange(e.target.value);
          }}
          aria-label={`${label} color picker`}
          className="w-7 h-7 rounded border border-slate-500 bg-transparent cursor-pointer p-0"
        />
        <input
          type="text"
          value={draft}
          maxLength={7}
          onChange={(e) => {
            const val = e.target.value;
            setDraft(val);
            if (VALID_HEX.test(val.trim())) {
              onChange(val.trim());
            }
          }}
          onBlur={() => {
            if (!VALID_HEX.test(draft.trim())) setDraft(value);
          }}
          aria-label={`${label} hex value`}
          className="w-[66px] px-1.5 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[10px] text-white uppercase focus:outline-none focus:border-cyan-400"
        />
      </div>
    </div>
  );
}

function EditorEnvironmentSync({theme}: {theme: CourseColorTheme}) {
  const {scene, camera} = useThree();
  useEffect(() => {
    const bg = new THREE.Color(theme.fogColor);
    const density = Math.min(theme.fogDensity ?? 0.00055, 0.00055);
    scene.background = bg;
    scene.fog = new THREE.FogExp2(theme.fogColor, density);
    if (camera instanceof THREE.PerspectiveCamera && camera.far < 16000) {
      camera.near = 0.2;
      camera.far = 16000;
      camera.updateProjectionMatrix();
    }
  }, [scene, camera, theme.fogColor, theme.fogDensity]);
  return null;
}

function OrbitCameraRig({
  targetRef,
  yawRef,
  pitchRef,
  distRef,
}: {
  targetRef: React.MutableRefObject<THREE.Vector3>;
  yawRef: React.MutableRefObject<number>;
  pitchRef: React.MutableRefObject<number>;
  distRef: React.MutableRefObject<number>;
}) {
  const {camera} = useThree();
  useFrame(() => {
    const t = targetRef.current;
    const d = distRef.current;
    const p = pitchRef.current;
    const y = yawRef.current;
    camera.position.set(
      t.x + Math.sin(y) * Math.cos(p) * d,
      t.y + Math.sin(p) * d,
      t.z + Math.cos(y) * Math.cos(p) * d,
    );
    camera.lookAt(t);
  });
  return null;
}

export function MapMaker({
  initialCourse,
  onSaveCourse,
  onPlaytest,
  onExit,
}: {
  initialCourse: CourseDefinition;
  onSaveCourse: (course: CourseDefinition) => void;
  onPlaytest: (course: CourseDefinition) => void;
  onExit: () => void;
}) {
  const [course, setCourse] = useState<CourseDefinition>(() => ({
    ...initialCourse,
    theme: resolveCourseTheme(initialCourse),
  }));
  const [selectedId, setSelectedId] = useState<string | null>(
    initialCourse.blocks[0]?.id ?? null,
  );
  const [gridSnap, setGridSnap] = useState<number>(2);
  const [angleSnap, setAngleSnap] = useState<number>(15);
  const [transformMode, setTransformMode] = useState<'move' | 'rotate' | 'scale'>('move');
  const [showColorPanel, setShowColorPanel] = useState(false);
  const [shareModalMode, setShareModalMode] = useState<'export' | 'import' | null>(null);
  const [shareText, setShareText] = useState('');
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState('');
  const [editorToast, setEditorToast] = useState<string | null>(null);
  const editorToastTimerRef = useRef<number | null>(null);
  const [isContextLost, setIsContextLost] = useState(false);
  const contextLostRef = useRef(false);

  const handleContextLost = useCallback(() => {
    setIsContextLost(true);
  }, []);

  const handleContextRestored = useCallback(() => {
    setIsContextLost(false);
  }, []);

  const createEditorRenderer = useCallback((defaultProps: Record<string, unknown>) => {
    const renderer = new THREE.WebGLRenderer({
      ...defaultProps,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    renderer.setPixelRatio(getCappedPixelRatio());
    return renderer;
  }, []);

  const showEditorToast = (msg: string) => {
    setEditorToast(msg);
    if (editorToastTimerRef.current !== null) {
      window.clearTimeout(editorToastTimerRef.current);
    }
    editorToastTimerRef.current = window.setTimeout(() => {
      setEditorToast(null);
      editorToastTimerRef.current = null;
    }, 2600);
  };

  useEffect(() => {
    return () => {
      if (editorToastTimerRef.current !== null) {
        window.clearTimeout(editorToastTimerRef.current);
      }
    };
  }, []);

  const hasStartBlock = useMemo(
    () => course.blocks.some((b) => b.type === 'start'),
    [course.blocks],
  );
  const hasFinishBlock = useMemo(
    () => course.blocks.some((b) => b.type === 'finish'),
    [course.blocks],
  );
  const isShareUnlocked =
    Boolean(course.verified) &&
    typeof course.authorTime === 'number' &&
    Number.isFinite(course.authorTime) &&
    course.authorTime > 0 &&
    hasStartBlock &&
    hasFinishBlock;

  /**
   * Centralized edit mutation helper: ANY edit in the Custom Map Maker immediately
   * marks the map Unverified, clears its Author Time, re-locks Share / Export,
   * and persists the invalidated state immediately!
   */
  const invalidateAndUpdate = (
    updater: (prev: CourseDefinition) => CourseDefinition,
  ) => {
    setCourse((prev) => {
      const wasVerified = Boolean(prev.verified) || prev.authorTime !== undefined;
      const updated = updater(prev);
      const next: CourseDefinition = {
        ...updated,
        verified: false,
        authorTime: undefined,
        verifiedAt: undefined,
        authorName: undefined,
        isImported: false,
      };
      if (wasVerified) {
        onSaveCourse(next);
        showEditorToast('Map edited — Verification cleared. Complete a full clear run to share.');
      }
      return next;
    });
  };

  // Orbit camera state refs (touch-friendly drag + pinch-to-zoom)
  const targetRef = useRef(new THREE.Vector3(0, 8, -24));
  const yawRef = useRef(0.55);
  const pitchRef = useRef(0.45);
  const distRef = useRef(68);
  const pointersRef = useRef<Map<number, {x: number; y: number}>>(new Map());
  const lastPinchRef = useRef<number | null>(null);

  const activeTheme = useMemo(() => resolveCourseTheme(course), [course]);
  const selectedBlock = course.blocks.find((b) => b.id === selectedId) ?? null;

  useEffect(() => {
    if (selectedBlock) {
      targetRef.current.lerp(
        new THREE.Vector3(selectedBlock.pos[0], selectedBlock.pos[1], selectedBlock.pos[2]),
        0.5,
      );
    }
  }, [selectedId]);

  const updateTheme = (patch: Partial<CourseColorTheme>) => {
    invalidateAndUpdate((prev) => ({
      ...prev,
      theme: {
        ...resolveCourseTheme(prev),
        ...patch,
      },
    }));
  };

  const applyThemePreset = (presetTheme: CourseColorTheme) => {
    gameAudio.playConfirmSelect();
    invalidateAndUpdate((prev) => ({
      ...prev,
      theme: {...presetTheme},
    }));
  };

  const updateSkyAndFog = (hex: string) => {
    updateTheme({
      name: 'Custom',
      fogColor: hex,
      skyHorizon: shiftHex(hex, 0.14),
      skyZenith: shiftHex(hex, -0.58),
      monolithColor: shiftHex(hex, -0.18),
      cloudColor: shiftHex(hex, 0.2),
      hemiGroundColor: shiftHex(hex, -0.25),
    });
  };

  const updateBlock = (id: string, patch: Partial<CourseBlock>) => {
    invalidateAndUpdate((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? {...b, ...patch} : b)),
    }));
  };

  const addBlock = (item: (typeof BLOCK_PALETTE)[number]) => {
    gameAudio.playCrispClick();
    const id = `blk-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const tpCount = course.blocks.filter((b) => b.type === 'teleporter').length;
    const linkId =
      item.type === 'teleporter'
        ? `warp-${Math.floor(tpCount / 2) + 1}`
        : undefined;
    const portalRole =
      item.type === 'teleporter'
        ? tpCount % 2 === 0
          ? 'entry'
          : 'exit'
        : undefined;
    const baseZ = Math.round(targetRef.current.z / Math.max(1, gridSnap || 1)) * Math.max(1, gridSnap || 1);
    const baseX = Math.round(targetRef.current.x / Math.max(1, gridSnap || 1)) * Math.max(1, gridSnap || 1);
    const baseY = Math.round(targetRef.current.y / Math.max(1, gridSnap || 1)) * Math.max(1, gridSnap || 1);
    const nextBlock: CourseBlock = {
      id,
      type: item.type,
      pos: [baseX, baseY, baseZ - 16],
      rotY: 0,
      rotX: item.defaultRotX ?? 0,
      scale: [...item.defaultScale],
      curveAngle: item.curveAngle,
      boostPower: item.boostPower,
      arrowStyle: item.arrowStyle,
      linkId,
      portalRole,
    };
    invalidateAndUpdate((prev) => ({...prev, blocks: [...prev.blocks, nextBlock]}));
    setSelectedId(id);
  };

  const duplicateSelected = () => {
    if (!selectedBlock) return;
    gameAudio.playCrispClick();
    const id = `blk-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const copy: CourseBlock = {
      ...selectedBlock,
      id,
      pos: [
        selectedBlock.pos[0],
        selectedBlock.pos[1],
        selectedBlock.pos[2] - Math.max(6, gridSnap * 4),
      ],
      scale: [...selectedBlock.scale],
    };
    invalidateAndUpdate((prev) => ({...prev, blocks: [...prev.blocks, copy]}));
    setSelectedId(id);
  };

  const deleteSelected = () => {
    if (!selectedBlock) return;
    if (
      selectedBlock.type === 'start' &&
      course.blocks.filter((b) => b.type === 'start').length <= 1
    ) {
      gameAudio.playErrorBuzz();
      return;
    }
    gameAudio.playCrispClick();
    invalidateAndUpdate((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== selectedBlock.id),
    }));
    setSelectedId(null);
  };

  const nudgeSelected = (axis: 'x' | 'y' | 'z', dir: number) => {
    if (!selectedBlock) return;
    gameAudio.playCrispClick();
    const idx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    if (transformMode === 'move') {
      const step = gridSnap || 0.5;
      const nextPos: [number, number, number] = [...selectedBlock.pos];
      nextPos[idx] = Math.round((nextPos[idx] + dir * step) * 100) / 100;
      updateBlock(selectedBlock.id, {pos: nextPos});
    } else if (transformMode === 'rotate') {
      const step = angleSnap || 5;
      if (axis === 'y') {
        updateBlock(selectedBlock.id, {rotY: (selectedBlock.rotY + dir * step) % 360});
      } else if (axis === 'x') {
        updateBlock(selectedBlock.id, {
          rotX: Math.max(-45, Math.min(45, (selectedBlock.rotX ?? 0) + dir * step)),
        });
      } else if (selectedBlock.type === 'curved_ramp') {
        updateBlock(selectedBlock.id, {
          curveAngle: Math.max(
            -90,
            Math.min(90, (selectedBlock.curveAngle ?? 38) + dir * step),
          ),
        });
      } else {
        updateBlock(selectedBlock.id, {
          rotZ: Math.max(-80, Math.min(80, (selectedBlock.rotZ ?? 0) + dir * step)),
        });
      }
    } else {
      const step = axis === 'z' ? 4 : 1;
      const nextScale: [number, number, number] = [...selectedBlock.scale];
      nextScale[idx] = Math.max(
        0.5,
        Math.round((nextScale[idx] + dir * step) * 100) / 100,
      );
      updateBlock(selectedBlock.id, {scale: nextScale});
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      lastPinchRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;
    pointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (pointersRef.current.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      yawRef.current -= dx * 0.007;
      pitchRef.current = Math.max(0.08, Math.min(1.42, pitchRef.current + dy * 0.006));
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchRef.current !== null) {
        const delta = lastPinchRef.current - dist;
        distRef.current = Math.max(14, Math.min(220, distRef.current + delta * 0.25));
      }
      lastPinchRef.current = dist;
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) lastPinchRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    distRef.current = Math.max(14, Math.min(220, distRef.current + e.deltaY * 0.06));
  };

  const openExport = () => {
    if (!isShareUnlocked) {
      gameAudio.playErrorBuzz();
      showEditorToast('Complete a full uninterrupted run (Start -> all Checkpoints -> Finish) to unlock sharing.');
      return;
    }
    setImportError('');
    setCopied(false);
    setShareText(exportCourseToCode(course));
    setShareModalMode('export');
  };

  const openImport = () => {
    setImportError('');
    setCopied(false);
    setShareText('');
    setShareModalMode('import');
  };

  const handleCopyCode = () => {
    if (!isShareUnlocked) return;
    navigator.clipboard?.writeText(shareText).catch(() => {});
    setCopied(true);
    gameAudio.playConfirmSelect();
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleImportCode = () => {
    const parsed = importCourseFromCode(shareText);
    if (!parsed) {
      setImportError('Invalid Laminar map code.');
      gameAudio.playErrorBuzz();
      return;
    }
    const loaded: CourseDefinition = {...parsed, theme: resolveCourseTheme(parsed)};
    setCourse(loaded);
    onSaveCourse(loaded);
    setSelectedId(loaded.blocks[0]?.id ?? null);
    setShareModalMode(null);
    gameAudio.playConfirmSelect();
    if (loaded.verified && loaded.authorTime !== undefined) {
      showEditorToast(`Imported verified map! Author Time: ${formatRunTime(loaded.authorTime)}`);
    } else {
      showEditorToast('Map imported — unverified until cleared.');
    }
  };

  const handleLaunchTest = () => {
    if (!hasStartBlock || !hasFinishBlock) {
      gameAudio.playErrorBuzz();
      showEditorToast(
        !hasStartBlock && !hasFinishBlock
          ? 'Add a Start Pad and Finish Zone to test and verify.'
          : !hasStartBlock
            ? 'Add a Start Pad before verifying this map.'
            : 'Add a Finish Zone before verifying this map.',
      );
      return;
    }
    onSaveCourse(course);
    gameAudio.playConfirmSelect();
    onPlaytest(course);
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-950 text-white select-none overflow-hidden">
      {/* Top Toolbar */}
      <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-1.5 px-2 py-1.5 bg-slate-900/95 border-b border-cyan-500/30 z-20 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              onSaveCourse(course);
              onExit();
            }}
            className="min-h-[38px] px-2.5 rounded-lg bg-slate-800 border border-slate-600 text-xs font-bold flex items-center gap-1 shrink-0">
            <Home size={14} /> Menu
          </button>
          <input
            type="text"
            value={course.name}
            maxLength={32}
            onChange={(e) => {
              const nextName = e.target.value;
              invalidateAndUpdate((p) => ({...p, name: nextName}));
            }}
            aria-label="Course Name"
            className="min-w-0 w-28 sm:w-40 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-cyan-200 focus:outline-none focus:border-cyan-400"
          />
          <span
            data-testid="map-verification-badge"
            className={`px-2 py-1 rounded-md border text-[10px] font-black uppercase tracking-wider whitespace-nowrap shrink-0 ${
              isShareUnlocked
                ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300'
                : 'bg-amber-500/15 border-amber-400/60 text-amber-300'
            }`}>
            {isShareUnlocked
              ? `VERIFIED · ${formatRunTime(course.authorTime!)}`
              : 'UNVERIFIED'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setGridSnap((g) => (g === 0 ? 1 : g === 1 ? 2 : g === 2 ? 4 : 0))}
            className="min-h-[38px] px-2 rounded-lg bg-slate-800 border border-slate-600 text-[10px] font-bold whitespace-nowrap">
            Grid: {gridSnap ? `${gridSnap}m` : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => setAngleSnap((a) => (a === 0 ? 15 : a === 15 ? 45 : a === 45 ? 90 : 0))}
            className="min-h-[38px] px-2 rounded-lg bg-slate-800 border border-slate-600 text-[10px] font-bold whitespace-nowrap">
            Rot: {angleSnap ? `${angleSnap}°` : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              setShowColorPanel((v) => !v);
            }}
            data-testid="map-colors-button"
            className={`min-h-[38px] px-2.5 rounded-lg border text-[10px] font-black whitespace-nowrap flex items-center gap-1.5 ${
              showColorPanel
                ? 'bg-pink-500 text-white border-pink-200'
                : 'bg-slate-800 border-pink-400/60 text-pink-200'
            }`}>
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/60 inline-block"
              style={{backgroundColor: activeTheme.neonEdge}}
            />
            Colors
          </button>
          <button
            type="button"
            onClick={openImport}
            data-testid="import-code-button"
            className="min-h-[38px] px-2.5 rounded-lg bg-slate-800 border border-purple-400/60 text-purple-200 text-[10px] font-bold whitespace-nowrap">
            Import
          </button>
          <button
            type="button"
            onClick={openExport}
            disabled={!isShareUnlocked}
            aria-disabled={!isShareUnlocked}
            data-testid="share-export-button"
            title={
              isShareUnlocked
                ? `Share verified map code (Author Time: ${formatRunTime(course.authorTime!)})`
                : 'Locked: complete a full uninterrupted clear run (Start -> all Checkpoints -> Finish) to unlock sharing.'
            }
            className={`min-h-[38px] px-2.5 rounded-lg border text-[10px] font-black whitespace-nowrap flex items-center gap-1 transition ${
              isShareUnlocked
                ? 'bg-purple-600 border-purple-300 text-white hover:bg-purple-500'
                : 'bg-slate-900/90 border-slate-700 text-slate-500 cursor-not-allowed opacity-70'
            }`}>
            {isShareUnlocked ? (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            )}
            Share
          </button>
          <button
            type="button"
            onClick={handleLaunchTest}
            data-testid="verify-test-button"
            className="min-h-[38px] px-3 rounded-lg bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1 shrink-0">
            <Play size={14} /> {isShareUnlocked ? 'TEST' : 'VERIFY'}
          </button>
        </div>
      </header>

      {/* 3D Editor Viewport */}
      <div
        className="flex-1 w-full min-h-0 relative touch-none"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onWheel={handleWheel}>
        <Canvas
          frameloop={isContextLost ? 'never' : 'always'}
          dpr={[1, MAX_PIXEL_RATIO]}
          gl={createEditorRenderer}
          camera={{fov: 60, near: 0.2, far: 16000, position: [30, 34, 42]}}
          scene={{background: new THREE.Color(activeTheme.fogColor)}}>
          <WebGLContextRecovery
            contextLostRef={contextLostRef}
            onContextLost={handleContextLost}
            onContextRestored={handleContextRestored}
          />
          <EditorEnvironmentSync theme={activeTheme} />
          <ambientLight intensity={1.6} color={activeTheme.ambientColor} />
          <directionalLight
            intensity={3.1}
            color={activeTheme.sunColor}
            position={[40, 80, 30]}
          />
          <hemisphereLight
            args={[activeTheme.hemiSkyColor, activeTheme.hemiGroundColor, 1.2]}
          />
          <SkyEnvironment
            centerY={0}
            killY={course.killY}
            courseBlocks={course.blocks}
            theme={activeTheme}
          />
          <gridHelper
            args={[240, 60, activeTheme.neonEdge, shiftHex(activeTheme.fogColor, 0.22)]}
            position={[0, 0, -60]}
          />
          {course.blocks.map((block) => (
            <CourseBlockMesh
              key={block.id}
              block={block}
              theme={activeTheme}
              selected={block.id === selectedId}
              onSelect={(id) => {
                gameAudio.playHoverMicroTone();
                setSelectedId(id);
              }}
            />
          ))}
          <OrbitCameraRig
            targetRef={targetRef}
            yawRef={yawRef}
            pitchRef={pitchRef}
            distRef={distRef}
          />
        </Canvas>

        {isContextLost && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 text-cyan-200 pointer-events-none">
            <div className="px-4 py-2 rounded-full border border-cyan-400/50 bg-slate-900/90 text-xs font-bold tracking-wider uppercase">
              Restoring graphics…
            </div>
          </div>
        )}

        {/* Selected Object Transform & Per-Piece Accent Override Panel */}
        {selectedBlock && (
          <div className="absolute top-2 left-2 bg-slate-900/92 border border-cyan-400/50 rounded-xl p-2 flex flex-col gap-1.5 max-w-[235px] max-h-[calc(100%-16px)] overflow-y-auto z-10 pointer-events-auto">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase text-cyan-300 truncate">
                {selectedBlock.type.replace('_', ' ')}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={duplicateSelected}
                  className="p-1.5 rounded bg-slate-800 border border-slate-600 text-slate-200"
                  title="Duplicate">
                  <Copy size={12} />
                </button>
                <button
                  type="button"
                  onClick={deleteSelected}
                  className="p-1.5 rounded bg-rose-900/70 border border-rose-500/60 text-rose-200"
                  title="Delete">
                  <Trash2 size={12} />
                </button>
              </div>
            </div>

            <div className="flex gap-1">
              {(['move', 'rotate', 'scale'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTransformMode(mode)}
                  className={`flex-1 py-1 rounded text-[10px] font-bold uppercase ${
                    transformMode === mode
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}>
                  {mode}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-1 text-[10px] font-mono">
              {(['x', 'y', 'z'] as const).map((axis) => {
                const label =
                  transformMode === 'rotate'
                    ? axis === 'x'
                      ? 'PITCH'
                      : axis === 'y'
                        ? 'YAW'
                        : selectedBlock.type === 'curved_ramp'
                          ? 'CURVE'
                          : 'ROLL'
                    : axis.toUpperCase();
                const val =
                  transformMode === 'move'
                    ? selectedBlock.pos[axis === 'x' ? 0 : axis === 'y' ? 1 : 2]
                    : transformMode === 'scale'
                      ? selectedBlock.scale[axis === 'x' ? 0 : axis === 'y' ? 1 : 2]
                      : axis === 'x'
                        ? selectedBlock.rotX ?? 0
                        : axis === 'y'
                          ? selectedBlock.rotY
                          : selectedBlock.type === 'curved_ramp'
                            ? selectedBlock.curveAngle ?? 0
                            : selectedBlock.rotZ ?? 0;
                return (
                  <div key={axis} className="flex items-center justify-between gap-1">
                    <span className="w-10 font-bold text-slate-400">{label}</span>
                    <button
                      type="button"
                      onClick={() => nudgeSelected(axis, -1)}
                      className="w-7 h-7 rounded bg-slate-800 border border-slate-600 font-black disabled:opacity-30">
                      −
                    </button>
                    <span className="flex-1 text-center text-white">{val.toFixed(0)}</span>
                    <button
                      type="button"
                      onClick={() => nudgeSelected(axis, 1)}
                      className="w-7 h-7 rounded bg-slate-800 border border-slate-600 font-black disabled:opacity-30">
                      +
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Two-Tier Surf Surface Toggle (Unmarked vs Forward-Arrow Accelerator — never reverse!) */}
            {(selectedBlock.type === 'wedge_double' ||
              selectedBlock.type === 'wedge_left' ||
              selectedBlock.type === 'wedge_right' ||
              selectedBlock.type === 'curved_ramp') && (
              <div className="border-t border-slate-700/80 pt-1.5 flex flex-col gap-1">
                <span className="text-[9px] font-black uppercase tracking-wider text-amber-300">
                  Ramp Momentum
                </span>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      updateBlock(selectedBlock.id, {arrowStyle: 'none'});
                    }}
                    className={`py-1 rounded text-[10px] font-bold border ${
                      selectedBlock.arrowStyle !== 'forward'
                        ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                        : 'bg-slate-800 text-slate-300 border-slate-600'
                    }`}>
                    Unmarked
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      updateBlock(selectedBlock.id, {arrowStyle: 'forward'});
                    }}
                    className={`py-1 rounded text-[10px] font-bold border ${
                      selectedBlock.arrowStyle === 'forward'
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-slate-800 text-slate-300 border-slate-600'
                    }`}>
                    Arrows+
                  </button>
                </div>
              </div>
            )}

            {/* Per-Piece Accent Color Override */}
            <div className="border-t border-slate-700/80 pt-1.5 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-black uppercase tracking-wider text-pink-300">
                  Piece Accent
                </span>
                {selectedBlock.accentColor && (
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      updateBlock(selectedBlock.id, {accentColor: undefined});
                    }}
                    className="text-[9px] font-bold text-slate-400 hover:text-white underline">
                    Reset
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {PIECE_ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      updateBlock(selectedBlock.id, {accentColor: hex});
                    }}
                    aria-label={`Set piece accent ${hex}`}
                    className={`w-5 h-5 rounded-full border ${
                      selectedBlock.accentColor === hex
                        ? 'border-white scale-110 ring-1 ring-white'
                        : 'border-slate-600'
                    }`}
                    style={{backgroundColor: hex}}
                  />
                ))}
                <input
                  type="color"
                  value={selectedBlock.accentColor || activeTheme.neonEdge}
                  onChange={(e) =>
                    updateBlock(selectedBlock.id, {accentColor: e.target.value})
                  }
                  aria-label="Custom piece accent color"
                  className="w-6 h-5 rounded border border-slate-500 bg-transparent cursor-pointer p-0"
                />
              </div>
            </div>
          </div>
        )}

        {/* Map Colors / Theme Customizer Panel (Floating Top-Right so 3D course stays visible!) */}
        {showColorPanel && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className="absolute top-2 right-2 w-[245px] max-w-[calc(100%-16px)] max-h-[calc(100%-16px)] overflow-y-auto bg-slate-900/95 border border-pink-400/60 rounded-xl p-2.5 flex flex-col gap-2.5 z-20 pointer-events-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-pink-300">
                Map Colors &amp; Theme
              </span>
              <button
                type="button"
                onClick={() => setShowColorPanel(false)}
                className="px-2 py-0.5 rounded bg-slate-800 border border-slate-600 text-[10px] font-bold">
                Close
              </button>
            </div>

            {/* All 15 Built-In Level Cityscape & Skybox Themes */}
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                15 Level Cityscape Themes
              </span>
              <div className="max-h-48 overflow-y-auto pr-1 grid grid-cols-1 gap-1">
                {THEME_PRESETS.map((preset) => {
                  const isActive =
                    activeTheme.cityStyle === preset.theme.cityStyle &&
                    activeTheme.name === preset.theme.name;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyThemePreset(preset.theme)}
                      className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold flex items-center gap-2 text-left transition ${
                        isActive
                          ? 'bg-slate-800 border-white text-white shadow-sm'
                          : 'bg-slate-950/80 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}>
                      <span
                        className="w-4 h-4 rounded-full shrink-0 border border-white/50"
                        style={{
                          background: preset.theme.prismatic
                            ? 'conic-gradient(#00F0FF, #34D399, #FDE047, #FF2A85, #A855F7, #00F0FF)'
                            : `linear-gradient(135deg, ${preset.theme.skyGlow} 0%, ${preset.theme.neonEdge} 52%, ${preset.theme.fogColor} 100%)`,
                        }}
                      />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Individual Element Color Pickers */}
            <div className="flex flex-col gap-1.5 border-t border-slate-800 pt-2">
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                Custom Colors &amp; Fog
              </span>
              <ColorControlRow
                label="Primary Neon Edge"
                value={activeTheme.neonEdge}
                onChange={(hex) => updateTheme({name: 'Custom', neonEdge: hex})}
              />
              <ColorControlRow
                label="Secondary Accent"
                value={activeTheme.outerNeonEdge || '#FF2A85'}
                onChange={(hex) => updateTheme({name: 'Custom', outerNeonEdge: hex})}
              />
              <ColorControlRow
                label="Skybox / Fog Tint"
                value={activeTheme.fogColor}
                onChange={updateSkyAndFog}
              />
              <ColorControlRow
                label="Horizon Glow"
                value={activeTheme.skyGlow}
                onChange={(hex) => updateTheme({name: 'Custom', skyGlow: hex})}
              />
              <ColorControlRow
                label="Ramp Surface"
                value={activeTheme.rampSurface}
                onChange={(hex) => updateTheme({name: 'Custom', rampSurface: hex})}
              />
              <ColorControlRow
                label="Boost Pads"
                value={activeTheme.boostColor}
                onChange={(hex) => updateTheme({name: 'Custom', boostColor: hex})}
              />
              <ColorControlRow
                label="Checkpoints"
                value={activeTheme.checkpointColor}
                onChange={(hex) => updateTheme({name: 'Custom', checkpointColor: hex})}
              />
              <ColorControlRow
                label="Finish Portal"
                value={activeTheme.finishColor}
                onChange={(hex) => updateTheme({name: 'Custom', finishColor: hex})}
              />
              <ColorControlRow
                label="Teleporters"
                value={activeTheme.teleporterColor}
                onChange={(hex) => updateTheme({name: 'Custom', teleporterColor: hex})}
              />
            </div>

            <div className="text-[9px] text-slate-400 leading-tight border-t border-slate-800 pt-1.5">
              Cityscape theme, colors &amp; per-piece accents save automatically inside{' '}
              <strong className="text-cyan-300">LAM1:</strong> shareable map codes.
            </div>
          </div>
        )}

        {/* Hint pill (hidden when color panel is open on top-right) */}
        {!showColorPanel && (
          <div className="absolute top-2 right-2 bg-slate-900/75 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-slate-300 pointer-events-none">
            Drag: Orbit · Pinch/Scroll: Zoom · Tap: Select
          </div>
        )}

        {/* Verification / Edit Invalidation Toast */}
        {editorToast && (
          <div
            role="status"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-full bg-slate-900/95 border border-amber-400/70 text-amber-200 text-[11px] font-bold shadow-xl text-center max-w-[calc(100%-24px)]">
            {editorToast}
          </div>
        )}
      </div>

      {/* Bottom Block Palette Strip */}
      <div className="w-full bg-slate-900/95 border-t border-cyan-500/30 p-2 overflow-x-auto touch-auto whitespace-nowrap shrink-0 flex gap-1.5 z-20">
        {BLOCK_PALETTE.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => addBlock(item)}
            className={`px-3 min-h-[42px] rounded-xl border bg-slate-950/90 text-[11px] font-bold shrink-0 hover:bg-slate-800 ${item.color}`}>
            + {item.label}
          </button>
        ))}
      </div>

      {/* Share / Export Map Code Modal (Verified Maps Only) */}
      {shareModalMode === 'export' && isShareUnlocked && (
        <div
          data-playground-modal="true"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-emerald-400/70 rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-black text-emerald-300">Share Verified Map Code</h2>
              <button
                type="button"
                onClick={() => setShareModalMode(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold">
                Close
              </button>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-emerald-950/60 border border-emerald-500/50 px-3 py-2 text-xs">
              <span className="font-bold text-emerald-200">Official Author Time</span>
              <span className="font-mono font-black text-yellow-300">
                {formatRunTime(course.authorTime!)}
              </span>
            </div>
            <textarea
              value={shareText}
              readOnly
              rows={4}
              aria-label="Shareable verified map code"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 p-2.5 text-[11px] font-mono text-cyan-100 focus:outline-none focus:border-cyan-400"
            />
            <p className="text-[10px] text-slate-400">
              Your verified Author Time, theme, and custom piece accents are embedded directly in this code. Any edit in Map Maker re-locks sharing until re-verified.
            </p>
            <button
              type="button"
              onClick={handleCopyCode}
              className="w-full min-h-[44px] rounded-xl bg-cyan-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5">
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'COPIED!' : 'COPY VERIFIED MAP CODE'}
            </button>
          </div>
        </div>
      )}

      {/* Import Map Code Modal (Always Available) */}
      {shareModalMode === 'import' && (
        <div
          data-playground-modal="true"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-purple-400/70 rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-black text-purple-300">Import Map Code</h2>
              <button
                type="button"
                onClick={() => setShareModalMode(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold">
                Close
              </button>
            </div>
            <textarea
              value={shareText}
              onChange={(e) => setShareText(e.target.value)}
              rows={4}
              placeholder="Paste a LAM1:... (or SLIP1:...) map code here"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 p-2.5 text-[11px] font-mono text-cyan-100 focus:outline-none focus:border-purple-400"
            />
            {importError && (
              <div className="text-xs font-bold text-rose-400">{importError}</div>
            )}
            <button
              type="button"
              onClick={handleImportCode}
              className="w-full min-h-[44px] rounded-xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-black flex items-center justify-center gap-1.5">
              <RotateCw size={14} /> IMPORT MAP
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
