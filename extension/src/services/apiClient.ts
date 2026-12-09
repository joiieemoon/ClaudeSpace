import type { LoginRequest, UserSummary } from '@claude-workspace/shared';
import type { RuntimeResponse } from '../background/index';

async function sendRuntimeMessage<T>(
  message: unknown,
): Promise<RuntimeResponse<T>> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
    return {
      ok: false,
      error: 'Extension was reloaded — please refresh this tab (F5).',
    };
  }
  try {
    const response = (await chrome.runtime.sendMessage(
      message,
    )) as RuntimeResponse<T> | undefined;
    return (
      response ?? {
        ok: false,
        error: 'Unable to reach extension background worker',
      }
    );
  } catch (err: unknown) {
    const isInvalidated =
      !chrome.runtime?.id ||
      (err instanceof Error &&
        err.message.toLowerCase().includes('context invalidated'));
    return {
      ok: false,
      error: isInvalidated
        ? 'Extension was reloaded — please refresh this tab (F5).'
        : 'Unable to reach extension background worker',
    };
  }
}

export async function loginViaBackground(
  payload: LoginRequest & { apiBaseUrl?: string },
): Promise<RuntimeResponse<{ user: UserSummary }>> {
  return sendRuntimeMessage({
    type: 'AUTH_LOGIN',
    payload,
  });
}

export async function logoutViaBackground(): Promise<RuntimeResponse> {
  return sendRuntimeMessage({
    type: 'AUTH_LOGOUT',
  });
}

export async function apiRequestViaBackground<T>(payload: {
  path: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}): Promise<RuntimeResponse<T>> {
  return sendRuntimeMessage({
    type: 'API_REQUEST',
    payload,
  });
}
