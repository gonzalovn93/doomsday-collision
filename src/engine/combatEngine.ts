import { ROSTER, ROSTER_BY_ID, type FighterSpec } from '../data/roster';
import type { StageId } from '../art/stageRenderer';
import {
  evaluateFrameBoxes,
  getFighterStateFrameData,
  projectNormalizedBox,
  screenBoxesOverlap,
  type FighterStateId,
  type ProjectileAnchorKind,
  type ProjectileVfxKind,
  type ScreenBox,
} from './frameData';
import {
  createInitialCapeSpring,
  sampleFighterAnimation,
  stepCapeSpring,
  type CapeSpringState,
  type ImpactSparkParticle,
} from './animator';

export type GameModeId = 'arcade' | 'vs-cpu' | 'local-2p' | 'training';
export type AiDifficultyTier = 'casual' | 'hero' | 'doomsday';
export type TeamSizeMode = '1v1' | '2v2';
export type TrainingDummyMode =
  | 'stand'
  | 'crouch'
  | 'jump'
  | 'auto-block'
  | 'cpu-spar';

export type HitHeightKind = 'high' | 'mid' | 'low' | 'overhead';

export interface PlayerInputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  light: boolean;
  heavy: boolean;
  launcher: boolean;
  special: boolean;
  special2?: boolean;
  special3?: boolean;
  super: boolean;
  assistOrTag: boolean;
  tagSwap?: boolean;
  guard?: boolean;
}

export const EMPTY_INPUT: PlayerInputSnapshot = {
  left: false,
  right: false,
  up: false,
  down: false,
  light: false,
  heavy: false,
  launcher: false,
  special: false,
  special2: false,
  special3: false,
  super: false,
  assistOrTag: false,
  tagSwap: false,
  guard: false,
};

export interface CombatProjectile {
  id: number;
  ownerSide: 'p1' | 'p2';
  fighterId: string;
  kind: ProjectileVfxKind;
  anchor: ProjectileAnchorKind;
  followAnchor: boolean;
  xU: number; // world X in u-units
  yU: number; // world Y in u-units (positive upward from ground)
  vxU: number; // signed horizontal speed in u/frame
  facing: 1 | -1;
  widthU: number;
  heightU: number;
  ageFrames: number;
  maxFrames: number;
  primaryHex: string;
  secondaryHex: string;
  damage: number;
  chipDamage: number;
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

export interface AssistStrikerState {
  fighterId: string;
  hp: number; // 0..100
  redHp: number; // 0..100
  cooldownFrames: number;
  maxCooldownFrames: number;
  activeOnStage: boolean;
  xU: number;
  yU: number;
  facing: 1 | -1;
  frameCursor: number;
  totalFrames: number;
  hasFired: boolean;
}

export interface CombatFighterRuntime {
  side: 'p1' | 'p2';
  fighterId: string;
  xU: number; // -1.78 .. +1.78
  yU: number; // >= 0 (0 = grounded)
  vxU: number;
  vyU: number;
  facing: 1 | -1;
  hp: number; // 0..100
  redHp: number; // 0..100
  redHoldFrames: number;
  meter: number; // 0..300 (3 stocks)
  roundsWon: number;
  stateId: FighterStateId;
  frameCursor: number;
  crouching: boolean;
  isLowAttack: boolean;
  isOverheadAttack: boolean;
  cancelTier: number; // 0=neutral, 1=L, 2=H, 3=2H, 4=Special, 5=Super
  canCancel: boolean;
  attackHitConfirmedThisMove: boolean;
  projectileSpawnedThisMove: boolean;
  stunRemaining: number;
  comboCountTaken: number;
  spring: CapeSpringState;
  prevInput: PlayerInputSnapshot;
  lastForwardTapTick: number;
  lastBackTapTick: number;
  partner: AssistStrikerState | null;
  lastMoveAdvantage: number | null;
  special3UsesLeft: number;
  maxSpecial3Uses: number;
  superUsesLeft: number;
  maxSuperUses: number;
  superCooldownFrames: number;
  aiSpecialCooldownFrames: number;
  superArmorHitsLeft: number;
}

export type CombatAudioEvent =
  | { type: 'hit'; severity: 'light' | 'heavy' | 'super' }
  | { type: 'block' }
  | {
      type: 'projectile';
      kind: 'beam' | 'fire' | 'construct' | 'electric' | 'blade';
    }
  | { type: 'jump' }
  | { type: 'dash' }
  | {
      type: 'announcer';
      cue: 'round' | 'fight' | 'ko' | 'victory' | 'super' | 'assist';
    };

export interface CombatComicSplatEvent {
  id: number;
  word: string;
  xU: number;
  yU: number;
  fillHex: string;
  textHex: string;
  ageFrames: number;
  maxFrames: number;
}

export interface MatchEngineConfig {
  mode: GameModeId;
  teamSize: TeamSizeMode;
  stageId: StageId;
  p1FighterId: string;
  p1PartnerId?: string;
  p2FighterId: string;
  p2PartnerId?: string;
  aiDifficulty: AiDifficultyTier;
  p1IsCpu?: boolean;
  p2IsCpu: boolean;
  isBossMatch?: boolean;
  trainingOptions?: {
    infiniteMeter: boolean;
    autoRefillHp: boolean;
    showHitboxes: boolean;
    dummyMode: TrainingDummyMode;
  };
}

export type RoundPhase = 'intro' | 'fight' | 'super-freeze' | 'ko-freeze' | 'match-over';

export interface CombatMatchState {
  config: MatchEngineConfig;
  tickCount: number;
  roundNumber: number;
  phase: RoundPhase;
  phaseTimerFrames: number;
  roundTimerFrames: number; // 99 * 60
  bannerText: string | null;
  hitstopFrames: number;
  shakePx: number;
  cameraX: number; // -1 .. +1
  cameraZoom: number; // 0.90 .. 1.08
  superCutIn: {
    side: 'p1' | 'p2';
    fighterId: string;
    superName: string;
    framesLeft: number;
  } | null;
  winnerSide: 'p1' | 'p2' | null;
  activeCombo: {
    attackerSide: 'p1' | 'p2';
    hits: number;
    damage: number;
    callout: string;
    lingerFrames: number;
  } | null;
  p1: CombatFighterRuntime;
  p2: CombatFighterRuntime;
  projectiles: CombatProjectile[];
  sparks: ImpactSparkParticle[];
  splats: CombatComicSplatEvent[];
  audioQueue: CombatAudioEvent[];
  nextEntityId: number;
}

export const ARENA_HALF_WIDTH_U = 1.76;
export const MAX_SPECIAL3_USES_PER_ROUND = 3;
export const MAX_SUPER_USES_PER_MATCH = 2;
const GRAVITY_U = 0.0037;
const JUMP_VEL_U = 0.068;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function createFighterRuntime(
  side: 'p1' | 'p2',
  fighterId: string,
  partnerId?: string,
  teamSize: TeamSizeMode = '1v1',
  startMeter = 100,
  maxSuperUses = MAX_SUPER_USES_PER_MATCH,
): CombatFighterRuntime {
  const startX = side === 'p1' ? -0.62 : 0.62;
  const facing: 1 | -1 = side === 'p1' ? 1 : -1;

  const partner: AssistStrikerState | null =
    teamSize === '2v2' && partnerId && partnerId !== fighterId
      ? {
          fighterId: partnerId,
          hp: 100,
          redHp: 100,
          cooldownFrames: 0,
          maxCooldownFrames: 210,
          activeOnStage: false,
          xU: startX - facing * 0.45,
          yU: 0,
          facing,
          frameCursor: 0,
          totalFrames: 36,
          hasFired: false,
        }
      : null;

  return {
    side,
    fighterId,
    xU: startX,
    yU: 0,
    vxU: 0,
    vyU: 0,
    facing,
    hp: 100,
    redHp: 100,
    redHoldFrames: 0,
    meter: startMeter,
    roundsWon: 0,
    stateId: 'idle',
    frameCursor: 0,
    crouching: false,
    isLowAttack: false,
    isOverheadAttack: false,
    cancelTier: 0,
    canCancel: false,
    attackHitConfirmedThisMove: false,
    projectileSpawnedThisMove: false,
    stunRemaining: 0,
    comboCountTaken: 0,
    spring: createInitialCapeSpring(),
    prevInput: { ...EMPTY_INPUT },
    lastForwardTapTick: -999,
    lastBackTapTick: -999,
    partner,
    lastMoveAdvantage: null,
    special3UsesLeft: MAX_SPECIAL3_USES_PER_ROUND,
    maxSpecial3Uses: MAX_SPECIAL3_USES_PER_ROUND,
    superUsesLeft: maxSuperUses,
    maxSuperUses,
    superCooldownFrames: 0,
    aiSpecialCooldownFrames: 0,
    superArmorHitsLeft: 0,
  };
}

export function createCombatMatch(config: MatchEngineConfig): CombatMatchState {
  const p1StartMeter =
    config.mode === 'training' && config.trainingOptions?.infiniteMeter
      ? 300
      : 100;
  const isSparCpu =
    config.mode === 'training' &&
    config.trainingOptions?.dummyMode === 'cpu-spar';
  const p2StartMeter =
    config.mode === 'training' &&
    config.trainingOptions?.infiniteMeter &&
    !isSparCpu
      ? 300
      : config.isBossMatch
        ? 200
        : 100;

  const p2MaxSupers =
    config.p2IsCpu || isSparCpu
      ? config.isBossMatch || config.aiDifficulty === 'doomsday'
        ? 2
        : 1
      : MAX_SUPER_USES_PER_MATCH;

  const p1 = createFighterRuntime(
    'p1',
    config.p1FighterId,
    config.p1PartnerId,
    config.teamSize,
    p1StartMeter,
    MAX_SUPER_USES_PER_MATCH,
  );
  const p2 = createFighterRuntime(
    'p2',
    config.p2FighterId,
    config.p2PartnerId,
    config.teamSize,
    p2StartMeter,
    p2MaxSupers,
  );

  const skipIntro = config.mode === 'training';

  return {
    config,
    tickCount: 0,
    roundNumber: 1,
    phase: skipIntro ? 'fight' : 'intro',
    phaseTimerFrames: skipIntro ? 0 : 72,
    roundTimerFrames: 99 * 60,
    bannerText: skipIntro
      ? null
      : config.isBossMatch
        ? 'FINAL BOSS // ROUND 1'
        : 'ROUND 1 // READY?',
    hitstopFrames: 0,
    shakePx: 0,
    cameraX: 0,
    cameraZoom: 1.0,
    superCutIn: null,
    winnerSide: null,
    activeCombo: null,
    p1,
    p2,
    projectiles: [],
    sparks: [],
    splats: [],
    audioQueue: skipIntro ? [] : [{ type: 'announcer', cue: 'round' }],
    nextEntityId: 1,
  };
}

export function resetRoundForNextFight(state: CombatMatchState): void {
  state.roundNumber += 1;
  state.phase = 'intro';
  state.phaseTimerFrames = 68;
  state.roundTimerFrames = 99 * 60;
  state.bannerText = `ROUND ${state.roundNumber} // READY?`;
  state.hitstopFrames = 0;
  state.shakePx = 0;
  state.cameraX = 0;
  state.superCutIn = null;
  state.activeCombo = null;
  state.projectiles = [];
  state.sparks = [];
  state.splats = [];
  state.audioQueue.push({ type: 'announcer', cue: 'round' });

  for (const f of [state.p1, state.p2]) {
    f.xU = f.side === 'p1' ? -0.62 : 0.62;
    f.yU = 0;
    f.vxU = 0;
    f.vyU = 0;
    f.facing = f.side === 'p1' ? 1 : -1;
    f.hp = 100;
    f.redHp = 100;
    f.stateId = 'idle';
    f.frameCursor = 0;
    f.crouching = false;
    f.cancelTier = 0;
    f.canCancel = false;
    f.stunRemaining = 0;
    f.comboCountTaken = 0;
    f.special3UsesLeft = f.maxSpecial3Uses;
    f.superCooldownFrames = 0;
    f.aiSpecialCooldownFrames = 0;
    f.superArmorHitsLeft = 0;
    if (f.partner) {
      f.partner.hp = 100;
      f.partner.redHp = 100;
      f.partner.cooldownFrames = 0;
      f.partner.activeOnStage = false;
    }
  }
}

function classifyProjectileSound(
  kind: ProjectileVfxKind,
): 'beam' | 'fire' | 'construct' | 'electric' | 'blade' {
  if (kind === 'beam' || kind === 'frost-cone') return 'beam';
  if (
    kind === 'fireball' ||
    kind === 'fire-vortex' ||
    kind === 'nova-burst' ||
    kind === 'bamf-smoke' ||
    kind === 'gamma-wave' ||
    kind === 'tidal-wave' ||
    kind === 'symbiote-fang'
  )
    return 'fire';
  if (
    kind === 'construct-hammer' ||
    kind === 'construct-turret' ||
    kind === 'golden-lasso' ||
    kind === 'chaos-hex-orb' ||
    kind === 'arcana-cards' ||
    kind === 'fear-sawblade'
  )
    return 'construct';
  if (
    kind === 'lightning-spear' ||
    kind === 'magnetic-orb' ||
    kind === 'mjolnir-throw'
  )
    return 'electric';
  return 'blade';
}

function isNeutralControllable(f: CombatFighterRuntime): boolean {
  return (
    f.stunRemaining <= 0 &&
    (f.stateId === 'idle' ||
      f.stateId === 'walk_forward' ||
      f.stateId === 'walk_back' ||
      f.stateId === 'block' ||
      f.stateId === 'jump' ||
      f.stateId === 'fall')
  );
}

function startFighterMove(
  match: CombatMatchState,
  f: CombatFighterRuntime,
  nextState: FighterStateId,
  tier: number,
  options: { isLow?: boolean; isOverhead?: boolean } = {},
): void {
  f.stateId = nextState;
  f.frameCursor = 0;
  f.cancelTier = tier;
  f.canCancel = false;
  f.attackHitConfirmedThisMove = false;
  f.projectileSpawnedThisMove = false;
  f.isLowAttack = Boolean(options.isLow);
  f.isOverheadAttack = Boolean(options.isOverhead);
  f.crouching = Boolean(options.isLow);
  f.superArmorHitsLeft = 0;

  // Check Wave 2 Super-Armor Behemoth / Shield Rush Specials & Forward Lunge Momentum!
  const spec = ROSTER_BY_ID[f.fighterId];
  const moveId =
    spec &&
    (nextState === 'special_1'
      ? spec.moveset.specials[0].id
      : nextState === 'special_2'
        ? spec.moveset.specials[1].id
        : nextState === 'special_3'
          ? spec.moveset.specials[2].id
          : '');

  if (
    moveId === 'hulk-gamma-charge' ||
    moveId === 'doomsday-extinction-stampede' ||
    moveId === 'bane-venom-lariat' ||
    moveId === 'ww-aegis-charge' ||
    moveId === 'thor-mighty-smash' ||
    moveId === 'venom-venom-fang' ||
    moveId === 'shazam-atlas-torpedo' ||
    moveId === 'black-adam-kahndaq-dive'
  ) {
    f.superArmorHitsLeft = 1;
    f.vxU = f.facing * 0.044;
  } else if (
    moveId &&
    (moveId.includes('barrage') ||
      moveId.includes('drill') ||
      moveId.includes('sabre-cross') ||
      moveId.includes('trident-rush') ||
      moveId.includes('web-swing') ||
      moveId.includes('phase') ||
      moveId.includes('dive') ||
      moveId.includes('slam') ||
      moveId.includes('leap') ||
      moveId.includes('lightning-attack') ||
      moveId.includes('sword-spin') ||
      moveId.includes('escrima-fury') ||
      moveId.includes('astral-shift') ||
      moveId.includes('tah-teleport'))
  ) {
    f.vxU = f.facing * 0.038;
  } else if (nextState === 'heavy_attack' || nextState === 'launcher') {
    f.vxU = f.facing * 0.014;
  } else if (nextState === 'dash') {
    f.vxU = f.facing * 0.052;
    match.audioQueue.push({ type: 'dash' });
  } else if (nextState === 'backdash') {
    f.vxU = -f.facing * 0.044;
    f.vyU = 0.024;
    match.audioQueue.push({ type: 'dash' });
  }
}

function trigger2v2TagSwap(
  match: CombatMatchState,
  f: CombatFighterRuntime,
): boolean {
  const p = f.partner;
  if (!p || p.hp <= 0 || p.activeOnStage || p.cooldownFrames > 0) {
    return false;
  }

  const oldFighterId = f.fighterId;
  const oldHp = f.hp;
  const oldRedHp = f.redHp;

  f.fighterId = p.fighterId;
  f.hp = p.hp;
  f.redHp = p.redHp;
  f.stateId = 'dash';
  f.frameCursor = 0;
  f.vxU = f.facing * 0.056;
  f.yU = 0.14;
  f.vyU = -0.01;
  f.stunRemaining = 0;
  f.cancelTier = 0;

  p.fighterId = oldFighterId;
  p.hp = oldHp;
  p.redHp = oldRedHp;
  p.cooldownFrames = 150;
  p.activeOnStage = false;

  match.splats.push({
    id: match.nextEntityId++,
    word: 'TAG IN!!',
    xU: f.xU,
    yU: 0.65,
    fillHex: '#3EFF8F',
    textHex: '#090B10',
    ageFrames: 0,
    maxFrames: 36,
  });
  match.audioQueue.push({ type: 'announcer', cue: 'assist' });
  return true;
}

function trigger2v2AssistCall(
  match: CombatMatchState,
  f: CombatFighterRuntime,
): boolean {
  const p = f.partner;
  if (!p || p.hp <= 0 || p.activeOnStage || p.cooldownFrames > 0) {
    return false;
  }
  const assistFd = getFighterStateFrameData(p.fighterId, 'special_1');
  p.activeOnStage = true;
  p.facing = f.facing;
  p.xU = clamp(f.xU - f.facing * 0.34, -ARENA_HALF_WIDTH_U, ARENA_HALF_WIDTH_U);
  p.yU = 0;
  p.frameCursor = 0;
  p.totalFrames = assistFd.totalFrames;
  p.hasFired = false;
  p.cooldownFrames = p.maxCooldownFrames;

  match.splats.push({
    id: match.nextEntityId++,
    word: 'ASSIST!!',
    xU: p.xU,
    yU: 0.72,
    fillHex: '#63F5FF',
    textHex: '#090B10',
    ageFrames: 0,
    maxFrames: 34,
  });
  match.audioQueue.push({ type: 'announcer', cue: 'assist' });
  return true;
}

// ============================================================================
// 3-TIER AI CONTROLLER (CASUAL / HERO / DOOMSDAY) & TRAINING DUMMY
// ============================================================================

export function computeAiOrDummyInput(
  match: CombatMatchState,
  side: 'p1' | 'p2',
): PlayerInputSnapshot {
  const me = side === 'p1' ? match.p1 : match.p2;
  const foe = side === 'p1' ? match.p2 : match.p1;

  // Training Dummy Behaviors when in Training Mode for P2
  if (match.config.mode === 'training' && side === 'p2') {
    const dm = match.config.trainingOptions?.dummyMode ?? 'stand';
    if (dm === 'stand') return { ...EMPTY_INPUT };
    if (dm === 'crouch') return { ...EMPTY_INPUT, down: true };
    if (dm === 'jump') {
      return { ...EMPTY_INPUT, up: me.yU <= 0.001 };
    }
    if (dm === 'auto-block') {
      const holdBack = me.facing === 1 ? { left: true } : { right: true };
      return {
        ...EMPTY_INPUT,
        ...holdBack,
        down: foe.isLowAttack,
        guard: true,
      };
    }
    // 'cpu-spar' falls through to Hero AI!
  }

  const tier: AiDifficultyTier =
    match.config.mode === 'training' ? 'hero' : match.config.aiDifficulty;

  const dist = Math.abs(foe.xU - me.xU);
  const forwardDir =
    foe.xU >= me.xU ? { right: true, left: false } : { left: true, right: false };
  const backDir =
    foe.xU >= me.xU ? { left: true, right: false } : { right: true, left: false };

  const foeFd = getFighterStateFrameData(foe.fighterId, foe.stateId);
  const incomingProjectile = match.projectiles.some(
    (pr) =>
      pr.ownerSide !== side &&
      !pr.hasHit &&
      Math.abs(pr.xU - me.xU) < 0.85,
  );
  const foeThreatening =
    (foeFd.isAttack && dist < 0.85) || incomingProjectile;

  // Deterministic pseudo-hash from tickCount so AI feels organic yet 100% reproducible
  const cadence = tier === 'doomsday' ? 6 : tier === 'hero' ? 14 : 28;
  const phaseBucket = Math.floor((match.tickCount + (side === 'p1' ? 7 : 0)) / cadence);
  const roll = ((phaseBucket * 73 + Math.round(dist * 100)) % 100) / 100;
  const onDecisionFrame = (match.tickCount + (side === 'p1' ? 3 : 0)) % cadence === 0;
  const canUseSuper =
    me.meter >= 300 && me.superUsesLeft > 0 && me.superCooldownFrames <= 0;
  const canUseSpecial = me.aiSpecialCooldownFrames <= 0;

  // 1. Defensive Guard Reaction
  const blockChance =
    tier === 'doomsday' ? 0.62 : tier === 'hero' ? 0.4 : 0.18;
  if (foeThreatening && roll < blockChance) {
    const crouchGuard =
      tier === 'doomsday'
        ? foe.isLowAttack && !foe.isOverheadAttack
        : roll < 0.3;
    return {
      ...EMPTY_INPUT,
      ...backDir,
      down: crouchGuard,
      guard: tier === 'doomsday',
    };
  }

  // 2. Magic-Series Attack Cancels when mid-combo!
  if (me.canCancel && onDecisionFrame) {
    if (
      tier === 'doomsday' &&
      canUseSuper &&
      me.cancelTier >= 3 &&
      foe.hp <= 48
    ) {
      return { ...EMPTY_INPUT, super: true };
    }
    if (me.cancelTier === 1 && tier !== 'casual') {
      return { ...EMPTY_INPUT, heavy: true };
    }
    if (me.cancelTier === 2 && tier === 'doomsday' && dist < 0.58) {
      return { ...EMPTY_INPUT, launcher: true };
    }
    if (
      canUseSpecial &&
      (me.cancelTier === 2 || me.cancelTier === 3) &&
      (tier === 'hero' || tier === 'doomsday')
    ) {
      return { ...EMPTY_INPUT, ...forwardDir, special: true };
    }
  }

  if (!onDecisionFrame) {
    // Hold movement smoothly between decision ticks
    if (dist > 0.56 && roll > 0.25) {
      return { ...EMPTY_INPUT, ...forwardDir };
    }
    return { ...EMPTY_INPUT };
  }

  // 3. Level-3 Super Punish when 3 stocks & charge available (strictly capped!)
  if (
    canUseSuper &&
    foe.hp <= 65 &&
    ((tier === 'doomsday' && foeFd.isAttack && dist < 1.05 && roll < 0.42) ||
      (tier === 'hero' && roll < 0.18 && dist < 0.9))
  ) {
    return { ...EMPTY_INPUT, super: true };
  }

  // 4. Anti-Air 2H Launcher vs Jumping Opponent!
  if (
    foe.yU > 0.16 &&
    dist < 0.58 &&
    (tier === 'hero' || tier === 'doomsday')
  ) {
    return { ...EMPTY_INPUT, launcher: true };
  }

  // 5. 2v2 Tag Assist Call or Low-HP Emergency Tag Swap
  if (match.config.teamSize === '2v2' && me.partner) {
    if (
      me.hp < 28 &&
      me.partner.hp > 55 &&
      me.partner.cooldownFrames === 0 &&
      tier !== 'casual'
    ) {
      return { ...EMPTY_INPUT, down: true, assistOrTag: true, tagSwap: true };
    }
    if (
      me.partner.cooldownFrames === 0 &&
      dist > 0.5 &&
      roll < (tier === 'doomsday' ? 0.42 : 0.22)
    ) {
      return { ...EMPTY_INPUT, assistOrTag: true };
    }
  }

  // 6. Mid / Far Range Zoning & Gap Closing
  if (dist > 0.78) {
    const mySpecFd = getFighterStateFrameData(me.fighterId, 'special_1');
    if (
      canUseSpecial &&
      mySpecFd.projectile &&
      roll < (tier === 'casual' ? 0.26 : 0.46)
    ) {
      return { ...EMPTY_INPUT, ...forwardDir, special: true };
    }
    if (tier === 'doomsday' && roll > 0.74) {
      // Aggressive dash-in or jump-in
      return { ...EMPTY_INPUT, ...forwardDir, up: roll > 0.88 };
    }
    return { ...EMPTY_INPUT, ...forwardDir };
  }

  // 7. Close-Quarters Footsies & High/Low Mixups
  if (roll < 0.42) {
    return {
      ...EMPTY_INPUT,
      down: tier === 'doomsday' && roll < 0.18,
      light: true,
    };
  }
  if (roll < 0.72) {
    return { ...EMPTY_INPUT, heavy: true };
  }
  if (roll < 0.86 && tier !== 'casual') {
    return { ...EMPTY_INPUT, launcher: true };
  }
  if (canUseSpecial) {
    const useSpec3 =
      me.special3UsesLeft > 0 && tier !== 'casual' && roll > 0.94;
    return {
      ...EMPTY_INPUT,
      ...(useSpec3 ? { down: true } : forwardDir),
      special: true,
    };
  }
  return { ...EMPTY_INPUT, light: true };
}

// ============================================================================
// FIXED-TIMESTEP 60 HZ COMBAT SIMULATION TICK
// ============================================================================

function spawnProjectileFromFighter(
  match: CombatMatchState,
  attacker: CombatFighterRuntime,
  fighterId: string,
  stateId: FighterStateId,
  originXU: number,
  originYU: number,
): void {
  const fd = getFighterStateFrameData(fighterId, stateId);
  const spec = fd.projectile;
  if (!spec) return;

  const anchorHeightU =
    spec.anchor === 'forehead-gem'
      ? 0.81
      : spec.anchor === 'visor-eyes'
        ? 0.76
        : spec.anchor === 'mouth'
          ? 0.71
          : spec.anchor === 'self-body'
            ? 0.46
            : 0.58;

  match.projectiles.push({
    id: match.nextEntityId++,
    ownerSide: attacker.side,
    fighterId,
    kind: spec.kind,
    anchor: spec.anchor,
    followAnchor: spec.followAnchor,
    xU: originXU + attacker.facing * (0.16 + spec.originX),
    yU: originYU + anchorHeightU - spec.originY,
    vxU: (spec.speedU / 60) * attacker.facing,
    facing: attacker.facing,
    widthU: spec.widthU,
    heightU: spec.heightU,
    ageFrames: 0,
    maxFrames: spec.durationFrames,
    primaryHex: spec.primaryHex,
    secondaryHex: spec.secondaryHex,
    damage: fd.damage,
    chipDamage: fd.chipDamage,
    hitstopFrames: fd.hitstopFrames,
    hitstunFrames: fd.hitstunFrames,
    blockstunFrames: fd.blockstunFrames,
    knockbackU: fd.knockbackU,
    launchVelocityU: fd.launchVelocityU,
    causesKnockdown: fd.causesKnockdown,
    shakeIntensityPx: fd.shakeIntensityPx,
    onomatopoeia: fd.onomatopoeia,
    hasHit: false,
  });

  match.audioQueue.push({
    type: 'projectile',
    kind: classifyProjectileSound(spec.kind),
  });
}

function emitHitSparks(
  match: CombatMatchState,
  xU: number,
  yU: number,
  primaryHex: string,
  secondaryHex: string,
  isBlock: boolean,
  count: number,
): void {
  // Store spark coordinates in normalized world space (xU*1000, yU*1000) or we convert directly in renderer!
  // Here x and y store world u-coordinates directly; renderer maps (x, y) -> screen px!
  match.sparks.push({
    id: match.nextEntityId++,
    x: xU,
    y: yU,
    vx: 0,
    vy: 0,
    size: 0.14,
    color: primaryHex,
    secondaryColor: secondaryHex,
    ageFrames: 0,
    maxFrames: 13,
    isBlock,
    isRing: true,
  });

  for (let i = 0; i < count; i += 1) {
    const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.23;
    const spd = 0.018 + (i % 4) * 0.009;
    match.sparks.push({
      id: match.nextEntityId++,
      x: xU,
      y: yU,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: 0.036 + (i % 3) * 0.012,
      color: i % 2 === 0 ? primaryHex : secondaryHex,
      secondaryColor: secondaryHex,
      ageFrames: 0,
      maxFrames: 14 + (i % 5),
      isBlock,
    });
  }
}

function applyStrikeExchange(
  match: CombatMatchState,
  attacker: CombatFighterRuntime,
  defender: CombatFighterRuntime,
  defenderInput: PlayerInputSnapshot,
  strike: {
    damage: number;
    chipDamage: number;
    hitstopFrames: number;
    hitstunFrames: number;
    blockstunFrames: number;
    knockbackU: number;
    launchVelocityU: number;
    causesKnockdown: boolean;
    shakeIntensityPx: number;
    onomatopoeia: string;
    hitHeight: HitHeightKind;
    meterGainHit: number;
    meterGainBlock: number;
  },
  impactXU: number,
  impactYU: number,
): void {
  const attackerSpec: FighterSpec =
    ROSTER_BY_ID[attacker.fighterId] ?? ROSTER[0]!;

  // Determine whether defender successfully blocks!
  const holdingBack =
    defender.facing === 1 ? defenderInput.left : defenderInput.right;
  const wantsBlock = Boolean(holdingBack || defenderInput.guard);
  const canGuardNow =
    defender.yU <= 0.02 &&
    (defender.stateId === 'idle' ||
      defender.stateId === 'walk_back' ||
      defender.stateId === 'walk_forward' ||
      defender.stateId === 'block');

  let blocked = false;
  if (wantsBlock && canGuardNow) {
    if (defenderInput.guard) {
      blocked = true;
    } else if (strike.hitHeight === 'low') {
      blocked = defenderInput.down; // Low attacks require crouch-block!
    } else if (strike.hitHeight === 'overhead') {
      blocked = !defenderInput.down; // Overheads beat crouch-block!
    } else {
      blocked = true;
    }
  }

  attacker.canCancel = true;
  match.hitstopFrames = Math.max(
    match.hitstopFrames,
    blocked ? Math.max(4, Math.round(strike.hitstopFrames * 0.65)) : strike.hitstopFrames,
  );
  match.shakePx = Math.max(
    match.shakePx,
    blocked ? strike.shakeIntensityPx * 0.45 : strike.shakeIntensityPx,
  );

  if (blocked) {
    const chipHp = (strike.chipDamage / 4200) * 100;
    const minBlockedHp =
      strike.damage >= 2500 && match.config.mode !== 'training' ? 0 : 1;
    defender.hp = Math.max(minBlockedHp, defender.hp - chipHp);
    defender.redHoldFrames = 32;
    defender.stateId = 'block';
    defender.frameCursor = 0;
    defender.stunRemaining = strike.blockstunFrames;
    defender.vxU = -defender.facing * strike.knockbackU * 0.075;
    attacker.meter = Math.min(300, attacker.meter + strike.meterGainBlock);
    defender.meter = Math.min(300, defender.meter + 8);
    attacker.lastMoveAdvantage =
      strike.blockstunFrames -
      Math.max(
        1,
        getFighterStateFrameData(attacker.fighterId, attacker.stateId)
          .totalFrames - Math.floor(attacker.frameCursor),
      );

    emitHitSparks(match, impactXU, impactYU, '#63F5FF', '#FFFFFF', true, 8);
    match.splats.push({
      id: match.nextEntityId++,
      word: 'GUARD!',
      xU: impactXU,
      yU: impactYU + 0.14,
      fillHex: '#63F5FF',
      textHex: '#FFFFFF',
      ageFrames: 0,
      maxFrames: 28,
    });
    match.audioQueue.push({ type: 'block' });
    return;
  }

  // 1-Hit Super Armor Absorption (Hulk Gamma Charge, Doomsday Extinction Stampede, Bane Venom Lariat, Wonder Woman Aegis Charge)
  const defFd = getFighterStateFrameData(defender.fighterId, defender.stateId);
  const inArmorWindow =
    defender.superArmorHitsLeft > 0 &&
    defFd.isAttack &&
    defender.frameCursor < defFd.startupFrames + defFd.activeFrames &&
    strike.damage < 2500;
  if (inArmorWindow) {
    defender.superArmorHitsLeft = 0;
    const armorHpLoss = ((strike.damage * 0.45) / 4200) * 100;
    defender.hp = Math.max(1, defender.hp - armorHpLoss);
    defender.redHoldFrames = 44;
    attacker.meter = Math.min(300, attacker.meter + 12);
    defender.meter = Math.min(300, defender.meter + 16);
    emitHitSparks(match, impactXU, impactYU, '#FFD43B', '#FFFFFF', true, 10);
    match.splats.push({
      id: match.nextEntityId++,
      word: 'ARMOR!!',
      xU: impactXU,
      yU: impactYU + 0.16,
      fillHex: '#FFD43B',
      textHex: '#090B10',
      ageFrames: 0,
      maxFrames: 30,
    });
    match.audioQueue.push({ type: 'block' });
    return;
  }

  // Unblocked Hit! Apply combo proration, Super balance scale (~38-44% HP instead of 1-shot 100%) & red recoverable life trail
  defender.comboCountTaken += 1;
  const proration = Math.max(0.35, 1 - (defender.comboCountTaken - 1) * 0.08);
  const bossMult =
    match.config.isBossMatch && attacker.side === 'p2' ? 1.08 : 1.0;
  const superBalanceMult = strike.damage >= 2500 ? 0.42 : 1.0;
  const scaledDmg = Math.round(
    strike.damage * superBalanceMult * proration * bossMult,
  );
  const hpLoss = (scaledDmg / 4200) * 100;

  const prevHp = defender.hp;
  defender.hp = Math.max(0, defender.hp - hpLoss);
  // 42% of lost health lingers as recoverable Red Life trail!
  defender.redHp = Math.max(
    defender.hp,
    Math.min(100, defender.redHp - hpLoss * 0.58 + (prevHp - defender.hp) * 0.42),
  );
  defender.redHoldFrames = 52;

  attacker.meter = Math.min(300, attacker.meter + strike.meterGainHit);
  defender.meter = Math.min(300, defender.meter + 14);

  // Update active combo counter popup
  const prevCombo =
    match.activeCombo &&
    match.activeCombo.attackerSide === attacker.side &&
    defender.comboCountTaken > 1
      ? match.activeCombo
      : null;
  const hits = prevCombo ? prevCombo.hits + 1 : Math.max(1, defender.comboCountTaken);
  const totalDamage = (prevCombo ? prevCombo.damage : 0) + scaledDmg;
  const callout =
    hits >= 12
      ? 'DOOMSDAY!!'
      : hits >= 7
        ? 'HYPER COMBO!'
        : hits >= 4
          ? 'MARVELOUS!'
          : 'SUPER!';
  match.activeCombo = {
    attackerSide: attacker.side,
    hits,
    damage: totalDamage,
    callout,
    lingerFrames: 75,
  };

  // Corner pushback transfer if defender is already pinned against arena wall!
  const atWall = Math.abs(defender.xU) >= ARENA_HALF_WIDTH_U - 0.06;
  if (atWall && Math.abs(attacker.xU - defender.xU) < 0.55) {
    attacker.vxU = -attacker.facing * strike.knockbackU * 0.075;
  } else {
    defender.vxU = attacker.facing * strike.knockbackU * 0.095;
  }

  // Launch, Knockdown, Air Juggle, or Standing Hitstun
  if (strike.launchVelocityU > 0.1) {
    defender.stateId = 'fall';
    defender.frameCursor = 0;
    const juggleDecay = Math.max(0.55, 1 - defender.comboCountTaken * 0.06);
    defender.vyU = strike.launchVelocityU * 0.074 * juggleDecay;
    defender.yU = Math.max(0.05, defender.yU);
    defender.stunRemaining = strike.hitstunFrames + 14;
  } else if (defender.yU > 0.04) {
    // Airborne juggle pop!
    defender.stateId = 'fall';
    defender.vyU = Math.max(0.028, 0.042 - defender.comboCountTaken * 0.003);
    defender.stunRemaining = Math.max(12, strike.hitstunFrames);
  } else if (strike.causesKnockdown) {
    defender.stateId = 'knockdown';
    defender.frameCursor = 0;
    defender.stunRemaining = 42;
  } else {
    defender.stateId = 'hitstun';
    defender.frameCursor = 0;
    defender.stunRemaining = Math.max(
      10,
      strike.hitstunFrames - Math.floor(defender.comboCountTaken * 0.8),
    );
  }

  const severity: 'light' | 'heavy' | 'super' =
    strike.damage >= 2500
      ? 'super'
      : strike.damage >= 800
        ? 'heavy'
        : 'light';

  emitHitSparks(
    match,
    impactXU,
    impactYU,
    attackerSpec.palette[3].hex,
    attackerSpec.palette[2].hex,
    false,
    severity === 'super' ? 18 : severity === 'heavy' ? 13 : 8,
  );

  match.splats.push({
    id: match.nextEntityId++,
    word: strike.onomatopoeia || 'KRAAK!',
    xU: impactXU,
    yU: impactYU + 0.16,
    fillHex: severity === 'super' ? '#FF5417' : '#FFD43B',
    textHex: severity === 'super' ? '#FFF8CC' : '#D91C24',
    ageFrames: 0,
    maxFrames: 34,
  });

  match.audioQueue.push({ type: 'hit', severity });
}

function stepSingleFighter(
  match: CombatMatchState,
  f: CombatFighterRuntime,
  foe: CombatFighterRuntime,
  input: PlayerInputSnapshot,
): void {
  const spec = ROSTER_BY_ID[f.fighterId] ?? ROSTER[0]!;
  const prev = f.prevInput;

  const justLight = input.light && !prev.light;
  const justHeavy = input.heavy && !prev.heavy;
  const justLauncher = input.launcher && !prev.launcher;
  const justSpecial = input.special && !prev.special;
  const justSpec2 = Boolean(input.special2 && !prev.special2);
  const justSpec3 = Boolean(input.special3 && !prev.special3);
  const justSuper = input.super && !prev.super;
  const justAssist = input.assistOrTag && !prev.assistOrTag;
  const justTag = Boolean(input.tagSwap && !prev.tagSwap);

  const forwardHeld = f.facing === 1 ? input.right : input.left;
  const backHeld = f.facing === 1 ? input.left : input.right;
  const justForward =
    f.facing === 1
      ? input.right && !prev.right
      : input.left && !prev.left;
  const justBack =
    f.facing === 1
      ? input.left && !prev.left
      : input.right && !prev.right;

  if (f.superCooldownFrames > 0) {
    f.superCooldownFrames -= 1;
  }
  if (f.aiSpecialCooldownFrames > 0) {
    f.aiSpecialCooldownFrames -= 1;
  }

  // Training Mode infinite meter & auto-refill HP (never feed Sparring CPU infinite meter!)
  if (match.config.mode === 'training') {
    const isSparringCpu =
      f.side === 'p2' &&
      match.config.trainingOptions?.dummyMode === 'cpu-spar';
    if (match.config.trainingOptions?.infiniteMeter && !isSparringCpu) {
      f.meter = 300;
    }
    if (
      match.config.trainingOptions?.autoRefillHp &&
      !isSparringCpu &&
      f.stunRemaining <= 0 &&
      f.yU <= 0.01 &&
      f.hp < 100
    ) {
      f.hp = Math.min(100, f.hp + 1.5);
      f.redHp = Math.max(f.hp, f.redHp);
    }
  }

  // Recoverable Red-Life Decay / Bench Partner Healing!
  if (f.redHoldFrames > 0) {
    f.redHoldFrames -= 1;
  } else if (f.redHp > f.hp) {
    f.redHp = Math.max(f.hp, f.redHp - 0.35);
  }
  if (f.partner) {
    if (f.partner.cooldownFrames > 0) {
      f.partner.cooldownFrames -= 1;
    }
    // Resting 2v2 bench partner regenerates recoverable Red Health!
    if (!f.partner.activeOnStage && f.partner.hp > 0 && f.partner.hp < f.partner.redHp) {
      f.partner.hp = Math.min(f.partner.redHp, f.partner.hp + 0.06);
    }
  }

  // Step active 2v2 Assist Striker on stage!
  if (f.partner && f.partner.activeOnStage) {
    f.partner.frameCursor += 1;
    const assistFd = getFighterStateFrameData(f.partner.fighterId, 'special_1');
    if (!f.partner.hasFired && f.partner.frameCursor >= assistFd.startupFrames) {
      f.partner.hasFired = true;
      if (assistFd.projectile) {
        spawnProjectileFromFighter(
          match,
          { ...f, facing: f.partner.facing },
          f.partner.fighterId,
          'special_1',
          f.partner.xU,
          f.partner.yU,
        );
      } else if (Math.abs(foe.xU - f.partner.xU) < 0.72) {
        applyStrikeExchange(
          match,
          f,
          foe,
          foe.prevInput,
          {
            damage: Math.round(assistFd.damage * 0.75),
            chipDamage: assistFd.chipDamage,
            hitstopFrames: 8,
            hitstunFrames: 18,
            blockstunFrames: 14,
            knockbackU: 0.28,
            launchVelocityU: assistFd.launchVelocityU,
            causesKnockdown: false,
            shakeIntensityPx: 6,
            onomatopoeia: 'ASSIST!',
            hitHeight: 'mid',
            meterGainHit: 22,
            meterGainBlock: 10,
          },
          (f.partner.xU + foe.xU) * 0.5,
          0.52,
        );
      }
    }
    if (f.partner.frameCursor >= f.partner.totalFrames) {
      f.partner.activeOnStage = false;
    }
  }

  const controllable =
    match.phase === 'fight' && isNeutralControllable(f);

  // 2v2 Assist / Tag Swap trigger
  if (match.phase === 'fight' && match.config.teamSize === '2v2') {
    if (
      (justTag || (justAssist && input.down)) &&
      controllable &&
      f.yU <= 0.01
    ) {
      if (trigger2v2TagSwap(match, f)) {
        f.prevInput = { ...input };
        return;
      }
    } else if (justAssist) {
      trigger2v2AssistCall(match, f);
    }
  }

  // Level-3 Super Activation (Capped per match so neither player nor PC can spam it endlessly!)
  if (
    match.phase === 'fight' &&
    justSuper &&
    f.meter >= 300 &&
    (controllable || (f.canCancel && f.cancelTier <= 4))
  ) {
    if (f.superUsesLeft > 0 && f.superCooldownFrames <= 0) {
      f.superUsesLeft -= 1;
      f.superCooldownFrames = 540;
      const keepInfinite =
        match.config.mode === 'training' &&
        match.config.trainingOptions?.infiniteMeter &&
        f.side === 'p1' &&
        match.config.trainingOptions?.dummyMode !== 'cpu-spar';
      f.meter = keepInfinite ? 300 : 0;
      startFighterMove(match, f, 'super_lv3', 5);
      match.phase = 'super-freeze';
      match.superCutIn = {
        side: f.side,
        fighterId: f.fighterId,
        superName: spec.moveset.superMove.name,
        framesLeft: 50,
      };
      match.audioQueue.push({ type: 'announcer', cue: 'super' });
      f.prevInput = { ...input };
      return;
    }
    if (f.superUsesLeft <= 0) {
      match.splats.push({
        id: match.nextEntityId++,
        word: 'LV.3 EMPTY!',
        xU: f.xU,
        yU: 0.82,
        fillHex: '#36415E',
        textHex: '#FFD43B',
        ageFrames: 0,
        maxFrames: 26,
      });
    }
  }

  // Attack Input & Magic-Series Gatling Cancel Chain (L -> H -> 2H -> Special)
  const canStartAttack = (desiredTier: number) =>
    match.phase === 'fight' &&
    (controllable || (f.canCancel && desiredTier > f.cancelTier));

  let triggeredAttack = false;
  if (
    (justSpecial || justSpec2 || justSpec3) &&
    canStartAttack(4)
  ) {
    let chosenSpec: FighterStateId = 'special_1';
    const wantsSpec3 = Boolean(
      justSpec3 || (justSpecial && (input.down || f.yU > 0.08)),
    );
    if (wantsSpec3) {
      if (f.special3UsesLeft > 0) {
        f.special3UsesLeft -= 1;
        chosenSpec = 'special_3';
      } else {
        match.splats.push({
          id: match.nextEntityId++,
          word: 'S3 EMPTY!',
          xU: f.xU,
          yU: 0.78,
          fillHex: '#36415E',
          textHex: '#FFD43B',
          ageFrames: 0,
          maxFrames: 24,
        });
        chosenSpec = 'special_1';
      }
    } else if (justSpec2 || (justSpecial && backHeld)) {
      chosenSpec = 'special_2';
    }
    const specMove =
      chosenSpec === 'special_1'
        ? spec.moveset.specials[0]
        : chosenSpec === 'special_2'
          ? spec.moveset.specials[1]
          : spec.moveset.specials[2];
    const isDiveOverhead =
      specMove.id.includes('dive') ||
      specMove.id.includes('hammer') ||
      specMove.id.includes('slam');
    startFighterMove(match, f, chosenSpec, 4, {
      isOverhead: isDiveOverhead,
    });
    const tier: AiDifficultyTier =
      match.config.mode === 'training' ? 'hero' : match.config.aiDifficulty;
    f.aiSpecialCooldownFrames =
      tier === 'doomsday' ? 82 : tier === 'hero' ? 130 : 180;
    f.meter = Math.min(300, f.meter + 8);
    triggeredAttack = true;
  } else if (justLauncher && canStartAttack(3)) {
    startFighterMove(match, f, 'launcher', 3);
    triggeredAttack = true;
  } else if (justHeavy && canStartAttack(2)) {
    startFighterMove(match, f, 'heavy_attack', 2, {
      isOverhead: f.yU > 0.06,
    });
    triggeredAttack = true;
  } else if (justLight && canStartAttack(1)) {
    startFighterMove(match, f, 'light_attack', 1, {
      isLow: input.down && f.yU <= 0.01,
      isOverhead: f.yU > 0.06,
    });
    triggeredAttack = true;
  }

  // Movement, Jumping, Double-Tap Dash/Backdash & Blocking when controllable
  if (!triggeredAttack && controllable) {
    if (f.yU <= 0.001) {
      // Auto-face opponent when grounded & controllable
      f.facing = foe.xU >= f.xU ? 1 : -1;

      // Double-tap Dash / Backdash detection
      if (justForward && match.tickCount - f.lastForwardTapTick <= 15) {
        f.lastForwardTapTick = -999;
        startFighterMove(match, f, 'dash', 0);
      } else if (justBack && match.tickCount - f.lastBackTapTick <= 15) {
        f.lastBackTapTick = -999;
        startFighterMove(match, f, 'backdash', 0);
      } else {
        if (justForward) f.lastForwardTapTick = match.tickCount;
        if (justBack) f.lastBackTapTick = match.tickCount;

        if (input.up) {
          // Jump takeoff!
          const moveSpeed = 0.024 + spec.stats.speed * 0.0012;
          f.vyU = JUMP_VEL_U;
          f.yU = 0.01;
          f.vxU = forwardHeld
            ? f.facing * moveSpeed * 1.15
            : backHeld
              ? -f.facing * moveSpeed * 0.95
              : 0;
          f.stateId = 'jump';
          f.frameCursor = 0;
          f.crouching = false;
          match.audioQueue.push({ type: 'jump' });
        } else {
          const foeFd = getFighterStateFrameData(foe.fighterId, foe.stateId);
          const projNear = match.projectiles.some(
            (pr) =>
              pr.ownerSide !== f.side &&
              !pr.hasHit &&
              Math.abs(pr.xU - f.xU) < 0.9,
          );
          const guardTriggered =
            Boolean(input.guard) ||
            (backHeld && ((foeFd.isAttack && Math.abs(foe.xU - f.xU) < 0.95) || projNear));

          if (guardTriggered) {
            f.stateId = 'block';
            f.crouching = input.down;
            f.vxU = 0;
          } else if (input.down) {
            f.stateId = 'idle';
            f.crouching = true;
            f.vxU = 0;
          } else if (forwardHeld) {
            const walkSpd = 0.02 + spec.stats.speed * 0.0013;
            f.stateId = 'walk_forward';
            f.crouching = false;
            f.vxU = f.facing * walkSpd;
          } else if (backHeld) {
            const walkBackSpd = (0.02 + spec.stats.speed * 0.0013) * 0.82;
            f.stateId = 'walk_back';
            f.crouching = false;
            f.vxU = -f.facing * walkBackSpd;
          } else {
            f.stateId = 'idle';
            f.crouching = false;
            f.vxU *= 0.65;
          }
        }
      }
    } else {
      // Mid-air drift control
      const airDrift = 0.0018;
      if (forwardHeld) f.vxU = clamp(f.vxU + f.facing * airDrift, -0.045, 0.045);
      if (backHeld) f.vxU = clamp(f.vxU - f.facing * airDrift, -0.045, 0.045);
    }
  }

  // Physics Integration (Horizontal Velocity, Friction, Gravity & Floor Landing)
  f.xU += f.vxU;
  if (f.yU <= 0.001 && f.stateId !== 'walk_forward' && f.stateId !== 'walk_back') {
    f.vxU *= f.stateId === 'dash' || f.stateId === 'backdash' ? 0.91 : 0.78;
    if (Math.abs(f.vxU) < 0.0008) f.vxU = 0;
  }

  if (f.yU > 0 || f.vyU > 0) {
    f.yU += f.vyU;
    f.vyU -= GRAVITY_U;
    if (f.vyU < 0 && f.stateId === 'jump') {
      f.stateId = 'fall';
      f.frameCursor = 0;
    }
    if (f.yU <= 0) {
      f.yU = 0;
      f.vyU = 0;
      if (f.stunRemaining > 0) {
        // Hard knockdown landing after air juggle!
        f.stateId = 'knockdown';
        f.frameCursor = 9;
        f.stunRemaining = 26;
      } else {
        f.stateId = 'idle';
        f.frameCursor = 0;
        f.cancelTier = 0;
        f.canCancel = false;
        f.isOverheadAttack = false;
        f.facing = foe.xU >= f.xU ? 1 : -1;
      }
    }
  }

  f.xU = clamp(f.xU, -ARENA_HALF_WIDTH_U, ARENA_HALF_WIDTH_U);

  // Advance Animation Frame Cursor & Stun Timers
  const fd = getFighterStateFrameData(f.fighterId, f.stateId);
  f.frameCursor += 1;

  // Spawn projectile on exact active spawnFrame!
  if (
    fd.projectile &&
    !f.projectileSpawnedThisMove &&
    Math.floor(f.frameCursor) >= fd.projectile.spawnFrame
  ) {
    f.projectileSpawnedThisMove = true;
    spawnProjectileFromFighter(
      match,
      f,
      f.fighterId,
      f.stateId,
      f.xU,
      f.yU,
    );
  }

  if (f.stunRemaining > 0) {
    f.stunRemaining -= 1;
    if (f.stunRemaining === 0 && f.yU <= 0.001) {
      f.stateId = 'idle';
      f.frameCursor = 0;
      f.comboCountTaken = 0;
      f.facing = foe.xU >= f.xU ? 1 : -1;
    }
  } else if (fd.looping) {
    f.frameCursor = f.frameCursor % Math.max(1, fd.totalFrames);
  } else if (f.frameCursor >= fd.totalFrames) {
    f.stateId = f.yU > 0.01 ? 'fall' : 'idle';
    f.frameCursor = 0;
    f.cancelTier = 0;
    f.canCancel = false;
    f.isLowAttack = false;
    f.isOverheadAttack = false;
    f.superArmorHitsLeft = 0;
  }

  // Update Cape Spring
  const pose = sampleFighterAnimation(spec, f.stateId, Math.floor(f.frameCursor));
  f.spring = stepCapeSpring(
    f.spring,
    f.xU * f.facing + pose.rootOffsetX_U,
    f.yU + pose.rootOffsetY_U,
    pose.capeBillowX_U,
    pose.capeLiftY_U,
    1 / 60,
  );

  f.prevInput = { ...input };
}

function getWorldBoxesForFighter(f: CombatFighterRuntime): {
  invulnerable: boolean;
  pushbox: ScreenBox;
  hurtboxes: ScreenBox[];
  hitboxes: ScreenBox[];
} {
  const evalB = evaluateFrameBoxes(
    f.fighterId,
    f.stateId,
    Math.floor(f.frameCursor),
    f.yU,
  );

  // Lower head/torso hurtbox profile when crouching!
  const crouchShift = f.crouching && f.yU <= 0.01 ? 0.2 : 0;
  const adjustedHurt = evalB.hurtboxes.map((hb) =>
    hb.id === 'hurt-head' || hb.id === 'hurt-torso'
      ? { ...hb, y: hb.y + crouchShift, h: Math.max(0.12, hb.h - crouchShift * 0.45) }
      : hb,
  );

  // Project into world u-space with unitPx = 1, groundY = 0 (so y < 0 is above floor)
  return {
    invulnerable: evalB.invulnerable,
    pushbox: projectNormalizedBox(evalB.pushbox, f.xU, 0, 1, f.facing),
    hurtboxes: adjustedHurt.map((b) =>
      projectNormalizedBox(b, f.xU, 0, 1, f.facing),
    ),
    hitboxes: evalB.hitboxes.map((b) =>
      projectNormalizedBox(b, f.xU, 0, 1, f.facing),
    ),
  };
}

function getProjectileWorldBox(pr: CombatProjectile): ScreenBox {
  const centered = pr.kind === 'fire-vortex' || pr.kind === 'nova-burst';
  const x = centered
    ? pr.xU - pr.widthU * 0.45
    : pr.facing === 1
      ? pr.xU
      : pr.xU - pr.widthU;
  const y = -(pr.yU + pr.heightU * 0.5);
  return {
    id: `proj-${pr.id}`,
    kind: 'hit',
    label: 'PROJ',
    x,
    y,
    width: pr.widthU,
    height: pr.heightU,
  };
}

function handleKoCheck(match: CombatMatchState): void {
  if (match.config.mode === 'training') {
    if (match.p1.hp <= 0) match.p1.hp = 100;
    if (match.p2.hp <= 0) match.p2.hp = 100;
    return;
  }

  for (const f of [match.p1, match.p2]) {
    if (f.hp <= 0) {
      // In 2v2 Tag-Team mode, if bench partner is still alive, auto-tag them in!
      if (
        match.config.teamSize === '2v2' &&
        f.partner &&
        f.partner.hp > 0
      ) {
        f.fighterId = f.partner.fighterId;
        f.hp = f.partner.hp;
        f.redHp = f.partner.redHp;
        f.partner.hp = 0;
        f.partner.redHp = 0;
        f.partner.activeOnStage = false;
        f.stateId = 'dash';
        f.frameCursor = 0;
        f.stunRemaining = 0;
        f.yU = 0.2;
        match.splats.push({
          id: match.nextEntityId++,
          word: 'FINAL HERO!!',
          xU: f.xU,
          yU: 0.72,
          fillHex: '#FFD43B',
          textHex: '#D91C24',
          ageFrames: 0,
          maxFrames: 42,
        });
        match.audioQueue.push({ type: 'announcer', cue: 'assist' });
        continue;
      }

      const winner = f.side === 'p1' ? match.p2 : match.p1;
      f.stateId = 'knockdown';
      f.frameCursor = 6;
      winner.roundsWon += 1;
      match.phase = 'ko-freeze';
      match.phaseTimerFrames = 96;
      match.bannerText = 'K.O.!!';
      match.hitstopFrames = 18;
      match.shakePx = 18;
      match.audioQueue.push({ type: 'announcer', cue: 'ko' });
      return;
    }
  }
}

export function stepCombatMatch(
  match: CombatMatchState,
  rawP1Input: PlayerInputSnapshot,
  rawP2Input: PlayerInputSnapshot,
): void {
  match.tickCount += 1;

  if (match.shakePx > 0.25) {
    match.shakePx *= 0.84;
  } else {
    match.shakePx = 0;
  }

  // Advance sparks & comic splats every tick
  for (const sp of match.sparks) {
    sp.x += sp.vx;
    sp.y += sp.vy;
    sp.vy -= 0.0012;
    sp.vx *= 0.92;
    sp.ageFrames += 1;
  }
  match.sparks = match.sparks.filter((s) => s.ageFrames < s.maxFrames);

  for (const sl of match.splats) {
    sl.yU += 0.003;
    sl.ageFrames += 1;
  }
  match.splats = match.splats.filter((s) => s.ageFrames < s.maxFrames);

  if (match.activeCombo) {
    match.activeCombo.lingerFrames -= 1;
    if (
      match.activeCombo.lingerFrames <= 0 &&
      match.p1.comboCountTaken === 0 &&
      match.p2.comboCountTaken === 0
    ) {
      match.activeCombo = null;
    }
  }

  // Round Intro Countdown ("ROUND X // READY?" -> "FIGHT!!")
  if (match.phase === 'intro') {
    match.phaseTimerFrames -= 1;
    if (match.phaseTimerFrames === 24) {
      match.bannerText = 'FIGHT!!';
      match.audioQueue.push({ type: 'announcer', cue: 'fight' });
    } else if (match.phaseTimerFrames <= 0) {
      match.phase = 'fight';
      match.bannerText = null;
    }
    return;
  }

  // Level-3 Super Cinematic Time-Freeze Cut-In!
  if (match.phase === 'super-freeze') {
    if (match.superCutIn) {
      match.superCutIn.framesLeft -= 1;
      if (match.superCutIn.framesLeft <= 0) {
        match.superCutIn = null;
        match.phase = 'fight';
      }
    } else {
      match.phase = 'fight';
    }
    return;
  }

  // Post-K.O. Freeze -> Next Round (Best of 3) or Match Victory!
  if (match.phase === 'ko-freeze') {
    match.phaseTimerFrames -= 1;
    if (match.phaseTimerFrames <= 0) {
      if (match.p1.roundsWon >= 2 || match.p2.roundsWon >= 2) {
        match.phase = 'match-over';
        match.winnerSide = match.p1.roundsWon >= 2 ? 'p1' : 'p2';
        const champ =
          match.winnerSide === 'p1' ? match.p1 : match.p2;
        champ.stateId = 'victory';
        champ.frameCursor = 0;
        match.bannerText = null;
        match.audioQueue.push({ type: 'announcer', cue: 'victory' });
      } else {
        resetRoundForNextFight(match);
      }
    }
    return;
  }

  if (match.phase === 'match-over') {
    const champ = match.winnerSide === 'p1' ? match.p1 : match.p2;
    champ.frameCursor = (champ.frameCursor + 1) % 72;
    return;
  }

  // Hitstop freeze frames!
  if (match.hitstopFrames > 0) {
    match.hitstopFrames -= 1;
    return;
  }

  // Decrement 99-second arcade timer (except in Training Mode)
  if (match.config.mode !== 'training' && match.roundTimerFrames > 0) {
    match.roundTimerFrames -= 1;
    if (match.roundTimerFrames === 0) {
      const p1Total = match.p1.hp + (match.p1.partner?.hp ?? 0);
      const p2Total = match.p2.hp + (match.p2.partner?.hp ?? 0);
      const winner = p1Total >= p2Total ? match.p1 : match.p2;
      winner.roundsWon += 1;
      match.phase = 'ko-freeze';
      match.phaseTimerFrames = 90;
      match.bannerText = 'TIME OVER!!';
      match.audioQueue.push({ type: 'announcer', cue: 'ko' });
      return;
    }
  }

  // Resolve effective inputs (Human vs AI / Dummy)
  const p1Input = match.config.p1IsCpu
    ? computeAiOrDummyInput(match, 'p1')
    : rawP1Input;
  const p2Input =
    match.config.p2IsCpu || match.config.mode === 'training'
      ? computeAiOrDummyInput(match, 'p2')
      : rawP2Input;

  stepSingleFighter(match, match.p1, match.p2, p1Input);
  stepSingleFighter(match, match.p2, match.p1, p2Input);

  // Advance Projectiles & Lock Attached Beams to Owner Position
  for (const pr of match.projectiles) {
    const owner = pr.ownerSide === 'p1' ? match.p1 : match.p2;
    if (pr.followAnchor && owner.fighterId === pr.fighterId) {
      const hAnchor =
        pr.anchor === 'forehead-gem'
          ? 0.81
          : pr.anchor === 'visor-eyes'
            ? 0.76
            : pr.anchor === 'mouth'
              ? 0.71
              : pr.anchor === 'self-body'
                ? 0.46
                : 0.58;
      pr.xU = owner.xU + owner.facing * 0.16;
      pr.yU = owner.yU + hAnchor;
      pr.facing = owner.facing;
    } else {
      pr.xU += pr.vxU;
    }
    pr.ageFrames += 1;
  }

  // Projectile-vs-Projectile Clash Cancellation (non-beam traveling projectiles clash!)
  for (const a of match.projectiles) {
    if (a.hasHit || a.ownerSide !== 'p1' || a.kind === 'beam') continue;
    const boxA = getProjectileWorldBox(a);
    for (const b of match.projectiles) {
      if (b.hasHit || b.ownerSide !== 'p2' || b.kind === 'beam') continue;
      const boxB = getProjectileWorldBox(b);
      if (screenBoxesOverlap(boxA, boxB)) {
        a.hasHit = true;
        b.hasHit = true;
        a.ageFrames = a.maxFrames;
        b.ageFrames = b.maxFrames;
        emitHitSparks(
          match,
          (a.xU + b.xU) * 0.5,
          (a.yU + b.yU) * 0.5,
          '#FFD43B',
          '#FFFFFF',
          false,
          10,
        );
        match.audioQueue.push({ type: 'block' });
      }
    }
  }

  const p1Boxes = getWorldBoxesForFighter(match.p1);
  const p2Boxes = getWorldBoxesForFighter(match.p2);

  // Pushbox Separation (prevents overlapping fighters)
  if (screenBoxesOverlap(p1Boxes.pushbox, p2Boxes.pushbox)) {
    const overlapLeft =
      p1Boxes.pushbox.x + p1Boxes.pushbox.width - p2Boxes.pushbox.x;
    const overlapRight =
      p2Boxes.pushbox.x + p2Boxes.pushbox.width - p1Boxes.pushbox.x;
    const sep = Math.min(overlapLeft, overlapRight) * 0.52;
    if (match.p1.xU <= match.p2.xU) {
      match.p1.xU = clamp(match.p1.xU - sep, -ARENA_HALF_WIDTH_U, ARENA_HALF_WIDTH_U);
      match.p2.xU = clamp(match.p2.xU + sep, -ARENA_HALF_WIDTH_U, ARENA_HALF_WIDTH_U);
    } else {
      match.p1.xU = clamp(match.p1.xU + sep, -ARENA_HALF_WIDTH_U, ARENA_HALF_WIDTH_U);
      match.p2.xU = clamp(match.p2.xU - sep, -ARENA_HALF_WIDTH_U, ARENA_HALF_WIDTH_U);
    }
  }

  // Melee Hitbox Resolution (P1 -> P2 and P2 -> P1)
  const checkMeleeHit = (
    atk: CombatFighterRuntime,
    atkBoxes: ReturnType<typeof getWorldBoxesForFighter>,
    def: CombatFighterRuntime,
    defBoxes: ReturnType<typeof getWorldBoxesForFighter>,
    defInput: PlayerInputSnapshot,
  ) => {
    const fd = getFighterStateFrameData(atk.fighterId, atk.stateId);
    // Moves with dedicated projectiles resolve via projectile hitbox so they never double-dip
    if (
      atk.attackHitConfirmedThisMove ||
      defBoxes.invulnerable ||
      atkBoxes.hitboxes.length === 0 ||
      Boolean(fd.projectile)
    ) {
      return;
    }
    for (const hb of atkBoxes.hitboxes) {
      const struck = defBoxes.hurtboxes.find((hurt) =>
        screenBoxesOverlap(hb, hurt),
      );
      if (struck) {
        atk.attackHitConfirmedThisMove = true;
        const hitHeight: HitHeightKind = atk.isLowAttack
          ? 'low'
          : atk.isOverheadAttack
            ? 'overhead'
            : 'mid';
        const ixU =
          (Math.max(hb.x, struck.x) +
            Math.min(hb.x + hb.width, struck.x + struck.width)) *
          0.5;
        const iyU = -((Math.max(hb.y, struck.y) +
          Math.min(hb.y + hb.height, struck.y + struck.height)) *
          0.5);
        applyStrikeExchange(
          match,
          atk,
          def,
          defInput,
          {
            damage: fd.damage,
            chipDamage: fd.chipDamage,
            hitstopFrames: fd.hitstopFrames,
            hitstunFrames: fd.hitstunFrames,
            blockstunFrames: fd.blockstunFrames,
            knockbackU: fd.knockbackU,
            launchVelocityU: fd.launchVelocityU,
            causesKnockdown: fd.causesKnockdown,
            shakeIntensityPx: fd.shakeIntensityPx,
            onomatopoeia: fd.onomatopoeia,
            hitHeight,
            meterGainHit: fd.meterGainOnHit,
            meterGainBlock: fd.meterGainOnBlock,
          },
          ixU,
          iyU,
        );
        break;
      }
    }
  };

  checkMeleeHit(match.p1, p1Boxes, match.p2, p2Boxes, p2Input);
  checkMeleeHit(match.p2, p2Boxes, match.p1, p1Boxes, p1Input);

  // Projectile Hitbox Resolution
  for (const pr of match.projectiles) {
    if (pr.hasHit) continue;
    const atk = pr.ownerSide === 'p1' ? match.p1 : match.p2;
    const def = pr.ownerSide === 'p1' ? match.p2 : match.p1;
    const defBoxes = pr.ownerSide === 'p1' ? p2Boxes : p1Boxes;
    const defInput = pr.ownerSide === 'p1' ? p2Input : p1Input;
    if (defBoxes.invulnerable) continue;

    const pBox = getProjectileWorldBox(pr);
    const struck = defBoxes.hurtboxes.find((hurt) =>
      screenBoxesOverlap(pBox, hurt),
    );
    if (struck) {
      pr.hasHit = true;
      if (Math.abs(pr.vxU) > 0.001) {
        pr.ageFrames = Math.max(pr.ageFrames, pr.maxFrames - 3);
      }
      applyStrikeExchange(
        match,
        atk,
        def,
        defInput,
        {
          damage: pr.damage,
          chipDamage: pr.chipDamage,
          hitstopFrames: pr.hitstopFrames,
          hitstunFrames: pr.hitstunFrames,
          blockstunFrames: pr.blockstunFrames,
          knockbackU: pr.knockbackU,
          launchVelocityU: pr.launchVelocityU,
          causesKnockdown: pr.causesKnockdown,
          shakeIntensityPx: pr.shakeIntensityPx,
          onomatopoeia: pr.onomatopoeia,
          hitHeight:
            pr.kind === 'construct-hammer' ? 'overhead' : 'mid',
          meterGainHit: 24,
          meterGainBlock: 12,
        },
        def.xU,
        Math.max(0.35, pr.yU),
      );
    }
  }

  match.projectiles = match.projectiles.filter(
    (pr) => pr.ageFrames < pr.maxFrames && Math.abs(pr.xU) < ARENA_HALF_WIDTH_U + 0.9,
  );

  // Smooth Parallax Camera Tracking & Dynamic Zoom
  const midXU = (match.p1.xU + match.p2.xU) * 0.5;
  const targetCamX = clamp(midXU / 1.15, -1, 1);
  match.cameraX += (targetCamX - match.cameraX) * 0.16;

  const spanU = Math.abs(match.p1.xU - match.p2.xU);
  const targetZoom = clamp(1.08 - spanU * 0.085, 0.89, 1.06);
  match.cameraZoom += (targetZoom - match.cameraZoom) * 0.12;

  handleKoCheck(match);
}
