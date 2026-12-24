import type { FighterSpec } from '../data/roster';
import type { AnimatedPoseSample } from '../engine/animator';
import type { ProjectileAnchorKind } from '../engine/frameData';

export type LightingPreset =
  | 'arcade-neutral'
  | 'dramatic-rim'
  | 'cosmic-backlight'
  | 'low-hp-crisis';

export interface StageBackdropOptions {
  silhouetteMode: boolean;
  halftoneMode: boolean;
  lightingPreset: LightingPreset;
  groundY: number;
  baseUnitPx: number;
  showMetricRuler?: boolean;
  isComparisonMat?: boolean;
}

export interface FighterRenderOptions {
  timeSec: number;
  facing: 1 | -1;
  groundX: number;
  groundY: number;
  baseUnitPx: number;
  silhouetteMode: boolean;
  halftoneMode: boolean;
  lightingPreset: LightingPreset;
  showNameplate?: boolean;
  poseOverride?: AnimatedPoseSample;
}

interface Vec2 {
  x: number;
  y: number;
}

interface LightingTheme {
  rimColor: string;
  rimAlpha: number;
  ambientTint: string;
  stageTop: string;
  stageBottom: string;
  matTop: string;
  matBottom: string;
  gridLine: string;
}

const INK_BLACK = '#090B10';
const RIG_HEIGHT_NORM = 1.19;
const UPPER_ARM_LEN_U = 0.138;
const FOREARM_LEN_U = 0.124;
const HAND_MUZZLE_LEN_U = 0.03;

export function computeFighterUnitPx(
  fighter: FighterSpec,
  baseUnitPx: number,
): number {
  return baseUnitPx * RIG_HEIGHT_NORM * fighter.anatomy.scaleRatio;
}

const LIGHTING_THEMES: Record<LightingPreset, LightingTheme> = {
  'arcade-neutral': {
    rimColor: '#FFFFFF',
    rimAlpha: 0.42,
    ambientTint: 'rgba(255, 255, 255, 0.08)',
    stageTop: '#181D2C',
    stageBottom: '#242B3E',
    matTop: '#2D354A',
    matBottom: '#171C28',
    gridLine: 'rgba(182, 199, 235, 0.16)',
  },
  'dramatic-rim': {
    rimColor: '#FFE799',
    rimAlpha: 0.9,
    ambientTint: 'rgba(255, 224, 140, 0.14)',
    stageTop: '#0F121D',
    stageBottom: '#1B2032',
    matTop: '#23293C',
    matBottom: '#10131D',
    gridLine: 'rgba(255, 224, 140, 0.16)',
  },
  'cosmic-backlight': {
    rimColor: '#69F5FF',
    rimAlpha: 0.88,
    ambientTint: 'rgba(105, 245, 255, 0.15)',
    stageTop: '#0C0E22',
    stageBottom: '#1D1838',
    matTop: '#242243',
    matBottom: '#0F0D21',
    gridLine: 'rgba(116, 238, 255, 0.18)',
  },
  'low-hp-crisis': {
    rimColor: '#FF3859',
    rimAlpha: 0.92,
    ambientTint: 'rgba(255, 56, 89, 0.16)',
    stageTop: '#200B14',
    stageBottom: '#2D121E',
    matTop: '#321824',
    matBottom: '#170910',
    gridLine: 'rgba(255, 84, 112, 0.2)',
  },
};

let cachedHalftoneCanvas: HTMLCanvasElement | null = null;
let cachedLightHalftoneCanvas: HTMLCanvasElement | null = null;
let silhouetteOffscreen: HTMLCanvasElement | null = null;
let backdropCacheCanvas: HTMLCanvasElement | null = null;
let backdropCacheKey = '';
let lastRenderedMaxBootSpanU = 0;

export function getLastRenderedMaxBootSpanU(): number {
  return lastRenderedMaxBootSpanU;
}

function getHalftonePattern(
  ctx: CanvasRenderingContext2D,
  variant: 'dark' | 'light' = 'dark',
): CanvasPattern | null {
  if (typeof document === 'undefined') {
    return null;
  }

  if (variant === 'dark' && !cachedHalftoneCanvas) {
    const tile = document.createElement('canvas');
    tile.width = 8;
    tile.height = 8;
    const tctx = tile.getContext('2d');
    if (tctx) {
      tctx.fillStyle = 'rgba(9, 11, 16, 0.28)';
      tctx.beginPath();
      tctx.arc(2, 2, 1.15, 0, Math.PI * 2);
      tctx.arc(6, 6, 1.15, 0, Math.PI * 2);
      tctx.fill();
    }
    cachedHalftoneCanvas = tile;
  }

  if (variant === 'light' && !cachedLightHalftoneCanvas) {
    const tile = document.createElement('canvas');
    tile.width = 12;
    tile.height = 12;
    const tctx = tile.getContext('2d');
    if (tctx) {
      tctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      tctx.beginPath();
      tctx.arc(3, 3, 1.25, 0, Math.PI * 2);
      tctx.arc(9, 9, 1.25, 0, Math.PI * 2);
      tctx.fill();
    }
    cachedLightHalftoneCanvas = tile;
  }

  const source =
    variant === 'dark' ? cachedHalftoneCanvas : cachedLightHalftoneCanvas;
  return source ? ctx.createPattern(source, 'repeat') : null;
}

function getSilhouetteBuffer(
  width: number,
  height: number,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  if (!silhouetteOffscreen) {
    silhouetteOffscreen = document.createElement('canvas');
  }
  if (
    silhouetteOffscreen.width !== width ||
    silhouetteOffscreen.height !== height
  ) {
    silhouetteOffscreen.width = width;
    silhouetteOffscreen.height = height;
  }
  return silhouetteOffscreen;
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function polarStep(origin: Vec2, angleRad: number, length: number): Vec2 {
  return {
    x: origin.x + Math.sin(angleRad) * length,
    y: origin.y + Math.cos(angleRad) * length,
  };
}

function solveTwoBoneIK(
  hip: Vec2,
  ankle: Vec2,
  thighLen: number,
  shinLen: number,
  kneeForwardSign: number,
): Vec2 {
  const dx = ankle.x - hip.x;
  const dy = ankle.y - hip.y;
  const maxReach = (thighLen + shinLen) * 0.992;
  const minReach = Math.abs(thighLen - shinLen) + 2;
  const rawDist = Math.hypot(dx, dy) || 1;
  const dist = Math.min(maxReach, Math.max(minReach, rawDist));

  const baseAngle = Math.atan2(dy, dx);
  const cosAngle =
    (thighLen * thighLen + dist * dist - shinLen * shinLen) /
    (2 * thighLen * dist);
  const clampedCos = Math.max(-1, Math.min(1, cosAngle));
  const bendAngle = Math.acos(clampedCos);
  const finalAngle = baseAngle - kneeForwardSign * bendAngle;

  return {
    x: hip.x + Math.cos(finalAngle) * thighLen,
    y: hip.y + Math.sin(finalAngle) * thighLen,
  };
}

function paintStageBackdropUncached(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: StageBackdropOptions,
): void {
  const {
    silhouetteMode,
    halftoneMode,
    lightingPreset,
    groundY,
    baseUnitPx,
    showMetricRuler = true,
    isComparisonMat = false,
  } = options;

  ctx.save();

  if (silhouetteMode) {
    const paperGrad = ctx.createLinearGradient(0, 0, 0, height);
    paperGrad.addColorStop(0, '#F5F1E6');
    paperGrad.addColorStop(0.75, '#EAE4D3');
    paperGrad.addColorStop(1, '#DCD4BF');
    ctx.fillStyle = paperGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(20, 26, 38, 0.09)';
    ctx.lineWidth = 1;
    const step = 36;
    ctx.beginPath();
    for (let x = 0; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#D5CCB6';
    ctx.fillRect(0, groundY, width, height - groundY);
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(width, groundY);
    ctx.stroke();
  } else {
    const theme = LIGHTING_THEMES[lightingPreset];
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, theme.stageTop);
    skyGrad.addColorStop(1, theme.stageBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, groundY);

    const spot = ctx.createRadialGradient(
      width * 0.5,
      groundY * 0.35,
      20,
      width * 0.5,
      groundY * 0.5,
      width * 0.55,
    );
    spot.addColorStop(0, theme.ambientTint);
    spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, groundY);

    if (halftoneMode) {
      const lightDots = getHalftonePattern(ctx, 'light');
      if (lightDots) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = lightDots;
        ctx.fillRect(0, 0, width, groundY * 0.52);
        ctx.restore();
      }
    }

    const matGrad = ctx.createLinearGradient(0, groundY, 0, height);
    matGrad.addColorStop(0, theme.matTop);
    matGrad.addColorStop(1, theme.matBottom);
    ctx.fillStyle = matGrad;
    ctx.fillRect(0, groundY, width, height - groundY);

    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1.2;
    const centerX = width * 0.5;
    ctx.beginPath();
    for (let i = -7; i <= 7; i += 1) {
      const topX = centerX + i * 58;
      const bottomX = centerX + i * 116;
      ctx.moveTo(topX, groundY);
      ctx.lineTo(bottomX, height);
    }
    for (let row = 1; row <= 3; row += 1) {
      const y = groundY + Math.pow(row / 3.4, 1.35) * (height - groundY);
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(width, groundY);
    ctx.stroke();
  }

  if (showMetricRuler) {
    const pxPerMeter = baseUnitPx / 1.85;
    const meterMarks = [0.5, 1.0, 1.5, 1.85, 2.0];
    ctx.save();
    ctx.font = '700 11px Consolas, "Segoe UI", monospace';
    ctx.textBaseline = 'bottom';

    for (const meters of meterMarks) {
      const y = groundY - meters * pxPerMeter;
      if (y < 14) continue;
      const isBaseline = Math.abs(meters - 1.85) < 0.01;
      ctx.strokeStyle = silhouetteMode
        ? isBaseline
          ? 'rgba(9, 11, 16, 0.38)'
          : 'rgba(9, 11, 16, 0.16)'
        : isBaseline
          ? 'rgba(255, 212, 59, 0.38)'
          : 'rgba(195, 210, 240, 0.14)';
      ctx.lineWidth = isBaseline ? 1.5 : 1;
      ctx.setLineDash(isBaseline ? [8, 5] : [4, 6]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = silhouetteMode
        ? 'rgba(9, 11, 16, 0.68)'
        : isBaseline
          ? '#FFD43B'
          : 'rgba(205, 218, 245, 0.58)';
      const label = isBaseline ? '1.85m BASELINE' : `${meters.toFixed(1)}m`;
      ctx.fillText(label, 12, y - 3);
    }
    ctx.restore();
  }

  if (isComparisonMat) {
    const midX = width * 0.5;
    ctx.save();
    ctx.strokeStyle = silhouetteMode
      ? 'rgba(9, 11, 16, 0.32)'
      : 'rgba(255, 212, 59, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(midX, 18);
    ctx.lineTo(midX, height - 10);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export function renderStageBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: StageBackdropOptions,
): void {
  if (typeof document === 'undefined') {
    paintStageBackdropUncached(ctx, width, height, options);
    return;
  }

  const transform = ctx.getTransform();
  const dpr = Math.max(1, Math.round(transform.a * 100) / 100);
  const pixelW = Math.round(width * dpr);
  const pixelH = Math.round(height * dpr);
  const key = [
    pixelW,
    pixelH,
    options.silhouetteMode ? 1 : 0,
    options.halftoneMode ? 1 : 0,
    options.lightingPreset,
    options.groundY,
    Math.round(options.baseUnitPx),
    options.showMetricRuler !== false ? 1 : 0,
    options.isComparisonMat ? 1 : 0,
  ].join('|');

  if (!backdropCacheCanvas) {
    backdropCacheCanvas = document.createElement('canvas');
  }

  if (
    backdropCacheKey !== key ||
    backdropCacheCanvas.width !== pixelW ||
    backdropCacheCanvas.height !== pixelH
  ) {
    backdropCacheCanvas.width = pixelW;
    backdropCacheCanvas.height = pixelH;
    const bctx = backdropCacheCanvas.getContext('2d');
    if (bctx) {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintStageBackdropUncached(bctx, width, height, options);
      backdropCacheKey = key;
    }
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(backdropCacheCanvas, 0, 0);
  ctx.restore();
}

type LimbAnatomyKind = 'upper-arm' | 'forearm' | 'thigh' | 'calf';

interface AnatomicalLimbParams {
  p0: Vec2;
  p1: Vec2;
  r0: number;
  r1: number;
  kind: LimbAnatomyKind;
  baseColor: string;
  shadowColor: string;
  highlightColor: string;
  rimColor: string;
  rimAlpha: number;
  isMetallic?: boolean;
  isFlameBody?: boolean;
  halftonePattern: CanvasPattern | null;
  inkWidth: number;
  openStartCap?: boolean;
}

function drawAnatomicalLimb(
  ctx: CanvasRenderingContext2D,
  params: AnatomicalLimbParams,
): void {
  const {
    p0,
    p1,
    r0,
    r1,
    kind,
    baseColor,
    shadowColor,
    highlightColor,
    rimColor,
    rimAlpha,
    isMetallic = false,
    isFlameBody = false,
    halftonePattern,
    inkWidth,
    openStartCap = false,
  } = params;

  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  let frontPeakT = 0.48;
  let frontSwell = 1.14;
  let backPeakT = 0.42;
  let backSwell = 1.1;

  if (kind === 'upper-arm') {
    frontPeakT = 0.52;
    frontSwell = 1.13;
    backPeakT = 0.36;
    backSwell = 1.09;
  } else if (kind === 'forearm') {
    frontPeakT = 0.28;
    frontSwell = 1.14;
    backPeakT = 0.32;
    backSwell = 1.08;
  } else if (kind === 'thigh') {
    frontPeakT = 0.44;
    frontSwell = 1.2;
    backPeakT = 0.48;
    backSwell = 1.14;
  } else if (kind === 'calf') {
    frontPeakT = 0.38;
    frontSwell = 1.03;
    backPeakT = 0.32;
    backSwell = 1.3;
  }

  const rAvg = (r0 + r1) * 0.5;
  const fCtrl = {
    x: p0.x + dx * frontPeakT + nx * (rAvg * frontSwell),
    y: p0.y + dy * frontPeakT + ny * (rAvg * frontSwell),
  };
  const bCtrl = {
    x: p0.x + dx * backPeakT - nx * (rAvg * backSwell),
    y: p0.y + dy * backPeakT - ny * (rAvg * backSwell),
  };

  const traceFullVolume = () => {
    ctx.beginPath();
    ctx.moveTo(p0.x + nx * r0, p0.y + ny * r0);
    ctx.quadraticCurveTo(fCtrl.x, fCtrl.y, p1.x + nx * r1, p1.y + ny * r1);
    ctx.quadraticCurveTo(
      p1.x + ux * (r1 * 0.38),
      p1.y + uy * (r1 * 0.38),
      p1.x - nx * r1,
      p1.y - ny * r1,
    );
    ctx.quadraticCurveTo(bCtrl.x, bCtrl.y, p0.x - nx * r0, p0.y - ny * r0);
    ctx.quadraticCurveTo(
      p0.x - ux * (r0 * 0.38),
      p0.y - uy * (r0 * 0.38),
      p0.x + nx * r0,
      p0.y + ny * r0,
    );
    ctx.closePath();
  };

  const cylGrad = ctx.createLinearGradient(
    p0.x - nx * r0 * 1.1,
    p0.y - ny * r0 * 1.1,
    p0.x + nx * r0 * 1.1,
    p0.y + ny * r0 * 1.1,
  );
  if (isFlameBody) {
    cylGrad.addColorStop(0, '#B51F06');
    cylGrad.addColorStop(0.35, '#FF5417');
    cylGrad.addColorStop(0.75, '#FFA52C');
    cylGrad.addColorStop(1, '#FFF4B8');
  } else if (isMetallic) {
    cylGrad.addColorStop(0, shadowColor);
    cylGrad.addColorStop(0.32, baseColor);
    cylGrad.addColorStop(0.58, highlightColor);
    cylGrad.addColorStop(0.8, baseColor);
    cylGrad.addColorStop(1, highlightColor);
  } else {
    cylGrad.addColorStop(0, shadowColor);
    cylGrad.addColorStop(0.42, baseColor);
    cylGrad.addColorStop(0.84, baseColor);
    cylGrad.addColorStop(1, highlightColor);
  }

  traceFullVolume();
  ctx.fillStyle = cylGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(p0.x - nx * (r0 * 0.16), p0.y - ny * (r0 * 0.16));
  ctx.quadraticCurveTo(
    p0.x + dx * backPeakT - nx * (rAvg * 0.2),
    p0.y + dy * backPeakT - ny * (rAvg * 0.2),
    p1.x - nx * (r1 * 0.16),
    p1.y - ny * (r1 * 0.16),
  );
  ctx.lineTo(p1.x - nx * (r1 * 0.96), p1.y - ny * (r1 * 0.96));
  ctx.quadraticCurveTo(
    bCtrl.x,
    bCtrl.y,
    p0.x - nx * (r0 * 0.96),
    p0.y - ny * (r0 * 0.96),
  );
  ctx.closePath();
  ctx.fillStyle = isFlameBody ? '#C92508' : shadowColor;
  ctx.fill();

  if (halftonePattern) {
    ctx.fillStyle = halftonePattern;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(p0.x + nx * (r0 * 0.62), p0.y + ny * (r0 * 0.62));
  ctx.quadraticCurveTo(
    p0.x + dx * frontPeakT + nx * (rAvg * frontSwell * 0.66),
    p0.y + dy * frontPeakT + ny * (rAvg * frontSwell * 0.66),
    p1.x + nx * (r1 * 0.6),
    p1.y + ny * (r1 * 0.6),
  );
  ctx.lineTo(p1.x + nx * (r1 * 0.94), p1.y + ny * (r1 * 0.94));
  ctx.quadraticCurveTo(
    fCtrl.x,
    fCtrl.y,
    p0.x + nx * (r0 * 0.94),
    p0.y + ny * (r0 * 0.94),
  );
  ctx.closePath();
  ctx.fillStyle = isFlameBody
    ? '#FFF6C4'
    : rimAlpha > 0.62
      ? rimColor
      : highlightColor;
  ctx.fill();

  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = inkWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (openStartCap) {
    ctx.beginPath();
    ctx.moveTo(p0.x + nx * r0, p0.y + ny * r0);
    ctx.quadraticCurveTo(fCtrl.x, fCtrl.y, p1.x + nx * r1, p1.y + ny * r1);
    ctx.moveTo(p1.x - nx * r1, p1.y - ny * r1);
    ctx.quadraticCurveTo(bCtrl.x, bCtrl.y, p0.x - nx * r0, p0.y - ny * r0);
    ctx.stroke();
  } else {
    traceFullVolume();
    ctx.stroke();
  }

  // Muscle striation or classic Marvel Human Torch flame-contour dashes
  ctx.lineWidth = Math.max(1.05, inkWidth * 0.3);
  ctx.beginPath();
  if (isFlameBody) {
    for (const t of [0.22, 0.52, 0.76]) {
      const fx = p0.x + dx * t + nx * (rAvg * 0.12);
      const fy = p0.y + dy * t + ny * (rAvg * 0.12);
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + ux * (len * 0.16), fy + uy * (len * 0.16));
    }
  } else if (kind === 'upper-arm') {
    const dX = p0.x + dx * 0.36;
    const dY = p0.y + dy * 0.36;
    ctx.moveTo(dX + nx * (r0 * 0.55), dY + ny * (r0 * 0.55));
    ctx.quadraticCurveTo(
      dX + ux * (len * 0.08),
      dY + uy * (len * 0.08),
      dX - nx * (r0 * 0.35),
      dY - ny * (r0 * 0.35),
    );
  } else if (kind === 'thigh') {
    ctx.moveTo(
      p0.x + dx * 0.25 + nx * (r0 * 0.12),
      p0.y + dy * 0.25 + ny * (r0 * 0.12),
    );
    ctx.quadraticCurveTo(
      p0.x + dx * 0.62 + nx * (rAvg * 0.34),
      p0.y + dy * 0.62 + ny * (rAvg * 0.34),
      p1.x - ux * (len * 0.08) + nx * (r1 * 0.15),
      p1.y - uy * (len * 0.08) + ny * (r1 * 0.15),
    );
  } else if (kind === 'calf') {
    ctx.moveTo(
      p0.x + dx * 0.22 - nx * (r0 * 0.18),
      p0.y + dy * 0.22 - ny * (r0 * 0.18),
    );
    ctx.quadraticCurveTo(
      p0.x + dx * 0.48 - nx * (rAvg * 0.48),
      p0.y + dy * 0.48 - ny * (rAvg * 0.48),
      p0.x + dx * 0.66 - nx * (r1 * 0.15),
      p0.y + dy * 0.66 - ny * (r1 * 0.15),
    );
  } else {
    ctx.moveTo(
      p0.x + dx * 0.18 + nx * (r0 * 0.22),
      p0.y + dy * 0.18 + ny * (r0 * 0.22),
    );
    ctx.lineTo(
      p0.x + dx * 0.65 + nx * (r1 * 0.08),
      p0.y + dy * 0.65 + ny * (r1 * 0.08),
    );
  }
  ctx.stroke();
}

function drawKneeCap(
  ctx: CanvasRenderingContext2D,
  knee: Vec2,
  u: number,
  baseColor: string,
  highlightColor: string,
  isArmored: boolean,
  inkWidth: number,
): void {
  const kr = u * 0.028;
  ctx.save();
  ctx.fillStyle = baseColor;
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = inkWidth * 0.65;

  if (isArmored) {
    ctx.beginPath();
    ctx.moveTo(knee.x - kr * 0.75, knee.y - kr * 0.85);
    ctx.lineTo(knee.x + kr * 0.95, knee.y - kr * 0.95);
    ctx.lineTo(knee.x + kr * 1.25, knee.y);
    ctx.lineTo(knee.x + kr * 0.85, knee.y + kr * 1.05);
    ctx.lineTo(knee.x - kr * 0.7, knee.y + kr * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = highlightColor;
    ctx.fillRect(knee.x + kr * 0.2, knee.y - kr * 0.55, kr * 0.55, kr * 1.1);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(
      knee.x + kr * 0.35,
      knee.y,
      kr * 0.85,
      -Math.PI * 0.42,
      Math.PI * 0.45,
    );
    ctx.stroke();
  }
  ctx.restore();
}

function drawRealisticBoot(
  ctx: CanvasRenderingContext2D,
  knee: Vec2,
  ankle: Vec2,
  u: number,
  isFront: boolean,
  isPlantedOnFloor: boolean,
  limbThickness: number,
  baseColor: string,
  shadowColor: string,
  highlightColor: string,
  trimColor: string,
  isArmored: boolean,
  inkOuter: number,
): number {
  // Classical 8-head Loomis foot proportions (heel-to-toe ~0.123u, ankle-to-sole ~0.040u),
  // scaled subtly by limbThickness so Supergirl has sleek boots and Doom has proportional sabatons.
  const footScale = 0.85 + 0.15 * limbThickness;
  const footLen = u * (isFront ? 0.092 : 0.085) * footScale;
  const heelBack = u * 0.031 * footScale;
  const cuffTop = -u * 0.019 * footScale;

  const soleDepth = isPlantedOnFloor
    ? Math.min(u * 0.044 * footScale, Math.max(u * 0.034 * footScale, -ankle.y))
    : u * 0.04 * footScale;
  const toeDrop = isPlantedOnFloor ? 0 : u * 0.007 * footScale;

  let footPitchRad = 0;
  if (!isPlantedOnFloor) {
    const shinFromDownRad = Math.atan2(ankle.x - knee.x, ankle.y - knee.y);
    footPitchRad = Math.max(
      -1.28,
      Math.min(0.5, -shinFromDownRad * 0.78 + 0.15),
    );
  }

  ctx.save();
  ctx.translate(ankle.x, ankle.y);
  if (Math.abs(footPitchRad) > 0.005) {
    ctx.rotate(footPitchRad);
  }

  const traceBoot = () => {
    ctx.beginPath();
    ctx.moveTo(-heelBack, cuffTop);
    ctx.lineTo(u * 0.028 * footScale, cuffTop - u * 0.003);
    ctx.bezierCurveTo(
      footLen * 0.42,
      u * 0.004,
      footLen * 0.74,
      soleDepth - u * 0.024 * footScale + toeDrop * 0.5,
      footLen,
      soleDepth - u * 0.012 * footScale + toeDrop,
    );
    ctx.quadraticCurveTo(
      footLen * 1.04,
      soleDepth + toeDrop,
      footLen * 0.9,
      soleDepth + toeDrop,
    );
    ctx.lineTo(footLen * 0.34, soleDepth + toeDrop * 0.3);
    ctx.quadraticCurveTo(
      footLen * 0.18,
      soleDepth - u * 0.005,
      footLen * 0.06,
      soleDepth,
    );
    ctx.lineTo(-heelBack * 1.03, soleDepth);
    ctx.quadraticCurveTo(
      -heelBack * 1.14,
      soleDepth * 0.45,
      -heelBack,
      cuffTop,
    );
    ctx.closePath();
  };

  const bootGrad = ctx.createLinearGradient(-heelBack, 0, footLen, soleDepth);
  bootGrad.addColorStop(0, shadowColor);
  bootGrad.addColorStop(0.5, baseColor);
  bootGrad.addColorStop(0.88, highlightColor);
  bootGrad.addColorStop(1, baseColor);

  traceBoot();
  ctx.fillStyle = bootGrad;
  ctx.fill();

  // Crisp comic ink sole tread
  ctx.fillStyle = INK_BLACK;
  ctx.beginPath();
  ctx.moveTo(-heelBack * 1.03, soleDepth);
  ctx.lineTo(-heelBack * 1.03, soleDepth - u * 0.007);
  ctx.lineTo(footLen * 0.96, soleDepth - u * 0.007 + toeDrop);
  ctx.lineTo(footLen * 0.94, soleDepth + toeDrop);
  ctx.closePath();
  ctx.fill();

  // Boot ankle cuff / armored sabaton trim
  ctx.fillStyle = trimColor;
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (isArmored) {
    ctx.moveTo(-heelBack * 0.9, cuffTop - u * 0.006);
    ctx.lineTo(u * 0.032 * footScale, cuffTop + u * 0.002);
    ctx.lineTo(u * 0.02 * footScale, cuffTop + u * 0.015);
    ctx.lineTo(-heelBack * 0.85, cuffTop + u * 0.008);
  } else {
    ctx.rect(
      -heelBack * 0.88,
      cuffTop - u * 0.004,
      u * 0.058 * footScale,
      u * 0.011 * footScale,
    );
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  traceBoot();
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = inkOuter * 0.92;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  const totalW = heelBack * 1.05 + footLen * 1.04;
  const totalH = Math.abs(cuffTop) + soleDepth + toeDrop;
  return Math.hypot(totalW, totalH) / Math.max(1, u);
}

function drawArticulatedHand(
  ctx: CanvasRenderingContext2D,
  wrist: Vec2,
  forearmAngleRad: number,
  u: number,
  style: FighterSpec['posePreset']['frontHandStyle'],
  baseColor: string,
  shadowColor: string,
  highlightColor: string,
  energyColor: string,
  inkOuter: number,
  isFlameHand = false,
  armScale = 1,
): void {
  ctx.save();
  ctx.translate(wrist.x, wrist.y);
  ctx.rotate(-forearmAngleRad);

  const r = u * 0.025 * armScale;
  const handInk = isFlameHand ? Math.max(1.3, inkOuter * 0.42) : inkOuter * 0.68;

  ctx.fillStyle = isFlameHand ? '#FF6A14' : shadowColor;
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = handInk;
  ctx.beginPath();
  ctx.roundRect(-r * 0.88, -r * 0.35, r * 1.76, r * 0.52, r * 0.16);
  ctx.fill();
  ctx.stroke();

  if (style === 'claw' || style === 'open') {
    const spread = style === 'claw' ? 1.0 : 0.78;
    ctx.fillStyle = isFlameHand ? '#FFF4B8' : baseColor;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = handInk;

    ctx.beginPath();
    ctx.moveTo(-r * 0.78, r * 0.05);
    ctx.lineTo(r * 0.82, r * 0.05);
    ctx.lineTo(r * 0.95, r * 0.95);
    ctx.lineTo(-r * 0.72, r * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(r * 0.72, r * 0.25);
    ctx.quadraticCurveTo(r * 1.38, r * 0.52, r * 1.48, r * 1.05);
    ctx.quadraticCurveTo(r * 1.15, r * 1.12, r * 0.78, r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const fingerOffsets = [-0.62, -0.2, 0.22, 0.62];
    const fingerLengths = [1.45, 1.72, 1.66, 1.35];
    for (let f = 0; f < 4; f += 1) {
      const fx = fingerOffsets[f]! * r;
      const fl = fingerLengths[f]! * r;
      const hook = (f - 1.5) * 0.22 * spread * r;
      ctx.beginPath();
      ctx.moveTo(fx - r * 0.19, r * 0.85);
      ctx.quadraticCurveTo(
        fx + hook * 0.6 - r * 0.15,
        r * 0.85 + fl * 0.55,
        fx + hook,
        r * 0.85 + fl,
      );
      ctx.quadraticCurveTo(
        fx + hook * 0.6 + r * 0.17,
        r * 0.85 + fl * 0.55,
        fx + r * 0.19,
        r * 0.85,
      );
      ctx.closePath();
      ctx.fillStyle = isFlameHand
        ? '#FFF7CC'
        : f >= 2
          ? highlightColor
          : baseColor;
      ctx.fill();
      ctx.stroke();
    }
  } else if (style === 'visor-tap') {
    ctx.fillStyle = baseColor;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.68;
    ctx.beginPath();
    ctx.roundRect(-r * 0.78, r * 0.05, r * 1.56, r * 0.98, r * 0.28);
    ctx.fill();
    ctx.stroke();

    for (const ox of [0.05, 0.42]) {
      ctx.beginPath();
      ctx.roundRect(ox * r, r * 0.82, r * 0.34, r * 1.08, r * 0.15);
      ctx.fillStyle = highlightColor;
      ctx.fill();
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = baseColor;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.75;
    ctx.beginPath();
    ctx.roundRect(-r * 0.92, r * 0.05, r * 1.88, r * 1.38, r * 0.38);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = shadowColor;
    ctx.fillRect(-r * 0.84, r * 0.74, r * 1.68, r * 0.62);

    ctx.fillStyle = highlightColor;
    ctx.fillRect(-r * 0.78, r * 0.14, r * 1.55, r * 0.3);

    ctx.lineWidth = Math.max(1.1, inkOuter * 0.32);
    ctx.beginPath();
    for (const kx of [-0.42, 0.0, 0.42]) {
      ctx.moveTo(kx * r, r * 0.62);
      ctx.lineTo(kx * r, r * 1.36);
    }
    ctx.moveTo(-r * 0.82, r * 0.66);
    ctx.lineTo(r * 0.84, r * 0.66);
    ctx.stroke();

    ctx.fillStyle = baseColor;
    ctx.lineWidth = inkOuter * 0.56;
    ctx.beginPath();
    ctx.roundRect(-r * 0.12, r * 0.48, r * 1.06, r * 0.42, r * 0.18);
    ctx.fill();
    ctx.stroke();

    if (style === 'ring-thrust') {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = energyColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(r * 0.16, r * 0.92, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (style === 'batarang-grip') {
      ctx.fillStyle = energyColor;
      ctx.strokeStyle = INK_BLACK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-r * 1.9, r * 1.55);
      ctx.quadraticCurveTo(-r * 0.65, r * 0.55, 0, r * 1.15);
      ctx.quadraticCurveTo(r * 0.65, r * 0.55, r * 1.95, r * 1.55);
      ctx.quadraticCurveTo(r * 0.95, r * 1.32, r * 0.45, r * 1.78);
      ctx.lineTo(0, r * 1.42);
      ctx.lineTo(-r * 0.45, r * 1.78);
      ctx.quadraticCurveTo(-r * 0.95, r * 1.32, -r * 1.9, r * 1.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawBatmanForearmFins(
  ctx: CanvasRenderingContext2D,
  elbow: Vec2,
  wrist: Vec2,
  u: number,
  finColor: string,
  inkOuter: number,
): void {
  const dx = wrist.x - elbow.x;
  const dy = wrist.y - elbow.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = uy;
  const ny = -ux;

  ctx.save();
  ctx.fillStyle = finColor;
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = inkOuter * 0.62;
  for (let i = 0; i < 3; i += 1) {
    const t0 = 0.24 + i * 0.22;
    const t1 = t0 + 0.17;
    const base0 = {
      x: elbow.x + dx * t0 + nx * (u * 0.022),
      y: elbow.y + dy * t0 + ny * (u * 0.022),
    };
    const base1 = {
      x: elbow.x + dx * t1 + nx * (u * 0.02),
      y: elbow.y + dy * t1 + ny * (u * 0.02),
    };
    const tip = {
      x: elbow.x + dx * (t0 - 0.05) + nx * (u * 0.072),
      y: elbow.y + dy * (t0 - 0.05) + ny * (u * 0.072),
    };
    ctx.beginPath();
    ctx.moveTo(base0.x, base0.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(base1.x, base1.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawRealisticCapeLayer(
  ctx: CanvasRenderingContext2D,
  fighter: FighterSpec,
  shoulderBack: Vec2,
  shoulderFront: Vec2,
  u: number,
  timeSec: number,
  halftonePattern: CanvasPattern | null,
  inkOuter: number,
  voidIntensity: number,
  capeBillowX_U = 0,
  capeLiftY_U = 0,
): void {
  const style = fighter.anatomy.capeStyle;
  if (style === 'none') {
    return;
  }

  const wave1 =
    Math.sin(timeSec * 2.4 + fighter.order) * u * 0.032 -
    capeBillowX_U * u * 0.68;
  const wave2 =
    Math.cos(timeSec * 3.1 + fighter.order * 1.7) * u * 0.025 +
    capeLiftY_U * u * 0.58;

  let capeBase = fighter.palette[0].hex;
  let capeShadow = fighter.palette[0].shadowHex;
  let capeHighlight = fighter.palette[0].highlightHex;

  if (
    fighter.id === 'sentry' ||
    fighter.id === 'magneto' ||
    fighter.id === 'batman' ||
    fighter.id === 'superman' ||
    fighter.id === 'supergirl'
  ) {
    capeBase = fighter.palette[1].hex;
    capeShadow = fighter.palette[1].shadowHex;
    capeHighlight = fighter.palette[1].highlightHex;
  }

  if (fighter.id === 'sentry' && voidIntensity > 0.5) {
    capeShadow = '#07030D';
    capeHighlight = '#8C30FF';
  }

  if (style === 'hooded-tattered') {
    const topL = { x: shoulderBack.x - u * 0.04, y: shoulderBack.y - u * 0.02 };
    const topR = { x: shoulderFront.x + u * 0.03, y: shoulderFront.y };
    const hemY = -u * 0.015;
    const farBackX = shoulderBack.x - u * 0.23 + wave1 * 0.7;
    const frontEdgeX = shoulderFront.x + u * 0.1 + wave2 * 0.4;

    const traceDoomCloak = () => {
      ctx.beginPath();
      ctx.moveTo(topL.x, topL.y);
      ctx.bezierCurveTo(
        topL.x - u * 0.13,
        topL.y + u * 0.24,
        farBackX - u * 0.04,
        hemY - u * 0.22,
        farBackX,
        hemY,
      );
      const span = frontEdgeX - farBackX;
      const teeth = 6;
      for (let i = 1; i <= teeth; i += 1) {
        const tx = farBackX + (span * i) / teeth;
        const notchY = i % 2 === 1 ? hemY - u * 0.065 : hemY + u * 0.005;
        ctx.lineTo(tx, notchY);
      }
      ctx.bezierCurveTo(
        frontEdgeX + u * 0.02,
        topR.y + u * 0.36,
        topR.x + u * 0.04,
        topR.y + u * 0.16,
        topR.x,
        topR.y,
      );
      ctx.closePath();
    };

    const cloakGrad = ctx.createLinearGradient(
      farBackX,
      topL.y,
      frontEdgeX,
      hemY,
    );
    cloakGrad.addColorStop(0, capeHighlight);
    cloakGrad.addColorStop(0.28, capeBase);
    cloakGrad.addColorStop(0.65, capeShadow);
    cloakGrad.addColorStop(1, capeBase);

    traceDoomCloak();
    ctx.fillStyle = cloakGrad;
    ctx.fill();

    for (const pleatOffset of [0.06, 0.19]) {
      ctx.beginPath();
      ctx.moveTo(topL.x + u * (pleatOffset * 0.3), topL.y + u * 0.05);
      ctx.lineTo(farBackX + u * (pleatOffset + 0.09), hemY - u * 0.02);
      ctx.lineTo(farBackX + u * pleatOffset, hemY - u * 0.01);
      ctx.closePath();
      ctx.fillStyle = capeShadow;
      ctx.fill();
      if (halftonePattern) {
        ctx.fillStyle = halftonePattern;
        ctx.fill();
      }
    }

    traceDoomCloak();
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter;
    ctx.lineJoin = 'miter';
    ctx.stroke();

    ctx.lineWidth = inkOuter * 0.4;
    ctx.beginPath();
    ctx.moveTo(topL.x - u * 0.03, topL.y + u * 0.1);
    ctx.bezierCurveTo(
      topL.x - u * 0.08,
      topL.y + u * 0.3,
      farBackX + u * 0.08,
      hemY - u * 0.2,
      farBackX + u * 0.09,
      hemY - u * 0.06,
    );
    ctx.moveTo(topL.x + u * 0.02, topL.y + u * 0.16);
    ctx.lineTo(farBackX + u * 0.2, hemY - u * 0.05);
    ctx.stroke();
  } else if (style === 'windswept-scalloped') {
    const anchor = { x: shoulderBack.x - u * 0.01, y: shoulderBack.y - u * 0.01 };
    const tipBackX = anchor.x - u * 0.48 + wave1 * 1.2;
    const tipTopY = anchor.y - u * 0.21 + wave2;
    const lowTailX = anchor.x - u * 0.4 - wave2;
    const lowTailY = anchor.y + u * 0.25 + wave1 * 0.6;

    const traceKaraCape = () => {
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.bezierCurveTo(
        anchor.x - u * 0.18,
        anchor.y - u * 0.16,
        tipBackX + u * 0.14,
        tipTopY - u * 0.05,
        tipBackX,
        tipTopY,
      );
      ctx.quadraticCurveTo(
        tipBackX + u * 0.06,
        (tipTopY + lowTailY) * 0.36,
        tipBackX - u * 0.03,
        (tipTopY + lowTailY) * 0.5,
      );
      ctx.quadraticCurveTo(
        tipBackX + u * 0.05,
        (tipTopY + lowTailY) * 0.72,
        lowTailX,
        lowTailY,
      );
      ctx.bezierCurveTo(
        anchor.x - u * 0.2,
        lowTailY + u * 0.04,
        anchor.x - u * 0.06,
        anchor.y + u * 0.18,
        shoulderFront.x,
        shoulderFront.y + u * 0.03,
      );
      ctx.closePath();
    };

    const capeGrad = ctx.createLinearGradient(
      anchor.x,
      tipTopY,
      lowTailX,
      lowTailY,
    );
    capeGrad.addColorStop(0, capeHighlight);
    capeGrad.addColorStop(0.45, capeBase);
    capeGrad.addColorStop(1, capeShadow);

    traceKaraCape();
    ctx.fillStyle = capeGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(anchor.x - u * 0.03, anchor.y + u * 0.04);
    ctx.lineTo(tipBackX - u * 0.01, (tipTopY + lowTailY) * 0.5);
    ctx.lineTo(lowTailX, lowTailY);
    ctx.lineTo(shoulderFront.x - u * 0.02, shoulderFront.y + u * 0.04);
    ctx.closePath();
    ctx.fillStyle = capeShadow;
    ctx.fill();
    if (halftonePattern) {
      ctx.fillStyle = halftonePattern;
      ctx.fill();
    }

    traceKaraCape();
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.lineWidth = inkOuter * 0.36;
    ctx.beginPath();
    ctx.moveTo(anchor.x - u * 0.06, anchor.y + u * 0.01);
    ctx.quadraticCurveTo(
      (anchor.x + tipBackX) * 0.5,
      (anchor.y + tipTopY) * 0.52,
      tipBackX + u * 0.02,
      (tipTopY + lowTailY) * 0.48,
    );
    ctx.stroke();
  } else if (style === 'bat-scalloped') {
    const topL = {
      x: shoulderBack.x - u * 0.03,
      y: shoulderBack.y - u * 0.015,
    };
    const topR = {
      x: shoulderFront.x + u * 0.02,
      y: shoulderFront.y + u * 0.01,
    };
    const wingTipX = shoulderBack.x - u * 0.52 + wave1 * 1.1;
    const wingTipY = shoulderBack.y + u * 0.22 + wave2 * 0.5;
    const hemY = -u * 0.05;
    const frontHemX = shoulderFront.x - u * 0.02 + wave2 * 0.4;

    const traceBatCape = () => {
      ctx.beginPath();
      ctx.moveTo(topL.x, topL.y);
      ctx.bezierCurveTo(
        topL.x - u * 0.24,
        topL.y - u * 0.06,
        wingTipX + u * 0.08,
        wingTipY - u * 0.14,
        wingTipX,
        wingTipY,
      );
      const arches = 4;
      for (let i = 0; i < arches; i += 1) {
        const tMid = (i + 0.45) / arches;
        const tEnd = (i + 1) / arches;
        const xMid = wingTipX + (frontHemX - wingTipX) * tMid + u * 0.035;
        const yMid = wingTipY + (hemY - wingTipY) * tMid - u * 0.085;
        const xEnd = wingTipX + (frontHemX - wingTipX) * tEnd;
        const yEnd = wingTipY + (hemY - wingTipY) * tEnd;
        ctx.quadraticCurveTo(xMid, yMid, xEnd, yEnd);
      }
      ctx.bezierCurveTo(
        frontHemX + u * 0.04,
        topR.y + u * 0.3,
        topR.x + u * 0.03,
        topR.y + u * 0.14,
        topR.x,
        topR.y,
      );
      ctx.closePath();
    };

    const batGrad = ctx.createLinearGradient(wingTipX, topL.y, frontHemX, hemY);
    batGrad.addColorStop(0, capeHighlight);
    batGrad.addColorStop(0.38, capeBase);
    batGrad.addColorStop(0.88, capeShadow);

    traceBatCape();
    ctx.fillStyle = batGrad;
    ctx.fill();

    for (let rIdx = 1; rIdx <= 3; rIdx += 1) {
      const tEnd = rIdx / 4;
      const rx = wingTipX + (frontHemX - wingTipX) * tEnd;
      const ry = wingTipY + (hemY - wingTipY) * tEnd;
      ctx.beginPath();
      ctx.moveTo(topL.x + u * 0.01, topL.y + u * 0.03);
      ctx.lineTo(rx, ry);
      ctx.lineTo(rx - u * 0.04, ry - u * 0.06);
      ctx.closePath();
      ctx.fillStyle = capeShadow;
      ctx.fill();
    }
    if (halftonePattern) {
      ctx.fillStyle = halftonePattern;
      ctx.fill();
    }

    traceBatCape();
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter;
    ctx.lineJoin = 'miter';
    ctx.stroke();
  } else {
    const isRoyal = style === 'royal-sweep';
    const flare = isRoyal ? 0.42 : 0.22;
    const hemY = isRoyal ? -u * 0.17 : -u * 0.13;
    const backX = shoulderBack.x - u * flare + wave1;
    const midHemX =
      shoulderBack.x + u * (isRoyal ? 0.04 : 0.05) + wave2 * 0.5;

    const traceHeroCape = () => {
      ctx.beginPath();
      ctx.moveTo(shoulderBack.x - u * 0.02, shoulderBack.y - u * 0.015);
      ctx.bezierCurveTo(
        shoulderBack.x - u * (flare * 0.78),
        shoulderBack.y + u * (isRoyal ? 0.06 : 0.16),
        backX - u * 0.04,
        hemY - u * 0.22,
        backX,
        hemY,
      );
      ctx.quadraticCurveTo(
        (backX + midHemX) * 0.5,
        hemY + u * 0.045,
        midHemX,
        hemY - u * 0.02,
      );
      ctx.bezierCurveTo(
        shoulderFront.x + u * 0.04,
        hemY - u * 0.28,
        shoulderFront.x + u * 0.04,
        shoulderFront.y + u * 0.16,
        shoulderFront.x + u * 0.01,
        shoulderFront.y,
      );
      ctx.closePath();
    };

    const heroGrad = ctx.createLinearGradient(
      backX,
      shoulderBack.y,
      midHemX,
      hemY,
    );
    heroGrad.addColorStop(0, capeHighlight);
    heroGrad.addColorStop(0.35, capeBase);
    heroGrad.addColorStop(0.85, capeShadow);

    traceHeroCape();
    ctx.fillStyle = heroGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(shoulderBack.x, shoulderBack.y + u * 0.03);
    ctx.lineTo(backX + u * 0.12, hemY + u * 0.01);
    ctx.lineTo(midHemX, hemY - u * 0.02);
    ctx.lineTo(shoulderFront.x, shoulderFront.y + u * 0.03);
    ctx.closePath();
    ctx.fillStyle = capeShadow;
    ctx.fill();
    if (halftonePattern) {
      ctx.fillStyle = halftonePattern;
      ctx.fill();
    }

    traceHeroCape();
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.lineWidth = inkOuter * 0.36;
    ctx.beginPath();
    ctx.moveTo(shoulderBack.x - u * 0.04, shoulderBack.y + u * 0.08);
    ctx.quadraticCurveTo(
      backX + u * 0.08,
      (shoulderBack.y + hemY) * 0.5,
      backX + u * 0.11,
      hemY - u * 0.02,
    );
    ctx.stroke();
  }
}

function drawBackAura(
  ctx: CanvasRenderingContext2D,
  fighter: FighterSpec,
  chest: Vec2,
  u: number,
  timeSec: number,
  voidIntensity: number,
  silhouetteMode: boolean,
): void {
  const aura = fighter.anatomy.auraStyle;

  if (aura === 'solar-void') {
    ctx.save();
    if (!silhouetteMode) {
      const haloGrad = ctx.createRadialGradient(
        chest.x,
        chest.y,
        u * 0.05,
        chest.x,
        chest.y,
        u * 0.42,
      );
      if (voidIntensity > 0.45) {
        haloGrad.addColorStop(0, 'rgba(155, 64, 255, 0.55)');
        haloGrad.addColorStop(0.55, 'rgba(16, 6, 30, 0.62)');
        haloGrad.addColorStop(1, 'rgba(16, 6, 30, 0)');
      } else {
        haloGrad.addColorStop(0, 'rgba(255, 238, 140, 0.48)');
        haloGrad.addColorStop(0.6, 'rgba(244, 180, 26, 0.22)');
        haloGrad.addColorStop(1, 'rgba(244, 180, 26, 0)');
      }
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(chest.x, chest.y, u * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    if (voidIntensity > 0.45) {
      // Low-HP Crisis / Void Flicker: jagged pitch-black Void tendrils erupting from shoulders & torso
      const tendrilCount = 6;
      for (let i = 0; i < tendrilCount; i += 1) {
        // Avoid directly vertical (-PI/2) so tendrils flank his shoulders rather than forming head horns
        const side = i < 3 ? -1 : 1;
        const idxInSide = i % 3;
        const baseAng =
          side === -1
            ? -Math.PI * (0.98 - idxInSide * 0.14)
            : -Math.PI * (0.02 + idxInSide * 0.14);
        const sway = Math.sin(timeSec * 5.2 + i * 1.9) * 0.1;
        const ang = baseAng + sway;
        const len = u * (0.36 + (i % 2) * 0.08);
        const start = {
          x: chest.x + Math.cos(ang) * u * 0.1,
          y: chest.y + Math.sin(ang) * u * 0.08,
        };
        const mid = {
          x: chest.x + Math.cos(ang + 0.16 * side) * (len * 0.62),
          y: chest.y + Math.sin(ang + 0.16 * side) * (len * 0.62),
        };
        const tip = {
          x: chest.x + Math.cos(ang - 0.1 * side) * len,
          y: chest.y + Math.sin(ang - 0.1 * side) * len,
        };

        ctx.beginPath();
        ctx.moveTo(start.x - u * 0.018, start.y + u * 0.018);
        ctx.quadraticCurveTo(mid.x - u * 0.015, mid.y, tip.x, tip.y);
        ctx.quadraticCurveTo(
          mid.x + u * 0.018,
          mid.y + u * 0.015,
          start.x + u * 0.018,
          start.y,
        );
        ctx.closePath();
        ctx.fillStyle = '#0B0614';
        ctx.fill();
        ctx.strokeStyle = '#9D3BFF';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    } else {
      // Normal Million-Suns State: smooth concentric golden solar rings & rising light motes (zero head spikes!)
      ctx.strokeStyle = 'rgba(255, 228, 115, 0.45)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(
        chest.x,
        chest.y,
        u * (0.24 + Math.sin(timeSec * 3) * 0.015),
        0,
        Math.PI * 2,
      );
      ctx.stroke();

      for (let m = 0; m < 6; m += 1) {
        const mAng = timeSec * 0.9 + (m / 6) * Math.PI * 2;
        const mx = chest.x + Math.cos(mAng) * u * 0.27;
        const my = chest.y + Math.sin(mAng) * u * 0.22;
        ctx.fillStyle = '#FFF5B0';
        ctx.beginPath();
        ctx.arc(mx, my, u * 0.014, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (aura === 'supernova-fire') {
    // Tight body-hugging thermal corona around Human Torch (no wide detached backdrop wall!)
    ctx.save();
    if (!silhouetteMode) {
      const fireHalo = ctx.createRadialGradient(
        chest.x,
        chest.y + u * 0.06,
        u * 0.03,
        chest.x,
        chest.y + u * 0.06,
        u * 0.28,
      );
      fireHalo.addColorStop(0, 'rgba(255, 244, 175, 0.46)');
      fireHalo.addColorStop(0.55, 'rgba(255, 96, 20, 0.24)');
      fireHalo.addColorStop(1, 'rgba(217, 38, 9, 0)');
      ctx.fillStyle = fireHalo;
      ctx.beginPath();
      ctx.ellipse(chest.x, chest.y + u * 0.08, u * 0.2, u * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (aura === 'magnetic-orbs') {
    if (!silhouetteMode) {
      ctx.save();
      const emHalo = ctx.createRadialGradient(
        chest.x,
        chest.y,
        u * 0.04,
        chest.x,
        chest.y,
        u * 0.42,
      );
      emHalo.addColorStop(0, 'rgba(224, 64, 251, 0.36)');
      emHalo.addColorStop(0.6, 'rgba(94, 42, 140, 0.18)');
      emHalo.addColorStop(1, 'rgba(94, 42, 140, 0)');
      ctx.fillStyle = emHalo;
      ctx.beginPath();
      ctx.arc(chest.x, chest.y, u * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (aura === 'speed-force') {
    ctx.save();
    for (let b = 0; b < 3; b += 1) {
      const yOff = chest.y - u * 0.06 + b * u * 0.14;
      const jitter = Math.sin(timeSec * 14 + b * 2.3) * u * 0.025;
      ctx.strokeStyle = INK_BLACK;
      ctx.lineWidth = 5.0;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(chest.x - u * 0.04, yOff);
      ctx.lineTo(chest.x - u * 0.18, yOff - u * 0.04 + jitter);
      ctx.lineTo(chest.x - u * 0.14, yOff + u * 0.025);
      ctx.lineTo(chest.x - u * 0.33, yOff - u * 0.02 - jitter);
      ctx.stroke();

      ctx.strokeStyle = b % 2 === 0 ? '#FFD014' : '#FFF7CC';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawRealisticTorso(
  ctx: CanvasRenderingContext2D,
  fighter: FighterSpec,
  pelvis: Vec2,
  chest: Vec2,
  neck: Vec2,
  shoulderBack: Vec2,
  shoulderFront: Vec2,
  u: number,
  halftonePattern: CanvasPattern | null,
  inkOuter: number,
): void {
  const waistHalf = u * 0.08 * fighter.anatomy.waistWidth;
  const hipHalf = u * 0.092 * fighter.anatomy.waistWidth;
  const isFemale = fighter.id === 'supergirl';
  const isTorch = fighter.id === 'torch';

  // Human Torch uses blazing flame orange/plasma gold on torso; Green Lantern uses emerald cuirass
  const torsoPrimary =
    fighter.id === 'green-lantern'
      ? fighter.palette[1].hex
      : fighter.palette[0].hex;

  const torsoShadow =
    fighter.id === 'green-lantern'
      ? fighter.palette[1].shadowHex
      : fighter.palette[0].shadowHex;

  const torsoHighlight =
    fighter.id === 'green-lantern'
      ? fighter.palette[1].highlightHex
      : isTorch
        ? '#FFF4B8'
        : fighter.palette[0].highlightHex;

  if (fighter.id === 'magneto') {
    ctx.save();
    ctx.fillStyle = fighter.palette[1].hex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.85;
    ctx.beginPath();
    ctx.moveTo(shoulderBack.x - u * 0.045, shoulderBack.y + u * 0.02);
    ctx.quadraticCurveTo(
      shoulderBack.x - u * 0.03,
      neck.y - u * 0.035,
      neck.x - u * 0.05,
      neck.y - u * 0.025,
    );
    ctx.lineTo(neck.x + u * 0.055, neck.y - u * 0.025);
    ctx.quadraticCurveTo(
      shoulderFront.x + u * 0.03,
      neck.y - u * 0.035,
      shoulderFront.x + u * 0.048,
      shoulderFront.y + u * 0.02,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();

  const trunksColor =
    fighter.id === 'superman' ||
    fighter.id === 'supergirl' ||
    fighter.id === 'cyclops' ||
    fighter.id === 'magneto' ||
    fighter.id === 'batman'
      ? fighter.palette[1].hex
      : isTorch
        ? '#D92F09'
        : fighter.palette[0].shadowHex;

  if (fighter.id === 'supergirl') {
    const skirtGrad = ctx.createLinearGradient(
      pelvis.x - hipHalf * 1.7,
      pelvis.y,
      pelvis.x + hipHalf * 1.6,
      pelvis.y,
    );
    skirtGrad.addColorStop(0, fighter.palette[1].shadowHex);
    skirtGrad.addColorStop(0.55, fighter.palette[1].hex);
    skirtGrad.addColorStop(1, fighter.palette[1].highlightHex);

    ctx.beginPath();
    ctx.moveTo(pelvis.x - waistHalf * 1.04, pelvis.y - u * 0.03);
    ctx.lineTo(pelvis.x + waistHalf * 1.08, pelvis.y - u * 0.03);
    ctx.lineTo(pelvis.x + hipHalf * 1.65, pelvis.y + u * 0.11);
    ctx.quadraticCurveTo(
      pelvis.x,
      pelvis.y + u * 0.125,
      pelvis.x - hipHalf * 1.75,
      pelvis.y + u * 0.105,
    );
    ctx.closePath();
    ctx.fillStyle = skirtGrad;
    ctx.fill();
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter;
    ctx.stroke();

    ctx.strokeStyle = fighter.palette[2].hex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pelvis.x - hipHalf * 1.68, pelvis.y + u * 0.095);
    ctx.quadraticCurveTo(
      pelvis.x,
      pelvis.y + u * 0.112,
      pelvis.x + hipHalf * 1.58,
      pelvis.y + u * 0.098,
    );
    ctx.stroke();

    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.36;
    ctx.beginPath();
    for (const px of [-0.45, 0.0, 0.45]) {
      ctx.moveTo(pelvis.x + waistHalf * px, pelvis.y - u * 0.02);
      ctx.lineTo(pelvis.x + hipHalf * px * 1.45, pelvis.y + u * 0.105);
    }
    ctx.stroke();
  } else if (fighter.id === 'doom') {
    const surcoatGrad = ctx.createLinearGradient(
      pelvis.x - hipHalf * 1.4,
      pelvis.y,
      pelvis.x + hipHalf * 1.4,
      pelvis.y,
    );
    surcoatGrad.addColorStop(0, fighter.palette[0].shadowHex);
    surcoatGrad.addColorStop(0.6, fighter.palette[0].hex);
    surcoatGrad.addColorStop(1, fighter.palette[0].highlightHex);

    ctx.beginPath();
    ctx.moveTo(pelvis.x - waistHalf * 1.1, pelvis.y - u * 0.025);
    ctx.lineTo(pelvis.x + waistHalf * 1.1, pelvis.y - u * 0.025);
    ctx.lineTo(pelvis.x + hipHalf * 1.42, pelvis.y + u * 0.12);
    ctx.lineTo(pelvis.x - hipHalf * 1.42, pelvis.y + u * 0.12);
    ctx.closePath();
    ctx.fillStyle = surcoatGrad;
    ctx.fill();
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter;
    ctx.stroke();

    ctx.lineWidth = inkOuter * 0.38;
    ctx.beginPath();
    ctx.moveTo(pelvis.x - u * 0.025, pelvis.y - u * 0.01);
    ctx.lineTo(pelvis.x - u * 0.032, pelvis.y + u * 0.118);
    ctx.moveTo(pelvis.x + u * 0.035, pelvis.y - u * 0.01);
    ctx.lineTo(pelvis.x + u * 0.042, pelvis.y + u * 0.118);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(pelvis.x - waistHalf, pelvis.y - u * 0.03);
    ctx.lineTo(pelvis.x + waistHalf, pelvis.y - u * 0.03);
    ctx.lineTo(pelvis.x + hipHalf, pelvis.y + u * 0.038);
    ctx.quadraticCurveTo(
      pelvis.x + hipHalf * 0.35,
      pelvis.y + u * 0.045,
      pelvis.x + u * 0.012,
      pelvis.y + u * 0.072,
    );
    ctx.quadraticCurveTo(
      pelvis.x - hipHalf * 0.35,
      pelvis.y + u * 0.045,
      pelvis.x - hipHalf,
      pelvis.y + u * 0.038,
    );
    ctx.closePath();
    ctx.fillStyle = trunksColor;
    ctx.fill();
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.85;
    ctx.stroke();
  }

  const traceTorso = () => {
    ctx.beginPath();
    ctx.moveTo(neck.x - u * 0.038, neck.y - u * 0.018);
    ctx.quadraticCurveTo(
      (neck.x + shoulderBack.x) * 0.5,
      neck.y + u * 0.008,
      shoulderBack.x - u * 0.018,
      shoulderBack.y,
    );
    ctx.bezierCurveTo(
      shoulderBack.x - u * 0.028,
      chest.y + u * 0.02,
      pelvis.x - waistHalf * 1.18,
      chest.y + u * 0.1,
      pelvis.x - waistHalf,
      pelvis.y - u * 0.02,
    );
    ctx.lineTo(pelvis.x + waistHalf, pelvis.y - u * 0.02);
    ctx.bezierCurveTo(
      pelvis.x + waistHalf * (isFemale ? 1.12 : 1.15),
      chest.y + u * 0.09,
      shoulderFront.x + u * (isFemale ? 0.042 : 0.048),
      chest.y + u * 0.01,
      shoulderFront.x + u * 0.02,
      shoulderFront.y,
    );
    ctx.quadraticCurveTo(
      (neck.x + shoulderFront.x) * 0.5,
      neck.y + u * 0.006,
      neck.x + u * 0.042,
      neck.y - u * 0.018,
    );
    ctx.closePath();
  };

  const torsoGrad = ctx.createLinearGradient(
    shoulderBack.x - u * 0.03,
    chest.y,
    shoulderFront.x + u * 0.05,
    chest.y,
  );
  torsoGrad.addColorStop(0, torsoShadow);
  torsoGrad.addColorStop(0.36, torsoPrimary);
  torsoGrad.addColorStop(0.78, isTorch ? '#FF9A1F' : torsoPrimary);
  torsoGrad.addColorStop(1, torsoHighlight);

  traceTorso();
  ctx.fillStyle = torsoGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(neck.x - u * 0.038, neck.y - u * 0.018);
  ctx.lineTo(shoulderBack.x - u * 0.018, shoulderBack.y);
  ctx.bezierCurveTo(
    shoulderBack.x - u * 0.025,
    chest.y + u * 0.02,
    pelvis.x - waistHalf * 1.15,
    chest.y + u * 0.1,
    pelvis.x - waistHalf * 0.98,
    pelvis.y - u * 0.02,
  );
  ctx.lineTo(pelvis.x - waistHalf * 0.16, pelvis.y - u * 0.02);
  ctx.lineTo(chest.x - u * 0.015, chest.y + u * 0.02);
  ctx.lineTo(neck.x - u * 0.006, neck.y - u * 0.01);
  ctx.closePath();
  ctx.fillStyle = torsoShadow;
  ctx.fill();

  if (halftonePattern) {
    ctx.fillStyle = halftonePattern;
    ctx.fill();
  }

  // Batman Draped Midnight Cape-Collar Mantle across shoulders & clavicles (seals cowl-to-cape 100%!)
  if (fighter.id === 'batman') {
    ctx.fillStyle = fighter.palette[1].hex;
    ctx.beginPath();
    ctx.moveTo(neck.x - u * 0.045, neck.y - u * 0.02);
    ctx.lineTo(shoulderBack.x - u * 0.022, shoulderBack.y + u * 0.015);
    ctx.quadraticCurveTo(
      chest.x + u * 0.015,
      chest.y - u * 0.028,
      shoulderFront.x + u * 0.024,
      shoulderFront.y + u * 0.015,
    );
    ctx.lineTo(neck.x + u * 0.046, neck.y - u * 0.02);
    ctx.closePath();
    ctx.fill();
  }

  const sternumX = chest.x + u * 0.022;
  const pecBottomY = chest.y + u * 0.026;

  ctx.fillStyle = torsoShadow;
  ctx.beginPath();
  ctx.moveTo(shoulderBack.x + u * 0.02, pecBottomY - u * 0.008);
  ctx.quadraticCurveTo(
    chest.x - u * 0.02,
    pecBottomY + u * 0.018,
    sternumX,
    pecBottomY - u * 0.004,
  );
  ctx.quadraticCurveTo(
    chest.x + u * 0.06,
    pecBottomY + u * 0.016,
    shoulderFront.x + u * 0.022,
    pecBottomY - u * 0.01,
  );
  ctx.lineTo(shoulderFront.x + u * 0.018, pecBottomY + u * 0.008);
  ctx.lineTo(shoulderBack.x + u * 0.022, pecBottomY + u * 0.008);
  ctx.closePath();
  ctx.fill();

  if (fighter.id === 'flash') {
    ctx.strokeStyle = fighter.palette[1].hex;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(shoulderBack.x + u * 0.01, shoulderBack.y + u * 0.012);
    ctx.lineTo(chest.x - u * 0.01, chest.y + u * 0.02);
    ctx.lineTo(pelvis.x - waistHalf * 0.45, pelvis.y - u * 0.025);
    ctx.moveTo(shoulderFront.x - u * 0.005, shoulderFront.y + u * 0.012);
    ctx.lineTo(chest.x + u * 0.045, chest.y + u * 0.02);
    ctx.lineTo(pelvis.x + waistHalf * 0.5, pelvis.y - u * 0.025);
    ctx.stroke();
  }

  if (fighter.id === 'sentry') {
    ctx.fillStyle = fighter.palette[1].hex;
    ctx.beginPath();
    ctx.moveTo(shoulderBack.x + u * 0.005, chest.y + u * 0.01);
    ctx.lineTo(chest.x - u * 0.032, chest.y + u * 0.045);
    ctx.lineTo(pelvis.x - waistHalf * 0.55, pelvis.y - u * 0.02);
    ctx.lineTo(pelvis.x - waistHalf * 0.96, pelvis.y - u * 0.02);
    ctx.closePath();
    ctx.fill();
  }

  if (fighter.id === 'cyclops') {
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = u * 0.034;
    ctx.beginPath();
    ctx.moveTo(shoulderBack.x + u * 0.01, shoulderBack.y + u * 0.01);
    ctx.lineTo(pelvis.x + waistHalf * 0.8, pelvis.y - u * 0.025);
    ctx.moveTo(shoulderFront.x - u * 0.01, shoulderFront.y + u * 0.01);
    ctx.lineTo(pelvis.x - waistHalf * 0.8, pelvis.y - u * 0.025);
    ctx.stroke();

    ctx.strokeStyle = fighter.palette[1].hex;
    ctx.lineWidth = u * 0.024;
    ctx.stroke();
  }

  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = Math.max(1.15, inkOuter * 0.32);
  ctx.beginPath();
  if (isTorch) {
    // Classic vertical Kirby/Byrne Human Torch flame-striation ink lines across torso
    for (const ox of [-0.045, -0.01, 0.025, 0.055]) {
      ctx.moveTo(chest.x + u * ox, chest.y - u * 0.04);
      ctx.lineTo(chest.x + u * ox, chest.y + u * 0.02);
      ctx.moveTo(chest.x + u * ox, chest.y + u * 0.05);
      ctx.lineTo(chest.x + u * ox, pelvis.y - u * 0.04);
    }
  } else {
    ctx.moveTo(neck.x - u * 0.03, neck.y + u * 0.015);
    ctx.lineTo(shoulderBack.x + u * 0.018, shoulderBack.y + u * 0.006);
    ctx.moveTo(neck.x + u * 0.032, neck.y + u * 0.015);
    ctx.lineTo(shoulderFront.x - u * 0.012, shoulderFront.y + u * 0.005);

    ctx.moveTo(shoulderBack.x + u * 0.022, pecBottomY - u * 0.006);
    ctx.quadraticCurveTo(
      chest.x - u * 0.018,
      pecBottomY + u * 0.016,
      sternumX,
      pecBottomY - u * 0.005,
    );
    ctx.quadraticCurveTo(
      chest.x + u * 0.058,
      pecBottomY + u * 0.014,
      shoulderFront.x + u * 0.018,
      pecBottomY - u * 0.008,
    );

    if (!isFemale && fighter.id !== 'doom') {
      const abTopY = pecBottomY + u * 0.016;
      const abBotY = pelvis.y - u * 0.035;
      ctx.moveTo(sternumX - u * 0.004, abTopY);
      ctx.lineTo(pelvis.x + u * 0.012, abBotY);

      const abMid1 = abTopY + (abBotY - abTopY) * 0.35;
      const abMid2 = abTopY + (abBotY - abTopY) * 0.68;
      ctx.moveTo(sternumX - u * 0.032, abMid1);
      ctx.lineTo(sternumX + u * 0.026, abMid1);
      ctx.moveTo(sternumX - u * 0.028, abMid2);
      ctx.lineTo(sternumX + u * 0.022, abMid2);
    }
  }
  ctx.stroke();

  traceTorso();
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = inkOuter;
  ctx.lineJoin = 'round';
  ctx.stroke();

  if (fighter.id === 'doom') {
    for (const sh of [shoulderBack, shoulderFront]) {
      const pGrad = ctx.createLinearGradient(
        sh.x - u * 0.05,
        sh.y - u * 0.04,
        sh.x + u * 0.05,
        sh.y + u * 0.02,
      );
      pGrad.addColorStop(0, fighter.palette[1].shadowHex);
      pGrad.addColorStop(0.55, fighter.palette[1].hex);
      pGrad.addColorStop(0.85, fighter.palette[1].highlightHex);
      pGrad.addColorStop(1, fighter.palette[1].hex);

      ctx.fillStyle = pGrad;
      ctx.strokeStyle = INK_BLACK;
      ctx.lineWidth = inkOuter * 0.8;
      ctx.beginPath();
      ctx.arc(sh.x, sh.y + u * 0.012, u * 0.054, Math.PI * 0.95, Math.PI * 2.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const c1 = { x: chest.x - u * 0.042, y: chest.y - u * 0.03 };
    const c2 = { x: chest.x + u * 0.05, y: chest.y - u * 0.03 };
    ctx.strokeStyle = fighter.palette[2].hex;
    ctx.lineWidth = u * 0.013;
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.quadraticCurveTo(chest.x + u * 0.005, chest.y - u * 0.002, c2.x, c2.y);
    ctx.stroke();

    for (const clasp of [c1, c2]) {
      ctx.fillStyle = fighter.palette[2].hex;
      ctx.strokeStyle = INK_BLACK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(clasp.x, clasp.y, u * 0.022, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fighter.palette[2].highlightHex;
      ctx.beginPath();
      ctx.arc(
        clasp.x + u * 0.005,
        clasp.y - u * 0.005,
        u * 0.007,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  const emblemCenter = { x: chest.x + u * 0.018, y: chest.y - u * 0.012 };
  const emblem = fighter.anatomy.emblemStyle;

  if (emblem === 'dcu-s-shield' || emblem === 'kara-s-tunic') {
    const r = u * (emblem === 'dcu-s-shield' ? 0.054 : 0.046);
    ctx.beginPath();
    ctx.moveTo(emblemCenter.x - r * 0.95, emblemCenter.y - r * 0.62);
    ctx.lineTo(emblemCenter.x + r * 0.95, emblemCenter.y - r * 0.62);
    ctx.lineTo(emblemCenter.x + r * 1.1, emblemCenter.y - r * 0.15);
    ctx.lineTo(emblemCenter.x, emblemCenter.y + r * 0.95);
    ctx.lineTo(emblemCenter.x - r * 1.1, emblemCenter.y - r * 0.15);
    ctx.closePath();
    ctx.fillStyle = fighter.palette[2].hex;
    ctx.fill();
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.3;
    ctx.stroke();

    ctx.strokeStyle = fighter.palette[1].hex;
    ctx.lineWidth = r * 0.42;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(emblemCenter.x + r * 0.55, emblemCenter.y - r * 0.42);
    ctx.lineTo(emblemCenter.x - r * 0.5, emblemCenter.y - r * 0.12);
    ctx.lineTo(emblemCenter.x + r * 0.48, emblemCenter.y + r * 0.35);
    ctx.stroke();
  } else if (emblem === 'f4-emblem') {
    const r = u * 0.038;
    ctx.fillStyle = '#FFF9D9';
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(
      emblemCenter.x + u * 0.012,
      emblemCenter.y - u * 0.008,
      r,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = fighter.palette[1].hex;
    ctx.font = `900 ${Math.round(r * 1.45)}px Bahnschrift, Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('4', emblemCenter.x + u * 0.012, emblemCenter.y - u * 0.004);
  } else if (emblem === 'gl-lantern') {
    const r = u * 0.04;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(emblemCenter.x, emblemCenter.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = fighter.palette[1].hex;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(emblemCenter.x - r * 0.55, emblemCenter.y - r * 0.52);
    ctx.lineTo(emblemCenter.x + r * 0.55, emblemCenter.y - r * 0.52);
    ctx.moveTo(emblemCenter.x - r * 0.55, emblemCenter.y + r * 0.52);
    ctx.lineTo(emblemCenter.x + r * 0.55, emblemCenter.y + r * 0.52);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(emblemCenter.x, emblemCenter.y, r * 0.36, 0, Math.PI * 2);
    ctx.stroke();
  } else if (emblem === 'magneto-collar') {
    for (const ox of [-u * 0.042, u * 0.048]) {
      ctx.fillStyle = fighter.palette[2].hex;
      ctx.strokeStyle = INK_BLACK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(chest.x + ox, chest.y - u * 0.032, u * 0.019, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (emblem === 'bat-symbol') {
    const bx = emblemCenter.x + u * 0.004;
    const by = emblemCenter.y + u * 0.002;
    const bw = u * 0.072;
    const bh = u * 0.034;

    ctx.fillStyle = INK_BLACK;
    ctx.strokeStyle = fighter.palette[2].hex;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(bx, by - bh * 0.55);
    ctx.lineTo(bx + bw * 0.16, by - bh * 0.9);
    ctx.lineTo(bx + bw * 0.26, by - bh * 0.45);
    ctx.lineTo(bx + bw * 0.98, by - bh * 0.65);
    ctx.quadraticCurveTo(
      bx + bw * 0.72,
      by + bh * 0.25,
      bx + bw * 0.48,
      by + bh * 0.55,
    );
    ctx.lineTo(bx, by + bh * 0.95);
    ctx.lineTo(bx - bw * 0.48, by + bh * 0.55);
    ctx.quadraticCurveTo(
      bx - bw * 0.72,
      by + bh * 0.25,
      bx - bw * 0.98,
      by - bh * 0.65,
    );
    ctx.lineTo(bx - bw * 0.26, by - bh * 0.45);
    ctx.lineTo(bx - bw * 0.16, by - bh * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (emblem === 'flash-bolt') {
    const r = u * 0.038;
    ctx.fillStyle = fighter.palette[2].hex;
    ctx.strokeStyle = fighter.palette[1].hex;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(emblemCenter.x, emblemCenter.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = fighter.palette[1].hex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(emblemCenter.x + r * 0.65, emblemCenter.y - r * 0.95);
    ctx.lineTo(emblemCenter.x - r * 0.25, emblemCenter.y - r * 0.05);
    ctx.lineTo(emblemCenter.x + r * 0.22, emblemCenter.y - r * 0.05);
    ctx.lineTo(emblemCenter.x - r * 0.65, emblemCenter.y + r * 0.98);
    ctx.lineTo(emblemCenter.x + r * 0.22, emblemCenter.y + r * 0.12);
    ctx.lineTo(emblemCenter.x - r * 0.2, emblemCenter.y + r * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const beltY = pelvis.y - u * 0.024;
  const beltColor =
    fighter.id === 'green-lantern' ||
    fighter.id === 'magneto' ||
    fighter.id === 'flash'
      ? fighter.palette[1].hex
      : isTorch
        ? '#FF9E1B'
        : fighter.palette[2].hex;

  ctx.fillStyle = beltColor;
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(
    pelvis.x - waistHalf * 1.05,
    beltY - u * 0.016,
    waistHalf * 2.1,
    u * 0.032,
    u * 0.008,
  );
  ctx.fill();
  ctx.stroke();

  if (
    fighter.id === 'cyclops' ||
    fighter.id === 'doom' ||
    fighter.id === 'batman'
  ) {
    for (const px of [-0.68, -0.35, 0.48, 0.78]) {
      ctx.fillStyle = beltColor;
      ctx.beginPath();
      ctx.roundRect(
        pelvis.x + waistHalf * px - u * 0.012,
        beltY - u * 0.02,
        u * 0.022,
        u * 0.038,
        3,
      );
      ctx.fill();
      ctx.stroke();
    }
  }

  if (emblem === 'sentry-buckle') {
    const br = u * 0.034;
    ctx.fillStyle = fighter.palette[2].hex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pelvis.x + u * 0.014, beltY, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK_BLACK;
    ctx.font = `900 ${Math.round(br * 1.38)}px Bahnschrift, Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S', pelvis.x + u * 0.014, beltY + 1);
  } else if (emblem === 'x-bandolier') {
    const br = u * 0.024;
    ctx.fillStyle = fighter.palette[3].hex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(pelvis.x + u * 0.012, beltY, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Three-Model Head & Collar Renderer:
 *  - Model A (Full-Cowl / Helmeted): Doom, Magneto, Batman, The Flash, Cyclops — costume-colored neck & outer dome first, zero leaked skin/ears!
 *  - Model B (Engulfed Elemental Plasma): Human Torch — 3 concentric animated roaring fire layers, zero flesh/crown seam!
 *  - Model C (Open-Collar Smooth Bezier Hair): Sentry, Superman, Supergirl, Green Lantern.
 */
function drawRealisticStageHead(
  ctx: CanvasRenderingContext2D,
  fighter: FighterSpec,
  neck: Vec2,
  u: number,
  timeSec: number,
  inkOuter: number,
  voidIntensity: number,
  headTiltOverrideDeg?: number,
): void {
  const hs = fighter.anatomy.headScale;
  const headR = u * 0.064 * hs;
  const style = fighter.anatomy.headgearStyle;
  const headTilt = headTiltOverrideDeg ?? fighter.posePreset.headTiltDeg;

  const neckTop = {
    x: neck.x + Math.sin(degToRad(headTilt)) * u * 0.014,
    y: neck.y - headR * 0.48,
  };

  // Determine exact neck material per Model A / B / C (NEVER bare flesh on cowled/armored/flame fighters!)
  let neckBase = fighter.anatomy.skinHex;
  let neckDark = fighter.anatomy.skinShadowHex;

  if (style === 'doom-mask-hood') {
    neckBase = fighter.palette[0].hex;
    neckDark = fighter.palette[0].shadowHex;
  } else if (style === 'magneto-helmet') {
    neckBase = fighter.palette[1].hex;
    neckDark = fighter.palette[1].shadowHex;
  } else if (style === 'bat-cowl') {
    neckBase = fighter.palette[1].hex;
    neckDark = fighter.palette[1].shadowHex;
  } else if (style === 'flash-cowl') {
    neckBase = fighter.palette[0].hex;
    neckDark = fighter.palette[0].shadowHex;
  } else if (style === 'ruby-visor') {
    neckBase = fighter.palette[0].hex;
    neckDark = fighter.palette[0].shadowHex;
  } else if (style === 'flame-crown') {
    neckBase = '#FF6A14';
    neckDark = '#C91D06';
  } else if (fighter.id === 'sentry' && voidIntensity > 0.55) {
    neckBase = '#1A0F2E';
    neckDark = '#07030D';
  }

  // Draw integrated Neck / Collar Column
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(neck.x - headR * 0.52, neck.y + headR * 0.18);
  ctx.lineTo(neckTop.x - headR * 0.45, neckTop.y - headR * 0.05);
  ctx.lineTo(neckTop.x + headR * 0.46, neckTop.y - headR * 0.05);
  ctx.lineTo(neck.x + headR * 0.52, neck.y + headR * 0.18);
  ctx.closePath();
  ctx.fillStyle = neckBase;
  ctx.fill();

  ctx.fillStyle = neckDark;
  ctx.beginPath();
  ctx.moveTo(neck.x - headR * 0.52, neck.y + headR * 0.18);
  ctx.lineTo(neckTop.x - headR * 0.45, neckTop.y - headR * 0.05);
  ctx.lineTo(neckTop.x + headR * 0.34, neckTop.y - headR * 0.05);
  ctx.lineTo(neck.x - headR * 0.06, neck.y + headR * 0.16);
  ctx.closePath();
  ctx.fill();

  // Green Lantern & Supergirl high tailored suit collar band around lower half of neck
  if (fighter.id === 'green-lantern' || fighter.id === 'supergirl') {
    ctx.fillStyle =
      fighter.id === 'green-lantern'
        ? fighter.palette[0].hex
        : fighter.palette[0].hex;
    ctx.strokeStyle =
      fighter.id === 'green-lantern'
        ? fighter.palette[1].hex
        : fighter.palette[2].hex;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(neck.x - headR * 0.53, neck.y + headR * 0.16);
    ctx.lineTo(neck.x - headR * 0.48, neck.y - headR * 0.12);
    ctx.lineTo(neck.x + headR * 0.5, neck.y - headR * 0.12);
    ctx.lineTo(neck.x + headR * 0.53, neck.y + headR * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = inkOuter * 0.68;
  ctx.beginPath();
  ctx.moveTo(neck.x - headR * 0.52, neck.y + headR * 0.15);
  ctx.lineTo(neckTop.x - headR * 0.45, neckTop.y - headR * 0.04);
  ctx.moveTo(neck.x + headR * 0.5, neck.y + headR * 0.15);
  ctx.lineTo(neckTop.x + headR * 0.46, neckTop.y - headR * 0.04);
  ctx.stroke();
  ctx.restore();

  const headCenter = {
    x: neckTop.x + headR * 0.06,
    y: neckTop.y - headR * 0.68,
  };

  ctx.save();
  ctx.translate(headCenter.x, headCenter.y);
  ctx.rotate(degToRad(headTilt * 0.5));

  // ============================================================================
  // MODEL B: HUMAN TORCH — LIVING ENGULFED PLASMA FIRE HEAD (ZERO FLESH / EARS!)
  // ============================================================================
  if (style === 'flame-crown') {
    const f1 = Math.sin(timeSec * 7.5) * headR * 0.16;
    const f2 = Math.cos(timeSec * 6.2) * headR * 0.14;

    // 1. Outer Crimson-Orange Roaring Flame Envelope wrapping from under chin up into 4 dynamic fire plumes!
    const outerFire = ctx.createLinearGradient(0, headR * 0.95, 0, -headR * 2.25);
    outerFire.addColorStop(0, '#FF5417');
    outerFire.addColorStop(0.55, '#FF2E08');
    outerFire.addColorStop(1, '#B81404');

    ctx.fillStyle = outerFire;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.86;
    ctx.beginPath();
    ctx.moveTo(headR * 0.32, headR * 0.96);
    // Fiery jaw & cheek licks streaming upward
    ctx.quadraticCurveTo(headR * 0.96, headR * 0.72, headR * 0.94, headR * 0.05);
    ctx.bezierCurveTo(
      headR * 1.15,
      -headR * 0.55,
      headR * 1.05 + f2,
      -headR * 1.25,
      headR * 0.62 - f1,
      -headR * 1.85,
    );
    ctx.quadraticCurveTo(headR * 0.42, -headR * 1.28, headR * 0.34, -headR * 1.15);
    // Central towering torch plume!
    ctx.bezierCurveTo(
      headR * 0.45,
      -headR * 1.65,
      headR * 0.22 + f1,
      -headR * 2.15,
      -headR * 0.05 - f2,
      -headR * 2.32,
    );
    ctx.quadraticCurveTo(-headR * 0.24, -headR * 1.65, -headR * 0.22, -headR * 1.32);
    // Rear swept fire plumes!
    ctx.bezierCurveTo(
      -headR * 0.48,
      -headR * 1.75,
      -headR * 0.85 - f1,
      -headR * 1.95,
      -headR * 0.98 + f2,
      -headR * 1.55,
    );
    ctx.quadraticCurveTo(-headR * 0.75, -headR * 1.12, -headR * 0.82, -headR * 0.85);
    ctx.bezierCurveTo(
      -headR * 1.22,
      -headR * 0.65,
      -headR * 1.18,
      headR * 0.28,
      -headR * 0.42,
      headR * 0.86,
    );
    ctx.quadraticCurveTo(-headR * 0.05, headR * 1.02, headR * 0.32, headR * 0.96);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Mid Solar-Amber Plasma Sculpted Visage (seamless transition into upper flames!)
    const midFire = ctx.createLinearGradient(0, headR * 0.82, 0, -headR * 1.65);
    midFire.addColorStop(0, '#FFF099');
    midFire.addColorStop(0.5, '#FF9A1A');
    midFire.addColorStop(1, '#FF4D0D');

    ctx.fillStyle = midFire;
    ctx.beginPath();
    ctx.moveTo(headR * 0.34, headR * 0.84);
    ctx.quadraticCurveTo(headR * 0.78, headR * 0.58, headR * 0.76, -headR * 0.15);
    ctx.quadraticCurveTo(headR * 0.82, -headR * 0.85, headR * 0.42 - f1 * 0.5, -headR * 1.38);
    ctx.lineTo(headR * 0.16, -headR * 0.95);
    ctx.lineTo(-headR * 0.04 + f1 * 0.5, -headR * 1.68);
    ctx.lineTo(-headR * 0.32, -headR * 0.98);
    ctx.lineTo(-headR * 0.64, -headR * 1.25);
    ctx.quadraticCurveTo(-headR * 0.78, -headR * 0.35, -headR * 0.36, headR * 0.74);
    ctx.closePath();
    ctx.fill();

    // 3. Incandescent White-Hot Inner Plasma Core
    ctx.fillStyle = '#FFF8CC';
    ctx.beginPath();
    ctx.ellipse(headR * 0.24, headR * 0.04, headR * 0.42, headR * 0.62, 0.06, 0, Math.PI * 2);
    ctx.fill();

    // Glowing White-Hot Comic Eyes, Fiery Grin & Vertical Marvel Flame-Striation Lines!
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.5;
    for (const ex of [headR * 0.18, headR * 0.56]) {
      ctx.beginPath();
      ctx.moveTo(ex - headR * 0.14, -headR * 0.19);
      ctx.lineTo(ex + headR * 0.14, -headR * 0.13);
      ctx.lineTo(ex + headR * 0.08, -headR * 0.05);
      ctx.lineTo(ex - headR * 0.12, -headR * 0.09);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Confident blazing grin + vertical flame contour dashes
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(headR * 0.16, headR * 0.42);
    ctx.quadraticCurveTo(headR * 0.42, headR * 0.54, headR * 0.64, headR * 0.36);
    // Vertical flame dashes (no nose/ear lines—pure living comic fire!)
    ctx.moveTo(headR * 0.02, -headR * 0.72);
    ctx.lineTo(headR * 0.02, -headR * 0.36);
    ctx.moveTo(headR * 0.38, -headR * 0.85);
    ctx.lineTo(headR * 0.38, -headR * 0.42);
    ctx.moveTo(-headR * 0.22, -headR * 0.25);
    ctx.lineTo(-headR * 0.22, headR * 0.28);
    ctx.moveTo(headR * 0.32, headR * 0.58);
    ctx.lineTo(headR * 0.32, headR * 0.82);
    ctx.stroke();

    ctx.restore();
    return;
  }

  // ============================================================================
  // MODEL A: SEAMLESS FULL-COWL & FORGED HELMET CONSTRUCTION
  // (Doctor Doom, Magneto, Batman, The Flash, Cyclops — ZERO leaked ears or skin!)
  // ============================================================================
  if (style === 'doom-mask-hood') {
    const hoodGrad = ctx.createLinearGradient(
      -headR * 1.3,
      -headR * 1.6,
      headR,
      headR,
    );
    hoodGrad.addColorStop(0, fighter.palette[0].highlightHex);
    hoodGrad.addColorStop(0.45, fighter.palette[0].hex);
    hoodGrad.addColorStop(1, fighter.palette[0].shadowHex);

    ctx.fillStyle = hoodGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter;
    ctx.beginPath();
    ctx.moveTo(-headR * 1.25, headR * 1.08);
    ctx.quadraticCurveTo(
      -headR * 1.38,
      -headR * 0.55,
      -headR * 0.34,
      -headR * 1.66,
    );
    ctx.lineTo(headR * 0.68, -headR * 1.12);
    ctx.quadraticCurveTo(
      headR * 1.2,
      -headR * 0.18,
      headR * 0.96,
      headR * 1.04,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK_BLACK;
    ctx.beginPath();
    ctx.ellipse(
      headR * 0.16,
      headR * 0.06,
      headR * 0.74,
      headR * 0.9,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    const maskGrad = ctx.createLinearGradient(
      -headR * 0.38,
      -headR * 0.65,
      headR * 0.82,
      headR * 0.75,
    );
    maskGrad.addColorStop(0, fighter.palette[1].shadowHex);
    maskGrad.addColorStop(0.38, fighter.palette[1].hex);
    maskGrad.addColorStop(0.62, fighter.palette[1].highlightHex);
    maskGrad.addColorStop(1, fighter.palette[1].shadowHex);

    ctx.fillStyle = maskGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.35, -headR * 0.62);
    ctx.lineTo(headR * 0.68, -headR * 0.58);
    ctx.lineTo(headR * 0.8, -headR * 0.08);
    ctx.lineTo(headR * 0.74, headR * 0.32);
    ctx.lineTo(headR * 0.44, headR * 0.82);
    ctx.lineTo(-headR * 0.24, headR * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(headR * 0.4, -headR * 0.54);
    ctx.lineTo(headR * 0.46, headR * 0.16);
    ctx.lineTo(headR * 0.28, headR * 0.22);
    ctx.stroke();

    ctx.fillStyle = INK_BLACK;
    ctx.fillRect(-headR * 0.04, -headR * 0.27, headR * 0.32, headR * 0.17);
    ctx.fillRect(headR * 0.42, -headR * 0.27, headR * 0.26, headR * 0.17);

    ctx.fillStyle = fighter.palette[3].hex;
    ctx.fillRect(headR * 0.04, -headR * 0.22, headR * 0.2, headR * 0.09);
    ctx.fillRect(headR * 0.46, -headR * 0.22, headR * 0.18, headR * 0.09);

    ctx.fillStyle = fighter.palette[1].shadowHex;
    ctx.fillRect(headR * 0.06, headR * 0.3, headR * 0.5, headR * 0.32);
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 4; g += 1) {
      const gx = headR * (0.12 + g * 0.12);
      ctx.beginPath();
      ctx.moveTo(gx, headR * 0.32);
      ctx.lineTo(gx, headR * 0.6);
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  if (style === 'magneto-helmet') {
    // 1. Subtle silver-white hair wisps tucked smoothly at the nape ONLY
    ctx.fillStyle = fighter.palette[2].hex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.62;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.78, headR * 0.42);
    ctx.quadraticCurveTo(-headR * 1.12, headR * 0.65, -headR * 1.05, headR * 0.92);
    ctx.quadraticCurveTo(-headR * 0.65, headR * 0.85, -headR * 0.52, headR * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Completely Smooth C1 Forged Crimson Helmet Shell (encloses 100% of cranium & ears!)
    const helmGrad = ctx.createLinearGradient(
      -headR * 1.0,
      -headR * 1.25,
      headR * 0.95,
      headR * 0.8,
    );
    helmGrad.addColorStop(0, fighter.palette[0].shadowHex);
    helmGrad.addColorStop(0.45, fighter.palette[0].hex);
    helmGrad.addColorStop(0.76, fighter.palette[0].highlightHex);
    helmGrad.addColorStop(1, fighter.palette[0].hex);

    ctx.fillStyle = helmGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.9;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.84, headR * 0.64);
    // Smooth spherical dome from nape over crown to front brow crest (zero kinks!)
    ctx.bezierCurveTo(
      -headR * 1.02,
      -headR * 0.55,
      -headR * 0.58,
      -headR * 1.38,
      headR * 0.18,
      -headR * 1.34,
    );
    ctx.bezierCurveTo(
      headR * 0.68,
      -headR * 1.3,
      headR * 0.92,
      -headR * 0.78,
      headR * 0.88,
      -headR * 0.25,
    );
    // Forward cheek/jaw armor flank curving smoothly around face
    ctx.bezierCurveTo(
      headR * 0.86,
      headR * 0.35,
      headR * 0.66,
      headR * 0.86,
      headR * 0.26,
      headR * 0.92,
    );
    ctx.lineTo(-headR * 0.34, headR * 0.82);
    ctx.quadraticCurveTo(-headR * 0.72, headR * 0.76, -headR * 0.84, headR * 0.64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Specular metallic dome highlight arc
    ctx.fillStyle = 'rgba(255, 220, 225, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-headR * 0.04, -headR * 0.88, headR * 0.44, headR * 0.14, -0.22, 0, Math.PI * 2);
    ctx.fill();

    // 3. Inset Contoured Magneto Face Aperture (strictly INSIDE the smooth helmet!)
    const traceAperture = () => {
      ctx.beginPath();
      // Left brow peak -> subtle central M-dip -> right brow peak -> right jaw guard -> chin -> left cheek guard!
      ctx.moveTo(headR * 0.12, -headR * 0.36);
      ctx.lineTo(headR * 0.46, -headR * 0.22); // iconic central nasal bridge crest dip!
      ctx.lineTo(headR * 0.8, -headR * 0.36);
      ctx.lineTo(headR * 0.82, headR * 0.28);
      ctx.lineTo(headR * 0.62, headR * 0.88);
      ctx.lineTo(headR * 0.24, headR * 0.9);
      ctx.lineTo(headR * 0.18, headR * 0.18);
      ctx.closePath();
    };

    traceAperture();
    ctx.fillStyle = fighter.anatomy.skinHex;
    ctx.fill();

    // Deep dramatic helmet brow shadow over upper aperture + glowing white-violet eyes!
    ctx.fillStyle = '#180B24';
    ctx.beginPath();
    ctx.moveTo(headR * 0.12, -headR * 0.36);
    ctx.lineTo(headR * 0.46, -headR * 0.22);
    ctx.lineTo(headR * 0.8, -headR * 0.36);
    ctx.lineTo(headR * 0.81, headR * 0.02);
    ctx.lineTo(headR * 0.16, headR * 0.02);
    ctx.closePath();
    ctx.fill();

    // Glowing mutant eyes inside shadow
    ctx.fillStyle = '#F3D1FF';
    ctx.fillRect(headR * 0.23, -headR * 0.18, headR * 0.18, headR * 0.09);
    ctx.fillRect(headR * 0.56, -headR * 0.18, headR * 0.16, headR * 0.09);

    // Nose shadow & stern mouth inside lower face aperture
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(headR * 0.5, -headR * 0.04);
    ctx.lineTo(headR * 0.6, headR * 0.2);
    ctx.lineTo(headR * 0.44, headR * 0.23);
    ctx.moveTo(headR * 0.32, headR * 0.48);
    ctx.quadraticCurveTo(headR * 0.48, headR * 0.43, headR * 0.64, headR * 0.49);
    ctx.stroke();

    // Flush royal-amethyst metallic trim sealing the aperture perimeter
    traceAperture();
    ctx.strokeStyle = fighter.palette[1].highlightHex;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    traceAperture();
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (style === 'bat-cowl') {
    // 1. Seamless Midnight Bat-Cowl covering 100% of cranium, ears & upper jaw seamlessly into dark neck!
    const cowlGrad = ctx.createLinearGradient(
      -headR * 0.9,
      -headR * 1.9,
      headR * 0.9,
      headR * 0.8,
    );
    cowlGrad.addColorStop(0, fighter.palette[1].shadowHex);
    cowlGrad.addColorStop(0.55, fighter.palette[1].hex);
    cowlGrad.addColorStop(1, fighter.palette[1].highlightHex);

    ctx.fillStyle = cowlGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.88;
    ctx.beginPath();
    // Nape -> rear skull -> twin sleek sharp Bat-ears -> brow -> Bat-nose -> chin/neck wrap!
    ctx.moveTo(-headR * 0.78, headR * 0.78);
    ctx.quadraticCurveTo(-headR * 0.86, -headR * 0.15, -headR * 0.76, -headR * 0.82);
    ctx.lineTo(-headR * 0.56, -headR * 1.94); // rear Bat-ear tip
    ctx.lineTo(-headR * 0.28, -headR * 1.12);
    ctx.lineTo(-headR * 0.08, -headR * 1.84); // front Bat-ear tip
    ctx.lineTo(headR * 0.15, -headR * 1.1);
    ctx.quadraticCurveTo(headR * 0.74, -headR * 1.04, headR * 0.82, -headR * 0.36);
    ctx.lineTo(headR * 0.9, headR * 0.14); // sculpted Bat-cowl nose point
    ctx.lineTo(headR * 0.76, headR * 0.24);
    ctx.lineTo(headR * 0.74, headR * 0.84);
    ctx.quadraticCurveTo(headR * 0.45, headR * 0.96, -headR * 0.78, headR * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Precision Inset Lower-Face Bruce Wayne Jaw & Chin Cutout (zero bare neck!)
    ctx.fillStyle = fighter.anatomy.skinHex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(headR * 0.16, headR * 0.22);
    ctx.lineTo(headR * 0.78, headR * 0.2);
    ctx.lineTo(headR * 0.76, headR * 0.62);
    ctx.quadraticCurveTo(headR * 0.58, headR * 0.92, headR * 0.28, headR * 0.9);
    ctx.lineTo(headR * 0.1, headR * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Under-cowl shadow + grim clenched mouth
    ctx.fillStyle = fighter.anatomy.skinShadowHex;
    ctx.fillRect(headR * 0.17, headR * 0.21, headR * 0.58, headR * 0.09);

    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(headR * 0.28, headR * 0.49);
    ctx.quadraticCurveTo(headR * 0.48, headR * 0.44, headR * 0.66, headR * 0.51);
    ctx.stroke();

    // 3. Glowing White Angular Tactical Bat-Lenses
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(headR * 0.18, -headR * 0.22);
    ctx.lineTo(headR * 0.46, -headR * 0.13);
    ctx.lineTo(headR * 0.2, -headR * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(headR * 0.58, -headR * 0.22);
    ctx.lineTo(headR * 0.8, -headR * 0.14);
    ctx.lineTo(headR * 0.6, -headR * 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (style === 'flash-cowl') {
    // 1. Seamless Speed Force Scarlet Full-Head-and-Chinstrap Cowl (covers ears & neck 100%!)
    const fGrad = ctx.createLinearGradient(
      -headR * 0.85,
      -headR * 1.15,
      headR * 0.85,
      headR * 0.9,
    );
    fGrad.addColorStop(0, fighter.palette[0].shadowHex);
    fGrad.addColorStop(0.5, fighter.palette[0].hex);
    fGrad.addColorStop(1, fighter.palette[0].highlightHex);

    ctx.fillStyle = fGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.86;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.76, headR * 0.74);
    ctx.bezierCurveTo(
      -headR * 0.88,
      -headR * 0.45,
      -headR * 0.58,
      -headR * 1.22,
      headR * 0.16,
      -headR * 1.2,
    );
    ctx.bezierCurveTo(
      headR * 0.66,
      -headR * 1.18,
      headR * 0.86,
      -headR * 0.62,
      headR * 0.86,
      headR * 0.12,
    );
    ctx.lineTo(headR * 0.76, headR * 0.58);
    ctx.quadraticCurveTo(headR * 0.55, headR * 0.94, headR * 0.24, headR * 0.92);
    ctx.lineTo(-headR * 0.76, headR * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Ergonomic Lower-Face Mouth Cutout above Scarlet Chinstrap
    ctx.fillStyle = fighter.anatomy.skinHex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(headR * 0.24, headR * 0.18);
    ctx.lineTo(headR * 0.82, headR * 0.16);
    ctx.lineTo(headR * 0.78, headR * 0.64);
    ctx.quadraticCurveTo(headR * 0.52, headR * 0.78, headR * 0.22, headR * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(headR * 0.34, headR * 0.43);
    ctx.quadraticCurveTo(headR * 0.54, headR * 0.48, headR * 0.7, headR * 0.4);
    ctx.stroke();

    // 3. Sculpted Eye Apertures + Aerodynamic 3D Golden Lightning Ear-Wings
    for (const ex of [headR * 0.28, headR * 0.62]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex, -headR * 0.16, headR * 0.12, headR * 0.065, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1E88FF';
      ctx.beginPath();
      ctx.arc(ex + headR * 0.02, -headR * 0.16, headR * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = fighter.palette[1].hex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.12, -headR * 0.12);
    ctx.lineTo(-headR * 0.92, -headR * 0.58);
    ctx.lineTo(-headR * 0.54, -headR * 0.22);
    ctx.lineTo(-headR * 1.28, -headR * 0.5);
    ctx.lineTo(-headR * 0.34, headR * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (style === 'ruby-visor') {
    // 1. Seamless X-Tactical Cobalt Cowl covering back skull, ears & neck!
    const cGrad = ctx.createLinearGradient(
      -headR * 0.85,
      -headR * 1.1,
      headR * 0.85,
      headR * 0.85,
    );
    cGrad.addColorStop(0, fighter.palette[0].shadowHex);
    cGrad.addColorStop(0.55, fighter.palette[0].hex);
    cGrad.addColorStop(1, fighter.palette[0].highlightHex);

    ctx.fillStyle = cGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.86;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.76, headR * 0.76);
    ctx.bezierCurveTo(
      -headR * 0.86,
      -headR * 0.35,
      -headR * 0.62,
      -headR * 1.12,
      headR * 0.18,
      -headR * 1.1,
    );
    ctx.quadraticCurveTo(headR * 0.78, -headR * 1.05, headR * 0.82, -headR * 0.15);
    ctx.lineTo(headR * 0.72, headR * 0.75);
    ctx.lineTo(-headR * 0.76, headR * 0.76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Inset Lower-Face Scott Summers Jaw/Mouth Opening (ears & neck stay sealed in cobalt cowl!)
    ctx.fillStyle = fighter.anatomy.skinHex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(headR * 0.14, headR * 0.02);
    ctx.lineTo(headR * 0.82, headR * 0.02);
    ctx.lineTo(headR * 0.86, headR * 0.14);
    ctx.lineTo(headR * 0.76, headR * 0.56);
    ctx.quadraticCurveTo(headR * 0.58, headR * 0.92, headR * 0.28, headR * 0.9);
    ctx.lineTo(headR * 0.06, headR * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(headR * 0.54, headR * 0.06);
    ctx.lineTo(headR * 0.66, headR * 0.18);
    ctx.lineTo(headR * 0.46, headR * 0.2);
    ctx.moveTo(headR * 0.28, headR * 0.46);
    ctx.quadraticCurveTo(headR * 0.48, headR * 0.42, headR * 0.66, headR * 0.48);
    ctx.stroke();

    // 3. Smooth Flowing Wind-Swept Auburn Hair Locks above open-top cowl
    const hairGrad = ctx.createLinearGradient(
      -headR * 0.65,
      -headR * 1.45,
      headR * 0.85,
      -headR * 0.65,
    );
    hairGrad.addColorStop(0, '#4A220E');
    hairGrad.addColorStop(0.55, '#7E4122');
    hairGrad.addColorStop(1, '#B5653B');

    ctx.fillStyle = hairGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.76;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.64, -headR * 0.68);
    ctx.bezierCurveTo(
      -headR * 0.58,
      -headR * 1.35,
      -headR * 0.05,
      -headR * 1.48,
      headR * 0.36,
      -headR * 1.32,
    );
    ctx.quadraticCurveTo(headR * 0.68, -headR * 1.36, headR * 0.88, -headR * 1.02);
    ctx.quadraticCurveTo(headR * 0.72, -headR * 0.72, headR * 0.56, -headR * 0.66);
    ctx.quadraticCurveTo(0, -headR * 0.76, -headR * 0.64, -headR * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Flush Machined Titanium Ruby-Quartz Visor
    const visorGrad = ctx.createLinearGradient(
      -headR * 0.32,
      -headR * 0.36,
      headR * 0.92,
      headR * 0.06,
    );
    visorGrad.addColorStop(0, fighter.palette[2].shadowHex);
    visorGrad.addColorStop(0.5, fighter.palette[2].highlightHex);
    visorGrad.addColorStop(1, fighter.palette[2].hex);

    ctx.fillStyle = visorGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.roundRect(
      -headR * 0.32,
      -headR * 0.34,
      headR * 1.24,
      headR * 0.38,
      headR * 0.1,
    );
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = fighter.palette[3].hex;
    ctx.fillRect(headR * 0.04, -headR * 0.21, headR * 0.84, headR * 0.15);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(headR * 0.18, -headR * 0.16, headR * 0.62, headR * 0.05);

    ctx.strokeStyle = fighter.palette[3].hex;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(headR * 0.88, -headR * 0.13);
    ctx.lineTo(headR * 1.8, -headR * 0.13);
    ctx.stroke();

    ctx.restore();
    return;
  }

  // ============================================================================
  // MODEL C: OPEN-COLLAR HEROES WITH SMOOTH BEZIER HAIR
  // (Sentry, Superman, Supergirl, Green Lantern)
  // ============================================================================
  const isFemale = fighter.id === 'supergirl';
  const sway = Math.sin(timeSec * 3.2) * headR * 0.12;

  // 1. Smooth Continuous S-Wave Back Hair Volume (Sentry & Supergirl — NO stiff spikes!)
  if (style === 'flowing-mane') {
    const hairGrad = ctx.createLinearGradient(
      -headR * 1.85,
      -headR * 1.1,
      headR * 0.3,
      headR * 1.45,
    );
    if (voidIntensity > 0.5) {
      hairGrad.addColorStop(0, '#0C0517');
      hairGrad.addColorStop(0.6, '#261142');
      hairGrad.addColorStop(1, '#4A1F7A');
    } else {
      hairGrad.addColorStop(0, fighter.palette[0].highlightHex);
      hairGrad.addColorStop(0.45, fighter.palette[0].hex);
      hairGrad.addColorStop(1, fighter.palette[0].shadowHex);
    }

    ctx.fillStyle = hairGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.84;
    ctx.beginPath();
    ctx.moveTo(0, -headR * 1.15);
    // Lush rounded S-curve waves draping smoothly onto Sentry's shoulders!
    ctx.bezierCurveTo(
      -headR * 1.15,
      -headR * 1.25,
      -headR * 1.45,
      -headR * 0.25,
      -headR * 1.72 + sway,
      headR * 0.45,
    );
    ctx.bezierCurveTo(
      -headR * 1.88 + sway,
      headR * 0.92,
      -headR * 1.42 + sway,
      headR * 1.42,
      -headR * 0.82 + sway * 0.5,
      headR * 1.36,
    );
    ctx.bezierCurveTo(
      -headR * 0.45,
      headR * 1.32,
      -headR * 0.15,
      headR * 1.05,
      headR * 0.1,
      headR * 0.78,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Smooth interior wave ribbon ink lines
    ctx.lineWidth = Math.max(1.0, inkOuter * 0.26);
    ctx.beginPath();
    ctx.moveTo(-headR * 0.68, -headR * 0.55);
    ctx.bezierCurveTo(
      -headR * 1.15,
      headR * 0.05,
      -headR * 1.35 + sway,
      headR * 0.65,
      -headR * 1.02 + sway,
      headR * 1.18,
    );
    ctx.stroke();
  } else if (style === 'windswept-blonde') {
    const karaGrad = ctx.createLinearGradient(
      -headR * 1.95,
      -headR * 0.9,
      headR * 0.4,
      headR * 0.8,
    );
    karaGrad.addColorStop(0, fighter.palette[2].highlightHex);
    karaGrad.addColorStop(0.5, fighter.palette[2].hex);
    karaGrad.addColorStop(1, fighter.palette[2].shadowHex);

    ctx.fillStyle = karaGrad;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.82;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.05, -headR * 1.12);
    ctx.bezierCurveTo(
      -headR * 1.15,
      -headR * 1.22,
      -headR * 1.65,
      -headR * 0.65,
      -headR * 2.02 + sway,
      -headR * 0.05,
    );
    ctx.bezierCurveTo(
      -headR * 1.85 + sway,
      headR * 0.48,
      -headR * 1.25 + sway,
      headR * 0.88,
      -headR * 0.22,
      headR * 0.65,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2. Sculpted 3/4 Human Cranium, Jawline & Ear
  const skinBase =
    fighter.id === 'sentry' && voidIntensity > 0.55
      ? '#1A0F2E'
      : fighter.anatomy.skinHex;
  const skinShadow =
    fighter.id === 'sentry' && voidIntensity > 0.55
      ? '#07030D'
      : fighter.anatomy.skinShadowHex;

  const traceCranium34 = () => {
    ctx.beginPath();
    ctx.moveTo(-headR * 0.72, -headR * 0.48);
    ctx.bezierCurveTo(
      -headR * 0.68,
      -headR * 1.16,
      headR * 0.48,
      -headR * 1.18,
      headR * 0.74,
      -headR * 0.48,
    );
    ctx.lineTo(headR * 0.78, -headR * 0.24);
    ctx.lineTo(headR * 0.72, -headR * 0.12);
    ctx.lineTo(headR * (isFemale ? 0.84 : 0.88), headR * 0.12);
    ctx.lineTo(headR * 0.76, headR * 0.24);
    ctx.lineTo(headR * (isFemale ? 0.72 : 0.76), headR * 0.54);
    ctx.quadraticCurveTo(
      headR * 0.62,
      headR * (isFemale ? 0.88 : 0.94),
      headR * 0.34,
      headR * (isFemale ? 0.9 : 0.95),
    );
    ctx.lineTo(-headR * 0.3, headR * 0.74);
    ctx.quadraticCurveTo(
      -headR * 0.78,
      headR * 0.32,
      -headR * 0.72,
      -headR * 0.48,
    );
    ctx.closePath();
  };

  const faceGrad = ctx.createLinearGradient(
    -headR * 0.75,
    0,
    headR * 0.85,
    0,
  );
  faceGrad.addColorStop(0, skinShadow);
  faceGrad.addColorStop(0.44, skinBase);
  faceGrad.addColorStop(1, skinBase);

  traceCranium34();
  ctx.fillStyle = faceGrad;
  ctx.fill();

  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.moveTo(-headR * 0.72, -headR * 0.48);
  ctx.lineTo(-headR * 0.06, -headR * 0.98);
  ctx.lineTo(-headR * 0.02, -headR * 0.05);
  ctx.lineTo(headR * 0.28, headR * 0.26);
  ctx.lineTo(-headR * 0.05, headR * 0.48);
  ctx.lineTo(-headR * 0.3, headR * 0.74);
  ctx.quadraticCurveTo(
    -headR * 0.78,
    headR * 0.32,
    -headR * 0.72,
    -headR * 0.48,
  );
  ctx.closePath();
  ctx.fill();

  traceCranium34();
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = inkOuter * 0.88;
  ctx.stroke();

  if (style !== 'flowing-mane') {
    ctx.fillStyle = skinBase;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = Math.max(1.2, inkOuter * 0.42);
    ctx.beginPath();
    ctx.ellipse(
      -headR * 0.34,
      headR * 0.04,
      headR * 0.16,
      headR * 0.27,
      -0.12,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
  }

  ctx.lineWidth = Math.max(1.05, inkOuter * 0.3);
  ctx.beginPath();
  ctx.moveTo(headR * 0.5, -headR * 0.2);
  ctx.lineTo(headR * 0.66, headR * 0.14);
  ctx.lineTo(headR * 0.42, headR * 0.18);
  ctx.moveTo(headR * 0.22, headR * 0.43);
  ctx.quadraticCurveTo(headR * 0.44, headR * 0.4, headR * 0.64, headR * 0.43);
  ctx.moveTo(headR * 0.34, headR * 0.56);
  ctx.lineTo(headR * 0.5, headR * 0.56);
  ctx.stroke();

  // 3. Almond Eyes & Brows
  const isGlowing =
    fighter.id === 'green-lantern' ||
    fighter.id === 'supergirl' ||
    fighter.id === 'sentry';

  const irisColor =
    fighter.id === 'superman'
      ? '#2979FF'
      : fighter.id === 'green-lantern' || fighter.id === 'supergirl'
        ? fighter.palette[3].hex
        : voidIntensity > 0.45
          ? '#D49BFF'
          : '#FFE47A';

  for (const eye of [
    { x: headR * 0.22, y: -headR * 0.16, w: headR * 0.22 },
    { x: headR * 0.6, y: -headR * 0.17, w: headR * 0.17 },
  ]) {
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = Math.max(1.4, inkOuter * 0.38);
    ctx.beginPath();
    ctx.moveTo(eye.x - eye.w * 0.6, eye.y - headR * 0.11);
    ctx.lineTo(eye.x + eye.w * 0.65, eye.y - headR * 0.07);
    ctx.stroke();

    ctx.fillStyle = isGlowing ? irisColor : '#F7FAFF';
    ctx.lineWidth = Math.max(1.1, inkOuter * 0.28);
    ctx.beginPath();
    ctx.ellipse(
      eye.x,
      eye.y,
      eye.w * 0.55,
      headR * 0.065,
      -0.05,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();

    if (!isGlowing) {
      ctx.fillStyle = irisColor;
      ctx.beginPath();
      ctx.arc(eye.x + eye.w * 0.08, eye.y, headR * 0.052, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK_BLACK;
      ctx.beginPath();
      ctx.arc(eye.x + eye.w * 0.1, eye.y, headR * 0.026, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(
      eye.x + eye.w * 0.14,
      eye.y - headR * 0.02,
      headR * 0.018,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // 4. Smooth Top & Temple Hair Architecture (completely seals cranium seam!)
  if (style === 'krypton-curl') {
    ctx.fillStyle = '#0F1522';
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.76;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.78, headR * 0.12);
    ctx.bezierCurveTo(
      -headR * 0.96,
      -headR * 1.12,
      -headR * 0.18,
      -headR * 1.34,
      headR * 0.8,
      -headR * 0.64,
    );
    ctx.lineTo(headR * 0.34, -headR * 0.56);
    ctx.lineTo(-headR * 0.24, -headR * 0.42);
    ctx.lineTo(-headR * 0.36, -headR * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2B4C7E';
    ctx.beginPath();
    ctx.ellipse(
      -headR * 0.1,
      -headR * 0.9,
      headR * 0.34,
      headR * 0.1,
      -0.2,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(headR * 0.52, -headR * 0.64);
    ctx.bezierCurveTo(
      headR * 0.78,
      -headR * 0.44,
      headR * 0.38,
      -headR * 0.24,
      headR * 0.64,
      -headR * 0.14,
    );
    ctx.stroke();
  } else if (style === 'tactical-fade') {
    ctx.fillStyle = '#111419';
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.76;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.75, -headR * 0.22);
    ctx.lineTo(-headR * 0.74, -headR * 1.12);
    ctx.quadraticCurveTo(0, -headR * 1.24, headR * 0.68, -headR * 1.06);
    ctx.lineTo(headR * 0.7, -headR * 0.56);
    ctx.lineTo(-headR * 0.22, -headR * 0.52);
    ctx.lineTo(-headR * 0.32, -headR * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'flowing-mane') {
    // Sentry: voluminous parted wavy golden locks framing temples & cheek!
    const frontMane = ctx.createLinearGradient(
      -headR * 0.9,
      -headR * 1.35,
      headR * 0.9,
      headR * 0.85,
    );
    if (voidIntensity > 0.5) {
      frontMane.addColorStop(0, '#36185C');
      frontMane.addColorStop(1, '#120721');
    } else {
      frontMane.addColorStop(0, fighter.palette[0].highlightHex);
      frontMane.addColorStop(0.55, fighter.palette[0].hex);
      frontMane.addColorStop(1, fighter.palette[0].shadowHex);
    }

    ctx.fillStyle = frontMane;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.74;
    ctx.beginPath();
    // Crown volume -> forward golden wave sweeping over forehead -> temple side-lock draping down past ear/jaw!
    ctx.moveTo(-headR * 0.76, -headR * 0.35);
    ctx.bezierCurveTo(
      -headR * 0.72,
      -headR * 1.38,
      headR * 0.42,
      -headR * 1.42,
      headR * 0.86,
      -headR * 0.52,
    );
    ctx.quadraticCurveTo(headR * 0.52, -headR * 0.44, headR * 0.24, -headR * 0.68);
    // Side framing lock sweeping smoothly down over ear & cheek corner!
    ctx.bezierCurveTo(
      -headR * 0.08,
      -headR * 0.42,
      -headR * 0.05,
      headR * 0.35,
      -headR * 0.28 + sway * 0.4,
      headR * 0.95,
    );
    ctx.bezierCurveTo(
      -headR * 0.68,
      headR * 0.72,
      -headR * 0.82,
      headR * 0.18,
      -headR * 0.76,
      -headR * 0.35,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Supergirl: smooth lifted side-parted blonde wave framing brow & temple
    const kFront = ctx.createLinearGradient(
      -headR * 0.8,
      -headR * 1.32,
      headR * 0.85,
      headR * 0.3,
    );
    kFront.addColorStop(0, fighter.palette[2].highlightHex);
    kFront.addColorStop(0.6, fighter.palette[2].hex);
    kFront.addColorStop(1, fighter.palette[2].shadowHex);

    ctx.fillStyle = kFront;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = inkOuter * 0.72;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.74, -headR * 0.32);
    ctx.bezierCurveTo(
      -headR * 0.65,
      -headR * 1.34,
      headR * 0.38,
      -headR * 1.36,
      headR * 0.84,
      -headR * 0.54,
    );
    ctx.quadraticCurveTo(headR * 0.46, -headR * 0.42, headR * 0.12, -headR * 0.68);
    ctx.quadraticCurveTo(-headR * 0.24, -headR * 0.42, -headR * 0.32, headR * 0.12);
    ctx.lineTo(-headR * 0.74, -headR * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawForegroundConstructsAndVfx(
  ctx: CanvasRenderingContext2D,
  fighter: FighterSpec,
  frontWrist: Vec2,
  backWrist: Vec2,
  chest: Vec2,
  u: number,
  timeSec: number,
): void {
  const aura = fighter.anatomy.auraStyle;

  if (aura === 'arcane-emerald') {
    ctx.save();
    ctx.translate(frontWrist.x + u * 0.024, frontWrist.y + u * 0.01);
    ctx.rotate(timeSec * 1.4);
    const r = u * 0.084;

    const glow = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.2);
    glow.addColorStop(0, 'rgba(62, 255, 143, 0.36)');
    glow.addColorStop(1, 'rgba(62, 255, 143, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = fighter.palette[3].hex;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = fighter.palette[3].hex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(backWrist.x, backWrist.y, u * 0.022, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (aura === 'hardlight-grid') {
    ctx.save();
    const shieldCenter = {
      x: frontWrist.x + u * 0.095,
      y: frontWrist.y - u * 0.01,
    };
    ctx.translate(shieldCenter.x, shieldCenter.y);

    const hexR = u * 0.106;
    ctx.fillStyle = 'rgba(36, 255, 153, 0.22)';
    ctx.strokeStyle = fighter.palette[3].hex;
    ctx.lineWidth = 3.0;

    const buildHex = (radius: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + timeSec * 0.45;
        const px = Math.cos(a) * radius * 0.72;
        const py = Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    buildHex(hexR);
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 1.6;
    buildHex(hexR * 0.56);
    ctx.stroke();

    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.0;
    buildHex(hexR * 1.05);
    ctx.stroke();
    ctx.restore();

    const pod = {
      x: chest.x - u * 0.17,
      y: chest.y - u * 0.28 + Math.sin(timeSec * 2.8) * u * 0.02,
    };
    ctx.save();
    ctx.fillStyle = fighter.palette[3].hex;
    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(pod.x - u * 0.045, pod.y);
    ctx.lineTo(pod.x, pod.y - u * 0.036);
    ctx.lineTo(pod.x + u * 0.068, pod.y - u * 0.012);
    ctx.lineTo(pod.x + u * 0.068, pod.y + u * 0.012);
    ctx.lineTo(pod.x, pod.y + u * 0.036);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (aura === 'magnetic-orbs') {
    const orbs = [
      {
        cx: frontWrist.x + u * 0.085,
        cy: frontWrist.y - u * 0.06,
        r: u * 0.036,
        speed: 2.2,
      },
      {
        cx: chest.x - u * 0.2,
        cy: chest.y - u * 0.22,
        r: u * 0.03,
        speed: 2.8,
      },
      {
        cx: chest.x + u * 0.19,
        cy: chest.y - u * 0.26,
        r: u * 0.026,
        speed: 3.1,
      },
    ];

    for (let i = 0; i < orbs.length; i += 1) {
      const o = orbs[i]!;
      const oy = o.cy + Math.sin(timeSec * o.speed + i * 1.8) * u * 0.022;

      ctx.save();
      ctx.translate(o.cx, oy);
      ctx.rotate(timeSec * 1.6 + i);
      ctx.strokeStyle = fighter.palette[3].hex;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, o.r * 1.75, o.r * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const sphereGrad = ctx.createRadialGradient(
        o.cx - o.r * 0.3,
        oy - o.r * 0.3,
        o.r * 0.1,
        o.cx,
        oy,
        o.r,
      );
      sphereGrad.addColorStop(0, '#FFFFFF');
      sphereGrad.addColorStop(0.5, fighter.palette[2].hex);
      sphereGrad.addColorStop(1, fighter.palette[2].shadowHex);

      ctx.fillStyle = sphereGrad;
      ctx.strokeStyle = INK_BLACK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(o.cx, oy, o.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (aura === 'bat-gadgets') {
    const bx = frontWrist.x + u * 0.07;
    const by = frontWrist.y - u * 0.02;
    ctx.save();
    ctx.strokeStyle = fighter.palette[3].hex;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(
      bx,
      by,
      u * (0.032 + Math.sin(timeSec * 4) * 0.006),
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  } else if (aura === 'speed-force') {
    ctx.save();
    const anchors = [
      { x: frontWrist.x + u * 0.03, y: frontWrist.y },
      { x: chest.x + u * 0.06, y: -u * 0.06 },
    ];
    for (let i = 0; i < anchors.length; i += 1) {
      const a = anchors[i]!;
      const flick = Math.cos(timeSec * 16 + i * 3.1) * u * 0.022;
      ctx.strokeStyle = INK_BLACK;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(a.x - u * 0.08, a.y + u * 0.02);
      ctx.lineTo(a.x - u * 0.02, a.y - u * 0.03 + flick);
      ctx.lineTo(a.x + u * 0.03, a.y + u * 0.015);
      ctx.lineTo(a.x + u * 0.1, a.y - u * 0.035 - flick);
      ctx.stroke();

      ctx.strokeStyle = '#FFD014';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
    ctx.restore();
  } else if (aura === 'supernova-fire') {
    // Foreground glowing plasma fireball orbs around Human Torch's hands & rising diamond ember sparks!
    ctx.save();
    for (const wPt of [frontWrist, backWrist]) {
      const pulseR = u * (0.048 + Math.sin(timeSec * 8 + wPt.x) * 0.007);
      const orbG = ctx.createRadialGradient(
        wPt.x,
        wPt.y,
        pulseR * 0.15,
        wPt.x,
        wPt.y,
        pulseR,
      );
      orbG.addColorStop(0, 'rgba(255, 252, 215, 0.9)');
      orbG.addColorStop(0.55, 'rgba(255, 130, 24, 0.65)');
      orbG.addColorStop(1, 'rgba(255, 65, 12, 0)');
      ctx.fillStyle = orbG;
      ctx.beginPath();
      ctx.arc(wPt.x, wPt.y, pulseR, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 10; i += 1) {
      const progress = (timeSec * 0.75 + i * 0.137) % 1;
      const angleSeed = Math.sin(i * 7.3) * 0.24;
      const px = chest.x + angleSeed * u + Math.sin(timeSec * 3 + i) * u * 0.03;
      const py = u * 0.02 - progress * u * 0.98;
      const size = u * (0.024 * (1 - progress * 0.55));

      ctx.fillStyle = i % 2 === 0 ? '#FFF4B8' : '#FF9E1B';
      ctx.strokeStyle = INK_BLACK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py - size);
      ctx.lineTo(px + size * 0.7, py);
      ctx.lineTo(px, py + size);
      ctx.lineTo(px - size * 0.7, py);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawJointSocketCap(
  ctx: CanvasRenderingContext2D,
  center: Vec2,
  radius: number,
  fillHex: string,
  highlightHex: string,
  inkWidth: number,
): void {
  ctx.save();
  ctx.fillStyle = fillHex;
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = inkWidth * 0.72;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = highlightHex;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.arc(
    center.x + radius * 0.2,
    center.y - radius * 0.2,
    radius * 0.42,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();
}

/**
 * Full-Body Contour-Hugging Living Flame Sheath for Human Torch:
 * Wraps tight, flickering cel-shaded flame tongues directly along Johnny's legs,
 * thighs, torso flanks, shoulders, and arms so his entire body is on fire with zero bulky beam behind him.
 */
function drawTorchFullBodyFlameSheath(
  ctx: CanvasRenderingContext2D,
  u: number,
  timeSec: number,
  segments: Array<{ a: Vec2; b: Vec2; radius: number; seed: number }>,
  inkOuter: number,
): void {
  ctx.save();
  for (const seg of segments) {
    const dx = seg.b.x - seg.a.x;
    const dy = seg.b.y - seg.a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    for (let k = 0; k < 3; k += 1) {
      const t = 0.2 + k * 0.3;
      const side = (k + seg.seed) % 2 === 0 ? 1 : -1;
      const phase = timeSec * 8.4 + seg.seed * 1.7 + k * 2.1;
      const flick = Math.sin(phase) * u * 0.012;

      const bx = seg.a.x + dx * t + nx * side * (seg.radius * 0.86);
      const by = seg.a.y + dy * t + ny * side * (seg.radius * 0.86);
      const tipH = u * (0.056 + Math.cos(phase) * 0.014);
      const halfW = u * 0.017;

      ctx.beginPath();
      ctx.moveTo(bx - halfW, by + u * 0.008);
      ctx.quadraticCurveTo(
        bx - halfW * 1.2 + flick,
        by - tipH * 0.52,
        bx + side * u * 0.01 + flick,
        by - tipH,
      );
      ctx.quadraticCurveTo(
        bx + halfW * 1.2 + flick * 0.5,
        by - tipH * 0.45,
        bx + halfW,
        by + u * 0.008,
      );
      ctx.closePath();

      ctx.fillStyle = k % 2 === 0 ? '#FF6A14' : '#FFF2A6';
      ctx.fill();
      ctx.strokeStyle = INK_BLACK;
      ctx.lineWidth = Math.max(1.5, inkOuter * 0.44);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCombatStateVfxLayer(
  ctx: CanvasRenderingContext2D,
  fighter: FighterSpec,
  anim: AnimatedPoseSample,
  chest: Vec2,
  neck: Vec2,
  frontElbow: Vec2,
  frontWrist: Vec2,
  backWrist: Vec2,
  frontAnkle: Vec2,
  u: number,
): void {
  const energyHex = fighter.palette[3].hex;
  const accentHex = fighter.palette[2].hex;

  // 0. Green Lantern Hard-Light Siege Railgun Barrel Construct (Lv.3 Emerald Artillery)
  if (anim.showConstructRailgun) {
    ctx.save();
    const dx = frontWrist.x - frontElbow.x;
    const dy = frontWrist.y - frontElbow.y;
    const ang = Math.atan2(dy, dx);
    ctx.translate(frontElbow.x, frontElbow.y);
    ctx.rotate(ang);

    ctx.fillStyle = 'rgba(36, 255, 153, 0.28)';
    ctx.strokeStyle = '#24FF99';
    ctx.lineWidth = 3;
    ctx.fillRect(-u * 0.02, -u * 0.075, u * 0.34, u * 0.15);
    ctx.strokeRect(-u * 0.02, -u * 0.075, u * 0.34, u * 0.15);

    // Inner railgun barrel rails & targeting ring
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(u * 0.02, -u * 0.032);
    ctx.lineTo(u * 0.34, -u * 0.032);
    ctx.moveTo(u * 0.02, u * 0.032);
    ctx.lineTo(u * 0.34, u * 0.032);
    ctx.stroke();
    ctx.restore();
  }

  // 0B. Startup & Active Muzzle / Palm / Visor Energy Charge Seal (Magneto hand orb, Doom mandala, Cyclops visor glint!)
  if (anim.muzzleChargeAlpha > 0.05 && anim.muzzleAnchor !== 'none') {
    const hs = fighter.anatomy.headScale;
    const headR = u * 0.064 * hs;
    const headTilt = anim.headTiltDeg;
    const neckTop = {
      x: neck.x + Math.sin(degToRad(headTilt)) * u * 0.014,
      y: neck.y - headR * 0.48,
    };
    const headCenter = {
      x: neckTop.x + headR * 0.06,
      y: neckTop.y - headR * 0.68,
    };

    let mx = frontWrist.x + u * 0.035;
    let my = frontWrist.y;
    if (anim.muzzleAnchor === 'both-hands') {
      mx = (frontWrist.x + backWrist.x) * 0.5 + u * 0.04;
      my = (frontWrist.y + backWrist.y) * 0.5;
    } else if (anim.muzzleAnchor === 'visor-eyes') {
      const rot = degToRad(headTilt * 0.5);
      const lx = fighter.id === 'cyclops' ? headR * 0.88 : headR * 0.68;
      const ly = fighter.id === 'cyclops' ? -headR * 0.135 : -headR * 0.15;
      mx = headCenter.x + lx * Math.cos(rot) - ly * Math.sin(rot);
      my = headCenter.y + lx * Math.sin(rot) + ly * Math.cos(rot);
    } else if (anim.muzzleAnchor === 'mouth') {
      mx = headCenter.x + headR * 0.66;
      my = headCenter.y + headR * 0.44;
    } else if (
      anim.muzzleAnchor === 'chest' ||
      anim.muzzleAnchor === 'self-body'
    ) {
      mx = chest.x + u * 0.04;
      my = chest.y;
    }

    ctx.save();
    ctx.globalAlpha = anim.muzzleChargeAlpha;
    const r =
      u *
      (anim.muzzleAnchor === 'visor-eyes' ? 0.046 : 0.078) *
      (0.75 + anim.muzzleChargeAlpha * 0.35);

    const g = ctx.createRadialGradient(mx, my, r * 0.1, mx, my, r * 1.4);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.5, energyHex);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, r * 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = energyHex;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(mx, my, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 1. Level-3 Super / Victory Charge Rings
  if (anim.chargeAuraAlpha > 0.05) {
    ctx.save();
    ctx.globalAlpha = anim.chargeAuraAlpha;
    const pulseR = u * (0.36 + Math.sin(anim.frameIndex * 0.65) * 0.04);
    ctx.strokeStyle = energyHex;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(chest.x, chest.y, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(chest.x, chest.y, pulseR * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 2. Active Melee Motion Slash Smear Arcs
  if (anim.slashKind !== 'none') {
    ctx.save();
    const isFootAttack =
      anim.slashKind === 'dive' ||
      (anim.slashKind === 'uppercut' &&
        (fighter.id === 'flash' || fighter.id === 'supergirl'));
    const anchor = isFootAttack ? frontAnkle : frontWrist;
    const r =
      anim.slashKind === 'light'
        ? u * 0.16
        : anim.slashKind === 'super'
          ? u * 0.34
          : u * 0.24;
    const startAng =
      anim.slashKind === 'uppercut'
        ? -Math.PI * 0.85
        : anim.slashKind === 'dive'
          ? -Math.PI * 0.15
          : -Math.PI * 0.55;
    const endAng =
      anim.slashKind === 'uppercut'
        ? -Math.PI * 0.05
        : anim.slashKind === 'dive'
          ? Math.PI * 0.55
          : Math.PI * 0.35;

    ctx.strokeStyle = INK_BLACK;
    ctx.lineWidth = anim.slashKind === 'light' ? 9 : 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, r, startAng, endAng);
    ctx.stroke();

    ctx.strokeStyle = energyHex;
    ctx.lineWidth = anim.slashKind === 'light' ? 5 : 8;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, r, startAng, endAng);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, r, startAng + 0.12, endAng - 0.12);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Standing Block Hexagonal Guard Barrier
  if (anim.showGuardShield) {
    ctx.save();
    const gx = chest.x + u * 0.19;
    const gy = chest.y + u * 0.02;
    const gr = u * 0.22;

    ctx.fillStyle = 'rgba(99, 245, 255, 0.22)';
    ctx.strokeStyle = '#63F5FF';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const px = gx + Math.cos(a) * gr * 0.58;
      const py = gy + Math.sin(a) * gr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 4. Hitstun Impact Flash Ring
  if (anim.hitFlashAlpha > 0.05) {
    ctx.save();
    ctx.globalAlpha = anim.hitFlashAlpha;
    ctx.strokeStyle = '#FF3859';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(chest.x, chest.y, u * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFighterCore(
  ctx: CanvasRenderingContext2D,
  fighter: FighterSpec,
  options: FighterRenderOptions,
  voidIntensity: number,
): void {
  const {
    timeSec,
    baseUnitPx,
    halftoneMode,
    lightingPreset,
    silhouetteMode,
    poseOverride: anim,
  } = options;
  const anatomy = fighter.anatomy;
  const pose = fighter.posePreset;
  const theme = LIGHTING_THEMES[lightingPreset];
  const halftonePattern =
    halftoneMode && !silhouetteMode ? getHalftonePattern(ctx, 'dark') : null;

  const u = baseUnitPx * RIG_HEIGHT_NORM * anatomy.scaleRatio;
  const inkOuter = Math.max(3.4, (u / 280) * 4.2);
  const inkOverlap = inkOuter * 0.78;
  const isMetallicSuit = fighter.id === 'doom' || fighter.id === 'magneto';
  const isFlameFighter = fighter.id === 'torch';
  const isArmoredFighter =
    fighter.id === 'doom' ||
    fighter.id === 'magneto' ||
    fighter.id === 'batman' ||
    fighter.id === 'green-lantern';

  ctx.save();
  if (anim) {
    const rootDx = anim.rootOffsetX_U * u;
    const rootDy = -anim.rootOffsetY_U * u;
    ctx.translate(rootDx, rootDy);
    if (Math.abs(anim.bodyRotationDeg) > 0.1) {
      const pivotY = -u * 0.36;
      ctx.translate(0, pivotY);
      ctx.rotate(degToRad(anim.bodyRotationDeg));
      ctx.translate(0, -pivotY);
    }
    if (
      Math.abs(anim.squashX - 1) > 0.004 ||
      Math.abs(anim.squashY - 1) > 0.004
    ) {
      ctx.scale(anim.squashX, anim.squashY);
    }
  }

  const breathWeight = anim && anim.stateId !== 'idle' ? 0.25 : 1.0;
  const breathPhase =
    timeSec * Math.PI * 2 * pose.breathSpeedHz + fighter.order * 0.85;
  const breath = Math.sin(breathPhase) * breathWeight;
  const breathPx = breath * pose.breathAmplitudePx * (u / 280);

  const isHovering = anatomy.hoverBasePx > 0.5;
  const hoverOffset = isHovering
    ? -(
        anatomy.hoverBasePx +
        Math.sin(timeSec * 2.5 + fighter.order * 1.1) *
          anatomy.hoverAmplitudePx *
          breathWeight
      ) *
      (u / 280)
    : 0;

  const legSpan = u * 0.445 * anatomy.legRatio;
  const thighLen = legSpan * 0.52;
  const shinLen = legSpan * 0.48;

  const crouchPx = anatomy.crouchOffset * (u / 280);
  const pelvisBaseY =
    -legSpan * 0.94 +
    crouchPx +
    hoverOffset +
    (isHovering ? 0 : breathPx * 0.7);
  const pelvis: Vec2 = { x: 0, y: pelvisBaseY };

  const torsoLen = u * 0.268;
  const activeTorsoTilt = anim ? anim.torsoTiltDeg : pose.torsoTiltDeg;
  const torsoTiltRad = degToRad(activeTorsoTilt + breath * 1.2);
  const chest: Vec2 = {
    x: pelvis.x + Math.sin(torsoTiltRad) * (torsoLen * 0.65),
    y: pelvis.y - Math.cos(torsoTiltRad) * (torsoLen * 0.65) - breathPx * 0.35,
  };
  const neck: Vec2 = {
    x: pelvis.x + Math.sin(torsoTiltRad) * torsoLen,
    y: pelvis.y - Math.cos(torsoTiltRad) * torsoLen - breathPx * 0.5,
  };

  const shoulderSpread = u * 0.084 * anatomy.shoulderWidth;
  const shoulderBack: Vec2 = {
    x: neck.x - shoulderSpread * 0.92,
    y: neck.y + u * 0.032,
  };
  const shoulderFront: Vec2 = {
    x: neck.x + shoulderSpread * 0.82,
    y: neck.y + u * 0.028,
  };

  const backHip: Vec2 = { x: pelvis.x - u * 0.042, y: pelvis.y + u * 0.02 };
  const frontHip: Vec2 = { x: pelvis.x + u * 0.044, y: pelvis.y + u * 0.02 };

  let backAnkle: Vec2;
  let backKnee: Vec2;
  let frontAnkle: Vec2;
  let frontKnee: Vec2;

  const legMode = anim
    ? anim.legMode
    : isHovering
      ? 'fk-free'
      : 'ik-grounded';

  if (legMode === 'fk-free') {
    const bThighDeg = anim ? anim.backThighDeg : pose.backThighDeg;
    const bShinDeg = anim ? anim.backShinDeg : pose.backShinDeg;
    const fThighDeg = anim ? anim.frontThighDeg : pose.frontThighDeg;
    const fShinDeg = anim ? anim.frontShinDeg : pose.frontShinDeg;

    const bThighRad = degToRad(-bThighDeg + breath * 2.2);
    backKnee = polarStep(backHip, bThighRad, thighLen);
    backAnkle = polarStep(
      backKnee,
      bThighRad - degToRad(bShinDeg),
      shinLen,
    );

    const fThighRad = degToRad(-fThighDeg - breath * 2.0);
    frontKnee = polarStep(frontHip, fThighRad, thighLen);
    frontAnkle = polarStep(
      frontKnee,
      fThighRad - degToRad(fShinDeg),
      shinLen,
    );
  } else if (legMode === 'walk-stride' && anim) {
    const ph = anim.stridePhaseRad;
    const strideAmp = u * 0.135;
    const liftAmp = u * 0.075;
    frontAnkle = {
      x: u * 0.03 + Math.sin(ph) * strideAmp,
      y: -u * 0.04 - Math.max(0, Math.cos(ph)) * liftAmp,
    };
    backAnkle = {
      x: -u * 0.03 - Math.sin(ph) * strideAmp,
      y: -u * 0.04 - Math.max(0, -Math.cos(ph)) * liftAmp,
    };
    backKnee = solveTwoBoneIK(backHip, backAnkle, thighLen, shinLen, 1);
    frontKnee = solveTwoBoneIK(frontHip, frontAnkle, thighLen, shinLen, 1);
  } else {
    const stanceMult = anim ? anim.stanceWidthMult : 1.0;
    const halfStance = u * 0.135 * anatomy.stanceWidth * stanceMult;
    backAnkle = { x: -halfStance, y: -u * 0.04 };
    frontAnkle = { x: halfStance, y: -u * 0.04 };
    backKnee = solveTwoBoneIK(backHip, backAnkle, thighLen, shinLen, 1);
    frontKnee = solveTwoBoneIK(frontHip, frontAnkle, thighLen, shinLen, 1);
  }

  const upperArmLen = u * UPPER_ARM_LEN_U;
  const forearmLen = u * FOREARM_LEN_U;
  const armSway = breath * 2.6;

  const bUpperDeg = anim ? anim.backUpperArmDeg : pose.backUpperArmDeg;
  const bForeDeg = anim ? anim.backForearmDeg : pose.backForearmDeg;
  const fUpperDeg = anim ? anim.frontUpperArmDeg : pose.frontUpperArmDeg;
  const fForeDeg = anim ? anim.frontForearmDeg : pose.frontForearmDeg;

  const bUpperRad = degToRad(-bUpperDeg + armSway);
  const bForeRad = bUpperRad + degToRad(-bForeDeg);
  const backElbow = polarStep(shoulderBack, bUpperRad, upperArmLen);
  const backWrist = polarStep(backElbow, bForeRad, forearmLen);

  const fUpperRad = degToRad(-fUpperDeg - armSway);
  const fForeRad = fUpperRad + degToRad(-fForeDeg);
  const frontElbow = polarStep(shoulderFront, fUpperRad, upperArmLen);
  const frontWrist = polarStep(frontElbow, fForeRad, forearmLen);

  // Human Torch uses palette[0] (Supernova Flame Orange) across his entire engulfed body!
  const suitSwatch =
    fighter.id === 'doom' ? fighter.palette[1] : fighter.palette[0];

  const bootSwatch =
    fighter.id === 'superman' ||
    fighter.id === 'supergirl' ||
    fighter.id === 'cyclops' ||
    fighter.id === 'batman' ||
    fighter.id === 'flash'
      ? fighter.palette[1]
      : fighter.id === 'torch' || fighter.id === 'magneto'
        ? fighter.palette[0]
        : suitSwatch;

  const gauntletSwatch =
    fighter.id === 'cyclops' ||
    fighter.id === 'green-lantern' ||
    fighter.id === 'batman'
      ? fighter.palette[1]
      : fighter.id === 'torch' || fighter.id === 'magneto'
        ? fighter.palette[0]
        : suitSwatch;

  const lt = anatomy.limbThickness;
  const armScale = 0.88 + (lt - 1) * 0.45;
  const activeBackHand = anim ? anim.backHandStyle : pose.backHandStyle;
  const activeFrontHand = anim ? anim.frontHandStyle : pose.frontHandStyle;

  drawBackAura(ctx, fighter, chest, u, timeSec, voidIntensity, silhouetteMode);
  drawRealisticCapeLayer(
    ctx,
    fighter,
    shoulderBack,
    shoulderFront,
    u,
    timeSec,
    halftonePattern,
    inkOuter,
    voidIntensity,
    anim?.capeBillowX_U ?? 0,
    anim?.capeLiftY_U ?? 0,
  );

  drawJointSocketCap(
    ctx,
    shoulderBack,
    u * 0.033 * armScale,
    suitSwatch.shadowHex,
    suitSwatch.hex,
    inkOuter,
  );
  drawAnatomicalLimb(ctx, {
    p0: shoulderBack,
    p1: backElbow,
    r0: u * 0.032 * armScale,
    r1: u * 0.024 * armScale,
    kind: 'upper-arm',
    baseColor: suitSwatch.shadowHex,
    shadowColor: INK_BLACK,
    highlightColor: suitSwatch.hex,
    rimColor: theme.rimColor,
    rimAlpha: theme.rimAlpha * 0.5,
    isMetallic: isMetallicSuit,
    isFlameBody: isFlameFighter,
    halftonePattern,
    inkWidth: inkOuter,
  });
  drawJointSocketCap(
    ctx,
    backElbow,
    u * 0.024 * armScale,
    gauntletSwatch.shadowHex,
    gauntletSwatch.hex,
    inkOuter,
  );
  drawAnatomicalLimb(ctx, {
    p0: backElbow,
    p1: backWrist,
    r0: u * 0.025 * armScale,
    r1: u * 0.0175 * armScale,
    kind: 'forearm',
    baseColor: gauntletSwatch.hex,
    shadowColor: gauntletSwatch.shadowHex,
    highlightColor: gauntletSwatch.highlightHex,
    rimColor: theme.rimColor,
    rimAlpha: theme.rimAlpha * 0.6,
    isMetallic: isMetallicSuit,
    isFlameBody: isFlameFighter,
    halftonePattern,
    inkWidth: inkOuter,
    openStartCap: true,
  });
  if (fighter.id === 'batman') {
    drawBatmanForearmFins(
      ctx,
      backElbow,
      backWrist,
      u,
      gauntletSwatch.shadowHex,
      inkOuter,
    );
  }
  drawArticulatedHand(
    ctx,
    backWrist,
    bForeRad,
    u,
    activeBackHand,
    gauntletSwatch.hex,
    gauntletSwatch.shadowHex,
    gauntletSwatch.highlightHex,
    fighter.palette[3].hex,
    inkOuter,
    isFlameFighter,
    armScale,
  );

  drawJointSocketCap(
    ctx,
    backHip,
    u * 0.052 * lt,
    suitSwatch.shadowHex,
    suitSwatch.hex,
    inkOuter,
  );
  drawAnatomicalLimb(ctx, {
    p0: backHip,
    p1: backKnee,
    r0: u * 0.053 * lt,
    r1: u * 0.037 * lt,
    kind: 'thigh',
    baseColor: suitSwatch.hex,
    shadowColor: suitSwatch.shadowHex,
    highlightColor: suitSwatch.highlightHex,
    rimColor: theme.rimColor,
    rimAlpha: theme.rimAlpha * 0.6,
    isMetallic: isMetallicSuit,
    isFlameBody: isFlameFighter,
    halftonePattern,
    inkWidth: inkOuter,
  });
  drawAnatomicalLimb(ctx, {
    p0: backKnee,
    p1: backAnkle,
    r0: u * 0.039 * lt,
    r1: u * 0.026 * lt,
    kind: 'calf',
    baseColor: bootSwatch.hex,
    shadowColor: bootSwatch.shadowHex,
    highlightColor: bootSwatch.highlightHex,
    rimColor: theme.rimColor,
    rimAlpha: theme.rimAlpha * 0.65,
    isMetallic: isMetallicSuit,
    isFlameBody: isFlameFighter,
    halftonePattern,
    inkWidth: inkOuter,
    openStartCap: true,
  });
  const isAirborneRoot = (anim?.rootOffsetY_U ?? 0) > 0.008;
  const backFootPlanted =
    !isHovering &&
    !isAirborneRoot &&
    legMode !== 'fk-free' &&
    backAnkle.y >= -u * 0.046;
  const frontFootPlanted =
    !isHovering &&
    !isAirborneRoot &&
    legMode !== 'fk-free' &&
    frontAnkle.y >= -u * 0.046;

  drawKneeCap(
    ctx,
    backKnee,
    u,
    bootSwatch.hex,
    bootSwatch.highlightHex,
    isArmoredFighter,
    inkOuter,
  );
  drawJointSocketCap(
    ctx,
    backAnkle,
    u * 0.024 * lt,
    bootSwatch.shadowHex,
    bootSwatch.hex,
    inkOuter,
  );
  const backBootSpanU = drawRealisticBoot(
    ctx,
    backKnee,
    backAnkle,
    u,
    false,
    backFootPlanted,
    lt,
    bootSwatch.hex,
    bootSwatch.shadowHex,
    bootSwatch.highlightHex,
    fighter.palette[2].hex,
    isArmoredFighter,
    inkOuter,
  );

  drawJointSocketCap(
    ctx,
    frontHip,
    u * 0.055 * lt,
    suitSwatch.hex,
    suitSwatch.highlightHex,
    inkOuter,
  );
  drawAnatomicalLimb(ctx, {
    p0: frontHip,
    p1: frontKnee,
    r0: u * 0.056 * lt,
    r1: u * 0.039 * lt,
    kind: 'thigh',
    baseColor: suitSwatch.hex,
    shadowColor: suitSwatch.shadowHex,
    highlightColor: suitSwatch.highlightHex,
    rimColor: theme.rimColor,
    rimAlpha: theme.rimAlpha,
    isMetallic: isMetallicSuit,
    isFlameBody: isFlameFighter,
    halftonePattern,
    inkWidth: inkOuter,
  });
  drawAnatomicalLimb(ctx, {
    p0: frontKnee,
    p1: frontAnkle,
    r0: u * 0.041 * lt,
    r1: u * 0.028 * lt,
    kind: 'calf',
    baseColor: bootSwatch.hex,
    shadowColor: bootSwatch.shadowHex,
    highlightColor: bootSwatch.highlightHex,
    rimColor: theme.rimColor,
    rimAlpha: theme.rimAlpha,
    isMetallic: isMetallicSuit,
    isFlameBody: isFlameFighter,
    halftonePattern,
    inkWidth: inkOuter,
    openStartCap: true,
  });
  drawKneeCap(
    ctx,
    frontKnee,
    u,
    bootSwatch.hex,
    bootSwatch.highlightHex,
    isArmoredFighter,
    inkOuter,
  );
  drawJointSocketCap(
    ctx,
    frontAnkle,
    u * 0.026 * lt,
    bootSwatch.hex,
    bootSwatch.highlightHex,
    inkOuter,
  );
  const frontBootSpanU = drawRealisticBoot(
    ctx,
    frontKnee,
    frontAnkle,
    u,
    true,
    frontFootPlanted,
    lt,
    bootSwatch.hex,
    bootSwatch.shadowHex,
    bootSwatch.highlightHex,
    fighter.palette[2].hex,
    isArmoredFighter,
    inkOuter,
  );
  lastRenderedMaxBootSpanU = Math.max(backBootSpanU, frontBootSpanU);

  drawRealisticTorso(
    ctx,
    fighter,
    pelvis,
    chest,
    neck,
    shoulderBack,
    shoulderFront,
    u,
    halftonePattern,
    inkOuter,
  );

  drawRealisticStageHead(
    ctx,
    fighter,
    neck,
    u,
    timeSec,
    inkOuter,
    voidIntensity,
    anim?.headTiltDeg,
  );

  const frontUpperSwatch =
    fighter.id === 'green-lantern' ? fighter.palette[1] : suitSwatch;

  drawJointSocketCap(
    ctx,
    shoulderFront,
    u * 0.035 * armScale,
    frontUpperSwatch.hex,
    frontUpperSwatch.highlightHex,
    inkOverlap,
  );
  drawAnatomicalLimb(ctx, {
    p0: shoulderFront,
    p1: frontElbow,
    r0: u * 0.034 * armScale,
    r1: u * 0.025 * armScale,
    kind: 'upper-arm',
    baseColor: frontUpperSwatch.hex,
    shadowColor: frontUpperSwatch.shadowHex,
    highlightColor: frontUpperSwatch.highlightHex,
    rimColor: theme.rimColor,
    rimAlpha: theme.rimAlpha,
    isMetallic: isMetallicSuit,
    isFlameBody: isFlameFighter,
    halftonePattern,
    inkWidth: inkOverlap,
  });
  drawJointSocketCap(
    ctx,
    frontElbow,
    u * 0.0255 * armScale,
    gauntletSwatch.hex,
    gauntletSwatch.highlightHex,
    inkOverlap,
  );
  drawAnatomicalLimb(ctx, {
    p0: frontElbow,
    p1: frontWrist,
    r0: u * 0.0265 * armScale,
    r1: u * 0.0185 * armScale,
    kind: 'forearm',
    baseColor: gauntletSwatch.hex,
    shadowColor: gauntletSwatch.shadowHex,
    highlightColor: gauntletSwatch.highlightHex,
    rimColor: theme.rimColor,
    rimAlpha: theme.rimAlpha,
    isMetallic: isMetallicSuit,
    isFlameBody: isFlameFighter,
    halftonePattern,
    inkWidth: inkOverlap,
    openStartCap: true,
  });
  if (fighter.id === 'batman') {
    drawBatmanForearmFins(
      ctx,
      frontElbow,
      frontWrist,
      u,
      gauntletSwatch.hex,
      inkOuter,
    );
  }
  drawArticulatedHand(
    ctx,
    frontWrist,
    fForeRad,
    u,
    activeFrontHand,
    gauntletSwatch.hex,
    gauntletSwatch.shadowHex,
    gauntletSwatch.highlightHex,
    fighter.palette[3].hex,
    inkOuter,
    isFlameFighter,
    armScale,
  );

  if (isFlameFighter && !silhouetteMode) {
    drawTorchFullBodyFlameSheath(
      ctx,
      u,
      timeSec,
      [
        { a: backHip, b: backKnee, radius: u * 0.046 * lt, seed: 1 },
        { a: backKnee, b: backAnkle, radius: u * 0.034 * lt, seed: 2 },
        { a: frontHip, b: frontKnee, radius: u * 0.048 * lt, seed: 3 },
        { a: frontKnee, b: frontAnkle, radius: u * 0.035 * lt, seed: 4 },
        { a: pelvis, b: neck, radius: u * 0.088, seed: 5 },
        { a: shoulderBack, b: backElbow, radius: u * 0.03 * armScale, seed: 6 },
        { a: backElbow, b: backWrist, radius: u * 0.022 * armScale, seed: 7 },
        { a: shoulderFront, b: frontElbow, radius: u * 0.032 * armScale, seed: 8 },
        { a: frontElbow, b: frontWrist, radius: u * 0.023 * armScale, seed: 9 },
      ],
      inkOuter,
    );
  }

  drawForegroundConstructsAndVfx(
    ctx,
    fighter,
    frontWrist,
    backWrist,
    chest,
    u,
    timeSec,
  );

  if (anim && !silhouetteMode) {
    drawCombatStateVfxLayer(
      ctx,
      fighter,
      anim,
      chest,
      neck,
      frontElbow,
      frontWrist,
      backWrist,
      frontAnkle,
      u,
    );
  }

  ctx.restore();
}

/**
 * Computes exact live screen coordinates (px) for any semantic projectile/beam muzzle anchor
 * ('visor-eyes', 'mouth', 'front-hand', 'both-hands', 'self-body', 'chest') matching drawFighterCore 1:1.
 */
export function computeFighterMuzzleAnchorScreen(
  fighter: FighterSpec,
  groundX: number,
  groundY: number,
  baseUnitPx: number,
  facing: 1 | -1,
  timeSec: number,
  poseOverride: AnimatedPoseSample | undefined,
  anchorKind: ProjectileAnchorKind,
  extraOffsetX_U = 0,
  extraOffsetY_U = 0,
): { x: number; y: number } {
  const anatomy = fighter.anatomy;
  const pose = fighter.posePreset;
  const anim = poseOverride;
  const u = baseUnitPx * RIG_HEIGHT_NORM * anatomy.scaleRatio;

  const breathWeight = anim && anim.stateId !== 'idle' ? 0.25 : 1.0;
  const breathPhase =
    timeSec * Math.PI * 2 * pose.breathSpeedHz + fighter.order * 0.85;
  const breath = Math.sin(breathPhase) * breathWeight;
  const breathPx = breath * pose.breathAmplitudePx * (u / 280);

  const isHovering = anatomy.hoverBasePx > 0.5;
  const hoverOffset = isHovering
    ? -(
        anatomy.hoverBasePx +
        Math.sin(timeSec * 2.5 + fighter.order * 1.1) *
          anatomy.hoverAmplitudePx *
          breathWeight
      ) *
      (u / 280)
    : 0;

  const legSpan = u * 0.445 * anatomy.legRatio;
  const crouchPx = anatomy.crouchOffset * (u / 280);
  const pelvisBaseY =
    -legSpan * 0.94 +
    crouchPx +
    hoverOffset +
    (isHovering ? 0 : breathPx * 0.7);
  const pelvis: Vec2 = { x: 0, y: pelvisBaseY };

  const torsoLen = u * 0.268;
  const activeTorsoTilt = anim ? anim.torsoTiltDeg : pose.torsoTiltDeg;
  const torsoTiltRad = degToRad(activeTorsoTilt + breath * 1.2);
  const chest: Vec2 = {
    x: pelvis.x + Math.sin(torsoTiltRad) * (torsoLen * 0.65),
    y: pelvis.y - Math.cos(torsoTiltRad) * (torsoLen * 0.65) - breathPx * 0.35,
  };
  const neck: Vec2 = {
    x: pelvis.x + Math.sin(torsoTiltRad) * torsoLen,
    y: pelvis.y - Math.cos(torsoTiltRad) * torsoLen - breathPx * 0.5,
  };

  const shoulderSpread = u * 0.084 * anatomy.shoulderWidth;
  const shoulderBack: Vec2 = {
    x: neck.x - shoulderSpread * 0.92,
    y: neck.y + u * 0.032,
  };
  const shoulderFront: Vec2 = {
    x: neck.x + shoulderSpread * 0.82,
    y: neck.y + u * 0.028,
  };

  const upperArmLen = u * UPPER_ARM_LEN_U;
  const forearmLen = u * FOREARM_LEN_U;
  const armSway = breath * 2.6;

  const bUpperDeg = anim ? anim.backUpperArmDeg : pose.backUpperArmDeg;
  const bForeDeg = anim ? anim.backForearmDeg : pose.backForearmDeg;
  const fUpperDeg = anim ? anim.frontUpperArmDeg : pose.frontUpperArmDeg;
  const fForeDeg = anim ? anim.frontForearmDeg : pose.frontForearmDeg;

  const bUpperRad = degToRad(-bUpperDeg + armSway);
  const bForeRad = bUpperRad + degToRad(-bForeDeg);
  const backElbow = polarStep(shoulderBack, bUpperRad, upperArmLen);
  const backWrist = polarStep(backElbow, bForeRad, forearmLen);

  const fUpperRad = degToRad(-fUpperDeg - armSway);
  const fForeRad = fUpperRad + degToRad(-fForeDeg);
  const frontElbow = polarStep(shoulderFront, fUpperRad, upperArmLen);
  const frontWrist = polarStep(frontElbow, fForeRad, forearmLen);

  const hs = anatomy.headScale;
  const headR = u * 0.064 * hs;
  const headTilt = anim ? anim.headTiltDeg : pose.headTiltDeg;
  const neckTop = {
    x: neck.x + Math.sin(degToRad(headTilt)) * u * 0.014,
    y: neck.y - headR * 0.48,
  };
  const headCenter = {
    x: neckTop.x + headR * 0.06,
    y: neckTop.y - headR * 0.68,
  };

  let localPt: Vec2;
  if (anchorKind === 'visor-eyes') {
    const rot = degToRad(headTilt * 0.5);
    const lx = fighter.id === 'cyclops' ? headR * 0.88 : headR * 0.68;
    const ly = fighter.id === 'cyclops' ? -headR * 0.135 : -headR * 0.15;
    localPt = {
      x: headCenter.x + lx * Math.cos(rot) - ly * Math.sin(rot),
      y: headCenter.y + lx * Math.sin(rot) + ly * Math.cos(rot),
    };
  } else if (anchorKind === 'mouth') {
    const rot = degToRad(headTilt * 0.5);
    const lx = headR * 0.68;
    const ly = headR * 0.44;
    localPt = {
      x: headCenter.x + lx * Math.cos(rot) - ly * Math.sin(rot),
      y: headCenter.y + lx * Math.sin(rot) + ly * Math.cos(rot),
    };
  } else if (anchorKind === 'front-hand') {
    localPt = polarStep(frontWrist, fForeRad, u * HAND_MUZZLE_LEN_U);
  } else if (anchorKind === 'both-hands') {
    const fHand = polarStep(frontWrist, fForeRad, u * HAND_MUZZLE_LEN_U);
    const bHand = polarStep(backWrist, bForeRad, u * HAND_MUZZLE_LEN_U);
    localPt = {
      x: (fHand.x + bHand.x) * 0.5,
      y: (fHand.y + bHand.y) * 0.5,
    };
  } else if (anchorKind === 'self-body') {
    localPt = {
      x: chest.x,
      y: (pelvis.y + neck.y) * 0.5,
    };
  } else {
    localPt = {
      x: chest.x + u * 0.05,
      y: chest.y,
    };
  }

  localPt = {
    x: localPt.x + extraOffsetX_U * u,
    y: localPt.y + extraOffsetY_U * u,
  };

  // Apply squash/stretch, bodyRotationDeg around (0, -u*0.36), and rootOffset matching drawFighterCore!
  if (anim) {
    let px = localPt.x * anim.squashX;
    let py = localPt.y * anim.squashY;
    if (Math.abs(anim.bodyRotationDeg) > 0.1) {
      const pivotY = -u * 0.36;
      const rot = degToRad(anim.bodyRotationDeg);
      const dy = py - pivotY;
      const rx = px * Math.cos(rot) - dy * Math.sin(rot);
      const ry = px * Math.sin(rot) + dy * Math.cos(rot) + pivotY;
      px = rx;
      py = ry;
    }
    px += anim.rootOffsetX_U * u;
    py += -anim.rootOffsetY_U * u;
    localPt = { x: px, y: py };
  }

  return {
    x: groundX + facing * localPt.x,
    y: groundY + localPt.y,
  };
}

export function renderFighter(
  ctx: CanvasRenderingContext2D,
  fighter: FighterSpec,
  options: FighterRenderOptions,
): void {
  const {
    timeSec,
    facing,
    groundX,
    groundY,
    baseUnitPx,
    silhouetteMode,
    lightingPreset,
    showNameplate = false,
  } = options;

  const u = baseUnitPx * RIG_HEIGHT_NORM * fighter.anatomy.scaleRatio;

  let voidIntensity = 0;
  if (fighter.id === 'sentry') {
    if (options.poseOverride?.forceVoidForm) {
      voidIntensity = 0.94;
    } else if (lightingPreset === 'low-hp-crisis') {
      const pulse = Math.sin(timeSec * 14) * 0.5 + 0.5;
      voidIntensity = pulse > 0.22 ? 0.92 : 0.35;
    } else {
      const cycle = timeSec % 4.2;
      voidIntensity = cycle > 3.96 ? 0.78 : 0;
    }
  }

  ctx.save();
  const hoverRatio = Math.min(1, fighter.anatomy.hoverBasePx / 32);
  const airRatio = Math.min(1, Math.max(0, options.poseOverride?.rootOffsetY_U ?? 0));
  const shadowRx = Math.max(
    u * 0.06,
    u * (0.22 - hoverRatio * 0.08 - airRatio * 0.1),
  );
  const shadowRy = u * 0.028;
  const shadowCenterX =
    groundX + facing * (options.poseOverride?.rootOffsetX_U ?? 0) * u;
  ctx.fillStyle = silhouetteMode
    ? 'rgba(9, 11, 16, 0.22)'
    : 'rgba(5, 7, 12, 0.55)';
  ctx.beginPath();
  ctx.ellipse(shadowCenterX, groundY + 3, shadowRx, shadowRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (silhouetteMode) {
    const canvasEl = ctx.canvas;
    const buffer = getSilhouetteBuffer(canvasEl.width, canvasEl.height);
    const bctx = buffer?.getContext('2d');

    if (buffer && bctx) {
      bctx.save();
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      bctx.setTransform(ctx.getTransform());
      bctx.translate(groundX, groundY);
      bctx.scale(facing, 1);

      drawFighterCore(bctx, fighter, options, voidIntensity);

      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.globalCompositeOperation = 'source-in';
      bctx.fillStyle = INK_BLACK;
      bctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
      bctx.globalCompositeOperation = 'source-over';
      bctx.restore();

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(buffer, 0, 0);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(groundX, groundY);
      ctx.scale(facing, 1);
      drawFighterCore(ctx, fighter, options, voidIntensity);
      ctx.restore();
    }
  } else {
    ctx.save();
    ctx.translate(groundX, groundY);
    ctx.scale(facing, 1);
    drawFighterCore(ctx, fighter, options, voidIntensity);
    ctx.restore();
  }

  if (showNameplate) {
    ctx.save();
    const plateY = groundY + 26;
    ctx.font = '800 12px Bahnschrift, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = silhouetteMode ? INK_BLACK : '#F4F7FF';
    ctx.fillText(
      `${fighter.name.toUpperCase()} (${fighter.anatomy.heightMeters.toFixed(2)}m)`,
      groundX,
      plateY,
    );
    ctx.restore();
  }
}
