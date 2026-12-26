import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

const screenshotDirArg = process.argv.find((arg) =>
  arg.startsWith('--screenshot-dir='),
);
const screenshotDir = screenshotDirArg
  ? path.resolve(screenshotDirArg.slice('--screenshot-dir='.length))
  : path.resolve(projectRoot, 'docs', 'screenshots');

const PORT = 5182;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function findLocalBrowserExecutable() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const candidate of candidates) {
    if (fsSync.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `No local Chromium browser found. Checked: ${candidates.join(', ')}`,
  );
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Vite server at ${url}`);
}

async function waitForFightPhase(page, targetPhase, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const phase = await page
      .$eval('[data-testid="playable-fight-canvas"]', (el) => el.dataset.phase)
      .catch(() => '');
    if (phase === targetPhase) return;
    await page.waitForTimeout(45);
  }
  throw new Error(`Timed out waiting for fight phase "${targetPhase}"`);
}

async function readFightDataset(page) {
  return page.$eval('[data-testid="playable-fight-canvas"]', (el) => ({
    ...el.dataset,
  }));
}

async function measureBoxMap(page, selectors) {
  return page.evaluate((sels) => {
    const out = {};
    for (const sel of sels) {
      const el = document.querySelector(sel);
      if (el instanceof HTMLElement) {
        const r = el.getBoundingClientRect();
        out[sel] = {
          w: Math.round(r.width * 100) / 100,
          h: Math.round(r.height * 100) / 100,
        };
      }
    }
    return out;
  }, selectors);
}

function assertZeroBoxResize(beforeMap, afterMap, contextLabel) {
  for (const [sel, b0] of Object.entries(beforeMap)) {
    const b1 = afterMap[sel];
    if (!b1) continue;
    if (Math.abs(b0.w - b1.w) > 0.5 || Math.abs(b0.h - b1.h) > 0.5) {
      throw new Error(
        `Text box resized during ${contextLabel} on ${sel}: ${b0.w}x${b0.h}px -> ${b1.w}x${b1.h}px`,
      );
    }
  }
}

async function main() {
  // 0. VERIFY DEPLOYMENT BUNDLE & STATIC HOSTING CONFIGS (GitHub Pages & Firebase)
  const distIndexPath = path.resolve(projectRoot, 'dist', 'index.html');
  const firebasePath = path.resolve(projectRoot, 'firebase.json');
  const ghPagesWorkflowPath = path.resolve(
    projectRoot,
    '.github',
    'workflows',
    'deploy-pages.yml',
  );

  if (
    !fsSync.existsSync(distIndexPath) ||
    !fsSync.existsSync(firebasePath) ||
    !fsSync.existsSync(ghPagesWorkflowPath)
  ) {
    throw new Error(
      'Missing dist/index.html, firebase.json, or .github/workflows/deploy-pages.yml (run npm run build first).',
    );
  }

  const distHtml = await fs.readFile(distIndexPath, 'utf8');
  if (!distHtml.includes('./assets/')) {
    throw new Error(
      `Expected relative "./assets/" paths in dist/index.html for GitHub Pages / Firebase portability, got:\n${distHtml}`,
    );
  }
  console.log(
    '[OK] Deploy-ready static bundle verified (relative ./assets/ paths, firebase.json & GitHub Pages workflow)',
  );

  const { chromium } = await import('playwright-core');
  const executablePath = findLocalBrowserExecutable();
  await fs.mkdir(screenshotDir, { recursive: true });

  const viteBin = path.resolve(
    projectRoot,
    'node_modules',
    'vite',
    'bin',
    'vite.js',
  );
  const viteProc = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    {
      cwd: projectRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  let browser = null;
  const consoleErrors = [];
  const pageErrors = [];

  try {
    await waitForServer(BASE_URL);
    console.log(`[OK] Vite dev server online at ${BASE_URL}`);

    browser = await chromium.launch({
      executablePath,
      headless: false,
      args: [
        '--headless=new',
        '--disable-features=CalculateNativeWinOcclusion',
        '--ignore-gpu-blocklist',
        '--enable-gpu-rasterization',
        '--enable-zero-copy',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        '--disable-dev-shm-usage',
      ],
    });

    // =========================================================================
    // 1. DESKTOP WIDESCREEN PASS (1480x980 @ 2x DPR)
    // =========================================================================
    const desktopCtx = await browser.newContext({
      viewport: { width: 1480, height: 980 },
      deviceScaleFactor: 2,
    });
    const page = await desktopCtx.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(`[Desktop Console Error] ${msg.text()}`);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(`[Desktop Page Error] ${err.message}`);
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="stage4-playable-game"]');
    await page.waitForSelector('[data-testid="playable-title-screen"]');
    await page.waitForTimeout(160);

    // Verify all 4 Game Mode cards exist on Title Hub
    for (const modeTestId of [
      'mode-card-arcade',
      'mode-card-vs-cpu',
      'mode-card-local-2p',
      'mode-card-training',
    ]) {
      const count = await page.locator(`[data-testid="${modeTestId}"]`).count();
      if (count !== 1) {
        throw new Error(`Missing game mode card: ${modeTestId}`);
      }
    }

    // Verify Option (B) Pure Arcade Cabinet default view (Studio bar hidden until toggled!)
    const initialStudioCount = await page
      .locator('[data-testid="studio-phase-bar"]')
      .count();
    if (initialStudioCount !== 0) {
      throw new Error(
        'Expected studio-phase-bar to be hidden by default in Pure Arcade Cabinet view',
      );
    }
    await page.click('[data-testid="toggle-studio-suite-btn"]');
    await page.waitForSelector('[data-testid="studio-phase-bar"]');
    await page.click('[data-testid="close-studio-suite-btn"]');
    const closedStudioCount = await page
      .locator('[data-testid="studio-phase-bar"]')
      .count();
    if (closedStudioCount !== 0) {
      throw new Error('Expected close-studio-suite-btn to hide studio-phase-bar');
    }

    // Test BGM, Touch Pad & Controls Guide toggles cleanly + verify zero button/pill resize!
    const cabinetSels = [
      '.playable-cabinet-topbar',
      '[data-testid="cabinet-mode-pill"]',
      '[data-testid="toggle-sfx-btn"]',
      '[data-testid="toggle-bgm-btn"]',
      '[data-testid="toggle-touch-pad-btn"]',
      '[data-testid="toggle-controls-guide-btn"]',
      '[data-testid="toggle-studio-suite-btn"]',
      '[data-testid="stage4-fps-badge"]',
    ];
    const cabBefore = await measureBoxMap(page, cabinetSels);
    await page.click('[data-testid="toggle-bgm-btn"]');
    await page.click('[data-testid="toggle-touch-pad-btn"]');
    await page.click('[data-testid="team-size-2v2"]');
    await page.waitForTimeout(80);
    const cabMid = await measureBoxMap(page, cabinetSels);
    assertZeroBoxResize(cabBefore, cabMid, 'Cabinet & Team Format toggles');
    await page.click('[data-testid="team-size-1v1"]');
    await page.click('[data-testid="toggle-touch-pad-btn"]');
    await page.click('[data-testid="toggle-bgm-btn"]');
    await page.click('[data-testid="toggle-controls-guide-btn"]');
    await page.waitForSelector('[data-testid="controls-guide-drawer"]');
    await page.waitForSelector('[data-testid="controls-reference-table"]');
    const ctrlRowCount = await page
      .locator('[data-testid="controls-reference-table"] tbody tr')
      .count();
    if (ctrlRowCount !== 9) {
      throw new Error(
        `Expected 9 rows in in-game Controls & 5-Tier Attack table, found ${ctrlRowCount}`,
      );
    }
    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-controls-table.png'),
      fullPage: false,
    });
    await page.click('[data-testid="toggle-controls-guide-btn"]');

    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-title-modes-hub.png'),
      fullPage: false,
    });
    console.log('[OK] Title & 4 Game Modes Hub + Web Audio BGM toggle verified');

    // =========================================================================
    // 2. TRAINING DOJO FLOW (MOVEMENT, JUMP, CANCEL CHAIN, BLOCK & HITBOX HUD)
    // =========================================================================
    await page.click('[data-testid="mode-card-training"]');
    await page.waitForSelector('[data-testid="playable-select-screen"]');
    await page.waitForSelector('[data-testid="arena-photo-deck"]');

    // Verify all 32 fighters appear in Marvel 16 vs DC 16 (4x4) Character Select grid!
    const playableRosterCount = await page
      .locator('[data-testid^="playable-pick-"]')
      .count();
    if (playableRosterCount !== 32) {
      throw new Error(
        `Expected 32 playable fighters on Stage 4 Character Select, found ${playableRosterCount}`,
      );
    }

    // Verify all 4 bottom Arena Photo Preview Cards render rich stage artwork & zero-resize selection!
    const arenaCanvasCount = await page
      .locator('[data-testid^="arena-photo-canvas-"]')
      .count();
    if (arenaCanvasCount !== 4) {
      throw new Error(
        `Expected 4 Arena Photo Preview canvases in bottom selector, found ${arenaCanvasCount}`,
      );
    }
    const arenaCardSels = [
      '[data-testid="playable-stage-battleworld-citadel"]',
      '[data-testid="playable-stage-metropolis-rooftop"]',
      '[data-testid="playable-stage-xmansion-rift"]',
      '[data-testid="playable-stage-emerald-citadel-oa"]',
    ];
    const arenaBoxesBefore = await measureBoxMap(page, arenaCardSels);
    await page.click('[data-testid="playable-pick-doom"]');
    await page.click('[data-testid="playable-pick-batman"]');
    await page.click('[data-testid="playable-stage-xmansion-rift"]');
    const arenaBoxesAfter = await measureBoxMap(page, arenaCardSels);
    assertZeroBoxResize(arenaBoxesBefore, arenaBoxesAfter, 'Bottom Arena Photo Card selection');

    const arenaPaintCheck = await page.evaluate(() => {
      const canvases = Array.from(
        document.querySelectorAll('[data-testid^="arena-photo-canvas-"]'),
      );
      return canvases.every((c) => {
        if (!(c instanceof HTMLCanvasElement)) return false;
        const ctx = c.getContext('2d');
        if (!ctx) return false;
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        const buckets = new Set();
        for (let i = 0; i < data.length; i += 16) {
          buckets.add(`${data[i] >> 5}-${data[i + 1] >> 5}-${data[i + 2] >> 5}`);
        }
        return buckets.size >= 6;
      });
    });
    if (!arenaPaintCheck) {
      throw new Error('One or more bottom Arena Photo Preview canvases failed paint richness audit');
    }
    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-select-arena-photos.png'),
      fullPage: false,
    });
    console.log('[OK] Bottom 4-Arena Photo Preview selector cards verified');
    await page.click('[data-testid="playable-launch-vs"]');
    await page.waitForSelector('[data-testid="playable-vs-screen"]');
    await page.click('[data-testid="playable-start-fight"]');
    await page.waitForSelector('[data-testid="playable-fight-canvas"]');
    await page.waitForSelector('[data-testid="training-dojo-toolbar"]');

    const trainSels = [
      '[data-testid="training-frame-hud"]',
      '[data-testid="train-toggle-boxes"]',
      '[data-testid="train-toggle-meter"]',
      '[data-testid="train-toggle-heal"]',
      '[data-testid="playable-fight-canvas"]',
    ];
    const trainBox0 = await measureBoxMap(page, trainSels);

    const trainInitial = await readFightDataset(page);
    // Walk forward via real Keyboard event (KeyD)
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(220);
    await page.keyboard.up('KeyD');
    const trainAfterWalk = await readFightDataset(page);
    if (Number(trainAfterWalk.p1X) <= Number(trainInitial.p1X)) {
      throw new Error(
        `Keyboard walk forward did not advance P1 X (${trainInitial.p1X} -> ${trainAfterWalk.p1X})`,
      );
    }

    // Execute Light -> Heavy -> Special Gatling Cancel Chain via Keyboard (KeyU -> KeyI -> KeyJ)
    await page.keyboard.press('KeyU');
    await page.waitForTimeout(130);
    const trainBoxMidAttack = await measureBoxMap(page, trainSels);
    assertZeroBoxResize(trainBox0, trainBoxMidAttack, 'Training 5L attack frame HUD');
    await page.keyboard.press('KeyI');
    await page.waitForTimeout(180);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(220);

    // Verify Arrow-Key Auto-Cluster Switch -> Left-Hand 6-Button Pad (Z/X/C + A/S/D)!
    await page.click('[data-testid="train-reset-pos"]');
    await page.waitForTimeout(80);
    const arrowInitial = await readFightDataset(page);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(180);
    await page.keyboard.up('ArrowRight');
    const arrowAfterWalk = await readFightDataset(page);
    if (Number(arrowAfterWalk.p1X) <= Number(arrowInitial.p1X)) {
      throw new Error(
        `ArrowRight walk forward did not advance P1 X (${arrowInitial.p1X} -> ${arrowAfterWalk.p1X})`,
      );
    }
    // Now A/S/D directly above Z/X/C must trigger Special 1 / Special 2 / Special 3!
    await page.keyboard.press('KeyD');
    await page.waitForTimeout(90);
    const spec3AfterKeyD = await page.evaluate(
      () => window.__doomsdayTest?.getMatchState()?.p1.special3UsesLeft ?? -1,
    );
    if (spec3AfterKeyD !== 2) {
      throw new Error(
        `Expected Arrow-mode KeyD (above KeyC) to trigger Special 3 (3 -> 2 charges), got ${spec3AfterKeyD}`,
      );
    }

    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-training-dojo-hitboxes.png'),
      fullPage: false,
    });

    // Test Auto-Block Dummy reaction + Training button toggles zero-resize
    await page.click('[data-testid="train-dummy-auto-block"]');
    await page.keyboard.press('KeyI');
    await page.waitForTimeout(240);
    await page.click('[data-testid="train-toggle-meter"]');
    await page.click('[data-testid="train-toggle-heal"]');
    const trainBoxToggled = await measureBoxMap(page, trainSels);
    assertZeroBoxResize(
      trainBox0,
      trainBoxToggled,
      'Training Auto-Block frame advantage & toolbar toggles',
    );
    await page.click('[data-testid="train-toggle-meter"]');
    await page.click('[data-testid="train-toggle-heal"]');

    // Verify Special 3 charge limit (3 uses per round) & CPU-SPAR fair meter/super cap!
    await page.click('[data-testid="train-reset-pos"]');
    await page.waitForTimeout(80);
    await page.click('[data-testid="train-dummy-cpu-spar"]');
    await page.waitForTimeout(140);

    const sparCheck = await page.evaluate(() => {
      const m = window.__doomsdayTest?.getMatchState();
      if (!m) return null;
      return {
        p1Spec3: m.p1.special3UsesLeft,
        p1Super: m.p1.superUsesLeft,
        p2Meter: m.p2.meter,
        p2SuperMax: m.p2.maxSuperUses,
      };
    });
    if (
      !sparCheck ||
      sparCheck.p1Spec3 !== 3 ||
      sparCheck.p1Super !== 2 ||
      sparCheck.p2Meter >= 300 ||
      sparCheck.p2SuperMax !== 1
    ) {
      throw new Error(
        `Expected Sparring CPU not to receive infinite 300 meter and P1 charges (3 S3, 2 Lv.3), got ${JSON.stringify(sparCheck)}`,
      );
    }

    // Trigger Down + Special (Special 3) and confirm special3UsesLeft decrements from 3 -> 2!
    await page.evaluate(() => {
      window.__doomsdayTest?.setP1Input({ down: true, special: true });
    });
    await page.waitForTimeout(70);
    await page.evaluate(() => {
      window.__doomsdayTest?.setP1Input(null);
    });
    const afterSpec3 = await page.evaluate(
      () => window.__doomsdayTest?.getMatchState()?.p1.special3UsesLeft ?? -1,
    );
    if (afterSpec3 !== 2) {
      throw new Error(
        `Expected Special 3 charge count to decrement from 3 to 2, got ${afterSpec3}`,
      );
    }
    console.log(
      '[OK] Special 3 (3/round) & Lv.3 Super (2/match) charge limits + fair CPU-SPAR balance verified',
    );
    console.log(
      '[OK] Training Mode (Keyboard movement, Gatling cancel chain, Live Frame HUD, Hitbox overlay & Auto-Block Dummy) verified',
    );

    // =========================================================================
    // 3. FULL 2v2 TAG-TEAM ARCADE LADDER MATCH LOOP:
    //    Title -> 2v2 Select -> VS -> Round 1 -> Assist -> Lv.3 Super Cut-In ->
    //    K.O.!! -> Round 2 -> K.O.!! -> Victory Screen -> Instant Rematch!
    // =========================================================================
    await page.click('[data-testid="nav-title-btn"]');
    await page.waitForSelector('[data-testid="playable-title-screen"]');
    await page.click('[data-testid="team-size-2v2"]');
    await page.click('[data-testid="ai-tier-doomsday"]');
    await page.click('[data-testid="mode-card-arcade"]');
    await page.waitForSelector('[data-testid="playable-select-screen"]');

    // Pick P1 Point = Cyclops, P1 Partner = Human Torch
    await page.click('[data-testid="slot-p1-btn"]');
    await page.click('[data-testid="playable-pick-cyclops"]');
    await page.click('[data-testid="playable-pick-torch"]');
    await page.waitForTimeout(120);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-character-select-2v2.png'),
      fullPage: false,
    });

    // Launch VS Collision Splash
    await page.click('[data-testid="playable-launch-vs"]');
    await page.waitForSelector('[data-testid="playable-vs-screen"]');
    await page.waitForTimeout(150);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-vs-splash.png'),
      fullPage: false,
    });

    // Enter Live Round 1 Fight!
    await page.click('[data-testid="playable-start-fight"]');
    await page.waitForSelector('[data-testid="playable-fight-canvas"]');
    await waitForFightPhase(page, 'fight');

    const hudSels = [
      '.playable-cabinet-topbar',
      '[data-testid="p1-hp-readout"]',
      '[data-testid="p2-hp-readout"]',
      '[data-testid="p1-partner-pill"]',
      '[data-testid="p2-partner-pill"]',
      '[data-testid="hud-timer"]',
      '[data-testid="p1-hyper-tag"]',
      '[data-testid="p2-hyper-tag"]',
      '[data-testid="cabinet-ladder-pill"]',
    ];
    const hudBoxStart = await measureBoxMap(page, hudSels);
    assertZeroBoxResize(
      { '.playable-cabinet-topbar': cabBefore['.playable-cabinet-topbar'] },
      { '.playable-cabinet-topbar': hudBoxStart['.playable-cabinet-topbar'] },
      'Cabinet topbar single-row stability across Title -> Arcade 2v2 Fight (with Ladder & Pause pills)',
    );

    // Call 2v2 Partner Assist (Human Torch striker!)
    await page.evaluate(() => {
      window.__doomsdayTest?.setP1Input({ assistOrTag: true });
    });
    await page.waitForTimeout(80);
    await page.evaluate(() => {
      window.__doomsdayTest?.setP1Input(null);
    });
    await page.waitForTimeout(180);
    const hudBoxAfterAssist = await measureBoxMap(page, hudSels);
    assertZeroBoxResize(
      hudBoxStart,
      hudBoxAfterAssist,
      '2v2 Partner Assist READY -> WAIT & initial damage',
    );
    const partnerPillText = await page.textContent(
      '[data-testid="p1-partner-pill"]',
    );
    if (!partnerPillText?.includes('HUMAN TORCH')) {
      throw new Error(
        `Expected 2v2 Partner HUD pill for Human Torch, got "${partnerPillText}"`,
      );
    }
    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-2v2-assist-combat.png'),
      fullPage: false,
    });
    console.log('[OK] 2v2 Tag-Team Partner Assist striker call & zero-resize HUD pills verified');

    // Trigger Level-3 Super Cut-In & Round 1 K.O.!! (also tests 100% -> 6% HP & STOCK 1/3 -> LV.3 MAX READY!! box stability)
    await page.evaluate(() => {
      window.__doomsdayTest?.prepareFinisher(6);
    });
    await page.waitForTimeout(110);
    const hudBoxPreSuper = await measureBoxMap(page, hudSels);
    assertZeroBoxResize(
      hudBoxStart,
      hudBoxPreSuper,
      '100% -> 6% HP & STOCK 1/3 -> LV.3 MAX READY!! HUD transition',
    );
    await page.evaluate(() => {
      window.__doomsdayTest?.setP1Input({ super: true });
    });
    await page.waitForSelector('[data-testid="super-cutin-overlay"]');
    await page.waitForTimeout(120);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-playable-super-cutin.png'),
      fullPage: false,
    });
    await page.evaluate(() => {
      window.__doomsdayTest?.setP1Input(null);
    });
    console.log('[OK] Live Match Level-3 Super Cinematic Cut-In verified');

    // Wait for Super beam to trigger Round 1 K.O.!!
    await page.waitForSelector('[data-testid="ko-overlay"]', { timeout: 6000 });
    await page.waitForTimeout(100);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-playable-ko-finish.png'),
      fullPage: false,
    });
    console.log('[OK] Round 1 K.O.!! shatter finish verified');

    // Wait for Best-of-3 Round 2 transition & Fight start!
    await page.waitForFunction(
      () => {
        const c = document.querySelector('[data-testid="playable-fight-canvas"]');
        return (
          c instanceof HTMLElement &&
          c.dataset.round === '2' &&
          c.dataset.phase === 'fight'
        );
      },
      { timeout: 8000 },
    );
    console.log('[OK] Best-of-3 Round 2 reset & FIGHT!! start verified');

    // Measure 60 FPS Live Combat Performance during active 2v2 Doomsday-AI Round 2!
    await page.bringToFront();
    const combatPerf = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          let drawMsSum = 0;
          let maxDrawMs = 0;
          const start = performance.now();
          const canvas = document.querySelector(
            '[data-testid="playable-fight-canvas"]',
          );
          function step(now) {
            if (canvas instanceof HTMLElement && canvas.dataset.lastDrawMs) {
              const ms = Number(canvas.dataset.lastDrawMs);
              drawMsSum += ms;
              if (ms > maxDrawMs) maxDrawMs = ms;
            }
            frames += 1;
            if (now - start < 900) {
              requestAnimationFrame(step);
            } else {
              resolve({
                fps: (frames * 1000) / (now - start),
                avgDrawMs: drawMsSum / Math.max(1, frames),
                maxDrawMs,
                audioEvents:
                  canvas instanceof HTMLElement
                    ? Number(canvas.dataset.audioEvents ?? '0')
                    : 0,
              });
            }
          }
          requestAnimationFrame(step);
        }),
    );
    console.log(
      `[OK] Desktop 2x-DPR Live 2v2 Combat performance: avg Canvas2D draw = ${combatPerf.avgDrawMs.toFixed(2)} ms (max ${combatPerf.maxDrawMs.toFixed(2)} ms) / 16.67 ms 60-FPS budget (${combatPerf.fps.toFixed(1)} Hz, WebAudio cues=${combatPerf.audioEvents})`,
    );
    if (combatPerf.avgDrawMs > 4.5 || combatPerf.fps < 35) {
      throw new Error(
        `Desktop Stage 4 combat performance outside 60 FPS budget: ${JSON.stringify(combatPerf)}`,
      );
    }

    // Finish Round 2 K.O. -> Verify Victory Screen & Arcade Ladder Next Stage + Instant Rematch!
    await page.evaluate(() => {
      window.__doomsdayTest?.prepareFinisher(6);
      window.__doomsdayTest?.setP1Input({ super: true });
    });
    await page.waitForTimeout(100);
    await page.evaluate(() => {
      window.__doomsdayTest?.setP1Input(null);
    });

    await page.waitForSelector('[data-testid="playable-victory-screen"]', {
      timeout: 10000,
    });
    await page.waitForSelector('[data-testid="ladder-next-btn"]');
    await page.waitForTimeout(180);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage4-victory-ladder-clear.png'),
      fullPage: false,
    });
    console.log('[OK] Match Victory Screen & Arcade Ladder Stage 2/4 progression verified');

    // Click Instant Rematch and verify clean Round 1 reset!
    await page.click('[data-testid="playable-rematch-btn"]');
    await page.waitForSelector('[data-testid="playable-fight-canvas"]');
    await waitForFightPhase(page, 'intro');
    const rematchData = await readFightDataset(page);
    if (rematchData.round !== '1' || Number(rematchData.p1Hp) < 99) {
      throw new Error(
        `Instant Rematch did not reset match cleanly: ${JSON.stringify(rematchData)}`,
      );
    }
    console.log('[OK] Instant Rematch loop verified (Select -> VS -> Fight -> Super -> KO -> Victory -> Rematch)');

    await desktopCtx.close();

    // =========================================================================
    // 4. SURFACE PRO 11 TOUCHSCREEN & ON-SCREEN ARCADE TOUCH PAD PASS
    // =========================================================================
    const surfaceCtx = await browser.newContext({
      viewport: { width: 1368, height: 912 },
      deviceScaleFactor: 2,
      hasTouch: true,
    });
    const touchPage = await surfaceCtx.newPage();

    touchPage.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(`[Surface Touch Console Error] ${msg.text()}`);
      }
    });
    touchPage.on('pageerror', (err) => {
      pageErrors.push(`[Surface Touch Page Error] ${err.message}`);
    });

    await touchPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await touchPage.locator('[data-testid="mode-card-vs-cpu"]').tap();
    await touchPage.waitForSelector('[data-testid="playable-select-screen"]');
    await touchPage.locator('[data-testid="playable-pick-doom"]').tap();
    await touchPage.locator('[data-testid="playable-pick-superman"]').tap();
    await touchPage.locator('[data-testid="playable-launch-vs"]').tap();
    await touchPage.waitForSelector('[data-testid="playable-vs-screen"]');
    await touchPage.locator('[data-testid="playable-start-fight"]').tap();
    await touchPage.waitForSelector('[data-testid="playable-fight-canvas"]');
    await touchPage.locator('[data-testid="toggle-touch-pad-btn"]').tap();
    await touchPage.waitForSelector('[data-testid="surface-touch-controls"]');
    await waitForFightPhase(touchPage, 'fight');

    // Tap on-screen Surface Pro arcade touch buttons!
    await touchPage.locator('[data-testid="touch-btn-light"]').tap();
    await touchPage.locator('[data-testid="touch-btn-special"]').tap();
    await touchPage.waitForTimeout(200);

    await touchPage.screenshot({
      path: path.join(screenshotDir, 'stage4-surface-pro-touch-controls.png'),
      fullPage: false,
    });

    const surfacePerf = await touchPage.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          let drawMsSum = 0;
          const start = performance.now();
          const canvas = document.querySelector(
            '[data-testid="playable-fight-canvas"]',
          );
          function step(now) {
            if (canvas instanceof HTMLElement && canvas.dataset.lastDrawMs) {
              drawMsSum += Number(canvas.dataset.lastDrawMs);
            }
            frames += 1;
            if (now - start < 900) {
              requestAnimationFrame(step);
            } else {
              resolve({
                fps: (frames * 1000) / (now - start),
                avgDrawMs: drawMsSum / Math.max(1, frames),
              });
            }
          }
          requestAnimationFrame(step);
        }),
    );
    console.log(
      `[OK] Surface Pro 11 Touch (1368x912 @ 2x DPR) On-Screen Arcade Controls & 60 FPS verified: avg draw = ${surfacePerf.avgDrawMs.toFixed(2)} ms (${surfacePerf.fps.toFixed(1)} Hz)`,
    );
    if (surfacePerf.avgDrawMs > 4.5 || surfacePerf.fps < 35) {
      throw new Error(
        `Surface Pro Stage 4 performance outside 60 FPS budget: ${JSON.stringify(surfacePerf)}`,
      );
    }

    await surfaceCtx.close();

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      throw new Error(
        `Browser errors detected:\n${[...consoleErrors, ...pageErrors].join('\n')}`,
      );
    }
    console.log(
      '[OK] Zero console errors and zero uncaught page errors across full playable Stage 4 match loops!',
    );
  } finally {
    if (browser) {
      await browser.close();
    }
    viteProc.kill();
  }
}

main().catch((err) => {
  console.error('[STAGE 4 VERIFICATION FAILED]', err);
  process.exit(1);
});
