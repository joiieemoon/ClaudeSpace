import { create } from 'zustand';
import { LoginRequestSchema, type UserSummary } from '@claude-workspace/shared';
import { loginViaBackground, logoutViaBackground } from '../services/apiClient';
import {
  DEFAULT_API_BASE_URL,
  loadAuthSession,
  subscribeToAuthSession,
} from '../services/storage';

export interface AuthState {
  isHydrated: boolean;
  isLoading: boolean;
  user: UserSummary | null;
  apiBaseUrl: string;
  error: string | null;
  hydrateAuth: () => Promise<void>;
  login: (email: string, password: string, apiBaseUrl?: string) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
}

/**
 * A fast double-click (or Enter followed by a click) used to fire two login
 * requests, and each one produced its own "signed in" alert email. Both callers
 * now share the first request.
 */
let loginInFlight: Promise<boolean> | null = null;

export const useAuthStore = create<AuthState>((set) => ({
  isHydrated: false,
  isLoading: false,
  user: null,
  apiBaseUrl: DEFAULT_API_BASE_URL,
  error: null,

  hydrateAuth: async () => {
    const session = await loadAuthSession();
    set({
      isHydrated: true,
      user: session?.user ?? null,
      apiBaseUrl: session?.apiBaseUrl ?? DEFAULT_API_BASE_URL,
    });
  },

  login: async (email, password, apiBaseUrl) => {
    if (loginInFlight) return loginInFlight;

    loginInFlight = (async () => {
      const parsed = LoginRequestSchema.safeParse({ email, password });
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid credentials';
        set({ error: firstIssue });
        return false;
      }

      set({ isLoading: true, error: null });
      try {
        const response = await loginViaBackground({
          ...parsed.data,
          ...(apiBaseUrl ? { apiBaseUrl } : {}),
        });

        if (!response.ok || !response.data?.user) {
          set({
            isLoading: false,
            error: response.ok ? 'Login failed' : response.error,
          });
          return false;
        }

        set({
          isLoading: false,
          user: response.data.user,
          apiBaseUrl: apiBaseUrl?.trim() || DEFAULT_API_BASE_URL,
          error: null,
        });
        return true;
      } catch (err: unknown) {
        const isInvalidated =
          (typeof chrome !== 'undefined' && !chrome.runtime?.id) ||
          (err instanceof Error &&
            err.message.toLowerCase().includes('context invalidated'));
        set({
          isLoading: false,
          error: isInvalidated
            ? 'Extension was reloaded — please refresh this page (F5) and sign in again.'
            : 'Unable to reach extension background worker',
        });
        return false;
      }
    })().finally(() => {
      loginInFlight = null;
    });

    return loginInFlight;
  },

  logout: async () => {
    set({ isLoading: true, error: null });
    try {
      await logoutViaBackground();
    } catch {
      // Clear local state even if the background worker is unreachable.
    } finally {
      set({ isLoading: false, user: null });
    }
  },

  clearError: () => set({ error: null }),
}));

export function startAuthSync(): () => void {
  return subscribeToAuthSession((session) => {
    useAuthStore.setState({
      user: session?.user ?? null,
      apiBaseUrl: session?.apiBaseUrl ?? DEFAULT_API_BASE_URL,
    });
  });
}
