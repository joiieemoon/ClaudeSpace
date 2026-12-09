import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import overlayStyles from '../styles/overlay.css?inline';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { FloatingOverlay } from './FloatingOverlay';
import {
  applyProjectHeaderPolish,
  clearProjectHeaderPolish,
} from './projectHeader';

const ROOT_HOST_ID = 'claude-workspace-manager-root';
const FOCUS_STYLE_ID = 'cw-focus-mode-style';
const SIDEBAR_ATTR = 'data-cw-claude-sidebar';
const PROJECTS_CRUMB_ATTR = 'data-cw-claude-projects-crumb';

function findClaudeSidebarElement(): HTMLElement | null {
  const directMatch = document.querySelector<HTMLElement>(
    '[aria-label="Sidebar"], nav[aria-label="Sidebar"], [data-testid="sidebar"], [data-testid="left-sidebar"]',
  );
  if (directMatch && !directMatch.closest(`#${ROOT_HOST_ID}`)) {
    return directMatch;
  }

  const hideBtn = document.querySelector<HTMLElement>(
    'button[aria-label="Hide sidebar"], button[aria-label*="Hide sidebar" i]',
  );
  if (hideBtn && !hideBtn.closest(`#${ROOT_HOST_ID}`)) {
    let current: HTMLElement | null = hideBtn.parentElement;
    while (current && current !== document.body) {
      const rect = current.getBoundingClientRect();
      if (
        rect.left <= 80 &&
        rect.width >= 180 &&
        rect.width <= 420 &&
        rect.height >= window.innerHeight * 0.5
      ) {
        return current;
      }
      current = current.parentElement;
    }
  }

  // Fallback: locate Claude's left navigation by finding its Projects/New links
  // and walking up to the sidebar container on the left edge of the viewport.
  const navAnchor = document.querySelector<HTMLElement>(
    'a[href="/projects"], a[href="/artifacts"], a[href="/new"]',
  );
  if (!navAnchor || navAnchor.closest(`#${ROOT_HOST_ID}`)) {
    return null;
  }

  let matched: HTMLElement | null = null;
  let current: HTMLElement | null = navAnchor.parentElement;
  while (current && current !== document.body) {
    const rect = current.getBoundingClientRect();
    if (
      rect.left <= 80 &&
      rect.width >= 160 &&
      rect.width <= 420 &&
      rect.height >= window.innerHeight * 0.5
    ) {
      matched = current;
    }
    current = current.parentElement;
  }

  return matched;
}

function clearFocusMode(): void {
  document.getElementById(FOCUS_STYLE_ID)?.remove();
  document.querySelectorAll<HTMLElement>(`[${SIDEBAR_ATTR}]`).forEach((el) => {
    el.removeAttribute(SIDEBAR_ATTR);
  });
  document
    .querySelectorAll<HTMLElement>(`[${PROJECTS_CRUMB_ATTR}]`)
    .forEach((el) => {
      el.removeAttribute(PROJECTS_CRUMB_ATTR);
    });
}

function applyFocusMode(): void {
  if (!document.getElementById(FOCUS_STYLE_ID)) {
    const style = document.createElement('style');
    style.id = FOCUS_STYLE_ID;
    // UI convenience only: hides Claude's left navigation sidebar and "Projects /" breadcrumb when Focus Mode is enabled.
    style.textContent = `
      [${SIDEBAR_ATTR}="true"],
      [${PROJECTS_CRUMB_ATTR}="true"],
      a[href="/projects"],
      a[href="/projects/"] {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  const sidebar = findClaudeSidebarElement();
  if (sidebar && sidebar.getAttribute(SIDEBAR_ATTR) !== 'true') {
    sidebar.setAttribute(SIDEBAR_ATTR, 'true');
  }

  // Hide the "/" separator immediately following the "Projects" breadcrumb link
  document
    .querySelectorAll<HTMLAnchorElement>('a[href="/projects"], a[href="/projects/"]')
    .forEach((link) => {
      if (link.closest(`#${ROOT_HOST_ID}`)) return;
      const next = link.nextElementSibling;
      if (next instanceof HTMLElement && next.textContent?.trim() === '/') {
        next.setAttribute(PROJECTS_CRUMB_ATTR, 'true');
      }
    });

  // Hide top-right project action controls (Pin/Unpin, Share, and "..." menu)
  document.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
    if (btn.closest(`#${ROOT_HOST_ID}`)) return;
    const aria = (btn.getAttribute('aria-label') ?? '').toLowerCase();
    const label = (btn.textContent ?? '').trim();

    if (
      aria.includes('pin project') ||
      aria === 'share' ||
      label === 'Share'
    ) {
      btn.setAttribute(PROJECTS_CRUMB_ATTR, 'true');
      if (label === 'Share' || aria === 'share') {
        const nextBtn = btn.nextElementSibling;
        if (nextBtn instanceof HTMLButtonElement) {
          nextBtn.setAttribute(PROJECTS_CRUMB_ATTR, 'true');
        }
      }
    }
  });
}

function OverlayApp() {
  const [currentUrl, setCurrentUrl] = useState<string>(() => window.location.href);
  const isFocusModeEnabled = useWorkspaceStore((s) => s.isFocusModeEnabled);

  useEffect(() => {
    if (!isFocusModeEnabled) {
      clearFocusMode();
      return;
    }

    applyFocusMode();

    let rafId: number | null = null;
    const observer = new MutationObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        applyFocusMode();
      });
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isFocusModeEnabled]);

  useEffect(() => {
    let rafId: number | null = null;
    const schedule = (): void => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        applyProjectHeaderPolish();
      });
    };

    schedule();

    // Re-apply when the workspace list finishes loading or changes.
    const unsubscribe = useWorkspaceStore.subscribe(schedule);

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    const routePollId = window.setInterval(schedule, 750);

    return () => {
      observer.disconnect();
      unsubscribe();
      window.clearInterval(routePollId);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      clearProjectHeaderPolish();
    };
  }, []);

  useEffect(() => {
    let lastUrl = window.location.href;
    const syncUrl = (): void => {
      const nextUrl = window.location.href;
      if (nextUrl !== lastUrl) {
        lastUrl = nextUrl;
        setCurrentUrl(nextUrl);
      }
    };

    // Content scripts run in an isolated world, so main-world Next.js pushState
    // calls do not trigger isolated history wrappers. Observe DOM + poll href.
    const urlObserver = new MutationObserver(syncUrl);
    urlObserver.observe(document.body, { childList: true, subtree: true });
    const intervalId = window.setInterval(syncUrl, 250);
    window.addEventListener('popstate', syncUrl);
    window.addEventListener('hashchange', syncUrl);

    return () => {
      urlObserver.disconnect();
      window.clearInterval(intervalId);
      window.removeEventListener('popstate', syncUrl);
      window.removeEventListener('hashchange', syncUrl);
    };
  }, []);

  return <FloatingOverlay currentUrl={currentUrl} />;
}

function mountOverlay(): void {
  if (document.getElementById(ROOT_HOST_ID)) {
    return;
  }

  const host = document.createElement('div');
  host.id = ROOT_HOST_ID;
  document.body.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });

  const styleElement = document.createElement('style');
  styleElement.textContent = overlayStyles;
  shadowRoot.appendChild(styleElement);

  const appContainer = document.createElement('div');
  shadowRoot.appendChild(appContainer);

  createRoot(appContainer).render(
    <StrictMode>
      <OverlayApp />
    </StrictMode>,
  );
}

mountOverlay();
