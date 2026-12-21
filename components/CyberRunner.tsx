// tslint:disable
/* eslint-disable */
import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {PLAYER_HEIGHT, PLAYER_RADIUS} from '../surfPhysics';
import type {CharacterAppearance, CourseColorTheme} from '../types';

/** Standardized smooth capsule hitbox constants imported from physics (single source of truth). */
export const RUNNER_HITBOX_HEIGHT = PLAYER_HEIGHT;
export const RUNNER_HITBOX_RADIUS = PLAYER_RADIUS;

// Techwear ballistic-fabric palettes: [jacketPrimary, underSuitSecondary, pantsColor]
const SUIT_PALETTES: Array<[string, string, string]> = [
  ['#101621', '#1c2536', '#0c1018'], // Obsidian Stealth
  ['#191730', '#27234d', '#0f0e1c'], // Indigo Core
  ['#2a121e', '#201c26', '#130b10'], // Crimson Velvet
  ['#0d232e', '#143342', '#09151d'], // Deep Teal Aero
  ['#11201a', '#1b3128', '#0b1410'], // Pine Matrix
  ['#23133d', '#1d1733', '#0f0b1c'], // Ultraviolet
  ['#2b1a13', '#221e1d', '#130f0d'], // Solar Carbon
  ['#1e2736', '#2e3b4f', '#111722'], // Slate Chrome
  ['#2d123b', '#1b202e', '#0c0d19'], // Orchid Cyber
  ['#142142', '#121c33', '#090e1c'], // Cobalt Vector
  ['#1e2915', '#1a231c', '#0d120d'], // Bio-Volt Shell
  ['#30111d', '#1b182c', '#0e0915'], // Rose Noir
  ['#dce4ee', '#2b3546', '#18202e'], // Arctic Aero White
  ['#201e1c', '#3c3734', '#0f0e0d'], // Titanium Matte
  ['#132a33', '#0f1f29', '#091319'], // Glacier Slate
  ['#261b34', '#3b2c4f', '#130e1b'], // Dusk Amethyst
];

// [primaryNeon, secondaryNeon, visorGlow]
const NEON_PAIRS: Array<[string, string, string]> = [
  ['#00F0FF', '#FF2A85', '#c8ffff'], // Signature Cyber Skyline Cyan/Magenta
  ['#FF2A85', '#00F0FF', '#ffc8ea'], // Reversed Signature Magenta/Cyan
  ['#00E5FF', '#D946EF', '#a5f3fc'],
  ['#22D3EE', '#FF2D8B', '#bae6fd'],
  ['#38BDF8', '#FF2A85', '#e0f2fe'],
  ['#14F0D8', '#C026D3', '#99f6e4'],
  ['#00F0FF', '#A855F7', '#a5f3fc'],
  ['#00F0FF', '#FB7185', '#cffafe'],
  ['#2DD4BF', '#FF2A85', '#ccfbf1'],
  ['#E879F9', '#00F0FF', '#f5d0fe'],
  ['#67E8F9', '#EC4899', '#ecfeff'],
  ['#00D9FF', '#F43F5E', '#bae6fd'],
];

const SKIN_TONES = ['#f1cfbe', '#dfb080', '#c4864b', '#8d5524', '#eac096', '#613c22'];
const HAIR_COLORS = ['#0f141e', '#d8e0eb', '#22d3ee', '#f43f5e', '#a855f7', '#f59e0b', '#334155', '#10b981'];
const METAL_COLORS = ['#64748b', '#94a3b8', '#475569', '#cbd5e1', '#71717a', '#52525b'];
const MALE_BUILD_LABELS = ['STRIKER', 'VANGUARD', 'INTERCEPTOR', 'PHANTOM', 'VECTOR'];
const FEMALE_BUILD_LABELS = ['VALKYRIE', 'AERO', 'SPECTRE', 'KINETIC', 'NOVA'];
const HELMET_LABELS = [
  'STREETFIGHTER',
  'STRATOS-GP',
  'VIPER-VENT',
  'PULSE-LED',
  'KESTREL-X',
  'VALKYRIE-MOTO',
];
const ARCHETYPES = [
  'KINETIC-V2',
  'STRATOS-X',
  'NIGHTGLIDE',
  'PULSE-ECHO',
  'VECTOR-9',
  'APEX-SHADE',
  'DRIFT-CORE',
  'ION-RUNNER',
  'AERO-FLOW',
  'LAMINAR-01',
];

/** Fast deterministic FNV-1a string hash -> unsigned 32-bit seed. */
function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic Mulberry32 PRNG seeded per player/profile ID. */
function makeRng(seedNum: number): () => number {
  let a = seedNum >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const allocatedSignatures = new Map<string, string>();
const usedSignatures = new Set<string>();

/**
 * Generates a unique, deterministic, realistic stylized human cyberpunk runner appearance
 * per player ID, randomly assigning either an athletic male or athletic female body type and
 * a matching full-face cyberpunk motorcycle helmet.
 */
export function generateCharacterAppearance(seedId: string): CharacterAppearance {
  const cleanId = seedId || 'runner-default';
  let attempt = 0;
  while (attempt < 96) {
    const rng = makeRng(hashSeed(`${cleanId}::${attempt}`));
    const pick = <T,>(arr: T[]): [number, T] => {
      const i = Math.floor(rng() * arr.length) % arr.length;
      return [i, arr[i]];
    };

    const bodyType: 'male' | 'female' = rng() < 0.5 ? 'male' : 'female';
    const helmetStyle = Math.floor(rng() * 6);
    const helmetDecalStyle = Math.floor(rng() * 4);
    const visorStyle = Math.floor(rng() * 6);
    const cyberArmStyle = Math.floor(rng() * 6);
    const cyberLegStyle = Math.floor(rng() * 6);
    const headgearStyle = Math.floor(rng() * 6);
    const backpackStyle = Math.floor(rng() * 5);
    const trimPattern = Math.floor(rng() * 6);

    // Distinct athletic male vs. athletic female proportions (strictly inside 0.5m × 1.85m capsule!)
    const heightScale =
      bodyType === 'male'
        ? Math.round((0.99 + rng() * 0.04) * 100) / 100 // 0.99..1.03
        : Math.round((0.94 + rng() * 0.05) * 100) / 100; // 0.94..0.99
    const shoulderScale =
      bodyType === 'male'
        ? Math.round((1.01 + rng() * 0.08) * 100) / 100 // 1.01..1.09
        : Math.round((0.92 + rng() * 0.06) * 100) / 100; // 0.92..0.98
    const waistRatio =
      bodyType === 'male'
        ? Math.round((0.8 + rng() * 0.08) * 100) / 100 // 0.80..0.88
        : Math.round((0.66 + rng() * 0.08) * 100) / 100; // 0.66..0.74
    const limbThickness =
      bodyType === 'male'
        ? Math.round((0.98 + rng() * 0.1) * 100) / 100 // 0.98..1.08
        : Math.round((0.88 + rng() * 0.08) * 100) / 100; // 0.88..0.96

    const [jIdx, suitSet] = pick(SUIT_PALETTES);
    const [nIdx, neonSet] = pick(NEON_PAIRS);
    const [sIdx, skinTone] = pick(SKIN_TONES);
    const [hIdx, hairColor] = pick(HAIR_COLORS);
    const [mIdx, metalColor] = pick(METAL_COLORS);
    const [, buildTag] = pick(bodyType === 'male' ? MALE_BUILD_LABELS : FEMALE_BUILD_LABELS);
    const [, archetypeLabel] = pick(ARCHETYPES);

    const signature = `${bodyType}-${helmetStyle}-${helmetDecalStyle}-${cyberArmStyle}-${cyberLegStyle}-${backpackStyle}-${trimPattern}-${jIdx}-${nIdx}-${mIdx}`;

    const existingOwner = allocatedSignatures.get(cleanId);
    if (existingOwner === signature || !usedSignatures.has(signature) || attempt === 95) {
      if (existingOwner && existingOwner !== signature) {
        usedSignatures.delete(existingOwner);
      }
      allocatedSignatures.set(cleanId, signature);
      usedSignatures.add(signature);
      return {
        seedId: cleanId,
        signature,
        bodyType,
        helmetStyle,
        helmetDecalStyle,
        visorStyle,
        cyberArmStyle,
        cyberLegStyle,
        headgearStyle,
        backpackStyle,
        trimPattern,
        heightScale,
        shoulderScale,
        waistRatio,
        limbThickness,
        buildLabel: `${bodyType.toUpperCase()} · ${buildTag} · ${HELMET_LABELS[helmetStyle]}`,
        jacketColor: suitSet[0],
        underSuitColor: suitSet[1],
        pantsColor: suitSet[2],
        metalColor,
        neonPrimary: neonSet[0],
        neonSecondary: neonSet[1],
        visorGlow: neonSet[2],
        skinTone,
        hairColor,
        archetypeLabel,
      };
    }
    attempt++;
  }

  return {
    seedId: cleanId,
    signature: 'fallback',
    bodyType: 'male',
    helmetStyle: 0,
    helmetDecalStyle: 0,
    visorStyle: 0,
    cyberArmStyle: 0,
    cyberLegStyle: 0,
    headgearStyle: 0,
    backpackStyle: 0,
    trimPattern: 0,
    heightScale: 1,
    shoulderScale: 1.03,
    waistRatio: 0.83,
    limbThickness: 1.01,
    buildLabel: 'MALE · STRIKER · STREETFIGHTER',
    jacketColor: SUIT_PALETTES[0][0],
    underSuitColor: SUIT_PALETTES[0][1],
    pantsColor: SUIT_PALETTES[0][2],
    metalColor: METAL_COLORS[0],
    neonPrimary: NEON_PAIRS[0][0],
    neonSecondary: NEON_PAIRS[0][1],
    visorGlow: NEON_PAIRS[0][2],
    skinTone: SKIN_TONES[0],
    hairColor: HAIR_COLORS[0],
    archetypeLabel: ARCHETYPES[0],
  };
}

export interface CyberRunnerPose {
  speedUps: number;
  isSurfing: boolean;
  isGrounded: boolean;
  /** Lateral strafe/turn lean in radians. */
  leanRoll: number;
  /** Surface slope tilt in world-local pitch & roll radians so feet align cleanly with ramps. */
  slopePitch: number;
  slopeRoll: number;
}

/** World-space anchor Object3Ds used by 3D volumetric hand/foot motion trails. */
export interface RunnerTrailAnchors {
  leftFoot: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
  leftHand: THREE.Object3D | null;
  rightHand: THREE.Object3D | null;
}

interface CyberRunnerProps {
  appearance: CharacterAppearance;
  /** Optional active level color theme used to harmonize neon circuit trim & helmet glow. */
  theme?: CourseColorTheme;
  poseRef?: React.MutableRefObject<CyberRunnerPose>;
  trailAnchorsRef?: React.MutableRefObject<RunnerTrailAnchors>;
  ghostMode?: boolean;
  opacity?: number;
  visible?: boolean;
  idleDemo?: boolean;
}

// Anatomical length constants (meters) — sum strictly to realistic human height with sole at y = 0.00
const LEG_THIGH_LEN = 0.43;
const LEG_SHIN_LEN = 0.4;
const FOOT_ANKLE_H = 0.09; // Boot sole rests strictly at world y = 0.00
const HIP_Y_STAND = LEG_THIGH_LEN + LEG_SHIN_LEN + FOOT_ANKLE_H; // 0.92m

// Pre-allocated scratch colors (zero allocations inside useFrame)
const _hslTmp = {h: 0, s: 0, l: 0};
const _colTmp = new THREE.Color();

function harmonizeHexWithTheme(
  themeHex: string | undefined,
  fallbackHex: string,
  hueShift: number,
): string {
  if (!themeHex) return fallbackHex;
  try {
    _colTmp.set(themeHex);
    _colTmp.getHSL(_hslTmp);
    const nextH = (_hslTmp.h + hueShift + 1) % 1;
    _colTmp.setHSL(
      nextH,
      THREE.MathUtils.clamp(_hslTmp.s * 0.95 + 0.05, 0.55, 1),
      THREE.MathUtils.clamp(_hslTmp.l, 0.48, 0.68),
    );
    return `#${_colTmp.getHexString()}`;
  } catch {
    return fallbackHex;
  }
}

// ============================================================================
// PROCEDURAL TECHWEAR, ALLOY & MATCHING MOTORCYCLE HELMET LIVERY TEXTURES
// ============================================================================

const fabricTexCache = new Map<string, {map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture}>();
const helmetTexCache = new Map<string, {map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture}>();
const metalTexCache = new Map<string, THREE.CanvasTexture>();

function getTechwearTextures(
  baseHex: string,
  primaryNeon: string,
  secondaryNeon: string,
  trimPattern: number,
): {map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture} {
  const key = `tw_${baseHex}_${primaryNeon}_${secondaryNeon}_${trimPattern}`;
  const cached = fabricTexCache.get(key);
  if (cached) return cached;

  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  // Matte ballistic ripstop micro-weave + subtle vertical tailoring gradient
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(0.55, baseHex);
  grad.addColorStop(1, '#090c12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Tailored diagonal seam panels & jacket pockets
  ctx.strokeStyle = 'rgba(0,0,0,0.48)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 52);
  ctx.lineTo(size, 52);
  ctx.moveTo(0, 188);
  ctx.lineTo(size, 188);
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.moveTo(0, 122);
  ctx.lineTo(size * 0.5, 74);
  ctx.lineTo(size, 122);
  ctx.stroke();

  // Subtle stitched highlight seams
  ctx.strokeStyle = 'rgba(255,255,255,0.11)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 55);
  ctx.lineTo(size, 55);
  ctx.moveTo(0, 191);
  ctx.lineTo(size, 191);
  ctx.stroke();

  // Emissive circuit trace map (glowing neon seams matching jacket & helmet)
  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const ectx = emCanvas.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  ectx.lineCap = 'round';
  ectx.lineJoin = 'round';

  const variant = trimPattern % 3;
  // Primary circuit seam paths
  ectx.strokeStyle = primaryNeon;
  ectx.lineWidth = 3.2;
  ectx.beginPath();
  if (variant === 0) {
    ectx.moveTo(16, 52);
    ectx.lineTo(84, 52);
    ectx.lineTo(114, 92);
    ectx.lineTo(114, 184);
    ectx.moveTo(size - 16, 52);
    ectx.lineTo(size - 84, 52);
    ectx.lineTo(size - 114, 92);
    ectx.lineTo(size - 114, 184);
  } else if (variant === 1) {
    // Sleek chevron yoke traces
    ectx.moveTo(8, 108);
    ectx.lineTo(size * 0.5, 62);
    ectx.lineTo(size - 8, 108);
    ectx.moveTo(22, 168);
    ectx.lineTo(size * 0.5, 134);
    ectx.lineTo(size - 22, 168);
  } else {
    // Twin vertical cyber racer piping
    ectx.moveTo(size * 0.3, 18);
    ectx.lineTo(size * 0.3, size - 24);
    ectx.moveTo(size * 0.7, 18);
    ectx.lineTo(size * 0.7, size - 24);
    ectx.moveTo(20, 62);
    ectx.lineTo(size * 0.3, 62);
    ectx.moveTo(size - 20, 62);
    ectx.lineTo(size * 0.7, 62);
  }
  ectx.stroke();

  // Secondary micro-circuit accents
  ectx.strokeStyle = secondaryNeon;
  ectx.lineWidth = 2.2;
  const stepOffset = (trimPattern % 3) * 14;
  ectx.beginPath();
  ectx.moveTo(28, 128 + stepOffset * 0.4);
  ectx.lineTo(74, 128 + stepOffset * 0.4);
  ectx.lineTo(94, 152);
  ectx.lineTo(94, 222);
  ectx.moveTo(size - 28, 128 + stepOffset * 0.4);
  ectx.lineTo(size - 74, 128 + stepOffset * 0.4);
  ectx.lineTo(size - 94, 152);
  ectx.lineTo(size - 94, 222);
  ectx.stroke();

  // Tiny glowing nodes
  [
    [84, 52, primaryNeon],
    [size - 84, 52, primaryNeon],
    [94, 222, secondaryNeon],
    [size - 94, 222, secondaryNeon],
  ].forEach(([nx, ny, nc]) => {
    ectx.fillStyle = nc as string;
    ectx.beginPath();
    ectx.arc(nx as number, ny as number, 3.4, 0, Math.PI * 2);
    ectx.fill();
  });

  // Center front/back zipper glow
  ectx.fillStyle = primaryNeon;
  ectx.fillRect(size * 0.5 - 1.5, 16, 3, size - 48);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  const result = {map, emissiveMap};
  if (fabricTexCache.size > 48) {
    const firstKey = fabricTexCache.keys().next().value;
    if (firstKey) {
      const old = fabricTexCache.get(firstKey);
      old?.map.dispose();
      old?.emissiveMap.dispose();
      fabricTexCache.delete(firstKey);
    }
  }
  fabricTexCache.set(key, result);
  return result;
}

/**
 * Generates matching painted motorcycle helmet livery + glowing LED decal emissive map
 * synchronized automatically to the runner's outfit palette & pattern!
 */
function getHelmetLiveryTextures(
  baseHex: string,
  secondaryHex: string,
  metalHex: string,
  primaryNeon: string,
  secondaryNeon: string,
  decalStyle: number,
): {map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture} {
  const key = `hl_${baseHex}_${secondaryHex}_${metalHex}_${primaryNeon}_${secondaryNeon}_${decalStyle}`;
  const cached = helmetTexCache.get(key);
  if (cached) return cached;

  const s = 256;
  const col = document.createElement('canvas');
  col.width = s;
  col.height = s;
  const ctx = col.getContext('2d')!;

  const em = document.createElement('canvas');
  em.width = s;
  em.height = s;
  const ectx = em.getContext('2d')!;

  // Glossy painted motorcycle shell base
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, s, s);

  const style = decalStyle % 4;
  if (style === 0) {
    // Classic twin moto-GP racing stripes centered down front (-Z, u=0.75) & rear (+Z, u=0.25) spine!
    [s * 0.25, s * 0.75].forEach((cx) => {
      ctx.fillStyle = secondaryHex;
      ctx.fillRect(cx - s * 0.07, 0, s * 0.14, s);
      ctx.fillStyle = metalHex;
      ctx.fillRect(cx - s * 0.095, 0, s * 0.02, s);
      ctx.fillRect(cx + s * 0.075, 0, s * 0.02, s);

      ectx.fillStyle = primaryNeon;
      ectx.fillRect(cx - s * 0.042, 0, s * 0.02, s);
      ectx.fillStyle = secondaryNeon;
      ectx.fillRect(cx + s * 0.022, 0, s * 0.02, s);
    });
  } else if (style === 1) {
    // Dual angular aerodynamic chevron speed graphics wrapping cheek -> tail
    ctx.strokeStyle = secondaryHex;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.72);
    ctx.lineTo(s * 0.5, s * 0.32);
    ctx.lineTo(s, s * 0.72);
    ctx.stroke();

    ectx.strokeStyle = primaryNeon;
    ectx.lineWidth = 6;
    ectx.beginPath();
    ectx.moveTo(0, s * 0.65);
    ectx.lineTo(s * 0.5, s * 0.25);
    ectx.lineTo(s, s * 0.65);
    ectx.stroke();

    ectx.strokeStyle = secondaryNeon;
    ectx.lineWidth = 4;
    ectx.beginPath();
    ectx.moveTo(0, s * 0.8);
    ectx.lineTo(s * 0.5, s * 0.4);
    ectx.lineTo(s, s * 0.8);
    ectx.stroke();
  } else if (style === 2) {
    // Asymmetric split color-block livery with crisp stencil stripes
    ctx.fillStyle = secondaryHex;
    ctx.fillRect(0, 0, s * 0.44, s);
    ctx.fillStyle = metalHex;
    ctx.fillRect(s * 0.43, 0, s * 0.04, s);

    ectx.fillStyle = primaryNeon;
    ectx.fillRect(s * 0.445, 0, 5, s);
    ectx.fillStyle = secondaryNeon;
    for (let i = 0; i < 6; i++) {
      ectx.fillRect(s * 0.62, 24 + i * 36, 48 - i * 4, 6);
    }
  } else {
    // Cyber-circuit hex livery matching jacket PCB trace aesthetic
    ctx.strokeStyle = metalHex;
    ctx.lineWidth = 2;
    for (let y = 16; y < s; y += 28) {
      for (let x = 16; x < s; x += 32) {
        ctx.strokeRect(x + ((y / 28) % 2) * 14, y, 20, 14);
      }
    }
    ectx.strokeStyle = primaryNeon;
    ectx.lineWidth = 3;
    ectx.beginPath();
    ectx.moveTo(24, 30);
    ectx.lineTo(96, 30);
    ectx.lineTo(128, 72);
    ectx.lineTo(128, s - 24);
    ectx.moveTo(s - 24, 30);
    ectx.lineTo(s - 96, 30);
    ectx.lineTo(s - 128, 72);
    ectx.stroke();
    ectx.strokeStyle = secondaryNeon;
    ectx.lineWidth = 2.5;
    ectx.beginPath();
    ectx.moveTo(0, s * 0.56);
    ectx.lineTo(s * 0.3, s * 0.56);
    ectx.lineTo(s * 0.38, s * 0.72);
    ectx.moveTo(s, s * 0.56);
    ectx.lineTo(s * 0.7, s * 0.56);
    ectx.lineTo(s * 0.62, s * 0.72);
    ectx.stroke();
  }

  // Subtle lower rubberized skirt trim (bottom of shell corresponds to v=0 => canvas bottom row!)
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, s - 22, s, 22);

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;

  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;

  const result = {map, emissiveMap};
  if (helmetTexCache.size > 48) {
    const firstKey = helmetTexCache.keys().next().value;
    if (firstKey) {
      const old = helmetTexCache.get(firstKey);
      old?.map.dispose();
      old?.emissiveMap.dispose();
      helmetTexCache.delete(firstKey);
    }
  }
  helmetTexCache.set(key, result);
  return result;
}

function getCyberMetalTexture(metalHex: string, accentHex: string): THREE.CanvasTexture {
  const key = `m_${metalHex}_${accentHex}`;
  const cached = metalTexCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = metalHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 3) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(0,0,0,0.48)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 18, size - 8, 34);
  ctx.strokeRect(4, 62, size - 8, 42);
  ctx.fillStyle = accentHex;
  ctx.fillRect(14, 54, size - 28, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (metalTexCache.size > 32) {
    const firstKey = metalTexCache.keys().next().value;
    if (firstKey) {
      metalTexCache.get(firstKey)?.dispose();
      metalTexCache.delete(firstKey);
    }
  }
  metalTexCache.set(key, tex);
  return tex;
}

// ============================================================================
// ANATOMICAL LOFTED BUFFER GEOMETRIES (Male & Female Builds + Moto Helmets!)
// ============================================================================

interface ProfileRing {
  y: number;
  rx: number;
  rzFront: number; // -Z front depth
  rzBack: number;  // +Z back depth
  shiftZ?: number;
}

/** Builds a smooth contoured organic mesh from asymmetric front/back elliptical rings (outward CCW!). */
function buildContouredBodyGeometry(rings: ProfileRing[], segments = 18): THREE.BufferGeometry {
  const rowCount = rings.length;
  const cols = segments + 1;
  const positions = new Float32Array(rowCount * cols * 3);
  const uvs = new Float32Array(rowCount * cols * 2);
  const indices: number[] = [];

  let totalLen = 0;
  const vCoord = new Float32Array(rowCount);
  for (let r = 1; r < rowCount; r++) {
    const dy = rings[r].y - rings[r - 1].y;
    const dr = rings[r].rx - rings[r - 1].rx;
    totalLen += Math.hypot(dr, dy);
    vCoord[r] = totalLen;
  }
  const invLen = totalLen > 1e-6 ? 1 / totalLen : 1;

  let pi = 0;
  let ui = 0;
  for (let r = 0; r < rowCount; r++) {
    const ring = rings[r];
    const v = vCoord[r] * invLen;
    const sz = ring.shiftZ ?? 0;
    for (let s = 0; s <= segments; s++) {
      const u = s / segments;
      const theta = u * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      // Smoothly blend front (-Z when st < 0) and back (+Z when st > 0) radii
      const rz = st < 0 ? ring.rzFront : ring.rzBack;
      positions[pi++] = ct * ring.rx;
      positions[pi++] = ring.y;
      positions[pi++] = st * rz + sz;
      uvs[ui++] = u;
      uvs[ui++] = v;
    }
  }

  for (let r = 0; r < rowCount - 1; r++) {
    const row0 = r * cols;
    const row1 = (r + 1) * cols;
    for (let s = 0; s < segments; s++) {
      const a = row0 + s;
      const b = row0 + s + 1;
      const c = row1 + s;
      const d = row1 + s + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Realistic athletic male vs. athletic female torso shell. */
function buildAnatomicalTorso(isFemale: boolean, waistRatio: number): THREE.BufferGeometry {
  if (isFemale) {
    const w = 0.128 * (waistRatio / 0.7);
    return buildContouredBodyGeometry([
      {y: -0.02, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
      {y: 0.0, rx: 0.145, rzFront: 0.095, rzBack: 0.105},       // Waist-hip flare
      {y: 0.08, rx: w * 0.84, rzFront: 0.088, rzBack: 0.085},   // Tapered narrow waist
      {y: 0.18, rx: w * 0.92, rzFront: 0.096, rzBack: 0.092},   // Lower ribcage
      {y: 0.29, rx: 0.142, rzFront: 0.132, rzBack: 0.098},      // Natural athletic chest curve
      {y: 0.36, rx: 0.156, rzFront: 0.122, rzBack: 0.102},      // Upper chest / collarbone
      {y: 0.43, rx: 0.152, rzFront: 0.092, rzBack: 0.095},      // Sleek shoulders / traps
      {y: 0.48, rx: 0.064, rzFront: 0.06, rzBack: 0.062},       // Slimmer neck base
      {y: 0.5, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
    ]);
  }
  const w = 0.138 * (waistRatio / 0.84);
  return buildContouredBodyGeometry([
    {y: -0.02, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
    {y: 0.0, rx: 0.142, rzFront: 0.1, rzBack: 0.102},           // Athletic hips
    {y: 0.09, rx: w * 0.96, rzFront: 0.102, rzBack: 0.098},     // Trim core waist
    {y: 0.2, rx: w * 1.1, rzFront: 0.114, rzBack: 0.106},       // Tapered lower lats
    {y: 0.31, rx: 0.178, rzFront: 0.132, rzBack: 0.118},        // Broad athletic pectorals/lats
    {y: 0.39, rx: 0.194, rzFront: 0.12, rzBack: 0.122},         // Squared upper back/shoulders
    {y: 0.45, rx: 0.168, rzFront: 0.095, rzBack: 0.102},        // Muscular traps
    {y: 0.495, rx: 0.075, rzFront: 0.072, rzBack: 0.072},       // Strong neck base
    {y: 0.51, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
  ]);
}

/** Fitted cropped techwear jacket hugging the exact male/female torso anatomy. */
function buildFittedJacket(isFemale: boolean, waistRatio: number): THREE.BufferGeometry {
  if (isFemale) {
    const w = 0.14 * (waistRatio / 0.7);
    return buildContouredBodyGeometry([
      {y: -0.015, rx: 0.166, rzFront: 0.112, rzBack: 0.124},    // Tailored cropped flare hem
      {y: 0.08, rx: w * 0.9, rzFront: 0.102, rzBack: 0.1},
      {y: 0.18, rx: w * 1.0, rzFront: 0.11, rzBack: 0.108},
      {y: 0.29, rx: 0.156, rzFront: 0.146, rzBack: 0.112},
      {y: 0.37, rx: 0.17, rzFront: 0.132, rzBack: 0.116},
      {y: 0.44, rx: 0.162, rzFront: 0.104, rzBack: 0.108},
      {y: 0.47, rx: 0.096, rzFront: 0.086, rzBack: 0.092},
    ]);
  }
  const w = 0.152 * (waistRatio / 0.84);
  return buildContouredBodyGeometry([
    {y: -0.01, rx: 0.16, rzFront: 0.116, rzBack: 0.12},
    {y: 0.09, rx: w * 1.02, rzFront: 0.114, rzBack: 0.112},
    {y: 0.2, rx: w * 1.16, rzFront: 0.128, rzBack: 0.12},
    {y: 0.32, rx: 0.194, rzFront: 0.148, rzBack: 0.132},
    {y: 0.4, rx: 0.208, rzFront: 0.134, rzBack: 0.136},
    {y: 0.455, rx: 0.18, rzFront: 0.108, rzBack: 0.114},
    {y: 0.482, rx: 0.106, rzFront: 0.092, rzBack: 0.096},
  ]);
}

/** Realistic contoured male vs. female pelvis / armored hip base. */
function buildAnatomicalPelvis(isFemale: boolean): THREE.BufferGeometry {
  if (isFemale) {
    return buildContouredBodyGeometry([
      {y: -0.1, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
      {y: -0.075, rx: 0.148, rzFront: 0.096, rzBack: 0.128},    // Natural glute curve
      {y: -0.01, rx: 0.168, rzFront: 0.102, rzBack: 0.134},     // Athletic hip curve
      {y: 0.055, rx: 0.154, rzFront: 0.096, rzBack: 0.112},
      {y: 0.095, rx: 0.132, rzFront: 0.088, rzBack: 0.09},      // Seamless tuck into waist
      {y: 0.105, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
    ]);
  }
  return buildContouredBodyGeometry([
    {y: -0.1, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
    {y: -0.072, rx: 0.138, rzFront: 0.1, rzBack: 0.116},
    {y: -0.005, rx: 0.15, rzFront: 0.104, rzBack: 0.12},
    {y: 0.055, rx: 0.146, rzFront: 0.1, rzBack: 0.106},
    {y: 0.095, rx: 0.142, rzFront: 0.096, rzBack: 0.098},
    {y: 0.105, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
  ]);
}

function buildAnatomicalThigh(isFemale: boolean): THREE.BufferGeometry {
  const s = isFemale ? 1.03 : 0.98;
  return buildContouredBodyGeometry(
    [
      {y: -0.45, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
      {y: -0.425, rx: 0.056, rzFront: 0.058, rzBack: 0.054},     // Knee taper
      {y: -0.34, rx: 0.066, rzFront: 0.074, rzBack: 0.064},      // Distal quad
      {y: -0.21, rx: 0.078 * s, rzFront: 0.09 * s, rzBack: 0.08 * s}, // Quad/hamstring peak
      {y: -0.08, rx: 0.088 * s, rzFront: 0.094 * s, rzBack: 0.094 * s}, // Upper hip thigh
      {y: 0.01, rx: 0.084 * s, rzFront: 0.088 * s, rzBack: 0.088 * s},
      {y: 0.055, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
    ],
    14,
  );
}

function buildAnatomicalShin(isFemale: boolean): THREE.BufferGeometry {
  const s = isFemale ? 0.94 : 1.0;
  return buildContouredBodyGeometry(
    [
      {y: -0.41, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
      {y: -0.395, rx: 0.036 * s, rzFront: 0.038 * s, rzBack: 0.042 * s}, // Sleek ankle
      {y: -0.32, rx: 0.041 * s, rzFront: 0.042 * s, rzBack: 0.048 * s},
      {y: -0.2, rx: 0.054 * s, rzFront: 0.05 * s, rzBack: 0.068 * s},    // Calf gastrocnemius curve
      {y: -0.1, rx: 0.06 * s, rzFront: 0.052 * s, rzBack: 0.074 * s},
      {y: 0.0, rx: 0.054 * s, rzFront: 0.054 * s, rzBack: 0.056 * s},
      {y: 0.04, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
    ],
    14,
  );
}

function buildAnatomicalUpperArm(isFemale: boolean): THREE.BufferGeometry {
  const s = isFemale ? 0.88 : 1.03;
  // Distinct sculpted deltoid cap -> bicep peak (-Z) & tricep sweep (+Z) -> clean elbow taper
  return buildContouredBodyGeometry(
    [
      {y: -0.285, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
      {y: -0.265, rx: 0.038 * s, rzFront: 0.037 * s, rzBack: 0.042 * s},   // Narrow elbow neck
      {y: -0.215, rx: 0.045 * s, rzFront: 0.05 * s, rzBack: 0.05 * s},     // Lower bicep/tricep taper
      {y: -0.155, rx: 0.053 * s, rzFront: 0.068 * s, rzBack: 0.062 * s, shiftZ: -0.004}, // Distinct bicep peak (-Z)
      {y: -0.1, rx: 0.056 * s, rzFront: 0.062 * s, rzBack: 0.072 * s, shiftZ: 0.005},    // Distinct tricep sweep (+Z)
      {y: -0.035, rx: 0.063 * s, rzFront: 0.064 * s, rzBack: 0.068 * s},   // Deltoid belly
      {y: 0.018, rx: 0.056 * s, rzFront: 0.056 * s, rzBack: 0.058 * s},    // Shoulder socket root
      {y: 0.05, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
    ],
    16,
  );
}

function buildAnatomicalForearm(isFemale: boolean): THREE.BufferGeometry {
  const s = isFemale ? 0.86 : 1.02;
  // Distinct proximal brachioradialis/extensor swell -> sleek tapered wrist cuff
  return buildContouredBodyGeometry(
    [
      {y: -0.265, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
      {y: -0.252, rx: 0.028 * s, rzFront: 0.026 * s, rzBack: 0.027 * s},   // Crisp slim wrist
      {y: -0.2, rx: 0.031 * s, rzFront: 0.032 * s, rzBack: 0.033 * s},     // Tendon taper
      {y: -0.135, rx: 0.039 * s, rzFront: 0.043 * s, rzBack: 0.044 * s},   // Mid-forearm taper
      {y: -0.068, rx: 0.049 * s, rzFront: 0.052 * s, rzBack: 0.056 * s, shiftZ: 0.003}, // Forearm muscle peak
      {y: -0.015, rx: 0.044 * s, rzFront: 0.044 * s, rzBack: 0.047 * s},   // Elbow insertion
      {y: 0.02, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
    ],
    16,
  );
}

/** Sculpted rounded elbow pad cup wrapping the rear (+Z) outer side of each elbow joint. */
function buildRoundedElbowPad(scale: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.044 * scale);
  shape.quadraticCurveTo(0.036 * scale, 0.04 * scale, 0.042 * scale, 0.0);
  shape.quadraticCurveTo(0.036 * scale, -0.042 * scale, 0, -0.05 * scale);
  shape.quadraticCurveTo(-0.036 * scale, -0.042 * scale, -0.042 * scale, 0.0);
  shape.quadraticCurveTo(-0.036 * scale, 0.04 * scale, 0, 0.044 * scale);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022 * scale,
    bevelEnabled: true,
    bevelThickness: 0.014 * scale,
    bevelSize: 0.008 * scale,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

/** Sculpted curved neck with subtle athletic sternocleidomastoid taper. */
function buildSculptedNeck(isFemale: boolean): THREE.BufferGeometry {
  const s = isFemale ? 0.88 : 1.02;
  return buildContouredBodyGeometry(
    [
      {y: -0.03, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
      {y: 0.0, rx: 0.072 * s, rzFront: 0.068 * s, rzBack: 0.074 * s},      // Clavicle/trap root
      {y: 0.045, rx: 0.058 * s, rzFront: 0.056 * s, rzBack: 0.062 * s},    // Mid neck waist
      {y: 0.095, rx: 0.053 * s, rzFront: 0.054 * s, rzBack: 0.058 * s},    // Upper neck
      {y: 0.135, rx: 0.058 * s, rzFront: 0.058 * s, rzBack: 0.062 * s},    // Skull/helmet socket
      {y: 0.15, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
    ],
    14,
  );
}

/** Sculpted contoured rear scapula back armor plate (+Z back, clearly visible in 3P view!). */
function buildBackArmorPlate(isFemale: boolean): THREE.ExtrudeGeometry {
  const s = isFemale ? 0.88 : 1.02;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.115 * s);
  shape.lineTo(0.118 * s, 0.092 * s);
  shape.lineTo(0.142 * s, 0.012 * s);
  shape.lineTo(0.105 * s, -0.095 * s);
  shape.lineTo(0, -0.125 * s);
  shape.lineTo(-0.105 * s, -0.095 * s);
  shape.lineTo(-0.142 * s, 0.012 * s);
  shape.lineTo(-0.118 * s, 0.092 * s);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Sleek sculpted full-face cyberpunk motorcycle helmet shell facing -Z:
 * Rounded crown, tapered cheek profile, jutting aerodynamic chin bar (-Z),
 * and swept-back moto-GP tail spoiler contour (+Z)!
 */
function buildMotorcycleHelmetShell(helmetStyle: number): THREE.BufferGeometry {
  const isAero = helmetStyle === 1 || helmetStyle === 5;
  const isAngular = helmetStyle === 0 || helmetStyle === 2;
  const tailExt = isAero ? 0.215 : isAngular ? 0.19 : 0.175;
  const chinExt = helmetStyle === 2 ? 0.19 : helmetStyle === 0 ? 0.18 : 0.168;

  return buildContouredBodyGeometry(
    [
      {y: -0.012, rx: 0.01, rzFront: 0.01, rzBack: 0.01},
      // Neck skirt tuck + forward chin bar lip
      {y: 0.0, rx: 0.112, rzFront: 0.148, rzBack: 0.132, shiftZ: -0.008},
      // Strong sculpted full-face jaw / chin guard
      {y: 0.045, rx: 0.128, rzFront: chinExt, rzBack: 0.155, shiftZ: -0.006},
      // Cheekbone / visor lower rim
      {y: 0.095, rx: 0.138, rzFront: 0.162, rzBack: 0.176, shiftZ: 0.0},
      // Eye-port / wide aero mid-shell
      {y: 0.155, rx: 0.142, rzFront: 0.152, rzBack: tailExt, shiftZ: 0.008},
      // Brow ridge curving smoothly into upper aerodynamic dome
      {y: 0.215, rx: 0.128, rzFront: 0.132, rzBack: tailExt * 0.88, shiftZ: 0.012},
      // Crown dome
      {y: 0.262, rx: 0.088, rzFront: 0.095, rzBack: 0.128, shiftZ: 0.01},
      {y: 0.285, rx: 0.01, rzFront: 0.01, rzBack: 0.01, shiftZ: 0.005},
    ],
    22,
  );
}

/**
 * Flush curved wrap-around motorcycle helmet visor shell positioned over the front (-Z) eye port!
 */
function buildHelmetVisorShell(heightSpan: number, arcRad: number): THREE.BufferGeometry {
  const segU = 18;
  const segV = 5;
  const cols = segU + 1;
  const rows = segV + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  // Front (-Z) corresponds to theta = 1.5 * PI
  const startTheta = Math.PI * 1.5 - arcRad * 0.5;
  const yMin = 0.095;
  const yMax = yMin + heightSpan;

  let pi = 0;
  let ui = 0;
  for (let r = 0; r < rows; r++) {
    const v = r / segV;
    const y = yMin + v * (yMax - yMin);
    const bulge = Math.sin(v * Math.PI) * 0.012;
    const rx = 0.143 + bulge - Math.abs(v - 0.5) * 0.012;
    const rz = 0.165 + bulge - v * 0.014;
    for (let s = 0; s <= segU; s++) {
      const u = s / segU;
      const theta = startTheta + u * arcRad;
      // Subtle downward center V-cut on front visor lip
      const centerDip = Math.cos((u - 0.5) * Math.PI) * (1 - v) * 0.012;
      positions[pi++] = Math.cos(theta) * rx;
      positions[pi++] = y - centerDip;
      positions[pi++] = Math.sin(theta) * rz;
      uvs[ui++] = u;
      uvs[ui++] = v;
    }
  }

  for (let r = 0; r < segV; r++) {
    const row0 = r * cols;
    const row1 = (r + 1) * cols;
    for (let s = 0; s < segU; s++) {
      const a = row0 + s;
      const b = row0 + s + 1;
      const c = row1 + s;
      const d = row1 + s + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildPoppedCollarGeometry(tallFactor: number): THREE.ExtrudeGeometry {
  const outerR = 0.142;
  const innerR = 0.116;
  const startA = -Math.PI * 0.22;
  const endA = Math.PI * 1.22;
  const shape = new THREE.Shape();
  const segs = 16;
  for (let i = 0; i <= segs; i++) {
    const a = startA + (i / segs) * (endA - startA);
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = startA + (i / segs) * (endA - startA);
    shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.11 * tallFactor,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.scale(1.06, 1.0, 0.96);
  return geo;
}

function buildArmorPlateGeometry(w: number, h: number, depth: number): THREE.ExtrudeGeometry {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw * 0.72, hh);
  shape.lineTo(hw * 0.72, hh);
  shape.lineTo(hw, hh * 0.3);
  shape.lineTo(hw * 0.85, -hh);
  shape.lineTo(0, -hh * 1.12);
  shape.lineTo(-hw * 0.85, -hh);
  shape.lineTo(-hw, hh * 0.3);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.45,
    bevelSize: Math.min(w, h) * 0.06,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildBootGeometry(isFemale: boolean): THREE.ExtrudeGeometry {
  // Futuristic parkour boot upper silhouette (toe oriented along -Z, elevated heel wedge & rocker sole)
  const scaleW = isFemale ? 0.042 : 0.048;
  const toeLen = isFemale ? 0.162 : 0.18;
  const heelBack = 0.078;
  const shape = new THREE.Shape();
  // Elevated rocker arch between heel contact (+heelBack) and forefoot ball (+toeLen*0.66)
  shape.moveTo(-heelBack, 0.022);
  shape.lineTo(-heelBack * 0.35, 0.022);
  shape.quadraticCurveTo(0.025, 0.036, 0.068, 0.022); // Sculpted athletic midfoot arch cutout
  shape.lineTo(toeLen * 0.72, 0.02);
  shape.quadraticCurveTo(toeLen * 0.94, 0.024, toeLen, 0.046); // Upward-angled parkour toe spring
  shape.quadraticCurveTo(toeLen * 0.88, 0.072, 0.038, 0.086);
  shape.lineTo(0.022, 0.125); // High-top ankle collar front
  shape.lineTo(-0.046, 0.13); // Padded Achilles cuff back
  shape.lineTo(-heelBack, 0.056);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: scaleW * 2,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, -0.083, -scaleW);
  geo.rotateY(Math.PI / 2); // Orient toe forward along -Z!
  return geo;
}

/** Angled futuristic parkour sole plate (heel wedge + arched bridge + angled forefoot toe pad). */
function buildBootSoleGeometry(isFemale: boolean): THREE.ExtrudeGeometry {
  const scaleW = isFemale ? 0.048 : 0.054;
  const toeLen = isFemale ? 0.168 : 0.186;
  const heelBack = 0.082;
  const shape = new THREE.Shape();
  // Bottom contact points sit at y = 0.000; arch & toe spring angle cleanly upward
  shape.moveTo(-heelBack, 0.008);
  shape.lineTo(-heelBack * 0.76, 0.0);               // Heel strike bevel
  shape.lineTo(-0.012, 0.0);                          // Rear heel ground pad
  shape.quadraticCurveTo(0.028, 0.019, 0.068, 0.0);   // Angled midfoot cutout arch
  shape.lineTo(toeLen * 0.68, 0.0);                   // Forefoot ground pad
  shape.lineTo(toeLen * 1.02, 0.032);                 // Sharply angled parkour toe rocker
  shape.lineTo(toeLen * 0.94, 0.046);
  shape.lineTo(toeLen * 0.64, 0.024);
  shape.quadraticCurveTo(0.028, 0.038, -0.012, 0.026);
  shape.lineTo(-heelBack, 0.03);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: scaleW * 2,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 8,
  });
  // Shift up by bevelSize (+0.004) so lowest tread vertex rests strictly at y = -0.090 (world y = 0.000!)
  geo.translate(0, -0.086, -scaleW);
  geo.rotateY(Math.PI / 2); // Toe points along -Z
  return geo;
}

function buildHelmetSpoilerGeometry(height: number, length: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(length * 0.48, height * 0.96, length, height * 0.46);
  shape.lineTo(length * 0.86, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  geo.rotateY(-Math.PI / 2); // Sweeps backward along +Z
  return geo;
}

function buildCoatTailGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.08, 0);
  shape.lineTo(0.08, 0);
  shape.lineTo(0.095, -0.25);
  shape.lineTo(0.02, -0.33);
  shape.lineTo(-0.065, -0.26);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  return geo;
}

function buildWingBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.14, 0.22, 0.26, 0.18);
  shape.lineTo(0.16, -0.08);
  shape.quadraticCurveTo(0.06, -0.1, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

/**
 * Realistic stylized human cyberpunk runner (athletic male or athletic female) wearing a
 * fitted techwear jacket, popped collar, armored pants, sculpted gloves & boots, and a
 * unique full-face cyberpunk motorcycle helmet whose painted livery, metallic accents, and
 * LED visor strips match the character's outfit and harmonize with the active level theme.
 * Boot soles sit strictly at world y = 0.00; physics uses the standardized 0.5m × 1.85m capsule.
 */
export const CyberRunner = React.forwardRef<THREE.Group, CyberRunnerProps>(
  function CyberRunner(
    {
      appearance,
      theme,
      poseRef,
      trailAnchorsRef,
      ghostMode = false,
      opacity = 1,
      visible = true,
      idleDemo = false,
    },
    ref,
  ) {
    const bodyPivotRef = useRef<THREE.Group>(null);
    const torsoGroupRef = useRef<THREE.Group>(null);
    const headRef = useRef<THREE.Group>(null);
    const leftLegRef = useRef<THREE.Group>(null);
    const leftShinRef = useRef<THREE.Group>(null);
    const leftFootRef = useRef<THREE.Group>(null);
    const rightLegRef = useRef<THREE.Group>(null);
    const rightShinRef = useRef<THREE.Group>(null);
    const rightFootRef = useRef<THREE.Group>(null);
    const leftArmRef = useRef<THREE.Group>(null);
    const leftForearmRef = useRef<THREE.Group>(null);
    const rightArmRef = useRef<THREE.Group>(null);
    const rightForearmRef = useRef<THREE.Group>(null);
    const leftCoatRef = useRef<THREE.Mesh>(null);
    const rightCoatRef = useRef<THREE.Mesh>(null);

    // Animation state refs (zero React re-renders!)
    const prevGroundedRef = useRef(true);
    const landingImpactRef = useRef(0);
    const prevSpeedRef = useRef(0);

    const a = appearance;
    const isFemale = a.bodyType === 'female';
    const helmetStyle = (a.helmetStyle ?? 0) % 6;
    const helmetDecalStyle = (a.helmetDecalStyle ?? 0) % 4;
    const hScale = THREE.MathUtils.clamp(a.heightScale || 1, 0.94, 1.04);
    const shScale = THREE.MathUtils.clamp(a.shoulderScale || 1, 0.92, 1.09);
    const wRatio = THREE.MathUtils.clamp(a.waistRatio || (isFemale ? 0.7 : 0.84), 0.66, 0.95);
    const limbR = THREE.MathUtils.clamp(a.limbThickness || 1, 0.88, 1.08);

    // Anatomical shoulder & hip anchor offsets tuned per male/female body build
    const shoulderOffsetX = isFemale ? 0.195 : 0.228;
    const hipOffsetX = isFemale ? 0.118 : 0.104;

    const sigHash = useMemo(() => hashSeed(a.signature || a.seedId), [a.signature, a.seedId]);
    const collarStyle = (sigHash >>> 3) % 3;
    const bladeFeet = ((sigHash >>> 6) % 5) === 0; // 20% sport carbon running blades
    const hasCoatTails = ((sigHash >>> 8) % 3) !== 0;

    // Harmonize neon trim colors with active level theme while preserving per-runner uniqueness
    const neonPrimary = useMemo(() => {
      if (ghostMode) return a.neonPrimary;
      const shift = (((sigHash % 11) - 5) * 0.012);
      return harmonizeHexWithTheme(theme?.neonEdge, a.neonPrimary, shift);
    }, [theme?.neonEdge, a.neonPrimary, sigHash, ghostMode]);

    const neonSecondary = useMemo(() => {
      if (ghostMode) return a.neonSecondary;
      const shift = ((((sigHash >>> 4) % 11) - 5) * 0.014);
      return harmonizeHexWithTheme(theme?.outerNeonEdge || theme?.boostColor, a.neonSecondary, shift);
    }, [theme?.outerNeonEdge, theme?.boostColor, a.neonSecondary, sigHash, ghostMode]);

    // Memoized sculpted anatomical & motorcycle helmet geometries (disposed cleanly on unmount)
    const geos = useMemo(
      () => ({
        torso: buildAnatomicalTorso(isFemale, wRatio),
        jacket: buildFittedJacket(isFemale, wRatio),
        pelvis: buildAnatomicalPelvis(isFemale),
        neck: buildSculptedNeck(isFemale),
        thigh: buildAnatomicalThigh(isFemale),
        shin: buildAnatomicalShin(isFemale),
        upperArm: buildAnatomicalUpperArm(isFemale),
        forearm: buildAnatomicalForearm(isFemale),
        elbowPad: buildRoundedElbowPad(isFemale ? 0.9 : 1.04),
        boot: buildBootGeometry(isFemale),
        bootSole: buildBootSoleGeometry(isFemale),
        backPlate: buildBackArmorPlate(isFemale),
        helmetShell: buildMotorcycleHelmetShell(helmetStyle),
        helmetVisor: buildHelmetVisorShell(
          helmetStyle === 1 ? 0.095 : helmetStyle === 3 ? 0.082 : 0.088,
          helmetStyle === 1 ? Math.PI * 0.8 : Math.PI * 0.72,
        ),
        collar: buildPoppedCollarGeometry(collarStyle === 0 ? 1.15 : collarStyle === 1 ? 0.92 : 1.0),
        shoulderPad: buildArmorPlateGeometry(isFemale ? 0.128 : 0.15, 0.125, 0.022),
        kneePad: buildArmorPlateGeometry(isFemale ? 0.096 : 0.112, 0.138, 0.026),
        chestPlate: buildArmorPlateGeometry(isFemale ? 0.2 : 0.245, 0.165, 0.022),
        helmetSpoiler: buildHelmetSpoilerGeometry(helmetStyle === 1 ? 0.11 : 0.082, 0.24),
        coatTail: buildCoatTailGeometry(),
        wingBlade: buildWingBladeGeometry(),
      }),
      [isFemale, wRatio, collarStyle, helmetStyle],
    );

    useEffect(() => {
      return () => {
        Object.values(geos).forEach((g) => g.dispose());
      };
    }, [geos]);

    const suitColor = ghostMode ? neonPrimary : a.jacketColor;
    const secondaryColor = ghostMode ? neonSecondary : a.underSuitColor;
    const pantsColor = ghostMode ? neonPrimary : a.pantsColor;

    // Matching fabric, cybernetic alloy & painted motorcycle helmet livery textures
    const jacketTex = useMemo(
      () => getTechwearTextures(suitColor, neonPrimary, neonSecondary, a.trimPattern),
      [suitColor, neonPrimary, neonSecondary, a.trimPattern],
    );
    const pantsTex = useMemo(
      () => getTechwearTextures(pantsColor, neonSecondary, neonPrimary, (a.trimPattern + 2) % 6),
      [pantsColor, neonSecondary, neonPrimary, a.trimPattern],
    );
    const helmetTex = useMemo(
      () =>
        getHelmetLiveryTextures(
          suitColor,
          secondaryColor,
          a.metalColor,
          neonPrimary,
          neonSecondary,
          helmetDecalStyle,
        ),
      [suitColor, secondaryColor, a.metalColor, neonPrimary, neonSecondary, helmetDecalStyle],
    );
    const alloyTex = useMemo(
      () => getCyberMetalTexture(a.metalColor, neonPrimary),
      [a.metalColor, neonPrimary],
    );

    const matProps = useMemo(
      () => ({
        transparent: ghostMode || opacity < 0.99,
        opacity: ghostMode ? Math.min(0.84, opacity) : opacity,
        depthWrite: !ghostMode && opacity >= 0.95,
      }),
      [ghostMode, opacity],
    );

    const trimGlow = ghostMode ? 1.5 : 1.95;

    useFrame(({clock}, rawDt) => {
      const dt = Math.min(rawDt, 0.05);
      const t = clock.getElapsedTime();
      const pivot = bodyPivotRef.current;
      const torso = torsoGroupRef.current;
      if (!pivot || !torso) return;

      let speed = 0;
      let isSurfing = false;
      let isGrounded = true;
      let leanRoll = 0;
      let slopePitch = 0;
      let slopeRoll = 0;

      if (idleDemo) {
        leanRoll = Math.sin(t * 1.1) * 0.03;
      } else if (poseRef?.current) {
        const p = poseRef.current;
        speed = p.speedUps;
        isSurfing = p.isSurfing;
        isGrounded = p.isGrounded;
        leanRoll = p.leanRoll;
        slopePitch = p.slopePitch;
        slopeRoll = p.slopeRoll;
      }

      // Detect airborne -> grounded transition to trigger smooth landing squat & absorption!
      if (!prevGroundedRef.current && isGrounded && !idleDemo) {
        landingImpactRef.current = Math.min(1, 0.45 + Math.min(0.55, prevSpeedRef.current / 650));
      }
      prevGroundedRef.current = isGrounded;
      prevSpeedRef.current = speed;

      if (landingImpactRef.current > 0) {
        landingImpactRef.current = Math.max(0, landingImpactRef.current - dt * 3.8);
      }
      const landFlex = Math.sin(landingImpactRef.current * Math.PI) * 0.85;
      const speedNorm = Math.min(1, speed / 720);

      // Articulated joint target angles (subtle natural posture difference for male vs. female runners).
      // Right-hand rule around +X: positive swings limb forward (-Z), negative swings backward (+Z).
      let lLegX = 0, lLegZ = isFemale ? -0.015 : -0.035, lShinX = -0.08, lFootX = 0;
      let rLegX = 0, rLegZ = isFemale ? 0.015 : 0.035, rShinX = -0.08, rFootX = 0;
      let lArmX = 0, lArmZ = -0.14, lForeX = 0.35;
      let rArmX = 0, rArmZ = 0.14, rForeX = 0.35;
      let torsoPitch = 0;
      let torsoYaw = 0;
      let torsoRoll = 0;

      if (isSurfing) {
        const tuck = 0.25 + speedNorm * 0.42;
        lLegX = 0.42 + tuck * 0.45;
        lLegZ = -0.08;
        lShinX = -0.68 - tuck * 0.65;
        lFootX = -(lLegX + lShinX) + slopePitch * 0.45;

        rLegX = -0.12 + tuck * 0.28;
        rLegZ = 0.09;
        rShinX = -0.52 - tuck * 0.52;
        rFootX = -(rLegX + rShinX) + slopePitch * 0.45;

        torsoPitch = -0.32 - speedNorm * 0.24 + slopePitch * 0.45;
        torsoYaw = -0.18 + leanRoll * 0.35;
        torsoRoll = leanRoll * 0.55;

        lArmX = 0.24 + speedNorm * 0.22;
        lArmZ = -0.46 - leanRoll * 0.4;
        lForeX = 0.58 + speedNorm * 0.2;
        rArmX = -0.18 - speedNorm * 0.12;
        rArmZ = 0.48 + leanRoll * 0.4;
        rForeX = 0.62 + speedNorm * 0.18;
      } else if (!isGrounded) {
        const wave = Math.sin(t * 4.2) * 0.045;
        lLegX = 0.52 + speedNorm * 0.22 + wave;
        lShinX = -0.92 - speedNorm * 0.18;
        lFootX = 0.35;
        rLegX = -0.22 + speedNorm * 0.18 - wave;
        rShinX = -0.62;
        rFootX = 0.3;

        torsoPitch = -0.2 - speedNorm * 0.18;
        torsoYaw = leanRoll * 0.25;
        lArmX = -0.28 + speedNorm * 0.35;
        lArmZ = -0.38;
        lForeX = 0.68;
        rArmX = 0.16 + speedNorm * 0.28;
        rArmZ = 0.38;
        rForeX = 0.58;
      } else if (speed > 28) {
        const freq = Math.min(18, 6.2 + speed * 0.03);
        const stride = t * freq;
        const amp = Math.min(0.86, 0.28 + speed / 340);

        const sL = Math.sin(stride);
        const sR = Math.sin(stride + Math.PI);
        lLegX = sL * amp + landFlex * 0.48;
        lShinX = -Math.max(0.12, -Math.sin(stride + 0.55) * amp * 1.18) - landFlex * 0.85;
        lFootX = -(lLegX + lShinX) * 0.35;

        rLegX = sR * amp + landFlex * 0.48;
        rShinX = -Math.max(0.12, -Math.sin(stride + Math.PI + 0.55) * amp * 1.18) - landFlex * 0.85;
        rFootX = -(rLegX + rShinX) * 0.35;

        torsoPitch = -0.18 - speedNorm * 0.16 - landFlex * 0.28;
        torsoYaw = -sL * amp * (isFemale ? 0.26 : 0.2);
        torsoRoll = sL * (isFemale ? 0.065 : 0.042);

        lArmX = sR * amp * 0.92;
        lArmZ = -0.18 - landFlex * 0.28;
        lForeX = 0.68 + Math.max(0, sR) * 0.36 + landFlex * 0.22;
        rArmX = sL * amp * 0.92;
        rArmZ = 0.18 + landFlex * 0.28;
        rForeX = 0.68 + Math.max(0, sL) * 0.36 + landFlex * 0.22;
      } else {
        // Athletic surf-ready idle stance: staggered feet, bent knees & forward-bent poised elbows
        const breath = Math.sin(t * 2.1);
        const shift = idleDemo ? Math.sin(t * 1.05) * 0.035 : 0;

        lLegX = 0.25 + breath * 0.02 + landFlex * 0.58;
        lLegZ = (isFemale ? -0.05 : -0.075) - shift * 0.2;
        lShinX = -0.46 - breath * 0.04 - landFlex * 0.98;
        lFootX = -(lLegX + lShinX) * 0.92;

        rLegX = 0.08 - breath * 0.02 + landFlex * 0.58;
        rLegZ = (isFemale ? 0.05 : 0.075) + shift * 0.2;
        rShinX = -0.34 + breath * 0.03 - landFlex * 0.98;
        rFootX = -(rLegX + rShinX) * 0.92;

        torsoPitch = -0.12 - breath * 0.015 - landFlex * 0.32;
        torsoYaw = -0.1 + shift * 0.65;
        torsoRoll = shift * (isFemale ? 0.85 : 0.5);

        lArmX = 0.1 + breath * 0.03 + landFlex * 0.2;
        lArmZ = (isFemale ? -0.19 : -0.24) - landFlex * 0.26;
        lForeX = 0.64 + breath * 0.05 + landFlex * 0.36;

        rArmX = -0.08 - breath * 0.03 + landFlex * 0.2;
        rArmZ = (isFemale ? 0.19 : 0.24) + landFlex * 0.26;
        rForeX = 0.72 - breath * 0.05 + landFlex * 0.36;
      }

      const jLerp = 1 - Math.exp(-15 * dt);
      const lLeg = leftLegRef.current;
      const lShin = leftShinRef.current;
      const lFoot = leftFootRef.current;
      const rLeg = rightLegRef.current;
      const rShin = rightShinRef.current;
      const rFoot = rightFootRef.current;
      const lArm = leftArmRef.current;
      const lFore = leftForearmRef.current;
      const rArm = rightArmRef.current;
      const rFore = rightForearmRef.current;

      if (lLeg && lShin && lFoot && rLeg && rShin && rFoot && lArm && lFore && rArm && rFore) {
        lLeg.rotation.x += (lLegX - lLeg.rotation.x) * jLerp;
        lLeg.rotation.z += (lLegZ - lLeg.rotation.z) * jLerp;
        lShin.rotation.x += (lShinX - lShin.rotation.x) * jLerp;
        lFoot.rotation.x += (lFootX - lFoot.rotation.x) * jLerp;

        rLeg.rotation.x += (rLegX - rLeg.rotation.x) * jLerp;
        rLeg.rotation.z += (rLegZ - rLeg.rotation.z) * jLerp;
        rShin.rotation.x += (rShinX - rShin.rotation.x) * jLerp;
        rFoot.rotation.x += (rFootX - rFoot.rotation.x) * jLerp;

        lArm.rotation.x += (lArmX - lArm.rotation.x) * jLerp;
        lArm.rotation.z += (lArmZ - lArm.rotation.z) * jLerp;
        lFore.rotation.x += (lForeX - lFore.rotation.x) * jLerp;
        rArm.rotation.x += (rArmX - rArm.rotation.x) * jLerp;
        rArm.rotation.z += (rArmZ - rArm.rotation.z) * jLerp;
        rFore.rotation.x += (rForeX - rFore.rotation.x) * jLerp;

        if (isGrounded && !isSurfing) {
          const leftReachY =
            LEG_THIGH_LEN * Math.cos(lLeg.rotation.x) +
            LEG_SHIN_LEN * Math.cos(lLeg.rotation.x + lShin.rotation.x);
          const rightReachY =
            LEG_THIGH_LEN * Math.cos(rLeg.rotation.x) +
            LEG_SHIN_LEN * Math.cos(rLeg.rotation.x + rShin.rotation.x);
          const groundedDrop = Math.max(leftReachY, rightReachY) + FOOT_ANKLE_H - HIP_Y_STAND;
          pivot.position.y += (THREE.MathUtils.clamp(groundedDrop, -0.26, 0.02) - pivot.position.y) * jLerp;
        } else {
          const airDrop = isSurfing ? -0.14 - speedNorm * 0.08 : -0.05;
          pivot.position.y += (airDrop - pivot.position.y) * jLerp;
        }
      }

      const targetRootRoll = THREE.MathUtils.clamp(leanRoll * 1.05 + slopeRoll * 0.58, -0.5, 0.5);
      const targetRootPitch = isSurfing ? slopePitch * 0.35 : 0;
      pivot.rotation.order = 'YXZ';
      pivot.rotation.x += (targetRootPitch - pivot.rotation.x) * jLerp;
      pivot.rotation.z += (targetRootRoll - pivot.rotation.z) * jLerp;

      torso.rotation.order = 'YXZ';
      torso.rotation.x += (torsoPitch - torso.rotation.x) * jLerp;
      torso.rotation.y += (torsoYaw - torso.rotation.y) * jLerp;
      torso.rotation.z += (torsoRoll - torso.rotation.z) * jLerp;
      const breathScale = idleDemo ? 1 + Math.sin(t * 2.0) * 0.015 : 1;
      torso.scale.set(shScale, 1, breathScale);

      if (headRef.current) {
        headRef.current.rotation.x += (-(torso.rotation.x + pivot.rotation.x) * 0.72 - headRef.current.rotation.x) * jLerp;
        headRef.current.rotation.y += (-torso.rotation.y * 0.65 - headRef.current.rotation.y) * jLerp;
        headRef.current.rotation.z += (-(torso.rotation.z + pivot.rotation.z) * 0.52 - headRef.current.rotation.z) * jLerp;
      }

      const coatLift = 0.25 + speedNorm * 0.75 + (!isGrounded ? 0.22 : 0);
      if (leftCoatRef.current) {
        leftCoatRef.current.rotation.x = coatLift + Math.sin(t * (7 + speedNorm * 14)) * (0.04 + speedNorm * 0.1);
      }
      if (rightCoatRef.current) {
        rightCoatRef.current.rotation.x = coatLift + Math.sin(t * (7 + speedNorm * 14) + 1.1) * (0.04 + speedNorm * 0.1);
      }
    });

    const leftArmCyber = a.cyberArmStyle === 1 || a.cyberArmStyle === 3 || a.cyberArmStyle === 4 || a.cyberArmStyle === 5;
    const rightArmCyber = a.cyberArmStyle === 2 || a.cyberArmStyle === 3 || a.cyberArmStyle === 5;
    const leftLegCyber = a.cyberLegStyle === 1 || a.cyberLegStyle === 3 || a.cyberLegStyle === 4 || a.cyberLegStyle === 5;
    const rightLegCyber = a.cyberLegStyle === 2 || a.cyberLegStyle === 3 || a.cyberLegStyle === 5;

    const armMatColor = (isCyber: boolean) => (isCyber ? '#cbd5e1' : suitColor);
    const legMatColor = (isCyber: boolean) => (isCyber ? '#cbd5e1' : pantsColor);

    return (
      <group ref={ref} visible={visible}>
        {/* Visual athletic height scale anchored strictly at boot soles y = 0 */}
        <group scale={[1, hScale, 1]}>
          <group ref={bodyPivotRef}>
            {/* === SCULPTED MALE/FEMALE PELVIS & TACTICAL UTILITY BELT (y = 0.92) === */}
            <group position={[0, HIP_Y_STAND, 0]}>
              <mesh geometry={geos.pelvis} castShadow={!ghostMode}>
                <meshStandardMaterial
                  map={ghostMode ? undefined : pantsTex.map}
                  emissiveMap={ghostMode ? undefined : pantsTex.emissiveMap}
                  emissive={ghostMode ? neonPrimary : '#ffffff'}
                  emissiveIntensity={ghostMode ? 0.5 : 0.75}
                  color={pantsColor}
                  roughness={0.5}
                  metalness={0.24}
                  {...matProps}
                />
              </mesh>
              {/* Tactical armored belt ring + front neon clasp */}
              <mesh
                position={[0, 0.055, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                scale={[isFemale ? 1.04 : 1.05, 0.76, 1]}>
                <torusGeometry args={[0.145, 0.017, 8, 22]} />
                <meshStandardMaterial color={a.metalColor} metalness={0.72} roughness={0.26} {...matProps} />
              </mesh>
              <mesh position={[0, 0.055, isFemale ? -0.108 : -0.114]}>
                <boxGeometry args={[0.062, 0.036, 0.018]} />
                <meshStandardMaterial
                  color={neonPrimary}
                  emissive={neonPrimary}
                  emissiveIntensity={trimGlow}
                  toneMapped={false}
                  {...matProps}
                />
              </mesh>
              {/* Side hip tactical utility pods */}
              <mesh position={[-(isFemale ? 0.158 : 0.152), 0.01, 0.005]}>
                <boxGeometry args={[0.028, 0.072, 0.088]} />
                <meshStandardMaterial color={a.metalColor} metalness={0.68} roughness={0.28} {...matProps} />
              </mesh>
              <mesh position={[isFemale ? 0.158 : 0.152, 0.01, 0.005]}>
                <boxGeometry args={[0.028, 0.072, 0.088]} />
                <meshStandardMaterial color={a.metalColor} metalness={0.68} roughness={0.28} {...matProps} />
              </mesh>

              {/* Dynamic Fluttering Techwear Jacket Coattails (+Z = Back!) */}
              {hasCoatTails && (
                <>
                  <mesh
                    ref={leftCoatRef}
                    geometry={geos.coatTail}
                    position={[-0.082, 0.05, 0.11]}
                    rotation={[0.3, 0.1, -0.08]}>
                    <meshStandardMaterial
                      map={ghostMode ? undefined : jacketTex.map}
                      emissiveMap={ghostMode ? undefined : jacketTex.emissiveMap}
                      emissive={ghostMode ? neonPrimary : '#ffffff'}
                      emissiveIntensity={ghostMode ? 0.6 : 1.35}
                      color={suitColor}
                      roughness={0.5}
                      metalness={0.25}
                      side={THREE.DoubleSide}
                      {...matProps}
                    />
                  </mesh>
                  <mesh
                    ref={rightCoatRef}
                    geometry={geos.coatTail}
                    position={[0.082, 0.05, 0.11]}
                    rotation={[0.3, -0.1, 0.08]}
                    scale={[-1, 1, 1]}>
                    <meshStandardMaterial
                      map={ghostMode ? undefined : jacketTex.map}
                      emissiveMap={ghostMode ? undefined : jacketTex.emissiveMap}
                      emissive={ghostMode ? neonPrimary : '#ffffff'}
                      emissiveIntensity={ghostMode ? 0.6 : 1.35}
                      color={suitColor}
                      roughness={0.5}
                      metalness={0.25}
                      side={THREE.DoubleSide}
                      {...matProps}
                    />
                  </mesh>
                </>
              )}
            </group>

            {/* === ARTICULATED HUMAN TORSO, FITTED TECHWEAR JACKET & POPPED COLLAR === */}
            <group ref={torsoGroupRef} position={[0, 0.96, 0]}>
              {/* Sculpted athletic compression base torso (male or female curve) */}
              <mesh geometry={geos.torso} castShadow={!ghostMode}>
                <meshStandardMaterial
                  color={secondaryColor}
                  roughness={0.52}
                  metalness={0.22}
                  {...matProps}
                />
              </mesh>

              {/* Fitted cropped techwear jacket shell with glowing neon circuit seams */}
              <mesh geometry={geos.jacket} castShadow={!ghostMode}>
                <meshStandardMaterial
                  map={ghostMode ? undefined : jacketTex.map}
                  emissiveMap={ghostMode ? undefined : jacketTex.emissiveMap}
                  emissive={ghostMode ? neonPrimary : '#ffffff'}
                  emissiveIntensity={ghostMode ? 0.85 : 1.65}
                  color={suitColor}
                  roughness={0.44}
                  metalness={0.3}
                  {...matProps}
                />
              </mesh>

              {/* Tailored angled front jacket lapels framing chest core (-Z = front) */}
              <mesh
                position={[-0.072, 0.35, isFemale ? -0.138 : -0.132]}
                rotation={[-0.14, 0.25, -0.22]}>
                <boxGeometry args={[0.048, 0.16, 0.018]} />
                <meshStandardMaterial color={suitColor} roughness={0.42} metalness={0.38} {...matProps} />
              </mesh>
              <mesh
                position={[0.072, 0.35, isFemale ? -0.138 : -0.132]}
                rotation={[-0.14, -0.25, 0.22]}>
                <boxGeometry args={[0.048, 0.16, 0.018]} />
                <meshStandardMaterial color={suitColor} roughness={0.42} metalness={0.38} {...matProps} />
              </mesh>

              {/* Armored faceted sternum / chest plate (-Z = front) */}
              <mesh
                geometry={geos.chestPlate}
                position={[0, isFemale ? 0.31 : 0.33, isFemale ? -0.142 : -0.148]}
                rotation={[-0.14, 0, 0]}>
                <meshStandardMaterial
                  map={ghostMode ? undefined : alloyTex}
                  color={a.metalColor}
                  metalness={0.72}
                  roughness={0.24}
                  {...matProps}
                />
              </mesh>
              <mesh position={[0, isFemale ? 0.32 : 0.34, isFemale ? -0.165 : -0.172]}>
                <capsuleGeometry args={[0.01, 0.088, 6, 8]} />
                <meshStandardMaterial
                  color={neonPrimary}
                  emissive={neonPrimary}
                  emissiveIntensity={trimGlow + 0.3}
                  toneMapped={false}
                  {...matProps}
                />
              </mesh>

              {/* Cross-chest tactical harness straps */}
              <mesh position={[-0.085, 0.32, isFemale ? -0.115 : -0.12]} rotation={[0.06, 0.18, -0.34]}>
                <boxGeometry args={[0.026, 0.28, 0.016]} />
                <meshStandardMaterial color={a.metalColor} metalness={0.65} roughness={0.32} {...matProps} />
              </mesh>
              <mesh position={[0.085, 0.32, isFemale ? -0.115 : -0.12]} rotation={[0.06, -0.18, 0.34]}>
                <boxGeometry args={[0.026, 0.28, 0.016]} />
                <meshStandardMaterial color={a.metalColor} metalness={0.65} roughness={0.32} {...matProps} />
              </mesh>

              {/* Sleek Popped Techwear Jacket Collar */}
              <group position={[0, 0.44, 0.012]}>
                <mesh geometry={geos.collar}>
                  <meshStandardMaterial
                    color={suitColor}
                    roughness={0.4}
                    metalness={0.36}
                    {...matProps}
                  />
                </mesh>
                <mesh position={[0, collarStyle === 0 ? 0.122 : 0.104, 0]} rotation={[Math.PI / 2, 0, Math.PI * 0.16]}>
                  <torusGeometry args={[0.13, 0.0085, 6, 22, Math.PI * 1.15]} />
                  <meshStandardMaterial
                    color={neonSecondary}
                    emissive={neonSecondary}
                    emissiveIntensity={trimGlow}
                    toneMapped={false}
                    {...matProps}
                  />
                </mesh>
              </group>

              {/* Distinct sculpted athletic neck + collar ring seal into motorcycle helmet */}
              <group position={[0, 0.445, 0.002]}>
                <mesh geometry={geos.neck}>
                  <meshStandardMaterial
                    color="#101520"
                    roughness={0.5}
                    metalness={0.34}
                    {...matProps}
                  />
                </mesh>
                <mesh position={[0, 0.095, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[isFemale ? 0.056 : 0.064, 0.009, 8, 18]} />
                  <meshStandardMaterial
                    color={a.metalColor}
                    metalness={0.82}
                    roughness={0.22}
                    {...matProps}
                  />
                </mesh>
              </group>

              {/* Sculpted Back Armor Plate + Segmented Spine Guard (+Z = hero rear silhouette in 3P!) */}
              <group position={[0, 0.29, isFemale ? 0.12 : 0.138]}>
                <mesh geometry={geos.backPlate} rotation={[0.08, 0, 0]}>
                  <meshStandardMaterial
                    map={ghostMode ? undefined : alloyTex}
                    color={a.metalColor}
                    metalness={0.74}
                    roughness={0.24}
                    {...matProps}
                  />
                </mesh>
                {/* Segmented armored lower spine vertebrae plates */}
                {[0, 1, 2].map((idx) => (
                  <mesh
                    key={idx}
                    position={[0, -0.115 - idx * 0.048, -0.008 - idx * 0.004]}
                    rotation={[0.06, 0, 0]}>
                    <boxGeometry args={[0.082 - idx * 0.01, 0.03, 0.022]} />
                    <meshStandardMaterial
                      color={a.metalColor}
                      metalness={0.78}
                      roughness={0.22}
                      {...matProps}
                    />
                  </mesh>
                ))}
                {/* Twin glowing back circuit spine rails */}
                <mesh position={[-0.072, -0.02, 0.022]} rotation={[0.06, 0, -0.08]}>
                  <capsuleGeometry args={[0.0095, 0.28, 6, 8]} />
                  <meshStandardMaterial
                    color={neonSecondary}
                    emissive={neonSecondary}
                    emissiveIntensity={trimGlow}
                    toneMapped={false}
                    {...matProps}
                  />
                </mesh>
                <mesh position={[0.072, -0.02, 0.022]} rotation={[0.06, 0, 0.08]}>
                  <capsuleGeometry args={[0.0095, 0.28, 6, 8]} />
                  <meshStandardMaterial
                    color={neonPrimary}
                    emissive={neonPrimary}
                    emissiveIntensity={trimGlow}
                    toneMapped={false}
                    {...matProps}
                  />
                </mesh>
              </group>

              {/* === SLEEK BACKPACK / CYBER THRUSTER SILHOUETTES (+Z = BACK) === */}
              {a.backpackStyle === 0 && (
                <group position={[0, 0.29, isFemale ? 0.155 : 0.172]}>
                  <mesh position={[-0.08, 0, 0]} rotation={[0.12, 0, 0]}>
                    <capsuleGeometry args={[0.04, 0.16, 8, 12]} />
                    <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.78} roughness={0.22} {...matProps} />
                  </mesh>
                  <mesh position={[0.08, 0, 0]} rotation={[0.12, 0, 0]}>
                    <capsuleGeometry args={[0.04, 0.16, 8, 12]} />
                    <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.78} roughness={0.22} {...matProps} />
                  </mesh>
                  <mesh position={[-0.08, -0.11, -0.01]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.03, 0.0085, 8, 16]} />
                    <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>
                  <mesh position={[0.08, -0.11, -0.01]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.03, 0.0085, 8, 16]} />
                    <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>
                </group>
              )}
              {a.backpackStyle === 1 && (
                <group position={[0, 0.31, isFemale ? 0.152 : 0.168]}>
                  <mesh>
                    <torusGeometry args={[0.1, 0.024, 10, 24]} />
                    <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.78} roughness={0.2} {...matProps} />
                  </mesh>
                  <mesh>
                    <sphereGeometry args={[0.058, 14, 12]} />
                    <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>
                </group>
              )}
              {a.backpackStyle === 2 && (
                <group position={[0, 0.31, isFemale ? 0.158 : 0.172]}>
                  <mesh geometry={geos.wingBlade} position={[-0.13, 0.04, 0.04]} rotation={[0.15, -0.35, 0.25]}>
                    <meshStandardMaterial color={suitColor} metalness={0.55} roughness={0.28} {...matProps} />
                  </mesh>
                  <mesh geometry={geos.wingBlade} position={[0.13, 0.04, 0.04]} rotation={[0.15, Math.PI + 0.35, -0.25]}>
                    <meshStandardMaterial color={suitColor} metalness={0.55} roughness={0.28} {...matProps} />
                  </mesh>
                  <mesh position={[0, 0.02, 0.01]}>
                    <capsuleGeometry args={[0.036, 0.2, 8, 12]} />
                    <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>
                </group>
              )}
              {a.backpackStyle === 3 && (
                <group position={[0, 0.29, isFemale ? 0.155 : 0.172]}>
                  <mesh scale={[0.88, 1.3, 0.56]}>
                    <sphereGeometry args={[0.112, 16, 14]} />
                    <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.72} roughness={0.24} {...matProps} />
                  </mesh>
                  <mesh position={[0, 0, 0.058]}>
                    <capsuleGeometry args={[0.013, 0.18, 6, 8]} />
                    <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>
                </group>
              )}
              {a.backpackStyle === 4 && (
                <group position={[0, 0.31, isFemale ? 0.15 : 0.165]}>
                  <mesh rotation={[0.1, 0, 0]} scale={[1.08, 0.88, 0.64]}>
                    <capsuleGeometry args={[0.048, 0.18, 8, 12]} />
                    <meshStandardMaterial color={secondaryColor} metalness={0.5} roughness={0.32} {...matProps} />
                  </mesh>
                  <mesh position={[0, 0.082, 0.028]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.062, 0.01, 8, 20]} />
                    <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>
                </group>
              )}

              {/* === SLEEK FULL-FACE CYBERPUNK MOTORCYCLE HELMET (6 unique matching variants, facing -Z!) === */}
              <group ref={headRef} position={[0, 0.55, 0]}>
                {/* Sculpted painted aerodynamic motorcycle helmet shell (matches outfit palette & decals!) */}
                <mesh geometry={geos.helmetShell} castShadow={!ghostMode}>
                  <meshStandardMaterial
                    map={ghostMode ? undefined : helmetTex.map}
                    emissiveMap={ghostMode ? undefined : helmetTex.emissiveMap}
                    emissive={ghostMode ? neonPrimary : '#ffffff'}
                    emissiveIntensity={ghostMode ? 0.8 : 1.55}
                    color={ghostMode ? neonPrimary : '#f8fafc'}
                    metalness={0.52}
                    roughness={0.18}
                    {...matProps}
                  />
                </mesh>

                {/* Glossy iridium full-face wrap-around motorcycle visor (-Z front!) */}
                <mesh geometry={geos.helmetVisor}>
                  <meshStandardMaterial
                    color={ghostMode ? a.visorGlow : '#0a101d'}
                    emissive={neonPrimary}
                    emissiveIntensity={ghostMode ? 1.1 : 0.55}
                    metalness={0.94}
                    roughness={0.07}
                    side={THREE.DoubleSide}
                    {...matProps}
                  />
                </mesh>

                {/* Side metallic visor pivot hinge pucks */}
                <mesh position={[-0.138, 0.138, -0.012]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.024, 0.024, 0.018, 12]} />
                  <meshStandardMaterial color={a.metalColor} metalness={0.85} roughness={0.2} {...matProps} />
                </mesh>
                <mesh position={[0.138, 0.138, -0.012]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.024, 0.024, 0.018, 12]} />
                  <meshStandardMaterial color={a.metalColor} metalness={0.85} roughness={0.2} {...matProps} />
                </mesh>

                {/* Rear motorcycle helmet LED safety/brake light strip (+Z = clearly visible in 3P chase view!) */}
                <mesh position={[0, 0.115, helmetStyle === 1 || helmetStyle === 5 ? 0.195 : 0.172]} rotation={[0.12, 0, Math.PI / 2]}>
                  <capsuleGeometry args={[0.0085, 0.11, 6, 8]} />
                  <meshStandardMaterial
                    color={neonSecondary}
                    emissive={neonSecondary}
                    emissiveIntensity={trimGlow + 0.25}
                    toneMapped={false}
                    {...matProps}
                  />
                </mesh>

                {/* === 6 UNIQUE CYBERPUNK MOTORCYCLE HELMET DETAILS === */}
                {helmetStyle === 0 && (
                  // 0: Angular Street-Fighter — sharp brow ridge, LED visor fangs, split rear ducktail spoiler
                  <>
                    <mesh position={[0, 0.195, -0.12]} rotation={[0.25, 0, 0]}>
                      <boxGeometry args={[0.2, 0.022, 0.068]} />
                      <meshStandardMaterial color={a.metalColor} metalness={0.8} roughness={0.22} {...matProps} />
                    </mesh>
                    <mesh position={[-0.055, 0.128, -0.158]} rotation={[0, 0.25, -0.25]}>
                      <capsuleGeometry args={[0.008, 0.055, 6, 8]} />
                      <meshStandardMaterial color={a.visorGlow} emissive={neonPrimary} emissiveIntensity={trimGlow + 0.35} toneMapped={false} {...matProps} />
                    </mesh>
                    <mesh position={[0.055, 0.128, -0.158]} rotation={[0, -0.25, 0.25]}>
                      <capsuleGeometry args={[0.008, 0.055, 6, 8]} />
                      <meshStandardMaterial color={a.visorGlow} emissive={neonPrimary} emissiveIntensity={trimGlow + 0.35} toneMapped={false} {...matProps} />
                    </mesh>
                    {/* Split rear ducktail spoiler wings */}
                    <mesh geometry={geos.helmetSpoiler} position={[-0.058, 0.205, 0.135]} rotation={[-0.12, -0.14, 0.18]} scale={[0.72, 0.65, 0.72]}>
                      <meshStandardMaterial color={suitColor} metalness={0.62} roughness={0.22} {...matProps} />
                    </mesh>
                    <mesh geometry={geos.helmetSpoiler} position={[0.058, 0.205, 0.135]} rotation={[-0.12, 0.14, -0.18]} scale={[0.72, 0.65, 0.72]}>
                      <meshStandardMaterial color={suitColor} metalness={0.62} roughness={0.22} {...matProps} />
                    </mesh>
                  </>
                )}

                {helmetStyle === 1 && (
                  // 1: Stratos Aero-Racer — dorsal moto-GP spoiler fin & twin glowing exhaust vents
                  <>
                    <mesh geometry={geos.helmetSpoiler} position={[0, 0.245, 0.095]}>
                      <meshStandardMaterial color={secondaryColor} metalness={0.68} roughness={0.18} {...matProps} />
                    </mesh>
                    <mesh position={[0, 0.275, 0.12]} rotation={[0.35, 0, 0]}>
                      <capsuleGeometry args={[0.007, 0.15, 6, 8]} />
                      <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                    </mesh>
                    <mesh position={[-0.062, 0.155, 0.175]} rotation={[Math.PI / 2, 0, 0]}>
                      <torusGeometry args={[0.022, 0.007, 6, 14]} />
                      <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                    </mesh>
                    <mesh position={[0.062, 0.155, 0.175]} rotation={[Math.PI / 2, 0, 0]}>
                      <torusGeometry args={[0.022, 0.007, 6, 14]} />
                      <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                    </mesh>
                  </>
                )}

                {helmetStyle === 2 && (
                  // 2: Viper Dual-Vent — aggressive twin-intake chin guard, brow LEDs & crown ridge
                  <>
                    <mesh position={[-0.056, 0.045, -0.176]} rotation={[0, 0.3, 0]}>
                      <boxGeometry args={[0.045, 0.032, 0.035]} />
                      <meshStandardMaterial color={a.metalColor} metalness={0.84} roughness={0.22} {...matProps} />
                    </mesh>
                    <mesh position={[0.056, 0.045, -0.176]} rotation={[0, -0.3, 0]}>
                      <boxGeometry args={[0.045, 0.032, 0.035]} />
                      <meshStandardMaterial color={a.metalColor} metalness={0.84} roughness={0.22} {...matProps} />
                    </mesh>
                    <mesh position={[-0.056, 0.045, -0.194]} rotation={[0, 0.3, 0]}>
                      <boxGeometry args={[0.032, 0.012, 0.006]} />
                      <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow + 0.3} toneMapped={false} {...matProps} />
                    </mesh>
                    <mesh position={[0.056, 0.045, -0.194]} rotation={[0, -0.3, 0]}>
                      <boxGeometry args={[0.032, 0.012, 0.006]} />
                      <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow + 0.3} toneMapped={false} {...matProps} />
                    </mesh>
                    {/* Crown metallic mohawk ridge */}
                    <mesh position={[0, 0.255, 0.01]} rotation={[-0.18, 0, 0]}>
                      <boxGeometry args={[0.028, 0.035, 0.24]} />
                      <meshStandardMaterial color={a.metalColor} metalness={0.85} roughness={0.2} {...matProps} />
                    </mesh>
                    <mesh position={[0, 0.178, -0.146]} rotation={[0.1, 0, Math.PI / 2]}>
                      <capsuleGeometry args={[0.009, 0.135, 6, 8]} />
                      <meshStandardMaterial color={a.visorGlow} emissive={neonPrimary} emissiveIntensity={trimGlow + 0.35} toneMapped={false} {...matProps} />
                    </mesh>
                  </>
                )}

                {helmetStyle === 3 && (
                  // 3: Pulse LED Halo — seamless stealth shell with continuous glowing LED visor strip
                  <>
                    <mesh position={[0, 0.138, -0.01]} rotation={[Math.PI / 2, 0, Math.PI * 0.14]}>
                      <torusGeometry args={[0.148, 0.013, 8, 28, Math.PI * 0.72]} />
                      <meshStandardMaterial color={a.visorGlow} emissive={neonPrimary} emissiveIntensity={trimGlow + 0.55} toneMapped={false} {...matProps} />
                    </mesh>
                    <mesh position={[-0.142, 0.138, -0.01]} rotation={[0, 0, Math.PI / 2]}>
                      <torusGeometry args={[0.034, 0.008, 8, 18]} />
                      <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                    </mesh>
                    <mesh position={[0.142, 0.138, -0.01]} rotation={[0, 0, Math.PI / 2]}>
                      <torusGeometry args={[0.034, 0.008, 8, 18]} />
                      <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                    </mesh>
                    {/* Glowing rear circular halo */}
                    <mesh position={[0, 0.155, 0.16]} rotation={[0.25, 0, 0]}>
                      <torusGeometry args={[0.056, 0.008, 8, 22]} />
                      <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                    </mesh>
                  </>
                )}

                {helmetStyle === 4 && (
                  // 4: Kestrel Recon — tactical visor sun-peak, twin optic lenses & respirator chin canisters
                  <>
                    <mesh position={[0, 0.2, -0.118]} rotation={[0.22, 0, 0]}>
                      <boxGeometry args={[0.22, 0.014, 0.095]} />
                      <meshStandardMaterial color={suitColor} metalness={0.62} roughness={0.28} {...matProps} />
                    </mesh>
                    <mesh position={[-0.048, 0.14, -0.162]}>
                      <torusGeometry args={[0.026, 0.007, 8, 16]} />
                      <meshStandardMaterial color={a.visorGlow} emissive={neonPrimary} emissiveIntensity={trimGlow + 0.35} toneMapped={false} {...matProps} />
                    </mesh>
                    <mesh position={[0.048, 0.14, -0.162]}>
                      <torusGeometry args={[0.026, 0.007, 8, 16]} />
                      <meshStandardMaterial color={a.visorGlow} emissive={neonPrimary} emissiveIntensity={trimGlow + 0.35} toneMapped={false} {...matProps} />
                    </mesh>
                    {/* Dual metallic chin respirator canisters */}
                    <mesh position={[-0.068, 0.042, -0.146]} rotation={[0.15, 0.55, Math.PI / 2]}>
                      <cylinderGeometry args={[0.022, 0.026, 0.042, 12]} />
                      <meshStandardMaterial color={a.metalColor} metalness={0.82} roughness={0.24} {...matProps} />
                    </mesh>
                    <mesh position={[0.068, 0.042, -0.146]} rotation={[0.15, -0.55, Math.PI / 2]}>
                      <cylinderGeometry args={[0.022, 0.026, 0.042, 12]} />
                      <meshStandardMaterial color={a.metalColor} metalness={0.82} roughness={0.24} {...matProps} />
                    </mesh>
                    {/* Side comms micro-antenna */}
                    <mesh position={[0.132, 0.24, 0.06]} rotation={[-0.25, 0, -0.08]}>
                      <cylinderGeometry args={[0.004, 0.006, 0.14, 6]} />
                      <meshStandardMaterial color={a.metalColor} metalness={0.9} roughness={0.18} {...matProps} />
                    </mesh>
                  </>
                )}

                {helmetStyle === 5 && (
                  // 5: Valkyrie Cyber-Moto — swept twin rear aero horns/fins & V-chevron cheek LEDs
                  <>
                    <mesh geometry={geos.helmetSpoiler} position={[-0.072, 0.255, 0.045]} rotation={[0, -0.1, 0.22]} scale={[0.85, 0.78, 0.85]}>
                      <meshStandardMaterial color={suitColor} emissive={neonSecondary} emissiveIntensity={0.4} metalness={0.7} roughness={0.2} {...matProps} />
                    </mesh>
                    <mesh geometry={geos.helmetSpoiler} position={[0.072, 0.255, 0.045]} rotation={[0, 0.1, -0.22]} scale={[0.85, 0.78, 0.85]}>
                      <meshStandardMaterial color={suitColor} emissive={neonPrimary} emissiveIntensity={0.4} metalness={0.7} roughness={0.2} {...matProps} />
                    </mesh>
                    <mesh position={[-0.095, 0.095, -0.11]} rotation={[0.15, 0.52, -0.3]}>
                      <capsuleGeometry args={[0.0065, 0.078, 6, 8]} />
                      <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow + 0.35} toneMapped={false} {...matProps} />
                    </mesh>
                    <mesh position={[0.095, 0.095, -0.11]} rotation={[0.15, -0.52, 0.3]}>
                      <capsuleGeometry args={[0.0065, 0.078, 6, 8]} />
                      <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow + 0.35} toneMapped={false} {...matProps} />
                    </mesh>
                  </>
                )}
              </group>

              {/* === LEFT ARM (articulated shoulder socket -> bicep/tricep -> rounded elbow -> forearm -> 5-finger glove) === */}
              <group ref={leftArmRef} position={[-shoulderOffsetX, 0.405, 0]}>
                {/* Articulated dark shoulder joint socket */}
                <mesh>
                  <sphereGeometry args={[0.056 * limbR, 12, 10]} />
                  <meshStandardMaterial color="#121722" metalness={0.55} roughness={0.38} {...matProps} />
                </mesh>
                {/* Armored cybernetic shoulder pauldron nested smoothly over clavicle */}
                <mesh
                  geometry={geos.shoulderPad}
                  position={[-0.026, 0.022, 0]}
                  rotation={[0, -Math.PI / 2, -0.26]}>
                  <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.78} roughness={0.24} {...matProps} />
                </mesh>
                <mesh position={[-0.038, 0.044, 0]} rotation={[0, 0, 0.45]}>
                  <boxGeometry args={[0.012, 0.068, 0.072]} />
                  <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                </mesh>

                <mesh geometry={geos.upperArm} scale={[limbR, 1, limbR]}>
                  <meshStandardMaterial
                    map={ghostMode ? undefined : leftArmCyber ? alloyTex : jacketTex.map}
                    color={armMatColor(leftArmCyber)}
                    metalness={leftArmCyber ? 0.84 : 0.28}
                    roughness={leftArmCyber ? 0.2 : 0.46}
                    {...matProps}
                  />
                </mesh>

                <group ref={leftForearmRef} position={[0, -0.275, 0]}>
                  {/* Visible functional rounded elbow joint sphere + side hinge pins + curved elbow pad */}
                  <mesh>
                    <sphereGeometry args={[0.044 * limbR, 12, 10]} />
                    <meshStandardMaterial color="#111622" metalness={0.68} roughness={0.32} {...matProps} />
                  </mesh>
                  <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.02 * limbR, 0.02 * limbR, 0.095 * limbR, 10]} />
                    <meshStandardMaterial color={a.metalColor} metalness={0.86} roughness={0.2} {...matProps} />
                  </mesh>
                  <mesh geometry={geos.elbowPad} position={[0, 0.004, 0.042 * limbR]} rotation={[0.14, 0, 0]}>
                    <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.82} roughness={0.22} {...matProps} />
                  </mesh>
                  <mesh position={[0, 0.004, 0.062 * limbR]}>
                    <boxGeometry args={[0.032 * limbR, 0.012, 0.008]} />
                    <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>

                  <mesh geometry={geos.forearm} scale={[limbR, 1, limbR]}>
                    <meshStandardMaterial
                      map={ghostMode ? undefined : leftArmCyber ? alloyTex : jacketTex.map}
                      color={armMatColor(leftArmCyber)}
                      metalness={leftArmCyber ? 0.86 : 0.3}
                      roughness={leftArmCyber ? 0.2 : 0.44}
                      {...matProps}
                    />
                  </mesh>
                  {leftArmCyber && (
                    <mesh position={[-0.042 * limbR, -0.11, 0.012]}>
                      <cylinderGeometry args={[0.008, 0.008, 0.17, 6]} />
                      <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.14} {...matProps} />
                    </mesh>
                  )}
                  <mesh position={[-0.044 * limbR, -0.12, 0]}>
                    <capsuleGeometry args={[0.0075, 0.145, 6, 8]} />
                    <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>
                  <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.035 * limbR, 0.008, 8, 16]} />
                    <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>

                  {/* Detailed Gloved Hand with Separate Thumb & 4 Distinct Sculpted Fingers */}
                  <group position={[0, -0.262, 0]}>
                    {/* Wrist socket */}
                    <mesh>
                      <sphereGeometry args={[0.025 * limbR, 8, 8]} />
                      <meshStandardMaterial color="#101520" metalness={0.62} roughness={0.35} {...matProps} />
                    </mesh>
                    {/* Contoured palm */}
                    <mesh position={[0, -0.028, 0]} scale={[0.62, 1.0, 0.92]}>
                      <sphereGeometry args={[0.036 * limbR, 10, 8]} />
                      <meshStandardMaterial color={leftArmCyber ? a.metalColor : secondaryColor} metalness={leftArmCyber ? 0.82 : 0.36} roughness={0.34} {...matProps} />
                    </mesh>
                    {/* Dorsal knuckle armor guard + neon LED bar */}
                    <mesh position={[-0.017 * limbR, -0.034, 0]}>
                      <boxGeometry args={[0.009, 0.022, 0.056 * limbR]} />
                      <meshStandardMaterial color={a.metalColor} metalness={0.85} roughness={0.22} {...matProps} />
                    </mesh>
                    <mesh position={[-0.022 * limbR, -0.034, 0]}>
                      <boxGeometry args={[0.005, 0.009, 0.048 * limbR]} />
                      <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                    </mesh>
                    {/* Separate Articulated Thumb (front-inner side -Z) */}
                    <group position={[0.008 * limbR, -0.022, -0.028 * limbR]} rotation={[0.58, 0.12, -0.18]}>
                      <mesh position={[0, -0.016, 0]}>
                        <capsuleGeometry args={[0.0072 * limbR, 0.022, 5, 6]} />
                        <meshStandardMaterial color="#111622" roughness={0.38} metalness={0.48} {...matProps} />
                      </mesh>
                      <mesh position={[0.002, -0.035, -0.002]} rotation={[0.25, 0, -0.1]}>
                        <capsuleGeometry args={[0.0062 * limbR, 0.016, 5, 6]} />
                        <meshStandardMaterial color={secondaryColor} roughness={0.36} metalness={0.52} {...matProps} />
                      </mesh>
                    </group>
                    {/* 4 Individually Separated Fingers (index -> middle -> ring -> pinky) */}
                    {[
                      {z: -0.021, len1: 0.023, len2: 0.018, curl: 0.24, r: 0.006},
                      {z: -0.007, len1: 0.026, len2: 0.02, curl: 0.28, r: 0.0062},
                      {z: 0.007, len1: 0.024, len2: 0.018, curl: 0.32, r: 0.0058},
                      {z: 0.02, len1: 0.019, len2: 0.014, curl: 0.36, r: 0.0052},
                    ].map((fg, fi) => (
                      <group key={fi} position={[-0.002, -0.052, fg.z * limbR]} rotation={[0, 0, fg.curl]}>
                        <mesh position={[0, -fg.len1 * 0.5, 0]}>
                          <capsuleGeometry args={[fg.r * limbR, fg.len1 * 0.6, 5, 6]} />
                          <meshStandardMaterial color="#101520" roughness={0.38} metalness={0.5} {...matProps} />
                        </mesh>
                        <group position={[0, -fg.len1, 0]} rotation={[0, 0, fg.curl * 0.9]}>
                          <mesh position={[0, -fg.len2 * 0.5, 0]}>
                            <capsuleGeometry args={[fg.r * 0.85 * limbR, fg.len2 * 0.55, 5, 6]} />
                            <meshStandardMaterial color={leftArmCyber ? a.metalColor : secondaryColor} roughness={0.34} metalness={leftArmCyber ? 0.84 : 0.42} {...matProps} />
                          </mesh>
                        </group>
                      </group>
                    ))}
                  </group>
                  {trailAnchorsRef && (
                    <object3D
                      position={[0, -0.32, 0]}
                      ref={(el) => {
                        if (trailAnchorsRef.current) trailAnchorsRef.current.leftHand = el;
                      }}
                    />
                  )}
                </group>
              </group>

              {/* === RIGHT ARM === */}
              <group ref={rightArmRef} position={[shoulderOffsetX, 0.405, 0]}>
                <mesh>
                  <sphereGeometry args={[0.056 * limbR, 12, 10]} />
                  <meshStandardMaterial color="#121722" metalness={0.55} roughness={0.38} {...matProps} />
                </mesh>
                <mesh
                  geometry={geos.shoulderPad}
                  position={[0.026, 0.022, 0]}
                  rotation={[0, Math.PI / 2, 0.26]}>
                  <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.78} roughness={0.24} {...matProps} />
                </mesh>
                <mesh position={[0.038, 0.044, 0]} rotation={[0, 0, -0.45]}>
                  <boxGeometry args={[0.012, 0.068, 0.072]} />
                  <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                </mesh>

                <mesh geometry={geos.upperArm} scale={[limbR, 1, limbR]}>
                  <meshStandardMaterial
                    map={ghostMode ? undefined : rightArmCyber ? alloyTex : jacketTex.map}
                    color={armMatColor(rightArmCyber)}
                    metalness={rightArmCyber ? 0.84 : 0.28}
                    roughness={rightArmCyber ? 0.2 : 0.46}
                    {...matProps}
                  />
                </mesh>

                <group ref={rightForearmRef} position={[0, -0.275, 0]}>
                  <mesh>
                    <sphereGeometry args={[0.044 * limbR, 12, 10]} />
                    <meshStandardMaterial color="#111622" metalness={0.68} roughness={0.32} {...matProps} />
                  </mesh>
                  <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.02 * limbR, 0.02 * limbR, 0.095 * limbR, 10]} />
                    <meshStandardMaterial color={a.metalColor} metalness={0.86} roughness={0.2} {...matProps} />
                  </mesh>
                  <mesh geometry={geos.elbowPad} position={[0, 0.004, 0.042 * limbR]} rotation={[0.14, 0, 0]}>
                    <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.82} roughness={0.22} {...matProps} />
                  </mesh>
                  <mesh position={[0, 0.004, 0.062 * limbR]}>
                    <boxGeometry args={[0.032 * limbR, 0.012, 0.008]} />
                    <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>

                  <mesh geometry={geos.forearm} scale={[limbR, 1, limbR]}>
                    <meshStandardMaterial
                      map={ghostMode ? undefined : rightArmCyber ? alloyTex : jacketTex.map}
                      color={armMatColor(rightArmCyber)}
                      metalness={rightArmCyber ? 0.86 : 0.3}
                      roughness={rightArmCyber ? 0.2 : 0.44}
                      {...matProps}
                    />
                  </mesh>
                  {rightArmCyber && (
                    <mesh position={[0.042 * limbR, -0.11, 0.012]}>
                      <cylinderGeometry args={[0.008, 0.008, 0.17, 6]} />
                      <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.14} {...matProps} />
                    </mesh>
                  )}
                  <mesh position={[0.044 * limbR, -0.12, 0]}>
                    <capsuleGeometry args={[0.0075, 0.145, 6, 8]} />
                    <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>
                  <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.035 * limbR, 0.008, 8, 16]} />
                    <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                  </mesh>

                  {/* Detailed Gloved Hand with Separate Thumb & 4 Distinct Sculpted Fingers */}
                  <group position={[0, -0.262, 0]}>
                    <mesh>
                      <sphereGeometry args={[0.025 * limbR, 8, 8]} />
                      <meshStandardMaterial color="#101520" metalness={0.62} roughness={0.35} {...matProps} />
                    </mesh>
                    <mesh position={[0, -0.028, 0]} scale={[0.62, 1.0, 0.92]}>
                      <sphereGeometry args={[0.036 * limbR, 10, 8]} />
                      <meshStandardMaterial color={rightArmCyber ? a.metalColor : secondaryColor} metalness={rightArmCyber ? 0.82 : 0.36} roughness={0.34} {...matProps} />
                    </mesh>
                    <mesh position={[0.017 * limbR, -0.034, 0]}>
                      <boxGeometry args={[0.009, 0.022, 0.056 * limbR]} />
                      <meshStandardMaterial color={a.metalColor} metalness={0.85} roughness={0.22} {...matProps} />
                    </mesh>
                    <mesh position={[0.022 * limbR, -0.034, 0]}>
                      <boxGeometry args={[0.005, 0.009, 0.048 * limbR]} />
                      <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                    </mesh>
                    <group position={[-0.008 * limbR, -0.022, -0.028 * limbR]} rotation={[0.58, -0.12, 0.18]}>
                      <mesh position={[0, -0.016, 0]}>
                        <capsuleGeometry args={[0.0072 * limbR, 0.022, 5, 6]} />
                        <meshStandardMaterial color="#111622" roughness={0.38} metalness={0.48} {...matProps} />
                      </mesh>
                      <mesh position={[-0.002, -0.035, -0.002]} rotation={[0.25, 0, 0.1]}>
                        <capsuleGeometry args={[0.0062 * limbR, 0.016, 5, 6]} />
                        <meshStandardMaterial color={secondaryColor} roughness={0.36} metalness={0.52} {...matProps} />
                      </mesh>
                    </group>
                    {[
                      {z: -0.021, len1: 0.023, len2: 0.018, curl: -0.24, r: 0.006},
                      {z: -0.007, len1: 0.026, len2: 0.02, curl: -0.28, r: 0.0062},
                      {z: 0.007, len1: 0.024, len2: 0.018, curl: -0.32, r: 0.0058},
                      {z: 0.02, len1: 0.019, len2: 0.014, curl: -0.36, r: 0.0052},
                    ].map((fg, fi) => (
                      <group key={fi} position={[0.002, -0.052, fg.z * limbR]} rotation={[0, 0, fg.curl]}>
                        <mesh position={[0, -fg.len1 * 0.5, 0]}>
                          <capsuleGeometry args={[fg.r * limbR, fg.len1 * 0.6, 5, 6]} />
                          <meshStandardMaterial color="#101520" roughness={0.38} metalness={0.5} {...matProps} />
                        </mesh>
                        <group position={[0, -fg.len1, 0]} rotation={[0, 0, fg.curl * 0.9]}>
                          <mesh position={[0, -fg.len2 * 0.5, 0]}>
                            <capsuleGeometry args={[fg.r * 0.85 * limbR, fg.len2 * 0.55, 5, 6]} />
                            <meshStandardMaterial color={rightArmCyber ? a.metalColor : secondaryColor} roughness={0.34} metalness={rightArmCyber ? 0.84 : 0.42} {...matProps} />
                          </mesh>
                        </group>
                      </group>
                    ))}
                  </group>
                  {trailAnchorsRef && (
                    <object3D
                      position={[0, -0.32, 0]}
                      ref={(el) => {
                        if (trailAnchorsRef.current) trailAnchorsRef.current.rightHand = el;
                      }}
                    />
                  )}
                </group>
              </group>
            </group>

            {/* === LEFT LEG (hip y=0.92 -> knee y=0.49 -> ankle y=0.09 -> boot sole y=0.00) === */}
            <group ref={leftLegRef} position={[-hipOffsetX, HIP_Y_STAND, 0]}>
              <mesh geometry={geos.thigh} scale={[limbR, 1, limbR]} castShadow={!ghostMode}>
                <meshStandardMaterial
                  map={ghostMode ? undefined : leftLegCyber ? alloyTex : pantsTex.map}
                  emissiveMap={ghostMode || leftLegCyber ? undefined : pantsTex.emissiveMap}
                  emissive={ghostMode ? neonPrimary : leftLegCyber ? '#000000' : '#ffffff'}
                  emissiveIntensity={ghostMode ? 0.6 : leftLegCyber ? 0 : 1.0}
                  color={legMatColor(leftLegCyber)}
                  metalness={leftLegCyber ? 0.84 : 0.24}
                  roughness={leftLegCyber ? 0.2 : 0.48}
                  {...matProps}
                />
              </mesh>
              {/* Side armored cargo strap plate */}
              {!leftLegCyber && (
                <mesh position={[-0.08 * limbR, -0.18, 0.005]}>
                  <boxGeometry args={[0.018, 0.13, 0.072]} />
                  <meshStandardMaterial color={a.metalColor} metalness={0.62} roughness={0.32} {...matProps} />
                </mesh>
              )}

              <group ref={leftShinRef} position={[0, -LEG_THIGH_LEN, 0]}>
                {/* Visible articulated knee joint sphere + metallic side hinge axle + armored knee pad */}
                <mesh>
                  <sphereGeometry args={[0.055 * limbR, 12, 10]} />
                  <meshStandardMaterial color="#111622" metalness={0.68} roughness={0.32} {...matProps} />
                </mesh>
                <mesh rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.024 * limbR, 0.024 * limbR, 0.125 * limbR, 10]} />
                  <meshStandardMaterial color={a.metalColor} metalness={0.86} roughness={0.2} {...matProps} />
                </mesh>
                <mesh geometry={geos.kneePad} position={[0, 0.006, -0.058 * limbR]} rotation={[-0.12, 0, 0]}>
                  <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.82} roughness={0.2} {...matProps} />
                </mesh>
                <mesh position={[0, 0.014, -0.078 * limbR]}>
                  <boxGeometry args={[0.046, 0.012, 0.008]} />
                  <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                </mesh>

                <mesh geometry={geos.shin} scale={[limbR, 1, limbR]} castShadow={!ghostMode}>
                  <meshStandardMaterial
                    map={ghostMode ? undefined : leftLegCyber ? alloyTex : pantsTex.map}
                    color={leftLegCyber ? '#cbd5e1' : secondaryColor}
                    metalness={leftLegCyber ? 0.88 : 0.3}
                    roughness={leftLegCyber ? 0.18 : 0.44}
                    {...matProps}
                  />
                </mesh>

                {leftLegCyber && (
                  <mesh position={[0, -0.2, 0.055 * limbR]} rotation={[0.05, 0, 0]}>
                    <cylinderGeometry args={[0.011, 0.009, 0.3, 6]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.14} {...matProps} />
                  </mesh>
                )}

                <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.05 * limbR, 0.0085, 8, 16]} />
                  <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                </mesh>

                <group ref={leftFootRef} position={[0, -LEG_SHIN_LEN, 0]}>
                  {/* Visible ankle joint pivot & twin side malleolus discs */}
                  <mesh>
                    <sphereGeometry args={[0.036 * limbR, 10, 8]} />
                    <meshStandardMaterial color="#101520" metalness={0.68} roughness={0.32} {...matProps} />
                  </mesh>
                  <mesh rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.018 * limbR, 0.018 * limbR, 0.092 * limbR, 10]} />
                    <meshStandardMaterial color={a.metalColor} metalness={0.86} roughness={0.2} {...matProps} />
                  </mesh>
                  {bladeFeet && leftLegCyber ? (
                    <group position={[0, -0.045, -0.015]}>
                      <mesh position={[0, -0.02, 0.03]} rotation={[0.7, 0, 0]}>
                        <boxGeometry args={[0.04, 0.012, 0.13]} />
                        <meshStandardMaterial color="#1e293b" metalness={0.88} roughness={0.18} {...matProps} />
                      </mesh>
                      <mesh position={[0, -0.04, -0.06]}>
                        <boxGeometry args={[0.046, 0.014, 0.14]} />
                        <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                      </mesh>
                    </group>
                  ) : (
                    <>
                      <mesh geometry={geos.boot} castShadow={!ghostMode}>
                        <meshStandardMaterial color={suitColor} roughness={0.32} metalness={0.44} {...matProps} />
                      </mesh>
                      {/* Angled futuristic parkour sole plate (heel wedge + midfoot arch + toe rocker) */}
                      <mesh geometry={geos.bootSole} castShadow={!ghostMode}>
                        <meshStandardMaterial color={a.metalColor} roughness={0.28} metalness={0.76} {...matProps} />
                      </mesh>
                      {/* Angled instep armor strap & heel neon accent */}
                      <mesh position={[0, -0.032, -0.068]} rotation={[0.52, 0, 0]}>
                        <boxGeometry args={[0.092, 0.018, 0.044]} />
                        <meshStandardMaterial color={secondaryColor} roughness={0.38} metalness={0.42} {...matProps} />
                      </mesh>
                      <mesh position={[0, -0.072, 0.082]}>
                        <boxGeometry args={[0.056, 0.012, 0.012]} />
                        <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                      </mesh>
                      <mesh position={[0, -0.078, -0.092]} rotation={[0.16, 0, 0]}>
                        <boxGeometry args={[0.078, 0.008, 0.095]} />
                        <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                      </mesh>
                    </>
                  )}
                  {trailAnchorsRef && (
                    <object3D
                      position={[0, -0.065, 0.05]}
                      ref={(el) => {
                        if (trailAnchorsRef.current) trailAnchorsRef.current.leftFoot = el;
                      }}
                    />
                  )}
                </group>
              </group>
            </group>

            {/* === RIGHT LEG === */}
            <group ref={rightLegRef} position={[hipOffsetX, HIP_Y_STAND, 0]}>
              <mesh geometry={geos.thigh} scale={[limbR, 1, limbR]} castShadow={!ghostMode}>
                <meshStandardMaterial
                  map={ghostMode ? undefined : rightLegCyber ? alloyTex : pantsTex.map}
                  emissiveMap={ghostMode || rightLegCyber ? undefined : pantsTex.emissiveMap}
                  emissive={ghostMode ? neonPrimary : rightLegCyber ? '#000000' : '#ffffff'}
                  emissiveIntensity={ghostMode ? 0.6 : rightLegCyber ? 0 : 1.0}
                  color={legMatColor(rightLegCyber)}
                  metalness={rightLegCyber ? 0.84 : 0.24}
                  roughness={rightLegCyber ? 0.2 : 0.48}
                  {...matProps}
                />
              </mesh>
              {!rightLegCyber && (
                <mesh position={[0.08 * limbR, -0.18, 0.005]}>
                  <boxGeometry args={[0.018, 0.13, 0.072]} />
                  <meshStandardMaterial color={a.metalColor} metalness={0.62} roughness={0.32} {...matProps} />
                </mesh>
              )}

              <group ref={rightShinRef} position={[0, -LEG_THIGH_LEN, 0]}>
                <mesh>
                  <sphereGeometry args={[0.055 * limbR, 12, 10]} />
                  <meshStandardMaterial color="#111622" metalness={0.68} roughness={0.32} {...matProps} />
                </mesh>
                <mesh rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.024 * limbR, 0.024 * limbR, 0.125 * limbR, 10]} />
                  <meshStandardMaterial color={a.metalColor} metalness={0.86} roughness={0.2} {...matProps} />
                </mesh>
                <mesh geometry={geos.kneePad} position={[0, 0.006, -0.058 * limbR]} rotation={[-0.12, 0, 0]}>
                  <meshStandardMaterial map={ghostMode ? undefined : alloyTex} color={a.metalColor} metalness={0.82} roughness={0.2} {...matProps} />
                </mesh>
                <mesh position={[0, 0.014, -0.078 * limbR]}>
                  <boxGeometry args={[0.046, 0.012, 0.008]} />
                  <meshStandardMaterial color={neonPrimary} emissive={neonPrimary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                </mesh>

                <mesh geometry={geos.shin} scale={[limbR, 1, limbR]} castShadow={!ghostMode}>
                  <meshStandardMaterial
                    map={ghostMode ? undefined : rightLegCyber ? alloyTex : pantsTex.map}
                    color={rightLegCyber ? '#cbd5e1' : secondaryColor}
                    metalness={rightLegCyber ? 0.88 : 0.3}
                    roughness={rightLegCyber ? 0.18 : 0.44}
                    {...matProps}
                  />
                </mesh>

                {rightLegCyber && (
                  <mesh position={[0, -0.2, 0.055 * limbR]} rotation={[0.05, 0, 0]}>
                    <cylinderGeometry args={[0.011, 0.009, 0.3, 6]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.14} {...matProps} />
                  </mesh>
                )}

                <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.05 * limbR, 0.0085, 8, 16]} />
                  <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                </mesh>

                <group ref={rightFootRef} position={[0, -LEG_SHIN_LEN, 0]}>
                  <mesh>
                    <sphereGeometry args={[0.036 * limbR, 10, 8]} />
                    <meshStandardMaterial color="#101520" metalness={0.68} roughness={0.32} {...matProps} />
                  </mesh>
                  <mesh rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.018 * limbR, 0.018 * limbR, 0.092 * limbR, 10]} />
                    <meshStandardMaterial color={a.metalColor} metalness={0.86} roughness={0.2} {...matProps} />
                  </mesh>
                  {bladeFeet && rightLegCyber ? (
                    <group position={[0, -0.045, -0.015]}>
                      <mesh position={[0, -0.02, 0.03]} rotation={[0.7, 0, 0]}>
                        <boxGeometry args={[0.04, 0.012, 0.13]} />
                        <meshStandardMaterial color="#1e293b" metalness={0.88} roughness={0.18} {...matProps} />
                      </mesh>
                      <mesh position={[0, -0.04, -0.06]}>
                        <boxGeometry args={[0.046, 0.014, 0.14]} />
                        <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                      </mesh>
                    </group>
                  ) : (
                    <>
                      <mesh geometry={geos.boot} castShadow={!ghostMode}>
                        <meshStandardMaterial color={suitColor} roughness={0.32} metalness={0.44} {...matProps} />
                      </mesh>
                      <mesh geometry={geos.bootSole} castShadow={!ghostMode}>
                        <meshStandardMaterial color={a.metalColor} roughness={0.28} metalness={0.76} {...matProps} />
                      </mesh>
                      <mesh position={[0, -0.032, -0.068]} rotation={[0.52, 0, 0]}>
                        <boxGeometry args={[0.092, 0.018, 0.044]} />
                        <meshStandardMaterial color={secondaryColor} roughness={0.38} metalness={0.42} {...matProps} />
                      </mesh>
                      <mesh position={[0, -0.072, 0.082]}>
                        <boxGeometry args={[0.056, 0.012, 0.012]} />
                        <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                      </mesh>
                      <mesh position={[0, -0.078, -0.092]} rotation={[0.16, 0, 0]}>
                        <boxGeometry args={[0.078, 0.008, 0.095]} />
                        <meshStandardMaterial color={neonSecondary} emissive={neonSecondary} emissiveIntensity={trimGlow} toneMapped={false} {...matProps} />
                      </mesh>
                    </>
                  )}
                  {trailAnchorsRef && (
                    <object3D
                      position={[0, -0.065, 0.05]}
                      ref={(el) => {
                        if (trailAnchorsRef.current) trailAnchorsRef.current.rightFoot = el;
                      }}
                    />
                  )}
                </group>
              </group>
            </group>
          </group>
        </group>

        {/* Ground contact glow ring under feet matching exact standardized hitbox radius */}
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[PLAYER_RADIUS * 0.78, PLAYER_RADIUS, 32]} />
          <meshBasicMaterial
            color={neonPrimary}
            transparent
            opacity={ghostMode ? opacity * 0.75 : 0.36}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>
    );
  },
);
