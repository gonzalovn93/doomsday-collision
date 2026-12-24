# Character Expansion Playbook & Engineering Learnings

> **Living Studio Knowledge Base — DOOMSDAY COLLISION: MARVEL vs. DC**
> Every new fighter wave MUST follow the anatomical, biomechanical, VFX-anchoring, UI-stability, and gameplay-balance rules below so we never repeat bugs solved during Launch Roster Stages 1–4.

---

## Part 1 — Hard-Won Rules & Mistakes Never to Repeat

### 1. 8-Head Loomis Arm & Body Proportions (Never Balloon Biceps or Telescope Forearms)
- **Mistake We Fixed:** Early arm lengths (`upperArmLen = 0.165u`, `forearmLen = 0.155u` vs. `torsoLen = 0.268u`) and raw `limbThickness` radius multipliers (`r0 = 0.046u * lt` with `1.22–1.24` quadratic Bezier swell) made biceps wider than a fighter's head (`~0.106u` vs. `~0.102u`) and made `-100°` horizontal idle forearms poke out disproportionately on the Main Title Screen.
- **Mandatory Rule for All Future Fighters:**
  - Keep standard humanoid bone ratios locked to `UPPER_ARM_LEN_U = 0.138`, `FOREARM_LEN_U = 0.124`, `HAND_MUZZLE_LEN_U = 0.030`, moderated `armScale = 0.88 + (lt - 1) * 0.45`, and Bezier muscle swell `<= 1.14`.
  - For **Heavyweights / Behemoths (e.g., Hulk, Doomsday, Thing, Bane):** Scale overall stature via `scaleRatio` (`1.20–1.28`), broad trapezius/clavicle `shoulderWidth` (`1.34–1.44`), and deep ribcage `chestDepth` (`1.26–1.35`) while capping `armScale <= 1.22` so fists/forearms read powerful without eclipsing the head.
  - Never set idle `frontUpperArmDeg + frontForearmDeg` to a stiff `-100°` horizontal bar; keep idle lead guards chambered naturally (`-70°` to `-88°` combined bend).

### 2. Local Ankle-Space Shin-Aligned Boots & Feet (Never Clamp Lifted Feet to `y = 0`)
- **Mistake We Fixed:** Clamping `soleY = 0` on grounded fighters stretched boots into giant vertical pillars whenever an ankle lifted during jumps, high kicks (Supergirl `2H`), or dive kicks (Doctor Doom *Foot Dive*).
- **Mandatory Rule for All Future Fighters:**
  - Always draw boots, sandals, bare feet (**Hulk**, **Namor** with ankle wings), or two-toed prehensile acrobat feet (**Nightcrawler**) in local `(ankle.x, ankle.y)` coordinates rotated along the `knee -> ankle` shin vector (`soleDepth = 0.040u`).
  - Enforce automated telemetry invariant: **`maxBootSpanU <= 0.155u`** across all 18 states per fighter in `scripts/verify-stage3.mjs`.

### 3. Closed Joint Sockets & Biomechanical Angle Clamps (Zero Dislocated Limbs)
- **Mistake We Fixed:** Additive angle deltas without anatomical clamps caused hyperextended elbows/knees and detached limb segments during extreme specials (such as Green Lantern's Level-3 Super).
- **Mandatory Rule for All Future Fighters:**
  - Render spherical deltoid, elbow, hip, and ankle socket caps (`drawJointSocketCap`) at every limb junction.
  - Enforce strict human joint clamps in `sampleFighterAnimation`: **`forearmDeg <= -4°`** (elbows only bend inward) and **`shinDeg >= 3°`** (knees never invert backward), with 2-frame distal whip overlap (`shoulder → elbow → wrist`).

### 4. Seamless Costume, Helmet, Cowl, Hair & Elemental Contour Fit
- **Mistake We Fixed:** Early Magneto helmets let raw cranium peek out, Batman's cowl showed exposed neck gap above the cape collar, Sentry's hair mass looked disconnected, and Human Torch initially had a bulky background flame beam instead of his body being on fire.
- **Mandatory Rule for All Future Fighters:**
  - **Helmets & Synthezoid Cowls (e.g., Vision, Iron Man, Dr. Fate):** Weld cowl/collar geometry directly into `neckTop` and trapezius/cape anchors with zero exposed skull/neck gaps.
  - **Distinct Hairlines & Anatomy (e.g., Namor, Wolverine, Hulk):** Anchor hair/brow geometry cleanly over the cranium arc (`headCenter` + `headTilt` transform).
  - **Elemental / Phasing Bodies (e.g., Human Torch, Vision density-shift, Iceman):** Wrap VFX tightly along the 9 anatomical limb/torso segments (`backThigh`, `backCalf`, `frontThigh`, `frontCalf`, `torso`, `backUpperArm`, `backForearm`, `frontUpperArm`, `frontForearm`) rather than drawing wide rectangles behind the character.

### 5. `0.00px` Live Muzzle Anchor Locking & Full-Screen Super Reach
- **Mistake We Fixed:** Cyclops's beam originally spawned above his visor, Magneto's orb spawned away from his palm, and Doom/Green Lantern Level-3 Super beams fell short at `FAR` range.
- **Mandatory Rule for All Future Fighters:**
  - Every projectile/beam MUST declare a semantic `ProjectileAnchorKind` (`'visor-eyes'`, `'mouth'`, `'front-hand'`, `'both-hands'`, `'self-body'`, `'chest'`, or `'forehead-gem'` for **Vision's Solar Jewel beam**) resolved via `computeFighterMuzzleAnchorScreen` using the exact same bone constants as `drawFighterCore`.
  - Level-3 beam Supers MUST span **`widthU >= 2.42`** and verify hit confirmation at `CLOSE`, `MID`, and `FAR` in `verify-stage3.mjs`.
  - Clear active preview projectiles whenever switching states/fighters in studio tools so stale hitboxes never linger on Frame `0`.

### 6. Zero-Resize Fixed-Dimension Text Boxes & Surface Pro Stability (`0.00px` Drift)
- **Mistake We Fixed:** Flex-sized text pills (`IDLE (f1/60)` → `SPECIAL_1 | Adv: +3f`, `100% (RED 0%)` → `8% (RED 24%)`, `READY` → `WAIT`, `STOCK 1/3` → `LV.3 MAX READY!!`) resized every tick, shifting adjacent 2v2 Partner Pills and wrapping toolbars on Surface Pro (`1368×912`).
- **Mandatory Rule for All Future UI Additions:**
  - Every live numeric counter, HUD pill, roster cell, arena card, and toggle button MUST have explicit `width`/`height`, `font-variant-numeric: tabular-nums`, `white-space: nowrap`, `overflow: hidden`, `text-overflow: ellipsis`, and `flex-shrink: 0`.
  - Assert **`0.00px` width/height delta** via `assertZeroBoxResize` in `scripts/verify-stage4.mjs`.

### 7. GPU Canvas 2D Preservation & Fair PC / Sparring Gameplay Balance
- **Never Call `getImageData()` on Live 60 FPS Canvases:** `>= 2` readbacks on a live stage canvas trigger Chromium's `DisableAcceleration()` heuristic, permanently dropping it to CPU software rendering. Audit via `canvas.dataset` telemetry or blit once via `drawImage()` onto an offscreen `240×135` scratch canvas.
- **Fair Charge Caps & PC AI Pacing:**
  - Keep **Special 3** capped at **`3` uses per round** and **Level-3 Supers** capped at **`2` uses per match** (`1` max for standard/Sparring CPU, `2` for Final Boss), with raw Lv.3 Super damage balanced at ~38–44% HP and `1.4s–3.0s` CPU special cooldowns.
  - Never feed the `CPU-SPAR` bot infinite 3-bar meter or auto-heal when P1 enables Training Infinite Meter.

---

## Part 2 — Single-Build Capacity & Expansion Roster Roadmap

### How Many Characters Can Fit in One Build?
Because **DOOMSDAY COLLISION** uses **100% procedural Canvas 2D vector rigging + procedural Web Audio synthesis** (zero external PNG sprite sheets or MP3/WAV blobs):
- **Per-Fighter Footprint:** ~`10–12 KB` minified (`~3.5 KB` gzipped) for full moveset, frame data, portrait, custom costume/headgear vector art, and VFX cues.
- **Runtime Frame Cost:** Only the **2 to 4 active fighters in the current match** are rendered per frame (`~0.64–1.16 ms` total Canvas 2D draw time out of the `16.67 ms` 60-FPS budget). Having 40+ fighters in `ROSTER` adds **0.00 ms** to in-match frame time!
- **Maximum Achievable Catalog in One Static Build:** **40 to 56 playable fighters** (matching *Marvel vs. Capcom 2*'s legendary 56-fighter scale!) inside a `< 900 KB` gzipped single-page app that loads in `< 1 second` on GitHub Pages.
- **Optimal Studio Quality Cadence:** Expand in **balanced waves of 8 to 10 fighters per build sprint** (5 Marvel + 5 DC) so every hero gets bespoke anatomy/props (tails, ankle wings, oversized gamma physique, density-phasing shaders, weapons) rather than generic palette swaps.

### Recommended Wave 2 Expansion (+10 Fighters → 20-Fighter Roster)

Built directly around your top Marvel picks paired with iconic DC archetype rivals:

| # | Team | Fighter | Archetype & Bespoke Rig / VFX Architecture |
|---|---|---|---|
| 11 | **Marvel** | **Nightcrawler** (*Kurt Wagner*) | **Acrobatic BAMF! Teleporter / Dual-Sabre Agile Mixup:** Prehensile spade-tipped tail bone (`2-segment spring chain`), two-toed acrobat boots, indigo velvet shadow skin, sulfur-purple *BAMF!* smoke cloud cross-up teleports (`Special 1/2/3`), and *Brimstone Blitz* multi-angle teleport flurry (`Lv.3`). |
| 12 | **Marvel** | **Hulk** (*Bruce Banner*) | **Gamma Behemoth / Super-Armor Brawler:** Custom `1.25x` heavyweight scale, massive traps (`shoulderWidth: 1.40`, capped `armScale: 1.20`), bare shin-aligned gamma feet, 1-hit Super Armor on *Gamma Charge*, *Thunderclap* shockwave cone, *Seismic Slam* ground wave, and *Worldbreaker Meteor* (`Lv.3`). |
| 13 | **Marvel** | **Vision** (*Synthezoid Avenger*) | **Intangibility Phaser / Solar Gem Zoner:** Seamless crimson/emerald synthezoid cowl-collar seal, flowing golden solar cape, `'forehead-gem'` muzzle anchor for *Solar Jewel Beam*, translucent `globalAlpha` *Density Phase* projectile-pass/counter, *Ultra-Dense Drop* overhead slam, and *Synthezoid Singularity* (`Lv.3`). |
| 14 | **Marvel** | **Namor** (*The Sub-Mariner*) | **Atlantean Trident Footsies / Aerial-Aquatic Rushdown:** Classic winged ankles (`drawAnkleWings` in local ankle space!), golden Atlantean trident prop extending `5M/5H` poke normals,winged-flight air dash, *Imperius Trident Surge*, *Tidal Geyser* launcher, and *Wrath of Talokan / Atlantis* deluge (`Lv.3`). |
| 15 | **Marvel** | **Wolverine** *(or **Spider-Man**)* | **Berserker Claw Rushdown (or Web-Swing Aerialist):** Forearm-locked triple Adamantium claw arcs (`0.00px` knuckle lock), low feral crouch silhouette, *Berserker Barrage*, *Tornado Claw* anti-air, *Drill Claw* air dive, and *Weapon X Fatal Claw* (`Lv.3`). |
| 16 | **DC** | **Deathstroke** *(or **Nightwing**)* | **Tactical Blade & Staff Counterpart to Nightcrawler:** Split orange/navy terminator mask, promethium broadsword slash arcs, grappling line cross-up, and *Terminator Protocol* (`Lv.3`). |
| 17 | **DC** | **Doomsday** *(or **Bane**)* | **Kryptonian Apex Monster Foil to Hulk:** Jagged bone-spur protrusions on shoulders/knuckles/knees, `1.26x` titan frame, armored charge, ground-shatter spikes, and *Extinction Doomsday* (`Lv.3`). |
| 18 | **DC** | **Martian Manhunter** (*J'onn J'onzz*) | **Telepathic Phaser & Shape-Shift Foil to Vision:** High-collared Martian cloak, crimson Martian vision (`'visor-eyes'`), phase-shift counter, elongated heavy morph strike, and *Mind of Mars* (`Lv.3`). |
| 19 | **DC** | **Aquaman** (*Arthur Curry*) | **King of Atlantis Foil to Namor:** Scaled gold/emerald armor, five-pronged Poseidon Trident pokes, hard-water crest wave projectile, leaping trident impale, and *Maelstrom of the Seven Seas* (`Lv.3`). |
| 20 | **DC** | **Wonder Woman** (*Diana of Themyscira*) | **Mythic Sword, Shield & Golden Lasso All-Rounder:** Eagle cuirass, Aegis shield bash/parry (`Special 2`), *Lasso of Truth* mid-screen restand pull (`Special 1`), * Bracelets of Submission* beam deflect, and *Goddess of Truth* (`Lv.3`). |

### Waves 3 & 4 Roadmap (20 → 32 → 44 Fighters)
- **Wave 3 (Mutants, Magic & Cosmic — +12):** *Marvel:* **Spider-Man, Storm, Thor, Scarlet Witch, Iron Man, Venom** vs. *DC:* **Zatanna, Shazam, Black Adam, Sinestro, Cyborg, Hawkgirl**.
- **Wave 4 (Legends & Secret Bosses — +12):** *Marvel:* **Captain America, Deadpool, Silver Surfer, Gambit, Ghost Rider, Thanos** vs. *DC:* **Raven, Blue Beetle, Doctor Fate, Lobo, Reverse-Flash, Darkseid**.
