import {useEffect, useRef, type MutableRefObject} from 'react';
import * as THREE from 'three';

export const MAX_PIXEL_RATIO = 2;

/** Returns a safe device pixel ratio clamped for performance. */
export function getCappedPixelRatio(): number {
  try {
    if (typeof window === 'undefined') return 1;
    return Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
  } catch {
    return 1;
  }
}

interface WebGLContextRecoveryProps {
  contextLostRef: MutableRefObject<boolean>;
  onContextLost: () => void;
  onContextRestored: () => void;
  toneMapping?: THREE.ToneMapping;
  toneMappingExposure?: number;
  shadows?: boolean;
}

/** Mounts webglcontextlost/restored listeners on the renderer's canvas. */
export function WebGLContextRecovery({
  contextLostRef,
  onContextLost,
  onContextRestored,
}: WebGLContextRecoveryProps) {
  const {gl} = useThreeRaw();
  const callbacksRef = useRef({onContextLost, onContextRestored});
  callbacksRef.current = {onContextLost, onContextRestored};

  useEffect(() => {
    const canvas = gl?.domElement;
    if (!canvas) return;
    const lost = (e: Event) => {
      e.preventDefault();
      contextLostRef.current = true;
      callbacksRef.current.onContextLost();
    };
    const restored = () => {
      contextLostRef.current = false;
      callbacksRef.current.onContextRestored();
    };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
    };
  }, [gl, contextLostRef]);

  return null;
}

// Local indirection avoids a hard import cycle with @react-three/fiber typing.
import {useThree} from '@react-three/fiber';
function useThreeRaw() {
  return useThree();
}
