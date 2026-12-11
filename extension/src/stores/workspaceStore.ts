import { create } from 'zustand';
import type {
  AdminUser,
  AppSettings,
  CreateProjectRequest,
  CreateWorkspaceRequest,
  Project,
  ProjectAssignmentSummary,
  RegisterUserRequest,
  SavedChatRef,
  ThemeMode,
  UpdateUserRequest,
  UserSessionSummary,
  Workspace,
  WorkspaceWithProjects,
} from '@claude-workspace/shared';
import { apiRequestViaBackground } from '../services/apiClient';
import { MOCK_SAVED_CHATS } from '../services/mockData';
import {
  loadPreferences,
  savePreferences,
  subscribeToPreferences,
  type ExtensionPreferences,
} from '../services/storage';

export interface WorkspaceState {
  isHydrated: boolean;
  hasLoadedWorkspaces: boolean;
  isLoadingWorkspaces: boolean;
  workspaceError: string | null;
  workspaces: Workspace[];
  projects: Project[];
  savedChats: SavedChatRef[];
  adminUsers: AdminUser[];
  userSessions: UserSessionSummary[];
  assignmentsByProject: Record<string, ProjectAssignmentSummary[]>;
  activeWorkspaceId: string;
  activeProjectId: string;
  isOverlayVisible: boolean;
  isOverlayExpanded: boolean;
  isFocusModeEnabled: boolean;
  allowEmployeeLogout: boolean;
  authEmailAlertsEnabled: boolean;
  theme: ThemeMode;
  syncVersion: number;
  hydrate: () => Promise<void>;
  fetchWorkspaces: () => Promise<void>;
  clearWorkspaces: () => void;
  selectWorkspace: (workspaceId: string) => void;
  selectProject: (projectId: string) => void;
  toggleOverlayVisible: () => void;
  setOverlayExpanded: (expanded: boolean) => void;
  setFocusMode: (enabled: boolean) => void;
  toggleFocusMode: () => void;
  toggleTheme: () => void;
  togglePinChat: (chatId: string) => void;
  createWorkspace: (input: CreateWorkspaceRequest) => Promise<boolean>;
  createProject: (input: CreateProjectRequest) => Promise<boolean>;
  deleteWorkspace: (workspaceId: string) => Promise<boolean>;
  deleteProject: (projectId: string) => Promise<boolean>;
  fetchAdminUsers: () => Promise<void>;
  fetchSessions: () => Promise<void>;
  toggleAllowEmployeeLogout: (allow: boolean) => Promise<boolean>;
  toggleAuthEmailAlerts: (enabled: boolean) => Promise<boolean>;
  createUser: (
    input: RegisterUserRequest,
    assignToProjectId?: string,
  ) => Promise<boolean>;
  updateUser: (userId: string, input: UpdateUserRequest) => Promise<boolean>;
  fetchProjectAssignments: (projectId: string) => Promise<void>;
  assignUser: (projectId: string, userId: string) => Promise<boolean>;
  unassignUser: (projectId: string, userId: string) => Promise<boolean>;
}

function getPersistedSnapshot(state: WorkspaceState): ExtensionPreferences {
  return {
    activeWorkspaceId: state.activeWorkspaceId,
    activeProjectId: state.activeProjectId,
    isOverlayVisible: state.isOverlayVisible,
    isOverlayExpanded: state.isOverlayExpanded,
    isFocusModeEnabled: state.isFocusModeEnabled,
    allowEmployeeLogout: state.allowEmployeeLogout,
    authEmailAlertsEnabled: state.authEmailAlertsEnabled,
    theme: state.theme,
    syncVersion: state.syncVersion,
  };
}

function splitWorkspacesAndProjects(items: WorkspaceWithProjects[]): {
  workspaces: Workspace[];
  projects: Project[];
} {
  const workspaces: Workspace[] = items.map(({ projects: _p, ...ws }) => ws);
  const projects: Project[] = items.flatMap((ws) => ws.projects);
  return { workspaces, projects };
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  isHydrated: false,
  hasLoadedWorkspaces: false,
  isLoadingWorkspaces: false,
  workspaceError: null,
  workspaces: [],
  projects: [],
  savedChats: MOCK_SAVED_CHATS,
  adminUsers: [],
  userSessions: [],
  assignmentsByProject: {},
  activeWorkspaceId: '',
  activeProjectId: '',
  isOverlayVisible: true,
  isOverlayExpanded: false,
  isFocusModeEnabled: false,
  allowEmployeeLogout: false,
  authEmailAlertsEnabled: true,
  theme: 'light',
  syncVersion: 0,

  hydrate: async () => {
    const prefs = await loadPreferences();
    set((state) => {
      const canUsePrefWs =
        Boolean(prefs.activeWorkspaceId) &&
        (state.workspaces.length === 0 ||
          state.workspaces.some((w) => w.id === prefs.activeWorkspaceId));
      const nextWorkspaceId = canUsePrefWs
        ? (prefs.activeWorkspaceId as string)
        : state.activeWorkspaceId;

      const canUsePrefProj =
        Boolean(prefs.activeProjectId) &&
        (state.projects.length === 0 ||
          state.projects.some(
            (p) =>
              p.id === prefs.activeProjectId && p.workspaceId === nextWorkspaceId,
          ));
      const nextProjectId = canUsePrefProj
        ? (prefs.activeProjectId as string)
        : state.activeProjectId;

      return {
        isHydrated: true,
        activeWorkspaceId: nextWorkspaceId,
        activeProjectId: nextProjectId,
        isOverlayVisible: prefs.isOverlayVisible ?? state.isOverlayVisible,
        isOverlayExpanded: prefs.isOverlayExpanded ?? state.isOverlayExpanded,
        isFocusModeEnabled: prefs.isFocusModeEnabled ?? state.isFocusModeEnabled,
        allowEmployeeLogout: prefs.allowEmployeeLogout ?? state.allowEmployeeLogout,
        authEmailAlertsEnabled:
          prefs.authEmailAlertsEnabled ?? state.authEmailAlertsEnabled,
        theme: prefs.theme ?? state.theme,
      };
    });
  },

  fetchWorkspaces: async () => {
    set({ isLoadingWorkspaces: true, workspaceError: null });
    try {
      const response = await apiRequestViaBackground<{
        workspaces: WorkspaceWithProjects[];
        allowEmployeeLogout?: boolean;
        authEmailAlertsEnabled?: boolean;
      }>({ path: '/api/workspaces', method: 'GET' });

      if (!response.ok || !response.data) {
        set({
          isLoadingWorkspaces: false,
          workspaceError: response.ok ? 'Failed to load workspaces' : response.error,
        });
        return;
      }

      const { workspaces, projects } = splitWorkspacesAndProjects(
        response.data.workspaces,
      );
      const nextAllowLogout =
        response.data.allowEmployeeLogout ?? get().allowEmployeeLogout;
      const nextEmailAlerts =
        response.data.authEmailAlertsEnabled ?? get().authEmailAlertsEnabled;

      set((state) => {
        const hasCurrentWs = workspaces.some(
          (w) => w.id === state.activeWorkspaceId,
        );
        const nextWsId = hasCurrentWs
          ? state.activeWorkspaceId
          : (workspaces[0]?.id ?? '');

        const hasCurrentProj = projects.some(
          (p) => p.id === state.activeProjectId && p.workspaceId === nextWsId,
        );
        const nextProjId = hasCurrentProj
          ? state.activeProjectId
          : (projects.find((p) => p.workspaceId === nextWsId)?.id ?? '');

        return {
          hasLoadedWorkspaces: true,
          isLoadingWorkspaces: false,
          workspaceError: null,
          workspaces,
          projects,
          allowEmployeeLogout: nextAllowLogout,
          authEmailAlertsEnabled: nextEmailAlerts,
          activeWorkspaceId: nextWsId,
          activeProjectId: nextProjId,
        };
      });
      void savePreferences(getPersistedSnapshot(get()));
    } catch {
      set({
        isLoadingWorkspaces: false,
        workspaceError: 'Unable to reach extension background worker',
      });
    }
  },

  clearWorkspaces: () => {
    set({
      hasLoadedWorkspaces: false,
      workspaces: [],
      projects: [],
      adminUsers: [],
      assignmentsByProject: {},
      activeWorkspaceId: '',
      activeProjectId: '',
      workspaceError: null,
    });
  },

  selectWorkspace: (workspaceId) => {
    const { projects } = get();
    const firstProject = projects.find((p) => p.workspaceId === workspaceId);
    set({
      activeWorkspaceId: workspaceId,
      activeProjectId: firstProject?.id ?? '',
    });
    void savePreferences(getPersistedSnapshot(get()));
  },

  selectProject: (projectId) => {
    const { projects } = get();
    const project = projects.find((p) => p.id === projectId);
    if (!project) {
      return;
    }
    set({
      activeWorkspaceId: project.workspaceId,
      activeProjectId: project.id,
    });
    void savePreferences(getPersistedSnapshot(get()));
  },

  toggleOverlayVisible: () => {
    set((state) => ({ isOverlayVisible: !state.isOverlayVisible }));
    void savePreferences(getPersistedSnapshot(get()));
  },

  setOverlayExpanded: (expanded) => {
    set({ isOverlayExpanded: expanded });
    void savePreferences(getPersistedSnapshot(get()));
  },

  setFocusMode: (enabled) => {
    set({ isFocusModeEnabled: enabled });
    void savePreferences(getPersistedSnapshot(get()));
  },

  toggleFocusMode: () => {
    set((state) => ({ isFocusModeEnabled: !state.isFocusModeEnabled }));
    void savePreferences(getPersistedSnapshot(get()));
  },

  toggleTheme: () => {
    set((state) => ({ theme: state.theme === 'light' ? 'dark' : 'light' }));
    void savePreferences(getPersistedSnapshot(get()));
  },

  togglePinChat: (chatId) => {
    set((state) => ({
      savedChats: state.savedChats.map((chat) =>
        chat.id === chatId ? { ...chat, isPinned: !chat.isPinned } : chat,
      ),
    }));
  },

  createWorkspace: async (input) => {
    const response = await apiRequestViaBackground<{ workspace: Workspace }>({
      path: '/api/workspaces',
      method: 'POST',
      body: input,
    });
    if (!response.ok) {
      set({ workspaceError: response.error });
      return false;
    }
    await get().fetchWorkspaces();
    if (response.data?.workspace) {
      get().selectWorkspace(response.data.workspace.id);
    }
    set((state) => ({ syncVersion: state.syncVersion + 1 }));
    void savePreferences(getPersistedSnapshot(get()));
    return true;
  },

  createProject: async (input) => {
    const response = await apiRequestViaBackground<{ project: Project }>({
      path: '/api/projects',
      method: 'POST',
      body: input,
    });
    if (!response.ok) {
      set({ workspaceError: response.error });
      return false;
    }
    await get().fetchWorkspaces();
    if (response.data?.project) {
      get().selectProject(response.data.project.id);
    }
    set((state) => ({ syncVersion: state.syncVersion + 1 }));
    void savePreferences(getPersistedSnapshot(get()));
    return true;
  },

  deleteWorkspace: async (workspaceId) => {
    set({ workspaceError: null });
    const response = await apiRequestViaBackground({
      path: `/api/workspaces/${workspaceId}`,
      method: 'DELETE',
    });
    if (!response.ok) {
      const missingRoute =
        response.status === 404 &&
        (response.error === 'Request failed (404)' ||
          response.error.includes('Cannot DELETE'));
      const hint = missingRoute
        ? 'Delete API is not live on the server yet. Redeploy Vercel from dev/02-no-heartbeat (commit 643499d+), then retry.'
        : response.error;
      set({ workspaceError: hint });
      return false;
    }
    const removedProjectIds = new Set(
      get()
        .projects.filter((p) => p.workspaceId === workspaceId)
        .map((p) => p.id),
    );
    set((state) => {
      const assignmentsByProject = { ...state.assignmentsByProject };
      for (const projectId of removedProjectIds) {
        delete assignmentsByProject[projectId];
      }
      return {
        assignmentsByProject,
        savedChats: state.savedChats.filter(
          (chat) => !removedProjectIds.has(chat.projectId),
        ),
      };
    });
    await get().fetchWorkspaces();
    set((state) => ({ syncVersion: state.syncVersion + 1 }));
    void savePreferences(getPersistedSnapshot(get()));
    return true;
  },

  deleteProject: async (projectId) => {
    set({ workspaceError: null });
    const response = await apiRequestViaBackground({
      path: `/api/projects/${projectId}`,
      method: 'DELETE',
    });
    if (!response.ok) {
      const missingRoute =
        response.status === 404 &&
        (response.error === 'Request failed (404)' ||
          response.error.includes('Cannot DELETE'));
      const hint = missingRoute
        ? 'Delete API is not live on the server yet. Redeploy Vercel from dev/02-no-heartbeat (commit 643499d+), then retry.'
        : response.error;
      set({ workspaceError: hint });
      return false;
    }
    set((state) => {
      const { [projectId]: _removed, ...assignmentsByProject } =
        state.assignmentsByProject;
      return {
        assignmentsByProject,
        savedChats: state.savedChats.filter((chat) => chat.projectId !== projectId),
      };
    });
    await get().fetchWorkspaces();
    set((state) => ({ syncVersion: state.syncVersion + 1 }));
    void savePreferences(getPersistedSnapshot(get()));
    return true;
  },

  fetchAdminUsers: async () => {
    const response = await apiRequestViaBackground<{ users: AdminUser[] }>({
      path: '/api/users',
      method: 'GET',
    });
    if (response.ok && response.data) {
      set({ adminUsers: response.data.users });
    }
  },

  fetchSessions: async () => {
    const response = await apiRequestViaBackground<{
      sessions: UserSessionSummary[];
    }>({
      path: '/api/sessions',
      method: 'GET',
    });
    if (response.ok && response.data) {
      set({ userSessions: response.data.sessions });
    }
  },

  toggleAllowEmployeeLogout: async (allow) => {
    const response = await apiRequestViaBackground<AppSettings>({
      path: '/api/settings',
      method: 'PATCH',
      body: { allowEmployeeLogout: allow },
    });
    if (!response.ok || !response.data) {
      set({ workspaceError: response.ok ? 'Failed to update setting' : response.error });
      return false;
    }
    set((state) => ({
      allowEmployeeLogout: response.data!.allowEmployeeLogout,
      syncVersion: state.syncVersion + 1,
    }));
    void savePreferences(getPersistedSnapshot(get()));
    return true;
  },

  toggleAuthEmailAlerts: async (enabled) => {
    const response = await apiRequestViaBackground<AppSettings>({
      path: '/api/settings',
      method: 'PATCH',
      body: { authEmailAlertsEnabled: enabled },
    });
    if (!response.ok || !response.data) {
      set({ workspaceError: response.ok ? 'Failed to update setting' : response.error });
      return false;
    }
    set((state) => ({
      authEmailAlertsEnabled: response.data!.authEmailAlertsEnabled,
      syncVersion: state.syncVersion + 1,
    }));
    void savePreferences(getPersistedSnapshot(get()));
    return true;
  },

  createUser: async (input, assignToProjectId) => {
    set({ workspaceError: null });
    const response = await apiRequestViaBackground<{ user: AdminUser }>({
      path: '/api/users',
      method: 'POST',
      body: input,
    });
    if (!response.ok || !response.data?.user) {
      set({ workspaceError: response.ok ? 'Failed to create employee' : response.error });
      return false;
    }

    await get().fetchAdminUsers();
    if (assignToProjectId) {
      await get().assignUser(assignToProjectId, response.data.user.id);
    }
    return true;
  },

  updateUser: async (userId, input) => {
    set({ workspaceError: null });
    const response = await apiRequestViaBackground<{ user: AdminUser }>({
      path: `/api/users/${userId}`,
      method: 'PATCH',
      body: input,
    });
    if (!response.ok) {
      set({ workspaceError: response.error });
      return false;
    }

    await get().fetchAdminUsers();
    const { activeProjectId } = get();
    if (activeProjectId) {
      await get().fetchProjectAssignments(activeProjectId);
    }
    set((state) => ({ syncVersion: state.syncVersion + 1 }));
    void savePreferences(getPersistedSnapshot(get()));
    return true;
  },

  fetchProjectAssignments: async (projectId) => {
    const response = await apiRequestViaBackground<{
      assignments: ProjectAssignmentSummary[];
    }>({
      path: `/api/projects/${projectId}/assignments`,
      method: 'GET',
    });
    if (response.ok && response.data) {
      set((state) => ({
        assignmentsByProject: {
          ...state.assignmentsByProject,
          [projectId]: response.data!.assignments,
        },
      }));
    }
  },

  assignUser: async (projectId, userId) => {
    const response = await apiRequestViaBackground({
      path: `/api/projects/${projectId}/assignments`,
      method: 'POST',
      body: { userId },
    });
    if (!response.ok) {
      set({ workspaceError: response.error });
      return false;
    }
    await get().fetchProjectAssignments(projectId);
    set((state) => ({ syncVersion: state.syncVersion + 1 }));
    void savePreferences(getPersistedSnapshot(get()));
    return true;
  },

  unassignUser: async (projectId, userId) => {
    const response = await apiRequestViaBackground({
      path: `/api/projects/${projectId}/assignments/${userId}`,
      method: 'DELETE',
    });
    if (!response.ok) {
      set({ workspaceError: response.error });
      return false;
    }
    await get().fetchProjectAssignments(projectId);
    set((state) => ({ syncVersion: state.syncVersion + 1 }));
    void savePreferences(getPersistedSnapshot(get()));
    return true;
  },
}));

export function startStoreSync(): () => void {
  return subscribeToPreferences((prefs) => {
    const prevSync = useWorkspaceStore.getState().syncVersion;
    useWorkspaceStore.setState((state) => ({
      activeWorkspaceId: prefs.activeWorkspaceId ?? state.activeWorkspaceId,
      activeProjectId: prefs.activeProjectId ?? state.activeProjectId,
      isOverlayVisible: prefs.isOverlayVisible ?? state.isOverlayVisible,
      isOverlayExpanded: prefs.isOverlayExpanded ?? state.isOverlayExpanded,
      isFocusModeEnabled: prefs.isFocusModeEnabled ?? state.isFocusModeEnabled,
      allowEmployeeLogout: prefs.allowEmployeeLogout ?? state.allowEmployeeLogout,
      authEmailAlertsEnabled:
        prefs.authEmailAlertsEnabled ?? state.authEmailAlertsEnabled,
      theme: prefs.theme ?? state.theme,
      syncVersion: prefs.syncVersion ?? state.syncVersion,
    }));
    if (
      typeof prefs.syncVersion === 'number' &&
      prefs.syncVersion !== prevSync &&
      useWorkspaceStore.getState().hasLoadedWorkspaces
    ) {
      void useWorkspaceStore.getState().fetchWorkspaces();
    }
  });
}
