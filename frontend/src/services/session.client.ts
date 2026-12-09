import { API_CONFIG } from '../config/api.config';
import { isDemoMode } from '../demo/demo.store';
import type { AuthSessionResponse } from '../types/identity.types';

const key = 'campus_session_v2';
const oldToken = 'mxh_hssv_access_token';
const oldUser = 'mxh_hssv_user';
const listeners = new Set<(notice?: string) => void>();
let serial = Promise.resolve();

export function subscribeToSession(listener: (notice?: string) => void) {
  listeners.add(listener);
}
if (typeof window !== 'undefined') window.addEventListener?.('storage', event => {
  if (event.key === key || event.key === null) for (const listener of listeners) listener();
});

export function readSession(): AuthSessionResponse | null {
  try {
    const stored = localStorage.getItem(key);
    if (stored) {
      const session = JSON.parse(stored);
      return session?.accessToken && session.user?.userId ? session : null;
    }
    const accessToken = localStorage.getItem(oldToken);
    const user = JSON.parse(localStorage.getItem(oldUser) || 'null');
    return accessToken && user?.userId ? { accessToken, user } : null;
  } catch { return null; }
}

export function readAccessToken() {
  return readSession()?.accessToken ?? localStorage.getItem(oldToken);
}

export function persistSession(session: AuthSessionResponse) {
  localStorage.setItem(key, JSON.stringify({ accessToken: session.accessToken, user: session.user }));
  localStorage.removeItem(oldToken);
  localStorage.removeItem(oldUser);
  localStorage.removeItem('mxh_hssv_refresh_token');
  for (const listener of listeners) listener();
}

export function clearSession(notice?: string) {
  localStorage.removeItem(oldToken);
  localStorage.removeItem(oldUser);
  localStorage.removeItem('mxh_hssv_refresh_token');
  localStorage.removeItem(key);
  for (const listener of listeners) listener(notice);
}

export function tokenExpiresSoon(token: string) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now() + 20_000;
  } catch { return false; }
}

export function serializeSessionMutation<T>(fn: () => Promise<T>): Promise<T> {
  // Origin-wide in secure browsers; same-tab queue in browsers without the Web Locks API.
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request('campus-social-session', fn);
  }
  const run = serial.then(fn);
  serial = run.then(() => undefined, () => undefined);
  return run;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function decodeResponse<T>(response: Response) {
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new ApiError(response.status, payload?.error?.code || 'HTTP_ERROR',
      payload?.error?.message || `Yêu cầu thất bại (${response.status}).`, payload?.error?.details);
  }
  return { data: payload.data as T, meta: payload.meta as Record<string, unknown> | null };
}

const sessionHeaders = { 'Content-Type': 'application/json', 'X-Campus-Session': '1' };
export function sessionOptions(): RequestInit {
  return { credentials: 'include', headers: sessionHeaders };
}

export function refreshSession(previous: string): Promise<string> {
  const userId = readSession()?.user.userId;
  return serializeSessionMutation(async () => {
    const current = readSession();
    if (isDemoMode() || !current || !userId || current.user.userId !== userId) {
      throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đã thay đổi. Vui lòng thử lại.');
    }
    if (current.accessToken !== previous) return current.accessToken;
    try {
      const response = await fetch(`${API_CONFIG.baseUrl}/identity/refresh`, { method: 'POST', ...sessionOptions() });
      const { data } = await decodeResponse<AuthSessionResponse>(response);
      if (readAccessToken() !== previous || data.user.userId !== userId) {
        throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đã thay đổi. Vui lòng đăng nhập lại.');
      }
      persistSession(data);
      return data.accessToken;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.code === 'ACCOUNT_RESTRICTED') &&
          readAccessToken() === previous) clearSession(error.message);
      throw error;
    }
  });
}

export function logoutSession() {
  if (isDemoMode()) return Promise.resolve();
  return serializeSessionMutation(async () => {
    const token = readSession()?.accessToken;
    if (!token) return;
    const response = await fetch(`${API_CONFIG.baseUrl}/identity/logout`, {
      method: 'POST', credentials: 'include', headers: { ...sessionHeaders, Authorization: `Bearer ${token}` },
    });
    await decodeResponse(response);
    clearSession();
  });
}
