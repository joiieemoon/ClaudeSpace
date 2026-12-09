import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiClient from '../services/apiClient';
import { useAuthStore } from './authStore';

describe('useAuthStore', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      isHydrated: true,
      isLoading: false,
      user: null,
      error: null,
    });
  });

  it('validates login input before calling background', async () => {
    const spy = vi.spyOn(apiClient, 'loginViaBackground');
    const ok = await useAuthStore.getState().login('bad-email', '123');

    expect(ok).toBe(false);
    expect(spy).not.toHaveBeenCalled();
    expect(useAuthStore.getState().error).toBeTruthy();
  });

  it('sets user on successful login and clears on logout', async () => {
    vi.spyOn(apiClient, 'loginViaBackground').mockResolvedValue({
      ok: true,
      data: {
        user: {
          id: 'usr-1',
          name: 'Admin User',
          email: 'admin@company.com',
          role: 'ADMIN',
        },
      },
    });
    vi.spyOn(apiClient, 'logoutViaBackground').mockResolvedValue({ ok: true });

    const ok = await useAuthStore
      .getState()
      .login('admin@company.com', 'Admin1234!');

    expect(ok).toBe(true);
    expect(useAuthStore.getState().user?.role).toBe('ADMIN');

    await useAuthStore.getState().logout();
    expect(useAuthStore.getState().user).toBeNull();
  });
});
