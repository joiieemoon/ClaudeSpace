import { useEffect } from 'react';
import {
  AlertCircle,
  ExternalLink,
  EyeOff,
  FolderKanban,
  Layers,
  Loader2,
  LogOut,
  Pin,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { startAuthSync, useAuthStore } from '../stores/authStore';
import { startStoreSync, useWorkspaceStore } from '../stores/workspaceStore';
import { AdminPanel } from '../ui/AdminPanel';
import { LoginForm } from '../ui/LoginForm';

export function SidePanelApp() {
  const {
    workspaces,
    projects,
    savedChats,
    activeWorkspaceId,
    activeProjectId,
    isLoadingWorkspaces,
    workspaceError,
    isFocusModeEnabled,
    allowEmployeeLogout,
    theme,
    hydrate,
    fetchWorkspaces,
    clearWorkspaces,
    selectWorkspace,
    selectProject,
    toggleFocusMode,
  } = useWorkspaceStore();

  const { user, isHydrated, hydrateAuth, isLoading, logout } = useAuthStore();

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

  const workspaceProjects = projects.filter((p) => p.workspaceId === activeWorkspaceId);
  const activeProject = workspaceProjects.find((p) => p.id === activeProjectId);
  const projectChats = savedChats.filter((c) => c.projectId === activeProjectId);

  return (
    <div className={theme === 'dark' ? 'dark' : ''}>
      <div className="min-h-screen bg-[var(--cw-bg)] text-[var(--cw-text)] p-4 flex flex-col gap-4">
        <header className="flex items-center justify-between pb-3 border-b border-[var(--cw-border)]">
          <div className="min-w-0">
            <h1 className="text-base font-semibold truncate">
              Claude Workspace Manager
            </h1>
            <p className="text-xs text-[var(--cw-text-muted)] truncate">
              {user ? `${user.name} · ${user.email}` : 'Sign in to access workspaces'}
            </p>
          </div>
          {user && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--cw-accent-soft)] text-[var(--cw-accent)]">
                <ShieldCheck size={12} />
                {user.role}
              </span>
              {(user.role === 'ADMIN' || allowEmployeeLogout) && (
                <button
                  type="button"
                  onClick={() => void logout()}
                  disabled={isLoading}
                  title={isLoading ? 'Signing out…' : 'Sign out'}
                  aria-label="Sign out"
                  className="p-1.5 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)] text-[var(--cw-text-muted)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <LogOut size={13} />
                </button>
              )}
            </div>
          )}
        </header>

        {!isHydrated ? (
          <div className="py-12 text-center text-xs text-[var(--cw-text-muted)]">
            Loading session…
          </div>
        ) : !user ? (
          <LoginForm />
        ) : (
          <>
            {/* Focus Mode & Refresh */}
            <div className="flex items-center justify-between gap-2">
              {user.role === 'ADMIN' ? (
                <button
                  type="button"
                  onClick={toggleFocusMode}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    isFocusModeEnabled
                      ? 'border-[var(--cw-accent)] bg-[var(--cw-accent-soft)] text-[var(--cw-accent)]'
                      : 'border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)]'
                  }`}
                >
                  <EyeOff size={13} />
                  {isFocusModeEnabled ? 'Claude Sidebar Hidden' : 'Hide Claude Sidebar'}
                </button>
              ) : (
                <div className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-[var(--cw-accent)] bg-[var(--cw-accent-soft)] text-[var(--cw-accent)] text-xs font-medium">
                  <EyeOff size={13} />
                  Focus Mode Active
                </div>
              )}

              <button
                type="button"
                onClick={() => void fetchWorkspaces()}
                disabled={isLoadingWorkspaces}
                title="Refresh workspaces"
                className="p-1.5 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)] text-[var(--cw-text-muted)] cursor-pointer"
              >
                <RefreshCw
                  size={13}
                  className={isLoadingWorkspaces ? 'animate-spin' : ''}
                />
              </button>
            </div>

            {workspaceError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>{workspaceError}</span>
              </div>
            )}

            {isLoadingWorkspaces && workspaces.length === 0 ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--cw-text-muted)]">
                <Loader2 size={14} className="animate-spin" />
                Loading assigned workspaces…
              </div>
            ) : workspaces.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--cw-border)] bg-[var(--cw-surface)] p-4 text-center text-xs text-[var(--cw-text-muted)]">
                No projects have been assigned to your account yet. Ask an Admin to assign a project.
              </div>
            ) : (
              <>
                {/* Workspaces */}
                <section>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--cw-text-muted)] mb-2 flex items-center gap-1.5">
                    <Layers size={13} />
                    Workspaces
                  </h2>
                  <div className="flex flex-col gap-1.5">
                    {workspaces.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => selectWorkspace(ws.id)}
                        className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                          ws.id === activeWorkspaceId
                            ? 'border-[var(--cw-accent)] bg-[var(--cw-accent-soft)] text-[var(--cw-accent)] font-medium'
                            : 'border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)]'
                        }`}
                      >
                        {ws.name}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Projects */}
                <section>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--cw-text-muted)] mb-2 flex items-center gap-1.5">
                    <FolderKanban size={13} />
                    Assigned Projects
                  </h2>
                  <div className="flex flex-col gap-1.5">
                    {workspaceProjects.map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => selectProject(proj.id)}
                        className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          proj.id === activeProjectId
                            ? 'border-[var(--cw-accent)] bg-[var(--cw-accent-soft)] font-medium'
                            : 'border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: proj.color }}
                          />
                          <span className="truncate">{proj.name}</span>
                        </span>
                        {proj.claudeProjectUrl && (
                          <a
                            href={proj.claudeProjectUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title="Open Claude Project"
                            className="text-[var(--cw-accent)] hover:underline inline-flex items-center gap-1 text-[11px] shrink-0"
                          >
                            Open
                            <ExternalLink size={11} />
                          </a>
                        )}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Active Project Direct Link */}
                {activeProject?.claudeProjectUrl && (
                  <a
                    href={activeProject.claudeProjectUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[var(--cw-accent)] hover:bg-[var(--cw-accent-hover)] text-white text-xs font-medium transition-colors"
                  >
                    <ExternalLink size={13} />
                    Open {activeProject.name} in Claude
                  </a>
                )}

                {/* Saved Chats */}
                <section>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--cw-text-muted)] mb-2 flex items-center gap-1.5">
                    <Pin size={13} />
                    Saved Chats
                  </h2>
                  {projectChats.length === 0 ? (
                    <p className="text-xs text-[var(--cw-text-muted)]">
                      No saved chats in this project yet.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {projectChats.map((chat) => (
                        <a
                          key={chat.id}
                          href={chat.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block px-3 py-2 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] hover:bg-[var(--cw-surface-muted)] text-xs truncate"
                        >
                          {chat.title}
                        </a>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* Admin Controls */}
            {user.role === 'ADMIN' && <AdminPanel />}
          </>
        )}
      </div>
    </div>
  );
}
