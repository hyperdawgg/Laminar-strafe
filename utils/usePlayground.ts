// Minimal Playground host bridge: postMessage RPC + lifecycle events.
// Degrades gracefully to a no-op when not embedded in the Playground shell.

export interface BaseGameState {
  status: string;
  score: number;
  level: number;
}

export interface NumberConfigEntry {
  value: number;
  type: 'number';
  label: string;
  group?: string;
  min?: number;
  max?: number;
  step?: number;
}
export interface BooleanConfigEntry {
  value: boolean;
  type: 'boolean';
  label: string;
  group?: string;
}
export interface StringConfigEntry {
  value: string;
  type: 'string';
  label: string;
  group?: string;
}
export interface ColorConfigEntry {
  value: string;
  type: 'color';
  label: string;
  group?: string;
}
export interface SelectConfigEntry {
  value: string;
  type: 'select';
  label: string;
  group?: string;
  options: string[];
}
export interface Vector2ConfigEntry {
  value: {x: number; y: number};
  type: 'vector2';
  label: string;
  group?: string;
}

export type ConfigEntry =
  | NumberConfigEntry
  | BooleanConfigEntry
  | StringConfigEntry
  | ColorConfigEntry
  | SelectConfigEntry
  | Vector2ConfigEntry;

export type ConfigValues = Record<string, unknown>;
export type GameConfig = Record<string, ConfigEntry>;

export interface HostPlaygroundBootState {
  level?: number;
  score?: number;
  persistenceEnabled?: boolean;
  autoStart?: boolean;
  locale?: string;
}

export interface PlaygroundBootState {
  isReady: boolean;
  locale: string;
  boot: HostPlaygroundBootState;
}

export interface PlaygroundResumeState {
  initialLevel: number;
  initialScore: number;
  persistenceEnabled: boolean;
  autoStartPending: boolean;
}

export interface PlaygroundSdk {
  startGame(): void;
  endGame(score?: number): void;
  saveState(state: unknown): void;
  postEvent(type: string, value?: unknown): void;
}

type RpcHandler = (payload: unknown) => Promise<unknown> | unknown;
const rpcHandlers = new Map<string, RpcHandler>();
const pendingRpcs = new Map<
  string,
  {resolve: (v: unknown) => void; reject: (e: unknown) => void}
>();

let rpcListenerAttached = false;

function attachRpcListener(): void {
  if (rpcListenerAttached || typeof window === 'undefined') return;
  rpcListenerAttached = true;
  window.addEventListener('message', (e: MessageEvent) => {
    const data = e.data as
      | {type?: string; id?: string; result?: unknown; error?: unknown}
      | undefined;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'PLAYGROUND_RPC_RESULT' && data.id && pendingRpcs.has(data.id)) {
      const p = pendingRpcs.get(data.id)!;
      pendingRpcs.delete(data.id);
      if (data.error !== undefined) p.reject(data.error);
      else p.resolve(data.result);
    } else if (data.type === 'PLAYGROUND_RPC_CALL' && data.id) {
      const handler = rpcHandlers.get(String((data as {method?: string}).method ?? ''));
      if (!handler) return;
      Promise.resolve(handler((data as {payload?: unknown}).payload))
        .then((result) => {
          e.source?.postMessage(
            {type: 'PLAYGROUND_RPC_RESULT', id: data.id, result},
            '*' as unknown as WindowPostMessageOptions,
          );
        })
        .catch((err) => {
          e.source?.postMessage(
            {type: 'PLAYGROUND_RPC_RESULT', id: data.id, error: String(err)},
            '*' as unknown as WindowPostMessageOptions,
          );
        });
    }
  });
}

function postToParent(msg: unknown): void {
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage(msg, '*');
    }
  } catch {
    // ignore
  }
}

export function usePlayground(): {sdk: PlaygroundSdk | null; isReady: boolean} {
  attachRpcListener();
  const sdk: PlaygroundSdk = {
    startGame() {
      postToParent({type: 'PLAYGROUND_GAME_START'});
    },
    endGame(score = 0) {
      postToParent({type: 'PLAYGROUND_GAME_END', score});
    },
    saveState(state: unknown) {
      postToParent({type: 'PLAYGROUND_SAVE_STATE', state});
    },
    postEvent(type: string, value?: unknown) {
      postToParent({type, value});
    },
  };
  return {sdk, isReady: true};
}

export function useRpc<P, R>(
  method: string,
  handler?: (payload: P) => Promise<R> | R,
): [(payload: P) => Promise<R>] {
  attachRpcListener();
  const key = method;
  const wrapped = (payload: P): Promise<R> => {
    if (handler) {
      return Promise.resolve(handler(payload));
    }
    const id = `${method}-${Math.random().toString(36).slice(2)}`;
    return new Promise<R>((resolve, reject) => {
      pendingRpcs.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      postToParent({type: 'PLAYGROUND_RPC_CALL', id, method, payload});
      window.setTimeout(() => {
        if (pendingRpcs.has(id)) {
          pendingRpcs.delete(id);
          reject(new Error(`RPC timeout: ${method}`));
        }
      }, 8000);
    });
  };
  if (handler) rpcHandlers.set(key, handler as RpcHandler);
  return [wrapped];
}

export interface UsePlaygroundResumeOptions {
  isReady: boolean;
  onAutoStart?: () => void;
}

export function usePlaygroundResume(opts: UsePlaygroundResumeOptions): PlaygroundResumeState {
  attachRpcListener();
  // Host-provided save state arrives via query params when present; default fresh run.
  let initialLevel = 1;
  let autoStartPending = false;
  try {
    const params = new URLSearchParams(window.location.search);
    const lvl = Number(params.get('level'));
    if (Number.isFinite(lvl) && lvl >= 1) initialLevel = lvl;
    autoStartPending = params.has('autoplay');
  } catch {
    // ignore
  }
  void opts;
  return {
    initialLevel,
    initialScore: 0,
    persistenceEnabled: false,
    autoStartPending,
  };
}

export function usePlaygroundGameLifecycle(
  gameState: BaseGameState,
  sdk: PlaygroundSdk | null,
): void {
  if (sdk && typeof sdk === 'object') {
    sdk.postEvent('PLAYGROUND_STATE', gameState.status);
  }
}

export function getPlaygroundBootState(): PlaygroundBootState {
  return {isReady: true, locale: getPlaygroundLocale(), boot: {}};
}

export function getPlaygroundLocale(): string {
  try {
    return navigator.language || 'en-US';
  } catch {
    return 'en-US';
  }
}

export function syncDocumentLocaleDirection(): 'ltr' | 'rtl' {
  try {
    const rtl = /^ar|^he|^fa|^ur/.test(getPlaygroundLocale());
    const dir = rtl ? 'rtl' : 'ltr';
    if (typeof document !== 'undefined') document.documentElement.dir = dir;
    return dir;
  } catch {
    return 'ltr';
  }
}
