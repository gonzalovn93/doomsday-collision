import React, { useEffect, useRef } from 'react';
import type { FighterSpec } from '../data/roster';
import { renderFighterPortrait } from '../art/portraitRenderer';

export interface OnomatopoeiaBadge {
  id: number;
  word: string;
  xPct: number; // 15..85
  yPct: number; // 24..68
  fillHex: string;
  textHex: string;
  rotateDeg: number;
}

export interface SuperCutInState {
  side: 'p1' | 'p2';
  fighter: FighterSpec;
  superName: string;
}

export interface ComboPopupState {
  side: 'p1' | 'p2';
  hits: number;
  damage: number;
  callout: string;
}

export interface HudPartnerStatus {
  fighter: FighterSpec;
  hp: number;
  ready: boolean;
}

export interface ArcadeHudProps {
  p1: FighterSpec;
  p2: FighterSpec;
  p1Hp: number; // 0..100
  p1RedHp: number; // 0..100 recoverable trail
  p2Hp: number; // 0..100
  p2RedHp: number; // 0..100 recoverable trail
  p1Meter: number; // 0..300 (3 stocks = 300)
  p2Meter: number; // 0..300
  timerSeconds: number; // 0..99
  combo: ComboPopupState | null;
  onomatopoeias: OnomatopoeiaBadge[];
  superCutIn: SuperCutInState | null;
  koActive: boolean;
  p1RoundsWon?: number;
  p2RoundsWon?: number;
  roundBannerText?: string | null;
  p1Partner?: HudPartnerStatus | null;
  p2Partner?: HudPartnerStatus | null;
  p1Spec3Left?: number;
  p2Spec3Left?: number;
  p1SuperLeft?: number;
  p2SuperLeft?: number;
  p2MaxSuper?: number;
}

function HudCornerPortrait({
  fighter,
  facing,
  crisis,
}: {
  fighter: FighterSpec;
  facing: 1 | -1;
  crisis: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    renderFighterPortrait(ref.current, fighter, {
      facing,
      compact: true,
      halftoneMode: true,
      crisisMode: crisis,
    });
  }, [fighter, facing, crisis]);

  return (
    <canvas
      ref={ref}
      width={116}
      height={104}
      className="hud-portrait-canvas"
    />
  );
}

function SuperCutInPortrait({ fighter }: { fighter: FighterSpec }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    renderFighterPortrait(ref.current, fighter, {
      facing: 1,
      compact: true,
      halftoneMode: true,
      crisisMode: fighter.id === 'sentry',
    });
  }, [fighter]);

  return (
    <canvas
      ref={ref}
      width={340}
      height={210}
      className="super-cutin-portrait-canvas"
    />
  );
}

export function ArcadeHud({
  p1,
  p2,
  p1Hp,
  p1RedHp,
  p2Hp,
  p2RedHp,
  p1Meter,
  p2Meter,
  timerSeconds,
  combo,
  onomatopoeias,
  superCutIn,
  koActive,
  p1RoundsWon = 1,
  p2RoundsWon = 1,
  roundBannerText = null,
  p1Partner = null,
  p2Partner = null,
  p1Spec3Left = 3,
  p2Spec3Left = 3,
  p1SuperLeft = 2,
  p2SuperLeft = 2,
  p2MaxSuper = 2,
}: ArcadeHudProps): React.JSX.Element {
  const p1Stocks = Math.floor(p1Meter / 100);
  const p2Stocks = Math.floor(p2Meter / 100);

  const renderStockCells = (meter: number, isRight: boolean) => {
    return [0, 1, 2].map((stockIdx) => {
      const cellFill = Math.max(0, Math.min(100, meter - stockIdx * 100));
      const isFull = cellFill >= 100;
      return (
        <div
          key={stockIdx}
          className={`hyper-cell ${isFull ? 'is-charged' : ''} ${
            isRight ? 'is-p2' : 'is-p1'
          }`}
        >
          <div
            className="hyper-cell-fill"
            style={{ width: `${cellFill}%` }}
          />
        </div>
      );
    });
  };

  return (
    <div className="arcade-hud-layer" data-testid="arcade-hud">
      {/* TOP BAR: P1 HEALTH + 99 TIMER + P2 HEALTH */}
      <div className="hud-top-row">
        {/* P1 SLANTED COMIC HEALTH WING */}
        <div className="hud-player-wing is-p1">
          <div className="hud-portrait-box">
            <HudCornerPortrait
              fighter={p1}
              facing={1}
              crisis={p1Hp <= 25}
            />
          </div>
          <div className="hud-bars-stack">
            <div className="hud-name-line">
              <span className="hud-fighter-name">{p1.name}</span>
              <span className={`team-tag ${p1.team}`}>
                {p1.team.toUpperCase()}
              </span>
            </div>
            <div
              className="slanted-hp-track is-p1"
              data-testid="p1-hp-bar"
              aria-label="Player 1 Health Bar"
            >
              {/* Red Recoverable Damage Trail */}
              <div
                className="hp-red-trail is-p1"
                data-testid="p1-red-trail"
                style={{ width: `${Math.max(p1Hp, p1RedHp)}%` }}
              />
              {/* Active HP Fill */}
              <div
                className={`hp-active-fill is-p1 ${
                  p1Hp <= 25 ? 'is-danger' : ''
                }`}
                style={{ width: `${p1Hp}%` }}
              />
            </div>
            <div className="hud-win-pips">
              <span className={`win-star ${p1RoundsWon >= 1 ? 'is-lit' : ''}`}>
                ★
              </span>
              <span className={`win-star ${p1RoundsWon >= 2 ? 'is-lit' : ''}`}>
                ★
              </span>
              <span className="hp-numeric-readout" data-testid="p1-hp-readout">
                {Math.round(p1Hp)}% (RED {Math.round(Math.max(0, p1RedHp - p1Hp))}%)
              </span>
              {p1Partner && (
                <span
                  className="hud-partner-pill"
                  data-testid="p1-partner-pill"
                >
                  <span className="partner-name-trunc">
                    ⇄ {p1Partner.fighter.name.toUpperCase()}
                  </span>
                  <span className="partner-meta-fixed">
                    {Math.round(p1Partner.hp)}%{' '}
                    {p1Partner.ready ? '● READY' : '○ WAIT'}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* CENTRAL ARCADE TIMER */}
        <div className="hud-timer-keystone" data-testid="hud-timer">
          <div className="timer-digits">
            {String(Math.max(0, Math.min(99, timerSeconds))).padStart(2, '0')}
          </div>
          <div className="timer-sub">TIME</div>
        </div>

        {/* P2 SLANTED COMIC HEALTH WING */}
        <div className="hud-player-wing is-p2">
          <div className="hud-bars-stack is-right">
            <div className="hud-name-line is-right">
              <span className={`team-tag ${p2.team}`}>
                {p2.team.toUpperCase()}
              </span>
              <span className="hud-fighter-name">{p2.name}</span>
            </div>
            <div
              className="slanted-hp-track is-p2"
              data-testid="p2-hp-bar"
              aria-label="Player 2 Health Bar"
            >
              <div
                className="hp-red-trail is-p2"
                data-testid="p2-red-trail"
                style={{ width: `${Math.max(p2Hp, p2RedHp)}%` }}
              />
              <div
                className={`hp-active-fill is-p2 ${
                  p2Hp <= 25 ? 'is-danger' : ''
                }`}
                style={{ width: `${p2Hp}%` }}
              />
            </div>
            <div className="hud-win-pips is-right">
              {p2Partner && (
                <span
                  className="hud-partner-pill is-p2"
                  data-testid="p2-partner-pill"
                >
                  <span className="partner-meta-fixed">
                    {p2Partner.ready ? 'READY ●' : 'WAIT ○'}{' '}
                    {Math.round(p2Partner.hp)}%
                  </span>
                  <span className="partner-name-trunc">
                    {p2Partner.fighter.name.toUpperCase()} ⇄
                  </span>
                </span>
              )}
              <span className="hp-numeric-readout" data-testid="p2-hp-readout">
                (RED {Math.round(Math.max(0, p2RedHp - p2Hp))}%) {Math.round(p2Hp)}%
              </span>
              <span className={`win-star ${p2RoundsWon >= 1 ? 'is-lit' : ''}`}>
                ★
              </span>
              <span className={`win-star ${p2RoundsWon >= 2 ? 'is-lit' : ''}`}>
                ★
              </span>
            </div>
          </div>
          <div className="hud-portrait-box">
            <HudCornerPortrait
              fighter={p2}
              facing={-1}
              crisis={p2Hp <= 25}
            />
          </div>
        </div>
      </div>

      {/* KINETIC COMBO COUNTER POPUP */}
      {combo && combo.hits >= 2 && (
        <div
          key={`${combo.side}-${combo.hits}`}
          data-testid="combo-popup"
          className={`combo-counter-popup ${
            combo.side === 'p1' ? 'is-left' : 'is-right'
          }`}
        >
          <div className="combo-hits-line">
            <span className="combo-number">{combo.hits}</span>
            <span className="combo-word">HITS!</span>
          </div>
          <div className="combo-tier-pill">{combo.callout}</div>
          <div className="combo-dmg-sub">
            {combo.damage.toLocaleString()} TOTAL DMG
          </div>
        </div>
      )}

      {/* COMIC ONOMATOPOEIA STARBURST SPLAT BADGES (KRAAK!, ZAP!, DOOM!) */}
      {onomatopoeias.map((badge) => (
        <div
          key={badge.id}
          data-testid="onomatopoeia-badge"
          className="comic-splat-badge"
          style={{
            left: `${badge.xPct}%`,
            top: `${badge.yPct}%`,
            transform: `translate(-50%, -50%) rotate(${badge.rotateDeg}deg)`,
          }}
        >
          <svg
            viewBox="0 0 220 120"
            width="172"
            height="94"
            aria-label={badge.word}
          >
            <polygon
              points="110,4 134,26 172,10 166,40 212,42 182,66 210,96 164,92 152,116 118,96 86,116 74,90 24,100 46,68 10,46 54,40 44,10 86,28"
              fill={badge.fillHex}
              stroke="#090B10"
              strokeWidth="6"
              strokeLinejoin="miter"
            />
            <text
              x="110"
              y="66"
              textAnchor="middle"
              dominantBaseline="middle"
              fill={badge.textHex}
              stroke="#090B10"
              strokeWidth="2.6"
              paintOrder="stroke"
              fontFamily="'Trebuchet MS', 'Segoe UI Black', 'Arial Black', sans-serif"
              fontWeight="900"
              letterSpacing="1.5"
              fontSize="30"
            >
              {badge.word}
            </text>
          </svg>
        </div>
      ))}

      {/* LEVEL-3 SUPER CUT-IN FLASH OVERLAY */}
      {superCutIn && (
        <div
          className={`super-cutin-overlay ${superCutIn.side}`}
          data-testid="super-cutin-overlay"
        >
          <div className="super-cutin-slash-panel">
            <div className="super-speedlines-bg" />
            <div className="super-portrait-slot">
              <SuperCutInPortrait fighter={superCutIn.fighter} />
            </div>
            <div className="super-typography-block">
              <span className="super-kicker">
                LEVEL-3 HYPER COMBO // {superCutIn.fighter.name.toUpperCase()}
              </span>
              <div className="super-move-headline">
                {superCutIn.superName.toUpperCase()}!!
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ROUND INTRO / FIGHT!! CALLOUT BANNER */}
      {roundBannerText && !koActive && !superCutIn && (
        <div className="round-callout-overlay" data-testid="round-banner">
          <div className="round-callout-text">{roundBannerText}</div>
        </div>
      )}

      {/* SHATTERED COMIC K.O.!! IMPACT OVERLAY */}
      {koActive && (
        <div className="ko-impact-overlay" data-testid="ko-overlay">
          <div className="ko-starburst-ring" />
          <div className="ko-giant-letters">K.O.!!</div>
          <div className="ko-subtitle-banner">DOOMSDAY COLLISION FINISH!</div>
        </div>
      )}

      {/* BOTTOM BAR: 3-STOCK HYPER COMBO METERS */}
      <div className="hud-bottom-row">
        <div className="hyper-meter-wing is-p1" data-testid="p1-hyper-meter">
          <div className={`hyper-stock-orb ${p1Stocks >= 3 ? 'is-max' : ''}`}>
            {p1Stocks}
          </div>
          <div className="hyper-cells-col">
            <div className="hyper-label-row">
              <span>HYPER COMBO</span>
              <span className="hyper-state-tag is-p1" data-testid="p1-hyper-tag">
                {p1SuperLeft <= 0
                  ? `S3:${p1Spec3Left}/3 • LV3:0/2`
                  : p1Stocks >= 3
                    ? `LV.3 READY (${p1SuperLeft}/2)`
                    : `S3:${p1Spec3Left}/3 • LV3:${p1SuperLeft}/2`}
              </span>
            </div>
            <div className="hyper-cells-track">
              {renderStockCells(p1Meter, false)}
            </div>
          </div>
        </div>

        <div className="hyper-meter-wing is-p2" data-testid="p2-hyper-meter">
          <div className="hyper-cells-col is-right">
            <div className="hyper-label-row is-right">
              <span className="hyper-state-tag is-p2" data-testid="p2-hyper-tag">
                {p2SuperLeft <= 0
                  ? `LV3:0/${p2MaxSuper} • S3:${p2Spec3Left}/3`
                  : p2Stocks >= 3
                    ? `LV.3 READY (${p2SuperLeft}/${p2MaxSuper})`
                    : `LV3:${p2SuperLeft}/${p2MaxSuper} • S3:${p2Spec3Left}/3`}
              </span>
              <span>HYPER COMBO</span>
            </div>
            <div className="hyper-cells-track">
              {renderStockCells(p2Meter, true)}
            </div>
          </div>
          <div className={`hyper-stock-orb ${p2Stocks >= 3 ? 'is-max' : ''}`}>
            {p2Stocks}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ArcadeHud;
