const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const API_BASE = rawApiUrl ? (rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`) : '/api';

export function getToken(): string | null {
  return localStorage.getItem('webintentos_token');
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem('webintentos_token', token);
  else localStorage.removeItem('webintentos_token');
}

export function getSessionId(): string {
  let sid = localStorage.getItem('webintentos_session_id');
  if (!sid) {
    sid = `sess-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('webintentos_session_id', sid);
  }
  return sid;
}

export function rotateSessionId(): string {
  const sid = `sess-${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem('webintentos_session_id', sid);
  return sid;
}

export async function apiRequest<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined)
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  if (!res.ok) {
    let errBody: { error?: string; message?: string; missingPermissions?: string[] } = {};
    try {
      errBody = await res.json();
    } catch {
      errBody = { error: res.statusText };
    }
    const err = new Error(errBody.message || errBody.error || `HTTP ${res.status}`) as Error & {
      status?: number;
      details?: unknown;
    };
    err.status = res.status;
    err.details = errBody;
    throw err;
  }

  return res.json() as Promise<T>;
}

export async function downloadProtectedFile(path: string, fallbackName: string) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!res.ok) {
    throw new Error('Failed to download file.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
