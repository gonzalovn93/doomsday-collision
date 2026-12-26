import { EMPTY_INPUT, type PlayerInputSnapshot } from './combatEngine';

export interface ConnectedGamepadInfo {
  p1Connected: boolean;
  p1Name: string;
  p2Connected: boolean;
  p2Name: string;
}

export type P1KeyboardPreset = 'auto' | 'arrows-asd' | 'wasd-uio';

const P1_KB_PRESET_STORAGE_KEY = 'doomsday_p1_kb_preset';

function readStoredP1Preset(): P1KeyboardPreset {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(P1_KB_PRESET_STORAGE_KEY);
    if (raw === 'arrows-asd' || raw === 'wasd-uio' || raw === 'auto') {
      return raw;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return 'auto';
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
  private latchedCodes = new Set<string>();
  private attached = false;
  private preset: P1KeyboardPreset = readStoredP1Preset();
  private autoMoveCluster: 'arrows' | 'wasd' = 'wasd';

  public getPreset(): P1KeyboardPreset {
    return this.preset;
  }

  public setPreset(next: P1KeyboardPreset): void {
    this.preset = next;
    if (next === 'arrows-asd') {
      this.autoMoveCluster = 'arrows';
    } else if (next === 'wasd-uio') {
      this.autoMoveCluster = 'wasd';
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(P1_KB_PRESET_STORAGE_KEY, next);
      } catch {
        // Ignore storage write errors
      }
    }
  }

  public getEffectiveCluster(): 'arrows' | 'wasd' {
    if (this.preset === 'arrows-asd') return 'arrows';
    if (this.preset === 'wasd-uio') return 'wasd';
    return this.autoMoveCluster;
  }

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
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      this.autoMoveCluster = 'arrows';
    } else if (
      e.code === 'KeyW' ||
      e.code === 'KeyU' ||
      e.code === 'KeyI' ||
      e.code === 'KeyO' ||
      e.code === 'KeyJ' ||
      e.code === 'KeyY' ||
      e.code === 'KeyH' ||
      e.code === 'KeyK' ||
      e.code === 'KeyL'
    ) {
      this.autoMoveCluster = 'wasd';
    }
    this.heldCodes.add(e.code);
    if (!e.repeat) {
      this.latchedCodes.add(e.code);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldCodes.delete(e.code);
  };

  private onBlur = () => {
    this.heldCodes.clear();
    this.latchedCodes.clear();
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
    this.latchedCodes.clear();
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
    const has = (code: string) =>
      this.heldCodes.has(code) || this.latchedCodes.has(code);

    const useArrowsAsd =
      !isLocalTwoPlayer && this.getEffectiveCluster() === 'arrows';

    // P1 Supports TWO ergonomic clusters in 1-Player (auto-switching on Arrow vs WASD press!):
    // 1) ARROWS + 6-Button Left-Hand Arcade Pad:
    //    Right Hand: Arrow Keys | Left Hand Bottom: Z (5L), X (5H), C (2H), V (Dir Spec)
    //    Left Hand Top (above ZXC): A (Spec 1), S (Spec 2), D (Spec 3), F (Assist), G (Tag Swap), Space (Lv.3 Super)
    // 2) WASD + Right-Hand UIOJKL (plus V/F/G/B/N/Space convenience):
    const p1Kb: PlayerInputSnapshot = useArrowsAsd
      ? {
          left: has('ArrowLeft'),
          right: has('ArrowRight'),
          up: has('ArrowUp'),
          down: has('ArrowDown'),
          light: has('KeyZ') || has('KeyU'),
          heavy: has('KeyX') || has('KeyI'),
          launcher: has('KeyC') || has('KeyO'),
          special: has('KeyA') || has('KeyV') || has('KeyJ'),
          special2: has('KeyS') || has('KeyY'),
          special3: has('KeyD') || has('KeyH'),
          super: has('Space') || has('Enter') || has('KeyE') || has('KeyL'),
          assistOrTag: has('KeyF') || has('KeyB') || has('KeyK'),
          tagSwap: has('KeyG') || has('KeyN') || has('KeyM'),
          guard: has('ShiftLeft') || has('KeyQ'),
        }
      : {
          left: has('KeyA') || (!isLocalTwoPlayer && has('ArrowLeft')),
          right: has('KeyD') || (!isLocalTwoPlayer && has('ArrowRight')),
          up: has('KeyW') || (!isLocalTwoPlayer && has('ArrowUp')),
          down: has('KeyS') || (!isLocalTwoPlayer && has('ArrowDown')),
          light: has('KeyU') || (!isLocalTwoPlayer && has('KeyZ')),
          heavy: has('KeyI') || (!isLocalTwoPlayer && has('KeyX')),
          launcher: has('KeyO') || (!isLocalTwoPlayer && has('KeyC')),
          special: has('KeyJ') || (!isLocalTwoPlayer && has('KeyV')),
          special2: has('KeyY') || (!isLocalTwoPlayer && has('KeyF')),
          special3: has('KeyH') || (!isLocalTwoPlayer && has('KeyG')),
          super:
            has('KeyL') ||
            (!isLocalTwoPlayer && (has('Space') || has('Enter'))),
          assistOrTag: has('KeyK') || (!isLocalTwoPlayer && has('KeyB')),
          tagSwap: has('KeyM') || (!isLocalTwoPlayer && has('KeyN')),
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

    this.latchedCodes.clear();

    return {
      p1: mergeInputs(mergeInputs(p1Kb, pad0), touchP1),
      p2: mergeInputs(p2Kb, pad1),
    };
  }
}
