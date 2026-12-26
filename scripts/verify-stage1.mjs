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

const PORT = 5179;
const BASE_URL = `http://127.0.0.1:${PORT}/?studio=1`;

const EXPECTED_FIGHTERS = [
  { id: 'doom', name: 'Doctor Doom', team: 'marvel' },
  { id: 'sentry', name: 'Sentry', team: 'marvel' },
  { id: 'cyclops', name: 'Cyclops', team: 'marvel' },
  { id: 'torch', name: 'Human Torch', team: 'marvel' },
  { id: 'magneto', name: 'Magneto', team: 'marvel' },
  { id: 'superman', name: 'Superman', team: 'dc' },
  { id: 'batman', name: 'Batman', team: 'dc' },
  { id: 'supergirl', name: 'Supergirl', team: 'dc' },
  { id: 'green-lantern', name: 'Green Lantern', team: 'dc' },
  { id: 'flash', name: 'The Flash', team: 'dc' },
  { id: 'nightcrawler', name: 'Nightcrawler', team: 'marvel' },
  { id: 'hulk', name: 'Hulk', team: 'marvel' },
  { id: 'vision', name: 'Vision', team: 'marvel' },
  { id: 'wolverine', name: 'Wolverine', team: 'marvel' },
  { id: 'spider-man', name: 'Spider-Man', team: 'marvel' },
  { id: 'doomsday', name: 'Doomsday', team: 'dc' },
  { id: 'bane', name: 'Bane', team: 'dc' },
  { id: 'martian-manhunter', name: 'Martian Manhunter', team: 'dc' },
  { id: 'aquaman', name: 'Aquaman', team: 'dc' },
  { id: 'wonder-woman', name: 'Wonder Woman', team: 'dc' },
  { id: 'namor', name: 'Namor', team: 'marvel' },
  { id: 'storm', name: 'Storm', team: 'marvel' },
  { id: 'thor', name: 'Thor', team: 'marvel' },
  { id: 'scarlet-witch', name: 'Scarlet Witch', team: 'marvel' },
  { id: 'iron-man', name: 'Iron Man', team: 'marvel' },
  { id: 'venom', name: 'Venom', team: 'marvel' },
  { id: 'deathstroke', name: 'Deathstroke', team: 'dc' },
  { id: 'nightwing', name: 'Nightwing', team: 'dc' },
  { id: 'zatanna', name: 'Zatanna', team: 'dc' },
  { id: 'shazam', name: 'Shazam', team: 'dc' },
  { id: 'black-adam', name: 'Black Adam', team: 'dc' },
  { id: 'sinestro', name: 'Sinestro', team: 'dc' },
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

function computeIoU(gridA, gridB) {
  let intersection = 0;
  let union = 0;
  for (let i = 0; i < gridA.length; i += 1) {
    const a = gridA[i];
    const b = gridB[i];
    if (a && b) intersection += 1;
    if (a || b) union += 1;
  }
  return union === 0 ? 0 : intersection / union;
}

async function main() {
  const { chromium } = await import('playwright-core');
  const executablePath = findLocalBrowserExecutable();
  await fs.mkdir(screenshotDir, { recursive: true });

  const feedbackPath = path.resolve(projectRoot, 'docs', 'STAGE1_FEEDBACK.md');
  const originalFeedback = await fs.readFile(feedbackPath, 'utf8');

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

  let viteLogs = '';
  viteProc.stdout.on('data', (chunk) => {
    viteLogs += chunk.toString();
  });
  viteProc.stderr.on('data', (chunk) => {
    viteLogs += chunk.toString();
  });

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

    // 1. DESKTOP WIDESCREEN PASS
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
    await page.click('[data-testid="studio-tab-stage1"]');
    await page.waitForSelector('[data-testid="stage-canvas"]');

    // Verify all 8 fighters render cleanly in full color cel-ink mode
    for (const expected of EXPECTED_FIGHTERS) {
      await page.click(`[data-testid="roster-card-${expected.id}"]`);
      await page.waitForTimeout(90);

      const displayedName = await page.textContent('[data-testid="fighter-name"]');
      if (displayedName?.trim() !== expected.name) {
        throw new Error(
          `Expected fighter headline "${expected.name}", got "${displayedName}"`,
        );
      }

      const swatchCount = await page
        .locator('[data-testid^="swatch-"]')
        .count();
      if (swatchCount !== 4) {
        throw new Error(
          `${expected.name}: expected 4 palette swatches, found ${swatchCount}`,
        );
      }

      const statCount = await page.locator('[data-testid^="stat-"]').count();
      if (statCount !== 5) {
        throw new Error(
          `${expected.name}: expected 5 stat bars, found ${statCount}`,
        );
      }

      const normalMoves = await page
        .locator('[data-testid="move-card-normal"]')
        .count();
      const specialMoves = await page
        .locator('[data-testid="move-card-special"]')
        .count();
      const superMoves = await page
        .locator('[data-testid="move-card-super"]')
        .count();
      if (normalMoves < 4 || specialMoves !== 3 || superMoves !== 1) {
        throw new Error(
          `${expected.name}: unexpected moveset counts (normals=${normalMoves}, specials=${specialMoves}, super=${superMoves})`,
        );
      }

      // Inspect stage canvas & portrait canvas pixel variety
      const canvasStats = await page.evaluate(() => {
        const stage = document.querySelector('[data-testid="stage-canvas"]');
        const portrait = document.querySelector(
          '[data-testid="inspector-portrait"]',
        );
        if (
          !(stage instanceof HTMLCanvasElement) ||
          !(portrait instanceof HTMLCanvasElement)
        ) {
          return { ok: false, reason: 'Missing canvas element' };
        }
        const sctx = stage.getContext('2d');
        const pctx = portrait.getContext('2d');
        if (!sctx || !pctx) {
          return { ok: false, reason: 'Missing 2D context' };
        }

        // Sample central character box on stage canvas
        const sx = Math.floor(stage.width * 0.28);
        const sy = Math.floor(stage.height * 0.14);
        const sw = Math.floor(stage.width * 0.48);
        const sh = Math.floor(stage.height * 0.74);
        const sData = sctx.getImageData(sx, sy, sw, sh).data;

        let inkPixels = 0;
        const colorBuckets = new Set();
        for (let i = 0; i < sData.length; i += 16) {
          const r = sData[i];
          const g = sData[i + 1];
          const b = sData[i + 2];
          if (r < 22 && g < 24 && b < 32) inkPixels += 1;
          colorBuckets.add(`${r >> 4}-${g >> 4}-${b >> 4}`);
        }

        const pData = pctx.getImageData(
          0,
          0,
          portrait.width,
          portrait.height,
        ).data;
        const portraitBuckets = new Set();
        for (let i = 0; i < pData.length; i += 24) {
          portraitBuckets.add(
            `${pData[i] >> 4}-${pData[i + 1] >> 4}-${pData[i + 2] >> 4}`,
          );
        }

        return {
          ok: true,
          inkPixels,
          stageColors: colorBuckets.size,
          portraitColors: portraitBuckets.size,
        };
      });

      if (
        !canvasStats.ok ||
        canvasStats.inkPixels < 150 ||
        canvasStats.stageColors < 10 ||
        canvasStats.portraitColors < 8
      ) {
        throw new Error(
          `${expected.name}: failed canvas paint audit: ${JSON.stringify(canvasStats)}`,
        );
      }
    }
    console.log(
      '[OK] All 32 fighters rendered cleanly with full movesets, 4-swatch palettes, portraits & cel-ink layers',
    );

    // Capture Wave 1, Wave 2 & ALL 12 Wave 3 inspector screenshots for visual audit
    for (const shotId of [
      'namor',
      'storm',
      'thor',
      'scarlet-witch',
      'iron-man',
      'venom',
      'deathstroke',
      'nightwing',
      'zatanna',
      'shazam',
      'black-adam',
      'sinestro',
    ]) {
      await page.click(`[data-testid="roster-card-${shotId}"]`);
      await page.waitForTimeout(130);
      await page.screenshot({
        path: path.join(screenshotDir, `stage1-${shotId}-inspector.png`),
        fullPage: false,
      });
    }

    // Verify Sentry Low-HP Crisis Void Flicker visual shift & capture screenshot
    await page.click('[data-testid="roster-card-sentry"]');
    await page.click('[data-testid="lighting-low-hp-crisis"]');
    await page.waitForTimeout(140);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage1-sentry-void-crisis.png'),
      fullPage: false,
    });
    await page.click('[data-testid="lighting-arcade-neutral"]');

    // 2. MATHEMATICAL SILHOUETTE DISTINCTIVENESS AUDIT
    await page.click('[data-testid="toggle-silhouette"]');
    await page.waitForTimeout(100);

    const silhouetteGrids = {};
    for (const expected of EXPECTED_FIGHTERS) {
      await page.click(`[data-testid="roster-card-${expected.id}"]`);
      await page.waitForTimeout(80);

      const silSample = await page.evaluate(() => {
        const stage = document.querySelector('[data-testid="stage-canvas"]');
        if (!(stage instanceof HTMLCanvasElement)) return null;
        const ctx = stage.getContext('2d');
        if (!ctx) return null;

        const rx = Math.floor(stage.width * 0.24);
        const ry = Math.floor(stage.height * 0.12);
        const rw = Math.floor(stage.width * 0.54);
        const rh = Math.floor(stage.height * 0.74);
        const img = ctx.getImageData(rx, ry, rw, rh).data;

        const gridN = 84;
        const grid = new Array(gridN * gridN).fill(0);
        let occupied = 0;

        for (let gy = 0; gy < gridN; gy += 1) {
          for (let gx = 0; gx < gridN; gx += 1) {
            const px = Math.floor(((gx + 0.5) / gridN) * rw);
            const py = Math.floor(((gy + 0.5) / gridN) * rh);
            const idx = (py * rw + px) * 4;
            const r = img[idx];
            const g = img[idx + 1];
            const b = img[idx + 2];
            // Solid comic ink silhouette pixel against light drafting board
            if (r < 45 && g < 45 && b < 55) {
              grid[gy * gridN + gx] = 1;
              occupied += 1;
            }
          }
        }
        return {
          grid,
          coverage: occupied / (gridN * gridN),
        };
      });

      if (
        !silSample ||
        silSample.coverage < 0.045 ||
        silSample.coverage > 0.58
      ) {
        throw new Error(
          `${expected.name}: abnormal silhouette coverage ${silSample?.coverage}`,
        );
      }
      silhouetteGrids[expected.id] = silSample.grid;
    }

    let maxIoU = 0;
    let maxPair = '';
    for (let i = 0; i < EXPECTED_FIGHTERS.length; i += 1) {
      for (let j = i + 1; j < EXPECTED_FIGHTERS.length; j += 1) {
        const a = EXPECTED_FIGHTERS[i];
        const b = EXPECTED_FIGHTERS[j];
        const iou = computeIoU(silhouetteGrids[a.id], silhouetteGrids[b.id]);
        if (iou > maxIoU) {
          maxIoU = iou;
          maxPair = `${a.name} vs ${b.name}`;
        }
        if (iou >= 0.8) {
          throw new Error(
            `Silhouette collision: ${a.name} and ${b.name} are too similar (IoU=${iou.toFixed(3)})`,
          );
        }
      }
    }
    console.log(
      `[OK] Silhouette distinctiveness audit passed across all ${(EXPECTED_FIGHTERS.length * (EXPECTED_FIGHTERS.length - 1)) / 2} fighter pairs (Max IoU = ${maxIoU.toFixed(3)} on ${maxPair})`,
    );

    // Capture Silhouette Check screenshot on Human Torch or Sinestro
    await page.click('[data-testid="roster-card-torch"]');
    await page.waitForTimeout(100);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage1-torch-silhouette.png'),
      fullPage: false,
    });

    // Turn Silhouette Mode back off
    await page.click('[data-testid="toggle-silhouette"]');

    // 3. TEAM FILTERS & HEAD-TO-HEAD COMPARISON MAT
    await page.click('[data-testid="mode-marvel"]');
    const marvelCount = await page
      .locator('[data-testid^="roster-card-"]')
      .count();
    if (marvelCount !== 16) {
      throw new Error(`Team Marvel filter expected 16 fighters, got ${marvelCount}`);
    }

    await page.click('[data-testid="mode-dc"]');
    const dcCount = await page.locator('[data-testid^="roster-card-"]').count();
    if (dcCount !== 16) {
      throw new Error(`Team DC filter expected 16 fighters, got ${dcCount}`);
    }

    await page.click('[data-testid="mode-compare"]');
    await page.waitForSelector('[data-testid="compare-canvas"]');
    await page.waitForTimeout(140);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage1-head-to-head-doom-batman.png'),
      fullPage: false,
    });

    // Capture Head-to-Head Silhouette Contrast screenshot (Supergirl vs Sentry height + shape check!)
    await page.selectOption('[data-testid="compare-p1-select"]', 'sentry');
    await page.selectOption('[data-testid="compare-p2-select"]', 'supergirl');
    await page.click('[data-testid="toggle-silhouette"]');
    await page.waitForTimeout(140);
    await page.screenshot({
      path: path.join(screenshotDir, 'stage1-head-to-head-silhouette.png'),
      fullPage: false,
    });
    await page.click('[data-testid="toggle-silhouette"]');

    // 4. LOCALSTORAGE PERSISTENCE & DIRECT docs/STAGE1_FEEDBACK.md EXPORT
    await page.click('[data-testid="mode-all"]');
    await page.click('[data-testid="roster-card-doom"]');
    await page.click('[data-testid="approve-fighter-btn"]');
    await page.fill(
      '[data-testid="design-note-input"]',
      'Automated Stage 1 verification: cloak silhouette and arcane runes read cleanly.',
    );
    await page.reload({ waitUntil: 'networkidle' });
    await page.click('[data-testid="studio-tab-stage1"]');

    const persistedNote = await page.inputValue(
      '[data-testid="design-note-input"]',
    );
    if (!persistedNote.includes('Automated Stage 1 verification')) {
      throw new Error('localStorage failed to persist fighter design note across reload.');
    }

    await page.click('[data-testid="export-feedback-btn"]');
    await page.waitForSelector('[data-testid="export-toast"]');
    const writtenDiskMd = await fs.readFile(feedbackPath, 'utf8');
    if (
      !writtenDiskMd.includes('`APPROVED`') ||
      !writtenDiskMd.includes('Automated Stage 1 verification')
    ) {
      throw new Error(
        'Export button did not write expected content to docs/STAGE1_FEEDBACK.md.',
      );
    }
    console.log('[OK] localStorage persistence & direct docs/STAGE1_FEEDBACK.md disk export verified');

    // 5. 60 FPS CANVAS FRAME PACING & RENDER BUDGET CHECK (DESKTOP)
    await page.bringToFront();
    const desktopFps = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          let maxDelta = 0;
          let drawMsSum = 0;
          let prev = performance.now();
          const start = prev;
          const stage = document.querySelector('[data-testid="stage-canvas"]');
          function step(now) {
            const dt = now - prev;
            prev = now;
            if (frames > 2 && dt > maxDelta) maxDelta = dt;
            if (stage instanceof HTMLElement && stage.dataset.lastDrawMs) {
              drawMsSum += Number(stage.dataset.lastDrawMs);
            }
            frames += 1;
            if (now - start < 1000) {
              requestAnimationFrame(step);
            } else {
              resolve({
                fps: (frames * 1000) / (now - start),
                maxFrameMs: maxDelta,
                avgDrawMs: drawMsSum / Math.max(1, frames),
              });
            }
          }
          requestAnimationFrame(step);
        }),
    );
    console.log(
      `[OK] Desktop 2x-DPR canvas performance: avg Canvas2D draw = ${desktopFps.avgDrawMs.toFixed(2)} ms / 16.67 ms 60-FPS budget (headless scheduler cadence: ${desktopFps.fps.toFixed(1)} Hz)`,
    );
    if (desktopFps.avgDrawMs > 4.0 || desktopFps.fps < 35) {
      throw new Error(
        `Desktop canvas performance outside 60 FPS budget: fps=${desktopFps.fps.toFixed(1)}, avgDrawMs=${desktopFps.avgDrawMs.toFixed(2)}ms`,
      );
    }

    await desktopCtx.close();

    // 6. SURFACE PRO 11 TOUCHSCREEN VIEWPORT & TOUCH INTERACTION PASS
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
    await touchPage.click('[data-testid="studio-tab-stage1"]');
    await touchPage.waitForSelector('[data-testid="roster-card-green-lantern"]');

    // Tap Green Lantern card via touchscreen
    const glCard = touchPage.locator('[data-testid="roster-card-green-lantern"]');
    await glCard.tap();
    await touchPage.waitForTimeout(100);
    const glHeadline = await touchPage.textContent('[data-testid="fighter-name"]');
    if (glHeadline?.trim() !== 'Green Lantern') {
      throw new Error(
        `Surface touchscreen tap did not select Green Lantern (got "${glHeadline}")`,
      );
    }

    // Verify primary arcade navigation buttons meet >= 44px touch target guideline
    const primaryBtnHeight = await touchPage
      .locator('[data-testid="mode-compare"]')
      .evaluate((el) => el.getBoundingClientRect().height);
    if (primaryBtnHeight < 43.5) {
      throw new Error(
        `Primary touch button height too small for Surface Pro touchscreen: ${primaryBtnHeight}px`,
      );
    }

    // Measure 60 FPS & Canvas2D frame draw budget on 2x HiDPI Surface Pro 11 viewport
    const surfacePerf = await touchPage.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          let drawMsSum = 0;
          const start = performance.now();
          const stage = document.querySelector('[data-testid="stage-canvas"]');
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
      `[OK] Surface Pro 11 HiDPI Touch (2x DPR) performance: avg Canvas2D draw = ${surfacePerf.avgDrawMs.toFixed(2)} ms / 16.67 ms 60-FPS budget (headless scheduler cadence: ${surfacePerf.fps.toFixed(1)} Hz)`,
    );
    if (surfacePerf.avgDrawMs > 4.0 || surfacePerf.fps < 35) {
      throw new Error(
        `Surface Pro HiDPI performance outside 60 FPS budget: fps=${surfacePerf.fps.toFixed(1)}, avgDrawMs=${surfacePerf.avgDrawMs.toFixed(2)}ms`,
      );
    }

    await touchPage.screenshot({
      path: path.join(screenshotDir, 'stage1-surface-green-lantern.png'),
      fullPage: false,
    });

    await surfaceCtx.close();

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      throw new Error(
        `Browser errors detected:\n${[...consoleErrors, ...pageErrors].join('\n')}`,
      );
    }
    console.log('[OK] Zero console errors and zero uncaught page errors across all flows!');
  } finally {
    // Restore clean STAGE1_FEEDBACK.md template for user review
    await fs.writeFile(feedbackPath, originalFeedback, 'utf8');
    if (browser) {
      await browser.close();
    }
    viteProc.kill();
  }
}

main().catch((err) => {
  console.error('[STAGE 1 VERIFICATION FAILED]', err);
  process.exit(1);
});
