# Claude Workspace Manager — Documentation Source

This folder contains the editable source files, real application screenshots, annotation scripts, and A4 PDF generator for [PROJECT-Help-Guide.pdf](../PROJECT-Help-Guide.pdf).

## Directory Structure

```text
documentation/
├── package.json                     # Isolated playwright-core dependency for docs only
├── README.md                        # Regeneration instructions
├── assets/
│   ├── screenshots/                 # Raw screenshots captured from the running extension
│   └── annotated/                   # Screenshots with numbered orange callouts
├── scripts/
│   ├── capture-screenshots.mjs      # Launches Edge with extension/dist and captures all states
│   ├── annotate-screenshots.mjs     # Renders numbered orange callout boxes onto screenshots
│   └── build-pdf.mjs                # Prints src/guide.html + templates/guide.css to A4 PDF
├── src/
│   └── guide.html                   # Editable documentation content
└── templates/
    └── guide.css                    # A4 print layout, typography, callouts, and table styles
```

## Prerequisites

1. Build the extension and ensure PostgreSQL + the backend server are running:
   ```bash
   docker compose up -d
   npm --workspace=backend run prisma:seed
   npm run build
   npm run dev:backend
   ```
2. Install documentation dependencies (isolated inside `documentation/`):
   ```bash
   npm --prefix documentation install
   ```

## Regenerating the PDF

Run the full pipeline (capture real screenshots → annotate callouts → generate `PROJECT-Help-Guide.pdf`):

```bash
npm --prefix documentation run build
```

Or run individual stages:

- **Capture raw screenshots only:**
  ```bash
  npm --prefix documentation run capture
  ```
- **Re-apply numbered callout annotations:**
  ```bash
  npm --prefix documentation run annotate
  ```
- **Rebuild `PROJECT-Help-Guide.pdf` after editing `src/guide.html` or `templates/guide.css`:**
  ```bash
  npm --prefix documentation run pdf
  ```
