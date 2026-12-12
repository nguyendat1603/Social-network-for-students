import { API_CONFIG } from '../config/api.config';
import { isDemoMode } from '../demo/demo.store';
import { ApiError, clearSession, decodeResponse, readAccessToken, refreshSession, tokenExpiresSoon } from './session.client';
export { ApiError } from './session.client';

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta: Record<string, unknown> | null;
  error: {
    code: string;
    message: string;
    details?: unknown;
  } | null;
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  return (await apiRequestWithMeta<T>(endpoint, options)).data;
}

const sessionEndpoints = new Set([
  '/identity/auth-mode', '/identity/login', '/identity/register-edu', '/identity/verify-otp', '/identity/resend-otp',
  '/identity/forgot-password', '/identity/reset-password', '/identity/refresh', '/identity/logout', '/identity/oauth/school/callback',
]);

export async function apiRequestWithMeta<T>(endpoint: string, options: RequestInit = {}) {
  if (isDemoMode()) {
    if ((options.method || 'GET').toUpperCase() !== 'GET') {
      window.dispatchEvent(new Event('campus-demo-write-blocked'));
      throw new Error('Thao tác này cần đăng nhập thật. Chế độ demo chỉ cho phép xem.');
    }
    const { demoRead } = await import('../demo/demo.fixtures');
    return { data: demoRead(endpoint) as T, meta: null };
  }
  let accessToken = readAccessToken();
  const canRefresh = !sessionEndpoints.has(endpoint);
  const method = (options.method ?? 'GET').toUpperCase();
  let refreshed = false;
  if (canRefresh && accessToken && tokenExpiresSoon(accessToken)) {
    accessToken = await refreshSession(accessToken);
    refreshed = true;
  }
  const request = async (token: string | null) => {
    if (isDemoMode()) throw new ApiError(403, 'DEMO_READ_ONLY', 'Chế độ demo chỉ cho phép xem dữ liệu mẫu.');
    const headers = { 'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
      ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    return decodeResponse<T>(await fetch(`${API_CONFIG.baseUrl}${endpoint}`, { ...options, headers }));
  };
  const clearIfCurrent = (error: unknown, token: string | null) => {
    if (canRefresh && token && readAccessToken() === token && error instanceof ApiError &&
      ['ACCOUNT_RESTRICTED', 'SESSION_REVOKED'].includes(error.code)) clearSession(error.message);
  };
  try {
    return await request(accessToken);
  } catch (error) {
    clearIfCurrent(error, accessToken);
    if (!canRefresh || refreshed || !accessToken || options.signal?.aborted ||
        !(error instanceof ApiError) || error.code !== 'INVALID_ACCESS_TOKEN') throw error;
    const replacement = await refreshSession(accessToken);
    if (method !== 'GET' && method !== 'HEAD') {
      throw new ApiError(401, 'RETRY_MANUALLY', 'Đã làm mới phiên. Vui lòng bấm lại để thực hiện thao tác.');
    }
    try { return await request(replacement); }
    catch (retryError) { clearIfCurrent(retryError, replacement); throw retryError; }
  }
}
