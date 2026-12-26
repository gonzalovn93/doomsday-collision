import type { FighterSpec, IdlePosePreset } from '../data/roster';
import {
  getFighterStateFrameData,
  type EvaluatedFrameBoxes,
  type FighterStateId,
  type ProjectileAnchorKind,
  type ProjectileVfxKind,
  type ScreenBox,
  projectNormalizedBox,
} from './frameData';

export type LegKinematicsMode = 'ik-grounded' | 'walk-stride' | 'fk-free';

export type MeleeSlashKind =
  | 'none'
  | 'light'
  | 'heavy'
  | 'uppercut'
  | 'dive'
  | 'spin'
  | 'super';

export interface CapeSpringState {
  billowX: number;
  velX: number;
  liftY: number;
  velY: number;
  prevRootX: number;
  prevRootY: number;
}

export interface AnimatedPoseSample {
  stateId: FighterStateId;
  frameIndex: number;
  normalizedTime: number;
  torsoTiltDeg: number;
  headTiltDeg: number;
  backUpperArmDeg: number;
  backForearmDeg: number;
  frontUpperArmDeg: number;
  frontForearmDeg: number;
  backThighDeg: number;
  backShinDeg: number;
  frontThighDeg: number;
  frontShinDeg: number;
  backHandStyle: IdlePosePreset['backHandStyle'];
  frontHandStyle: IdlePosePreset['frontHandStyle'];
  legMode: LegKinematicsMode;
  stridePhaseRad: number;
  stanceWidthMult: number;
  rootOffsetX_U: number;
  rootOffsetY_U: number;
  bodyRotationDeg: number;
  squashX: number;
  squashY: number;
  capeBillowX_U: number;
  capeLiftY_U: number;
  slashKind: MeleeSlashKind;
  slashProgress: number;
  showGuardShield: boolean;
  hitFlashAlpha: number;
  chargeAuraAlpha: number;
  muzzleChargeAlpha: number;
  muzzleAnchor: ProjectileAnchorKind | 'none';
  showConstructRailgun: boolean;
  forceVoidForm: boolean;
  phaseAlpha?: number;
  bamfWarpAlpha?: number;
  bamfDepartureOffsetX_U?: number;
}

export interface ActiveProjectileInstance {
  id: number;
  ownerSide: 'p1' | 'p2';
  kind: ProjectileVfxKind;
  anchor: ProjectileAnchorKind;
  followAnchor: boolean;
  originOffsetX_U: number;
  originOffsetY_U: number;
  x: number;
  y: number;
  tetherOriginX?: number;
  tetherOriginY?: number;
  vxPxPerFrame: number;
  facing: 1 | -1;
  widthPx: number;
  heightPx: number;
  ageFrames: number;
  maxFrames: number;
  primaryHex: string;
  secondaryHex: string;
  damage: number;
  hitstopFrames: number;
  hitstunFrames: number;
  blockstunFrames: number;
  knockbackU: number;
  launchVelocityU: number;
  causesKnockdown: boolean;
  shakeIntensityPx: number;
  onomatopoeia: string;
  hasHit: boolean;
}

export interface ImpactSparkParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  secondaryColor: string;
  ageFrames: number;
  maxFrames: number;
  isBlock: boolean;
  isRing?: boolean;
}

export function createInitialCapeSpring(): CapeSpringState {
  return {
    billowX: 0,
    velX: 0,
    liftY: 0,
    velY: 0,
    prevRootX: 0,
    prevRootY: 0,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function quinticOut(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const inv = 1 - c;
  return 1 - inv * inv * inv * inv * inv;
}

// Strict anatomical joint clamps prevent dislocated/hyper-extended limbs on every fighter!
function clampUpperArm(deg: number): number {
  return Math.max(-145, Math.min(78, deg));
}

function clampElbow(deg: number): number {
  return Math.max(-130, Math.min(-5, deg));
}

function clampThigh(deg: number): number {
  return Math.max(-96, Math.min(56, deg));
}

function clampKnee(deg: number): number {
  return Math.max(4, Math.min(124, deg));
}

function resolveSignatureFrontHand(
  fighter: FighterSpec,
  fallback: IdlePosePreset['frontHandStyle'] = 'fist',
): IdlePosePreset['frontHandStyle'] {
  if (fighter.id === 'wolverine') return 'adamantium-claws';
  if (fighter.id === 'nightcrawler') return 'sabre-grip';
  if (fighter.id === 'aquaman') return 'trident-grip';
  if (fighter.id === 'wonder-woman') return 'sword-grip';
  if (fighter.id === 'namor') return 'neptune-spear';
  if (fighter.id === 'thor') return 'mjolnir-grip';
  if (fighter.id === 'iron-man') return 'repulsor-palm';
  if (fighter.id === 'deathstroke') return 'promethium-sword';
  if (fighter.id === 'nightwing') return 'escrima-stick';
  if (fighter.id === 'zatanna') return 'magic-wand';
  if (fighter.id === 'sinestro') return 'fear-ring-thrust';
  if (
    fighter.id === 'storm' ||
    fighter.id === 'scarlet-witch' ||
    fighter.id === 'venom'
  )
    return 'claw';
  if (fighter.id === 'spider-man' && fallback !== 'fist') return 'web-thwip';
  return fallback;
}

function resolveSignatureBackHand(
  fighter: FighterSpec,
  fallback: IdlePosePreset['backHandStyle'] = 'fist',
): IdlePosePreset['backHandStyle'] {
  if (fighter.id === 'wolverine') return 'adamantium-claws';
  if (fighter.id === 'wonder-woman') return 'shield-brace';
  if (fighter.id === 'nightwing') return 'escrima-stick';
  if (fighter.id === 'iron-man') return 'repulsor-palm';
  if (
    fighter.id === 'storm' ||
    fighter.id === 'scarlet-witch' ||
    fighter.id === 'venom'
  )
    return 'claw';
  return fallback;
}

interface TargetJointKey {
  torso: number;
  head: number;
  bUp: number;
  bFore: number;
  fUp: number;
  fFore: number;
  bThigh: number;
  bShin: number;
  fThigh: number;
  fShin: number;
  rootX: number;
  rootY: number;
  rot: number;
  sqX: number;
  sqY: number;
}

function idleToJointKey(base: IdlePosePreset): TargetJointKey {
  return {
    torso: base.torsoTiltDeg,
    head: base.headTiltDeg,
    bUp: base.backUpperArmDeg,
    bFore: clampElbow(base.backForearmDeg),
    fUp: base.frontUpperArmDeg,
    fFore: clampElbow(base.frontForearmDeg),
    bThigh: base.backThighDeg,
    bShin: clampKnee(base.backShinDeg),
    fThigh: base.frontThighDeg,
    fShin: clampKnee(base.frontShinDeg),
    rootX: 0,
    rootY: 0,
    rot: 0,
    sqX: 1,
    sqY: 1,
  };
}

function makeTargetKey(
  idle: TargetJointKey,
  partial: Partial<TargetJointKey>,
): TargetJointKey {
  return {
    ...idle,
    ...partial,
  };
}

/**
 * Biomechanical Pose Blender with 2-Frame Secondary Limb Overlap:
 * Proximal joints (torso, shoulders, hips) lead while distal joints (forearms, shins)
 * follow slightly behind, producing organic, connected whip & recovery fluidity.
 */
function blendBiomechanicalKey(
  from: TargetJointKey,
  to: TargetJointKey,
  rawT: number,
  snappyStrike = false,
): TargetJointKey {
  const c = Math.max(0, Math.min(1, rawT));
  const tProx = snappyStrike ? quinticOut(c) : smoothstep(c);
  const delayed = Math.max(0, (c - 0.1) / 0.9);
  const tDist = snappyStrike ? quinticOut(delayed) : smoothstep(delayed);

  return {
    torso: lerp(from.torso, to.torso, tProx),
    head: lerp(from.head, to.head, tProx),
    bUp: lerp(from.bUp, to.bUp, tProx),
    bFore: lerp(from.bFore, to.bFore, tDist),
    fUp: lerp(from.fUp, to.fUp, tProx),
    fFore: lerp(from.fFore, to.fFore, tDist),
    bThigh: lerp(from.bThigh, to.bThigh, tProx),
    bShin: lerp(from.bShin, to.bShin, tDist),
    fThigh: lerp(from.fThigh, to.fThigh, tProx),
    fShin: lerp(from.fShin, to.fShin, tDist),
    rootX: lerp(from.rootX, to.rootX, tProx),
    rootY: lerp(from.rootY, to.rootY, tProx),
    rot: lerp(from.rot, to.rot, tProx),
    sqX: lerp(from.sqX, to.sqX, tProx),
    sqY: lerp(from.sqY, to.sqY, tProx),
  };
}

export function stepCapeSpring(
  spring: CapeSpringState,
  targetRootX: number,
  targetRootY: number,
  actionImpulseX: number,
  actionImpulseY: number,
  dtSec = 1 / 60,
): CapeSpringState {
  const dt = Math.min(1 / 24, Math.max(1 / 240, dtSec));
  const rootVelX = (targetRootX - spring.prevRootX) / dt;
  const rootVelY = (targetRootY - spring.prevRootY) / dt;

  const desiredBillowX = Math.max(
    -0.26,
    Math.min(0.45, rootVelX * 0.085 + actionImpulseX),
  );
  const desiredLiftY = Math.max(
    -0.34,
    Math.min(0.18, rootVelY * 0.075 + actionImpulseY),
  );

  const stiffness = 185;
  const damping = 16.5;

  const accX =
    (desiredBillowX - spring.billowX) * stiffness - spring.velX * damping;
  const accY =
    (desiredLiftY - spring.liftY) * stiffness - spring.velY * damping;

  const velX = spring.velX + accX * dt;
  const velY = spring.velY + accY * dt;
  const billowX = Math.max(-0.32, Math.min(0.52, spring.billowX + velX * dt));
  const liftY = Math.max(-0.38, Math.min(0.24, spring.liftY + velY * dt));

  return {
    billowX,
    velX,
    liftY,
    velY,
    prevRootX: targetRootX,
    prevRootY: targetRootY,
  };
}

/**
 * Computes full 18-state target-angle skeletal pose + secondary cape physics for all 10 fighters.
 */
export function sampleFighterAnimation(
  fighter: FighterSpec,
  stateId: FighterStateId,
  rawFrameIndex: number,
  liveSpring?: CapeSpringState,
): AnimatedPoseSample {
  const base = fighter.posePreset;
  const idleKey = idleToJointKey(base);
  const fd = getFighterStateFrameData(fighter.id, stateId);
  const total = Math.max(1, fd.totalFrames);
  const frameIndex = fd.looping
    ? ((Math.floor(rawFrameIndex) % total) + total) % total
    : Math.max(0, Math.min(total - 1, Math.floor(rawFrameIndex)));
  const normT = total > 1 ? frameIndex / (total - 1) : 0;

  let cur: TargetJointKey = { ...idleKey };
  let legMode: LegKinematicsMode =
    fighter.anatomy.hoverBasePx > 0.5 ? 'fk-free' : 'ik-grounded';
  let stridePhaseRad = 0;
  let stanceWidthMult = 1.0;
  let frontHandStyle = base.frontHandStyle;
  let backHandStyle = base.backHandStyle;
  let slashKind: MeleeSlashKind = 'none';
  let slashProgress = 0;
  let showGuardShield = false;
  let hitFlashAlpha = 0;
  let chargeAuraAlpha = 0;
  let muzzleChargeAlpha = 0;
  let muzzleAnchor: ProjectileAnchorKind | 'none' = 'none';
  let showConstructRailgun = false;
  let forceVoidForm = false;
  let phaseAlpha = 1.0;
  let bamfWarpAlpha = 0;
  let bamfDepartureOffsetX_U = 0;
  let capeImpulseX = 0;
  let capeImpulseY = 0;

  if (stateId === 'idle') {
    const cyc = (frameIndex / total) * Math.PI * 2;
    const wave = Math.sin(cyc);
    cur.torso = idleKey.torso + wave * 1.6;
    cur.head = idleKey.head - wave * 1.2;
    cur.fUp = idleKey.fUp - wave * 3.0;
    cur.bUp = idleKey.bUp + wave * 2.5;
  } else if (stateId === 'walk_forward' || stateId === 'walk_back') {
    const dir = stateId === 'walk_forward' ? 1 : -1;
    const cyc = (frameIndex / total) * Math.PI * 2;
    stridePhaseRad = cyc * dir;
    legMode = fighter.anatomy.hoverBasePx > 0.5 ? 'fk-free' : 'walk-stride';
    const swing = Math.sin(cyc) * dir;
    cur = makeTargetKey(idleKey, {
      torso: idleKey.torso * 0.6 + dir * 6 + Math.cos(cyc * 2) * 1.2,
      head: idleKey.head * 0.6 - dir * 2.5,
      fUp: -28 + swing * 20,
      fFore: -64 + swing * 12,
      bUp: 24 - swing * 20,
      bFore: -62 - swing * 12,
      fThigh: -14 - swing * 22,
      bThigh: 12 + swing * 22,
      fShin: 16 + Math.max(0, -swing) * 20,
      bShin: 16 + Math.max(0, swing) * 20,
      rootY: Math.abs(Math.cos(cyc)) * 0.016,
    });
    capeImpulseX = dir > 0 ? 0.14 : -0.08;
  } else if (stateId === 'dash') {
    legMode = 'fk-free';
    const burst = Math.sin(normT * Math.PI);
    const dashTarget = makeTargetKey(idleKey, {
      torso: 24,
      head: -12,
      fUp: -22,
      fFore: -82,
      bUp: 48,
      bFore: -38,
      fThigh: -46,
      fShin: 44,
      bThigh: 38,
      bShin: 26,
      rootX: 0.32,
      rootY: 0.04,
      sqX: 1.05,
      sqY: 0.95,
    });
    cur = blendBiomechanicalKey(idleKey, dashTarget, burst);
    capeImpulseX = 0.34 * burst;
    capeImpulseY = -0.14 * burst;
    if (fighter.id === 'nightcrawler' && frameIndex >= 2 && frameIndex <= total - 3) {
      const vanish = Math.min(
        1,
        Math.sin(((frameIndex - 2) / Math.max(1, total - 5)) * Math.PI) * 1.45,
      );
      phaseAlpha = Math.max(0.03, 1 - vanish * 0.97);
      bamfWarpAlpha = Math.min(1, 0.35 + vanish * 0.75);
      bamfDepartureOffsetX_U = -0.36 * vanish;
    }
  } else if (stateId === 'backdash') {
    legMode = 'fk-free';
    const hop = Math.sin(normT * Math.PI);
    const backTarget = makeTargetKey(idleKey, {
      torso: -14,
      head: 8,
      fUp: -48,
      fFore: -76,
      bUp: 16,
      bFore: -70,
      fThigh: -32,
      fShin: 48,
      bThigh: 14,
      bShin: 38,
      rootX: -0.28,
      rootY: 0.15,
      sqX: 0.96,
      sqY: 1.04,
    });
    cur = blendBiomechanicalKey(idleKey, backTarget, hop);
    capeImpulseX = -0.22 * hop;
    capeImpulseY = -0.12 * hop;
    if (fighter.id === 'nightcrawler' && frameIndex >= 1 && frameIndex <= total - 3) {
      const vanish = Math.min(
        1,
        Math.sin(((frameIndex - 1) / Math.max(1, total - 4)) * Math.PI) * 1.45,
      );
      phaseAlpha = Math.max(0.03, 1 - vanish * 0.97);
      bamfWarpAlpha = Math.min(1, 0.35 + vanish * 0.75);
      bamfDepartureOffsetX_U = 0.32 * vanish;
    }
    if (
      (fighter.id === 'vision' ||
        fighter.id === 'martian-manhunter' ||
        fighter.id === 'scarlet-witch' ||
        fighter.id === 'zatanna') &&
      frameIndex >= 1 &&
      frameIndex <= 12
    ) {
      phaseAlpha = 0.42;
    }
  } else if (stateId === 'jump') {
    if (frameIndex < 4) {
      const crouchKey = makeTargetKey(idleKey, {
        torso: 14,
        rootY: -0.035,
        sqX: 1.06,
        sqY: 0.92,
      });
      cur = blendBiomechanicalKey(idleKey, crouchKey, frameIndex / 3);
    } else {
      legMode = 'fk-free';
      const airT = (frameIndex - 4) / Math.max(1, total - 5);
      const heightArc = Math.sin(airT * Math.PI * 0.65);
      const jumpPeak = makeTargetKey(idleKey, {
        torso: -5,
        head: -8,
        fUp: -64,
        fFore: -54,
        bUp: 26,
        bFore: -58,
        fThigh: -44,
        fShin: 56,
        bThigh: 12,
        bShin: 28,
        rootY: 0.42 * heightArc,
        sqX: 0.98,
        sqY: 1.02,
      });
      cur = blendBiomechanicalKey(idleKey, jumpPeak, airT);
      capeImpulseY = 0.14;
    }
  } else if (stateId === 'fall') {
    legMode = 'fk-free';
    const sway = Math.sin((frameIndex / total) * Math.PI * 2);
    cur = makeTargetKey(idleKey, {
      torso: 8 + sway * 2,
      head: 10,
      bUp: 22 + sway * 4,
      bFore: -54,
      fUp: -58 - sway * 4,
      fFore: -48,
      bThigh: 14,
      bShin: 24,
      fThigh: -26,
      fShin: 34,
      rootY: 0.26 + sway * 0.025,
      rot: 3,
      sqX: 0.98,
      sqY: 1.02,
    });
    capeImpulseY = -0.26;
  } else if (stateId === 'block') {
    showGuardShield = true;
    // Intentional Sentry Void Guard!
    forceVoidForm = fighter.id === 'sentry';
    stanceWidthMult = 1.12;
    const brace = Math.sin((frameIndex / total) * Math.PI * 2) * 1.2;
    cur = makeTargetKey(idleKey, {
      torso: -6,
      head: 6,
      bUp: -42,
      bFore: -92,
      fUp: -56 + brace,
      fFore: -96,
      rootX: -0.04,
      rootY: -0.015,
      sqX: 1.02,
      sqY: 0.98,
    });
    frontHandStyle = resolveSignatureFrontHand(fighter, 'fist');
    backHandStyle = resolveSignatureBackHand(fighter, 'fist');
  } else if (stateId === 'hitstun') {
    const snap =
      frameIndex < 5
        ? frameIndex / 4
        : 1 - (frameIndex - 4) / Math.max(1, total - 5);
    hitFlashAlpha = frameIndex < 4 ? 0.65 : 0;
    const reelKey = makeTargetKey(idleKey, {
      torso: -22,
      head: -20,
      fUp: -18,
      fFore: -46,
      bUp: 42,
      bFore: -38,
      rootX: -0.14,
      rootY: 0.02,
      sqX: 0.95,
      sqY: 1.04,
    });
    cur = blendBiomechanicalKey(idleKey, reelKey, snap);
    capeImpulseX = -0.24 * snap;
  } else if (stateId === 'knockdown') {
    legMode = 'fk-free';
    const proneKey = makeTargetKey(idleKey, {
      torso: -8,
      head: -8,
      bUp: 18,
      bFore: -28,
      fUp: -26,
      fFore: -32,
      bThigh: 6,
      bShin: 14,
      fThigh: -10,
      fShin: 18,
      rootX: -0.25,
      rootY: 0.03,
      rot: -83,
    });
    if (frameIndex < 9) {
      cur = blendBiomechanicalKey(idleKey, proneKey, frameIndex / 8);
      hitFlashAlpha = frameIndex < 3 ? 0.6 : 0;
    } else if (frameIndex <= 31) {
      const bounce =
        frameIndex < 15
          ? Math.sin(((frameIndex - 9) / 6) * Math.PI) * 0.055
          : 0;
      cur = {
        ...proneKey,
        rootY: 0.03 + bounce,
      };
    } else {
      const riseT = (frameIndex - 31) / Math.max(1, total - 32);
      cur = blendBiomechanicalKey(proneKey, idleKey, riseT);
    }
  } else if (stateId === 'victory') {
    const pulse = Math.sin((frameIndex / total) * Math.PI * 2);
    chargeAuraAlpha = 0.55 + pulse * 0.22;
    cur = makeTargetKey(idleKey, {
      torso: -7 + pulse * 1.4,
      head: -6,
      bUp: 26,
      bFore: -66,
      fUp: -134 + pulse * 3, // Clean skyward triumph arm with natural elbow bend!
      fFore: -16,
      bThigh: 12,
      bShin: 10,
      fThigh: -14,
      fShin: 12,
      rootY: fighter.anatomy.hoverBasePx > 0.5 ? 0.06 + pulse * 0.025 : 0,
    });
    frontHandStyle = resolveSignatureFrontHand(
      fighter,
      fighter.id === 'doom' || fighter.id === 'magneto' || fighter.id === 'doomsday'
        ? 'claw'
        : fighter.id === 'green-lantern'
          ? 'ring-thrust'
          : fighter.id === 'spider-man'
            ? 'web-thwip'
            : 'fist',
    );
    backHandStyle = resolveSignatureBackHand(fighter, base.backHandStyle);
    capeImpulseX = 0.24 + pulse * 0.08;
    capeImpulseY = -0.14;
  } else {
    // =========================================================================
    // ATTACKS, SPECIALS 1/2/3 & LEVEL-3 SUPERS — EXPLICIT TARGET KEYFRAMES
    // =========================================================================
    const sEnd = fd.startupFrames;
    const aEnd = fd.startupFrames + fd.activeFrames;

    const moveId =
      stateId === 'light_attack'
        ? fighter.moveset.normals[0].id
        : stateId === 'heavy_attack'
          ? fighter.moveset.normals[2].id
          : stateId === 'launcher'
            ? fighter.moveset.normals[3].id
            : stateId === 'special_1'
              ? fighter.moveset.specials[0].id
              : stateId === 'special_2'
                ? fighter.moveset.specials[1].id
                : stateId === 'special_3'
                  ? fighter.moveset.specials[2].id
                  : fighter.moveset.superMove.id;

    if (fd.projectile) {
      muzzleAnchor = fd.projectile.anchor;
    }

    // Default Chamber (Windup) -> Full Extension (Strike) Target Poses (100% anatomically sound!)
    let windup: TargetJointKey = makeTargetKey(idleKey, {
      torso: -8,
      head: 4,
      fUp: 16,
      fFore: -102,
      bUp: -28,
      bFore: -78,
      rootX: -0.04,
    });
    let strike: TargetJointKey = makeTargetKey(idleKey, {
      torso: 16,
      head: -6,
      fUp: -88, // Clean horizontal shoulder-level extension!
      fFore: -10, // Natural micro-flex, NEVER hyper-extended!
      bUp: 34,
      bFore: -68,
      rootX: 0.14,
      sqX: 1.03,
      sqY: 0.97,
    });

    if (stateId === 'light_attack') {
      slashKind = 'light';
      frontHandStyle = resolveSignatureFrontHand(
        fighter,
        fighter.id === 'doom' || fighter.id === 'vision' ? 'open' : 'fist',
      );
      backHandStyle = resolveSignatureBackHand(fighter, base.backHandStyle);
      windup = makeTargetKey(idleKey, {
        torso: -4,
        fUp: 8,
        fFore: -98,
        bUp: -22,
        bFore: -82,
        rootX: -0.02,
      });
      strike = makeTargetKey(idleKey, {
        torso: 12,
        head: -4,
        fUp: -86,
        fFore: -10,
        bUp: 28,
        bFore: -76,
        rootX: 0.09,
      });
    } else if (stateId === 'heavy_attack') {
      slashKind = 'heavy';
      frontHandStyle = resolveSignatureFrontHand(fighter, 'fist');
      backHandStyle = resolveSignatureBackHand(fighter, base.backHandStyle);
      stanceWidthMult = 1.18;
      windup = makeTargetKey(idleKey, {
        torso: -14,
        head: 6,
        fUp: 28,
        fFore: -108,
        bUp: -34,
        bFore: -84,
        rootX: -0.06,
        sqX: 0.96,
        sqY: 1.04,
      });
      strike = makeTargetKey(idleKey, {
        torso: 22,
        head: -8,
        fUp: -90,
        fFore: -8,
        bUp: 42,
        bFore: -58,
        rootX: 0.2,
        sqX: 1.05,
        sqY: 0.95,
      });
      capeImpulseX = 0.26;
    } else if (stateId === 'launcher') {
      slashKind = 'uppercut';
      frontHandStyle = resolveSignatureFrontHand(fighter, 'fist');
      backHandStyle = resolveSignatureBackHand(fighter, base.backHandStyle);
      const isKickLauncher =
        fighter.id === 'flash' ||
        fighter.id === 'supergirl' ||
        fighter.id === 'spider-man';
      if (isKickLauncher) {
        legMode = 'fk-free';
        // Authentic martial-arts forward knee chamber -> whip snap kick extension!
        windup = makeTargetKey(idleKey, {
          torso: -6,
          fUp: -32,
          fFore: -84,
          bUp: 26,
          bFore: -72,
          fThigh: -48,
          fShin: 86,
          bThigh: 10,
          bShin: 20,
          rootY: -0.02,
          sqX: 1.03,
          sqY: 0.96,
        });
        strike = makeTargetKey(idleKey, {
          torso: -18,
          head: -6,
          fUp: 32,
          fFore: -58,
          bUp: -44,
          bFore: -64,
          fThigh: -82,
          fShin: 10,
          bThigh: 12,
          bShin: 20,
          rootX: 0.12,
          rootY: 0.12,
          sqX: 0.96,
          sqY: 1.04,
        });
      } else {
        windup = makeTargetKey(idleKey, {
          torso: 18,
          fUp: 26,
          fFore: -112,
          bUp: -24,
          bFore: -78,
          rootY: -0.035,
          sqX: 1.05,
          sqY: 0.93,
        });
        strike = makeTargetKey(idleKey, {
          torso: -12,
          head: -12,
          fUp: -126, // Clean rising skyward uppercut!
          fFore: -18,
          bUp: 34,
          bFore: -66,
          rootX: 0.13,
          rootY: 0.09,
          sqX: 0.95,
          sqY: 1.06,
        });
      }
      capeImpulseY = 0.18;
    } else if (
      moveId.includes('dive') ||
      moveId.includes('meteor-slam') ||
      moveId.includes('drop') ||
      moveId.includes('slam') ||
      moveId.includes('leap') ||
      moveId.includes('swing')
    ) {
      legMode = 'fk-free';
      slashKind = 'dive';
      windup = makeTargetKey(idleKey, {
        torso: -10,
        fUp: -54,
        fFore: -72,
        bUp: 18,
        bFore: -68,
        fThigh: -56,
        fShin: 74,
        bThigh: -22,
        bShin: 52,
        rootX: -0.04,
        rootY: 0.34,
        rot: -8,
      });
      strike = makeTargetKey(idleKey, {
        torso: 14,
        fUp: 34,
        fFore: -46,
        bUp: 46,
        bFore: -38,
        fThigh: -52,
        fShin: 8,
        bThigh: 18,
        bShin: 58,
        rootX: 0.28,
        rootY: 0.11,
        rot: 24,
        sqX: 1.04,
        sqY: 0.96,
      });
      capeImpulseX = 0.36;
      capeImpulseY = -0.28;
    } else if (
      moveId.includes('optic') ||
      moveId.includes('ricochet') ||
      moveId.includes('heat-vision') ||
      moveId.includes('frost-breath') ||
      moveId === 'superman-solar-flare-descent' ||
      moveId === 'vision-solar-jewel-beam' ||
      moveId === 'vision-synthezoid-singularity' ||
      moveId === 'mm-martian-vision' ||
      moveId === 'mm-mind-of-mars'
    ) {
      // Cyclops, Superman, Vision (Forehead Gem) & Martian Manhunter (Martian Vision) Beam Stance!
      const isTempleTap =
        fighter.id === 'cyclops' || fighter.id === 'martian-manhunter';
      const isVision = fighter.id === 'vision';
      frontHandStyle = isTempleTap
        ? 'visor-tap'
        : isVision
          ? 'open'
          : 'fist';
      stanceWidthMult = isVision ? 0.85 : 1.16;
      windup = makeTargetKey(idleKey, {
        torso: isVision ? -4 : -6,
        head: isVision ? 0 : -6,
        fUp: isTempleTap ? -66 : isVision ? -24 : 18,
        fFore: isTempleTap ? -98 : isVision ? -42 : -86,
        bUp: isVision ? 24 : 34,
        bFore: isVision ? -38 : -78,
        rootX: -0.03,
      });
      strike = makeTargetKey(idleKey, {
        torso: isVision ? 2 : 10,
        head:
          moveId === 'cyclops-ricochet-beam'
            ? 12
            : isVision
              ? 0
              : -2,
        fUp: isTempleTap ? -68 : isVision ? -34 : 26,
        fFore: isTempleTap ? -96 : isVision ? -24 : -76,
        bUp: isVision ? 32 : 38,
        bFore: isVision ? -24 : -68,
        rootX: 0.05,
      });
      if (stateId === 'super_lv3') {
        chargeAuraAlpha = frameIndex < sEnd ? 0.95 : 0.65;
      }
      capeImpulseX = 0.28;
    } else if (
      moveId === 'ironman-unibeam' ||
      moveId === 'ironman-proton-cannon' ||
      moveId === 'shazam-living-lightning'
    ) {
      // Unobstructed Chest-Beam Projection (Arms thrown back/open so Arc Reactor & Golden Bolt fire cleanly!)
      frontHandStyle = resolveSignatureFrontHand(fighter, 'open');
      backHandStyle = resolveSignatureBackHand(fighter, 'open');
      stanceWidthMult = 1.2;
      if (stateId === 'super_lv3') {
        chargeAuraAlpha = frameIndex < sEnd ? 0.95 : 0.65;
      }
      windup = makeTargetKey(idleKey, {
        torso: 10,
        head: 6,
        fUp: -48,
        fFore: -96,
        bUp: -38,
        bFore: -92,
        rootX: -0.04,
      });
      strike = makeTargetKey(idleKey, {
        torso: -10,
        head: -6,
        fUp: 34,
        fFore: -38,
        bUp: 46,
        bFore: -32,
        rootX: 0.08,
        sqX: 1.04,
        sqY: 0.96,
      });
      capeImpulseX = 0.34;
    } else if (
      moveId === 'vision-density-phase' ||
      moveId === 'mm-martian-phase' ||
      moveId === 'wanda-astral-shift' ||
      moveId === 'zatanna-tah-teleport'
    ) {
      // Translucent Holographic / Martian / Chaos / Stage-Mirage Phase Shift -> Solid Counter Strike!
      phaseAlpha = frameIndex < sEnd + 3 ? 0.38 : 1.0;
      slashKind = 'heavy';
      frontHandStyle = resolveSignatureFrontHand(fighter, 'open');
      windup = makeTargetKey(idleKey, {
        torso: 6,
        head: -2,
        fUp: -28,
        fFore: -76,
        bUp: 24,
        bFore: -54,
        rootX: 0.06,
      });
      strike = makeTargetKey(idleKey, {
        torso: 16,
        head: -6,
        fUp: -88,
        fFore: -10,
        bUp: 36,
        bFore: -52,
        rootX: 0.28,
      });
      capeImpulseX = 0.26;
    } else if (
      moveId === 'wolverine-tornado-claw' ||
      moveId === 'spidey-spider-sting' ||
      moveId === 'ww-themyscira-ascend' ||
      moveId === 'namor-winged-ascend' ||
      moveId === 'thor-mighty-hurricane' ||
      moveId === 'ironman-afterburner-rise' ||
      moveId === 'deathstroke-sword-flip' ||
      moveId === 'nightwing-flip-kick' ||
      moveId === 'zatanna-spire-ascend' ||
      moveId === 'shazam-mercury-upper' ||
      moveId === 'black-adam-storm-cage' ||
      moveId === 'sinestro-arachnid-sting'
    ) {
      // Invincible Rising Anti-Air Corkscrew Uppercut!
      legMode = 'fk-free';
      slashKind = 'uppercut';
      frontHandStyle = resolveSignatureFrontHand(fighter, 'fist');
      backHandStyle = resolveSignatureBackHand(fighter, 'fist');
      windup = makeTargetKey(idleKey, {
        torso: 20,
        fUp: 24,
        fFore: -108,
        bUp: -22,
        bFore: -84,
        fThigh: -36,
        fShin: 58,
        bThigh: 18,
        bShin: 38,
        rootY: -0.03,
        sqX: 1.05,
        sqY: 0.93,
      });
      strike = makeTargetKey(idleKey, {
        torso: -14,
        head: -10,
        fUp: -130,
        fFore: -14,
        bUp: 32,
        bFore: -62,
        fThigh: -54,
        fShin: 66,
        bThigh: 16,
        bShin: 26,
        rootX: 0.18,
        rootY: 0.26,
        sqX: 0.95,
        sqY: 1.05,
      });
      capeImpulseY = 0.22;
    } else if (moveId === 'hulk-thunderclap') {
      // Twin-Arm Wide Windup -> Explosive Double-Palm Gamma Thunderclap!
      frontHandStyle = 'open';
      backHandStyle = 'open';
      stanceWidthMult = 1.24;
      windup = makeTargetKey(idleKey, {
        torso: -12,
        head: -6,
        fUp: 42,
        fFore: -54,
        bUp: 52,
        bFore: -48,
        rootX: -0.06,
      });
      strike = makeTargetKey(idleKey, {
        torso: 20,
        head: -6,
        fUp: -88,
        fFore: -10,
        bUp: -82,
        bFore: -14,
        rootX: 0.16,
        sqX: 1.06,
        sqY: 0.94,
      });
    } else if (moveId === 'torch-fire-tornado') {
      // Human Torch Fire Tornado: tight advancing spin wrapped in his own body flames!
      legMode = 'fk-free';
      slashKind = 'spin';
      windup = makeTargetKey(idleKey, {
        torso: 12,
        fUp: -35,
        fFore: -85,
        bUp: 25,
        bFore: -80,
        fThigh: -22,
        fShin: 36,
        bThigh: 14,
        bShin: 30,
        rootY: 0.02,
      });
      strike = makeTargetKey(idleKey, {
        torso: -6,
        fUp: -92,
        fFore: -24,
        bUp: -78,
        bFore: -28,
        fThigh: -28,
        fShin: 32,
        bThigh: 16,
        bShin: 26,
        rootX: 0.34,
        rootY: 0.14,
      });
    } else if (
      moveId.includes('roll') ||
      moveId.includes('vortex') ||
      moveId.includes('smoke-pellet')
    ) {
      legMode = 'fk-free';
      slashKind = 'spin';
      windup = makeTargetKey(idleKey, {
        torso: 18,
        fUp: -28,
        fFore: -88,
        fThigh: -32,
        fShin: 52,
        rootY: -0.02,
      });
      strike = makeTargetKey(idleKey, {
        torso: 24,
        fUp: -78,
        fFore: -34,
        bUp: 36,
        bFore: -48,
        fThigh: -42,
        fShin: 46,
        bThigh: 16,
        bShin: 44,
        rootX: 0.26,
        rootY: 0.07,
        rot: 15,
      });
      capeImpulseX = 0.32;
    } else if (stateId === 'super_lv3') {
      slashKind = fd.projectile?.kind === 'beam' ? 'none' : 'super';
      chargeAuraAlpha = frameIndex < sEnd ? 0.95 : 0.65;
      forceVoidForm = fighter.id === 'sentry';
      showConstructRailgun =
        fighter.id === 'green-lantern' && frameIndex >= Math.max(2, sEnd - 2);

      frontHandStyle = resolveSignatureFrontHand(
        fighter,
        fighter.id === 'green-lantern'
          ? 'ring-thrust'
          : fighter.id === 'spider-man'
            ? 'web-thwip'
            : fighter.id === 'doom' || fighter.id === 'magneto'
              ? 'open'
              : 'fist',
      );
      backHandStyle = resolveSignatureBackHand(
        fighter,
        fighter.id === 'doom' || fighter.id === 'magneto' ? 'open' : 'fist',
      );
      stanceWidthMult = 1.2;

      if (fighter.id === 'green-lantern') {
        // Fluid Military Power-Ring Chamber -> Straight Forward Siege Cannon Lock!
        windup = makeTargetKey(idleKey, {
          torso: -8,
          head: -4,
          fUp: -34, // Draws power ring smoothly back to Lantern chest badge
          fFore: -94,
          bUp: -26,
          bFore: -82,
          rootX: -0.04,
        });
        strike = makeTargetKey(idleKey, {
          torso: 10,
          head: -2,
          fUp: -88, // Smooth horizontal shoulder-height ring extension!
          fFore: -8, // Clean locked forearm (ZERO dislocation!)
          bUp: -68, // Left hand braces under right forearm!
          bFore: -26,
          rootX: 0.12,
          sqX: 1.03,
          sqY: 0.97,
        });
      } else if (
        fighter.id === 'doom' ||
        fighter.id === 'magneto' ||
        fighter.id === 'storm' ||
        fighter.id === 'scarlet-witch' ||
        fighter.id === 'black-adam'
      ) {
        // Imperious Twin-Gauntlet / Twin-Palm Forward Rift Projection!
        windup = makeTargetKey(idleKey, {
          torso: -14,
          head: -8,
          fUp: -42,
          fFore: -96,
          bUp: -32,
          bFore: -88,
          rootX: -0.05,
          rootY: fighter.anatomy.hoverBasePx > 0.5 ? 0.1 : 0.02,
        });
        strike = makeTargetKey(idleKey, {
          torso: 14,
          head: -4,
          fUp: -88,
          fFore: -10,
          bUp: -78,
          bFore: -16,
          rootX: 0.14,
          rootY: fighter.anatomy.hoverBasePx > 0.5 ? 0.08 : 0.01,
          sqX: 1.04,
          sqY: 0.96,
        });
      } else {
        windup = makeTargetKey(idleKey, {
          torso: -14,
          head: -10,
          fUp: -44,
          fFore: -98,
          bUp: 24,
          bFore: -82,
          rootX: -0.05,
          rootY: fighter.anatomy.hoverBasePx > 0.5 ? 0.1 : 0.02,
        });
        strike = makeTargetKey(idleKey, {
          torso: 18,
          head: -4,
          fUp: -88,
          fFore: -10,
          bUp: -68,
          bFore: -22,
          rootX: 0.2,
          rootY: fighter.anatomy.hoverBasePx > 0.5 ? 0.08 : 0.01,
          sqX: 1.05,
          sqY: 0.95,
        });
      }
      capeImpulseX = 0.42;
      capeImpulseY = -0.22;
    } else {
      // Special 1 / 2 / 3 Hand-Cast Projectiles, Constructs & Advancing Rush Strikes
      slashKind = fd.projectile ? 'none' : 'heavy';
      frontHandStyle = resolveSignatureFrontHand(
        fighter,
        fighter.id === 'green-lantern'
          ? 'ring-thrust'
          : fighter.id === 'batman'
            ? 'batarang-grip'
            : fighter.id === 'spider-man'
              ? 'web-thwip'
              : fighter.id === 'doom' ||
                  fighter.id === 'magneto' ||
                  fighter.id === 'torch' ||
                  fighter.id === 'vision'
                ? 'open'
                : 'fist',
      );
      backHandStyle = resolveSignatureBackHand(fighter, base.backHandStyle);
      stanceWidthMult = 1.15;

      windup = makeTargetKey(idleKey, {
        torso: -10,
        head: 4,
        fUp: -18, // Smoothly draws casting hand to chest/shoulder
        fFore: -96,
        bUp: 28,
        bFore: -74,
        rootX: -0.04,
      });
      strike = makeTargetKey(idleKey, {
        torso: 16,
        head: -6,
        fUp: -88, // Clean horizontal palm/ring/fist projection!
        fFore: -9,
        bUp: 34,
        bFore: -64,
        rootX: fd.projectile ? 0.08 : 0.26,
        sqX: 1.03,
        sqY: 0.97,
      });
      capeImpulseX = 0.26;
    }

    if (frameIndex < sEnd) {
      const t = sEnd > 1 ? frameIndex / (sEnd - 1) : 1;
      cur = blendBiomechanicalKey(idleKey, windup, t, false);
      slashKind = 'none';
      if (muzzleAnchor !== 'none') {
        muzzleChargeAlpha = 0.25 + 0.75 * smoothstep(t);
      }
    } else if (frameIndex < aEnd) {
      const actSpan = Math.max(1, fd.activeFrames);
      const actT = (frameIndex - sEnd) / actSpan;
      slashProgress = actT;
      cur = blendBiomechanicalKey(
        windup,
        strike,
        Math.min(1, actT * 2.4 + 0.35),
        true,
      );
      capeImpulseX *= 1.25;
      if (muzzleAnchor !== 'none') {
        muzzleChargeAlpha = Math.max(0.35, 1 - actT * 0.5);
      }
    } else {
      const recSpan = Math.max(1, fd.recoveryFrames);
      const recT = (frameIndex - aEnd + 1) / recSpan;
      cur = blendBiomechanicalKey(strike, idleKey, recT, false);
      slashKind = 'none';
      showConstructRailgun = false;
      capeImpulseX *= 1 - recT;
    }

    // Nightcrawler Disappearing BAMF! Dimensional Teleport Vanish & Re-Entry Burst!
    if (
      fighter.id === 'nightcrawler' &&
      (stateId === 'special_1' ||
        stateId === 'special_2' ||
        stateId === 'special_3' ||
        stateId === 'super_lv3')
    ) {
      if (stateId === 'super_lv3') {
        if (frameIndex >= 2 && frameIndex < aEnd + 4) {
          // Rapid multi-angle BAMF! strobe disappearance across Brimstone Blitz!
          const strobe = Math.sin(frameIndex * 1.45);
          phaseAlpha = strobe > 0.15 ? 0.96 : 0.03;
          bamfWarpAlpha = 1.0;
          bamfDepartureOffsetX_U = Math.cos(frameIndex * 0.9) * 0.36;
        }
      } else if (frameIndex >= 2 && frameIndex < sEnd) {
        // Rapidly dematerialize into thin air inside billowing purple sulfur smoke before strike!
        const vanishT = Math.min(
          1,
          (frameIndex - 1) / Math.max(1, (sEnd - 2) * 0.48),
        );
        phaseAlpha = Math.max(0.03, 1 - smoothstep(vanishT) * 0.97);
        bamfWarpAlpha = 0.55 + 0.45 * smoothstep(vanishT);
        bamfDepartureOffsetX_U = -0.16 * vanishT;
      } else if (frameIndex >= sEnd && frameIndex < aEnd + 5) {
        // Snap back into reality mid-cutlass-slash while residual departure smoke lingers behind!
        const reEntryT = (frameIndex - sEnd) / Math.max(1, fd.activeFrames + 5);
        phaseAlpha = frameIndex === sEnd ? 0.38 : 1.0;
        bamfWarpAlpha = Math.max(0, 1 - reEntryT);
        bamfDepartureOffsetX_U = -0.36;
      }
    }
  }

  let capeBillowX_U = capeImpulseX * 0.85;
  let capeLiftY_U = capeImpulseY * 0.85;
  if (liveSpring) {
    capeBillowX_U = liveSpring.billowX;
    capeLiftY_U = liveSpring.liftY;
  } else if (!fd.looping && frameIndex > 0) {
    const osc =
      Math.sin(frameIndex * 0.42) * Math.exp(-frameIndex * 0.04) * 0.06;
    capeBillowX_U += osc;
    capeLiftY_U -= osc * 0.5;
  }

  return {
    stateId,
    frameIndex,
    normalizedTime: normT,
    torsoTiltDeg: cur.torso,
    headTiltDeg: cur.head,
    backUpperArmDeg: clampUpperArm(cur.bUp),
    backForearmDeg: clampElbow(cur.bFore),
    frontUpperArmDeg: clampUpperArm(cur.fUp),
    frontForearmDeg: clampElbow(cur.fFore),
    backThighDeg: clampThigh(cur.bThigh),
    backShinDeg: clampKnee(cur.bShin),
    frontThighDeg: clampThigh(cur.fThigh),
    frontShinDeg: clampKnee(cur.fShin),
    backHandStyle,
    frontHandStyle,
    legMode,
    stridePhaseRad,
    stanceWidthMult,
    rootOffsetX_U: cur.rootX,
    rootOffsetY_U: cur.rootY,
    bodyRotationDeg: cur.rot,
    squashX: cur.sqX,
    squashY: cur.sqY,
    capeBillowX_U,
    capeLiftY_U,
    slashKind,
    slashProgress,
    showGuardShield,
    hitFlashAlpha,
    chargeAuraAlpha,
    muzzleChargeAlpha,
    muzzleAnchor,
    showConstructRailgun,
    forceVoidForm,
    phaseAlpha,
    bamfWarpAlpha,
    bamfDepartureOffsetX_U,
  };
}

// ============================================================================
// COLLISION BOXES, PROJECTILES & IMPACT SPARK RENDERERS (60 FPS CANVAS 2D)
// ============================================================================

export interface BoxOverlayVisibility {
  showPushbox: boolean;
  showHurtboxes: boolean;
  showHitboxes: boolean;
}

export function projectEvaluatedBoxesToScreen(
  evaluated: EvaluatedFrameBoxes,
  groundX: number,
  groundY: number,
  unitPx: number,
  facing: 1 | -1,
): {
  pushbox: ScreenBox;
  hurtboxes: ScreenBox[];
  hitboxes: ScreenBox[];
} {
  return {
    pushbox: projectNormalizedBox(
      evaluated.pushbox,
      groundX,
      groundY,
      unitPx,
      facing,
    ),
    hurtboxes: evaluated.hurtboxes.map((b) =>
      projectNormalizedBox(b, groundX, groundY, unitPx, facing),
    ),
    hitboxes: evaluated.hitboxes.map((b) =>
      projectNormalizedBox(b, groundX, groundY, unitPx, facing),
    ),
  };
}

export function renderCollisionBoxesOverlay(
  ctx: CanvasRenderingContext2D,
  screenBoxes: {
    pushbox: ScreenBox;
    hurtboxes: ScreenBox[];
    hitboxes: ScreenBox[];
  },
  visibility: BoxOverlayVisibility,
  invulnerable = false,
): void {
  const drawBox = (
    box: ScreenBox,
    strokeHex: string,
    fillRgba: string,
    dashed = false,
  ) => {
    ctx.save();
    ctx.fillStyle = fillRgba;
    ctx.strokeStyle = strokeHex;
    ctx.lineWidth = 2.2;
    if (dashed) {
      ctx.setLineDash([6, 4]);
    }
    ctx.fillRect(box.x, box.y, box.width, box.height);
    ctx.strokeRect(box.x, box.y, box.width, box.height);
    ctx.setLineDash([]);

    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx + 5, cy);
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx, cy + 5);
    ctx.stroke();

    ctx.font = '800 10px Consolas, monospace';
    const textW = ctx.measureText(box.label).width + 8;
    ctx.fillStyle = '#090B10';
    ctx.fillRect(box.x, Math.max(2, box.y - 14), textW, 14);
    ctx.fillStyle = strokeHex;
    ctx.fillText(box.label, box.x + 4, Math.max(12, box.y - 3));
    ctx.restore();
  };

  if (visibility.showPushbox) {
    drawBox(screenBoxes.pushbox, '#FFD43B', 'rgba(255, 212, 59, 0.14)', true);
  }

  if (visibility.showHurtboxes) {
    if (invulnerable) {
      drawBox(
        {
          ...screenBoxes.pushbox,
          label: 'INVULNERABLE (I-FRAMES)',
        },
        '#63F5FF',
        'rgba(99, 245, 255, 0.16)',
        false,
      );
    } else {
      for (const hb of screenBoxes.hurtboxes) {
        drawBox(hb, '#24FF8F', 'rgba(36, 255, 143, 0.16)');
      }
    }
  }

  if (visibility.showHitboxes) {
    for (const hit of screenBoxes.hitboxes) {
      drawBox(hit, '#FF2A4B', 'rgba(255, 42, 75, 0.28)');
    }
  }
}

export function getProjectileScreenHitbox(
  proj: ActiveProjectileInstance,
): ScreenBox {
  const isCenteredOnBody =
    proj.kind === 'fire-vortex' || proj.kind === 'nova-burst';
  const x = isCenteredOnBody
    ? proj.x - proj.widthPx * 0.42
    : proj.facing === 1
      ? proj.x
      : proj.x - proj.widthPx;
  const y =
    proj.kind === 'pillar-eruption'
      ? proj.y - proj.heightPx
      : proj.y - proj.heightPx * 0.5;
  return {
    id: `proj-${proj.id}`,
    kind: 'hit',
    label: `PROJ (${proj.kind.toUpperCase()})`,
    x,
    y,
    width: proj.widthPx,
    height: proj.heightPx,
  };
}

export function renderActiveProjectileVfx(
  ctx: CanvasRenderingContext2D,
  proj: ActiveProjectileInstance,
  vfxScale = 1.0,
): void {
  const lifeT = proj.ageFrames / Math.max(1, proj.maxFrames);
  const alpha = lifeT > 0.84 ? Math.max(0, (1 - lifeT) / 0.16) : 1;

  ctx.save();
  ctx.globalAlpha = alpha;
  const INK = '#090B10';

  if (proj.kind === 'beam') {
    const startX = proj.x;
    const endX = proj.x + proj.facing * proj.widthPx;
    const leftX = Math.min(startX, endX);
    const h =
      proj.heightPx *
      Math.min(1.25, vfxScale) *
      (0.92 + Math.sin(proj.ageFrames * 1.5) * 0.1);

    // Outer plasma sheath with bold comic ink border
    ctx.fillStyle = proj.primaryHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(leftX, proj.y - h * 0.5, proj.widthPx, h, h * 0.45);
    ctx.fill();
    ctx.stroke();

    // Inner searing white-hot laser core
    ctx.fillStyle = proj.secondaryHex;
    ctx.beginPath();
    ctx.roundRect(
      leftX + 5,
      proj.y - h * 0.24,
      Math.max(12, proj.widthPx - 10),
      h * 0.48,
      h * 0.24,
    );
    ctx.fill();

    // Origin muzzle shock-rings welded directly onto visor / gauntlet / power ring!
    ctx.fillStyle = proj.secondaryHex;
    ctx.strokeStyle = proj.primaryHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(startX, proj.y, h * 0.34, h * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (proj.kind === 'fire-vortex') {
    // Tight helical flame ribbons swirling closely around Human Torch's own spinning body!
    const halfW = proj.widthPx * 0.38;
    const halfH = proj.heightPx * 0.48;
    const topY = proj.y - halfH;
    const botY = proj.y + halfH;

    for (let band = 0; band < 5; band += 1) {
      const bandT = band / 4;
      const yMid = botY - bandT * (halfH * 1.85);
      const phase = proj.ageFrames * 0.48 + band * 1.25;
      const swing = Math.sin(phase) * halfW;

      ctx.strokeStyle = INK;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(proj.x - swing, yMid + 14);
      ctx.quadraticCurveTo(proj.x + swing * 1.15, yMid, proj.x + swing * 0.5, yMid - 18);
      ctx.stroke();

      ctx.strokeStyle = band % 2 === 0 ? proj.primaryHex : proj.secondaryHex;
      ctx.lineWidth = 6;
      ctx.stroke();
    }

    // Subtle rising sparks closely hugging the body
    for (let s = 0; s < 4; s += 1) {
      const ang = proj.ageFrames * 0.35 + s * 1.57;
      const sx = proj.x + Math.cos(ang) * halfW * 0.85;
      const sy = topY + ((proj.ageFrames * 7 + s * 41) % Math.max(20, halfH * 1.8));
      ctx.fillStyle = '#FFF4B8';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (proj.kind === 'nova-burst') {
    const r =
      Math.max(proj.widthPx, proj.heightPx) *
      0.46 *
      (0.45 + Math.min(1, proj.ageFrames / 7) * 0.55);
    const cx = proj.x;
    const g = ctx.createRadialGradient(cx, proj.y, r * 0.08, cx, proj.y, r);
    g.addColorStop(0, proj.secondaryHex);
    g.addColorStop(0.48, proj.primaryHex);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, proj.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = proj.secondaryHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, proj.y, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();
  } else if (proj.kind === 'batarang') {
    const cx = proj.x + proj.facing * (proj.widthPx * 0.5);
    const r = proj.widthPx * 0.48 * vfxScale;
    ctx.translate(cx, proj.y);
    ctx.rotate(proj.ageFrames * 0.55 * proj.facing);
    ctx.fillStyle = '#141926';
    ctx.strokeStyle = proj.primaryHex;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.35);
    ctx.quadraticCurveTo(0, -r * 0.1, r, -r * 0.35);
    ctx.quadraticCurveTo(r * 0.35, r * 0.35, 0, r * 0.48);
    ctx.quadraticCurveTo(-r * 0.35, r * 0.35, -r, -r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (proj.kind === 'mjolnir-throw') {
    // Thor Spinning Enchanted Uru Hammer MJOLNIR + Trailing Bifrost Lightning!
    const cx = proj.x + proj.facing * (proj.widthPx * 0.46);
    const hw = proj.widthPx * 0.56 * Math.min(1.2, vfxScale);
    const hh = proj.heightPx * 0.78 * Math.min(1.2, vfxScale);

    ctx.strokeStyle = proj.secondaryHex;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - proj.facing * hw * 1.35, proj.y - 8);
    ctx.lineTo(cx - proj.facing * hw * 0.65, proj.y + 7);
    ctx.lineTo(cx, proj.y);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, proj.y);
    ctx.rotate(proj.ageFrames * 0.68 * proj.facing);
    ctx.strokeStyle = '#5C3317';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, hh * 0.85);
    ctx.stroke();

    ctx.fillStyle = proj.primaryHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-hw * 0.5, -hh * 0.45, hw, hh * 0.68, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (proj.kind === 'chaos-hex-orb') {
    // Scarlet Witch Rotating Dual Octagonal Darkhold Chaos Hex Sphere!
    const cx = proj.x + proj.facing * (proj.widthPx * 0.45);
    const r = Math.min(proj.widthPx, proj.heightPx) * 0.48 * Math.min(1.2, vfxScale);

    for (const [mult, spin, col] of [
      [1.0, 0.22, proj.primaryHex],
      [0.64, -0.34, '#FFB2C4'],
    ] as const) {
      ctx.save();
      ctx.translate(cx, proj.y);
      ctx.rotate(proj.ageFrames * spin);
      ctx.fillStyle = mult === 1.0 ? 'rgba(46, 13, 28, 0.72)' : 'rgba(255, 23, 68, 0.55)';
      ctx.strokeStyle = col;
      ctx.lineWidth = mult === 1.0 ? 3.4 : 2.2;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const px = Math.cos(a) * r * mult;
        const py = Math.sin(a) * r * mult;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (proj.kind === 'symbiote-fang') {
    // Venom Lunging Snapping Obsidian-and-White Symbiote Jaw Wave!
    const cx = proj.x + proj.facing * (proj.widthPx * 0.46);
    const w = proj.widthPx * Math.min(1.22, vfxScale);
    const h = proj.heightPx * Math.min(1.22, vfxScale);

    ctx.save();
    ctx.translate(cx, proj.y);
    ctx.scale(proj.facing, 1);
    ctx.fillStyle = proj.primaryHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, -h * 0.36);
    ctx.quadraticCurveTo(w * 0.12, -h * 0.58, w * 0.48, -h * 0.16);
    ctx.lineTo(w * 0.08, 0);
    ctx.lineTo(w * 0.48, h * 0.18);
    ctx.quadraticCurveTo(w * 0.12, h * 0.58, -w * 0.48, h * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wicked razor white symbiote fangs lining upper & lower maw!
    ctx.fillStyle = proj.secondaryHex;
    for (const fx of [0.05, 0.22, 0.38]) {
      ctx.beginPath();
      ctx.moveTo(w * (fx - 0.05), -h * 0.28);
      ctx.lineTo(w * fx, -h * 0.05);
      ctx.lineTo(w * (fx + 0.05), -h * 0.24);
      ctx.moveTo(w * (fx - 0.05), h * 0.28);
      ctx.lineTo(w * fx, h * 0.05);
      ctx.lineTo(w * (fx + 0.05), h * 0.24);
      ctx.fill();
    }
    ctx.restore();
  } else if (proj.kind === 'arcana-cards') {
    // Zatanna Swirling Backward-Spell Royal Flush Playing Cards & Starlight!
    const cx = proj.x + proj.facing * (proj.widthPx * 0.45);
    const cardW = proj.widthPx * 0.32;
    const cardH = proj.heightPx * 0.64;
    for (const idx of [-1, 0, 1]) {
      ctx.save();
      ctx.translate(cx + idx * cardW * 0.55, proj.y + idx * 6);
      ctx.rotate(proj.ageFrames * 0.28 + idx * 0.45);
      ctx.fillStyle = '#F5F7FF';
      ctx.strokeStyle = proj.primaryHex;
      ctx.lineWidth = 2.6;
      ctx.fillRect(-cardW * 0.5, -cardH * 0.5, cardW, cardH);
      ctx.strokeRect(-cardW * 0.5, -cardH * 0.5, cardW, cardH);
      ctx.fillStyle = idx === 0 ? '#E01E42' : proj.secondaryHex;
      ctx.beginPath();
      ctx.arc(0, 0, cardW * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (proj.kind === 'fear-sawblade') {
    // Sinestro Spinning 14-Tooth Qwardian Yellow Fear Hard-Light Buzzsaw!
    const cx = proj.x + proj.facing * (proj.widthPx * 0.45);
    const r = Math.min(proj.widthPx, proj.heightPx) * 0.48 * Math.min(1.2, vfxScale);
    ctx.save();
    ctx.translate(cx, proj.y);
    ctx.rotate(proj.ageFrames * 0.55 * proj.facing);
    ctx.fillStyle = 'rgba(255, 230, 0, 0.36)';
    ctx.strokeStyle = proj.primaryHex;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      const rad = i % 2 === 0 ? r : r * 0.66;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = proj.secondaryHex;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (proj.kind === 'construct-hammer') {
    const cx = proj.x + proj.facing * (proj.widthPx * 0.46);
    const w = proj.widthPx * Math.min(1.2, vfxScale);
    const h = proj.heightPx * Math.min(1.2, vfxScale);

    // Willpower ring tether beam connecting John's Power Ring straight to the hammer!
    if (
      proj.tetherOriginX !== undefined &&
      proj.tetherOriginY !== undefined
    ) {
      ctx.strokeStyle = proj.primaryHex;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(proj.tetherOriginX, proj.tetherOriginY);
      ctx.lineTo(cx, proj.y + h * 0.2);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(36, 255, 153, 0.38)';
    ctx.strokeStyle = proj.primaryHex;
    ctx.lineWidth = 3.5;
    ctx.fillRect(cx - w * 0.42, proj.y - h * 0.48, w * 0.84, h * 0.56);
    ctx.strokeRect(cx - w * 0.42, proj.y - h * 0.48, w * 0.84, h * 0.56);
    ctx.fillRect(cx - w * 0.1, proj.y + h * 0.08, w * 0.2, h * 0.36);
    ctx.strokeRect(cx - w * 0.1, proj.y + h * 0.08, w * 0.2, h * 0.36);
  } else if (proj.kind === 'lightning-spear') {
    const startX = proj.x;
    const endX = proj.x + proj.facing * proj.widthPx * vfxScale;
    const midX = (startX + endX) * 0.5;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(startX, proj.y);
    ctx.lineTo(midX - 10 * proj.facing, proj.y - 16);
    ctx.lineTo(midX + 10 * proj.facing, proj.y + 14);
    ctx.lineTo(endX, proj.y - 4);
    ctx.stroke();

    ctx.strokeStyle = proj.primaryHex;
    ctx.lineWidth = 3.4;
    ctx.stroke();
  } else if (proj.kind === 'golden-lasso') {
    // Wonder Woman Glowing Golden Lasso of Truth Whip-Snare!
    const startX = proj.x;
    const endX = proj.x + proj.facing * proj.widthPx;
    const midX = (startX + endX) * 0.5;
    const waveY = Math.sin(proj.ageFrames * 1.4) * 10;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, proj.y);
    ctx.quadraticCurveTo(midX, proj.y + waveY, endX - proj.facing * 22, proj.y);
    ctx.stroke();

    ctx.strokeStyle = proj.primaryHex;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Glowing Lasso snare loop at tip
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(endX - proj.facing * 12, proj.y, 20, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = proj.primaryHex;
    ctx.lineWidth = 3.6;
    ctx.stroke();
  } else if (proj.kind === 'web-ball') {
    // Spider-Man Spun Geometric Web Ball + Trailing Tensile Web Tether!
    const cx = proj.x + proj.facing * (proj.widthPx * 0.45);
    const r = Math.min(proj.widthPx, proj.heightPx) * 0.48 * Math.min(1.2, vfxScale);

    if (
      proj.tetherOriginX !== undefined &&
      proj.tetherOriginY !== undefined
    ) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(proj.tetherOriginX, proj.tetherOriginY);
      ctx.lineTo(cx, proj.y);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    ctx.fillStyle = '#F4F8FF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(cx, proj.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner spider-web radial spokes & concentric ring
    ctx.strokeStyle = '#7A8CA6';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, proj.y, r * 0.55, 0, Math.PI * 2);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + proj.ageFrames * 0.2;
      ctx.moveTo(cx, proj.y);
      ctx.lineTo(cx + Math.cos(a) * r, proj.y + Math.sin(a) * r);
    }
    ctx.stroke();
  } else if (proj.kind === 'bamf-smoke') {
    // Nightcrawler Inked Sulfur-Violet BAMF! Brimstone Cloud Cluster!
    const cx = proj.x + proj.facing * (proj.widthPx * 0.45);
    const rx = proj.widthPx * 0.48;
    const ry = proj.heightPx * 0.48;

    for (let p = 0; p < 5; p += 1) {
      const ang = (p / 5) * Math.PI * 2 + proj.ageFrames * 0.22;
      const px = cx + Math.cos(ang) * rx * 0.42;
      const py = proj.y + Math.sin(ang) * ry * 0.38;
      const pr = Math.min(rx, ry) * (0.58 + (p % 2) * 0.16);
      ctx.fillStyle = p % 2 === 0 ? proj.secondaryHex : '#5E168C';
      ctx.strokeStyle = proj.primaryHex;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (proj.kind === 'tidal-wave' || proj.kind === 'gamma-wave') {
    // Aquaman Cresting Hard-Water Tidal Wave / Hulk, Doomsday & Bane Tectonic Shockwave Crest!
    const cx = proj.x + proj.facing * (proj.widthPx * 0.45);
    const w = proj.widthPx * Math.min(1.22, vfxScale);
    const h = proj.heightPx * Math.min(1.22, vfxScale);

    ctx.save();
    ctx.translate(cx, proj.y);
    ctx.scale(proj.facing, 1);

    ctx.fillStyle = proj.primaryHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-w * 0.48, h * 0.45);
    ctx.quadraticCurveTo(-w * 0.15, -h * 0.55, w * 0.46, -h * 0.42);
    ctx.quadraticCurveTo(w * 0.2, -h * 0.05, w * 0.48, h * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner white-hot / seafoam crest highlight
    ctx.fillStyle = proj.secondaryHex;
    ctx.beginPath();
    ctx.moveTo(-w * 0.16, h * 0.32);
    ctx.quadraticCurveTo(0, -h * 0.28, w * 0.36, -h * 0.26);
    ctx.quadraticCurveTo(w * 0.14, 0, w * 0.32, h * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (proj.kind === 'void-tendril' || proj.kind === 'frost-cone') {
    const startX = proj.x;
    const endX = proj.x + proj.facing * proj.widthPx;
    const h = proj.heightPx * Math.min(1.2, vfxScale);
    ctx.fillStyle =
      proj.kind === 'void-tendril' ? proj.secondaryHex : proj.primaryHex;
    ctx.strokeStyle =
      proj.kind === 'void-tendril' ? proj.primaryHex : INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(startX, proj.y - 6);
    ctx.quadraticCurveTo(
      (startX + endX) * 0.5,
      proj.y - h * 0.62,
      endX,
      proj.y - h * 0.32,
    );
    ctx.lineTo(endX + proj.facing * 14, proj.y);
    ctx.lineTo(endX, proj.y + h * 0.32);
    ctx.quadraticCurveTo(
      (startX + endX) * 0.5,
      proj.y + h * 0.62,
      startX,
      proj.y + 6,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Hand-hurled Fireball / Magneto EM Disruptor & Hyper Grav Sphere / Hard-Light Bolt
    const cx = proj.x + proj.facing * (proj.widthPx * 0.45);
    const rx = proj.widthPx * 0.48 * Math.min(1.2, vfxScale);
    const ry = proj.heightPx * 0.48 * Math.min(1.2, vfxScale);

    // Trailing energy wake connecting back toward the casting hand when newly launched!
    if (
      proj.ageFrames < 7 &&
      proj.tetherOriginX !== undefined &&
      proj.tetherOriginY !== undefined
    ) {
      ctx.strokeStyle = proj.primaryHex;
      ctx.lineWidth = Math.max(1.5, (7 - proj.ageFrames) * 0.9);
      ctx.beginPath();
      ctx.moveTo(proj.tetherOriginX, proj.tetherOriginY);
      ctx.lineTo(cx, proj.y);
      ctx.stroke();
    }

    ctx.fillStyle = proj.primaryHex;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(cx, proj.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner plasma / chrome core + orbital magnetic ring
    ctx.fillStyle = proj.secondaryHex;
    ctx.beginPath();
    ctx.arc(
      cx + proj.facing * rx * 0.14,
      proj.y,
      Math.min(rx, ry) * 0.46,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    if (proj.kind === 'magnetic-orb') {
      ctx.strokeStyle = proj.secondaryHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(
        cx,
        proj.y,
        rx * 1.25,
        ry * 0.42,
        proj.ageFrames * 0.25,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function renderImpactSparks(
  ctx: CanvasRenderingContext2D,
  sparks: ImpactSparkParticle[],
): void {
  const INK = '#090B10';
  for (const sp of sparks) {
    const t = sp.ageFrames / Math.max(1, sp.maxFrames);
    const alpha = Math.max(0, 1 - t);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (sp.isRing) {
      const radius = sp.size * (0.4 + t * 1.9);
      ctx.strokeStyle = sp.isBlock ? '#63F5FF' : sp.color;
      ctx.lineWidth = Math.max(1.5, (1 - t) * 5);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const s = sp.size * (1 - t * 0.5);
      const ang = Math.atan2(sp.vy, sp.vx);
      ctx.translate(sp.x, sp.y);
      ctx.rotate(ang);
      ctx.fillStyle = sp.isBlock ? '#8CF7FF' : sp.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(s * 1.5, 0);
      ctx.lineTo(0, s * 0.48);
      ctx.lineTo(-s * 1.1, 0);
      ctx.lineTo(0, -s * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}
