import React from 'react';

export type OverlayTone = 'neutral' | 'victory' | 'danger' | 'info';

export interface OverlayProps {
  children: React.ReactNode;
  tone?: OverlayTone;
  zIndex?: number;
  backdropClassName?: string;
  className?: string;
  onClose?: () => void;
}

export function Overlay({
  children,
  tone = 'neutral',
  zIndex = 50,
  backdropClassName,
  className,
}: OverlayProps) {
  const toneRing =
    tone === 'victory'
      ? 'border-emerald-400/70'
      : tone === 'danger'
        ? 'border-rose-400/70'
        : tone === 'info'
          ? 'border-cyan-400/70'
          : 'border-cyan-500/40';
  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/75 p-3 ${backdropClassName ?? ''}`}
      style={{zIndex}}>
      <div
        className={`w-full flex flex-col items-center rounded-2xl border ${toneRing} ${className ?? ''}`}>
        {children}
      </div>
    </div>
  );
}

export function MenuOverlay({
  children,
  tone = 'neutral',
  zIndex = 50,
  backdropClassName,
}: OverlayProps) {
  return (
    <Overlay tone={tone} zIndex={zIndex} backdropClassName={backdropClassName}>
      {children}
    </Overlay>
  );
}
