import {MusicTrack} from './utils/helper';

/** Bespoke visual theme tokens for Laminar. */
export const THEME = {
  bgDeep: '#14092A',
  fogColor: '#23103D',
  skyZenith: '#14092A',
  skyHorizon: '#3B185F',
  skyGlow: '#FF2A85',
  primary: '#00F0FF',
  secondary: '#FF2A85',
  accent: '#00F0FF',
  emerald: '#10b981',
  surfaceDark: '#111420',
  rampBase: '#111420',
  rampEdge: '#00F0FF',
  fontFamily: "'Space Grotesk', 'Inter', system-ui, sans-serif",
  monoFont: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
} as const;

/** Game configuration schema. */
export const CONFIG = {
  // --- Game ---
  title: {
    value: 'Laminar',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // --- Camera ---
  fov: {
    value: 74,
    type: 'number',
    label: 'Base Field of View',
    group: 'Camera',
    min: 60,
    max: 110,
    step: 1,
  },
  maxFovBoost: {
    value: 20,
    type: 'number',
    label: 'Max Speed FOV Boost',
    group: 'Camera',
    min: 0,
    max: 40,
    step: 2,
  },
  cameraX: {
    value: 0,
    type: 'number',
    label: 'Camera X',
    group: 'Camera',
  },
  cameraY: {
    value: 6,
    type: 'number',
    label: 'Camera Y',
    group: 'Camera',
  },
  cameraZ: {
    value: 14,
    type: 'number',
    label: 'Camera Z',
    group: 'Camera',
  },

  // --- Visuals ---
  backgroundColor: {
    value: '#23103D',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#00F0FF',
    type: 'color',
    label: 'Primary Neon Color',
    group: 'THEME',
  },
  fontFamily: {
    value: 'Space Grotesk',
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },
  ambientColor: {
    value: '#d8b4fe',
    type: 'color',
    label: 'Ambient Light Color',
    group: 'Visuals',
  },
  ambientIntensity: {
    value: 1.6,
    type: 'number',
    label: 'Ambient Intensity',
    group: 'Visuals',
    min: 0.5,
    max: 4,
    step: 0.1,
  },
  sunColor: {
    value: '#f5e8ff',
    type: 'color',
    label: 'Sun Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 3.4,
    type: 'number',
    label: 'Sun Intensity',
    group: 'Visuals',
    min: 1,
    max: 8,
    step: 0.2,
  },
  hemiSkyColor: {
    value: '#c084fc',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#3B185F',
    type: 'color',
    label: 'Hemisphere Ground Color',
    group: 'Visuals',
  },
  hemiIntensity: {
    value: 1.2,
    type: 'number',
    label: 'Hemisphere Intensity',
    group: 'Visuals',
    min: 0.2,
    max: 3,
    step: 0.1,
  },

  // --- Physics (Surf Tuning — smoother, controlled mobile-friendly pacing) ---
  gravity: {
    value: -18.5,
    type: 'number',
    label: 'Surf Gravity',
    group: 'Physics',
    min: -40,
    max: -8,
    step: 0.5,
  },
  groundSpeed: {
    value: 8.2,
    type: 'number',
    label: 'Run Speed (m/s)',
    group: 'Physics',
    min: 4,
    max: 18,
    step: 0.2,
  },
  jumpVelocity: {
    value: 8.8,
    type: 'number',
    label: 'Jump Velocity',
    group: 'Physics',
    min: 5,
    max: 16,
    step: 0.2,
  },
  airAccel: {
    value: 210,
    type: 'number',
    label: 'Air Acceleration',
    group: 'Physics',
    min: 80,
    max: 400,
    step: 5,
  },
  airWishCap: {
    value: 3.85,
    type: 'number',
    label: 'Air Strafe Speed Cap',
    group: 'Physics',
    min: 1.0,
    max: 8.0,
    step: 0.05,
  },
  groundFriction: {
    value: 5.0,
    type: 'number',
    label: 'Flat Surface Friction',
    group: 'Physics',
    min: 1,
    max: 12,
    step: 0.2,
  },
  surfRampScale: {
    value: 25,
    type: 'number',
    label: 'Display Units Per Meter',
    group: 'Physics',
  },
  maxPlayerSpeed: {
    value: 62,
    type: 'number',
    label: 'Max Speed Clamp (m/s)',
    group: 'Physics',
    min: 30,
    max: 120,
    step: 2,
  },

  // --- Controls ---
  touchDeadZone: {
    value: 0.08,
    type: 'number',
    label: 'Touch Stick Dead Zone',
    group: 'CONTROLS',
  },
  touchSteerExpo: {
    value: 1.35,
    type: 'number',
    label: 'Touch Stick Response Curve',
    group: 'CONTROLS',
  },
  steerRate: {
    value: 13,
    type: 'number',
    label: 'Strafe Input Smoothing',
    group: 'CONTROLS',
  },
  steerReturnRate: {
    value: 16,
    type: 'number',
    label: 'Strafe Return Smoothing',
    group: 'CONTROLS',
  },
  stickRadiusPx: {
    value: 56,
    type: 'number',
    label: 'Joystick Travel Radius',
    group: 'CONTROLS',
  },
  forwardDampOnRamp: {
    value: 0.22,
    type: 'number',
    label: 'Forward Damp While Surfing',
    group: 'CONTROLS',
  },
  autoAccelerateOnTouch: {
    value: false,
    type: 'boolean',
    label: 'Auto Accelerate On Touch',
    group: 'CONTROLS',
  },

  // --- System ---
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // --- Audio ---
  defaultMusicVolume: {
    value: 0.42,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
    min: 0,
    max: 1,
    step: 0.02,
  },
  defaultSfxVolume: {
    value: 0.6,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
    min: 0,
    max: 1,
    step: 0.05,
  },
  backgroundMusicUrl: {
    value: '',
    type: 'string',
    label: 'External Music URL (Unused — Procedural Synth Active)',
    group: 'AUDIO',
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

/** Type helper for reading values in game code. */
export type ConfigKey = keyof typeof CONFIG;

/** Gets a configuration value by key. */
export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

/** Optional presets for the game. */
export const PRESETS = {};

/** Procedural soundtrack tracks are synthesized natively via Web Audio API in audio/soundtrack.ts. */
export const AVAILABLE_MUSIC_TRACKS: readonly MusicTrack[] = [];
