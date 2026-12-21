// tslint:disable
/* eslint-disable */
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Bloom, EffectComposer} from '@react-three/postprocessing';
import type {MutableRefObject} from 'react';
import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {
  CourseBlockMesh,
  RunnerFootTrails,
  SkyEnvironment,
  WindStreaks,
} from './components/CourseVisuals';
import {
  CyberRunner,
  type CyberRunnerPose,
  generateCharacterAppearance,
  type RunnerTrailAnchors,
} from './components/CyberRunner';
import {
  getCappedPixelRatio,
  MAX_PIXEL_RATIO,
  WebGLContextRecovery,
} from './components/WebGLContextGuard';
import {getConfig} from './constants';
import {type InputSnapshot, useInput} from './input';
import type {BindAction, KeybindMap} from './keybinds';
import {resolveCourseTheme} from './levels';
import {compileCourse} from './surfGeometry';
import {
  createInitialSurfState,
  fullResetPlayer,
  PLAYER_EYE_HEIGHT,
  raycastCourseDistance,
  respawnAtCheckpoint,
  sampleGhostAtTime,
  stepSurfPhysics,
  type SurfStepEvents,
} from './surfPhysics';
import {approach, shapeAxis, type TouchState} from './TouchControls';
import type {
  CharacterAppearance,
  CourseColorTheme,
  CourseDefinition,
  GhostSample,
  HudLayoutConfig,
  LiveTelemetry,
  RunVerificationInfo,
} from './types';
import {gameAudio, type GameState, usePageVisibility} from './utils/helper';

declare interface PlaygroundWindow extends Window {
  __PLAYGROUND_RENDER_ON_CAPTURE__?: boolean;
  __PLAYGROUND_WRAP_WEBGL_RENDERER__?: unknown;
}

const FIXED_SUBSTEP_DT = 1 / 120;
const MAX_FRAME_DT = 0.1; // Clamps spikes while preserving exact 1/120s tick parity even down to 10-30 FPS
const MAX_SUBSTEPS_PER_FRAME = 12;
const PITCH_LIMIT_RAD = (89 * Math.PI) / 180; // Smoothly clamped strictly to [-89°, +89°]
const POINTER_LOCK_RAD_PER_PX = 0.0022; // Balanced 1.0x default (~715px for 90° turn)
const MOUSE_DRAG_RAD_PER_PX = 0.0038; // Balanced unlocked mouse-drag fallback at 1.0x
const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _sunFocus = new THREE.Vector3();
const _sunForward = new THREE.Vector3();
const _ghostOut = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  roll: 0,
  pitch: 0,
  speed: 0,
  surfing: false,
  grounded: true,
};

const _stepEvents: SurfStepEvents = {
  jumped: false,
  bhopped: false,
  landedFlat: false,
  boosted: false,
  teleported: false,
  checkpointReached: null,
  respawned: false,
  finished: false,
};

interface SceneProps {
  course: CourseDefinition;
  playerAppearance: CharacterAppearance;
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  inputRef: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  gameStateRef: MutableRefObject<GameState>;
  isPaused: boolean;
  contextLostRef: MutableRefObject<boolean>;
  assistOnRef: MutableRefObject<boolean>;
  hudLayout: HudLayoutConfig;
  ghostSamples: GhostSample[] | null;
  resetSignal: number;
  respawnSignal: number;
  spectatingGhost: boolean;
  onTelemetry: (t: LiveTelemetry) => void;
  onFinishRun: (
    timeSec: number,
    samples: GhostSample[],
    bestSpeedUps: number,
    verification: RunVerificationInfo,
  ) => void;
  onCheckpointToast: (label: string) => void;
}

/**
 * Native requestAnimationFrame pacer & lightweight FPS sampler.
 * - 'unlimited' uses R3F's native uncapped rAF ('always').
 * - 60 / 120 uses a native rAF scheduler driving invalidate() with no setTimeout throttling.
 */
function FrameRateController({
  fpsLimit,
  active,
  onFpsSample,
}: {
  fpsLimit: 60 | 120 | 'unlimited';
  active: boolean;
  onFpsSample?: (fps: number) => void;
}) {
  const {invalidate} = useThree();
  const sampleCountRef = useRef(0);
  const sampleStartRef = useRef(
    typeof performance !== 'undefined' ? performance.now() : 0,
  );
  const onFpsSampleRef = useRef(onFpsSample);
  onFpsSampleRef.current = onFpsSample;

  // Native rAF cap loop (only engaged when fpsLimit is 60 or 120)
  useEffect(() => {
    if (!active || fpsLimit === 'unlimited') return;
    let rafId = 0;
    // Slight tolerance prevents a 60Hz monitor (16.67ms) from skipping ticks down to 30 FPS
    const targetIntervalMs = 1000 / fpsLimit - 1.5;
    let lastDrawMs = performance.now() - targetIntervalMs;

    const tick = (now: number) => {
      if (now - lastDrawMs >= targetIntervalMs) {
        lastDrawMs = now;
        invalidate();
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, fpsLimit, invalidate]);

  // Reset sampling window when paused/resumed
  useEffect(() => {
    sampleCountRef.current = 0;
    sampleStartRef.current = performance.now();
  }, [active, fpsLimit]);

  useFrame(() => {
    if (!active) return;
    const cb = onFpsSampleRef.current;
    if (!cb) return;
    const now = performance.now();
    sampleCountRef.current++;
    const elapsed = now - sampleStartRef.current;
    if (elapsed >= 250) {
      const fps = Math.round((sampleCountRef.current * 1000) / Math.max(1, elapsed));
      sampleCountRef.current = 0;
      sampleStartRef.current = now;
      cb(fps);
    }
  });

  return null;
}

function SceneEnvironmentSync({theme}: {theme: CourseColorTheme}) {
  const {scene, camera} = useThree();
  useEffect(() => {
    const bg = new THREE.Color(theme.fogColor);
    // Keep distance fog light so the pushed-back perimeter skyline stays crisp and vibrant
    const density = Math.min(theme.fogDensity ?? 0.00055, 0.00055);
    scene.background = bg;
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(bg);
      scene.fog.density = density;
    } else {
      scene.fog = new THREE.FogExp2(theme.fogColor, density);
    }
    if (camera instanceof THREE.PerspectiveCamera && camera.far < 16000) {
      camera.near = 0.2;
      camera.far = 16000;
      camera.updateProjectionMatrix();
    }
  }, [scene, camera, theme.fogColor, theme.fogDensity]);
  return null;
}

function SunLight({
  playerPosRef,
  color,
}: {
  playerPosRef: MutableRefObject<{x: number; y: number; z: number}>;
  color: string;
}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const {camera} = useThree();

  useFrame(() => {
    const light = lightRef.current;
    if (!light) return;
    camera.getWorldDirection(_sunForward);
    _sunFocus.set(
      playerPosRef.current.x + _sunForward.x * 18,
      playerPosRef.current.y,
      playerPosRef.current.z + _sunForward.z * 18,
    );
    light.position.set(_sunFocus.x + 28, _sunFocus.y + 62, _sunFocus.z + 24);
    light.target.position.copy(_sunFocus);
    light.target.updateMatrixWorld();
  });

  return (
    <directionalLight
      ref={lightRef}
      intensity={getConfig('sunIntensity')}
      color={color}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-near={1}
      shadow-camera-far={160}
      shadow-camera-left={-55}
      shadow-camera-right={55}
      shadow-camera-top={55}
      shadow-camera-bottom={-55}
      shadow-bias={-0.0005}
      shadow-normalBias={0.03}
    />
  );
}

function SurfScene({
  course,
  playerAppearance,
  gameState,
  inputRef,
  touchRef,
  isPaused,
  contextLostRef,
  assistOnRef,
  hudLayout,
  ghostSamples,
  resetSignal,
  respawnSignal,
  spectatingGhost,
  onTelemetry,
  onFinishRun,
  onCheckpointToast,
}: SceneProps) {
  const {camera, size, gl, invalidate} = useThree();

  const theme = useMemo(() => resolveCourseTheme(course), [course]);
  const compiled = useMemo(() => compileCourse(course), [course]);
  const playerRef = useRef(createInitialSurfState(compiled));
  const [activeCpIdx, setActiveCpIdx] = useState(-1);

  const playerPosRef = useRef({
    x: compiled.spawnPos[0],
    y: compiled.spawnPos[1],
    z: compiled.spawnPos[2],
  });
  const playerYawRef = useRef(compiled.spawnYaw);
  const speedUpsRef = useRef(0);

  const playerMeshRef = useRef<THREE.Group>(null);
  const playerTrailAnchorsRef = useRef<RunnerTrailAnchors>({
    leftFoot: null,
    rightFoot: null,
    leftHand: null,
    rightHand: null,
  });
  const playerPoseRef = useRef<CyberRunnerPose>({
    speedUps: 0,
    isSurfing: false,
    isGrounded: true,
    leanRoll: 0,
    slopePitch: 0,
    slopeRoll: 0,
  });

  const ghostGroupRef = useRef<THREE.Group>(null);
  const ghostPoseRef = useRef<CyberRunnerPose>({
    speedUps: 0,
    isSurfing: false,
    isGrounded: true,
    leanRoll: 0,
    slopePitch: 0,
    slopeRoll: 0,
  });

  // Deterministic unique cyberpunk appearance for this course's PB ghost (never duplicates player)
  const ghostAppearance = useMemo(
    () => generateCharacterAppearance(`${course.id}-ghost-pace-runner`),
    [course.id],
  );

  const accumulatorRef = useRef(0);
  const lastFrameTimeRef = useRef<number | null>(null);
  const prevPosRef = useRef({
    x: compiled.spawnPos[0],
    y: compiled.spawnPos[1],
    z: compiled.spawnPos[2],
  });
  const pendingYawRef = useRef(0);
  const smoothedStrafeRef = useRef(0);
  const smoothedFwdRef = useRef(0);
  const prevJumpHeldRef = useRef(false);
  const lastWheelJumpTickRef = useRef(inputRef.current.jumpPulseCount ?? 0);
  const telemetryTimerRef = useRef(0);
  const lastResetSignalRef = useRef(resetSignal);
  const lastRespawnSignalRef = useRef(respawnSignal);
  const spectateTimeRef = useRef(0);
  const mouseLookRef = useRef({dx: 0, dy: 0});
  const mouseSensRef = useRef(hudLayout.mouseSensitivity);
  mouseSensRef.current = Math.max(0.1, Math.min(3.0, hudLayout.mouseSensitivity));
  const thirdPersonCamDistRef = useRef(5.2);
  const lastFovKeyRef = useRef('');

  // Compile/reset when course changes
  useEffect(() => {
    playerRef.current = createInitialSurfState(compiled);
    playerPosRef.current = {
      x: compiled.spawnPos[0],
      y: compiled.spawnPos[1],
      z: compiled.spawnPos[2],
    };
    prevPosRef.current = {
      x: compiled.spawnPos[0],
      y: compiled.spawnPos[1],
      z: compiled.spawnPos[2],
    };
    playerYawRef.current = compiled.spawnYaw;
    speedUpsRef.current = 0;
    setActiveCpIdx(-1);
    accumulatorRef.current = 0;
    lastFrameTimeRef.current = null;
    pendingYawRef.current = 0;
    spectateTimeRef.current = 0;
  }, [compiled]);

  // Respond to external Full Reset trigger (HUD button or bound Reset hotkey)
  useEffect(() => {
    if (resetSignal !== lastResetSignalRef.current) {
      lastResetSignalRef.current = resetSignal;
      fullResetPlayer(playerRef.current, compiled);
      prevPosRef.current = {
        x: compiled.spawnPos[0],
        y: compiled.spawnPos[1],
        z: compiled.spawnPos[2],
      };
      setActiveCpIdx(-1);
      accumulatorRef.current = 0;
      lastFrameTimeRef.current = null;
      pendingYawRef.current = 0;
      spectateTimeRef.current = 0;
      mouseLookRef.current.dx = 0;
      mouseLookRef.current.dy = 0;
      smoothedStrafeRef.current = 0;
      smoothedFwdRef.current = 0;
      gameAudio.playCrispClick();
    }
  }, [resetSignal, compiled]);

  // Respond to external Checkpoint Respawn trigger (bound Respawn hotkey, default C)
  useEffect(() => {
    if (respawnSignal !== lastRespawnSignalRef.current) {
      lastRespawnSignalRef.current = respawnSignal;
      respawnAtCheckpoint(playerRef.current);
      prevPosRef.current = {
        x: playerRef.current.pos.x,
        y: playerRef.current.pos.y,
        z: playerRef.current.pos.z,
      };
      accumulatorRef.current = 0;
      lastFrameTimeRef.current = null;
      pendingYawRef.current = 0;
      mouseLookRef.current.dx = 0;
      mouseLookRef.current.dy = 0;
      smoothedStrafeRef.current = 0;
      smoothedFwdRef.current = 0;
      gameAudio.playCrispClick();
      onCheckpointToast(
        playerRef.current.checkpointIdx >= 0
          ? `RESPAWN CP ${playerRef.current.checkpointIdx + 1}`
          : 'RESPAWN START',
      );
    }
  }, [respawnSignal, onCheckpointToast]);

  // Ensure pointer lock is always released and stale inputs are cleared when paused or on menu
  useEffect(() => {
    if (isPaused || gameState.status !== 'PLAYING') {
      lastFrameTimeRef.current = null;
      pendingYawRef.current = 0;
      if (typeof document !== 'undefined' && document.pointerLockElement) {
        try {
          document.exitPointerLock?.();
        } catch {}
      }
      mouseLookRef.current.dx = 0;
      mouseLookRef.current.dy = 0;
      prevJumpHeldRef.current = false;
      if (gameState.status === 'START') {
        fullResetPlayer(playerRef.current, compiled);
        prevPosRef.current = {
          x: compiled.spawnPos[0],
          y: compiled.spawnPos[1],
          z: compiled.spawnPos[2],
        };
        smoothedStrafeRef.current = 0;
        smoothedFwdRef.current = 0;
        accumulatorRef.current = 0;
        spectateTimeRef.current = 0;
        speedUpsRef.current = 0;
        setActiveCpIdx(-1);
      }
    } else {
      // Reset timestamp on resume so pause duration never spikes physics dt
      lastFrameTimeRef.current = performance.now();
    }
  }, [isPaused, gameState.status, compiled]);

  // Immediately apply independent 1P/3P FOV whenever camera mode or sliders change
  useEffect(() => {
    if (gameState.status === 'PLAYING' && camera instanceof THREE.PerspectiveCamera) {
      const modeFov = hudLayout.thirdPerson ? hudLayout.tpFov : hudLayout.fpFov;
      camera.fov = Math.max(60, Math.min(120, modeFov));
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [hudLayout.thirdPerson, hudLayout.fpFov, hudLayout.tpFov, gameState.status, camera, invalidate]);

  // Desktop mouse look (single-click Pointer Lock via raw mousemove + unlocked drag fallback).
  // Reads mouseSensRef live with ZERO smoothing, ZERO acceleration lag, and NO deltaTime scaling.
  useEffect(() => {
    const dom = gl.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let lockedAtMs = 0;

    const onPointerLockChange = () => {
      if (document.pointerLockElement === dom) {
        lockedAtMs = performance.now();
        dragging = false;
      } else {
        mouseLookRef.current.dx = 0;
        mouseLookRef.current.dy = 0;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (gameState.status !== 'PLAYING' || isPaused) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      // Lock mouse cursor on click during active gameplay for seamless PC camera look
      if (document.pointerLockElement !== dom && dom.requestPointerLock) {
        try {
          Promise.resolve(dom.requestPointerLock()).catch(() => {});
        } catch {}
      }
    };

    // Universal Pointer Lock handler: reads raw movementX/movementY multiplied directly by setting
    const onMouseMove = (e: MouseEvent) => {
      if (gameState.status !== 'PLAYING' || isPaused) return;
      if (document.pointerLockElement !== dom) return;
      const mx = Number.isFinite(e.movementX) ? e.movementX : 0;
      const my = Number.isFinite(e.movementY) ? e.movementY : 0;
      // Guard only against browser warp spikes on the initial frame after entering Pointer Lock
      if (performance.now() - lockedAtMs < 80 && (Math.abs(mx) > 300 || Math.abs(my) > 300)) {
        return;
      }
      const sens = POINTER_LOCK_RAD_PER_PX * mouseSensRef.current;
      mouseLookRef.current.dx -= mx * sens;
      mouseLookRef.current.dy -= my * sens;
    };

    // Unlocked mouse-drag fallback (only active when Pointer Lock is NOT engaged — zero double counting!)
    const onPointerMove = (e: PointerEvent) => {
      if (gameState.status !== 'PLAYING' || isPaused) return;
      if (document.pointerLockElement === dom) return;
      if (dragging && e.pointerType === 'mouse') {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        const sens = MOUSE_DRAG_RAD_PER_PX * mouseSensRef.current;
        mouseLookRef.current.dx -= dx * sens;
        mouseLookRef.current.dy -= dy * sens;
      }
    };

    const onPointerUp = () => {
      dragging = false;
    };
    const onBlur = () => {
      dragging = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('mousemove', onMouseMove);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('blur', onBlur);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [gl, gameState.status, isPaused]);

  useFrame(({clock}, rawDelta) => {
    if (contextLostRef.current) {
      lastFrameTimeRef.current = null;
      return;
    }
    const nowMs = performance.now();
    const measuredDt =
      lastFrameTimeRef.current === null
        ? rawDelta
        : Math.max(0, (nowMs - lastFrameTimeRef.current) / 1000);
    lastFrameTimeRef.current = nowMs;
    const dt = Math.min(measuredDt, MAX_FRAME_DT);
    const p = playerRef.current;

    // On START screen: showcase the player's unique cyberpunk runner standing on the Start Pad!
    if (gameState.status === 'START') {
      const t = clock.getElapsedTime() * 0.25;
      const sx = compiled.spawnPos[0];
      const sy = compiled.spawnPos[1];
      const sz = compiled.spawnPos[2];
      if (playerMeshRef.current) {
        playerMeshRef.current.visible = true;
        playerMeshRef.current.position.set(sx, sy, sz);
        playerMeshRef.current.rotation.y = compiled.spawnYaw + Math.sin(t * 0.8) * 0.25;
      }
      camera.position.set(
        sx + Math.sin(t) * 6.5,
        sy + 2.4 + Math.sin(t * 1.4) * 0.4,
        sz + Math.cos(t) * 6.5,
      );
      camera.lookAt(sx, sy + 1.05, sz);
      if (camera instanceof THREE.PerspectiveCamera) {
        const aspect = size.width / Math.max(1, size.height);
        const baseFov = 58;
        camera.fov = aspect < 1 ? Math.min(78, baseFov / Math.pow(Math.max(aspect, 0.45), 0.35)) : baseFov;
        camera.updateProjectionMatrix();
      }
      return;
    }

    if (isPaused || gameState.status !== 'PLAYING') return;

    // Optional Ghost Spectate camera
    if (spectatingGhost && ghostSamples && ghostSamples.length > 1) {
      spectateTimeRef.current += dt;
      const endT = ghostSamples[ghostSamples.length - 1].t;
      if (spectateTimeRef.current > endT) spectateTimeRef.current = 0;
      sampleGhostAtTime(ghostSamples, spectateTimeRef.current, _ghostOut);
      const backX = Math.sin(_ghostOut.yaw) * 6.2;
      const backZ = Math.cos(_ghostOut.yaw) * 6.2;
      camera.position.set(_ghostOut.x + backX, _ghostOut.y + 3.2, _ghostOut.z + backZ);
      camera.lookAt(_ghostOut.x, _ghostOut.y + 1.25, _ghostOut.z);
      if (ghostGroupRef.current) {
        ghostGroupRef.current.visible = true;
        ghostGroupRef.current.position.set(_ghostOut.x, _ghostOut.y, _ghostOut.z);
        ghostGroupRef.current.rotation.y = _ghostOut.yaw;
      }
      ghostPoseRef.current.speedUps = _ghostOut.speed;
      ghostPoseRef.current.isSurfing = _ghostOut.surfing;
      ghostPoseRef.current.isGrounded = _ghostOut.grounded;
      ghostPoseRef.current.leanRoll = _ghostOut.roll;
      ghostPoseRef.current.slopePitch = _ghostOut.pitch;
      ghostPoseRef.current.slopeRoll = 0;
      telemetryTimerRef.current += dt;
      if (telemetryTimerRef.current >= 0.08) {
        telemetryTimerRef.current = 0;
        onTelemetry({
          speedUps: Math.round(_ghostOut.speed),
          bestSpeedUps: Math.round(p.bestSpeedUps),
          verticalVelUps: 0,
          burstRatio: 0,
          burstConverted: false,
          bhopChain: 0,
          airStrafeSynced: false,
          timeSec: spectateTimeRef.current,
          checkpointIndex: 0,
          totalCheckpoints: compiled.checkpoints.length,
          isSurfing: _ghostOut.surfing,
          isGripping: _ghostOut.surfing,
          isArrowBoost: false,
          isClimbing: false,
          gripQuality: _ghostOut.surfing ? 1 : 0,
          isGrounded: _ghostOut.grounded,
          airDeltaUps: 0,
          courseId: course.id,
          courseName: course.name,
          spectatingGhost: true,
        });
      }
      return;
    }

    // Consume raw look deltas directly (zero smoothing, zero deltaTime scaling, instant response)
    const tState = touchRef.current;
    const frameYawDelta = tState.lookDeltaX + mouseLookRef.current.dx;
    const framePitchDelta = tState.lookDeltaY + mouseLookRef.current.dy;
    const targetYaw = p.yaw + frameYawDelta;
    p.pitch = Math.max(
      -PITCH_LIMIT_RAD,
      Math.min(PITCH_LIMIT_RAD, p.pitch + framePitchDelta),
    );
    pendingYawRef.current += frameYawDelta;
    tState.lookDeltaX = 0;
    tState.lookDeltaY = 0;
    mouseLookRef.current.dx = 0;
    mouseLookRef.current.dy = 0;

    // Read unified keyboard + touch inputs every frame
    const actions = inputRef.current.actions;
    const kbStrafe = (actions.right ? 1 : 0) - (actions.left ? 1 : 0);
    const kbFwd = (actions.down ? 1 : 0) - (actions.up ? 1 : 0);
    const dead = getConfig('touchDeadZone');
    const expo = getConfig('touchSteerExpo');
    const touchStrafe = tState.stickActive ? shapeAxis(tState.stickX, dead, expo) : 0;
    const touchFwd = tState.stickActive ? shapeAxis(tState.stickY, dead, expo) : 0;

    const targetStrafe = tState.stickActive ? touchStrafe : kbStrafe;
    const targetFwd = tState.stickActive ? touchFwd : kbFwd;

    const rate = targetStrafe === 0 ? getConfig('steerReturnRate') : getConfig('steerRate');
    smoothedStrafeRef.current = approach(smoothedStrafeRef.current, targetStrafe, rate, dt);
    smoothedFwdRef.current = approach(smoothedFwdRef.current, targetFwd, rate, dt);

    const wheelJumpTick = inputRef.current.jumpPulseCount ?? 0;
    const wheelJumpPressed = wheelJumpTick !== lastWheelJumpTickRef.current;
    lastWheelJumpTickRef.current = wheelJumpTick;
    const jumpHeld = Boolean(actions.confirm || tState.held.jump);
    const jumpPressedEdge = (jumpHeld && !prevJumpHeldRef.current) || wheelJumpPressed;
    prevJumpHeldRef.current = jumpHeld;

    _stepEvents.jumped = false;
    _stepEvents.bhopped = false;
    _stepEvents.landedFlat = false;
    _stepEvents.boosted = false;
    _stepEvents.teleported = false;
    _stepEvents.checkpointReached = null;
    _stepEvents.respawned = false;
    _stepEvents.finished = false;

    // Fixed 120Hz surf substeps (exact parity across 30, 60, and 120+ FPS!).
    // Spread accumulated camera yaw evenly across each substep so air-strafe sync rate
    // is completely invariant to render FPS, while preserving immediate camera response.
    accumulatorRef.current += dt;
    const subStepsPlanned = Math.min(
      MAX_SUBSTEPS_PER_FRAME,
      Math.floor(accumulatorRef.current / FIXED_SUBSTEP_DT),
    );
    let subSteps = 0;
    if (subStepsPlanned > 0) {
      const startYaw = targetYaw - pendingYawRef.current;
      const yawPerStep = pendingYawRef.current / subStepsPlanned;
      pendingYawRef.current = 0;

      while (subSteps < subStepsPlanned) {
        prevPosRef.current.x = p.pos.x;
        prevPosRef.current.y = p.pos.y;
        prevPosRef.current.z = p.pos.z;
        p.yaw = startYaw + yawPerStep * (subSteps + 1);
        stepSurfPhysics(
          p,
          compiled,
          {
            strafeX: smoothedStrafeRef.current,
            forwardY: smoothedFwdRef.current,
            jumpHeld,
            jumpPressedEdge: subSteps === 0 ? jumpPressedEdge : false,
            usingTouch: tState.usingTouch,
            assistOn: assistOnRef.current,
            autoBhop: hudLayout.autoBhop,
          },
          FIXED_SUBSTEP_DT,
          _stepEvents,
        );
        // Prevent interpolating across a teleport or respawn jump
        if (_stepEvents.teleported || _stepEvents.respawned) {
          prevPosRef.current.x = p.pos.x;
          prevPosRef.current.y = p.pos.y;
          prevPosRef.current.z = p.pos.z;
        }
        accumulatorRef.current -= FIXED_SUBSTEP_DT;
        subSteps++;
      }
      p.yaw = targetYaw;
    } else {
      // High-refresh frame (>120Hz) between physics ticks: keep camera angle instant
      p.yaw = targetYaw;
    }
    // Cap leftover accumulator if frame time exceeded MAX_SUBSTEPS_PER_FRAME
    if (accumulatorRef.current > FIXED_SUBSTEP_DT * 2) {
      accumulatorRef.current = FIXED_SUBSTEP_DT;
    }

    if (_stepEvents.bhopped) {
      gameAudio.playRetroJump();
      gameAudio.playHoverMicroTone();
    } else if (_stepEvents.jumped) {
      gameAudio.playRetroJump();
    }
    if (_stepEvents.landedFlat) gameAudio.playJumpLandingThud();
    if (_stepEvents.boosted) gameAudio.playPowerupChime();
    if (_stepEvents.teleported) gameAudio.playArcadeLaser();
    if (_stepEvents.checkpointReached !== null) {
      setActiveCpIdx(_stepEvents.checkpointReached - 1);
      onCheckpointToast(`CHECKPOINT ${_stepEvents.checkpointReached}`);
      gameAudio.playConfirmSelect();
    }
    if (_stepEvents.respawned) gameAudio.playErrorBuzz();
    if (_stepEvents.finished) {
      onFinishRun(p.runTimeSec, p.ghostSamples, Math.round(p.bestSpeedUps), {
        clean:
          p.validationClean &&
          p.visitedCheckpoints.size >= compiled.checkpoints.length,
        visitedCount: p.visitedCheckpoints.size,
        totalCheckpoints: compiled.checkpoints.length,
        respawned: !p.validationClean,
      });
    }

    // Smooth sub-tick render interpolation (0..1) eliminates micro-judder on 60/90/120/144Hz monitors
    const alpha = Math.max(0, Math.min(1, accumulatorRef.current / FIXED_SUBSTEP_DT));
    const renderX = prevPosRef.current.x + (p.pos.x - prevPosRef.current.x) * alpha;
    const renderY = prevPosRef.current.y + (p.pos.y - prevPosRef.current.y) * alpha;
    const renderZ = prevPosRef.current.z + (p.pos.z - prevPosRef.current.z) * alpha;

    playerPosRef.current.x = renderX;
    playerPosRef.current.y = renderY;
    playerPosRef.current.z = renderZ;
    playerYawRef.current = p.yaw;

    const rampScale = getConfig('surfRampScale');
    const totVX = p.vel.x + p.burstDirX * p.burstSpeed;
    const totVY = p.vel.y + p.burstDirY * p.burstSpeed;
    const totVZ = p.vel.z + p.burstDirZ * p.burstSpeed;
    const horizSpeedUps = Math.hypot(totVX, totVZ) * rampScale;
    const totalSpeedUps = Math.hypot(totVX, totVY, totVZ) * rampScale;
    // Reflect 3D momentum clearly when climbing/launching up a ramp!
    const speedUps =
      p.isClimbing || (!p.isGrounded && totVY > 2.5)
        ? totalSpeedUps
        : horizSpeedUps;
    speedUpsRef.current = speedUps;

    // Update local player CyberRunner model & dynamic slope/turn pose
    if (playerMeshRef.current) {
      playerMeshRef.current.visible = hudLayout.thirdPerson;
      playerMeshRef.current.position.set(renderX, renderY, renderZ);
      playerMeshRef.current.rotation.y = p.yaw;
    }
    playerPoseRef.current.speedUps = speedUps;
    playerPoseRef.current.isSurfing = p.isSurfing;
    playerPoseRef.current.isGrounded = p.isGrounded;
    playerPoseRef.current.leanRoll = p.leanRoll;
    playerPoseRef.current.slopePitch = p.slopePitch;
    playerPoseRef.current.slopeRoll = p.slopeRoll;

    // Apply First-Person OR Third-Person chase camera with raycast collision avoidance
    if (hudLayout.thirdPerson) {
      const desiredDist = 5.2;
      const clampedPitch = Math.max(-1.3, Math.min(1.15, p.pitch));
      const cosP = Math.cos(clampedPitch);
      const sinP = Math.sin(clampedPitch);
      const sinY = Math.sin(p.yaw);
      const cosY = Math.cos(p.yaw);

      // Orbit pivot just above shoulder height
      const pivotX = renderX;
      const pivotY = renderY + 1.75;
      const pivotZ = renderZ;

      // Unit ray direction behind & slightly above player along inverted look vector
      let bx = sinY * cosP;
      let by = Math.max(-0.2, -sinP + 0.18);
      let bz = cosY * cosP;
      const bLen = Math.hypot(bx, by, bz) || 1;
      bx /= bLen;
      by /= bLen;
      bz /= bLen;

      // Collision avoidance raycast against all course triangles so camera never clips inside ramps/walls
      const hitDist = raycastCourseDistance(
        pivotX,
        pivotY,
        pivotZ,
        bx,
        by,
        bz,
        desiredDist,
        compiled,
      );
      const safeDist = Math.max(0.85, Math.min(desiredDist, hitDist - 0.38));
      const distRate = safeDist < thirdPersonCamDistRef.current ? 28 : 8;
      thirdPersonCamDistRef.current = approach(
        thirdPersonCamDistRef.current,
        safeDist,
        distRate,
        dt,
      );

      camera.position.set(
        pivotX + bx * thirdPersonCamDistRef.current,
        pivotY + by * thirdPersonCamDistRef.current,
        pivotZ + bz * thirdPersonCamDistRef.current,
      );
      // Align camera strictly with player's steering/aiming yaw & pitch
      _camEuler.set(clampedPitch, p.yaw, p.roll * 0.4, 'YXZ');
      camera.quaternion.setFromEuler(_camEuler);
    } else {
      camera.position.set(renderX, renderY + PLAYER_EYE_HEIGHT, renderZ);
      _camEuler.set(p.pitch, p.yaw, p.roll, 'YXZ');
      camera.quaternion.setFromEuler(_camEuler);
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      // Independent saved FOV per camera mode (FP default 90°, TP default 80°)
      const modeFov = hudLayout.thirdPerson ? hudLayout.tpFov : hudLayout.fpFov;
      const clampedBase = Math.max(60, Math.min(120, modeFov));
      const fovBoost = hudLayout.dynamicFov
        ? Math.max(0, Math.min(1, (speedUps - 180) / 760)) * getConfig('maxFovBoost')
        : 0;
      const targetFov = Math.min(125, clampedBase + fovBoost);

      const fovKey = `${hudLayout.thirdPerson ? 'tp' : 'fp'}-${clampedBase}`;
      if (lastFovKeyRef.current !== fovKey) {
        // Immediately apply the mode's exact FOV when toggling 1P/3P or adjusting its slider!
        lastFovKeyRef.current = fovKey;
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      } else if (Math.abs(camera.fov - targetFov) > 0.12) {
        camera.fov = approach(camera.fov, targetFov, 7, dt);
        camera.updateProjectionMatrix();
      }
    }

    // Animate personal-best Ghost CyberRunner with full slope & lean pose
    if (ghostGroupRef.current && ghostSamples && !hudLayout.hideGhost && p.runStarted) {
      const active = sampleGhostAtTime(ghostSamples, p.runTimeSec, _ghostOut);
      ghostGroupRef.current.visible = active;
      ghostGroupRef.current.position.set(_ghostOut.x, _ghostOut.y, _ghostOut.z);
      ghostGroupRef.current.rotation.y = _ghostOut.yaw;
      ghostPoseRef.current.speedUps = _ghostOut.speed;
      ghostPoseRef.current.isSurfing = _ghostOut.surfing;
      ghostPoseRef.current.isGrounded = _ghostOut.grounded;
      ghostPoseRef.current.leanRoll = _ghostOut.roll;
      ghostPoseRef.current.slopePitch = _ghostOut.pitch;
      ghostPoseRef.current.slopeRoll = 0;
    } else if (ghostGroupRef.current) {
      ghostGroupRef.current.visible = false;
    }

    // Throttled telemetry push (~20 Hz)
    telemetryTimerRef.current += dt;
    if (telemetryTimerRef.current >= 0.05) {
      telemetryTimerRef.current = 0;
      onTelemetry({
        speedUps: Math.round(speedUps),
        bestSpeedUps: Math.round(Math.max(p.bestSpeedUps, speedUps)),
        verticalVelUps: Math.round(totVY * rampScale),
        burstRatio:
          p.burstDuration > 0 && p.burstSpeed > 0.1
            ? Math.max(0, Math.min(1, p.burstTimer / p.burstDuration))
            : 0,
        burstConverted: p.burstConvertedFlash > 0,
        bhopChain: p.bhopFlashTimer > 0 ? p.bhopChain : 0,
        airStrafeSynced: !p.isGrounded && !p.isSurfing && p.airSyncQuality > 0.2,
        timeSec: p.runTimeSec,
        checkpointIndex: p.checkpointIdx + 1,
        totalCheckpoints: compiled.checkpoints.length,
        visitedCheckpointsCount: p.visitedCheckpoints.size,
        validationClean: p.validationClean,
        isSurfing: p.isSurfing,
        isGripping: p.isGripping,
        isArrowBoost: p.isSurfing && p.surfArrowStyle === 'forward',
        isClimbing: p.isClimbing,
        gripQuality: p.gripQuality,
        isGrounded: p.isGrounded,
        airDeltaUps: Math.round(p.airDeltaUps),
        courseId: course.id,
        courseName: course.name,
        spectatingGhost: false,
      });
    }
  });

  return (
    <group>
      <SceneEnvironmentSync theme={theme} />
      <SkyEnvironment
        centerY={compiled.spawnPos[1] - 20}
        killY={course.killY}
        courseBlocks={course.blocks}
        theme={theme}
      />

      {/* Course Blocks */}
      {course.blocks.map((block) => {
        const cpIdx = compiled.checkpoints.findIndex((c) => c.id === block.id);
        return (
          <CourseBlockMesh
            key={block.id}
            block={block}
            theme={theme}
            showEnergyRings={hudLayout.energyRings}
            isCheckpointActive={cpIdx >= 0 && cpIdx <= activeCpIdx}
          />
        );
      })}

      {/* Local Player's Unique Procedurally Generated Cyberpunk Character */}
      <CyberRunner
        ref={playerMeshRef}
        appearance={playerAppearance}
        theme={theme}
        poseRef={playerPoseRef}
        trailAnchorsRef={playerTrailAnchorsRef}
        idleDemo={gameState.status === 'START'}
        visible={gameState.status === 'START' || hudLayout.thirdPerson}
      />

      {/* PB Ghost Runner (distinct unique seeded appearance!) */}
      {ghostSamples && (
        <CyberRunner
          ref={ghostGroupRef}
          appearance={ghostAppearance}
          theme={theme}
          poseRef={ghostPoseRef}
          ghostMode
          opacity={hudLayout.ghostOpacity}
          visible={!hudLayout.hideGhost}
        />
      )}

      {/* True 3D Volumetric Hand & Foot Motion Trails (Third-Person only; hidden in First-Person) */}
      <RunnerFootTrails
        speedRef={speedUpsRef}
        playerPosRef={playerPosRef}
        playerYawRef={playerYawRef}
        playerMeshRef={playerMeshRef}
        anchorsRef={playerTrailAnchorsRef}
        visible={
          hudLayout.thirdPerson &&
          hudLayout.speedLines &&
          gameState.status === 'PLAYING'
        }
      />

      {/* Dual-Tone High-Speed Wind-Line Streaks */}
      <WindStreaks
        speedRef={speedUpsRef}
        playerPosRef={playerPosRef}
        playerYawRef={playerYawRef}
        color={theme.neonEdge || '#00F0FF'}
        secondaryColor={theme.outerNeonEdge || '#FF2A85'}
        visible={hudLayout.speedLines && gameState.status === 'PLAYING'}
      />

      {/* Dynamic sun light following player */}
      <SunLight playerPosRef={playerPosRef} color={theme.sunColor} />
    </group>
  );
}

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

class CanvasErrorBoundary extends Component {
  declare readonly props: {readonly children: React.ReactNode};
  state: {error: Error | null} = {error: null};

  static getDerivedStateFromError(error: Error) {
    return {error};
  }

  render() {
    if (this.state.error) {
      if (!/webgl2? context/i.test(this.state.error.message ?? '')) {
        throw this.state.error;
      }
      return (
        <div
          role="alert"
          className="w-full h-full flex items-center justify-center bg-slate-950 text-slate-300 p-6 text-center text-sm">
          3D graphics unavailable on this device or browser tab.
        </div>
      );
    }
    return this.props.children;
  }
}

export function Game({
  course,
  playerAppearance,
  gameState,
  setGameState,
  gameStateRef,
  externalInputRef,
  touchRef,
  isPaused,
  assistOnRef,
  hudLayout,
  keybinds,
  ghostSamples,
  resetSignal,
  respawnSignal,
  spectatingGhost,
  onInstantAction,
  onTelemetry,
  onFinishRun,
  onCheckpointToast,
  onFpsSample,
}: {
  course: CourseDefinition;
  playerAppearance: CharacterAppearance;
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  isPaused: boolean;
  assistOnRef: MutableRefObject<boolean>;
  hudLayout: HudLayoutConfig;
  keybinds?: KeybindMap;
  ghostSamples: GhostSample[] | null;
  resetSignal: number;
  respawnSignal: number;
  spectatingGhost: boolean;
  onInstantAction?: (action: BindAction) => void;
  onTelemetry: (t: LiveTelemetry) => void;
  onFinishRun: (
    timeSec: number,
    samples: GhostSample[],
    bestSpeedUps: number,
    verification: RunVerificationInfo,
  ) => void;
  onCheckpointToast: (label: string) => void;
  onFpsSample?: (fps: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useInput(containerRef, {
    enabled: true,
    externalInputRef,
    keybinds,
    activeGameplay: gameState.status === 'PLAYING' && !isPaused,
    onInstantAction,
  });
  const [webGlAvailable, setWebGlAvailable] = useState(canCreateWebGLContext);
  const [isContextLost, setIsContextLost] = useState(false);
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const contextLostRef = useRef(false);
  const isPageVisible = usePageVisibility();
  const pgWindow =
    typeof window !== 'undefined' ? (window as PlaygroundWindow) : undefined;
  const isHeadless =
    pgWindow?.__PLAYGROUND_RENDER_ON_CAPTURE__ === true ||
    typeof pgWindow?.__PLAYGROUND_WRAP_WEBGL_RENDERER__ === 'function';

  const handleContextLost = useCallback(() => {
    setIsContextLost(true);
  }, []);

  const handleContextRestored = useCallback(() => {
    setRestoreEpoch((prev) => prev + 1);
    setIsContextLost(false);
  }, []);

  const createGlRenderer = useCallback((defaultProps: Record<string, unknown>) => {
    try {
      const context =
        !defaultProps.context && defaultProps.canvas instanceof HTMLCanvasElement
          ? (defaultProps.canvas.getContext('webgl2', {
              alpha: false,
              antialias: false,
              powerPreference: 'high-performance',
              preserveDrawingBuffer: false,
            }) ?? undefined)
          : undefined;
      const renderer = new THREE.WebGLRenderer({
        ...defaultProps,
        ...(context ? {context} : {}),
        alpha: false,
        antialias: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      renderer.setPixelRatio(getCappedPixelRatio());
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      return renderer;
    } catch (err) {
      console.error(err);
      setWebGlAvailable(false);
      return new Promise<never>(() => {});
    }
  }, []);

  const courseTheme = useMemo(() => resolveCourseTheme(course), [course]);
  const fogColor = courseTheme.fogColor || getConfig('backgroundColor');
  const isLoopActive = isPageVisible && !isContextLost && (!isPaused || isHeadless);
  const canvasFrameloop: 'always' | 'demand' | 'never' =
    !isPageVisible || isContextLost
      ? 'never'
      : !isLoopActive
        ? 'demand'
        : hudLayout.fpsLimit === 'unlimited'
          ? 'always'
          : 'demand';

  return (
    <div ref={containerRef} className="w-full h-full canvas-wrapper relative">
      {webGlAvailable ? (
        <CanvasErrorBoundary>
          <Canvas
            frameloop={canvasFrameloop}
            shadows
            dpr={[1, MAX_PIXEL_RATIO]}
            gl={createGlRenderer}
            camera={{fov: getConfig('fov'), near: 0.2, far: 16000, position: [0, 20, 24]}}
            scene={{
              background: new THREE.Color(fogColor),
              fog: new THREE.FogExp2(
                fogColor,
                Math.min(courseTheme.fogDensity ?? 0.00055, 0.00055),
              ),
            }}>
            <WebGLContextRecovery
              contextLostRef={contextLostRef}
              onContextLost={handleContextLost}
              onContextRestored={handleContextRestored}
              toneMapping={THREE.ACESFilmicToneMapping}
              toneMappingExposure={1.1}
              shadows
            />
            <FrameRateController
              fpsLimit={hudLayout.fpsLimit}
              active={isLoopActive}
              onFpsSample={onFpsSample}
            />
            <Suspense fallback={null}>
              <ambientLight
                color={courseTheme.ambientColor}
                intensity={getConfig('ambientIntensity')}
              />
              <hemisphereLight
                color={courseTheme.hemiSkyColor}
                groundColor={courseTheme.hemiGroundColor}
                intensity={getConfig('hemiIntensity')}
              />

              <SurfScene
                course={course}
                playerAppearance={playerAppearance}
                gameState={gameState}
                setGameState={setGameState}
                inputRef={inputRef}
                touchRef={touchRef}
                gameStateRef={gameStateRef}
                isPaused={isPaused || isContextLost}
                contextLostRef={contextLostRef}
                assistOnRef={assistOnRef}
                hudLayout={hudLayout}
                ghostSamples={ghostSamples}
                resetSignal={resetSignal}
                respawnSignal={respawnSignal}
                spectatingGhost={spectatingGhost}
                onTelemetry={onTelemetry}
                onFinishRun={onFinishRun}
                onCheckpointToast={onCheckpointToast}
              />

              {hudLayout.bloomEnabled && !isContextLost && (
                <EffectComposer key={`bloom-${restoreEpoch}`} multisampling={0}>
                  <Bloom
                    luminanceThreshold={0.86}
                    luminanceSmoothing={0.82}
                    intensity={0.58}
                    mipmapBlur
                  />
                </EffectComposer>
              )}
            </Suspense>
          </Canvas>
          {isContextLost && (
            <div
              role="status"
              aria-live="polite"
              className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/85 text-cyan-200 pointer-events-none">
              <div className="px-4 py-2 rounded-full border border-cyan-400/50 bg-slate-900/90 text-xs font-bold tracking-wider uppercase">
                Restoring graphics…
              </div>
            </div>
          )}
        </CanvasErrorBoundary>
      ) : (
        <div
          role="alert"
          className="w-full h-full flex items-center justify-center bg-slate-950 text-slate-300 p-6 text-center text-sm">
          3D graphics unavailable on this device or browser tab.
        </div>
      )}
    </div>
  );
}
