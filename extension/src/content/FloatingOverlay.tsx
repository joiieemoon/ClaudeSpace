import { useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  ExternalLink,
  EyeOff,
  FolderKanban,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Minimize2,
  Moon,
  PanelRightOpen,
  Pin,
  Sun,
} from 'lucide-react';
import { extractClaudeChatId } from '@claude-workspace/shared';
import { isRouteAllowedForUser } from '../services/routeGuard';
import { startAuthSync, useAuthStore } from '../stores/authStore';
import { startStoreSync, useWorkspaceStore } from '../stores/workspaceStore';
import { LoginForm } from '../ui/LoginForm';

interface FloatingOverlayProps {
  currentUrl: string;
}

export function FloatingOverlay({ currentUrl }: FloatingOverlayProps) {
  const {
    workspaces,
    projects,
    savedChats,
    activeWorkspaceId,
    activeProjectId,
    isOverlayVisible,
    isOverlayExpanded,
    hasLoadedWorkspaces,
    isLoadingWorkspaces,
    isFocusModeEnabled,
    allowEmployeeLogout,
    theme,
    hydrate,
    fetchWorkspaces,
    clearWorkspaces,
    selectWorkspace,
    selectProject,
    setOverlayExpanded,
    setFocusMode,
    toggleFocusMode,
    toggleTheme,
    togglePinChat,
  } = useWorkspaceStore();

  const { user, hydrateAuth, isLoading, logout } = useAuthStore();
  const [panelError, setPanelError] = useState<string | null>(null);

  useEffect(() => {
    void hydrate();
    void hydrateAuth();
    const stopPrefSync = startStoreSync();
    const stopAuthSync = startAuthSync();
    return () => {
      stopPrefSync();
      stopAuthSync();
    };
  }, [hydrate, hydrateAuth]);

  useEffect(() => {
    if (user) {
      void fetchWorkspaces();
      if (user.role === 'EMPLOYEE' && !isFocusModeEnabled) {
        setFocusMode(true);
      }
      const handleFocus = (): void => {
        void fetchWorkspaces();
      };
      window.addEventListener('focus', handleFocus);
      return () => window.removeEventListener('focus', handleFocus);
    } else {
      clearWorkspaces();
      if (isFocusModeEnabled) {
        setFocusMode(false);
      }
    }
  }, [user, fetchWorkspaces, clearWorkspaces, isFocusModeEnabled, setFocusMode]);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);
  const workspaceProjects = projects.filter(
    (p) => p.workspaceId === activeWorkspaceId,
  );
  const activeProject = workspaceProjects.find((p) => p.id === activeProjectId);
  const projectChats = savedChats.filter(
    (c) => c.projectId === activeProjectId && c.isPinned,
  );
  const activeChatId = extractClaudeChatId(currentUrl);
  const routeAccess =
    user && hasLoadedWorkspaces && !isLoadingWorkspaces
      ? isRouteAllowedForUser(currentUrl, user.role, projects, activeProjectId)
      : { allowed: true, redirectUrl: null };

  if (user && !routeAccess.allowed) {
    const blockedTitle = routeAccess.isClaudeAccountMismatch
      ? 'Wrong Claude account in this browser'
      : routeAccess.blockKind === 'new-chat'
        ? 'Start chats inside your project'
        : "You don't have access to this project";

    const redirectProjectName =
      projects.find((p) => p.id === routeAccess.redirectProjectId)?.name ??
      activeProject?.name ??
      null;

    const redirectLabel =
      routeAccess.blockKind === 'new-chat'
        ? 'Open my project'
        : 'Go to your workspace';

    return (
      <div
        className={theme === 'dark' ? 'cw-dark' : ''}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 2147483647,
          backgroundColor: 'rgba(18, 18, 20, 0.94)',
          backdropFilter: 'blur(10px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
        }}
      >
        <div className="w-full max-w-sm rounded-2xl border border-[var(--cw-border)] bg-[var(--cw-surface)] text-[var(--cw-text)] p-7 shadow-2xl text-center flex flex-col items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[var(--cw-accent-soft)] text-[var(--cw-accent)] flex items-center justify-center">
            <Lock size={22} />
          </div>
          <h2 className="text-base font-semibold">{blockedTitle}</h2>
          <p className="text-xs text-[var(--cw-text-muted)] leading-relaxed">
            {routeAccess.reason ?? 'This route is outside your assigned workspace.'}
          </p>
          {routeAccess.redirectUrl && (
            <a
              href={routeAccess.redirectUrl}
              className="w-full py-2.5 px-4 rounded-xl bg-[var(--cw-accent)] hover:bg-[var(--cw-accent-hover)] text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ExternalLink size={14} />
              {redirectLabel}
              {redirectProjectName ? ` (${redirectProjectName})` : ''}
            </a>
          )}
          {(user.role === 'ADMIN' || allowEmployeeLogout) && (
            <button
              type="button"
              onClick={() => void logout()}
              disabled={isLoading}
              className="w-full py-2 px-4 rounded-xl border border-[var(--cw-border)] hover:bg-[var(--cw-surface-muted)] text-xs font-medium cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Signing out…' : 'Sign out'}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!isOverlayVisible) {
    return null;
  }

  const handleOpenSidePanel = async (): Promise<void> => {
    setPanelError(null);
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'OPEN_SIDE_PANEL',
      });
      if (response && !response.ok) {
        setPanelError(response.error ?? 'Could not open side panel');
      }
    } catch (err: unknown) {
      const isInvalidated =
        (typeof chrome !== 'undefined' && !chrome.runtime?.id) ||
        (err instanceof Error &&
          err.message.toLowerCase().includes('context invalidated'));
      setPanelError(
        isInvalidated
          ? 'Extension was reloaded — please refresh this tab (F5).'
          : 'Unable to reach extension background.',
      );
    }
  };

  return (
    <div
      className={theme === 'dark' ? 'cw-dark' : ''}
      style={{
        position: 'fixed',
        top: '72px',
        right: '16px',
        zIndex: 2147483640,
        pointerEvents: 'none',
      }}
    >
      {!isOverlayExpanded ? (
        <button
          type="button"
          onClick={() => setOverlayExpanded(true)}
          aria-label="Open Claude Workspace Manager"
          style={{ pointerEvents: 'auto' }}
          className="flex items-center gap-2 px-3 py-2 rounded-full border border-[var(--cw-border)] bg-[var(--cw-surface)] text-[var(--cw-text)] shadow-lg hover:border-[var(--cw-accent)] transition-all cursor-pointer"
        >
          <span className="w-5 h-5 rounded-full bg-[var(--cw-accent)] text-white text-[10px] font-bold flex items-center justify-center">
            CW
          </span>
          <span className="text-xs font-medium">
            {user ? (activeWorkspace?.name ?? 'Workspaces') : 'Sign in'}
          </span>
          <span
            className={`w-2 h-2 rounded-full ${user ? 'bg-emerald-500' : 'bg-amber-400'}`}
          />
        </button>
      ) : (
        <aside
          aria-label="Claude Workspace Manager Overlay"
          style={{ pointerEvents: 'auto' }}
          className="w-[320px] max-h-[calc(100vh-96px)] flex flex-col rounded-2xl border border-[var(--cw-border)] bg-[var(--cw-bg)] text-[var(--cw-text)] shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <header className="flex items-center justify-between px-3.5 py-2.5 bg-[var(--cw-surface)] border-b border-[var(--cw-border)]">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-[var(--cw-accent)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                CW
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">
                  Workspace Manager
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-[var(--cw-text-muted)]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${user ? 'bg-emerald-500' : 'bg-amber-400'}`}
                  />
                  <span className="truncate">
                    {user ? `${user.name} · ${user.role}` : 'Signed out'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {user && user.role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={toggleFocusMode}
                  title={
                    isFocusModeEnabled
                      ? 'Show Claude sidebar'
                      : 'Hide Claude sidebar (Focus Mode)'
                  }
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isFocusModeEnabled
                      ? 'bg-[var(--cw-accent-soft)] text-[var(--cw-accent)]'
                      : 'hover:bg-[var(--cw-surface-muted)] text-[var(--cw-text-muted)]'
                  }`}
                >
                  <EyeOff size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                title="Toggle light/dark theme"
                className="p-1.5 rounded-lg hover:bg-[var(--cw-surface-muted)] text-[var(--cw-text-muted)] transition-colors cursor-pointer"
              >
                {theme === 'light' ? <Moon size={13} /> : <Sun size={13} />}
              </button>
              <button
                type="button"
                onClick={() => void handleOpenSidePanel()}
                title="Open Side Panel"
                className="p-1.5 rounded-lg hover:bg-[var(--cw-surface-muted)] text-[var(--cw-text-muted)] transition-colors cursor-pointer"
              >
                <PanelRightOpen size={13} />
              </button>
              {user && (user.role === 'ADMIN' || allowEmployeeLogout) && (
                <button
                  type="button"
                  onClick={() => void logout()}
                  disabled={isLoading}
                  title={isLoading ? 'Signing out…' : 'Sign out'}
                  className="p-1.5 rounded-lg hover:bg-[var(--cw-surface-muted)] text-[var(--cw-text-muted)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <LogOut size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOverlayExpanded(false)}
                title="Collapse overlay"
                className="p-1.5 rounded-lg hover:bg-[var(--cw-surface-muted)] text-[var(--cw-text-muted)] transition-colors cursor-pointer"
              >
                <Minimize2 size={13} />
              </button>
            </div>
          </header>

          {/* Body */}
          {!user ? (
            <div className="p-3.5">
              <LoginForm compact />
            </div>
          ) : isLoadingWorkspaces && workspaces.length === 0 ? (
            <div className="p-6 flex items-center justify-center gap-2 text-xs text-[var(--cw-text-muted)]">
              <Loader2 size={14} className="animate-spin" />
              Loading assigned projects…
            </div>
          ) : workspaces.length === 0 ? (
            <div className="p-4 text-center text-xs text-[var(--cw-text-muted)]">
              No projects assigned to your account yet.
            </div>
          ) : (
            <div className="p-3.5 flex flex-col gap-3.5 overflow-y-auto">
              {/* Workspace Selector */}
              <section>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium text-[var(--cw-text-muted)] flex items-center gap-1">
                    <Layers size={12} />
                    Workspaces
                  </span>
                  <span className="text-[10px] text-[var(--cw-text-muted)]">
                    {workspaces.length} available
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {workspaces.map((ws) => {
                    const isSelected = ws.id === activeWorkspaceId;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => selectWorkspace(ws.id)}
                        className={`relative px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[var(--cw-accent)] bg-[var(--cw-accent-soft)] text-[var(--cw-accent)]'
                            : 'border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)]'
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 rounded-full bg-[var(--cw-accent)] text-white flex items-center justify-center">
                            <Check size={9} strokeWidth={3} />
                          </span>
                        )}
                        <div className="text-[11px] font-semibold truncate pr-4">
                          {ws.name}
                        </div>
                        <div className="text-[9px] text-[var(--cw-text-muted)] truncate mt-0.5">
                          {projects.filter((p) => p.workspaceId === ws.id).length}{' '}
                          projects
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Projects List */}
              <section>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium text-[var(--cw-text-muted)] flex items-center gap-1">
                    <FolderKanban size={12} />
                    Assigned Projects
                  </span>
                  <span className="text-[10px] text-[var(--cw-accent)] font-medium">
                    {activeProject?.name ?? 'Select project'}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  {workspaceProjects.map((proj) => {
                    const isSelected = proj.id === activeProjectId;
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => selectProject(proj.id)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--cw-accent)] bg-[var(--cw-surface)] font-medium'
                            : 'border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: proj.color }}
                          />
                          <span className="truncate">{proj.name}</span>
                        </span>
                        <ChevronRight
                          size={13}
                          className="text-[var(--cw-text-muted)] shrink-0"
                        />
                      </button>
                    );
                  })}
                </div>

                {activeProject?.claudeProjectUrl && (
                  <a
                    href={activeProject.claudeProjectUrl}
                    className="mt-2 w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-[var(--cw-accent)] hover:bg-[var(--cw-accent-hover)] text-white text-[11px] font-medium transition-colors"
                  >
                    <ExternalLink size={11} />
                    Open {activeProject.name}
                  </a>
                )}
              </section>

              {/* Pinned Chats */}
              <section>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium text-[var(--cw-text-muted)] flex items-center gap-1">
                    <Pin size={12} />
                    Pinned Chats
                  </span>
                  <span className="text-[10px] text-[var(--cw-text-muted)]">
                    {projectChats.length} pinned
                  </span>
                </div>

                {projectChats.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--cw-border)] bg-[var(--cw-surface)] p-3 text-center text-[11px] text-[var(--cw-text-muted)]">
                    No pinned chats in this project yet.
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {projectChats.map((chat) => (
                      <div
                        key={chat.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)] transition-colors"
                      >
                        <a
                          href={chat.url}
                          className="text-xs truncate flex-1 hover:text-[var(--cw-accent)] flex items-center gap-1.5"
                        >
                          <ExternalLink size={11} className="shrink-0 opacity-60" />
                          <span className="truncate">{chat.title}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => togglePinChat(chat.id)}
                          title="Unpin chat"
                          className="text-[var(--cw-accent)] hover:opacity-75 p-0.5 cursor-pointer"
                        >
                          <Pin size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Footer: Active Claude URL Detection */}
          <footer className="px-3.5 py-2 bg-[var(--cw-surface)] border-t border-[var(--cw-border)] flex items-center justify-between text-[10px] text-[var(--cw-text-muted)]">
            <span className="truncate">
              {activeChatId ? `Chat: ${activeChatId.slice(0, 8)}…` : 'Claude Home'}
            </span>
            <span>{user ? 'Synced' : 'Auth Required'}</span>
          </footer>

          {panelError && (
            <div className="px-3.5 py-1.5 bg-red-50 text-red-600 text-[10px] border-t border-red-200">
              {panelError}
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
