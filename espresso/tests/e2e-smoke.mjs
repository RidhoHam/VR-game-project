import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
};

function startStaticServer(rootDir) {
  const server = http.createServer((req, res) => {
    const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const safeRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
    const fullPath = path.resolve(rootDir, safeRel);
    if (!fullPath.startsWith(rootDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try {
    return require('playwright');
  } catch {
    const globalCliPw = path.join(
      process.env.APPDATA || '',
      'npm',
      'node_modules',
      '@playwright',
      'cli',
      'node_modules',
      'playwright'
    );
    if (fs.existsSync(globalCliPw)) {
      return require(globalCliPw);
    }
    throw new Error('Playwright not found locally or in global @playwright/cli');
  }
}

function resolveBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

async function runSmoke() {
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'dist/index.html missing — run `bun run build` first');
  const { chromium } = loadPlaywright();
  const executablePath = resolveBrowserExecutable();
  const { server, url } = await startStaticServer(distDir);

  const launchOpts = {
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  };
  if (executablePath) launchOpts.executablePath = executablePath;

  const browser = await chromium.launch(launchOpts);

  try {
    // 1. Desktop E2E flow: Landing -> Start Shift -> Ticket Collapse -> Station Hotkeys -> HUD toggle
    const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await deskCtx.newPage();
    const errors = [];
    const badResponses = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`);
    });

    await page.goto(url, { waitUntil: 'domcontentloaded' });
    try {
      await page.waitForSelector('#boot.ok', { state: 'attached', timeout: 30000 });
    } catch {
      const bootState = await page.evaluate(() => ({
        title: document.getElementById('boot-title')?.textContent,
        detail: document.getElementById('boot-detail')?.textContent,
        bootClass: document.getElementById('boot')?.className,
      }));
      throw new Error(`Boot did not finish: ${JSON.stringify(bootState)} | errors: ${errors.join('; ')}`);
    }
    await page.waitForSelector('#start-showcase');

    await page.click('#start-showcase');
    await page.waitForSelector('#start-screen.hidden', { state: 'hidden' });
    await page.waitForTimeout(600);

    // Collapse / expand ticket panel
    const beforeCollapsed = await page.$eval('#ticket-panel', (el) => el.classList.contains('collapsed'));
    assert.equal(beforeCollapsed, false);
    await page.click('#ticket-toggle');
    const afterCollapsed = await page.$eval('#ticket-panel', (el) => el.classList.contains('collapsed'));
    assert.equal(afterCollapsed, true);
    await page.click('#ticket-toggle');

    // Toggle bottom HUD visible via KeyH & verify Station 1-4 hotkeys
    await page.keyboard.press('KeyH');
    await page.waitForSelector('#bottom-hud:not(.hidden)');
    for (const [key, hsIdx] of [['Digit1', '0'], ['Digit2', '1'], ['Digit3', '2'], ['Digit4', '3']]) {
      await page.keyboard.press(key);
      await page.waitForSelector(`#slot-strip .slot-box.active[data-hs="${hsIdx}"]`, { timeout: 5000 });
    }

    // Open & close Settings modal + switch Showcase <-> Free Play mode button
    await page.click('#btn-settings');
    await page.waitForSelector('#settings-screen:not(.hidden)');
    await page.click('#settings-close');
    await page.waitForSelector('#settings-screen.hidden', { state: 'hidden' });
    await page.click('#btn-mode');
    await page.waitForTimeout(200);

    // Verify A-Frame scene host, SHINECON player entity, Trash Bin, and Step Beacon metadata
    const aframeCheck = await page.evaluate(() => {
      const scene = document.getElementById('barista-scene');
      const player = document.getElementById('player');
      const trash = document.getElementById('barista-trash-bin');
      const beacon = document.getElementById('barista-step-beacon');
      const st = window.__baristaDebug?.getState?.();
      const interactives = window.__baristaDebug?.listInteractives?.() || [];
      return {
        hasScene: scene?.tagName === 'A-SCENE',
        hasPlayer: !!player?.hasAttribute?.('shinecon-controller'),
        hasTrashEntity: !!trash?.hasAttribute?.('barista-trash-bin'),
        hasBeaconEntity: !!beacon?.hasAttribute?.('barista-step-beacon'),
        hasTrashInteractive: interactives.some((i) => i.kind === 'trash_bin'),
        aframeActive: !!st?.aframeActive,
        guideStepBadge: st?.guideStepBadge,
        guideTotalSteps: st?.guideTotalSteps,
      };
    });
    assert.equal(aframeCheck.hasScene, true, 'Missing <a-scene id="barista-scene">');
    assert.equal(aframeCheck.hasPlayer, true, 'Missing A-Frame shinecon-controller on #player');
    assert.equal(aframeCheck.hasTrashEntity, true, 'Missing A-Frame barista-trash-bin entity');
    assert.equal(aframeCheck.hasBeaconEntity, true, 'Missing A-Frame barista-step-beacon entity');
    assert.equal(aframeCheck.hasTrashInteractive, true, 'Trash bin not registered in world.interactives');
    assert.equal(aframeCheck.aframeActive, true, 'A-Frame scene did not report loaded');
    assert.ok(aframeCheck.guideStepBadge, 'Missing guideStepBadge from RecipeOrderSystem');
    assert.ok(aframeCheck.guideTotalSteps >= 1, 'Invalid guideTotalSteps');

    assert.deepEqual(badResponses, [], `HTTP >=400 errors: ${badResponses.join('; ')}`);
    assert.deepEqual(errors, [], `Runtime/console errors: ${errors.join('; ')}`);
    await deskCtx.close();

    // 2. Mobile 390x844 layout & HUD overlap check
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    const mobErrors = [];
    const mobBadResponses = [];
    mobPage.on('pageerror', (err) => mobErrors.push(`pageerror: ${err.message}`));
    mobPage.on('response', (res) => {
      if (res.status() >= 400) mobBadResponses.push(`${res.status()} ${res.url()}`);
    });
    await mobPage.goto(url, { waitUntil: 'domcontentloaded' });
    await mobPage.waitForSelector('#boot.ok', { state: 'attached', timeout: 30000 });
    await mobPage.waitForSelector('#start-sandbox');
    await mobPage.click('#start-sandbox');
    await mobPage.waitForSelector('#start-screen.hidden', { state: 'hidden' });
    await mobPage.waitForTimeout(500);

    const overlap = await mobPage.evaluate(() => {
      const t = document.getElementById('ticket-panel')?.getBoundingClientRect();
      const s = document.getElementById('shift-panel')?.getBoundingClientRect();
      if (!t || !s) return { missing: true };
      const topOverlap = t.bottom > s.top && t.top < s.bottom && t.right > s.left && t.left < s.right;
      const ticketOffscreen = t.bottom > window.innerHeight || t.right > window.innerWidth;
      return { missing: false, topOverlap, ticketOffscreen };
    });
    assert.equal(overlap.missing, false);
    assert.equal(overlap.topOverlap, false, 'Mobile ticket-panel overlaps shift-panel');
    assert.equal(overlap.ticketOffscreen, false, 'Mobile ticket-panel overflows viewport');
    assert.deepEqual(mobBadResponses, [], `Mobile HTTP >=400 errors: ${mobBadResponses.join('; ')}`);
    assert.deepEqual(mobErrors, [], `Mobile pageerrors: ${mobErrors.join('; ')}`);
    await mobCtx.close();

    console.log('E2E smoke passed: Desktop (1280x800) + Mobile (390x844), 0 console/404 errors.');
  } finally {
    await browser.close();
    server.close();
  }
}

runSmoke().catch((err) => {
  console.error(err);
  process.exit(1);
});
