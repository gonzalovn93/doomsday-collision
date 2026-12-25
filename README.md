# DOOMSDAY COLLISION: MARVEL vs. DC

**Play Live (GitHub Pages):** [https://gonzalovn93.github.io/doomsday-collision/](https://gonzalovn93.github.io/doomsday-collision/)

Stylized 60 FPS 2D comic-ink arcade fighting game & 4-stage interactive studio suite inspired by *Marvel vs. Capcom 2* and *Guilty Gear Strive*.

## 20-Fighter Roster (Wave 1 + Wave 2 — 10 Marvel vs. 10 DC)

- **Team Marvel (10):** Doctor Doom, Sentry, Cyclops, Human Torch, Magneto, **Nightcrawler**, **Hulk**, **Vision**, **Wolverine**, **Spider-Man**
- **Team DC (10):** Superman, Batman, Supergirl, Green Lantern (John Stewart), The Flash, **Doomsday**, **Bane**, **Martian Manhunter**, **Aquaman**, **Wonder Woman**

## 4 Arenas (5-Layer Parallax)

1. **Doom's Battleworld Citadel**
2. **Metropolis Daily Planet Rooftop**
3. **Multiverse X-Mansion Rift**
4. **Emerald Citadel / Oa**

## Game Modes & Features

- **1. Arcade Ladder:** 4-match progressive campaign culminating in Final Boss Doctor Doom & Doomsday on Battleworld Citadel.
- **2. VS. CPU:** Custom matchups across **Casual**, **Hero**, and **Doomsday** AI tiers (+ CPU vs. CPU spectate).
- **3. Local 2-Player:** Shared keyboard or dual USB/Bluetooth controllers via W3C Gamepad API.
- **4. Training Mode:** Live Startup/Active/Recovery frame-data HUD, Hitbox/Hurtbox/Pushbox toggle, Infinite 3-Bar Hyper Meter, and Dummy stances.
- **1v1 Solo Clash or 2v2 Tag-Team Assist:** Call partner striker assists (`K` / `RB`) or `Down + Assist` to Tag Swap and heal recoverable Red Health on the bench.
- **Wave 2 Signature Archetype Mechanics:** 1-Hit Super Armor on heavyweight charges (**Hulk**, **Doomsday**, **Bane**, **Wonder Woman**), translucent Density/Martian Phase counters (**Vision**, **Martian Manhunter**), `'forehead-gem'` Solar Jewel laser locking, and forearm-locked weapon/claw rigs (**Wolverine**, **Nightcrawler**, **Aquaman**, **Spider-Man**).
- **Procedural Web Audio Sound & Synth BGM:** Zero-asset synthesized punch/super impacts, metallic block clanks, laser/construct/fire cues, announcer stingers, and 4 toggleable stage synth-rock BGM tracks.
- **Surface Pro On-Screen Multi-Touch Pad:** Toggleable virtual arcade D-pad + 6-button diamond (`📱 Touch Pad`).

## Studio Documentation & Expansion Playbook

- [`docs/ART_BIBLE.md`](./docs/ART_BIBLE.md) — Cel-ink line weight rules, 4-swatch token system, silhouette contrast, and VFX language.
- [`docs/STORYBOARD.md`](./docs/STORYBOARD.md) — 5 cinematic arcade beats, 4 5-layer parallax stage specs, and HUD layout architecture.
- [`docs/CHARACTER_EXPANSION_LEARNINGS.md`](./docs/CHARACTER_EXPANSION_LEARNINGS.md) — Permanent engineering & rigging rules (8-head Loomis arm/boot proportions, closed joint sockets, `0.00px` muzzle locks, zero-resize tabular-nums UI, GPU Canvas 2D preservation, fair CPU/Sparring balance) and the **Wave 2–4 Expansion Roadmap (10 → 44+ Fighters)**.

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
```

## Publish to GitHub & GitHub Pages in 60 Seconds

`vite.config.ts` uses `base: './'`, producing a portable static `dist/` bundle, and `.github/workflows/deploy-pages.yml` automatically deploys every push to `main`:

1. **Initialize Git & Create Initial Commit:**
   ```powershell
   cd C:\Users\gonza\repos\doomsday-collision
   git init -b main
   git add .
   git commit -m "Launch Doomsday Collision: Marvel vs. DC"
   ```
2. **Create a Repository on GitHub & Push:**
   - Create an empty repository named `doomsday-collision` at `https://github.com/new` (do not add a README or `.gitignore` on GitHub), then run:
     ```powershell
     git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/doomsday-collision.git
     git push -u origin main
     ```
3. **Enable GitHub Pages (Free Live URL):**
   - Open your GitHub repository → **Settings → Pages → Build and deployment → Source** → select **GitHub Actions**.
   - Within ~45 seconds, the **Deploy DOOMSDAY COLLISION to GitHub Pages** workflow will publish your playable game at `https://<YOUR_GITHUB_USERNAME>.github.io/doomsday-collision/`.
   - Players land directly in the **Pure Arcade Cabinet View** (and can click **`🛠 Studio Suite`** anytime to inspect the Stage 1 Character Bible, Stage 2 Storyboard, or Stage 3 Motion Lab).

### Alternative: Firebase Hosting

Run `npm run build` followed by `firebase deploy --only hosting` (pre-configured via `firebase.json`).
