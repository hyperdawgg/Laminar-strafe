// tslint:disable
/* eslint-disable */

/** 3D Vector. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3D Position as a tuple. */
export type Position3D = [number, number, number];

/** Represents an object in the 3D scene. */
export interface Entity3D {
  id: string | number;
  type?: string;
  position: Vec3 | Position3D;
  rotation?: Vec3 | Position3D;
  scale?: Vec3 | Position3D;
  velocity?: Vec3;
  active?: boolean;
  [key: string]: any;
}

/** Represents a particle in a particle system. */
export interface Particle {
  id: string | number;
  position: Vec3 | Position3D;
  velocity?: Vec3 | Position3D;
  life: number;
  maxLife: number;
  color?: string;
  size?: number;
  [key: string]: any;
}

// ============================================================================
// SLIPSTREAM SURF TYPES
// ============================================================================

export type BlockType =
  | 'start'
  | 'finish'
  | 'wedge_left'
  | 'wedge_right'
  | 'wedge_double'
  | 'curved_ramp'
  | 'flat_platform'
  | 'boost_ring'
  | 'boost_pad'
  | 'teleporter'
  | 'checkpoint';

/** Two-tier surf ramp momentum mode (strictly forward or unmarked — zero reverse slowdown types). */
export type RampArrowStyle = 'none' | 'forward';

export type CourseDifficulty =
  | 'Beginner'
  | 'Intermediate'
  | 'Advanced'
  | 'Expert'
  | 'Custom';

export interface CourseBlock {
  id: string;
  type: BlockType;
  pos: Position3D;
  /** Y rotation in degrees (0 faces -Z). */
  rotY: number;
  /** Optional X pitch tilt in degrees (positive tilts nose up, negative slopes down along -Z). */
  rotX?: number;
  /** Optional Z roll tilt in degrees (allows banking any block into a surfable slope). */
  rotZ?: number;
  scale: Position3D;
  /** For teleporter pairs (matching linkId warps one-way from entry to exit). */
  linkId?: string;
  /** Explicit one-way portal role ('entry' teleports forward to 'exit'; 'exit' is arrival-only). */
  portalRole?: 'entry' | 'exit';
  /** Speed impulse multiplier or bonus in m/s for boost blocks. */
  boostPower?: number;
  /** For curved_ramp: sweep angle in degrees (positive bends left, negative bends right). */
  curveAngle?: number;
  /** For checkpoint order label. */
  label?: string;
  /** Optional per-piece custom neon accent override hex color (e.g., '#ff00aa'). */
  accentColor?: string;
  /** Two-tier ramp surface: 'none' (standard unmarked slope gain) or 'forward' (enhanced forward-arrow gain). */
  arrowStyle?: RampArrowStyle;
}

/** Distinct architectural cityscape & atmospheric preset for each of the 15 built-in levels. */
export type CityStyle =
  | 'midnight_cyan'
  | 'synthwave_sunset'
  | 'acid_matrix'
  | 'crimson_spire'
  | 'solar_gold'
  | 'ultraviolet_haze'
  | 'arctic_chrome'
  | 'neon_tokyo'
  | 'toxic_foundry'
  | 'cobalt_overdrive'
  | 'rose_quartz'
  | 'ember_core'
  | 'emerald_sector'
  | 'hyperion_void'
  | 'prismatic_apex';

/** Complete visual color theme for a level (sky, fog, cityscape, lighting, ramps, trim, and gadgets). */
export interface CourseColorTheme {
  name?: string;
  cityStyle?: CityStyle;
  windowPalette?: string[];
  fogDensity?: number;
  prismatic?: boolean;
  starry?: boolean;
  hologramRings?: boolean;
  particles?: 'none' | 'rain' | 'digital_rain' | 'embers' | 'aurora';
  skyZenith: string;
  skyHorizon: string;
  skyGlow: string;
  fogColor: string;
  ambientColor: string;
  hemiSkyColor: string;
  hemiGroundColor: string;
  sunColor: string;
  rampSurface: string;
  neonEdge: string;
  /** Optional outer guide rail neon color for dual-tone trim. */
  outerNeonEdge?: string;
  boostColor: string;
  checkpointColor: string;
  finishColor: string;
  teleporterColor: string;
  monolithColor: string;
  cloudColor: string;
}

export interface CourseDefinition {
  id: string;
  name: string;
  difficulty: CourseDifficulty;
  description: string;
  killY: number;
  isCustom?: boolean;
  /** True only after completing an uninterrupted clear run (Start -> all Checkpoints -> Finish). */
  verified?: boolean;
  /** Official Author Time (seconds, rounded to 0.01s) recorded during clean verification run. */
  authorTime?: number;
  /** Optional display label for the map creator (embedded in share code). */
  authorName?: string;
  /** Timestamp when the course passed verification. */
  verifiedAt?: number;
  /** True when imported from a share code (preserves authorTime until edited in Map Maker). */
  isImported?: boolean;
  /** Signature visual palette for this course. */
  theme?: CourseColorTheme;
  /** Legacy field preserved for schema compatibility (unused on personal leaderboards). */
  benchmarks?: Array<{name: string; time: number}>;
  blocks: CourseBlock[];
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  time: number;
  date: number;
  isPlayer: boolean;
}

export interface RunVerificationInfo {
  clean: boolean;
  visitedCount: number;
  totalCheckpoints: number;
  respawned: boolean;
}

export interface GhostSample {
  /** Elapsed time in seconds. */
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Optional slope/lean pose for accurate visual alignment on ramps. */
  roll?: number;
  pitch?: number;
  speed?: number;
  surfing?: boolean;
  grounded?: boolean;
}

export interface ControlPositionConfig {
  /** Anchor offset in percentage of viewport width (0..100). */
  xPct: number;
  /** Anchor offset in percentage of viewport height (0..100). */
  yPct: number;
  scale: number;
  opacity: number;
}

export interface HudLayoutConfig {
  joystick: ControlPositionConfig;
  jump: ControlPositionConfig;
  reset: ControlPositionConfig;
  leftHanded: boolean;
  /** Legacy unified sensitivity (kept synced for backwards compatibility). */
  sensitivity: number;
  /** PC mouse look sensitivity multiplier (0.1..3.0, default 1.0). */
  mouseSensitivity: number;
  /** Mobile touchscreen look drag sensitivity multiplier (0.1..3.0, default 1.0). */
  touchSensitivity: number;
  dynamicFov: boolean;
  hideGhost: boolean;
  ghostOpacity: number;
  thirdPerson: boolean;
  /** Independent First-Person FOV setting in degrees (60..120, default 90). */
  fpFov: number;
  /** Independent Third-Person FOV setting in degrees (60..120, default 80). */
  tpFov: number;
  /** Auto-detect touch vs PC input, or force a specific HUD control mode. */
  inputModeOverride: 'auto' | 'touch' | 'pc';
  /** Optional hold-jump auto-bhop assist for comfortable mobile chaining. */
  autoBhop: boolean;
  /** Lightweight live FPS readout toggle. */
  showFps: boolean;
  /** Render loop FPS cap (native uncapped rAF by default). */
  fpsLimit: 60 | 120 | 'unlimited';
  /** Selective post-processing neon bloom/glow toggle (default On). */
  bloomEnabled: boolean;
  /** Optional glowing neon energy arches/rings around jump sections & checkpoints (default On). */
  energyRings: boolean;
  /** Subtle high-velocity screen-edge speed lines & peripheral streaks (default On). */
  speedLines: boolean;
}

export interface LiveTelemetry {
  speedUps: number;
  bestSpeedUps: number;
  verticalVelUps?: number;
  burstRatio?: number;
  burstConverted?: boolean;
  bhopChain?: number;
  airStrafeSynced?: boolean;
  timeSec: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  visitedCheckpointsCount?: number;
  validationClean?: boolean;
  isSurfing: boolean;
  isGripping: boolean;
  isArrowBoost?: boolean;
  isClimbing?: boolean;
  gripQuality: number;
  isGrounded: boolean;
  airDeltaUps: number;
  courseId: string;
  courseName: string;
  spectatingGhost: boolean;
}

export interface CollisionTri {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  cx: number;
  cy: number;
  cz: number;
  nx: number;
  ny: number;
  nz: number;
  /** Smooth vertex normals for continuous slope interpolation across curved/connected ramps. */
  nax: number;
  nay: number;
  naz: number;
  nbx: number;
  nby: number;
  nbz: number;
  ncx: number;
  ncy: number;
  ncz: number;
  /** Intended downward longitudinal surf direction for this ramp face. */
  fx: number;
  fy: number;
  fz: number;
  blockId: string;
  blockType: BlockType;
  /** Two-tier ramp momentum style ('none' = standard slope gain, 'forward' = enhanced arrow boost). */
  arrowStyle?: RampArrowStyle;
  /** Explicitly tagged surf surface (world-space slope angle 25°–80° from flat ground). */
  isSurfSurface: boolean;
  /** Longitudinal end-cap triangle on a wedge or curved ramp (never snags launches). */
  isEndCap?: boolean;
  /** Non-blocking pass-through trigger face (zero collision drag, lip bump, or wall push). */
  isTrigger?: boolean;
  /** Bounding box for fast broad-phase rejection. */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface TriggerVolume {
  block: CourseBlock;
  type: 'finish' | 'boost_ring' | 'boost_pad' | 'teleporter' | 'checkpoint';
  center: Position3D;
  radius: number;
  halfSize: Position3D;
  forward: Position3D;
  /** Optional inverse world quaternion [x, y, z, w] for exact oriented trigger volume checks. */
  invQuat?: [number, number, number, number];
}

export interface CompiledCourse {
  triangles: CollisionTri[];
  triggers: TriggerVolume[];
  spawnPos: Position3D;
  spawnYaw: number;
  killY: number;
  checkpoints: Array<{id: string; pos: Position3D; yaw: number; order: number}>;
  teleportersByLink: Map<string, CourseBlock[]>;
}

export type AppScreenMode = 'RUN' | 'MAP_MAKER' | 'PLAYTEST';

/** Procedurally generated unique realistic stylized cyberpunk human runner appearance descriptor. */
export interface CharacterAppearance {
  seedId: string;
  signature: string;
  /** Randomly assigned athletic human body type (same standardized physics hitbox). */
  bodyType: 'male' | 'female';
  /** Sleek full-face cyberpunk motorcycle helmet silhouette (0..5). */
  helmetStyle: number;
  /** Matching helmet livery / decal pattern (0..3). */
  helmetDecalStyle: number;
  visorStyle: number; // 0..5
  cyberArmStyle: number; // 0..5
  cyberLegStyle: number; // 0..5
  headgearStyle: number; // 0..5
  backpackStyle: number; // 0..4
  trimPattern: number; // 0..5
  /** Purely visual athletic proportions bounded strictly inside the standardized capsule hitbox. */
  heightScale: number; // 0.94..1.05
  shoulderScale: number; // 0.92..1.10
  waistRatio: number; // 0.66..0.96
  limbThickness: number; // 0.88..1.12
  buildLabel: string;
  jacketColor: string;
  underSuitColor: string;
  pantsColor: string;
  metalColor: string;
  neonPrimary: string;
  neonSecondary: string;
  skinTone: string;
  hairColor: string;
  visorGlow: string;
  /** Compact human-readable archetype tag for the UI card. */
  archetypeLabel: string;
}
