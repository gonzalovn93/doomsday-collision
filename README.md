# DOOMSDAY COLLISION: MARVEL vs. DC

**Play Live (GitHub Pages):** [https://gonzalovn93.github.io/doomsday-collision/](https://gonzalovn93.github.io/doomsday-collision/)

Stylized 60 FPS 2D comic-ink arcade fighting game & 4-stage interactive studio suite inspired by *Marvel vs. Capcom 2* and *Guilty Gear Strive*. Built from scratch in **React 19, TypeScript, HTML5 Canvas 2D, and procedural Web Audio** — zero external sprite sheets or audio files.

![DOOMSDAY COLLISION 2v2 Tag-Team Assist Gameplay](./docs/showcase/combat-2v2.png)

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="./docs/showcase/roster-32-fighters.png" alt="32-Fighter Roster and 4 Arenas" />
      <br /><sub><b>32-Fighter Roster (Waves 1–3)</b> — 16 Marvel vs. 16 DC + 4 five-layer parallax arenas</sub>
    </td>
    <td width="50%">
      <img src="./docs/showcase/super-cutin.png" alt="Level-3 Hyper Combo Cut-In" />
      <br /><sub><b>Lv.3 Hyper Combo Cut-In</b> — 50-frame cinematic freeze finisher</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="./docs/showcase/training-hitboxes.png" alt="Training Mode Hitboxes and Frame Data HUD" />
      <br /><sub><b>Training Mode</b> — Live Startup/Active/Recovery frame-data HUD, Head/Torso/Legs hitboxes & hurtboxes, and infinite 3-bar Hyper Meter</sub>
    </td>
  </tr>
</table>

---

## 32-Fighter Roster (Waves 1–3 — 16 Marvel vs. 16 DC)

- **Team Marvel (16):** Doctor Doom, Sentry, Cyclops, Human Torch, Magneto, Nightcrawler, Hulk, Vision, Wolverine, Spider-Man, **Namor**, **Storm**, **Thor**, **Scarlet Witch**, **Iron Man**, **Venom**
- **Team DC (16):** Superman, Batman, Supergirl, Green Lantern (John Stewart), The Flash, Doomsday, Bane, Martian Manhunter, Aquaman, Wonder Woman, **Deathstroke**, **Nightwing**, **Zatanna**, **Shazam**, **Black Adam**, **Sinestro**

## 4 Arenas (5-Layer Parallax)

1. **Doom's Battleworld Citadel**
2. **Metropolis Daily Planet Rooftop**
3. **Multiverse X-Mansion Rift**
4. **Emerald Citadel / Oa**

---

## Game Modes & Combat Features

- **1. Arcade Ladder:** 4-match progressive campaign culminating in Final Boss Doctor Doom & Doomsday on Battleworld Citadel.
- **2. VS. CPU:** Custom matchups across **Casual**, **Hero**, and **Doomsday** AI tiers (+ CPU vs. CPU spectate).
- **3. Local 2-Player:** Shared keyboard or dual USB/Bluetooth controllers via W3C Gamepad API.
- **4. Training Mode:** Live Startup/Active/Recovery frame-data HUD, Hitbox/Hurtbox/Pushbox toggle, Infinite 3-Bar Hyper Meter, and configurable Dummy stances.
- **1v1 Solo Clash or 2v2 Tag-Team Assist:** Call partner striker assists (`F` / `K` / `RB`) or Tag Swap (`G` / `Down + Assist`) to heal recoverable Red Health on the bench.
- **Signature Archetype Mechanics (Waves 1–3):**
  - **1-Hit Super Armor** on heavyweight/champion charges (**Hulk**, **Doomsday**, **Bane**, **Wonder Woman**, **Thor**, **Venom**, **Shazam**, **Black Adam**).
  - **Translucent Phase & Teleport i-Frames** (**Nightcrawler** BAMF smoke/flash VFX, **Vision**, **Martian Manhunter**, **Scarlet Witch**, **Zatanna**).
  - **`0.00px` Muzzle-Locked Beams** (**Cyclops** optic visor, **Vision** Solar Jewel, **Iron Man** Arc Reactor Unibeam).
  - **Bespoke Procedural Rigs:** Wrist-tethered parabolic wing-capes (**Storm**) and custom weapon/construct rigs (**Wolverine**, **Nightcrawler**, **Aquaman**, **Namor**, **Thor**, **Deathstroke**, **Nightwing**, **Zatanna**, **Sinestro**).
- **Procedural Web Audio Sound & Synth BGM:** Zero-asset synthesized punch/super impacts, metallic block clanks, laser/construct/fire cues, announcer stingers, and 4 toggleable stage synth-rock BGM tracks.
- **Surface Pro & Tablet Multi-Touch Pad:** Toggleable virtual arcade D-pad + 6-button diamond (`📱 Touch Pad`).

---

## Controls & 5-Tier Attack System

Touching any **Arrow Key** in 1-Player mode automatically maps **`A / S / D` directly above `Z / X / C`** as a compact 6-button left-hand arcade cluster (or switch presets anytime via **`🎮 Controls`**). Any attack that hits or is blocked cancels immediately into a higher tier (**`Z → X → C → A/S/D → Space`**):

| Arrows Pad *(1P)* | WASD / Gamepad | Move / Action | Tier | Tactical Role & Combat Logic | Cost / Limit |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **`Z`** | `U` · `A / Cross` | **Light (`5L`)** | **1** | Fastest `5f` jab. **`↓+Z`** = **Low** (beats stand-block); **`↑+Z`** = **Overhead** (beats crouch-block). | Unlimited |
| **`X`** | `I` · `X / Square` | **Heavy (`5H`)** | **2** | Advancing `9–13f` power strike (**Overhead** in mid-air); heavy damage, hitstun & meter gain. | Unlimited |
| **`C`** | `O` · `Y / Triangle` | **Launcher (`2H`)** | **3** | Anti-air uppercut; beats jump-ins and launches grounded foes upward for jump-follow air juggles. | Unlimited |
| **`A`** *(above `Z`)* | `J / V` · `B / Circle` | **Special 1** | **4** | Primary ranged projectile / beam / poke; also the move your partner fires on **2v2 Assist**. | Unlimited |
| **`S`** *(above `X`)* | `Y / F` · `Back + B` | **Special 2** | **4** | Gap-closer rush, advancing weapon flurry, or anti-air special. | Unlimited |
| **`D`** *(above `C`)* | `H / G` · `Down + B` | **Special 3** | **4** | Turn-stealer utility: **1-Hit Super Armor** lunge, **Phase/Teleport i-frames**, or **Shield/Trap**. | **3 / round** (`S3`) |
| **`Space`** | `L` · `RT / R2` | **Lv.3 Super** | **5** | 50f cinematic freeze finisher (~38–44% HP); cancels out of any Normal or Special; can chip-KO. | **3 Bars · 2 / match** |
| **`F`** · **`G`** | `K` · `M` · `RB / R1` | **Assist / Tag Swap** | — | *(2v2)* `F` calls partner Special 1 assist; `G` (or `↓+F`) swaps partner in & heals Red Life on bench. | `3.5s` / `2.5s` CD |
| **`Arrows`** · **`Shift`** | `WASD` · `LB / L1` | **Move / Dash / Block** | — | `←← / →→` double-tap dashes; hold `Back` or `Shift / LB` to block (`↓+Back` blocks lows). | Free |

---

## 4-Stage Studio Suite & Architecture

Players land directly in the **Pure Arcade Cabinet View** (Stage 4) and can click **`🛠 Studio Suite`** (or append `?studio=1`) anytime to inspect the built-in development tools:

1. **Stage 1 — Character Bible (`src/tools/CharacterGallery.tsx`):** Inspect all 32 fighters, palettes, silhouette readability, and comic-ink rigging rules.
2. **Stage 2 — Storyboard & 4 Stages (`src/tools/StoryboardStageStudio.tsx`):** Preview 5 cinematic arcade beats and all 4 five-layer parallax arenas.
3. **Stage 3 — Motion & Juice Lab (`src/tools/MotionLab.tsx`):** Step through procedural animations, hitstop, hitsparks, screen shake, and VFX.
4. **Stage 4 — Playable Arcade Cabinet (`src/game/PlayableGame.tsx`):** Full 60 FPS combat loop, AI, Tag-Team engine, and Training HUD.

```text
src/
  data/roster.ts                ← 32 Marvel & DC fighters, palettes, stats & special kits
  engine/
    combatEngine.ts             ← 60 FPS physics, hit/hurt/pushboxes, cancel chains, armor, tag & AI
    frameData.ts                ← Startup/Active/Recovery tables & 5-tier attack logic
    animator.ts                 ← procedural skeletal poses, anticipation & follow-through
    inputManager.ts             ← adaptive Arrows+ASD/ZXC, WASD, 2P keyboard & W3C Gamepad API
    arcadeAudio.ts              ← procedural Web Audio SFX, announcer stingers & 4 stage BGM tracks
  art/
    fighterRenderer.ts          ← cel-ink Canvas 2D character & weapon/VFX renderer
    portraitRenderer.ts         ← stylized comic portraits for select screen & supers
    stageRenderer.ts            ← 4 five-layer parallax arenas
  ui/
    ArcadeHud.tsx               ← zero-resize tabular-nums HP/Red Life/Hyper meters & frame HUD
    TouchArcadeControls.tsx     ← multi-touch virtual D-pad & 6-button diamond
  tools/                        ← Stage 1–3 interactive studio tabs
scripts/verify-stage[1-4].mjs   ← automated headless Chromium 60 FPS verification suites
```

## Studio Documentation & Expansion Playbook

- [`docs/ART_BIBLE.md`](./docs/ART_BIBLE.md) — Cel-ink line weight rules, 4-swatch token system, silhouette contrast, and VFX language.
- [`docs/STORYBOARD.md`](./docs/STORYBOARD.md) — 5 cinematic arcade beats, 4 five-layer parallax stage specs, and HUD layout architecture.
- [`docs/CHARACTER_EXPANSION_LEARNINGS.md`](./docs/CHARACTER_EXPANSION_LEARNINGS.md) — Permanent engineering & rigging rules (8-head Loomis arm/boot proportions, closed joint sockets, `0.00px` muzzle locks, zero-resize tabular-nums UI, GPU Canvas 2D preservation, fair CPU/Sparring balance) and the **Wave 2–4 Expansion Roadmap (10 → 44+ Fighters)**.

---

## Local Development & Automated Verification

```bash
npm install
npm run dev      # Opens http://localhost:5188/
npm run build    # TypeScript strict check + relative-path production bundle in dist/
```

Headless Chromium 60 FPS verification suites:

```bash
npm run verify:stage1
npm run verify:stage2
npm run verify:stage3
npm run verify:stage4
npm run verify:all
```

## Deployment

- **GitHub Pages (Primary):** `vite.config.ts` uses `base: './'`, and `.github/workflows/deploy-pages.yml` automatically builds and publishes every push to `main` to `https://gonzalovn93.github.io/doomsday-collision/`.
- **Firebase Hosting (Alternative):** Run `npm run build` followed by `firebase deploy --only hosting` (pre-configured via `firebase.json`).
