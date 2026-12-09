import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(DOCS_DIR, '..');
const EXTENSION_DIST = path.join(REPO_ROOT, 'extension', 'dist');
const SCREENSHOTS_DIR = path.join(DOCS_DIR, 'assets', 'screenshots');
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const MOCK_CLAUDE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>devorbit - Claude</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: #faf9f5;
        color: #1c1917;
        display: flex;
        min-height: 100vh;
      }
      [aria-label="Sidebar"] {
        width: 260px;
        background: #f3f1ea;
        border-right: 1px solid #e5e2d9;
        padding: 18px 14px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        flex-shrink: 0;
      }
      .brand { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
      .nav-list { display: flex; flex-direction: column; gap: 6px; }
      .nav-item {
        display: block;
        padding: 8px 10px;
        border-radius: 8px;
        color: #44403c;
        text-decoration: none;
        font-size: 13px;
      }
      .nav-item.active { background: #e7e4da; font-weight: 600; color: #1c1917; }
      .section-label { font-size: 11px; color: #78716c; text-transform: uppercase; margin-top: 8px; }
      main {
        flex: 1;
        padding: 40px 64px;
        max-width: 920px;
      }
      .crumb { font-size: 12px; color: #78716c; margin-bottom: 10px; }
      h1 { font-size: 28px; font-weight: 600; margin-bottom: 24px; }
      .prompt-box {
        background: #ffffff;
        border: 1px solid #e5e2d9;
        border-radius: 16px;
        padding: 18px 20px;
        color: #78716c;
        font-size: 15px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.03);
        margin-bottom: 28px;
      }
      .recents-title { font-size: 13px; font-weight: 600; color: #57534e; margin-bottom: 12px; }
      .chat-card {
        background: #ffffff;
        border: 1px solid #e5e2d9;
        border-radius: 12px;
        padding: 14px 16px;
        margin-bottom: 10px;
        display: flex;
        justify-content: space-between;
        font-size: 14px;
      }
      .chat-meta { font-size: 12px; color: #78716c; }
    </style>
  </head>
  <body>
    <aside aria-label="Sidebar">
      <div class="brand">Claude</div>
      <nav class="nav-list">
        <a class="nav-item" href="/new">+ New chat</a>
        <a class="nav-item" href="/projects">Projects</a>
        <a class="nav-item" href="/artifacts">Artifacts</a>
      </nav>
      <div class="section-label">Pinned Projects</div>
      <nav class="nav-list">
        <a class="nav-item active" href="/project/01a0af17-b929-753f-a837-7112e5e1bac1">devorbit</a>
        <a class="nav-item" href="/project/01a08f11-0101-70f6-b201-42c9d6aaa0fc">R&amp;D project</a>
      </nav>
    </aside>
    <main>
      <div class="crumb">Projects / devorbit</div>
      <h1>devorbit</h1>
      <div class="prompt-box">How can I help you today?</div>
      <div class="recents-title">Recent project conversations</div>
      <div class="chat-card">
        <span>Zero-downtime PostgreSQL migration plan</span>
        <span class="chat-meta">Updated 2h ago</span>
      </div>
      <div class="chat-card">
        <span>CI pipeline caching &amp; Docker layer optimization</span>
        <span class="chat-meta">Updated 1d ago</span>
      </div>
    </main>
  </body>
</html>`;

async function waitForExtensionId(context) {
  let [sw] = context.serviceWorkers();
  if (!sw) {
    sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  }
  const url = sw.url();
  const match = /^chrome-extension:\/\/([^/]+)/.exec(url);
  if (!match?.[1]) {
    throw new Error(`Could not extract extension ID from ${url}`);
  }
  return match[1];
}

async function signIn(page, email, password) {
  await page.fill('#cw-login-email', email);
  await page.fill('#cw-login-password', password);
  await page.click('button[type="submit"]');
  await page.waitForSelector('button[aria-label="Sign out"]', { timeout: 10000 });
}

async function main() {
  await fs.mkdir(SCREENSHOTS_DIR, { recursive: true });
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cw-docs-chrome-'));

  const context = await chromium.launchPersistentContext(userDataDir, {
    executablePath: EDGE_PATH,
    headless: false,
    deviceScaleFactor: 2,
    args: [
      `--disable-extensions-except=${EXTENSION_DIST}`,
      `--load-extension=${EXTENSION_DIST}`,
      '--no-first-run',
      '--no-default-browser-check',
    ],
  });

  try {
    const extId = await waitForExtensionId(context);
    const popupUrl = `chrome-extension://${extId}/popup.html`;
    const sidepanelUrl = `chrome-extension://${extId}/sidepanel.html`;

    // 1. Popup: Login Form & Error State
    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 380, height: 520 });
    await popupPage.goto(popupUrl, { waitUntil: 'networkidle' });
    await popupPage.waitForSelector('#cw-login-email');
    await popupPage.click('text=Configure server URL');
    await popupPage.waitForTimeout(150);
    await popupPage.locator('body > div > div').screenshot({
      path: path.join(SCREENSHOTS_DIR, '01-popup-login.png'),
    });

    // Trigger real invalid-credentials error from backend
    await popupPage.fill('#cw-login-email', 'admin@company.com');
    await popupPage.fill('#cw-login-password', 'WrongPass123!');
    await popupPage.click('button[type="submit"]');
    await popupPage.waitForSelector('[role="alert"]', { timeout: 10000 });
    await popupPage.locator('body > div > div').screenshot({
      path: path.join(SCREENSHOTS_DIR, '02-popup-login-error.png'),
    });

    // 2. Popup: Authenticated Admin (Light + Dark)
    await signIn(popupPage, 'admin@company.com', 'Admin1234!');
    await popupPage.waitForTimeout(400);
    await popupPage.locator('body > div > div').screenshot({
      path: path.join(SCREENSHOTS_DIR, '03-popup-admin.png'),
    });

    await popupPage.click('button[aria-label="Toggle theme"]');
    await popupPage.waitForTimeout(200);
    await popupPage.locator('body > div > div').screenshot({
      path: path.join(SCREENSHOTS_DIR, '04-popup-dark.png'),
    });
    // Reset to light mode
    await popupPage.click('button[aria-label="Toggle theme"]');
    await popupPage.waitForTimeout(200);

    // 3. Side Panel: Admin View (with Admin Controls)
    const sidePanelPage = await context.newPage();
    await sidePanelPage.setViewportSize({ width: 420, height: 920 });
    await sidePanelPage.goto(sidepanelUrl, { waitUntil: 'networkidle' });
    await sidePanelPage.waitForSelector('text=Admin Controls', { timeout: 10000 });
    await sidePanelPage.waitForTimeout(400);
    await sidePanelPage.screenshot({
      path: path.join(SCREENSHOTS_DIR, '05-sidepanel-admin.png'),
      fullPage: true,
    });

    // 4. Floating Overlay on claude.ai (Admin View)
    await context.route('https://claude.ai/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: MOCK_CLAUDE_HTML,
      });
    });

    const claudePage = await context.newPage();
    await claudePage.setViewportSize({ width: 1280, height: 760 });
    await claudePage.goto(
      'https://claude.ai/project/01a0af17-b929-753f-a837-7112e5e1bac1',
      { waitUntil: 'networkidle' },
    );
    await claudePage.waitForSelector('#claude-workspace-manager-root', {
      state: 'attached',
      timeout: 10000,
    });
    await claudePage.waitForTimeout(500);

    // Collapsed pill state
    await claudePage.screenshot({
      path: path.join(SCREENSHOTS_DIR, '06-overlay-collapsed.png'),
    });

    // Expand overlay (Admin view)
    await claudePage.evaluate(() => {
      const root = document.getElementById('claude-workspace-manager-root')?.shadowRoot;
      const btn = root?.querySelector('button[aria-label="Open Claude Workspace Manager"]');
      if (btn instanceof HTMLElement) btn.click();
    });
    await claudePage.waitForTimeout(400);
    await claudePage.screenshot({
      path: path.join(SCREENSHOTS_DIR, '07-overlay-admin-expanded.png'),
    });

    // 5. Switch to Employee (devops@company.com) -> Side Panel + Overlay Focus Mode
    await sidePanelPage.click('button[aria-label="Sign out"]');
    await sidePanelPage.waitForSelector('#cw-login-email', { timeout: 10000 });
    await signIn(sidePanelPage, 'devops@company.com', 'Devops1234!');
    await sidePanelPage.waitForSelector('text=Focus Mode Active', { timeout: 10000 });
    await sidePanelPage.waitForTimeout(500);
    await sidePanelPage.screenshot({
      path: path.join(SCREENSHOTS_DIR, '08-sidepanel-employee.png'),
    });

    // Reload claude.ai tab as devops@company.com -> Focus Mode hides Claude sidebar
    await claudePage.reload({ waitUntil: 'networkidle' });
    await claudePage.waitForSelector('#claude-workspace-manager-root', {
      state: 'attached',
      timeout: 10000,
    });
    await claudePage.waitForTimeout(600);
    await claudePage.screenshot({
      path: path.join(SCREENSHOTS_DIR, '09-overlay-employee-focus.png'),
    });

    // 6. Route Restricted screen when Employee navigates to /projects
    await claudePage.route('https://claude.ai/project/01a0af17-b929-753f-a837-7112e5e1bac1', async (route) => {
      await route.fulfill({ status: 204, body: '' });
    });
    await claudePage.goto('https://claude.ai/projects', { waitUntil: 'domcontentloaded' });
    await claudePage.waitForFunction(
      () =>
        document
          .getElementById('claude-workspace-manager-root')
          ?.shadowRoot?.textContent?.includes('Route Restricted') ?? false,
      { timeout: 10000 },
    );
    await claudePage.waitForTimeout(300);
    await claudePage.screenshot({
      path: path.join(SCREENSHOTS_DIR, '10-route-restricted.png'),
    });

    console.log('Captured screenshots successfully to', SCREENSHOTS_DIR);
  } finally {
    await context.close();
    await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
