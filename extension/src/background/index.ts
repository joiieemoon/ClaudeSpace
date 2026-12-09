import {
  LoginResponseSchema,
  type LoginRequest,
  type UserSummary,
} from '@claude-workspace/shared';
import {
  clearAuthSession,
  DEFAULT_API_BASE_URL,
  getOrCreateDeviceId,
  loadAuthSession,
  saveAuthSession,
  type StoredAuthSession,
} from '../services/storage';

const HEARTBEAT_ALARM_NAME = 'cw-session-heartbeat';

export type RuntimeMessage =
  | { type: 'OPEN_SIDE_PANEL' }
  | { type: 'PING' }
  | { type: 'AUTH_LOGIN'; payload: LoginRequest & { apiBaseUrl?: string } }
  | { type: 'AUTH_LOGOUT' }
  | {
      type: 'API_REQUEST';
      payload: { path: string; method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown };
    };

export type RuntimeResponse<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; error: string; status?: number };

function normalizeBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl ?? DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '');
  return trimmed || DEFAULT_API_BASE_URL;
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { error?: string };
    return json.error ?? `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}

function ensureHeartbeatAlarm(): void {
  if (!chrome.alarms) return;
  chrome.alarms.get(HEARTBEAT_ALARM_NAME, (existing) => {
    if (!existing) {
      chrome.alarms.create(HEARTBEAT_ALARM_NAME, { periodInMinutes: 1 });
    }
  });
}

async function syncUninstallUrl(session: StoredAuthSession | null): Promise<void> {
  if (!chrome.runtime?.setUninstallURL) return;
  try {
    if (!session) {
      chrome.runtime.setUninstallURL('');
      return;
    }
    const url = `${session.apiBaseUrl}/api/alerts/uninstall?uid=${encodeURIComponent(session.user.id)}`;
    chrome.runtime.setUninstallURL(url);
  } catch {
    // Ignore unsupported uninstall URL errors
  }
}

async function sendHeartbeat(forcedStatus?: 'CLAUDE_CLOSED'): Promise<void> {
  const session = await loadAuthSession();
  if (!session) return;

  const deviceId = await getOrCreateDeviceId();
  let status: 'ACTIVE_ON_CLAUDE' | 'IDLE' | 'CLAUDE_CLOSED' = 'ACTIVE_ON_CLAUDE';
  let activeUrl: string | undefined;

  if (forcedStatus === 'CLAUDE_CLOSED') {
    status = 'CLAUDE_CLOSED';
  } else {
    const claudeTabs = await chrome.tabs.query({ url: 'https://claude.ai/*' });
    if (claudeTabs.length === 0) {
      status = 'CLAUDE_CLOSED';
    } else {
      activeUrl = claudeTabs.find((t) => t.active)?.url ?? claudeTabs[0]?.url;
      if (chrome.idle?.queryState) {
        const idleState = await chrome.idle.queryState(120);
        if (idleState !== 'active') {
          status = 'IDLE';
        }
      }
    }
  }

  await handleApiRequest({
    path: '/api/sessions/heartbeat',
    method: 'POST',
    body: {
      deviceId,
      status,
      ...(activeUrl ? { activeUrl } : {}),
    },
  }).catch(() => {});
}

async function handleLogin(
  payload: LoginRequest & { apiBaseUrl?: string },
): Promise<RuntimeResponse<{ user: UserSummary }>> {
  const apiBaseUrl = normalizeBaseUrl(payload.apiBaseUrl);
  const res = await fetch(`${apiBaseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
    },
    body: JSON.stringify({ email: payload.email, password: payload.password }),
  });

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: await parseErrorMessage(res),
    };
  }

  const parsed = LoginResponseSchema.safeParse(await res.json());
  if (!parsed.success) {
    return { ok: false, error: 'Unexpected response format from server' };
  }

  const session: StoredAuthSession = {
    user: parsed.data.user,
    tokens: parsed.data.tokens,
    apiBaseUrl,
  };
  await saveAuthSession(session);
  ensureHeartbeatAlarm();
  await syncUninstallUrl(session);
  void sendHeartbeat();

  return { ok: true, data: { user: parsed.data.user } };
}

async function handleLogout(): Promise<RuntimeResponse> {
  const session = await loadAuthSession();
  if (session) {
    const deviceId = await getOrCreateDeviceId();
    await handleApiRequest({
      path: '/api/auth/logout',
      method: 'POST',
      body: { deviceId },
    }).catch(() => {});
  }
  await clearAuthSession();
  await syncUninstallUrl(null);
  return { ok: true };
}

async function refreshSession(
  session: StoredAuthSession,
): Promise<StoredAuthSession | null> {
  try {
    const res = await fetch(`${session.apiBaseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify({ refreshToken: session.tokens.refreshToken }),
    });
    if (!res.ok) {
      await clearAuthSession();
      return null;
    }
    const parsed = LoginResponseSchema.safeParse(await res.json());
    if (!parsed.success) {
      await clearAuthSession();
      return null;
    }
    const updated: StoredAuthSession = {
      user: parsed.data.user,
      tokens: parsed.data.tokens,
      apiBaseUrl: session.apiBaseUrl,
    };
    await saveAuthSession(updated);
    return updated;
  } catch {
    return null;
  }
}

async function handleApiRequest(payload: {
  path: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}): Promise<RuntimeResponse<unknown>> {
  let session = await loadAuthSession();
  if (!session) {
    return { ok: false, status: 401, error: 'Not authenticated' };
  }

  const doFetch = async (accessToken: string): Promise<Response> =>
    fetch(`${session!.apiBaseUrl}${payload.path}`, {
      method: payload.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
        Authorization: `Bearer ${accessToken}`,
      },
      ...(payload.body !== undefined ? { body: JSON.stringify(payload.body) } : {}),
    });

  let res = await doFetch(session.tokens.accessToken);
  if (res.status === 401) {
    const refreshed = await refreshSession(session);
    if (!refreshed) {
      return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
    }
    session = refreshed;
    res = await doFetch(session.tokens.accessToken);
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: await parseErrorMessage(res),
    };
  }

  if (res.status === 204) {
    return { ok: true };
  }

  const data: unknown = await res.json();
  return { ok: true, data };
}

chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel?.setPanelBehavior) {
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  }
  ensureHeartbeatAlarm();
  void loadAuthSession().then((s) => syncUninstallUrl(s));
});

chrome.runtime.onStartup.addListener(() => {
  ensureHeartbeatAlarm();
  void loadAuthSession().then((s) => {
    void syncUninstallUrl(s);
    if (s) void sendHeartbeat();
  });
});

if (chrome.alarms) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === HEARTBEAT_ALARM_NAME) {
      void sendHeartbeat();
    }
  });
}

if (chrome.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener(() => {
    void chrome.tabs.query({ url: 'https://claude.ai/*' }).then((tabs) => {
      if (tabs.length === 0) {
        void sendHeartbeat('CLAUDE_CLOSED');
      }
    });
  });
}

chrome.runtime.onMessage.addListener(
  (
    message: RuntimeMessage,
    sender,
    sendResponse: (response: RuntimeResponse) => void,
  ) => {
    if (message.type === 'PING') {
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'OPEN_SIDE_PANEL') {
      const windowId = sender.tab?.windowId;
      const openPanel = async (): Promise<void> => {
        if (typeof windowId === 'number') {
          await chrome.sidePanel.open({ windowId });
          return;
        }
        const [activeTab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (typeof activeTab?.windowId === 'number') {
          await chrome.sidePanel.open({ windowId: activeTab.windowId });
        }
      };

      openPanel()
        .then(() => sendResponse({ ok: true }))
        .catch((err: unknown) => {
          const messageText =
            err instanceof Error ? err.message : 'Unable to open side panel';
          sendResponse({ ok: false, error: messageText });
        });
      return true;
    }

    if (message.type === 'AUTH_LOGIN') {
      handleLogin(message.payload)
        .then(sendResponse)
        .catch((err: unknown) => {
          const msg =
            err instanceof Error ? err.message : 'Unable to reach backend server';
          sendResponse({ ok: false, error: msg });
        });
      return true;
    }

    if (message.type === 'AUTH_LOGOUT') {
      handleLogout()
        .then(sendResponse)
        .catch(() => sendResponse({ ok: false, error: 'Failed to clear session' }));
      return true;
    }

    if (message.type === 'API_REQUEST') {
      handleApiRequest(message.payload)
        .then(sendResponse)
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : 'API request failed';
          sendResponse({ ok: false, error: msg });
        });
      return true;
    }

    return false;
  },
);
