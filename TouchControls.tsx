// tslint:disable
/* eslint-disable */
import React, {useEffect, useRef, useState} from 'react';
import {RotateCcw, Sliders} from 'lucide-react';
import {getConfig} from './constants';
import type {ControlPositionConfig, HudLayoutConfig} from './types';

export interface TouchState {
  stickX: number; // raw -1..1
  stickY: number; // raw -1..1
  stickActive: boolean;
  lookDeltaX: number; // accumulated radians per frame
  lookDeltaY: number; // accumulated radians per frame
  held: Record<string, boolean>;
  taps: Record<string, number>;
  usingTouch: boolean;
}

const isCoarsePointer = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches ?? false);

export const createTouchState = (usingTouch = isCoarsePointer()): TouchState => ({
  stickX: 0,
  stickY: 0,
  stickActive: false,
  lookDeltaX: 0,
  lookDeltaY: 0,
  held: {},
  taps: {},
  usingTouch,
});

/** Analog shaping helpers */
export function shapeAxis(raw: number, deadZone = 0.08, expo = 1.35): number {
  const a = Math.abs(raw);
  if (a <= deadZone) return 0;
  return Math.sign(raw) * Math.pow(Math.min(1, (a - deadZone) / (1 - deadZone)), expo);
}

export function approach(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

/**
 * Input-following visibility hook:
 * - Shows touch controls on coarse pointers and whenever the user taps/drags with touch or pen.
 * - Immediately hides touch controls on any gameplay keyboard press, mouse click, mouse look move, or Pointer Lock.
 * - Defers modal clicks briefly so UI buttons never flicker underneath the cursor.
 */
export function useTouchMode(touch: React.MutableRefObject<TouchState>): boolean {
  const [showTouchControls, setShowTouchControls] = useState(isCoarsePointer);
  useEffect(() => {
    touch.current.usingTouch = isCoarsePointer();
    let deferredTouch: boolean | null = null;
    let flushTimer = 0;
    let lastTouchAt = 0;
    let lastMouseX: number | null = null;
    let lastMouseY: number | null = null;

    const clearDeferred = () => {
      deferredTouch = null;
      if (flushTimer) {
        window.clearTimeout(flushTimer);
        flushTimer = 0;
      }
    };
    const clearActiveTouches = () => {
      Object.assign(touch.current, {
        stickX: 0,
        stickY: 0,
        stickActive: false,
        lookDeltaX: 0,
        lookDeltaY: 0,
        held: {},
        taps: {},
      });
    };
    const switchToTouch = () => {
      lastTouchAt = Date.now();
      touch.current.usingTouch = true;
      setShowTouchControls(true);
    };
    const switchToKbm = () => {
      touch.current.usingTouch = false;
      clearActiveTouches();
      setShowTouchControls(false);
    };
    const isInsideModal = (target: EventTarget | null) =>
      Boolean(
        (target as Element | null)?.closest?.(
          '[data-playground-modal="true"], [data-overlay-container], dialog, [role="dialog"]',
        ),
      );

    const onPointerDown = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      if (isTouch) {
        lastTouchAt = Date.now();
      } else {
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        clearActiveTouches();
      }
      touch.current.usingTouch = isTouch;
      if (isInsideModal(e.target)) {
        if (flushTimer) {
          window.clearTimeout(flushTimer);
          flushTimer = 0;
        }
        deferredTouch = isTouch;
        return;
      }
      clearDeferred();
      setShowTouchControls(isTouch);
    };

    const onPointerMove = (e: PointerEvent) => {
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      if (isTouch) {
        lastTouchAt = Date.now();
        if (!isInsideModal(e.target) && !touch.current.usingTouch) {
          clearDeferred();
          switchToTouch();
        }
        return;
      }

      if (e.pointerType !== 'mouse') return;
      const pointerLocked =
        typeof document !== 'undefined' && document.pointerLockElement != null;
      const moveDelta = Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
      let cursorDelta = 0;
      if (lastMouseX !== null && lastMouseY !== null) {
        cursorDelta =
          Math.abs(e.clientX - lastMouseX) + Math.abs(e.clientY - lastMouseY);
      }
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;

      // Ignore emulated compatibility mouse events fired right after touch input
      if (!pointerLocked && Date.now() - lastTouchAt < 650) return;

      // Real mouse look/movement (locked or unlocked >= 4px or dragging with mouse button)
      if (
        (pointerLocked && moveDelta > 0) ||
        moveDelta >= 4 ||
        cursorDelta >= 4 ||
        e.buttons > 0
      ) {
        if (isInsideModal(e.target)) return;
        clearDeferred();
        if (touch.current.usingTouch) {
          switchToKbm();
        }
      }
    };

    const onPointerLockChange = () => {
      if (typeof document !== 'undefined' && document.pointerLockElement != null) {
        clearDeferred();
        switchToKbm();
      }
    };

    const flushNow = () => {
      if (deferredTouch === null) return;
      const next = deferredTouch;
      clearDeferred();
      if (!next) clearActiveTouches();
      setShowTouchControls(next);
    };
    const scheduleFallbackFlush = () => {
      if (deferredTouch === null) return;
      if (flushTimer) window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(flushNow, 120);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        el?.isContentEditable ||
        el?.closest?.('input, textarea, select')
      ) {
        return;
      }
      if (
        e.key === 'Unidentified' ||
        e.key.startsWith('AudioVolume') ||
        e.key.startsWith('Media')
      ) {
        return;
      }
      clearDeferred();
      switchToKbm();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('click', flushNow, false);
    window.addEventListener('pointerup', scheduleFallbackFlush, true);
    window.addEventListener('pointercancel', scheduleFallbackFlush, true);
    window.addEventListener('blur', flushNow);
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    return () => {
      clearDeferred();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('click', flushNow, false);
      window.removeEventListener('pointerup', scheduleFallbackFlush, true);
      window.removeEventListener('pointercancel', scheduleFallbackFlush, true);
      window.removeEventListener('blur', flushNow);
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
    };
  }, [touch]);
  return showTouchControls;
}

export function useTouchReset(
  touch: React.MutableRefObject<TouchState>,
  resetKey?: unknown,
  showTouchControls?: boolean,
  isGameMenuOpen?: boolean,
) {
  useEffect(() => {
    touch.current = createTouchState(touch.current.usingTouch);
  }, [touch, resetKey, isGameMenuOpen]);
  useEffect(() => {
    if (showTouchControls === false) {
      touch.current = createTouchState(touch.current.usingTouch);
    }
  }, [touch, showTouchControls]);
  useEffect(() => {
    const reset = () => {
      touch.current = createTouchState(touch.current.usingTouch);
    };
    const onVisibility = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [touch]);
}

export function FloatingStick({
  touch,
  radius = 56,
  axis = 'xy',
  interactive = true,
  className = '',
  style,
}: {
  touch: React.MutableRefObject<TouchState>;
  radius?: number;
  axis?: 'xy' | 'x';
  interactive?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const pointerId = useRef<number | null>(null);
  const origin = useRef({x: 0, y: 0});
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const centerStick = () => {
    Object.assign(touch.current, {stickX: 0, stickY: 0, stickActive: false});
    if (knobRef.current) knobRef.current.style.transform = 'translate(0px, 0px)';
  };
  useEffect(() => {
    if (!interactive) {
      pointerId.current = null;
      centerStick();
      if (baseRef.current) {
        Object.assign(baseRef.current.style, {left: '50%', top: '50%'});
      }
    }
  }, [interactive]);

  useEffect(
    () => () => {
      Object.assign(touch.current, {stickX: 0, stickY: 0, stickActive: false});
    },
    [touch],
  );

  const release = (e: React.PointerEvent) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    centerStick();
    if (baseRef.current) {
      Object.assign(baseRef.current.style, {left: '50%', top: '50%'});
    }
  };

  return (
    <div
      className={`touch-none select-none ${interactive ? 'pointer-events-auto' : 'pointer-events-none'} ${className}`}
      style={{WebkitTouchCallout: 'none', ...style}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        pointerId.current = e.pointerId;
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        origin.current = {x: e.clientX, y: e.clientY};
        const rect = e.currentTarget.getBoundingClientRect();
        const half = 56;
        if (baseRef.current) {
          const cx = Math.max(half, Math.min(Math.max(half, rect.width - half), e.clientX - rect.left));
          const cy = Math.max(half, Math.min(Math.max(half, rect.height - half), e.clientY - rect.top));
          baseRef.current.style.left = `${cx}px`;
          baseRef.current.style.top = `${cy}px`;
        }
        centerStick();
        touch.current.stickActive = true;
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerId.current) return;
        const dx = e.clientX - origin.current.x;
        const dy = axis === 'x' ? 0 : e.clientY - origin.current.y;
        const len = Math.hypot(dx, dy);
        const k = len > radius ? radius / len : 1;
        touch.current.stickX = (dx * k) / radius;
        touch.current.stickY = (dy * k) / radius;
        if (knobRef.current) {
          knobRef.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
        }
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}>
      <div
        ref={baseRef}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 border-cyan-300/70 bg-slate-950/45 shadow-[0_0_24px_rgba(34,211,238,0.22)]"
        style={{left: '50%', top: '50%'}}>
        <div
          ref={knobRef}
          className="absolute left-1/2 top-1/2 -ml-6 -mt-6 w-12 h-12 rounded-full bg-cyan-300/85 border-2 border-white/80 shadow-md"
        />
      </div>
    </div>
  );
}

const showPressed = (el: HTMLElement, pressed: boolean) => {
  el.style.transform = pressed ? 'scale(0.93)' : '';
  el.style.filter = pressed ? 'brightness(1.25)' : '';
};

export function HoldButton({
  touch,
  name,
  interactive = true,
  className = '',
  style,
  children,
}: {
  touch: React.MutableRefObject<TouchState>;
  name: string;
  interactive?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  const pointerId = useRef<number | null>(null);
  useEffect(() => {
    if (!interactive) {
      pointerId.current = null;
      touch.current.held[name] = false;
    }
  }, [interactive, touch, name]);
  useEffect(
    () => () => {
      touch.current.held[name] = false;
    },
    [touch, name],
  );
  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    touch.current.held[name] = false;
    showPressed(e.currentTarget, false);
  };
  return (
    <button
      type="button"
      tabIndex={interactive ? 0 : -1}
      className={`touch-none select-none ${interactive ? 'pointer-events-auto' : 'pointer-events-none'} ${className}`}
      style={{WebkitTouchCallout: 'none', ...style}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        pointerId.current = e.pointerId;
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        touch.current.held[name] = true;
        touch.current.taps[name] = (touch.current.taps[name] ?? 0) + 1;
        showPressed(e.currentTarget, true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}>
      {children}
    </button>
  );
}

export function TapButton({
  touch,
  name,
  interactive = true,
  className = '',
  style,
  onTap,
  children,
}: {
  touch: React.MutableRefObject<TouchState>;
  name: string;
  interactive?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onTap?: () => void;
  children?: React.ReactNode;
}) {
  const unpress = (e: React.PointerEvent<HTMLButtonElement>) => {
    showPressed(e.currentTarget, false);
  };
  return (
    <button
      type="button"
      tabIndex={interactive ? 0 : -1}
      className={`touch-none select-none ${interactive ? 'pointer-events-auto' : 'pointer-events-none'} ${className}`}
      style={{WebkitTouchCallout: 'none', ...style}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
        touch.current.taps[name] = (touch.current.taps[name] ?? 0) + 1;
        showPressed(e.currentTarget, true);
        onTap?.();
      }}
      onPointerUp={unpress}
      onPointerCancel={unpress}
      onLostPointerCapture={unpress}>
      {children}
    </button>
  );
}

/**
 * Full-half touch look zone that tracks its own independent pointerId so
 * holding Jump with the same thumb/hand never blocks simultaneous camera swiping!
 * Ignores mouse pointers so clicks on hybrid devices pass cleanly through for Pointer Lock.
 */
export function LookZone({
  touch,
  sensitivity,
  leftHanded,
  interactive = true,
}: {
  touch: React.MutableRefObject<TouchState>;
  sensitivity: number;
  leftHanded: boolean;
  interactive?: boolean;
}) {
  const pointerId = useRef<number | null>(null);
  const lastPos = useRef({x: 0, y: 0});
  const sensRef = useRef(sensitivity);
  sensRef.current = Math.max(0.1, Math.min(3.0, sensitivity));

  useEffect(() => {
    if (!interactive) pointerId.current = null;
  }, [interactive]);

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
  };

  return (
    <div
      aria-label="Camera Look Zone"
      className={`absolute top-14 bottom-0 w-1/2 touch-none select-none ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      } ${leftHanded ? 'left-0' : 'right-0'}`}
      style={{WebkitTouchCallout: 'none'}}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (!interactive || e.pointerType === 'mouse') return;
        if (pointerId.current !== null && pointerId.current !== e.pointerId) return;
        pointerId.current = e.pointerId;
        lastPos.current = {x: e.clientX, y: e.clientY};
        if (e.currentTarget.isConnected) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
        }
      }}
      onPointerMove={(e) => {
        if (!interactive || e.pointerType === 'mouse') return;
        if (e.pointerId !== pointerId.current) return;
        const dx = e.clientX - lastPos.current.x;
        const dy = e.clientY - lastPos.current.y;
        lastPos.current = {x: e.clientX, y: e.clientY};
        // Direct raw touch delta scaling (frame-rate independent, zero smoothing/lag)
        const sens = 0.0052 * sensRef.current;
        touch.current.lookDeltaX -= dx * sens;
        touch.current.lookDeltaY -= dy * sens;
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    />
  );
}

/** Complete customizable mobile overlay rendered outside <Game /> with smooth KBM/touch fade. */
export function SurfTouchControls({
  touchRef,
  layout,
  visible = true,
  onFullReset,
}: {
  touchRef: React.MutableRefObject<TouchState>;
  layout: HudLayoutConfig;
  visible?: boolean;
  onFullReset: () => void;
}) {
  const stickX = layout.leftHanded ? 100 - layout.joystick.xPct : layout.joystick.xPct;
  const jumpX = layout.leftHanded ? 100 - layout.jump.xPct : layout.jump.xPct;
  const resetX = layout.leftHanded ? 100 - layout.reset.xPct : layout.reset.xPct;

  return (
    <div
      aria-hidden={!visible}
      data-touch-controls-visible={visible ? 'true' : 'false'}
      className={`absolute inset-0 z-30 pointer-events-none overflow-hidden transition-all duration-200 ease-out ${
        visible ? 'opacity-100 scale-100' : 'opacity-0 scale-95 invisible'
      }`}>
      {/* Independent half-screen touch look zone */}
      <LookZone
        touch={touchRef}
        sensitivity={layout.touchSensitivity}
        leftHanded={layout.leftHanded}
        interactive={visible}
      />

      {/* Custom-positioned Floating Analog Joystick */}
      <FloatingStick
        touch={touchRef}
        radius={getConfig('stickRadiusPx')}
        axis="xy"
        interactive={visible}
        className="absolute w-36 h-36 -translate-x-1/2 -translate-y-1/2"
        style={{
          left: `clamp(72px, ${stickX}%, calc(100% - 72px))`,
          top: `clamp(110px, ${layout.joystick.yPct}%, calc(100% - 88px))`,
          opacity: layout.joystick.opacity,
          transform: `translate(-50%, -50%) scale(${layout.joystick.scale})`,
        }}
      />

      {/* Ergonomic Large Jump Hold Button (separate pointerId from LookZone!) */}
      <HoldButton
        touch={touchRef}
        name="jump"
        interactive={visible}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-20 h-20 min-w-[48px] min-h-[48px] rounded-full border-2 border-cyan-200 bg-cyan-500/55 text-white font-extrabold text-xs tracking-wider shadow-[0_0_24px_rgba(34,211,238,0.35)] flex flex-col items-center justify-center"
        style={{
          left: `clamp(64px, ${jumpX}%, calc(100% - 64px))`,
          top: `clamp(120px, ${layout.jump.yPct}%, calc(100% - 72px))`,
          opacity: layout.jump.opacity,
          transform: `translate(-50%, -50%) scale(${layout.jump.scale})`,
        }}>
        JUMP
      </HoldButton>

      {/* One-Tap Full Reset Button */}
      <TapButton
        touch={touchRef}
        name="reset"
        interactive={visible}
        onTap={onFullReset}
        className="absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 min-w-[48px] min-h-[48px] rounded-full border-2 border-amber-300 bg-amber-500/65 text-slate-950 font-black text-[10px] shadow-lg flex flex-col items-center justify-center gap-0.5"
        style={{
          left: `clamp(48px, ${resetX}%, calc(100% - 48px))`,
          top: `clamp(72px, ${layout.reset.yPct}%, calc(100% - 56px))`,
          opacity: layout.reset.opacity,
          transform: `translate(-50%, -50%) scale(${layout.reset.scale})`,
        }}>
        <RotateCcw size={16} />
        <span className="leading-none">RST</span>
      </TapButton>
    </div>
  );
}

// ============================================================================
// CUSTOM HUD LAYOUT EDITOR (Drag to reposition, adjust scale, opacity, mirror)
// ============================================================================

type EditableKey = 'joystick' | 'jump' | 'reset';

export function HudLayoutEditor({
  layout,
  onChange,
  onResetDefault,
  onClose,
}: {
  layout: HudLayoutConfig;
  onChange: (next: HudLayoutConfig) => void;
  onResetDefault: () => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<EditableKey>('joystick');
  const stageRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<{key: EditableKey; pointerId: number} | null>(null);

  const handleDragStart = (key: EditableKey, e: React.PointerEvent) => {
    e.stopPropagation();
    setSelected(key);
    draggingRef.current = {key, pointerId: e.pointerId};
    if (e.currentTarget.isConnected) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }
  };

  const handleDragMove = (e: React.PointerEvent) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    let xPct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const yPct = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    if (layout.leftHanded) xPct = 100 - xPct;
    const clampedX = Math.max(8, Math.min(92, xPct));
    const clampedY = Math.max(12, Math.min(90, yPct));
    onChange({
      ...layout,
      [drag.key]: {
        ...layout[drag.key],
        xPct: Math.round(clampedX),
        yPct: Math.round(clampedY),
      },
    });
  };

  const handleDragEnd = (e: React.PointerEvent) => {
    if (draggingRef.current?.pointerId === e.pointerId) {
      draggingRef.current = null;
    }
  };

  const selCfg: ControlPositionConfig = layout[selected];
  const displayX = (key: EditableKey) =>
    layout.leftHanded ? 100 - layout[key].xPct : layout[key].xPct;

  return (
    <div
      ref={stageRef}
      data-playground-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm select-none touch-none overflow-hidden">
      {/* Subtle grid guide */}
      <div
        className="absolute inset-0 pointer-events-none opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, #38bdf8 1px, transparent 1px), linear-gradient(to bottom, #38bdf8 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Top instruction header */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 bg-slate-900/95 border border-cyan-400/50 rounded-xl px-3 py-1.5">
          <Sliders size={16} className="text-cyan-300" />
          <span className="text-xs sm:text-sm font-bold text-white">
            Drag Controls to Reposition
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetDefault}
            className="min-h-[44px] px-3 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-slate-200 hover:bg-slate-700">
            Default
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-cyan-400 text-slate-950 text-xs font-black hover:bg-cyan-300">
            DONE
          </button>
        </div>
      </div>

      {/* Draggable preview: Joystick */}
      <div
        onPointerDown={(e) => handleDragStart('joystick', e)}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        className={`absolute -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 flex items-center justify-center cursor-move ${
          selected === 'joystick'
            ? 'border-yellow-300 bg-cyan-500/35 ring-4 ring-yellow-300/30'
            : 'border-cyan-300 bg-slate-900/60'
        }`}
        style={{
          left: `${displayX('joystick')}%`,
          top: `${layout.joystick.yPct}%`,
          opacity: layout.joystick.opacity,
          transform: `translate(-50%, -50%) scale(${layout.joystick.scale})`,
        }}>
        <span className="text-[10px] font-black text-white">STICK</span>
      </div>

      {/* Draggable preview: Jump */}
      <div
        onPointerDown={(e) => handleDragStart('jump', e)}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        className={`absolute -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border-2 flex items-center justify-center cursor-move ${
          selected === 'jump'
            ? 'border-yellow-300 bg-cyan-400/55 ring-4 ring-yellow-300/30'
            : 'border-cyan-200 bg-cyan-500/45'
        }`}
        style={{
          left: `${displayX('jump')}%`,
          top: `${layout.jump.yPct}%`,
          opacity: layout.jump.opacity,
          transform: `translate(-50%, -50%) scale(${layout.jump.scale})`,
        }}>
        <span className="text-xs font-black text-white">JUMP</span>
      </div>

      {/* Draggable preview: Reset */}
      <div
        onPointerDown={(e) => handleDragStart('reset', e)}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        className={`absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full border-2 flex items-center justify-center cursor-move ${
          selected === 'reset'
            ? 'border-yellow-300 bg-amber-400/80 ring-4 ring-yellow-300/30'
            : 'border-amber-300 bg-amber-500/65'
        }`}
        style={{
          left: `${displayX('reset')}%`,
          top: `${layout.reset.yPct}%`,
          opacity: layout.reset.opacity,
          transform: `translate(-50%, -50%) scale(${layout.reset.scale})`,
        }}>
        <span className="text-[10px] font-black text-slate-950">RST</span>
      </div>

      {/* Bottom Compact Tuning Bar */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-lg bg-slate-900/95 border border-slate-700 rounded-2xl p-3 flex flex-col gap-2 z-20">
        <div className="flex items-center gap-1.5">
          {(['joystick', 'jump', 'reset'] as EditableKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setSelected(k)}
              className={`flex-1 min-h-[38px] rounded-lg text-[11px] font-bold uppercase ${
                selected === k
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}>
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChange({...layout, leftHanded: !layout.leftHanded})}
            className={`px-2.5 min-h-[38px] rounded-lg text-[11px] font-bold border ${
              layout.leftHanded
                ? 'bg-purple-500/80 border-purple-300 text-white'
                : 'bg-slate-800 border-slate-600 text-slate-300'
            }`}>
            {layout.leftHanded ? 'L-Hand' : 'R-Hand'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 text-[10px] text-slate-300">
          <label className="flex flex-col gap-1">
            <span>Size: {selCfg.scale.toFixed(2)}x</span>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.05}
              value={selCfg.scale}
              onChange={(e) =>
                onChange({
                  ...layout,
                  [selected]: {...selCfg, scale: Number(e.target.value)},
                })
              }
              className="accent-cyan-400"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span>Opacity: {Math.round(selCfg.opacity * 100)}%</span>
            <input
              type="range"
              min={0.25}
              max={1}
              step={0.05}
              value={selCfg.opacity}
              onChange={(e) =>
                onChange({
                  ...layout,
                  [selected]: {...selCfg, opacity: Number(e.target.value)},
                })
              }
              className="accent-cyan-400"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span>Touch Sens: {layout.touchSensitivity.toFixed(2)}x</span>
            <input
              type="range"
              min={0.1}
              max={3.0}
              step={0.05}
              value={layout.touchSensitivity}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChange({...layout, touchSensitivity: v, sensitivity: v});
              }}
              className="accent-cyan-400"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
