import type { Project } from '@claude-workspace/shared';
import { extractProjectId } from '../services/routeGuard';
import { useWorkspaceStore } from '../stores/workspaceStore';

const ROOT_HOST_ID = 'claude-workspace-manager-root';
const STYLE_ID = 'cw-project-header-style';
const HIDDEN_ATTR = 'data-cw-hide-project-menu';
const TITLE_ATTR = 'data-cw-project-title';
const MENU_BUTTON_ATTR = 'data-cw-project-menu-button';

/**
 * Claude's own "..." menu on a project header exposes Unpin / Archive / Delete.
 * Employees should not be able to archive or delete a managed project, so the
 * menu is hidden and double-clicking the title opens Claude's rename flow
 * directly instead.
 */

function ensureStyleElement(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    [${HIDDEN_ATTR}="true"] {
      display: none !important;
    }
    [${TITLE_ATTR}="true"] {
      cursor: text;
    }
  `;
  document.head.appendChild(style);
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

function isVisible(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/** Innermost header element whose whole text equals the project name. */
function findTitleElement(name: string): HTMLElement | null {
  const wanted = name.trim();
  if (!wanted) return null;

  const candidates = document.querySelectorAll<HTMLElement>(
    'h1, h2, h3, [role="heading"], button, span, div',
  );

  let best: HTMLElement | null = null;
  for (const element of candidates) {
    if (element.closest(`#${ROOT_HOST_ID}`)) continue;
    if (element.closest('[role="menu"], [role="dialog"], [role="tooltip"]')) continue;
    if (element.getAttribute(TITLE_ATTR) === 'true') {
      best = element;
      continue;
    }
    if ((element.textContent ?? '').trim() !== wanted) continue;
    if (!isVisible(element)) continue;
    // Keep to the top of the page so sidebar items never match.
    if (element.getBoundingClientRect().top > 220) continue;

    // Prefer the deepest node: skip containers that wrap another match.
    const hasMatchingChild = Array.from(element.children).some(
      (child) => (child.textContent ?? '').trim() === wanted,
    );
    if (hasMatchingChild) continue;

    best = element;
  }
  return best;
}

function looksLikeMenuButton(element: HTMLElement): boolean {
  if (element.hasAttribute(MENU_BUTTON_ATTR)) return true;
  if (element.tagName !== 'BUTTON') return false;
  const aria = (element.getAttribute('aria-label') ?? '').toLowerCase();
  const text = (element.textContent ?? '').trim();
  return (
    element.getAttribute('aria-haspopup') === 'menu' ||
    aria.includes('more') ||
    aria.includes('option') ||
    aria.includes('menu') ||
    aria.includes('setting') ||
    text === '⋯' ||
    text === '...'
  );
}

function findMenuButtonNear(title: HTMLElement): HTMLButtonElement | null {
  let scope: HTMLElement | null = title.parentElement;
  for (let depth = 0; scope && depth < 5; depth += 1) {
    const buttons = Array.from(scope.querySelectorAll<HTMLElement>('button'));
    const match = buttons.find(looksLikeMenuButton);
    if (match) {
      match.setAttribute(MENU_BUTTON_ATTR, 'true');
      return match as HTMLButtonElement;
    }
    scope = scope.parentElement;
  }
  return null;
}

function dispatchFullClick(button: HTMLElement): void {
  const options: MouseEventInit = {
    bubbles: true,
    cancelable: true,
    view: window,
  };
  button.dispatchEvent(new PointerEvent('pointerdown', options));
  button.dispatchEvent(new MouseEvent('mousedown', options));
  button.dispatchEvent(new PointerEvent('pointerup', options));
  button.dispatchEvent(new MouseEvent('mouseup', options));
  button.click();
}

function focusRenameField(previousName: string): void {
  window.setTimeout(() => {
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const scope: ParentNode = dialog ?? document;
    const fields = Array.from(
      scope.querySelectorAll<HTMLElement>('input, textarea, [contenteditable="true"]'),
    ).filter(isVisible);

    const preferred =
      fields.find(
        (field) =>
          field instanceof HTMLInputElement && field.value === previousName,
      ) ?? fields[0];

    if (!preferred) return;
    preferred.focus();
    if (preferred instanceof HTMLInputElement || preferred instanceof HTMLTextAreaElement) {
      preferred.select();
    }
  }, 150);
}

function clickRenameMenuItem(previousName: string, attempt = 0): void {
  const items = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[role="menuitem"], [role="menu"] button, [data-radix-collection-item]',
    ),
  );
  const rename = items.find(
    (item) => (item.textContent ?? '').trim().toLowerCase() === 'rename',
  );

  if (rename) {
    rename.click();
    focusRenameField(previousName);
    return;
  }
  if (attempt < 24) {
    window.setTimeout(() => clickRenameMenuItem(previousName, attempt + 1), 50);
  }
}

function beginRename(title: HTMLElement, name: string): void {
  const menuButton = findMenuButtonNear(title);
  if (!menuButton) return;
  dispatchFullClick(menuButton);
  clickRenameMenuItem(name);
}

export function applyProjectHeaderPolish(): void {
  ensureStyleElement();

  const project = findProjectForCurrentUrl();
  if (!project) {
    clearProjectHeaderPolish();
    return;
  }

  const title = findTitleElement(project.name);
  if (!title) return;

  if (title.getAttribute(TITLE_ATTR) !== 'true') {
    title.setAttribute(TITLE_ATTR, 'true');
    title.addEventListener('dblclick', (event) => {
      event.preventDefault();
      event.stopPropagation();
      window.getSelection()?.removeAllRanges();
      beginRename(title, project.name);
    });
  }

  const menuButton = findMenuButtonNear(title);
  if (menuButton && menuButton.getAttribute(HIDDEN_ATTR) !== 'true') {
    menuButton.setAttribute(HIDDEN_ATTR, 'true');
  }
}

export function clearProjectHeaderPolish(): void {
  document
    .querySelectorAll<HTMLElement>(`[${HIDDEN_ATTR}]`)
    .forEach((element) => element.removeAttribute(HIDDEN_ATTR));
  document
    .querySelectorAll<HTMLElement>(`[${TITLE_ATTR}]`)
    .forEach((element) => element.removeAttribute(TITLE_ATTR));
}
