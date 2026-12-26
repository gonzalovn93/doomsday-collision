import { ROSTER, ROSTER_BY_ID, type FighterSpec, type MoveSpec } from '../data/roster';

export type FighterStateId =
  | 'idle'
  | 'walk_forward'
  | 'walk_back'
  | 'dash'
  | 'backdash'
  | 'jump'
  | 'fall'
  | 'light_attack'
  | 'heavy_attack'
  | 'launcher'
  | 'special_1'
  | 'special_2'
  | 'special_3'
  | 'super_lv3'
  | 'block'
  | 'hitstun'
  | 'knockdown'
  | 'victory';

export type FramePhase = 'neutral' | 'startup' | 'active' | 'recovery';

export type ProjectileVfxKind =
  | 'beam'
  | 'fireball'
  | 'fire-vortex'
  | 'batarang'
  | 'frost-cone'
  | 'magnetic-orb'
  | 'void-tendril'
  | 'construct-hammer'
  | 'construct-turret'
  | 'lightning-spear'
  | 'pillar-eruption'
  | 'nova-burst'
  | 'bamf-smoke'
  | 'gamma-wave'
  | 'web-ball'
  | 'tidal-wave'
  | 'golden-lasso'
  | 'mjolnir-throw'
  | 'chaos-hex-orb'
  | 'symbiote-fang'
  | 'arcana-cards'
  | 'fear-sawblade';

export type ProjectileAnchorKind =
  | 'visor-eyes'
  | 'forehead-gem'
  | 'mouth'
  | 'front-hand'
  | 'both-hands'
  | 'self-body'
  | 'chest';

export interface ProjectileEmitSpec {
  kind: ProjectileVfxKind;
  anchor: ProjectileAnchorKind;
  followAnchor: boolean;
  spawnFrame: number;
  originX: number; // small local offset in u-units relative to live skeletal anchor
  originY: number; // small local offset in u-units relative to live skeletal anchor
  speedU: number; // horizontal speed in u/sec (0 = attached beam / vortex / burst)
  widthU: number;
  heightU: number;
  durationFrames: number;
  primaryHex: string;
  secondaryHex: string;
}

/**
 * Normalized rectangle in fighter u-space (facing +1, origin at groundX, groundY).
 * x is left edge in u-units (+x forward), y is top edge in u-units (-y upward from floor).
 */
export interface NormalizedBox {
  id: string;
  kind: 'push' | 'hurt' | 'hit';
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScreenBox {
  id: string;
  kind: 'push' | 'hurt' | 'hit';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StateFrameData {
  stateId: FighterStateId;
  label: string;
  shortCode: string;
  category: 'movement' | 'attack' | 'special' | 'super' | 'defense' | 'cinematic';
  isAttack: boolean;
  looping: boolean;
  startupFrames: number;
  activeFrames: number;
  recoveryFrames: number;
  totalFrames: number;
  damage: number;
  chipDamage: number;
  hitstunFrames: number;
  blockstunFrames: number;
  onBlockAdvantage: number | 'N/A';
  knockbackU: number;
  launchVelocityU: number;
  causesKnockdown: boolean;
  meterGainOnHit: number;
  meterGainOnBlock: number;
  meterCost: number;
  hitstopFrames: number;
  shakeIntensityPx: number;
  onomatopoeia: string;
  summary: string;
  vfxCue: string;
  invulnWindow?: [number, number];
  hitboxes: NormalizedBox[];
  projectile?: ProjectileEmitSpec;
}

export interface EvaluatedFrameBoxes {
  frameIndex: number;
  phase: FramePhase;
  invulnerable: boolean;
  pushbox: NormalizedBox;
  hurtboxes: NormalizedBox[];
  hitboxes: NormalizedBox[];
}

export const FIGHTER_STATE_ORDER: FighterStateId[] = [
  'idle',
  'walk_forward',
  'walk_back',
  'dash',
  'backdash',
  'jump',
  'fall',
  'light_attack',
  'heavy_attack',
  'launcher',
  'special_1',
  'special_2',
  'special_3',
  'super_lv3',
  'block',
  'hitstun',
  'knockdown',
  'victory',
];

export const STATE_DISPLAY_LABELS: Record<FighterStateId, string> = {
  idle: 'Idle Stance',
  walk_forward: 'Walk Forward',
  walk_back: 'Walk Back',
  dash: 'Forward Dash',
  backdash: 'Backdash (Evade)',
  jump: 'Jump (Ascent)',
  fall: 'Fall (Descent)',
  light_attack: 'Light Attack (5L)',
  heavy_attack: 'Heavy Attack (5H)',
  launcher: 'Launcher (2H)',
  special_1: 'Special 1',
  special_2: 'Special 2',
  special_3: 'Special 3',
  super_lv3: 'Level-3 Super',
  block: 'Standing Block',
  hitstun: 'Hitstun Recoil',
  knockdown: 'Hard Knockdown',
  victory: 'Victory Pose',
};

function clampStartupActiveRecovery(move: MoveSpec): {
  startup: number;
  active: number;
  recovery: number;
} {
  const startup = Math.max(3, Math.min(28, move.frames.startup));
  const active = Math.max(2, Math.min(32, move.frames.active));
  const recovery = Math.max(6, Math.min(36, move.frames.recovery));
  return { startup, active, recovery };
}

function resolveSpecialProjectile(
  fighter: FighterSpec,
  slot: 'special_1' | 'special_2' | 'special_3' | 'super_lv3',
  move: MoveSpec,
  startup: number,
  active: number,
): ProjectileEmitSpec | undefined {
  const energyHex = fighter.palette[3].hex;
  const accentHex = fighter.palette[2].hex;
  const id = move.id;
  const isSuper = slot === 'super_lv3';

  // 1. VISOR, EYE & FOREHEAD-GEM BEAMS
  // (Cyclops, Superman, Supergirl, Vision Solar Jewel Beam / Lv.3, Martian Manhunter Martian Vision / Lv.3)
  if (
    id === 'cyclops-optic-blast' ||
    id === 'cyclops-ricochet-beam' ||
    id === 'cyclops-mega-optic-blast' ||
    id === 'superman-heat-vision' ||
    id === 'superman-solar-flare-descent' ||
    id === 'supergirl-heat-sweep' ||
    id === 'vision-solar-jewel-beam' ||
    id === 'vision-synthezoid-singularity' ||
    id === 'mm-martian-vision' ||
    id === 'mm-mind-of-mars'
  ) {
    const isForeheadGem =
      id === 'vision-solar-jewel-beam' ||
      id === 'vision-synthezoid-singularity';
    return {
      kind: 'beam',
      anchor: isForeheadGem ? 'forehead-gem' : 'visor-eyes',
      followAnchor: true,
      spawnFrame: startup,
      originX: 0.02,
      originY: 0,
      speedU: 0,
      widthU: isSuper ? 2.56 : 1.98,
      heightU: isSuper ? (isForeheadGem ? 0.58 : 0.42) : isForeheadGem ? 0.28 : 0.13,
      durationFrames: Math.max(active + 6, isSuper ? 26 : 14),
      primaryHex: isForeheadGem
        ? '#FFEE55'
        : fighter.id === 'martian-manhunter'
          ? '#FF2E5C'
          : id === 'superman-solar-flare-descent'
            ? '#FFB800'
            : fighter.id === 'superman'
              ? '#FF3B30'
              : fighter.id === 'cyclops'
                ? '#FF1E42'
                : '#FF3859',
      secondaryHex: '#FFFFFF',
    };
  }

  // 2. GAUNTLET, POWER-RING, BRACELETS, CHEST-REACTOR & DUAL-HAND FULLSCREEN BEAMS
  // (Doom, Green Lantern, Magneto, Supergirl, Wonder Woman, Storm, Thor, Scarlet Witch, Iron Man, Deathstroke, Zatanna, Shazam, Black Adam, Sinestro)
  if (
    id === 'doom-plasma-beam' ||
    id === 'doom-doombot-assist' ||
    id === 'doom-doomsday-rift' ||
    id === 'gl-emerald-artillery' ||
    id === 'magneto-magnetic-tempest' ||
    id === 'supergirl-red-sun-breaker' ||
    id === 'ww-goddess-of-truth' ||
    id === 'storm-hailstorm-tempest' ||
    id === 'thor-godblast' ||
    id === 'wanda-no-more-rivals' ||
    id === 'ironman-unibeam' ||
    id === 'ironman-proton-cannon' ||
    id === 'deathstroke-terminator-protocol' ||
    id === 'zatanna-showstopper-hex' ||
    id === 'shazam-living-lightning' ||
    id === 'black-adam-kahndaq-judgment' ||
    id === 'sinestro-parallax-terror'
  ) {
    const isChestBeam =
      id === 'ironman-unibeam' ||
      id === 'ironman-proton-cannon' ||
      id === 'shazam-living-lightning';
    const useBothHands =
      id === 'doom-doomsday-rift' ||
      id === 'magneto-magnetic-tempest' ||
      id === 'supergirl-red-sun-breaker' ||
      id === 'ww-goddess-of-truth' ||
      id === 'storm-hailstorm-tempest' ||
      id === 'wanda-no-more-rivals' ||
      id === 'black-adam-kahndaq-judgment';
    return {
      kind: 'beam',
      anchor: isChestBeam ? 'chest' : useBothHands ? 'both-hands' : 'front-hand',
      followAnchor: true,
      spawnFrame: startup,
      originX: isChestBeam ? 0 : 0.03,
      originY: 0,
      speedU: 0,
      widthU: isSuper ? 2.52 : 1.96,
      heightU: isSuper ? 0.42 : 0.16,
      durationFrames: Math.max(active + 6, isSuper ? 26 : 14),
      primaryHex: energyHex,
      secondaryHex:
        id === 'doom-doomsday-rift'
          ? '#E8FFF2'
          : id === 'wanda-no-more-rivals'
            ? '#24030B'
            : '#FFFFFF',
    };
  }

  // 3. HUMAN TORCH FIREBALL, BODY-HUGGING FIRE TORNADO & SUPERNOVA
  if (id === 'torch-fireball-barrage') {
    return {
      kind: 'fireball',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.04,
      originY: 0,
      speedU: 3.1,
      widthU: 0.28,
      heightU: 0.22,
      durationFrames: 34,
      primaryHex: '#FF6B1A',
      secondaryHex: '#FFF3B0',
    };
  }

  if (id === 'torch-fire-tornado') {
    return {
      kind: 'fire-vortex',
      anchor: 'self-body',
      followAnchor: true,
      spawnFrame: startup,
      originX: 0,
      originY: 0,
      speedU: 0,
      widthU: 0.42,
      heightU: 0.88,
      durationFrames: Math.max(active + 4, 18),
      primaryHex: '#FF5417',
      secondaryHex: '#FFF4B8',
    };
  }

  if (id === 'torch-supernova') {
    return {
      kind: 'nova-burst',
      anchor: 'self-body',
      followAnchor: true,
      spawnFrame: startup,
      originX: 0,
      originY: -0.04,
      speedU: 0,
      widthU: 1.9,
      heightU: 1.15,
      durationFrames: 26,
      primaryHex: '#FF6B1A',
      secondaryHex: '#FFF8CC',
    };
  }

  // 4. MAGNETO & IRON MAN HAND-SPAWNED ORBS
  if (
    id === 'magneto-em-disruptor' ||
    id === 'magneto-hyper-grav' ||
    id === 'ironman-repulsor-spread'
  ) {
    const isGrav = id === 'magneto-hyper-grav';
    const isRepulsor = id === 'ironman-repulsor-spread';
    return {
      kind: 'magnetic-orb',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.03,
      originY: 0,
      speedU: isGrav ? 2.5 : isRepulsor ? 3.8 : 3.6,
      widthU: isGrav ? 0.34 : 0.3,
      heightU: isGrav ? 0.34 : 0.22,
      durationFrames: 34,
      primaryHex: isRepulsor ? '#47F3FF' : isGrav ? '#9A59D9' : '#E040FB',
      secondaryHex: '#FFFFFF',
    };
  }

  // 5. SENTRY CHEST-ERUPTING VOID TENDRIL & LV.3 UNLEASH THE VOID
  if (id === 'sentry-void-tendril' || id === 'sentry-unleash-the-void') {
    return {
      kind: 'void-tendril',
      anchor: 'chest',
      followAnchor: true,
      spawnFrame: startup,
      originX: 0.04,
      originY: 0,
      speedU: 0,
      widthU: isSuper ? 2.3 : 1.18,
      heightU: isSuper ? 0.42 : 0.24,
      durationFrames: isSuper ? 24 : 18,
      primaryHex: '#9D3BFF',
      secondaryHex: '#0A0614',
    };
  }

  // 6. SUPERMAN FROST BREATH & STORM ARCTIC HAIL SQUALL
  if (id === 'superman-frost-breath' || id === 'storm-flash-freeze') {
    const isStorm = id === 'storm-flash-freeze';
    return {
      kind: 'frost-cone',
      anchor: isStorm ? 'both-hands' : 'mouth',
      followAnchor: true,
      spawnFrame: startup,
      originX: 0.02,
      originY: 0,
      speedU: 0,
      widthU: isStorm ? 1.08 : 0.88,
      heightU: isStorm ? 0.42 : 0.32,
      durationFrames: 18,
      primaryHex: isStorm ? '#5CEEFF' : '#7CEEFF',
      secondaryHex: '#FFFFFF',
    };
  }

  // 7. BATMAN BATARANGS & NIGHTWING ELECTRIC WING-DING
  if (
    id === 'batman-batarang-volley' ||
    id === 'batman-batclaw-snare' ||
    id === 'batman-dark-knight-protocol' ||
    id === 'nightwing-wing-ding'
  ) {
    return {
      kind: 'batarang',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.03,
      originY: 0,
      speedU: isSuper ? 4.4 : id === 'nightwing-wing-ding' ? 3.8 : 3.3,
      widthU: isSuper ? 0.46 : 0.26,
      heightU: isSuper ? 0.28 : 0.15,
      durationFrames: 34,
      primaryHex: id === 'nightwing-wing-ding' ? '#00B8FF' : accentHex,
      secondaryHex: energyHex,
    };
  }

  // 8. GREEN LANTERN CONSTRUCTS & DEATHSTROKE BALLISTIC TRACER
  if (id === 'gl-emerald-hammer') {
    return {
      kind: 'construct-hammer',
      anchor: 'front-hand',
      followAnchor: true,
      spawnFrame: startup,
      originX: 0.26,
      originY: -0.02,
      speedU: 0,
      widthU: 0.62,
      heightU: 0.54,
      durationFrames: 16,
      primaryHex: '#24FF99',
      secondaryHex: '#DCFFF0',
    };
  }
  if (id === 'gl-ring-turret' || id === 'deathstroke-quick-shot') {
    const isTracer = id === 'deathstroke-quick-shot';
    return {
      kind: 'construct-turret',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.03,
      originY: 0,
      speedU: isTracer ? 4.2 : 3.4,
      widthU: isTracer ? 0.36 : 0.32,
      heightU: isTracer ? 0.12 : 0.16,
      durationFrames: 34,
      primaryHex: isTracer ? '#FF8C1A' : '#24FF99',
      secondaryHex: '#FFFFFF',
    };
  }

  // 9. LIGHTNING SPEARS (THE FLASH, SHAZAM, BLACK ADAM, NIGHTWING LV.3)
  if (
    id === 'flash-lightning-throw' ||
    id === 'flash-infinite-mass-punch' ||
    id === 'shazam-zeus-bolt' ||
    id === 'black-adam-aton-bolt' ||
    id === 'nightwing-escrima-storm'
  ) {
    return {
      kind: 'lightning-spear',
      anchor: id === 'nightwing-escrima-storm' ? 'both-hands' : 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.04,
      originY: 0,
      speedU: isSuper ? 4.8 : 3.9,
      widthU: isSuper ? 0.72 : 0.44,
      heightU: isSuper ? 0.32 : 0.18,
      durationFrames: 32,
      primaryHex: energyHex,
      secondaryHex: '#FFFFFF',
    };
  }

  // 10. NIGHTCRAWLER BAMF! BRIMSTONE SMOKE BURST & BRIMSTONE BLITZ LV.3
  if (
    id === 'nightcrawler-bamf-surge' ||
    id === 'nightcrawler-brimstone-blitz'
  ) {
    return {
      kind: 'bamf-smoke',
      anchor: isSuper ? 'self-body' : 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.04,
      originY: 0,
      speedU: isSuper ? 4.2 : 3.2,
      widthU: isSuper ? 0.78 : 0.42,
      heightU: isSuper ? 0.56 : 0.32,
      durationFrames: 32,
      primaryHex: '#C43BFF',
      secondaryHex: '#230C38',
    };
  }

  // 11. HULK, DOOMSDAY & BANE TECTONIC / GAMMA / VENOM SHOCKWAVES & SUPERS
  if (
    id === 'hulk-thunderclap' ||
    id === 'hulk-gamma-wave' ||
    id === 'hulk-worldbreaker-meteor' ||
    id === 'doomsday-bone-shatter' ||
    id === 'doomsday-extinction-protocol' ||
    id === 'bane-santa-prisca-quake'
  ) {
    const isThunderclap = id === 'hulk-thunderclap';
    return {
      kind: 'gamma-wave',
      anchor: isThunderclap ? 'both-hands' : 'front-hand',
      followAnchor: isThunderclap,
      spawnFrame: startup,
      originX: 0.04,
      originY: isThunderclap ? 0 : -0.18,
      speedU: isThunderclap ? 0 : isSuper ? 4.4 : 3.3,
      widthU: isThunderclap ? 1.35 : isSuper ? 0.92 : 0.48,
      heightU: isSuper ? 0.68 : 0.38,
      durationFrames: isThunderclap ? 18 : 34,
      primaryHex: energyHex,
      secondaryHex: accentHex,
    };
  }

  // 12. SPIDER-MAN WRIST-SPUN WEB BALL & MAXIMUM SPIDER LV.3
  if (id === 'spidey-web-ball' || id === 'spidey-maximum-spider') {
    return {
      kind: 'web-ball',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.03,
      originY: 0,
      speedU: isSuper ? 4.5 : 3.6,
      widthU: isSuper ? 0.72 : 0.34,
      heightU: isSuper ? 0.54 : 0.26,
      durationFrames: 34,
      primaryHex: '#F4F8FF',
      secondaryHex: '#E01E2B',
    };
  }

  // 13. AQUAMAN, NAMOR & STORM TIDAL / TYPHOON WAVES
  if (
    id === 'aquaman-tidal-wave' ||
    id === 'aquaman-wrath-seven-seas' ||
    id === 'namor-abyssal-torrent' ||
    id === 'namor-imperius-deluge' ||
    id === 'storm-whirlwind-gale'
  ) {
    const isStormGale = id === 'storm-whirlwind-gale';
    const isNamor = id.startsWith('namor-');
    return {
      kind: 'tidal-wave',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.05,
      originY: -0.06,
      speedU: isSuper ? 4.3 : 3.3,
      widthU: isSuper ? 0.98 : isStormGale ? 0.46 : 0.48,
      heightU: isSuper ? 0.76 : isStormGale ? 0.56 : 0.42,
      durationFrames: 36,
      primaryHex: isStormGale ? '#5CEEFF' : isNamor ? '#00E5FF' : '#17D4FF',
      secondaryHex: isStormGale ? '#FFFFFF' : isNamor ? '#3FD9B3' : '#E0FAFF',
    };
  }

  // 14. WONDER WOMAN LASSO & SINESTRO SHACKLES OF KORUGAR
  if (id === 'ww-lasso-of-truth' || id === 'sinestro-yellow-shackle') {
    const isSinestro = id === 'sinestro-yellow-shackle';
    return {
      kind: 'golden-lasso',
      anchor: 'front-hand',
      followAnchor: true,
      spawnFrame: startup,
      originX: 0.04,
      originY: 0,
      speedU: 0,
      widthU: 1.42,
      heightU: 0.24,
      durationFrames: Math.max(active + 6, 16),
      primaryHex: isSinestro ? '#FFE600' : '#FFE047',
      secondaryHex: '#FFFFFF',
    };
  }

  // 15. THOR SPINNING MJOLNIR THROW
  if (id === 'thor-mighty-spark') {
    return {
      kind: 'mjolnir-throw',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.04,
      originY: 0,
      speedU: 3.7,
      widthU: 0.4,
      heightU: 0.3,
      durationFrames: 34,
      primaryHex: '#DCE6F5',
      secondaryHex: '#4DD8FF',
    };
  }

  // 16. SCARLET WITCH PROBABILITY CHAOS HEX ORB
  if (id === 'wanda-hex-sphere') {
    return {
      kind: 'chaos-hex-orb',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.03,
      originY: 0,
      speedU: 3.3,
      widthU: 0.38,
      heightU: 0.38,
      durationFrames: 36,
      primaryHex: '#FF1744',
      secondaryHex: '#2E0D1C',
    };
  }

  // 17. VENOM SYMBIOTE BIOMASS SNARE & LV.3 DEATH BITE TSUNAMI
  if (id === 'venom-venom-web' || id === 'venom-death-bite') {
    return {
      kind: 'symbiote-fang',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.04,
      originY: isSuper ? -0.08 : 0,
      speedU: isSuper ? 4.4 : 3.5,
      widthU: isSuper ? 0.96 : 0.46,
      heightU: isSuper ? 0.68 : 0.34,
      durationFrames: 35,
      primaryHex: '#141929',
      secondaryHex: '#F2F6FF',
    };
  }

  // 18. ZATANNA BACKWARD-SPELL ROYAL FLUSH ARCANA CARDS
  if (id === 'zatanna-ecirp-sparks') {
    return {
      kind: 'arcana-cards',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.04,
      originY: 0,
      speedU: 3.6,
      widthU: 0.4,
      heightU: 0.28,
      durationFrames: 34,
      primaryHex: '#D946EF',
      secondaryHex: '#FFD43B',
    };
  }

  // 19. SINESTRO QWARDIAN YELLOW FEAR BUZZSAW CONSTRUCT
  if (id === 'sinestro-fear-saw') {
    return {
      kind: 'fear-sawblade',
      anchor: 'front-hand',
      followAnchor: false,
      spawnFrame: startup,
      originX: 0.04,
      originY: 0,
      speedU: 3.7,
      widthU: 0.42,
      heightU: 0.42,
      durationFrames: 35,
      primaryHex: '#FFE600',
      secondaryHex: '#13151F',
    };
  }

  return undefined;
}

function defaultOnomatopoeiaForFighter(
  fighter: FighterSpec,
  slot: FighterStateId,
): string {
  if (slot === 'super_lv3') {
    if (fighter.id === 'doom' || fighter.id === 'doomsday') return 'DOOM!!';
    if (fighter.id === 'flash') return 'FLASH!!';
    if (fighter.id === 'torch') return 'NOVA!!';
    if (fighter.id === 'nightcrawler') return 'BAMF!!';
    if (fighter.id === 'wolverine') return 'SNIKT!!';
    if (fighter.id === 'hulk') return 'SMASH!!';
    if (fighter.id === 'spider-man') return 'THWIP!!';
    if (fighter.id === 'bane') return 'BREAK!!';
    if (fighter.id === 'namor') return 'IMPERIUS!!';
    if (fighter.id === 'storm' || fighter.id === 'thor') return 'THOOM!!';
    if (fighter.id === 'scarlet-witch') return 'CHAOS!!';
    if (fighter.id === 'iron-man') return 'PROTON!!';
    if (fighter.id === 'venom') return 'CHOMP!!';
    if (fighter.id === 'zatanna') return '!AAZAT!!';
    if (fighter.id === 'shazam') return 'SHAZAM!!';
    if (fighter.id === 'black-adam') return 'KAHNDAQ!!';
    if (fighter.id === 'sinestro') return 'FEAR!!';
    return 'KRAKOOM!!';
  }
  if (fighter.id === 'nightcrawler') return 'BAMF!';
  if (fighter.id === 'wolverine') return 'SNIKT!';
  if (fighter.id === 'spider-man') return 'THWIP!';
  if (fighter.id === 'hulk' || fighter.id === 'doomsday') return 'SMASH!';
  if (fighter.id === 'bane') return 'CRACK!';
  if (fighter.id === 'aquaman' || fighter.id === 'namor') return 'SPLASH!';
  if (fighter.id === 'wonder-woman' || fighter.id === 'deathstroke')
    return 'CLANG!';
  if (fighter.id === 'thor' || fighter.id === 'shazam' || fighter.id === 'black-adam')
    return 'THOOM!';
  if (fighter.id === 'storm' || fighter.id === 'nightwing') return 'ZAP!';
  if (fighter.id === 'scarlet-witch') return 'HEX!';
  if (fighter.id === 'zatanna') return '!FGAP';
  if (fighter.id === 'iron-man') return 'PEW-ZAP!';
  if (fighter.id === 'venom') return 'SNARL!';
  if (fighter.id === 'sinestro') return 'BZZT!';
  if (fighter.id === 'vision' || fighter.id === 'martian-manhunter')
    return 'ZAP!';
  if (fighter.id === 'doom') return slot === 'light_attack' ? 'CLANK!' : 'DOOM!';
  if (fighter.id === 'cyclops' || fighter.id === 'flash') return 'ZAP!';
  if (fighter.id === 'torch') return 'BURN!';
  if (fighter.id === 'batman' || fighter.id === 'magneto') return 'SHING!';
  if (fighter.id === 'green-lantern' || fighter.id === 'superman') return 'THOOM!';
  return 'KRAAK!';
}

function buildMoveStateData(
  fighter: FighterSpec,
  stateId:
    | 'light_attack'
    | 'heavy_attack'
    | 'launcher'
    | 'special_1'
    | 'special_2'
    | 'special_3'
    | 'super_lv3',
  move: MoveSpec,
): StateFrameData {
  const { startup, active, recovery } = clampStartupActiveRecovery(move);
  const totalFrames = startup + active + recovery;

  const isLight = stateId === 'light_attack';
  const isHeavy = stateId === 'heavy_attack';
  const isLauncher = stateId === 'launcher';
  const isSuper = stateId === 'super_lv3';
  const isSpecial =
    stateId === 'special_1' ||
    stateId === 'special_2' ||
    stateId === 'special_3';

  const projectile =
    isSpecial || isSuper
      ? resolveSpecialProjectile(
          fighter,
          stateId as 'special_1' | 'special_2' | 'special_3' | 'super_lv3',
          move,
          startup,
          active,
        )
      : undefined;

  const blockstunFrames = isLight
    ? 11
    : isHeavy
      ? 16
      : isLauncher
        ? 14
        : isSuper
          ? 24
          : 17;
  const hitstunFrames = blockstunFrames + (isLauncher ? 12 : isSuper ? 16 : 5);

  const hasExtendedWeapon =
    fighter.id === 'aquaman' ||
    fighter.id === 'wonder-woman' ||
    fighter.id === 'nightcrawler' ||
    fighter.id === 'martian-manhunter' ||
    fighter.id === 'namor' ||
    fighter.id === 'thor' ||
    fighter.id === 'deathstroke' ||
    fighter.id === 'nightwing' ||
    fighter.id === 'zatanna' ||
    fighter.id === 'sinestro';
  const hasClawOrTitanReach =
    fighter.id === 'wolverine' ||
    fighter.id === 'hulk' ||
    fighter.id === 'doomsday' ||
    fighter.id === 'bane' ||
    fighter.id === 'venom' ||
    fighter.id === 'shazam' ||
    fighter.id === 'black-adam';

  const hitboxes: NormalizedBox[] = [];
  if (isLight) {
    hitboxes.push({
      id: `${move.id}-hit-1`,
      kind: 'hit',
      label: '5L HIT',
      x: 0.14,
      y: -0.7,
      w: hasExtendedWeapon ? 0.42 : hasClawOrTitanReach ? 0.39 : 0.34,
      h: 0.19,
    });
  } else if (isHeavy) {
    hitboxes.push({
      id: `${move.id}-hit-1`,
      kind: 'hit',
      label: '5H HIT',
      x: 0.16,
      y: -0.74,
      w: hasExtendedWeapon ? 0.6 : hasClawOrTitanReach ? 0.54 : 0.46,
      h: 0.3,
    });
  } else if (isLauncher) {
    hitboxes.push({
      id: `${move.id}-hit-up`,
      kind: 'hit',
      label: '2H LAUNCH',
      x: 0.12,
      y: -1.04,
      w: hasExtendedWeapon ? 0.46 : 0.38,
      h: 0.58,
    });
  } else if (isSuper) {
    const isFullBeam =
      projectile?.kind === 'beam' || projectile?.kind === 'void-tendril';
    hitboxes.push({
      id: `${move.id}-super-core`,
      kind: 'hit',
      label: 'LV.3 HYPER HIT',
      x: 0.14,
      y: -0.96,
      w: isFullBeam ? 2.48 : 1.15,
      h: 0.82,
    });
  } else {
    const isDive =
      move.id.includes('dive') ||
      move.id.includes('slam') ||
      move.id.includes('blitz') ||
      move.id.includes('leap') ||
      move.id.includes('swing');
    const isUpper =
      move.id.includes('upper') ||
      move.id.includes('vortex') ||
      move.id.includes('tornado') ||
      move.id.includes('sting') ||
      move.id.includes('ascend');
    const isBeam =
      projectile?.kind === 'beam' || projectile?.kind === 'golden-lasso';
    hitboxes.push({
      id: `${move.id}-spec-hit`,
      kind: 'hit',
      label: `${move.input} HIT`,
      x: isDive ? 0.1 : 0.16,
      y: isUpper ? -1.02 : isDive ? -0.52 : -0.76,
      w: isBeam
        ? projectile?.kind === 'golden-lasso'
          ? 1.4
          : 1.85
        : hasExtendedWeapon || hasClawOrTitanReach
          ? 0.66
          : 0.56,
      h: isUpper ? 0.64 : 0.36,
    });
  }

  return {
    stateId,
    label: `${STATE_DISPLAY_LABELS[stateId]} — ${move.name}`,
    shortCode: move.input,
    category: isSuper ? 'super' : isSpecial ? 'special' : 'attack',
    isAttack: true,
    looping: false,
    startupFrames: startup,
    activeFrames: active,
    recoveryFrames: recovery,
    totalFrames,
    damage: move.frames.damage,
    chipDamage: isSpecial || isSuper ? Math.round(move.frames.damage * 0.12) : 0,
    hitstunFrames,
    blockstunFrames,
    onBlockAdvantage: move.frames.onBlock,
    knockbackU: isLight
      ? 0.16
      : isHeavy
        ? 0.36
        : isLauncher
          ? 0.14
          : isSuper
            ? 0.72
            : 0.42,
    launchVelocityU: isLauncher
      ? 0.92
      : isSuper
        ? 0.78
        : move.id.includes('upper') || move.id.includes('tornado')
          ? 0.75
          : 0,
    causesKnockdown:
      isSuper ||
      (isSpecial &&
        (move.id.includes('slam') ||
          move.id.includes('dive') ||
          move.id.includes('tackle') ||
          move.id.includes('hammer'))),
    meterGainOnHit: isSuper ? 0 : isSpecial ? 42 : isHeavy || isLauncher ? 28 : 16,
    meterGainOnBlock: isSuper ? 0 : isSpecial ? 18 : 10,
    meterCost: isSuper ? 300 : 0,
    hitstopFrames: isLight
      ? 5
      : isHeavy
        ? 10
        : isLauncher
          ? 13
          : isSuper
            ? 18
            : 11,
    shakeIntensityPx: isLight
      ? 3
      : isHeavy
        ? 8
        : isLauncher
          ? 10
          : isSuper
            ? 18
            : 9,
    onomatopoeia: defaultOnomatopoeiaForFighter(fighter, stateId),
    summary: move.summary,
    vfxCue: move.vfxCue,
    invulnWindow: isSuper
      ? [0, Math.max(1, startup - 1)]
      : isLauncher
        ? [3, Math.min(totalFrames - 1, startup + 1)]
        : undefined,
    hitboxes,
    projectile,
  };
}

function buildFighterStateTable(
  fighter: FighterSpec,
): Record<FighterStateId, StateFrameData> {
  const m = fighter.moveset;

  const nonAttackBase = (
    stateId: FighterStateId,
    shortCode: string,
    category: StateFrameData['category'],
    totalFrames: number,
    looping: boolean,
    summary: string,
    invulnWindow?: [number, number],
  ): StateFrameData => ({
    stateId,
    label: STATE_DISPLAY_LABELS[stateId],
    shortCode,
    category,
    isAttack: false,
    looping,
    startupFrames: 0,
    activeFrames: 0,
    recoveryFrames: totalFrames,
    totalFrames,
    damage: 0,
    chipDamage: 0,
    hitstunFrames: 0,
    blockstunFrames: 0,
    onBlockAdvantage: 'N/A',
    knockbackU: 0,
    launchVelocityU: 0,
    causesKnockdown: false,
    meterGainOnHit: 0,
    meterGainOnBlock: 0,
    meterCost: 0,
    hitstopFrames: 0,
    shakeIntensityPx: 0,
    onomatopoeia: '',
    summary,
    vfxCue: 'Procedural rig articulation & secondary cape/aura physics.',
    invulnWindow,
    hitboxes: [],
  });

  return {
    idle: nonAttackBase(
      'idle',
      '5N',
      'movement',
      60,
      true,
      `Signature breathing combat stance for ${fighter.name}.`,
    ),
    walk_forward: nonAttackBase(
      'walk_forward',
      '6',
      'movement',
      36,
      true,
      'Advancing 60 FPS gait cycle with forward weight transfer and trailing cape drag.',
    ),
    walk_back: nonAttackBase(
      'walk_back',
      '4',
      'movement',
      40,
      true,
      'Measured defensive retreat keeping lead guard raised toward opponent.',
    ),
    dash: nonAttackBase(
      'dash',
      '66',
      'movement',
      20,
      false,
      'Explosive low-profile burst dash with horizontal cape stream and dust kick.',
    ),
    backdash: nonAttackBase(
      'backdash',
      '44',
      'movement',
      22,
      false,
      'Airborne evasive back-hop with Frames 1–6 strike invulnerability.',
      [0, 5],
    ),
    jump: nonAttackBase(
      'jump',
      '8',
      'movement',
      28,
      false,
      '3-frame pre-jump knee coil into high-arcing heroic ascent.',
    ),
    fall: nonAttackBase(
      'fall',
      '2 (AIR)',
      'movement',
      28,
      true,
      'Controlled aerial descent with billowing upward cape drag and landing prep.',
    ),
    light_attack: buildMoveStateData(fighter, 'light_attack', m.normals[0]),
    heavy_attack: buildMoveStateData(fighter, 'heavy_attack', m.normals[2]),
    launcher: buildMoveStateData(fighter, 'launcher', m.normals[3]),
    special_1: buildMoveStateData(fighter, 'special_1', m.specials[0]),
    special_2: buildMoveStateData(fighter, 'special_2', m.specials[1]),
    special_3: buildMoveStateData(fighter, 'special_3', m.specials[2]),
    super_lv3: buildMoveStateData(fighter, 'super_lv3', m.superMove),
    block: nonAttackBase(
      'block',
      '4 (GUARD)',
      'defense',
      20,
      true,
      'Cross-arm armored guard stance absorbing blockstun & recoverable chip damage.',
    ),
    hitstun: nonAttackBase(
      'hitstun',
      'REEL',
      'defense',
      22,
      false,
      'Sharp torso snap-back recoil and widened hurtbox during combo hitstun.',
    ),
    knockdown: nonAttackBase(
      'knockdown',
      'KD',
      'defense',
      44,
      false,
      'Horizontal impact slam onto mat with wakeup invulnerability on rise.',
      [10, 34],
    ),
    victory: nonAttackBase(
      'victory',
      'WIN',
      'cinematic',
      72,
      true,
      `Triumphant match-winning pose: "${fighter.quote}"`,
    ),
  };
}

export const FRAME_DATA_REGISTRY: Record<
  string,
  Record<FighterStateId, StateFrameData>
> = Object.fromEntries(
  ROSTER.map((fighter) => [fighter.id, buildFighterStateTable(fighter)]),
);

export function getFighterStateFrameData(
  fighterId: string,
  stateId: FighterStateId,
): StateFrameData {
  const table =
    FRAME_DATA_REGISTRY[fighterId] ?? FRAME_DATA_REGISTRY[ROSTER[0]!.id]!;
  return table[stateId];
}

export function evaluateFrameBoxes(
  fighterId: string,
  stateId: FighterStateId,
  rawFrameIndex: number,
  airborneHeightU = 0,
): EvaluatedFrameBoxes {
  const fighter = ROSTER_BY_ID[fighterId] ?? ROSTER[0]!;
  const data = getFighterStateFrameData(fighter.id, stateId);
  const frameIndex =
    data.totalFrames > 0
      ? ((Math.floor(rawFrameIndex) % data.totalFrames) + data.totalFrames) %
        data.totalFrames
      : 0;

  let phase: FramePhase = 'neutral';
  if (data.isAttack) {
    if (frameIndex < data.startupFrames) {
      phase = 'startup';
    } else if (frameIndex < data.startupFrames + data.activeFrames) {
      phase = 'active';
    } else {
      phase = 'recovery';
    }
  }

  const invulnerable = Boolean(
    data.invulnWindow &&
      frameIndex >= data.invulnWindow[0] &&
      frameIndex <= data.invulnWindow[1],
  );

  const widthScale = fighter.anatomy.shoulderWidth;
  const yLift = -Math.max(0, airborneHeightU);

  const isDown =
    stateId === 'knockdown' && frameIndex >= 8 && frameIndex <= 32;

  const pushbox: NormalizedBox = isDown
    ? {
        id: 'push-kd',
        kind: 'push',
        label: 'PUSH',
        x: -0.26,
        y: -0.26 + yLift,
        w: 0.52,
        h: 0.26,
      }
    : {
        id: 'push-body',
        kind: 'push',
        label: 'PUSH',
        x: -0.13 * widthScale,
        y: -0.78 + yLift,
        w: 0.26 * widthScale,
        h: 0.78,
      };

  const hurtboxes: NormalizedBox[] = [];
  if (!invulnerable) {
    if (isDown) {
      hurtboxes.push({
        id: 'hurt-prone',
        kind: 'hurt',
        label: 'HURT (PRONE)',
        x: -0.34,
        y: -0.24 + yLift,
        w: 0.68,
        h: 0.22,
      });
    } else {
      hurtboxes.push({
        id: 'hurt-head',
        kind: 'hurt',
        label: 'HEAD',
        x: -0.075,
        y: -0.94 + yLift,
        w: 0.16,
        h: 0.17,
      });
      hurtboxes.push({
        id: 'hurt-torso',
        kind: 'hurt',
        label: 'TORSO',
        x: -0.15 * widthScale,
        y: -0.77 + yLift,
        w: 0.31 * widthScale,
        h: 0.37,
      });
      hurtboxes.push({
        id: 'hurt-legs',
        kind: 'hurt',
        label: 'LEGS',
        x: -0.16,
        y: -0.4 + yLift,
        w: 0.33,
        h: 0.4,
      });

      if (
        data.isAttack &&
        (phase === 'active' ||
          (phase === 'recovery' &&
            frameIndex < data.startupFrames + data.activeFrames + 5))
      ) {
        const primaryHit = data.hitboxes[0];
        if (primaryHit && !data.projectile) {
          hurtboxes.push({
            id: 'hurt-limb',
            kind: 'hurt',
            label: 'LIMB',
            x: primaryHit.x * 0.85,
            y: primaryHit.y + primaryHit.h * 0.18 + yLift,
            w: Math.min(0.42, primaryHit.w * 0.78),
            h: Math.max(0.14, primaryHit.h * 0.62),
          });
        }
      }
    }
  }

  const hitboxes: NormalizedBox[] =
    phase === 'active'
      ? data.hitboxes.map((hb) => ({
          ...hb,
          y: hb.y + yLift,
        }))
      : [];

  return {
    frameIndex,
    phase,
    invulnerable,
    pushbox,
    hurtboxes,
    hitboxes,
  };
}

export function projectNormalizedBox(
  box: NormalizedBox,
  groundX: number,
  groundY: number,
  unitPx: number,
  facing: 1 | -1,
): ScreenBox {
  const width = box.w * unitPx;
  const height = box.h * unitPx;
  const screenX =
    facing === 1
      ? groundX + box.x * unitPx
      : groundX - (box.x + box.w) * unitPx;
  const screenY = groundY + box.y * unitPx;

  return {
    id: box.id,
    kind: box.kind,
    label: box.label,
    x: screenX,
    y: screenY,
    width,
    height,
  };
}

export function screenBoxesOverlap(a: ScreenBox, b: ScreenBox): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}
