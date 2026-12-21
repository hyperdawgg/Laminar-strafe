import {useEffect, useRef, type MutableRefObject, type RefObject} from 'react';
import {
  type BindAction,
  DEFAULT_KEYBINDS,
  type KeybindMap,
  mouseButtonToCode,
  wheelEventToCode,
} from './keybinds';

/** Actions that can be triggered by the user. */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'confirm'
  | 'cancel'
  | 'tap';

/** Represents the state of the pointer (mouse/touch). */
export interface PointerState {
  /** Pointer position in NDC (-1..1) for raycasting. */
  nx: number;
  ny: number;
  /** Pointer position in client pixels (relative to container). */
  clientX: number;
  clientY: number;
  down: boolean;
}

/** Snapshot of the input state at a given frame. */
export interface InputSnapshot {
  actions: Record<InputAction, boolean>;
  pointer: PointerState;
  /** Normalized analog movement vector (-1..1 on x and y; +y is down/backward). */
  analogMove?: {x: number; y: number};
  /** Monotonic pulse counter incremented on every scroll-wheel Jump / Bhop notch. */
  jumpPulseCount?: number;
}

const ARROW_FALLBACK_CODES = new Map<string, InputAction>([
  ['ArrowLeft', 'left'],
  ['ArrowRight', 'right'],
  ['ArrowUp', 'up'],
  ['ArrowDown', 'down'],
]);

const SCROLL_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  ' ',
]);

const SCROLL_CODES = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
]);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

function isUiModalOrControl(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      '[data-playground-modal="true"], [data-overlay-container], dialog, [role="dialog"], button, input, textarea, select, header',
    ),
  );
}

function isVisibleElement(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = window.getComputedStyle(el);
  return (
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    !el.closest('[inert]')
  );
}

function shouldPreventScroll(event: KeyboardEvent): boolean {
  if (!SCROLL_KEYS.has(event.key) && !SCROLL_CODES.has(event.code)) {
    return false;
  }
  const active = document.activeElement;
  const isUiControlFocused =
    active instanceof HTMLElement &&
    active.matches(
      'button:not([disabled]), [data-tv-focusable], input, select, textarea',
    );
  if (isUiControlFocused) return false;
  return !Array.from(
    document.querySelectorAll<HTMLElement>(
      '[data-overlay-container], [data-tv-scope]',
    ),
  ).some(isVisibleElement);
}

function bindActionToInputAction(bind: BindAction): InputAction | null {
  switch (bind) {
    case 'forward':
      return 'up';
    case 'backward':
      return 'down';
    case 'left':
      return 'left';
    case 'right':
      return 'right';
    case 'jump':
      return 'confirm';
    default:
      return null;
  }
}

function buildCodeLookup(keybinds: KeybindMap): {
  moveMap: Map<string, InputAction>;
  allBoundCodes: Set<string>;
  instantMap: Map<string, BindAction>;
} {
  const moveMap = new Map<string, InputAction>();
  const allBoundCodes = new Set<string>();
  const instantMap = new Map<string, BindAction>();

  const entries: Array<[BindAction, string]> = [
    ['forward', keybinds.forward],
    ['left', keybinds.left],
    ['backward', keybinds.backward],
    ['right', keybinds.right],
    ['jump', keybinds.jump],
    ['reset', keybinds.reset],
    ['respawn', keybinds.respawn],
    ['toggleCamera', keybinds.toggleCamera],
    ['pause', keybinds.pause],
  ];

  for (const [bindAction, code] of entries) {
    if (!code) continue;
    allBoundCodes.add(code);
    const inputAct = bindActionToInputAction(bindAction);
    if (inputAct) {
      moveMap.set(code, inputAct);
    } else {
      instantMap.set(code, bindAction);
    }
  }

  // Keep Arrow keys working as fallback movement keys ONLY if not explicitly rebound
  for (const [arrowCode, dir] of ARROW_FALLBACK_CODES.entries()) {
    if (!allBoundCodes.has(arrowCode)) {
      moveMap.set(arrowCode, dir);
    }
  }

  // Escape always maps to cancel fallback so players never get stuck
  if (!allBoundCodes.has('Escape')) {
    moveMap.set('Escape', 'cancel');
  }

  return {moveMap, allBoundCodes, instantMap};
}

function createEmptyActions(): Record<InputAction, boolean> {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    confirm: false,
    cancel: false,
    tap: false,
  };
}

/** Creates a fresh, zeroed InputSnapshot for 3D games and mobile overlays. */
export function createInitialInputSnapshot(): InputSnapshot {
  return {
    actions: createEmptyActions(),
    pointer: {nx: 0, ny: 0, clientX: 0, clientY: 0, down: false},
    analogMove: {x: 0, y: 0},
    jumpPulseCount: 0,
  };
}

/**
 * Converts a pointer event on the renderer container to NDC coordinates (-1..1).
 * These can be passed directly to raycastGround() or Raycaster.setFromCamera().
 */
function getPointerNDC(
  event: PointerEvent,
  container: HTMLElement,
): {nx: number; ny: number; clientX: number; clientY: number} {
  const rect = container.getBoundingClientRect();
  const width = rect.width || 1;
  const height = rect.height || 1;
  const clientX = event.clientX - rect.left;
  const clientY = event.clientY - rect.top;
  const nx = (clientX / width) * 2 - 1;
  const ny = -(clientY / height) * 2 + 1;
  return {nx, ny, clientX, clientY};
}

/**
 * Unified input hook for 3D games.
 *
 * pointer.nx / pointer.ny are in NDC (-1..1) — ready for raycasting.
 * Keyboard, custom mouse buttons, scroll-wheel jump/bhop pulses, and multi-touch
 * pointer inputs are handled in one place.
 */
export function useInput(
  containerRef: RefObject<HTMLDivElement>,
  options: {
    enabled?: boolean;
    externalInputRef?: MutableRefObject<InputSnapshot>;
    keybinds?: KeybindMap;
    activeGameplay?: boolean;
    onInstantAction?: (action: BindAction) => void;
  } = {},
): MutableRefObject<InputSnapshot> {
  const {
    enabled = true,
    externalInputRef,
    keybinds = DEFAULT_KEYBINDS,
    activeGameplay = true,
    onInstantAction,
  } = options;
  const internalInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const inputRef = externalInputRef ?? internalInputRef;

  const lookupRef = useRef(buildCodeLookup(keybinds));
  lookupRef.current = buildCodeLookup(keybinds);
  const activeGameplayRef = useRef(activeGameplay);
  activeGameplayRef.current = activeGameplay;
  const onInstantRef = useRef(onInstantAction);
  onInstantRef.current = onInstantAction;

  // Release any held actions immediately when keybinds change
  useEffect(() => {
    inputRef.current.actions = createEmptyActions();
  }, [keybinds, inputRef]);

  useEffect(() => {
    if (!enabled) {
      Object.assign(inputRef.current, createInitialInputSnapshot());
      return;
    }

    const activePointers = new Map<
      number,
      {nx: number; ny: number; clientX: number; clientY: number}
    >();

    const heldKeysByAction = new Map<InputAction, Set<string>>();

    const pressAction = (action: InputAction, codeId: string) => {
      let held = heldKeysByAction.get(action);
      if (!held) {
        held = new Set<string>();
        heldKeysByAction.set(action, held);
      }
      held.add(codeId);
      inputRef.current.actions[action] = true;
    };

    const releaseAction = (action: InputAction, codeId: string) => {
      const held = heldKeysByAction.get(action);
      if (!held || !held.delete(codeId) || held.size > 0) return;
      inputRef.current.actions[action] = false;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (!event.code) return;
      const action = lookupRef.current.moveMap.get(event.code);
      if (!action) return;
      if (shouldPreventScroll(event)) {
        event.preventDefault();
      }
      pressAction(action, event.code);
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (!event.code) return;
      const action = lookupRef.current.moveMap.get(event.code);
      if (!action) return;
      releaseAction(action, event.code);
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (!activeGameplayRef.current) return;
      const locked = typeof document !== 'undefined' && document.pointerLockElement != null;
      if (!locked && isUiModalOrControl(event.target)) return;
      const code = mouseButtonToCode(event.button);
      if (!code) return;
      const {moveMap, instantMap} = lookupRef.current;
      const moveAction = moveMap.get(code);
      if (moveAction) {
        if (event.button === 1 || event.button === 2 || event.button >= 3) {
          event.preventDefault();
        }
        pressAction(moveAction, code);
        return;
      }
      const instant = instantMap.get(code);
      if (instant) {
        event.preventDefault();
        onInstantRef.current?.(instant);
      }
    };

    const handleMouseUp = (event: MouseEvent) => {
      const code = mouseButtonToCode(event.button);
      if (!code) return;
      const moveAction = lookupRef.current.moveMap.get(code);
      if (moveAction) {
        releaseAction(moveAction, code);
      }
    };

    const handleContextMenu = (event: MouseEvent) => {
      if (!activeGameplayRef.current) return;
      const locked = typeof document !== 'undefined' && document.pointerLockElement != null;
      if (!locked && isUiModalOrControl(event.target)) return;
      if (lookupRef.current.allBoundCodes.has('MouseRight')) {
        event.preventDefault();
      }
    };

    const handleWheel = (event: WheelEvent) => {
      if (!activeGameplayRef.current) return;
      const locked = typeof document !== 'undefined' && document.pointerLockElement != null;
      if (!locked && isUiModalOrControl(event.target)) return;
      const code = wheelEventToCode(event.deltaY);
      if (!code) return;
      const {moveMap, instantMap} = lookupRef.current;
      const moveAction = moveMap.get(code);
      if (moveAction === 'confirm') {
        // Classic CS:GO/surf scroll-wheel bhop: fire a fresh jump rising edge per notch!
        event.preventDefault();
        inputRef.current.jumpPulseCount = (inputRef.current.jumpPulseCount ?? 0) + 1;
        return;
      }
      const instant = instantMap.get(code);
      if (instant) {
        event.preventDefault();
        onInstantRef.current?.(instant);
      }
    };

    const container = containerRef.current;
    const handlePointerDown = (event: PointerEvent) => {
      if (!container) return;
      const pos = getPointerNDC(event, container);
      activePointers.set(event.pointerId, pos);
      inputRef.current.pointer = {...pos, down: true};
      inputRef.current.actions.tap = true;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!container) return;
      const pos = getPointerNDC(event, container);
      if (activePointers.has(event.pointerId)) {
        activePointers.set(event.pointerId, pos);
      }
      inputRef.current.pointer = {...pos, down: activePointers.size > 0};
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!container) return;
      activePointers.delete(event.pointerId);
      inputRef.current.actions.tap = false;
      if (activePointers.size > 0) {
        const latestPos = Array.from(activePointers.values()).pop();
        if (latestPos) {
          inputRef.current.pointer = {...latestPos, down: true};
        }
      } else {
        const pos = getPointerNDC(event, container);
        inputRef.current.pointer = {...pos, down: false};
      }
    };

    const handleBlur = () => {
      heldKeysByAction.clear();
      activePointers.clear();
      Object.assign(inputRef.current, createInitialInputSnapshot());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('wheel', handleWheel, {passive: false});
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (container) {
      container.addEventListener('pointerdown', handlePointerDown);
      container.addEventListener('pointermove', handlePointerMove);
      container.addEventListener('pointerup', handlePointerUp);
      container.addEventListener('pointercancel', handlePointerUp);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);

      if (container) {
        container.removeEventListener('pointerdown', handlePointerDown);
        container.removeEventListener('pointermove', handlePointerMove);
        container.removeEventListener('pointerup', handlePointerUp);
        container.removeEventListener('pointercancel', handlePointerUp);
      }
    };
  }, [containerRef, enabled, inputRef]);

  return inputRef;
}
