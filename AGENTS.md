# Claude Workspace Manager — Engineering Standard

This repository follows one unified engineering standard across all workspaces (`shared/`, `extension/`, `backend/`).

## 1. Core Principles
- **Security & Privacy First:**
  - Never store Claude credentials, cookies, or session tokens.
  - Never depend on undocumented Claude APIs or scrape private conversation contents.
  - Never treat client-side UI filtering as security enforcement; all RBAC and project access checks must be enforced on the backend.
- **Validation-First Contracts:**
  - All shared domain types, roles, and API request/response schemas live in `shared/` using **Zod** as the single source of truth.
- **Strict TypeScript:**
  - `strict: true`, `noUncheckedIndexedAccess: true`, and zero `any` types.

## 2. Clean Architecture & Layer Boundaries
- **`shared/`**: Pure Zod schemas, inferred TypeScript types, and URL/domain helpers. Zero runtime dependencies on DOM or Node-only APIs.
- **`extension/`**:
  - `src/ui/` & `src/content/` & `src/popup/` & `src/sidepanel/`: Pure React 19 UI components. No direct `chrome.storage` or `fetch` calls.
  - `src/stores/`: Zustand state stores and mock/synced state transitions.
  - `src/services/`: Chrome MV3 adapters (`chrome.storage.local`, `chrome.runtime.sendMessage`).
  - `src/background/`: MV3 Service Worker (API proxy, Side Panel lifecycle, storage coordination).
  - **Shadow DOM Isolation:** Content scripts must mount inside an open `ShadowRoot` with compiled CSS injected via `?inline` so styles never leak to or from `claude.ai`.
- **`backend/`** *(Milestone 2+)*:
  - `routes/` → `controllers/` → `services/` → `repositories/` (Prisma), with Zod validation and JWT + RBAC middleware.

## 3. Quality Gates
Before marking any milestone or PR complete, run:
```bash
npm run typecheck
npm run test
npm run build
```
