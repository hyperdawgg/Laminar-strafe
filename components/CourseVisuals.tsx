// tslint:disable
/* eslint-disable */
import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {DEFAULT_COURSE_THEME} from '../levels';
import {
  buildBlockGeometry,
  buildCurvedRampNeonRailPoints,
  FINISH_HORIZONTAL_SCALE,
  FINISH_TRIGGER_HEIGHT,
  getAbyssMistTexture,
  getFinishBorderTexture,
  getFinishPadTexture,
  getGlowSquarePadTexture,
  getHologramBillboardTexture,
  getPlatformTexture,
  getSkyscraperTexture,
  getStarrySkyTexture,
  getStartPadTexture,
  getSurfRampTexture,
  getSurfRampUnmarkedTexture,
  shiftHex,
  type TowerFacadeStyle,
} from '../surfGeometry';
import type {CityStyle, CourseBlock, CourseColorTheme} from '../types';
import type {RunnerTrailAnchors} from './CyberRunner';

const DEFAULT_OUTER_MAGENTA = '#FF2A85';
const DEFAULT_INNER_CYAN = '#00F0FF';

// Pre-allocated scratch color for prismatic rainbow cycling (ZERO allocations inside useFrame!)
const _prismColor = new THREE.Color();
const _prismColor2 = new THREE.Color();

function getFacadeStyleForCity(cityStyle: CityStyle): TowerFacadeStyle {
  switch (cityStyle) {
    case 'acid_matrix':
      return 'server';
    case 'solar_gold':
      return 'artdeco';
    case 'crimson_spire':
      return 'brutalist';
    case 'arctic_chrome':
      return 'glass';
    case 'toxic_foundry':
    case 'ember_core':
      return 'industrial';
    case 'rose_quartz':
      return 'monolith';
    case 'prismatic_apex':
      return 'citadel';
    default:
      return 'standard';
  }
}

const NO_RAYCAST = () => {};

interface ClearanceVolume {
  x: number;
  z: number;
  rXZ: number;
  minY: number;
  maxY: number;
}

const _clrEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _clrVec = new THREE.Vector3();

/** Builds tight 3D clearance volumes around every block, curved ramp arc, and flight-path corridor. */
function buildClearanceVolumes(blocks: CourseBlock[] | undefined): ClearanceVolume[] {
  if (!blocks || blocks.length === 0) return [];
  const vols: ClearanceVolume[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const absSx = Math.abs(b.scale[0] || 0);
    const absSy = Math.abs(b.scale[1] || 0);
    const absSz = Math.abs(b.scale[2] || 0);
    const rotX = THREE.MathUtils.degToRad(b.rotX || 0);
    const rotY = THREE.MathUtils.degToRad(b.rotY || 0);
    const rotZ = THREE.MathUtils.degToRad(b.rotZ || 0);
    _clrEuler.set(rotX, rotY, rotZ, 'YXZ');

    const topExtra = b.type === 'finish' ? 32 : b.type === 'checkpoint' ? 18 : 20;
    const botExtra = 16;
    const lateralPad = 24;

    if (b.type === 'curved_ramp') {
      const signX = b.scale[0] < 0 ? -1 : 1;
      const signY = b.scale[1] < 0 ? -1 : 1;
      const signZ = b.scale[2] < 0 ? -1 : 1;
      const sweepDeg = b.curveAngle ?? 38;
      const sweepRad = THREE.MathUtils.degToRad(sweepDeg);
      const arcLen = Math.max(8, absSz);
      const radius = Math.abs(sweepRad) > 0.05 ? arcLen / Math.abs(sweepRad) : 999;
      const dir = sweepDeg >= 0 ? -1 : 1;
      const hz = absSz * 0.5;
      const samples = 5;
      for (let k = 0; k < samples; k++) {
        const t = k / (samples - 1);
        const theta = t * Math.abs(sweepRad);
        const lx = (radius < 900 ? dir * radius * (1 - Math.cos(theta)) : 0) * signX;
        const ly = -t * absSy * 0.25 * signY;
        const lz = (radius < 900 ? hz - radius * Math.sin(theta) : hz - t * arcLen) * signZ;
        _clrVec.set(lx, ly, lz).applyEuler(_clrEuler);
        vols.push({
          x: b.pos[0] + _clrVec.x,
          z: b.pos[2] + _clrVec.z,
          rXZ: Math.max(absSx, 10) * 0.65 + lateralPad,
          minY: b.pos[1] + _clrVec.y - absSy * 0.55 - botExtra,
          maxY: b.pos[1] + _clrVec.y + absSy * 0.55 + topExtra,
        });
      }
    } else if (absSz > 20) {
      // Sample along long ramps/wedges so skyscrapers hug the canyon tightly without clipping!
      const count = Math.max(3, Math.min(6, Math.ceil(absSz / 16)));
      const segHalfZ = absSz / (count * 2);
      const rXZ = Math.hypot(absSx * 0.55, segHalfZ) + lateralPad;
      for (let k = 0; k < count; k++) {
        const t = count === 1 ? 0 : k / (count - 1) - 0.5;
        _clrVec.set(0, 0, t * absSz).applyEuler(_clrEuler);
        vols.push({
          x: b.pos[0] + _clrVec.x,
          z: b.pos[2] + _clrVec.z,
          rXZ,
          minY: b.pos[1] + _clrVec.y - absSy * 0.55 - botExtra,
          maxY: b.pos[1] + _clrVec.y + absSy * 0.55 + topExtra,
        });
      }
    } else {
      const rXZ = Math.hypot(absSx, absSz) * 0.5 + lateralPad;
      vols.push({
        x: b.pos[0],
        z: b.pos[2],
        rXZ,
        minY: b.pos[1] - absSy * 0.55 - botExtra,
        maxY: b.pos[1] + absSy * 0.55 + topExtra,
      });
    }

    // Flight-path clearance corridor between consecutive non-portal blocks
    if (i < blocks.length - 1) {
      const nextB = blocks[i + 1];
      const isPortalJump =
        (b.type === 'teleporter' && b.portalRole === 'entry') ||
        (nextB.type === 'teleporter' && nextB.portalRole === 'exit');
      if (!isPortalJump) {
        const dx = nextB.pos[0] - b.pos[0];
        const dy = nextB.pos[1] - b.pos[1];
        const dz = nextB.pos[2] - b.pos[2];
        const dist = Math.hypot(dx, dy, dz);
        if (dist > 14 && dist < 135) {
          const steps = Math.min(6, Math.max(2, Math.floor(dist / 20)));
          for (let s = 1; s < steps; s++) {
            const f = s / steps;
            vols.push({
              x: b.pos[0] + dx * f,
              z: b.pos[2] + dz * f,
              rXZ: 26,
              minY: b.pos[1] + dy * f - 18,
              maxY: b.pos[1] + dy * f + 24,
            });
          }
        }
      }
    }
  }

  return vols;
}

/**
 * Checks a candidate building/object footprint against all clearance volumes.
 * Returns overlap info, push-out repulsion vector, and safe roof ceiling if underneath a ramp.
 */
function checkClearance(
  x: number,
  z: number,
  footRadius: number,
  yTop: number,
  vols: ClearanceVolume[],
): {
  intersects: boolean;
  safeRoofCeiling: number;
  repulseX: number;
  repulseZ: number;
  maxPush: number;
} {
  let intersects = false;
  let safeRoofCeiling = Infinity;
  let repulseX = 0;
  let repulseZ = 0;
  let maxPush = 0;

  for (let i = 0; i < vols.length; i++) {
    const v = vols[i];
    const dx = x - v.x;
    const dz = z - v.z;
    const reqDist = v.rXZ + footRadius;
    const distSq = dx * dx + dz * dz;
    if (distSq >= reqDist * reqDist) continue;

    // Horizontally inside this block or flight-path corridor!
    safeRoofCeiling = Math.min(safeRoofCeiling, v.minY - 12);

    if (yTop > v.minY - 6) {
      intersects = true;
      const dist = Math.sqrt(distSq);
      const push = reqDist - dist + 8;
      const nx = dist > 0.01 ? dx / dist : 1;
      const nz = dist > 0.01 ? dz / dist : 0;
      repulseX += nx * push;
      repulseZ += nz * push;
      if (push > maxPush) maxPush = push;
    }
  }

  return {intersects, safeRoofCeiling, repulseX, repulseZ, maxPush};
}

/** Computes playable course bounds including XZ spread and vertical elevation span. */
function computeCourseBounds(blocks: CourseBlock[] | undefined, fallbackY: number) {
  if (!blocks || blocks.length === 0) {
    return {
      minX: -120,
      maxX: 120,
      minZ: -260,
      maxZ: -20,
      centerX: 0,
      centerZ: -140,
      lowestPlayableY: fallbackY,
      highestPlayableY: fallbackY + 40,
      playRadiusXZ: 180,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const absSx = Math.abs(b.scale[0] || 0);
    const absSy = Math.abs(b.scale[1] || 0);
    const absSz = Math.abs(b.scale[2] || 0);
    const r3d = Math.hypot(absSx, absSy, absSz) * 0.5;
    const curveExtraXZ = b.type === 'curved_ramp' ? absSz * 0.65 : 0;
    const padXZ = r3d + curveExtraXZ;
    const [bx, by, bz] = b.pos;
    if (bx - padXZ < minX) minX = bx - padXZ;
    if (bx + padXZ > maxX) maxX = bx + padXZ;
    if (by - r3d < minY) minY = by - r3d;
    if (by + r3d > maxY) maxY = by + r3d;
    if (bz - padXZ < minZ) minZ = bz - padXZ;
    if (bz + padXZ > maxZ) maxZ = bz + padXZ;
  }

  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const playRadiusXZ = Math.max(120, Math.hypot((maxX - minX) * 0.5, (maxZ - minZ) * 0.5));

  return {
    minX,
    maxX,
    minZ,
    maxZ,
    centerX,
    centerZ,
    lowestPlayableY: minY,
    highestPlayableY: maxY,
    playRadiusXZ,
  };
}

/**
 * Renders a distinct, lightweight, strictly non-colliding cyberpunk cityscape wrapping directly
 * around the mid-to-upper tiers of the playable course!
 * Uses an automatic dynamic clearance corridor so skyscrapers, antennas, holographic billboards,
 * and neon traffic lanes shift outward laterally, shorten below ramps, or despawn — ZERO clipping!
 */
export const SkyEnvironment = React.memo(function SkyEnvironment({
  centerY = 0,
  killY,
  courseBlocks,
  theme = DEFAULT_COURSE_THEME,
}: {
  centerY?: number;
  killY?: number;
  courseBlocks?: CourseBlock[];
  theme?: CourseColorTheme;
}) {
  const cityStyle: CityStyle = theme.cityStyle ?? 'midnight_cyan';
  const primaryNeon = theme.neonEdge || DEFAULT_INNER_CYAN;
  const secondaryNeon = theme.outerNeonEdge || DEFAULT_OUTER_MAGENTA;
  const tertiaryNeon = theme.boostColor || primaryNeon;
  const facadeStyle = getFacadeStyleForCity(cityStyle);
  const particlesMode = theme.particles ?? 'none';

  const skyTexture = useMemo(
    () =>
      getStarrySkyTexture(
        theme.skyZenith,
        theme.skyHorizon,
        theme.skyGlow,
        theme.fogColor,
        {
          starry: theme.starry !== false,
          aurora: cityStyle === 'prismatic_apex' || particlesMode === 'aurora',
          storm: cityStyle === 'crimson_spire',
        },
      ),
    [
      theme.skyZenith,
      theme.skyHorizon,
      theme.skyGlow,
      theme.fogColor,
      theme.starry,
      cityStyle,
      particlesMode,
    ],
  );

  const towerFacadeTex = useMemo(
    () =>
      getSkyscraperTexture(
        theme.monolithColor,
        primaryNeon,
        secondaryNeon,
        theme.windowPalette,
        facadeStyle,
      ),
    [theme.monolithColor, primaryNeon, secondaryNeon, theme.windowPalette, facadeStyle],
  );

  const holoTex0 = useMemo(
    () => getHologramBillboardTexture(0, primaryNeon, secondaryNeon),
    [primaryNeon, secondaryNeon],
  );
  const holoTex1 = useMemo(
    () => getHologramBillboardTexture(1, secondaryNeon, tertiaryNeon),
    [secondaryNeon, tertiaryNeon],
  );
  const holoTex2 = useMemo(
    () => getHologramBillboardTexture(2, primaryNeon, tertiaryNeon),
    [primaryNeon, tertiaryNeon],
  );

  const mistTex = useMemo(
    () => getAbyssMistTexture(theme.skyGlow, theme.fogColor),
    [theme.skyGlow, theme.fogColor],
  );

  const bounds = useMemo(
    () => computeCourseBounds(courseBlocks, centerY),
    [courseBlocks, centerY],
  );
  const clearanceVolumes = useMemo(
    () => buildClearanceVolumes(courseBlocks),
    [courseBlocks],
  );

  // Position the course directly through the mid-to-upper tiers of the towering neon cityscape!
  // Base street/abyss floor sits far below the lowest drop & killY so falling never clips a floor.
  const effectiveBottomY = Math.min(bounds.lowestPlayableY - 220, (killY ?? -150) - 90);
  const baseFloorY = effectiveBottomY - 120;
  const abyssMistTopY = effectiveBottomY - 35;
  const abyssFloorY = baseFloorY;
  const innerRingStart = Math.max(210, bounds.playRadiusXZ + 95);
  const outerRingStart = innerRingStart + 320;
  const skyRadius = Math.max(5200, outerRingStart + 3400);

  // Build city architecture weaving RIGHT around the playable ramps with strict clearance checking!
  const city = useMemo(() => {
    const towers: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
      rotY: number;
      tiltZ: number;
    }> = [];
    const altTowers: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
      rotY: number;
    }> = [];
    const midTiers: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
      rotY: number;
    }> = [];
    const crowns: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
      rotY: number;
    }> = [];
    const roofTrims: Array<
      Array<{pos: [number, number, number]; scale: [number, number, number]; rotY: number}>
    > = [[], [], []];
    const antennas: Array<{pos: [number, number, number]; h: number; r: number}> = [];
    const beacons: Array<{pos: [number, number, number]; primary: boolean}> = [];
    const strips: Array<Array<{pos: [number, number, number]; h: number}>> = [[], []];
    const holos: Array<
      Array<{pos: [number, number, number]; scale: [number, number, number]; rotY: number}>
    > = [[], [], []];

    let s = 2077 + cityStyle.charCodeAt(0) * 97 + cityStyle.charCodeAt(2) * 31;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    const isDense = cityStyle === 'neon_tokyo';
    const isSlender = cityStyle === 'acid_matrix' || cityStyle === 'prismatic_apex';
    const isBrutalist = cityStyle === 'crimson_spire' || cityStyle === 'toxic_foundry';
    const isPyramid = cityStyle === 'synthwave_sunset';
    const isSmokestack = cityStyle === 'toxic_foundry' || cityStyle === 'ember_core';
    const isAngled = cityStyle === 'cobalt_overdrive';
    const isMonolith = cityStyle === 'rose_quartz';
    const isPagoda = cityStyle === 'emerald_sector';
    const isVoid = cityStyle === 'hyperion_void';

    const courseMidY = (bounds.lowestPlayableY + bounds.highestPlayableY) * 0.5;
    let globalIdx = 0;

    // Shared placement pipeline: applies dynamic lateral shift, shortening beneath ramps, or despawn!
    const tryPlaceBuilding = (
      initX: number,
      initZ: number,
      w: number,
      d: number,
      targetTopY: number,
      allowShorten: boolean,
      isInnerCanyon: boolean,
    ) => {
      let x = initX;
      let z = initZ;
      let topY = targetTopY;
      const usePyramid = isPyramid && globalIdx % 2 === 0;
      const footRadius = usePyramid
        ? Math.hypot(w, d) * 0.72 + 6
        : Math.hypot(w, d) * 0.52 + 4;
      let shortened = false;

      // Step 1: Check dynamic clearance corridor; shift laterally outward up to 3 iterations
      let check = checkClearance(x, z, footRadius, topY + 60, clearanceVolumes);
      for (let attempt = 0; attempt < 3 && check.intersects; attempt++) {
        const repLen = Math.hypot(check.repulseX, check.repulseZ);
        if (repLen < 0.01) break;
        const step = Math.min(85, check.maxPush * 1.12);
        x += (check.repulseX / repLen) * step;
        z += (check.repulseZ / repLen) * step;
        check = checkClearance(x, z, footRadius, topY + 60, clearanceVolumes);
      }

      // Step 2: Still intersecting? Shorten height cleanly beneath any overlapping ramp/flight path
      if (check.intersects) {
        if (allowShorten && Number.isFinite(check.safeRoofCeiling)) {
          topY = Math.min(topY, check.safeRoofCeiling);
          shortened = true;
          const recheck = checkClearance(x, z, footRadius, topY, clearanceVolumes);
          if (recheck.intersects) return; // Despawn if still unsafe
        } else {
          return; // Despawn safely
        }
      }

      const h = topY - baseFloorY;
      if (h < 65) return; // Too short after clearance crop — despawn cleanly

      const rotY = isAngled || isMonolith || isPyramid ? Math.atan2(bounds.centerX - x, bounds.centerZ - z) : 0;
      const tiltZ = !shortened && isAngled && globalIdx % 2 === 0 ? (rnd() > 0.5 ? 0.06 : -0.06) : 0;

      if (usePyramid) {
        altTowers.push({
          pos: [x, baseFloorY + h * 0.5, z],
          scale: [w * 1.38, h, d * 1.38],
          rotY: Math.PI / 4,
        });
        roofTrims[globalIdx % 2].push({
          pos: [x, topY * 0.65 + baseFloorY * 0.35, z],
          scale: [w * 0.72, 2.8, d * 0.72],
          rotY: Math.PI / 4,
        });
      } else {
        towers.push({pos: [x, baseFloorY + h * 0.5, z], scale: [w, h, d], rotY, tiltZ});
        roofTrims[globalIdx % 3].push({
          pos: [x, topY + 1.1, z],
          scale: [w + 1.2, 2.2, d + 1.2],
          rotY,
        });
      }

      // Skip crowns/spires on buildings shortened directly beneath the course so rooftops stay flat & clear
      let spireBaseY = topY;
      if (!shortened && !usePyramid && !isMonolith) {
        if (isPagoda) {
          for (let tier = 0; tier < 3; tier++) {
            const sFactor = 0.84 - tier * 0.22;
            const th = 14 + rnd() * 10;
            const tierCheck = checkClearance(x, z, footRadius * sFactor, spireBaseY + th + 6, clearanceVolumes);
            if (tierCheck.intersects) break;
            midTiers.push({
              pos: [x, spireBaseY + th * 0.5, z],
              scale: [w * sFactor, th, d * sFactor],
              rotY: 0,
            });
            roofTrims[tier % 2].push({
              pos: [x, spireBaseY + th + 0.8, z],
              scale: [w * (sFactor + 0.16), 2.0, d * (sFactor + 0.16)],
              rotY: 0,
            });
            spireBaseY += th;
          }
        } else if (globalIdx % 2 === 0) {
          const mw = w * 0.76;
          const md = d * 0.76;
          const mh = 18 + rnd() * 24;
          if (!checkClearance(x, z, footRadius * 0.76, spireBaseY + mh + 6, clearanceVolumes).intersects) {
            midTiers.push({
              pos: [x, spireBaseY + mh * 0.5, z],
              scale: [mw, mh, md],
              rotY,
            });
            roofTrims[(globalIdx + 1) % 3].push({
              pos: [x, spireBaseY + mh + 1.0, z],
              scale: [mw + 1.0, 2.0, md + 1.0],
              rotY,
            });
            spireBaseY += mh;

            if (globalIdx % 4 === 0 || cityStyle === 'prismatic_apex' || cityStyle === 'solar_gold') {
              const cw = w * 0.44;
              const cd = d * 0.44;
              const ch = cityStyle === 'prismatic_apex' ? 30 + rnd() * 32 : 14 + rnd() * 22;
              if (!checkClearance(x, z, footRadius * 0.46, spireBaseY + ch + 6, clearanceVolumes).intersects) {
                crowns.push({
                  pos: [x, spireBaseY + ch * 0.5, z],
                  scale: [cw, ch, cd],
                  rotY,
                });
                roofTrims[(globalIdx + 2) % 3].push({
                  pos: [x, spireBaseY + ch + 0.9, z],
                  scale: [cw + 0.8, 1.8, cd + 0.8],
                  rotY,
                });
                spireBaseY += ch;
              }
            }
          }
        }
      }

      // Rooftop antennas / smokestacks / warning beacons (only if spire tip stays strictly clear!)
      if (!shortened && (isSmokestack || !isInnerCanyon || globalIdx % 2 === 0)) {
        if (isSmokestack && globalIdx % 2 === 0) {
          const sh = 28 + rnd() * 38;
          if (!checkClearance(x, z, footRadius * 0.4, spireBaseY + sh + 12, clearanceVolumes).intersects) {
            const off = w * 0.25;
            antennas.push({pos: [x - off, spireBaseY + sh * 0.5, z], h: sh, r: 3.1});
            antennas.push({pos: [x + off, spireBaseY + sh * 0.42, z], h: sh * 0.84, r: 2.6});
            beacons.push({pos: [x - off, spireBaseY + sh + 0.8, z], primary: true});
            beacons.push({pos: [x + off, spireBaseY + sh * 0.84 + 0.8, z], primary: false});
          }
        } else if (globalIdx % 2 === 0 || cityStyle === 'crimson_spire') {
          const ah = cityStyle === 'prismatic_apex' ? 32 + rnd() * 32 : 18 + rnd() * 28;
          if (!checkClearance(x, z, 4, spireBaseY + ah + 12, clearanceVolumes).intersects) {
            antennas.push({pos: [x, spireBaseY + ah * 0.5, z], h: ah, r: 1.0});
            beacons.push({pos: [x, spireBaseY + ah, z], primary: cityStyle === 'crimson_spire' ? true : globalIdx % 4 === 0});
          }
        }
      }

      // Vertical neon edge strips facing inward toward the course canyon
      const faceYaw = Math.atan2(bounds.centerX - x, bounds.centerZ - z);
      if (!usePyramid) {
        const sxOff = Math.cos(faceYaw) * (w * 0.52);
        const szOff = -Math.sin(faceYaw) * (d * 0.52);
        const stripH = h * (0.62 + rnd() * 0.35);
        const stripY = baseFloorY + h - stripH * 0.5;
        strips[globalIdx % 2].push({pos: [x + sxOff, stripY, z + szOff], h: stripH});
        if (globalIdx % 3 === 0 || isDense) {
          strips[(globalIdx + 1) % 2].push({pos: [x - sxOff, stripY, z - szOff], h: stripH});
        }
      }

      // Holographic billboards/signs on flanking skyscrapers (individually clearance-checked!)
      const showHolo = isDense
        ? globalIdx % 2 === 0
        : (isInnerCanyon || topY > courseMidY + 10) && (globalIdx % 3 === 0 || globalIdx % 5 === 0);
      if (showHolo && !isMonolith && !shortened) {
        const bw = isDense ? 28 + rnd() * 18 : 24 + rnd() * 22;
        const bh = isDense ? 22 + rnd() * 16 : 18 + rnd() * 14;
        const hx = x + Math.sin(faceYaw) * (Math.max(w, d) * 0.62);
        const hy = Math.max(baseFloorY + 60, topY - 26 - rnd() * 44);
        const hz = z + Math.cos(faceYaw) * (Math.max(w, d) * 0.62);
        if (!checkClearance(hx, hz, Math.max(bw, bh) * 0.5 + 10, hy + bh * 0.5 + 8, clearanceVolumes).intersects) {
          holos[globalIdx % 3].push({
            pos: [hx, hy, hz],
            scale: [bw, bh, 1],
            rotY: faceYaw,
          });
        }
      }

      globalIdx++;
    };

    // ------------------------------------------------------------------------
    // A. INNER CANYON SKYSCRAPERS — Weaving directly alongside & around the course!
    //    Tops rise across the mid-to-upper tiers surrounding the player's ramps.
    // ------------------------------------------------------------------------
    const canyonCell = isDense ? 74 : isVoid ? 128 : 88;
    const padSpan = isVoid ? 160 : 210;
    const startX = Math.floor((bounds.minX - padSpan) / canyonCell) * canyonCell;
    const endX = bounds.maxX + padSpan;
    const startZ = Math.floor((bounds.minZ - padSpan) / canyonCell) * canyonCell;
    const endZ = bounds.maxZ + padSpan;
    let innerPlaced = 0;

    for (let gx = startX; gx <= endX && innerPlaced < 96; gx += canyonCell) {
      for (let gz = startZ; gz <= endZ && innerPlaced < 96; gz += canyonCell) {
        if (rnd() < (isVoid ? 0.45 : 0.14)) continue;
        const jx = gx + (rnd() - 0.5) * canyonCell * 0.55;
        const jz = gz + (rnd() - 0.5) * canyonCell * 0.55;
        const w = (isBrutalist ? 28 : isSlender ? 18 : 22) + rnd() * (isDense ? 20 : 22);
        const d = isMonolith ? w * 0.45 : (isBrutalist ? 28 : isSlender ? 18 : 22) + rnd() * 20;
        // Target mid-to-upper skyline height spanning BELOW -> LEVEL WITH -> SOARING ABOVE the course!
        const targetTopY =
          bounds.lowestPlayableY + 25 + rnd() * (Math.max(110, bounds.highestPlayableY - bounds.lowestPlayableY) + 195);
        tryPlaceBuilding(jx, jz, w, d, targetTopY, true, true);
        innerPlaced++;
      }
    }

    // ------------------------------------------------------------------------
    // B. MID & OUTER PERIMETER METROPOLIS RINGS — Dense towering skyline framing the horizon
    // ------------------------------------------------------------------------
    const ringConfigs = isVoid
      ? [
          {count: 22, distMin: innerRingStart + 40, distSpan: 200, wMin: 30, wSpan: 32, hBoost: 150},
          {count: 24, distMin: outerRingStart + 40, distSpan: 300, wMin: 40, wSpan: 44, hBoost: 240},
        ]
      : [
          {count: isDense ? 36 : 30, distMin: innerRingStart, distSpan: 180, wMin: isBrutalist ? 34 : 26, wSpan: 32, hBoost: 220},
          {count: isDense ? 38 : 30, distMin: outerRingStart, distSpan: 280, wMin: isBrutalist ? 44 : 36, wSpan: 48, hBoost: 340},
        ];

    for (let ring = 0; ring < ringConfigs.length; ring++) {
      const cfg = ringConfigs[ring];
      for (let i = 0; i < cfg.count; i++) {
        const ang = (i / cfg.count) * Math.PI * 2 + (rnd() - 0.5) * 0.16;
        const dist = cfg.distMin + rnd() * cfg.distSpan;
        const w = cfg.wMin + rnd() * cfg.wSpan;
        const d = isMonolith ? w * 0.44 : cfg.wMin + rnd() * cfg.wSpan;
        const x = bounds.centerX + Math.cos(ang) * dist;
        const z = bounds.centerZ + Math.sin(ang) * dist;
        const targetTopY = courseMidY + 35 + rnd() * cfg.hBoost;
        tryPlaceBuilding(x, z, w, d, targetTopY, false, false);
      }
    }

    return {towers, altTowers, midTiers, crowns, roofTrims, antennas, beacons, strips, holos};
  }, [
    cityStyle,
    bounds.minX,
    bounds.maxX,
    bounds.minZ,
    bounds.maxZ,
    bounds.centerX,
    bounds.centerZ,
    bounds.lowestPlayableY,
    bounds.highestPlayableY,
    clearanceVolumes,
    baseFloorY,
    innerRingStart,
    outerRingStart,
  ]);

  // Deep canyon elevated traffic light lanes strictly below the lowest playable ramp & clearance zone
  const TRAFFIC_COUNT = 32;
  const trafficLanes = useMemo(() => {
    const laneYBase = bounds.lowestPlayableY - 125;
    const rawLanes = [
      {cx: bounds.centerX - 65, y: laneYBase, cz: bounds.centerZ, rotY: 0.06, len: Math.max(760, bounds.playRadiusXZ * 2.6)},
      {cx: bounds.centerX + 65, y: laneYBase - 22, cz: bounds.centerZ, rotY: -0.05, len: Math.max(760, bounds.playRadiusXZ * 2.6)},
      {cx: bounds.centerX, y: laneYBase - 42, cz: bounds.centerZ, rotY: Math.PI / 2, len: Math.max(760, bounds.playRadiusXZ * 2.6)},
    ];
    // Guarantee every traffic lane stays safely below every course block (zero clipping)
    return rawLanes.filter((lane) => {
      const check = checkClearance(lane.cx, lane.cz, 12, lane.y + 4, clearanceVolumes);
      return !check.intersects;
    });
  }, [bounds.centerX, bounds.centerZ, bounds.lowestPlayableY, bounds.playRadiusXZ, clearanceVolumes]);

  const trafficSeeds = useMemo(() => {
    if (trafficLanes.length === 0) return [];
    const arr: Array<{laneIdx: number; offset: number; phase: number; speed: number; dir: number}> = [];
    for (let i = 0; i < TRAFFIC_COUNT; i++) {
      arr.push({
        laneIdx: i % trafficLanes.length,
        offset: (i % 2 === 0 ? -1 : 1) * 4.5,
        phase: (i / TRAFFIC_COUNT) * 700,
        speed: 48 + (i % 5) * 14,
        dir: i % 2 === 0 ? 1 : -1,
      });
    }
    return arr;
  }, [trafficLanes.length]);

  const towerMeshRef = useRef<THREE.InstancedMesh>(null);
  const altTowerRef = useRef<THREE.InstancedMesh>(null);
  const midTierMeshRef = useRef<THREE.InstancedMesh>(null);
  const crownMeshRef = useRef<THREE.InstancedMesh>(null);
  const trim0Ref = useRef<THREE.InstancedMesh>(null);
  const trim1Ref = useRef<THREE.InstancedMesh>(null);
  const trim2Ref = useRef<THREE.InstancedMesh>(null);
  const antennaMeshRef = useRef<THREE.InstancedMesh>(null);
  const beaconMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const beacon0Ref = useRef<THREE.InstancedMesh>(null);
  const beacon1Ref = useRef<THREE.InstancedMesh>(null);
  const strip0Ref = useRef<THREE.InstancedMesh>(null);
  const strip1Ref = useRef<THREE.InstancedMesh>(null);
  const holo0Ref = useRef<THREE.InstancedMesh>(null);
  const holo1Ref = useRef<THREE.InstancedMesh>(null);
  const holo2Ref = useRef<THREE.InstancedMesh>(null);
  const trafficCyanRef = useRef<THREE.InstancedMesh>(null);
  const trafficMagRef = useRef<THREE.InstancedMesh>(null);
  const skyHoloGroupRef = useRef<THREE.Group>(null);
  const weatherRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const apply = (
      mesh: THREE.InstancedMesh | null,
      items: Array<{pos: [number, number, number]; scale: [number, number, number]; rotY: number; tiltZ?: number}>,
    ) => {
      if (!mesh) return;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.pos[0], it.pos[1], it.pos[2]);
        dummy.rotation.set(0, it.rotY, it.tiltZ ?? 0);
        dummy.scale.set(it.scale[0], it.scale[1], it.scale[2]);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.count = items.length;
      mesh.instanceMatrix.needsUpdate = true;
    };

    apply(towerMeshRef.current, city.towers);
    apply(altTowerRef.current, city.altTowers);
    apply(midTierMeshRef.current, city.midTiers);
    apply(crownMeshRef.current, city.crowns);
    apply(trim0Ref.current, city.roofTrims[0]);
    apply(trim1Ref.current, city.roofTrims[1]);
    apply(trim2Ref.current, city.roofTrims[2]);

    if (antennaMeshRef.current) {
      for (let i = 0; i < city.antennas.length; i++) {
        const a = city.antennas[i];
        dummy.position.set(a.pos[0], a.pos[1], a.pos[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(a.r, a.h, a.r);
        dummy.updateMatrix();
        antennaMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      antennaMeshRef.current.count = city.antennas.length;
      antennaMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (beacon0Ref.current && beacon1Ref.current) {
      let c0 = 0;
      let c1 = 0;
      for (let i = 0; i < city.beacons.length; i++) {
        const b = city.beacons[i];
        dummy.position.set(b.pos[0], b.pos[1], b.pos[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(2.0, 2.0, 2.0);
        dummy.updateMatrix();
        if (b.primary) beacon0Ref.current.setMatrixAt(c0++, dummy.matrix);
        else beacon1Ref.current.setMatrixAt(c1++, dummy.matrix);
      }
      beacon0Ref.current.count = c0;
      beacon1Ref.current.count = c1;
      beacon0Ref.current.instanceMatrix.needsUpdate = true;
      beacon1Ref.current.instanceMatrix.needsUpdate = true;
    }

    const applyStrips = (
      mesh: THREE.InstancedMesh | null,
      items: Array<{pos: [number, number, number]; h: number}>,
    ) => {
      if (!mesh) return;
      for (let i = 0; i < items.length; i++) {
        dummy.position.set(items[i].pos[0], items[i].pos[1], items[i].pos[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1.05, items[i].h, 1.05);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.count = items.length;
      mesh.instanceMatrix.needsUpdate = true;
    };

    applyStrips(strip0Ref.current, city.strips[0]);
    applyStrips(strip1Ref.current, city.strips[1]);

    apply(holo0Ref.current, city.holos[0]);
    apply(holo1Ref.current, city.holos[1]);
    apply(holo2Ref.current, city.holos[2]);
  }, [city, dummy]);

  // Lightweight atmospheric weather particles placed strictly outside/below the playable course
  const WEATHER_COUNT = 72;
  const weatherSeeds = useMemo(() => {
    const arr: Array<{x: number; z: number; phase: number; speed: number}> = [];
    const ringR = innerRingStart * 0.72;
    for (let i = 0; i < WEATHER_COUNT; i++) {
      const ang = (i / WEATHER_COUNT) * Math.PI * 2 + (i % 5) * 0.13;
      const rad = ringR + (i % 7) * 65;
      arr.push({
        x: bounds.centerX + Math.cos(ang) * rad,
        z: bounds.centerZ + Math.sin(ang) * rad,
        phase: (i / WEATHER_COUNT) * 320,
        speed: 22 + (i % 6) * 9,
      });
    }
    return arr;
  }, [bounds.centerX, bounds.centerZ, innerRingStart]);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    if (beaconMatRef.current) {
      beaconMatRef.current.opacity = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.8));
    }
    if (skyHoloGroupRef.current) {
      skyHoloGroupRef.current.rotation.y = t * 0.032;
    }

    const tc = trafficCyanRef.current;
    const tm = trafficMagRef.current;
    if (tc && tm && trafficLanes.length > 0 && trafficSeeds.length > 0) {
      let ci = 0;
      let mi = 0;
      for (let i = 0; i < trafficSeeds.length; i++) {
        const sd = trafficSeeds[i];
        const lane = trafficLanes[sd.laneIdx];
        const travel = (((sd.phase + t * sd.speed) % lane.len) - lane.len * 0.5) * sd.dir;
        const sinR = Math.sin(lane.rotY);
        const cosR = Math.cos(lane.rotY);
        const tx = lane.cx + sinR * travel + cosR * sd.offset;
        const tz = lane.cz + cosR * travel - sinR * sd.offset;
        dummy.position.set(tx, lane.y, tz);
        dummy.rotation.set(0, lane.rotY, 0);
        dummy.scale.set(0.95, 0.55, 22);
        dummy.updateMatrix();
        if (sd.dir > 0) tc.setMatrixAt(ci++, dummy.matrix);
        else tm.setMatrixAt(mi++, dummy.matrix);
      }
      tc.count = ci;
      tm.count = mi;
      tc.instanceMatrix.needsUpdate = true;
      tm.instanceMatrix.needsUpdate = true;
    }

    const wm = weatherRef.current;
    if (wm && (particlesMode === 'rain' || particlesMode === 'digital_rain' || particlesMode === 'embers')) {
      const isEmbers = particlesMode === 'embers';
      for (let i = 0; i < WEATHER_COUNT; i++) {
        const sd = weatherSeeds[i];
        const yOff = (sd.phase + t * sd.speed) % 320;
        const y = isEmbers
          ? abyssFloorY + yOff
          : bounds.highestPlayableY + 180 - yOff;
        dummy.position.set(
          sd.x + (isEmbers ? Math.sin(t * 0.8 + i) * 8 : 0),
          y,
          sd.z,
        );
        dummy.rotation.set(0, 0, isEmbers ? t + i : 0);
        if (isEmbers) {
          dummy.scale.set(1.6, 1.6, 1.6);
        } else {
          dummy.scale.set(0.35, particlesMode === 'digital_rain' ? 14.0 : 8.5, 0.35);
        }
        dummy.updateMatrix();
        wm.setMatrixAt(i, dummy.matrix);
      }
      wm.instanceMatrix.needsUpdate = true;
    }
  });

  const showHoloRings =
    Boolean(theme.hologramRings) ||
    cityStyle === 'ultraviolet_haze' ||
    cityStyle === 'hyperion_void' ||
    cityStyle === 'prismatic_apex';
  const showMoon = cityStyle === 'hyperion_void';
  const showSunsetDisc = cityStyle === 'synthwave_sunset' || cityStyle === 'solar_gold';
  const towerTint = cityStyle === 'rose_quartz' ? '#f1f5f9' : cityStyle === 'prismatic_apex' ? '#fffdf5' : '#e2e8f0';
  const weatherColor =
    particlesMode === 'digital_rain'
      ? '#A3FF12'
      : particlesMode === 'embers'
        ? '#FF6D00'
        : primaryNeon;

  return (
    <group>
      {/* Massive Theme-Adaptive Gradient Sky Dome (never approached or clipped) */}
      <mesh
        position={[bounds.centerX, bounds.lowestPlayableY * 0.5 + bounds.highestPlayableY * 0.5, bounds.centerZ]}
        renderOrder={-10}
        frustumCulled={false}
        raycast={NO_RAYCAST}>
        <sphereGeometry args={[skyRadius, 32, 22]} />
        <meshBasicMaterial
          map={skyTexture}
          side={THREE.BackSide}
          fog={false}
          depthWrite={false}
        />
      </mesh>

      {/* Distant Luminous Moon (Hyperion Void) */}
      {showMoon && (
        <group
          position={[
            bounds.centerX - innerRingStart * 0.55,
            bounds.highestPlayableY + 560,
            bounds.centerZ - (innerRingStart + 1650),
          ]}>
          <mesh raycast={NO_RAYCAST}>
            <sphereGeometry args={[180, 20, 16]} />
            <meshBasicMaterial color="#e0e7ff" fog={false} />
          </mesh>
          <mesh rotation={[Math.PI * 0.42, 0.25, 0]} raycast={NO_RAYCAST}>
            <torusGeometry args={[268, 6.2, 8, 48]} />
            <meshBasicMaterial color={primaryNeon} transparent opacity={0.5} fog={false} />
          </mesh>
        </group>
      )}

      {/* Retro Synthwave / Solar Horizon Disc */}
      {showSunsetDisc && (
        <mesh
          position={[
            bounds.centerX,
            bounds.lowestPlayableY - 40,
            bounds.centerZ - (innerRingStart + 1850),
          ]}
          raycast={NO_RAYCAST}>
          <circleGeometry args={[320, 40]} />
          <meshBasicMaterial
            color={cityStyle === 'solar_gold' ? '#fde047' : '#ff7b2e'}
            transparent
            opacity={0.78}
            fog={false}
          />
        </mesh>
      )}

      {/* Massive Floating Hologram / Orbital Station Rings High Above Course */}
      {showHoloRings && (
        <group
          ref={skyHoloGroupRef}
          position={[bounds.centerX, bounds.highestPlayableY + 520, bounds.centerZ]}>
          <mesh rotation={[Math.PI * 0.44, 0.14, 0]} raycast={NO_RAYCAST}>
            <torusGeometry args={[innerRingStart + 420, 4.2, 8, 64]} />
            <meshBasicMaterial
              color={primaryNeon}
              transparent
              opacity={0.34}
              fog={false}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh rotation={[Math.PI * 0.56, -0.22, 0.08]} raycast={NO_RAYCAST}>
            <torusGeometry args={[innerRingStart + 680, 3.2, 8, 64]} />
            <meshBasicMaterial
              color={secondaryNeon}
              transparent
              opacity={0.28}
              fog={false}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 140, 0]} rotation={[Math.PI * 0.5, 0.08, 0]} raycast={NO_RAYCAST}>
            <torusGeometry args={[innerRingStart + 160, 2.8, 6, 48]} />
            <meshBasicMaterial
              color={tertiaryNeon}
              transparent
              opacity={0.26}
              fog={false}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}

      {/* Deep Low Atmospheric Abyss Mist Layers (far below skyline tops) */}
      <mesh
        position={[bounds.centerX, abyssMistTopY, bounds.centerZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NO_RAYCAST}>
        <planeGeometry args={[skyRadius * 1.9, skyRadius * 1.9]} />
        <meshBasicMaterial
          map={mistTex}
          transparent
          opacity={0.24}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh
        position={[bounds.centerX, abyssFloorY, bounds.centerZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NO_RAYCAST}>
        <planeGeometry args={[skyRadius * 2.1, skyRadius * 2.1]} />
        <meshBasicMaterial
          color={theme.fogColor}
          transparent
          opacity={0.86}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Main Tiered Cyberpunk Skyscrapers (strictly non-collidable distant scenery) */}
      <instancedMesh
        ref={towerMeshRef}
        args={[undefined, undefined, Math.max(1, city.towers.length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}
        visible={city.towers.length > 0}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial map={towerFacadeTex} color={towerTint} />
      </instancedMesh>

      {/* Retro Pyramid Towers (Synthwave Sunset) */}
      <instancedMesh
        ref={altTowerRef}
        args={[undefined, undefined, Math.max(1, city.altTowers.length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}
        visible={city.altTowers.length > 0}>
        <coneGeometry args={[0.7, 1, 4]} />
        <meshBasicMaterial map={towerFacadeTex} color="#e9d5ff" />
      </instancedMesh>

      {/* Mid Setback Tiers / Pagoda Eaves */}
      <instancedMesh
        ref={midTierMeshRef}
        args={[undefined, undefined, Math.max(1, city.midTiers.length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}
        visible={city.midTiers.length > 0}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial map={towerFacadeTex} color={towerTint} />
      </instancedMesh>

      {/* Upper Rooftop Crowns */}
      <instancedMesh
        ref={crownMeshRef}
        args={[undefined, undefined, Math.max(1, city.crowns.length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}
        visible={city.crowns.length > 0}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={cityStyle === 'prismatic_apex' ? '#f8fafc' : shiftHex(theme.monolithColor, -0.1)} />
      </instancedMesh>

      {/* Glowing Rooftop Trim Bands */}
      <instancedMesh
        ref={trim0Ref}
        args={[undefined, undefined, Math.max(1, city.roofTrims[0].length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={primaryNeon} toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={trim1Ref}
        args={[undefined, undefined, Math.max(1, city.roofTrims[1].length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={secondaryNeon} toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={trim2Ref}
        args={[undefined, undefined, Math.max(1, city.roofTrims[2].length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={tertiaryNeon} toneMapped={false} />
      </instancedMesh>

      {/* Spire Antennas / Refinery Smokestacks */}
      <instancedMesh
        ref={antennaMeshRef}
        args={[undefined, undefined, Math.max(1, city.antennas.length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}
        visible={city.antennas.length > 0}>
        <cylinderGeometry args={[0.35, 0.85, 1, 6]} />
        <meshBasicMaterial color={shiftHex(theme.monolithColor, 0.22)} />
      </instancedMesh>

      {/* Blinking Rooftop Warning / Refinery Vent Beacons */}
      <instancedMesh
        ref={beacon0Ref}
        args={[undefined, undefined, Math.max(1, city.beacons.length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}>
        <sphereGeometry args={[0.9, 6, 5]} />
        <meshBasicMaterial
          ref={beaconMatRef}
          color={cityStyle === 'crimson_spire' ? '#ff1e42' : primaryNeon}
          transparent
          opacity={0.9}
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh
        ref={beacon1Ref}
        args={[undefined, undefined, Math.max(1, city.beacons.length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}>
        <sphereGeometry args={[0.9, 6, 5]} />
        <meshBasicMaterial color={secondaryNeon} toneMapped={false} />
      </instancedMesh>

      {/* Vertical Neon Edge Light Strips */}
      <instancedMesh
        ref={strip0Ref}
        args={[undefined, undefined, Math.max(1, city.strips[0].length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={primaryNeon} toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={strip1Ref}
        args={[undefined, undefined, Math.max(1, city.strips[1].length)]}
        frustumCulled={false}
        raycast={NO_RAYCAST}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={secondaryNeon} toneMapped={false} />
      </instancedMesh>

      {/* Holographic Billboards / Signs on Tallest Towers */}
      {city.holos[0].length > 0 && (
        <instancedMesh
          ref={holo0Ref}
          args={[undefined, undefined, city.holos[0].length]}
          frustumCulled={false}
          raycast={NO_RAYCAST}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={holoTex0}
            transparent
            opacity={0.8}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
        </instancedMesh>
      )}
      {city.holos[1].length > 0 && (
        <instancedMesh
          ref={holo1Ref}
          args={[undefined, undefined, city.holos[1].length]}
          frustumCulled={false}
          raycast={NO_RAYCAST}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={holoTex1}
            transparent
            opacity={0.76}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
        </instancedMesh>
      )}
      {city.holos[2].length > 0 && (
        <instancedMesh
          ref={holo2Ref}
          args={[undefined, undefined, city.holos[2].length]}
          frustumCulled={false}
          raycast={NO_RAYCAST}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={holoTex2}
            transparent
            opacity={0.76}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
        </instancedMesh>
      )}

      {/* Deep Canyon Elevated Neon Traffic Light Streaks (strictly below playable course!) */}
      {trafficLanes.length > 0 && (
        <>
          <instancedMesh
            ref={trafficCyanRef}
            args={[undefined, undefined, TRAFFIC_COUNT]}
            frustumCulled={false}
            raycast={NO_RAYCAST}>
            <boxGeometry args={[1, 1, 1]} />
            <meshBasicMaterial
              color={primaryNeon}
              transparent
              opacity={0.78}
              depthWrite={false}
              toneMapped={false}
            />
          </instancedMesh>
          <instancedMesh
            ref={trafficMagRef}
            args={[undefined, undefined, TRAFFIC_COUNT]}
            frustumCulled={false}
            raycast={NO_RAYCAST}>
            <boxGeometry args={[1, 1, 1]} />
            <meshBasicMaterial
              color={secondaryNeon}
              transparent
              opacity={0.78}
              depthWrite={false}
              toneMapped={false}
            />
          </instancedMesh>
        </>
      )}

      {/* Lightweight Atmospheric Rain / Digital Rain / Volcanic Embers */}
      {(particlesMode === 'rain' ||
        particlesMode === 'digital_rain' ||
        particlesMode === 'embers') && (
        <instancedMesh
          ref={weatherRef}
          args={[undefined, undefined, WEATHER_COUNT]}
          frustumCulled={false}
          raycast={NO_RAYCAST}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial
            color={weatherColor}
            transparent
            opacity={particlesMode === 'embers' ? 0.85 : 0.36}
            depthWrite={false}
            toneMapped={false}
          />
        </instancedMesh>
      )}
    </group>
  );
});

interface CourseBlockMeshProps {
  block: CourseBlock;
  theme?: CourseColorTheme;
  selected?: boolean;
  isCheckpointActive?: boolean;
  showEnergyRings?: boolean;
  onSelect?: (blockId: string) => void;
  [key: string]: any;
}

/** Visual mesh for a single course block, matching surfGeometry.ts triangles exactly. */
export const CourseBlockMesh = React.memo(function CourseBlockMesh({
  block,
  theme = DEFAULT_COURSE_THEME,
  selected = false,
  isCheckpointActive = false,
  showEnergyRings = true,
  onSelect,
}: CourseBlockMeshProps) {
  const pulseRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Group>(null);
  const edgeMatRef = useRef<any>(null);
  const railOuterMatRef = useRef<any>(null);
  const railOuterMat2Ref = useRef<any>(null);
  const railInnerMatRef = useRef<any>(null);

  const geometry = useMemo(
    () => buildBlockGeometry(block),
    [
      block.type,
      block.scale[0],
      block.scale[1],
      block.scale[2],
      block.curveAngle,
    ],
  );

  const edgesGeo = useMemo(() => new THREE.EdgesGeometry(geometry, 20), [geometry]);

  const finishBorderGeo = useMemo(() => {
    if (block.type !== 'finish') return null;
    const fw = Math.abs(block.scale[0]) * FINISH_HORIZONTAL_SCALE;
    const fd = Math.abs(block.scale[2]) * FINISH_HORIZONTAL_SCALE;
    const box = new THREE.BoxGeometry(fw, FINISH_TRIGGER_HEIGHT, fd);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [block.type, block.scale[0], block.scale[2]]);

  const curvedRails = useMemo(() => {
    if (block.type !== 'curved_ramp') return null;
    const pts = buildCurvedRampNeonRailPoints(block);
    const crestGeo = new THREE.BufferGeometry();
    crestGeo.setAttribute('position', new THREE.BufferAttribute(pts.crest, 3));
    const outerGeo = new THREE.BufferGeometry();
    outerGeo.setAttribute('position', new THREE.BufferAttribute(pts.outer, 3));
    return {crestGeo, outerGeo};
  }, [block.type, block.scale[0], block.scale[1], block.scale[2], block.curveAngle]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      edgesGeo.dispose();
      finishBorderGeo?.dispose();
      curvedRails?.crestGeo.dispose();
      curvedRails?.outerGeo.dispose();
    };
  }, [geometry, edgesGeo, finishBorderGeo, curvedRails]);

  const pieceOverride = block.accentColor;
  const innerNeon = pieceOverride || theme.neonEdge || DEFAULT_INNER_CYAN;
  const outerNeon = pieceOverride
    ? shiftHex(pieceOverride, 0.08)
    : theme.outerNeonEdge || DEFAULT_OUTER_MAGENTA;
  const boostHex = pieceOverride || theme.boostColor || DEFAULT_INNER_CYAN;
  const cpHex = pieceOverride || theme.checkpointColor || DEFAULT_INNER_CYAN;
  const finishHex = pieceOverride || theme.finishColor || DEFAULT_INNER_CYAN;
  const tpHex = pieceOverride || theme.teleporterColor || DEFAULT_OUTER_MAGENTA;
  const startHex = pieceOverride || theme.neonEdge || DEFAULT_INNER_CYAN;
  const isPrismatic = Boolean(theme.prismatic) && !pieceOverride && !selected;

  const isSurfWedge =
    block.type === 'wedge_left' ||
    block.type === 'wedge_right' ||
    block.type === 'wedge_double' ||
    block.type === 'curved_ramp';
  const isForwardArrowRamp = isSurfWedge && block.arrowStyle === 'forward';
  const arrowTint = pieceOverride ? shiftHex(pieceOverride, 0.25) : innerNeon;

  const finishBorderColor = '#39FF14';
  const finishBorderTexture = useMemo(
    () => (block.type === 'finish' ? getFinishBorderTexture(finishBorderColor) : null),
    [block.type],
  );

  const blockTexture = useMemo(() => {
    if (isSurfWedge) {
      return isForwardArrowRamp
        ? getSurfRampTexture(theme.rampSurface, innerNeon, arrowTint, outerNeon)
        : getSurfRampUnmarkedTexture(theme.rampSurface, innerNeon, outerNeon);
    }
    if (block.type === 'start') return getStartPadTexture(theme.rampSurface, startHex);
    if (block.type === 'finish') return getFinishPadTexture(theme.rampSurface, finishHex);
    if (block.type === 'checkpoint') return getGlowSquarePadTexture(cpHex);
    if (block.type === 'teleporter') return getPlatformTexture(tpHex, theme.rampSurface, outerNeon);
    if (block.type === 'boost_pad') return getGlowSquarePadTexture(boostHex);
    return getPlatformTexture(innerNeon, theme.rampSurface, outerNeon);
  }, [
    isSurfWedge,
    isForwardArrowRamp,
    block.type,
    theme.rampSurface,
    innerNeon,
    outerNeon,
    arrowTint,
    startHex,
    finishHex,
    cpHex,
    tpHex,
    boostHex,
  ]);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    if (ringRef.current && (block.type === 'boost_ring' || block.type === 'teleporter')) {
      ringRef.current.rotation.z = t * (block.type === 'boost_ring' ? 1.8 : -1.4);
    }
    if (pulseRef.current) {
      const s = 1 + Math.sin(t * 4) * 0.04;
      pulseRef.current.scale.set(s, s, 1);
    }
    // Shifting rainbow-prismatic neon ramp trims on Level 15 (zero allocations!)
    if (isPrismatic) {
      const h1 = (t * 0.14 + (block.pos[2] * -0.002)) % 1;
      const h2 = (h1 + 0.35) % 1;
      _prismColor.setHSL(h1 < 0 ? h1 + 1 : h1, 0.95, 0.62);
      _prismColor2.setHSL(h2 < 0 ? h2 + 1 : h2, 0.95, 0.62);
      if (edgeMatRef.current) edgeMatRef.current.color.copy(_prismColor);
      if (railInnerMatRef.current) railInnerMatRef.current.color.copy(_prismColor);
      if (railOuterMatRef.current) railOuterMatRef.current.color.copy(_prismColor2);
      if (railOuterMat2Ref.current) railOuterMat2Ref.current.color.copy(_prismColor2);
    }
  });

  const rotX = THREE.MathUtils.degToRad(block.rotX || 0);
  const rotY = THREE.MathUtils.degToRad(block.rotY || 0);
  const rotZ = THREE.MathUtils.degToRad(block.rotZ || 0);

  const handleClick = (e: any) => {
    if (!onSelect) return;
    e.stopPropagation();
    onSelect(block.id);
  };

  if (block.type === 'boost_ring') {
    const rad = Math.max(Math.abs(block.scale[0]), Math.abs(block.scale[1])) * 0.5;
    return (
      <group
        position={block.pos}
        rotation={[rotX, rotY, rotZ, 'YXZ']}
        onClick={handleClick}>
        <group ref={ringRef}>
          <mesh>
            <torusGeometry args={[rad, 0.38, 12, 36]} />
            <meshBasicMaterial color={boostHex} toneMapped={false} />
          </mesh>
          <mesh>
            <torusGeometry args={[rad * 0.88, 0.13, 8, 32]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
          <mesh>
            <torusGeometry args={[rad, 0.72, 10, 32]} />
            <meshBasicMaterial
              color={boostHex}
              transparent
              opacity={0.28}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 0, 0.25]}>
            <torusGeometry args={[rad * 1.07, 0.095, 8, 28]} />
            <meshBasicMaterial
              color={outerNeon}
              transparent
              opacity={0.85}
              toneMapped={false}
            />
          </mesh>
        </group>
        <mesh ref={pulseRef}>
          <circleGeometry args={[rad * 0.82, 24]} />
          <meshBasicMaterial
            color={boostHex}
            transparent
            opacity={selected ? 0.42 : 0.18}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {selected && (
          <mesh>
            <torusGeometry args={[rad + 0.85, 0.12, 8, 24]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        )}
      </group>
    );
  }

  let edgeColor = innerNeon;
  let emissive = shiftHex(innerNeon, -0.7);
  let emissiveIntensity = 0.2;

  if (isSurfWedge) {
    edgeColor = innerNeon;
    emissive = isForwardArrowRamp
      ? shiftHex(arrowTint, -0.58)
      : pieceOverride
        ? shiftHex(pieceOverride, -0.45)
        : shiftHex(outerNeon, -0.78);
    emissiveIntensity = isForwardArrowRamp ? 0.34 : 0.18;
  } else if (block.type === 'start') {
    edgeColor = startHex;
    emissive = shiftHex(startHex, -0.55);
    emissiveIntensity = 0.32;
  } else if (block.type === 'finish') {
    edgeColor = '#ffffff';
    emissive = finishHex;
    emissiveIntensity = 0.9;
  } else if (block.type === 'checkpoint') {
    edgeColor = isCheckpointActive ? '#ffffff' : cpHex;
    emissive = cpHex;
    emissiveIntensity = isCheckpointActive ? 1.1 : 0.72;
  } else if (block.type === 'teleporter') {
    edgeColor = shiftHex(tpHex, 0.28);
    emissive = tpHex;
    emissiveIntensity = 0.85;
  } else if (block.type === 'boost_pad') {
    edgeColor = '#ffffff';
    emissive = boostHex;
    emissiveIntensity = 1.25;
  } else if (pieceOverride) {
    edgeColor = pieceOverride;
    emissive = shiftHex(pieceOverride, -0.4);
    emissiveIntensity = 0.38;
  } else {
    edgeColor = innerNeon;
    emissive = shiftHex(theme.rampSurface, -0.2);
    emissiveIntensity = 0.16;
  }

  const absSx = Math.abs(block.scale[0]);
  const absSy = Math.abs(block.scale[1]);
  const absSz = Math.abs(block.scale[2]);
  const isStraightWedge =
    block.type === 'wedge_double' ||
    block.type === 'wedge_left' ||
    block.type === 'wedge_right';
  const showLaunchArch = showEnergyRings && isStraightWedge && absSz >= 40;

  return (
    <group
      position={block.pos}
      rotation={[rotX, rotY, rotZ, 'YXZ']}
      onClick={handleClick}>
      {/* Sleek dark metallic / carbon-fiber riding surface */}
      <mesh geometry={geometry} receiveShadow castShadow={!isSurfWedge}>
        <meshStandardMaterial
          map={blockTexture}
          color={selected ? '#ffffff' : isSurfWedge ? '#e2e8f0' : '#f1f5f9'}
          emissive={selected ? '#38bdf8' : emissive}
          emissiveIntensity={selected ? 0.58 : emissiveIntensity}
          roughness={isSurfWedge ? 0.24 : 0.32}
          metalness={isSurfWedge ? 0.72 : 0.58}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Crisp neon inner edges & seam lines */}
      <lineSegments geometry={edgesGeo}>
        <lineBasicMaterial
          ref={edgeMatRef}
          color={selected ? '#fde047' : edgeColor}
          linewidth={2}
        />
      </lineSegments>

      {/* Glowing neon rail lines tracing curved ramps smoothly */}
      {curvedRails && (
        <group>
          <lineSegments geometry={curvedRails.crestGeo}>
            <lineBasicMaterial ref={railInnerMatRef} color={innerNeon} linewidth={2} />
          </lineSegments>
          <lineSegments geometry={curvedRails.outerGeo}>
            <lineBasicMaterial ref={railOuterMatRef} color={outerNeon} linewidth={2} />
          </lineSegments>
        </group>
      )}

      {/* Outer & inner glowing neon guide rails on straight wedges */}
      {isStraightWedge && (
        <group>
          {(block.type === 'wedge_double' || block.type === 'wedge_left') && (
            <mesh position={[-absSx * 0.5, -absSy * 0.5 + 0.08, 0]}>
              <boxGeometry args={[0.24, 0.24, absSz]} />
              <meshBasicMaterial ref={railOuterMatRef} color={outerNeon} toneMapped={false} />
            </mesh>
          )}
          {(block.type === 'wedge_double' || block.type === 'wedge_right') && (
            <mesh position={[absSx * 0.5, -absSy * 0.5 + 0.08, 0]}>
              <boxGeometry args={[0.24, 0.24, absSz]} />
              <meshBasicMaterial ref={railOuterMat2Ref} color={outerNeon} toneMapped={false} />
            </mesh>
          )}
          <mesh
            position={[
              block.type === 'wedge_right'
                ? -absSx * 0.5
                : block.type === 'wedge_left'
                  ? absSx * 0.5
                  : 0,
              absSy * 0.5 + 0.04,
              0,
            ]}>
            <boxGeometry args={[0.18, 0.14, absSz]} />
            <meshBasicMaterial ref={railInnerMatRef} color={innerNeon} toneMapped={false} />
          </mesh>
        </group>
      )}

      {/* Optional glowing neon energy arch framing major jump launch ends */}
      {showLaunchArch && (
        <group position={[0, absSy * 0.35, -absSz * 0.5 + 0.6]}>
          <mesh>
            <torusGeometry args={[absSx * 0.56, 0.22, 8, 28, Math.PI]} />
            <meshBasicMaterial color={innerNeon} toneMapped={false} />
          </mesh>
          <mesh>
            <torusGeometry args={[absSx * 0.62, 0.1, 6, 24, Math.PI]} />
            <meshBasicMaterial
              color={outerNeon}
              transparent
              opacity={0.78}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}

      {/* Dual-tone outer side rails on flat walkways & start platforms */}
      {(block.type === 'flat_platform' || block.type === 'start') && (
        <group>
          <mesh position={[-absSx * 0.5, absSy * 0.5 + 0.06, 0]}>
            <boxGeometry args={[0.22, 0.12, absSz]} />
            <meshBasicMaterial ref={railOuterMatRef} color={outerNeon} toneMapped={false} />
          </mesh>
          <mesh position={[absSx * 0.5, absSy * 0.5 + 0.06, 0]}>
            <boxGeometry args={[0.22, 0.12, absSz]} />
            <meshBasicMaterial ref={railOuterMat2Ref} color={outerNeon} toneMapped={false} />
          </mesh>
          {block.type === 'start' && showEnergyRings && (
            <group position={[0, absSy * 0.5, -absSz * 0.5 + 0.8]}>
              <mesh>
                <torusGeometry args={[absSx * 0.46, 0.2, 8, 28, Math.PI]} />
                <meshBasicMaterial color={innerNeon} toneMapped={false} />
              </mesh>
              <mesh>
                <torusGeometry args={[absSx * 0.51, 0.09, 6, 24, Math.PI]} />
                <meshBasicMaterial
                  color={outerNeon}
                  transparent
                  opacity={0.8}
                  toneMapped={false}
                />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* Finish Zone: glowing base pad + neon green transparent 1.5x-height hitbox box */}
      {block.type === 'finish' && (
        <group>
          {(() => {
            const fw = absSx * FINISH_HORIZONTAL_SCALE;
            const fd = absSz * FINISH_HORIZONTAL_SCALE;
            const fh = FINISH_TRIGGER_HEIGHT;
            const cy = absSy * 0.5 + fh * 0.5;
            return (
              <group position={[0, cy, 0]}>
                {/* Neon green transparent hitbox volume matching exact trigger dimensions (1.2x pad × 1.5x player height) */}
                <mesh raycast={NO_RAYCAST}>
                  <boxGeometry args={[fw, fh, fd]} />
                  <meshBasicMaterial
                    color={finishBorderColor}
                    transparent
                    opacity={0.18}
                    blending={THREE.AdditiveBlending}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>

                {/* Subtle translucent top ceiling face marking the exact 1.5x player height win cap */}
                <mesh
                  position={[0, fh * 0.5, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  raycast={NO_RAYCAST}>
                  <planeGeometry args={[fw, fd]} />
                  <meshBasicMaterial
                    color={finishBorderColor}
                    transparent
                    opacity={0.22}
                    blending={THREE.AdditiveBlending}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>

                {/* Neon green scanline curtain walls around all 4 expanded hitbox sides */}
                {finishBorderTexture && (
                  <>
                    <mesh position={[0, 0, -fd * 0.5]} raycast={NO_RAYCAST}>
                      <planeGeometry args={[fw, fh]} />
                      <meshBasicMaterial
                        map={finishBorderTexture}
                        transparent
                        opacity={0.55}
                        blending={THREE.AdditiveBlending}
                        side={THREE.DoubleSide}
                        depthWrite={false}
                        toneMapped={false}
                      />
                    </mesh>
                    <mesh position={[0, 0, fd * 0.5]} rotation={[0, Math.PI, 0]} raycast={NO_RAYCAST}>
                      <planeGeometry args={[fw, fh]} />
                      <meshBasicMaterial
                        map={finishBorderTexture}
                        transparent
                        opacity={0.55}
                        blending={THREE.AdditiveBlending}
                        side={THREE.DoubleSide}
                        depthWrite={false}
                        toneMapped={false}
                      />
                    </mesh>
                    <mesh position={[-fw * 0.5, 0, 0]} rotation={[0, Math.PI * 0.5, 0]} raycast={NO_RAYCAST}>
                      <planeGeometry args={[fd, fh]} />
                      <meshBasicMaterial
                        map={finishBorderTexture}
                        transparent
                        opacity={0.55}
                        blending={THREE.AdditiveBlending}
                        side={THREE.DoubleSide}
                        depthWrite={false}
                        toneMapped={false}
                      />
                    </mesh>
                    <mesh position={[fw * 0.5, 0, 0]} rotation={[0, -Math.PI * 0.5, 0]} raycast={NO_RAYCAST}>
                      <planeGeometry args={[fd, fh]} />
                      <meshBasicMaterial
                        map={finishBorderTexture}
                        transparent
                        opacity={0.55}
                        blending={THREE.AdditiveBlending}
                        side={THREE.DoubleSide}
                        depthWrite={false}
                        toneMapped={false}
                      />
                    </mesh>
                  </>
                )}

                {/* Crisp bright neon green wireframe marking the exact box corners, base & 1.5x height ceiling */}
                {finishBorderGeo && (
                  <lineSegments geometry={finishBorderGeo} raycast={NO_RAYCAST}>
                    <lineBasicMaterial
                      color={finishBorderColor}
                      transparent
                      opacity={0.95}
                      toneMapped={false}
                    />
                  </lineSegments>
                )}
              </group>
            );
          })()}
        </group>
      )}

      {/* Stage Beacon Checkpoint (flush glowing square panel + bright additive neon ring bloom) */}
      {block.type === 'checkpoint' && (
        <group>
          <mesh position={[0, absSy * 0.5 + 5.0, 0]}>
            <cylinderGeometry
              args={[absSx * 0.4, absSx * 0.44, 10, 18, 1, true]}
            />
            <meshBasicMaterial
              color={isCheckpointActive ? '#e0ffff' : cpHex}
              transparent
              opacity={isCheckpointActive ? 0.3 : 0.16}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh
            position={[0, absSy * 0.5 + 0.01, 0]}
            rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[absSx * 0.9, absSz * 0.9]} />
            <meshStandardMaterial
              map={getGlowSquarePadTexture(cpHex)}
              emissive={cpHex}
              emissiveIntensity={isCheckpointActive ? 2.2 : 1.5}
              transparent
              opacity={isCheckpointActive ? 0.96 : 0.85}
              side={THREE.DoubleSide}
              polygonOffset
              polygonOffsetFactor={-1}
              toneMapped={false}
            />
          </mesh>
          {showEnergyRings && (
            <group position={[0, absSy * 0.5, 0]}>
              <mesh>
                <torusGeometry args={[absSx * 0.44, 0.2, 10, 32, Math.PI]} />
                <meshBasicMaterial
                  color={isCheckpointActive ? '#ffffff' : cpHex}
                  toneMapped={false}
                />
              </mesh>
              <mesh>
                <torusGeometry args={[absSx * 0.44, 0.48, 8, 28, Math.PI]} />
                <meshBasicMaterial
                  color={cpHex}
                  transparent
                  opacity={isCheckpointActive ? 0.38 : 0.26}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
              <mesh>
                <torusGeometry args={[absSx * 0.5, 0.095, 6, 24, Math.PI]} />
                <meshBasicMaterial
                  color={outerNeon}
                  transparent
                  opacity={isCheckpointActive ? 0.98 : 0.78}
                  toneMapped={false}
                />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* Teleporter Gate */}
      {block.type === 'teleporter' && (
        <group position={[0, 2.2, 0]} ref={ringRef}>
          <mesh>
            <torusGeometry
              args={[Math.min(absSx, absSz) * 0.38, 0.25, 10, 24]}
            />
            <meshBasicMaterial color={tpHex} toneMapped={false} />
          </mesh>
          <mesh>
            <torusGeometry
              args={[Math.min(absSx, absSz) * 0.3, 0.09, 8, 24]}
            />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
          <mesh>
            <circleGeometry args={[Math.min(absSx, absSz) * 0.34, 20]} />
            <meshBasicMaterial
              color={tpHex}
              transparent
              opacity={0.26}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Glowing Neon Boost Pad with Bright Additive Halo Bloom (flush — zero raised lip!) */}
      {block.type === 'boost_pad' && (
        <group>
          <mesh
            position={[0, absSy * 0.5 + 0.01, 0]}
            rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[absSx * 0.92, absSz * 0.92]} />
            <meshStandardMaterial
              map={getGlowSquarePadTexture(boostHex)}
              emissive={boostHex}
              emissiveIntensity={2.15}
              transparent
              opacity={0.95}
              side={THREE.DoubleSide}
              polygonOffset
              polygonOffsetFactor={-1}
              toneMapped={false}
            />
          </mesh>
          <mesh
            position={[0, absSy * 0.5 + 0.03, 0]}
            rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[absSx * 1.18, absSz * 1.18]} />
            <meshBasicMaterial
              color={boostHex}
              transparent
              opacity={0.3}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
});

// ============================================================================
// TRUE 3D VOLUMETRIC TAPERED TUBE MOTION TRAILS (Zero flat planes or 1px lines!)
// Uses distance-based 3D sampling + Catmull-Rom spline interpolation +
// parallel-transport circular cross-sections for uniform thickness from every angle.
// ============================================================================

const TRAIL_MAX_RAW = 20;
const TRAIL_SPLINE_STEPS = 28;
const TRAIL_RADIAL_CORE = 8;
const TRAIL_RADIAL_HALO = 6;
const TRAIL_SAMPLE_DIST = 0.34; // Consistent 3D distance interval (meters)
const TRAIL_MAX_JUMP_DIST = 14.0; // Clear trail on teleport/respawn/reset
const TRAIL_ACTIVATION_SPEED = 115; // Smoothly fades in on launches, jumps, drops & surf glides

const _trailWorldPos = new THREE.Vector3();

const TRAIL_VERT_SHADER = /* glsl */ `
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TRAIL_FRAG_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  uniform float uIntensity;
  varying float vAlpha;
  void main() {
    float core = smoothstep(0.14, 0.34, vAlpha);
    vec3 col = mix(uColor, uCoreColor, core * 0.4) * uIntensity;
    gl_FragColor = vec4(col, vAlpha);
  }
`;

interface TubeResources {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  positions: Float32Array;
  alphas: Float32Array;
  radialSegs: number;
  cosTable: Float32Array;
  sinTable: Float32Array;
}

function createTubeResources(
  radialSegs: number,
  colorHex: string,
  coreHex: string,
  intensity: number,
): TubeResources {
  const ringCount = TRAIL_SPLINE_STEPS + 1;
  const vertCount = ringCount * (radialSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const alphas = new Float32Array(vertCount);
  const indices: number[] = [];

  for (let i = 0; i < TRAIL_SPLINE_STEPS; i++) {
    const r0 = i * (radialSegs + 1);
    const r1 = (i + 1) * (radialSegs + 1);
    for (let j = 0; j < radialSegs; j++) {
      const a = r0 + j;
      const b = r0 + j + 1;
      const c = r1 + j;
      const d = r1 + j + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const alphaAttr = new THREE.BufferAttribute(alphas, 1);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('aAlpha', alphaAttr);
  geometry.setIndex(indices);
  geometry.setDrawRange(0, 0);

  const cosTable = new Float32Array(radialSegs + 1);
  const sinTable = new Float32Array(radialSegs + 1);
  for (let j = 0; j <= radialSegs; j++) {
    const ang = (j / radialSegs) * Math.PI * 2;
    cosTable[j] = Math.cos(ang);
    sinTable[j] = Math.sin(ang);
  }

  const material = new THREE.ShaderMaterial({
    vertexShader: TRAIL_VERT_SHADER,
    fragmentShader: TRAIL_FRAG_SHADER,
    uniforms: {
      uColor: {value: new THREE.Color(colorHex)},
      uCoreColor: {value: new THREE.Color(coreHex)},
      uIntensity: {value: intensity},
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  return {geometry, material, positions, alphas, radialSegs, cosTable, sinTable};
}

interface TrailSampleBuffer {
  /** Stored newest-first: index 0 = newest, index count-1 = oldest. */
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  age: Float32Array;
  count: number;
  /** Temporary merged control points (live head + stored samples). */
  ctrlX: Float32Array;
  ctrlY: Float32Array;
  ctrlZ: Float32Array;
  ctrlAge: Float32Array;
  /** Pre-allocated smooth Catmull-Rom curve points & tangents. */
  curveX: Float32Array;
  curveY: Float32Array;
  curveZ: Float32Array;
  curveAgeFrac: Float32Array;
  tanX: Float32Array;
  tanY: Float32Array;
  tanZ: Float32Array;
}

function createTrailBuffer(): TrailSampleBuffer {
  const maxCtrl = TRAIL_MAX_RAW + 1;
  const ringCount = TRAIL_SPLINE_STEPS + 1;
  return {
    x: new Float32Array(TRAIL_MAX_RAW),
    y: new Float32Array(TRAIL_MAX_RAW),
    z: new Float32Array(TRAIL_MAX_RAW),
    age: new Float32Array(TRAIL_MAX_RAW),
    count: 0,
    ctrlX: new Float32Array(maxCtrl),
    ctrlY: new Float32Array(maxCtrl),
    ctrlZ: new Float32Array(maxCtrl),
    ctrlAge: new Float32Array(maxCtrl),
    curveX: new Float32Array(ringCount),
    curveY: new Float32Array(ringCount),
    curveZ: new Float32Array(ringCount),
    curveAgeFrac: new Float32Array(ringCount),
    tanX: new Float32Array(ringCount),
    tanY: new Float32Array(ringCount),
    tanZ: new Float32Array(ringCount),
  };
}

function pushTrailSample(
  buf: TrailSampleBuffer,
  px: number,
  py: number,
  pz: number,
  ageSec: number,
) {
  const limit = Math.min(buf.count, TRAIL_MAX_RAW - 1);
  for (let i = limit; i > 0; i--) {
    buf.x[i] = buf.x[i - 1];
    buf.y[i] = buf.y[i - 1];
    buf.z[i] = buf.z[i - 1];
    buf.age[i] = buf.age[i - 1];
  }
  buf.x[0] = px;
  buf.y[0] = py;
  buf.z[0] = pz;
  buf.age[0] = ageSec;
  buf.count = Math.min(TRAIL_MAX_RAW, buf.count + 1);
}

function updateTrailBuffer(
  buf: TrailSampleBuffer,
  hx: number,
  hy: number,
  hz: number,
  dt: number,
  maxAge: number,
  emitNew: boolean,
): number {
  // Age existing control points and prune expired tail samples
  let kept = 0;
  for (let i = 0; i < buf.count; i++) {
    const nextAge = buf.age[i] + dt;
    if (nextAge <= maxAge) {
      buf.age[kept] = nextAge;
      buf.x[kept] = buf.x[i];
      buf.y[kept] = buf.y[i];
      buf.z[kept] = buf.z[i];
      kept++;
    }
  }
  buf.count = kept;

  if (buf.count === 0) {
    if (emitNew) {
      pushTrailSample(buf, hx, hy, hz, 0);
    }
  } else {
    const dx = hx - buf.x[0];
    const dy = hy - buf.y[0];
    const dz = hz - buf.z[0];
    const dist = Math.hypot(dx, dy, dz);

    // Teleport / respawn / reset guard: wipe trail cleanly so no stray streak spans the sky
    if (dist > TRAIL_MAX_JUMP_DIST) {
      buf.count = 0;
      if (emitNew) {
        pushTrailSample(buf, hx, hy, hz, 0);
      }
    } else if (emitNew && dist >= TRAIL_SAMPLE_DIST) {
      // Subdivide rapid vertical launches / steep drops so the 3D spline stays silky with zero gaps
      if (dist > TRAIL_SAMPLE_DIST * 1.8) {
        const subCount = Math.min(4, Math.floor(dist / TRAIL_SAMPLE_DIST));
        const ox = buf.x[0];
        const oy = buf.y[0];
        const oz = buf.z[0];
        const oAge = buf.age[0];
        for (let s = 1; s < subCount; s++) {
          const f = s / subCount;
          pushTrailSample(
            buf,
            ox + dx * f,
            oy + dy * f,
            oz + dz * f,
            oAge * (1 - f),
          );
        }
      }
      pushTrailSample(buf, hx, hy, hz, 0);
    }
  }

  // Merge live head position + stored samples into control array
  let ctrlCount = 0;
  if (emitNew && buf.count > 0) {
    const headDist = Math.hypot(hx - buf.x[0], hy - buf.y[0], hz - buf.z[0]);
    if (headDist > 0.03) {
      buf.ctrlX[0] = hx;
      buf.ctrlY[0] = hy;
      buf.ctrlZ[0] = hz;
      buf.ctrlAge[0] = 0;
      ctrlCount = 1;
    }
  }
  const avail = Math.min(buf.count, TRAIL_MAX_RAW + 1 - ctrlCount);
  for (let i = 0; i < avail; i++) {
    buf.ctrlX[ctrlCount] = buf.x[i];
    buf.ctrlY[ctrlCount] = buf.y[i];
    buf.ctrlZ[ctrlCount] = buf.z[i];
    buf.ctrlAge[ctrlCount] = buf.age[i];
    ctrlCount++;
  }

  if (ctrlCount < 2) return 0;

  // Evaluate smooth 3D Catmull-Rom spline across control points
  const segTotal = ctrlCount - 1;
  for (let k = 0; k <= TRAIL_SPLINE_STEPS; k++) {
    const u = k / TRAIL_SPLINE_STEPS;
    const scaled = u * segTotal;
    const i = Math.min(segTotal - 1, Math.floor(scaled));
    const t = scaled - i;
    const t2 = t * t;
    const t3 = t2 * t;

    const i0 = Math.max(0, i - 1);
    const i1 = i;
    const i2 = Math.min(ctrlCount - 1, i + 1);
    const i3 = Math.min(ctrlCount - 1, i + 2);

    buf.curveX[k] =
      0.5 *
      (2 * buf.ctrlX[i1] +
        (-buf.ctrlX[i0] + buf.ctrlX[i2]) * t +
        (2 * buf.ctrlX[i0] - 5 * buf.ctrlX[i1] + 4 * buf.ctrlX[i2] - buf.ctrlX[i3]) * t2 +
        (-buf.ctrlX[i0] + 3 * buf.ctrlX[i1] - 3 * buf.ctrlX[i2] + buf.ctrlX[i3]) * t3);
    buf.curveY[k] =
      0.5 *
      (2 * buf.ctrlY[i1] +
        (-buf.ctrlY[i0] + buf.ctrlY[i2]) * t +
        (2 * buf.ctrlY[i0] - 5 * buf.ctrlY[i1] + 4 * buf.ctrlY[i2] - buf.ctrlY[i3]) * t2 +
        (-buf.ctrlY[i0] + 3 * buf.ctrlY[i1] - 3 * buf.ctrlY[i2] + buf.ctrlY[i3]) * t3);
    buf.curveZ[k] =
      0.5 *
      (2 * buf.ctrlZ[i1] +
        (-buf.ctrlZ[i0] + buf.ctrlZ[i2]) * t +
        (2 * buf.ctrlZ[i0] - 5 * buf.ctrlZ[i1] + 4 * buf.ctrlZ[i2] - buf.ctrlZ[i3]) * t2 +
        (-buf.ctrlZ[i0] + 3 * buf.ctrlZ[i1] - 3 * buf.ctrlZ[i2] + buf.ctrlZ[i3]) * t3);

    const ageVal = buf.ctrlAge[i1] + (buf.ctrlAge[i2] - buf.ctrlAge[i1]) * t;
    buf.curveAgeFrac[k] = Math.max(0, Math.min(1, ageVal / Math.max(0.05, maxAge)));
  }

  // Compute smooth unit tangents along the 3D curve
  let lastTx = 0;
  let lastTy = 0;
  let lastTz = -1;
  for (let k = 0; k <= TRAIL_SPLINE_STEPS; k++) {
    const pPrev = Math.max(0, k - 1);
    const pNext = Math.min(TRAIL_SPLINE_STEPS, k + 1);
    let tx = buf.curveX[pNext] - buf.curveX[pPrev];
    let ty = buf.curveY[pNext] - buf.curveY[pPrev];
    let tz = buf.curveZ[pNext] - buf.curveZ[pPrev];
    const len = Math.hypot(tx, ty, tz);
    if (len > 1e-5) {
      tx /= len;
      ty /= len;
      tz /= len;
      lastTx = tx;
      lastTy = ty;
      lastTz = tz;
    } else {
      tx = lastTx;
      ty = lastTy;
      tz = lastTz;
    }
    buf.tanX[k] = tx;
    buf.tanY[k] = ty;
    buf.tanZ[k] = tz;
  }

  return ctrlCount;
}

/**
 * Extrudes a true 3D tapered circular tube along the precomputed Catmull-Rom curve
 * using a rotation-minimizing parallel-transport frame (zero twisting or flat angles!).
 */
function writeVolumetricTube(
  buf: TrailSampleBuffer,
  tube: TubeResources,
  baseRadius: number,
  baseOpacity: number,
  speedFactor: number,
) {
  const {positions, alphas, radialSegs, cosTable, sinTable, geometry} = tube;
  let nx = 0;
  let ny = 1;
  let nz = 0;
  let vi = 0;
  let ai = 0;

  for (let k = 0; k <= TRAIL_SPLINE_STEPS; k++) {
    const tx = buf.tanX[k];
    const ty = buf.tanY[k];
    const tz = buf.tanZ[k];

    if (k === 0) {
      // Pick reference axis strictly non-parallel to initial 3D tangent
      const rx = Math.abs(ty) < 0.88 ? 0 : 1;
      const ry = Math.abs(ty) < 0.88 ? 1 : 0;
      const rz = 0;
      // N = normalize(T x ref)
      nx = ty * rz - tz * ry;
      ny = tz * rx - tx * rz;
      nz = tx * ry - ty * rx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
    } else {
      // Parallel-transport previous normal onto plane perpendicular to T[k]
      const dot = nx * tx + ny * ty + nz * tz;
      nx -= tx * dot;
      ny -= ty * dot;
      nz -= tz * dot;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-4) {
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;
      } else {
        const rx = Math.abs(ty) < 0.88 ? 0 : 1;
        const ry = Math.abs(ty) < 0.88 ? 1 : 0;
        nx = -tz * ry;
        ny = tz * rx;
        nz = tx * ry - ty * rx;
        const fb = Math.hypot(nx, ny, nz) || 1;
        nx /= fb;
        ny /= fb;
        nz /= fb;
      }
    }

    // B = T x N
    const bx = ty * nz - tz * ny;
    const by = tz * nx - tx * nz;
    const bz = tx * ny - ty * nx;

    const u = k / TRAIL_SPLINE_STEPS;
    const uTaper = 1 - u;
    const lifeLeft = 1 - buf.curveAgeFrac[k];
    const isTail = k === TRAIL_SPLINE_STEPS;
    const radius = isTail
      ? 0
      : baseRadius * speedFactor * Math.pow(uTaper, 0.72) * (0.28 + 0.72 * lifeLeft);
    const alpha = isTail
      ? 0
      : baseOpacity * speedFactor * Math.pow(uTaper, 1.45) * Math.pow(lifeLeft, 1.15);

    const cx = buf.curveX[k];
    const cy = buf.curveY[k];
    const cz = buf.curveZ[k];

    for (let j = 0; j <= radialSegs; j++) {
      const ca = cosTable[j];
      const sa = sinTable[j];
      const ox = (nx * ca + bx * sa) * radius;
      const oy = (ny * ca + by * sa) * radius;
      const oz = (nz * ca + bz * sa) * radius;
      positions[vi++] = cx + ox;
      positions[vi++] = cy + oy;
      positions[vi++] = cz + oz;
      alphas[ai++] = alpha;
    }
  }

  (geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  (geometry.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
  geometry.setDrawRange(0, TRAIL_SPLINE_STEPS * radialSegs * 6);
}

/**
 * True 3D volumetric motion trails anchored to the player's animated hands & feet.
 * - Red/magenta-crimson left trails + electric blue/cyan right trails
 * - Smooth Catmull-Rom 3D curves sampled by consistent travel distance intervals
 * - Tapered circular cross-section tubes (never flat/paper-thin even moving straight up/down!)
 * - Glowing additive ShaderMaterial (depthWrite: false) fading radius & opacity to 0 at tail
 * - Automatically hidden & cleared in First-Person camera mode
 */
export const RunnerFootTrails = React.memo(function RunnerFootTrails({
  speedRef,
  playerPosRef,
  playerYawRef,
  playerMeshRef,
  anchorsRef,
  visible,
}: {
  speedRef: React.MutableRefObject<number>;
  playerPosRef: React.MutableRefObject<{x: number; y: number; z: number}>;
  playerYawRef: React.MutableRefObject<number>;
  playerMeshRef?: React.MutableRefObject<THREE.Group | null>;
  anchorsRef?: React.MutableRefObject<RunnerTrailAnchors>;
  visible: boolean;
}) {
  const leftFootCoreRef = useRef<THREE.Mesh>(null);
  const leftFootHaloRef = useRef<THREE.Mesh>(null);
  const rightFootCoreRef = useRef<THREE.Mesh>(null);
  const rightFootHaloRef = useRef<THREE.Mesh>(null);
  const leftHandCoreRef = useRef<THREE.Mesh>(null);
  const rightHandCoreRef = useRef<THREE.Mesh>(null);

  const buffers = useMemo(
    () => ({
      leftFoot: createTrailBuffer(),
      rightFoot: createTrailBuffer(),
      leftHand: createTrailBuffer(),
      rightHand: createTrailBuffer(),
    }),
    [],
  );

  const tubes = useMemo(
    () => ({
      leftFootCore: createTubeResources(TRAIL_RADIAL_CORE, '#FF2A70', '#FFD6E6', 0.92),
      leftFootHalo: createTubeResources(TRAIL_RADIAL_HALO, '#FF1E6A', '#FF78B4', 0.58),
      rightFootCore: createTubeResources(TRAIL_RADIAL_CORE, '#00E5FF', '#E6FFFF', 0.92),
      rightFootHalo: createTubeResources(TRAIL_RADIAL_HALO, '#00BFFF', '#75F0FF', 0.58),
      leftHandCore: createTubeResources(TRAIL_RADIAL_CORE, '#FF2A70', '#FFD6E6', 0.82),
      rightHandCore: createTubeResources(TRAIL_RADIAL_CORE, '#00E5FF', '#E6FFFF', 0.82),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      Object.values(tubes).forEach((t) => {
        t.geometry.dispose();
        t.material.dispose();
      });
    };
  }, [tubes]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const lfC = leftFootCoreRef.current;
    const lfH = leftFootHaloRef.current;
    const rfC = rightFootCoreRef.current;
    const rfH = rightFootHaloRef.current;
    const lhC = leftHandCoreRef.current;
    const rhC = rightHandCoreRef.current;
    if (!lfC || !lfH || !rfC || !rfH || !lhC || !rhC) return;

    // Immediately hide & clear trail buffers in First-Person mode or when disabled
    if (!visible) {
      buffers.leftFoot.count = 0;
      buffers.rightFoot.count = 0;
      buffers.leftHand.count = 0;
      buffers.rightHand.count = 0;
      lfC.visible = false;
      lfH.visible = false;
      rfC.visible = false;
      rfH.visible = false;
      lhC.visible = false;
      rhC.visible = false;
      return;
    }

    // Update character world matrices once so hand/foot anchors track exact limb motion same-frame
    if (playerMeshRef?.current) {
      playerMeshRef.current.updateMatrixWorld(true);
    }

    const spd = speedRef.current;
    const speedFactor = Math.max(0, Math.min(1, (spd - TRAIL_ACTIVATION_SPEED) / 360));
    const emitNew = spd > TRAIL_ACTIVATION_SPEED;
    const footMaxAge = 0.36 + Math.min(0.18, spd * 0.00022);
    const handMaxAge = 0.24 + Math.min(0.14, spd * 0.00018);

    const px = playerPosRef.current.x;
    const py = playerPosRef.current.y;
    const pz = playerPosRef.current.z;
    const yaw = playerYawRef.current;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const anchors = anchorsRef?.current;

    const readAnchor = (
      obj: THREE.Object3D | null | undefined,
      fbX: number,
      fbY: number,
      fbZ: number,
    ): [number, number, number] => {
      if (obj) {
        obj.getWorldPosition(_trailWorldPos);
        return [_trailWorldPos.x, _trailWorldPos.y, _trailWorldPos.z];
      }
      return [fbX, fbY, fbZ];
    };

    // 1. Left & Right Foot 3D volumetric trails (core + soft outer halo sheath)
    const [lfx, lfy, lfz] = readAnchor(anchors?.leftFoot, px - rx * 0.14, py + 0.09, pz - rz * 0.14);
    const [rfx, rfy, rfz] = readAnchor(anchors?.rightFoot, px + rx * 0.14, py + 0.09, pz + rz * 0.14);
    const lfCount = updateTrailBuffer(buffers.leftFoot, lfx, lfy, lfz, dt, footMaxAge, emitNew);
    const rfCount = updateTrailBuffer(buffers.rightFoot, rfx, rfy, rfz, dt, footMaxAge, emitNew);

    const visualScale = Math.max(0.18, 0.35 + speedFactor * 0.85);
    const footCoreRadius = 0.072 * visualScale;
    const footHaloRadius = 0.145 * visualScale;

    if (lfCount >= 2 && (emitNew || buffers.leftFoot.count > 0)) {
      writeVolumetricTube(buffers.leftFoot, tubes.leftFootCore, footCoreRadius, 0.32, Math.max(0.35, speedFactor));
      writeVolumetricTube(buffers.leftFoot, tubes.leftFootHalo, footHaloRadius, 0.12, Math.max(0.35, speedFactor));
      lfC.visible = true;
      lfH.visible = true;
    } else {
      lfC.visible = false;
      lfH.visible = false;
    }

    if (rfCount >= 2 && (emitNew || buffers.rightFoot.count > 0)) {
      writeVolumetricTube(buffers.rightFoot, tubes.rightFootCore, footCoreRadius, 0.32, Math.max(0.35, speedFactor));
      writeVolumetricTube(buffers.rightFoot, tubes.rightFootHalo, footHaloRadius, 0.12, Math.max(0.35, speedFactor));
      rfC.visible = true;
      rfH.visible = true;
    } else {
      rfC.visible = false;
      rfH.visible = false;
    }

    // 2. Left & Right Hand 3D volumetric trails (slimmer aerodynamic accent ribbons)
    const [lhx, lhy, lhz] = readAnchor(anchors?.leftHand, px - rx * 0.28, py + 1.05, pz - rz * 0.28);
    const [rhx, rhy, rhz] = readAnchor(anchors?.rightHand, px + rx * 0.28, py + 1.05, pz + rz * 0.28);
    const lhCount = updateTrailBuffer(buffers.leftHand, lhx, lhy, lhz, dt, handMaxAge, emitNew);
    const rhCount = updateTrailBuffer(buffers.rightHand, rhx, rhy, rhz, dt, handMaxAge, emitNew);
    const handCoreRadius = 0.044 * visualScale;

    if (lhCount >= 2 && (emitNew || buffers.leftHand.count > 0)) {
      writeVolumetricTube(buffers.leftHand, tubes.leftHandCore, handCoreRadius, 0.26, Math.max(0.3, speedFactor));
      lhC.visible = true;
    } else {
      lhC.visible = false;
    }

    if (rhCount >= 2 && (emitNew || buffers.rightHand.count > 0)) {
      writeVolumetricTube(buffers.rightHand, tubes.rightHandCore, handCoreRadius, 0.26, Math.max(0.3, speedFactor));
      rhC.visible = true;
    } else {
      rhC.visible = false;
    }
  });

  return (
    <group>
      <mesh
        ref={leftFootCoreRef}
        geometry={tubes.leftFootCore.geometry}
        material={tubes.leftFootCore.material}
        frustumCulled={false}
        visible={false}
      />
      <mesh
        ref={leftFootHaloRef}
        geometry={tubes.leftFootHalo.geometry}
        material={tubes.leftFootHalo.material}
        frustumCulled={false}
        visible={false}
      />
      <mesh
        ref={rightFootCoreRef}
        geometry={tubes.rightFootCore.geometry}
        material={tubes.rightFootCore.material}
        frustumCulled={false}
        visible={false}
      />
      <mesh
        ref={rightFootHaloRef}
        geometry={tubes.rightFootHalo.geometry}
        material={tubes.rightFootHalo.material}
        frustumCulled={false}
        visible={false}
      />
      <mesh
        ref={leftHandCoreRef}
        geometry={tubes.leftHandCore.geometry}
        material={tubes.leftHandCore.material}
        frustumCulled={false}
        visible={false}
      />
      <mesh
        ref={rightHandCoreRef}
        geometry={tubes.rightHandCore.geometry}
        material={tubes.rightHandCore.material}
        frustumCulled={false}
        visible={false}
      />
    </group>
  );
});

/** Translucent sleek glider avatar used for the personal-best Ghost runner. */
export const GhostAvatar = React.forwardRef<
  THREE.Group,
  {opacity: number; visible: boolean}
>(function GhostAvatar({opacity, visible}, ref) {
  return (
    <group ref={ref} visible={visible}>
      <mesh position={[0, 0.92, 0]}>
        <capsuleGeometry args={[0.38, 0.92, 6, 12]} />
        <meshBasicMaterial
          color="#22d3ee"
          transparent
          opacity={opacity}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 1.48, -0.3]}>
        <boxGeometry args={[0.42, 0.16, 0.16]} />
        <meshBasicMaterial
          color="#fde047"
          transparent
          opacity={Math.min(1, opacity + 0.25)}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.62, 20]} />
        <meshBasicMaterial
          color="#22d3ee"
          transparent
          opacity={opacity * 0.9}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
});

/**
 * Dual-tone high-speed peripheral wind-line streaks using two InstancedMeshes
 * with zero allocations inside useFrame.
 */
export const WindStreaks = React.memo(function WindStreaks({
  speedRef,
  playerPosRef,
  playerYawRef,
  color = DEFAULT_INNER_CYAN,
  secondaryColor = DEFAULT_OUTER_MAGENTA,
  visible = true,
}: {
  speedRef: React.MutableRefObject<number>;
  playerPosRef: React.MutableRefObject<{x: number; y: number; z: number}>;
  playerYawRef: React.MutableRefObject<number>;
  color?: string;
  secondaryColor?: string;
  visible?: boolean;
}) {
  const HALF_COUNT = 22;
  const cyanRef = useRef<THREE.InstancedMesh>(null);
  const magRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const seeds = useMemo(() => {
    const arr: Array<{angle: number; radius: number; offset: number; speed: number}> = [];
    const total = HALF_COUNT * 2;
    for (let i = 0; i < total; i++) {
      arr.push({
        angle: (i / total) * Math.PI * 2 + Math.random() * 0.3,
        radius: 4.5 + Math.random() * 9.5,
        offset: Math.random() * 55,
        speed: 0.72 + Math.random() * 0.88,
      });
    }
    return arr;
  }, []);

  useFrame(({clock}) => {
    const mc = cyanRef.current;
    const mm = magRef.current;
    if (!mc || !mm) return;
    const spd = speedRef.current;
    const intensity = visible ? Math.max(0, Math.min(1, (spd - 210) / 560)) : 0;
    const active = intensity > 0.02;
    mc.visible = active;
    mm.visible = active;
    if (!active) return;

    (mc.material as THREE.MeshBasicMaterial).opacity = intensity * 0.58;
    (mm.material as THREE.MeshBasicMaterial).opacity = intensity * 0.5;

    const t = clock.getElapsedTime();
    const px = playerPosRef.current.x;
    const py = playerPosRef.current.y + 1.5;
    const pz = playerPosRef.current.z;
    const yaw = playerYawRef.current;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    for (let i = 0; i < HALF_COUNT * 2; i++) {
      const sd = seeds[i];
      const along = 32 - ((sd.offset + t * (45 + spd * 0.06) * sd.speed) % 44);
      const lx = Math.cos(sd.angle) * sd.radius;
      const ly = Math.sin(sd.angle) * sd.radius * 0.65;
      dummy.position.set(
        px + fwdX * along + rightX * lx,
        py + ly,
        pz + fwdZ * along + rightZ * lx,
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.045, 0.045, 2.2 + intensity * 4.6);
      dummy.updateMatrix();
      if (i % 2 === 0) {
        mc.setMatrixAt(i >> 1, dummy.matrix);
      } else {
        mm.setMatrixAt(i >> 1, dummy.matrix);
      }
    }
    mc.instanceMatrix.needsUpdate = true;
    mm.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={cyanRef} args={[undefined, undefined, HALF_COUNT]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={magRef} args={[undefined, undefined, HALF_COUNT]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={secondaryColor} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </group>
  );
});
