import type { Project } from '@claude-workspace/shared';
import { extractProjectId } from '../services/routeGuard';
import { useWorkspaceStore } from '../stores/workspaceStore';

const ROOT_HOST_ID = 'claude-workspace-manager-root';
const STYLE_ID = 'cw-project-header-style';
const HIDDEN_ATTR = 'data-cw-hide-project-menu';
const ROW_HIDDEN_ATTR = 'data-cw-hide-row-menu';
const TITLE_ATTR = 'data-cw-project-title';
const RENAME_BOUND_ATTR = 'data-cw-rename-bound';

/**
 * Claude renders the project header as:
 *
 *   <h2 aria-label="My project">
 *     <button data-pane-rename aria-label="My project, rename project">
 *       <span data-pane-title>My project</span>
 *     </button>
 *   </h2>
 *   <button aria-label="More options" aria-haspopup="menu">⋯</button>
 *
 * The title button opens the inline rename editor on a *single* click, and the
 * "..." menu exposes Unpin / Archive / Delete. We hide the menu so a managed
 * project can't be archived or deleted, and move rename onto a double-click so
 * a stray click on the title no longer starts editing.
 */

function ensureStyleElement(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    [${HIDDEN_ATTR}="true"],
    [${ROW_HIDDEN_ATTR}="true"] {
      display: none !important;
    }
    [${TITLE_ATTR}="true"] {
      cursor: text;
    }
  `;
  document.head.appendChild(style);
}

function isVisible(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findProjectForCurrentUrl(): Project | null {
  const currentId = extractProjectId(window.location.href);
  if (!currentId) return null;
  return (
    useWorkspaceStore
      .getState()
      .projects.find(
        (project) =>
          project.claudeProjectUrl &&
          extractProjectId(project.claudeProjectUrl) === currentId,
      ) ?? null
  );
}

function findTitleElement(projectName: string): HTMLElement | null {
  const marked = document.querySelector<HTMLElement>('[data-pane-title]');
  if (marked && !marked.closest(`#${ROOT_HOST_ID}`) && isVisible(marked)) {
    return marked;
  }

  const wanted = projectName.trim();
  if (!wanted) return null;

  const headingLabel = document.querySelector<HTMLElement>(
    `h1[aria-label="${CSS.escape(wanted)}"], h2[aria-label="${CSS.escape(wanted)}"]`,
  );
  const headingTitle = headingLabel?.querySelector<HTMLElement>('[data-pane-title]');
  if (headingTitle) return headingTitle;

  const candidates = document.querySelectorAll<HTMLElement>(
    'h1, h2, h3, [role="heading"], span, div',
  );
  for (const element of candidates) {
    if (element.closest(`#${ROOT_HOST_ID}`)) continue;
    if (element.closest('[role="menu"], [role="dialog"], [role="tooltip"]')) continue;
    if ((element.textContent ?? '').trim() !== wanted) continue;
    if (!isVisible(element)) continue;
    if (element.getBoundingClientRect().top > 220) continue;
    const hasMatchingChild = Array.from(element.children).some(
      (child) => (child.textContent ?? '').trim() === wanted,
    );
    if (hasMatchingChild) continue;
    return element;
  }
  return null;
}

function headerScopeFor(title: HTMLElement): HTMLElement | null {
  return (
    title.closest<HTMLElement>('h1, h2, h3')?.parentElement ??
    title.closest<HTMLElement>('button')?.parentElement ??
    null
  );
}

function hideHeaderMenu(scope: HTMLElement): void {
  scope
    .querySelectorAll<HTMLElement>(
      'button[aria-label="More options" i], button[aria-haspopup="menu"][aria-label*="options" i]',
    )
    .forEach((button) => {
      if (button.getAttribute(HIDDEN_ATTR) !== 'true') {
        button.setAttribute(HIDDEN_ATTR, 'true');
      }
    });
}

/**
 * Sidebar project rows render their own menu button:
 *   <li data-box="box:project:..." data-group-label="DevOps 3 - Axay">
 *     ...<button aria-label="More options for DevOps 3 - Axay" aria-haspopup="menu">
 * Matches every project row regardless of which project is open.
 */
const ROW_MENU_SELECTOR = [
  'li[data-box^="box:project:"] button[aria-label^="More options for" i]',
  'li[data-row-key^="project:"] button[aria-label^="More options for" i]',
  '[data-group-label] button[aria-label^="More options for" i]',
].join(', ');

function hideSidebarProjectMenus(): void {
  document.querySelectorAll<HTMLElement>(ROW_MENU_SELECTOR).forEach((button) => {
    if (button.closest(`#${ROOT_HOST_ID}`)) return;
    if (button.getAttribute(ROW_HIDDEN_ATTR) !== 'true') {
      button.setAttribute(ROW_HIDDEN_ATTR, 'true');
    }
  });
}

function selectRenameText(previousName: string): void {
  window.setTimeout(() => {
    const fields = Array.from(
      document.querySelectorAll<HTMLElement>('input, textarea, [contenteditable="true"]'),
    ).filter(isVisible);

    const preferred =
      fields.find(
        (field) => field instanceof HTMLInputElement && field.value === previousName,
      ) ?? fields.find((field) => field.getAttribute('contenteditable') === 'true');

    if (!preferred) return;
    preferred.focus();
    if (
      preferred instanceof HTMLInputElement ||
      preferred instanceof HTMLTextAreaElement
    ) {
      preferred.select();
    } else {
      const range = document.createRange();
      range.selectNodeContents(preferred);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  }, 120);
}

function bindDoubleClickRename(button: HTMLButtonElement, projectName: string): void {
  if (button.getAttribute(RENAME_BOUND_ATTR) === 'true') return;
  button.setAttribute(RENAME_BOUND_ATTR, 'true');

  // Set while we replay the interaction ourselves, so the guards let it through.
  let replaying = false;

  const guard = (event: Event): void => {
    if (replaying) return;
    // Never interfere once the inline rename field is open.
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    event.stopImmediatePropagation();
  };

  // Swallow the native single-click rename; only a double-click should edit.
  // Note: no preventDefault on pointerdown — that would suppress the
  // compatibility mouse events and stop dblclick from ever firing.
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    button.addEventListener(type, guard, true);
  }

  button.addEventListener('dblclick', (event) => {
    event.preventDefault();
    event.stopPropagation();
    window.getSelection()?.removeAllRanges();

    const init: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      view: window,
      button: 0,
    };

    replaying = true;
    try {
      button.dispatchEvent(new PointerEvent('pointerdown', init));
      button.dispatchEvent(new MouseEvent('mousedown', init));
      button.dispatchEvent(new PointerEvent('pointerup', init));
      button.dispatchEvent(new MouseEvent('mouseup', init));
      button.click();
    } finally {
      replaying = false;
    }
    selectRenameText(projectName);
  });
}

export function applyProjectHeaderPolish(): void {
  ensureStyleElement();
  hideSidebarProjectMenus();

  const project = findProjectForCurrentUrl();
  if (!project) {
    clearHeaderMenuHidden();
    return;
  }

  const title = findTitleElement(project.name);
  if (!title) return;

  if (title.getAttribute(TITLE_ATTR) !== 'true') {
    title.setAttribute(TITLE_ATTR, 'true');
  }

  const scope = headerScopeFor(title);
  if (scope) hideHeaderMenu(scope);

  const renameButton =
    title.closest<HTMLButtonElement>('button') ??
    scope?.querySelector<HTMLButtonElement>('button[data-pane-rename]') ??
    null;

  if (renameButton) bindDoubleClickRename(renameButton, project.name);
}

function clearHeaderMenuHidden(): void {
  document
    .querySelectorAll<HTMLElement>(`[${HIDDEN_ATTR}]`)
    .forEach((element) => element.removeAttribute(HIDDEN_ATTR));
}

export function clearProjectHeaderPolish(): void {
  clearHeaderMenuHidden();
  document
    .querySelectorAll<HTMLElement>(`[${ROW_HIDDEN_ATTR}]`)
    .forEach((element) => element.removeAttribute(ROW_HIDDEN_ATTR));
  document
    .querySelectorAll<HTMLElement>(`[${TITLE_ATTR}]`)
    .forEach((element) => element.removeAttribute(TITLE_ATTR));
}
