import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ROSTER, ROSTER_BY_ID, type FighterSpec } from '../data/roster';
import {
  computeFighterMuzzleAnchorScreen,
  computeFighterUnitPx,
  getLastRenderedMaxBootSpanU,
  renderFighter,
  renderStageBackdrop,
} from '../art/fighterRenderer';
import {
  STAGES,
  renderParallaxStage,
  type StageId,
} from '../art/stageRenderer';
import {
  FIGHTER_STATE_ORDER,
  STATE_DISPLAY_LABELS,
  evaluateFrameBoxes,
  getFighterStateFrameData,
  screenBoxesOverlap,
  type FighterStateId,
} from '../engine/frameData';
import {
  createInitialCapeSpring,
  getProjectileScreenHitbox,
  projectEvaluatedBoxesToScreen,
  renderActiveProjectileVfx,
  renderCollisionBoxesOverlay,
  renderImpactSparks,
  sampleFighterAnimation,
  stepCapeSpring,
  type ActiveProjectileInstance,
  type CapeSpringState,
  type ImpactSparkParticle,
} from '../engine/animator';

type BackdropChoice = 'grid-mat' | StageId;
type DummyBehavior = 'take-hit' | 'auto-block';
type DummyDistance = 'close' | 'mid' | 'far';

interface ImpactBannerPopup {
  id: number;
  word: string;
  damage: number;
  isBlock: boolean;
  xPx: number;
  yPx: number;
  ageFrames: number;
  maxFrames: number;
  fillHex: string;
}

interface LiveSimulationState {
  frameCursor: number; // 0 .. totalFrames - 1 (float for slow-mo playback)
  lastIntFrame: number;
  hitConfirmedThisCycle: boolean;
  projectileSpawnedThisCycle: boolean;
  hitstopRemaining: number;
  shakeRemainingPx: number;
  p1Spring: CapeSpringState;
  dummySpring: CapeSpringState;
  dummyState: FighterStateId;
  dummyFrame: number;
  dummyStunRemaining: number;
  dummyOffsetX_U: number;
  dummyVelX_U: number;
  dummyAirY_U: number;
  dummyVelY_U: number;
  dummyHp: number;
  comboHits: number;
  comboDamage: number;
  totalConfirmedHits: number;
  projectiles: ActiveProjectileInstance[];
  sparks: ImpactSparkParticle[];
  popups: ImpactBannerPopup[];
  nextEntityId: number;
}

const STATE_GROUPS: Array<{
  groupLabel: string;
  states: FighterStateId[];
}> = [
  {
    groupLabel: 'Movement & Aerial (7)',
    states: [
      'idle',
      'walk_forward',
      'walk_back',
      'dash',
      'backdash',
      'jump',
      'fall',
    ],
  },
  {
    groupLabel: 'Normals & Launcher (3)',
    states: ['light_attack', 'heavy_attack', 'launcher'],
  },
  {
    groupLabel: 'Specials & Lv.3 Super (4)',
    states: ['special_1', 'special_2', 'special_3', 'super_lv3'],
  },
  {
    groupLabel: 'Defense, Stun & Victory (4)',
    states: ['block', 'hitstun', 'knockdown', 'victory'],
  },
];

export function MotionLab(): React.JSX.Element {
  const [fighterId, setFighterId] = useState<string>('doom');
  const [stateId, setStateId] = useState<FighterStateId>('heavy_attack');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [loopPlayback, setLoopPlayback] = useState<boolean>(true);
  const [displayFrame, setDisplayFrame] = useState<number>(0);

  // Collision Box Overlay Toggles
  const [showHurtboxes, setShowHurtboxes] = useState<boolean>(true);
  const [showHitboxes, setShowHitboxes] = useState<boolean>(true);
  const [showPushbox, setShowPushbox] = useState<boolean>(true);
  const [backdropChoice, setBackdropChoice] =
    useState<BackdropChoice>('grid-mat');

  // Training Dummy Controls
  const [dummyEnabled, setDummyEnabled] = useState<boolean>(true);
  const [dummyFighterId, setDummyFighterId] = useState<string>('batman');
  const [dummyBehavior, setDummyBehavior] =
    useState<DummyBehavior>('take-hit');
  const [dummyDistance, setDummyDistance] = useState<DummyDistance>('close');

  // Real-Time Combat Feel ("Juice") Tuning Sliders
  const [hitstopMult, setHitstopMult] = useState<number>(1.0); // 0x .. 2.5x
  const [shakeMult, setShakeMult] = useState<number>(1.0); // 0x .. 2.5x
  const [sparkMult, setSparkMult] = useState<number>(1.0); // 0x .. 2.5x
  const [projectileSpeedMult, setProjectileSpeedMult] = useState<number>(1.0); // 0.5x .. 2.0x
  const [comicTextMult, setComicTextMult] = useState<number>(1.0); // 0x .. 2.0x

  const fighter: FighterSpec = ROSTER_BY_ID[fighterId] ?? ROSTER[0]!;
  const dummyFighter: FighterSpec = ROSTER_BY_ID[dummyFighterId] ?? ROSTER[6]!;
  const frameData = useMemo(
    () => getFighterStateFrameData(fighter.id, stateId),
    [fighter.id, stateId],
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasMetricsRef = useRef<{ w: number; h: number }>({
    w: 960,
    h: 510,
  });
  const fpsBadgeRef = useRef<HTMLSpanElement | null>(null);
  const liveFrameBadgeRef = useRef<HTMLSpanElement | null>(null);
  const liveHitstopBadgeRef = useRef<HTMLSpanElement | null>(null);
  const liveComboBadgeRef = useRef<HTMLSpanElement | null>(null);

  const simRef = useRef<LiveSimulationState>({
    frameCursor: 0,
    lastIntFrame: -1,
    hitConfirmedThisCycle: false,
    projectileSpawnedThisCycle: false,
    hitstopRemaining: 0,
    shakeRemainingPx: 0,
    p1Spring: createInitialCapeSpring(),
    dummySpring: createInitialCapeSpring(),
    dummyState: 'idle',
    dummyFrame: 0,
    dummyStunRemaining: 0,
    dummyOffsetX_U: 0,
    dummyVelX_U: 0,
    dummyAirY_U: 0,
    dummyVelY_U: 0,
    dummyHp: 100,
    comboHits: 0,
    comboDamage: 0,
    totalConfirmedHits: 0,
    projectiles: [],
    sparks: [],
    popups: [],
    nextEntityId: 1,
  });

  // Sync latest tuning parameters into refs so the 60 FPS loop reads them with zero restarts
  const configRef = useRef({
    fighter,
    dummyFighter,
    stateId,
    frameData,
    isPlaying,
    playbackSpeed,
    loopPlayback,
    showHurtboxes,
    showHitboxes,
    showPushbox,
    backdropChoice,
    dummyEnabled,
    dummyBehavior,
    dummyDistance,
    hitstopMult,
    shakeMult,
    sparkMult,
    projectileSpeedMult,
    comicTextMult,
  });
  configRef.current = {
    fighter,
    dummyFighter,
    stateId,
    frameData,
    isPlaying,
    playbackSpeed,
    loopPlayback,
    showHurtboxes,
    showHitboxes,
    showPushbox,
    backdropChoice,
    dummyEnabled,
    dummyBehavior,
    dummyDistance,
    hitstopMult,
    shakeMult,
    sparkMult,
    projectileSpeedMult,
    comicTextMult,
  };

  // Reset frame cursor & active projectiles cleanly when switching fighter or state
  const selectState = useCallback((nextState: FighterStateId) => {
    setStateId(nextState);
    simRef.current.frameCursor = 0;
    simRef.current.lastIntFrame = -1;
    simRef.current.hitConfirmedThisCycle = false;
    simRef.current.projectileSpawnedThisCycle = false;
    simRef.current.projectiles = [];
    setDisplayFrame(0);
  }, []);

  const stepExactFrame = useCallback(
    (delta: number) => {
      setIsPlaying(false);
      const total = Math.max(1, configRef.current.frameData.totalFrames);
      const cur = Math.floor(simRef.current.frameCursor);
      const next = ((cur + delta) % total + total) % total;
      simRef.current.frameCursor = next;
      simRef.current.lastIntFrame = next - 1;
      simRef.current.hitConfirmedThisCycle = false;
      simRef.current.projectileSpawnedThisCycle = false;
      simRef.current.projectiles = [];
      setDisplayFrame(next);
    },
    [],
  );

  const jumpToFrame = useCallback((targetFrame: number) => {
    setIsPlaying(false);
    const total = Math.max(1, configRef.current.frameData.totalFrames);
    const clamped = Math.max(0, Math.min(total - 1, targetFrame));
    simRef.current.frameCursor = clamped;
    simRef.current.lastIntFrame = clamped - 1;
    simRef.current.hitConfirmedThisCycle = false;
    simRef.current.projectileSpawnedThisCycle = false;
    simRef.current.projectiles = [];
    setDisplayFrame(clamped);
  }, []);

  const triggerAttackOnDummy = useCallback(() => {
    setDummyEnabled(true);
    // If user is currently on a non-attack state (like Idle), automatically fire their signature Special 1 or Heavy Attack!
    if (!configRef.current.frameData.isAttack) {
      setStateId('special_1');
    }
    simRef.current.frameCursor = 0;
    simRef.current.lastIntFrame = -1;
    simRef.current.hitstopRemaining = 0;
    simRef.current.hitConfirmedThisCycle = false;
    simRef.current.projectileSpawnedThisCycle = false;
    simRef.current.projectiles = [];
    simRef.current.dummyOffsetX_U = 0;
    simRef.current.dummyAirY_U = 0;
    simRef.current.dummyVelX_U = 0;
    simRef.current.dummyVelY_U = 0;
    simRef.current.dummyStunRemaining = 0;
    simRef.current.dummyState =
      configRef.current.dummyBehavior === 'auto-block' ? 'block' : 'idle';
    simRef.current.dummyFrame = 0;
    setDisplayFrame(0);
    setIsPlaying(true);
  }, []);

  const resetJuiceDefaults = useCallback(() => {
    setHitstopMult(1.0);
    setShakeMult(1.0);
    setSparkMult(1.0);
    setProjectileSpeedMult(1.0);
    setComicTextMult(1.0);
    simRef.current.dummyHp = 100;
    simRef.current.comboHits = 0;
    simRef.current.comboDamage = 0;
    simRef.current.projectiles = [];
    simRef.current.sparks = [];
    simRef.current.popups = [];
  }, []);

  // Keyboard shortcuts for fast frame-by-frame & combat juice inspection
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === '[' || e.key === ',') {
        e.preventDefault();
        stepExactFrame(-1);
      } else if (e.key === ']' || e.key === '.') {
        e.preventDefault();
        stepExactFrame(1);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        triggerAttackOnDummy();
      } else if (e.key === 'b' || e.key === 'B') {
        const next = !(showHurtboxes && showHitboxes && showPushbox);
        setShowHurtboxes(next);
        setShowHitboxes(next);
        setShowPushbox(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    stepExactFrame,
    triggerAttackOnDummy,
    showHurtboxes,
    showHitboxes,
    showPushbox,
  ]);

  // Cache canvas size via ResizeObserver (zero layout queries inside rAF!)
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const sync = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvasMetricsRef.current = {
          w: Math.max(360, Math.round(rect.width)),
          h: Math.max(320, Math.round(rect.height)),
        };
      }
    };
    sync();
    const obs = new ResizeObserver(sync);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Master 60 FPS Motion & Combat Juice Simulation + Canvas Renderer
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let accum60 = 0;
    let fpsFrames = 0;
    let fpsStart = lastTs;
    let simClockSec = 0;
    let uiSyncCounter = 0;

    const spawnSparksAt = (
      sim: LiveSimulationState,
      x: number,
      y: number,
      primaryHex: string,
      secondaryHex: string,
      isBlock: boolean,
      mult: number,
    ) => {
      if (mult <= 0.02) return;
      const count = Math.max(2, Math.round((isBlock ? 9 : 14) * mult));
      // Shockwave ring
      sim.sparks.push({
        id: sim.nextEntityId++,
        x,
        y,
        vx: 0,
        vy: 0,
        size: 28 * Math.max(0.6, mult),
        color: primaryHex,
        secondaryColor: secondaryHex,
        ageFrames: 0,
        maxFrames: 13,
        isBlock,
        isRing: true,
      });

      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.21;
        const speed = (4.5 + (i % 4) * 2.8) * Math.max(0.65, mult);
        sim.sparks.push({
          id: sim.nextEntityId++,
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          size: (7 + (i % 3) * 3.5) * Math.max(0.6, mult),
          color: i % 2 === 0 ? primaryHex : secondaryHex,
          secondaryColor: secondaryHex,
          ageFrames: 0,
          maxFrames: 14 + (i % 6),
          isBlock,
        });
      }
    };

    const applyImpactToDummy = (
      sim: LiveSimulationState,
      cfg: typeof configRef.current,
      impactX: number,
      impactY: number,
      hitInfo: {
        damage: number;
        hitstopFrames: number;
        hitstunFrames: number;
        blockstunFrames: number;
        knockbackU: number;
        launchVelocityU: number;
        causesKnockdown: boolean;
        shakeIntensityPx: number;
        onomatopoeia: string;
      },
    ) => {
      const isBlocked = cfg.dummyBehavior === 'auto-block';
      const scaledHitstop = Math.round(
        hitInfo.hitstopFrames * cfg.hitstopMult,
      );
      const scaledShake = hitInfo.shakeIntensityPx * cfg.shakeMult;

      sim.hitstopRemaining = Math.max(sim.hitstopRemaining, scaledHitstop);
      sim.shakeRemainingPx = Math.max(sim.shakeRemainingPx, scaledShake);
      sim.totalConfirmedHits += 1;

      if (isBlocked) {
        const chip = Math.max(10, Math.round(hitInfo.damage * 0.1));
        sim.dummyHp = Math.max(1, sim.dummyHp - chip / 45);
        sim.dummyState = 'block';
        sim.dummyFrame = 0;
        sim.dummyStunRemaining = hitInfo.blockstunFrames;
        sim.dummyVelX_U = hitInfo.knockbackU * 0.065;
        spawnSparksAt(
          sim,
          impactX,
          impactY,
          '#63F5FF',
          '#FFFFFF',
          true,
          cfg.sparkMult,
        );
        if (cfg.comicTextMult > 0.05) {
          sim.popups.push({
            id: sim.nextEntityId++,
            word: 'GUARD!',
            damage: chip,
            isBlock: true,
            xPx: impactX,
            yPx: impactY - 26,
            ageFrames: 0,
            maxFrames: 38,
            fillHex: '#63F5FF',
          });
        }
      } else {
        sim.dummyHp =
          sim.dummyHp <= 8
            ? 100
            : Math.max(5, sim.dummyHp - hitInfo.damage / 42);
        sim.comboHits =
          sim.dummyStunRemaining > 0 || sim.dummyAirY_U > 0.02
            ? sim.comboHits + 1
            : 1;
        sim.comboDamage =
          sim.comboHits === 1
            ? hitInfo.damage
            : sim.comboDamage + hitInfo.damage;

        if (hitInfo.launchVelocityU > 0.1) {
          sim.dummyState = 'fall';
          sim.dummyFrame = 0;
          sim.dummyVelY_U = hitInfo.launchVelocityU * 0.058;
          sim.dummyAirY_U = Math.max(0.04, sim.dummyAirY_U);
          sim.dummyStunRemaining = hitInfo.hitstunFrames + 12;
        } else if (hitInfo.causesKnockdown) {
          sim.dummyState = 'knockdown';
          sim.dummyFrame = 0;
          sim.dummyStunRemaining = 42;
        } else {
          sim.dummyState = 'hitstun';
          sim.dummyFrame = 0;
          sim.dummyStunRemaining = hitInfo.hitstunFrames;
        }
        sim.dummyVelX_U = hitInfo.knockbackU * 0.095;

        spawnSparksAt(
          sim,
          impactX,
          impactY,
          cfg.fighter.palette[3].hex,
          cfg.fighter.palette[2].hex,
          false,
          cfg.sparkMult,
        );
        if (cfg.comicTextMult > 0.05) {
          sim.popups.push({
            id: sim.nextEntityId++,
            word: hitInfo.onomatopoeia || 'KRAAK!',
            damage: hitInfo.damage,
            isBlock: false,
            xPx: impactX,
            yPx: impactY - 30,
            ageFrames: 0,
            maxFrames: 42,
            fillHex: '#FFD43B',
          });
        }
      }
    };

    const tick = (now: number) => {
      const gapMs = now - lastTs;
      lastTs = now;
      const clampedMs = Math.min(50, Math.max(0, gapMs));
      accum60 += clampedMs / (1000 / 60);

      if (gapMs > 150) {
        fpsFrames = 0;
        fpsStart = now;
      } else {
        fpsFrames += 1;
        if (now - fpsStart >= 500) {
          const fps = Math.min(
            60,
            Math.max(1, Math.round((fpsFrames * 1000) / (now - fpsStart))),
          );
          if (fpsBadgeRef.current) {
            fpsBadgeRef.current.textContent = `${fps} FPS`;
          }
          fpsFrames = 0;
          fpsStart = now;
        }
      }

      const cfg = configRef.current;
      const sim = simRef.current;
      const { w, h } = canvasMetricsRef.current;
      const groundY = Math.round(h * 0.83);
      const baseUnitPx = Math.min(255, h * 0.52);
      const p1UnitPx = computeFighterUnitPx(cfg.fighter, baseUnitPx);
      const dummyUnitPx = computeFighterUnitPx(cfg.dummyFighter, baseUnitPx);

      const p1GroundX = cfg.dummyEnabled
        ? Math.round(w * 0.34)
        : Math.round(w * 0.48);
      const baseDummyGap =
        cfg.dummyDistance === 'close'
          ? p1UnitPx * 0.44
          : cfg.dummyDistance === 'mid'
            ? p1UnitPx * 0.72
            : p1UnitPx * 1.12;
      const dummyGroundX = Math.min(
        w - 90,
        Math.round(p1GroundX + baseDummyGap + sim.dummyOffsetX_U * dummyUnitPx),
      );

      // Step fixed 60 Hz simulation substeps (at most 3 per frame)
      let steps = Math.min(3, Math.floor(accum60));
      if (steps > 0) {
        accum60 -= steps;
      } else if (!cfg.isPlaying) {
        accum60 = 0;
      }

      while (steps > 0) {
        steps -= 1;

        // Decay screen-shake every 60Hz tick
        if (sim.shakeRemainingPx > 0.25) {
          sim.shakeRemainingPx *= 0.82;
        } else {
          sim.shakeRemainingPx = 0;
        }

        // Advance impact sparks & popups even during hitstop so impacts shimmer!
        for (const sp of sim.sparks) {
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vy += 0.22;
          sp.vx *= 0.92;
          sp.ageFrames += 1;
        }
        sim.sparks = sim.sparks.filter((s) => s.ageFrames < s.maxFrames);

        for (const pop of sim.popups) {
          pop.yPx -= 0.55;
          pop.ageFrames += 1;
        }
        sim.popups = sim.popups.filter((p) => p.ageFrames < p.maxFrames);

        if (sim.hitstopRemaining > 0) {
          sim.hitstopRemaining -= 1;
          continue;
        }

        simClockSec += 1 / 60;

        // Advance P1 frame cursor when playing
        const total = Math.max(1, cfg.frameData.totalFrames);
        if (cfg.isPlaying) {
          const prevFloor = Math.floor(sim.frameCursor);
          const nextCursor = sim.frameCursor + cfg.playbackSpeed;
          if (nextCursor >= total) {
            if (cfg.loopPlayback) {
              sim.frameCursor = nextCursor % total;
              sim.hitConfirmedThisCycle = false;
              sim.projectileSpawnedThisCycle = false;
            } else {
              sim.frameCursor = total - 1;
            }
          } else {
            sim.frameCursor = nextCursor;
          }
          const curFloor = Math.floor(sim.frameCursor);
          if (curFloor < prevFloor) {
            sim.hitConfirmedThisCycle = false;
            sim.projectileSpawnedThisCycle = false;
          }
        }

        const intFrame = Math.floor(sim.frameCursor);

        // Spawn Projectile / Beam / Construct directly from live skeletal Visor / Hand / Body Anchor!
        const projSpec = cfg.frameData.projectile;
        if (
          projSpec &&
          !sim.projectileSpawnedThisCycle &&
          intFrame >= projSpec.spawnFrame &&
          intFrame <= projSpec.spawnFrame + 2 &&
          (cfg.isPlaying || sim.lastIntFrame !== intFrame)
        ) {
          const spawnPose = sampleFighterAnimation(
            cfg.fighter,
            cfg.stateId,
            intFrame,
            sim.p1Spring,
          );
          const anchorPt = computeFighterMuzzleAnchorScreen(
            cfg.fighter,
            p1GroundX,
            groundY,
            baseUnitPx,
            1,
            simClockSec,
            spawnPose,
            projSpec.anchor,
            projSpec.originX,
            projSpec.originY,
          );
          const handPt = computeFighterMuzzleAnchorScreen(
            cfg.fighter,
            p1GroundX,
            groundY,
            baseUnitPx,
            1,
            simClockSec,
            spawnPose,
            'front-hand',
            0,
            0,
          );
          sim.projectileSpawnedThisCycle = true;
          sim.projectiles.push({
            id: sim.nextEntityId++,
            ownerSide: 'p1',
            kind: projSpec.kind,
            anchor: projSpec.anchor,
            followAnchor: projSpec.followAnchor,
            originOffsetX_U: projSpec.originX,
            originOffsetY_U: projSpec.originY,
            x: anchorPt.x,
            y: anchorPt.y,
            tetherOriginX: handPt.x,
            tetherOriginY: handPt.y,
            vxPxPerFrame:
              ((projSpec.speedU * p1UnitPx) / 60) * cfg.projectileSpeedMult,
            facing: 1,
            widthPx: projSpec.widthU * p1UnitPx,
            heightPx: projSpec.heightU * p1UnitPx,
            ageFrames: 0,
            maxFrames: projSpec.durationFrames,
            primaryHex: projSpec.primaryHex,
            secondaryHex: projSpec.secondaryHex,
            damage: cfg.frameData.damage,
            hitstopFrames: cfg.frameData.hitstopFrames,
            hitstunFrames: cfg.frameData.hitstunFrames,
            blockstunFrames: cfg.frameData.blockstunFrames,
            knockbackU: cfg.frameData.knockbackU,
            launchVelocityU: cfg.frameData.launchVelocityU,
            causesKnockdown: cfg.frameData.causesKnockdown,
            shakeIntensityPx: cfg.frameData.shakeIntensityPx,
            onomatopoeia: cfg.frameData.onomatopoeia,
            hasHit: false,
          });
        }
        sim.lastIntFrame = intFrame;

        // Advance active projectiles (and keep attached beams/vortexes/hammers locked to live visor/hand!)
        for (const pr of sim.projectiles) {
          pr.x += pr.vxPxPerFrame * pr.facing;
          pr.ageFrames += 1;
        }
        sim.projectiles = sim.projectiles.filter(
          (pr) => pr.ageFrames < pr.maxFrames && pr.x < w + 380 && pr.x > -380,
        );

        // Advance Dummy physics & recovery back to combat spacing
        if (cfg.dummyEnabled) {
          sim.dummyOffsetX_U += sim.dummyVelX_U;
          sim.dummyVelX_U *= 0.84;
          if (Math.abs(sim.dummyVelX_U) < 0.002) sim.dummyVelX_U = 0;

          if (sim.dummyAirY_U > 0 || sim.dummyVelY_U > 0) {
            sim.dummyAirY_U += sim.dummyVelY_U;
            sim.dummyVelY_U -= 0.0046; // Arcade gravity
            if (sim.dummyAirY_U <= 0) {
              sim.dummyAirY_U = 0;
              sim.dummyVelY_U = 0;
              sim.dummyState = 'knockdown';
              sim.dummyFrame = 9;
              sim.dummyStunRemaining = 24;
            }
          }

          if (sim.dummyStunRemaining > 0) {
            sim.dummyStunRemaining -= 1;
            sim.dummyFrame += 1;
            if (sim.dummyStunRemaining === 0 && sim.dummyAirY_U <= 0) {
              sim.dummyState =
                cfg.dummyBehavior === 'auto-block' ? 'block' : 'idle';
              sim.dummyFrame = 0;
              sim.comboHits = 0;
              sim.comboDamage = 0;
            }
          } else {
            sim.dummyState =
              cfg.dummyBehavior === 'auto-block' ? 'block' : 'idle';
            sim.dummyFrame = (sim.dummyFrame + 1) % 60;
            // Smoothly step back into desired training dummy range
            sim.dummyOffsetX_U *= 0.9;
          }
        }

        // Update spring-damper cape physics for P1 and Dummy
        const p1RawPose = sampleFighterAnimation(
          cfg.fighter,
          cfg.stateId,
          intFrame,
        );
        sim.p1Spring = stepCapeSpring(
          sim.p1Spring,
          p1RawPose.rootOffsetX_U,
          p1RawPose.rootOffsetY_U,
          p1RawPose.capeBillowX_U,
          p1RawPose.capeLiftY_U,
          1 / 60,
        );

        if (cfg.dummyEnabled) {
          const dRawPose = sampleFighterAnimation(
            cfg.dummyFighter,
            sim.dummyState,
            sim.dummyFrame,
          );
          sim.dummySpring = stepCapeSpring(
            sim.dummySpring,
            dRawPose.rootOffsetX_U - sim.dummyOffsetX_U,
            dRawPose.rootOffsetY_U + sim.dummyAirY_U,
            dRawPose.capeBillowX_U,
            dRawPose.capeLiftY_U,
            1 / 60,
          );
        }
      }

      // Evaluate exact current frame poses & screen-projected collision boxes
      const curFrame = Math.floor(sim.frameCursor);
      const p1Pose = sampleFighterAnimation(
        cfg.fighter,
        cfg.stateId,
        curFrame,
        cfg.isPlaying ? sim.p1Spring : undefined,
      );
      const p1EvalBoxes = evaluateFrameBoxes(
        cfg.fighter.id,
        cfg.stateId,
        curFrame,
        p1Pose.rootOffsetY_U,
      );
      const p1ScreenBoxes = projectEvaluatedBoxesToScreen(
        p1EvalBoxes,
        p1GroundX + p1Pose.rootOffsetX_U * p1UnitPx,
        groundY,
        p1UnitPx,
        1,
      );

      let dummyPose = sampleFighterAnimation(
        cfg.dummyFighter,
        sim.dummyState,
        sim.dummyFrame,
        sim.dummySpring,
      );
      if (sim.dummyAirY_U > 0) {
        dummyPose = {
          ...dummyPose,
          rootOffsetY_U: dummyPose.rootOffsetY_U + sim.dummyAirY_U,
        };
      }
      const dummyEvalBoxes = evaluateFrameBoxes(
        cfg.dummyFighter.id,
        sim.dummyState,
        sim.dummyFrame,
        dummyPose.rootOffsetY_U,
      );
      const dummyScreenBoxes = projectEvaluatedBoxesToScreen(
        dummyEvalBoxes,
        dummyGroundX - dummyPose.rootOffsetX_U * dummyUnitPx,
        groundY,
        dummyUnitPx,
        -1,
      );

      // Compute live visor, forehead-gem & hand screen sockets for attached beam welding and mathematical audit
      const liveVisorPt = computeFighterMuzzleAnchorScreen(
        cfg.fighter,
        p1GroundX,
        groundY,
        baseUnitPx,
        1,
        simClockSec,
        p1Pose,
        'visor-eyes',
      );
      const liveForeheadGemPt = computeFighterMuzzleAnchorScreen(
        cfg.fighter,
        p1GroundX,
        groundY,
        baseUnitPx,
        1,
        simClockSec,
        p1Pose,
        'forehead-gem',
      );
      const liveChestPt = computeFighterMuzzleAnchorScreen(
        cfg.fighter,
        p1GroundX,
        groundY,
        baseUnitPx,
        1,
        simClockSec,
        p1Pose,
        'chest',
      );
      const liveHandPt = computeFighterMuzzleAnchorScreen(
        cfg.fighter,
        p1GroundX,
        groundY,
        baseUnitPx,
        1,
        simClockSec,
        p1Pose,
        'front-hand',
      );

      for (const pr of sim.projectiles) {
        pr.tetherOriginX = liveHandPt.x;
        pr.tetherOriginY = liveHandPt.y;
        if (pr.followAnchor) {
          const lockedPt = computeFighterMuzzleAnchorScreen(
            cfg.fighter,
            p1GroundX,
            groundY,
            baseUnitPx,
            1,
            simClockSec,
            p1Pose,
            pr.anchor,
            pr.originOffsetX_U,
            pr.originOffsetY_U,
          );
          pr.x = lockedPt.x;
          pr.y = lockedPt.y;
        }
      }

      // Check Melee Hitbox & Projectile Hitbox intersections against Dummy Hurtboxes!
      if (cfg.dummyEnabled && !dummyEvalBoxes.invulnerable) {
        if (!sim.hitConfirmedThisCycle && p1ScreenBoxes.hitboxes.length > 0) {
          for (const hit of p1ScreenBoxes.hitboxes) {
            const struckHurt = dummyScreenBoxes.hurtboxes.find((hb) =>
              screenBoxesOverlap(hit, hb),
            );
            if (struckHurt) {
              sim.hitConfirmedThisCycle = true;
              const ix =
                (Math.max(hit.x, struckHurt.x) +
                  Math.min(
                    hit.x + hit.width,
                    struckHurt.x + struckHurt.width,
                  )) *
                0.5;
              const iy =
                (Math.max(hit.y, struckHurt.y) +
                  Math.min(
                    hit.y + hit.height,
                    struckHurt.y + struckHurt.height,
                  )) *
                0.5;
              applyImpactToDummy(sim, cfg, ix, iy, {
                damage: cfg.frameData.damage,
                hitstopFrames: cfg.frameData.hitstopFrames,
                hitstunFrames: cfg.frameData.hitstunFrames,
                blockstunFrames: cfg.frameData.blockstunFrames,
                knockbackU: cfg.frameData.knockbackU,
                launchVelocityU: cfg.frameData.launchVelocityU,
                causesKnockdown: cfg.frameData.causesKnockdown,
                shakeIntensityPx: cfg.frameData.shakeIntensityPx,
                onomatopoeia: cfg.frameData.onomatopoeia,
              });
              break;
            }
          }
        }

        for (const pr of sim.projectiles) {
          if (pr.hasHit || sim.hitConfirmedThisCycle) continue;
          const pBox = getProjectileScreenHitbox(pr);
          const struckHurt = dummyScreenBoxes.hurtboxes.find((hb) =>
            screenBoxesOverlap(pBox, hb),
          );
          if (struckHurt) {
            pr.hasHit = true;
            sim.hitConfirmedThisCycle = true;
            // Traveling projectiles dissipate after impact; beams persist visually!
            if (pr.vxPxPerFrame > 0.5) {
              pr.ageFrames = Math.max(pr.ageFrames, pr.maxFrames - 4);
            }
            const ix = struckHurt.x + struckHurt.width * 0.35;
            const iy =
              (Math.max(pBox.y, struckHurt.y) +
                Math.min(pBox.y + pBox.height, struckHurt.y + struckHurt.height)) *
              0.5;
            applyImpactToDummy(sim, cfg, ix, iy, pr);
          }
        }
      }

      // Update live lightweight DOM readouts (zero React virtual DOM overhead!)
      if (liveFrameBadgeRef.current) {
        liveFrameBadgeRef.current.textContent = `FRAME ${curFrame + 1} / ${cfg.frameData.totalFrames} (${p1EvalBoxes.phase.toUpperCase()})`;
      }
      if (liveHitstopBadgeRef.current) {
        liveHitstopBadgeRef.current.textContent =
          sim.hitstopRemaining > 0
            ? `HITSTOP FREEZE: ${sim.hitstopRemaining}f`
            : '60Hz LIVE';
      }
      if (liveComboBadgeRef.current) {
        liveComboBadgeRef.current.textContent =
          sim.comboHits > 0
            ? `${sim.comboHits} HIT${sim.comboHits > 1 ? 'S' : ''} // ${sim.comboDamage.toLocaleString()} DMG`
            : `DUMMY HP: ${Math.round(sim.dummyHp)}%`;
      }

      if (cfg.isPlaying) {
        uiSyncCounter += 1;
        if (uiSyncCounter % 4 === 0) {
          setDisplayFrame(curFrame);
        }
      }

      // =======================================================================
      // RENDER 60 FPS MOTION & JUICE LAB CANVAS
      // =======================================================================
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const tw = Math.round(w * dpr);
        const th = Math.round(h * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
          canvas.width = tw;
          canvas.height = th;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const drawT0 = performance.now();
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          const shakeX =
            sim.shakeRemainingPx > 0
              ? (Math.sin(now * 1.7) * 0.8 + (Math.random() - 0.5) * 0.6) *
                sim.shakeRemainingPx
              : 0;
          const shakeY =
            sim.shakeRemainingPx > 0
              ? (Math.cos(now * 2.1) * 0.8 + (Math.random() - 0.5) * 0.6) *
                sim.shakeRemainingPx *
                0.75
              : 0;
          ctx.translate(shakeX, shakeY);

          if (cfg.backdropChoice === 'grid-mat') {
            renderStageBackdrop(ctx, w, h, {
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: 'arcade-neutral',
              groundY,
              baseUnitPx,
              showMetricRuler: true,
              isComparisonMat: cfg.dummyEnabled,
            });
          } else {
            renderParallaxStage(ctx, w, h, cfg.backdropChoice, {
              cameraX: 0,
              cameraZoom: 1.0,
              timeSec: simClockSec,
              dimFactor: cfg.stateId === 'super_lv3' && curFrame < cfg.frameData.startupFrames ? 0.55 : 0.12,
            });
          }

          // Render Training Dummy (Right Side, facing -1)
          if (cfg.dummyEnabled) {
            renderFighter(ctx, cfg.dummyFighter, {
              timeSec: simClockSec + 0.3,
              facing: -1,
              groundX: dummyGroundX,
              groundY,
              baseUnitPx,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: sim.dummyHp <= 25 ? 'low-hp-crisis' : 'dramatic-rim',
              showNameplate: true,
              poseOverride: dummyPose,
            });
          }

          // Render Active Primary Fighter (Left Side, facing +1)
          renderFighter(ctx, cfg.fighter, {
            timeSec: simClockSec,
            facing: 1,
            groundX: p1GroundX,
            groundY,
            baseUnitPx,
            silhouetteMode: false,
            halftoneMode: true,
            lightingPreset: 'dramatic-rim',
            showNameplate: true,
            poseOverride: p1Pose,
          });

          // Render Active Beams / Fireballs / Hard-Light Constructs / Batarangs
          for (const pr of sim.projectiles) {
            renderActiveProjectileVfx(ctx, pr, Math.max(0.7, cfg.sparkMult));
          }

          // Render Collision Box Overlays (Pushbox = Yellow, Hurtbox = Green, Hitbox = Red)
          const boxVis = {
            showPushbox: cfg.showPushbox,
            showHurtboxes: cfg.showHurtboxes,
            showHitboxes: cfg.showHitboxes,
          };

          if (cfg.dummyEnabled) {
            renderCollisionBoxesOverlay(
              ctx,
              dummyScreenBoxes,
              boxVis,
              dummyEvalBoxes.invulnerable,
            );
          }

          const p1BoxesWithProjectiles = {
            ...p1ScreenBoxes,
            hitboxes: [
              ...p1ScreenBoxes.hitboxes,
              ...sim.projectiles
                .filter((pr) => !pr.hasHit)
                .map((pr) => getProjectileScreenHitbox(pr)),
            ],
          };
          renderCollisionBoxesOverlay(
            ctx,
            p1BoxesWithProjectiles,
            boxVis,
            p1EvalBoxes.invulnerable,
          );

          // Render Particle Hit Sparks & Shockwaves
          renderImpactSparks(ctx, sim.sparks);

          // Render Comic Impact Onomatopoeia Text & Damage Popups
          for (const pop of sim.popups) {
            const lifeT = pop.ageFrames / pop.maxFrames;
            const alpha = lifeT > 0.72 ? Math.max(0, (1 - lifeT) / 0.28) : 1;
            const scale =
              cfg.comicTextMult *
              (pop.ageFrames < 5 ? 0.75 + (pop.ageFrames / 5) * 0.35 : 1.04);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(pop.xPx, pop.yPx);
            ctx.scale(scale, scale);

            // Jagged comic burst plaque behind word
            ctx.fillStyle = pop.fillHex;
            ctx.strokeStyle = '#090B10';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            const spikes = 12;
            for (let i = 0; i < spikes * 2; i += 1) {
              const ang = (i / (spikes * 2)) * Math.PI * 2;
              const rx = i % 2 === 0 ? 74 : 52;
              const ry = i % 2 === 0 ? 36 : 24;
              const px = Math.cos(ang) * rx;
              const py = Math.sin(ang) * ry;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.font =
              "900 22px 'Trebuchet MS', 'Segoe UI Black', 'Arial Black', sans-serif";
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.strokeStyle = '#090B10';
            ctx.lineWidth = 3.5;
            ctx.lineJoin = 'round';
            ctx.strokeText(pop.word, 0, -3);
            ctx.fillStyle = pop.isBlock ? '#FFFFFF' : '#D91C24';
            ctx.fillText(pop.word, 0, -3);

            ctx.font = '800 12px Consolas, monospace';
            ctx.fillStyle = '#090B10';
            ctx.fillText(`${pop.damage} DMG`, 0, 15);
            ctx.restore();
          }

          ctx.restore();

          // Expose deterministic telemetry dataset for zero-readback 60 FPS headless verification!
          const latestProj = sim.projectiles[sim.projectiles.length - 1];
          canvas.dataset.lastDrawMs = (performance.now() - drawT0).toFixed(2);
          canvas.dataset.activeFighter = cfg.fighter.id;
          canvas.dataset.activeState = cfg.stateId;
          canvas.dataset.activeFrame = String(curFrame);
          canvas.dataset.activePhase = p1EvalBoxes.phase;
          canvas.dataset.hitboxCount = String(
            p1BoxesWithProjectiles.hitboxes.length,
          );
          canvas.dataset.hurtboxCount = String(p1ScreenBoxes.hurtboxes.length);
          canvas.dataset.pushboxCount = '1';
          canvas.dataset.invulnerable = p1EvalBoxes.invulnerable ? '1' : '0';
          canvas.dataset.projectileCount = String(sim.projectiles.length);
          canvas.dataset.sparkCount = String(sim.sparks.length);
          canvas.dataset.dummyState = sim.dummyState;
          canvas.dataset.confirmedHits = String(sim.totalConfirmedHits);
          canvas.dataset.visorY = liveVisorPt.y.toFixed(1);
          canvas.dataset.foreheadGemY = liveForeheadGemPt.y.toFixed(1);
          canvas.dataset.chestReactorY = liveChestPt.y.toFixed(1);
          canvas.dataset.frontHandX = liveHandPt.x.toFixed(1);
          canvas.dataset.frontHandY = liveHandPt.y.toFixed(1);
          if (latestProj) {
            canvas.dataset.lastProjX = latestProj.x.toFixed(1);
            canvas.dataset.lastProjY = latestProj.y.toFixed(1);
          }
          canvas.dataset.frontForearmDeg = p1Pose.frontForearmDeg.toFixed(1);
          canvas.dataset.backForearmDeg = p1Pose.backForearmDeg.toFixed(1);
          canvas.dataset.frontShinDeg = p1Pose.frontShinDeg.toFixed(1);
          canvas.dataset.backShinDeg = p1Pose.backShinDeg.toFixed(1);
          canvas.dataset.maxBootSpanU = getLastRenderedMaxBootSpanU().toFixed(3);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const currentBoxes = useMemo(
    () => evaluateFrameBoxes(fighter.id, stateId, displayFrame),
    [fighter.id, stateId, displayFrame],
  );

  const onBlockDisplay =
    frameData.onBlockAdvantage === 'N/A'
      ? 'N/A'
      : frameData.onBlockAdvantage > 0
        ? `+${frameData.onBlockAdvantage}f (Plus)`
        : `${frameData.onBlockAdvantage}f`;

  return (
    <div className="motion-lab-shell" data-testid="stage3-motion-lab">
      {/* 1. 32-FIGHTER ROSTER BAR (8x4 SYMMETRICAL GRID) */}
      <section
        className="comic-panel motion-roster-strip"
        aria-label="Select Fighter Rig"
      >
        <div className="motion-roster-pills">
          {ROSTER.map((f) => (
            <button
              key={f.id}
              type="button"
              data-testid={`motion-fighter-${f.id}`}
              className={`arcade-btn is-small ${
                f.team === 'marvel' ? 'is-marvel' : 'is-dc'
              } ${fighter.id === f.id ? 'is-active' : ''}`}
              onClick={() => {
                setFighterId(f.id);
                if (f.id === dummyFighterId) {
                  setDummyFighterId(f.id === 'doom' ? 'batman' : 'doom');
                }
                simRef.current.frameCursor = 0;
                simRef.current.hitConfirmedThisCycle = false;
                simRef.current.projectileSpawnedThisCycle = false;
                simRef.current.projectiles = [];
                setDisplayFrame(0);
              }}
            >
              {f.name}
            </button>
          ))}
        </div>

        <div className="motion-telemetry-fixed">
          <span
            ref={liveHitstopBadgeRef}
            className="telemetry-pill motion-fixed-pill is-hitstop"
            data-testid="live-hitstop-pill"
          >
            60Hz LIVE
          </span>
          <span
            ref={liveComboBadgeRef}
            className="telemetry-pill motion-fixed-pill is-combo"
            data-testid="live-combo-pill"
          >
            DUMMY HP: 100%
          </span>
          <span
            ref={fpsBadgeRef}
            className="telemetry-pill fps-good motion-fixed-pill is-fps"
            data-testid="motion-fps-badge"
          >
            60 FPS
          </span>
        </div>
      </section>

      {/* 2. MAIN WORKBENCH: 18-STATE SELECTOR | 60 FPS SANDBOX STAGE | COMBAT JUICE SLIDERS */}
      <div className="motion-workbench-grid">
        {/* LEFT COLUMN: ALL 18 CORE FIGHTING STATES */}
        <aside
          className="comic-panel motion-states-sidebar"
          aria-label="18 Fighting States"
        >
          <div className="section-kicker">
            18 ANIMATION STATES // {fighter.name.toUpperCase()}
          </div>
          {STATE_GROUPS.map((grp) => (
            <div key={grp.groupLabel} className="motion-state-group">
              <div className="motion-group-header">{grp.groupLabel}</div>
              <div className="motion-state-buttons">
                {grp.states.map((st) => {
                  const stFd = getFighterStateFrameData(fighter.id, st);
                  return (
                    <button
                      key={st}
                      type="button"
                      data-testid={`motion-state-${st}`}
                      className={`motion-state-btn ${
                        stateId === st ? 'is-active' : ''
                      }`}
                      onClick={() => selectState(st)}
                    >
                      <span className="motion-state-title">
                        {STATE_DISPLAY_LABELS[st]}
                      </span>
                      <span className="motion-state-meta">
                        {stFd.isAttack
                          ? `${stFd.startupFrames}/${stFd.activeFrames}/${stFd.recoveryFrames}f`
                          : `${stFd.totalFrames}f`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* CENTER COLUMN: 60 FPS CANVAS + COLLISION BOX BAR + FRAME-BY-FRAME TIMELINE */}
        <div className="motion-center-column">
          {/* COLLISION BOX & STAGE OVERLAY TOOLBAR (ZERO-WRAP LOCKED FOR SURFACE PRO) */}
          <section className="comic-panel toolbar-strip motion-box-toolbar">
            <div className="toolbar-group motion-nowrap-group">
              <span className="toolbar-label">Boxes:</span>
              <button
                type="button"
                data-testid="toggle-hurtbox"
                className={`arcade-btn is-small box-toggle-btn box-toggle-hurt ${
                  showHurtboxes ? 'is-active' : ''
                }`}
                onClick={() => setShowHurtboxes((v) => !v)}
              >
                ■ Hurt ({currentBoxes.hurtboxes.length})
              </button>
              <button
                type="button"
                data-testid="toggle-hitbox"
                className={`arcade-btn is-small box-toggle-btn box-toggle-hit ${
                  showHitboxes ? 'is-active' : ''
                }`}
                onClick={() => setShowHitboxes((v) => !v)}
              >
                ■ Hit ({currentBoxes.hitboxes.length})
              </button>
              <button
                type="button"
                data-testid="toggle-pushbox"
                className={`arcade-btn is-small box-toggle-btn box-toggle-push ${
                  showPushbox ? 'is-active' : ''
                }`}
                onClick={() => setShowPushbox((v) => !v)}
              >
                ■ Push (1)
              </button>
            </div>

            <div className="toolbar-group motion-nowrap-group">
              <span className="toolbar-label">Stage:</span>
              <select
                data-testid="motion-backdrop-select"
                className="fighter-select motion-backdrop-dropdown"
                value={backdropChoice}
                onChange={(e) =>
                  setBackdropChoice(e.target.value as BackdropChoice)
                }
                aria-label="Motion Lab Backdrop"
              >
                <option value="grid-mat">Metric Grid Mat</option>
                {STAGES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* LIVE 60 FPS SANDBOX STAGE */}
          <section className="comic-panel motion-canvas-frame">
            <canvas
              ref={canvasRef}
              data-testid="motion-lab-canvas"
              className="stage-canvas"
            />
          </section>

          {/* FRAME-BY-FRAME TRANSPORT & 60 FPS COLOR-CODED FRAME STRIP */}
          <section
            className="comic-panel motion-timeline-panel"
            aria-label="Frame Scrubber and Frame Data"
          >
            <div className="motion-transport-row">
              <div className="toolbar-group">
                <button
                  type="button"
                  data-testid="motion-play-pause"
                  className={`arcade-btn is-small ${
                    isPlaying ? 'is-active' : ''
                  }`}
                  onClick={() => setIsPlaying((p) => !p)}
                >
                  {isPlaying ? '❚❚ Pause' : '▶ Play'}
                </button>
                <button
                  type="button"
                  data-testid="motion-step-prev"
                  className="arcade-btn is-small"
                  onClick={() => stepExactFrame(-1)}
                >
                  ◀ -1f
                </button>
                <button
                  type="button"
                  data-testid="motion-step-next"
                  className="arcade-btn is-small"
                  onClick={() => stepExactFrame(1)}
                >
                  +1f ▶
                </button>
                <button
                  type="button"
                  data-testid="motion-reset-frame"
                  className="arcade-btn is-small"
                  onClick={() => jumpToFrame(0)}
                >
                  ↺ Frame 0
                </button>
                <button
                  type="button"
                  data-testid="motion-toggle-loop"
                  className={`arcade-btn is-small ${
                    loopPlayback ? 'is-active' : ''
                  }`}
                  onClick={() => setLoopPlayback((v) => !v)}
                >
                  {loopPlayback ? 'Loop ON' : 'Once'}
                </button>
              </div>

              <div className="toolbar-group">
                {[0.25, 0.5, 1.0].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    data-testid={`motion-speed-${spd}`}
                    className={`arcade-btn is-small ${
                      playbackSpeed === spd ? 'is-active' : ''
                    }`}
                    onClick={() => setPlaybackSpeed(spd)}
                  >
                    {spd}x
                  </button>
                ))}
                <span
                  ref={liveFrameBadgeRef}
                  className="telemetry-pill motion-fixed-pill is-frame"
                  data-testid="live-frame-readout"
                >
                  FRAME {displayFrame + 1} / {frameData.totalFrames}
                </span>
              </div>
            </div>

            {/* 60 FPS STARTUP / ACTIVE / RECOVERY INTERACTIVE BRICK METER */}
            <div
              className="frame-strip-bar"
              data-testid="frame-timeline-strip"
              role="group"
              aria-label="60 FPS Frame Timeline"
            >
              {Array.from({ length: frameData.totalFrames }, (_, idx) => {
                let cellPhase = 'is-neutral';
                if (frameData.isAttack) {
                  if (idx < frameData.startupFrames) cellPhase = 'is-startup';
                  else if (
                    idx <
                    frameData.startupFrames + frameData.activeFrames
                  )
                    cellPhase = 'is-active-hit';
                  else cellPhase = 'is-recovery';
                }
                const isInvuln = Boolean(
                  frameData.invulnWindow &&
                    idx >= frameData.invulnWindow[0] &&
                    idx <= frameData.invulnWindow[1],
                );
                return (
                  <button
                    key={idx}
                    type="button"
                    data-testid={`frame-cell-${idx}`}
                    title={`Frame ${idx + 1} (${cellPhase.replace('is-', '')})`}
                    className={`frame-brick ${cellPhase} ${
                      isInvuln ? 'is-invuln' : ''
                    } ${displayFrame === idx ? 'is-current' : ''}`}
                    onClick={() => jumpToFrame(idx)}
                  />
                );
              })}
            </div>

            <div className="frame-legend-row">
              <span className="legend-chip startup">
                ■ Startup ({frameData.startupFrames}f)
              </span>
              <span className="legend-chip active">
                ■ Active Hitbox ({frameData.activeFrames}f)
              </span>
              <span className="legend-chip recovery">
                ■ Recovery ({frameData.recoveryFrames}f)
              </span>
              <span className="legend-chip invuln">
                □ I-Frames (
                {frameData.invulnWindow
                  ? `f${frameData.invulnWindow[0] + 1}–${frameData.invulnWindow[1] + 1}`
                  : 'None'}
                )
              </span>
              <span className="kbd-hint">
                Shortcuts: [Space] Play/Pause • [ / ] Step 1f • [F] Attack Dummy • [B] Boxes
              </span>
            </div>

            {/* FRAME DATA TELEMETRY CARDS */}
            <div className="framedata-cards-grid" data-testid="framedata-telemetry">
              <div className="fd-stat-card">
                <span>MOVE / INPUT</span>
                <strong>
                  {frameData.label} ({frameData.shortCode})
                </strong>
              </div>
              <div className="fd-stat-card">
                <span>TOTAL / S•A•R</span>
                <strong>
                  {frameData.totalFrames}f ({frameData.startupFrames} /{' '}
                  {frameData.activeFrames} / {frameData.recoveryFrames})
                </strong>
              </div>
              <div className="fd-stat-card">
                <span>ON BLOCK</span>
                <strong>{onBlockDisplay}</strong>
              </div>
              <div className="fd-stat-card">
                <span>DAMAGE (CHIP)</span>
                <strong>
                  {frameData.damage} ({frameData.chipDamage})
                </strong>
              </div>
              <div className="fd-stat-card">
                <span>HIT / BLOCKSTUN</span>
                <strong>
                  {frameData.hitstunFrames}f / {frameData.blockstunFrames}f
                </strong>
              </div>
              <div className="fd-stat-card">
                <span>METER / HITSTOP</span>
                <strong>
                  +{frameData.meterGainOnHit}% • {frameData.hitstopFrames}f Freeze
                </strong>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: TRAINING DUMMY & REAL-TIME COMBAT FEEL ("JUICE") SLIDERS */}
        <aside
          className="comic-panel juice-tuning-sidebar"
          aria-label="Training Dummy and Combat Juice Sliders"
        >
          <div className="section-kicker">
            TRAINING DUMMY & COMBAT JUICE LAB
          </div>

          <button
            type="button"
            data-testid="trigger-dummy-attack"
            className="arcade-btn is-export"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={triggerAttackOnDummy}
          >
            ⚡ TRIGGER ATTACK ON DUMMY!
          </button>

          <div className="juice-control-block">
            <div className="juice-row-between">
              <span className="toolbar-label">Training Dummy:</span>
              <button
                type="button"
                data-testid="toggle-dummy"
                className={`arcade-btn is-small ${
                  dummyEnabled ? 'is-active' : ''
                }`}
                onClick={() => setDummyEnabled((v) => !v)}
              >
                {dummyEnabled ? 'Dummy ON' : 'Solo Rig'}
              </button>
            </div>

            <select
              data-testid="dummy-fighter-select"
              className="fighter-select"
              style={{ minHeight: 38, fontSize: '0.84rem' }}
              value={dummyFighterId}
              onChange={(e) => setDummyFighterId(e.target.value)}
              aria-label="Training Dummy Fighter"
            >
              {ROSTER.map((f) => (
                <option key={f.id} value={f.id}>
                  Dummy: {f.name} ({f.team.toUpperCase()})
                </option>
              ))}
            </select>

            <div className="dummy-pill-toggles">
              <button
                type="button"
                data-testid="dummy-mode-hit"
                className={`arcade-btn is-small ${
                  dummyBehavior === 'take-hit' ? 'is-active' : ''
                }`}
                onClick={() => setDummyBehavior('take-hit')}
              >
                Take Hit
              </button>
              <button
                type="button"
                data-testid="dummy-mode-block"
                className={`arcade-btn is-small ${
                  dummyBehavior === 'auto-block' ? 'is-active' : ''
                }`}
                onClick={() => setDummyBehavior('auto-block')}
              >
                Auto-Block
              </button>
            </div>

            <div className="dummy-pill-toggles">
              {(['close', 'mid', 'far'] as DummyDistance[]).map((dist) => (
                <button
                  key={dist}
                  type="button"
                  data-testid={`dummy-dist-${dist}`}
                  className={`arcade-btn is-small ${
                    dummyDistance === dist ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    setDummyDistance(dist);
                    simRef.current.dummyOffsetX_U = 0;
                  }}
                >
                  {dist.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* REAL-TIME JUICE SLIDERS */}
          <div className="juice-sliders-stack">
            <label className="juice-slider-item">
              <div className="juice-row-between">
                <span>Hitstop Freeze-Frames</span>
                <strong>
                  {Math.round(frameData.hitstopFrames * hitstopMult)}f (
                  {hitstopMult.toFixed(2)}x)
                </strong>
              </div>
              <input
                type="range"
                data-testid="slider-hitstop"
                min={0}
                max={250}
                step={5}
                value={Math.round(hitstopMult * 100)}
                onChange={(e) => setHitstopMult(Number(e.target.value) / 100)}
              />
            </label>

            <label className="juice-slider-item">
              <div className="juice-row-between">
                <span>Micro Screen-Shake</span>
                <strong>
                  {Math.round(frameData.shakeIntensityPx * shakeMult)}px (
                  {shakeMult.toFixed(2)}x)
                </strong>
              </div>
              <input
                type="range"
                data-testid="slider-shake"
                min={0}
                max={250}
                step={5}
                value={Math.round(shakeMult * 100)}
                onChange={(e) => setShakeMult(Number(e.target.value) / 100)}
              />
            </label>

            <label className="juice-slider-item">
              <div className="juice-row-between">
                <span>Hit Sparks & Beam VFX Scale</span>
                <strong>{sparkMult.toFixed(2)}x</strong>
              </div>
              <input
                type="range"
                data-testid="slider-sparks"
                min={0}
                max={250}
                step={5}
                value={Math.round(sparkMult * 100)}
                onChange={(e) => setSparkMult(Number(e.target.value) / 100)}
              />
            </label>

            <label className="juice-slider-item">
              <div className="juice-row-between">
                <span>Projectile / Beam Velocity</span>
                <strong>{projectileSpeedMult.toFixed(2)}x</strong>
              </div>
              <input
                type="range"
                data-testid="slider-projectile"
                min={50}
                max={200}
                step={5}
                value={Math.round(projectileSpeedMult * 100)}
                onChange={(e) =>
                  setProjectileSpeedMult(Number(e.target.value) / 100)
                }
              />
            </label>

            <label className="juice-slider-item">
              <div className="juice-row-between">
                <span>Comic Impact Text Pop</span>
                <strong>
                  {comicTextMult <= 0.05
                    ? 'OFF'
                    : `${comicTextMult.toFixed(2)}x`}
                </strong>
              </div>
              <input
                type="range"
                data-testid="slider-comic-text"
                min={0}
                max={200}
                step={5}
                value={Math.round(comicTextMult * 100)}
                onChange={(e) => setComicTextMult(Number(e.target.value) / 100)}
              />
            </label>
          </div>

          <button
            type="button"
            data-testid="reset-juice-btn"
            className="arcade-btn is-small"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={resetJuiceDefaults}
          >
            ↺ Reset Juice Sliders & Dummy HP
          </button>

          <div className="juice-move-note">
            <strong>{frameData.label}:</strong> {frameData.summary}
            <div style={{ marginTop: 4, color: '#FFD43B' }}>
              VFX: {frameData.vfxCue}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export { FIGHTER_STATE_ORDER };
export default MotionLab;
