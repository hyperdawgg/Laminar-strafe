// tslint:disable
/* eslint-disable */

/** Rebindable PC keyboard/mouse actions in Laminar Strafe. */
export type BindAction =
  | 'forward'
  | 'left'
  | 'backward'
  | 'right'
  | 'jump'
  | 'reset'
  | 'respawn'
  | 'toggleCamera'
  | 'pause';

/** Mapping from action ID to normalized bind code (KeyboardEvent.code, Mouse*, or Wheel*). */
export type KeybindMap = Record<BindAction, string>;

export interface BindActionMeta {
  id: BindAction;
  label: string;
  note?: string;
}

export const BIND_ACTIONS: readonly BindActionMeta[] = [
  {id: 'forward', label: 'Move Forward'},
  {id: 'left', label: 'Move Left'},
  {id: 'backward', label: 'Move Backward'},
  {id: 'right', label: 'Move Right'},
  {id: 'jump', label: 'Jump / Bhop', note: 'Supports Wheel'},
  {id: 'reset', label: 'Full Reset'},
  {id: 'respawn', label: 'Respawn at Checkpoint'},
  {id: 'toggleCamera', label: 'Toggle Camera (1P / 3P)'},
  {id: 'pause', label: 'Pause / Settings Menu', note: 'Esc always works'},
];

export const DEFAULT_KEYBINDS: KeybindMap = {
  forward: 'KeyW',
  left: 'KeyA',
  backward: 'KeyS',
  right: 'KeyD',
  jump: 'Space',
  reset: 'KeyR',
  respawn: 'KeyC',
  toggleCamera: 'KeyV',
  pause: 'KeyP',
};

const STORAGE_KEY = 'laminar_keybinds_v1';

const SPECIAL_LABELS: Record<string, string> = {
  Space: 'Space',
  Escape: 'Esc',
  Enter: 'Enter',
  NumpadEnter: 'Num Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  ArrowUp: 'Up Arrow',
  ArrowDown: 'Down Arrow',
  ArrowLeft: 'Left Arrow',
  ArrowRight: 'Right Arrow',
  ShiftLeft: 'L-Shift',
  ShiftRight: 'R-Shift',
  ControlLeft: 'L-Ctrl',
  ControlRight: 'R-Ctrl',
  AltLeft: 'L-Alt',
  AltRight: 'R-Alt',
  CapsLock: 'CapsLock',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  MouseLeft: 'Left Click',
  MouseRight: 'Right Click',
  MouseMiddle: 'Middle Click',
  Mouse4: 'Mouse 4',
  Mouse5: 'Mouse 5',
  WheelUp: 'Wheel Up',
  WheelDown: 'Wheel Down',
};

const SHORT_LABELS: Record<string, string> = {
  MouseLeft: 'LMB',
  MouseRight: 'RMB',
  MouseMiddle: 'MMB',
  Mouse4: 'M4',
  Mouse5: 'M5',
  WheelUp: 'Whl↑',
  WheelDown: 'Whl↓',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  ShiftLeft: 'LShift',
  ShiftRight: 'RShift',
  ControlLeft: 'LCtrl',
  ControlRight: 'RCtrl',
};

/** Formats a bind code into a clean human-readable label for the Settings UI. */
export function formatBindLabel(code: string): string {
  if (!code) return 'Unbound';
  if (SPECIAL_LABELS[code]) return SPECIAL_LABELS[code];
  if (code.startsWith('Key') && code.length === 4) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code;
}

/** Compact label suitable for the subtle desktop control hint bar. */
export function formatBindShort(code: string): string {
  if (!code) return '—';
  if (SHORT_LABELS[code]) return SHORT_LABELS[code];
  return formatBindLabel(code);
}

/** Maps a MouseEvent.button index (0..4) to a normalized bind code. */
export function mouseButtonToCode(button: number): string | null {
  switch (button) {
    case 0:
      return 'MouseLeft';
    case 1:
      return 'MouseMiddle';
    case 2:
      return 'MouseRight';
    case 3:
      return 'Mouse4';
    case 4:
      return 'Mouse5';
    default:
      return null;
  }
}

/** Maps a WheelEvent deltaY to a normalized bind code. */
export function wheelEventToCode(deltaY: number): string | null {
  if (deltaY < 0) return 'WheelUp';
  if (deltaY > 0) return 'WheelDown';
  return null;
}

export function isMouseBindCode(code: string): boolean {
  return code.startsWith('Mouse');
}

export function isWheelBindCode(code: string): boolean {
  return code === 'WheelUp' || code === 'WheelDown';
}

export function loadKeybinds(): KeybindMap {
  if (typeof window === 'undefined') return {...DEFAULT_KEYBINDS};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_KEYBINDS};
    const parsed = JSON.parse(raw) as Partial<Record<BindAction, unknown>>;
    const merged: KeybindMap = {...DEFAULT_KEYBINDS};
    for (const meta of BIND_ACTIONS) {
      const val = parsed[meta.id];
      if (typeof val === 'string' && val.length <= 32) {
        merged[meta.id] = val;
      }
    }
    return merged;
  } catch {
    return {...DEFAULT_KEYBINDS};
  }
}

export function saveKeybinds(map: KeybindMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or sandbox restrictions gracefully.
  }
}

export function countCustomKeybinds(map: KeybindMap): number {
  let count = 0;
  for (const meta of BIND_ACTIONS) {
    if (map[meta.id] !== DEFAULT_KEYBINDS[meta.id]) count++;
  }
  return count;
}

/**
 * Applies a new bind to `targetAction`. If another action already uses `newCode`,
 * swaps the two binds automatically so no key is accidentally lost.
 */
export function assignKeybind(
  current: KeybindMap,
  targetAction: BindAction,
  newCode: string,
): {
  next: KeybindMap;
  swappedWith: BindAction | null;
  unchanged: boolean;
} {
  if (!newCode || current[targetAction] === newCode) {
    return {next: current, swappedWith: null, unchanged: true};
  }
  const previousCode = current[targetAction];
  const next: KeybindMap = {...current};
  let swappedWith: BindAction | null = null;

  for (const meta of BIND_ACTIONS) {
    if (meta.id !== targetAction && current[meta.id] === newCode) {
      swappedWith = meta.id;
      next[meta.id] = previousCode || '';
      break;
    }
  }
  next[targetAction] = newCode;
  return {next, swappedWith, unchanged: false};
}
