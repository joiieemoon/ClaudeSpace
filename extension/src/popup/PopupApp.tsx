import { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  FolderKanban,
  Layers,
  LogOut,
  Moon,
  PanelRightOpen,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { startAuthSync, useAuthStore } from '../stores/authStore';
import { startStoreSync, useWorkspaceStore } from '../stores/workspaceStore';
import { LoginForm } from '../ui/LoginForm';

export function PopupApp() {
  const {
    workspaces,
    projects,
    activeWorkspaceId,
    activeProjectId,
    isOverlayVisible,
    allowEmployeeLogout,
    theme,
    hydrate,
    fetchWorkspaces,
    clearWorkspaces,
    selectWorkspace,
    toggleOverlayVisible,
    toggleTheme,
  } = useWorkspaceStore();

  const { user, isHydrated, hydrateAuth, isLoading, logout } = useAuthStore();
  const [statusError, setStatusError] = useState<string | null>(null);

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
    } else {
      clearWorkspaces();
    }
  }, [user, fetchWorkspaces, clearWorkspaces]);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);
  const workspaceProjects = projects.filter((p) => p.workspaceId === activeWorkspaceId);
  const activeProject = workspaceProjects.find((p) => p.id === activeProjectId);

  const handleOpenSidePanel = async (): Promise<void> => {
    setStatusError(null);
    try {
      const response = await chrome.runtime.sendMessage({ type: 'OPEN_SIDE_PANEL' });
      if (response && !response.ok) {
        setStatusError(response.error ?? 'Could not open side panel');
      } else {
        window.close();
      }
    } catch {
      setStatusError('Side Panel is only available inside Chrome.');
    }
  };

  return (
    <div className={theme === 'dark' ? 'dark' : ''}>
      <div className="w-[340px] bg-[var(--cw-bg)] text-[var(--cw-text)] p-4">
        {/* Header */}
        <header className="flex items-center justify-between pb-3 border-b border-[var(--cw-border)]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[var(--cw-accent)] text-white flex items-center justify-center font-semibold text-xs">
              CW
            </div>
            <div>
              <h1 className="text-sm font-semibold leading-tight">
                Claude Workspace
              </h1>
              <p className="text-[11px] text-[var(--cw-text-muted)]">
                {user ? 'Authenticated Session' : 'Sign in required'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-1.5 rounded-md border border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)] transition-colors cursor-pointer"
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
        </header>

        {!isHydrated ? (
          <div className="py-8 text-center text-xs text-[var(--cw-text-muted)]">
            Loading session…
          </div>
        ) : !user ? (
          <div className="mt-3">
            <LoginForm />
          </div>
        ) : (
          <>
            {/* Session Status Card */}
            <section className="mt-3 rounded-xl border border-[var(--cw-border)] bg-[var(--cw-surface)] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-xs font-medium truncate">{user.name}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--cw-accent-soft)] text-[var(--cw-accent)]">
                    <ShieldCheck size={11} />
                    {user.role}
                  </span>
                  {(user.role === 'ADMIN' || allowEmployeeLogout) && (
                    <button
                      type="button"
                      onClick={() => void logout()}
                      disabled={isLoading}
                      title={isLoading ? 'Signing out…' : 'Sign out'}
                      aria-label="Sign out"
                      className="p-1 rounded-md hover:bg-[var(--cw-surface-muted)] text-[var(--cw-text-muted)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <LogOut size={13} />
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-1 text-[11px] text-[var(--cw-text-muted)] truncate">
                {user.email}
              </p>
            </section>

            {/* Workspace Quick Switcher */}
            <section className="mt-3">
              <label className="block text-[11px] font-medium text-[var(--cw-text-muted)] mb-1.5">
                Active Workspace
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {workspaces.map((ws) => {
                  const selected = ws.id === activeWorkspaceId;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => selectWorkspace(ws.id)}
                      className={`px-2 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--cw-accent)] bg-[var(--cw-accent-soft)] text-[var(--cw-accent)]'
                          : 'border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)]'
                      }`}
                    >
                      <Layers size={13} className="mb-1" />
                      <div className="text-[11px] font-medium truncate">{ws.name}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Active Project Summary */}
            <section className="mt-3 rounded-xl border border-[var(--cw-border)] bg-[var(--cw-surface)] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--cw-text-muted)] flex items-center gap-1.5">
                  <FolderKanban size={13} />
                  Current Project
                </span>
                <span className="font-medium">
                  {activeProject?.name ?? 'None selected'}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[var(--cw-text-muted)]">
                {workspaceProjects.length} projects in {activeWorkspace?.name ?? 'Workspace'}
              </div>
            </section>

            {/* Actions */}
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleOpenSidePanel()}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[var(--cw-accent)] hover:bg-[var(--cw-accent-hover)] text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <PanelRightOpen size={14} />
                Open Side Panel
              </button>

              <button
                type="button"
                onClick={toggleOverlayVisible}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)] text-xs font-medium transition-colors cursor-pointer"
              >
                {isOverlayVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                {isOverlayVisible ? 'Hide Overlay on Claude' : 'Show Overlay on Claude'}
              </button>
            </div>
          </>
        )}

        {statusError && (
          <p className="mt-2 text-[11px] text-red-600 text-center">{statusError}</p>
        )}
      </div>
    </div>
  );
}
