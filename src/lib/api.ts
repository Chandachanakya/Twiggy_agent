import { auth } from './firebase.ts';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Keep eval session tokens strictly in JS memory (never localStorage)
let activeEvalToken: string | null = null;

export function setEvalToken(token: string | null) {
  activeEvalToken = token;
}

export function getEvalToken(): string | null {
  return activeEvalToken;
}

async function resolveBearerToken(): Promise<string> {
  if (activeEvalToken) {
    return activeEvalToken;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Please sign in first.');
  }
  return user.getIdToken();
}

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!RAW_API_BASE) {
    return normalizedPath;
  }
  if (!/^https?:\/\//i.test(RAW_API_BASE)) {
    throw new Error('VITE_API_BASE_URL must start with http:// or https://');
  }
  return `${RAW_API_BASE}${normalizedPath}`;
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; skipAuth?: boolean } = {}
): Promise<T> {
  const headers = new Headers();
  if (!options.skipAuth) {
    const token = await resolveBearerToken();
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(resolveApiUrl(path), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof payload?.code === 'string' ? payload.code : 'ERROR',
      typeof payload?.error === 'string' ? payload.error : `Request failed (${res.status})`,
      payload?.details
    );
  }
  return payload as T;
}
