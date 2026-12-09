import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(DOCS_DIR, '..');
const HTML_PATH = path.join(DOCS_DIR, 'src', 'guide.html');
const CSS_PATH = path.join(DOCS_DIR, 'templates', 'guide.css');
const PDF_OUT = path.join(REPO_ROOT, 'PROJECT-Help-Guide.pdf');
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

async function inlineAssets(html, css) {
  let out = html.replace(
    /<link\s+rel="stylesheet"\s+href="\.\.\/templates\/guide\.css"\s*\/?>/i,
    `<style>${css}</style>`,
  );

  const imgRegex = /src="\.\.\/assets\/annotated\/([^"]+\.png)"/g;
  const matches = [...out.matchAll(imgRegex)];
  for (const m of matches) {
    const fileName = m[1];
    if (!fileName) continue;
    const imgPath = path.join(DOCS_DIR, 'assets', 'annotated', fileName);
    const buf = await fs.readFile(imgPath);
    const dataUri = `data:image/png;base64,${buf.toString('base64')}`;
    out = out.replace(m[0], `src="${dataUri}"`);
  }

  return out;
}

async function main() {
  const [rawHtml, rawCss] = await Promise.all([
    fs.readFile(HTML_PATH, 'utf8'),
    fs.readFile(CSS_PATH, 'utf8'),
  ]);
  const fullHtml = await inlineAssets(rawHtml, rawCss);

  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: true,
  });

  try {
    const page = await browser.newPage();
    await page.setContent(fullHtml, { waitUntil: 'load' });

    await page.pdf({
      path: PDF_OUT,
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      margin: {
        top: '20mm',
        bottom: '18mm',
        left: '16mm',
        right: '16mm',
      },
      headerTemplate: `
        <div style="width:100%;font-family:'Segoe UI',Arial,sans-serif;font-size:8px;color:#64748b;padding:0 16mm;">
          Claude Workspace Manager 0.1.0 &middot; Help
        </div>
      `,
      footerTemplate: `
        <div style="width:100%;font-family:'Segoe UI',Arial,sans-serif;font-size:8px;color:#64748b;padding:0 16mm;text-align:right;">
          Page <span class="pageNumber"></span> of <span class="totalPages"></span>
        </div>
      `,
    });

    console.log('Generated PDF:', PDF_OUT);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
