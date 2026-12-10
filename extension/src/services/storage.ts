import type { AuthTokens, ThemeMode, UserSummary } from '@claude-workspace/shared';

export interface ExtensionPreferences {
  activeWorkspaceId: string;
  activeProjectId: string;
  isOverlayVisible: boolean;
  isOverlayExpanded: boolean;
  isFocusModeEnabled: boolean;
  allowEmployeeLogout: boolean;
  authEmailAlertsEnabled: boolean;
  theme: ThemeMode;
  syncVersion?: number;
}

export interface StoredAuthSession {
  user: UserSummary;
  tokens: AuthTokens;
  apiBaseUrl: string;
}

export const PREFERENCES_STORAGE_KEY = 'cw_preferences_v1';
export const AUTH_STORAGE_KEY = 'cw_auth_session_v1';
export const DEVICE_ID_STORAGE_KEY = 'cw_device_id_v1';
export const DEFAULT_API_BASE_URL = 'https://claude-workspace-api.vercel.app';

const hasChromeStorage = (): boolean =>
  typeof chrome !== 'undefined' &&
  Boolean(chrome.runtime?.id) &&
  Boolean(chrome.storage?.local);

export async function getOrCreateDeviceId(): Promise<string> {
  if (!hasChromeStorage()) {
    return 'local-test-device';
  }
  try {
    const existing = await chrome.storage.local.get(DEVICE_ID_STORAGE_KEY);
    const current = existing[DEVICE_ID_STORAGE_KEY];
    if (typeof current === 'string' && current.length > 0) {
      return current;
    }
    const generated = crypto.randomUUID();
    await chrome.storage.local.set({ [DEVICE_ID_STORAGE_KEY]: generated });
    return generated;
  } catch {
    return 'local-test-device';
  }
}

export async function loadPreferences(): Promise<Partial<ExtensionPreferences>> {
  if (!hasChromeStorage()) {
    return {};
  }
  try {
    const result = await chrome.storage.local.get(PREFERENCES_STORAGE_KEY);
    const raw = result[PREFERENCES_STORAGE_KEY];
    if (typeof raw !== 'object' || raw === null) {
      return {};
    }
    return raw as Partial<ExtensionPreferences>;
  } catch {
    return {};
  }
}

export async function savePreferences(prefs: ExtensionPreferences): Promise<void> {
  if (!hasChromeStorage()) {
    return;
  }
  try {
    await chrome.storage.local.set({ [PREFERENCES_STORAGE_KEY]: prefs });
  } catch {
    // Ignore storage errors when extension context is invalidated (e.g. after reload).
  }
}

export function subscribeToPreferences(
  onChange: (prefs: Partial<ExtensionPreferences>) => void,
): () => void {
  if (!hasChromeStorage() || !chrome.storage?.onChanged) {
    return () => {};
  }

  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ): void => {
    if (areaName !== 'local') {
      return;
    }
    const change = changes[PREFERENCES_STORAGE_KEY];
    if (change?.newValue && typeof change.newValue === 'object') {
      onChange(change.newValue as Partial<ExtensionPreferences>);
    }
  };

  try {
    chrome.storage.onChanged.addListener(listener);
  } catch {
    return () => {};
  }
  return () => {
    try {
      chrome.storage?.onChanged?.removeListener(listener);
    } catch {
      // Ignore if extension context was invalidated before unmount.
    }
  };
}

export async function loadAuthSession(): Promise<StoredAuthSession | null> {
  if (!hasChromeStorage()) {
    return null;
  }
  try {
    const result = await chrome.storage.local.get(AUTH_STORAGE_KEY);
    const raw = result[AUTH_STORAGE_KEY];
    if (typeof raw !== 'object' || raw === null) {
      return null;
    }
    return raw as StoredAuthSession;
  } catch {
    return null;
  }
}

export async function saveAuthSession(session: StoredAuthSession): Promise<void> {
  if (!hasChromeStorage()) {
    return;
  }
  try {
    await chrome.storage.local.set({ [AUTH_STORAGE_KEY]: session });
  } catch {
    // Ignore storage errors when extension context is invalidated.
  }
}

export async function clearAuthSession(): Promise<void> {
  if (!hasChromeStorage()) {
    return;
  }
  try {
    await chrome.storage.local.remove(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors when extension context is invalidated.
  }
}

export function subscribeToAuthSession(
  onChange: (session: StoredAuthSession | null) => void,
): () => void {
  if (!hasChromeStorage() || !chrome.storage?.onChanged) {
    return () => {};
  }

  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ): void => {
    if (areaName !== 'local' || !(AUTH_STORAGE_KEY in changes)) {
      return;
    }
    const next = changes[AUTH_STORAGE_KEY]?.newValue;
    onChange(
      next && typeof next === 'object' ? (next as StoredAuthSession) : null,
    );
  };

  try {
    chrome.storage.onChanged.addListener(listener);
  } catch {
    return () => {};
  }
  return () => {
    try {
      chrome.storage?.onChanged?.removeListener(listener);
    } catch {
      // Ignore if extension context was invalidated before unmount.
    }
  };
}
