import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../services/apiClient';
import { useWorkspaceStore } from './workspaceStore';

describe('useWorkspaceStore', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useWorkspaceStore.setState({
      workspaces: [
        { id: 'ws-eng', name: 'Engineering', slug: 'engineering', icon: 'code' },
        { id: 'ws-devops', name: 'DevOps', slug: 'devops', icon: 'server' },
      ],
      projects: [
        { id: 'proj-sql', workspaceId: 'ws-eng', name: 'SQL Optimizer', color: '#D97757' },
        { id: 'proj-devorbit', workspaceId: 'ws-devops', name: 'devorbit', color: '#16A34A' },
      ],
      activeWorkspaceId: 'ws-eng',
      activeProjectId: 'proj-sql',
      isOverlayVisible: true,
      isOverlayExpanded: false,
      isFocusModeEnabled: false,
      theme: 'light',
    });
  });

  it('switches workspace and selects its first project automatically', () => {
    useWorkspaceStore.getState().selectWorkspace('ws-devops');
    const state = useWorkspaceStore.getState();

    expect(state.activeWorkspaceId).toBe('ws-devops');
    expect(state.activeProjectId).toBe('proj-devorbit');
  });

  it('toggles overlay visibility, focus mode, and theme', () => {
    const store = useWorkspaceStore.getState();
    store.toggleOverlayVisible();
    store.toggleFocusMode();
    store.toggleTheme();

    const updated = useWorkspaceStore.getState();
    expect(updated.isOverlayVisible).toBe(false);
    expect(updated.isFocusModeEnabled).toBe(true);
    expect(updated.theme).toBe('dark');
  });

  it('fetches live workspaces from backend via background proxy', async () => {
    vi.spyOn(apiClient, 'apiRequestViaBackground').mockResolvedValue({
      ok: true,
      data: {
        workspaces: [
          {
            id: 'ws-live',
            name: 'Live DevOps',
            slug: 'live-devops',
            icon: 'server',
            projects: [
              {
                id: 'p-live',
                workspaceId: 'ws-live',
                name: 'devorbit',
                color: '#16A34A',
                claudeProjectUrl:
                  'https://claude.ai/project/01a0af17-b929-753f-a837-7112e5e1bac1',
              },
            ],
          },
        ],
      },
    });

    await useWorkspaceStore.getState().fetchWorkspaces();
    const state = useWorkspaceStore.getState();
    expect(state.workspaces).toHaveLength(1);
    expect(state.activeWorkspaceId).toBe('ws-live');
    expect(state.activeProjectId).toBe('p-live');
  });

  it('does not overwrite valid fetched workspace with stale storage preference on hydrate', async () => {    const storage = await import('../services/storage');
    vi.spyOn(storage, 'loadPreferences').mockResolvedValue({
      activeWorkspaceId: 'stale-ws-from-previous-user',
      activeProjectId: 'stale-proj',
    });
    vi.spyOn(apiClient, 'apiRequestViaBackground').mockResolvedValue({
      ok: true,
      data: {
        workspaces: [
          {
            id: 'ws-devops',
            name: 'DevOps & Cloud',
            slug: 'devops-cloud',
            icon: 'server',
            projects: [
              {
                id: 'p-devorbit',
                workspaceId: 'ws-devops',
                name: 'devorbit',
                color: '#16A34A',
              },
            ],
          },
        ],
      },
    });

    await useWorkspaceStore.getState().fetchWorkspaces();
    await useWorkspaceStore.getState().hydrate();

    const state = useWorkspaceStore.getState();
    expect(state.activeWorkspaceId).toBe('ws-devops');
    expect(state.activeProjectId).toBe('p-devorbit');
  });

  it('toggles login/logout email alerts through the settings endpoint', async () => {
    const spy = vi
      .spyOn(apiClient, 'apiRequestViaBackground')
      .mockResolvedValue({
        ok: true,
        data: { allowEmployeeLogout: false, authEmailAlertsEnabled: false },
      });

    const ok = await useWorkspaceStore.getState().toggleAuthEmailAlerts(false);

    expect(ok).toBe(true);
    expect(useWorkspaceStore.getState().authEmailAlertsEnabled).toBe(false);
    expect(spy).toHaveBeenCalledWith({
      path: '/api/settings',
      method: 'PATCH',
      body: { authEmailAlertsEnabled: false },
    });
  });

  it('keeps the state untouched when the settings update fails', async () => {
    useWorkspaceStore.setState({ authEmailAlertsEnabled: true });
    vi.spyOn(apiClient, 'apiRequestViaBackground').mockResolvedValue({
      ok: false,
      error: 'Forbidden',
    });

    const ok = await useWorkspaceStore.getState().toggleAuthEmailAlerts(false);

    expect(ok).toBe(false);
    expect(useWorkspaceStore.getState().authEmailAlertsEnabled).toBe(true);
  });
});
