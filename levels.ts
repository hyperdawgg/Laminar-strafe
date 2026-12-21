// tslint:disable
/* eslint-disable */
import type {
  CityStyle,
  CourseBlock,
  CourseColorTheme,
  CourseDefinition,
  GhostSample,
  HudLayoutConfig,
  LeaderboardEntry,
} from './types';

export const DEFAULT_HUD_LAYOUT: HudLayoutConfig = {
  joystick: {xPct: 14, yPct: 77, scale: 1, opacity: 0.72},
  jump: {xPct: 86, yPct: 78, scale: 1.05, opacity: 0.78},
  reset: {xPct: 74, yPct: 14, scale: 0.95, opacity: 0.85},
  leftHanded: false,
  sensitivity: 1.0,
  mouseSensitivity: 1.0,
  touchSensitivity: 1.0,
  dynamicFov: true,
  hideGhost: false,
  ghostOpacity: 0.45,
  thirdPerson: false,
  fpFov: 90,
  tpFov: 80,
  inputModeOverride: 'auto',
  autoBhop: false,
  showFps: false,
  fpsLimit: 'unlimited',
  bloomEnabled: true,
  energyRings: true,
  speedLines: true,
};

// ============================================================================
// QUICK THEME PRESETS (Map Maker one-tap themes)
// ============================================================================

export interface ThemePreset {
  id: string;
  label: string;
  theme: CourseColorTheme;
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  // 1. Level 1 — Midnight Cyan
  {
    id: 'midnight-cyan',
    label: '01 Midnight Cyan',
    theme: {
      name: 'Midnight Cyan',
      cityStyle: 'midnight_cyan',
      windowPalette: ['#00F0FF', '#38BDF8', '#7DD3FC'],
      fogDensity: 0.00085,
      starry: true,
      particles: 'rain',
      skyZenith: '#040B1A',
      skyHorizon: '#0A2447',
      skyGlow: '#00D4FF',
      fogColor: '#071730',
      ambientColor: '#93C5FD',
      hemiSkyColor: '#38BDF8',
      hemiGroundColor: '#0A1E3D',
      sunColor: '#E0F7FF',
      rampSurface: '#0D1524',
      neonEdge: '#00F0FF',
      outerNeonEdge: '#0EA5E9',
      boostColor: '#00F0FF',
      checkpointColor: '#22D3EE',
      finishColor: '#67E8F9',
      teleporterColor: '#38BDF8',
      monolithColor: '#091122',
      cloudColor: '#0D294D',
    },
  },
  // 2. Level 2 — Synthwave Sunset
  {
    id: 'synthwave-sunset',
    label: '02 Synthwave Sunset',
    theme: {
      name: 'Synthwave Sunset',
      cityStyle: 'synthwave_sunset',
      windowPalette: ['#FF2A85', '#FF8C42', '#FDE047'],
      fogDensity: 0.00085,
      starry: true,
      skyZenith: '#14092A',
      skyHorizon: '#3B185F',
      skyGlow: '#FF2A85',
      fogColor: '#2B1142',
      ambientColor: '#F9A8D4',
      hemiSkyColor: '#FB923C',
      hemiGroundColor: '#3B185F',
      sunColor: '#FFE8D6',
      rampSurface: '#150F21',
      neonEdge: '#FF2A85',
      outerNeonEdge: '#FF7B2E',
      boostColor: '#FFA500',
      checkpointColor: '#FF2A85',
      finishColor: '#FDE047',
      teleporterColor: '#FF5E99',
      monolithColor: '#190B2E',
      cloudColor: '#541E5A',
    },
  },
  // 3. Level 3 — Acid Matrix
  {
    id: 'acid-matrix',
    label: '03 Acid Matrix',
    theme: {
      name: 'Acid Matrix',
      cityStyle: 'acid_matrix',
      windowPalette: ['#A3FF12', '#4ADE80', '#22C55E'],
      fogDensity: 0.0009,
      particles: 'digital_rain',
      skyZenith: '#020402',
      skyHorizon: '#091E08',
      skyGlow: '#84CC16',
      fogColor: '#050E05',
      ambientColor: '#BEF264',
      hemiSkyColor: '#A3FF12',
      hemiGroundColor: '#0A1A0A',
      sunColor: '#ECFCCB',
      rampSurface: '#0B100B',
      neonEdge: '#A3FF12',
      outerNeonEdge: '#22C55E',
      boostColor: '#D9F99D',
      checkpointColor: '#4ADE80',
      finishColor: '#A3FF12',
      teleporterColor: '#65A30D',
      monolithColor: '#081208',
      cloudColor: '#122E12',
    },
  },
  // 4. Level 4 — Crimson Spire
  {
    id: 'crimson-spire',
    label: '04 Crimson Spire',
    theme: {
      name: 'Crimson Spire',
      cityStyle: 'crimson_spire',
      windowPalette: ['#FF2E4D', '#FB7185', '#F97316'],
      fogDensity: 0.00095,
      skyZenith: '#140308',
      skyHorizon: '#4A0B1B',
      skyGlow: '#FF1E42',
      fogColor: '#2A0710',
      ambientColor: '#FCA5A5',
      hemiSkyColor: '#FB7185',
      hemiGroundColor: '#300712',
      sunColor: '#FFE4E6',
      rampSurface: '#170B0E',
      neonEdge: '#FF204E',
      outerNeonEdge: '#B91C1C',
      boostColor: '#FF6B00',
      checkpointColor: '#FF2E4D',
      finishColor: '#FDE047',
      teleporterColor: '#E11D48',
      monolithColor: '#1A070B',
      cloudColor: '#4D0E1D',
    },
  },
  // 5. Level 5 — Solar Gold
  {
    id: 'solar-gold',
    label: '05 Solar Gold',
    theme: {
      name: 'Solar Gold',
      cityStyle: 'solar_gold',
      windowPalette: ['#FBBF24', '#FDE047', '#F59E0B'],
      fogDensity: 0.0008,
      skyZenith: '#1C1308',
      skyHorizon: '#5C3C14',
      skyGlow: '#FBBF24',
      fogColor: '#36230D',
      ambientColor: '#FDE68A',
      hemiSkyColor: '#FCD34D',
      hemiGroundColor: '#3B260F',
      sunColor: '#FFFBEB',
      rampSurface: '#1A1610',
      neonEdge: '#FBBF24',
      outerNeonEdge: '#F59E0B',
      boostColor: '#FEF08A',
      checkpointColor: '#FBBF24',
      finishColor: '#FFFFFF',
      teleporterColor: '#D97706',
      monolithColor: '#24190A',
      cloudColor: '#664319',
    },
  },
  // 6. Level 6 — Ultraviolet Haze
  {
    id: 'ultraviolet-haze',
    label: '06 Ultraviolet Haze',
    theme: {
      name: 'Ultraviolet Haze',
      cityStyle: 'ultraviolet_haze',
      windowPalette: ['#C084FC', '#A855F7', '#E879F9'],
      fogDensity: 0.00085,
      starry: true,
      hologramRings: true,
      skyZenith: '#0E0524',
      skyHorizon: '#3B157A',
      skyGlow: '#A855F7',
      fogColor: '#210C47',
      ambientColor: '#D8B4FE',
      hemiSkyColor: '#C084FC',
      hemiGroundColor: '#2A0F59',
      sunColor: '#F3E8FF',
      rampSurface: '#140E24',
      neonEdge: '#A855F7',
      outerNeonEdge: '#E879F9',
      boostColor: '#E879F9',
      checkpointColor: '#C084FC',
      finishColor: '#F0ABFC',
      teleporterColor: '#9333EA',
      monolithColor: '#190C36',
      cloudColor: '#43187A',
    },
  },
  // 7. Level 7 — Arctic Chrome
  {
    id: 'arctic-chrome',
    label: '07 Arctic Chrome',
    theme: {
      name: 'Arctic Chrome',
      cityStyle: 'arctic_chrome',
      windowPalette: ['#E0F2FE', '#BAE6FD', '#7DD3FC'],
      fogDensity: 0.00078,
      skyZenith: '#0C2138',
      skyHorizon: '#3B729E',
      skyGlow: '#BAE6FD',
      fogColor: '#224769',
      ambientColor: '#F0F9FF',
      hemiSkyColor: '#E0F2FE',
      hemiGroundColor: '#274E70',
      sunColor: '#FFFFFF',
      rampSurface: '#151E28',
      neonEdge: '#BAE6FD',
      outerNeonEdge: '#38BDF8',
      boostColor: '#FFFFFF',
      checkpointColor: '#7DD3FC',
      finishColor: '#E0F2FE',
      teleporterColor: '#60A5FA',
      monolithColor: '#3A4F66',
      cloudColor: '#73A2C7',
    },
  },
  // 8. Level 8 — Neon Tokyo
  {
    id: 'neon-tokyo',
    label: '08 Neon Tokyo',
    theme: {
      name: 'Neon Tokyo',
      cityStyle: 'neon_tokyo',
      windowPalette: ['#FF2A85', '#00F0FF', '#FFB703'],
      fogDensity: 0.00088,
      starry: true,
      particles: 'rain',
      skyZenith: '#091124',
      skyHorizon: '#1D3354',
      skyGlow: '#FF2A85',
      fogColor: '#13223D',
      ambientColor: '#C4B5FD',
      hemiSkyColor: '#67E8F9',
      hemiGroundColor: '#2A1845',
      sunColor: '#F5F3FF',
      rampSurface: '#111420',
      neonEdge: '#00F0FF',
      outerNeonEdge: '#FF2A85',
      boostColor: '#00F0FF',
      checkpointColor: '#FF2A85',
      finishColor: '#FDE047',
      teleporterColor: '#FF2A85',
      monolithColor: '#0F182B',
      cloudColor: '#213757',
    },
  },
  // 9. Level 9 — Toxic Foundry
  {
    id: 'toxic-foundry',
    label: '09 Toxic Foundry',
    theme: {
      name: 'Toxic Foundry',
      cityStyle: 'toxic_foundry',
      windowPalette: ['#D4FF00', '#14B8A6', '#84CC16'],
      fogDensity: 0.00095,
      skyZenith: '#061414',
      skyHorizon: '#143D3B',
      skyGlow: '#BEF264',
      fogColor: '#0D2626',
      ambientColor: '#99F6E4',
      hemiSkyColor: '#2DD4BF',
      hemiGroundColor: '#12302E',
      sunColor: '#ECFCCB',
      rampSurface: '#0F1919',
      neonEdge: '#CCF000',
      outerNeonEdge: '#14B8A6',
      boostColor: '#D4FF00',
      checkpointColor: '#2DD4BF',
      finishColor: '#BEF264',
      teleporterColor: '#0D9488',
      monolithColor: '#102424',
      cloudColor: '#1B4A45',
    },
  },
  // 10. Level 10 — Cobalt Overdrive
  {
    id: 'cobalt-overdrive',
    label: '10 Cobalt Overdrive',
    theme: {
      name: 'Cobalt Overdrive',
      cityStyle: 'cobalt_overdrive',
      windowPalette: ['#3B82F6', '#60A5FA', '#00F0FF'],
      fogDensity: 0.00082,
      starry: true,
      skyZenith: '#03081C',
      skyHorizon: '#0F2E80',
      skyGlow: '#2563EB',
      fogColor: '#091B4D',
      ambientColor: '#93C5FD',
      hemiSkyColor: '#60A5FA',
      hemiGroundColor: '#0E2463',
      sunColor: '#DBEAFE',
      rampSurface: '#0D1326',
      neonEdge: '#3B82F6',
      outerNeonEdge: '#00D4FF',
      boostColor: '#60A5FA',
      checkpointColor: '#3B82F6',
      finishColor: '#BAE6FD',
      teleporterColor: '#2563EB',
      monolithColor: '#0A1638',
      cloudColor: '#15398A',
    },
  },
  // 11. Level 11 — Rose Quartz Dusk
  {
    id: 'rose-quartz',
    label: '11 Rose Quartz Dusk',
    theme: {
      name: 'Rose Quartz Dusk',
      cityStyle: 'rose_quartz',
      windowPalette: ['#FF74B1', '#FBCFE8', '#FFFFFF'],
      fogDensity: 0.0008,
      skyZenith: '#211329',
      skyHorizon: '#704264',
      skyGlow: '#FF85B3',
      fogColor: '#452845',
      ambientColor: '#FCE7F3',
      hemiSkyColor: '#F9A8D4',
      hemiGroundColor: '#3D223B',
      sunColor: '#FFF1F2',
      rampSurface: '#1B161E',
      neonEdge: '#FF6B9E',
      outerNeonEdge: '#FBCFE8',
      boostColor: '#F9A8D4',
      checkpointColor: '#FF6B9E',
      finishColor: '#FFFFFF',
      teleporterColor: '#EC4899',
      monolithColor: '#1A1621',
      cloudColor: '#875479',
    },
  },
  // 12. Level 12 — Ember Core
  {
    id: 'ember-core',
    label: '12 Ember Core',
    theme: {
      name: 'Ember Core',
      cityStyle: 'ember_core',
      windowPalette: ['#FF5500', '#FF8C00', '#FDE047'],
      fogDensity: 0.0009,
      particles: 'embers',
      skyZenith: '#140806',
      skyHorizon: '#4D190A',
      skyGlow: '#FF4500',
      fogColor: '#2B0E07',
      ambientColor: '#FED7AA',
      hemiSkyColor: '#FB923C',
      hemiGroundColor: '#2E0F06',
      sunColor: '#FFEDD5',
      rampSurface: '#17100E',
      neonEdge: '#FF4500',
      outerNeonEdge: '#FF9E00',
      boostColor: '#FACC15',
      checkpointColor: '#FF6D00',
      finishColor: '#FEF08A',
      teleporterColor: '#DC2626',
      monolithColor: '#170B08',
      cloudColor: '#5C1E0B',
    },
  },
  // 13. Level 13 — Emerald Sector
  {
    id: 'emerald-sector',
    label: '13 Emerald Sector',
    theme: {
      name: 'Emerald Sector',
      cityStyle: 'emerald_sector',
      windowPalette: ['#10B981', '#34D399', '#6EE7B7'],
      fogDensity: 0.00084,
      starry: true,
      skyZenith: '#03120D',
      skyHorizon: '#0B4230',
      skyGlow: '#10B981',
      fogColor: '#06261C',
      ambientColor: '#A7F3D0',
      hemiSkyColor: '#34D399',
      hemiGroundColor: '#0A3024',
      sunColor: '#ECFDF5',
      rampSurface: '#0B1A15',
      neonEdge: '#10B981',
      outerNeonEdge: '#34D399',
      boostColor: '#6EE7B7',
      checkpointColor: '#10B981',
      finishColor: '#A7F3D0',
      teleporterColor: '#059669',
      monolithColor: '#071F17',
      cloudColor: '#12523C',
    },
  },
  // 14. Level 14 — Hyperion Void
  {
    id: 'hyperion-void',
    label: '14 Hyperion Void',
    theme: {
      name: 'Hyperion Void',
      cityStyle: 'hyperion_void',
      windowPalette: ['#00F0FF', '#A855F7', '#E0F2FE'],
      fogDensity: 0.00062,
      starry: true,
      hologramRings: true,
      skyZenith: '#02020A',
      skyHorizon: '#141136',
      skyGlow: '#7C3AED',
      fogColor: '#09071C',
      ambientColor: '#DDD6FE',
      hemiSkyColor: '#67E8F9',
      hemiGroundColor: '#1B1140',
      sunColor: '#F5F3FF',
      rampSurface: '#0E0D1A',
      neonEdge: '#00F0FF',
      outerNeonEdge: '#A855F7',
      boostColor: '#C084FC',
      checkpointColor: '#00F0FF',
      finishColor: '#FFFFFF',
      teleporterColor: '#7C3AED',
      monolithColor: '#0C0B21',
      cloudColor: '#1E1847',
    },
  },
  // 15. Level 15 — Prismatic Apex
  {
    id: 'prismatic-apex',
    label: '15 Prismatic Apex',
    theme: {
      name: 'Prismatic Apex',
      cityStyle: 'prismatic_apex',
      windowPalette: ['#FFFFFF', '#FDE047', '#00F0FF'],
      fogDensity: 0.00072,
      starry: true,
      prismatic: true,
      hologramRings: true,
      particles: 'aurora',
      skyZenith: '#070B21',
      skyHorizon: '#1B2E4B',
      skyGlow: '#67E8F9',
      fogColor: '#101B36',
      ambientColor: '#FEF9C3',
      hemiSkyColor: '#A5F3FC',
      hemiGroundColor: '#2E234A',
      sunColor: '#FFFFFF',
      rampSurface: '#181822',
      neonEdge: '#00F0FF',
      outerNeonEdge: '#FF2A85',
      boostColor: '#FDE047',
      checkpointColor: '#67E8F9',
      finishColor: '#FFFFFF',
      teleporterColor: '#C084FC',
      monolithColor: '#363245',
      cloudColor: '#2B4269',
    },
  },
];

export const DEFAULT_COURSE_THEME: CourseColorTheme = THEME_PRESETS[0].theme;

/** Safely resolves the full color palette for any built-in or custom course. */
export function resolveCourseTheme(course?: CourseDefinition | null): CourseColorTheme {
  if (!course?.theme) return DEFAULT_COURSE_THEME;
  return {
    ...DEFAULT_COURSE_THEME,
    ...course.theme,
  };
}

/**
 * Formats seconds to MM:SS.hh (hundredths of a second).
 */
export function formatRunTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalHundredths = Math.round(safe * 100);
  const mins = Math.floor(totalHundredths / 6000);
  const secs = Math.floor((totalHundredths % 6000) / 100);
  const hundredths = totalHundredths % 100;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

/** Formats a signed time delta in seconds to hundredths (e.g., '-0.34s', '+0.12s', '±0.00s'). */
export function formatTimeDelta(deltaSec: number): string {
  const rounded = Math.round(deltaSec * 100) / 100;
  if (Math.abs(rounded) < 0.005) return '±0.00s';
  return `${rounded < 0 ? '-' : '+'}${Math.abs(rounded).toFixed(2)}s`;
}

/**
 * 15 handcrafted floating neon sky-courses across 4 tiers (Beginner, Intermediate, Advanced, Expert).
 * Every built-in level has its own distinct signature visual theme!
 * Coordinate convention: +Y Up, -Z Forward.
 */
export const BUILTIN_COURSES: CourseDefinition[] = [
  // ========================================================================
  // BEGINNER TIER (3 courses — bright, crisp signature themes)
  // ========================================================================
  {
    id: 'cloudline-glide',
    name: 'Cloudline Glide',
    difficulty: 'Beginner',
    description: 'Wide neon wedges through a twilight violet-and-cyan cyber skyline.',
    killY: -55,
    theme: {...THEME_PRESETS[0].theme},
    benchmarks: [
      {name: 'Valkyrie', time: 14.25},
      {name: 'AeroFlux', time: 17.8},
      {name: 'Stratos', time: 22.4},
    ],
    blocks: [
      {id: 'c1-start', type: 'start', pos: [0, 12, 0], rotY: 0, scale: [12, 1, 14]},
      {id: 'c1-b0', type: 'boost_pad', pos: [0, 12.1, -6], rotY: 0, scale: [6, 0.5, 4], boostPower: 14},
      {id: 'c1-w1', type: 'wedge_double', pos: [0, 6, -34], rotY: 0, rotX: -9, scale: [10, 7, 46], arrowStyle: 'forward'},
      {id: 'c1-br1', type: 'boost_ring', pos: [0, 4.5, -62], rotY: 0, scale: [7.5, 7.5, 2], boostPower: 22},
      {id: 'c1-w2', type: 'wedge_left', pos: [-5, 1, -92], rotY: 0, rotX: -7, scale: [8, 7, 48], arrowStyle: 'none'},
      {id: 'c1-cp1', type: 'checkpoint', pos: [0, -2, -124], rotY: 0, scale: [14, 1, 14], label: 'S1'},
      {id: 'c1-w3', type: 'wedge_right', pos: [5, -6, -154], rotY: 0, rotX: -10, scale: [8, 7, 48], arrowStyle: 'forward'},
      {id: 'c1-cv1', type: 'curved_ramp', pos: [0, -11, -186], rotY: 0, rotX: -5, scale: [9, 6, 36], curveAngle: 35, arrowStyle: 'none'},
      {id: 'c1-br2', type: 'boost_ring', pos: [-11, -12, -220], rotY: 32, scale: [8, 8, 2], boostPower: 24},
      {id: 'c1-cp2', type: 'checkpoint', pos: [-22, -14, -238], rotY: 35, scale: [14, 1, 14], label: 'S2'},
      {id: 'c1-w4', type: 'wedge_double', pos: [-38, -18, -264], rotY: 35, rotX: -8, scale: [11, 7, 46], arrowStyle: 'forward'},
      {id: 'c1-fin', type: 'finish', pos: [-54, -21, -290], rotY: 35, scale: [16, 1, 16]},
    ],
  },
  {
    id: 'azure-drift',
    name: 'Azure Drift',
    difficulty: 'Beginner',
    description: 'Smooth double-sided chutes leading into a wide mint-lit sky bank.',
    killY: -60,
    theme: {...THEME_PRESETS[1].theme},
    benchmarks: [
      {name: 'CobaltRay', time: 13.4},
      {name: 'GlintX', time: 16.95},
      {name: 'Skyline7', time: 20.8},
    ],
    blocks: [
      {id: 'ad-start', type: 'start', pos: [0, 14, 0], rotY: 0, scale: [12, 1, 12]},
      {id: 'ad-b0', type: 'boost_pad', pos: [0, 14.1, -5], rotY: 0, scale: [6, 0.5, 4], boostPower: 15},
      {id: 'ad-w1', type: 'wedge_double', pos: [0, 9, -32], rotY: 0, rotX: -8, scale: [12, 6.5, 46], arrowStyle: 'forward'},
      {id: 'ad-br1', type: 'boost_ring', pos: [0, 6.5, -58], rotY: 0, scale: [8, 8, 2], boostPower: 21},
      {id: 'ad-cv1', type: 'curved_ramp', pos: [0, 2, -88], rotY: 0, rotX: -6, scale: [10.5, 6, 40], curveAngle: -32, arrowStyle: 'none'},
      {id: 'ad-cp1', type: 'checkpoint', pos: [12, -2, -120], rotY: -30, scale: [14, 1, 14], label: 'S1'},
      {id: 'ad-w2', type: 'wedge_double', pos: [26, -7, -148], rotY: -30, rotX: -9, scale: [11, 7, 46], arrowStyle: 'forward'},
      {id: 'ad-br2', type: 'boost_ring', pos: [38, -10, -174], rotY: -30, scale: [8.5, 8.5, 2], boostPower: 23},
      {id: 'ad-fin', type: 'finish', pos: [52, -13, -198], rotY: -30, scale: [16, 1, 16]},
    ],
  },
  {
    id: 'neon-horizon',
    name: 'Neon Horizon',
    difficulty: 'Beginner',
    description: 'Alternating wide transfer wedges glowing in warm sunset gold & coral.',
    killY: -65,
    theme: {...THEME_PRESETS[2].theme},
    benchmarks: [
      {name: 'PulseDrift', time: 15.6},
      {name: 'NoraSky', time: 19.2},
      {name: 'KiloVolt', time: 24.1},
    ],
    blocks: [
      {id: 'nh-start', type: 'start', pos: [0, 16, 0], rotY: 0, scale: [12, 1, 14]},
      {id: 'nh-b0', type: 'boost_pad', pos: [0, 16.1, -6], rotY: 0, scale: [5.5, 0.5, 4], boostPower: 16},
      {id: 'nh-w1', type: 'wedge_right', pos: [4, 10, -34], rotY: 0, rotX: -9, scale: [9.5, 7, 46], arrowStyle: 'forward'},
      {id: 'nh-w2', type: 'wedge_left', pos: [-6, 4, -78], rotY: 0, rotX: -9, scale: [9.5, 7, 46], arrowStyle: 'none'},
      {id: 'nh-cp1', type: 'checkpoint', pos: [0, 0, -110], rotY: 0, scale: [14, 1, 14], label: 'S1'},
      {id: 'nh-b1', type: 'boost_pad', pos: [0, 0.1, -115], rotY: 0, scale: [5.5, 0.5, 4], boostPower: 18},
      {id: 'nh-w3', type: 'wedge_double', pos: [0, -6, -146], rotY: 0, rotX: -10, scale: [11, 7, 50], arrowStyle: 'forward'},
      {id: 'nh-br1', type: 'boost_ring', pos: [0, -9, -176], rotY: 0, scale: [8, 8, 2], boostPower: 24},
      {id: 'nh-w4', type: 'wedge_right', pos: [6, -13, -206], rotY: 0, rotX: -8, scale: [9.5, 7, 44], arrowStyle: 'none'},
      {id: 'nh-fin', type: 'finish', pos: [0, -16, -240], rotY: 0, scale: [16, 1, 16]},
    ],
  },

  // ========================================================================
  // INTERMEDIATE TIER (3 courses — high-contrast twilight & vaporwave)
  // ========================================================================
  {
    id: 'prism-spiral',
    name: 'Prism Spiral',
    difficulty: 'Intermediate',
    description: 'Alternating wedge transfers, banked curves, and twin warp gates.',
    killY: -75,
    theme: {...THEME_PRESETS[3].theme},
    benchmarks: [
      {name: 'NyX_Flow', time: 18.9},
      {name: 'Kestrel', time: 23.15},
      {name: 'Helios', time: 28.6},
    ],
    blocks: [
      {id: 'c2-start', type: 'start', pos: [0, 18, 0], rotY: 0, scale: [10, 1, 12]},
      {id: 'c2-b0', type: 'boost_pad', pos: [0, 18.1, -5], rotY: 0, scale: [5, 0.5, 4], boostPower: 18},
      {id: 'c2-w1', type: 'wedge_right', pos: [4, 10, -32], rotY: 0, rotX: -12, scale: [7.5, 7.5, 48], arrowStyle: 'forward'},
      {id: 'c2-w2', type: 'wedge_left', pos: [-9, 2, -76], rotY: 0, rotX: -11, scale: [7.5, 7.5, 44], arrowStyle: 'none'},
      {id: 'c2-br1', type: 'boost_ring', pos: [-3, -2, -104], rotY: 0, scale: [7, 7, 2], boostPower: 25},
      {id: 'c2-tp1a', type: 'teleporter', pos: [-3, -4, -120], rotY: 0, scale: [9, 1, 9], linkId: 'alpha', portalRole: 'entry'},
      {id: 'c2-cp1', type: 'checkpoint', pos: [70, 26, -120], rotY: 0, scale: [12, 1, 12], label: 'S1'},
      {id: 'c2-tp1b', type: 'teleporter', pos: [70, 26.2, -120], rotY: 0, scale: [7, 1, 7], linkId: 'alpha', portalRole: 'exit'},
      {id: 'c2-w3', type: 'wedge_double', pos: [70, 18, -152], rotY: 0, rotX: -13, scale: [9, 7, 48], arrowStyle: 'forward'},
      {id: 'c2-cv1', type: 'curved_ramp', pos: [70, 8, -184], rotY: 0, rotX: -7, scale: [8.5, 6.5, 40], curveAngle: -48, arrowStyle: 'none'},
      {id: 'c2-br2', type: 'boost_ring', pos: [88, 6, -220], rotY: -45, scale: [8, 8, 2], boostPower: 26},
      {id: 'c2-cp2', type: 'checkpoint', pos: [102, 2, -236], rotY: -45, scale: [13, 1, 13], label: 'S2'},
      {id: 'c2-w4', type: 'wedge_left', pos: [122, -4, -258], rotY: -45, rotX: -10, scale: [8, 7.5, 46], arrowStyle: 'none'},
      {id: 'c2-w5', type: 'wedge_double', pos: [148, -11, -284], rotY: -45, rotX: -8, scale: [10, 7, 42], arrowStyle: 'forward'},
      {id: 'c2-fin', type: 'finish', pos: [170, -14, -306], rotY: -45, scale: [16, 1, 16]},
    ],
  },
  {
    id: 'cobalt-cascade',
    name: 'Cobalt Cascade',
    difficulty: 'Intermediate',
    description: 'Stepped sky waterfalls linked by synthwave pink & orange S-curves.',
    killY: -80,
    theme: {...THEME_PRESETS[4].theme},
    benchmarks: [
      {name: 'RiptideV', time: 17.65},
      {name: 'SableJet', time: 21.8},
      {name: 'ZenithK', time: 26.4},
    ],
    blocks: [
      {id: 'cc-start', type: 'start', pos: [0, 22, 0], rotY: 0, scale: [10, 1, 12]},
      {id: 'cc-b0', type: 'boost_pad', pos: [0, 22.1, -5], rotY: 0, scale: [5, 0.5, 4], boostPower: 18},
      {id: 'cc-w1', type: 'wedge_double', pos: [0, 14, -30], rotY: 0, rotX: -13, scale: [8.5, 7, 46], arrowStyle: 'forward'},
      {id: 'cc-cv1', type: 'curved_ramp', pos: [0, 6, -68], rotY: 0, rotX: -8, scale: [8.5, 6.5, 40], curveAngle: 42, arrowStyle: 'none'},
      {id: 'cc-br1', type: 'boost_ring', pos: [-14, 4, -104], rotY: 40, scale: [7.5, 7.5, 2], boostPower: 25},
      {id: 'cc-cp1', type: 'checkpoint', pos: [-26, 0, -122], rotY: 40, scale: [13, 1, 13], label: 'S1'},
      {id: 'cc-cv2', type: 'curved_ramp', pos: [-44, -6, -148], rotY: 40, rotX: -8, scale: [8.5, 6.5, 42], curveAngle: -44, arrowStyle: 'forward'},
      {id: 'cc-w2', type: 'wedge_right', pos: [-52, -13, -190], rotY: 0, rotX: -12, scale: [8, 7.5, 46], arrowStyle: 'none'},
      {id: 'cc-br2', type: 'boost_ring', pos: [-52, -18, -220], rotY: 0, scale: [7.5, 7.5, 2], boostPower: 26},
      {id: 'cc-fin', type: 'finish', pos: [-52, -21, -248], rotY: 0, scale: [15, 1, 15]},
    ],
  },
  {
    id: 'pulse-corridor',
    name: 'Pulse Corridor',
    difficulty: 'Intermediate',
    description: 'High-tempo slalom wedges lit by ultraviolet sky & bright teal rails.',
    killY: -82,
    theme: {...THEME_PRESETS[5].theme},
    benchmarks: [
      {name: 'VectorM', time: 19.3},
      {name: 'CyberLux', time: 24.0},
      {name: 'NovaArc', time: 29.5},
    ],
    blocks: [
      {id: 'pc-start', type: 'start', pos: [0, 16, 0], rotY: 0, scale: [10, 1, 12]},
      {id: 'pc-b0', type: 'boost_pad', pos: [0, 16.1, -5], rotY: 0, scale: [5, 0.5, 4], boostPower: 19},
      {id: 'pc-w1', type: 'wedge_left', pos: [-5, 9, -32], rotY: 0, rotX: -11, scale: [7.5, 7, 44], arrowStyle: 'forward'},
      {id: 'pc-w2', type: 'wedge_right', pos: [8, 2, -72], rotY: 0, rotX: -11, scale: [7.5, 7, 44], arrowStyle: 'none'},
      {id: 'pc-w3', type: 'wedge_left', pos: [-8, -5, -112], rotY: 0, rotX: -11, scale: [7.5, 7, 44], arrowStyle: 'none'},
      {id: 'pc-tp1a', type: 'teleporter', pos: [0, -10, -148], rotY: 0, scale: [9, 1, 9], linkId: 'pc1', portalRole: 'entry'},
      {id: 'pc-cp1', type: 'checkpoint', pos: [-60, 24, -140], rotY: 0, scale: [12, 1, 12], label: 'S1'},
      {id: 'pc-tp1b', type: 'teleporter', pos: [-60, 24.2, -140], rotY: 0, scale: [7, 1, 7], linkId: 'pc1', portalRole: 'exit'},
      {id: 'pc-w4', type: 'wedge_double', pos: [-60, 15, -172], rotY: 0, rotX: -14, scale: [8.5, 7.5, 50], arrowStyle: 'forward'},
      {id: 'pc-br1', type: 'boost_ring', pos: [-60, 7, -206], rotY: 0, scale: [7.2, 7.2, 2], boostPower: 27},
      {id: 'pc-w5', type: 'wedge_right', pos: [-54, 1, -238], rotY: 0, rotX: -10, scale: [8, 7, 46], arrowStyle: 'none'},
      {id: 'pc-fin', type: 'finish', pos: [-60, -4, -274], rotY: 0, scale: [15, 1, 15]},
    ],
  },
  {
    id: 'skybridge-abyss',
    name: 'Skybridge Abyss',
    difficulty: 'Intermediate',
    description: 'Massive 76m dive wedges and wide 28m aerial gaps across golden cobalt skies.',
    killY: -125,
    theme: {...THEME_PRESETS[6].theme},
    benchmarks: [
      {name: 'GoldLine', time: 20.8},
      {name: 'AeroLeap', time: 25.4},
      {name: 'SkyVault', time: 31.2},
    ],
    blocks: [
      {id: 'sa-start', type: 'start', pos: [0, 62, 0], rotY: 0, scale: [12, 1, 14]},
      {id: 'sa-b0', type: 'boost_pad', pos: [0, 62.1, -6], rotY: 0, scale: [6, 0.5, 4], boostPower: 19},
      // Mega dive wedge 1 (76m long, -20 deg)
      {id: 'sa-w1', type: 'wedge_double', pos: [0, 44, -44], rotY: 0, rotX: -20, scale: [12, 9, 76], arrowStyle: 'forward'},
      // Wide aerial gap (~28m) with mid-air boost ring
      {id: 'sa-br1', type: 'boost_ring', pos: [0, 26, -93], rotY: 0, scale: [8.5, 8.5, 2], boostPower: 25},
      // Mega left wedge 2 (72m long, -18 deg)
      {id: 'sa-w2', type: 'wedge_left', pos: [-6, 12, -142], rotY: 0, rotX: -18, scale: [10.5, 9.5, 72], arrowStyle: 'none'},
      // Checkpoint S1 landing pad
      {id: 'sa-cp1', type: 'checkpoint', pos: [0, -4, -196], rotY: 0, scale: [16, 1, 16], label: 'S1'},
      {id: 'sa-b1', type: 'boost_pad', pos: [0, -3.9, -202], rotY: 0, scale: [6, 0.5, 4], boostPower: 22},
      // Mega right wedge 3 (74m long, -19 deg)
      {id: 'sa-w3', type: 'wedge_right', pos: [7, -20, -242], rotY: 0, rotX: -19, scale: [10.5, 9.5, 74], arrowStyle: 'forward'},
      // Wide aerial gap 2 (~26m)
      {id: 'sa-br2', type: 'boost_ring', pos: [2, -36, -290], rotY: 0, scale: [8.5, 8.5, 2], boostPower: 26},
      // Giant curved sky bank (62m arc)
      {id: 'sa-cv1', type: 'curved_ramp', pos: [0, -48, -326], rotY: 0, rotX: -12, scale: [12, 8.5, 62], curveAngle: 40, arrowStyle: 'forward'},
      {id: 'sa-fin', type: 'finish', pos: [-36, -66, -374], rotY: 40, scale: [20, 1, 20]},
    ],
  },

  // ========================================================================
  // ADVANCED TIER (5 courses — stark dramatic dusk, huge dives & wide gaps)
  // ========================================================================
  {
    id: 'apex-meridian',
    name: 'Apex Meridian',
    difficulty: 'Advanced',
    description: 'Steep gravity chutes, chained curved spirals, and ice-plasma edges.',
    killY: -95,
    theme: {...THEME_PRESETS[7].theme},
    benchmarks: [
      {name: 'Zephyr_01', time: 21.4},
      {name: 'IonPulse', time: 26.75},
      {name: 'CometX', time: 33.1},
    ],
    blocks: [
      {id: 'c3-start', type: 'start', pos: [0, 26, 0], rotY: 0, scale: [9, 1, 11]},
      {id: 'c3-b0', type: 'boost_pad', pos: [0, 26.1, -4.5], rotY: 0, scale: [4.5, 0.5, 3.5], boostPower: 22},
      {id: 'c3-w1', type: 'wedge_double', pos: [0, 14, -30], rotY: 0, rotX: -16, scale: [7.5, 8, 48], arrowStyle: 'forward'},
      {id: 'c3-br1', type: 'boost_ring', pos: [0, 7, -60], rotY: 0, scale: [6.8, 6.8, 2], boostPower: 28},
      {id: 'c3-w2', type: 'wedge_right', pos: [10, 1, -90], rotY: 0, rotX: -14, scale: [6.5, 7.5, 46], arrowStyle: 'none'},
      {id: 'c3-w3', type: 'wedge_left', pos: [-10, -7, -132], rotY: 0, rotX: -12, scale: [6.5, 7.5, 46], arrowStyle: 'none'},
      {id: 'c3-cp1', type: 'checkpoint', pos: [-4, -13, -166], rotY: 0, scale: [12, 1, 12], label: 'S1'},
      {id: 'c3-cv1', type: 'curved_ramp', pos: [-4, -18, -196], rotY: 0, rotX: -8, scale: [7.5, 6.5, 42], curveAngle: 52, arrowStyle: 'forward'},
      {id: 'c3-br2', type: 'boost_ring', pos: [-24, -22, -234], rotY: 50, scale: [7, 7, 2], boostPower: 28},
      {id: 'c3-cv2', type: 'curved_ramp', pos: [-42, -26, -250], rotY: 50, rotX: -7, scale: [7.5, 6.5, 40], curveAngle: -50, arrowStyle: 'none'},
      {id: 'c3-tp1a', type: 'teleporter', pos: [-66, -30, -278], rotY: 0, scale: [8.5, 1, 8.5], linkId: 'beta', portalRole: 'entry'},
      {id: 'c3-cp2', type: 'checkpoint', pos: [-110, 22, -250], rotY: 0, scale: [11, 1, 11], label: 'S2'},
      {id: 'c3-tp1b', type: 'teleporter', pos: [-110, 22.2, -250], rotY: 0, scale: [6.5, 1, 6.5], linkId: 'beta', portalRole: 'exit'},
      {id: 'c3-w4', type: 'wedge_double', pos: [-110, 12, -280], rotY: 0, rotX: -16, scale: [8, 8, 52], arrowStyle: 'forward'},
      {id: 'c3-br3', type: 'boost_ring', pos: [-110, 3, -314], rotY: 0, scale: [7.2, 7.2, 2], boostPower: 30},
      {id: 'c3-w5', type: 'wedge_right', pos: [-102, -4, -342], rotY: 0, rotX: -10, scale: [7.5, 7, 42], arrowStyle: 'none'},
      {id: 'c3-fin', type: 'finish', pos: [-110, -8, -372], rotY: 0, scale: [15, 1, 15]},
    ],
  },
  {
    id: 'hyperion-helix',
    name: 'Hyperion Helix',
    difficulty: 'Advanced',
    description: 'High-bank curved helix drops under electric violet & rose skies.',
    killY: -105,
    theme: {...THEME_PRESETS[8].theme},
    benchmarks: [
      {name: 'OrbitEdge', time: 22.8},
      {name: 'NeonFang', time: 27.9},
      {name: 'PrismZero', time: 34.4},
    ],
    blocks: [
      {id: 'hh-start', type: 'start', pos: [0, 30, 0], rotY: 0, scale: [9, 1, 11]},
      {id: 'hh-b0', type: 'boost_pad', pos: [0, 30.1, -4.5], rotY: 0, scale: [4.5, 0.5, 3.5], boostPower: 22},
      {id: 'hh-cv1', type: 'curved_ramp', pos: [0, 20, -32], rotY: 0, rotX: -12, scale: [7.5, 7, 44], curveAngle: -55, arrowStyle: 'forward'},
      {id: 'hh-br1', type: 'boost_ring', pos: [20, 14, -66], rotY: -52, scale: [6.8, 6.8, 2], boostPower: 28},
      {id: 'hh-cv2', type: 'curved_ramp', pos: [42, 6, -86], rotY: -52, rotX: -12, scale: [7.5, 7, 44], curveAngle: -52, arrowStyle: 'none'},
      {id: 'hh-cp1', type: 'checkpoint', pos: [70, -1, -110], rotY: -90, scale: [12, 1, 12], label: 'S1'},
      {id: 'hh-w1', type: 'wedge_double', pos: [104, -10, -110], rotY: -90, rotX: -15, scale: [7.2, 8, 50], arrowStyle: 'forward'},
      {id: 'hh-tp1a', type: 'teleporter', pos: [138, -18, -110], rotY: -90, scale: [8, 1, 8], linkId: 'hh1', portalRole: 'entry'},
      {id: 'hh-cp2', type: 'checkpoint', pos: [138, 24, -190], rotY: 0, scale: [11, 1, 11], label: 'S2'},
      {id: 'hh-tp1b', type: 'teleporter', pos: [138, 24.2, -190], rotY: 0, scale: [6.5, 1, 6.5], linkId: 'hh1', portalRole: 'exit'},
      {id: 'hh-w2', type: 'wedge_left', pos: [132, 13, -220], rotY: 0, rotX: -15, scale: [6.8, 7.8, 48], arrowStyle: 'none'},
      {id: 'hh-br2', type: 'boost_ring', pos: [138, 4, -256], rotY: 0, scale: [7, 7, 2], boostPower: 30},
      {id: 'hh-w3', type: 'wedge_right', pos: [145, -4, -286], rotY: 0, rotX: -12, scale: [7, 7.2, 46], arrowStyle: 'forward'},
      {id: 'hh-fin', type: 'finish', pos: [138, -9, -320], rotY: 0, scale: [14, 1, 14]},
    ],
  },
  {
    id: 'obsidian-shear',
    name: 'Obsidian Shear',
    difficulty: 'Advanced',
    description: 'Razor-angled bronze & acid-cyan wedges suspended above dark chasms.',
    killY: -100,
    theme: {...THEME_PRESETS[9].theme},
    benchmarks: [
      {name: 'ShearLine', time: 20.15},
      {name: 'VexFlow', time: 25.4},
      {name: 'EchoBurn', time: 31.2},
    ],
    blocks: [
      {id: 'os-start', type: 'start', pos: [0, 24, 0], rotY: 0, scale: [9, 1, 11]},
      {id: 'os-b0', type: 'boost_pad', pos: [0, 24.1, -4.5], rotY: 0, scale: [4.5, 0.5, 3.5], boostPower: 23},
      {id: 'os-w1', type: 'wedge_right', pos: [6, 13, -30], rotY: 0, rotX: -15, scale: [6.2, 8, 48], arrowStyle: 'forward'},
      {id: 'os-w2', type: 'wedge_left', pos: [-8, 3, -72], rotY: 0, rotX: -14, scale: [6.2, 8, 46], arrowStyle: 'none'},
      {id: 'os-br1', type: 'boost_ring', pos: [0, -2, -104], rotY: 0, scale: [6.6, 6.6, 2], boostPower: 29},
      {id: 'os-cp1', type: 'checkpoint', pos: [0, -6, -124], rotY: 0, scale: [12, 1, 12], label: 'S1'},
      {id: 'os-w3', type: 'wedge_double', pos: [0, -16, -158], rotY: 0, rotX: -16, scale: [6.8, 8, 52], arrowStyle: 'forward'},
      {id: 'os-w4', type: 'wedge_right', pos: [9, -27, -202], rotY: 0, rotX: -13, scale: [6.2, 7.8, 46], arrowStyle: 'none'},
      {id: 'os-br2', type: 'boost_ring', pos: [0, -32, -236], rotY: 0, scale: [6.8, 6.8, 2], boostPower: 30},
      {id: 'os-fin', type: 'finish', pos: [0, -36, -264], rotY: 0, scale: [14, 1, 14]},
    ],
  },
  {
    id: 'titan-drop',
    name: 'Titan Drop',
    difficulty: 'Advanced',
    description: 'Colossal 82m plunge ramps and 32m chasm leaps demanding fast dives.',
    killY: -135,
    theme: {...THEME_PRESETS[10].theme},
    benchmarks: [
      {name: 'ChasmKing', time: 22.6},
      {name: 'DivePulse', time: 27.9},
      {name: 'TitanArc', time: 34.5},
    ],
    blocks: [
      {id: 'td-start', type: 'start', pos: [0, 88, 0], rotY: 0, scale: [11, 1, 13]},
      {id: 'td-b0', type: 'boost_pad', pos: [0, 88.1, -5.5], rotY: 0, scale: [5.5, 0.5, 4], boostPower: 22},
      // Colossal plunge 1 (82m long, -22 deg)
      {id: 'td-w1', type: 'wedge_double', pos: [0, 65, -48], rotY: 0, rotX: -22, scale: [11, 10, 82], arrowStyle: 'forward'},
      // Wide chasm leap 1 (~32m)
      {id: 'td-br1', type: 'boost_ring', pos: [0, 44, -102], rotY: 0, scale: [8.2, 8.2, 2], boostPower: 27},
      // Colossal dive wedge 2 (80m long, -21 deg)
      {id: 'td-w2', type: 'wedge_right', pos: [8, 22, -156], rotY: 0, rotX: -21, scale: [10, 10, 80], arrowStyle: 'forward'},
      // Wide chasm leap 2 (~31m)
      {id: 'td-w3', type: 'wedge_left', pos: [-9, -15, -260], rotY: 0, rotX: -19, scale: [10, 10, 76], arrowStyle: 'none'},
      // Checkpoint S1
      {id: 'td-cp1', type: 'checkpoint', pos: [0, -33, -314], rotY: 0, scale: [16, 1, 16], label: 'S1'},
      {id: 'td-b1', type: 'boost_pad', pos: [0, -32.9, -320], rotY: 0, scale: [5.5, 0.5, 4], boostPower: 24},
      // Giant high-speed double launch (80m long, -20 deg)
      {id: 'td-w4', type: 'wedge_double', pos: [0, -49, -362], rotY: 0, rotX: -20, scale: [11, 9.5, 80], arrowStyle: 'forward'},
      {id: 'td-br2', type: 'boost_ring', pos: [0, -64, -416], rotY: 0, scale: [8.5, 8.5, 2], boostPower: 28},
      {id: 'td-fin', type: 'finish', pos: [0, -72, -438], rotY: 0, scale: [20, 1, 20]},
    ],
  },
  {
    id: 'stratosphere-canyon',
    name: 'Stratosphere Canyon',
    difficulty: 'Advanced',
    description: 'Sweeping 68m canyon banks, warp-lift ascent, and a 35m final dive gap.',
    killY: -135,
    theme: {...THEME_PRESETS[11].theme},
    benchmarks: [
      {name: 'SaffronV', time: 24.4},
      {name: 'CanyonEX', time: 29.8},
      {name: 'HighLift', time: 36.6},
    ],
    blocks: [
      {id: 'sc-start', type: 'start', pos: [0, 74, 0], rotY: 0, scale: [11, 1, 13]},
      {id: 'sc-b0', type: 'boost_pad', pos: [0, 74.1, -5.5], rotY: 0, scale: [5.5, 0.5, 4], boostPower: 22},
      // Canyon entry plunge (80m long, -21 deg)
      {id: 'sc-w1', type: 'wedge_double', pos: [0, 52, -47], rotY: 0, rotX: -21, scale: [11, 9.5, 80], arrowStyle: 'forward'},
      {id: 'sc-br1', type: 'boost_ring', pos: [0, 34, -99], rotY: 0, scale: [8.4, 8.4, 2], boostPower: 27},
      // Grand canyon curved bank (68m arc)
      {id: 'sc-cv1', type: 'curved_ramp', pos: [0, 18, -142], rotY: 0, rotX: -15, scale: [11, 9, 68], curveAngle: 44, arrowStyle: 'none'},
      // Checkpoint S1 + warp gate ahead
      {id: 'sc-cp1', type: 'checkpoint', pos: [-42, -3, -186], rotY: 44, scale: [16, 1, 16], label: 'S1'},
      {id: 'sc-tp1a', type: 'teleporter', pos: [-56, -3.5, -201], rotY: 44, scale: [10, 1, 10], linkId: 'sc1', portalRole: 'entry'},
      // High canyon crest checkpoint + exit warp
      {id: 'sc-cp2', type: 'checkpoint', pos: [100, 72, -180], rotY: 0, scale: [14, 1, 14], label: 'S2'},
      {id: 'sc-tp1b', type: 'teleporter', pos: [100, 72.2, -180], rotY: 0, scale: [8, 1, 8], linkId: 'sc1', portalRole: 'exit'},
      // Steep canyon dropper (84m long, -23 deg)
      {id: 'sc-w2', type: 'wedge_left', pos: [94, 48, -228], rotY: 0, rotX: -23, scale: [10, 10, 84], arrowStyle: 'forward'},
      // Massive aerial chasm (~35m) with boost ring
      {id: 'sc-br2', type: 'boost_ring', pos: [100, 26, -284], rotY: 0, scale: [8.5, 8.5, 2], boostPower: 29},
      // Giant catcher ramp (80m long, -19 deg)
      {id: 'sc-w3', type: 'wedge_double', pos: [100, 4, -340], rotY: 0, rotX: -19, scale: [11.5, 9.5, 80], arrowStyle: 'forward'},
      {id: 'sc-fin', type: 'finish', pos: [100, -16, -400], rotY: 0, scale: [20, 1, 20]},
    ],
  },

  // ========================================================================
  // EXPERT TIER (3 courses — intense, dramatic hardcore themes)
  // ========================================================================
  {
    id: 'void-surge',
    name: 'Void Surge',
    difficulty: 'Expert',
    description: 'Steep vertical dives and corkscrew banks across a crimson obsidian void.',
    killY: -125,
    theme: {...THEME_PRESETS[12].theme},
    benchmarks: [
      {name: 'PhantomEX', time: 24.5},
      {name: 'CryoDrift', time: 30.2},
      {name: 'NullVector', time: 37.8},
    ],
    blocks: [
      {id: 'vs-start', type: 'start', pos: [0, 38, 0], rotY: 0, scale: [8, 1, 10]},
      {id: 'vs-b0', type: 'boost_pad', pos: [0, 38.1, -4], rotY: 0, scale: [4, 0.5, 3], boostPower: 24},
      {id: 'vs-w1', type: 'wedge_double', pos: [0, 23, -28], rotY: 0, rotX: -20, scale: [6.5, 8.5, 50], arrowStyle: 'forward'},
      {id: 'vs-br1', type: 'boost_ring', pos: [0, 12, -62], rotY: 0, scale: [6.2, 6.2, 2], boostPower: 32},
      {id: 'vs-cv1', type: 'curved_ramp', pos: [0, 3, -94], rotY: 0, rotX: -13, scale: [6.4, 7, 46], curveAngle: 58, arrowStyle: 'none'},
      {id: 'vs-cp1', type: 'checkpoint', pos: [-26, -6, -128], rotY: 55, scale: [11, 1, 11], label: 'S1'},
      {id: 'vs-w2', type: 'wedge_right', pos: [-48, -19, -148], rotY: 55, rotX: -18, scale: [5.8, 8.2, 48], arrowStyle: 'forward'},
      {id: 'vs-br2', type: 'boost_ring', pos: [-74, -27, -170], rotY: 55, scale: [6.2, 6.2, 2], boostPower: 33},
      {id: 'vs-cv2', type: 'curved_ramp', pos: [-100, -36, -190], rotY: 55, rotX: -13, scale: [6.2, 7, 46], curveAngle: -60, arrowStyle: 'none'},
      {id: 'vs-tp1a', type: 'teleporter', pos: [-130, -45, -206], rotY: 0, scale: [7.5, 1, 7.5], linkId: 'vs1', portalRole: 'entry'},
      {id: 'vs-cp2', type: 'checkpoint', pos: [-170, 26, -210], rotY: 0, scale: [10, 1, 10], label: 'S2'},
      {id: 'vs-tp1b', type: 'teleporter', pos: [-170, 26.2, -210], rotY: 0, scale: [6, 1, 6], linkId: 'vs1', portalRole: 'exit'},
      {id: 'vs-w3', type: 'wedge_left', pos: [-178, 12, -242], rotY: 0, rotX: -19, scale: [5.8, 8.4, 52], arrowStyle: 'forward'},
      {id: 'vs-br3', type: 'boost_ring', pos: [-170, -1, -280], rotY: 0, scale: [6.4, 6.4, 2], boostPower: 34},
      {id: 'vs-w4', type: 'wedge_double', pos: [-170, -14, -314], rotY: 0, rotX: -17, scale: [6.5, 8, 52], arrowStyle: 'none'},
      {id: 'vs-fin', type: 'finish', pos: [-170, -24, -352], rotY: 0, scale: [13, 1, 13]},
    ],
  },
  {
    id: 'chromatic-zenith',
    name: 'Chromatic Zenith',
    difficulty: 'Expert',
    description: 'Triple warp-gate gauntlet lit by blazing solar flare amber & red.',
    killY: -135,
    theme: {...THEME_PRESETS[13].theme},
    benchmarks: [
      {name: 'VantaBlade', time: 26.9},
      {name: 'Solstice9', time: 33.4},
      {name: 'ZeroKelvin', time: 41.0},
    ],
    blocks: [
      {id: 'cz-start', type: 'start', pos: [0, 40, 0], rotY: 0, scale: [8, 1, 10]},
      {id: 'cz-b0', type: 'boost_pad', pos: [0, 40.1, -4], rotY: 0, scale: [4, 0.5, 3], boostPower: 25},
      {id: 'cz-w1', type: 'wedge_right', pos: [6, 25, -28], rotY: 0, rotX: -19, scale: [5.8, 8.5, 48], arrowStyle: 'forward'},
      {id: 'cz-tp1a', type: 'teleporter', pos: [0, 12, -58], rotY: 0, scale: [7.5, 1, 7.5], linkId: 'cz1', portalRole: 'entry'},
      {id: 'cz-tp1b', type: 'teleporter', pos: [80, 32, -58], rotY: 0, scale: [6.5, 1, 6.5], linkId: 'cz1', portalRole: 'exit'},
      {id: 'cz-w2', type: 'wedge_left', pos: [74, 18, -88], rotY: 0, rotX: -18, scale: [5.8, 8.2, 48], arrowStyle: 'none'},
      {id: 'cz-cp1', type: 'checkpoint', pos: [80, 7, -122], rotY: 0, scale: [11, 1, 11], label: 'S1'},
      {id: 'cz-cv1', type: 'curved_ramp', pos: [80, -3, -152], rotY: 0, rotX: -14, scale: [6.2, 7.2, 46], curveAngle: 56, arrowStyle: 'forward'},
      {id: 'cz-tp2a', type: 'teleporter', pos: [54, -14, -190], rotY: 50, scale: [7.5, 1, 7.5], linkId: 'cz2', portalRole: 'entry'},
      {id: 'cz-cp2', type: 'checkpoint', pos: [-40, 28, -190], rotY: 0, scale: [10, 1, 10], label: 'S2'},
      {id: 'cz-tp2b', type: 'teleporter', pos: [-40, 28.2, -190], rotY: 0, scale: [6, 1, 6], linkId: 'cz2', portalRole: 'exit'},
      {id: 'cz-w3', type: 'wedge_double', pos: [-40, 12, -224], rotY: 0, rotX: -20, scale: [6, 8.5, 54], arrowStyle: 'forward'},
      {id: 'cz-br1', type: 'boost_ring', pos: [-40, -3, -264], rotY: 0, scale: [6.4, 6.4, 2], boostPower: 34},
      {id: 'cz-w4', type: 'wedge_right', pos: [-32, -15, -296], rotY: 0, rotX: -15, scale: [6, 7.8, 48], arrowStyle: 'none'},
      {id: 'cz-fin', type: 'finish', pos: [-40, -22, -334], rotY: 0, scale: [13, 1, 13]},
    ],
  },
  {
    id: 'singularity-run',
    name: 'Singularity Run',
    difficulty: 'Expert',
    description: 'Flagship gauntlet etched in glitch lime across a pitch-black horizon.',
    killY: -145,
    theme: {...THEME_PRESETS[14].theme},
    benchmarks: [
      {name: 'ChronoX', time: 29.1},
      {name: 'EventHoriz', time: 36.25},
      {name: 'ApexVoid', time: 44.5},
    ],
    blocks: [
      {id: 'sr-start', type: 'start', pos: [0, 44, 0], rotY: 0, scale: [8, 1, 10]},
      {id: 'sr-b0', type: 'boost_pad', pos: [0, 44.1, -4], rotY: 0, scale: [4, 0.5, 3], boostPower: 26},
      {id: 'sr-w1', type: 'wedge_double', pos: [0, 28, -30], rotY: 0, rotX: -21, scale: [6.5, 8.5, 54], arrowStyle: 'forward'},
      {id: 'sr-br1', type: 'boost_ring', pos: [0, 14, -68], rotY: 0, scale: [6.2, 6.2, 2], boostPower: 34},
      {id: 'sr-w2', type: 'wedge_right', pos: [10, 4, -98], rotY: 0, rotX: -16, scale: [5.8, 8, 46], arrowStyle: 'none'},
      {id: 'sr-w3', type: 'wedge_left', pos: [-10, -8, -142], rotY: 0, rotX: -16, scale: [5.8, 8, 46], arrowStyle: 'none'},
      {id: 'sr-cp1', type: 'checkpoint', pos: [0, -18, -178], rotY: 0, scale: [11, 1, 11], label: 'S1'},
      {id: 'sr-cv1', type: 'curved_ramp', pos: [0, -28, -210], rotY: 0, rotX: -13, scale: [6.2, 7.2, 46], curveAngle: 58, arrowStyle: 'forward'},
      {id: 'sr-cv2', type: 'curved_ramp', pos: [-26, -38, -248], rotY: 56, rotX: -13, scale: [6.2, 7.2, 46], curveAngle: -58, arrowStyle: 'none'},
      {id: 'sr-tp1a', type: 'teleporter', pos: [-52, -48, -284], rotY: 0, scale: [7.5, 1, 7.5], linkId: 'sr1', portalRole: 'entry'},
      {id: 'sr-cp2', type: 'checkpoint', pos: [-120, 32, -284], rotY: 0, scale: [10, 1, 10], label: 'S2'},
      {id: 'sr-tp1b', type: 'teleporter', pos: [-120, 32.2, -284], rotY: 0, scale: [6, 1, 6], linkId: 'sr1', portalRole: 'exit'},
      {id: 'sr-w4', type: 'wedge_double', pos: [-120, 15, -318], rotY: 0, rotX: -20, scale: [6.4, 8.5, 56], arrowStyle: 'forward'},
      {id: 'sr-br2', type: 'boost_ring', pos: [-120, -1, -358], rotY: 0, scale: [6.4, 6.4, 2], boostPower: 36},
      {id: 'sr-w5', type: 'wedge_double', pos: [-120, -14, -394], rotY: 0, rotX: -16, scale: [7, 8, 52], arrowStyle: 'forward'},
      {id: 'sr-fin', type: 'finish', pos: [-120, -23, -432], rotY: 0, scale: [14, 1, 14]},
    ],
  },
];

// ============================================================================
// SAFE PERSISTENCE (explicitly requested PBs, HUD layouts, custom maps, runner ID)
// ============================================================================

const STORAGE_KEYS = {
  hud: 'slipstream_hud_v1',
  leaderboards: 'slipstream_lb_v1',
  customMaps: 'slipstream_maps_v1',
  ghosts: 'slipstream_ghosts_v1',
  profileId: 'slipstream_profile_id_v1',
} as const;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or sandbox restrictions gracefully.
  }
}

/** Persistent unique player profile ID seeding their procedural cyberpunk runner model. */
export function loadOrCreateProfileId(): string {
  try {
    const existing = window.localStorage.getItem(STORAGE_KEYS.profileId);
    if (existing && existing.length >= 6) return existing;
    const generated = `USR-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    window.localStorage.setItem(STORAGE_KEYS.profileId, generated);
    return generated;
  } catch {
    return `USR-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }
}

export function rerollProfileId(): string {
  const next = `USR-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`;
  try {
    window.localStorage.setItem(STORAGE_KEYS.profileId, next);
  } catch {
    // Ignore gracefully
  }
  return next;
}

export function loadHudLayout(): HudLayoutConfig {
  const stored = safeReadJson<Partial<HudLayoutConfig> | null>(STORAGE_KEYS.hud, null);
  if (!stored) return DEFAULT_HUD_LAYOUT;
  const clampFov = (val: unknown, fallback: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(60, Math.min(120, Math.round(val)))
      : fallback;
  const clampSens = (val: unknown, fallback: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(0.1, Math.min(3.0, Math.round(val * 100) / 100))
      : fallback;
  const legacySens = clampSens(stored.sensitivity, DEFAULT_HUD_LAYOUT.sensitivity);
  const mode =
    stored.inputModeOverride === 'touch' || stored.inputModeOverride === 'pc'
      ? stored.inputModeOverride
      : 'auto';
  const fpsLimit: 60 | 120 | 'unlimited' =
    stored.fpsLimit === 60 || stored.fpsLimit === 120
      ? stored.fpsLimit
      : 'unlimited';
  return {
    ...DEFAULT_HUD_LAYOUT,
    ...stored,
    sensitivity: legacySens,
    mouseSensitivity: clampSens(stored.mouseSensitivity, legacySens),
    touchSensitivity: clampSens(stored.touchSensitivity, legacySens),
    fpFov: clampFov(stored.fpFov, DEFAULT_HUD_LAYOUT.fpFov),
    tpFov: clampFov(stored.tpFov, DEFAULT_HUD_LAYOUT.tpFov),
    inputModeOverride: mode,
    autoBhop: typeof stored.autoBhop === 'boolean' ? stored.autoBhop : false,
    showFps: typeof stored.showFps === 'boolean' ? stored.showFps : false,
    fpsLimit,
    bloomEnabled: typeof stored.bloomEnabled === 'boolean' ? stored.bloomEnabled : true,
    energyRings: typeof stored.energyRings === 'boolean' ? stored.energyRings : true,
    speedLines: typeof stored.speedLines === 'boolean' ? stored.speedLines : true,
    joystick: {...DEFAULT_HUD_LAYOUT.joystick, ...(stored.joystick ?? {})},
    jump: {...DEFAULT_HUD_LAYOUT.jump, ...(stored.jump ?? {})},
    reset: {...DEFAULT_HUD_LAYOUT.reset, ...(stored.reset ?? {})},
  };
}

export function saveHudLayout(layout: HudLayoutConfig): void {
  safeWriteJson(STORAGE_KEYS.hud, layout);
}

export function loadAllLeaderboards(): Record<string, LeaderboardEntry[]> {
  return safeReadJson<Record<string, LeaderboardEntry[]>>(STORAGE_KEYS.leaderboards, {});
}

/**
 * Returns strictly the player's own locally saved Top 10 fastest runs for a course
 * (NO guessed AI rival times).
 */
export function getCourseLeaderboard(course: CourseDefinition): LeaderboardEntry[] {
  const all = loadAllLeaderboards();
  const saved = Array.isArray(all[course.id]) ? all[course.id] : [];
  return saved
    .filter((e) => e && e.isPlayer && typeof e.time === 'number' && Number.isFinite(e.time) && e.time > 0)
    .sort((a, b) => a.time - b.time)
    .slice(0, 10);
}

export function recordCourseTime(
  courseId: string,
  timeSec: number,
  playerName = 'YOU',
): {
  isNewPb: boolean;
  prevPb: number | null;
  deltaSec: number | null;
  rank: number;
  entries: LeaderboardEntry[];
} {
  const all = loadAllLeaderboards();
  const existing = (Array.isArray(all[courseId]) ? all[courseId] : []).filter(
    (e) => e && e.isPlayer && typeof e.time === 'number' && Number.isFinite(e.time) && e.time > 0,
  );
  const prevPb = existing.length > 0 ? Math.min(...existing.map((e) => e.time)) : null;
  const rounded = Math.max(0.01, Math.round(timeSec * 100) / 100);
  const deltaSec = prevPb !== null ? Math.round((rounded - prevPb) * 100) / 100 : null;
  const isNewPb = prevPb === null || rounded < prevPb;

  const nextEntry: LeaderboardEntry = {
    id: `run-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: playerName,
    time: rounded,
    date: Date.now(),
    isPlayer: true,
  };
  const updated = [...existing, nextEntry]
    .sort((a, b) => a.time - b.time)
    .slice(0, 10);
  const rankIdx = updated.findIndex((e) => e.id === nextEntry.id);
  all[courseId] = updated;
  safeWriteJson(STORAGE_KEYS.leaderboards, all);
  return {
    isNewPb,
    prevPb,
    deltaSec,
    rank: rankIdx >= 0 ? rankIdx + 1 : 0,
    entries: updated,
  };
}

export function loadCustomMaps(): CourseDefinition[] {
  const maps = safeReadJson<CourseDefinition[]>(STORAGE_KEYS.customMaps, []);
  return Array.isArray(maps) ? maps : [];
}

export function saveCustomMaps(maps: CourseDefinition[]): void {
  safeWriteJson(STORAGE_KEYS.customMaps, maps);
}

export function loadGhostForCourse(courseId: string): GhostSample[] | null {
  const all = safeReadJson<Record<string, GhostSample[]>>(STORAGE_KEYS.ghosts, {});
  const samples = all[courseId];
  return Array.isArray(samples) && samples.length > 1 ? samples : null;
}

export function saveGhostForCourse(courseId: string, samples: GhostSample[]): void {
  const all = safeReadJson<Record<string, GhostSample[]>>(STORAGE_KEYS.ghosts, {});
  const stride = samples.length > 260 ? Math.ceil(samples.length / 260) : 1;
  const compact = samples.filter((_, i) => i % stride === 0 || i === samples.length - 1);
  all[courseId] = compact;
  safeWriteJson(STORAGE_KEYS.ghosts, all);
}

// ============================================================================
// MAP CODE EXPORT / IMPORT (includes full custom theme + per-piece colors!)
// ============================================================================

const CODE_PREFIX_V2 = 'LAM1:';
const CODE_PREFIX_V1 = 'SLIP1:';

const isHex = (v: unknown): v is string =>
  typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());

export function exportCourseToCode(course: CourseDefinition): string {
  const th = course.theme;
  const hasVerifiedTime =
    Boolean(course.verified) &&
    typeof course.authorTime === 'number' &&
    Number.isFinite(course.authorTime) &&
    course.authorTime > 0;
  const payload = {
    n: course.name.slice(0, 40),
    k: course.killY,
    vf: hasVerifiedTime ? 1 : 0,
    at: hasVerifiedTime ? Math.round(course.authorTime! * 100) / 100 : undefined,
    an: hasVerifiedTime && course.authorName ? course.authorName.slice(0, 24) : undefined,
    th: th
      ? {
          n: th.name,
          cs: th.cityStyle,
          wp: th.windowPalette,
          fd: th.fogDensity,
          pr: th.prismatic ? 1 : 0,
          st: th.starry ? 1 : 0,
          hr: th.hologramRings ? 1 : 0,
          pt: th.particles,
          sz: th.skyZenith,
          sh: th.skyHorizon,
          sg: th.skyGlow,
          fg: th.fogColor,
          am: th.ambientColor,
          hs: th.hemiSkyColor,
          hg: th.hemiGroundColor,
          su: th.sunColor,
          rs: th.rampSurface,
          ne: th.neonEdge,
          oe: th.outerNeonEdge,
          bo: th.boostColor,
          cp: th.checkpointColor,
          fn: th.finishColor,
          tp: th.teleporterColor,
          mo: th.monolithColor,
          cl: th.cloudColor,
        }
      : undefined,
    b: course.blocks.map((bl) => ({
      i: bl.id,
      t: bl.type,
      p: bl.pos.map((v) => Math.round(v * 100) / 100),
      r: Math.round(bl.rotY * 10) / 10,
      x: bl.rotX ? Math.round(bl.rotX * 10) / 10 : 0,
      z: bl.rotZ ? Math.round(bl.rotZ * 10) / 10 : 0,
      s: bl.scale.map((v) => Math.round(v * 100) / 100),
      l: bl.linkId,
      pr: bl.portalRole === 'exit' ? 2 : bl.portalRole === 'entry' ? 1 : undefined,
      bp: bl.boostPower,
      ca: bl.curveAngle,
      lb: bl.label,
      ac: bl.accentColor,
      ar: bl.arrowStyle === 'forward' ? 1 : 0,
    })),
  };
  const json = JSON.stringify(payload);
  const encoded = btoa(unescape(encodeURIComponent(json)));
  return `${CODE_PREFIX_V2}${encoded}`;
}

export function importCourseFromCode(rawCode: string): CourseDefinition | null {
  try {
    const trimmed = rawCode.trim();
    let b64 = '';
    if (trimmed.startsWith(CODE_PREFIX_V2)) {
      b64 = trimmed.slice(CODE_PREFIX_V2.length);
    } else if (trimmed.startsWith(CODE_PREFIX_V1)) {
      b64 = trimmed.slice(CODE_PREFIX_V1.length);
    } else {
      return null;
    }
    const json = decodeURIComponent(escape(atob(b64)));
    const parsed = JSON.parse(json) as {
      n?: string;
      k?: number;
      vf?: number;
      at?: number;
      an?: string;
      th?: Record<string, unknown>;
      b?: Array<{
        i?: string;
        t: CourseBlock['type'];
        p: [number, number, number];
        r?: number;
        x?: number;
        z?: number;
        s?: [number, number, number];
        l?: string;
        pr?: number | string;
        bp?: number;
        ca?: number;
        lb?: string;
        ac?: string;
        ar?: number | string;
      }>;
    };
    if (!parsed || !Array.isArray(parsed.b) || parsed.b.length === 0) return null;
    const validTypes = new Set<CourseBlock['type']>([
      'start',
      'finish',
      'wedge_left',
      'wedge_right',
      'wedge_double',
      'curved_ramp',
      'flat_platform',
      'boost_ring',
      'boost_pad',
      'teleporter',
      'checkpoint',
    ]);
    const blocks: CourseBlock[] = parsed.b
      .filter((bl) => bl && validTypes.has(bl.t) && Array.isArray(bl.p) && bl.p.length === 3)
      .map((bl, idx) => ({
        id: typeof bl.i === 'string' && bl.i ? bl.i : `imp-${idx}`,
        type: bl.t,
        pos: [
          Number.isFinite(bl.p[0]) ? bl.p[0] : 0,
          Number.isFinite(bl.p[1]) ? bl.p[1] : 0,
          Number.isFinite(bl.p[2]) ? bl.p[2] : 0,
        ],
        rotY: Number.isFinite(bl.r) ? Number(bl.r) : 0,
        rotX: Number.isFinite(bl.x) ? Number(bl.x) : 0,
        rotZ: Number.isFinite(bl.z) ? Number(bl.z) : 0,
        scale:
          Array.isArray(bl.s) && bl.s.length === 3
            ? bl.s.map((raw, axisIdx) => {
                const n = Number(raw);
                const fallback = axisIdx === 1 ? 1 : 4;
                const minMag = axisIdx === 1 ? 0.2 : 0.5;
                if (!Number.isFinite(n) || n === 0) return fallback;
                return (n < 0 ? -1 : 1) * Math.max(minMag, Math.abs(n));
              }) as [number, number, number]
            : [8, 6, 32],
        linkId: typeof bl.l === 'string' ? bl.l : undefined,
        portalRole:
          bl.pr === 1 || bl.pr === 'entry'
            ? 'entry'
            : bl.pr === 2 || bl.pr === 'exit'
              ? 'exit'
              : undefined,
        boostPower:
          typeof bl.bp === 'number' && Number.isFinite(bl.bp) && bl.bp > 0
            ? bl.bp
            : undefined,
        curveAngle: typeof bl.ca === 'number' && Number.isFinite(bl.ca) ? bl.ca : undefined,
        label: typeof bl.lb === 'string' ? bl.lb : undefined,
        accentColor: isHex(bl.ac) ? bl.ac.trim() : undefined,
        // Never allow reverse/slowdown arrow types when importing codes
        arrowStyle: bl.ar === 1 || bl.ar === 'forward' ? 'forward' : 'none',
      }));
    if (blocks.length === 0) return null;

    let importedTheme: CourseColorTheme | undefined;
    if (parsed.th && typeof parsed.th === 'object') {
      const t = parsed.th;
      const d = DEFAULT_COURSE_THEME;
      const validStyles = new Set<CityStyle>([
        'midnight_cyan',
        'synthwave_sunset',
        'acid_matrix',
        'crimson_spire',
        'solar_gold',
        'ultraviolet_haze',
        'arctic_chrome',
        'neon_tokyo',
        'toxic_foundry',
        'cobalt_overdrive',
        'rose_quartz',
        'ember_core',
        'emerald_sector',
        'hyperion_void',
        'prismatic_apex',
      ]);
      const validParticles = new Set(['none', 'rain', 'digital_rain', 'embers', 'aurora']);
      const matchedPreset =
        typeof t.cs === 'string' && validStyles.has(t.cs as CityStyle)
          ? THEME_PRESETS.find((p) => p.theme.cityStyle === t.cs)?.theme
          : undefined;
      const base = matchedPreset ?? d;
      importedTheme = {
        name: typeof t.n === 'string' ? t.n.slice(0, 32) : base.name,
        cityStyle: matchedPreset?.cityStyle ?? base.cityStyle,
        windowPalette:
          Array.isArray(t.wp) && t.wp.length > 0 && t.wp.every((c) => isHex(c))
            ? (t.wp as string[]).slice(0, 4)
            : base.windowPalette,
        fogDensity:
          typeof t.fd === 'number' && Number.isFinite(t.fd)
            ? Math.max(0.0002, Math.min(0.003, t.fd))
            : base.fogDensity,
        prismatic: t.pr === 1 || (t.pr === undefined && Boolean(base.prismatic)),
        starry: t.st === 1 || (t.st === undefined && Boolean(base.starry)),
        hologramRings: t.hr === 1 || (t.hr === undefined && Boolean(base.hologramRings)),
        particles:
          typeof t.pt === 'string' && validParticles.has(t.pt)
            ? (t.pt as CourseColorTheme['particles'])
            : base.particles,
        skyZenith: isHex(t.sz) ? t.sz : base.skyZenith,
        skyHorizon: isHex(t.sh) ? t.sh : base.skyHorizon,
        skyGlow: isHex(t.sg) ? t.sg : base.skyGlow,
        fogColor: isHex(t.fg) ? t.fg : base.fogColor,
        ambientColor: isHex(t.am) ? t.am : base.ambientColor,
        hemiSkyColor: isHex(t.hs) ? t.hs : base.hemiSkyColor,
        hemiGroundColor: isHex(t.hg) ? t.hg : base.hemiGroundColor,
        sunColor: isHex(t.su) ? t.su : base.sunColor,
        rampSurface: isHex(t.rs) ? t.rs : base.rampSurface,
        neonEdge: isHex(t.ne) ? t.ne : base.neonEdge,
        outerNeonEdge: isHex(t.oe) ? t.oe : base.outerNeonEdge,
        boostColor: isHex(t.bo) ? t.bo : base.boostColor,
        checkpointColor: isHex(t.cp) ? t.cp : base.checkpointColor,
        finishColor: isHex(t.fn) ? t.fn : base.finishColor,
        teleporterColor: isHex(t.tp) ? t.tp : base.teleporterColor,
        monolithColor: isHex(t.mo) ? t.mo : base.monolithColor,
        cloudColor: isHex(t.cl) ? t.cl : base.cloudColor,
      };
    }

    const importedAuthorTime =
      typeof parsed.at === 'number' && Number.isFinite(parsed.at) && parsed.at > 0
        ? Math.round(parsed.at * 100) / 100
        : undefined;
    const isImportedVerified =
      importedAuthorTime !== undefined && (parsed.vf === 1 || parsed.vf === undefined);

    return {
      id: `custom-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      name: (parsed.n || 'Imported Course').slice(0, 40),
      difficulty: 'Custom',
      description: isImportedVerified
        ? `Verified custom surf course (Author: ${formatRunTime(importedAuthorTime)}).`
        : 'Imported custom surf course.',
      killY: typeof parsed.k === 'number' && Number.isFinite(parsed.k) ? parsed.k : -75,
      isCustom: true,
      verified: isImportedVerified,
      authorTime: isImportedVerified ? importedAuthorTime : undefined,
      authorName:
        isImportedVerified && typeof parsed.an === 'string' && parsed.an.trim()
          ? parsed.an.trim().slice(0, 24)
          : undefined,
      isImported: isImportedVerified,
      theme: importedTheme ?? {...DEFAULT_COURSE_THEME},
      blocks,
    };
  } catch {
    return null;
  }
}

export function createStarterCustomCourse(name = 'New Surf Map'): CourseDefinition {
  return {
    id: `custom-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    name,
    difficulty: 'Custom',
    description: 'Custom course built in Laminar Map Maker.',
    killY: -65,
    isCustom: true,
    verified: false,
    authorTime: undefined,
    theme: {...DEFAULT_COURSE_THEME},
    blocks: [
      {id: 'm-start', type: 'start', pos: [0, 12, 0], rotY: 0, scale: [12, 1, 12]},
      {id: 'm-w1', type: 'wedge_double', pos: [0, 6, -30], rotY: 0, rotX: -8, scale: [10, 7, 42], arrowStyle: 'forward'},
      {id: 'm-cp1', type: 'checkpoint', pos: [0, 1, -60], rotY: 0, scale: [12, 1, 12], label: 'S1'},
      {id: 'm-fin', type: 'finish', pos: [0, -2, -84], rotY: 0, scale: [14, 1, 14]},
    ],
  };
}
