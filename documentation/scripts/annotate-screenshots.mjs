import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(DOCS_DIR, 'assets', 'screenshots');
const OUT_DIR = path.join(DOCS_DIR, 'assets', 'annotated');
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const ANNOTATIONS = {
  '01-popup-login.png': [
    { n: 1, x: 77, y: 4, w: 9, h: 8, badgePos: 'tl' },
    { n: 2, x: 7, y: 35, w: 76, h: 28, badgePos: 'tl' },
    { n: 3, x: 7, y: 66, w: 76, h: 15, badgePos: 'tl' },
    { n: 4, x: 7, y: 82, w: 76, h: 10, badgePos: 'tl' },
  ],
  '03-popup-admin.png': [
    { n: 1, x: 3, y: 15, w: 84, h: 16, badgePos: 'tl' },
    { n: 2, x: 3, y: 33, w: 84, h: 29, badgePos: 'tl' },
    { n: 3, x: 3, y: 64, w: 84, h: 14, badgePos: 'tl' },
    { n: 4, x: 3, y: 80, w: 84, h: 18, badgePos: 'tl' },
  ],
  '05-sidepanel-admin.png': [
    { n: 1, x: 2, y: 1, w: 96, h: 7, badgePos: 'tl' },
    { n: 2, x: 3, y: 8.5, w: 94, h: 5, badgePos: 'tl' },
    { n: 3, x: 3, y: 14.5, w: 94, h: 37, badgePos: 'tl' },
    { n: 4, x: 3, y: 58.5, w: 94, h: 25, badgePos: 'tl' },
    { n: 5, x: 5, y: 84, w: 90, h: 13, badgePos: 'tl' },
  ],
  '07-overlay-admin-expanded.png': [
    { n: 1, x: 0.5, y: 1, w: 19, h: 40, badgePos: 'tr' },
    { n: 2, x: 73.5, y: 9.5, w: 25, h: 7, badgePos: 'tl' },
    { n: 3, x: 73.5, y: 17, w: 25, h: 35, badgePos: 'tl' },
    { n: 4, x: 73.5, y: 52, w: 25, h: 15, badgePos: 'tl' },
  ],
  '08-sidepanel-employee.png': [
    { n: 1, x: 2, y: 1, w: 96, h: 8, badgePos: 'tl' },
    { n: 2, x: 3, y: 9, w: 85, h: 5, badgePos: 'tl' },
    { n: 3, x: 3, y: 15, w: 94, h: 16, badgePos: 'tl' },
    { n: 4, x: 3, y: 31, w: 94, h: 5, badgePos: 'tl' },
  ],
  '09-overlay-employee-focus.png': [
    { n: 1, x: 3, y: 4, w: 64, h: 44, badgePos: 'tl' },
    { n: 2, x: 73.5, y: 9.5, w: 25.5, h: 47, badgePos: 'tl' },
  ],
  '10-route-restricted.png': [
    { n: 1, x: 34.5, y: 34, w: 31, h: 18, badgePos: 'tl' },
    { n: 2, x: 36, y: 52, w: 28, h: 12, badgePos: 'tl' },
  ],
};

function buildAnnotationHtml(dataUri, boxes) {
  const overlays = boxes
    .map((b) => {
      const badgeLeft = b.badgePos === 'tr' ? `calc(${b.x + b.w}% - 12px)` : `calc(${b.x}% - 10px)`;
      const badgeTop = `calc(${b.y}% - 10px)`;
      return `
        <div class="box" style="left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%;"></div>
        <div class="badge" style="left:${badgeLeft};top:${badgeTop};">${b.n}</div>
      `;
    })
    .join('');

  return `<!doctype html>
<html>
  <head>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { background: transparent; display: inline-block; }
      .wrap { position: relative; display: inline-block; line-height: 0; }
      img { display: block; max-width: none; }
      .box {
        position: absolute;
        border: 2.5px solid #e67e22;
        background: rgba(230, 126, 34, 0.06);
        border-radius: 8px;
        pointer-events: none;
      }
      .badge {
        position: absolute;
        width: 24px;
        height: 24px;
        border-radius: 9999px;
        background: #e67e22;
        color: #ffffff;
        font-family: "Segoe UI", Arial, sans-serif;
        font-size: 13px;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid #ffffff;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
        line-height: 1;
      }
    </style>
  </head>
  <body>
    <div class="wrap">
      <img id="target" src="${dataUri}" />
      ${overlays}
    </div>
  </body>
</html>`;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: true,
  });

  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    const files = await fs.readdir(SRC_DIR);

    for (const file of files) {
      if (!file.endsWith('.png')) continue;
      const srcPath = path.join(SRC_DIR, file);
      const outPath = path.join(OUT_DIR, file);
      const boxes = ANNOTATIONS[file];

      if (!boxes) {
        await fs.copyFile(srcPath, outPath);
        continue;
      }

      const buf = await fs.readFile(srcPath);
      const dataUri = `data:image/png;base64,${buf.toString('base64')}`;
      await page.setContent(buildAnnotationHtml(dataUri, boxes), {
        waitUntil: 'load',
      });
      const dims = await page.evaluate(() => {
        const img = document.getElementById('target');
        return { w: img.naturalWidth / 2, h: img.naturalHeight / 2 };
      });
      await page.setViewportSize({
        width: Math.max(400, Math.ceil(dims.w + 40)),
        height: Math.max(300, Math.ceil(dims.h + 40)),
      });
      await page.evaluate(
        ({ w, h }) => {
          const img = document.getElementById('target');
          img.style.width = `${w}px`;
          img.style.height = `${h}px`;
        },
        dims,
      );
      await page.locator('.wrap').screenshot({ path: outPath });
    }

    console.log('Annotated screenshots saved to', OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
