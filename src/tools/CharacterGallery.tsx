import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ROSTER,
  ROSTER_BY_ID,
  getFightersByTeam,
  type FighterSpec,
  type FighterStats,
  type MoveSpec,
} from '../data/roster';
import {
  renderFighter,
  renderStageBackdrop,
  type LightingPreset,
} from '../art/fighterRenderer';
import {
  renderFighterPortrait,
  renderVsSplashBanner,
} from '../art/portraitRenderer';

type ViewMode = 'all' | 'marvel' | 'dc' | 'compare';
type ReviewStatus = 'pending' | 'approved' | 'changes_requested';
type MoveFilter = 'all' | 'normal' | 'special' | 'super';
type MatSpacing = 'close' | 'mid' | 'far';

interface FighterReviewEntry {
  status: ReviewStatus;
  tags: string[];
  note: string;
  updatedAt: string;
}

type ReviewStateMap = Record<string, FighterReviewEntry>;

const STORAGE_KEY = 'doomsday_collision_stage1_feedback_v1';

const QUICK_REVIEW_TAGS = [
  'Silhouette',
  'Palette',
  'Proportions',
  'Face / Visor',
  'Cape / Aura',
  'Moveset',
];

const RIVALRY_PRESETS: Array<{ label: string; p1: string; p2: string }> = [
  { label: 'Doom vs. Batman', p1: 'doom', p2: 'batman' },
  { label: 'Thor vs. Shazam', p1: 'thor', p2: 'shazam' },
  { label: 'Namor vs. Aquaman', p1: 'namor', p2: 'aquaman' },
  { label: 'Storm vs. Black Adam', p1: 'storm', p2: 'black-adam' },
  { label: 'Scarlet Witch vs. Zatanna', p1: 'scarlet-witch', p2: 'zatanna' },
  { label: 'Iron Man vs. Sinestro', p1: 'iron-man', p2: 'sinestro' },
  { label: 'Venom vs. Bane', p1: 'venom', p2: 'bane' },
  { label: 'Nightcrawler vs. Deathstroke', p1: 'nightcrawler', p2: 'deathstroke' },
  { label: 'Spider-Man vs. Nightwing', p1: 'spider-man', p2: 'nightwing' },
  { label: 'Hulk vs. Doomsday', p1: 'hulk', p2: 'doomsday' },
  { label: 'Wolverine vs. Wonder Woman', p1: 'wolverine', p2: 'wonder-woman' },
  { label: 'Vision vs. Martian Manhunter', p1: 'vision', p2: 'martian-manhunter' },
  { label: 'Magneto vs. Superman', p1: 'magneto', p2: 'superman' },
  { label: 'Human Torch vs. The Flash', p1: 'torch', p2: 'flash' },
];

const STAT_KEYS: Array<{ key: keyof FighterStats; label: string }> = [
  { key: 'power', label: 'POWER' },
  { key: 'speed', label: 'SPEED' },
  { key: 'range', label: 'RANGE' },
  { key: 'defense', label: 'DEFENSE' },
  { key: 'complexity', label: 'COMPLEXITY' },
];

function createDefaultReviewMap(): ReviewStateMap {
  const initial: ReviewStateMap = {};
  for (const fighter of ROSTER) {
    initial[fighter.id] = {
      status: 'pending',
      tags: [],
      note: '',
      updatedAt: '',
    };
  }
  return initial;
}

function loadPersistedReviews(): ReviewStateMap {
  const defaults = createDefaultReviewMap();
  if (typeof window === 'undefined') {
    return defaults;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, Partial<FighterReviewEntry>>;
    for (const fighter of ROSTER) {
      const saved = parsed[fighter.id];
      if (saved) {
        defaults[fighter.id] = {
          status:
            saved.status === 'approved' ||
            saved.status === 'changes_requested' ||
            saved.status === 'pending'
              ? saved.status
              : 'pending',
          tags: Array.isArray(saved.tags)
            ? saved.tags.filter((t): t is string => typeof t === 'string')
            : [],
          note: typeof saved.note === 'string' ? saved.note : '',
          updatedAt: typeof saved.updatedAt === 'string' ? saved.updatedAt : '',
        };
      }
    }
  } catch {
    // Ignore malformed localStorage entries
  }
  return defaults;
}

function buildFeedbackMarkdown(reviews: ReviewStateMap): string {
  const approvedCount = ROSTER.filter(
    (f) => reviews[f.id]?.status === 'approved',
  ).length;
  const tweakCount = ROSTER.filter(
    (f) => reviews[f.id]?.status === 'changes_requested',
  ).length;
  const timestamp = new Date().toISOString();

  const lines: string[] = [
    '# DOOMSDAY COLLISION: MARVEL vs. DC — Stage 1 Character Review & Sign-Off',
    '',
    `> **Last Exported:** ${timestamp}`,
    `> **Roster Summary:** ${approvedCount} / ${ROSTER.length} Approved | ${tweakCount} Flagged for Visual/Moveset Tweaks`,
    '',
    '| # | Fighter | Team | Edition | Review Status | Focus Tags | Design Notes |',
    '|---|---|---|---|---|---|---|',
  ];

  for (const fighter of ROSTER) {
    const entry = reviews[fighter.id] ?? {
      status: 'pending',
      tags: [],
      note: '',
      updatedAt: '',
    };
    const statusBadge =
      entry.status === 'approved'
        ? '`APPROVED`'
        : entry.status === 'changes_requested'
          ? '`TWEAK REQUESTED`'
          : '`PENDING`';
    const tagsText = entry.tags.length > 0 ? entry.tags.join(', ') : '—';
    const cleanNote =
      entry.note.trim().length > 0
        ? entry.note.trim().replace(/\r?\n/g, ' ').replace(/\|/g, '\\|')
        : '—';
    lines.push(
      `| ${fighter.order} | **${fighter.name}** | ${fighter.team.toUpperCase()} | ${fighter.edition} | ${statusBadge} | ${tagsText} | ${cleanNote} |`,
    );
  }

  lines.push('', '## Detailed Per-Fighter Notes', '');
  for (const fighter of ROSTER) {
    const entry = reviews[fighter.id];
    if (entry && (entry.note.trim().length > 0 || entry.tags.length > 0)) {
      lines.push(`### ${fighter.order}. ${fighter.name} (${fighter.edition})`);
      lines.push(`- **Status:** ${entry.status.toUpperCase()}`);
      if (entry.tags.length > 0) {
        lines.push(`- **Tags:** ${entry.tags.join(', ')}`);
      }
      if (entry.note.trim().length > 0) {
        lines.push(`- **Note:** ${entry.note.trim()}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

function ArchetypeRadarSvg({
  primary,
  secondary,
}: {
  primary: FighterSpec;
  secondary?: FighterSpec;
}) {
  const size = 200;
  const cx = size / 2;
  const cy = size / 2 + 4;
  const maxR = 68;

  const pointFor = (index: number, value10: number) => {
    const angle = -Math.PI / 2 + (index / STAT_KEYS.length) * Math.PI * 2;
    const r = (value10 / 10) * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  const buildPolygon = (stats: FighterStats) =>
    STAT_KEYS.map((item, idx) => {
      const p = pointFor(idx, stats[item.key]);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  return (
    <svg
      width={236}
      height={204}
      viewBox="-26 -6 252 212"
      aria-label="Archetype Radar Chart"
    >
      {[2, 4, 6, 8, 10].map((ring) => (
        <polygon
          key={ring}
          points={STAT_KEYS.map((_, idx) => {
            const p = pointFor(idx, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ')}
          fill={ring === 10 ? 'rgba(12, 16, 28, 0.7)' : 'none'}
          stroke="rgba(190, 206, 242, 0.18)"
          strokeWidth={ring === 10 ? 2 : 1}
        />
      ))}

      {STAT_KEYS.map((item, idx) => {
        const outer = pointFor(idx, 10);
        const labelPt = pointFor(idx, 12.6);
        return (
          <g key={item.key}>
            <line
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="rgba(190, 206, 242, 0.2)"
              strokeWidth={1}
            />
            <text
              x={labelPt.x}
              y={labelPt.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#D9E3FF"
              fontSize="9.5"
              fontWeight="800"
              fontFamily="Bahnschrift, sans-serif"
            >
              {item.label}
            </text>
          </g>
        );
      })}

      {secondary && (
        <polygon
          points={buildPolygon(secondary.stats)}
          fill="rgba(22, 119, 255, 0.28)"
          stroke="#49A1FF"
          strokeWidth={2.5}
        />
      )}

      <polygon
        points={buildPolygon(primary.stats)}
        fill="rgba(255, 212, 59, 0.32)"
        stroke="#FFD43B"
        strokeWidth={2.8}
      />
    </svg>
  );
}

function PortraitCanvas({
  fighter,
  silhouetteMode,
  halftoneMode,
  crisisMode,
  compact = false,
  testId,
}: {
  fighter: FighterSpec;
  silhouetteMode: boolean;
  halftoneMode: boolean;
  crisisMode: boolean;
  compact?: boolean;
  testId?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    renderFighterPortrait(el, fighter, {
      silhouetteMode,
      halftoneMode,
      crisisMode,
      compact,
    });
  }, [fighter, silhouetteMode, halftoneMode, crisisMode, compact]);

  return (
    <canvas
      ref={canvasRef}
      data-testid={testId}
      className={compact ? 'mini-portrait-canvas' : 'portrait-canvas'}
      width={compact ? 124 : 320}
      height={compact ? 116 : 220}
    />
  );
}

function formatOnBlock(onBlock: MoveSpec['frames']['onBlock']): {
  text: string;
  toneClass: string;
} {
  if (onBlock === 'N/A') {
    return { text: 'On Block: Unblockable / Grab', toneClass: '' };
  }
  if (onBlock > 0) {
    return { text: `On Block: +${onBlock}f`, toneClass: 'is-plus' };
  }
  if (onBlock >= -5) {
    return { text: `On Block: ${onBlock}f (Safe)`, toneClass: 'is-safe' };
  }
  return { text: `On Block: ${onBlock}f`, toneClass: 'is-punish' };
}

export function CharacterGallery(): React.JSX.Element {
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [selectedId, setSelectedId] = useState<string>('doom');
  const [facing, setFacing] = useState<1 | -1>(1);
  const [silhouetteMode, setSilhouetteMode] = useState<boolean>(false);
  const [halftoneMode, setHalftoneMode] = useState<boolean>(true);
  const [lightingPreset, setLightingPreset] =
    useState<LightingPreset>('arcade-neutral');
  const [motionSpeed, setMotionSpeed] = useState<number>(1);
  const [moveFilter, setMoveFilter] = useState<MoveFilter>('all');

  // Head-to-Head Comparison state
  const [compareP1Id, setCompareP1Id] = useState<string>('doom');
  const [compareP2Id, setCompareP2Id] = useState<string>('batman');
  const [matSpacing, setMatSpacing] = useState<MatSpacing>('mid');

  // Persistent Stage 1 review & design notes state
  const [reviews, setReviews] = useState<ReviewStateMap>(() =>
    loadPersistedReviews(),
  );
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string>('');

  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const compareCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vsBannerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fpsBadgeRef = useRef<HTMLSpanElement | null>(null);
  const canvasMetricsRef = useRef<{ w: number; h: number }>({
    w: 680,
    h: 450,
  });

  // Persist reviews to localStorage automatically
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews));
    } catch {
      // Ignore storage quota errors
    }
  }, [reviews]);

  // Keyboard shortcuts for rapid creative director inspection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.key >= '1' && e.key <= '9') || e.key === '0') {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        const picked = ROSTER[idx];
        if (picked) {
          setSelectedId(picked.id);
          if (viewMode === 'compare') {
            setViewMode('all');
          }
        }
      } else if (e.key === 's' || e.key === 'S') {
        setSilhouetteMode((prev) => !prev);
      } else if (e.key === 'h' || e.key === 'H') {
        setHalftoneMode((prev) => !prev);
      } else if (e.key === 'c' || e.key === 'C') {
        setViewMode((prev) => (prev === 'compare' ? 'all' : 'compare'));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode]);

  const visibleRoster = useMemo(() => {
    if (viewMode === 'marvel') return getFightersByTeam('marvel');
    if (viewMode === 'dc') return getFightersByTeam('dc');
    return ROSTER;
  }, [viewMode]);

  // Keep selected fighter aligned when toggling Team Marvel / Team DC
  useEffect(() => {
    if (viewMode === 'marvel' || viewMode === 'dc') {
      const belongs = visibleRoster.some((f) => f.id === selectedId);
      if (!belongs && visibleRoster[0]) {
        setSelectedId(visibleRoster[0].id);
      }
    }
  }, [viewMode, visibleRoster, selectedId]);

  const activeFighter: FighterSpec =
    ROSTER_BY_ID[selectedId] ?? ROSTER[0]!;
  const p1Fighter: FighterSpec =
    ROSTER_BY_ID[compareP1Id] ?? ROSTER[0]!;
  const p2Fighter: FighterSpec =
    ROSTER_BY_ID[compareP2Id] ?? ROSTER[6]!;

  // Render VS splash banner when in Head-to-Head Comparison mode
  useEffect(() => {
    if (viewMode !== 'compare') return;
    const banner = vsBannerCanvasRef.current;
    if (!banner) return;
    renderVsSplashBanner(banner, p1Fighter, p2Fighter, {
      halftoneMode,
      crisisMode: lightingPreset === 'low-hp-crisis',
    });
  }, [viewMode, p1Fighter, p2Fighter, halftoneMode, lightingPreset]);

  // Cache active stage canvas dimensions via ResizeObserver (zero layout queries inside rAF!)
  useEffect(() => {
    const activeCanvas =
      viewMode === 'compare'
        ? compareCanvasRef.current
        : stageCanvasRef.current;
    if (!activeCanvas) return;

    const syncSize = () => {
      const rect = activeCanvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvasMetricsRef.current = {
          w: Math.max(320, Math.round(rect.width)),
          h: Math.max(300, Math.round(rect.height)),
        };
      }
    };
    syncSize();

    const observer = new ResizeObserver(syncSize);
    observer.observe(activeCanvas);
    return () => observer.disconnect();
  }, [viewMode]);

  // 60 FPS requestAnimationFrame render loop for Single Stage or Comparison Mat
  useEffect(() => {
    let rafId = 0;
    let simTime = 0;
    let lastTimestamp = performance.now();
    let frameCounter = 0;
    let fpsWindowStart = lastTimestamp;

    const tick = (now: number) => {
      const rawGapMs = now - lastTimestamp;
      const dtSec = Math.min(0.05, Math.max(0, rawGapMs / 1000));
      lastTimestamp = now;
      simTime += dtSec * motionSpeed;

      if (rawGapMs > 140) {
        // Ignore external browser freeze spikes (tab switch / screenshot capture)
        frameCounter = 0;
        fpsWindowStart = now;
      } else {
        frameCounter += 1;
        if (now - fpsWindowStart >= 500) {
          const measured = Math.min(
            60,
            Math.max(
              1,
              Math.round(
                (frameCounter * 1000) / Math.max(1, now - fpsWindowStart),
              ),
            ),
          );
          if (fpsBadgeRef.current) {
            fpsBadgeRef.current.textContent =
              viewMode === 'compare' ? `${measured} FPS MAT` : `${measured} FPS`;
          }
          frameCounter = 0;
          fpsWindowStart = now;
        }
      }

      const activeCanvas =
        viewMode === 'compare'
          ? compareCanvasRef.current
          : stageCanvasRef.current;

      if (activeCanvas) {
        const dpr = window.devicePixelRatio || 1;
        const logicalW = canvasMetricsRef.current.w;
        const logicalH = canvasMetricsRef.current.h;
        const targetW = Math.round(logicalW * dpr);
        const targetH = Math.round(logicalH * dpr);

        if (activeCanvas.width !== targetW || activeCanvas.height !== targetH) {
          activeCanvas.width = targetW;
          activeCanvas.height = targetH;
        }

        const ctx = activeCanvas.getContext('2d');
        if (ctx) {
          const drawT0 = performance.now();
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, logicalW, logicalH);

          const groundY = Math.round(logicalH * 0.84);
          const baseUnitPx =
            viewMode === 'compare'
              ? Math.min(265, logicalH * 0.58)
              : Math.min(295, logicalH * 0.64);

          renderStageBackdrop(ctx, logicalW, logicalH, {
            silhouetteMode,
            halftoneMode,
            lightingPreset,
            groundY,
            baseUnitPx,
            showMetricRuler: true,
            isComparisonMat: viewMode === 'compare',
          });

          if (viewMode === 'compare') {
            const offsetFactor =
              matSpacing === 'close'
                ? 0.14
                : matSpacing === 'mid'
                  ? 0.23
                  : 0.34;
            const leftX = Math.round(logicalW * (0.5 - offsetFactor));
            const rightX = Math.round(logicalW * (0.5 + offsetFactor));

            renderFighter(ctx, p1Fighter, {
              timeSec: simTime,
              facing: 1,
              groundX: leftX,
              groundY,
              baseUnitPx,
              silhouetteMode,
              halftoneMode,
              lightingPreset,
              showNameplate: true,
            });

            renderFighter(ctx, p2Fighter, {
              timeSec: simTime + 0.35,
              facing: -1,
              groundX: rightX,
              groundY,
              baseUnitPx,
              silhouetteMode,
              halftoneMode,
              lightingPreset,
              showNameplate: true,
            });
          } else {
            renderFighter(ctx, activeFighter, {
              timeSec: simTime,
              facing,
              groundX: Math.round(logicalW * 0.52),
              groundY,
              baseUnitPx,
              silhouetteMode,
              halftoneMode,
              lightingPreset,
              showNameplate: false,
            });
          }

          ctx.restore();
          const drawElapsed = performance.now() - drawT0;
          activeCanvas.dataset.lastDrawMs = drawElapsed.toFixed(2);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    viewMode,
    activeFighter,
    p1Fighter,
    p2Fighter,
    facing,
    silhouetteMode,
    halftoneMode,
    lightingPreset,
    motionSpeed,
    matSpacing,
  ]);

  const activeReview: FighterReviewEntry = reviews[activeFighter.id] ?? {
    status: 'pending',
    tags: [],
    note: '',
    updatedAt: '',
  };

  const updateFighterReview = useCallback(
    (fighterId: string, patch: Partial<FighterReviewEntry>) => {
      setReviews((prev) => {
        const current = prev[fighterId] ?? {
          status: 'pending',
          tags: [],
          note: '',
          updatedAt: '',
        };
        return {
          ...prev,
          [fighterId]: {
            ...current,
            ...patch,
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [],
  );

  const toggleReviewTag = (tag: string) => {
    const exists = activeReview.tags.includes(tag);
    const nextTags = exists
      ? activeReview.tags.filter((t) => t !== tag)
      : [...activeReview.tags, tag];
    updateFighterReview(activeFighter.id, { tags: nextTags });
  };

  const handleExportFeedback = async (alsoDownload = false) => {
    const markdown = buildFeedbackMarkdown(reviews);
    let savedOnDisk = false;

    try {
      const response = await fetch('/__stage1/export-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown }),
      });
      if (response.ok) {
        savedOnDisk = true;
      }
    } catch {
      savedOnDisk = false;
    }

    if (alsoDownload || !savedOnDisk) {
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'STAGE1_FEEDBACK.md';
      anchor.click();
      URL.revokeObjectURL(url);
    }

    setExportMessage(
      savedOnDisk
        ? 'Saved directly to docs/STAGE1_FEEDBACK.md!'
        : 'Downloaded STAGE1_FEEDBACK.md!',
    );
    window.setTimeout(() => setExportMessage(''), 4000);
  };

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard?.writeText(hex);
    } catch {
      // Clipboard optional in headless contexts
    }
    setCopiedHex(hex);
    window.setTimeout(() => setCopiedHex(null), 1400);
  };

  const approvedCount = useMemo(
    () => ROSTER.filter((f) => reviews[f.id]?.status === 'approved').length,
    [reviews],
  );

  const filteredMoves = useMemo(() => {
    const all: MoveSpec[] = [
      ...activeFighter.moveset.normals,
      ...activeFighter.moveset.specials,
      activeFighter.moveset.superMove,
    ];
    if (moveFilter === 'all') return all;
    return all.filter((m) => m.category === moveFilter);
  }, [activeFighter, moveFilter]);

  return (
    <div className="gallery-shell">
      {/* TOP ARCADE HEADER */}
      <header className="arcade-header">
        <div className="brand-block">
          <div className="stage-pill-row">
            <span className="stage-badge">STAGE 1 // CHARACTER BIBLE</span>
            <span style={{ fontSize: '0.78rem', color: '#B7C4E8', fontWeight: 700 }}>
              MvC2 × Guilty Gear Strive Cel-Ink Studio Workflow
            </span>
          </div>
          <h1 className="game-title">
            DOOMSDAY COLLISION: MARVEL <span className="vs-gold">VS.</span> DC
          </h1>
        </div>

        <div className="header-actions">
          <button
            type="button"
            data-testid="mode-all"
            className={`arcade-btn ${viewMode === 'all' ? 'is-active' : ''}`}
            onClick={() => setViewMode('all')}
          >
            All Roster ({ROSTER.length})
          </button>
          <button
            type="button"
            data-testid="mode-marvel"
            className={`arcade-btn is-marvel ${viewMode === 'marvel' ? 'is-active' : ''}`}
            onClick={() => setViewMode('marvel')}
          >
            Team Marvel ({getFightersByTeam('marvel').length})
          </button>
          <button
            type="button"
            data-testid="mode-dc"
            className={`arcade-btn is-dc ${viewMode === 'dc' ? 'is-active' : ''}`}
            onClick={() => setViewMode('dc')}
          >
            Team DC ({getFightersByTeam('dc').length})
          </button>
          <button
            type="button"
            data-testid="mode-compare"
            className={`arcade-btn ${viewMode === 'compare' ? 'is-active' : ''}`}
            onClick={() => setViewMode('compare')}
          >
            Head-to-Head VS Mat
          </button>
          <button
            type="button"
            data-testid="export-feedback-btn"
            className="arcade-btn is-export"
            onClick={() => void handleExportFeedback(false)}
          >
            Save STAGE1_FEEDBACK.md ({approvedCount}/{ROSTER.length})
          </button>
        </div>
      </header>

      {/* VISUAL INSPECTION TOOLBAR */}
      <section className="comic-panel toolbar-strip" aria-label="Visual Render Controls">
        <div className="toolbar-group">
          <span className="toolbar-label">Proof Modes:</span>
          <button
            type="button"
            data-testid="toggle-silhouette"
            className={`arcade-btn is-small ${silhouetteMode ? 'is-active' : ''}`}
            onClick={() => setSilhouetteMode((v) => !v)}
          >
            {silhouetteMode ? '■ Silhouette ON' : '□ Silhouette Check (S)'}
          </button>
          <button
            type="button"
            data-testid="toggle-halftone"
            className={`arcade-btn is-small ${halftoneMode ? 'is-active' : ''}`}
            onClick={() => setHalftoneMode((v) => !v)}
          >
            {halftoneMode ? '◉ Halftone ON' : '○ Halftone (H)'}
          </button>
        </div>

        <div className="toolbar-group">
          <span className="toolbar-label">Lighting:</span>
          {(
            [
              { id: 'arcade-neutral', label: 'Neutral' },
              { id: 'dramatic-rim', label: 'Dramatic Rim' },
              { id: 'cosmic-backlight', label: 'Cosmic' },
              { id: 'low-hp-crisis', label: 'Low-HP / Void' },
            ] as Array<{ id: LightingPreset; label: string }>
          ).map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`lighting-${preset.id}`}
              className={`arcade-btn is-small ${
                lightingPreset === preset.id ? 'is-active' : ''
              }`}
              onClick={() => setLightingPreset(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="toolbar-group">
          <span className="toolbar-label">Rig Speed:</span>
          {[
            { label: '1x', val: 1 },
            { label: '0.35x', val: 0.35 },
            { label: 'Pause', val: 0 },
          ].map((sp) => (
            <button
              key={sp.label}
              type="button"
              className={`arcade-btn is-small ${motionSpeed === sp.val ? 'is-active' : ''}`}
              onClick={() => setMotionSpeed(sp.val)}
            >
              {sp.label}
            </button>
          ))}
        </div>
      </section>

      {exportMessage && (
        <div
          data-testid="export-toast"
          className="comic-panel"
          style={{
            padding: '10px 16px',
            background: '#132B22',
            color: '#57FFA9',
            fontWeight: 800,
          }}
        >
          ✓ {exportMessage}
        </div>
      )}

      {viewMode !== 'compare' ? (
        <>
          {/* ROSTER SELECTOR STRIP */}
          <nav className="roster-strip" aria-label="Fighter Roster">
            {visibleRoster.map((fighter) => {
              const rev = reviews[fighter.id];
              const revStatus = rev?.status ?? 'pending';
              return (
                <button
                  key={fighter.id}
                  type="button"
                  data-testid={`roster-card-${fighter.id}`}
                  className={`fighter-card-btn ${
                    fighter.id === activeFighter.id ? 'is-selected' : ''
                  }`}
                  onClick={() => setSelectedId(fighter.id)}
                >
                  <div className="mini-portrait-wrap">
                    <PortraitCanvas
                      fighter={fighter}
                      silhouetteMode={silhouetteMode}
                      halftoneMode={halftoneMode}
                      crisisMode={lightingPreset === 'low-hp-crisis'}
                      compact
                    />
                  </div>
                  <div className="card-meta">
                    <span className={`team-tag ${fighter.team}`}>
                      {fighter.team.toUpperCase()}
                    </span>
                    <span className="card-name">{fighter.name}</span>
                    <span className="card-sub">
                      {fighter.anatomy.heightMeters.toFixed(2)}m • {fighter.archetype}
                    </span>
                  </div>
                  <span className={`review-dot ${revStatus}`}>
                    {revStatus === 'approved'
                      ? '✓ OK'
                      : revStatus === 'changes_requested'
                        ? '✎ NOTE'
                        : `#${fighter.order}`}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* SINGLE FIGHTER INSPECTOR */}
          <main className="inspector-grid">
            {/* LEFT: LIVE 60 FPS STAGE RIG + APPROVAL PANEL */}
            <div className="left-stage-col">
              <section className="comic-panel viewport-card">
                <div className="viewport-topbar">
                  <div className="telemetry-badges">
                    <span className={`team-tag ${activeFighter.team}`}>
                      {activeFighter.edition}
                    </span>
                    <span className="telemetry-pill">
                      HT {activeFighter.anatomy.heightMeters.toFixed(2)}m (
                      {activeFighter.anatomy.scaleRatio.toFixed(2)}x)
                    </span>
                    <span className="telemetry-pill">
                      {activeFighter.anatomy.hoverBasePx > 0 ? 'HOVER STANCE' : 'GROUNDED IK'}
                    </span>
                    <span
                      ref={fpsBadgeRef}
                      className="telemetry-pill fps-good"
                      data-testid="fps-badge"
                    >
                      60 FPS
                    </span>
                  </div>

                  <button
                    type="button"
                    className="arcade-btn is-small"
                    onClick={() => setFacing((f) => (f === 1 ? -1 : 1))}
                  >
                    {facing === 1 ? 'Facing: P1 →' : 'Facing: ← P2'}
                  </button>
                </div>

                <div className="stage-canvas-box">
                  <canvas
                    ref={stageCanvasRef}
                    data-testid="stage-canvas"
                    className="stage-canvas"
                  />
                </div>

                <div className="silhouette-readout">
                  <span className="section-kicker">
                    Silhouette & Art Bible Checkpoints
                  </span>
                  <div style={{ fontSize: '0.86rem', fontWeight: 700 }}>
                    {activeFighter.silhouetteSummary}
                  </div>
                  <ul className="pillar-list">
                    {activeFighter.designPillars.map((pillar) => (
                      <li key={pillar}>{pillar}</li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* APPROVE FIGHTER / ADD DESIGN NOTE */}
              <section
                className="comic-panel feedback-card"
                data-testid="review-panel"
              >
                <div className="feedback-header">
                  <div>
                    <div className="section-kicker">Stage 1 Sign-Off</div>
                    <h2 className="box-title" style={{ marginTop: 2 }}>
                      Approve {activeFighter.name} / Add Design Note
                    </h2>
                  </div>

                  <div className="status-btn-row">
                    <button
                      type="button"
                      data-testid="approve-fighter-btn"
                      className={`arcade-btn is-small ${
                        activeReview.status === 'approved' ? 'is-export' : ''
                      }`}
                      onClick={() =>
                        updateFighterReview(activeFighter.id, {
                          status: 'approved',
                        })
                      }
                    >
                      ✓ Approve Fighter
                    </button>
                    <button
                      type="button"
                      data-testid="flag-fighter-btn"
                      className={`arcade-btn is-small ${
                        activeReview.status === 'changes_requested'
                          ? 'is-active'
                          : ''
                      }`}
                      onClick={() =>
                        updateFighterReview(activeFighter.id, {
                          status: 'changes_requested',
                        })
                      }
                    >
                      ✎ Request Tweak
                    </button>
                    {activeReview.status !== 'pending' && (
                      <button
                        type="button"
                        className="arcade-btn is-small"
                        onClick={() =>
                          updateFighterReview(activeFighter.id, {
                            status: 'pending',
                          })
                        }
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                <div className="tag-chip-row">
                  {QUICK_REVIEW_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className={`tag-chip ${
                        activeReview.tags.includes(tag) ? 'is-on' : ''
                      }`}
                      onClick={() => toggleReviewTag(tag)}
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                <textarea
                  data-testid="design-note-input"
                  className="note-textarea"
                  value={activeReview.note}
                  onChange={(e) =>
                    updateFighterReview(activeFighter.id, {
                      note: e.target.value,
                    })
                  }
                  placeholder={`Write visual, proportion, palette, or moveset notes for ${activeFighter.name} (persisted in localStorage & exported to docs/STAGE1_FEEDBACK.md)...`}
                />

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: '0.76rem', color: '#9BA9CC' }}>
                    Auto-saved locally • Status:{' '}
                    <strong style={{ color: '#FFD43B' }}>
                      {activeReview.status.toUpperCase()}
                    </strong>
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="arcade-btn is-small is-export"
                      onClick={() => void handleExportFeedback(false)}
                    >
                      Write to docs/STAGE1_FEEDBACK.md
                    </button>
                    <button
                      type="button"
                      className="arcade-btn is-small"
                      onClick={() => void handleExportFeedback(true)}
                    >
                      Download .MD
                    </button>
                  </div>
                </div>
              </section>
            </div>

            {/* RIGHT: PORTRAIT, PALETTE, STATS & MOVESET */}
            <div className="right-spec-col">
              {/* HERO IDENTITY & DIAGONAL VS PORTRAIT */}
              <section className="comic-panel identity-banner">
                <div className="portrait-frame">
                  <PortraitCanvas
                    fighter={activeFighter}
                    silhouetteMode={silhouetteMode}
                    halftoneMode={halftoneMode}
                    crisisMode={lightingPreset === 'low-hp-crisis'}
                    testId="inspector-portrait"
                  />
                </div>
                <div className="identity-details">
                  <div className="stage-pill-row">
                    <span className={`team-tag ${activeFighter.team}`}>
                      {activeFighter.teamLabel}
                    </span>
                    <span style={{ fontSize: '0.76rem', color: '#9FB0D6' }}>
                      FIGHTER #{activeFighter.order}
                    </span>
                  </div>
                  <h2 className="fighter-headline" data-testid="fighter-name">
                    {activeFighter.name}
                  </h2>
                  <div className="alter-ego-line">{activeFighter.alterEgo}</div>
                  <span className="archetype-pill">{activeFighter.archetype}</span>
                  <p className="fighter-quote">“{activeFighter.quote}”</p>
                </div>
              </section>

              {/* 4-SWATCH PALETTE & ARCHETYPE RADAR / STAT BARS */}
              <div className="visual-spec-grid">
                <section
                  className="comic-panel spec-box"
                  data-testid="palette-section"
                >
                  <h3 className="box-title">
                    <span>4-Swatch Color Script</span>
                    <span style={{ fontSize: '0.7rem', color: '#9FB0D6' }}>
                      Shadow / Base / Rim
                    </span>
                  </h3>
                  <div className="palette-list">
                    {activeFighter.palette.map((swatch) => (
                      <div
                        key={swatch.token}
                        data-testid={`swatch-${swatch.token}`}
                        className="swatch-row"
                        onClick={() => void handleCopyHex(swatch.hex)}
                        title="Click to copy hex"
                      >
                        <div className="swatch-chip-triad">
                          <div style={{ background: swatch.shadowHex }} />
                          <div style={{ background: swatch.hex }} />
                          <div style={{ background: swatch.highlightHex }} />
                        </div>
                        <div className="swatch-info">
                          <div className="swatch-title-line">
                            <span className="swatch-name">{swatch.label}</span>
                            <span className="swatch-hex">
                              {copiedHex === swatch.hex ? 'COPIED!' : swatch.hex}
                            </span>
                          </div>
                          <span className="swatch-role">{swatch.role}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section
                  className="comic-panel spec-box"
                  data-testid="stats-section"
                >
                  <h3 className="box-title">
                    <span>Archetype Radar & Stats</span>
                    <span style={{ fontSize: '0.72rem', color: '#FFD43B' }}>
                      10-PT SCALE
                    </span>
                  </h3>
                  <div className="stats-layout">
                    <div className="radar-wrap">
                      <ArchetypeRadarSvg primary={activeFighter} />
                    </div>
                    <div className="stat-bars">
                      {STAT_KEYS.map((st) => {
                        const value = activeFighter.stats[st.key];
                        return (
                          <div
                            key={st.key}
                            className="stat-bar-row"
                            data-testid={`stat-${st.key}`}
                          >
                            <span>{st.label}</span>
                            <div className="stat-track">
                              <div
                                className="stat-fill"
                                style={{ width: `${value * 10}%` }}
                              />
                            </div>
                            <span style={{ textAlign: 'right' }}>{value}/10</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>

              {/* COMPLETE MOVESET ARCHITECTURE */}
              <section
                className="comic-panel moveset-card"
                data-testid="moveset-section"
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <h3 className="box-title">
                    Complete Moveset & Frame-Data Targets
                  </h3>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {(
                      [
                        { id: 'all', label: 'All (9)' },
                        { id: 'normal', label: 'Normals (5)' },
                        { id: 'special', label: 'Specials (3)' },
                        { id: 'super', label: 'Lv.3 Super' },
                      ] as Array<{ id: MoveFilter; label: string }>
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        className={`arcade-btn is-small ${
                          moveFilter === tab.id ? 'is-active' : ''
                        }`}
                        onClick={() => setMoveFilter(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="move-list">
                  {filteredMoves.map((move) => {
                    const blockInfo = formatOnBlock(move.frames.onBlock);
                    return (
                      <article
                        key={move.id}
                        data-testid={`move-card-${move.category}`}
                        className={`move-item ${
                          move.category === 'super' ? 'is-super' : ''
                        }`}
                      >
                        <div className="move-top-row">
                          <div className="move-title-group">
                            <span className={`move-cat-badge ${move.category}`}>
                              {move.category === 'super'
                                ? 'LV.3 SUPER'
                                : move.category.toUpperCase()}
                            </span>
                            <span className="move-name">{move.name}</span>
                            {move.tags.map((tag) => (
                              <span
                                key={tag}
                                style={{
                                  fontSize: '0.7rem',
                                  padding: '1px 6px',
                                  background: '#242d47',
                                  border: '1px solid #090b10',
                                  color: '#CBD7F8',
                                }}
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                          <span className="move-input-pill">{move.input}</span>
                        </div>

                        <div className="frame-strip">
                          <span className="frame-pill">
                            Startup: {move.frames.startup}f
                          </span>
                          <span className="frame-pill">
                            Active: {move.frames.active}f
                          </span>
                          <span className="frame-pill">
                            Recovery: {move.frames.recovery}f
                          </span>
                          <span className={`frame-pill ${blockInfo.toneClass}`}>
                            {blockInfo.text}
                          </span>
                          <span className="frame-pill">
                            Dmg: {move.frames.damage}
                          </span>
                          {move.frames.invuln && (
                            <span
                              className="frame-pill"
                              style={{ color: '#FFD43B' }}
                            >
                              {move.frames.invuln}
                            </span>
                          )}
                        </div>

                        <p className="move-summary">{move.summary}</p>
                        <div className="move-vfx-line">
                          <strong>VFX Cue:</strong> {move.vfxCue}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>
          </main>
        </>
      ) : (
        /* HEAD-TO-HEAD COMPARISON TEST MAT */
        <main className="compare-layout" data-testid="compare-view">
          <section className="comic-panel compare-controls">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div>
                <span className="section-kicker">
                  Silhouette, Scale & Color Contrast Lab
                </span>
                <h2 className="box-title">
                  Head-to-Head Neutral Test Mat Comparison
                </h2>
              </div>

              <div className="toolbar-group">
                <span className="toolbar-label">Rivalry Presets:</span>
                {RIVALRY_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className={`arcade-btn is-small ${
                      compareP1Id === preset.p1 && compareP2Id === preset.p2
                        ? 'is-active'
                        : ''
                    }`}
                    onClick={() => {
                      setCompareP1Id(preset.p1);
                      setCompareP2Id(preset.p2);
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="duel-pickers">
              <div className="picker-box">
                <span className="toolbar-label">Player 1 (Left // Facing Right)</span>
                <select
                  data-testid="compare-p1-select"
                  className="fighter-select"
                  value={compareP1Id}
                  onChange={(e) => setCompareP1Id(e.target.value)}
                >
                  {ROSTER.map((f) => (
                    <option key={f.id} value={f.id}>
                      [{f.team.toUpperCase()}] {f.name} ({f.anatomy.heightMeters.toFixed(2)}m —{' '}
                      {f.archetype})
                    </option>
                  ))}
                </select>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  alignItems: 'center',
                }}
              >
                <button
                  type="button"
                  className="arcade-btn is-small"
                  onClick={() => {
                    setCompareP1Id(compareP2Id);
                    setCompareP2Id(compareP1Id);
                  }}
                >
                  ⇄ Swap Sides
                </button>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(
                    [
                      { id: 'close', label: 'Close' },
                      { id: 'mid', label: 'Footsies' },
                      { id: 'far', label: 'Zoning' },
                    ] as Array<{ id: MatSpacing; label: string }>
                  ).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      className={`arcade-btn is-small ${
                        matSpacing === sp.id ? 'is-active' : ''
                      }`}
                      onClick={() => setMatSpacing(sp.id)}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="picker-box">
                <span className="toolbar-label">Player 2 (Right // Facing Left)</span>
                <select
                  data-testid="compare-p2-select"
                  className="fighter-select"
                  value={compareP2Id}
                  onChange={(e) => setCompareP2Id(e.target.value)}
                >
                  {ROSTER.map((f) => (
                    <option key={f.id} value={f.id}>
                      [{f.team.toUpperCase()}] {f.name} ({f.anatomy.heightMeters.toFixed(2)}m —{' '}
                      {f.archetype})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* DIAGONAL INTERLOCKING VS PORTRAIT BANNER */}
          <div className="comic-panel vs-banner-wrap">
            <canvas
              ref={vsBannerCanvasRef}
              data-testid="vs-banner-canvas"
              className="vs-banner-canvas"
            />
          </div>

          {/* SHARED 60 FPS NEUTRAL TEST MAT */}
          <section className="comic-panel viewport-card">
            <div className="viewport-topbar">
              <div className="telemetry-badges">
                <span className="telemetry-pill">
                  HEIGHT DELTA:{' '}
                  {Math.abs(
                    (p1Fighter.anatomy.heightMeters -
                      p2Fighter.anatomy.heightMeters) *
                      100,
                  ).toFixed(0)}{' '}
                  cm
                </span>
                <span className="telemetry-pill">
                  P1 {p1Fighter.name}: {p1Fighter.anatomy.heightMeters.toFixed(2)}m (
                  {p1Fighter.anatomy.capeStyle === 'none' ? 'No Cape' : 'Caped'})
                </span>
                <span className="telemetry-pill">
                  P2 {p2Fighter.name}: {p2Fighter.anatomy.heightMeters.toFixed(2)}m (
                  {p2Fighter.anatomy.capeStyle === 'none' ? 'No Cape' : 'Caped'})
                </span>
              </div>
              <span ref={fpsBadgeRef} className="telemetry-pill fps-good">
                60 FPS MAT
              </span>
            </div>

            <div className="compare-mat-box">
              <canvas
                ref={compareCanvasRef}
                data-testid="compare-canvas"
                className="stage-canvas"
              />
            </div>
          </section>

          {/* DUAL OVERLAID RADAR & PALETTE CONTRAST CHECK */}
          <div className="compare-analytics-grid">
            <section className="comic-panel spec-box">
              <h3 className="box-title">
                <span>Archetype Matchup Overlay</span>
                <span style={{ fontSize: '0.75rem' }}>
                  <span style={{ color: '#FFD43B' }}>■ {p1Fighter.name}</span>{' '}
                  <span style={{ color: '#49A1FF', marginLeft: 8 }}>
                    ■ {p2Fighter.name}
                  </span>
                </span>
              </h3>
              <div className="radar-wrap">
                <ArchetypeRadarSvg primary={p1Fighter} secondary={p2Fighter} />
              </div>
            </section>

            <section className="comic-panel spec-box">
              <h3 className="box-title">Side-by-Side Palette Contrast Audit</h3>
              <div className="dual-palette-compare">
                {[p1Fighter, p2Fighter].map((f, idx) => (
                  <div key={`${f.id}-${idx}`} className="palette-list">
                    <div
                      style={{
                        fontFamily: 'Bahnschrift, sans-serif',
                        fontWeight: 900,
                        fontSize: '0.9rem',
                        color: idx === 0 ? '#FFD43B' : '#63B3FF',
                      }}
                    >
                      P{idx + 1} // {f.name.toUpperCase()}
                    </div>
                    {f.palette.map((sw) => (
                      <div key={sw.token} className="swatch-row">
                        <div className="swatch-chip-triad">
                          <div style={{ background: sw.shadowHex }} />
                          <div style={{ background: sw.hex }} />
                          <div style={{ background: sw.highlightHex }} />
                        </div>
                        <div className="swatch-info">
                          <span className="swatch-name">{sw.label}</span>
                          <span className="swatch-hex">{sw.hex}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </main>
      )}
    </div>
  );
}

export default CharacterGallery;
