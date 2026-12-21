// tslint:disable
/* eslint-disable */
import {getConfig} from './constants';
import {
  ADHESION_MAX_NORMAL_Y,
  ADHESION_MIN_NORMAL_Y,
  FINISH_TRIGGER_HEIGHT,
  SURF_MAX_NORMAL_Y,
  SURF_MIN_NORMAL_Y,
} from './surfGeometry';
import type {
  CollisionTri,
  CompiledCourse,
  GhostSample,
  Position3D,
  RampArrowStyle,
} from './types';

/**
 * Standardized smooth rounded-capsule (pill) hitbox shared identically by EVERY player.
 * Completely decoupled from procedural visual meshes, proportions, or accessories.
 */
export const PLAYER_RADIUS = 0.5;
export const PLAYER_HEIGHT = 1.85;
export const PLAYER_EYE_HEIGHT = 1.55;
export const STANDARD_CAPSULE_COLLIDER = {
  shape: 'capsule',
  radius: PLAYER_RADIUS,
  height: PLAYER_HEIGHT,
  eyeHeight: PLAYER_EYE_HEIGHT,
} as const;

export interface SurfPlayerState {
  pos: {x: number; y: number; z: number};
  vel: {x: number; y: number; z: number};
  yaw: number;
  prevYaw: number;
  pitch: number;
  roll: number;
  /** Temporary decaying boost burst (m/s) separate from natural momentum. */
  burstSpeed: number;
  burstTimer: number;
  burstDuration: number;
  burstDirX: number;
  burstDirY: number;
  burstDirZ: number;
  burstConvertedFlash: number;
  /** Tracks incoming smoothed dive/landing impulse transfer. */
  diveConvertX: number;
  diveConvertY: number;
  diveConvertZ: number;
  airDivePeakFall: number;
  rampEntryBlend: number;
  isGrounded: boolean;
  isSurfing: boolean;
  isGripping: boolean;
  isClimbing: boolean;
  gripQuality: number;
  surfNormal: {x: number; y: number; z: number};
  surfFlow: {x: number; y: number; z: number};
  surfArrowStyle: RampArrowStyle;
  slopePitch: number;
  slopeRoll: number;
  leanRoll: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  /** Zero ground-friction landing grace window (250ms) for lossless flat landings & bhopping. */
  landingGraceTimer: number;
  /** Reference horizontal speed when post-grace linear drag began (~15-20%/s gentle linear slide). */
  groundDecelStartSpeed: number;
  bhopChain: number;
  bhopFlashTimer: number;
  /** Camera-strafe synchronization & anti-circle-strafe tracking. */
  smoothedYawRate: number;
  airSyncQuality: number;
  lastAirSyncQuality: number;
  lastStrafeSign: number;
  strafeHoldTime: number;
  wigglePenaltyTimer: number;
  lastStickAngle: number | null;
  stickSpinRate: number;
  teleportCooldown: number;
  boostCooldowns: Map<string, number>;
  checkpointIdx: number; // -1 = start pad
  visitedCheckpoints: Set<string>;
  validationClean: boolean;
  activeRespawnPos: Position3D;
  activeRespawnYaw: number;
  runTimeSec: number;
  runStarted: boolean;
  finished: boolean;
  bestSpeedUps: number;
  lastAirSpeedUps: number;
  airDeltaUps: number;
  ghostSamples: GhostSample[];
  ghostRecordTimer: number;
}

export interface SurfStepInput {
  strafeX: number; // -1 left, +1 right
  forwardY: number; // -1 forward, +1 back (screen coord: -1 = forward)
  jumpHeld: boolean;
  jumpPressedEdge: boolean;
  usingTouch: boolean;
  assistOn: boolean;
  autoBhop: boolean;
}

export interface SurfStepEvents {
  jumped: boolean;
  bhopped: boolean;
  landedFlat: boolean;
  boosted: boolean;
  teleported: boolean;
  checkpointReached: number | null;
  respawned: boolean;
  finished: boolean;
}

const DEFAULT_SPAWN_PITCH = -0.08; // Naturally sights the first ramp straight ahead
const LANDING_GRACE_WINDOW = 0.25; // 250ms zero ground-friction grace window on flat landings
const JUMP_BUFFER_WINDOW = 0.15; // 150ms jump buffer before touchdown
const GROUND_SLIDE_DRAG_FRAC_PER_SEC = 0.17; // Gentle linear drag (~17% speed loss per second after grace)
const FLAT_NORMAL_Y_THRESHOLD = SURF_MAX_NORMAL_Y; // Flat walkable floor: normal.y > cos(25°); Surf Surface range: 25°..80°
const SURF_MIN_SPEED = 1.8; // Low minimum speed threshold to engage CS:GO-style surf clipping

export function createInitialSurfState(compiled: CompiledCourse): SurfPlayerState {
  return {
    pos: {
      x: compiled.spawnPos[0],
      y: compiled.spawnPos[1],
      z: compiled.spawnPos[2],
    },
    vel: {x: 0, y: 0, z: 0},
    yaw: compiled.spawnYaw,
    prevYaw: compiled.spawnYaw,
    pitch: DEFAULT_SPAWN_PITCH,
    roll: 0,
    burstSpeed: 0,
    burstTimer: 0,
    burstDuration: 1.75,
    burstDirX: 0,
    burstDirY: 0,
    burstDirZ: -1,
    burstConvertedFlash: 0,
    diveConvertX: 0,
    diveConvertY: 0,
    diveConvertZ: 0,
    airDivePeakFall: 0,
    rampEntryBlend: 0,
    isGrounded: false,
    isSurfing: false,
    isGripping: false,
    isClimbing: false,
    gripQuality: 0,
    surfNormal: {x: 0, y: 1, z: 0},
    surfFlow: {x: 0, y: 0, z: -1},
    surfArrowStyle: 'none',
    slopePitch: 0,
    slopeRoll: 0,
    leanRoll: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    landingGraceTimer: 0,
    groundDecelStartSpeed: 0,
    bhopChain: 0,
    bhopFlashTimer: 0,
    smoothedYawRate: 0,
    airSyncQuality: 0,
    lastAirSyncQuality: 0,
    lastStrafeSign: 0,
    strafeHoldTime: 0,
    wigglePenaltyTimer: 0,
    lastStickAngle: null,
    stickSpinRate: 0,
    teleportCooldown: 0,
    boostCooldowns: new Map(),
    checkpointIdx: -1,
    visitedCheckpoints: new Set(),
    validationClean: true,
    activeRespawnPos: [...compiled.spawnPos],
    activeRespawnYaw: compiled.spawnYaw,
    runTimeSec: 0,
    runStarted: false,
    finished: false,
    bestSpeedUps: 0,
    lastAirSpeedUps: 0,
    airDeltaUps: 0,
    ghostSamples: [],
    ghostRecordTimer: 0,
  };
}

export function fullResetPlayer(state: SurfPlayerState, compiled: CompiledCourse): void {
  state.pos.x = compiled.spawnPos[0];
  state.pos.y = compiled.spawnPos[1];
  state.pos.z = compiled.spawnPos[2];
  state.vel.x = 0;
  state.vel.y = 0;
  state.vel.z = 0;
  state.yaw = compiled.spawnYaw;
  state.prevYaw = compiled.spawnYaw;
  state.pitch = DEFAULT_SPAWN_PITCH;
  state.roll = 0;
  state.burstSpeed = 0;
  state.burstTimer = 0;
  state.burstDuration = 1.75;
  state.burstDirX = 0;
  state.burstDirY = 0;
  state.burstDirZ = -1;
  state.burstConvertedFlash = 0;
  state.diveConvertX = 0;
  state.diveConvertY = 0;
  state.diveConvertZ = 0;
  state.airDivePeakFall = 0;
  state.rampEntryBlend = 0;
  state.isGrounded = false;
  state.isSurfing = false;
  state.isGripping = false;
  state.isClimbing = false;
  state.gripQuality = 0;
  state.surfArrowStyle = 'none';
  state.slopePitch = 0;
  state.slopeRoll = 0;
  state.leanRoll = 0;
  state.coyoteTimer = 0;
  state.jumpBufferTimer = 0;
  state.landingGraceTimer = 0;
  state.groundDecelStartSpeed = 0;
  state.bhopChain = 0;
  state.bhopFlashTimer = 0;
  state.smoothedYawRate = 0;
  state.airSyncQuality = 0;
  state.lastAirSyncQuality = 0;
  state.lastStrafeSign = 0;
  state.strafeHoldTime = 0;
  state.wigglePenaltyTimer = 0;
  state.lastStickAngle = null;
  state.stickSpinRate = 0;
  state.teleportCooldown = 0;
  state.boostCooldowns.clear();
  state.checkpointIdx = -1;
  state.visitedCheckpoints.clear();
  state.validationClean = true;
  state.activeRespawnPos = [...compiled.spawnPos];
  state.activeRespawnYaw = compiled.spawnYaw;
  state.runTimeSec = 0;
  state.runStarted = false;
  state.finished = false;
  state.bestSpeedUps = 0;
  state.airDeltaUps = 0;
  state.ghostSamples = [];
  state.ghostRecordTimer = 0;
}

export function respawnAtCheckpoint(state: SurfPlayerState): void {
  state.pos.x = state.activeRespawnPos[0];
  state.pos.y = state.activeRespawnPos[1] + 0.15;
  state.pos.z = state.activeRespawnPos[2];
  state.vel.x = 0;
  state.vel.y = 0;
  state.vel.z = 0;
  state.yaw = state.activeRespawnYaw;
  state.prevYaw = state.activeRespawnYaw;
  state.pitch = DEFAULT_SPAWN_PITCH;
  state.roll = 0;
  state.burstSpeed = 0;
  state.burstTimer = 0;
  state.burstDuration = 1.75;
  state.burstDirX = 0;
  state.burstDirY = 0;
  state.burstDirZ = -1;
  state.burstConvertedFlash = 0;
  state.diveConvertX = 0;
  state.diveConvertY = 0;
  state.diveConvertZ = 0;
  state.airDivePeakFall = 0;
  state.rampEntryBlend = 0;
  state.isGrounded = false;
  state.isSurfing = false;
  state.isGripping = false;
  state.isClimbing = false;
  state.gripQuality = 0;
  state.surfArrowStyle = 'none';
  state.slopePitch = 0;
  state.slopeRoll = 0;
  state.leanRoll = 0;
  state.landingGraceTimer = 0;
  state.groundDecelStartSpeed = 0;
  state.bhopChain = 0;
  state.bhopFlashTimer = 0;
  state.smoothedYawRate = 0;
  state.airSyncQuality = 0;
  state.lastAirSyncQuality = 0;
  state.lastStrafeSign = 0;
  state.strafeHoldTime = 0;
  state.wigglePenaltyTimer = 0;
  state.lastStickAngle = null;
  state.stickSpinRate = 0;
  state.teleportCooldown = 0.25;
  // Respawning mid-run interrupts a clean Start -> Finish validation run
  state.validationClean = false;
}

// ============================================================================
// CLOSEST POINT ON TRIANGLE (Allocation-free math helper)
// ============================================================================

let cpX = 0;
let cpY = 0;
let cpZ = 0;

function closestPointOnTriangle(
  px: number,
  py: number,
  pz: number,
  tri: CollisionTri,
): void {
  const abx = tri.bx - tri.ax;
  const aby = tri.by - tri.ay;
  const abz = tri.bz - tri.az;

  const acx = tri.cx - tri.ax;
  const acy = tri.cy - tri.ay;
  const acz = tri.cz - tri.az;

  const apx = px - tri.ax;
  const apy = py - tri.ay;
  const apz = pz - tri.az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    cpX = tri.ax;
    cpY = tri.ay;
    cpZ = tri.az;
    return;
  }

  const bpx = px - tri.bx;
  const bpy = py - tri.by;
  const bpz = pz - tri.bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    cpX = tri.bx;
    cpY = tri.by;
    cpZ = tri.bz;
    return;
  }

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    cpX = tri.ax + v * abx;
    cpY = tri.ay + v * aby;
    cpZ = tri.az + v * abz;
    return;
  }

  const cpx = px - tri.cx;
  const cpy = py - tri.cy;
  const cpz = pz - tri.cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    cpX = tri.cx;
    cpY = tri.cy;
    cpZ = tri.cz;
    return;
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    cpX = tri.ax + w * acx;
    cpY = tri.ay + w * acy;
    cpZ = tri.az + w * acz;
    return;
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    cpX = tri.bx + w * (tri.cx - tri.bx);
    cpY = tri.by + w * (tri.cy - tri.by);
    cpZ = tri.bz + w * (tri.cz - tri.bz);
    return;
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  cpX = tri.ax + abx * v + acx * w;
  cpY = tri.ay + aby * v + acy * w;
  cpZ = tri.az + abz * v + acz * w;
}

// Smooth normal output (allocation-free)
let snX = 0;
let snY = 1;
let snZ = 0;

/** Interpolates smooth vertex normals at (px, py, pz) on a triangle for silky curved/connected ramps. */
function sampleSmoothNormal(px: number, py: number, pz: number, tri: CollisionTri): void {
  const v0x = tri.bx - tri.ax;
  const v0y = tri.by - tri.ay;
  const v0z = tri.bz - tri.az;
  const v1x = tri.cx - tri.ax;
  const v1y = tri.cy - tri.ay;
  const v1z = tri.cz - tri.az;
  const v2x = px - tri.ax;
  const v2y = py - tri.ay;
  const v2z = pz - tri.az;
  const d00 = v0x * v0x + v0y * v0y + v0z * v0z;
  const d01 = v0x * v1x + v0y * v1y + v0z * v1z;
  const d11 = v1x * v1x + v1y * v1y + v1z * v1z;
  const d20 = v2x * v0x + v2y * v0y + v2z * v0z;
  const d21 = v2x * v1x + v2y * v1y + v2z * v1z;
  const denom = d00 * d11 - d01 * d01;
  if (Math.abs(denom) < 1e-8) {
    snX = tri.nx;
    snY = tri.ny;
    snZ = tri.nz;
    return;
  }
  const inv = 1 / denom;
  let v = (d11 * d20 - d01 * d21) * inv;
  let w = (d00 * d21 - d01 * d20) * inv;
  v = Math.max(0, Math.min(1, v));
  w = Math.max(0, Math.min(1 - v, w));
  const u = 1 - v - w;

  snX = tri.nax * u + tri.nbx * v + tri.ncx * w;
  snY = tri.nay * u + tri.nby * v + tri.ncy * w;
  snZ = tri.naz * u + tri.nbz * v + tri.ncz * w;
  const len = Math.hypot(snX, snY, snZ);
  if (len > 1e-5) {
    snX /= len;
    snY /= len;
    snZ /= len;
  } else {
    snX = tri.nx;
    snY = tri.ny;
    snZ = tri.nz;
  }
}

/**
 * Allocation-free Möller–Trumbore raycast against course triangles for 3rd-person
 * camera collision avoidance. Returns closest hit distance in [0, maxDist] or maxDist.
 */
export function raycastCourseDistance(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  compiled: CompiledCourse,
): number {
  const ex = ox + dx * maxDist;
  const ey = oy + dy * maxDist;
  const ez = oz + dz * maxDist;
  const rMinX = Math.min(ox, ex);
  const rMaxX = Math.max(ox, ex);
  const rMinY = Math.min(oy, ey);
  const rMaxY = Math.max(oy, ey);
  const rMinZ = Math.min(oz, ez);
  const rMaxZ = Math.max(oz, ez);

  let closest = maxDist;
  const tris = compiled.triangles;

  for (let i = 0; i < tris.length; i++) {
    const tri = tris[i];
    if (
      rMaxX < tri.minX ||
      rMinX > tri.maxX ||
      rMaxY < tri.minY ||
      rMinY > tri.maxY ||
      rMaxZ < tri.minZ ||
      rMinZ > tri.maxZ
    ) {
      continue;
    }

    const e1x = tri.bx - tri.ax;
    const e1y = tri.by - tri.ay;
    const e1z = tri.bz - tri.az;
    const e2x = tri.cx - tri.ax;
    const e2y = tri.cy - tri.ay;
    const e2z = tri.cz - tri.az;

    const hx = dy * e2z - dz * e2y;
    const hy = dz * e2x - dx * e2z;
    const hz = dx * e2y - dy * e2x;
    const a = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(a) < 1e-6) continue;

    const f = 1 / a;
    const sx = ox - tri.ax;
    const sy = oy - tri.ay;
    const sz = oz - tri.az;
    const u = f * (sx * hx + sy * hy + sz * hz);
    if (u < 0 || u > 1) continue;

    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const v = f * (dx * qx + dy * qy + dz * qz);
    if (v < 0 || u + v > 1) continue;

    const t = f * (e2x * qx + e2y * qy + e2z * qz);
    if (t > 0.12 && t < closest) {
      closest = t;
    }
  }
  return closest;
}

// Reusable per-step contact sets (zero GC allocations in 120Hz loop)
const _contactedCheckpointIds = new Set<string>();
let _contactedFinish = false;

// ============================================================================
// MAIN FIXED-SUBSTEP SURF SIMULATION
// Slope-Aligned Surf Physics & Ramp Adhesion:
//  - When touching a ramp/wedge and strafing INTO its slope face (Left on the
//    right side of a wedge where nx>0, Right on the left side where nx<0),
//    normal downward gravity is CANCELLED and velocity is projected parallel
//    to the ramp's surface.
//  - Downward momentum converts into smooth forward speed while adhesion keeps
//    the player snapped cleanly to the ramp face so they never slip off.
//  - Releases ONLY when the player stops strafing into it, jumps off, looks
//    sharply away (>~78 deg from ramp flow), or runs off the end of the ramp.
// ============================================================================

export function stepSurfPhysics(
  state: SurfPlayerState,
  compiled: CompiledCourse,
  input: SurfStepInput,
  dt: number,
  events: SurfStepEvents,
): void {
  if (state.finished) return;

  const gravity = getConfig('gravity');
  const groundSpeed = getConfig('groundSpeed');
  const jumpVelocity = getConfig('jumpVelocity');
  const airAccel = getConfig('airAccel');
  const airWishCap = getConfig('airWishCap');
  const groundFriction = getConfig('groundFriction');
  const maxSpeed = getConfig('maxPlayerSpeed');
  const rampScale = getConfig('surfRampScale');
  const fwdDamp = getConfig('forwardDampOnRamp');

  // Cooldown timers
  if (state.teleportCooldown > 0) state.teleportCooldown -= dt;
  if (state.bhopFlashTimer > 0) state.bhopFlashTimer = Math.max(0, state.bhopFlashTimer - dt);
  for (const [k, v] of state.boostCooldowns.entries()) {
    if (v - dt <= 0) state.boostCooldowns.delete(k);
    else state.boostCooldowns.set(k, v - dt);
  }

  // Start run timer on first movement/jump input
  const moveMag = Math.hypot(input.strafeX, input.forwardY);
  if (!state.runStarted && (moveMag > 0.08 || input.jumpHeld)) {
    state.runStarted = true;
  }
  if (state.runStarted) {
    state.runTimeSec += dt;
  }

  // Jump buffer (150ms before touchdown) & coyote time
  const coyoteWindow = input.usingTouch ? 0.16 : 0.12;
  if (input.jumpPressedEdge) {
    state.jumpBufferTimer = JUMP_BUFFER_WINDOW;
  } else if (state.jumpBufferTimer > 0) {
    state.jumpBufferTimer -= dt;
  }

  if (state.isGrounded || state.isGripping) {
    state.coyoteTimer = coyoteWindow;
  } else if (state.coyoteTimer > 0) {
    state.coyoteTimer -= dt;
  }

  // Forward/Right basis vectors from camera yaw & pitch (+Y up, -Z forward)
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  const cosP = Math.cos(state.pitch);
  const sinP = Math.sin(state.pitch);
  const lookX = fwdX * cosP;
  const lookY = sinP;
  const lookZ = fwdZ * cosP;

  // Shortest-angle yaw turn delta since previous substep (for smooth camera+stick air-strafe arcs)
  let rawYawDelta = state.yaw - state.prevYaw;
  while (rawYawDelta > Math.PI) rawYawDelta -= Math.PI * 2;
  while (rawYawDelta < -Math.PI) rawYawDelta += Math.PI * 2;
  const yawDelta = Math.max(-0.18, Math.min(0.18, rawYawDelta));
  state.prevYaw = state.yaw;

  // Smooth camera yaw angular velocity (rad/s) for synchronized air-strafe detection
  const instYawRate = yawDelta / Math.max(dt, 0.0005);
  state.smoothedYawRate +=
    (instYawRate - state.smoothedYawRate) * (1 - Math.exp(-16 * dt));

  // Track rapid left-right strafe wiggling (penalizes uncoordinated spam wiggling)
  const absStrafeRaw = Math.abs(input.strafeX);
  if (absStrafeRaw > 0.2) {
    const sign = input.strafeX > 0 ? 1 : -1;
    if (state.lastStrafeSign !== 0 && sign !== state.lastStrafeSign) {
      if (state.strafeHoldTime < 0.2) {
        state.wigglePenaltyTimer = Math.min(0.45, state.wigglePenaltyTimer + 0.18);
      }
      state.strafeHoldTime = 0;
    } else {
      state.strafeHoldTime += dt;
    }
    state.lastStrafeSign = sign;
  } else {
    state.strafeHoldTime = 0;
  }
  if (state.wigglePenaltyTimer > 0) {
    state.wigglePenaltyTimer = Math.max(0, state.wigglePenaltyTimer - dt);
  }

  // Track joystick/movement angle spin rate (detects circle-spinning without camera rotation)
  if (moveMag > 0.35) {
    const stickAngle = Math.atan2(input.forwardY, input.strafeX);
    if (state.lastStickAngle !== null) {
      let dAng = stickAngle - state.lastStickAngle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      const instSpin = Math.abs(dAng) / Math.max(dt, 0.0005);
      state.stickSpinRate +=
        (instSpin - state.stickSpinRate) * (1 - Math.exp(-10 * dt));
    }
    state.lastStickAngle = stickAngle;
  } else {
    state.lastStickAngle = null;
    state.stickSpinRate *= Math.exp(-8 * dt);
  }
  const circleSpinDetected =
    state.stickSpinRate > 2.2 && Math.abs(state.smoothedYawRate) < 0.38;

  // Compute synchronized camera + strafe quality (0..1) using a gentle progressive curve
  // yawDelta > 0 is LEFT turn, strafeX < 0 is LEFT strafe -> (-strafeX * smoothedYawRate) > 0 means synced!
  const rawSync = -input.strafeX * state.smoothedYawRate;
  let targetSync = 0;
  if (
    rawSync > 0.12 &&
    absStrafeRaw > 0.15 &&
    state.wigglePenaltyTimer <= 0.08 &&
    !circleSpinDetected
  ) {
    const turnNorm = Math.min(1, Math.max(0, (rawSync - 0.12) / 1.55));
    const absYaw = Math.abs(state.smoothedYawRate);
    const overTurnTaper =
      absYaw > 4.6 ? Math.max(0.2, 1 - (absYaw - 4.6) / 4.8) : 1;
    // Gentle progressive curve avoids sudden spikes from minor turns
    targetSync =
      Math.pow(turnNorm, 1.35) * Math.min(1, absStrafeRaw) * overTurnTaper;
  }
  const syncLerpRate = targetSync > state.airSyncQuality ? 9.5 : 14;
  state.airSyncQuality +=
    (targetSync - state.airSyncQuality) * (1 - Math.exp(-syncLerpRate * dt));

  // Dampen accidental forward input while gliding downward so thumb drift doesn't kill speed;
  // allow stronger forward assist when actively looking upward to climb a ramp!
  const forwardScale =
    state.isSurfing || state.isGripping
      ? lookY > 0.08
        ? Math.max(fwdDamp, 0.55)
        : fwdDamp
      : 1.0;
  let wishX = rightX * input.strafeX - fwdX * (input.forwardY * forwardScale);
  let wishZ = rightZ * input.strafeX - fwdZ * (input.forwardY * forwardScale);
  const wishLen = Math.hypot(wishX, wishZ);
  let wishSpeed = 0;
  if (wishLen > 0.001) {
    const clampedLen = Math.min(1, wishLen);
    wishX /= wishLen;
    wishZ /= wishLen;
    wishSpeed = groundSpeed * clampedLen;
  }

  // Unified horizontal move input vector (world XZ) — works on ANY ramp orientation
  // without checking left vs. right ramp sides!
  let moveWorldX = rightX * input.strafeX - fwdX * input.forwardY;
  let moveWorldZ = rightZ * input.strafeX - fwdZ * input.forwardY;
  const moveWorldLen = Math.hypot(moveWorldX, moveWorldZ);
  if (moveWorldLen > 1) {
    moveWorldX /= moveWorldLen;
    moveWorldZ /= moveWorldLen;
  }

  const prevTotalVelX = state.vel.x + state.burstDirX * state.burstSpeed;
  const prevTotalVelZ = state.vel.z + state.burstDirZ * state.burstSpeed;
  const prevSpeedUps = Math.hypot(prevTotalVelX, prevTotalVelZ) * rampScale;
  const wasGrounded = state.isGrounded;
  const wasGripping = state.isGripping;
  const wasClimbing = state.isClimbing;
  if (state.burstConvertedFlash > 0) {
    state.burstConvertedFlash = Math.max(0, state.burstConvertedFlash - dt);
  }

  // Jump check:
  // - Manual timing: tap Jump right before touchdown (jumpBufferTimer) or during the 135ms
  //   zero ground-friction grace window (landingGraceTimer) for a clean bhop!
  // - Auto-Bhop (optional Settings toggle): holding Jump automatically chains bhops on landing.
  const autoBhopJump = input.autoBhop && input.jumpHeld && state.isGrounded;
  const manualGroundJump = input.jumpPressedEdge && state.isGrounded;
  const bufferedJump = state.jumpBufferTimer > 0 && state.coyoteTimer > 0;
  const rampJump = input.jumpPressedEdge && state.isSurfing;
  const wantsJump = autoBhopJump || manualGroundJump || bufferedJump || rampJump;

  if (wantsJump) {
    if (state.isSurfing || wasGripping) {
      // Preserve existing upward launch lift and boost cleanly away from ramp normal
      state.vel.y = Math.max(state.vel.y + jumpVelocity * 0.35, jumpVelocity * 0.96);
      state.vel.x += state.surfNormal.x * 3.2;
      state.vel.z += state.surfNormal.z * 3.2;
      state.bhopChain = 0;
    } else {
      // Skill-based Bunny Hop (Bhop) on flat ground:
      // Jumping inside the 250ms zero-friction window preserves 100% of horizontal momentum
      // and awards a small, controlled boost when paired with a clean synchronized air-strafe.
      const inBhopWindow = state.isGrounded && state.landingGraceTimer > 0;
      const horizSpd = Math.hypot(state.vel.x, state.vel.z);
      if (inBhopWindow && horizSpd > 2.2) {
        const syncScore = Math.max(state.lastAirSyncQuality, state.airSyncQuality);
        if (syncScore > 0.18) {
          const speedTaper = Math.max(0.2, 1 - horizSpd / (maxSpeed * 1.12));
          const bhopBoost = Math.min(1.1, (0.4 + syncScore * 0.65) * speedTaper);
          const nextSpd = Math.min(maxSpeed, horizSpd + bhopBoost);
          const k = nextSpd / horizSpd;
          state.vel.x *= k;
          state.vel.z *= k;
        }
        state.bhopChain = Math.min(99, state.bhopChain + 1);
        state.bhopFlashTimer = 0.65;
        events.bhopped = true;
      }
      state.vel.y = Math.max(state.vel.y, jumpVelocity);
      state.lastAirSyncQuality = 0;
    }
    state.isGrounded = false;
    state.isSurfing = false;
    state.isGripping = false;
    state.isClimbing = false;
    state.gripQuality = 0;
    state.landingGraceTimer = 0;
    state.groundDecelStartSpeed = 0;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    events.jumped = true;
  }

  if (state.isGrounded && !wantsJump) {
    // 250ms zero ground-friction grace window: horizontal velocity (vx, vz) glides untouched!
    if (state.landingGraceTimer > 0) {
      state.landingGraceTimer = Math.max(0, state.landingGraceTimer - dt);
      state.groundDecelStartSpeed = 0;
    } else {
      // Past 250ms grace: very low linear sliding drag (<= ~17% speed loss per second),
      // NEVER clamping existing momentum down to groundSpeed or applying harsh exponential decay!
      state.bhopChain = 0;
      state.lastAirSyncQuality = 0;
      const spd = Math.hypot(state.vel.x, state.vel.z);
      if (spd > groundSpeed + 0.05) {
        if (state.groundDecelStartSpeed <= groundSpeed) {
          state.groundDecelStartSpeed = spd;
        }
        // Linear deceleration losing ~17% of entry slide speed per second
        const linearLossPerSec = Math.max(
          1.4,
          state.groundDecelStartSpeed * GROUND_SLIDE_DRAG_FRAC_PER_SEC,
        );
        const nextSpd = Math.max(groundSpeed, spd - linearLossPerSec * dt);
        if (nextSpd < spd && spd > 0.001) {
          const ratio = nextSpd / spd;
          state.vel.x *= ratio;
          state.vel.z *= ratio;
        }
      } else {
        state.groundDecelStartSpeed = 0;
        if (wishSpeed <= 0.01 && spd > 0.01) {
          // Gentle linear settle to stop when no movement key is held at walk speeds
          const stopLossPerSec = Math.max(4.0, groundSpeed * Math.max(0.5, groundFriction * 0.2));
          const nextSpd = Math.max(0, spd - stopLossPerSec * dt);
          const ratio = nextSpd / spd;
          state.vel.x *= ratio;
          state.vel.z *= ratio;
        }
      }
    }
    // Standard walking input only accelerates up to wishSpeed ceiling — NEVER caps existing momentum!
    if (wishSpeed > 0) {
      const currentSpeed = state.vel.x * wishX + state.vel.z * wishZ;
      const addSpeed = wishSpeed - currentSpeed;
      if (addSpeed > 0) {
        const accelSpeed = Math.min(8.5 * wishSpeed * dt, addSpeed);
        state.vel.x += wishX * accelSpeed;
        state.vel.z += wishZ * accelSpeed;
      }
    }
  } else if ((!state.isSurfing && !wasGripping) || wantsJump) {
    // Pure mid-air control (NEVER clamps or adds drag while actively sliding/surfing on ANY angled or curved ramp!)
    // Remember peak synchronized air-strafe quality during this airtime arc for bhop reward
    state.lastAirSyncQuality = Math.max(
      state.lastAirSyncQuality * Math.exp(-0.85 * dt),
      state.airSyncQuality,
    );

    // Record horizontal speed BEFORE steering/accel so uncoordinated inputs can NEVER multiply velocity!
    const horizBefore = Math.hypot(state.vel.x, state.vel.z);
    const cleanAirStrafe =
      state.airSyncQuality > 0.16 &&
      state.wigglePenaltyTimer <= 0.08 &&
      !circleSpinDetected;

    // 1. Source-style wish-direction acceleration (~12.5% softer base airAccel & gentle curve)
    if (wishSpeed > 0) {
      const currentSpeed = state.vel.x * wishX + state.vel.z * wishZ;
      const addSpeed = airWishCap - currentSpeed;
      if (addSpeed > 0) {
        const syncMult = cleanAirStrafe ? 0.55 + state.airSyncQuality * 0.45 : 0.42;
        const accelSpeed = Math.min(airAccel * syncMult * wishSpeed * dt, addSpeed);
        state.vel.x += wishX * accelSpeed;
        state.vel.z += wishZ * accelSpeed;
      }
    }

    // 2. Responsive horizontal air-steering (curves flight path cleanly)
    const absStrafe = Math.abs(input.strafeX);
    if (absStrafe > 0.04) {
      const directAirSteer = (input.assistOn ? 14.0 : 11.4) * input.strafeX;
      state.vel.x += rightX * directAirSteer * dt;
      state.vel.z += rightZ * directAirSteer * dt;

      // Curve existing flight momentum smoothly toward the turn
      const turnIntoStick =
        yawDelta * -input.strafeX > 0.0001
          ? yawDelta * 0.88
          : -input.strafeX * 0.85 * dt;
      if (horizBefore > 1.2 && Math.abs(turnIntoStick) > 1e-6) {
        const c = Math.cos(turnIntoStick);
        const s = Math.sin(turnIntoStick);
        const nvx = state.vel.x * c + state.vel.z * s;
        const nvz = -state.vel.x * s + state.vel.z * c;
        const afterLen = Math.hypot(nvx, nvz);
        if (afterLen > 1e-4) {
          const blendK = Math.min(1, 10 * dt);
          const nextMag = horizBefore + (afterLen - horizBefore) * blendK;
          const k = nextMag / afterLen;
          state.vel.x = nvx * k;
          state.vel.z = nvz * k;
        }
      }

      // Convert active decaying boost burst into permanent air-strafe momentum ONLY when synced!
      if (cleanAirStrafe && state.burstSpeed > 0.25 && state.burstTimer > 0) {
        const convertRate = Math.min(1, (1.9 + state.airSyncQuality * 1.4) * dt);
        const converted = Math.min(state.burstSpeed, state.burstSpeed * convertRate);
        const hLen = Math.hypot(state.vel.x, state.vel.z);
        const dirX = hLen > 0.5 ? state.vel.x / hLen : fwdX;
        const dirZ = hLen > 0.5 ? state.vel.z / hLen : fwdZ;
        state.vel.x += dirX * converted;
        state.vel.z += dirZ * converted;
        state.burstSpeed = Math.max(0, state.burstSpeed - converted);
        state.burstConvertedFlash = 0.25;
      }
    } else if (Math.abs(yawDelta) > 0.0001) {
      // Subtle passive camera-turn curve while gliding airborne so turning feels intuitive
      const passiveRot = yawDelta * 0.2;
      const c = Math.cos(passiveRot);
      const s = Math.sin(passiveRot);
      const nvx = state.vel.x * c + state.vel.z * s;
      const nvz = -state.vel.x * s + state.vel.z * c;
      state.vel.x = nvx;
      state.vel.z = nvz;
    }

    // 3. Anti-circle-strafe & uncoordinated air-gain cap:
    //    - Synced camera+strafe: progressive gentle curve allows rewarding speed growth.
    //    - Uncoordinated / spinning / wiggling without camera turn: strictly clamp to horizBefore
    //      (with gentle decay when actively circle-spinning or spam-wiggling!).
    const horizAfter = Math.hypot(state.vel.x, state.vel.z);
    if (horizAfter > 1e-4) {
      const recoveryFloor = groundSpeed * 0.92;
      let maxAllowedHoriz = Math.max(horizBefore, recoveryFloor);
      if (cleanAirStrafe) {
        const curveGain = (input.assistOn ? 5.6 : 4.4) * Math.pow(state.airSyncQuality, 1.15);
        maxAllowedHoriz = Math.min(
          maxSpeed,
          Math.max(recoveryFloor, horizBefore + curveGain * dt),
        );
      }
      if (horizAfter > maxAllowedHoriz) {
        const k = maxAllowedHoriz / horizAfter;
        state.vel.x *= k;
        state.vel.z *= k;
      }
      if (
        (circleSpinDetected || state.wigglePenaltyTimer > 0.14) &&
        horizAfter > recoveryFloor
      ) {
        const decay = Math.max(0, 1 - 0.18 * dt);
        state.vel.x *= decay;
        state.vel.z *= decay;
      }
    }

    // 4. Mid-air braking & fine landing adjustment (pull back on joystick / press S)
    if (input.forwardY > 0.12) {
      const horizSpd = Math.hypot(state.vel.x, state.vel.z);
      const brakeDrag = Math.max(0, 1 - input.forwardY * 2.1 * dt);
      state.vel.x *= brakeDrag;
      state.vel.z *= brakeDrag;
      if (state.burstSpeed > 0) {
        state.burstSpeed *= brakeDrag;
      }
      if (horizSpd < 9.0) {
        const backNudge = input.forwardY * 5.8 * dt;
        state.vel.x -= fwdX * backNudge;
        state.vel.z -= fwdZ * backNudge;
      }
    } else if (input.forwardY < -0.15) {
      // Gentle forward nudge if moving slowly mid-air so players can reach ramp lips smoothly
      const fwdDot = state.vel.x * fwdX + state.vel.z * fwdZ;
      if (fwdDot < groundSpeed * 1.1) {
        const fwdNudge = -input.forwardY * 6.0 * dt;
        state.vel.x += fwdX * fwdNudge;
        state.vel.z += fwdZ * fwdNudge;
      }
    }
  }

  // Smoothly apply any queued landing dive conversion into natural velocity
  const diveLen = Math.hypot(state.diveConvertX, state.diveConvertY, state.diveConvertZ);
  if (diveLen > 0.05) {
    const share = Math.min(1, 14 * dt);
    state.vel.x += state.diveConvertX * share;
    state.vel.y += state.diveConvertY * share;
    state.vel.z += state.diveConvertZ * share;
    state.diveConvertX -= state.diveConvertX * share;
    state.diveConvertY -= state.diveConvertY * share;
    state.diveConvertZ -= state.diveConvertZ * share;
  } else {
    state.diveConvertX = 0;
    state.diveConvertY = 0;
    state.diveConvertZ = 0;
  }

  // Smoothly decay temporary boost burst over ~1.5 - 2.0s back to natural momentum
  // (also steer burst direction slightly toward camera/input so steering is NEVER locked!)
  if (state.burstSpeed > 0.02 && state.burstTimer > 0) {
    state.burstTimer = Math.max(0, state.burstTimer - dt);
    let steerX = fwdX + rightX * input.strafeX * 0.45;
    let steerZ = fwdZ + rightZ * input.strafeX * 0.45;
    const sLen = Math.hypot(steerX, steerZ);
    if (sLen > 1e-4) {
      steerX /= sLen;
      steerZ /= sLen;
      const bAlign = Math.min(1, 7.5 * dt);
      state.burstDirX += (steerX - state.burstDirX) * bAlign;
      state.burstDirZ += (steerZ - state.burstDirZ) * bAlign;
      const bdLen = Math.hypot(state.burstDirX, state.burstDirZ);
      if (bdLen > 1e-4) {
        state.burstDirX /= bdLen;
        state.burstDirZ /= bdLen;
      }
    }
    const lifeFrac = state.burstDuration > 0 ? state.burstTimer / state.burstDuration : 0;
    const decayRate = lifeFrac < 0.25 ? 4.2 : 1.35;
    state.burstSpeed *= Math.exp(-decayRate * dt);
    state.burstDirY *= Math.exp(-4.0 * dt);
    if (state.burstTimer <= 0.01 || state.burstSpeed < 0.06) {
      state.burstSpeed = 0;
      state.burstTimer = 0;
      state.burstDirY = 0;
    }
  } else {
    state.burstSpeed = 0;
    state.burstTimer = 0;
    state.burstDirY = 0;
  }

  // Track downward velocity BEFORE cancelling gravity so entering a ramp converts
  // incoming downward fall momentum seamlessly into forward glide speed!
  const incomingFallSpeed = Math.max(0, -state.vel.y);
  if (!state.isGrounded && !state.isSurfing && incomingFallSpeed > state.airDivePeakFall) {
    state.airDivePeakFall = incomingFallSpeed;
  }

  // Track exact vertical gravity delta applied this tick so active CS:GO-style surf clipping
  // cancels 100% of perpendicular gravity with ZERO residual downward leak!
  const keepGravityCancelled = wasGripping && !wantsJump;
  let appliedGravDv = 0;
  if (!keepGravityCancelled) {
    const midAirDiveBonus =
      !state.isGrounded && !state.isSurfing && lookY < -0.18
        ? Math.min(1, (-lookY - 0.18) / 0.55) * 0.26
        : 0;
    appliedGravDv = gravity * (1 + midAirDiveBonus) * dt;
    state.vel.y += appliedGravDv;
  }

  // Clamp extreme speeds to prevent tunneling
  const totalSpd = Math.hypot(state.vel.x, state.vel.y, state.vel.z);
  if (totalSpd > maxSpeed) {
    const k = maxSpeed / totalSpd;
    state.vel.x *= k;
    state.vel.y *= k;
    state.vel.z *= k;
  }

  // Integrate position using natural velocity + any active decaying burst surge
  const burstVX = state.burstDirX * state.burstSpeed;
  const burstVY = state.burstDirY * state.burstSpeed;
  const burstVZ = state.burstDirZ * state.burstSpeed;
  state.pos.x += (state.vel.x + burstVX) * dt;
  state.pos.y += (state.vel.y + burstVY) * dt;
  state.pos.z += (state.vel.z + burstVZ) * dt;

  // Resolve capsule collision against course triangles (2 passes for crisp seams)
  const capBottomOffset = PLAYER_RADIUS;
  const capTopOffset = PLAYER_HEIGHT - PLAYER_RADIUS;

  let hitGrounded = false;
  let hitSurf = false;
  let bestSurfNx = 0;
  let bestSurfNy = 1;
  let bestSurfNz = 0;
  let bestSurfFx = 0;
  let bestSurfFy = 0;
  let bestSurfFz = -1;
  let bestSurfArrow: RampArrowStyle = 'none';
  let bestSurfScore = -2;
  let bestSurfDistSq = Number.POSITIVE_INFINITY;

  _contactedCheckpointIds.clear();
  _contactedFinish = false;

  // Small contact margin strictly for resting-on-top physical detection (zero air-volume sphere)
  const contactMargin = 0.05;
  const rContactSq = (PLAYER_RADIUS + contactMargin) * (PLAYER_RADIUS + contactMargin);
  const rPad = PLAYER_RADIUS + 0.1;
  const tris = compiled.triangles;

  for (let pass = 0; pass < 2; pass++) {
    const pMinX = state.pos.x - rPad;
    const pMaxX = state.pos.x + rPad;
    const pMinY = state.pos.y - 0.12;
    const pMaxY = state.pos.y + PLAYER_HEIGHT + 0.12;
    const pMinZ = state.pos.z - rPad;
    const pMaxZ = state.pos.z + rPad;

    for (let i = 0; i < tris.length; i++) {
      const tri = tris[i];
      if (
        pMaxX < tri.minX ||
        pMinX > tri.maxX ||
        pMaxY < tri.minY ||
        pMinY > tri.maxY ||
        pMaxZ < tri.minZ ||
        pMinZ > tri.maxZ
      ) {
        continue;
      }

      // Universal Surf Surface classification via explicit tag compiled from world-space slope (25°–80°):
      //   Surf Surface:  tri.isSurfSurface (bypasses ground-walking & steep-slope falling limits!)
      //   Flat surface:  normal.y > cos(25°)
      //   End-cap:       tri.isEndCap (non-snagging on wedge/ramp launches!)
      //   Steep wall:    normal.y < cos(80°)
      const isSurfTri = tri.isSurfSurface;
      const isFlatPlatformTri = !isSurfTri && !tri.isEndCap && tri.ny > FLAT_NORMAL_Y_THRESHOLD;
      const isFlushPadTop =
        (tri.blockType === 'checkpoint' || tri.blockType === 'teleporter') &&
        isFlatPlatformTri;

      // True 3-station smooth rounded-capsule (pill) collision along [bottom, mid, top]
      const capMidOffset = (capBottomOffset + capTopOffset) * 0.5;
      for (let s = 0; s < 3; s++) {
        const sy =
          state.pos.y +
          (s === 0 ? capBottomOffset : s === 1 ? capMidOffset : capTopOffset);
        closestPointOnTriangle(state.pos.x, sy, state.pos.z, tri);

        const dx = state.pos.x - cpX;
        const dy = sy - cpY;
        const dz = state.pos.z - cpZ;
        const distSq = dx * dx + dy * dy + dz * dz;

        // Strictly physical capsule-to-solid-platform contact detection for Checkpoints & Finish Zones!
        if (distSq <= rContactSq) {
          if (tri.blockType === 'checkpoint') {
            _contactedCheckpointIds.add(tri.blockId);
          } else if (tri.blockType === 'finish') {
            _contactedFinish = true;
          }
        }

        // Pure non-blocking pass-through trigger faces (checkpoint & teleporter sides/edges/bottom)
        if (tri.isTrigger) continue;

        // Flush Stage Beacon / Teleporter top deck behaves as a soft one-way landing surface
        if (isFlushPadTop && (state.vel.y > 0.25 || state.pos.y < tri.minY - 0.35)) {
          continue;
        }

        // Clean launch transitions off ramp end-caps: while actively surfing or climbing off a wedge
        // lip, NEVER snag or hard-bounce on the triangular end-cap!
        if (tri.isEndCap && (wasGripping || hitSurf || state.vel.y > 0.2)) {
          continue;
        }

        if (distSq >= PLAYER_RADIUS * PLAYER_RADIUS) continue;

        let nx = tri.nx;
        let ny = tri.ny;
        let nz = tri.nz;
        let dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const dotFace = dx * tri.nx + dy * tri.ny + dz * tri.nz;
          if (dotFace < -0.15) continue;

          if (isSurfTri) {
            // Interpolated world-space slope normal clamped inside 25°–80° so wedge crests never
            // falsely report as flat ground or vertical walls!
            sampleSmoothNormal(cpX, cpY, cpZ, tri);
            if (snY >= ADHESION_MIN_NORMAL_Y && snY <= ADHESION_MAX_NORMAL_Y) {
              nx = snX;
              ny = snY;
              nz = snZ;
            } else {
              nx = tri.nx;
              ny = tri.ny;
              nz = tri.nz;
            }
          } else if (isFlatPlatformTri) {
            nx = 0;
            ny = 1;
            nz = 0;
          } else if (dotFace > dist * 0.55) {
            nx = tri.nx;
            ny = tri.ny;
            nz = tri.nz;
          } else {
            nx = dx / dist;
            ny = dy / dist;
            nz = dz / dist;
          }
        } else {
          dist = 0;
        }

        const penetration = PLAYER_RADIUS - dist;
        if (penetration <= 0) continue;

        // Smooth step-up over minor vertical seam lips (<= 0.42m) on flat transitions only.
        if (
          !isSurfTri &&
          !isFlatPlatformTri &&
          !tri.isEndCap &&
          !tri.isTrigger &&
          !wasGripping &&
          !hitSurf &&
          s === 0 &&
          tri.maxY - state.pos.y > 0 &&
          tri.maxY - state.pos.y <= 0.42 &&
          Math.abs(state.vel.y) < 3.5 &&
          tri.blockType !== 'wedge_double' &&
          tri.blockType !== 'wedge_left' &&
          tri.blockType !== 'wedge_right' &&
          tri.blockType !== 'curved_ramp'
        ) {
          state.pos.y += tri.maxY - state.pos.y + 0.01;
          if (state.vel.y < 0) state.vel.y = 0;
          hitGrounded = true;
          continue;
        }

        if (isFlatPlatformTri && ny > FLAT_NORMAL_Y_THRESHOLD) {
          // Flat floor / Stage Beacon impact: ONLY zero downward vy — vx/vz 100% untouched!
          if (s === 0) {
            state.pos.y += Math.max(0, cpY - state.pos.y);
          } else {
            state.pos.y += Math.max(0, cpY + PLAYER_RADIUS - sy);
          }
          if (state.vel.y < 0) {
            state.vel.y = 0;
          }
          hitGrounded = true;
          continue;
        }

        // Push capsule cleanly out from slope/wall without creating artificial bounce
        state.pos.x += nx * penetration;
        state.pos.y += ny * penetration;
        state.pos.z += nz * penetration;

        const vn = state.vel.x * nx + state.vel.y * ny + state.vel.z * nz;

        if (isSurfTri) {
          // ==================================================================
          // CS:GO-STYLE NORMAL-BASED SURF CLIPPING:
          // Clip velocity straight onto the ramp's 3D surface plane with ZERO
          // bouncing and ZERO speed loss (preserve full 3D momentum magnitude!).
          // ==================================================================
          const preSpeed = Math.hypot(state.vel.x, state.vel.y, state.vel.z);
          if (vn < 0) {
            state.vel.x -= nx * vn;
            state.vel.y -= ny * vn;
            state.vel.z -= nz * vn;
            const postSpeed = Math.hypot(state.vel.x, state.vel.y, state.vel.z);
            if (postSpeed > 0.25 && postSpeed < preSpeed) {
              const keep = preSpeed / postSpeed;
              state.vel.x *= keep;
              state.vel.y *= keep;
              state.vel.z *= keep;
            }
          }
          hitSurf = true;

          // Score candidate face purely via move input directed toward -normal and previous normal continuity
          // (zero left-side vs. right-side branching!).
          const pressIntoTri = -(moveWorldX * nx + moveWorldZ * nz);
          const inputBonus = pressIntoTri > 0.02 ? 0.55 : pressIntoTri < -0.1 ? -0.25 : 0;
          const contScore =
            (wasGripping || state.isSurfing
              ? nx * state.surfNormal.x +
                ny * state.surfNormal.y +
                nz * state.surfNormal.z
              : ny * 0.45) + inputBonus;
          const nearApexTie = Math.abs(distSq - bestSurfDistSq) <= 0.03;
          const isCloserContact = distSq + 0.001 < bestSurfDistSq;
          if (
            bestSurfScore < -1 ||
            (nearApexTie
              ? contScore > bestSurfScore
              : isCloserContact && contScore >= bestSurfScore - 0.35)
          ) {
            bestSurfDistSq = distSq;
            bestSurfScore = contScore;
            bestSurfNx = nx;
            bestSurfNy = ny;
            bestSurfNz = nz;
            bestSurfFx = tri.fx;
            bestSurfFy = tri.fy;
            bestSurfFz = tri.fz;
            bestSurfArrow = tri.arrowStyle === 'forward' ? 'forward' : 'none';
          }
        } else {
          // Steep vertical wall / structural edge: slide cleanly along tangent with zero bounce near ramp lips
          if (vn < 0) {
            const nearRampLip =
              wasGripping ||
              hitSurf ||
              tri.isEndCap ||
              state.pos.y >= tri.maxY - 1.35;
            const wallDamp = nearRampLip ? 1.0 : input.assistOn ? 1.0 : 1.04;
            state.vel.x -= nx * vn * wallDamp;
            state.vel.y -= ny * vn;
            state.vel.z -= nz * vn * wallDamp;
          }
        }
      }
    }
  }

  // ============================================================================
  // POSITION-ONLY SEAM CONTACT PROBE (CS:GO style — NO inward velocity impulse!):
  // Bridges tiny segment seams on curved ramps/wedges ONLY while actively moving
  // with speed and pressing into/along the ramp. Never pulls downward on launches!
  // ============================================================================
  const preHorizTotal = Math.hypot(
    state.vel.x + state.burstDirX * state.burstSpeed,
    state.vel.z + state.burstDirZ * state.burstSpeed,
  );
  const preSpeedTotal = Math.hypot(
    state.vel.x + state.burstDirX * state.burstSpeed,
    state.vel.y + state.burstDirY * state.burstSpeed,
    state.vel.z + state.burstDirZ * state.burstSpeed,
  );
  const prevPressInto = -(moveWorldX * state.surfNormal.x + moveWorldZ * state.surfNormal.z);
  const stillEngagedPrev =
    moveMag > 0.08 &&
    (prevPressInto > 0.02 || (input.forwardY < -0.1 && prevPressInto > -0.18));
  const speedEnoughSnap =
    preHorizTotal >= SURF_MIN_SPEED || (preSpeedTotal >= SURF_MIN_SPEED && lookY > 0.05);

  const launchingUpward =
    (wasClimbing && state.vel.y > 1.2) ||
    (state.vel.y > 1.8 && lookY > 0.06);

  if (
    !hitSurf &&
    !hitGrounded &&
    wasGripping &&
    stillEngagedPrev &&
    speedEnoughSnap &&
    !wantsJump &&
    !launchingUpward
  ) {
    const snapReach = PLAYER_RADIUS + 0.48;
    const sPad = snapReach + 0.08;
    let bestSnapDist = snapReach;
    let snapTri: CollisionTri | null = null;
    let snapCpX = 0;
    let snapCpY = 0;
    let snapCpZ = 0;
    let snapSphereY = 0;

    const pMinX = state.pos.x - sPad;
    const pMaxX = state.pos.x + sPad;
    const pMinY = state.pos.y - 0.55;
    const pMaxY = state.pos.y + PLAYER_HEIGHT + 0.35;
    const pMinZ = state.pos.z - sPad;
    const pMaxZ = state.pos.z + sPad;

    for (let i = 0; i < tris.length; i++) {
      const tri = tris[i];
      if (!tri.isSurfSurface) continue;
      if (
        pMaxX < tri.minX ||
        pMinX > tri.maxX ||
        pMaxY < tri.minY ||
        pMinY > tri.maxY ||
        pMaxZ < tri.minZ ||
        pMinZ > tri.maxZ
      ) {
        continue;
      }
      const nAlign =
        tri.nx * state.surfNormal.x +
        tri.ny * state.surfNormal.y +
        tri.nz * state.surfNormal.z;
      if (nAlign < 0.38) continue;

      const sy = state.pos.y + capBottomOffset;
      closestPointOnTriangle(state.pos.x, sy, state.pos.z, tri);
      const dx = state.pos.x - cpX;
      const dy = sy - cpY;
      const dz = state.pos.z - cpZ;
      const dotFace = dx * tri.nx + dy * tri.ny + dz * tri.nz;
      if (dotFace < -0.1) continue;
      const d = Math.hypot(dx, dy, dz);
      if (d < bestSnapDist) {
        bestSnapDist = d;
        snapTri = tri;
        snapCpX = cpX;
        snapCpY = cpY;
        snapCpZ = cpZ;
        snapSphereY = sy;
      }
    }

    if (snapTri) {
      const dx = state.pos.x - snapCpX;
      const dy = snapSphereY - snapCpY;
      const dz = state.pos.z - snapCpZ;
      // Never snap downward if launching upward off a top spine/edge!
      if (!(state.vel.y > 0.6 && dy > 0.05)) {
        const targetOffset = PLAYER_RADIUS - 0.01;
        if (bestSnapDist > targetOffset && bestSnapDist > 1e-4) {
          const pull = ((bestSnapDist - targetOffset) / bestSnapDist) * Math.min(1, 22 * dt);
          state.pos.x -= dx * pull;
          state.pos.y -= dy * pull;
          state.pos.z -= dz * pull;
        }
        sampleSmoothNormal(snapCpX, snapCpY, snapCpZ, snapTri);
        hitSurf = true;
        if (snY >= ADHESION_MIN_NORMAL_Y && snY <= ADHESION_MAX_NORMAL_Y) {
          bestSurfNx = snX;
          bestSurfNy = snY;
          bestSurfNz = snZ;
        } else {
          bestSurfNx = snapTri.nx;
          bestSurfNy = snapTri.ny;
          bestSurfNz = snapTri.nz;
        }
        bestSurfFx = snapTri.fx;
        bestSurfFy = snapTri.fy;
        bestSurfFz = snapTri.fz;
        bestSurfArrow = snapTri.arrowStyle === 'forward' ? 'forward' : 'none';
      }
    }
  }

  // Smooth downward ground/ramp-to-flat snap probe:
  // Keeps rounded capsule bottom glued smoothly across minor seams when transitioning
  // from angled surf wedges or flat decks onto slightly lower platforms (never snags or pops).
  if (!hitGrounded && !hitSurf && !wantsJump && !launchingUpward && (wasGrounded || (wasGripping && state.vel.y <= 0.6))) {
    const downReach = 0.42;
    const pMinX = state.pos.x - PLAYER_RADIUS;
    const pMaxX = state.pos.x + PLAYER_RADIUS;
    const pMinY = state.pos.y - downReach;
    const pMaxY = state.pos.y + PLAYER_RADIUS + 0.1;
    const pMinZ = state.pos.z - PLAYER_RADIUS;
    const pMaxZ = state.pos.z + PLAYER_RADIUS;
    let bestSnapGap = downReach;
    let snapY = state.pos.y;
    let foundFlat = false;

    for (let i = 0; i < tris.length; i++) {
      const tri = tris[i];
      if (tri.isTrigger || tri.ny <= FLAT_NORMAL_Y_THRESHOLD) continue;
      if (
        pMaxX < tri.minX ||
        pMinX > tri.maxX ||
        pMaxY < tri.minY ||
        pMinY > tri.maxY ||
        pMaxZ < tri.minZ ||
        pMinZ > tri.maxZ
      ) {
        continue;
      }
      closestPointOnTriangle(state.pos.x, state.pos.y + capBottomOffset, state.pos.z, tri);
      const horizDist = Math.hypot(state.pos.x - cpX, state.pos.z - cpZ);
      const gap = state.pos.y - cpY;
      if (horizDist <= PLAYER_RADIUS * 0.92 && gap >= -0.02 && gap < bestSnapGap) {
        bestSnapGap = gap;
        snapY = cpY;
        foundFlat = true;
      }
    }

    if (foundFlat) {
      state.pos.y += (snapY - state.pos.y) * Math.min(1, 24 * dt);
      if (state.vel.y < 0) state.vel.y = 0;
      hitGrounded = true;
    }
  }

  // Whenever contacting ANY 15°–75° surfable slope, surf physics takes precedence over flat ground
  // friction so seam touches never clamp horizontal velocity to base walk speed!
  state.isSurfing = hitSurf && !wantsJump;
  state.isGrounded = hitGrounded && !hitSurf;

  // ============================================================================
  // CAMERA-DIRECTED 3D SLOPE SURFING, UPWARD CLIMB & MOMENTUM-TO-LIFT:
  // While touching an angled wedge, ramp, or curved slope and strafing INTO it:
  //  - Project the camera's 3D look vector (lookX, lookY, lookZ) onto the ramp
  //    plane so looking upward steers & carries the player UP the incline!
  //  - Redirect accumulated horizontal surf speed along that 3D ramp tangent,
  //    directly converting horizontal momentum into upward vertical velocity (vel.y).
  //  - Balance gravity naturally: slow speed or downward look lets gravity pull
  //    downward and build forward speed; high speed + upward look overcomes
  //    gravity to climb rapidly and launch cleanly off the top edge/lip.
  //  - On leaving the ramp (end/top edge/jump/release), full 3D velocity is
  //    preserved untouched for realistic parabolic airtime arcs!
  // ============================================================================
  let gripping = false;
  let climbing = false;
  let gripQuality = 0;

  if (state.isSurfing) {
    // Use the EXACT dynamic triangle/face normal at the player's current contact point every tick
    // (zero lag on curved or twisted ramps; visual camera roll & lean are smoothed separately below!).
    const sNLen = Math.hypot(bestSurfNx, bestSurfNy, bestSurfNz);
    if (sNLen > 1e-4) {
      bestSurfNx /= sNLen;
      bestSurfNy /= sNLen;
      bestSurfNz /= sNLen;
    }
    state.surfNormal.x = bestSurfNx;
    state.surfNormal.y = bestSurfNy;
    state.surfNormal.z = bestSurfNz;
    state.surfFlow.x = bestSurfFx;
    state.surfFlow.y = bestSurfFy;
    state.surfFlow.z = bestSurfFz;
    state.surfArrowStyle = bestSurfArrow;
    const isForwardArrowRamp = bestSurfArrow === 'forward';

    // 1. Project camera's 3D look vector onto the ramp surface plane
    const lDotN = lookX * bestSurfNx + lookY * bestSurfNy + lookZ * bestSurfNz;
    let aimX = lookX - bestSurfNx * lDotN;
    let aimY = lookY - bestSurfNy * lDotN;
    let aimZ = lookZ - bestSurfNz * lDotN;
    const aimLen = Math.hypot(aimX, aimY, aimZ);
    if (aimLen > 1e-4) {
      aimX /= aimLen;
      aimY /= aimLen;
      aimZ /= aimLen;
    } else {
      aimX = bestSurfFx;
      aimY = bestSurfFy;
      aimZ = bestSurfFz;
    }

    // 2. Horizontal alignment check so strafing forward or steeply up-slope keeps grip,
    //    only releasing if looking sharply backward/away from the ramp.
    const flowHLen = Math.hypot(bestSurfFx, bestSurfFz);
    const flowHx = flowHLen > 0.001 ? bestSurfFx / flowHLen : fwdX;
    const flowHz = flowHLen > 0.001 ? bestSurfFz / flowHLen : fwdZ;
    const fwdAlign = fwdX * flowHx + fwdZ * flowHz;

    // 3. Universal CS:GO-Style Surf Clipping Check (NO left-side vs. right-side checks!):
    //    Simply compute dot product of full move input toward the negative surface normal.
    //    Works identically on left, right, double, curved, rotated, or mirrored ramps!
    const pressIntoRamp = -(moveWorldX * bestSurfNx + moveWorldZ * bestSurfNz);
    const hasMoveInput = moveMag > 0.08;
    const pressingIntoOrAlong =
      pressIntoRamp > 0.02 ||
      (hasMoveInput && pressIntoRamp > -0.18 && (input.forwardY < -0.1 || Math.abs(input.strafeX) > 0.1));

    const currentHorizSpeed = Math.hypot(
      state.vel.x + state.burstDirX * state.burstSpeed,
      state.vel.z + state.burstDirZ * state.burstSpeed,
    );
    const currentSpeed3D = Math.hypot(
      state.vel.x + state.burstDirX * state.burstSpeed,
      state.vel.y + state.burstDirY * state.burstSpeed,
      state.vel.z + state.burstDirZ * state.burstSpeed,
    );
    const aimingUpSlope = aimY > 0.03;
    const speedAboveMin =
      currentHorizSpeed >= SURF_MIN_SPEED || (currentSpeed3D >= SURF_MIN_SPEED && aimingUpSlope);
    const notLookingAway =
      aimingUpSlope || fwdAlign > (input.assistOn ? -0.4 : -0.2);

    // 4. Universal gravity decomposition along the TRUE slope plane:
    //    g = (0, gravity, 0), g_tangent = g - normal * dot(g, normal)
    const gDotN = gravity * bestSurfNy;
    const gTanX = -bestSurfNx * gDotN;
    const gTanY = gravity - bestSurfNy * gDotN;
    const gTanZ = -bestSurfNz * gDotN;
    const gTanMag = Math.hypot(gTanX, gTanY, gTanZ);

    // Undo the EXACT vertical gravity delta applied before collision (zero leftover downward leak!)
    state.vel.y -= appliedGravDv;

    if (speedAboveMin && pressingIntoOrAlong && notLookingAway) {
      gripping = true;
      state.rampEntryBlend = Math.min(1, state.rampEntryBlend + 10 * dt);
      const pressScore = Math.max(0, Math.min(1, (pressIntoRamp + 0.12) / 0.72));
      const alignScore = aimingUpSlope
        ? 0.92
        : Math.max(0.35, Math.min(1, (fwdAlign + 0.15) / 0.95));
      gripQuality = Math.min(1, pressScore * 0.58 + alignScore * 0.42);

      // 100% immediate CS:GO-style velocity plane clipping (ZERO sideways slip, ZERO bounce!)
      // Preserves full incoming 3D speed magnitude cleanly onto the ramp surface plane.
      const preClipSpeed = Math.hypot(state.vel.x, state.vel.y, state.vel.z);
      const vn =
        state.vel.x * bestSurfNx +
        state.vel.y * bestSurfNy +
        state.vel.z * bestSurfNz;
      state.vel.x -= bestSurfNx * vn;
      state.vel.y -= bestSurfNy * vn;
      state.vel.z -= bestSurfNz * vn;
      const postClipSpeed = Math.hypot(state.vel.x, state.vel.y, state.vel.z);
      if (postClipSpeed > 0.2 && postClipSpeed < preClipSpeed) {
        const keep = preClipSpeed / postClipSpeed;
        state.vel.x *= keep;
        state.vel.y *= keep;
        state.vel.z *= keep;
      }

      // Downward Dive-to-Momentum Landing Conversion:
      const isDownwardRamp = bestSurfFy < -0.04 || aimY < -0.04;
      const effectiveFall = Math.max(incomingFallSpeed, state.airDivePeakFall * 0.85);
      if (!wasGripping && effectiveFall > 1.2 && !aimingUpSlope && isDownwardRamp) {
        const diveFactor = Math.max(0, Math.min(1, (-lookY - 0.04) / 0.42));
        const conversionRatio = 0.56 + diveFactor * 0.54 + gripQuality * 0.14;
        const converted = Math.min(20, effectiveFall * conversionRatio);
        state.diveConvertX += aimX * converted;
        state.diveConvertY += aimY * converted * 0.72;
        state.diveConvertZ += aimZ * converted;
      }
      state.airDivePeakFall = 0;

      // Active Boost Burst Conversion on Downward Slopes:
      if (state.burstSpeed > 0.25 && state.burstTimer > 0 && isDownwardRamp) {
        const steepFactor = Math.max(0.25, Math.min(1, (-Math.min(aimY, bestSurfFy)) / 0.32));
        const diveAlign = Math.max(0.2, Math.min(1, (-lookY + 0.05) / 0.4));
        const convertRate = Math.min(1, (2.4 + steepFactor * 3.2 + diveAlign * 1.4) * dt);
        const banked = Math.min(state.burstSpeed, state.burstSpeed * convertRate);
        state.vel.x += aimX * banked;
        state.vel.y += aimY * banked;
        state.vel.z += aimZ * banked;
        state.burstSpeed = Math.max(0, state.burstSpeed - banked);
        state.burstConvertedFlash = 0.28;
      }

      const planeSpeed = Math.hypot(state.vel.x, state.vel.y, state.vel.z);

      // Free Camera-Guided 3D Velocity Steering along the ramp surface plane:
      // Looking UP carries momentum smoothly up the slope and launches off the top edge;
      // looking DOWN channels velocity downward for rapid acceleration!
      if (planeSpeed > 0.2) {
        const steerRate = (aimingUpSlope ? 13.0 : 9.5) + gripQuality * 6.0;
        const blend = Math.min(1, steerRate * dt);
        let nx = state.vel.x + (aimX * planeSpeed - state.vel.x) * blend;
        let ny = state.vel.y + (aimY * planeSpeed - state.vel.y) * blend;
        let nz = state.vel.z + (aimZ * planeSpeed - state.vel.z) * blend;
        const nDot = nx * bestSurfNx + ny * bestSurfNy + nz * bestSurfNz;
        nx -= bestSurfNx * nDot;
        ny -= bestSurfNy * nDot;
        nz -= bestSurfNz * nDot;
        const nextLen = Math.hypot(nx, ny, nz);
        if (nextLen > 1e-4) {
          const k = planeSpeed / nextLen;
          state.vel.x = nx * k;
          state.vel.y = ny * k;
          state.vel.z = nz * k;
        }
      }

      // Apply gravity ONLY along the camera-aimed ramp tangent (sideways-slip gravity is CANCELLED!):
      if (aimingUpSlope) {
        const climbGravScale = input.assistOn ? 0.34 : 0.46;
        // Project decelerating climb gravity purely along aim so it never pulls sideways off the ramp!
        const climbLoss = gTanMag * Math.max(0.15, aimY) * climbGravScale * dt;
        state.vel.x -= aimX * climbLoss;
        state.vel.y -= aimY * climbLoss;
        state.vel.z -= aimZ * climbLoss;

        if (input.forwardY < -0.15) {
          const push = -input.forwardY * 6.8 * dt;
          state.vel.x += aimX * push;
          state.vel.y += aimY * push;
          state.vel.z += aimZ * push;
        }
        climbing = state.vel.y > 0.9;
      } else {
        // Looking level or downward: channel slope gravity directly into forward acceleration!
        // Two-tier momentum: unmarked = baseline g_tangent gain; forward-arrow = boosted gain!
        const gTanAlongAim = gTanX * aimX + gTanY * aimY + gTanZ * aimZ;
        const divePitchBonus = Math.max(0, -lookY - 0.03) * 0.78;
        const baseAccel =
          Math.max(gTanAlongAim, gTanMag * (0.52 + gripQuality * 0.4)) *
          (1 + divePitchBonus);
        const arrowAlign = Math.max(
          0,
          aimX * bestSurfFx + aimY * bestSurfFy + aimZ * bestSurfFz,
        );
        const forwardArrowBoost = isForwardArrowRamp
          ? (baseAccel * 0.45 + 6.5) * Math.max(0.35, arrowAlign)
          : 0;
        const accelForward = baseAccel + forwardArrowBoost;
        state.vel.x += aimX * accelForward * dt;
        state.vel.y += aimY * accelForward * dt;
        state.vel.z += aimZ * accelForward * dt;
      }
    } else {
      // Idle Fall-Off: speed near zero OR stopped pressing into/along the ramp.
      // Immediately STOP canceling gravity so they slide & fall off the ramp naturally!
      state.airDivePeakFall = 0;
      state.rampEntryBlend = Math.max(0, state.rampEntryBlend - 12 * dt);
      state.vel.x += gTanX * dt;
      state.vel.y += gTanY * dt;
      state.vel.z += gTanZ * dt;
    }

    // Surface slope pitch & roll in player local space for visual character alignment
    const localNx = bestSurfNx * rightX + bestSurfNz * rightZ;
    const localNz = bestSurfNx * fwdX + bestSurfNz * fwdZ;
    const targetSlopePitch = Math.atan2(localNz, Math.max(0.15, bestSurfNy)) * 0.7;
    const targetSlopeRoll = -Math.atan2(localNx, Math.max(0.15, bestSurfNy)) * 0.7;
    state.slopePitch += (targetSlopePitch - state.slopePitch) * Math.min(1, 14 * dt);
    state.slopeRoll += (targetSlopeRoll - state.slopeRoll) * Math.min(1, 14 * dt);
  } else {
    state.surfArrowStyle = 'none';
    if (hitGrounded) {
      state.airDivePeakFall = 0;
    }
    state.rampEntryBlend = Math.max(0, state.rampEntryBlend - 5 * dt);
    state.slopePitch += (0 - state.slopePitch) * Math.min(1, 8 * dt);
    state.slopeRoll += (0 - state.slopeRoll) * Math.min(1, 8 * dt);
  }

  state.isGripping = gripping;
  state.isClimbing = climbing;
  state.gripQuality = gripQuality;

  if (state.isGrounded && !wasGrounded) {
    // Open the 250ms zero-friction landing grace window (vx and vz are already 100% untouched!)
    state.landingGraceTimer = LANDING_GRACE_WINDOW;
    state.groundDecelStartSpeed = 0;

    // Fire buffered / Auto-Bhop jump immediately on the exact touchdown substep (zero wasted frame!)
    if ((input.autoBhop && input.jumpHeld) || state.jumpBufferTimer > 0) {
      const horizSpd = Math.hypot(state.vel.x, state.vel.z);
      if (horizSpd > 2.2) {
        const syncScore = Math.max(state.lastAirSyncQuality, state.airSyncQuality);
        if (syncScore > 0.18) {
          const speedTaper = Math.max(0.2, 1 - horizSpd / (maxSpeed * 1.12));
          const bhopBoost = Math.min(1.1, (0.4 + syncScore * 0.65) * speedTaper);
          const nextSpd = Math.min(maxSpeed, horizSpd + bhopBoost);
          const k = nextSpd / horizSpd;
          state.vel.x *= k;
          state.vel.z *= k;
        }
        state.bhopChain = Math.min(99, state.bhopChain + 1);
        state.bhopFlashTimer = 0.65;
        events.bhopped = true;
      }
      state.vel.y = Math.max(state.vel.y, jumpVelocity);
      state.isGrounded = false;
      state.landingGraceTimer = 0;
      state.jumpBufferTimer = 0;
      state.coyoteTimer = 0;
      state.lastAirSyncQuality = 0;
      events.jumped = true;
    } else if (state.vel.y <= 0.1) {
      events.landedFlat = true;
    }
  } else if (!state.isGrounded) {
    state.groundDecelStartSpeed = 0;
  }

  // Smooth lateral lean roll from air-strafing + bank tilt on slopes
  const targetLeanRoll = -input.strafeX * (state.isSurfing ? 0.18 : 0.14);
  state.leanRoll += (targetLeanRoll - state.leanRoll) * Math.min(1, 12 * dt);

  let targetCamRoll = 0;
  if (state.isSurfing) {
    const rightDot = state.surfNormal.x * rightX + state.surfNormal.z * rightZ;
    targetCamRoll = Math.max(-0.12, Math.min(0.12, -rightDot * (gripping ? 0.13 : 0.08)));
  }
  state.roll += (targetCamRoll - state.roll) * Math.min(1, 10 * dt);

  // Track total combined velocity stats (natural momentum + active decaying burst)
  const totalVelX = state.vel.x + state.burstDirX * state.burstSpeed;
  const totalVelZ = state.vel.z + state.burstDirZ * state.burstSpeed;
  const horizSpeedUps = Math.hypot(totalVelX, totalVelZ) * rampScale;
  if (horizSpeedUps > state.bestSpeedUps) state.bestSpeedUps = horizSpeedUps;
  state.airDeltaUps = ((horizSpeedUps - prevSpeedUps) / Math.max(dt, 0.001)) * 0.08;

  // Strictly physical-contact Checkpoints & Finish Zones (NO proximity sphere or air-volume triggers!)
  if (_contactedCheckpointIds.size > 0) {
    for (let i = 0; i < compiled.checkpoints.length; i++) {
      const cp = compiled.checkpoints[i];
      if (_contactedCheckpointIds.has(cp.id)) {
        state.visitedCheckpoints.add(cp.id);
        if (i > state.checkpointIdx) {
          state.checkpointIdx = i;
          state.activeRespawnPos = [...cp.pos];
          state.activeRespawnYaw = cp.yaw;
          events.checkpointReached = i + 1;
        }
      }
    }
  }

  if (_contactedFinish && !state.finished) {
    state.finished = true;
    events.finished = true;
  }

  // Pure non-blocking trigger volumes (checkpoints, boost rings/pads, teleporters — zero collision drag!)
  const triggerBoostScale = input.assistOn ? 1.15 : 1.0;
  const px = state.pos.x;
  const py = state.pos.y + PLAYER_HEIGHT * 0.5;
  const pz = state.pos.z;

  if (!state.finished) {
    for (let i = 0; i < compiled.triggers.length; i++) {
      const trig = compiled.triggers[i];
      if (trig.type === 'finish') {
        // Forgiving oriented low-profile Finish Zone trigger matching the holographic border:
        //  - Horizontal width/depth: +20% around pad edges (trig.halfSize[0], trig.halfSize[2])
        //  - Vertical height: pad surface up to 1.5x player height (2.775m) above the pad
        let lx = state.pos.x - trig.block.pos[0];
        let ly = state.pos.y - trig.block.pos[1];
        let lz = state.pos.z - trig.block.pos[2];
        if (trig.invQuat) {
          const [qx, qy, qz, qw] = trig.invQuat;
          const tx = 2 * (qy * lz - qz * ly);
          const ty = 2 * (qz * lx - qx * lz);
          const tz = 2 * (qx * ly - qy * lx);
          lx += qw * tx + (qy * tz - qz * ty);
          ly += qw * ty + (qz * tx - qx * tz);
          lz += qw * tz + (qx * ty - qy * tx);
        }
        const padTopY = Math.abs(trig.block.scale[1]) * 0.5;
        const inHoriz =
          Math.abs(lx) <= trig.halfSize[0] && Math.abs(lz) <= trig.halfSize[2];
        const inVert =
          ly >= padTopY - 0.35 && ly <= padTopY + FINISH_TRIGGER_HEIGHT;
        if (inHoriz && inVert) {
          state.finished = true;
          events.finished = true;
          break;
        }
        continue;
      }

      const dx = px - trig.center[0];
      const dy = py - trig.center[1];
      const dz = pz - trig.center[2];
      // Tight AABB bounds check matching each pad/ring closely
      const hx = trig.halfSize[0] * (trig.type === 'boost_ring' ? triggerBoostScale : 1.0);
      const hy = trig.halfSize[1] * (trig.type === 'boost_ring' ? triggerBoostScale : 1.0);
      const hz = trig.halfSize[2] * (trig.type === 'boost_ring' ? triggerBoostScale : 1.0);
      if (Math.abs(dx) > hx + PLAYER_RADIUS || Math.abs(dy) > hy + PLAYER_HEIGHT * 0.5 || Math.abs(dz) > hz + PLAYER_RADIUS) {
        continue;
      }

      if (trig.type === 'checkpoint') {
        // Non-blocking checkpoint activation: ONLY saves respawn point & triggers feedback.
        // NEVER alters, caps, or zeroes player velocity or burst momentum!
        state.visitedCheckpoints.add(trig.block.id);
        const cpIdx = compiled.checkpoints.findIndex((c) => c.id === trig.block.id);
        if (cpIdx > state.checkpointIdx) {
          state.checkpointIdx = cpIdx;
          state.activeRespawnPos = [...compiled.checkpoints[cpIdx].pos];
          state.activeRespawnYaw = compiled.checkpoints[cpIdx].yaw;
          events.checkpointReached = cpIdx + 1;
        }
      } else if (trig.type === 'boost_ring' || trig.type === 'boost_pad') {
        if (!state.boostCooldowns.has(trig.block.id)) {
          // Reworked Boost Pads & Rings:
          //  - Small permanent base momentum bump (so passive hits don't carry you forever)
          //  - Decaying temporary speed burst (~1.65s - 1.9s) that fades smoothly back down
          //  - Enter a steep downward ramp or execute clean air-strafes during the burst
          //    to convert & bank that extra surge into lasting real momentum!
          const rawPower = trig.block.boostPower ?? (trig.type === 'boost_ring' ? 24 : 18);
          const isPad = trig.type === 'boost_pad';
          const permBump = isPad ? 1.1 : 1.6;
          state.vel.x += trig.forward[0] * permBump;
          state.vel.y += Math.max(isPad ? 1.2 : 0.5, trig.forward[1] * permBump);
          state.vel.z += trig.forward[2] * permBump;

          // Temporary decaying burst surge
          const burstAdd = Math.max(
            isPad ? 8.5 : 10.5,
            Math.min(isPad ? 12.5 : 15.5, rawPower * (isPad ? 0.56 : 0.54)),
          );
          const fhLen = Math.hypot(trig.forward[0], trig.forward[2]);
          state.burstDirX = fhLen > 0.01 ? trig.forward[0] / fhLen : fwdX;
          state.burstDirZ = fhLen > 0.01 ? trig.forward[2] / fhLen : fwdZ;
          state.burstDirY = isPad ? 0.08 : 0.04;
          state.burstSpeed = Math.min(18, Math.max(state.burstSpeed, burstAdd));
          state.burstDuration = isPad ? 1.75 : 1.9;
          state.burstTimer = state.burstDuration;

          state.boostCooldowns.set(trig.block.id, 0.55);
          events.boosted = true;
        }
      } else if (trig.type === 'teleporter' && state.teleportCooldown <= 0) {
        // Strictly one-way portals: exit portals never teleport backward.
        if (trig.block.portalRole === 'exit') continue;
        const link = trig.block.linkId || 'default';
        const group = compiled.teleportersByLink.get(link);
        if (group && group.length >= 2) {
          const dest =
            group.find(
              (b) => b.id !== trig.block.id && b.portalRole === 'exit',
            ) ??
            group.find(
              (b) => b.id !== trig.block.id && b.portalRole !== 'entry',
            );
          if (dest) {
            state.pos.x = dest.pos[0];
            state.pos.y = dest.pos[1] + Math.abs(dest.scale[1]) * 0.5 + 0.35;
            state.pos.z = dest.pos[2];

            // Preserve full current horizontal speed & active burst momentum along exit forward direction
            const curHoriz = Math.hypot(state.vel.x, state.vel.z);
            const outSpeed = Math.min(maxSpeed, curHoriz);
            const destYawRad = (dest.rotY || 0) * (Math.PI / 180);
            const outDirX = -Math.sin(destYawRad);
            const outDirZ = -Math.cos(destYawRad);
            state.vel.x = outDirX * outSpeed;
            state.vel.y = state.vel.y < 0 ? 0.5 : state.vel.y;
            state.vel.z = outDirZ * outSpeed;

            if (state.burstSpeed > 0) {
              state.burstDirX = outDirX;
              state.burstDirZ = outDirZ;
            }

            state.yaw = destYawRad;
            state.prevYaw = destYawRad;
            state.pitch = DEFAULT_SPAWN_PITCH;
            state.teleportCooldown = 0.75;
            events.teleported = true;
          }
        }
      }
    }
  }

  // Record ghost sample every 0.08s including pose/lean/slope alignment
  if (state.runStarted && !state.finished) {
    state.ghostRecordTimer += dt;
    if (state.ghostRecordTimer >= 0.08) {
      state.ghostRecordTimer = 0;
      state.ghostSamples.push({
        t: Math.round(state.runTimeSec * 100) / 100,
        x: Math.round(state.pos.x * 100) / 100,
        y: Math.round(state.pos.y * 100) / 100,
        z: Math.round(state.pos.z * 100) / 100,
        yaw: Math.round(state.yaw * 1000) / 1000,
        roll: Math.round((state.leanRoll + state.slopeRoll) * 1000) / 1000,
        pitch: Math.round(state.slopePitch * 1000) / 1000,
        speed: Math.round(horizSpeedUps),
        surfing: state.isSurfing,
        grounded: state.isGrounded,
      });
    }
  }

  // Fall below course -> instant checkpoint respawn (timer keeps running!)
  if (state.pos.y < compiled.killY) {
    respawnAtCheckpoint(state);
    events.respawned = true;
  }
}

export function sampleGhostAtTime(
  samples: GhostSample[],
  timeSec: number,
  out: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    roll: number;
    pitch: number;
    speed: number;
    surfing: boolean;
    grounded: boolean;
  },
): boolean {
  if (!samples || samples.length === 0) return false;
  if (timeSec <= samples[0].t) {
    const s = samples[0];
    out.x = s.x;
    out.y = s.y;
    out.z = s.z;
    out.yaw = s.yaw;
    out.roll = s.roll ?? 0;
    out.pitch = s.pitch ?? 0;
    out.speed = s.speed ?? 0;
    out.surfing = s.surfing ?? false;
    out.grounded = s.grounded ?? true;
    return true;
  }
  const last = samples[samples.length - 1];
  if (timeSec >= last.t) {
    out.x = last.x;
    out.y = last.y;
    out.z = last.z;
    out.yaw = last.yaw;
    out.roll = last.roll ?? 0;
    out.pitch = last.pitch ?? 0;
    out.speed = last.speed ?? 0;
    out.surfing = last.surfing ?? false;
    out.grounded = last.grounded ?? true;
    return false;
  }
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= timeSec) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.0001, b.t - a.t);
  const f = (timeSec - a.t) / span;
  out.x = a.x + (b.x - a.x) * f;
  out.y = a.y + (b.y - a.y) * f;
  out.z = a.z + (b.z - a.z) * f;
  let dy = b.yaw - a.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  out.yaw = a.yaw + dy * f;
  out.roll = (a.roll ?? 0) + ((b.roll ?? 0) - (a.roll ?? 0)) * f;
  out.pitch = (a.pitch ?? 0) + ((b.pitch ?? 0) - (a.pitch ?? 0)) * f;
  out.speed = (a.speed ?? 0) + ((b.speed ?? 0) - (a.speed ?? 0)) * f;
  out.surfing = f < 0.5 ? (a.surfing ?? false) : (b.surfing ?? false);
  out.grounded = f < 0.5 ? (a.grounded ?? true) : (b.grounded ?? true);
  return true;
}
