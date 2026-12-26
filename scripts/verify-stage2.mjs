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

const PORT = 5180;
const BASE_URL = `http://127.0.0.1:${PORT}/?studio=1`;

const EXPECTED_STAGES = [
  { id: 'battleworld-citadel', name: "Doom's Battleworld Citadel" },
  { id: 'metropolis-rooftop', name: 'Metropolis Daily Planet' },
  { id: 'xmansion-rift', name: 'Multiverse X-Mansion Rift' },
  { id: 'emerald-citadel-oa', name: 'Emerald Citadel // Oa' },
];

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
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Vite server at ${url}`);
}

async function setRangeValue(page, selector, numericValue) {
  await page.$eval(
    selector,
    (el, val) => {
      if (!(el instanceof HTMLInputElement)) return;
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value',
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(el, String(val));
      } else {
        el.value = String(val);
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    numericValue,
  );
}

async function auditCanvasRichness(page, selector, minColorBuckets = 14) {
  return page.evaluate(
    ({ sel, minBuckets }) => {
      const canvas = document.querySelector(sel);
      if (!(canvas instanceof HTMLCanvasElement)) {
        return { ok: false, reason: `Missing canvas ${sel}` };
      }
      if (canvas.width < 100 || canvas.height < 80) {
        return {
          ok: false,
          reason: `Invalid canvas dimensions ${canvas.width}x${canvas.height}`,
        };
      }
      // Blit downsampled copy onto a disposable offscreen scratch canvas so we NEVER call
      // getImageData() directly on the live 60 FPS GPU-accelerated stage canvas (Blink disables
      // GPU acceleration on a canvas after >= 2 direct getImageData() readbacks!).
      const sampleW = 240;
      const sampleH = 135;
      const scratch = document.createElement('canvas');
      scratch.width = sampleW;
      scratch.height = sampleH;
      const sctx = scratch.getContext('2d', { willReadFrequently: true });
      if (!sctx) {
        return { ok: false, reason: 'Could not create scratch 2D context' };
      }
      sctx.drawImage(canvas, 0, 0, sampleW, sampleH);
      const img = sctx.getImageData(0, 0, sampleW, sampleH).data;

      const buckets = new Set();
      let checksum = 0;
      for (let i = 0; i < img.length; i += 4) {
        const r = img[i];
        const g = img[i + 1];
        const b = img[i + 2];
        buckets.add(`${r >> 4}-${g >> 4}-${b >> 4}`);
        checksum = (checksum + r * 3 + g * 5 + b * 7 + (i >> 2)) % 1000000007;
      }
      return {
        ok: buckets.size >= minBuckets,
        buckets: buckets.size,
        checksum,
        width: canvas.width,
        height: canvas.height,
      };
    },
    { sel: selector, minBuckets: minColorBuckets },
  );
}

async function main() {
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

    // 1. DESKTOP WIDESCREEN PASS (1480x980 @ 2x DPR)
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
    await page.click('[data-testid="studio-tab-stage2"]');
    await page.waitForSelector('[data-testid="stage2-studio"]');

    // =========================================================================
    // BEAT 1: TITLE / ATTRACT SCREEN
    // =========================================================================
    await page.click('[data-testid="beat-tab-title"]');
    await page.waitForSelector('[data-testid="attract-canvas"]');
    await page.waitForTimeout(160);

    const attractAudit = await auditCanvasRichness(
      page,
      '[data-testid="attract-canvas"]',
      16,
    );
    if (!attractAudit.ok) {
      throw new Error(
        `Beat 1 Attract canvas failed paint audit: ${JSON.stringify(attractAudit)}`,
      );
    }
    await page.screenshot({
      path: path.join(screenshotDir, 'stage2-beat1-title-attract.png'),
      fullPage: false,
    });
    console.log(
      `[OK] Beat 1 (Title / Attract Screen) verified (${attractAudit.buckets} color buckets)`,
    );

    // Click PRESS START CTA -> transitions directly to Beat 2 (Character Select)
    await page.click('[data-testid="attract-press-start"]');
    await page.waitForSelector('[data-testid="beat-view-select"]');

    // =========================================================================
    // BEAT 2: CHARACTER SELECT (MARVEL VS DC 16v16 SPLIT 4x4 GRID + POP-INS)
    // =========================================================================
    const selectFighterCount = await page
      .locator('[data-testid^="select-fighter-"]')
      .count();
    if (selectFighterCount !== 32) {
      throw new Error(
        `Expected 32 fighters in Marvel vs DC split select grid, found ${selectFighterCount}`,
      );
    }

    // Verify dynamic portrait pop-in updates when P1 & P2 change selections
    const initialP1Popin = await auditCanvasRichness(
      page,
      '[data-testid="select-popin-p1"] canvas',
      8,
    );
    await page.click('[data-testid="select-fighter-magneto"]');
    await page.waitForTimeout(120);
    const updatedP1Popin = await auditCanvasRichness(
      page,
      '[data-testid="select-popin-p1"] canvas',
      8,
    );
    if (!updatedP1Popin.ok || updatedP1Popin.checksum === initialP1Popin.checksum) {
      throw new Error('P1 dynamic portrait pop-in did not update on fighter select.');
    }

    await page.click('[data-testid="cursor-p2-btn"]');
    await page.click('[data-testid="select-fighter-superman"]');
    await page.waitForTimeout(120);
    const updatedP2Popin = await auditCanvasRichness(
      page,
      '[data-testid="select-popin-p2"] canvas',
      8,
    );
    if (!updatedP2Popin.ok) {
      throw new Error('P2 dynamic portrait pop-in failed paint audit.');
    }

    const selectPreviewAudit = await auditCanvasRichness(
      page,
      '[data-testid="select-preview-canvas"]',
      16,
    );
    if (!selectPreviewAudit.ok) {
      throw new Error('Beat 2 dual-rig stage preview failed paint audit.');
    }

    await page.screenshot({
      path: path.join(screenshotDir, 'stage2-beat2-character-select.png'),
      fullPage: false,
    });

    // Restore iconic Doom vs. Batman matchup for Beat 3 & Beat 4 showcase
    await page.click('[data-testid="cursor-p1-btn"]');
    await page.click('[data-testid="select-fighter-doom"]');
    await page.click('[data-testid="cursor-p2-btn"]');
    await page.click('[data-testid="select-fighter-batman"]');
    await page.waitForTimeout(100);
    console.log(
      '[OK] Beat 2 (Marvel vs DC 16v16 Split 4x4 Character Select & Dynamic Portrait Pop-Ins) verified',
    );

    // Lock in & launch Beat 3 (VS Collision Splash)
    await page.click('[data-testid="lock-in-vs-btn"]');
    await page.waitForSelector('[data-testid="beat-view-vs"]');
    await page.waitForTimeout(150);

    // =========================================================================
    // BEAT 3: VS COLLISION SPLASH SCREEN
    // =========================================================================
    const vsAudit = await auditCanvasRichness(
      page,
      '[data-testid="vs-splash-stage2"]',
      16,
    );
    if (!vsAudit.ok) {
      throw new Error(
        `Beat 3 VS Collision Splash failed paint audit: ${JSON.stringify(vsAudit)}`,
      );
    }
    await page.screenshot({
      path: path.join(screenshotDir, 'stage2-beat3-vs-collision.png'),
      fullPage: false,
    });
    console.log(
      `[OK] Beat 3 (VS Collision Splash Screen) verified (${vsAudit.buckets} color buckets)`,
    );

    // Enter Live Arena (Beat 4)
    await page.click('[data-testid="enter-arena-btn"]');
    await page.waitForSelector('[data-testid="beat-view-arena"]');
    await page.waitForSelector('[data-testid="stage2-arena-canvas"]');

    // =========================================================================
    // BEAT 4: 4 PARALLAX STAGES + CAMERA SCRUBBING + LIVE ARCADE HUD
    // =========================================================================
    for (const st of EXPECTED_STAGES) {
      await page.click(`[data-testid="stage-pill-${st.id}"]`);
      await setRangeValue(page, '[data-testid="camera-scrub-slider"]', -85);
      await page.waitForTimeout(100);
      const leftPanAudit = await auditCanvasRichness(
        page,
        '[data-testid="stage2-arena-canvas"]',
        18,
      );

      await setRangeValue(page, '[data-testid="camera-scrub-slider"]', 85);
      await page.waitForTimeout(100);
      const rightPanAudit = await auditCanvasRichness(
        page,
        '[data-testid="stage2-arena-canvas"]',
        18,
      );

      if (!leftPanAudit.ok || !rightPanAudit.ok) {
        throw new Error(
          `Stage ${st.id} failed paint audit: left=${JSON.stringify(leftPanAudit)}, right=${JSON.stringify(rightPanAudit)}`,
        );
      }
      if (leftPanAudit.checksum === rightPanAudit.checksum) {
        throw new Error(
          `Stage ${st.id} parallax camera scrub (-85% -> +85%) produced identical pixel checksum!`,
        );
      }

      // Return camera to center and capture clean stage + HUD screenshot
      await setRangeValue(page, '[data-testid="camera-scrub-slider"]', 0);
      await page.waitForTimeout(120);

      if (st.id !== 'battleworld-citadel') {
        await page.screenshot({
          path: path.join(screenshotDir, `stage2-stage-${st.id}.png`),
          fullPage: false,
        });
      }
      console.log(
        `[OK] Parallax Stage "${st.name}" (${st.id}) verified with camera X scrub (-85% to +85%, ${rightPanAudit.buckets} color buckets)`,
      );
    }

    // Switch back to Doom's Battleworld Citadel and test HUD triggers!
    await page.click('[data-testid="stage-pill-battleworld-citadel"]');
    await page.click('[data-testid="trigger-reset-hud"]');
    await page.waitForTimeout(80);

    // Trigger 2 hits on P2 to verify Red Recoverable Damage Trail, Combo Popup & Comic Onomatopoeia Badge
    await page.click('[data-testid="trigger-hit-p2"]');
    await page.waitForTimeout(60);
    await page.click('[data-testid="trigger-hit-p2"]');
    await page.waitForTimeout(80);

    const hudHitTelemetry = await page.evaluate(() => {
      const redTrail = document.querySelector('[data-testid="p2-red-trail"]');
      const activeFill = document.querySelector('.hp-active-fill.is-p2');
      const comboText = document.querySelector('[data-testid="combo-popup"]')?.textContent ?? '';
      const splatCount = document.querySelectorAll('[data-testid="onomatopoeia-badge"]').length;
      const redPct = redTrail instanceof HTMLElement ? parseFloat(redTrail.style.width) : 0;
      const hpPct = activeFill instanceof HTMLElement ? parseFloat(activeFill.style.width) : 0;
      return { redPct, hpPct, comboText, splatCount };
    });

    if (
      hudHitTelemetry.redPct <= hudHitTelemetry.hpPct ||
      !hudHitTelemetry.comboText.includes('HITS!') ||
      hudHitTelemetry.splatCount < 1
    ) {
      throw new Error(
        `Arcade HUD hit/red-trail/combo/splat audit failed: ${JSON.stringify(hudHitTelemetry)}`,
      );
    }
    await page.screenshot({
      path: path.join(screenshotDir, 'stage2-stage-battleworld-citadel.png'),
      fullPage: false,
    });
    console.log(
      `[OK] Live Arcade HUD verified (Active HP=${hudHitTelemetry.hpPct}%, Red Trail=${hudHitTelemetry.redPct}%, Combo="${hudHitTelemetry.comboText}", Comic Splats=${hudHitTelemetry.splatCount})`,
    );

    // Trigger Level-3 Super Cut-In Flash (Beat 4 cinematic moment!)
    await page.click('[data-testid="trigger-p1-super"]');
    await page.waitForSelector('[data-testid="super-cutin-overlay"]');
    await page.waitForTimeout(160);

    const superText = await page.textContent('[data-testid="super-cutin-overlay"]');
    const meterTextAfterSuper = await page.textContent('[data-testid="p1-hyper-meter"]');
    const drainedToZero =
      meterTextAfterSuper?.includes('STOCK 0/3') ||
      meterTextAfterSuper?.startsWith('0HYPER COMBO');
    if (!superText?.includes('DOOMSDAY RIFT') || !drainedToZero) {
      throw new Error(
        `Level-3 Super Cut-In or 3-stock meter drain failed: super="${superText}", meter="${meterTextAfterSuper}"`,
      );
    }
    await page.screenshot({
      path: path.join(screenshotDir, 'stage2-beat4-super-cutin.png'),
      fullPage: false,
    });
    console.log('[OK] Level-3 Super Cut-In Flash & 3-stock Hyper Combo drain verified');

    // Wait for Super Cut-In freeze to complete, then trigger K.O.!! Flash
    await page.waitForTimeout(1750);
    await page.click('[data-testid="trigger-ko-flash"]');
    await page.waitForSelector('[data-testid="ko-overlay"]');
    await page.waitForTimeout(140);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage2-beat4-ko-flash.png'),
      fullPage: false,
    });
    console.log('[OK] Shattered K.O.!! Impact Flash overlay verified');

    await page.waitForTimeout(1450);
    await page.click('[data-testid="trigger-reset-hud"]');

    // =========================================================================
    // 60 FPS DESKTOP PARALLAX ARENA + DUAL RIG + HUD RENDER BUDGET AUDIT
    // =========================================================================
    await page.bringToFront();
    const desktopPerf = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          let drawMsSum = 0;
          let maxDrawMs = 0;
          const start = performance.now();
          const stage = document.querySelector(
            '[data-testid="stage2-arena-canvas"]',
          );
          function step(now) {
            if (stage instanceof HTMLElement && stage.dataset.lastDrawMs) {
              const ms = Number(stage.dataset.lastDrawMs);
              drawMsSum += ms;
              if (ms > maxDrawMs) maxDrawMs = ms;
            }
            frames += 1;
            if (now - start < 1000) {
              requestAnimationFrame(step);
            } else {
              resolve({
                fps: (frames * 1000) / (now - start),
                avgDrawMs: drawMsSum / Math.max(1, frames),
                maxDrawMs,
              });
            }
          }
          requestAnimationFrame(step);
        }),
    );
    console.log(
      `[OK] Desktop 2x-DPR 5-Layer Parallax Arena + Dual Rig performance: avg Canvas2D draw = ${desktopPerf.avgDrawMs.toFixed(2)} ms (max ${desktopPerf.maxDrawMs.toFixed(2)} ms) / 16.67 ms 60-FPS budget (${desktopPerf.fps.toFixed(1)} Hz)`,
    );
    if (desktopPerf.avgDrawMs > 4.5 || desktopPerf.fps < 35) {
      throw new Error(
        `Desktop Stage 2 performance outside 60 FPS budget: ${JSON.stringify(desktopPerf)}`,
      );
    }

    // =========================================================================
    // BEAT 5: K.O. / VICTORY SPLASH SCREEN
    // =========================================================================
    await page.click('[data-testid="beat-tab-victory"]');
    await page.waitForSelector('[data-testid="victory-canvas"]');
    await page.waitForTimeout(160);

    const victoryAudit = await auditCanvasRichness(
      page,
      '[data-testid="victory-canvas"]',
      16,
    );
    if (!victoryAudit.ok) {
      throw new Error(
        `Beat 5 Victory canvas failed paint audit: ${JSON.stringify(victoryAudit)}`,
      );
    }
    await page.screenshot({
      path: path.join(screenshotDir, 'stage2-beat5-victory-splash.png'),
      fullPage: false,
    });
    console.log('[OK] Beat 5 (Victory Comic Cover Splash Screen) verified');

    // Verify seamless tab switch back to Stage 1 and return to Stage 2
    await page.click('[data-testid="studio-tab-stage1"]');
    await page.waitForSelector('[data-testid="stage-canvas"]');
    await page.click('[data-testid="studio-tab-stage2"]');
    await page.waitForSelector('[data-testid="stage2-studio"]');
    console.log('[OK] Top Studio Phase Switcher (Stage 1 <-> Stage 2) verified');

    await desktopCtx.close();

    // =========================================================================
    // 2. SURFACE PRO 11 TOUCHSCREEN VIEWPORT & TOUCH INTERACTION PASS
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
    await touchPage.click('[data-testid="studio-tab-stage2"]');
    await touchPage.waitForSelector('[data-testid="stage2-arena-canvas"]');

    // Tap Metropolis stage pill and comic splat button via touchscreen
    await touchPage.locator('[data-testid="stage-pill-metropolis-rooftop"]').tap();
    await touchPage.locator('[data-testid="trigger-onomatopoeia"]').tap();
    await touchPage.waitForTimeout(120);

    const splatVisibleOnTouch = await touchPage
      .locator('[data-testid="onomatopoeia-badge"]')
      .count();
    if (splatVisibleOnTouch < 1) {
      throw new Error('Surface touchscreen tap failed to spawn comic onomatopoeia badge.');
    }

    const surfacePerf = await touchPage.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          let drawMsSum = 0;
          const start = performance.now();
          const stage = document.querySelector(
            '[data-testid="stage2-arena-canvas"]',
          );
          function step(now) {
            if (stage instanceof HTMLElement && stage.dataset.lastDrawMs) {
              drawMsSum += Number(stage.dataset.lastDrawMs);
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
      `[OK] Surface Pro 11 HiDPI Touch (2x DPR) Stage 2 performance: avg Canvas2D draw = ${surfacePerf.avgDrawMs.toFixed(2)} ms / 16.67 ms 60-FPS budget (${surfacePerf.fps.toFixed(1)} Hz)`,
    );
    if (surfacePerf.avgDrawMs > 4.5 || surfacePerf.fps < 35) {
      throw new Error(
        `Surface Pro Stage 2 performance outside 60 FPS budget: ${JSON.stringify(surfacePerf)}`,
      );
    }

    await surfaceCtx.close();

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      throw new Error(
        `Browser errors detected:\n${[...consoleErrors, ...pageErrors].join('\n')}`,
      );
    }
    console.log('[OK] Zero console errors and zero uncaught page errors across all Stage 2 flows!');
  } finally {
    if (browser) {
      await browser.close();
    }
    viteProc.kill();
  }
}

main().catch((err) => {
  console.error('[STAGE 2 VERIFICATION FAILED]', err);
  process.exit(1);
});
