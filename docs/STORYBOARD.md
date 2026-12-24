# DOOMSDAY COLLISION: MARVEL vs. DC — Stage 2 Storyboard, Arena & Arcade HUD Bible

> **Studio Phase:** Stage 2 (Cinematic Presentation Flow, Multi-Layer Parallax Arenas & Live Arcade HUD)
> **Inspiration:** *Marvel vs. Capcom 2* hyper-arcade presentation × *Guilty Gear Strive* bold diagonal typography & freeze-frame Super Cut-Ins
> **Scope Guard:** Presentation flow, interactive camera parallax, and simulated HUD/FX triggers only—full combat physics & input loop arrive in Stage 3.

---

## 1. Five-Beat Cinematic Arcade Flow

```mermaid
flowchart LR
  B1["Beat 1: Title / Attract"] --> B2["Beat 2: Character & Stage Select"]
  B2 --> B3["Beat 3: VS Collision Splash"]
  B3 --> B4["Beat 4: Arena + HUD + Lv.3 Super Cut-In"]
  B4 --> B5["Beat 5: K.O. Flash & Victory Screen"]
  B5 --> B2
```

### Beat 1 — Title / Attract Screen (`0.0s – Loop`)
- **Visual Composition:** A jagged multiversal incursion rift tears diagonally down center screen—Team Marvel crimson energy surging from the left against Team DC cobalt energy from the right, framing backlit comic-inked rival silhouettes (*Doctor Doom* vs. *Batman* / *Magneto* vs. *Superman*).
- **Typography & Motion:** Stacked metallic-gold and bone-white comic logo **`DOOMSDAY COLLISION: MARVEL vs. DC`** with `6px` hard ink drop-shadow, drifting ember/nebula particles, and a pulsing arcade cabinet prompt (`PRESS START // INSERT COIN`).
- **Transition Wipe:** `12-frame` (`200 ms`) diagonal comic shutter slam into Character Select.

### Beat 2 — Character & Stage Select (`Interactive`)
- **Visual Composition:** Symmetrical **Marvel (Left 5-Card Wing)** vs. **DC (Right 5-Card Wing)** split grid flanked by large angled **Dynamic Portrait Pop-Ins** and live 60 FPS breathing articulated stage rigs for **Player 1** and **Player 2**.
- **Stage Select Strip:** 4-arena thumbnail selector across the lower deck allowing instant arena preview before locking in.
- **Pacing Target:** Instant `< 16 ms` portrait pop-in slide + brief `6-frame` white ink flash on fighter lock-in.

### Beat 3 — VS Collision Splash Screen (`2.6s Hold / Interactive`)
- **Visual Composition:** Full-bleed diagonal *MvC2 × Strive* split comic panel (`54°` lightning divider). Giant P1 and P2 3/4 busts crash inward against radial speedlines and Ben-Day halftone bursts while a spinning gold-and-obsidian **`VS`** emblem crackles at the nexus.
- **Narrative Layer:** Displays fighter editions (*Avengers: Doomsday* vs. *DCU: Gods & Monsters*), pre-match rivalry callouts, and the upcoming arena location card.

### Beat 4 — Live Arena, Arcade HUD & Level-3 Super Cut-In Flash (`60 FPS Sandbox`)
- **Normal Framing:** `1.0x` neutral camera framing P1 and P2 on the multi-layer parallax floor with slanted top HUD bars and bottom 3-stock Hyper Combo gauges.
- **Level-3 Super Cut-In Sequence (`108 frames / 1.80s`):**
  1. **Frames `1–8` (`0.13s` — Hitstop & Blackout):** Stage dims `78%` into deep indigo-black; time freezes; 3 Hyper Combo stocks flash white and drain.
  2. **Frames `9–76` (`1.12s` — Diagonal Comic Slash Cut-In):** A razor-angled comic panel rips across the screen filled with high-speed radial ink lines, the fighter's close-up glaring portrait, glowing eyes/visor flare, and oversized skewed super typography (e.g., **`DOOMSDAY RIFT!!`**, **`INFINITE MASS PUNCH!!`**, **`DARK KNIGHT PROTOCOL!!`**).
  3. **Frames `77–108` (`0.55s` — Release Burst):** Panel shatters outward into comic onomatopoeia (`DOOM!`, `THOOM!`, `ZAP!`) and heavy recoverable red-life damage on the defender's health bar.

### Beat 5 — K.O. Flash & Victory Screen (`1.1s K.O. -> Victory Splash`)
- **K.O. Impact (`66 frames / 1.10s`):** Crimson-and-gold comic starburst floods the arena behind giant shattered-ink **`K.O.!!`** lettering with damped `14px` camera shake.
- **Victory Screen:** Spotlight comic cover composition showcasing the winning fighter's live rig + close-up portrait, dynamic comic speech-bubble victory quote, match rank badge (**`S-RANK // DOOMSDAY FINISH`**), max combo telemetry, and quick-jump buttons back to Character Select or Rematch.

---

## 2. Four Multi-Layer Parallax 2D Canvas Arenas

Every stage in `src/art/stageRenderer.ts` renders **5 distinct depth planes** responding to `cameraX ∈ [-1, +1]` and `cameraZoom`, calibrated so floor and mid-ground luminance stays between `16%–28%` to preserve crisp fighter outer ink contours:

| Stage | Skybox (`0.12x`) | Far Vista (`0.34x`) | Midground (`0.64x`) | Combat Floor (`1.00x`) | Foreground (`1.26x`) |
|---|---|---|---|---|---|
| **(a) Doom's Battleworld Citadel** | Emerald-obsidian storm sky + animated **green arcane lightning** & shattered moon | Gothic Latverian spires & colossal iron Doom monument | Antigravity **floating rune debris** + waving **Latverian banners** | Rune-etched basalt citadel bridge & iron battlements | Drifting green arcane embers & foreground iron chains |
| **(b) Metropolis Daily Planet Rooftop** | Golden-hour amber/violet sunset + drifting **golden cel-clouds** | Art-Deco Metropolis skyline with warm lit office grids | **Spinning golden Daily Planet globe** & tilted orbital ring | Sunlit Art-Deco stone & brass rooftop parapet | Eagle finial silhouettes & golden sunset dust motes |
| **(c) Multiverse X-Mansion Rift** | Indigo sky fractured by pulsing **purple reality cracks** | Colossal **Sentinel silhouette** with scanning magenta optics & mansion | Uprooted `(X)` iron gates, floating brick rubble & Danger Room holo-ribs | Cracked courtyard stone with bronze `X` seal & violet fissures | Foreground violet crystal shards & drifting reality ash |
| **(d) Emerald Citadel / Oa** | Deep space **emerald/teal cosmic nebula** & ringed worlds | Towering **Central Power Battery** firing skyward willpower beam | **Floating glowing Green Lanterns** & orbiting Oan holo-rings | Translucent dark-emerald hard-light plaza with pulsing conduits | Foreground holographic emerald hex-prisms & stardust |

---

## 3. Live Arcade HUD & Onomatopoeia System

1. **Slanted Comic Health Bars (`skewX(-15deg)`):**
   - `3px` carbon-ink frames, diagonal corner portraits, vibrant gold-green active HP fill (`#30E87A -> #FFD43B`), and **Red Recoverable Damage Trail** (`#FF2E4C`) that holds for `420 ms` after impact before smoothly decaying toward current HP.
2. **3-Stock Hyper Combo Gauge:**
   - Bottom-corner 3-cell segmented meters (`STOCK 1`, `STOCK 2`, `LV.3 MAX!`) pulsing with team-colored energy when full.
3. **99-Second Round Timer & Win Stars:**
   - Central keystone arcade timer flanked by P1/P2 round-victory stars.
4. **Kinetic Combo Counter & Comic Onomatopoeia Popups:**
   - Scaling hit counter (`2 HITS` → `24 HITS // DOOMSDAY!!`) paired with inked comic starburst splats (**`KRAAK!`**, **`ZAP!`**, **`DOOM!`**, **`THOOM!`**, **`SHING!`**) spawned directly in stage space on hit/super triggers.
