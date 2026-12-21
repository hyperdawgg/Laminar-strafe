import React, {useEffect, useRef, useState} from 'react';
import {Check, X} from 'lucide-react';
import {
  assignKeybind,
  BIND_ACTIONS,
  countCustomKeybinds,
  formatBindLabel,
  isMouseBindCode,
  isWheelBindCode,
  mouseButtonToCode,
  wheelEventToCode,
  type BindAction,
  type KeybindMap,
} from '../keybinds';

interface KeybindsSectionProps {
  keybinds: KeybindMap;
  onChange: (next: KeybindMap) => void;
  onListeningChange: (listening: boolean) => void;
}

/** Collapsible PC keybind customizer with click-to-rebind and auto-swap conflicts. */
export function KeybindsSection({keybinds, onChange, onListeningChange}: KeybindsSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [listeningAction, setListeningAction] = useState<BindAction | null>(null);
  const [lastSwap, setLastSwap] = useState<string | null>(null);
  const listenRef = useRef<HTMLDivElement>(null);

  const customCount = countCustomKeybinds(keybinds);

  useEffect(() => {
    onListeningChange(listeningAction !== null);
    if (!listeningAction) return;
    const el = listenRef.current;

    const finish = () => {
      setListeningAction(null);
    };

    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!listeningAction) return;
      if (e.code === 'Escape') {
        finish();
        return;
      }
      const {next, swappedWith} = assignKeybind(keybinds, listeningAction, e.code);
      onChange(next);
      setLastSwap(
        swappedWith
          ? `${formatBindLabel(e.code)} swapped with ${BIND_ACTIONS.find((a) => a.id === swappedWith)?.label}`
          : null,
      );
      finish();
    };

    const onMouse = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!listeningAction) return;
      const code = mouseButtonToCode(e.button);
      if (!code) return;
      const {next, swappedWith} = assignKeybind(keybinds, listeningAction, code);
      onChange(next);
      setLastSwap(
        swappedWith
          ? `${formatBindLabel(code)} swapped with ${BIND_ACTIONS.find((a) => a.id === swappedWith)?.label}`
          : null,
      );
      finish();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!listeningAction) return;
      const code = wheelEventToCode(e.deltaY);
      if (!code) return;
      const {next, swappedWith} = assignKeybind(keybinds, listeningAction, code);
      onChange(next);
      setLastSwap(
        swappedWith
          ? `${formatBindLabel(code)} swapped with ${BIND_ACTIONS.find((a) => a.id === swappedWith)?.label}`
          : null,
      );
      finish();
    };

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onMouse, true);
    window.addEventListener('wheel', onWheel, {capture: true, passive: false});
    window.addEventListener('pointerdown', (e) => e.preventDefault(), {
      capture: true,
      once: true,
    });
    el?.scrollIntoView?.({block: 'nearest'});
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onMouse, true);
      window.removeEventListener('wheel', onWheel, true);
    };
  }, [listeningAction, keybinds, onChange, onListeningChange]);

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/60">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full min-h-[38px] px-3 flex items-center justify-between text-[11px] font-bold text-slate-300">
        <span>
          PC Keybinds
          {customCount > 0 && (
            <span className="ml-2 text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-black">
              {customCount} CUSTOM
            </span>
          )}
        </span>
        <span className="text-cyan-300">{expanded ? <X size={14} /> : <Check size={14} />}</span>
      </button>
      {expanded && (
        <div className="px-3 pb-3 flex flex-col gap-1" ref={listenRef}>
          {lastSwap && (
            <div className="text-[10px] text-amber-300 bg-amber-500/10 rounded px-2 py-1">
              {lastSwap}
            </div>
          )}
          {BIND_ACTIONS.map((meta) => {
            const isListening = listeningAction === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => setListeningAction(isListening ? null : meta.id)}
                className={`w-full min-h-[34px] px-2 rounded-lg border flex items-center justify-between gap-2 text-[11px] ${
                  isListening
                    ? 'bg-cyan-500/20 border-cyan-300 text-cyan-100 animate-pulse'
                    : 'bg-slate-800/70 border-slate-700 text-slate-200'
                }`}>
                <span className="text-left">
                  {meta.label}
                  {meta.note && (
                    <span className="block text-[9px] text-slate-500">{meta.note}</span>
                  )}
                </span>
                <span className="font-mono font-black text-cyan-200 whitespace-nowrap">
                  {isListening ? 'PRESS ANY KEY…' : formatBindLabel(keybinds[meta.id])}
                </span>
              </button>
            );
          })}
          <div className="text-[9px] text-slate-500 mt-1">
            Mouse and wheel binds are supported. Escape cancels.
            {isMouseBindCode(keybinds.jump) || isWheelBindCode(keybinds.jump)
              ? ' Jump accepts mouse/wheel.'
              : ''}
          </div>
        </div>
      )}
    </div>
  );
}
