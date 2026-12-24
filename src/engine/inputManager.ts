import { EMPTY_INPUT, type PlayerInputSnapshot } from './combatEngine';

export interface ConnectedGamepadInfo {
  p1Connected: boolean;
  p1Name: string;
  p2Connected: boolean;
  p2Name: string;
}

function mergeInputs(
  a: PlayerInputSnapshot,
  b: PlayerInputSnapshot,
): PlayerInputSnapshot {
  return {
    left: a.left || b.left,
    right: a.right || b.right,
    up: a.up || b.up,
    down: a.down || b.down,
    light: a.light || b.light,
    heavy: a.heavy || b.heavy,
    launcher: a.launcher || b.launcher,
    special: a.special || b.special,
    special2: Boolean(a.special2 || b.special2),
    special3: Boolean(a.special3 || b.special3),
    super: a.super || b.super,
    assistOrTag: a.assistOrTag || b.assistOrTag,
    tagSwap: Boolean(a.tagSwap || b.tagSwap),
    guard: Boolean(a.guard || b.guard),
  };
}

function pollSingleGamepad(gp: Gamepad | null | undefined): PlayerInputSnapshot {
  if (!gp || !gp.connected) {
    return { ...EMPTY_INPUT };
  }

  const btn = (idx: number) => Boolean(gp.buttons[idx]?.pressed);
  const axX = gp.axes[0] ?? 0;
  const axY = gp.axes[1] ?? 0;
  const deadzone = 0.36;

  const left = btn(14) || axX < -deadzone;
  const right = btn(15) || axX > deadzone;
  const up = btn(12) || axY < -deadzone;
  const down = btn(13) || axY > deadzone;

  const lb = btn(4);
  const rb = btn(5);
  const lt = btn(6) || (gp.buttons[6]?.value ?? 0) > 0.45;
  const rt = btn(7) || (gp.buttons[7]?.value ?? 0) > 0.45;

  return {
    left,
    right,
    up,
    down,
    light: btn(0), // A / Cross
    heavy: btn(2), // X / Square
    launcher: btn(3), // Y / Triangle
    special: btn(1), // B / Circle
    special2: false,
    special3: false,
    super: rt || (lb && rb),
    assistOrTag: rb && !lb,
    tagSwap: rb && down,
    guard: lb || lt,
  };
}

export class ArcadeInputManager {
  private heldCodes = new Set<string>();
  private attached = false;

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'SELECT' ||
        target.tagName === 'TEXTAREA')
    ) {
      return;
    }
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }
    this.heldCodes.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldCodes.delete(e.code);
  };

  private onBlur = () => {
    this.heldCodes.clear();
  };

  public attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.heldCodes.clear();
  }

  public clearKeys(): void {
    this.heldCodes.clear();
  }

  public getGamepadStatus(): ConnectedGamepadInfo {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      return {
        p1Connected: false,
        p1Name: '',
        p2Connected: false,
        p2Name: '',
      };
    }
    const pads = Array.from(navigator.getGamepads()).filter(
      (g): g is Gamepad => Boolean(g && g.connected),
    );
    return {
      p1Connected: Boolean(pads[0]),
      p1Name: pads[0]?.id ?? '',
      p2Connected: Boolean(pads[1]),
      p2Name: pads[1]?.id ?? '',
    };
  }

  public sampleInputs(
    isLocalTwoPlayer: boolean,
    touchP1: PlayerInputSnapshot = EMPTY_INPUT,
  ): {
    p1: PlayerInputSnapshot;
    p2: PlayerInputSnapshot;
  } {
    const has = (code: string) => this.heldCodes.has(code);

    // P1 Primary WASD + U/I/O/J/K/L (+ Arrow Keys & Z/X/C/V/B/Space convenience when 1-Player!)
    const p1Kb: PlayerInputSnapshot = {
      left: has('KeyA') || (!isLocalTwoPlayer && has('ArrowLeft')),
      right: has('KeyD') || (!isLocalTwoPlayer && has('ArrowRight')),
      up: has('KeyW') || (!isLocalTwoPlayer && has('ArrowUp')),
      down: has('KeyS') || (!isLocalTwoPlayer && has('ArrowDown')),
      light: has('KeyU') || (!isLocalTwoPlayer && has('KeyZ')),
      heavy: has('KeyI') || (!isLocalTwoPlayer && has('KeyX')),
      launcher: has('KeyO') || (!isLocalTwoPlayer && has('KeyC')),
      special: has('KeyJ') || (!isLocalTwoPlayer && has('KeyV')),
      special2: has('KeyY'),
      special3: has('KeyH'),
      super:
        has('KeyL') ||
        (!isLocalTwoPlayer && (has('Space') || has('Enter'))),
      assistOrTag: has('KeyK') || (!isLocalTwoPlayer && has('KeyB')),
      tagSwap: has('KeyM'),
      guard: has('ShiftLeft') || has('KeyQ'),
    };

    // P2 Shared Keyboard: Arrow Keys + Numpad 1-6 (or , . / ; ' Enter for tenkeyless laptops/Surface keyboards!)
    const p2Kb: PlayerInputSnapshot = isLocalTwoPlayer
      ? {
          left: has('ArrowLeft'),
          right: has('ArrowRight'),
          up: has('ArrowUp'),
          down: has('ArrowDown'),
          light: has('Numpad1') || has('Comma'),
          heavy: has('Numpad2') || has('Period'),
          launcher: has('Numpad3') || has('Slash'),
          special: has('Numpad4') || has('Semicolon'),
          special2: false,
          special3: false,
          super: has('Numpad6') || has('Enter') || has('Numpad0'),
          assistOrTag: has('Numpad5') || has('Quote'),
          tagSwap: has('NumpadDecimal'),
          guard: has('ShiftRight'),
        }
      : { ...EMPTY_INPUT };

    let pad0: PlayerInputSnapshot = { ...EMPTY_INPUT };
    let pad1: PlayerInputSnapshot = { ...EMPTY_INPUT };
    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = Array.from(navigator.getGamepads()).filter(
        (g): g is Gamepad => Boolean(g && g.connected),
      );
      pad0 = pollSingleGamepad(pads[0]);
      pad1 = pollSingleGamepad(pads[1]);
    }

    return {
      p1: mergeInputs(mergeInputs(p1Kb, pad0), touchP1),
      p2: mergeInputs(p2Kb, pad1),
    };
  }
}
