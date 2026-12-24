import type { FighterSpec } from '../data/roster';

export interface PortraitRenderOptions {
  facing?: 1 | -1;
  silhouetteMode?: boolean;
  halftoneMode?: boolean;
  crisisMode?: boolean;
  compact?: boolean;
}

const INK = '#090B10';

let portraitHalftoneTile: HTMLCanvasElement | null = null;

function getPortraitHalftone(
  ctx: CanvasRenderingContext2D,
): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  if (!portraitHalftoneTile) {
    const tile = document.createElement('canvas');
    tile.width = 8;
    tile.height = 8;
    const tctx = tile.getContext('2d');
    if (tctx) {
      tctx.fillStyle = 'rgba(9, 11, 16, 0.22)';
      tctx.beginPath();
      tctx.arc(2, 2, 1.2, 0, Math.PI * 2);
      tctx.arc(6, 6, 1.2, 0, Math.PI * 2);
      tctx.fill();
    }
    portraitHalftoneTile = tile;
  }
  return ctx.createPattern(portraitHalftoneTile, 'repeat');
}

function drawComicBurstBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fighter: FighterSpec,
  halftoneMode: boolean,
  crisisMode: boolean,
): void {
  const teamTone = fighter.team === 'marvel' ? '#9E1726' : '#0B46B5';
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#0B0E17');
  bgGrad.addColorStop(0.45, fighter.palette[0].shadowHex);
  bgGrad.addColorStop(0.82, teamTone);
  bgGrad.addColorStop(1, fighter.palette[3].hex);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  if (fighter.id === 'sentry' && crisisMode) {
    ctx.fillStyle = '#090412';
    ctx.beginPath();
    ctx.moveTo(w * 0.46, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(w * 0.28, h);
    ctx.closePath();
    ctx.fill();
  }

  const halo = ctx.createRadialGradient(
    w * 0.54,
    h * 0.42,
    w * 0.04,
    w * 0.54,
    h * 0.42,
    w * 0.52,
  );
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  halo.addColorStop(0.55, 'rgba(255, 255, 255, 0.04)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0.32)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.26;
  const cy = h * 0.86;
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  const rays = 16;
  for (let i = 0; i < rays; i += 1) {
    const a0 = -Math.PI * 0.95 + (i / rays) * Math.PI * 1.25;
    const a1 = a0 + 0.032;
    const r = Math.max(w, h) * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    ctx.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  if (halftoneMode) {
    const pattern = getPortraitHalftone(ctx);
    if (pattern) {
      ctx.save();
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}

// ============================================================================
// DEDICATED MODEL A PORTRAITS (DOOM, MAGNETO, BATMAN, THE FLASH, CYCLOPS)
// ============================================================================

function drawDoomRealisticBust(
  ctx: CanvasRenderingContext2D,
  s: number,
  fighter: FighterSpec,
  inkW: number,
): void {
  const hr = s * 0.255;
  const hx = 0;
  const hy = -s * 0.08;

  const cloakGrad = ctx.createLinearGradient(
    -s * 0.5,
    -s * 0.1,
    s * 0.45,
    s * 0.5,
  );
  cloakGrad.addColorStop(0, fighter.palette[0].shadowHex);
  cloakGrad.addColorStop(0.5, fighter.palette[0].hex);
  cloakGrad.addColorStop(1, fighter.palette[0].highlightHex);

  ctx.fillStyle = cloakGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-s * 0.54, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.46, s * 0.08, -s * 0.18, s * 0.04);
  ctx.lineTo(s * 0.24, s * 0.04);
  ctx.quadraticCurveTo(s * 0.46, s * 0.1, s * 0.52, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = fighter.palette[2].hex;
  ctx.lineWidth = s * 0.022;
  ctx.beginPath();
  ctx.moveTo(-s * 0.17, s * 0.25);
  ctx.quadraticCurveTo(s * 0.02, s * 0.31, s * 0.2, s * 0.24);
  ctx.stroke();

  for (const ox of [-s * 0.17, s * 0.2]) {
    const gGrad = ctx.createRadialGradient(
      ox + s * 0.015,
      s * 0.23,
      s * 0.005,
      ox,
      s * 0.245,
      s * 0.068,
    );
    gGrad.addColorStop(0, fighter.palette[2].highlightHex);
    gGrad.addColorStop(0.6, fighter.palette[2].hex);
    gGrad.addColorStop(1, fighter.palette[2].shadowHex);

    ctx.fillStyle = gGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.72;
    ctx.beginPath();
    ctx.arc(ox, s * 0.245, s * 0.062, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const hoodGrad = ctx.createLinearGradient(
    hx - hr * 1.4,
    hy - hr * 1.6,
    hx + hr * 1.3,
    hy + hr * 1.2,
  );
  hoodGrad.addColorStop(0, fighter.palette[0].shadowHex);
  hoodGrad.addColorStop(0.45, fighter.palette[0].hex);
  hoodGrad.addColorStop(0.85, fighter.palette[0].highlightHex);
  hoodGrad.addColorStop(1, fighter.palette[0].hex);

  ctx.fillStyle = hoodGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 1.36, hy + hr * 1.24);
  ctx.bezierCurveTo(
    hx - hr * 1.5,
    hy - hr * 0.35,
    hx - hr * 0.88,
    hy - hr * 1.32,
    hx - hr * 0.06,
    hy - hr * 1.58,
  );
  ctx.bezierCurveTo(
    hx + hr * 0.82,
    hy - hr * 1.28,
    hx + hr * 1.38,
    hy - hr * 0.3,
    hx + hr * 1.26,
    hy + hr * 1.2,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = inkW * 0.38;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.06, hy - hr * 1.54);
  ctx.quadraticCurveTo(
    hx - hr * 0.85,
    hy - hr * 0.55,
    hx - hr * 1.15,
    hy + hr * 0.95,
  );
  ctx.moveTo(hx + hr * 0.15, hy - hr * 1.38);
  ctx.quadraticCurveTo(
    hx + hr * 0.95,
    hy - hr * 0.45,
    hx + hr * 1.08,
    hy + hr * 0.9,
  );
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(
    hx + hr * 0.05,
    hy + hr * 0.06,
    hr * 0.88,
    hr * 1.04,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  const steelLeft = ctx.createLinearGradient(
    hx - hr * 0.72,
    hy - hr * 0.7,
    hx + hr * 0.1,
    hy + hr * 0.8,
  );
  steelLeft.addColorStop(0, '#36414F');
  steelLeft.addColorStop(0.6, '#7C8C9E');
  steelLeft.addColorStop(1, '#4A5768');

  const steelRight = ctx.createLinearGradient(
    hx + hr * 0.04,
    hy - hr * 0.7,
    hx + hr * 0.82,
    hy + hr * 0.75,
  );
  steelRight.addColorStop(0, '#B5C4D4');
  steelRight.addColorStop(0.45, '#EFF6FC');
  steelRight.addColorStop(1, '#7D8D9E');

  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.08, hy - hr * 0.72);
  ctx.lineTo(hx - hr * 0.62, hy - hr * 0.58);
  ctx.lineTo(hx - hr * 0.72, hy + hr * 0.18);
  ctx.lineTo(hx - hr * 0.36, hy + hr * 0.9);
  ctx.lineTo(hx + hr * 0.08, hy + hr * 0.94);
  ctx.closePath();
  ctx.fillStyle = steelLeft;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.08, hy - hr * 0.72);
  ctx.lineTo(hx + hr * 0.7, hy - hr * 0.58);
  ctx.lineTo(hx + hr * 0.78, hy + hr * 0.18);
  ctx.lineTo(hx + hr * 0.44, hy + hr * 0.9);
  ctx.lineTo(hx + hr * 0.08, hy + hr * 0.94);
  ctx.closePath();
  ctx.fillStyle = steelRight;
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.78;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.62, hy - hr * 0.58);
  ctx.lineTo(hx + hr * 0.08, hy - hr * 0.72);
  ctx.lineTo(hx + hr * 0.7, hy - hr * 0.58);
  ctx.lineTo(hx + hr * 0.78, hy + hr * 0.18);
  ctx.lineTo(hx + hr * 0.44, hy + hr * 0.9);
  ctx.lineTo(hx + hr * 0.08, hy + hr * 0.94);
  ctx.lineTo(hx - hr * 0.36, hy + hr * 0.9);
  ctx.lineTo(hx - hr * 0.72, hy + hr * 0.18);
  ctx.closePath();
  ctx.stroke();

  ctx.lineWidth = inkW * 0.42;
  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.08, hy - hr * 0.7);
  ctx.lineTo(hx + hr * 0.12, hy + hr * 0.22);
  ctx.moveTo(hx - hr * 0.54, hy - hr * 0.28);
  ctx.lineTo(hx + hr * 0.08, hy - hr * 0.14);
  ctx.lineTo(hx + hr * 0.64, hy - hr * 0.28);
  ctx.moveTo(hx - hr * 0.68, hy + hr * 0.16);
  ctx.lineTo(hx - hr * 0.22, hy + hr * 0.32);
  ctx.moveTo(hx + hr * 0.74, hy + hr * 0.16);
  ctx.lineTo(hx + hr * 0.32, hy + hr * 0.32);
  ctx.stroke();

  for (const eye of [
    { x: hx - hr * 0.26, w: hr * 0.24 },
    { x: hx + hr * 0.38, w: hr * 0.25 },
  ]) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(
      eye.x - eye.w * 0.6,
      hy - hr * 0.22,
      eye.w * 1.2,
      hr * 0.17,
      3,
    );
    ctx.fill();

    ctx.fillStyle = '#D9FFEA';
    ctx.beginPath();
    ctx.ellipse(
      eye.x,
      hy - hr * 0.135,
      eye.w * 0.42,
      hr * 0.048,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.fillStyle = fighter.palette[3].hex;
    ctx.beginPath();
    ctx.arc(eye.x + hr * 0.02, hy - hr * 0.135, hr * 0.036, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#181E26';
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.45;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.22, hy + hr * 0.36);
  ctx.lineTo(hx + hr * 0.34, hy + hr * 0.36);
  ctx.lineTo(hx + hr * 0.28, hy + hr * 0.74);
  ctx.lineTo(hx - hr * 0.16, hy + hr * 0.74);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#9BAAB9';
  ctx.lineWidth = 2.0;
  for (let b = -1; b <= 2; b += 1) {
    const bx = hx + hr * (0.01 + b * 0.095);
    ctx.beginPath();
    ctx.moveTo(bx, hy + hr * 0.38);
    ctx.lineTo(bx, hy + hr * 0.72);
    ctx.stroke();
  }

  const rivets = [
    [-0.52, -0.46],
    [0.58, -0.46],
    [-0.58, 0.06],
    [0.66, 0.06],
    [-0.28, 0.78],
    [0.36, 0.78],
  ] as const;
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(hx + hr * rx, hy + hr * ry, hr * 0.028, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EFF6FC';
    ctx.beginPath();
    ctx.arc(
      hx + hr * rx + 0.8,
      hy + hr * ry - 0.8,
      hr * 0.014,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  ctx.strokeStyle = fighter.palette[3].hex;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(s * 0.28, s * 0.28, s * 0.115, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * Magneto 3/4 Bust: Smooth forged crimson spherical helmet completely sealing the cranium & ears,
 * high armored amethyst collar sealing the neck, and contoured M-aperture framing Erik's shadowed face.
 */
function drawMagnetoRealisticBust(
  ctx: CanvasRenderingContext2D,
  s: number,
  fighter: FighterSpec,
  inkW: number,
): void {
  const hr = s * 0.255;
  const hx = 0;
  const hy = -s * 0.09;

  // 1. Royal Amethyst Cape, Crimson Cuirass & High Armored Collar (ZERO bare neck!)
  const capeGrad = ctx.createLinearGradient(-s * 0.5, -s * 0.05, s * 0.5, s * 0.55);
  capeGrad.addColorStop(0, fighter.palette[1].shadowHex);
  capeGrad.addColorStop(0.55, fighter.palette[1].hex);
  capeGrad.addColorStop(1, fighter.palette[1].highlightHex);

  ctx.fillStyle = capeGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-s * 0.52, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.44, s * 0.05, -s * 0.16, -s * 0.02);
  ctx.lineTo(s * 0.22, -s * 0.02);
  ctx.quadraticCurveTo(s * 0.44, s * 0.08, s * 0.5, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crimson chest cuirass & amethyst high neck gorget
  const chestGrad = ctx.createLinearGradient(-s * 0.4, s * 0.1, s * 0.4, s * 0.5);
  chestGrad.addColorStop(0, fighter.palette[0].shadowHex);
  chestGrad.addColorStop(0.5, fighter.palette[0].hex);
  chestGrad.addColorStop(1, fighter.palette[0].highlightHex);

  ctx.fillStyle = chestGrad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.38, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.32, s * 0.16, -s * 0.14, s * 0.12);
  ctx.lineTo(s * 0.18, s * 0.12);
  ctx.quadraticCurveTo(s * 0.34, s * 0.16, s * 0.4, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Armored amethyst neck collar sealing chin-to-chest
  ctx.fillStyle = fighter.palette[1].hex;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.72, hy + hr * 0.72);
  ctx.lineTo(-hr * 0.85, s * 0.17);
  ctx.quadraticCurveTo(0, s * 0.24, hr * 0.88, s * 0.17);
  ctx.lineTo(hr * 0.74, hy + hr * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Twin liquid-chrome cape clasps
  for (const ox of [-s * 0.17, s * 0.2]) {
    const cg = ctx.createRadialGradient(ox - 3, s * 0.22, 2, ox, s * 0.24, s * 0.058);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.55, fighter.palette[2].hex);
    cg.addColorStop(1, fighter.palette[2].shadowHex);
    ctx.fillStyle = cg;
    ctx.lineWidth = inkW * 0.75;
    ctx.beginPath();
    ctx.arc(ox, s * 0.24, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Subtle silver-white hair wisps ONLY emerging smoothly beneath lower-left nape rim
  ctx.fillStyle = fighter.palette[2].hex;
  ctx.lineWidth = inkW * 0.65;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.86, hy + hr * 0.42);
  ctx.quadraticCurveTo(hx - hr * 1.18, hy + hr * 0.72, hx - hr * 1.05, hy + hr * 0.96);
  ctx.quadraticCurveTo(hx - hr * 0.72, hy + hr * 0.88, hx - hr * 0.62, hy + hr * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 2. Smooth Spherical C1-Continuous Forged Crimson Magneto Helmet Shell!
  const helmGrad = ctx.createLinearGradient(
    hx - hr * 1.05,
    hy - hr * 1.35,
    hx + hr * 1.05,
    hy + hr * 0.85,
  );
  helmGrad.addColorStop(0, fighter.palette[0].shadowHex);
  helmGrad.addColorStop(0.42, fighter.palette[0].hex);
  helmGrad.addColorStop(0.75, fighter.palette[0].highlightHex);
  helmGrad.addColorStop(1, fighter.palette[0].hex);

  ctx.fillStyle = helmGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.92;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.86, hy + hr * 0.62);
  // Completely smooth continuous dome curve over temples, ears, and crown!
  ctx.bezierCurveTo(
    hx - hr * 1.06,
    hy - hr * 0.25,
    hx - hr * 0.92,
    hy - hr * 1.36,
    hx + hr * 0.04,
    hy - hr * 1.38,
  );
  ctx.bezierCurveTo(
    hx + hr * 0.96,
    hy - hr * 1.36,
    hx + hr * 1.06,
    hy - hr * 0.25,
    hx + hr * 0.86,
    hy + hr * 0.62,
  );
  ctx.quadraticCurveTo(hx + hr * 0.7, hy + hr * 0.92, hx + hr * 0.44, hy + hr * 0.96);
  ctx.lineTo(hx - hr * 0.38, hy + hr * 0.96);
  ctx.quadraticCurveTo(hx - hr * 0.7, hy + hr * 0.9, hx - hr * 0.86, hy + hr * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Smooth metallic dome specular sheen
  ctx.fillStyle = 'rgba(255, 225, 230, 0.26)';
  ctx.beginPath();
  ctx.ellipse(hx - hr * 0.14, hy - hr * 0.94, hr * 0.44, hr * 0.13, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // 3. Inset Contoured Magneto Face Aperture (strictly INSIDE the smooth helmet!)
  const traceMagnetoCutout = () => {
    ctx.beginPath();
    // Iconic contoured Magneto brow horns dipping into nasal crest & sweeping down cheek guards!
    ctx.moveTo(hx - hr * 0.52, hy - hr * 0.34);
    ctx.quadraticCurveTo(hx - hr * 0.24, hy - hr * 0.5, hx - hr * 0.1, hy - hr * 0.46);
    ctx.lineTo(hx + hr * 0.06, hy - hr * 0.18); // smooth central M-crest nasal bridge!
    ctx.lineTo(hx + hr * 0.22, hy - hr * 0.46);
    ctx.quadraticCurveTo(hx + hr * 0.38, hy - hr * 0.5, hx + hr * 0.6, hy - hr * 0.34);
    // Right & left cheek guards tapering inward cleanly along cheekbones down to chin
    ctx.quadraticCurveTo(hx + hr * 0.46, hy + hr * 0.08, hx + hr * 0.48, hy + hr * 0.78);
    ctx.quadraticCurveTo(hx + hr * 0.06, hy + hr * 1.0, hx - hr * 0.4, hy + hr * 0.78);
    ctx.quadraticCurveTo(hx - hr * 0.38, hy + hr * 0.08, hx - hr * 0.52, hy - hr * 0.34);
    ctx.closePath();
  };

  traceMagnetoCutout();
  ctx.fillStyle = fighter.anatomy.skinHex;
  ctx.fill();

  // Left-side cheekbone cel shadow + deep dramatic upper helmet brow shadow!
  ctx.save();
  ctx.clip();
  ctx.fillStyle = fighter.anatomy.skinShadowHex;
  ctx.fillRect(hx - hr * 0.6, hy - hr * 0.5, hr * 0.48, hr * 1.5);

  ctx.fillStyle = '#180A26';
  ctx.fillRect(hx - hr * 0.6, hy - hr * 0.55, hr * 1.3, hr * 0.54);

  // Piercing glowing white-lavender eyes under shadowed helmet brow!
  for (const ex of [hx - hr * 0.24, hx + hr * 0.32]) {
    ctx.fillStyle = '#F5DCFF';
    ctx.beginPath();
    ctx.moveTo(ex - hr * 0.16, hy - hr * 0.18);
    ctx.lineTo(ex + hr * 0.15, hy - hr * 0.11);
    ctx.lineTo(ex + hr * 0.11, hy - hr * 0.04);
    ctx.lineTo(ex - hr * 0.14, hy - hr * 0.09);
    ctx.closePath();
    ctx.fill();
  }

  // Chiseled nose, stern mouth & cheekbone lines
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, inkW * 0.36);
  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.08, hy - hr * 0.04);
  ctx.lineTo(hx + hr * 0.17, hy + hr * 0.24);
  ctx.lineTo(hx - hr * 0.02, hy + hr * 0.26);
  ctx.moveTo(hx - hr * 0.18, hy + hr * 0.53);
  ctx.quadraticCurveTo(hx + hr * 0.06, hy + hr * 0.47, hx + hr * 0.28, hy + hr * 0.54);
  ctx.moveTo(hx - hr * 0.04, hy + hr * 0.66);
  ctx.lineTo(hx + hr * 0.14, hy + hr * 0.66);
  ctx.stroke();
  ctx.restore();

  // Flush royal-amethyst metallic aperture trim sealing the helmet opening smoothly!
  traceMagnetoCutout();
  ctx.strokeStyle = fighter.palette[1].highlightHex;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  traceMagnetoCutout();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Foreground Orbiting Mirror-Chrome Sphere & Magenta EM Field Ring
  const ox = s * 0.28;
  const oy = s * 0.27;
  ctx.strokeStyle = fighter.palette[3].hex;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(ox, oy, s * 0.13, s * 0.055, -0.35, 0, Math.PI * 2);
  ctx.stroke();

  const orbG = ctx.createRadialGradient(ox - 4, oy - 4, 2, ox, oy, s * 0.068);
  orbG.addColorStop(0, '#FFFFFF');
  orbG.addColorStop(0.55, fighter.palette[2].hex);
  orbG.addColorStop(1, fighter.palette[2].shadowHex);
  ctx.fillStyle = orbG;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(ox, oy, s * 0.068, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/**
 * Batman 3/4 Bust: Seamless midnight Cowl-Neck-Cape mantle covering 100% of skull, ears & neck,
 * with precision inset trapezoidal Bruce Wayne lower-jaw cutout, white tactical lenses & Batarang.
 */
function drawBatmanRealisticBust(
  ctx: CanvasRenderingContext2D,
  s: number,
  fighter: FighterSpec,
  inkW: number,
): void {
  const hr = s * 0.245;
  const hx = 0;
  const hy = -s * 0.08;

  // 1. Kevlar-Slate Chest & Gold-Trimmed Bat-Emblem + Draped Midnight Cape Shoulders
  ctx.fillStyle = fighter.palette[0].hex;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-s * 0.48, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.4, s * 0.14, -s * 0.15, s * 0.1);
  ctx.lineTo(s * 0.18, s * 0.1);
  ctx.quadraticCurveTo(s * 0.42, s * 0.14, s * 0.48, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Heavy Midnight Bat-Cape draping over shoulders and sealing directly into cowl neck!
  const capeG = ctx.createLinearGradient(-s * 0.5, -s * 0.1, s * 0.45, s * 0.5);
  capeG.addColorStop(0, fighter.palette[1].shadowHex);
  capeG.addColorStop(0.55, fighter.palette[1].hex);
  capeG.addColorStop(1, fighter.palette[1].highlightHex);

  ctx.fillStyle = capeG;
  ctx.beginPath();
  ctx.moveTo(-s * 0.54, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.46, s * 0.06, -hr * 0.78, hy + hr * 0.65);
  ctx.lineTo(hr * 0.8, hy + hr * 0.65);
  ctx.quadraticCurveTo(s * 0.46, s * 0.06, s * 0.52, s * 0.56);
  ctx.lineTo(s * 0.24, s * 0.56);
  ctx.quadraticCurveTo(0, s * 0.22, -s * 0.24, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold-rimmed Bat-Symbol on exposed kevlar chest V
  ctx.fillStyle = INK;
  ctx.strokeStyle = fighter.palette[2].hex;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.31);
  ctx.lineTo(s * 0.19, s * 0.28);
  ctx.lineTo(s * 0.13, s * 0.41);
  ctx.lineTo(0, s * 0.48);
  ctx.lineTo(-s * 0.13, s * 0.41);
  ctx.lineTo(-s * 0.19, s * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 2. Seamless Full-Head-and-Neck Midnight Bat-Cowl (ZERO bare neck, ZERO human ears!)
  const cowlG = ctx.createLinearGradient(
    hx - hr * 0.9,
    hy - hr * 1.95,
    hx + hr * 0.9,
    hy + hr * 0.95,
  );
  cowlG.addColorStop(0, fighter.palette[1].shadowHex);
  cowlG.addColorStop(0.55, fighter.palette[1].hex);
  cowlG.addColorStop(1, fighter.palette[1].highlightHex);

  ctx.fillStyle = cowlG;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.9;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.8, hy + hr * 0.82);
  ctx.lineTo(hx - hr * 0.82, hy - hr * 0.65);
  // Twin tall razor-sleek Bat-ears!
  ctx.lineTo(hx - hr * 0.72, hy - hr * 1.95);
  ctx.lineTo(hx - hr * 0.38, hy - hr * 1.12);
  ctx.quadraticCurveTo(hx + hr * 0.04, hy - hr * 1.22, hx + hr * 0.42, hy - hr * 1.12);
  ctx.lineTo(hx + hr * 0.74, hy - hr * 1.95);
  ctx.lineTo(hx + hr * 0.82, hy - hr * 0.62);
  ctx.lineTo(hx + hr * 0.8, hy + hr * 0.82);
  // Flows down cowl neck tendons straight into cape collar!
  ctx.quadraticCurveTo(hx + hr * 0.04, hy + hr * 1.14, hx - hr * 0.8, hy + hr * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cowl neck armor cord lines
  ctx.lineWidth = inkW * 0.35;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.48, hy + hr * 0.65);
  ctx.lineTo(hx - hr * 0.62, hy + hr * 0.95);
  ctx.moveTo(hx + hr * 0.52, hy + hr * 0.65);
  ctx.lineTo(hx + hr * 0.66, hy + hr * 0.95);
  ctx.stroke();

  // 3. Precision Trapezoidal Bruce Wayne Lower-Jaw Cutout (strictly on lower third of cowl!)
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.38, hy + hr * 0.24);
  ctx.lineTo(hx + hr * 0.08, hy + hr * 0.3); // sculpted cowl Bat-nose tip overhanging philtrum!
  ctx.lineTo(hx + hr * 0.46, hy + hr * 0.24);
  ctx.lineTo(hx + hr * 0.44, hy + hr * 0.72);
  ctx.quadraticCurveTo(hx + hr * 0.06, hy + hr * 0.96, hx - hr * 0.36, hy + hr * 0.72);
  ctx.closePath();

  ctx.fillStyle = fighter.anatomy.skinHex;
  ctx.fill();

  // Left jaw cel shadow + under-cowl cast shadow + grim mouth & chin cleft
  ctx.save();
  ctx.clip();
  ctx.fillStyle = fighter.anatomy.skinShadowHex;
  ctx.fillRect(hx - hr * 0.45, hy + hr * 0.2, hr * 0.32, hr * 0.8);
  ctx.fillRect(hx - hr * 0.45, hy + hr * 0.2, hr * 0.98, hr * 0.13);

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, inkW * 0.4);
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.18, hy + hr * 0.54);
  ctx.quadraticCurveTo(hx + hr * 0.06, hy + hr * 0.48, hx + hr * 0.28, hy + hr * 0.55);
  ctx.moveTo(hx + hr * 0.06, hy + hr * 0.78);
  ctx.lineTo(hx + hr * 0.06, hy + hr * 0.88);
  ctx.stroke();
  ctx.restore();

  // Re-stroke jaw aperture border cleanly
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.65;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.38, hy + hr * 0.24);
  ctx.lineTo(hx + hr * 0.08, hy + hr * 0.3);
  ctx.lineTo(hx + hr * 0.46, hy + hr * 0.24);
  ctx.lineTo(hx + hr * 0.44, hy + hr * 0.72);
  ctx.quadraticCurveTo(hx + hr * 0.06, hy + hr * 0.96, hx - hr * 0.36, hy + hr * 0.72);
  ctx.closePath();
  ctx.stroke();

  // 4. Sculpted Cowl Scowl Creases & Glowing White Angular Tactical Bat-Lenses!
  ctx.lineWidth = inkW * 0.4;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.08, hy - hr * 0.32);
  ctx.lineTo(hx + hr * 0.06, hy + hr * 0.26);
  ctx.moveTo(hx + hr * 0.18, hy - hr * 0.32);
  ctx.lineTo(hx + hr * 0.08, hy + hr * 0.26);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.48, hy - hr * 0.2);
  ctx.lineTo(hx - hr * 0.08, hy - hr * 0.08);
  ctx.lineTo(hx - hr * 0.4, hy - hr * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.54, hy - hr * 0.2);
  ctx.lineTo(hx + hr * 0.16, hy - hr * 0.08);
  ctx.lineTo(hx + hr * 0.48, hy - hr * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Foreground Gleaming Cryo-Steel Batarang
  ctx.fillStyle = fighter.palette[3].hex;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(s * 0.12, s * 0.34);
  ctx.quadraticCurveTo(s * 0.22, s * 0.2, s * 0.27, s * 0.27);
  ctx.quadraticCurveTo(s * 0.34, s * 0.16, s * 0.44, s * 0.28);
  ctx.lineTo(s * 0.31, s * 0.34);
  ctx.lineTo(s * 0.27, s * 0.31);
  ctx.lineTo(s * 0.21, s * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * The Flash 3/4 Bust: Seamless Speed Force scarlet full-head-and-neck cowl + chinstrap
 * (zero bare neck/ears), ergonomic mouth cutout, electric-blue eyes & 3D golden ear-wings.
 */
function drawFlashRealisticBust(
  ctx: CanvasRenderingContext2D,
  s: number,
  fighter: FighterSpec,
  inkW: number,
): void {
  const hr = s * 0.245;
  const hx = 0;
  const hy = -s * 0.09;

  // 1. Scarlet Friction-Suit Torso & Seamless Scarlet Cowl Neck + Lightning Crest
  const suitG = ctx.createLinearGradient(-s * 0.45, -s * 0.1, s * 0.45, s * 0.55);
  suitG.addColorStop(0, fighter.palette[0].shadowHex);
  suitG.addColorStop(0.5, fighter.palette[0].hex);
  suitG.addColorStop(1, fighter.palette[0].highlightHex);

  ctx.fillStyle = suitG;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-s * 0.46, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.38, s * 0.12, -hr * 0.7, hy + hr * 0.58);
  ctx.lineTo(hr * 0.72, hy + hr * 0.58);
  ctx.quadraticCurveTo(s * 0.4, s * 0.12, s * 0.48, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden Speed Force collar & chest piping
  ctx.strokeStyle = fighter.palette[1].hex;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.28, s * 0.2);
  ctx.quadraticCurveTo(0, s * 0.28, s * 0.3, s * 0.2);
  ctx.stroke();

  // White-and-Gold Lightning Chest Badge
  ctx.fillStyle = fighter.palette[2].hex;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(s * 0.02, s * 0.38, s * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = fighter.palette[1].hex;
  ctx.beginPath();
  ctx.moveTo(s * 0.09, s * 0.27);
  ctx.lineTo(-s * 0.02, s * 0.38);
  ctx.lineTo(s * 0.04, s * 0.38);
  ctx.lineTo(-s * 0.06, s * 0.49);
  ctx.lineTo(s * 0.06, s * 0.39);
  ctx.lineTo(0, s * 0.39);
  ctx.closePath();
  ctx.fill();

  // 2. Smooth Aerodynamic Scarlet Cowl + Sleek Chiseled V-Tapered Jaw & Thin Chinstrap!
  const cowlG = ctx.createLinearGradient(
    hx - hr * 0.9,
    hy - hr * 1.3,
    hx + hr * 0.9,
    hy + hr * 0.95,
  );
  cowlG.addColorStop(0, fighter.palette[0].shadowHex);
  cowlG.addColorStop(0.5, fighter.palette[0].hex);
  cowlG.addColorStop(0.85, fighter.palette[0].highlightHex);
  cowlG.addColorStop(1, fighter.palette[0].hex);

  ctx.fillStyle = cowlG;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.9;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.76, hy + hr * 0.36);
  ctx.bezierCurveTo(
    hx - hr * 0.88,
    hy - hr * 0.38,
    hx - hr * 0.8,
    hy - hr * 1.3,
    hx + hr * 0.04,
    hy - hr * 1.3,
  );
  ctx.bezierCurveTo(
    hx + hr * 0.86,
    hy - hr * 1.3,
    hx + hr * 0.9,
    hy - hr * 0.38,
    hx + hr * 0.78,
    hy + hr * 0.36,
  );
  // Chiseled V-tapered jaw & thin aerodynamic chinstrap!
  ctx.lineTo(hx + hr * 0.42, hy + hr * 0.86);
  ctx.quadraticCurveTo(hx + hr * 0.06, hy + hr * 0.98, hx - hr * 0.34, hy + hr * 0.86);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden aerodynamic cowl brow lightning channels
  ctx.strokeStyle = fighter.palette[1].hex;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.56, hy - hr * 0.38);
  ctx.lineTo(hx + hr * 0.05, hy - hr * 0.22);
  ctx.lineTo(hx + hr * 0.62, hy - hr * 0.38);
  ctx.stroke();

  // 3. Sharp Chiseled Mouth/Jaw Cutout with Cowl Nose-Bridge Point!
  ctx.fillStyle = fighter.anatomy.skinHex;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.62;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.42, hy + hr * 0.2);
  ctx.lineTo(hx + hr * 0.07, hy + hr * 0.28); // sculpted scarlet cowl nose-bridge tip!
  ctx.lineTo(hx + hr * 0.48, hy + hr * 0.2);
  ctx.lineTo(hx + hr * 0.38, hy + hr * 0.76);
  ctx.quadraticCurveTo(hx + hr * 0.06, hy + hr * 0.9, hx - hr * 0.3, hy + hr * 0.76);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Left jaw cel shadow + determined heroic smirk
  ctx.fillStyle = fighter.anatomy.skinShadowHex;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.41, hy + hr * 0.21);
  ctx.lineTo(hx - hr * 0.14, hy + hr * 0.24);
  ctx.lineTo(hx - hr * 0.14, hy + hr * 0.78);
  ctx.lineTo(hx - hr * 0.3, hy + hr * 0.75);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = Math.max(1.3, inkW * 0.38);
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.18, hy + hr * 0.52);
  ctx.quadraticCurveTo(hx + hr * 0.08, hy + hr * 0.56, hx + hr * 0.28, hy + hr * 0.47);
  ctx.stroke();

  // 4. Fierce Angled Comic Cowl Eye Apertures + Twin 3D Golden Lightning Ear-Wings!
  for (const [ex, dir] of [
    [hx - hr * 0.27, 1],
    [hx + hr * 0.35, -1],
  ] as const) {
    ctx.fillStyle = '#F5F9FF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(ex - dir * hr * 0.2, hy - hr * 0.19);
    ctx.lineTo(ex + dir * hr * 0.18, hy - hr * 0.09);
    ctx.lineTo(ex + dir * hr * 0.14, hy - hr * 0.02);
    ctx.lineTo(ex - dir * hr * 0.17, hy - hr * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E88FF';
    ctx.beginPath();
    ctx.arc(ex + hr * 0.02, hy - hr * 0.1, hr * 0.052, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex + hr * 0.04, hy - hr * 0.12, hr * 0.018, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = fighter.palette[1].hex;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  // Left ear-wing
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.76, hy - hr * 0.04);
  ctx.lineTo(hx - hr * 1.38, hy - hr * 0.58);
  ctx.lineTo(hx - hr * 0.98, hy - hr * 0.22);
  ctx.lineTo(hx - hr * 1.52, hy - hr * 0.48);
  ctx.lineTo(hx - hr * 0.78, hy + hr * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right ear-wing
  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.78, hy - hr * 0.08);
  ctx.lineTo(hx + hr * 1.32, hy - hr * 0.56);
  ctx.lineTo(hx + hr * 0.98, hy - hr * 0.18);
  ctx.lineTo(hx + hr * 0.8, hy + hr * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Foreground Speed Force Lightning Arc
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(s * 0.14, s * 0.36);
  ctx.lineTo(s * 0.26, s * 0.24);
  ctx.lineTo(s * 0.24, s * 0.31);
  ctx.lineTo(s * 0.41, s * 0.16);
  ctx.stroke();
  ctx.strokeStyle = fighter.palette[1].hex;
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

/**
 * Cyclops 3/4 Bust: Seamless X-Tactical cobalt full-neck cowl (zero bare neck/ears),
 * smooth wind-swept auburn hair above cowl seam, inset jaw & flush 3D Ruby Quartz Visor.
 */
function drawCyclopsRealisticBust(
  ctx: CanvasRenderingContext2D,
  s: number,
  fighter: FighterSpec,
  inkW: number,
): void {
  const hr = s * 0.245;
  const hx = 0;
  const hy = -s * 0.09;

  // 1. Cobalt Suit Shoulders, Seamless Cobalt Cowl Neck & Beveled Yellow X-Harness
  const suitG = ctx.createLinearGradient(-s * 0.45, -s * 0.05, s * 0.45, s * 0.55);
  suitG.addColorStop(0, fighter.palette[0].shadowHex);
  suitG.addColorStop(0.55, fighter.palette[0].hex);
  suitG.addColorStop(1, fighter.palette[0].highlightHex);

  ctx.fillStyle = suitG;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-s * 0.46, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.38, s * 0.12, -hr * 0.72, hy + hr * 0.56);
  ctx.lineTo(hr * 0.74, hy + hr * 0.56);
  ctx.quadraticCurveTo(s * 0.4, s * 0.12, s * 0.48, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Yellow X-Harness Bandolier
  ctx.strokeStyle = INK;
  ctx.lineWidth = s * 0.068;
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, s * 0.16);
  ctx.lineTo(s * 0.22, s * 0.54);
  ctx.stroke();
  ctx.strokeStyle = fighter.palette[1].hex;
  ctx.lineWidth = s * 0.046;
  ctx.stroke();

  // 2. Smooth Tactical Cobalt Skull-and-Cheek Cowl (seals ears & neck 100%!)
  ctx.fillStyle = suitG;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.88;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.8, hy + hr * 0.65);
  ctx.bezierCurveTo(
    hx - hr * 0.9,
    hy - hr * 0.25,
    hx - hr * 0.8,
    hy - hr * 1.15,
    hx + hr * 0.04,
    hy - hr * 1.15,
  );
  ctx.bezierCurveTo(
    hx + hr * 0.84,
    hy - hr * 1.15,
    hx + hr * 0.88,
    hy - hr * 0.25,
    hx + hr * 0.78,
    hy + hr * 0.65,
  );
  ctx.quadraticCurveTo(hx + hr * 0.04, hy + hr * 1.0, hx - hr * 0.8, hy + hr * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 3. Inset Chiseled Scott Summers Lower-Face Opening below Visor
  ctx.fillStyle = fighter.anatomy.skinHex;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.65;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.44, hy + hr * 0.04);
  ctx.lineTo(hx + hr * 0.52, hy + hr * 0.04);
  ctx.lineTo(hx + hr * 0.46, hy + hr * 0.68);
  ctx.quadraticCurveTo(hx + hr * 0.06, hy + hr * 0.96, hx - hr * 0.38, hy + hr * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = fighter.anatomy.skinShadowHex;
  ctx.fillRect(hx - hr * 0.5, hy, hr * 0.34, hr * 0.98);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, inkW * 0.36);
  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.14, hy + hr * 0.08);
  ctx.lineTo(hx + hr * 0.19, hy + hr * 0.24);
  ctx.lineTo(hx + hr * 0.02, hy + hr * 0.26);
  ctx.moveTo(hx - hr * 0.18, hy + hr * 0.52);
  ctx.quadraticCurveTo(hx + hr * 0.08, hy + hr * 0.47, hx + hr * 0.28, hy + hr * 0.53);
  ctx.stroke();
  ctx.restore();

  // 4. Smooth Multi-Ribbon Wind-Swept Auburn Hair emerging cleanly from open-top cowl!
  const hairG = ctx.createLinearGradient(
    hx - hr * 0.8,
    hy - hr * 1.55,
    hx + hr * 0.9,
    hy - hr * 0.55,
  );
  hairG.addColorStop(0, '#3D1B0A');
  hairG.addColorStop(0.5, '#783D1E');
  hairG.addColorStop(1, '#B8663B');

  ctx.fillStyle = hairG;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.82;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.76, hy - hr * 0.62);
  ctx.bezierCurveTo(
    hx - hr * 0.72,
    hy - hr * 1.38,
    hx - hr * 0.12,
    hy - hr * 1.56,
    hx + hr * 0.34,
    hy - hr * 1.4,
  );
  ctx.bezierCurveTo(
    hx + hr * 0.68,
    hy - hr * 1.45,
    hx + hr * 0.92,
    hy - hr * 1.15,
    hx + hr * 0.75,
    hy - hr * 0.6,
  );
  ctx.quadraticCurveTo(hx + hr * 0.04, hy - hr * 0.76, hx - hr * 0.76, hy - hr * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Smooth hair wave strand lines
  ctx.lineWidth = Math.max(1.0, inkW * 0.28);
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.48, hy - hr * 0.84);
  ctx.bezierCurveTo(
    hx - hr * 0.15,
    hy - hr * 1.24,
    hx + hr * 0.28,
    hy - hr * 1.26,
    hx + hr * 0.58,
    hy - hr * 0.98,
  );
  ctx.stroke();

  // 5. Machined 3D Beveled Titanium Ruby-Quartz Visor
  const vGrad = ctx.createLinearGradient(
    hx - hr * 0.9,
    hy - hr * 0.36,
    hx + hr * 0.92,
    hy + hr * 0.08,
  );
  vGrad.addColorStop(0, '#2C3342');
  vGrad.addColorStop(0.35, '#9AA8BF');
  vGrad.addColorStop(0.55, '#E4EEFA');
  vGrad.addColorStop(1, '#495469');

  ctx.fillStyle = vGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.82;
  ctx.beginPath();
  ctx.roundRect(
    hx - hr * 0.86,
    hy - hr * 0.34,
    hr * 1.76,
    hr * 0.42,
    hr * 0.11,
  );
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = fighter.palette[1].hex;
  ctx.beginPath();
  ctx.arc(hx - hr * 0.8, hy - hr * 0.13, hr * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const lensGrad = ctx.createLinearGradient(
    hx - hr * 0.62,
    hy - hr * 0.23,
    hx + hr * 0.82,
    hy - hr * 0.03,
  );
  lensGrad.addColorStop(0, '#7A0318');
  lensGrad.addColorStop(0.45, '#FF173D');
  lensGrad.addColorStop(0.75, '#FF758F');
  lensGrad.addColorStop(1, '#B80727');

  ctx.fillStyle = lensGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(
    hx - hr * 0.62,
    hy - hr * 0.21,
    hr * 1.42,
    hr * 0.18,
    hr * 0.06,
  );
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(
    hx + hr * 0.2,
    hy - hr * 0.12,
    hr * 0.78,
    hr * 0.04,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
}

// ============================================================================
// DEDICATED MODEL B PORTRAIT: HUMAN TORCH (100% ENGULFED IN LIVING PLASMA FIRE!)
// ============================================================================

function drawHumanTorchRealisticBust(
  ctx: CanvasRenderingContext2D,
  s: number,
  fighter: FighterSpec,
  inkW: number,
): void {
  const hr = s * 0.245;
  const hx = 0;
  const hy = -s * 0.06;

  // 1. Ambient Radiant Fire Corona behind Johnny's Head & Shoulders
  const corona = ctx.createRadialGradient(0, -s * 0.05, s * 0.05, 0, -s * 0.05, s * 0.56);
  corona.addColorStop(0, 'rgba(255, 245, 175, 0.65)');
  corona.addColorStop(0.5, 'rgba(255, 90, 20, 0.42)');
  corona.addColorStop(1, 'rgba(180, 20, 5, 0)');
  ctx.fillStyle = corona;
  ctx.beginPath();
  ctx.arc(0, -s * 0.05, s * 0.56, 0, Math.PI * 2);
  ctx.fill();

  // 2. Blazing Flame-Engulfed Shoulders, Neck & Glowing "4" Emblem (ZERO white shirt collar!)
  const bodyFire = ctx.createLinearGradient(0, s * 0.55, 0, -s * 0.05);
  bodyFire.addColorStop(0, '#B81B05');
  bodyFire.addColorStop(0.45, '#FF5417');
  bodyFire.addColorStop(0.85, '#FFA826');
  bodyFire.addColorStop(1, '#FFF3AD');

  ctx.fillStyle = bodyFire;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.9;
  ctx.beginPath();
  ctx.moveTo(-s * 0.46, s * 0.56);
  // Shoulder flame licks rising off deltoids!
  ctx.quadraticCurveTo(-s * 0.42, s * 0.22, -s * 0.34, s * 0.08);
  ctx.lineTo(-s * 0.26, s * 0.17);
  ctx.quadraticCurveTo(-hr * 0.72, s * 0.08, -hr * 0.66, hy + hr * 0.55);
  ctx.lineTo(hr * 0.68, hy + hr * 0.55);
  ctx.quadraticCurveTo(hr * 0.78, s * 0.08, s * 0.28, s * 0.16);
  ctx.lineTo(s * 0.36, s * 0.06);
  ctx.quadraticCurveTo(s * 0.44, s * 0.22, s * 0.48, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing Incandescent "4" Chest Emblem inside flames
  ctx.fillStyle = '#FFF9D9';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(s * 0.02, s * 0.37, s * 0.088, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = fighter.palette[1].hex;
  ctx.font = `900 ${Math.round(s * 0.125)}px Bahnschrift, Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('4', s * 0.02, s * 0.375);

  // 3. Outer Roaring Crimson-Orange Flame Envelope wrapping continuously from under chin up into S-curve fire plumes!
  const outerHeadFire = ctx.createLinearGradient(0, hy + hr * 1.0, 0, hy - hr * 2.25);
  outerHeadFire.addColorStop(0, '#FF6A14');
  outerHeadFire.addColorStop(0.5, '#FF330A');
  outerHeadFire.addColorStop(1, '#A81203');

  ctx.fillStyle = outerHeadFire;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.9;
  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.04, hy + hr * 0.98);
  // Left cheek & temple engulfed in upward-streaming S-curve fire tongues (NO human ear!)
  ctx.bezierCurveTo(
    hx - hr * 0.72,
    hy + hr * 0.88,
    hx - hr * 1.12,
    hy + hr * 0.18,
    hx - hr * 0.96,
    hy - hr * 0.52,
  );
  ctx.quadraticCurveTo(hx - hr * 1.24, hy - hr * 0.95, hx - hr * 0.98, hy - hr * 1.48);
  ctx.quadraticCurveTo(hx - hr * 0.72, hy - hr * 1.15, hx - hr * 0.62, hy - hr * 0.98);
  // Left-center roaring torch tongue
  ctx.bezierCurveTo(
    hx - hr * 0.74,
    hy - hr * 1.52,
    hx - hr * 0.45,
    hy - hr * 1.98,
    hx - hr * 0.22,
    hy - hr * 1.72,
  );
  // Central apex flame tongue!
  ctx.bezierCurveTo(
    hx - hr * 0.12,
    hy - hr * 2.05,
    hx + hr * 0.22,
    hy - hr * 2.28,
    hx + hr * 0.28,
    hy - hr * 1.85,
  );
  ctx.quadraticCurveTo(hx + hr * 0.34, hy - hr * 1.38, hx + hr * 0.46, hy - hr * 1.22);
  // Right temple & cheek roaring fire licks
  ctx.bezierCurveTo(
    hx + hr * 0.72,
    hy - hr * 1.74,
    hx + hr * 1.12,
    hy - hr * 1.45,
    hx + hr * 0.94,
    hy - hr * 0.76,
  );
  ctx.bezierCurveTo(
    hx + hr * 1.14,
    hy - hr * 0.18,
    hx + hr * 0.82,
    hy + hr * 0.84,
    hx + hr * 0.04,
    hy + hr * 0.98,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 4. Mid Solar-Amber Sculpted Plasma Face & Flame Ribbons (seamless organic flow—zero horizontal crown line!)
  const midPlasma = ctx.createLinearGradient(0, hy + hr * 0.86, 0, hy - hr * 1.65);
  midPlasma.addColorStop(0, '#FFF2A6');
  midPlasma.addColorStop(0.5, '#FF9E1B');
  midPlasma.addColorStop(1, '#FF4D0D');

  ctx.fillStyle = midPlasma;
  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.04, hy + hr * 0.88);
  ctx.bezierCurveTo(
    hx - hr * 0.62,
    hy + hr * 0.78,
    hx - hr * 0.78,
    hy + hr * 0.05,
    hx - hr * 0.68,
    hy - hr * 0.65,
  );
  ctx.quadraticCurveTo(hx - hr * 0.75, hy - hr * 1.18, hx - hr * 0.42, hy - hr * 1.48);
  ctx.quadraticCurveTo(hx - hr * 0.25, hy - hr * 1.05, hx - hr * 0.15, hy - hr * 0.92);
  ctx.quadraticCurveTo(hx + hr * 0.08, hy - hr * 1.72, hx + hr * 0.22, hy - hr * 1.56);
  ctx.quadraticCurveTo(hx + hr * 0.32, hy - hr * 1.08, hx + hr * 0.56, hy - hr * 1.32);
  ctx.bezierCurveTo(
    hx + hr * 0.82,
    hy - hr * 0.65,
    hx + hr * 0.72,
    hy + hr * 0.75,
    hx + hr * 0.04,
    hy + hr * 0.88,
  );
  ctx.closePath();
  ctx.fill();

  // 5. Incandescent White-Yellow Core Visage + Blazing White Comic Eyes & Classic Marvel Flame Striations!
  const coreGlow = ctx.createRadialGradient(
    hx + hr * 0.06,
    hy - hr * 0.02,
    hr * 0.05,
    hx + hr * 0.05,
    hy - hr * 0.05,
    hr * 0.74,
  );
  coreGlow.addColorStop(0, '#FFFFE8');
  coreGlow.addColorStop(0.65, '#FFE885');
  coreGlow.addColorStop(1, 'rgba(255, 158, 27, 0)');
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.ellipse(hx + hr * 0.05, hy - hr * 0.02, hr * 0.58, hr * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  // Blazing white-hot angular comic eyes with fiery outer rim
  for (const [ex, dir] of [
    [hx - hr * 0.25, 1],
    [hx + hr * 0.33, -1],
  ] as const) {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#C91D06';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ex - dir * hr * 0.18, hy - hr * 0.18);
    ctx.lineTo(ex + dir * hr * 0.17, hy - hr * 0.1);
    ctx.lineTo(ex + dir * hr * 0.12, hy - hr * 0.02);
    ctx.lineTo(ex - dir * hr * 0.15, hy - hr * 0.07);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Confident blazing smirk & iconic vertical Kirby/Byrne Human Torch flame-contour ink dashes!
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, inkW * 0.34);
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.22, hy + hr * 0.46);
  ctx.quadraticCurveTo(hx + hr * 0.06, hy + hr * 0.58, hx + hr * 0.32, hy + hr * 0.42);
  // Vertical flame-contour lines running across forehead, cheeks, chin & chest!
  const dashes = [
    [-0.36, -0.78, -0.35],
    [-0.08, -1.15, -0.45],
    [0.18, -1.22, -0.42],
    [0.44, -0.82, -0.36],
    [-0.42, 0.08, 0.45],
    [0.08, 0.04, 0.26],
    [0.48, 0.06, 0.44],
    [-0.14, 0.62, 0.86],
    [0.2, 0.6, 0.85],
  ] as const;
  for (const [dx, y0, y1] of dashes) {
    ctx.moveTo(hx + hr * dx, hy + hr * y0);
    ctx.lineTo(hx + hr * dx, hy + hr * y1);
  }
  ctx.stroke();

  // Rising diamond fire ember sparks around portrait
  for (const [sx, sy, sr] of [
    [-s * 0.34, -s * 0.22, s * 0.032],
    [s * 0.34, -s * 0.26, s * 0.036],
    [s * 0.38, s * 0.14, s * 0.028],
    [-s * 0.38, s * 0.08, s * 0.025],
  ] as const) {
    ctx.fillStyle = '#FFF7C2';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy - sr);
    ctx.lineTo(sx + sr * 0.65, sy);
    ctx.lineTo(sx, sy + sr);
    ctx.lineTo(sx - sr * 0.65, sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

// ============================================================================
// MODEL C PORTRAITS: SENTRY, SUPERMAN, SUPERGIRL, GREEN LANTERN
// ============================================================================

function drawRealisticPortraitBust(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fighter: FighterSpec,
  crisisMode: boolean,
): void {
  const s = Math.min(w, h);
  const cx = w * 0.52;
  const cy = h * 0.53;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.05);

  const inkW = Math.max(2.6, s * 0.02);

  if (fighter.id === 'doom') {
    drawDoomRealisticBust(ctx, s, fighter, inkW);
    ctx.restore();
    return;
  }
  if (fighter.id === 'magneto') {
    drawMagnetoRealisticBust(ctx, s, fighter, inkW);
    ctx.restore();
    return;
  }
  if (fighter.id === 'batman') {
    drawBatmanRealisticBust(ctx, s, fighter, inkW);
    ctx.restore();
    return;
  }
  if (fighter.id === 'flash') {
    drawFlashRealisticBust(ctx, s, fighter, inkW);
    ctx.restore();
    return;
  }
  if (fighter.id === 'cyclops') {
    drawCyclopsRealisticBust(ctx, s, fighter, inkW);
    ctx.restore();
    return;
  }
  if (fighter.id === 'torch') {
    drawHumanTorchRealisticBust(ctx, s, fighter, inkW);
    ctx.restore();
    return;
  }

  const isFemale = fighter.id === 'supergirl';
  const hr = s * (isFemale ? 0.235 : 0.245);
  const hx = 0;
  const hy = -s * 0.1;

  // 1. Back Flowing Cape & Smooth S-Wave Back Hair Volumes
  if (fighter.anatomy.capeStyle !== 'none') {
    const capeHex = fighter.palette[1].hex;
    const capeDark = fighter.palette[1].shadowHex;
    const cGrad = ctx.createLinearGradient(
      -s * 0.5,
      -s * 0.1,
      s * 0.45,
      s * 0.55,
    );
    cGrad.addColorStop(0, capeDark);
    cGrad.addColorStop(0.55, capeHex);
    cGrad.addColorStop(1, fighter.palette[1].highlightHex);

    ctx.fillStyle = cGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.moveTo(-s * 0.54, s * 0.56);
    ctx.quadraticCurveTo(-s * 0.46, s * 0.04, -s * 0.16, -s * 0.04);
    ctx.lineTo(s * 0.32, s * 0.02);
    ctx.lineTo(s * 0.5, s * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (fighter.id === 'sentry' || fighter.id === 'supergirl') {
    const hairSw =
      fighter.id === 'supergirl' ? fighter.palette[2] : fighter.palette[0];
    const hGrad = ctx.createLinearGradient(
      hx - hr * 1.7,
      hy - hr * 1.25,
      hx + hr * 1.35,
      hy + hr * 1.3,
    );
    if (fighter.id === 'sentry' && crisisMode) {
      hGrad.addColorStop(0, '#0C0517');
      hGrad.addColorStop(0.55, '#251040');
      hGrad.addColorStop(1, '#58228F');
    } else {
      hGrad.addColorStop(0, hairSw.shadowHex);
      hGrad.addColorStop(0.5, hairSw.hex);
      hGrad.addColorStop(1, hairSw.highlightHex);
    }

    ctx.fillStyle = hGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.88;
    ctx.beginPath();
    ctx.moveTo(hx - hr * 0.72, hy - hr * 1.05);
    // Smooth organic S-curve shoulder-length waves on both sides!
    ctx.bezierCurveTo(
      hx - hr * 1.55,
      hy - hr * 0.78,
      hx - hr * 1.32,
      hy + hr * 0.25,
      hx - hr * 1.62,
      hy + hr * 0.95,
    );
    ctx.quadraticCurveTo(hx - hr * 1.32, hy + hr * 1.28, hx - hr * 0.78, hy + hr * 1.18);
    ctx.lineTo(hx + hr * 0.86, hy + hr * 1.16);
    ctx.quadraticCurveTo(hx + hr * 1.32, hy + hr * 1.22, hx + hr * 1.46, hy + hr * 0.88);
    ctx.bezierCurveTo(
      hx + hr * 1.24,
      hy + hr * 0.22,
      hx + hr * 1.42,
      hy - hr * 0.75,
      hx + hr * 0.72,
      hy - hr * 1.05,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2. Sculpted Shoulders & Suit Torso
  const torsoSwatch =
    fighter.id === 'green-lantern' ? fighter.palette[1] : fighter.palette[0];
  const chestGrad = ctx.createLinearGradient(
    -s * 0.44,
    s * 0.1,
    s * 0.44,
    s * 0.5,
  );
  chestGrad.addColorStop(0, torsoSwatch.shadowHex);
  chestGrad.addColorStop(0.48, torsoSwatch.hex);
  chestGrad.addColorStop(0.88, torsoSwatch.highlightHex);
  chestGrad.addColorStop(1, torsoSwatch.hex);

  ctx.fillStyle = chestGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-s * 0.45, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.38, s * 0.12, -s * 0.14, s * 0.08);
  ctx.lineTo(s * 0.18, s * 0.08);
  ctx.quadraticCurveTo(s * 0.4, s * 0.12, s * 0.46, s * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (fighter.id === 'superman' || fighter.id === 'supergirl') {
    ctx.fillStyle = fighter.palette[2].hex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-s * 0.14, s * 0.25);
    ctx.lineTo(s * 0.18, s * 0.25);
    ctx.lineTo(s * 0.21, s * 0.35);
    ctx.lineTo(s * 0.02, s * 0.52);
    ctx.lineTo(-s * 0.17, s * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = fighter.palette[1].hex;
    ctx.lineWidth = s * 0.036;
    ctx.beginPath();
    ctx.moveTo(s * 0.11, s * 0.29);
    ctx.lineTo(-s * 0.08, s * 0.36);
    ctx.lineTo(s * 0.09, s * 0.44);
    ctx.stroke();
  } else if (fighter.id === 'sentry') {
    // Watchtower midnight cape collar clasps at shoulders
    for (const ox of [-s * 0.19, s * 0.21]) {
      ctx.fillStyle = fighter.palette[2].hex;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(ox, s * 0.18, s * 0.044, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 3. Muscular Neck Column & Tailored Suit Collars (Green Lantern & Supergirl)
  const skinBase = fighter.anatomy.skinHex;
  const skinShadow =
    fighter.id === 'sentry' && crisisMode
      ? '#110620'
      : fighter.anatomy.skinShadowHex;

  const neckW = isFemale ? hr * 0.52 : hr * 0.66;
  ctx.fillStyle = skinBase;
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.78;
  ctx.beginPath();
  ctx.moveTo(hx - neckW, hy + hr * 0.55);
  ctx.lineTo(hx - neckW * 1.12, s * 0.16);
  ctx.quadraticCurveTo(hx + hr * 0.04, s * 0.23, hx + neckW * 1.1, s * 0.15);
  ctx.lineTo(hx + neckW * 0.96, hy + hr * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.moveTo(hx - neckW, hy + hr * 0.55);
  ctx.lineTo(hx + neckW * 0.85, hy + hr * 0.86);
  ctx.lineTo(hx - neckW * 0.15, s * 0.18);
  ctx.lineTo(hx - neckW * 1.1, s * 0.16);
  ctx.closePath();
  ctx.fill();

  if (fighter.id === 'green-lantern' || fighter.id === 'supergirl') {
    ctx.fillStyle = fighter.palette[0].hex;
    ctx.strokeStyle =
      fighter.id === 'green-lantern'
        ? fighter.palette[1].hex
        : fighter.palette[2].hex;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(hx - neckW * 1.08, s * 0.09);
    ctx.quadraticCurveTo(hx + hr * 0.04, s * 0.16, hx + neckW * 1.06, s * 0.09);
    ctx.lineTo(hx + neckW * 1.15, s * 0.18);
    ctx.quadraticCurveTo(hx + hr * 0.04, s * 0.25, hx - neckW * 1.16, s * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 4. Anatomical Ear (hidden under Sentry's long framing hair waves!)
  if (fighter.id !== 'sentry') {
    ctx.fillStyle = skinShadow;
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.65;
    ctx.beginPath();
    ctx.ellipse(
      hx - hr * 0.78,
      hy + hr * 0.04,
      hr * 0.17,
      hr * 0.31,
      -0.12,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
  }

  // 5. Realistic 3/4 Chiseled Cranium, Cheekbones & Jawline
  const traceRealisticFace = () => {
    ctx.beginPath();
    ctx.moveTo(hx - hr * 0.76, hy - hr * 0.46);
    ctx.bezierCurveTo(
      hx - hr * 0.76,
      hy - hr * 1.24,
      hx + hr * 0.68,
      hy - hr * 1.24,
      hx + hr * 0.78,
      hy - hr * 0.48,
    );
    ctx.lineTo(hx + hr * 0.82, hy - hr * 0.24);
    ctx.lineTo(hx + hr * 0.76, hy - hr * 0.1);
    ctx.quadraticCurveTo(
      hx + hr * (isFemale ? 0.82 : 0.85),
      hy + hr * 0.08,
      hx + hr * (isFemale ? 0.74 : 0.78),
      hy + hr * 0.3,
    );
    ctx.quadraticCurveTo(
      hx + hr * (isFemale ? 0.56 : 0.66),
      hy + hr * 0.76,
      hx + hr * (isFemale ? 0.24 : 0.32),
      hy + hr * (isFemale ? 0.92 : 0.96),
    );
    ctx.lineTo(
      hx - hr * (isFemale ? 0.12 : 0.18),
      hy + hr * (isFemale ? 0.91 : 0.95),
    );
    ctx.quadraticCurveTo(
      hx - hr * (isFemale ? 0.56 : 0.66),
      hy + hr * 0.72,
      hx - hr * 0.72,
      hy + hr * 0.42,
    );
    ctx.lineTo(hx - hr * 0.76, hy - hr * 0.46);
    ctx.closePath();
  };

  const skinGrad = ctx.createRadialGradient(
    hx + hr * 0.24,
    hy - hr * 0.18,
    hr * 0.08,
    hx + hr * 0.05,
    hy + hr * 0.05,
    hr * 1.18,
  );
  skinGrad.addColorStop(0, skinBase);
  skinGrad.addColorStop(0.68, skinBase);
  skinGrad.addColorStop(1, skinShadow);

  traceRealisticFace();
  ctx.fillStyle = skinGrad;
  ctx.fill();

  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.76, hy - hr * 0.46);
  ctx.lineTo(
    hx + (fighter.id === 'sentry' && crisisMode ? hr * 0.04 : -hr * 0.18),
    hy - hr * 1.05,
  );
  ctx.lineTo(
    hx + (fighter.id === 'sentry' && crisisMode ? hr * 0.04 : -hr * 0.22),
    hy - hr * 0.08,
  );
  ctx.quadraticCurveTo(
    hx - hr * 0.04,
    hy + hr * 0.22,
    hx - hr * 0.26,
    hy + hr * 0.46,
  );
  ctx.lineTo(hx - hr * 0.16, hy + hr * 0.92);
  ctx.quadraticCurveTo(
    hx - hr * 0.64,
    hy + hr * 0.72,
    hx - hr * 0.72,
    hy + hr * 0.42,
  );
  ctx.closePath();
  ctx.fill();

  traceRealisticFace();
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.9;
  ctx.stroke();

  // 6. Nose, Lips & Chin Planes
  const noseTipX = hx + hr * 0.16;
  const noseTipY = hy + hr * 0.22;

  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.06, hy - hr * 0.18);
  ctx.lineTo(noseTipX, noseTipY);
  ctx.lineTo(hx + hr * 0.25, hy + hr * 0.21);
  ctx.lineTo(hx + hr * 0.14, hy + hr * 0.3);
  ctx.lineTo(hx - hr * 0.05, hy + hr * 0.23);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, inkW * 0.36);
  ctx.beginPath();
  ctx.moveTo(hx + hr * 0.11, hy - hr * 0.16);
  ctx.lineTo(noseTipX + hr * 0.04, noseTipY - hr * 0.02);
  ctx.quadraticCurveTo(
    noseTipX,
    noseTipY + hr * 0.05,
    hx - hr * 0.03,
    hy + hr * 0.21,
  );
  ctx.stroke();

  const mouthY = hy + hr * 0.5;
  ctx.fillStyle = isFemale ? '#B85A62' : skinShadow;
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.22, mouthY);
  ctx.quadraticCurveTo(
    hx - hr * 0.02,
    mouthY - hr * 0.07,
    hx + hr * 0.08,
    mouthY - hr * 0.045,
  );
  ctx.quadraticCurveTo(
    hx + hr * 0.18,
    mouthY - hr * 0.07,
    hx + hr * 0.32,
    mouthY - hr * 0.01,
  );
  ctx.quadraticCurveTo(hx + hr * 0.08, mouthY + hr * 0.02, hx - hr * 0.22, mouthY);
  ctx.closePath();
  ctx.fill();

  if (isFemale) {
    ctx.fillStyle = '#D9777F';
    ctx.beginPath();
    ctx.moveTo(hx - hr * 0.18, mouthY + hr * 0.005);
    ctx.quadraticCurveTo(
      hx + hr * 0.08,
      mouthY + hr * 0.11,
      hx + hr * 0.28,
      mouthY,
    );
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.3, inkW * 0.4);
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.22, mouthY + hr * 0.01);
  ctx.quadraticCurveTo(
    hx + hr * 0.08,
    mouthY - hr * 0.025,
    hx + hr * 0.32,
    mouthY + hr * 0.01,
  );
  ctx.stroke();

  if (fighter.id === 'green-lantern') {
    ctx.fillStyle = 'rgba(16, 20, 25, 0.32)';
    ctx.fillRect(hx - hr * 0.2, mouthY - hr * 0.1, hr * 0.5, hr * 0.06);
  }

  // 7. Expressive Almond Eyes, Irises & Catchlights
  const eyeConfigs = [
    {
      cx: hx - hr * 0.26,
      cy: hy - hr * 0.13,
      rx: hr * 0.165,
      ry: hr * 0.072,
      tilt: 0.06,
    },
    {
      cx: hx + hr * 0.36,
      cy: hy - hr * 0.14,
      rx: hr * 0.155,
      ry: hr * 0.07,
      tilt: -0.06,
    },
  ];

  const emissiveEye = fighter.id === 'sentry' && crisisMode;
  const irisHex =
    fighter.id === 'superman'
      ? '#1E78FF'
      : fighter.id === 'supergirl'
        ? '#FF3D5A'
        : fighter.id === 'green-lantern'
          ? '#1EFF93'
          : crisisMode
            ? '#B966FF'
            : '#E6A100';

  for (let idx = 0; idx < eyeConfigs.length; idx += 1) {
    const e = eyeConfigs[idx]!;
    const dir = idx === 0 ? 1 : -1;

    ctx.fillStyle = 'rgba(9, 11, 16, 0.26)';
    ctx.beginPath();
    ctx.ellipse(
      e.cx,
      e.cy - hr * 0.04,
      e.rx * 1.15,
      e.ry * 1.35,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.fillStyle =
      fighter.id === 'supergirl' || fighter.id === 'sentry'
        ? '#8C5B08'
        : '#111520';
    ctx.beginPath();
    ctx.moveTo(e.cx - dir * e.rx * 1.15, e.cy - hr * 0.13);
    ctx.lineTo(e.cx + dir * e.rx * 1.1, e.cy - hr * 0.07);
    ctx.lineTo(e.cx + dir * e.rx * 1.05, e.cy - hr * 0.12);
    ctx.lineTo(e.cx - dir * e.rx * 1.05, e.cy - hr * 0.19);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = emissiveEye ? irisHex : '#F4F8FF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, inkW * 0.42);
    ctx.beginPath();
    ctx.ellipse(e.cx, e.cy, e.rx, e.ry, e.tilt, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!emissiveEye) {
      ctx.fillStyle = irisHex;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(e.cx + hr * 0.015, e.cy, e.ry * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(e.cx + hr * 0.018, e.cy, e.ry * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(
      e.cx + hr * 0.045,
      e.cy - hr * 0.022,
      hr * 0.022,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // 8. Smooth C1 Bezier Hair Architecture for Superman, Green Lantern, Supergirl & SENTRY!
  if (fighter.id === 'superman') {
    ctx.fillStyle = '#0F1522';
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.82;
    ctx.beginPath();
    ctx.moveTo(hx - hr * 0.8, hy - hr * 0.16);
    ctx.bezierCurveTo(
      hx - hr * 0.96,
      hy - hr * 1.32,
      hx - hr * 0.1,
      hy - hr * 1.46,
      hx + hr * 0.54,
      hy - hr * 1.28,
    );
    ctx.quadraticCurveTo(
      hx + hr * 0.92,
      hy - hr * 1.14,
      hx + hr * 0.82,
      hy - hr * 0.48,
    );
    ctx.lineTo(hx + hr * 0.46, hy - hr * 0.66);
    ctx.lineTo(hx - hr * 0.38, hy - hr * 0.62);
    ctx.lineTo(hx - hr * 0.64, hy - hr * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2A4F87';
    ctx.beginPath();
    ctx.ellipse(
      hx - hr * 0.1,
      hy - hr * 0.98,
      hr * 0.38,
      hr * 0.11,
      -0.18,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.82;
    ctx.beginPath();
    ctx.moveTo(hx + hr * 0.16, hy - hr * 0.7);
    ctx.bezierCurveTo(
      hx + hr * 0.48,
      hy - hr * 0.48,
      hx - hr * 0.02,
      hy - hr * 0.3,
      hx + hr * 0.28,
      hy - hr * 0.2,
    );
    ctx.stroke();
  } else if (fighter.id === 'green-lantern') {
    ctx.fillStyle = '#11151B';
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.8;
    ctx.beginPath();
    ctx.moveTo(hx - hr * 0.77, hy - hr * 0.22);
    ctx.lineTo(hx - hr * 0.76, hy - hr * 1.16);
    ctx.quadraticCurveTo(
      hx + hr * 0.02,
      hy - hr * 1.28,
      hx + hr * 0.75,
      hy - hr * 1.12,
    );
    ctx.lineTo(hx + hr * 0.78, hy - hr * 0.56);
    ctx.lineTo(hx + hr * 0.66, hy - hr * 0.66);
    ctx.lineTo(hx - hr * 0.52, hy - hr * 0.66);
    ctx.lineTo(hx - hr * 0.64, hy - hr * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Foreground Hexagonal Hard-Light Construct
    const fx = s * 0.27;
    const fy = s * 0.26;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.fillStyle = 'rgba(36, 255, 153, 0.22)';
    ctx.strokeStyle = fighter.palette[3].hex;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * s * 0.115;
      const py = Math.sin(a) * s * 0.115;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (fighter.id === 'supergirl') {
    const bGrad = ctx.createLinearGradient(
      hx - hr * 0.95,
      hy - hr * 1.45,
      hx + hr * 0.95,
      hy + hr * 0.15,
    );
    bGrad.addColorStop(0, fighter.palette[2].shadowHex);
    bGrad.addColorStop(0.45, fighter.palette[2].hex);
    bGrad.addColorStop(1, fighter.palette[2].highlightHex);

    ctx.fillStyle = bGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.78;
    ctx.beginPath();
    ctx.moveTo(hx - hr * 0.84, hy - hr * 0.12);
    ctx.bezierCurveTo(
      hx - hr * 0.84,
      hy - hr * 1.38,
      hx + hr * 0.24,
      hy - hr * 1.48,
      hx + hr * 0.9,
      hy - hr * 0.56,
    );
    ctx.quadraticCurveTo(hx + hr * 0.88, hy - hr * 0.18, hx + hr * 0.76, hy + hr * 0.14);
    ctx.quadraticCurveTo(hx + hr * 0.58, hy - hr * 0.54, hx + hr * 0.14, hy - hr * 0.64);
    ctx.bezierCurveTo(
      hx - hr * 0.25,
      hy - hr * 0.68,
      hx - hr * 0.58,
      hy - hr * 0.44,
      hx - hr * 0.72,
      hy + hr * 0.04,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // SENTRY: Lush, Voluminous Parted Wavy Golden Locks (smooth C1 cubic beziers — zero helmet blob!)
    const sGrad = ctx.createLinearGradient(
      hx - hr * 1.15,
      hy - hr * 1.48,
      hx + hr * 1.15,
      hy + hr * 0.85,
    );
    if (crisisMode) {
      sGrad.addColorStop(0, '#120624');
      sGrad.addColorStop(0.55, '#2E1454');
      sGrad.addColorStop(1, '#6A29AD');
    } else {
      sGrad.addColorStop(0, fighter.palette[0].shadowHex);
      sGrad.addColorStop(0.45, fighter.palette[0].hex);
      sGrad.addColorStop(0.85, fighter.palette[0].highlightHex);
      sGrad.addColorStop(1, fighter.palette[0].hex);
    }

    ctx.fillStyle = sGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.8;

    // Left voluminous golden wave rising above crown part and sweeping down past left cheekbone!
    ctx.beginPath();
    ctx.moveTo(hx - hr * 0.14, hy - hr * 1.18); // natural off-center wave part!
    ctx.bezierCurveTo(
      hx - hr * 0.75,
      hy - hr * 1.54,
      hx - hr * 1.24,
      hy - hr * 0.88,
      hx - hr * 1.08,
      hy + hr * 0.05,
    );
    ctx.bezierCurveTo(
      hx - hr * 0.98,
      hy + hr * 0.55,
      hx - hr * 1.15,
      hy + hr * 0.92,
      hx - hr * 0.82,
      hy + hr * 1.08,
    );
    ctx.bezierCurveTo(
      hx - hr * 0.56,
      hy + hr * 0.82,
      hx - hr * 0.68,
      hy + hr * 0.15,
      hx - hr * 0.62,
      hy - hr * 0.42,
    );
    ctx.bezierCurveTo(
      hx - hr * 0.55,
      hy - hr * 0.76,
      hx - hr * 0.28,
      hy - hr * 0.92,
      hx - hr * 0.12,
      hy - hr * 0.78,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right voluminous golden wave sweeping gracefully across upper right temple & down right jaw!
    ctx.beginPath();
    ctx.moveTo(hx - hr * 0.14, hy - hr * 1.18);
    ctx.bezierCurveTo(
      hx + hr * 0.35,
      hy - hr * 1.56,
      hx + hr * 1.12,
      hy - hr * 1.08,
      hx + hr * 1.04,
      hy - hr * 0.12,
    );
    ctx.bezierCurveTo(
      hx + hr * 0.98,
      hy + hr * 0.45,
      hx + hr * 1.12,
      hy + hr * 0.86,
      hx + hr * 0.84,
      hy + hr * 1.04,
    );
    ctx.bezierCurveTo(
      hx + hr * 0.64,
      hy + hr * 0.76,
      hx + hr * 0.76,
      hy + hr * 0.12,
      hx + hr * 0.7,
      hy - hr * 0.45,
    );
    ctx.bezierCurveTo(
      hx + hr * 0.58,
      hy - hr * 0.82,
      hx + hr * 0.14,
      hy - hr * 0.92,
      hx - hr * 0.12,
      hy - hr * 0.78,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Interior golden hair sheen wave lines
    ctx.strokeStyle = crisisMode ? '#9D3BFF' : fighter.palette[0].highlightHex;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hx - hr * 0.36, hy - hr * 1.16);
    ctx.bezierCurveTo(
      hx - hr * 0.86,
      hy - hr * 0.85,
      hx - hr * 0.82,
      hy - hr * 0.12,
      hx - hr * 0.84,
      hy + hr * 0.52,
    );
    ctx.moveTo(hx + hr * 0.22, hy - hr * 1.18);
    ctx.bezierCurveTo(
      hx + hr * 0.78,
      hy - hr * 0.92,
      hx + hr * 0.86,
      hy - hr * 0.22,
      hx + hr * 0.86,
      hy + hr * 0.48,
    );
    ctx.stroke();
  }

  ctx.restore();
}

export function renderFighterPortrait(
  canvas: HTMLCanvasElement,
  fighter: FighterSpec,
  options: PortraitRenderOptions = {},
): void {
  const {
    facing = 1,
    silhouetteMode = false,
    halftoneMode = true,
    crisisMode = false,
    compact = false,
  } = options;

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const rect = canvas.getBoundingClientRect();
  const logicalW = Math.max(64, Math.round(rect.width || canvas.width || 240));
  const logicalH = Math.max(64, Math.round(rect.height || canvas.height || 150));

  const targetW = Math.round(logicalW * dpr);
  const targetH = Math.round(logicalH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, logicalW, logicalH);

  drawComicBurstBackdrop(
    ctx,
    logicalW,
    logicalH,
    fighter,
    halftoneMode,
    crisisMode,
  );

  ctx.save();
  if (facing === -1) {
    ctx.translate(logicalW, 0);
    ctx.scale(-1, 1);
  }
  drawRealisticPortraitBust(ctx, logicalW, logicalH, fighter, crisisMode);
  ctx.restore();

  if (silhouetteMode) {
    ctx.fillStyle = 'rgba(240, 234, 218, 0.86)';
    ctx.fillRect(0, 0, logicalW, logicalH);
    ctx.save();
    if (facing === -1) {
      ctx.translate(logicalW, 0);
      ctx.scale(-1, 1);
    }
    drawRealisticPortraitBust(ctx, logicalW, logicalH, fighter, crisisMode);
    ctx.restore();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, logicalW, logicalH);
    ctx.globalCompositeOperation = 'source-over';
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = compact ? 4 : 6;
  ctx.strokeRect(0, 0, logicalW, logicalH);

  if (!compact) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(0, logicalH - 34);
    ctx.lineTo(logicalW * 0.76, logicalH - 34);
    ctx.lineTo(logicalW * 0.7, logicalH);
    ctx.lineTo(0, logicalH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = fighter.palette[2].hex;
    ctx.font = '900 14px Bahnschrift, Impact, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(fighter.name.toUpperCase(), 12, logicalH - 16);
  }

  ctx.restore();
}

export function renderVsSplashBanner(
  canvas: HTMLCanvasElement,
  leftFighter: FighterSpec,
  rightFighter: FighterSpec,
  options: { halftoneMode: boolean; crisisMode: boolean },
): void {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(320, Math.round(rect.width || canvas.width || 860));
  const h = Math.max(96, Math.round(rect.height || canvas.height || 132));

  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const slashTopX = w * 0.53;
  const slashBottomX = w * 0.47;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(slashTopX, 0);
  ctx.lineTo(slashBottomX, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.clip();
  drawComicBurstBackdrop(
    ctx,
    w * 0.56,
    h,
    leftFighter,
    options.halftoneMode,
    options.crisisMode,
  );
  ctx.save();
  ctx.translate(-w * 0.04, 0);
  drawRealisticPortraitBust(
    ctx,
    w * 0.46,
    h * 1.08,
    leftFighter,
    options.crisisMode,
  );
  ctx.restore();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(slashTopX, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(slashBottomX, h);
  ctx.closePath();
  ctx.clip();
  ctx.save();
  ctx.translate(w * 0.44, 0);
  drawComicBurstBackdrop(
    ctx,
    w * 0.56,
    h,
    rightFighter,
    options.halftoneMode,
    options.crisisMode,
  );
  ctx.restore();
  ctx.save();
  ctx.translate(w * 1.04, 0);
  ctx.scale(-1, 1);
  drawRealisticPortraitBust(
    ctx,
    w * 0.46,
    h * 1.08,
    rightFighter,
    options.crisisMode,
  );
  ctx.restore();
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(slashTopX, -4);
  ctx.lineTo(slashBottomX, h + 4);
  ctx.stroke();

  ctx.strokeStyle = '#FFD43B';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(slashTopX, -4);
  ctx.lineTo(slashBottomX, h + 4);
  ctx.stroke();

  const midX = w * 0.5;
  const midY = h * 0.5;
  ctx.fillStyle = INK;
  ctx.strokeStyle = '#FFD43B';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(midX, midY, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFD43B';
  ctx.font = 'italic 900 22px Bahnschrift, Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', midX - 1, midY + 1);

  ctx.fillStyle = INK;
  ctx.fillRect(0, h - 28, w * 0.34, 28);
  ctx.fillRect(w * 0.66, h - 28, w * 0.34, 28);

  ctx.font = '900 13px Bahnschrift, Impact, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = leftFighter.palette[2].hex;
  ctx.fillText(`P1 // ${leftFighter.name.toUpperCase()}`, 12, h - 13);

  ctx.textAlign = 'right';
  ctx.fillStyle = rightFighter.palette[2].hex;
  ctx.fillText(`${rightFighter.name.toUpperCase()} // P2`, w - 12, h - 13);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.strokeRect(0, 0, w, h);

  ctx.restore();
}
