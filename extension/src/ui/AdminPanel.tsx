import { useEffect, useState, type FormEvent } from 'react';
import {
  FolderPlus,
  Mail,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AdminUser, Role, SessionStatus } from '@claude-workspace/shared';
import { useWorkspaceStore } from '../stores/workspaceStore';

// getState() for post-async error text (not from render closures)
const getWorkspaceStore = useWorkspaceStore.getState;

function getStatusBadge(status?: SessionStatus): {
  label: string;
  dotClass: string;
} {
  switch (status) {
    case 'ACTIVE_ON_CLAUDE':
      return { label: 'Active', dotClass: 'bg-emerald-500' };
    case 'IDLE':
      return { label: 'Idle', dotClass: 'bg-amber-400' };
    case 'CLAUDE_CLOSED':
      return { label: 'Claude Closed', dotClass: 'bg-orange-500' };
    case 'LOGGED_OUT':
      return { label: 'Logged Out', dotClass: 'bg-red-500' };
    case 'OFFLINE':
      return { label: 'Offline', dotClass: 'bg-red-500' };
    default:
      return { label: 'No session', dotClass: 'bg-stone-300' };
  }
}

export function AdminPanel() {
  const {
    workspaces,
    projects,
    activeWorkspaceId,
    activeProjectId,
    adminUsers,
    userSessions,
    allowEmployeeLogout,
    authEmailAlertsEnabled,
    assignmentsByProject,
    createWorkspace,
    createProject,
    deleteWorkspace,
    deleteProject,
    fetchAdminUsers,
    fetchSessions,
    toggleAllowEmployeeLogout,
    toggleAuthEmailAlerts,
    createUser,
    updateUser,
    fetchProjectAssignments,
    assignUser,
    unassignUser,
  } = useWorkspaceStore();

  const [wsName, setWsName] = useState('');
  const [projName, setProjName] = useState('');
  const [projUrl, setProjUrl] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Add Employee form state
  const [showAddUser, setShowAddUser] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<Role>('EMPLOYEE');
  const [assignOnCreate, setAssignOnCreate] = useState(true);

  // Edit Employee state
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editRole, setEditRole] = useState<Role>('EMPLOYEE');
  const [editActive, setEditActive] = useState(true);

  useEffect(() => {
    void fetchAdminUsers();
    void fetchSessions();
  }, [fetchAdminUsers, fetchSessions]);

  useEffect(() => {
    if (activeProjectId) {
      void fetchProjectAssignments(activeProjectId);
    }
  }, [activeProjectId, fetchProjectAssignments]);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);
  const activeProject = projects.find((p) => p.id === activeProjectId);
  const projectsInActiveWorkspace = projects.filter(
    (p) => p.workspaceId === activeWorkspaceId,
  );
  const currentAssignments = activeProjectId
    ? (assignmentsByProject[activeProjectId] ?? [])
    : [];
  const assignedIds = new Set(currentAssignments.map((a) => a.user.id));
  const unassignedUsers = adminUsers.filter(
    (u) => u.isActive && u.role === 'EMPLOYEE' && !assignedIds.has(u.id),
  );

  const handleCreateWorkspace = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!wsName.trim()) return;
    setSubmitting(true);
    const ok = await createWorkspace({ name: wsName.trim(), icon: 'folder' });
    setSubmitting(false);
    if (ok) setWsName('');
  };

  const handleDeleteProject = async (): Promise<void> => {
    if (!activeProjectId || !activeProject) return;
    const confirmed = window.confirm(
      `Delete project "${activeProject.name}"? This removes all employee assignments and saved chats for this project. This cannot be undone.`,
    );
    if (!confirmed) return;
    setSubmitting(true);
    const ok = await deleteProject(activeProjectId);
    setSubmitting(false);
    if (!ok) {
      const message =
        getWorkspaceStore().workspaceError ?? 'Could not delete project.';
      window.alert(message);
    }
  };

  const handleDeleteWorkspace = async (): Promise<void> => {
    if (!activeWorkspaceId || !activeWorkspace) return;
    const count = projectsInActiveWorkspace.length;
    const confirmed = window.confirm(
      `Delete workspace "${activeWorkspace.name}"? This deletes ${count} project${count === 1 ? '' : 's'} and all related assignments. This cannot be undone.`,
    );
    if (!confirmed) return;
    setSubmitting(true);
    const ok = await deleteWorkspace(activeWorkspaceId);
    setSubmitting(false);
    if (!ok) {
      const message =
        getWorkspaceStore().workspaceError ?? 'Could not delete workspace.';
      window.alert(message);
    }
  };

  const handleCreateProject = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!projName.trim() || !activeWorkspaceId) return;
    setSubmitting(true);
    const ok = await createProject({
      workspaceId: activeWorkspaceId,
      name: projName.trim(),
      color: '#D97757',
      ...(projUrl.trim() ? { claudeProjectUrl: projUrl.trim() } : {}),
    });
    setSubmitting(false);
    if (ok) {
      setProjName('');
      setProjUrl('');
    }
  };

  const handleAssignUser = async (): Promise<void> => {
    if (!activeProjectId || !selectedUserId) return;
    setSubmitting(true);
    const ok = await assignUser(activeProjectId, selectedUserId);
    setSubmitting(false);
    if (ok) setSelectedUserId('');
  };

  const handleCreateUser = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || !newPassword) return;
    setSubmitting(true);
    const ok = await createUser(
      {
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
      },
      assignOnCreate && newRole === 'EMPLOYEE' && activeProjectId
        ? activeProjectId
        : undefined,
    );
    setSubmitting(false);
    if (ok) {
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('EMPLOYEE');
      setShowAddUser(false);
    }
  };

  const startEditUser = (user: AdminUser): void => {
    setEditingUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditPassword('');
    setEditRole(user.role);
    setEditActive(user.isActive);
  };

  const handleSaveEditUser = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!editingUser) return;
    setSubmitting(true);
    const ok = await updateUser(editingUser.id, {
      name: editName.trim(),
      email: editEmail.trim(),
      role: editRole,
      isActive: editActive,
      ...(editPassword ? { password: editPassword } : {}),
    });
    setSubmitting(false);
    if (ok) {
      setEditingUser(null);
      setEditPassword('');
    }
  };

  return (
    <section className="rounded-xl border border-[var(--cw-border)] bg-[var(--cw-surface)] p-3 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--cw-accent)] flex items-center gap-1.5">
          <Users size={13} />
          Admin Controls
        </h2>
        <span className="text-[10px] text-[var(--cw-text-muted)]">
          {workspaces.length} workspaces
        </span>
      </div>

      {/* Dev Toggle: Allow Employee Logout */}
      <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] px-2.5 py-2 text-xs cursor-pointer">
        <div>
          <div className="font-medium">Allow Employee Logout</div>
          <div className="text-[10px] text-[var(--cw-text-muted)]">
            Dev toggle to show/hide Sign out for employees
          </div>
        </div>
        <input
          type="checkbox"
          checked={allowEmployeeLogout}
          disabled={submitting}
          onChange={(e) => void toggleAllowEmployeeLogout(e.target.checked)}
          className="h-4 w-4 accent-[var(--cw-accent)] cursor-pointer"
        />
      </label>

      {/* Admin alert: email on login / logout */}
      <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] px-2.5 py-2 text-xs cursor-pointer">
        <div className="min-w-0">
          <div className="font-medium flex items-center gap-1">
            <Mail size={11} />
            Login / Logout Emails
          </div>
          <div className="text-[10px] text-[var(--cw-text-muted)]">
            Email admins and jainil@moontechnolabs.com whenever someone signs
            in or out.
          </div>
        </div>
        <input
          type="checkbox"
          checked={authEmailAlertsEnabled}
          disabled={submitting}
          onChange={(e) => void toggleAuthEmailAlerts(e.target.checked)}
          className="h-4 w-4 accent-[var(--cw-accent)] cursor-pointer shrink-0"
        />
      </label>

      {/* Create Workspace */}
      <form onSubmit={(e) => void handleCreateWorkspace(e)} className="flex gap-1.5">
        <input
          type="text"
          value={wsName}
          onChange={(e) => setWsName(e.target.value)}
          placeholder="New workspace name…"
          className="flex-1 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
        />
        <button
          type="submit"
          disabled={submitting || !wsName.trim()}
          className="px-2.5 py-1.5 rounded-lg bg-[var(--cw-accent)] hover:bg-[var(--cw-accent-hover)] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus size={12} />
          Add
        </button>
      </form>

      {/* Create Project in Active Workspace */}
      {activeWorkspaceId && (
        <form
          onSubmit={(e) => void handleCreateProject(e)}
          className="flex flex-col gap-1.5 pt-2 border-t border-[var(--cw-border)]"
        >
          <div className="text-[11px] font-medium text-[var(--cw-text-muted)] flex items-center gap-1">
            <FolderPlus size={12} />
            New Project in Active Workspace
          </div>
          <input
            type="text"
            value={projName}
            onChange={(e) => setProjName(e.target.value)}
            placeholder="Project name (e.g. devorbit)"
            className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
          />
          <input
            type="url"
            value={projUrl}
            onChange={(e) => setProjUrl(e.target.value)}
            placeholder="Optional: https://claude.ai/project/..."
            className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
          />
          <button
            type="submit"
            disabled={submitting || !projName.trim()}
            className="w-full py-1.5 rounded-lg border border-[var(--cw-accent)] text-[var(--cw-accent)] hover:bg-[var(--cw-accent-soft)] disabled:opacity-50 text-xs font-medium cursor-pointer"
          >
            Create Project
          </button>
        </form>
      )}

      {/* Delete workspace / project */}
      {(activeProjectId || activeWorkspaceId) && (
        <div className="flex flex-col gap-1.5 pt-2 border-t border-[var(--cw-border)]">
          <div className="text-[11px] font-medium text-red-600 flex items-center gap-1">
            <Trash2 size={12} />
            Danger zone
          </div>
          {activeProjectId && activeProject && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDeleteProject()}
              className="w-full py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 text-xs font-medium cursor-pointer"
            >
              Delete project “{activeProject.name}”
            </button>
          )}
          {activeWorkspaceId && activeWorkspace && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDeleteWorkspace()}
              className="w-full py-1.5 rounded-lg border border-red-300 bg-red-50/50 text-red-700 hover:bg-red-50 disabled:opacity-50 text-xs font-medium cursor-pointer"
            >
              Delete workspace “{activeWorkspace.name}”
            </button>
          )}
        </div>
      )}

      {/* Assign Employees to Active Project */}
      {activeProjectId && (
        <div className="flex flex-col gap-2 pt-2 border-t border-[var(--cw-border)]">
          <div className="text-[11px] font-medium text-[var(--cw-text-muted)] flex items-center gap-1">
            <UserPlus size={12} />
            Assigned Employees
          </div>

          {currentAssignments.length === 0 ? (
            <p className="text-[11px] text-[var(--cw-text-muted)]">
              No employees assigned to this project yet.
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {currentAssignments.map((asg) => {
                const fullUser = adminUsers.find((u) => u.id === asg.user.id);
                return (
                  <div
                    key={asg.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{asg.user.name}</div>
                      <div className="text-[10px] text-[var(--cw-text-muted)] truncate">
                        {asg.user.email}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {fullUser && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => startEditUser(fullUser)}
                          title="Edit employee"
                          className="p-1 text-[var(--cw-text-muted)] hover:text-[var(--cw-accent)] rounded cursor-pointer"
                        >
                          <Pencil size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void unassignUser(activeProjectId, asg.user.id)}
                        title="Remove employee access"
                        className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {unassignedUsers.length > 0 && (
            <div className="flex gap-1.5">
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="flex-1 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] px-2 py-1.5 text-xs outline-none"
              >
                <option value="">Select employee…</option>
                {unassignedUsers.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.email})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={submitting || !selectedUserId}
                onClick={() => void handleAssignUser()}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--cw-accent)] hover:bg-[var(--cw-accent-hover)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                Assign
              </button>
            </div>
          )}
        </div>
      )}

      {/* Manage Team Employees (Add / Edit) */}
      <div className="flex flex-col gap-2 pt-2 border-t border-[var(--cw-border)]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[var(--cw-text-muted)] flex items-center gap-1">
            <Users size={12} />
            Team Employees ({adminUsers.length})
          </span>
          <button
            type="button"
            onClick={() => setShowAddUser((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--cw-accent)] hover:underline cursor-pointer"
          >
            {showAddUser ? <X size={11} /> : <Plus size={11} />}
            {showAddUser ? 'Cancel' : 'Add Employee'}
          </button>
        </div>

        {showAddUser && (
          <form
            onSubmit={(e) => void handleCreateUser(e)}
            className="rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] p-2.5 flex flex-col gap-1.5"
          >
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Full name"
              className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
            />
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Work email (e.g. alex@company.com)"
              className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
            />
            <input
              type="password"
              required
              minLength={5}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Password (min 5 chars)"
              className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as Role)}
              className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] px-2 py-1.5 text-xs outline-none"
            >
              <option value="EMPLOYEE">EMPLOYEE</option>
              <option value="ADMIN">ADMIN</option>
            </select>
            {activeProject && newRole === 'EMPLOYEE' && (
              <label className="flex items-center gap-1.5 text-[11px] text-[var(--cw-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignOnCreate}
                  onChange={(e) => setAssignOnCreate(e.target.checked)}
                />
                Assign to {activeProject.name}
              </label>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-1.5 rounded-lg bg-[var(--cw-accent)] hover:bg-[var(--cw-accent-hover)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
            >
              Create Employee
            </button>
          </form>
        )}

        {editingUser && (
          <form
            onSubmit={(e) => void handleSaveEditUser(e)}
            className="rounded-lg border border-[var(--cw-accent)] bg-[var(--cw-bg)] p-2.5 flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--cw-accent)]">
              <span>Edit {editingUser.name}</span>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-0.5 text-[var(--cw-text-muted)] cursor-pointer"
              >
                <X size={12} />
              </button>
            </div>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Full name"
              className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
            />
            <input
              type="email"
              required
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              placeholder="Work email"
              className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
            />
            <input
              type="password"
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              placeholder="New password (leave blank to keep)"
              className="w-full rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cw-accent)]"
            />
            <div className="flex items-center gap-2">
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as Role)}
                className="flex-1 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-surface)] px-2 py-1.5 text-xs outline-none"
              >
                <option value="EMPLOYEE">EMPLOYEE</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <label className="flex items-center gap-1 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                Active
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-1.5 rounded-lg bg-[var(--cw-accent)] hover:bg-[var(--cw-accent-hover)] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
            >
              Save Changes
            </button>
          </form>
        )}

        <div className="flex flex-col gap-1 max-h-44 overflow-y-auto">
          {adminUsers.map((emp) => {
            const latestSession = userSessions.find((s) => s.userId === emp.id);
            const statusInfo = getStatusBadge(latestSession?.status);
            return (
              <div
                key={emp.id}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[var(--cw-border)] bg-[var(--cw-bg)] text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${statusInfo.dotClass}`}
                      title={statusInfo.label}
                    />
                    <span className="truncate">{emp.name}</span>
                    {!emp.isActive && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-red-100 text-red-700">
                        Disabled
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-[var(--cw-text-muted)] truncate">
                    {emp.email} · {emp.role} · {statusInfo.label}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startEditUser(emp)}
                  title="Edit employee"
                  className="p-1 text-[var(--cw-text-muted)] hover:text-[var(--cw-accent)] rounded cursor-pointer shrink-0"
                >
                  <Pencil size={12} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
