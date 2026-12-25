import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ROSTER,
  ROSTER_BY_ID,
  getFightersByTeam,
  type FighterSpec,
} from '../data/roster';
import { renderFighter } from '../art/fighterRenderer';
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

export type StoryboardBeatId =
  | 'title'
  | 'select'
  | 'vs'
  | 'arena'
  | 'victory';

interface BeatMetadata {
  id: StoryboardBeatId;
  stepNum: number;
  shortTitle: string;
  headline: string;
  timingTarget: string;
  cameraRule: string;
  vfxDirection: string;
}

const STORYBOARD_BEATS: BeatMetadata[] = [
  {
    id: 'title',
    stepNum: 1,
    shortTitle: '1. Title / Attract',
    headline: 'Multiversal Incursion Title & Attract Clash',
    timingTarget: 'Attract Loop // 12f Diagonal Shutter Wipe on Start',
    cameraRule: 'Wide 0.92x Low-Angle Heroic Silhouette Framing',
    vfxDirection:
      'Crimson Marvel energy (Left) collides with Cobalt DC energy (Right) along a crackling incursion seam.',
  },
  {
    id: 'select',
    stepNum: 2,
    shortTitle: '2. Character Select',
    headline: 'Marvel vs. DC Split Grid & Dynamic Portrait Pop-Ins',
    timingTarget: '< 16ms Portrait Pop-In // 6f Lock-In Ink Flash',
    cameraRule: 'Dual P1 / P2 Split Preview + 4-Arena Lower Deck',
    vfxDirection:
      'Selecting any fighter slides in an oversized 3/4 comic portrait card alongside their breathing stage rig.',
  },
  {
    id: 'vs',
    stepNum: 3,
    shortTitle: '3. VS Collision Splash',
    headline: 'Diagonal Comic Split Screen & Rivalry Callouts',
    timingTarget: '156 Frames (2.60s Hold) -> Hard Cut to Stage Intro',
    cameraRule: '54° Skewed Split Frame with Radial Speedlines',
    vfxDirection:
      'High-contrast Ben-Day halftone bursts behind giant 3/4 portraits and a crackling central VS badge.',
  },
  {
    id: 'arena',
    stepNum: 4,
    shortTitle: '4. Arena, HUD & Lv.3 Cut-In',
    headline: '5-Layer Parallax Stage, Slanted HUD & Super Freeze Sandbox',
    timingTarget: 'Locked 60 FPS // 108f (1.80s) Level-3 Super Cut-In Freeze',
    cameraRule: 'Interactive Camera X Pan (-100% to +100%) + Dynamic Zoom',
    vfxDirection:
      'Test recoverable red-life trails, 3-stock Hyper Combo drain, diagonal Super Cut-Ins, and comic splats.',
  },
  {
    id: 'victory',
    stepNum: 5,
    shortTitle: '5. K.O. & Victory',
    headline: 'Shattered K.O. Finish -> Comic Cover Victory Splash',
    timingTarget: '66f K.O. Starburst -> Winner Spotlight & Rank Tally',
    cameraRule: 'Close-Up Winner Rig + Diagonal Comic Speech Panel',
    vfxDirection:
      'Golden halftone sunbeams, jagged comic quote balloon, S+ Rank stamp, and instant Rematch loop.',
  },
];

const COMIC_SPLATS: Array<{
  word: string;
  fillHex: string;
  textHex: string;
}> = [
  { word: 'KRAAK!', fillHex: '#FFD43B', textHex: '#D91C24' },
  { word: 'ZAP!', fillHex: '#63F5FF', textHex: '#090B10' },
  { word: 'DOOM!', fillHex: '#3EFF8F', textHex: '#090B10' },
  { word: 'THOOM!', fillHex: '#FF5417', textHex: '#FFF8CC' },
  { word: 'SHING!', fillHex: '#E040FB', textHex: '#FFFFFF' },
];

function DynamicPopInPortrait({
  fighter,
  facing,
}: {
  fighter: FighterSpec;
  facing: 1 | -1;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    renderFighterPortrait(canvasRef.current, fighter, {
      facing,
      halftoneMode: true,
      crisisMode: false,
      compact: false,
    });
  }, [fighter, facing]);

  return (
    <div
      key={`${fighter.id}-${facing}`}
      className="select-popin-card"
      data-testid={`select-popin-${facing === 1 ? 'p1' : 'p2'}`}
    >
      <canvas
        ref={canvasRef}
        width={340}
        height={200}
        className="select-popin-canvas"
      />
    </div>
  );
}

export function StoryboardStageStudio(): React.JSX.Element {
  const [activeBeat, setActiveBeat] = useState<StoryboardBeatId>('arena');
  const [autoTour, setAutoTour] = useState<boolean>(false);

  // Matchup & Stage State shared across all 5 Storyboard Beats
  const [p1Id, setP1Id] = useState<string>('doom');
  const [p2Id, setP2Id] = useState<string>('batman');
  const [selectCursorSide, setSelectCursorSide] = useState<'p1' | 'p2'>('p1');
  const [stageId, setStageId] = useState<StageId>('battleworld-citadel');
  const [winnerSide, setWinnerSide] = useState<'p1' | 'p2'>('p1');

  // Parallax Camera Controls
  const [cameraX, setCameraX] = useState<number>(0); // -1..+1
  const [autoPanCamera, setAutoPanCamera] = useState<boolean>(false);
  const [cameraZoom, setCameraZoom] = useState<number>(1.0);
  const [showHud, setShowHud] = useState<boolean>(true);

  // Live Arcade HUD Prototype Telemetry
  const [p1Hp, setP1Hp] = useState<number>(86);
  const [p1RedHp, setP1RedHp] = useState<number>(100);
  const [p2Hp, setP2Hp] = useState<number>(72);
  const [p2RedHp, setP2RedHp] = useState<number>(92);
  const [p1Meter, setP1Meter] = useState<number>(300);
  const [p2Meter, setP2Meter] = useState<number>(240);
  const [timerSeconds, setTimerSeconds] = useState<number>(88);
  const [combo, setCombo] = useState<ComboPopupState | null>({
    side: 'p1',
    hits: 6,
    damage: 2140,
    callout: 'MARVELOUS!',
  });
  const [onomatopoeias, setOnomatopoeias] = useState<OnomatopoeiaBadge[]>([]);
  const [superCutIn, setSuperCutIn] = useState<SuperCutInState | null>(null);
  const [koActive, setKoActive] = useState<boolean>(false);

  const p1Fighter: FighterSpec = ROSTER_BY_ID[p1Id] ?? ROSTER[0]!;
  const p2Fighter: FighterSpec = ROSTER_BY_ID[p2Id] ?? ROSTER[6]!;
  const winnerFighter = winnerSide === 'p1' ? p1Fighter : p2Fighter;
  const activeStage = STAGES_BY_ID[stageId] ?? STAGES[0]!;

  const marvelFighters = useMemo(() => getFightersByTeam('marvel'), []);
  const dcFighters = useMemo(() => getFightersByTeam('dc'), []);

  // Refs for 60 FPS Canvas Viewports
  const attractCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectRigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const victoryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const canvasSizeRef = useRef<{ w: number; h: number }>({ w: 920, h: 520 });

  const shakeIntensityRef = useRef<number>(0);
  const p1HitHoldUntilRef = useRef<number>(0);
  const p2HitHoldUntilRef = useRef<number>(0);
  const badgeIdRef = useRef<number>(1);
  const cameraXRef = useRef<number>(cameraX);
  cameraXRef.current = cameraX;

  // Auto-tour across the 5 storyboard beats when toggled
  useEffect(() => {
    if (!autoTour) return;
    const order: StoryboardBeatId[] = [
      'title',
      'select',
      'vs',
      'arena',
      'victory',
    ];
    const id = window.setInterval(() => {
      setActiveBeat((prev) => {
        const idx = order.indexOf(prev);
        return order[(idx + 1) % order.length]!;
      });
    }, 3400);
    return () => window.clearInterval(id);
  }, [autoTour]);

  // Smooth Red Recoverable Damage Trail decay & 99s Arcade Timer tick
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = performance.now();
      setP1RedHp((prevRed) => {
        if (now < p1HitHoldUntilRef.current) return prevRed;
        return prevRed > p1Hp ? Math.max(p1Hp, prevRed - 1.8) : p1Hp;
      });
      setP2RedHp((prevRed) => {
        if (now < p2HitHoldUntilRef.current) return prevRed;
        return prevRed > p2Hp ? Math.max(p2Hp, prevRed - 1.8) : p2Hp;
      });
    }, 45);
    return () => window.clearInterval(interval);
  }, [p1Hp, p2Hp]);

  useEffect(() => {
    if (activeBeat !== 'arena') return;
    const t = window.setInterval(() => {
      setTimerSeconds((prev) => (prev > 1 ? prev - 1 : 99));
    }, 1000);
    return () => window.clearInterval(t);
  }, [activeBeat]);

  // Render Beat 3 VS Splash Canvas whenever fighters or beat changes
  useEffect(() => {
    if (activeBeat !== 'vs') return;
    const el = vsCanvasRef.current;
    if (!el) return;
    renderVsSplashBanner(el, p1Fighter, p2Fighter, {
      halftoneMode: true,
      crisisMode: false,
    });
  }, [activeBeat, p1Fighter, p2Fighter]);

  const spawnComicSplat = useCallback(
    (preferredWord?: string, targetZone: 'left' | 'right' | 'center' = 'center') => {
      const id = badgeIdRef.current;
      badgeIdRef.current += 1;
      const picked =
        (preferredWord
          ? COMIC_SPLATS.find((c) => c.word === preferredWord)
          : undefined) ?? COMIC_SPLATS[id % COMIC_SPLATS.length]!;

      const baseX =
        targetZone === 'right' ? 58 : targetZone === 'left' ? 28 : 42;
      const spanX = targetZone === 'center' ? 18 : 16;

      const nextBadge: OnomatopoeiaBadge = {
        id,
        word: picked.word,
        xPct: baseX + ((id * 11) % spanX),
        yPct: 34 + ((id * 13) % 24),
        fillHex: picked.fillHex,
        textHex: picked.textHex,
        rotateDeg: ((id % 5) - 2) * 6,
      };

      setOnomatopoeias((prev) => [...prev.slice(-3), nextBadge]);
      window.setTimeout(() => {
        setOnomatopoeias((prev) => prev.filter((b) => b.id !== id));
      }, 1350);
    },
    [],
  );

  const triggerSimulatedHit = useCallback(
    (attacker: 'p1' | 'p2') => {
      const now = performance.now();
      shakeIntensityRef.current = 9;

      if (attacker === 'p1') {
        p2HitHoldUntilRef.current = now + 520;
        setP2Hp((prev) => Math.max(8, prev - 13));
        setP1Meter((m) => Math.min(300, m + 35));
        setCombo((prev) => {
          const hits = prev?.side === 'p1' ? prev.hits + 1 : 2;
          const callout =
            hits >= 10
              ? 'DOOMSDAY!!'
              : hits >= 6
                ? 'HYPER COMBO!'
                : 'MARVELOUS!';
          return {
            side: 'p1',
            hits,
            damage: hits * 390,
            callout,
          };
        });
        const useDoom =
          p1Fighter.id === 'doom' && badgeIdRef.current % 2 === 1;
        spawnComicSplat(useDoom ? 'DOOM!' : 'KRAAK!', 'right');
      } else {
        p1HitHoldUntilRef.current = now + 520;
        setP1Hp((prev) => Math.max(8, prev - 13));
        setP2Meter((m) => Math.min(300, m + 35));
        setCombo((prev) => {
          const hits = prev?.side === 'p2' ? prev.hits + 1 : 2;
          const callout =
            hits >= 10
              ? 'DOOMSDAY!!'
              : hits >= 6
                ? 'HYPER COMBO!'
                : 'SUPER!';
          return {
            side: 'p2',
            hits,
            damage: hits * 380,
            callout,
          };
        });
        spawnComicSplat('ZAP!', 'left');
      }
    },
    [p1Fighter.id, spawnComicSplat],
  );

  const triggerSuperCutIn = useCallback(
    (side: 'p1' | 'p2') => {
      const fighter = side === 'p1' ? p1Fighter : p2Fighter;
      if (side === 'p1') {
        setP1Meter(0);
      } else {
        setP2Meter(0);
      }

      setSuperCutIn({
        side,
        fighter,
        superName: fighter.moveset.superMove.name,
      });
      shakeIntensityRef.current = 15;

      window.setTimeout(() => {
        const now = performance.now();
        if (side === 'p1') {
          p2HitHoldUntilRef.current = now + 700;
          setP2Hp((hp) => Math.max(5, hp - 34));
          setCombo({
            side: 'p1',
            hits: 18,
            damage: fighter.moveset.superMove.frames.damage,
            callout: 'LV.3 HYPER FINISH!!',
          });
        } else {
          p1HitHoldUntilRef.current = now + 700;
          setP1Hp((hp) => Math.max(5, hp - 34));
          setCombo({
            side: 'p2',
            hits: 18,
            damage: fighter.moveset.superMove.frames.damage,
            callout: 'LV.3 HYPER FINISH!!',
          });
        }
        spawnComicSplat(fighter.id === 'doom' ? 'DOOM!' : 'THOOM!');
      }, 950);

      window.setTimeout(() => {
        setSuperCutIn(null);
      }, 1800);
    },
    [p1Fighter, p2Fighter, spawnComicSplat],
  );

  const triggerKoFlash = useCallback(() => {
    setWinnerSide(p1Hp >= p2Hp ? 'p1' : 'p2');
    if (p1Hp >= p2Hp) {
      setP2Hp(0);
    } else {
      setP1Hp(0);
    }
    shakeIntensityRef.current = 20;
    setKoActive(true);
    spawnComicSplat('THOOM!');

    window.setTimeout(() => {
      setKoActive(false);
    }, 1500);
  }, [p1Hp, p2Hp, spawnComicSplat]);

  const resetHudState = () => {
    setP1Hp(100);
    setP1RedHp(100);
    setP2Hp(100);
    setP2RedHp(100);
    setP1Meter(300);
    setP2Meter(300);
    setTimerSeconds(99);
    setCombo(null);
    setOnomatopoeias([]);
    setSuperCutIn(null);
    setKoActive(false);
  };

  // Cache active beat canvas layout size via ResizeObserver (zero forced layout inside rAF!)
  useEffect(() => {
    const canvas =
      activeBeat === 'title'
        ? attractCanvasRef.current
        : activeBeat === 'select'
          ? selectRigCanvasRef.current
          : activeBeat === 'arena'
            ? arenaCanvasRef.current
            : activeBeat === 'victory'
              ? victoryCanvasRef.current
              : null;
    if (!canvas) return;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvasSizeRef.current = {
          w: Math.max(320, Math.round(rect.width)),
          h: Math.max(220, Math.round(rect.height)),
        };
      }
    };
    syncSize();
    const obs = new ResizeObserver(syncSize);
    obs.observe(canvas);
    return () => obs.disconnect();
  }, [activeBeat]);

  // Master 60 FPS Canvas Render Loop for Active Storyboard Beat
  useEffect(() => {
    let rafId = 0;
    let simTime = 0;
    let lastTs = performance.now();
    let frames = 0;
    let fpsStart = lastTs;

    const tick = (now: number) => {
      const gap = now - lastTs;
      const dt = Math.min(0.05, Math.max(0, gap / 1000));
      lastTs = now;

      // Freeze background motion during Level-3 Super hitstop!
      const timeScale = superCutIn ? 0.08 : koActive ? 0.22 : 1.0;
      simTime += dt * timeScale;

      if (autoPanCamera && activeBeat === 'arena' && !superCutIn) {
        const nextCam = Math.sin(simTime * 0.55) * 0.88;
        cameraXRef.current = nextCam;
        setCameraX(Number(nextCam.toFixed(2)));
      }

      if (shakeIntensityRef.current > 0.2) {
        shakeIntensityRef.current *= 0.86;
      } else {
        shakeIntensityRef.current = 0;
      }

      if (gap > 140) {
        frames = 0;
        fpsStart = now;
      } else {
        frames += 1;
        if (now - fpsStart >= 500) {
          const fps = Math.min(
            60,
            Math.max(1, Math.round((frames * 1000) / Math.max(1, now - fpsStart))),
          );
          if (fpsPillRef.current) {
            fpsPillRef.current.textContent = `${fps} FPS`;
          }
          frames = 0;
          fpsStart = now;
        }
      }

      const canvas =
        activeBeat === 'title'
          ? attractCanvasRef.current
          : activeBeat === 'select'
            ? selectRigCanvasRef.current
            : activeBeat === 'arena'
              ? arenaCanvasRef.current
              : activeBeat === 'victory'
                ? victoryCanvasRef.current
                : null;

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

          if (activeBeat === 'title') {
            // BEAT 1: TITLE / ATTRACT MULTIVERSAL RIFT CLASH
            renderParallaxStage(ctx, w, h, stageId, {
              cameraX: Math.sin(simTime * 0.35) * 0.45,
              cameraZoom: 1.04,
              timeSec: simTime,
              dimFactor: 0.42,
            });

            // Crimson (Left) vs Cobalt (Right) diagonal incursion rift energy
            const riftGrad = ctx.createLinearGradient(0, 0, w, h);
            riftGrad.addColorStop(0, 'rgba(226, 54, 54, 0.34)');
            riftGrad.addColorStop(0.5, 'rgba(255, 212, 59, 0.14)');
            riftGrad.addColorStop(1, 'rgba(22, 119, 255, 0.36)');
            ctx.fillStyle = riftGrad;
            ctx.fillRect(0, 0, w, h);

            // Jagged golden incursion lightning seam down center
            ctx.strokeStyle = '#FFD43B';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(w * 0.52, 0);
            ctx.lineTo(w * 0.48, h * 0.34);
            ctx.lineTo(w * 0.53, h * 0.62);
            ctx.lineTo(w * 0.47, h);
            ctx.stroke();

            const gY = Math.round(h * 0.88);
            const unit = Math.min(250, h * 0.54);
            renderFighter(ctx, p1Fighter, {
              timeSec: simTime,
              facing: 1,
              groundX: Math.round(w * 0.24),
              groundY: gY,
              baseUnitPx: unit,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: 'dramatic-rim',
            });
            renderFighter(ctx, p2Fighter, {
              timeSec: simTime + 0.4,
              facing: -1,
              groundX: Math.round(w * 0.76),
              groundY: gY,
              baseUnitPx: unit,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: 'cosmic-backlight',
            });
          } else if (activeBeat === 'select') {
            // BEAT 2: CHARACTER SELECT LIVE DUAL RIG STAGE PREVIEW
            const { groundY } = renderParallaxStage(ctx, w, h, stageId, {
              cameraX: 0,
              cameraZoom: 1.0,
              timeSec: simTime,
              dimFactor: 0.24,
            });
            const unit = Math.min(210, h * 0.62);
            renderFighter(ctx, p1Fighter, {
              timeSec: simTime,
              facing: 1,
              groundX: Math.round(w * 0.28),
              groundY,
              baseUnitPx: unit,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: 'dramatic-rim',
              showNameplate: true,
            });
            renderFighter(ctx, p2Fighter, {
              timeSec: simTime + 0.3,
              facing: -1,
              groundX: Math.round(w * 0.72),
              groundY,
              baseUnitPx: unit,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: 'dramatic-rim',
              showNameplate: true,
            });
          } else if (activeBeat === 'arena') {
            // BEAT 4: 5-LAYER PARALLAX STAGE + CAMERA PAN + LIVE FIGHTERS
            const shakeX =
              shakeIntensityRef.current > 0
                ? (Math.random() - 0.5) * shakeIntensityRef.current * 2
                : 0;
            const shakeY =
              shakeIntensityRef.current > 0
                ? (Math.random() - 0.5) * shakeIntensityRef.current * 1.6
                : 0;

            ctx.translate(shakeX, shakeY);

            const { groundY, cameraOffsetPx } = renderParallaxStage(
              ctx,
              w,
              h,
              stageId,
              {
                cameraX: cameraXRef.current,
                cameraZoom,
                timeSec: simTime,
                dimFactor: superCutIn ? 0.72 : koActive ? 0.48 : 0,
              },
            );

            const unit = Math.min(255, h * 0.5) * cameraZoom;
            const worldCenter = w * 0.5 - cameraOffsetPx;

            renderFighter(ctx, p1Fighter, {
              timeSec: simTime,
              facing: 1,
              groundX: Math.round(worldCenter - w * 0.19 * cameraZoom),
              groundY,
              baseUnitPx: unit,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset:
                p1Hp <= 25 ? 'low-hp-crisis' : 'dramatic-rim',
            });

            renderFighter(ctx, p2Fighter, {
              timeSec: simTime + 0.35,
              facing: -1,
              groundX: Math.round(worldCenter + w * 0.19 * cameraZoom),
              groundY,
              baseUnitPx: unit,
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset:
                p2Hp <= 25 ? 'low-hp-crisis' : 'dramatic-rim',
            });
          } else if (activeBeat === 'victory') {
            // BEAT 5: COMIC COVER VICTORY SPLASH CANVAS
            renderParallaxStage(ctx, w, h, stageId, {
              cameraX: -0.25,
              cameraZoom: 1.08,
              timeSec: simTime,
              dimFactor: 0.48,
            });

            // Radial comic victory sunbeams behind champion
            const vx = w * 0.3;
            const vy = h * 0.54;
            ctx.save();
            ctx.fillStyle = 'rgba(255, 212, 59, 0.14)';
            for (let r = 0; r < 14; r += 1) {
              const a0 = simTime * 0.3 + (r / 14) * Math.PI * 2;
              const a1 = a0 + 0.11;
              ctx.beginPath();
              ctx.moveTo(vx, vy);
              ctx.lineTo(vx + Math.cos(a0) * w, vy + Math.sin(a0) * w);
              ctx.lineTo(vx + Math.cos(a1) * w, vy + Math.sin(a1) * w);
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();

            renderFighter(ctx, winnerFighter, {
              timeSec: simTime,
              facing: 1,
              groundX: Math.round(w * 0.3),
              groundY: Math.round(h * 0.88),
              baseUnitPx: Math.min(285, h * 0.62),
              silhouetteMode: false,
              halftoneMode: true,
              lightingPreset: 'dramatic-rim',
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
  }, [
    activeBeat,
    stageId,
    p1Fighter,
    p2Fighter,
    winnerFighter,
    cameraZoom,
    autoPanCamera,
    superCutIn,
    koActive,
    p1Hp,
    p2Hp,
  ]);

  const activeBeatMeta =
    STORYBOARD_BEATS.find((b) => b.id === activeBeat) ?? STORYBOARD_BEATS[3]!;

  const stepBeat = (delta: -1 | 1) => {
    const idx = STORYBOARD_BEATS.findIndex((b) => b.id === activeBeat);
    const nextIdx =
      (idx + delta + STORYBOARD_BEATS.length) % STORYBOARD_BEATS.length;
    setActiveBeat(STORYBOARD_BEATS[nextIdx]!.id);
  };

  return (
    <div className="stage2-studio-wrap" data-testid="stage2-studio">
      {/* 5-BEAT STORYBOARD SEQUENCER BAR */}
      <section
        className="comic-panel storyboard-nav-strip"
        aria-label="Storyboard Beats"
      >
        <div className="beat-tabs-group">
          {STORYBOARD_BEATS.map((beat) => (
            <button
              key={beat.id}
              type="button"
              data-testid={`beat-tab-${beat.id}`}
              className={`arcade-btn is-small ${
                activeBeat === beat.id ? 'is-active' : ''
              }`}
              onClick={() => {
                setAutoTour(false);
                setActiveBeat(beat.id);
              }}
            >
              {beat.shortTitle}
            </button>
          ))}
        </div>

        <div className="beat-transport-group">
          <button
            type="button"
            className="arcade-btn is-small"
            onClick={() => stepBeat(-1)}
          >
            ◀ Prev
          </button>
          <button
            type="button"
            className="arcade-btn is-small"
            onClick={() => stepBeat(1)}
          >
            Next ▶
          </button>
          <button
            type="button"
            data-testid="toggle-autotour"
            className={`arcade-btn is-small ${autoTour ? 'is-export' : ''}`}
            onClick={() => setAutoTour((v) => !v)}
          >
            {autoTour ? '■ Stop Tour' : '▶ Auto-Play 5 Beats'}
          </button>
          <span
            ref={fpsPillRef}
            className="telemetry-pill fps-good"
            data-testid="stage2-fps-badge"
          >
            60 FPS
          </span>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* BEAT 1: TITLE / ATTRACT SCREEN */}
      {/* ===================================================================== */}
      {activeBeat === 'title' && (
        <section
          className="comic-panel attract-viewport"
          data-testid="beat-view-title"
        >
          <canvas
            ref={attractCanvasRef}
            data-testid="attract-canvas"
            className="stage-canvas"
          />
          <div className="attract-overlay-content">
            <span className="stage-badge">
              2026 CROSSOVER ARCADE EDITION // STAGE 2 PREVIEW
            </span>
            <h2 className="attract-mega-logo">
              DOOMSDAY COLLISION
              <span className="attract-sub-logo">
                MARVEL <span className="vs-gold">VS.</span> DC
              </span>
            </h2>
            <button
              type="button"
              data-testid="attract-press-start"
              className="arcade-btn is-active attract-start-cta"
              onClick={() => setActiveBeat('select')}
            >
              ★ PRESS START // ENTER CHARACTER SELECT ★
            </button>
            <div className="attract-credit-line">
              FREE PLAY • 60 FPS CEL-INK ENGINE • ARENA: {activeStage.name.toUpperCase()}
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* BEAT 2: CHARACTER & STAGE SELECT (MARVEL VS DC SPLIT GRID) */}
      {/* ===================================================================== */}
      {activeBeat === 'select' && (
        <section
          className="comic-panel select-screen-layout"
          data-testid="beat-view-select"
        >
          <div className="select-top-popins">
            <div className="select-player-column">
              <div className="select-slot-header">
                <button
                  type="button"
                  data-testid="cursor-p1-btn"
                  className={`arcade-btn is-small ${
                    selectCursorSide === 'p1' ? 'is-active' : ''
                  }`}
                  onClick={() => setSelectCursorSide('p1')}
                >
                  P1 CURSOR: {p1Fighter.name.toUpperCase()}
                </button>
                <span className="telemetry-pill">{p1Fighter.archetype}</span>
              </div>
              <DynamicPopInPortrait fighter={p1Fighter} facing={1} />
            </div>

            <div className="select-center-preview">
              <canvas
                ref={selectRigCanvasRef}
                data-testid="select-preview-canvas"
                className="stage-canvas"
              />
            </div>

            <div className="select-player-column">
              <div className="select-slot-header is-right">
                <span className="telemetry-pill">{p2Fighter.archetype}</span>
                <button
                  type="button"
                  data-testid="cursor-p2-btn"
                  className={`arcade-btn is-small ${
                    selectCursorSide === 'p2' ? 'is-active' : ''
                  }`}
                  onClick={() => setSelectCursorSide('p2')}
                >
                  P2 CURSOR: {p2Fighter.name.toUpperCase()}
                </button>
              </div>
              <DynamicPopInPortrait fighter={p2Fighter} facing={-1} />
            </div>
          </div>

          {/* MARVEL (LEFT 10) VS DC (RIGHT 10) SPLIT SELECT GRID */}
          <div className="marvel-dc-split-select" data-testid="char-select-grid">
            <div className="team-wing-box is-marvel">
              <div className="wing-header marvel">
                TEAM MARVEL ({marvelFighters.length})
              </div>
              <div className="wing-cards-row">
                {marvelFighters.map((f) => {
                  const isP1 = f.id === p1Id;
                  const isP2 = f.id === p2Id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      data-testid={`select-fighter-${f.id}`}
                      className={`select-cell-btn ${isP1 ? 'is-p1' : ''} ${
                        isP2 ? 'is-p2' : ''
                      }`}
                      onClick={() => {
                        if (selectCursorSide === 'p1') setP1Id(f.id);
                        else setP2Id(f.id);
                      }}
                    >
                      <span className="select-cell-name">{f.name}</span>
                      <span className="select-cell-tag">
                        {isP1 && isP2
                          ? 'P1 / P2'
                          : isP1
                            ? 'P1'
                            : isP2
                              ? 'P2'
                              : f.edition.split('(')[0]}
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
                  const isP2 = f.id === p2Id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      data-testid={`select-fighter-${f.id}`}
                      className={`select-cell-btn ${isP1 ? 'is-p1' : ''} ${
                        isP2 ? 'is-p2' : ''
                      }`}
                      onClick={() => {
                        if (selectCursorSide === 'p1') setP1Id(f.id);
                        else setP2Id(f.id);
                      }}
                    >
                      <span className="select-cell-name">{f.name}</span>
                      <span className="select-cell-tag">
                        {isP1 && isP2
                          ? 'P1 / P2'
                          : isP1
                            ? 'P1'
                            : isP2
                              ? 'P2'
                              : f.edition.split('(')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* LOWER DECK: 4-STAGE ARENA SELECT + LOCK-IN CTA */}
          <div className="select-stage-deck">
            <div className="toolbar-group">
              <span className="toolbar-label">Select Arena:</span>
              {STAGES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`arcade-btn is-small ${
                    stageId === st.id ? 'is-active' : ''
                  }`}
                  onClick={() => setStageId(st.id)}
                >
                  {st.name}
                </button>
              ))}
            </div>
            <button
              type="button"
              data-testid="lock-in-vs-btn"
              className="arcade-btn is-export"
              onClick={() => setActiveBeat('vs')}
            >
              LOCK IN & LAUNCH VS SPLASH ▶
            </button>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* BEAT 3: VS COLLISION SPLASH SCREEN */}
      {/* ===================================================================== */}
      {activeBeat === 'vs' && (
        <section
          className="comic-panel vs-beat-panel"
          data-testid="beat-view-vs"
        >
          <div className="vs-giant-canvas-box">
            <canvas
              ref={vsCanvasRef}
              data-testid="vs-splash-stage2"
              className="vs-banner-canvas"
            />
          </div>

          <div className="vs-dialogue-grid">
            <div className="vs-quote-box is-p1">
              <span className={`team-tag ${p1Fighter.team}`}>
                P1 // {p1Fighter.edition}
              </span>
              <h3>{p1Fighter.name}</h3>
              <p>“{p1Fighter.quote}”</p>
            </div>

            <div className="vs-stage-destination">
              <span className="section-kicker">NEXT ARENA</span>
              <strong>{activeStage.name}</strong>
              <span style={{ fontSize: '0.78rem', color: '#A9B6D6' }}>
                {activeStage.subtitle}
              </span>
              <button
                type="button"
                data-testid="enter-arena-btn"
                className="arcade-btn is-active"
                onClick={() => setActiveBeat('arena')}
              >
                FIGHT! // ENTER LIVE ARENA ▶
              </button>
            </div>

            <div className="vs-quote-box is-p2">
              <span className={`team-tag ${p2Fighter.team}`}>
                P2 // {p2Fighter.edition}
              </span>
              <h3>{p2Fighter.name}</h3>
              <p>“{p2Fighter.quote}”</p>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* BEAT 4: PARALLAX ARENA + LIVE ARCADE HUD + SUPER/KO SANDBOX */}
      {/* ===================================================================== */}
      {activeBeat === 'arena' && (
        <div className="arena-beat-stack" data-testid="beat-view-arena">
          {/* STAGE SWITCHER & CAMERA PARALLAX SCRUBBER */}
          <section className="comic-panel toolbar-strip">
            <div className="toolbar-group">
              <span className="toolbar-label">4 Arenas:</span>
              {STAGES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  data-testid={`stage-pill-${st.id}`}
                  className={`arcade-btn is-small ${
                    stageId === st.id ? 'is-active' : ''
                  }`}
                  onClick={() => setStageId(st.id)}
                >
                  {st.name}
                </button>
              ))}
            </div>

            <div className="toolbar-group">
              <span
                className="toolbar-label"
                style={{
                  minWidth: 158,
                  display: 'inline-block',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                Parallax Cam ({Math.round(cameraX * 100)}%):
              </span>
              <input
                type="range"
                data-testid="camera-scrub-slider"
                min={-100}
                max={100}
                value={Math.round(cameraX * 100)}
                onChange={(e) => {
                  setAutoPanCamera(false);
                  setCameraX(Number(e.target.value) / 100);
                }}
                className="camera-slider"
                aria-label="Scrub Parallax Camera Left and Right"
              />
              <button
                type="button"
                className="arcade-btn is-small"
                onClick={() => {
                  setAutoPanCamera(false);
                  setCameraX(0);
                }}
              >
                Center
              </button>
              <button
                type="button"
                data-testid="toggle-autopan"
                className={`arcade-btn is-small ${
                  autoPanCamera ? 'is-active' : ''
                }`}
                onClick={() => setAutoPanCamera((v) => !v)}
              >
                {autoPanCamera ? '■ Stop Pan' : '⇄ Auto-Pan'}
              </button>
              {[0.9, 1.0, 1.16].map((zm) => (
                <button
                  key={zm}
                  type="button"
                  className={`arcade-btn is-small ${
                    cameraZoom === zm ? 'is-active' : ''
                  }`}
                  onClick={() => setCameraZoom(zm)}
                >
                  {zm}x
                </button>
              ))}
              <button
                type="button"
                className={`arcade-btn is-small ${showHud ? 'is-active' : ''}`}
                onClick={() => setShowHud((v) => !v)}
              >
                {showHud ? 'HUD ON' : 'Clean Stage'}
              </button>
            </div>
          </section>

          {/* MAIN 60 FPS PARALLAX ARENA + OVERLAID ARCADE HUD */}
          <section className="comic-panel arena-stage-frame">
            <canvas
              ref={arenaCanvasRef}
              data-testid="stage2-arena-canvas"
              className="stage-canvas"
            />
            {showHud && (
              <ArcadeHud
                p1={p1Fighter}
                p2={p2Fighter}
                p1Hp={p1Hp}
                p1RedHp={p1RedHp}
                p2Hp={p2Hp}
                p2RedHp={p2RedHp}
                p1Meter={p1Meter}
                p2Meter={p2Meter}
                timerSeconds={timerSeconds}
                combo={combo}
                onomatopoeias={onomatopoeias}
                superCutIn={superCutIn}
                koActive={koActive}
              />
            )}
          </section>

          {/* INTERACTIVE FX, SUPER CUT-IN & K.O. TRIGGER CONSOLE */}
          <section
            className="comic-panel fx-trigger-deck"
            aria-label="HUD and Cut-In Triggers"
          >
            <div className="toolbar-group">
              <span className="toolbar-label">FX Sandbox Triggers:</span>
              <button
                type="button"
                data-testid="trigger-hit-p2"
                className="arcade-btn is-small"
                onClick={() => triggerSimulatedHit('p1')}
              >
                P1 Hit → KRAAK! (Red Trail)
              </button>
              <button
                type="button"
                data-testid="trigger-hit-p1"
                className="arcade-btn is-small"
                onClick={() => triggerSimulatedHit('p2')}
              >
                P2 Hit → ZAP! (Red Trail)
              </button>
              <button
                type="button"
                data-testid="trigger-p1-super"
                className="arcade-btn is-small is-active"
                onClick={() => triggerSuperCutIn('p1')}
              >
                ★ P1 Lv.3 Super Cut-In ({p1Fighter.moveset.superMove.name})
              </button>
              <button
                type="button"
                data-testid="trigger-p2-super"
                className="arcade-btn is-small is-active"
                onClick={() => triggerSuperCutIn('p2')}
              >
                ★ P2 Lv.3 Super Cut-In ({p2Fighter.moveset.superMove.name})
              </button>
              <button
                type="button"
                data-testid="trigger-ko-flash"
                className="arcade-btn is-small is-marvel is-active"
                onClick={triggerKoFlash}
              >
                💥 Trigger K.O. Flash!
              </button>
              <button
                type="button"
                data-testid="trigger-onomatopoeia"
                className="arcade-btn is-small"
                onClick={() => spawnComicSplat()}
              >
                Pop Comic Splat!
              </button>
              <button
                type="button"
                data-testid="trigger-reset-hud"
                className="arcade-btn is-small is-export"
                onClick={resetHudState}
              >
                ↺ Refill HP & 3 Stocks
              </button>
            </div>

            <div className="toolbar-group">
              <span className="toolbar-label">Fighters on Mat:</span>
              <select
                className="fighter-select"
                style={{ minHeight: 38, fontSize: '0.82rem' }}
                value={p1Id}
                onChange={(e) => setP1Id(e.target.value)}
                aria-label="Arena Player 1"
              >
                {ROSTER.map((f) => (
                  <option key={f.id} value={f.id}>
                    P1: {f.name}
                  </option>
                ))}
              </select>
              <select
                className="fighter-select"
                style={{ minHeight: 38, fontSize: '0.82rem' }}
                value={p2Id}
                onChange={(e) => setP2Id(e.target.value)}
                aria-label="Arena Player 2"
              >
                {ROSTER.map((f) => (
                  <option key={f.id} value={f.id}>
                    P2: {f.name}
                  </option>
                ))}
              </select>
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* BEAT 5: K.O. / VICTORY SCREEN */}
      {/* ===================================================================== */}
      {activeBeat === 'victory' && (
        <section
          className="comic-panel victory-viewport"
          data-testid="beat-view-victory"
        >
          <canvas
            ref={victoryCanvasRef}
            data-testid="victory-canvas"
            className="stage-canvas"
          />
          <div className="victory-comic-card">
            <div className="stage-pill-row">
              <span className="stage-badge">VICTORY // MATCH CLEAR</span>
              <span className={`team-tag ${winnerFighter.team}`}>
                {winnerFighter.teamLabel}
              </span>
            </div>
            <h2 className="victory-winner-name">
              {winnerFighter.name.toUpperCase()} WINS!
            </h2>
            <div className="victory-speech-bubble">
              “{winnerFighter.quote}”
            </div>
            <div className="victory-stats-grid">
              <div className="victory-stat-box">
                <span>GRADE</span>
                <strong style={{ color: '#FFD43B', fontSize: '1.5rem' }}>
                  S+ RANK
                </strong>
              </div>
              <div className="victory-stat-box">
                <span>FINISH</span>
                <strong>{winnerFighter.moveset.superMove.name}</strong>
              </div>
              <div className="victory-stat-box">
                <span>ARENA</span>
                <strong>{activeStage.name}</strong>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="arcade-btn is-small"
                onClick={() =>
                  setWinnerSide((s) => (s === 'p1' ? 'p2' : 'p1'))
                }
              >
                ⇄ Preview {winnerSide === 'p1' ? p2Fighter.name : p1Fighter.name}{' '}
                Win
              </button>
              <button
                type="button"
                className="arcade-btn is-small is-active"
                onClick={() => {
                  resetHudState();
                  setActiveBeat('arena');
                }}
              >
                ↺ Rematch in Arena
              </button>
              <button
                type="button"
                className="arcade-btn is-small"
                onClick={() => setActiveBeat('select')}
              >
                Character Select
              </button>
            </div>
          </div>
        </section>
      )}

      {/* DIRECTOR'S STORYBOARD BEAT TELEMETRY & PARALLAX LAYER SPEC */}
      <section className="comic-panel director-notes-bar">
        <div>
          <span className="section-kicker">
            STORYBOARD BEAT {activeBeatMeta.stepNum}/5 — {activeBeatMeta.headline}
          </span>
          <div style={{ fontSize: '0.84rem', marginTop: 4, color: '#DCE5FF' }}>
            <strong>Timing:</strong> {activeBeatMeta.timingTarget} •{' '}
            <strong>Camera:</strong> {activeBeatMeta.cameraRule}
          </div>
          <div style={{ fontSize: '0.8rem', marginTop: 2, color: '#A9B6D6' }}>
            {activeBeatMeta.vfxDirection}
          </div>
        </div>

        <div className="parallax-spec-pills">
          <span className="telemetry-pill">
            STAGE: {activeStage.name.toUpperCase()}
          </span>
          {activeStage.parallaxNotes.map((note) => (
            <span key={note} className="telemetry-pill">
              {note}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}

export default StoryboardStageStudio;
