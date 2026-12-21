// tslint:disable
/* eslint-disable */
import * as THREE from 'three';
import type {
  CollisionTri,
  CompiledCourse,
  CourseBlock,
  CourseDefinition,
  TriggerVolume,
} from './types';

// ============================================================================
// PROCEDURAL CANVAS TEXTURES (Theme-aware, cached with bounded LRU size!)
// ============================================================================

const textureCache = new Map<string, THREE.CanvasTexture>();
const MAX_TEXTURE_CACHE = 96;

/** Normalize hex string safely for Canvas styling. */
export function normalizeHex(hex: string | undefined, fallback: string): string {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean : fallback;
}

/** Shifts a #rrggbb color lighter (>0) or darker (<0) by -1..1. */
export function shiftHex(hex: string, amount: number): string {
  const safe = normalizeHex(hex, '#17305c');
  const num = parseInt(safe.slice(1), 16);
  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;
  if (amount >= 0) {
    r = Math.round(r + (255 - r) * amount);
    g = Math.round(g + (255 - g) * amount);
    b = Math.round(b + (255 - b) * amount);
  } else {
    const k = 1 + amount;
    r = Math.round(r * k);
    g = Math.round(g * k);
    b = Math.round(b * k);
  }
  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/** Returns rgba(...) string from a #rrggbb hex string. */
export function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHex(hex, '#22d3ee');
  const num = parseInt(safe.slice(1), 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function makeCanvasTex(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const fullKey = `${key}_${repeatX}_${repeatY}`;
  const existing = textureCache.get(fullKey);
  if (existing) {
    // Refresh LRU order
    textureCache.delete(fullKey);
    textureCache.set(fullKey, existing);
    return existing;
  }

  if (textureCache.size >= MAX_TEXTURE_CACHE) {
    const oldestKey = textureCache.keys().next().value;
    if (oldestKey) {
      const oldTex = textureCache.get(oldestKey);
      oldTex?.dispose();
      textureCache.delete(oldestKey);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(fullKey, tex);
  return tex;
}

/** Draws a crisp lightweight dark metallic carbon-fiber diagonal weave across a canvas. */
function drawCarbonWeave(
  ctx: CanvasRenderingContext2D,
  s: number,
  baseHex: string,
  cellSize = 16,
): void {
  const light = shiftHex(baseHex, 0.14);
  const dark = shiftHex(baseHex, -0.28);
  const sheen = 'rgba(255,255,255,0.045)';
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += cellSize) {
    const rowShift = ((y / cellSize) % 2) * (cellSize * 0.5);
    for (let x = -cellSize; x < s + cellSize; x += cellSize) {
      ctx.fillStyle = light;
      ctx.fillRect(x + rowShift, y, cellSize * 0.5, cellSize * 0.48);
      ctx.fillStyle = sheen;
      ctx.fillRect(x + rowShift, y, cellSize * 0.5, 2);
    }
  }
}

/** Unmarked dark carbon-fiber metallic surf ramp texture (dual-tone magenta #FF2A85 / cyan #00F0FF + subtle speed lines). */
export function getSurfRampUnmarkedTexture(
  surfaceHex = '#111420',
  edgeHex = '#00F0FF',
  outerHex = '#FF2A85',
): THREE.CanvasTexture {
  const surf = normalizeHex(surfaceHex, '#111420');
  const inner = normalizeHex(edgeHex, '#00F0FF');
  const outer = normalizeHex(outerHex, '#FF2A85');
  return makeCanvasTex(
    `surf_ramp_cf_clean_v2_${surf}_${inner}_${outer}`,
    512,
    (ctx, s) => {
      drawCarbonWeave(ctx, s, surf, 16);

      // Wet-reflective dark charcoal/obsidian neon edge bounce
      const grad = ctx.createLinearGradient(0, 0, s, 0);
      grad.addColorStop(0, hexToRgba(outer, 0.34));
      grad.addColorStop(0.18, hexToRgba(surf, 0.24));
      grad.addColorStop(0.5, 'rgba(255,255,255,0.04)');
      grad.addColorStop(0.82, hexToRgba(surf, 0.24));
      grad.addColorStop(1, hexToRgba(inner, 0.34));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      // Subtle glowing directional speed-line decals along ramp surface
      for (let i = 0; i < 42; i++) {
        const x = (i / 42) * s;
        ctx.strokeStyle =
          i % 4 === 0
            ? hexToRgba(inner, 0.14)
            : i % 6 === 0
              ? hexToRgba(outer, 0.1)
              : 'rgba(255,255,255,0.03)';
        ctx.lineWidth = i % 6 === 0 ? 2.8 : 1.2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s);
        ctx.stroke();
      }

      // Crisp inner panel seam lines (electric cyan)
      ctx.strokeStyle = hexToRgba(inner, 0.38);
      ctx.lineWidth = 3;
      const step = s / 4;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * step);
        ctx.lineTo(s, i * step);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, s);
        ctx.stroke();
      }

      // Subtle center guide light strip
      ctx.fillStyle = hexToRgba(inner, 0.32);
      ctx.fillRect(s * 0.5 - 3, 0, 6, s);

      // Inner electric cyan seam rail
      ctx.strokeStyle = inner;
      ctx.lineWidth = 10;
      ctx.strokeRect(24, 5, s - 48, s - 10);

      // Outer hot pink/magenta guide rail strips
      ctx.fillStyle = outer;
      ctx.fillRect(0, 0, 15, s);
      ctx.fillRect(s - 15, 0, 15, s);
    },
    1,
    3,
  );
}

/** Forward-arrow dark carbon-fiber metallic ramp texture (dual-tone neon rails + luminous forward chevrons). */
export function getSurfRampTexture(
  surfaceHex = '#111420',
  edgeHex = '#00F0FF',
  arrowHex?: string,
  outerHex = '#FF2A85',
): THREE.CanvasTexture {
  const surf = normalizeHex(surfaceHex, '#111420');
  const inner = normalizeHex(edgeHex, '#00F0FF');
  const outer = normalizeHex(outerHex, '#FF2A85');
  const arrow = normalizeHex(arrowHex, inner);
  return makeCanvasTex(
    `surf_ramp_cf_fwd_v2_${surf}_${inner}_${arrow}_${outer}`,
    512,
    (ctx, s) => {
      drawCarbonWeave(ctx, s, surf, 16);

      // Wet-reflective dark obsidian deck reflecting dual neon edge bounce
      const grad = ctx.createLinearGradient(0, 0, s, 0);
      grad.addColorStop(0, hexToRgba(outer, 0.38));
      grad.addColorStop(0.2, hexToRgba(surf, 0.22));
      grad.addColorStop(0.5, hexToRgba(arrow, 0.14));
      grad.addColorStop(0.8, hexToRgba(surf, 0.22));
      grad.addColorStop(1, hexToRgba(inner, 0.38));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      // Crisp speed-line streaks
      for (let i = 0; i < 42; i++) {
        const x = (i / 42) * s;
        ctx.strokeStyle = i % 2 === 0 ? hexToRgba(inner, 0.16) : hexToRgba(outer, 0.1);
        ctx.lineWidth = i % 6 === 0 ? 3.2 : 1.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s);
        ctx.stroke();
      }

      // Luminous inner cyan grid seam lines
      ctx.strokeStyle = hexToRgba(inner, 0.44);
      ctx.lineWidth = 3.5;
      const step = s / 4;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * step);
        ctx.lineTo(s, i * step);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, s);
        ctx.stroke();
      }

      // Bright forward-pointing directional chevron decals (pointing toward v=1 / -Z)
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let row = 0; row < 2; row++) {
        const cy = row * (s / 2) + s * 0.25;
        // Soft neon outer glow
        ctx.strokeStyle = hexToRgba(arrow, 0.56);
        ctx.lineWidth = 28;
        ctx.beginPath();
        ctx.moveTo(s * 0.22, cy + 48);
        ctx.lineTo(s * 0.5, cy - 36);
        ctx.lineTo(s * 0.78, cy + 48);
        ctx.stroke();

        // Subtle secondary trailing chevron echo
        ctx.strokeStyle = hexToRgba(outer, 0.34);
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(s * 0.3, cy + 68);
        ctx.lineTo(s * 0.5, cy + 10);
        ctx.lineTo(s * 0.7, cy + 68);
        ctx.stroke();

        // Crisp glowing white core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(s * 0.22, cy + 48);
        ctx.lineTo(s * 0.5, cy - 36);
        ctx.lineTo(s * 0.78, cy + 48);
        ctx.stroke();
      }

      // Dual-tone energized neon rails: cyan inner seam + hot pink/magenta outer guide rail
      ctx.strokeStyle = inner;
      ctx.lineWidth = 11;
      ctx.strokeRect(24, 5, s - 48, s - 10);

      ctx.fillStyle = outer;
      ctx.fillRect(0, 0, 16, s);
      ctx.fillRect(s - 16, 0, 16, s);
    },
    1,
    3,
  );
}

export function getPlatformTexture(
  accentHex = '#00F0FF',
  surfaceHex = '#111420',
  outerHex = '#FF2A85',
): THREE.CanvasTexture {
  const accent = normalizeHex(accentHex, '#00F0FF');
  const base = normalizeHex(surfaceHex, '#111420');
  const outer = normalizeHex(outerHex, '#FF2A85');
  return makeCanvasTex(
    `platform_cf_${base}_${accent}_${outer}`,
    256,
    (ctx, s) => {
      drawCarbonWeave(ctx, s, base, 12);

      // Wet-obsidian radial metallic sheen
      const grad = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.06, s * 0.5, s * 0.5, s * 0.7);
      grad.addColorStop(0, hexToRgba(accent, 0.14));
      grad.addColorStop(1, 'rgba(0,0,0,0.38)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      ctx.strokeStyle = hexToRgba(accent, 0.3);
      ctx.lineWidth = 2;
      const step = s / 4;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * step);
        ctx.lineTo(s, i * step);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, s);
        ctx.stroke();
      }

      // Outer magenta rail frame + inner glowing cyan square seam
      ctx.strokeStyle = outer;
      ctx.lineWidth = 9;
      ctx.strokeRect(4.5, 4.5, s - 9, s - 9);

      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(18, 18, s - 36, s - 36);

      // Luminous inner corner ticks
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      const b = 34;
      ctx.strokeRect(b, b, s - b * 2, s - b * 2);
      ctx.globalAlpha = 1;
    },
    1,
    1,
  );
}

/** Luminous glowing cyan/white square floor panel texture for boost pads & Stage Beacons. */
export function getGlowSquarePadTexture(accentHex = '#00F5FF'): THREE.CanvasTexture {
  const accent = normalizeHex(accentHex, '#00F5FF');
  return makeCanvasTex(
    `glow_sq_pad_${accent}`,
    256,
    (ctx, s) => {
      const grad = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.04, s * 0.5, s * 0.5, s * 0.65);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, accent);
      grad.addColorStop(0.7, hexToRgba(accent, 0.35));
      grad.addColorStop(1, '#091322');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      ctx.strokeStyle = accent;
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, s - 14, s - 14);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(32, 32, s - 64, s - 64);

      // Forward-pointing bright chevron emblem inside square pad
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(s * 0.28, s * 0.6);
      ctx.lineTo(s * 0.5, s * 0.34);
      ctx.lineTo(s * 0.72, s * 0.6);
      ctx.stroke();
    },
    1,
    1,
  );
}

/** Facade motif matching each level's distinct architectural theme. */
export type TowerFacadeStyle =
  | 'standard'
  | 'server'
  | 'artdeco'
  | 'brutalist'
  | 'glass'
  | 'industrial'
  | 'monolith'
  | 'citadel';

/** Distant cyber-city skyscraper facade texture with procedural glowing window grids & theme-matched motifs. */
export function getSkyscraperTexture(
  baseHex = '#100a24',
  primaryHex = '#00F0FF',
  secondaryHex = '#FF2A85',
  windowPalette?: string[],
  facadeStyle: TowerFacadeStyle = 'standard',
): THREE.CanvasTexture {
  const base = normalizeHex(baseHex, '#100a24');
  const c1 = normalizeHex(primaryHex, '#00F0FF');
  const c2 = normalizeHex(secondaryHex, '#FF2A85');
  const pal =
    windowPalette && windowPalette.length > 0
      ? windowPalette.map((w) => normalizeHex(w, c1))
      : [c1, c2, '#FFB703'];
  const palKey = pal.join('_');

  return makeCanvasTex(
    `sky_tower_v4_${facadeStyle}_${base}_${c1}_${c2}_${palKey}`,
    256,
    (ctx, s) => {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, s);
      if (facadeStyle === 'glass') {
        bgGrad.addColorStop(0, shiftHex(base, 0.28));
        bgGrad.addColorStop(0.5, shiftHex(base, 0.06));
        bgGrad.addColorStop(1, shiftHex(base, -0.25));
      } else if (facadeStyle === 'citadel') {
        bgGrad.addColorStop(0, '#f8fafc');
        bgGrad.addColorStop(0.45, '#cbd5e1');
        bgGrad.addColorStop(1, shiftHex(base, -0.15));
      } else if (facadeStyle === 'monolith') {
        bgGrad.addColorStop(0, '#2a2430');
        bgGrad.addColorStop(0.55, '#18141f');
        bgGrad.addColorStop(1, '#0d0912');
      } else {
        bgGrad.addColorStop(0, shiftHex(base, 0.09));
        bgGrad.addColorStop(0.55, shiftHex(base, -0.16));
        bgGrad.addColorStop(1, shiftHex(base, -0.45));
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, s, s);

      let seed = 9001 + facadeStyle.charCodeAt(0) * 131;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      const rows = facadeStyle === 'server' ? 42 : facadeStyle === 'brutalist' ? 22 : 34;
      const cols = facadeStyle === 'server' ? 6 : facadeStyle === 'glass' ? 14 : 10;
      const cellW = s / cols;
      const cellH = s / rows;

      // Architectural ribs / mullions
      ctx.fillStyle =
        facadeStyle === 'artdeco'
          ? hexToRgba(c1, 0.28)
          : facadeStyle === 'citadel'
            ? 'rgba(251, 191, 36, 0.35)'
            : shiftHex(base, facadeStyle === 'glass' ? 0.38 : 0.16);
      for (let c = 0; c < cols; c++) {
        ctx.fillRect(c * cellW, 0, facadeStyle === 'artdeco' ? 4 : 2, s);
      }

      if (facadeStyle === 'server') {
        // Vertical glowing server rack strips + blink LEDs
        for (let c = 0; c < cols; c++) {
          const stripCol = pal[c % pal.length];
          ctx.fillStyle = hexToRgba(stripCol, 0.18);
          ctx.fillRect(c * cellW + 6, 0, cellW - 12, s);
          for (let r = 1; r < rows; r++) {
            if (rnd() < 0.32) continue;
            ctx.fillStyle = hexToRgba(stripCol, 0.48 + rnd() * 0.48);
            ctx.fillRect(c * cellW + 8, r * cellH + 1, cellW - 16, 2.2);
          }
        }
      } else if (facadeStyle === 'monolith') {
        // Minimalist vertical slit lighting
        ctx.fillStyle = hexToRgba(c1, 0.72);
        ctx.fillRect(s * 0.5 - 3, 24, 6, s - 48);
        ctx.fillStyle = hexToRgba(c2, 0.5);
        ctx.fillRect(s * 0.25 - 1.5, 48, 3, s - 96);
        ctx.fillRect(s * 0.75 - 1.5, 48, 3, s - 96);
      } else if (facadeStyle === 'industrial') {
        // Heavy steel horizontal girder bands + sparse glowing vents
        for (let r = 1; r < rows; r++) {
          if (r % 6 === 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(0, r * cellH, s, 6);
            ctx.fillStyle = hexToRgba(pal[0], 0.78);
            ctx.fillRect(8, r * cellH + 1, s - 16, 2.4);
          } else if (rnd() > 0.52) {
            for (let c = 0; c < cols; c++) {
              if (rnd() < 0.5) continue;
              const wc = pal[Math.floor(rnd() * pal.length)];
              ctx.fillStyle = hexToRgba(wc, 0.48 + rnd() * 0.46);
              ctx.fillRect(c * cellW + 4, r * cellH + 2, cellW - 8, 3.2);
            }
          }
        }
      } else if (facadeStyle === 'artdeco') {
        // Vertical chevron/sunburst gilded light lines & warm lit floors
        for (let r = 1; r < rows - 1; r++) {
          const isBand = r % 5 === 0;
          const colHex = pal[Math.floor(rnd() * pal.length)];
          if (isBand) {
            ctx.fillStyle = hexToRgba(c1, 0.85);
            ctx.fillRect(4, r * cellH + 1, s - 8, 3.6);
          } else {
            for (let c = 0; c < cols; c++) {
              if (rnd() < 0.42) continue;
              ctx.fillStyle = hexToRgba(colHex, 0.45 + rnd() * 0.45);
              ctx.fillRect(c * cellW + 4, r * cellH + 2, cellW - 8, 3.6);
            }
          }
        }
        ctx.strokeStyle = hexToRgba(c1, 0.82);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(s * 0.1, 44);
        ctx.lineTo(s * 0.5, 10);
        ctx.lineTo(s * 0.9, 44);
        ctx.stroke();
      } else if (facadeStyle === 'glass') {
        // Reflective glacial curtain-wall diagonal sheen + bright horizontal ribs
        const sheen = ctx.createLinearGradient(0, 0, s, s);
        sheen.addColorStop(0.2, 'rgba(255,255,255,0.22)');
        sheen.addColorStop(0.5, 'rgba(186,230,253,0.06)');
        sheen.addColorStop(0.8, 'rgba(255,255,255,0.18)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, s, s);
        for (let r = 1; r < rows; r++) {
          ctx.fillStyle =
            r % 4 === 0 ? hexToRgba(c1, 0.72) : 'rgba(224,242,254,0.16)';
          ctx.fillRect(0, r * cellH, s, r % 4 === 0 ? 2.5 : 1.5);
        }
      } else if (facadeStyle === 'citadel') {
        // White-gold regal spire facades with crisp golden-cyan filigree
        for (let r = 2; r < rows; r += 3) {
          ctx.fillStyle = r % 6 === 0 ? 'rgba(251, 191, 36, 0.85)' : hexToRgba(c1, 0.6);
          ctx.fillRect(6, r * cellH, s - 12, 3);
        }
        ctx.fillStyle = 'rgba(251, 191, 36, 0.7)';
        ctx.fillRect(s * 0.5 - 3, 0, 6, s);
      } else {
        // Standard & brutalist dense cyberpunk glowing window grids
        for (let r = 1; r < rows - 1; r++) {
          const isSkyLounge = r === 3 || r === 13 || r === 25;
          if (!isSkyLounge && rnd() < (facadeStyle === 'brutalist' ? 0.35 : 0.2)) {
            continue;
          }
          const colHex = pal[Math.floor(rnd() * pal.length)];
          if (isSkyLounge || rnd() > 0.78) {
            ctx.fillStyle = hexToRgba(colHex, isSkyLounge ? 0.92 : 0.65);
            ctx.fillRect(4, r * cellH + 1.5, s - 8, isSkyLounge ? 4.4 : 2.8);
          } else {
            for (let c = 0; c < cols; c++) {
              if (rnd() < 0.36) continue;
              const wCol =
                rnd() > 0.64
                  ? pal[Math.floor(rnd() * pal.length)]
                  : colHex;
              ctx.fillStyle = hexToRgba(wCol, 0.44 + rnd() * 0.52);
              ctx.fillRect(
                c * cellW + 3,
                r * cellH + 1.5,
                cellW - 6,
                facadeStyle === 'brutalist' ? 4.6 : 3.4,
              );
            }
          }
        }
      }

      // Crisp glowing rooftop trim band & vertical neon edge strips
      ctx.fillStyle = hexToRgba(c1, 0.94);
      ctx.fillRect(0, 0, s, 5);
      ctx.fillStyle = hexToRgba(c1, 0.88);
      ctx.fillRect(0, 0, 4, s);
      ctx.fillStyle = hexToRgba(c2, 0.88);
      ctx.fillRect(s - 4, 0, 4, s);
    },
    1,
    1,
  );
}

/**
 * Theme-adaptive gradient sky dome supporting stars, aurora ribbons, dusk glow, and storm clouds.
 */
export function getStarrySkyTexture(
  zenithHex: string,
  horizonHex: string,
  glowHex: string,
  fogHex: string,
  opts?: {starry?: boolean; aurora?: boolean; storm?: boolean},
): THREE.CanvasTexture {
  const z = normalizeHex(zenithHex, '#14092A');
  const h = normalizeHex(horizonHex, '#3B185F');
  const g = normalizeHex(glowHex, '#FF2A85');
  const f = normalizeHex(fogHex, '#23103D');
  const starry = opts?.starry !== false;
  const aurora = Boolean(opts?.aurora);
  const storm = Boolean(opts?.storm);
  return makeCanvasTex(
    `sky_starry_v3_${z}_${h}_${g}_${f}_${starry ? 1 : 0}_${aurora ? 1 : 0}_${storm ? 1 : 0}`,
    512,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0.0, z);
      grad.addColorStop(0.24, shiftHex(z, 0.05));
      grad.addColorStop(0.39, h);
      grad.addColorStop(0.47, shiftHex(h, 0.08));
      grad.addColorStop(0.515, hexToRgba(g, 0.68));
      grad.addColorStop(0.54, h);
      grad.addColorStop(0.68, f);
      grad.addColorStop(1.0, z);
      ctx.fillStyle = z;
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      // Soft horizon glow band
      const hzBand = ctx.createLinearGradient(0, s * 0.44, 0, s * 0.58);
      hzBand.addColorStop(0.0, 'rgba(0,0,0,0)');
      hzBand.addColorStop(0.48, hexToRgba(g, 0.36));
      hzBand.addColorStop(0.56, hexToRgba(g, 0.2));
      hzBand.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = hzBand;
      ctx.fillRect(0, s * 0.44, s, s * 0.14);

      if (storm) {
        // Moody layered storm clouds for Crimson Spire
        for (let i = 0; i < 12; i++) {
          const cx = ((i * 97) % s);
          const cy = s * 0.24 + (i % 4) * 28;
          const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 85 + (i % 3) * 35);
          rg.addColorStop(0, hexToRgba(g, 0.24));
          rg.addColorStop(0.6, hexToRgba(h, 0.18));
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.fillRect(0, 0, s, s);
        }
      } else {
        // Atmospheric nebula wash across upper twilight sky
        const neb = ctx.createRadialGradient(s * 0.32, s * 0.3, s * 0.02, s * 0.32, s * 0.3, s * 0.32);
        neb.addColorStop(0, hexToRgba(g, 0.15));
        neb.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = neb;
        ctx.fillRect(0, 0, s, s);

        const neb2 = ctx.createRadialGradient(s * 0.72, s * 0.22, s * 0.01, s * 0.72, s * 0.22, s * 0.28);
        neb2.addColorStop(0, 'rgba(0, 240, 255, 0.12)');
        neb2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = neb2;
        ctx.fillRect(0, 0, s, s);
      }

      if (aurora) {
        // Shimmering aurora ribbons overhead for Prismatic Apex
        const colors = ['#00F0FF', '#34D399', '#A855F7', '#FF2A85', '#FDE047'];
        for (let b = 0; b < 5; b++) {
          ctx.strokeStyle = hexToRgba(colors[b], 0.28);
          ctx.lineWidth = 22 - b * 2;
          ctx.beginPath();
          const baseY = s * (0.14 + b * 0.048);
          ctx.moveTo(0, baseY);
          for (let x = 0; x <= s; x += 24) {
            ctx.lineTo(x, baseY + Math.sin(x * 0.018 + b * 1.3) * 20);
          }
          ctx.stroke();
        }
      }

      if (starry) {
        let seed = 7731;
        const rnd = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        const starCount = aurora ? 420 : 340;
        for (let i = 0; i < starCount; i++) {
          const sx = rnd() * s;
          const sy = Math.pow(rnd(), 1.15) * (s * 0.46);
          const radius = Math.max(0.4, rnd() * 1.45);
          const alpha = (1 - sy / (s * 0.48)) * (0.35 + rnd() * 0.65);
          const tint =
            i % 7 === 0
              ? `rgba(186, 230, 253, ${alpha})`
              : i % 11 === 0
                ? `rgba(245, 208, 254, ${alpha})`
                : `rgba(255, 255, 255, ${alpha})`;
          ctx.fillStyle = tint;
          ctx.beginPath();
          ctx.arc(sx, sy, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    1,
    1,
  );
}

/** Futuristic abstract holographic billboard texture (scanlines + clean geometric cyber graphics). */
export function getHologramBillboardTexture(
  variant: 0 | 1 | 2,
  primaryHex = '#00F5FF',
  secondaryHex = '#FF1E9C',
): THREE.CanvasTexture {
  const c1 = normalizeHex(primaryHex, '#00F5FF');
  const c2 = normalizeHex(secondaryHex, '#FF1E9C');
  return makeCanvasTex(
    `holo_bb_${variant}_${c1}_${c2}`,
    256,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      // Translucent neon backdrop gradient
      const bg = ctx.createLinearGradient(0, 0, s, s);
      bg.addColorStop(0, hexToRgba(c1, 0.24));
      bg.addColorStop(1, hexToRgba(c2, 0.22));
      ctx.fillStyle = bg;
      ctx.fillRect(4, 24, s - 8, s - 48);

      // Glowing outer tech frame
      ctx.strokeStyle = c1;
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 28, s - 16, s - 56);

      if (variant === 0) {
        // Futuristic concentric portal rings + forward arrow mark
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(s * 0.34, s * 0.5, 42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = c2;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(s * 0.34, s * 0.5, 28, 0, Math.PI * 2);
        ctx.stroke();
        // Horizontal synth bars
        ctx.fillStyle = c1;
        for (let i = 0; i < 4; i++) {
          ctx.fillRect(s * 0.58, s * 0.32 + i * 24, 72 - i * 10, 10);
        }
      } else if (variant === 1) {
        // Abstract speed equalizer waveform
        for (let i = 0; i < 9; i++) {
          const h = 24 + ((i * 37) % 88);
          ctx.fillStyle = i % 2 === 0 ? c1 : c2;
          ctx.fillRect(28 + i * 22, s * 0.5 - h * 0.5, 13, h);
        }
      } else {
        // Stylized twin neon chevrons + synth horizon disc
        ctx.fillStyle = hexToRgba(c2, 0.65);
        ctx.beginPath();
        ctx.arc(s * 0.5, s * 0.5, 48, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let k = -1; k <= 1; k += 2) {
          const ox = s * 0.5 + k * 28;
          ctx.beginPath();
          ctx.moveTo(ox - 16, s * 0.32);
          ctx.lineTo(ox + 10, s * 0.5);
          ctx.lineTo(ox - 16, s * 0.68);
          ctx.stroke();
        }
      }

      // Crisp holographic scanlines
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      for (let y = 24; y < s - 24; y += 6) {
        ctx.fillRect(4, y, s - 8, 2);
      }
    },
    1,
    1,
  );
}

/** Soft radial volumetric mist texture placed near the bottom of the skyline. */
export function getAbyssMistTexture(
  glowHex = '#9e2eff',
  fogHex = '#1b0d42',
): THREE.CanvasTexture {
  const g = normalizeHex(glowHex, '#9e2eff');
  const f = normalizeHex(fogHex, '#1b0d42');
  return makeCanvasTex(
    `abyss_mist_${g}_${f}`,
    256,
    (ctx, s) => {
      const grad = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.04, s * 0.5, s * 0.5, s * 0.5);
      grad.addColorStop(0.0, hexToRgba(g, 0.52));
      grad.addColorStop(0.45, hexToRgba(f, 0.44));
      grad.addColorStop(0.8, hexToRgba(f, 0.14));
      grad.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    },
    1,
    1,
  );
}

/**
 * Builds purely visual glowing neon rail segment positions along a curved_ramp
 * (center crest cyan line + outer left/right magenta rail lines). Zero collider impact!
 */
export function buildCurvedRampNeonRailPoints(block: CourseBlock): {
  crest: Float32Array;
  outer: Float32Array;
} {
  const segments = 20;
  const sx = Math.max(0.01, Math.abs(block.scale[0]));
  const sy = Math.max(0.01, Math.abs(block.scale[1]));
  const sz = Math.max(0.01, Math.abs(block.scale[2]));
  const signX = block.scale[0] < 0 ? -1 : 1;
  const signY = block.scale[1] < 0 ? -1 : 1;
  const signZ = block.scale[2] < 0 ? -1 : 1;
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;

  const sweepDeg = block.curveAngle ?? 38;
  const sweepRad = THREE.MathUtils.degToRad(sweepDeg);
  const arcLen = Math.max(8, sz);
  const radius = Math.abs(sweepRad) > 0.05 ? arcLen / Math.abs(sweepRad) : 999;
  const dir = sweepDeg >= 0 ? -1 : 1;

  const ridge: Array<[number, number, number]> = [];
  const leftEdge: Array<[number, number, number]> = [];
  const rightEdge: Array<[number, number, number]> = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const theta = t * Math.abs(sweepRad);
    let cx = 0;
    let cz = hz - t * arcLen;
    let yaw = 0;
    if (radius < 900) {
      cx = dir * radius * (1 - Math.cos(theta));
      cz = hz - radius * Math.sin(theta);
      yaw = -dir * theta;
    }
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const dropY = -t * sy * 0.25;
    ridge.push([cx * signX, (hy + dropY + 0.06) * signY, cz * signZ]);
    rightEdge.push([(cx + rx * hx) * signX, (-hy + dropY + 0.08) * signY, (cz + rz * hx) * signZ]);
    leftEdge.push([(cx - rx * hx) * signX, (-hy + dropY + 0.08) * signY, (cz - rz * hx) * signZ]);
  }

  const crest: number[] = [];
  const outer: number[] = [];
  for (let i = 0; i < segments; i++) {
    crest.push(...ridge[i], ...ridge[i + 1]);
    outer.push(...leftEdge[i], ...leftEdge[i + 1]);
    outer.push(...rightEdge[i], ...rightEdge[i + 1]);
  }
  return {
    crest: new Float32Array(crest),
    outer: new Float32Array(outer),
  };
}

export function getStartPadTexture(
  surfaceHex = '#0c1f38',
  accentHex = '#38bdf8',
): THREE.CanvasTexture {
  const base = normalizeHex(surfaceHex, '#0c1f38');
  const accent = normalizeHex(accentHex, '#38bdf8');
  return makeCanvasTex(
    `start_pad_${base}_${accent}`,
    256,
    (ctx, s) => {
      ctx.fillStyle = shiftHex(base, -0.12);
      ctx.fillRect(0, 0, s, s);

      ctx.strokeStyle = accent;
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 6, s - 12, s - 12);

      // Forward launch chevrons
      ctx.strokeStyle = shiftHex(accent, 0.35);
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 3; i++) {
        const y = 70 + i * 58;
        ctx.beginPath();
        ctx.moveTo(64, y + 28);
        ctx.lineTo(128, y - 16);
        ctx.lineTo(192, y + 28);
        ctx.stroke();
      }
    },
    1,
    1,
  );
}

export function getFinishPadTexture(
  surfaceHex = '#062c22',
  accentHex = '#10b981',
): THREE.CanvasTexture {
  const base = shiftHex(normalizeHex(surfaceHex, '#062c22'), -0.45);
  const accent = normalizeHex(accentHex, '#10b981');
  return makeCanvasTex(
    `finish_pad_${base}_${accent}`,
    256,
    (ctx, s) => {
      const cells = 8;
      const cell = s / cells;
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? accent : base;
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
      ctx.strokeStyle = shiftHex(accent, 0.5);
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, s - 14, s - 14);
    },
    1,
    1,
  );
}

/**
 * Low-height holographic border curtain texture for the Finish Zone hitbox.
 * Bright at the pad base (bottom), fades gently upward to a crisp hairline at 1.5x player height.
 */
export function getFinishBorderTexture(accentHex = '#00F0FF'): THREE.CanvasTexture {
  const accent = normalizeHex(accentHex, '#00F0FF');
  return makeCanvasTex(
    `finish_border_${accent}`,
    128,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      // Vertical fade from bottom (y=s) upward (y=0)
      const grad = ctx.createLinearGradient(0, s, 0, 0);
      grad.addColorStop(0.0, hexToRgba(accent, 0.72));
      grad.addColorStop(0.28, hexToRgba(accent, 0.3));
      grad.addColorStop(0.85, hexToRgba(accent, 0.08));
      grad.addColorStop(1.0, hexToRgba(accent, 0.32));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      // Subtle horizontal holographic scanlines
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      for (let y = 6; y < s; y += 12) {
        ctx.fillRect(0, y, s, 1.5);
      }

      // Crisp bright base glow strip + hairline top ceiling marker
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.72;
      ctx.fillRect(0, s - 4, s, 4);
      ctx.globalAlpha = 0.48;
      ctx.fillRect(0, 0, s, 2.5);
      ctx.globalAlpha = 1;
    },
    1,
    1,
  );
}

// ============================================================================
// FINISH ZONE TRIGGER DIMENSIONS (Single Source of Truth: Visuals & Physics)
// ============================================================================

/** Horizontal width & depth expansion around the visible Finish pad edges (+20%). */
export const FINISH_HORIZONTAL_SCALE = 1.2;
/** Vertical upward extension above the Finish pad surface (1.5x standardized player height: 1.5 * 1.85m = 2.775m). */
export const FINISH_TRIGGER_HEIGHT = 1.85 * 1.5;

// ============================================================================
// UNIVERSAL SURF SLOPE NORMAL RANGE (contact-normal driven, type-agnostic)
// ============================================================================

/**
 * Universal Surf Surface slope angle range: 25° to 80° relative to flat ground.
 * cos(80°) ≈ 0.1736 (steepest surfable ramp face)
 * cos(25°) ≈ 0.9063 (shallowest surfable ramp face)
 */
export const SURF_MIN_NORMAL_Y = Math.cos(THREE.MathUtils.degToRad(80));
export const SURF_MAX_NORMAL_Y = Math.cos(THREE.MathUtils.degToRad(25));
export const ADHESION_MIN_NORMAL_Y = SURF_MIN_NORMAL_Y;
export const ADHESION_MAX_NORMAL_Y = SURF_MAX_NORMAL_Y;

// ============================================================================
// LOCAL TRIANGLE MESH BUILDERS (Shared by BOTH visuals & physics!)
// ============================================================================

function pushTri(
  out: number[],
  uvs: number[],
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  ua = 0,
  va = 0,
  ub = 1,
  vb = 0,
  uc = 1,
  vc = 1,
) {
  out.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  uvs.push(ua, va, ub, vb, uc, vc);
}

function pushQuad(
  out: number[],
  uvs: number[],
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
  uMax = 1,
  vMax = 1,
) {
  // CCW outward winding
  pushTri(out, uvs, ax, ay, az, bx, by, bz, cx, cy, cz, 0, 0, uMax, 0, uMax, vMax);
  pushTri(out, uvs, ax, ay, az, cx, cy, cz, dx, dy, dz, 0, 0, uMax, vMax, 0, vMax);
}

/**
 * Generates local-space non-indexed vertex positions & UVs for a block.
 * Forward is -Z, Up is +Y, Right is +X.
 */
export function buildBlockLocalData(block: CourseBlock): {
  positions: Float32Array;
  uvs: Float32Array;
  /** Optional exact per-triangle longitudinal flow tangent (length = positions.length). */
  flowDirs: Float32Array;
  /** Per-triangle end-cap flag (1 = longitudinal end-cap, 0 = primary face). */
  endCaps: Uint8Array;
} {
  const pos: number[] = [];
  const uvs: number[] = [];
  const flow: number[] = [];
  const caps: number[] = [];
  // Build canonical positive-extent local geometry so base winding is always outward CCW.
  // Signed / negative / mirrored scales are applied cleanly via transform + normalMatrix.
  const sx = Math.max(0.01, Math.abs(block.scale[0]));
  const sy = Math.max(0.01, Math.abs(block.scale[1]));
  const sz = Math.max(0.01, Math.abs(block.scale[2]));
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;

  if (block.type === 'wedge_double') {
    // Classic CS surf triangular prism running along Z (-hz front to +hz back).
    // Ridge sits at x=0, y=+hy; wings flare to (±hx, -hy).
    // UVs ALWAYS map v=0 at back (+hz) -> v=1 at front (-hz) so chevrons ALWAYS point FORWARD (-Z)!
    // Right surf slope (outward CCW normal: +X, +Y, 0)
    pushQuad(pos, uvs, 0, hy, hz, hx, -hy, hz, hx, -hy, -hz, 0, hy, -hz, 1, 1);
    caps.push(0, 0);
    // Left surf slope (outward CCW normal: -X, +Y, 0; start from +hz wing so v=0 is back & v=1 is front!)
    pushQuad(pos, uvs, -hx, -hy, hz, 0, hy, hz, 0, hy, -hz, -hx, -hy, -hz, 1, 1);
    caps.push(0, 0);
    // Bottom face (outward CCW normal: 0, -1, 0)
    pushQuad(pos, uvs, -hx, -hy, -hz, hx, -hy, -hz, hx, -hy, hz, -hx, -hy, hz, 1, 1);
    caps.push(0, 0);
    // Front cap (-Z) — tagged as end-cap so high-speed launches off steep ramps never snag!
    pushTri(pos, uvs, -hx, -hy, -hz, 0, hy, -hz, hx, -hy, -hz, 0, 0, 0.5, 1, 1, 0);
    caps.push(1);
    // Back cap (+Z)
    pushTri(pos, uvs, hx, -hy, hz, 0, hy, hz, -hx, -hy, hz, 0, 0, 0.5, 1, 1, 0);
    caps.push(1);
  } else if (block.type === 'wedge_right') {
    // Flat vertical back on left (-hx), angled surfable slope facing +X (outward CCW: +X, +Y, 0).
    // UVs: v=0 at back (+hz) -> v=1 at front (-hz) (points strictly forward along -Z!)
    pushQuad(pos, uvs, -hx, hy, hz, hx, -hy, hz, hx, -hy, -hz, -hx, hy, -hz, 1, 1);
    caps.push(0, 0);
    // Vertical back wall (-X)
    pushQuad(pos, uvs, -hx, -hy, hz, -hx, hy, hz, -hx, hy, -hz, -hx, -hy, -hz, 1, 1);
    caps.push(0, 0);
    // Bottom
    pushQuad(pos, uvs, -hx, -hy, -hz, hx, -hy, -hz, hx, -hy, hz, -hx, -hy, hz, 1, 1);
    caps.push(0, 0);
    // End Caps (-Z front, +Z back)
    pushTri(pos, uvs, -hx, -hy, -hz, -hx, hy, -hz, hx, -hy, -hz, 0, 0, 0, 1, 1, 0);
    caps.push(1);
    pushTri(pos, uvs, hx, -hy, hz, -hx, hy, hz, -hx, -hy, hz, 1, 0, 0, 1, 0, 0);
    caps.push(1);
  } else if (block.type === 'wedge_left') {
    // Flat vertical back on right (+hx), angled surfable slope facing -X (outward CCW: -X, +Y, 0).
    // Start from +hz wing so v=0 is back (+hz) & v=1 is front (-hz) -> arrows point strictly FORWARD (-Z)!
    pushQuad(pos, uvs, -hx, -hy, hz, hx, hy, hz, hx, hy, -hz, -hx, -hy, -hz, 1, 1);
    caps.push(0, 0);
    // Vertical back wall (+X)
    pushQuad(pos, uvs, hx, -hy, -hz, hx, hy, -hz, hx, hy, hz, hx, -hy, hz, 1, 1);
    caps.push(0, 0);
    // Bottom
    pushQuad(pos, uvs, -hx, -hy, -hz, hx, -hy, -hz, hx, -hy, hz, -hx, -hy, hz, 1, 1);
    caps.push(0, 0);
    // End Caps (-Z front, +Z back)
    pushTri(pos, uvs, -hx, -hy, -hz, hx, hy, -hz, hx, -hy, -hz, 0, 0, 1, 1, 1, 0);
    caps.push(1);
    pushTri(pos, uvs, hx, -hy, hz, hx, hy, hz, -hx, -hy, hz, 1, 0, 1, 1, 0, 0);
    caps.push(1);
  } else if (block.type === 'curved_ramp') {
    // Smoothly segmented double-sided banked curve sweeping along -Z!
    // Positive curveAngle bends Left (-X), negative bends Right (+X).
    const segments = 20;
    const sweepDeg = block.curveAngle ?? 38;
    const sweepRad = THREE.MathUtils.degToRad(sweepDeg);
    const arcLen = Math.max(8, sz);
    const radius = Math.abs(sweepRad) > 0.05 ? arcLen / Math.abs(sweepRad) : 999;
    const dir = sweepDeg >= 0 ? -1 : 1; // -1 = left (-X), +1 = right (+X)

    const ridge: Array<[number, number, number]> = [];
    const leftEdge: Array<[number, number, number]> = [];
    const rightEdge: Array<[number, number, number]> = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const theta = t * Math.abs(sweepRad);
      let cx: number;
      let cz: number;
      let yaw: number;
      if (radius < 900) {
        cx = dir * radius * (1 - Math.cos(theta));
        cz = hz - radius * Math.sin(theta);
        yaw = -dir * theta;
      } else {
        cx = 0;
        cz = hz - t * arcLen;
        yaw = 0;
      }
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      const dropY = -t * sy * 0.25;
      ridge.push([cx, hy + dropY, cz]);
      rightEdge.push([cx + rx * hx, -hy + dropY, cz + rz * hx]);
      leftEdge.push([cx - rx * hx, -hy + dropY, cz - rz * hx]);
    }

    for (let i = 0; i < segments; i++) {
      const v0 = i / segments;
      const v1 = (i + 1) / segments;
      const r0 = ridge[i];
      const r1 = ridge[i + 1];
      const re0 = rightEdge[i];
      const re1 = rightEdge[i + 1];
      const le0 = leftEdge[i];
      const le1 = leftEdge[i + 1];

      // Exact curve longitudinal tangent vector for this segment (r0 -> r1)
      const fdx = r1[0] - r0[0];
      const fdy = r1[1] - r0[1];
      const fdz = r1[2] - r0[2];
      const pushFlow = () => {
        flow.push(fdx, fdy, fdz);
      };

      // Right slope (outward CCW normal: +X, +Y, 0)
      pushTri(pos, uvs, r0[0], r0[1], r0[2], re0[0], re0[1], re0[2], re1[0], re1[1], re1[2], 0, v0, 1, v0, 1, v1);
      pushFlow();
      caps.push(0);
      pushTri(pos, uvs, r0[0], r0[1], r0[2], re1[0], re1[1], re1[2], r1[0], r1[1], r1[2], 0, v0, 1, v1, 0, v1);
      pushFlow();
      caps.push(0);
      // Left slope (outward CCW normal: -X, +Y, 0)
      pushTri(pos, uvs, r1[0], r1[1], r1[2], le1[0], le1[1], le1[2], le0[0], le0[1], le0[2], 0, v1, 1, v1, 1, v0);
      pushFlow();
      caps.push(0);
      pushTri(pos, uvs, r1[0], r1[1], r1[2], le0[0], le0[1], le0[2], r0[0], r0[1], r0[2], 0, v1, 1, v0, 0, v0);
      pushFlow();
      caps.push(0);
      // Bottom underside
      pushTri(pos, uvs, le1[0], le1[1], le1[2], re1[0], re1[1], re1[2], re0[0], re0[1], re0[2], 0, v1, 1, v1, 1, v0);
      pushFlow();
      caps.push(0);
      pushTri(pos, uvs, le1[0], le1[1], le1[2], re0[0], re0[1], re0[2], le0[0], le0[1], le0[2], 0, v1, 1, v0, 0, v0);
      pushFlow();
      caps.push(0);
    }
    // End caps (push zero sentinel into flowDirs so indices stay 1:1 with positions!)
    const ls = leftEdge[0], rs = rightEdge[0], ts = ridge[0];
    pushTri(pos, uvs, rs[0], rs[1], rs[2], ts[0], ts[1], ts[2], ls[0], ls[1], ls[2]);
    flow.push(0, 0, 0);
    caps.push(1);
    const le = leftEdge[segments], re = rightEdge[segments], te = ridge[segments];
    pushTri(pos, uvs, le[0], le[1], le[2], te[0], te[1], te[2], re[0], re[1], re[2]);
    flow.push(0, 0, 0);
    caps.push(1);
  } else {
    // Solid cuboid for start, finish, flat_platform, checkpoint, teleporter, boost_pad
    // Top (+Y)
    pushQuad(pos, uvs, -hx, hy, hz, hx, hy, hz, hx, hy, -hz, -hx, hy, -hz, 1, 1);
    // Bottom (-Y)
    pushQuad(pos, uvs, -hx, -hy, -hz, hx, -hy, -hz, hx, -hy, hz, -hx, -hy, hz, 1, 1);
    // Front (-Z)
    pushQuad(pos, uvs, hx, -hy, -hz, -hx, -hy, -hz, -hx, hy, -hz, hx, hy, -hz, 1, 1);
    // Back (+Z)
    pushQuad(pos, uvs, -hx, -hy, hz, hx, -hy, hz, hx, hy, hz, -hx, hy, hz, 1, 1);
    // Right (+X)
    pushQuad(pos, uvs, hx, -hy, hz, hx, -hy, -hz, hx, hy, -hz, hx, hy, hz, 1, 1);
    // Left (-X)
    pushQuad(pos, uvs, -hx, -hy, -hz, -hx, -hy, hz, -hx, hy, hz, -hx, hy, -hz, 1, 1);
  }

  return {
    positions: new Float32Array(pos),
    uvs: new Float32Array(uvs),
    flowDirs: new Float32Array(flow),
    endCaps: new Uint8Array(caps),
  };
}

export function buildBlockGeometry(block: CourseBlock): THREE.BufferGeometry {
  const {positions, uvs} = buildBlockLocalData(block);
  const signX = block.scale[0] < 0 ? -1 : 1;
  const signY = block.scale[1] < 0 ? -1 : 1;
  const signZ = block.scale[2] < 0 ? -1 : 1;

  // Apply mirrored scale sign directly while keeping outward CCW triangle winding
  if (signX < 0 || signY < 0 || signZ < 0) {
    const flipWinding = signX * signY * signZ < 0;
    for (let i = 0; i < positions.length; i += 9) {
      positions[i] *= signX;
      positions[i + 1] *= signY;
      positions[i + 2] *= signZ;
      positions[i + 3] *= signX;
      positions[i + 4] *= signY;
      positions[i + 5] *= signZ;
      positions[i + 6] *= signX;
      positions[i + 7] *= signY;
      positions[i + 8] *= signZ;
      if (flipWinding) {
        // Swap vertices B and C (plus UVs) so outward normals and texture flow remain correct
        const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
        positions[i + 3] = positions[i + 6];
        positions[i + 4] = positions[i + 7];
        positions[i + 5] = positions[i + 8];
        positions[i + 6] = bx;
        positions[i + 7] = by;
        positions[i + 8] = bz;
        const uvI = (i / 9) * 6;
        const bu = uvs[uvI + 2], bv = uvs[uvI + 3];
        uvs[uvI + 2] = uvs[uvI + 4];
        uvs[uvI + 3] = uvs[uvI + 5];
        uvs[uvI + 4] = bu;
        uvs[uvI + 5] = bv;
      }
      // Keep directional chevrons pointing forward in world space even when mirrored along Z
      if (signZ < 0) {
        const uvI = (i / 9) * 6;
        uvs[uvI + 1] = 1 - uvs[uvI + 1];
        uvs[uvI + 3] = 1 - uvs[uvI + 3];
        uvs[uvI + 5] = 1 - uvs[uvI + 5];
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// COURSE COMPILER (Transforms local triangles into world CollisionTri[] + Triggers)
// Uses Matrix3 normalMatrix + quaternion rotation so rotated, flipped, and
// negatively scaled/mirrored ramps always produce outward world-space normals!
// ============================================================================

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _quat = new THREE.Quaternion();
const _invQuat = new THREE.Quaternion();
const _posVec = new THREE.Vector3();
const _scaleSignVec = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _normalMat = new THREE.Matrix3();
const _localA = new THREE.Vector3();
const _localB = new THREE.Vector3();
const _localC = new THREE.Vector3();
const _localE1 = new THREE.Vector3();
const _localE2 = new THREE.Vector3();
const _localN = new THREE.Vector3();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _n = new THREE.Vector3();
const _crossN = new THREE.Vector3();
const _fwd = new THREE.Vector3();

export function compileCourse(course: CourseDefinition): CompiledCourse {
  const triangles: CollisionTri[] = [];
  const triggers: TriggerVolume[] = [];
  const checkpoints: CompiledCourse['checkpoints'] = [];
  const teleportersByLink = new Map<string, CourseBlock[]>();

  let spawnPos: [number, number, number] = [0, 14, 0];
  let spawnYaw = 0;

  // Pre-pass: group all teleporters by linkId so one-way entry/exit roles are deterministic
  // even if a custom map places an exit portal before its entry portal.
  course.blocks.forEach((block) => {
    if (block.type === 'teleporter') {
      const link = block.linkId || 'default';
      const arr = teleportersByLink.get(link) ?? [];
      arr.push(block);
      teleportersByLink.set(link, arr);
    }
  });

  const isExitPortal = (block: CourseBlock): boolean => {
    if (block.type !== 'teleporter') return false;
    if (block.portalRole === 'exit') return true;
    if (block.portalRole === 'entry') return false;
    // Backwards compatibility for maps without explicit portalRole:
    // first portal in a link group is entry; all others are exit-only arrival points.
    const link = block.linkId || 'default';
    const group = teleportersByLink.get(link);
    if (!group || group.length < 2) return false;
    const explicitEntry = group.find((b) => b.portalRole === 'entry');
    if (explicitEntry) return block.id !== explicitEntry.id;
    return group[0].id !== block.id;
  };

  course.blocks.forEach((block) => {
    const absSx = Math.max(0.01, Math.abs(block.scale[0]));
    const absSy = Math.max(0.01, Math.abs(block.scale[1]));
    const absSz = Math.max(0.01, Math.abs(block.scale[2]));
    const signX = block.scale[0] < 0 ? -1 : 1;
    const signY = block.scale[1] < 0 ? -1 : 1;
    const signZ = block.scale[2] < 0 ? -1 : 1;

    const rotYRad = THREE.MathUtils.degToRad(block.rotY || 0);
    const rotXRad = THREE.MathUtils.degToRad(block.rotX || 0);
    const rotZRad = THREE.MathUtils.degToRad(block.rotZ || 0);

    _euler.set(rotXRad, rotYRad, rotZRad, 'YXZ');
    _quat.setFromEuler(_euler);
    _posVec.set(block.pos[0], block.pos[1], block.pos[2]);
    _scaleSignVec.set(signX, signY, signZ);
    _mat.compose(_posVec, _quat, _scaleSignVec);
    // Exact inverse-transpose normal matrix handles arbitrary rotations AND negative/mirrored scales!
    _normalMat.getNormalMatrix(_mat);

    _fwd.set(0, 0, -1).applyQuaternion(_quat).normalize();
    if (signZ < 0) _fwd.negate();

    if (block.type === 'start') {
      spawnPos = [
        block.pos[0],
        block.pos[1] + absSy * 0.5 + 0.15,
        block.pos[2],
      ];
      spawnYaw = rotYRad;
    }

    // Forgiving low-profile Finish Zone trigger (single source of truth matching holographic border):
    // 1.2x horizontal pad width/depth, extending strictly 1.5x player height upward above pad surface.
    if (block.type === 'finish') {
      _invQuat.copy(_quat).invert();
      const halfW = absSx * 0.5 * FINISH_HORIZONTAL_SCALE;
      const halfD = absSz * 0.5 * FINISH_HORIZONTAL_SCALE;
      const halfH = FINISH_TRIGGER_HEIGHT * 0.5;
      _posVec.set(0, absSy * 0.5 + halfH, 0).applyQuaternion(_quat);
      triggers.push({
        block,
        type: 'finish',
        center: [
          block.pos[0] + _posVec.x,
          block.pos[1] + _posVec.y,
          block.pos[2] + _posVec.z,
        ],
        radius: Math.hypot(halfW, halfD),
        halfSize: [halfW, halfH, halfD],
        forward: [_fwd.x, _fwd.y, _fwd.z],
        invQuat: [_invQuat.x, _invQuat.y, _invQuat.z, _invQuat.w],
      });
    }

    // Checkpoints use a pure non-blocking pass-through trigger volume so crossing them
    // never causes collision drag, vertical bumps, or velocity resets.
    if (block.type === 'checkpoint') {
      checkpoints.push({
        id: block.id,
        pos: [
          block.pos[0],
          block.pos[1] + absSy * 0.5 + 0.2,
          block.pos[2],
        ],
        yaw: rotYRad,
        order: checkpoints.length + 1,
      });
      triggers.push({
        block,
        type: 'checkpoint',
        center: [block.pos[0], block.pos[1] + absSy * 0.5 + 1.25, block.pos[2]],
        radius: Math.max(absSx, absSz) * 0.55,
        halfSize: [absSx * 0.52, absSy * 0.5 + 1.8, absSz * 0.52],
        forward: [_fwd.x, _fwd.y, _fwd.z],
      });
    }

    if (block.type === 'boost_ring') {
      triggers.push({
        block,
        type: 'boost_ring',
        center: [block.pos[0], block.pos[1], block.pos[2]],
        radius: Math.max(absSx, absSy) * 0.58,
        halfSize: [absSx * 0.6, absSy * 0.6, 3.5],
        forward: [_fwd.x, _fwd.y, _fwd.z],
      });
      return; // Boost rings are pure non-blocking trigger volumes!
    }

    if (block.type === 'boost_pad') {
      triggers.push({
        block,
        type: 'boost_pad',
        center: [block.pos[0], block.pos[1] + 0.85, block.pos[2]],
        radius: Math.max(absSx, absSz) * 0.6,
        halfSize: [absSx * 0.54, 1.8, absSz * 0.54],
        forward: [_fwd.x, _fwd.y, _fwd.z],
      });
      return; // Boost pads are pure non-blocking trigger volumes (no physical step or lip)!
    }

    if (block.type === 'teleporter') {
      // Strictly one-way portals: ONLY entry portals get a teleport trigger volume.
      // Exit portals act purely as visual arrival points and can NEVER teleport backward.
      if (!isExitPortal(block)) {
        triggers.push({
          block,
          type: 'teleporter',
          center: [block.pos[0], block.pos[1] + 1.8, block.pos[2]],
          radius: Math.max(absSx, absSz) * 0.52,
          halfSize: [absSx * 0.5, 2.6, absSz * 0.5],
          forward: [_fwd.x, _fwd.y, _fwd.z],
        });
      }
    }

    // Build exact collision triangles matching visual geometry (canonical positive local coords)
    const {positions, flowDirs, endCaps} = buildBlockLocalData(block);
    const localForwardX = _fwd.x;
    const localForwardY = _fwd.y;
    const localForwardZ = _fwd.z;
    const hasExactFlowDirs = flowDirs.length === (positions.length / 9) * 3;
    for (let i = 0; i < positions.length; i += 9) {
      const triIdxLocal = i / 9;
      const isEndCap = endCaps[triIdxLocal] === 1;
      _localA.set(positions[i], positions[i + 1], positions[i + 2]);
      _localB.set(positions[i + 3], positions[i + 4], positions[i + 5]);
      _localC.set(positions[i + 6], positions[i + 7], positions[i + 8]);

      // Canonical outward local normal (guaranteed outward regardless of mirroring/flipping)
      _localE1.subVectors(_localB, _localA);
      _localE2.subVectors(_localC, _localA);
      _localN.crossVectors(_localE1, _localE2);
      if (_localN.lengthSq() < 1e-12) continue;
      _localN.normalize();

      // Transform vertices into world space (position + rotation + signed scale)
      _vA.copy(_localA).applyMatrix4(_mat);
      _vB.copy(_localB).applyMatrix4(_mat);
      _vC.copy(_localC).applyMatrix4(_mat);

      // Transform outward local normal accurately via normalMatrix (handles rotation + negative scale!)
      _n.copy(_localN).applyMatrix3(_normalMat).normalize();

      // Keep world triangle winding consistent with the outward normal (handles mirrored/neg-scaled blocks)
      _e1.subVectors(_vB, _vA);
      _e2.subVectors(_vC, _vA);
      _crossN.crossVectors(_e1, _e2);
      if (_crossN.lengthSq() < 1e-12) continue;
      if (_crossN.dot(_n) < 0) {
        const tmpX = _vB.x, tmpY = _vB.y, tmpZ = _vB.z;
        _vB.copy(_vC);
        _vC.set(tmpX, tmpY, tmpZ);
        _crossN.negate();
      }
      // Guarantee exact geometric unit normal from final transformed world-space triangle
      _n.copy(_crossN).normalize();

      // Compute exact world-space longitudinal surf tangent along this triangle face!
      let fx = localForwardX;
      let fy = localForwardY;
      let fz = localForwardZ;
      if (hasExactFlowDirs) {
        const fi = triIdxLocal * 3;
        const flx = flowDirs[fi];
        const fly = flowDirs[fi + 1];
        const flz = flowDirs[fi + 2];
        if (flx * flx + fly * fly + flz * flz > 1e-10) {
          // Transform exact curve/segment tangent using signed scale + rotation quaternion
          _localE1
            .set(flx * signX, fly * signY, flz * signZ)
            .applyQuaternion(_quat)
            .normalize();
          fx = _localE1.x;
          fy = _localE1.y;
          fz = _localE1.z;
        }
      } else if (_n.y >= SURF_MIN_NORMAL_Y && _n.y <= SURF_MAX_NORMAL_Y) {
        // For tilted/rotated flat blocks whose slope faces along forward, flow follows steepest descent
        if (Math.abs(localForwardX * _n.x + localForwardZ * _n.z) > 0.72) {
          const gDotN = -_n.y;
          fx = -_n.x * gDotN;
          fy = -1 - _n.y * gDotN;
          fz = -_n.z * gDotN;
        }
      }
      // Project flow strictly onto the triangle plane so it matches the exact local slope
      const fDotN = fx * _n.x + fy * _n.y + fz * _n.z;
      fx -= _n.x * fDotN;
      fy -= _n.y * fDotN;
      fz -= _n.z * fDotN;
      const fLen = Math.hypot(fx, fy, fz);
      if (fLen > 1e-5) {
        fx /= fLen;
        fy /= fLen;
        fz /= fLen;
      } else {
        // Fallback to unit steepest-descent tangent along gravity (0, -1, 0)
        const gDotN = -_n.y;
        fx = -_n.x * gDotN;
        fy = -1 - _n.y * gDotN;
        fz = -_n.z * gDotN;
        const gl = Math.hypot(fx, fy, fz);
        if (gl > 1e-5) {
          fx /= gl;
          fy /= gl;
          fz /= gl;
        } else {
          fx = localForwardX;
          fy = localForwardY;
          fz = localForwardZ;
        }
      }

      const isTrigger =
        (block.type === 'checkpoint' || block.type === 'teleporter') &&
        _n.y < SURF_MIN_NORMAL_Y;
      // Universal Surf Surface Tagging: EVERY solid non-cap face tilted 25°–80° from flat ground
      // (cos(80°) <= normal.y <= cos(25°)) is tagged as a Surf Surface automatically!
      const isSurfSurface =
        !isTrigger &&
        !isEndCap &&
        _n.y >= SURF_MIN_NORMAL_Y &&
        _n.y <= SURF_MAX_NORMAL_Y;

      triangles.push({
        ax: _vA.x,
        ay: _vA.y,
        az: _vA.z,
        bx: _vB.x,
        by: _vB.y,
        bz: _vB.z,
        cx: _vC.x,
        cy: _vC.y,
        cz: _vC.z,
        nx: _n.x,
        ny: _n.y,
        nz: _n.z,
        nax: _n.x,
        nay: _n.y,
        naz: _n.z,
        nbx: _n.x,
        nby: _n.y,
        nbz: _n.z,
        ncx: _n.x,
        ncy: _n.y,
        ncz: _n.z,
        fx,
        fy,
        fz,
        blockId: block.id,
        blockType: block.type,
        // Strictly sanitize arrowStyle to 'forward' | 'none' (no slowdown/reverse ramp types!)
        arrowStyle: block.arrowStyle === 'forward' ? 'forward' : 'none',
        isSurfSurface,
        isEndCap,
        isTrigger,
        minX: Math.min(_vA.x, _vB.x, _vC.x),
        maxX: Math.max(_vA.x, _vB.x, _vC.x),
        minY: Math.min(_vA.y, _vB.y, _vC.y),
        maxY: Math.max(_vA.y, _vB.y, _vC.y),
        minZ: Math.min(_vA.z, _vB.z, _vC.z),
        maxZ: Math.max(_vA.z, _vB.z, _vC.z),
      });
    }
  });

  // Compute smooth vertex normals across shared/adjacent Surf Surface vertices
  // so curved ramps, rotated blocks, and abutting wedge pieces blend seamlessly!
  const vKey = (x: number, y: number, z: number) =>
    `${Math.round(x * 10)}_${Math.round(y * 10)}_${Math.round(z * 10)}`;
  type VEntry = {triIdx: number; vert: 0 | 1 | 2; nx: number; ny: number; nz: number};
  const vertexBuckets = new Map<string, VEntry[]>();

  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    if (!t.isSurfSurface) continue;
    const verts: Array<[number, number, number, 0 | 1 | 2]> = [
      [t.ax, t.ay, t.az, 0],
      [t.bx, t.by, t.bz, 1],
      [t.cx, t.cy, t.cz, 2],
    ];
    for (let k = 0; k < 3; k++) {
      const [vx, vy, vz, vIdx] = verts[k];
      const key = vKey(vx, vy, vz);
      let list = vertexBuckets.get(key);
      if (!list) {
        list = [];
        vertexBuckets.set(key, list);
      }
      list.push({triIdx: i, vert: vIdx, nx: t.nx, ny: t.ny, nz: t.nz});
    }
  }

  for (const list of vertexBuckets.values()) {
    if (list.length < 2) continue;
    for (let a = 0; a < list.length; a++) {
      const ea = list[a];
      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (let b = 0; b < list.length; b++) {
        const eb = list[b];
        // Blend compatible slope faces smoothly across curved/connected seams while keeping
        // opposite faces of sharp double-wedge spines distinct so players never drop off the crest.
        if (ea.nx * eb.nx + ea.ny * eb.ny + ea.nz * eb.nz >= 0.65) {
          sx += eb.nx;
          sy += eb.ny;
          sz += eb.nz;
        }
      }
      const len = Math.hypot(sx, sy, sz);
      if (len < 1e-5) continue;
      sx /= len;
      sy /= len;
      sz /= len;
      const tri = triangles[ea.triIdx];
      if (ea.vert === 0) {
        tri.nax = sx;
        tri.nay = sy;
        tri.naz = sz;
      } else if (ea.vert === 1) {
        tri.nbx = sx;
        tri.nby = sy;
        tri.nbz = sz;
      } else {
        tri.ncx = sx;
        tri.ncy = sy;
        tri.ncz = sz;
      }
    }
  }

  return {
    triangles,
    triggers,
    spawnPos,
    spawnYaw,
    killY: course.killY,
    checkpoints,
    teleportersByLink,
  };
}
