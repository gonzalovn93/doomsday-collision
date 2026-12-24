export type StageId =
  | 'battleworld-citadel'
  | 'metropolis-rooftop'
  | 'xmansion-rift'
  | 'emerald-citadel-oa';

export interface StageSpec {
  id: StageId;
  name: string;
  subtitle: string;
  universe: 'MARVEL' | 'DC' | 'CROSSOVER';
  accentHex: string;
  secondaryHex: string;
  groundRatio: number;
  parallaxNotes: [string, string, string];
}

export interface StageRenderOptions {
  cameraX: number; // -1.0 (left corner) to +1.0 (right corner)
  cameraZoom?: number; // 0.85 to 1.25
  timeSec: number;
  dimFactor?: number; // 0..1 darkening for Super Cut-In / K.O. freezes
}

const INK = '#090B10';

export const STAGES: StageSpec[] = [
  {
    id: 'battleworld-citadel',
    name: "Doom's Battleworld Citadel",
    subtitle: 'Latverian Incursion Throne // Sector Zero',
    universe: 'MARVEL',
    accentHex: '#3EFF8F',
    secondaryHex: '#1B6B46',
    groundRatio: 0.83,
    parallaxNotes: [
      '0.12x Skybox: Jagged green arcane lightning & shattered incursion moon',
      '0.64x Midground: Antigravity floating rune debris & billowing Latverian banners',
      '1.26x Foreground: Drifting eldritch embers & gothic iron chain silhouettes',
    ],
  },
  {
    id: 'metropolis-rooftop',
    name: 'Metropolis Daily Planet Rooftop',
    subtitle: 'Golden Hour Skyline // Tomorrow District',
    universe: 'DC',
    accentHex: '#FFD43B',
    secondaryHex: '#FF7B29',
    groundRatio: 0.83,
    parallaxNotes: [
      '0.12x Skybox: Golden-hour amber/violet sunset & drifting cel-shaded clouds',
      '0.64x Midground: Spinning golden Daily Planet globe & Art-Deco cupola',
      '1.26x Foreground: Brass rooftop finials & warm sunlit atmospheric motes',
    ],
  },
  {
    id: 'xmansion-rift',
    name: 'Multiverse X-Mansion Rift',
    subtitle: 'Westchester Incursion Zone // Danger Breach',
    universe: 'MARVEL',
    accentHex: '#E040FB',
    secondaryHex: '#4A148C',
    groundRatio: 0.83,
    parallaxNotes: [
      '0.12x Skybox: Pulsing magenta-purple reality cracks tearing open the cosmos',
      '0.35x Vista: Towering Sentinel mech silhouette with scanning optic sensors',
      '0.64x Midground: Uprooted X-gates, Danger Room holo-ribs & levitating rubble',
    ],
  },
  {
    id: 'emerald-citadel-oa',
    name: 'Emerald Citadel / Oa',
    subtitle: 'Sector 0000 // Central Power Battery Plaza',
    universe: 'DC',
    accentHex: '#24FF99',
    secondaryHex: '#009E56',
    groundRatio: 0.83,
    parallaxNotes: [
      '0.12x Skybox: Deep-space emerald/teal cosmic nebula & ringed Oan moons',
      '0.35x Vista: Central Power Battery firing a skyward willpower beacon',
      '0.65x Midground: Floating glowing Green Lanterns & orbiting Guardian rings',
    ],
  },
];

export const STAGES_BY_ID: Record<StageId, StageSpec> = {
  'battleworld-citadel': STAGES[0]!,
  'metropolis-rooftop': STAGES[1]!,
  'xmansion-rift': STAGES[2]!,
  'emerald-citadel-oa': STAGES[3]!,
};

function drawPerspectiveFloorGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  groundY: number,
  camPx: number,
  topHex: string,
  bottomHex: string,
  lineColor: string,
  runeHex?: string,
): void {
  const matGrad = ctx.createLinearGradient(0, groundY, 0, h);
  matGrad.addColorStop(0, topHex);
  matGrad.addColorStop(1, bottomHex);
  ctx.fillStyle = matGrad;
  ctx.fillRect(0, groundY, w, h - groundY);

  const vanishX = w * 0.5 - camPx * 0.35;
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = -10; i <= 10; i += 1) {
    const topX = w * 0.5 - camPx + i * 74;
    const dx = topX - vanishX;
    const botX = vanishX + dx * 2.05;
    ctx.moveTo(topX, groundY);
    ctx.lineTo(botX, h);
  }
  for (let r = 1; r <= 3; r += 1) {
    const ry = groundY + Math.pow(r / 3.4, 1.35) * (h - groundY);
    ctx.moveTo(0, ry);
    ctx.lineTo(w, ry);
  }
  ctx.stroke();

  if (runeHex) {
    // Glowing center stage emblem/conduit strip along combat floor
    const cx = w * 0.5 - camPx;
    ctx.save();
    ctx.strokeStyle = runeHex;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, groundY + (h - groundY) * 0.42, 118, 18, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Heavy comic ink floor horizon line
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();
}

function renderBattleworldCitadel(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  groundY: number,
  cameraX: number,
  timeSec: number,
): void {
  const maxPan = w * 0.28;

  // LAYER 1 (0.12x): Emerald-obsidian storm sky + shattered moon + green lightning
  const p1 = cameraX * maxPan * 0.12;
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#07120E');
  sky.addColorStop(0.52, '#0F291E');
  sky.addColorStop(1, '#1A3B2B');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundY);

  // Shattered Battleworld moon fragment
  const moonX = w * 0.72 - p1;
  const moonY = groundY * 0.24;
  ctx.fillStyle = '#244A37';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 46, -0.3, Math.PI * 1.35);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Animated jagged green arcane lightning strikes
  const boltCycle = (timeSec * 1.35) % 3.2;
  const boltAlpha =
    boltCycle < 0.22
      ? 0.95
      : boltCycle > 1.5 && boltCycle < 1.66
        ? 0.8
        : 0.18;
  const boltLocations = [w * 0.24 - p1, w * 0.78 - p1];
  ctx.save();
  ctx.globalAlpha = boltAlpha;
  for (let b = 0; b < boltLocations.length; b += 1) {
    const bx = boltLocations[b]!;
    const jitter = Math.sin(timeSec * 19 + b * 4) * 14;
    ctx.strokeStyle = '#3EFF8F';
    ctx.lineWidth = boltAlpha > 0.5 ? 4.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx - 18 + jitter, groundY * 0.25);
    ctx.lineTo(bx + 12, groundY * 0.42);
    ctx.lineTo(bx - 22 - jitter * 0.6, groundY * 0.72);
    ctx.stroke();

    if (boltAlpha > 0.5) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  ctx.restore();

  // LAYER 2 (0.34x): Far Gothic Latverian Citadel Spires & Colossal Iron Doom Monument
  const p2 = cameraX * maxPan * 0.34;
  ctx.fillStyle = '#0D1C16';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  const spires = [-280, -140, 0, 165, 310];
  for (let i = 0; i < spires.length; i += 1) {
    const sx = w * 0.5 + spires[i]! - p2;
    const sh = i === 2 ? groundY * 0.68 : groundY * (0.42 + (i % 2) * 0.12);
    const sw = i === 2 ? 96 : 58;
    ctx.beginPath();
    ctx.moveTo(sx - sw * 0.5, groundY);
    ctx.lineTo(sx - sw * 0.38, groundY - sh * 0.72);
    ctx.lineTo(sx, groundY - sh);
    ctx.lineTo(sx + sw * 0.38, groundY - sh * 0.72);
    ctx.lineTo(sx + sw * 0.5, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing Latverian gothic lancet windows
    ctx.fillStyle = '#2BD975';
    ctx.fillRect(sx - 4, groundY - sh * 0.56, 8, 22);
    ctx.fillStyle = '#0D1C16';
  }

  // LAYER 3 (0.64x): Floating Antigravity Battleworld Debris + Waving Latverian Banners!
  const p3 = cameraX * maxPan * 0.64;
  const rocks = [
    { ox: -340, y: 0.28, rx: 38, ry: 20, phase: 0.4 },
    { ox: -165, y: 0.44, rx: 26, ry: 15, phase: 1.7 },
    { ox: 185, y: 0.33, rx: 44, ry: 22, phase: 2.6 },
    { ox: 355, y: 0.48, rx: 30, ry: 16, phase: 3.9 },
  ];
  for (const r of rocks) {
    const rx = w * 0.5 + r.ox - p3;
    const ry = groundY * r.y + Math.sin(timeSec * 1.9 + r.phase) * 11;
    ctx.fillStyle = '#1E2A25';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rx - r.rx, ry);
    ctx.lineTo(rx - r.rx * 0.45, ry - r.ry);
    ctx.lineTo(rx + r.rx * 0.6, ry - r.ry * 0.8);
    ctx.lineTo(rx + r.rx, ry + r.ry * 0.2);
    ctx.lineTo(rx + r.rx * 0.2, ry + r.ry * 1.15);
    ctx.lineTo(rx - r.rx * 0.65, ry + r.ry * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing green arcane fracture under floating rock
    ctx.strokeStyle = '#3EFF8F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx - r.rx * 0.5, ry + r.ry * 0.3);
    ctx.lineTo(rx + r.rx * 0.45, ry + r.ry * 0.25);
    ctx.stroke();
  }

  // Twin Latverian Monarch Pillars & Billowing Emerald-Gold Banners
  for (const pillarOffset of [-250, 250]) {
    const px = w * 0.5 + pillarOffset - p3;
    const topY = groundY * 0.3;
    ctx.fillStyle = '#242D2B';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.fillRect(px - 22, topY, 44, groundY - topY);
    ctx.strokeRect(px - 22, topY, 44, groundY - topY);

    // Billowing Latverian banner
    const wave = Math.sin(timeSec * 3.4 + pillarOffset) * 12;
    ctx.fillStyle = '#1B6B46';
    ctx.strokeStyle = '#E5B53A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px - 15, topY + 18);
    ctx.lineTo(px + 15, topY + 18);
    ctx.quadraticCurveTo(px + 18 + wave, topY + 85, px + 14 + wave * 0.7, topY + 155);
    ctx.lineTo(px + wave * 0.7, topY + 135);
    ctx.lineTo(px - 14 + wave * 0.7, topY + 155);
    ctx.quadraticCurveTo(px - 12 + wave, topY + 85, px - 15, topY + 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // LAYER 4 (1.00x): Basalt Citadel Bridge Combat Floor
  const p4 = cameraX * maxPan;
  drawPerspectiveFloorGrid(
    ctx,
    w,
    h,
    groundY,
    p4,
    '#25302D',
    '#121917',
    'rgba(62, 255, 143, 0.18)',
    '#3EFF8F',
  );

  // LAYER 5 (1.26x): Foreground Gothic Chains & Rising Arcane Embers
  const p5 = cameraX * maxPan * 1.26;
  ctx.save();
  for (let e = 0; e < 12; e += 1) {
    const prog = (timeSec * 0.35 + e * 0.19) % 1;
    const ex = ((e * 137) % (w + 240)) - 120 - p5 * 0.4;
    const ey = h - prog * h * 0.92;
    ctx.fillStyle = e % 2 === 0 ? '#3EFF8F' : '#B8FFE0';
    ctx.globalAlpha = 0.65 * (1 - prog);
    ctx.beginPath();
    ctx.arc(ex, ey, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderMetropolisRooftop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  groundY: number,
  cameraX: number,
  timeSec: number,
): void {
  const maxPan = w * 0.28;

  // LAYER 1 (0.12x): Golden-hour Metropolis sunset + drifting cel clouds
  const p1 = cameraX * maxPan * 0.12;
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#1E1B4B');
  sky.addColorStop(0.38, '#7C2D5A');
  sky.addColorStop(0.74, '#E86A2C');
  sky.addColorStop(1, '#FFC857');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundY);

  // Setting golden sun disc
  const sunX = w * 0.3 - p1;
  const sunY = groundY * 0.62;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 150);
  sunGlow.addColorStop(0, 'rgba(255, 248, 198, 0.92)');
  sunGlow.addColorStop(0.4, 'rgba(255, 190, 70, 0.42)');
  sunGlow.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 150, 0, Math.PI * 2);
  ctx.fill();

  // Animated drifting golden sunset cel-clouds
  for (let c = 0; c < 4; c += 1) {
    const drift = ((timeSec * 12 + c * 340) % (w + 360)) - 180 - p1 * 0.6;
    const cy = groundY * (0.2 + (c % 2) * 0.16);
    ctx.fillStyle = c % 2 === 0 ? '#FF9F43' : '#FFD97D';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(drift, cy, 150, 22, 11);
    ctx.roundRect(drift + 26, cy - 14, 88, 22, 11);
    ctx.fill();
    ctx.stroke();
  }

  // LAYER 2 (0.35x): Art-Deco Metropolis Skyscrapers
  const p2 = cameraX * maxPan * 0.35;
  const towers = [
    { ox: -380, w: 92, h: 0.56 },
    { ox: -255, w: 110, h: 0.72 },
    { ox: -115, w: 84, h: 0.5 },
    { ox: 145, w: 98, h: 0.66 },
    { ox: 280, w: 116, h: 0.76 },
    { ox: 410, w: 86, h: 0.54 },
  ];
  for (const t of towers) {
    const tx = w * 0.5 + t.ox - p2;
    const th = groundY * t.h;
    ctx.fillStyle = '#23203F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.fillRect(tx - t.w * 0.5, groundY - th, t.w, th);
    ctx.strokeRect(tx - t.w * 0.5, groundY - th, t.w, th);

    // Warm golden lit office window strips
    ctx.fillStyle = 'rgba(255, 214, 102, 0.55)';
    for (let wy = groundY - th + 18; wy < groundY - 24; wy += 22) {
      ctx.fillRect(tx - t.w * 0.32, wy, t.w * 0.22, 7);
      ctx.fillRect(tx + t.w * 0.1, wy, t.w * 0.22, 7);
    }
  }

  // LAYER 3 (0.64x): Iconic Spinning Golden Daily Planet Globe & Stepped Cupola!
  const p3 = cameraX * maxPan * 0.64;
  const dpX = w * 0.52 - p3;
  const pedestalTop = groundY * 0.54;

  // Stepped Art-Deco Daily Planet cupola base
  ctx.fillStyle = '#2E344D';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.fillRect(dpX - 88, pedestalTop, 176, groundY - pedestalTop);
  ctx.strokeRect(dpX - 88, pedestalTop, 176, groundY - pedestalTop);
  ctx.fillRect(dpX - 56, pedestalTop - 32, 112, 32);
  ctx.strokeRect(dpX - 56, pedestalTop - 32, 112, 32);

  // Spire mast supporting the spinning globe
  const globeY = groundY * 0.27;
  const globeR = 50;
  ctx.strokeStyle = '#E5B53A';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(dpX, pedestalTop - 32);
  ctx.lineTo(dpX, globeY + globeR);
  ctx.stroke();

  // Spinning 3D Golden Daily Planet Globe!
  const gGrad = ctx.createRadialGradient(
    dpX - 16,
    globeY - 16,
    6,
    dpX,
    globeY,
    globeR,
  );
  gGrad.addColorStop(0, '#FFF6BA');
  gGrad.addColorStop(0.5, '#F5B82E');
  gGrad.addColorStop(1, '#9E6308');

  ctx.fillStyle = gGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(dpX, globeY, globeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Animated rotating longitude meridians across the globe (mathematically bounded within globeR — zero ctx.clip stencil needed!)
  ctx.strokeStyle = 'rgba(120, 68, 4, 0.72)';
  ctx.lineWidth = 2;
  const spinPhase = (timeSec * 0.85) % 1;
  const innerR = globeR - 2;
  for (let m = -2; m <= 2; m += 1) {
    const norm = ((m + spinPhase + 2.5) % 5) / 2.5 - 1; // -1..1
    const rx = Math.abs(norm) * innerR;
    ctx.beginPath();
    ctx.ellipse(dpX, globeY, Math.max(2, rx), innerR, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(dpX - innerR, globeY);
  ctx.lineTo(dpX + innerR, globeY);
  ctx.stroke();

  // Tilted Saturn-style Daily Planet Ring
  ctx.save();
  ctx.translate(dpX, globeY);
  ctx.rotate(-0.22);
  ctx.strokeStyle = '#FFE47A';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(0, 0, globeR * 1.58, globeR * 0.34, 0, -0.15, Math.PI + 0.15);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  // LAYER 4 (1.00x): Rooftop Parapet Railing & Sunlit Terrace Floor
  const p4 = cameraX * maxPan;
  // Brass rooftop safety railing right along horizon
  ctx.strokeStyle = '#D99B26';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, groundY - 22);
  ctx.lineTo(w, groundY - 22);
  for (let rx = (-p4 % 64) - 64; rx < w + 64; rx += 64) {
    ctx.moveTo(rx, groundY - 22);
    ctx.lineTo(rx, groundY);
  }
  ctx.stroke();

  drawPerspectiveFloorGrid(
    ctx,
    w,
    h,
    groundY,
    p4,
    '#38334A',
    '#1D1A2B',
    'rgba(255, 208, 92, 0.22)',
    '#FFD43B',
  );
}

function renderXMansionRift(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  groundY: number,
  cameraX: number,
  timeSec: number,
): void {
  const maxPan = w * 0.28;

  // LAYER 1 (0.12x): Fractured Multiverse Indigo Sky + Pulsing Purple Reality Cracks!
  const p1 = cameraX * maxPan * 0.12;
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#090718');
  sky.addColorStop(0.55, '#1D1138');
  sky.addColorStop(1, '#331954');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundY);

  // Glowing Multiversal Reality Fissures
  const pulse = 0.78 + Math.sin(timeSec * 3.8) * 0.22;
  const rifts = [
    { cx: w * 0.26 - p1, cy: groundY * 0.28, scale: 1.0 },
    { cx: w * 0.76 - p1, cy: groundY * 0.24, scale: 0.86 },
  ];
  for (const rf of rifts) {
    ctx.save();
    ctx.translate(rf.cx, rf.cy);
    ctx.scale(rf.scale, rf.scale);
    ctx.fillStyle = '#05020D';
    ctx.strokeStyle = `rgba(224, 64, 251, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-95, -42);
    ctx.lineTo(-32, -16);
    ctx.lineTo(-10, -56);
    ctx.lineTo(24, -10);
    ctx.lineTo(98, -28);
    ctx.lineTo(36, 14);
    ctx.lineTo(62, 52);
    ctx.lineTo(-8, 18);
    ctx.lineTo(-74, 38);
    ctx.lineTo(-38, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // LAYER 2 (0.35x): Looming Colossal Sentinel Mech Silhouette + Fractured X-Mansion!
  const p2 = cameraX * maxPan * 0.35;
  const sentX = w * 0.5 - p2 + Math.sin(timeSec * 0.7) * 14;
  const sentTop = groundY * 0.14;

  ctx.save();
  // Sentinel head, trapezoidal shoulders & chest reactor silhouette
  ctx.fillStyle = '#140E29';
  ctx.strokeStyle = '#532B7A';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sentX - 155, groundY);
  ctx.lineTo(sentX - 135, sentTop + 115);
  ctx.lineTo(sentX - 65, sentTop + 88);
  ctx.lineTo(sentX - 56, sentTop + 20);
  ctx.lineTo(sentX - 30, sentTop);
  ctx.lineTo(sentX + 30, sentTop);
  ctx.lineTo(sentX + 56, sentTop + 20);
  ctx.lineTo(sentX + 65, sentTop + 88);
  ctx.lineTo(sentX + 135, sentTop + 115);
  ctx.lineTo(sentX + 155, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing Sentinel optic eyes + scanning searchlight cone + circular chest core!
  const scanX = Math.sin(timeSec * 1.6) * 65;
  ctx.fillStyle = '#FF2A85';
  ctx.fillRect(sentX - 36, sentTop + 34, 24, 10);
  ctx.fillRect(sentX + 12, sentTop + 34, 24, 10);

  // Chest mutant-hunter reactor circle
  ctx.beginPath();
  ctx.arc(sentX, sentTop + 156, 28, 0, Math.PI * 2);
  ctx.fill();

  const beamGrad = ctx.createLinearGradient(sentX, sentTop + 40, sentX + scanX, groundY);
  beamGrad.addColorStop(0, 'rgba(255, 42, 133, 0.34)');
  beamGrad.addColorStop(1, 'rgba(255, 42, 133, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(sentX - 28, sentTop + 42);
  ctx.lineTo(sentX + 28, sentTop + 42);
  ctx.lineTo(sentX + scanX + 120, groundY);
  ctx.lineTo(sentX + scanX - 120, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // LAYER 3 (0.64x): Uprooted Westchester Iron X-Gates & Danger Room Holo-Columns
  const p3 = cameraX * maxPan * 0.64;
  for (const gateSide of [-1, 1]) {
    const gx = w * 0.5 + gateSide * 275 - p3;
    const gy = groundY;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(gateSide * 0.08);
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#241D3B';
    ctx.lineWidth = 3.5;
    ctx.fillRect(-46, -135, 92, 135);
    ctx.strokeRect(-46, -135, 92, 135);

    // X-Mansion wrought-iron (X) emblem on gate
    ctx.strokeStyle = '#F5C518';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, -72, 26, 0, Math.PI * 2);
    ctx.moveTo(-18, -90);
    ctx.lineTo(18, -54);
    ctx.moveTo(18, -90);
    ctx.lineTo(-18, -54);
    ctx.stroke();
    ctx.restore();
  }

  // LAYER 4 (1.00x): Cracked Courtyard Floor with Bronze X Medallion
  const p4 = cameraX * maxPan;
  drawPerspectiveFloorGrid(
    ctx,
    w,
    h,
    groundY,
    p4,
    '#2A2140',
    '#150F24',
    'rgba(224, 64, 251, 0.2)',
    '#E040FB',
  );
}

function renderEmeraldCitadelOa(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  groundY: number,
  cameraX: number,
  timeSec: number,
): void {
  const maxPan = w * 0.28;

  // LAYER 1 (0.12x): Deep-Space Cosmic Emerald/Teal Nebula & Ringed Planet
  const p1 = cameraX * maxPan * 0.12;
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#040B0E');
  sky.addColorStop(0.48, '#072422');
  sky.addColorStop(1, '#0C3D2E');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundY);

  // Sweeping emerald cosmic nebula cloud
  const neb = ctx.createRadialGradient(
    w * 0.35 - p1,
    groundY * 0.35,
    20,
    w * 0.45 - p1,
    groundY * 0.38,
    w * 0.55,
  );
  neb.addColorStop(0, 'rgba(36, 255, 153, 0.32)');
  neb.addColorStop(0.5, 'rgba(0, 168, 150, 0.16)');
  neb.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = neb;
  ctx.fillRect(0, 0, w, groundY);

  // Crisp twinkling starfield
  ctx.fillStyle = '#E0FFF2';
  for (let s = 0; s < 28; s += 1) {
    const sx = ((s * 97) % w) - p1 * 0.3;
    const sy = (s * 53) % (groundY * 0.78);
    const r = s % 3 === 0 ? 1.9 : 1.1;
    ctx.beginPath();
    ctx.arc((sx + w) % w, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // LAYER 2 (0.35x): Monumental Central Power Battery of Oa + Skyward Willpower Beam!
  const p2 = cameraX * maxPan * 0.35;
  const batX = w * 0.5 - p2;

  // Skyward emerald beacon column
  const beamW = 36 + Math.sin(timeSec * 4) * 5;
  const beamG = ctx.createLinearGradient(batX - beamW, 0, batX + beamW, 0);
  beamG.addColorStop(0, 'rgba(36, 255, 153, 0)');
  beamG.addColorStop(0.5, 'rgba(180, 255, 224, 0.75)');
  beamG.addColorStop(1, 'rgba(36, 255, 153, 0)');
  ctx.fillStyle = beamG;
  ctx.fillRect(batX - beamW, 0, beamW * 2, groundY);

  // Crystalline Oa Citadel Spires & Central Power Battery Silhouette
  ctx.fillStyle = '#0B241E';
  ctx.strokeStyle = '#24FF99';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(batX - 72, groundY);
  ctx.lineTo(batX - 42, groundY * 0.52);
  ctx.lineTo(batX - 66, groundY * 0.32);
  ctx.lineTo(batX + 66, groundY * 0.32);
  ctx.lineTo(batX + 42, groundY * 0.52);
  ctx.lineTo(batX + 72, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#57FFA9';
  ctx.beginPath();
  ctx.arc(batX, groundY * 0.52, 22, 0, Math.PI * 2);
  ctx.fill();

  // LAYER 3 (0.65x): Floating Glowing Green Lanterns!
  const p3 = cameraX * maxPan * 0.65;
  const lanterns = [
    { ox: -310, y: 0.34, scale: 1.0, phase: 0 },
    { ox: -155, y: 0.46, scale: 0.82, phase: 1.4 },
    { ox: 165, y: 0.42, scale: 0.86, phase: 2.7 },
    { ox: 320, y: 0.32, scale: 1.05, phase: 4.1 },
  ];

  for (const ln of lanterns) {
    const lx = w * 0.5 + ln.ox - p3;
    const ly = groundY * ln.y + Math.sin(timeSec * 2.3 + ln.phase) * 10;
    const r = 18 * ln.scale;

    ctx.save();
    // Soft lantern willpower halo
    const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, r * 2.4);
    lg.addColorStop(0, 'rgba(180, 255, 224, 0.72)');
    lg.addColorStop(0.5, 'rgba(36, 255, 153, 0.28)');
    lg.addColorStop(1, 'rgba(36, 255, 153, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, r * 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Classic Green Lantern battery geometry
    ctx.fillStyle = '#0D3826';
    ctx.strokeStyle = '#59FFA9';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(lx - r * 0.75, ly - r);
    ctx.lineTo(lx + r * 0.75, ly - r);
    ctx.lineTo(lx + r * 0.45, ly - r * 0.4);
    ctx.lineTo(lx + r * 0.45, ly + r * 0.4);
    ctx.lineTo(lx + r * 0.75, ly + r);
    ctx.lineTo(lx - r * 0.75, ly + r);
    ctx.lineTo(lx - r * 0.45, ly + r * 0.4);
    ctx.lineTo(lx - r * 0.45, ly - r * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#DCFFF0';
    ctx.beginPath();
    ctx.arc(lx, ly, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // LAYER 4 (1.00x): Translucent Hard-Light Emerald Plaza Floor
  const p4 = cameraX * maxPan;
  drawPerspectiveFloorGrid(
    ctx,
    w,
    h,
    groundY,
    p4,
    '#15362D',
    '#091B16',
    'rgba(36, 255, 153, 0.24)',
    '#24FF99',
  );
}

export function renderParallaxStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stageId: StageId,
  options: StageRenderOptions,
): { groundY: number; cameraOffsetPx: number } {
  const { cameraX, cameraZoom = 1, timeSec, dimFactor = 0 } = options;
  const clampedCam = Math.max(-1, Math.min(1, cameraX));
  const spec = STAGES_BY_ID[stageId] ?? STAGES[0]!;
  const groundY = Math.round(height * spec.groundRatio);

  ctx.save();
  if (Math.abs(cameraZoom - 1) > 0.005) {
    ctx.translate(width * 0.5, groundY);
    ctx.scale(cameraZoom, cameraZoom);
    ctx.translate(-width * 0.5, -groundY);
  }

  if (stageId === 'battleworld-citadel') {
    renderBattleworldCitadel(ctx, width, height, groundY, clampedCam, timeSec);
  } else if (stageId === 'metropolis-rooftop') {
    renderMetropolisRooftop(ctx, width, height, groundY, clampedCam, timeSec);
  } else if (stageId === 'xmansion-rift') {
    renderXMansionRift(ctx, width, height, groundY, clampedCam, timeSec);
  } else {
    renderEmeraldCitadelOa(ctx, width, height, groundY, clampedCam, timeSec);
  }

  ctx.restore();

  if (dimFactor > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(6, 8, 16, ${Math.min(0.92, dimFactor).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  return {
    groundY,
    cameraOffsetPx: clampedCam * width * 0.28,
  };
}
