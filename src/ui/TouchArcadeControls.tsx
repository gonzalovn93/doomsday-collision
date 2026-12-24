import React, { useCallback } from 'react';
import type { PlayerInputSnapshot } from '../engine/combatEngine';

export interface TouchArcadeControlsProps {
  touchStateRef: React.MutableRefObject<PlayerInputSnapshot>;
  is2v2: boolean;
  superReady: boolean;
  superLeft?: number;
}

type TouchKeyField = keyof PlayerInputSnapshot;

export function TouchArcadeControls({
  touchStateRef,
  is2v2,
  superReady,
  superLeft = 2,
}: TouchArcadeControlsProps): React.JSX.Element {
  const setButton = useCallback(
    (field: TouchKeyField, pressed: boolean) => {
      touchStateRef.current = {
        ...touchStateRef.current,
        [field]: pressed,
      };
    },
    [touchStateRef],
  );

  const bindTouch = (field: TouchKeyField) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setButton(field, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setButton(field, false);
    },
    onPointerCancel: () => setButton(field, false),
    onLostPointerCapture: () => setButton(field, false),
  });

  return (
    <div
      className="surface-touch-arcade-pad"
      data-testid="surface-touch-controls"
      aria-label="Surface Pro On-Screen Arcade Touch Controls"
    >
      {/* LEFT THUMB CLUSTER: 8-WAY DIRECTIONAL PAD + GUARD */}
      <div className="touch-dpad-cluster">
        <div className="touch-dpad-top-row">
          <button
            type="button"
            data-testid="touch-btn-up"
            className="touch-arcade-key is-dir"
            {...bindTouch('up')}
          >
            ▲ JUMP
          </button>
          <button
            type="button"
            data-testid="touch-btn-guard"
            className="touch-arcade-key is-guard"
            {...bindTouch('guard')}
          >
            🛡 BLOCK
          </button>
        </div>
        <div className="touch-dpad-bottom-row">
          <button
            type="button"
            data-testid="touch-btn-left"
            className="touch-arcade-key is-dir"
            {...bindTouch('left')}
          >
            ◀ LEFT
          </button>
          <button
            type="button"
            data-testid="touch-btn-down"
            className="touch-arcade-key is-dir"
            {...bindTouch('down')}
          >
            ▼ CROUCH
          </button>
          <button
            type="button"
            data-testid="touch-btn-right"
            className="touch-arcade-key is-dir"
            {...bindTouch('right')}
          >
            RIGHT ▶
          </button>
        </div>
      </div>

      {/* RIGHT THUMB CLUSTER: 6-BUTTON ARCADE ACTION MATRIX */}
      <div className="touch-action-cluster">
        <button
          type="button"
          data-testid="touch-btn-light"
          className="touch-arcade-key is-light"
          {...bindTouch('light')}
        >
          5L JAB
        </button>
        <button
          type="button"
          data-testid="touch-btn-heavy"
          className="touch-arcade-key is-heavy"
          {...bindTouch('heavy')}
        >
          5H HEAVY
        </button>
        <button
          type="button"
          data-testid="touch-btn-launcher"
          className="touch-arcade-key is-launcher"
          {...bindTouch('launcher')}
        >
          2H LAUNCH
        </button>
        <button
          type="button"
          data-testid="touch-btn-special"
          className="touch-arcade-key is-special"
          {...bindTouch('special')}
        >
          ★ SPECIAL
        </button>
        {is2v2 ? (
          <button
            type="button"
            data-testid="touch-btn-assist"
            className="touch-arcade-key is-assist"
            {...bindTouch('assistOrTag')}
          >
            ⇄ ASSIST
          </button>
        ) : (
          <button
            type="button"
            data-testid="touch-btn-spec2"
            className="touch-arcade-key is-assist"
            {...bindTouch('special2')}
          >
            ★ SPEC 2
          </button>
        )}
        <button
          type="button"
          data-testid="touch-btn-super"
          className={`touch-arcade-key is-super ${
            superReady && superLeft > 0 ? 'is-ready' : ''
          }`}
          {...bindTouch('super')}
        >
          💥 LV.3 ({superLeft}/2)
        </button>
      </div>
    </div>
  );
}

export default TouchArcadeControls;
