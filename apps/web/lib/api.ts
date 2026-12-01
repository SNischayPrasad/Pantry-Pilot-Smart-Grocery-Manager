'use client';
/** Thin fetch wrapper: same-origin /api (proxied to NestJS), bearer token, JSON errors. */

export const TOKEN_KEY = 'pp_token';
export const HH_KEY = 'pp_household';
export const USER_KEY = 'pp_user';

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) { super(message); }
}

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}
export function getHousehold() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(HH_KEY);
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let body = init.body;
  if (init.json !== undefined) { headers.set('Content-Type', 'application/json'); body = JSON.stringify(init.json); }
  const res = await fetch(`/api${path}`, { ...init, headers, body });
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/')) {
    localStorage.removeItem(TOKEN_KEY);
    window.location.href = '/login';
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.join(', ') : data?.message || res.statusText;
    throw new ApiError(res.status, data?.issues?.[0] ? `${data.issues[0].path}: ${data.issues[0].message}` : msg, data);
  }
  return data as T;
}

export const hhq = () => `householdId=${encodeURIComponent(getHousehold() ?? '')}`;

export const UNITS = ['PIECE', 'G', 'KG', 'ML', 'L', 'TBSP', 'TSP', 'PACK'] as const;
export const unitLabel = (u?: string | null) =>
  ({ PIECE: 'pc', G: 'g', GRAM: 'g', KG: 'kg', ML: 'ml', L: 'L', TBSP: 'tbsp', TSP: 'tsp', PACK: 'pack' } as Record<string, string>)[u ?? ''] ?? '';

export const fmtQty = (n?: number | null) => n == null ? '' : Number.isInteger(n) ? String(n) : n.toFixed(n < 1 ? 2 : 1).replace(/\.?0+$/, '');
export const inr = (n?: number | null) => n == null ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`;
