export const googleLoginUrl = '/api/auth/google';

export type AccountStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type AuthUser = {
  id: number;
  email: string;
  name: string;
  role: 'user' | 'admin';
  status: AccountStatus;
  purpose: string | null;
};

export class AuthApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new AuthApiError(body?.error ?? 'Permintaan gagal. Coba lagi.', response.status);
  }
  return response.json() as Promise<T>;
}

export async function getCurrentAccount() {
  return request<{ user: AuthUser }>('/api/auth/me');
}

export async function saveAccountPurpose(purpose: string) {
  return request<{ ok: true; purpose: string }>('/api/auth/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ purpose }),
  });
}

export async function logout() {
  return request<{ ok: true }>('/api/auth/logout', { method: 'POST' });
}
