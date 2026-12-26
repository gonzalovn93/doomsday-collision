import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ROSTER,
  ROSTER_BY_ID,
  getFightersByTeam,
  type FighterSpec,
} from '../data/roster';
import {
  computeFighterMuzzleAnchorScreen,
  computeFighterUnitPx,
  renderFighter,
} from '../art/fighterRenderer';
import {
  renderFighterPortrait,
  renderVsSplashBanner,
} from '../art/portraitRenderer';
import {
  STAGES,
  STAGES_BY_ID,
  renderParallaxStage,
  type StageId,
} from '../art/stageRenderer';
import {
  ArcadeHud,
  type ComboPopupState,
  type OnomatopoeiaBadge,
  type SuperCutInState,
} from '../ui/ArcadeHud';
import { TouchArcadeControls } from '../ui/TouchArcadeControls';
import {
  evaluateFrameBoxes,
  getFighterStateFrameData,
} from '../engine/frameData';
import {
  projectEvaluatedBoxesToScreen,
  renderActiveProjectileVfx,
  renderCollisionBoxesOverlay,
  renderImpactSparks,
  sampleFighterAnimation,
  type ActiveProjectileInstance,
  type ImpactSparkParticle,
} from '../engine/animator';
import {
  EMPTY_INPUT,
  createCombatMatch,
  stepCombatMatch,
  type AiDifficultyTier,
  type CombatMatchState,
  type GameModeId,
  type MatchEngineConfig,
  type PlayerInputSnapshot,
  type TeamSizeMode,
  type TrainingDummyMode,
} from '../engine/combatEngine';
import {
  ArcadeInputManager,
  type P1KeyboardPreset,
} from '../engine/inputManager';
import { arcadeAudio } from '../engine/arcadeAudio';

type GameScreenId = 'title' | 'select' | 'vs' | 'fight' | 'victory';

interface LadderMatchSpec {
  stageIndex: number;
  title: string;
  foeId: string;
  foePartnerId: string;
  stageId: StageId;
  aiTier: AiDifficultyTier;
  isBoss: boolean;
}

function buildArcadeLadder(
  p1Id: string,
  p1PartnerId?: string,
): LadderMatchSpec[] {
  const bossId = p1Id === 'doom' ? 'doomsday' : 'doom';
  const defaultBossPartner = bossId === 'doom' ? 'doomsday' : 'magneto';
  const bossPartner =
    defaultBossPartner !== p1Id && defaultBossPartner !== p1PartnerId
      ? defaultBossPartner
      : (ROSTER.map((f) => f.id).find(
          (id) => id !== bossId && id !== p1Id && id !== p1PartnerId,
        ) ?? 'supergirl');
  const pool = ROSTER.map((f) => f.id).filter(
    (id) => id !== p1Id && id !== p1PartnerId && id !== bossId,
  );
  const pickFoe = (preferred: string, fallbackIdx: number) =>
    preferred !== p1Id &&
    preferred !== p1PartnerId &&
    preferred !== bossId &&
    preferred !== bossPartner
      ? preferred
      : (pool[fallbackIdx] ?? 'batman');

  return [
    {
      stageIndex: 0,
      title: 'MATCH 1/4 // VANGUARD SCOUT',
      foeId: pickFoe('spider-man', 0),
      foePartnerId: pickFoe('batman', 1),
      stageId: 'metropolis-rooftop',
      aiTier: 'casual',
      isBoss: false,
    },
    {
      stageIndex: 1,
      title: 'MATCH 2/4 // MULTIVERSE RIVAL',
      foeId: pickFoe('wolverine', 3),
      foePartnerId: pickFoe('wonder-woman', 4),
      stageId: 'xmansion-rift',
      aiTier: 'hero',
      isBoss: false,
    },
    {
      stageIndex: 2,
      title: 'MATCH 3/4 // APEX TITANS',
      foeId: pickFoe('hulk', 2),
      foePartnerId: pickFoe('superman', 5),
      stageId: 'emerald-citadel-oa',
      aiTier: 'hero',
      isBoss: false,
    },
    {
      stageIndex: 3,
      title: `FINAL STAGE 4/4 // BOSS ${(ROSTER_BY_ID[bossId]?.name ?? 'DOCTOR DOOM').toUpperCase()}`,
      foeId: bossId,
      foePartnerId: bossPartner,
      stageId: 'battleworld-citadel',
      aiTier: 'doomsday',
      isBoss: true,
    },
  ];
}

function SelectPortraitCard({
  fighter,
  facing,
}: {
  fighter: FighterSpec;
  facing: 1 | -1;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    renderFighterPortrait(ref.current, fighter, {
      facing,
      halftoneMode: true,
      crisisMode: false,
      compact: false,
    });
  }, [fighter, facing]);

  return (
    <canvas
      ref={ref}
      width={320}
      height={180}
      className="select-popin-canvas"
    />
  );
}

function ArenaPreviewPhoto({ stageId }: { stageId: StageId }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    renderParallaxStage(ctx, canvas.width, canvas.height, stageId, {
      cameraX: 0,
      cameraZoom: 0.96,
      timeSec: 2.6,
      dimFactor: 0,
    });
  }, [stageId]);

  return (
    <canvas
      ref={ref}
      width={320}
      height={132}
      data-testid={`arena-photo-canvas-${stageId}`}
      className="arena-photo-canvas"
    />
  );
}

export interface PlayableGameProps {
  studioOpen?: boolean;
  onToggleStudio?: () => void;
}

export function PlayableGame({
  studioOpen = false,
  onToggleStudio,
}: PlayableGameProps = {}): React.JSX.Element {
  const [screen, setScreen] = useState<GameScreenId>('title');
  const [mode, setMode] = useState<GameModeId>('vs-cpu');
  const [teamSize, setTeamSize] = useState<TeamSizeMode>('1v1');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficultyTier>('hero');
  const [cpuSpectate, setCpuSpectate] = useState<boolean>(false);

  // Roster & Arena Selection
  const [p1Id, setP1Id] = useState<string>('cyclops');
  const [p1PartnerId, setP1PartnerId] = useState<string>('torch');
  const [p2Id, setP2Id] = useState<string>('batman');
  const [p2PartnerId, setP2PartnerId] = useState<string>('superman');
  const [selectSlot, setSelectSlot] = useState<
    'p1' | 'p1-partner' | 'p2' | 'p2-partner'
  >('p1');
  const [stageId, setStageId] = useState<StageId>('battleworld-citadel');

  // Arcade Ladder Campaign State
  const [ladderIndex, setLadderIndex] = useState<number>(0);
  const ladder = useMemo(
    () =>
      buildArcadeLadder(
        p1Id,
        teamSize === '2v2' ? p1PartnerId : undefined,
      ),
    [p1Id, p1PartnerId, teamSize],
  );

  // Training Dojo Options
  const [trainInfiniteMeter, setTrainInfiniteMeter] = useState<boolean>(true);
  const [trainAutoRefillHp, setTrainAutoRefillHp] = useState<boolean>(true);
  const [trainShowBoxes, setTrainShowBoxes] = useState<boolean>(true);
  const [trainDummyMode, setTrainDummyMode] =
    useState<TrainingDummyMode>('stand');

  // Audio, Controls & Pause UI State
  const [sfxOn, setSfxOn] = useState<boolean>(true);
  const [bgmOn, setBgmOn] = useState<boolean>(false);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [showControlsGuide, setShowControlsGuide] = useState<boolean>(false);
  const [p1KbPreset, setP1KbPreset] = useState<P1KeyboardPreset>(() =>
    new ArcadeInputManager().getPreset(),
  );

  // Live HUD Mirror State (throttled sync from 60Hz matchRef for React HUD overlay)
  const [hudState, setHudState] = useState<{
    p1Id: string;
    p2Id: string;
    p1Hp: number;
    p1RedHp: number;
    p2Hp: number;
    p2RedHp: number;
    p1Meter: number;
    p2Meter: number;
    p1RoundsWon: number;
    p2RoundsWon: number;
    timerSeconds: number;
    bannerText: string | null;
    combo: ComboPopupState | null;
    onomatopoeias: OnomatopoeiaBadge[];
    superCutIn: SuperCutInState | null;
    koActive: boolean;
    p1Partner: { fighterId: string; hp: number; ready: boolean } | null;
    p2Partner: { fighterId: string; hp: number; ready: boolean } | null;
    p1Spec3Left: number;
    p2Spec3Left: number;
    p1SuperLeft: number;
    p2SuperLeft: number;
    p2MaxSuper: number;
    p1FrameInfo: string;
  }>({
    p1Id: 'cyclops',
    p2Id: 'batman',
    p1Hp: 100,
    p1RedHp: 100,
    p2Hp: 100,
    p2RedHp: 100,
    p1Meter: 100,
    p2Meter: 100,
    p1RoundsWon: 0,
    p2RoundsWon: 0,
    timerSeconds: 99,
    bannerText: 'ROUND 1 // READY?',
    combo: null,
    onomatopoeias: [],
    superCutIn: null,
    koActive: false,
    p1Partner: null,
    p2Partner: null,
    p1Spec3Left: 3,
    p2Spec3Left: 3,
    p1SuperLeft: 2,
    p2SuperLeft: 2,
    p2MaxSuper: 2,
    p1FrameInfo: 'IDLE',
  });

  const titleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fightCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const victoryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const canvasSizeRef = useRef<{ w: number; h: number }>({ w: 1024, h: 540 });

  const inputManagerRef = useRef<ArcadeInputManager>(new ArcadeInputManager());
  const touchInputRef = useRef<PlayerInputSnapshot>({ ...EMPTY_INPUT });
  const scriptOverrideP1Ref = useRef<PlayerInputSnapshot | null>(null);
  const matchRef = useRef<CombatMatchState | null>(null);

  const marvelFighters = useMemo(() => getFightersByTeam('marvel'), []);
  const dcFighters = useMemo(() => getFightersByTeam('dc'), []);

  // Attach keyboard/gamepad listener on mount
  useEffect(() => {
    const mgr = inputManagerRef.current;
    mgr.attach();
    return () => {
      mgr.detach();
      arcadeAudio.stopBgmLoop();
    };
  }, []);

  // Expose optional headless test hook on window for deterministic match-loop verification
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      __doomsdayTest?: {
        setP1Input: (inp: Partial<PlayerInputSnapshot> | null) => void;
        grantFullMeter: () => void;
        setOpponentHp: (hp: number) => void;
        prepareFinisher: (hp: number) => void;
        getMatchState: () => CombatMatchState | null;
      };
    };
    win.__doomsdayTest = {
      setP1Input: (inp) => {
        scriptOverrideP1Ref.current = inp
          ? { ...EMPTY_INPUT, ...inp }
          : null;
      },
      grantFullMeter: () => {
        if (matchRef.current) {
          matchRef.current.p1.meter = 300;
        }
      },
      setOpponentHp: (hp: number) => {
        if (matchRef.current) {
          matchRef.current.p2.hp = hp;
          matchRef.current.p2.redHp = hp;
          if (matchRef.current.p2.partner) {
            matchRef.current.p2.partner.hp = 0;
          }
        }
      },
      prepareFinisher: (hp: number) => {
        const m = matchRef.current;
        if (!m) return;
        m.p1.meter = 300;
        m.p1.superUsesLeft = Math.max(1, m.p1.superUsesLeft);
        m.p1.superCooldownFrames = 0;
        m.p1.stateId = 'idle';
        m.p1.frameCursor = 0;
        m.p1.stunRemaining = 0;
        m.p1.yU = 0;
        m.p1.vyU = 0;
        m.p1.xU = -0.55;
        m.p1.facing = 1;

        m.p2.hp = hp;
        m.p2.redHp = hp;
        if (m.p2.partner) {
          m.p2.partner.hp = 0;
        }
        m.p2.stateId = 'idle';
        m.p2.frameCursor = 0;
        m.p2.stunRemaining = 0;
        m.p2.yU = 0;
        m.p2.vyU = 0;
        m.p2.xU = 0.55;
        m.p2.facing = -1;
      },
      getMatchState: () => matchRef.current,
    };
    return () => {
      delete win.__doomsdayTest;
    };
  }, []);

  // Sync live Training Options into active match config
  useEffect(() => {
    if (matchRef.current && matchRef.current.config.mode === 'training') {
      matchRef.current.config.trainingOptions = {
        infiniteMeter: trainInfiniteMeter,
        autoRefillHp: trainAutoRefillHp,
        showHitboxes: trainShowBoxes,
        dummyMode: trainDummyMode,
      };
      if (trainDummyMode === 'cpu-spar') {
        matchRef.current.p2.meter = Math.min(100, matchRef.current.p2.meter);
        matchRef.current.p2.maxSuperUses = 1;
        matchRef.current.p2.superUsesLeft = Math.min(
          1,
          matchRef.current.p2.superUsesLeft,
        );
      }
    }
  }, [trainInfiniteMeter, trainAutoRefillHp, trainShowBoxes, trainDummyMode]);

  const activeOpponentId =
    mode === 'arcade' ? (ladder[ladderIndex]?.foeId ?? 'doom') : p2Id;
  const activeOpponentPartnerId =
    mode === 'arcade'
      ? (ladder[ladderIndex]?.foePartnerId ?? 'magneto')
      : p2PartnerId;
  const activeArenaId: StageId =
    mode === 'arcade'
      ? (ladder[ladderIndex]?.stageId ?? 'battleworld-citadel')
      : stageId;

  const p1Spec = ROSTER_BY_ID[p1Id] ?? ROSTER[0]!;
  const p2Spec = ROSTER_BY_ID[activeOpponentId] ?? ROSTER[6]!;
  const stageSpec = STAGES_BY_ID[activeArenaId] ?? STAGES[0]!;

  const launchFightMatch = useCallback(
    (overrideLadderIdx?: number) => {
      const idx = overrideLadderIdx ?? ladderIndex;
      const ladMatch = ladder[idx] ?? ladder[0]!;
      const resolvedStage: StageId =
        mode === 'arcade' ? ladMatch.stageId : stageId;
      const resolvedP2 = mode === 'arcade' ? ladMatch.foeId : p2Id;
      const resolvedP2Partner =
        mode === 'arcade' ? ladMatch.foePartnerId : p2PartnerId;
      const resolvedAi: AiDifficultyTier =
        mode === 'arcade' ? ladMatch.aiTier : aiDifficulty;

      const cfg: MatchEngineConfig = {
        mode,
        teamSize,
        stageId: resolvedStage,
        p1FighterId: p1Id,
        p1PartnerId,
        p2FighterId: resolvedP2,
        p2PartnerId: resolvedP2Partner,
        aiDifficulty: resolvedAi,
        p1IsCpu: mode === 'vs-cpu' && cpuSpectate,
        p2IsCpu: mode === 'arcade' || mode === 'vs-cpu',
        isBossMatch: mode === 'arcade' && ladMatch.isBoss,
        trainingOptions: {
          infiniteMeter: trainInfiniteMeter,
          autoRefillHp: trainAutoRefillHp,
          showHitboxes: trainShowBoxes,
          dummyMode: trainDummyMode,
        },
      };

      matchRef.current = createCombatMatch(cfg);
      arcadeAudio.setStageTheme(resolvedStage);
      if (bgmOn) {
        arcadeAudio.setBgmEnabled(true, resolvedStage);
      }
      setIsPaused(false);
      setScreen('fight');
    },
    [
      ladderIndex,
      ladder,
      mode,
      stageId,
      p2Id,
      p2PartnerId,
      aiDifficulty,
      teamSize,
      p1Id,
      p1PartnerId,
      cpuSpectate,
      trainInfiniteMeter,
      trainAutoRefillHp,
      trainShowBoxes,
      trainDummyMode,
      bgmOn,
    ],
  );

  // Render VS Collision Splash Banner & Auto-Advance into Fight!
  useEffect(() => {
    if (screen !== 'vs') return;
    if (vsCanvasRef.current) {
      renderVsSplashBanner(vsCanvasRef.current, p1Spec, p2Spec, {
        halftoneMode: true,
        crisisMode: mode === 'arcade' && Boolean(ladder[ladderIndex]?.isBoss),
      });
    }
    const timer = window.setTimeout(() => {
      launchFightMatch();
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [screen, p1Spec, p2Spec, mode, ladder, ladderIndex, launchFightMatch]);

  // Cache active canvas bounding box via ResizeObserver (zero forced reflow inside rAF!)
  useEffect(() => {
    const el =
      screen === 'title'
        ? titleCanvasRef.current
        : screen === 'fight'
          ? fightCanvasRef.current
          : screen === 'victory'
            ? victoryCanvasRef.current
            : null;
    if (!el) return;
    const sync = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvasSizeRef.current = {
          w: Math.max(360, Math.round(rect.width)),
          h: Math.max(280, Math.round(rect.height)),
        };
      }
    };
    sync();
    const obs = new ResizeObserver(sync);
    obs.observe(el);
    return () => obs.disconnect();
  }, [screen]);

  // Master 60 FPS Fixed-Timestep Loop for Title, Live Fight & Victory Screens
  useEffect(() => {
    if (screen === 'select' || screen === 'vs') return;

    let rafId = 0;
    let lastTs = performance.now();
    let accum60 = 0;
    let fpsFrames = 0;
    let fpsStart = lastTs;
    let attractTime = 0;
    let hudSyncTick = 0;

    const tick = (now: number) => {
      const gapMs = now - lastTs;
      lastTs = now;
      const clampedMs = Math.min(50, Math.max(0, gapMs));
      accum60 += clampedMs / (1000 / 60);
      attractTime += clampedMs / 1000;

      if (gapMs > 160) {
        fpsFrames = 0;
        fpsStart = now;
      } else {
        fpsFrames += 1;
        if (now - fpsStart >= 500) {
          const fps = Math.min(
            60,
            Math.max(1, Math.round((fpsFrames * 1000) / (now - fpsStart))),
          );
          if (fpsPillRef.current) {
            fpsPillRef.current.textContent = `${fps} FPS`;
          }
          fpsFrames = 0;
          fpsStart = now;
        }
      }

      if (screen === 'fight' && matchRef.current) {
        const match = matchRef.current;
        let steps = Math.min(3, Math.floor(accum60));
        if (steps > 0) {
          accum60 -= steps;
        }
        if (isPaused) {
          steps = 0;
          accum60 = 0;
        }

        while (steps > 0) {
          steps -= 1;
          const sampled = inputManagerRef.current.sampleInputs(
            match.config.mode === 'local-2p',
            touchInputRef.current,
          );
          const p1Effective = scriptOverrideP1Ref.current ?? sampled.p1;
          stepCombatMatch(match, p1Effective, sampled.p2);

          // Drain procedural Web Audio queue!
          while (match.audioQueue.length > 0) {
            const ev = match.audioQueue.shift()!;
            if (ev.type === 'hit') arcadeAudio.playHitImpact(ev.severity);
            else if (ev.type === 'block') arcadeAudio.playBlockClank();
            else if (ev.type === 'projectile')
              arcadeAudio.playProjectileCue(ev.kind);
            else if (ev.type === 'jump') arcadeAudio.playJump();
            else if (ev.type === 'dash') arcadeAudio.playDash();
            else if (ev.type === 'announcer')
              arcadeAudio.playAnnouncerCue(ev.cue);
          }
        }

        // Transition automatically to Victory Screen once match-over settles!
        if (match.phase === 'match-over') {
          setScreen('victory');
          return;
        }

        hudSyncTick += 1;
        if (hudSyncTick % 3 === 0) {
          const p1Fd = getFighterStateFrameData(
            match.p1.fighterId,
            match.p1.stateId,
          );
          const advStr =
            match.p1.lastMoveAdvantage !== null
              ? ` | Adv: ${match.p1.lastMoveAdvantage >= 0 ? '+' : ''}${match.p1.lastMoveAdvantage}f`
              : '';
          setHudState({
            p1Id: match.p1.fighterId,
            p2Id: match.p2.fighterId,
            p1Hp: match.p1.hp,
            p1RedHp: match.p1.redHp,
            p2Hp: match.p2.hp,
            p2RedHp: match.p2.redHp,
            p1Meter: match.p1.meter,
            p2Meter: match.p2.meter,
            p1RoundsWon: match.p1.roundsWon,
            p2RoundsWon: match.p2.roundsWon,
            timerSeconds: Math.ceil(match.roundTimerFrames / 60),
            bannerText: match.bannerText,
            combo: match.activeCombo
              ? {
                  side: match.activeCombo.attackerSide,
                  hits: match.activeCombo.hits,
                  damage: match.activeCombo.damage,
                  callout: match.activeCombo.callout,
                }
              : null,
            onomatopoeias: match.splats.slice(-3).map((sl) => ({
              id: sl.id,
              word: sl.word,
              xPct: Math.max(18, Math.min(82, 50 + (sl.xU / 1.8) * 38)),
              yPct: Math.max(24, Math.min(68, 76 - sl.yU * 45)),
              fillHex: sl.fillHex,
              textHex: sl.textHex,
              rotateDeg: ((sl.id % 5) - 2) * 5,
            })),
            superCutIn: match.superCutIn
              ? {
                  side: match.superCutIn.side,
                  fighter:
                    ROSTER_BY_ID[match.superCutIn.fighterId] ?? ROSTER[0]!,
                  superName: match.superCutIn.superName,
                }
              : null,
            koActive:
              match.phase === 'ko-freeze' && match.bannerText === 'K.O.!!',
            p1Partner: match.p1.partner
              ? {
                  fighterId: match.p1.partner.fighterId,
                  hp: match.p1.partner.hp,
                  ready:
                    match.p1.partner.hp > 0 &&
                    match.p1.partner.cooldownFrames === 0,
                }
              : null,
            p2Partner: match.p2.partner
              ? {
                  fighterId: match.p2.partner.fighterId,
                  hp: match.p2.partner.hp,
                  ready:
                    match.p2.partner.hp > 0 &&
                    match.p2.partner.cooldownFrames === 0,
                }
              : null,
            p1Spec3Left: match.p1.special3UsesLeft,
            p2Spec3Left: match.p2.special3UsesLeft,
            p1SuperLeft: match.p1.superUsesLeft,
            p2SuperLeft: match.p2.superUsesLeft,
            p2MaxSuper: match.p2.maxSuperUses,
            p1FrameInfo: `${match.p1.stateId.toUpperCase()} (f${String(Math.floor(match.p1.frameCursor) + 1).padStart(2, '0')}/${String(p1Fd.totalFrames).padStart(2, '0')} • S${p1Fd.startupFrames}/A${p1Fd.activeFrames}/R${p1Fd.recoveryFrames}${advStr})`,
          });
        }
      }

      // Render Active Canvas
      const canvas =
        screen === 'title'
          ? titleCanvasRef.current
          : screen === 'fight'
            ? fightCanvasRef.current
            : victoryCanvasRef.current;

      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const { w, h } = canvasSizeRef.current;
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

          if (screen === 'title') {
            renderParallaxStage(ctx, w, h, 'battleworld-citadel', {
              cameraX: Math.sin(attractTime * 0.35) * 0.4,
              cameraZoom: 1.03,
              timeSec: attractTime,
              dimFactor: 0.45,
            });
            const riftG = ctx.createLinearGradient(0, 0, w, h);
            riftG.addColorStop(0, 'rgba(226, 54, 54, 0.32)');
            riftG.addColorStop(0.5, 'rgba(255, 212, 59, 0.14)');
            riftG.addColorStop(1, 'rgba(22, 119, 255, 0.34)');
            ctx.fillStyle = riftG;
            ctx.fillRect(0, 0, w, h);

            const gY = Math.round(h * 0.88);
            const unit = Math.min(218, h * 0.48);
            renderFighter(ctx, ROSTER_BY_ID.doom ?? ROSTER[0]!, {
              timeSec: attractTime,
              facing: 1,
              groundX: Math.round(w * 0.085),
              groundY: gY,
              baseUnitPx: unit,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: 'dramatic-rim',
            });
            renderFighter(ctx, ROSTER_BY_ID.superman ?? ROSTER[5]!, {
              timeSec: attractTime + 0.4,
              facing: -1,
              groundX: Math.round(w * 0.915),
              groundY: gY,
              baseUnitPx: unit,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: 'cosmic-backlight',
            });
          } else if (screen === 'fight' && matchRef.current) {
            const match = matchRef.current;
            const shakeX =
              match.shakePx > 0
                ? Math.sin(now * 1.9) * match.shakePx
                : 0;
            const shakeY =
              match.shakePx > 0
                ? Math.cos(now * 2.3) * match.shakePx * 0.7
                : 0;
            ctx.translate(shakeX, shakeY);

            const { groundY, cameraOffsetPx } = renderParallaxStage(
              ctx,
              w,
              h,
              match.config.stageId,
              {
                cameraX: match.cameraX,
                cameraZoom: match.cameraZoom,
                timeSec: match.tickCount / 60,
                dimFactor:
                  match.phase === 'super-freeze'
                    ? 0.74
                    : match.phase === 'ko-freeze'
                      ? 0.45
                      : 0,
              },
            );

            const baseUnitPx = Math.min(248, h * 0.49) * match.cameraZoom;
            const worldCenterPx = w * 0.5 - cameraOffsetPx * 0.55;
            const worldScalePx = Math.min(w * 0.25, baseUnitPx * 1.16);

            const toScreenX = (xU: number) => Math.round(worldCenterPx + xU * worldScalePx);
            const toScreenY = (yU: number) => Math.round(groundY - yU * baseUnitPx);

            // Render Active 2v2 Assist Strikers if on stage!
            for (const fighterRun of [match.p1, match.p2]) {
              const part = fighterRun.partner;
              if (part && part.activeOnStage) {
                const partSpec = ROSTER_BY_ID[part.fighterId] ?? ROSTER[0]!;
                const partPose = sampleFighterAnimation(
                  partSpec,
                  'special_1',
                  part.frameCursor,
                );
                renderFighter(ctx, partSpec, {
                  timeSec: match.tickCount / 60,
                  facing: part.facing,
                  groundX: toScreenX(part.xU),
                  groundY: toScreenY(part.yU),
                  baseUnitPx: baseUnitPx * 0.96,
                  silhouetteMode: false,
                  halftoneMode: true,
                  lightingPreset: 'cosmic-backlight',
                  poseOverride: partPose,
                });
              }
            }

            // Render P1 and P2 Fighters
            const p1F = ROSTER_BY_ID[match.p1.fighterId] ?? ROSTER[0]!;
            const p2F = ROSTER_BY_ID[match.p2.fighterId] ?? ROSTER[6]!;

            const buildRenderPose = (
              spec: FighterSpec,
              rt: typeof match.p1,
            ) => {
              const sampled = sampleFighterAnimation(
                spec,
                rt.stateId,
                Math.floor(rt.frameCursor),
                rt.spring,
              );
              if (rt.crouching && rt.yU <= 0.01) {
                return {
                  ...sampled,
                  squashX: 1.06,
                  squashY: 0.84,
                  torsoTiltDeg: sampled.torsoTiltDeg + 12,
                };
              }
              return sampled;
            };

            const p1Pose = buildRenderPose(p1F, match.p1);
            const p2Pose = buildRenderPose(p2F, match.p2);
            const p1Gx = toScreenX(match.p1.xU);
            const p1Gy = toScreenY(match.p1.yU);
            const p2Gx = toScreenX(match.p2.xU);
            const p2Gy = toScreenY(match.p2.yU);

            renderFighter(ctx, p2F, {
              timeSec: match.tickCount / 60 + 0.3,
              facing: match.p2.facing,
              groundX: p2Gx,
              groundY: p2Gy,
              baseUnitPx,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset:
                match.p2.hp <= 25 || match.config.isBossMatch
                  ? 'low-hp-crisis'
                  : 'dramatic-rim',
              poseOverride: p2Pose,
            });

            renderFighter(ctx, p1F, {
              timeSec: match.tickCount / 60,
              facing: match.p1.facing,
              groundX: p1Gx,
              groundY: p1Gy,
              baseUnitPx,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset:
                match.p1.hp <= 25 ? 'low-hp-crisis' : 'dramatic-rim',
              poseOverride: p1Pose,
            });

            // Render Active Projectiles / Beams / Hard-Light Constructs anchored to live visor/hands!
            for (const pr of match.projectiles) {
              const ownerRt = pr.ownerSide === 'p1' ? match.p1 : match.p2;
              const ownerSpec =
                ROSTER_BY_ID[pr.fighterId] ??
                (pr.ownerSide === 'p1' ? p1F : p2F);
              const ownerPose = pr.ownerSide === 'p1' ? p1Pose : p2Pose;
              const ownerGx = pr.ownerSide === 'p1' ? p1Gx : p2Gx;
              const ownerGy = pr.ownerSide === 'p1' ? p1Gy : p2Gy;
              const uPx = computeFighterUnitPx(ownerSpec, baseUnitPx);

              let px = toScreenX(pr.xU);
              let py = toScreenY(pr.yU);
              const handTether = computeFighterMuzzleAnchorScreen(
                ownerSpec,
                ownerGx,
                ownerGy,
                baseUnitPx,
                ownerRt.facing,
                match.tickCount / 60,
                ownerPose,
                'front-hand',
              );

              if (pr.followAnchor && ownerRt.fighterId === pr.fighterId) {
                const locked = computeFighterMuzzleAnchorScreen(
                  ownerSpec,
                  ownerGx,
                  ownerGy,
                  baseUnitPx,
                  ownerRt.facing,
                  match.tickCount / 60,
                  ownerPose,
                  pr.anchor,
                );
                px = locked.x;
                py = locked.y;
              }

              const vfxInst: ActiveProjectileInstance = {
                id: pr.id,
                ownerSide: pr.ownerSide,
                kind: pr.kind,
                anchor: pr.anchor,
                followAnchor: pr.followAnchor,
                originOffsetX_U: 0,
                originOffsetY_U: 0,
                x: px,
                y: py,
                tetherOriginX: handTether.x,
                tetherOriginY: handTether.y,
                vxPxPerFrame: pr.vxU * worldScalePx,
                facing: pr.facing,
                widthPx: pr.widthU * uPx,
                heightPx: pr.heightU * uPx,
                ageFrames: pr.ageFrames,
                maxFrames: pr.maxFrames,
                primaryHex: pr.primaryHex,
                secondaryHex: pr.secondaryHex,
                damage: pr.damage,
                hitstopFrames: pr.hitstopFrames,
                hitstunFrames: pr.hitstunFrames,
                blockstunFrames: pr.blockstunFrames,
                knockbackU: pr.knockbackU,
                launchVelocityU: pr.launchVelocityU,
                causesKnockdown: pr.causesKnockdown,
                shakeIntensityPx: pr.shakeIntensityPx,
                onomatopoeia: pr.onomatopoeia,
                hasHit: pr.hasHit,
              };
              renderActiveProjectileVfx(ctx, vfxInst, 1.0);
            }

            // Optional Training Mode Hitbox / Hurtbox / Pushbox Overlay!
            if (
              match.config.mode === 'training' &&
              match.config.trainingOptions?.showHitboxes
            ) {
              const p1U = computeFighterUnitPx(p1F, baseUnitPx);
              const p2U = computeFighterUnitPx(p2F, baseUnitPx);
              const p1Ev = evaluateFrameBoxes(
                p1F.id,
                match.p1.stateId,
                Math.floor(match.p1.frameCursor),
              );
              const p2Ev = evaluateFrameBoxes(
                p2F.id,
                match.p2.stateId,
                Math.floor(match.p2.frameCursor),
              );
              renderCollisionBoxesOverlay(
                ctx,
                projectEvaluatedBoxesToScreen(
                  p1Ev,
                  p1Gx,
                  p1Gy,
                  p1U,
                  match.p1.facing,
                ),
                { showPushbox: true, showHurtboxes: true, showHitboxes: true },
                p1Ev.invulnerable,
              );
              renderCollisionBoxesOverlay(
                ctx,
                projectEvaluatedBoxesToScreen(
                  p2Ev,
                  p2Gx,
                  p2Gy,
                  p2U,
                  match.p2.facing,
                ),
                { showPushbox: true, showHurtboxes: true, showHitboxes: true },
                p2Ev.invulnerable,
              );
            }

            // Map world-space Hit Sparks to Screen Pixels
            const screenSparks: ImpactSparkParticle[] = match.sparks.map(
              (sp) => ({
                ...sp,
                x: toScreenX(sp.x),
                y: toScreenY(sp.y),
                vx: sp.vx * worldScalePx,
                vy: -sp.vy * baseUnitPx,
                size: sp.size * baseUnitPx,
              }),
            );
            renderImpactSparks(ctx, screenSparks);

            // Deterministic telemetry attributes for headless Stage 4 verification!
            canvas.dataset.phase = match.phase;
            canvas.dataset.round = String(match.roundNumber);
            canvas.dataset.p1Hp = match.p1.hp.toFixed(1);
            canvas.dataset.p2Hp = match.p2.hp.toFixed(1);
            canvas.dataset.p1Meter = String(Math.round(match.p1.meter));
            canvas.dataset.p2Meter = String(Math.round(match.p2.meter));
            canvas.dataset.p1State = match.p1.stateId;
            canvas.dataset.p2State = match.p2.stateId;
            canvas.dataset.p1X = match.p1.xU.toFixed(3);
            canvas.dataset.p2X = match.p2.xU.toFixed(3);
            canvas.dataset.audioEvents = String(
              arcadeAudio.getSynthesizedEventCount(),
            );
          } else if (screen === 'victory') {
            const match = matchRef.current;
            const winSide = match?.winnerSide ?? 'p1';
            const champId =
              winSide === 'p1'
                ? (match?.p1.fighterId ?? p1Id)
                : (match?.p2.fighterId ?? activeOpponentId);
            const champSpec = ROSTER_BY_ID[champId] ?? ROSTER[0]!;

            renderParallaxStage(ctx, w, h, activeArenaId, {
              cameraX: -0.22,
              cameraZoom: 1.06,
              timeSec: attractTime,
              dimFactor: 0.48,
            });

            const vx = w * 0.28;
            const vy = h * 0.54;
            ctx.fillStyle = 'rgba(255, 212, 59, 0.14)';
            for (let r = 0; r < 14; r += 1) {
              const a0 = attractTime * 0.35 + (r / 14) * Math.PI * 2;
              const a1 = a0 + 0.11;
              ctx.beginPath();
              ctx.moveTo(vx, vy);
              ctx.lineTo(vx + Math.cos(a0) * w, vy + Math.sin(a0) * w);
              ctx.lineTo(vx + Math.cos(a1) * w, vy + Math.sin(a1) * w);
              ctx.closePath();
              ctx.fill();
            }

            const winPose = sampleFighterAnimation(
              champSpec,
              'victory',
              Math.floor(attractTime * 45) % 72,
            );
            renderFighter(ctx, champSpec, {
              timeSec: attractTime,
              facing: 1,
              groundX: Math.round(w * 0.28),
              groundY: Math.round(h * 0.88),
              baseUnitPx: Math.min(280, h * 0.6),
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: 'dramatic-rim',
              poseOverride: winPose,
            });
          }

          ctx.restore();
          canvas.dataset.lastDrawMs = (performance.now() - drawT0).toFixed(2);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [screen, isPaused, p1Id, activeOpponentId, activeArenaId]);

  const assignFighterSelection = (chosenId: string) => {
    arcadeAudio.playUiTick();
    if (selectSlot === 'p1') {
      setP1Id(chosenId);
      if (teamSize === '2v2') setSelectSlot('p1-partner');
      else if (mode !== 'arcade') setSelectSlot('p2');
    } else if (selectSlot === 'p1-partner') {
      if (chosenId !== p1Id) setP1PartnerId(chosenId);
      if (mode !== 'arcade') setSelectSlot('p2');
    } else if (selectSlot === 'p2') {
      setP2Id(chosenId);
      if (teamSize === '2v2') setSelectSlot('p2-partner');
    } else if (selectSlot === 'p2-partner') {
      if (chosenId !== p2Id) setP2PartnerId(chosenId);
    }
  };

  const hudP1Spec = ROSTER_BY_ID[hudState.p1Id] ?? p1Spec;
  const hudP2Spec = ROSTER_BY_ID[hudState.p2Id] ?? p2Spec;
  const matchWinnerSide = matchRef.current?.winnerSide ?? 'p1';
  const matchWinnerSpec =
    matchWinnerSide === 'p1'
      ? (ROSTER_BY_ID[matchRef.current?.p1.fighterId ?? p1Id] ?? p1Spec)
      : (ROSTER_BY_ID[matchRef.current?.p2.fighterId ?? activeOpponentId] ??
        p2Spec);

  return (
    <div className="playable-game-shell" data-testid="stage4-playable-game">
      {/* ARCADE CABINET TOP UTILITY BAR */}
      <section
        className="comic-panel playable-cabinet-topbar"
        aria-label="Arcade Cabinet Controls"
      >
        <div className="toolbar-group">
          <button
            type="button"
            data-testid="nav-title-btn"
            className={`arcade-btn is-small cabinet-fixed-btn is-nav ${
              screen === 'title' ? 'is-active' : ''
            }`}
            onClick={() => {
              arcadeAudio.playUiTick();
              setScreen('title');
            }}
          >
            ★ Modes Hub
          </button>
          <button
            type="button"
            data-testid="nav-select-btn"
            className={`arcade-btn is-small cabinet-fixed-btn is-select ${
              screen === 'select' ? 'is-active' : ''
            }`}
            onClick={() => {
              arcadeAudio.playUiTick();
              setScreen('select');
            }}
          >
            Character Select
          </button>
          <span
            className="telemetry-pill playable-mode-pill"
            data-testid="cabinet-mode-pill"
          >
            MODE: {mode.toUpperCase()} ({teamSize})
          </span>
          {mode === 'arcade' && (
            <span
              className="telemetry-pill playable-ladder-pill"
              data-testid="cabinet-ladder-pill"
            >
              {ladder[ladderIndex]?.title}
            </span>
          )}
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            data-testid="toggle-sfx-btn"
            className={`arcade-btn is-small cabinet-fixed-btn is-sfx ${
              sfxOn ? 'is-active' : ''
            }`}
            onClick={() => {
              const next = !sfxOn;
              setSfxOn(next);
              arcadeAudio.setSfxEnabled(next);
            }}
          >
            {sfxOn ? '🔊 SFX ON' : '🔇 SFX OFF'}
          </button>
          <button
            type="button"
            data-testid="toggle-bgm-btn"
            className={`arcade-btn is-small cabinet-fixed-btn is-bgm ${
              bgmOn ? 'is-export' : ''
            }`}
            onClick={() => {
              const next = !bgmOn;
              setBgmOn(next);
              arcadeAudio.setBgmEnabled(next, activeArenaId);
            }}
          >
            {bgmOn ? '🎵 BGM ON' : '🎵 BGM OFF'}
          </button>
          <button
            type="button"
            data-testid="toggle-touch-pad-btn"
            className={`arcade-btn is-small cabinet-fixed-btn is-touch ${
              showTouchControls ? 'is-active' : ''
            }`}
            onClick={() => setShowTouchControls((v) => !v)}
          >
            {showTouchControls ? '📱 Touch Pad ON' : '📱 Touch Pad'}
          </button>
          <button
            type="button"
            data-testid="toggle-controls-guide-btn"
            className={`arcade-btn is-small cabinet-fixed-btn is-ctrl ${
              showControlsGuide ? 'is-active' : ''
            }`}
            onClick={() => setShowControlsGuide((v) => !v)}
          >
            🎮 Controls
          </button>
          {onToggleStudio && (
            <button
              type="button"
              data-testid="toggle-studio-suite-btn"
              className={`arcade-btn is-small cabinet-fixed-btn is-studio ${
                studioOpen ? 'is-active' : ''
              }`}
              onClick={onToggleStudio}
            >
              {studioOpen ? '🛠 Studio ON' : '🛠 Studio'}
            </button>
          )}
          {screen === 'fight' && (
            <button
              type="button"
              data-testid="toggle-pause-btn"
              className={`arcade-btn is-small cabinet-fixed-btn is-pause ${
                isPaused ? 'is-active' : ''
              }`}
              onClick={() => setIsPaused((p) => !p)}
            >
              {isPaused ? '▶ Resume' : '❚❚ Pause'}
            </button>
          )}
          <span
            ref={fpsPillRef}
            className="telemetry-pill fps-good motion-fixed-pill is-fps"
            data-testid="stage4-fps-badge"
          >
            60 FPS
          </span>
        </div>
      </section>

      {/* COLLAPSIBLE KEYBOARD / GAMEPAD / TOUCH CONTROLS CHEAT-SHEET */}
      {showControlsGuide && (
        <section
          className="comic-panel controls-guide-drawer"
          data-testid="controls-guide-drawer"
        >
          <div className="controls-drawer-header">
            <div className="controls-preset-row">
              <strong style={{ color: '#3EFF8F' }}>1P KEYBOARD LAYOUT:</strong>
              {(
                [
                  ['auto', '⚡ AUTO (Arrows ⇄ WASD)'],
                  ['arrows-asd', '⬅⬆⬇➡ ARROWS + ASD / ZXC (6-Btn Pad)'],
                  ['wasd-uio', 'WASD + UIO / JYH'],
                ] as [P1KeyboardPreset, string][]
              ).map(([presetId, label]) => (
                <button
                  key={presetId}
                  type="button"
                  data-testid={`kb-preset-${presetId}`}
                  className={`arcade-btn is-small ${
                    p1KbPreset === presetId ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    inputManagerRef.current.setPreset(presetId);
                    setP1KbPreset(presetId);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="controls-bnb-pill">
              <strong>UNIVERSAL COMBO:</strong> <code>Z</code> → <code>X</code> →{' '}
              <code>C</code> → <code>S</code> (or <code>A</code>) →{' '}
              <code>Space</code> (at 3 Bars)
            </span>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="controls-table-caption"
            className="controls-table-wrapper"
          >
            <table className="controls-table" data-testid="controls-reference-table">
              <caption id="controls-table-caption" className="controls-table-caption">
                5-Tier Gatling Chain (any hit or blocked move cancels immediately into a higher tier) — touching any Arrow key auto-maps A / S / D right above Z / X / C
              </caption>
              <thead>
                <tr>
                  <th scope="col">Arrows Pad (1P)</th>
                  <th scope="col">WASD / Gamepad</th>
                  <th scope="col">Move / Action</th>
                  <th scope="col">Tier</th>
                  <th scope="col">Tactical Role &amp; Combat Logic</th>
                  <th scope="col">Cost / Limit</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    <code>Z</code>
                  </th>
                  <td>
                    <code>U</code> · <code>A / Cross</code>
                  </td>
                  <td>
                    <strong>Light (5L)</strong>
                  </td>
                  <td>
                    <span className="ctrl-tier-badge">1</span>
                  </td>
                  <td>
                    Fastest 5f jab. <code>↓+Z</code> = <strong>Low</strong>{' '}
                    (beats stand-block); <code>↑+Z</code> ={' '}
                    <strong>Overhead</strong> (beats crouch-block).
                  </td>
                  <td>Unlimited</td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>X</code>
                  </th>
                  <td>
                    <code>I</code> · <code>X / Square</code>
                  </td>
                  <td>
                    <strong>Heavy (5H)</strong>
                  </td>
                  <td>
                    <span className="ctrl-tier-badge">2</span>
                  </td>
                  <td>
                    Advancing 9–13f power strike (<strong>Overhead</strong> in
                    mid-air); heavy damage, hitstun &amp; meter gain.
                  </td>
                  <td>Unlimited</td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>C</code>
                  </th>
                  <td>
                    <code>O</code> · <code>Y / Triangle</code>
                  </td>
                  <td>
                    <strong>Launcher (2H)</strong>
                  </td>
                  <td>
                    <span className="ctrl-tier-badge">3</span>
                  </td>
                  <td>
                    Anti-air uppercut; beats jump-ins and launches grounded foes
                    upward for jump-follow air juggles.
                  </td>
                  <td>Unlimited</td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>A</code> <span className="ctrl-key-sub">(above Z)</span>
                  </th>
                  <td>
                    <code>J / V</code> · <code>B / Circle</code>
                  </td>
                  <td>
                    <strong>Special 1</strong>
                  </td>
                  <td>
                    <span className="ctrl-tier-badge is-spec">4</span>
                  </td>
                  <td>
                    Primary ranged beam / projectile / signature poke; also the
                    move your partner fires on <strong>2v2 Assist</strong>.
                  </td>
                  <td>Unlimited</td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>S</code> <span className="ctrl-key-sub">(above X)</span>
                  </th>
                  <td>
                    <code>Y / F</code> · <code>Back + B</code>
                  </td>
                  <td>
                    <strong>Special 2</strong>
                  </td>
                  <td>
                    <span className="ctrl-tier-badge is-spec">4</span>
                  </td>
                  <td>
                    Gap-closer rush, advancing weapon flurry, or anti-air
                    special.
                  </td>
                  <td>Unlimited</td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>D</code> <span className="ctrl-key-sub">(above C)</span>
                  </th>
                  <td>
                    <code>H / G</code> · <code>Down + B</code>
                  </td>
                  <td>
                    <strong>Special 3</strong>
                  </td>
                  <td>
                    <span className="ctrl-tier-badge is-spec">4</span>
                  </td>
                  <td>
                    Turn-stealer utility: <strong>1-Hit Super Armor</strong>{' '}
                    lunge, <strong>Phase/Teleport i-frames</strong>, or{' '}
                    <strong>Shield/Trap</strong>.
                  </td>
                  <td>
                    <strong>3 / round</strong> (<code>S3</code> pips)
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>Space</code>
                  </th>
                  <td>
                    <code>L</code> · <code>RT / R2</code>
                  </td>
                  <td>
                    <strong>Lv.3 Super</strong>
                  </td>
                  <td>
                    <span className="ctrl-tier-badge is-super">5</span>
                  </td>
                  <td>
                    50f cinematic freeze finisher (~38–44% HP); cancels out of
                    any Normal or Special; can chip-KO.
                  </td>
                  <td>
                    <strong>3 Bars · 2 / match</strong>
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>F</code> · <code>G</code>
                  </th>
                  <td>
                    <code>K</code> · <code>M</code> · <code>RB / R1</code>
                  </td>
                  <td>
                    <strong>Assist / Tag Swap</strong>
                  </td>
                  <td>—</td>
                  <td>
                    <em>(2v2)</em> <code>F</code> calls partner Special 1
                    assist; <code>G</code> (or <code>↓+F</code> /{' '}
                    <code>↓+RB</code>) swaps partner in &amp; heals Red Life on
                    bench.
                  </td>
                  <td>3.5s / 2.5s CD</td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>Arrows</code> · <code>Shift</code>
                  </th>
                  <td>
                    <code>WASD</code> · <code>LB / L1</code>
                  </td>
                  <td>
                    <strong>Move / Dash / Block</strong>
                  </td>
                  <td>—</td>
                  <td>
                    <code>←← / →→</code> double-tap dashes; hold{' '}
                    <code>Back</code> or <code>Shift / LB</code> to block (
                    <code>↓+Back</code> blocks lows).
                  </td>
                  <td>Free</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="controls-p2-footnote">
            <strong style={{ color: '#63F5FF' }}>
              LOCAL 2-PLAYER SHARED KEYBOARD (P2):
            </strong>{' '}
            Move: <code>Arrow Keys</code> • Light/Heavy/2H:{' '}
            <code>Num1 / Num2 / Num3</code> (or <code>, . /</code>) •
            Special/Assist/Lv.3 Super: <code>Num4 / Num5 / Num6</code> (or{' '}
            <code>; &apos; Enter</code>) • Block: <code>Right Shift</code> •{' '}
            <strong>USB / Bluetooth Controllers 1 &amp; 2:</strong> Plug-and-play
            via standard Xbox / PlayStation / 8BitDo Gamepad API!
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* SCREEN 1: TITLE & 4 GAME MODES HUB */}
      {/* =================================================================== */}
      {screen === 'title' && (
        <section
          className="comic-panel playable-title-hub"
          data-testid="playable-title-screen"
        >
          <canvas
            ref={titleCanvasRef}
            data-testid="playable-title-canvas"
            className="stage-canvas"
          />
          <div className="playable-title-overlay">
            <span className="stage-badge">
              STAGE 4 // WAVE 3 ARCADE EDITION ({ROSTER.length} FIGHTERS • 4 ARENAS)
            </span>
            <h1 className="attract-mega-logo">
              DOOMSDAY COLLISION
              <span className="attract-sub-logo">
                MARVEL <span className="vs-gold">VS.</span> DC
              </span>
            </h1>

            {/* TEAM FORMAT & AI DIFFICULTY BAR */}
            <div className="title-options-bar">
              <div className="toolbar-group">
                <span className="toolbar-label">Team Format:</span>
                <button
                  type="button"
                  data-testid="team-size-1v1"
                  className={`arcade-btn is-small ${
                    teamSize === '1v1' ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    arcadeAudio.playUiTick();
                    setTeamSize('1v1');
                  }}
                >
                  1v1 Solo Clash
                </button>
                <button
                  type="button"
                  data-testid="team-size-2v2"
                  className={`arcade-btn is-small ${
                    teamSize === '2v2' ? 'is-export' : ''
                  }`}
                  onClick={() => {
                    arcadeAudio.playUiTick();
                    setTeamSize('2v2');
                  }}
                >
                  2v2 Tag-Team Assist
                </button>
              </div>

              <div className="toolbar-group">
                <span className="toolbar-label">CPU Tier:</span>
                {(['casual', 'hero', 'doomsday'] as AiDifficultyTier[]).map(
                  (tier) => (
                    <button
                      key={tier}
                      type="button"
                      data-testid={`ai-tier-${tier}`}
                      className={`arcade-btn is-small ${
                        aiDifficulty === tier ? 'is-active' : ''
                      }`}
                      onClick={() => {
                        arcadeAudio.playUiTick();
                        setAiDifficulty(tier);
                      }}
                    >
                      {tier.toUpperCase()}
                    </button>
                  ),
                )}
              </div>
            </div>

            {/* 4 PLAYABLE GAME MODE CARDS */}
            <div className="game-modes-grid">
              <button
                type="button"
                data-testid="mode-card-arcade"
                className="game-mode-card is-marvel"
                onClick={() => {
                  arcadeAudio.playUiTick();
                  setMode('arcade');
                  setCpuSpectate(false);
                  setLadderIndex(0);
                  setSelectSlot('p1');
                  setScreen('select');
                }}
              >
                <span className="mode-kicker">CAMPAIGN // 4 MATCHES</span>
                <strong>1. ARCADE LADDER</strong>
                <span>
                  Battle 3 rivals across the multiverse to dethrone Final Boss
                  Doctor Doom!
                </span>
              </button>

              <button
                type="button"
                data-testid="mode-card-vs-cpu"
                className="game-mode-card is-dc"
                onClick={() => {
                  arcadeAudio.playUiTick();
                  setMode('vs-cpu');
                  setCpuSpectate(false);
                  setSelectSlot('p1');
                  setScreen('select');
                }}
              >
                <span className="mode-kicker">
                  BEST OF 3 // {aiDifficulty.toUpperCase()} AI
                </span>
                <strong>2. VS. CPU</strong>
                <span>
                  Pick any Marvel or DC dream matchup across 3 distinct AI
                  difficulty tiers.
                </span>
              </button>

              <button
                type="button"
                data-testid="mode-card-local-2p"
                className="game-mode-card"
                onClick={() => {
                  arcadeAudio.playUiTick();
                  setMode('local-2p');
                  setCpuSpectate(false);
                  setSelectSlot('p1');
                  setScreen('select');
                }}
              >
                <span className="mode-kicker">COUCH VS // KEYBOARD + PADS</span>
                <strong>3. LOCAL 2-PLAYER</strong>
                <span>
                  Head-to-head shared keyboard or dual USB/Bluetooth controllers.
                </span>
              </button>

              <button
                type="button"
                data-testid="mode-card-training"
                className="game-mode-card is-training"
                onClick={() => {
                  arcadeAudio.playUiTick();
                  setMode('training');
                  setCpuSpectate(false);
                  setSelectSlot('p1');
                  setScreen('select');
                }}
              >
                <span className="mode-kicker">FRAME DATA // HITBOXES</span>
                <strong>4. TRAINING MODE</strong>
                <span>
                  Live Startup/Active/Recovery HUD, Hitbox overlay, Infinite
                  Meter & Dummy AI.
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* SCREEN 2: CHARACTER, 2v2 PARTNER & ARENA SELECT */}
      {/* =================================================================== */}
      {screen === 'select' && (
        <section
          className="comic-panel select-screen-layout"
          data-testid="playable-select-screen"
        >
          <div className="playable-select-slots-bar">
            <div className="toolbar-group">
              <button
                type="button"
                data-testid="slot-p1-btn"
                className={`arcade-btn is-small select-slot-fixed ${
                  selectSlot === 'p1' ? 'is-active' : ''
                }`}
                onClick={() => setSelectSlot('p1')}
              >
                P1 POINT: {p1Spec.name.toUpperCase()}
              </button>
              {teamSize === '2v2' && (
                <button
                  type="button"
                  data-testid="slot-p1-partner-btn"
                  className={`arcade-btn is-small select-slot-fixed ${
                    selectSlot === 'p1-partner' ? 'is-active' : ''
                  }`}
                  onClick={() => setSelectSlot('p1-partner')}
                >
                  P1 ASSIST:{' '}
                  {(ROSTER_BY_ID[p1PartnerId]?.name ?? 'Torch').toUpperCase()}
                </button>
              )}
            </div>

            <div className="toolbar-group">
              {mode === 'vs-cpu' && (
                <button
                  type="button"
                  data-testid="toggle-cpu-spectate"
                  className={`arcade-btn is-small select-spectate-fixed ${
                    cpuSpectate ? 'is-export' : ''
                  }`}
                  onClick={() => setCpuSpectate((v) => !v)}
                >
                  {cpuSpectate ? '🤖 CPU vs CPU ON' : '🤖 Watch CPU vs CPU'}
                </button>
              )}
              {mode !== 'arcade' ? (
                <>
                  <button
                    type="button"
                    data-testid="slot-p2-btn"
                    className={`arcade-btn is-small select-slot-fixed ${
                      selectSlot === 'p2' ? 'is-active' : ''
                    }`}
                    onClick={() => setSelectSlot('p2')}
                  >
                    P2 POINT: {p2Spec.name.toUpperCase()}
                  </button>
                  {teamSize === '2v2' && (
                    <button
                      type="button"
                      data-testid="slot-p2-partner-btn"
                      className={`arcade-btn is-small select-slot-fixed ${
                        selectSlot === 'p2-partner' ? 'is-active' : ''
                      }`}
                      onClick={() => setSelectSlot('p2-partner')}
                    >
                      P2 ASSIST:{' '}
                      {(
                        ROSTER_BY_ID[p2PartnerId]?.name ?? 'Superman'
                      ).toUpperCase()}
                    </button>
                  )}
                </>
              ) : (
                <span className="telemetry-pill select-ladder-opp-pill">
                  LADDER OPPONENT: {p2Spec.name.toUpperCase()} (
                  {ladder[ladderIndex]?.aiTier.toUpperCase()} AI)
                </span>
              )}
            </div>
          </div>

          {/* DYNAMIC PORTRAIT POP-INS */}
          <div className="playable-dual-portraits">
            <div className="select-popin-card">
              <SelectPortraitCard fighter={p1Spec} facing={1} />
            </div>
            <div className="playable-vs-emblem-center">
              <div className="vs-circle-badge">VS</div>
              <div className="select-stage-title-fixed">
                {stageSpec.name.toUpperCase()}
              </div>
              <button
                type="button"
                data-testid="playable-launch-vs"
                className="arcade-btn is-export"
                onClick={() => {
                  arcadeAudio.playUiTick();
                  setScreen('vs');
                }}
              >
                ★ LOCK IN & FIGHT! ▶
              </button>
            </div>
            <div className="select-popin-card">
              <SelectPortraitCard fighter={p2Spec} facing={-1} />
            </div>
          </div>

          {/* MARVEL 10 vs DC 10 SPLIT GRID */}
          <div className="marvel-dc-split-select">
            <div className="team-wing-box is-marvel">
              <div className="wing-header marvel">
                TEAM MARVEL ({marvelFighters.length})
              </div>
              <div className="wing-cards-row">
                {marvelFighters.map((f) => {
                  const isP1 = f.id === p1Id;
                  const isP2 = f.id === activeOpponentId;
                  const isPart =
                    teamSize === '2v2' &&
                    (f.id === p1PartnerId || f.id === activeOpponentPartnerId);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      data-testid={`playable-pick-${f.id}`}
                      className={`select-cell-btn ${isP1 ? 'is-p1' : ''} ${
                        isP2 ? 'is-p2' : ''
                      }`}
                      onClick={() => assignFighterSelection(f.id)}
                    >
                      <span className="select-cell-name">{f.name}</span>
                      <span className="select-cell-tag">
                        {isP1
                          ? 'P1 POINT'
                          : isP2
                            ? 'P2 POINT'
                            : isPart
                              ? 'ASSIST'
                              : f.archetype.split('/')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="team-wing-box is-dc">
              <div className="wing-header dc">
                TEAM DC ({dcFighters.length})
              </div>
              <div className="wing-cards-row">
                {dcFighters.map((f) => {
                  const isP1 = f.id === p1Id;
                  const isP2 = f.id === activeOpponentId;
                  const isPart =
                    teamSize === '2v2' &&
                    (f.id === p1PartnerId || f.id === activeOpponentPartnerId);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      data-testid={`playable-pick-${f.id}`}
                      className={`select-cell-btn ${isP1 ? 'is-p1' : ''} ${
                        isP2 ? 'is-p2' : ''
                      }`}
                      onClick={() => assignFighterSelection(f.id)}
                    >
                      <span className="select-cell-name">{f.name}</span>
                      <span className="select-cell-tag">
                        {isP1
                          ? 'P1 POINT'
                          : isP2
                            ? 'P2 POINT'
                            : isPart
                              ? 'ASSIST'
                              : f.archetype.split('/')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4-ARENA VISUAL PHOTO SELECTOR DECK */}
          <div className="select-stage-deck" data-testid="arena-photo-deck">
            <div className="arena-deck-header">
              <span className="toolbar-label">
                {mode === 'arcade'
                  ? 'ARCADE LADDER ARENA ROUTE:'
                  : 'CHOOSE BATTLE ARENA:'}
              </span>
              <span className="arena-selected-summary">
                ★ {stageSpec.name.toUpperCase()} — {stageSpec.subtitle}
              </span>
            </div>
            <div className="arena-photo-cards-grid">
              {STAGES.map((st) => {
                const isSelected = activeArenaId === st.id;
                const isInteractive = mode !== 'arcade';
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`playable-stage-${st.id}`}
                    disabled={!isInteractive}
                    className={`arena-photo-card ${
                      isSelected ? 'is-selected' : ''
                    } ${!isInteractive ? 'is-locked-route' : ''}`}
                    onClick={() => {
                      if (!isInteractive) return;
                      arcadeAudio.playUiTick();
                      setStageId(st.id);
                    }}
                  >
                    <div className="arena-photo-thumb-wrap">
                      <ArenaPreviewPhoto stageId={st.id} />
                      <span
                        className={`arena-universe-tag ${st.universe.toLowerCase()}`}
                      >
                        {st.universe}
                      </span>
                      {isSelected && (
                        <span className="arena-selected-pill">★ ACTIVE</span>
                      )}
                    </div>
                    <div className="arena-photo-caption">
                      <strong className="arena-card-title">{st.name}</strong>
                      <span className="arena-card-sub">{st.subtitle}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* SCREEN 3: VS COLLISION SPLASH SCREEN */}
      {/* =================================================================== */}
      {screen === 'vs' && (
        <section
          className="comic-panel vs-beat-panel"
          data-testid="playable-vs-screen"
        >
          <div className="vs-giant-canvas-box">
            <canvas
              ref={vsCanvasRef}
              data-testid="playable-vs-canvas"
              className="vs-banner-canvas"
            />
          </div>
          <div className="vs-dialogue-grid">
            <div className="vs-quote-box">
              <span className={`team-tag ${p1Spec.team}`}>
                P1 // {p1Spec.name.toUpperCase()}
              </span>
              <p>“{p1Spec.quote}”</p>
            </div>
            <div className="vs-stage-destination">
              <span className="section-kicker">
                {mode === 'arcade'
                  ? ladder[ladderIndex]?.title
                  : `${mode.toUpperCase()} // ${teamSize}`}
              </span>
              <strong>{stageSpec.name}</strong>
              <button
                type="button"
                data-testid="playable-start-fight"
                className="arcade-btn is-active"
                onClick={() => launchFightMatch()}
              >
                FIGHT NOW! ▶
              </button>
            </div>
            <div className="vs-quote-box">
              <span className={`team-tag ${p2Spec.team}`}>
                P2 // {p2Spec.name.toUpperCase()}
              </span>
              <p>“{p2Spec.quote}”</p>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* SCREEN 4: LIVE 60 FPS COMBAT ARENA + HUD + TRAINING / TOUCH */}
      {/* =================================================================== */}
      {screen === 'fight' && (
        <div className="playable-fight-stack" data-testid="playable-fight-screen">
          {/* TRAINING MODE LIVE FRAME DATA & DUMMY BAR */}
          {mode === 'training' && (
            <section
              className="comic-panel training-dojo-bar"
              data-testid="training-dojo-toolbar"
            >
              <div className="toolbar-group">
                <span
                  className="telemetry-pill training-frame-pill"
                  data-testid="training-frame-hud"
                >
                  {hudState.p1FrameInfo}
                </span>
                <button
                  type="button"
                  data-testid="train-toggle-boxes"
                  className={`arcade-btn is-small train-fixed-btn is-boxes ${
                    trainShowBoxes ? 'is-active' : ''
                  }`}
                  onClick={() => setTrainShowBoxes((v) => !v)}
                >
                  {trainShowBoxes ? '■ Hitboxes ON' : '□ Hitboxes OFF'}
                </button>
                <button
                  type="button"
                  data-testid="train-toggle-meter"
                  className={`arcade-btn is-small train-fixed-btn is-meter ${
                    trainInfiniteMeter ? 'is-active' : ''
                  }`}
                  onClick={() => setTrainInfiniteMeter((v) => !v)}
                >
                  {trainInfiniteMeter ? '∞ 3-Bar Meter ON' : 'Normal Meter'}
                </button>
                <button
                  type="button"
                  data-testid="train-toggle-heal"
                  className={`arcade-btn is-small train-fixed-btn is-heal ${
                    trainAutoRefillHp ? 'is-active' : ''
                  }`}
                  onClick={() => setTrainAutoRefillHp((v) => !v)}
                >
                  {trainAutoRefillHp ? '♥ Auto-Heal ON' : 'Auto-Heal OFF'}
                </button>
              </div>

              <div className="toolbar-group">
                <span className="toolbar-label">Dummy:</span>
                {(
                  [
                    'stand',
                    'crouch',
                    'jump',
                    'auto-block',
                    'cpu-spar',
                  ] as TrainingDummyMode[]
                ).map((dm) => (
                  <button
                    key={dm}
                    type="button"
                    data-testid={`train-dummy-${dm}`}
                    className={`arcade-btn is-small ${
                      trainDummyMode === dm ? 'is-active' : ''
                    }`}
                    onClick={() => setTrainDummyMode(dm)}
                  >
                    {dm.toUpperCase()}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="train-reset-pos"
                  className="arcade-btn is-small is-export"
                  onClick={() => launchFightMatch()}
                >
                  ↺ Reset
                </button>
              </div>
            </section>
          )}

          {/* MAIN 60 FPS ARENA VIEWPORT */}
          <section className="comic-panel playable-arena-viewport">
            <canvas
              ref={fightCanvasRef}
              data-testid="playable-fight-canvas"
              className="stage-canvas"
            />
            <ArcadeHud
              p1={hudP1Spec}
              p2={hudP2Spec}
              p1Hp={hudState.p1Hp}
              p1RedHp={hudState.p1RedHp}
              p2Hp={hudState.p2Hp}
              p2RedHp={hudState.p2RedHp}
              p1Meter={hudState.p1Meter}
              p2Meter={hudState.p2Meter}
              timerSeconds={hudState.timerSeconds}
              combo={hudState.combo}
              onomatopoeias={hudState.onomatopoeias}
              superCutIn={hudState.superCutIn}
              koActive={hudState.koActive}
              p1RoundsWon={hudState.p1RoundsWon}
              p2RoundsWon={hudState.p2RoundsWon}
              roundBannerText={
                isPaused ? 'PAUSED' : hudState.bannerText
              }
              p1Partner={
                hudState.p1Partner
                  ? {
                      fighter:
                        ROSTER_BY_ID[hudState.p1Partner.fighterId] ?? ROSTER[0]!,
                      hp: hudState.p1Partner.hp,
                      ready: hudState.p1Partner.ready,
                    }
                  : null
              }
              p2Partner={
                hudState.p2Partner
                  ? {
                      fighter:
                        ROSTER_BY_ID[hudState.p2Partner.fighterId] ?? ROSTER[6]!,
                      hp: hudState.p2Partner.hp,
                      ready: hudState.p2Partner.ready,
                    }
                  : null
              }
              p1Spec3Left={hudState.p1Spec3Left}
              p2Spec3Left={hudState.p2Spec3Left}
              p1SuperLeft={hudState.p1SuperLeft}
              p2SuperLeft={hudState.p2SuperLeft}
              p2MaxSuper={hudState.p2MaxSuper}
            />

            {showTouchControls && (
              <TouchArcadeControls
                touchStateRef={touchInputRef}
                is2v2={teamSize === '2v2'}
                superReady={hudState.p1Meter >= 300}
                superLeft={hudState.p1SuperLeft}
              />
            )}
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* SCREEN 5: VICTORY & ARCADE LADDER CLEAR / REMATCH */}
      {/* =================================================================== */}
      {screen === 'victory' && (
        <section
          className="comic-panel victory-viewport"
          data-testid="playable-victory-screen"
        >
          <canvas
            ref={victoryCanvasRef}
            data-testid="playable-victory-canvas"
            className="stage-canvas"
          />
          <div className="victory-comic-card">
            <div className="stage-pill-row">
              <span className="stage-badge">
                {mode === 'arcade' &&
                matchWinnerSide === 'p1' &&
                ladderIndex >= 3
                  ? '🏆 ARCADE CAMPAIGN CHAMPION!!'
                  : 'MATCH COMPLETE // BEST OF 3'}
              </span>
              <span className={`team-tag ${matchWinnerSpec.team}`}>
                {matchWinnerSide.toUpperCase()} VICTORY
              </span>
            </div>
            <h2 className="victory-winner-name">
              {matchWinnerSpec.name.toUpperCase()} WINS!
            </h2>
            <div className="victory-speech-bubble">
              “{matchWinnerSpec.quote}”
            </div>
            <div className="victory-stats-grid">
              <div className="victory-stat-box">
                <span>ARCADE GRADE</span>
                <strong style={{ color: '#FFD43B', fontSize: '1.45rem' }}>
                  {hudState.p1Hp >= 70 ? 'S+ RANK' : 'S RANK'}
                </strong>
              </div>
              <div className="victory-stat-box">
                <span>ROUNDS</span>
                <strong>
                  {matchRef.current?.p1.roundsWon ?? 2} –{' '}
                  {matchRef.current?.p2.roundsWon ?? 0}
                </strong>
              </div>
              <div className="victory-stat-box">
                <span>ARENA</span>
                <strong>{stageSpec.name}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {mode === 'arcade' &&
                matchWinnerSide === 'p1' &&
                ladderIndex < 3 && (
                  <button
                    type="button"
                    data-testid="ladder-next-btn"
                    className="arcade-btn is-export"
                    onClick={() => {
                      const nextIdx = ladderIndex + 1;
                      setLadderIndex(nextIdx);
                      setScreen('vs');
                    }}
                  >
                    ★ NEXT LADDER STAGE ({ladderIndex + 2}/4) ▶
                  </button>
                )}
              <button
                type="button"
                data-testid="playable-rematch-btn"
                className="arcade-btn is-active"
                onClick={() => launchFightMatch()}
              >
                ↺ INSTANT REMATCH
              </button>
              <button
                type="button"
                data-testid="playable-reselect-btn"
                className="arcade-btn is-small"
                onClick={() => setScreen('select')}
              >
                Character Select
              </button>
              <button
                type="button"
                className="arcade-btn is-small"
                onClick={() => setScreen('title')}
              >
                Modes Hub
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default PlayableGame;
